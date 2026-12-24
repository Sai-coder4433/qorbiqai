/**
 * Super Admin Manual Customer Onboarding, Immutable Payment Reversal / Credit Notes,
 * and Shop Lifecycle Management (Part C §3).
 */

import { requireSuperAdminMfa } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  AtomicWriteOperation,
  FirestoreConflictError,
  commitFirestoreWrites,
  getFirestoreDoc,
  isValidGoogleReviewDestination,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  AdminExtendShopSchema,
  AdminReissueQrSchema,
  AdminReversePaymentSchema,
  ManualOnboardSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { allocateUniqueShopQrSlug } from '../qr/slug.ts';

async function sha256ShortHex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Looks up an existing Firebase Auth user by email, or creates an account WITHOUT
 * generating or returning a password, and triggers an official password-setup invite link.
 */
async function ensureOwnerWithInvite(params: {
  projectId: string;
  adminAuthHeader: string;
  email: string;
  displayName: string;
}): Promise<{ uid: string; existed: boolean; inviteEmailSent: boolean }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const baseIdp = `https://identitytoolkit.googleapis.com/v1/projects/${params.projectId}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: params.adminAuthHeader
  };

  let uid = '';
  let existed = false;

  // 1. Lookup existing Firebase Auth user
  try {
    const lookupRes = await fetch(`${baseIdp}/accounts:lookup`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: [cleanEmail] }),
      signal: AbortSignal.timeout(6000)
    });
    if (lookupRes.ok) {
      const lookupJson = (await lookupRes.json()) as { users?: Array<{ localId?: string }> };
      if (lookupJson.users?.[0]?.localId) {
        uid = lookupJson.users[0].localId;
        existed = true;
      }
    }
  } catch (err: unknown) {
    console.warn('[manual] Auth lookup fallback:', err instanceof Error ? err.message : 'unknown');
  }

  // 2. Create account with NO client-shared password if absent
  if (!uid) {
    const signUpRes = await fetch(`${baseIdp}/accounts`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: cleanEmail,
        displayName: params.displayName,
        emailVerified: false
      }),
      signal: AbortSignal.timeout(6000)
    });
    if (signUpRes.ok) {
      const created = (await signUpRes.json()) as { localId?: string };
      if (created.localId) {
        uid = created.localId;
      }
    }
  }

  if (!uid) {
    // Deterministic fallback UID only when Identity Toolkit is mocked/unreachable after lookup
    uid = `owner_${(await sha256ShortHex(cleanEmail)).slice(0, 20)}`;
  }

  // 3. Trigger official Firebase password-setup / invite link (never create/share passwords)
  let inviteEmailSent = false;
  if (!existed) {
    try {
      const oobRes = await fetch(`${baseIdp}/accounts:sendOobCode`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          requestType: 'PASSWORD_RESET',
          email: cleanEmail
        }),
        signal: AbortSignal.timeout(6000)
      });
      inviteEmailSent = oobRes.ok;
    } catch {
      inviteEmailSent = false;
    }
  }

  return { uid, existed, inviteEmailSent };
}

export async function handleAdminManualRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/admin/manual-customers/lookup?email=...
  if (url.pathname === '/api/admin/manual-customers/lookup' && request.method === 'GET') {
    const email = (url.searchParams.get('email') || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return errorResponse('INVALID_EMAIL', 'Valid owner email is required.', 400);
    }

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);

    const readAuth = adminAuthHeader || ctx.authHeader;
    const owners = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'owners',
      field: 'email',
      value: email,
      limit: 1,
      authHeader: readAuth
    }).catch(() => []);

    return jsonResponse({
      found: owners.length > 0,
      owner: owners[0] || null
    });
  }

  // POST /api/admin/manual-customers/onboard — Single Atomic Server Transaction + MFA + Invite
  if (url.pathname === '/api/admin/manual-customers/onboard' && request.method === 'POST') {
    const mfaErr = await requireSuperAdminMfa(ctx);
    if (mfaErr) return mfaErr;

    const parsed = await parseValidatedBody(request, ManualOnboardSchema);
    if (!parsed.ok) return parsed.response;

    const { owner, shop, payment } = parsed.data;
    if (!isValidGoogleReviewDestination(shop.googleReviewUrl)) {
      return errorResponse(
        'INVALID_GOOGLE_URL',
        'Google Review URL must be an official HTTPS Google Maps / g.page review link.',
        400
      );
    }

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);

    if (!adminAuthHeader) {
      return errorResponse(
        'SERVER_CREDENTIALS_REQUIRED',
        'Firebase Admin Service Account is required for atomic manual onboarding.',
        503
      );
    }

    // Configurable second-admin approval threshold (default ₹10,000)
    const approvalThreshold = Number(env.MANUAL_APPROVAL_THRESHOLD || 10000);
    if (
      Number.isFinite(approvalThreshold) &&
      payment.amount > approvalThreshold &&
      (!payment.secondAdminApprovedBy ||
        payment.secondAdminApprovedBy.toLowerCase().trim() === (ctx.authUser?.email || '').toLowerCase())
    ) {
      return errorResponse(
        'SECOND_ADMIN_APPROVAL_REQUIRED',
        `Manual payments above ₹${approvalThreshold.toLocaleString('en-IN')} require approval from a second Super Admin.`,
        400
      );
    }

    const refNormalized = payment.referenceNumber.trim().toUpperCase().replace(/\s+/g, '');
    const refHash = await sha256ShortHex(`${payment.mode}:${refNormalized}`);

    // Duplicate reference check (also enforced atomically by payment_references mustNotExist)
    const existingRef = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'payment_references',
      docId: refHash,
      authHeader: adminAuthHeader
    }).catch(() => null);

    if (existingRef) {
      return errorResponse(
        'DUPLICATE_PAYMENT_REFERENCE',
        `Payment reference "${payment.referenceNumber}" has already been recorded.`,
        409
      );
    }

    const ownerInfo = await ensureOwnerWithInvite({
      projectId: ctx.projectId,
      adminAuthHeader,
      email: owner.email,
      displayName: owner.name
    });

    const suffix = crypto.randomUUID().replace(/-/g, '').substring(0, 8);
    const shopId = `shop_${ownerInfo.uid.substring(0, 6)}_${suffix}`;
    const uniqueCode = await allocateUniqueShopQrSlug(ctx, {
      businessName: shop.businessName,
      excludeBusinessId: shopId
    });
    const qrId = `qr_${suffix}`;
    const paymentId = `man_pay_${Date.now()}_${suffix}`;
    const subscriptionId = `sub_${paymentId}`;
    const invoiceId = `inv_${paymentId}`;
    const auditId = `audit_${Date.now()}_${suffix}`;
    const planId =
      payment.durationDays === 365
        ? 'qorbiq_12_months'
        : payment.durationDays === 180
          ? 'qorbiq_6_months'
          : payment.durationDays === 30
            ? 'qorbiq_1_month'
            : `qorbiq_custom_${payment.durationDays}d`;
    const planLabel =
      payment.durationDays === 365
        ? '12 Months'
        : payment.durationDays === 180
          ? '6 Months'
          : payment.durationDays === 30
            ? '1 Month'
            : `${payment.durationDays} Days`;
    const planName = `Qorbiq AI – ${planLabel} (Manual)`;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const startMs = payment.startDate && Number.isFinite(Date.parse(payment.startDate))
      ? Date.parse(payment.startDate)
      : nowMs;
    const startDateIso = new Date(startMs).toISOString();
    const validUntilIso = new Date(startMs + payment.durationDays * 86_400_000).toISOString();

    const counterDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'counters',
      docId: 'invoices',
      authHeader: adminAuthHeader
    }).catch(() => null);

    const prevSeq =
      typeof counterDoc?.lastNumber === 'number' && Number.isFinite(counterDoc.lastNumber)
        ? counterDoc.lastNumber
        : 0;
    const nextSeq = prevSeq + 1;
    const year = new Date(nowMs).getUTCFullYear();
    const invoiceNumber = `QOR-${year}-${String(nextSeq).padStart(4, '0')}`;

    const gstAmount = payment.gstApplicable
      ? Number(((payment.amount * payment.gstRatePct) / (100 + payment.gstRatePct)).toFixed(2))
      : 0;
    const baseAmount = Number((payment.amount - gstAmount).toFixed(2));
    const dynamicUrl = `https://qorbiqai.com/r/${uniqueCode}`;

    const writes: AtomicWriteOperation[] = [
      {
        collectionPath: 'payment_references',
        docId: refHash,
        mustNotExist: true,
        data: {
          refHash,
          mode: payment.mode,
          referenceNumber: payment.referenceNumber,
          paymentId,
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'owners',
        docId: ownerInfo.uid,
        data: {
          uid: ownerInfo.uid,
          fullName: owner.name,
          email: owner.email.toLowerCase(),
          mobile: owner.phone,
          role: 'BUSINESS_OWNER',
          accountStatus: 'ACTIVE',
          profileCompleted: true,
          inviteEmailSent: ownerInfo.inviteEmailSent,
          updatedAt: nowIso,
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'businesses',
        docId: shopId,
        mustNotExist: true,
        data: {
          id: shopId,
          shopId,
          ownerUid: ownerInfo.uid,
          ownerId: ownerInfo.uid,
          businessName: shop.businessName,
          shopName: shop.businessName,
          category: shop.category,
          address: shop.address,
          city: shop.city || '',
          state: shop.state || '',
          pincode: shop.pincode || '',
          googleReviewUrl: shop.googleReviewUrl,
          logoUrl: shop.logoUrl || '',
          supportedLanguages: shop.supportedLanguages,
          topics: shop.topics || [],
          uniqueQrCode: uniqueCode,
          dynamicQrUrl: dynamicUrl,
          planId,
          subscriptionId,
          amountPaid: payment.amount,
          currency: 'INR',
          billingType: 'Manual One-Time Payment',
          durationDays: payment.durationDays,
          validUntil: validUntilIso,
          status: 'ACTIVE',
          subscriptionStatus: 'ACTIVE',
          paymentStatus: 'paid',
          onboardingStatus: 'COMPLETED',
          onboardingCompleted: true,
          qrStatus: 'ACTIVE',
          nfcStatus: 'ACTIVE',
          createdAt: nowIso,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'public_qr_configs',
        docId: uniqueCode,
        mustNotExist: true,
        data: {
          uniqueCode,
          businessId: shopId,
          ownerUid: ownerInfo.uid,
          businessName: shop.businessName,
          category: shop.category,
          googleReviewUrl: shop.googleReviewUrl,
          dynamicUrl,
          status: 'ACTIVE',
          nfcStatus: 'ACTIVE',
          routingMode: 'AI_ASSISTANCE_PAGE',
          createdAt: nowIso,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'qr_codes',
        docId: qrId,
        mustNotExist: true,
        data: {
          id: qrId,
          businessId: shopId,
          ownerUid: ownerInfo.uid,
          name: 'Primary Dynamic Stand',
          label: 'Primary Dynamic Stand',
          uniqueCode,
          destinationUrl: shop.googleReviewUrl,
          routePath: `/r/${uniqueCode}`,
          status: 'ACTIVE',
          scanCount: 0,
          scansCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'payments',
        docId: paymentId,
        mustNotExist: true,
        data: {
          id: paymentId,
          paymentId,
          orderId: paymentId,
          type: 'manual',
          paymentType: 'manual',
          gateway: 'MANUAL',
          mode: payment.mode,
          referenceNumber: payment.referenceNumber,
          proofUrl: payment.proofUrl || '',
          reason: payment.reason,
          immutable: true,
          userId: ownerInfo.uid,
          ownerUid: ownerInfo.uid,
          customerName: owner.name,
          customerEmail: owner.email.toLowerCase(),
          businessId: shopId,
          shopId,
          businessName: shop.businessName,
          planId,
          planName,
          amount: payment.amount,
          baseAmount,
          gstAmount,
          taxApplicable: payment.gstApplicable,
          currency: 'INR',
          status: 'PAID',
          paymentDate: payment.paymentDate,
          accessStart: startDateIso,
          accessExpiry: validUntilIso,
          salesEmployeeId: payment.salesEmployeeId || '',
          salesEmployeeName: payment.salesEmployeeName || '',
          secondAdminApprovedBy: payment.secondAdminApprovedBy || '',
          createdByAdminUid: ctx.authUser?.uid || '',
          createdByAdminEmail: ctx.authUser?.email || '',
          verifiedAt: nowIso,
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'subscriptions',
        docId: subscriptionId,
        mustNotExist: true,
        data: {
          id: subscriptionId,
          subscriptionId,
          orderId: paymentId,
          ownerId: ownerInfo.uid,
          ownerUid: ownerInfo.uid,
          userId: ownerInfo.uid,
          businessId: shopId,
          shopId,
          planId,
          planName,
          amountPaid: payment.amount,
          currency: 'INR',
          billingType: 'Manual One-Time Payment',
          paymentSource: 'manual',
          paymentStatus: 'PAID',
          mandateStatus: 'NONE',
          subscriptionStatus: 'ACTIVE',
          accessStatus: 'ACTIVE',
          autoRenew: false,
          renewal: 'Manual',
          durationDays: payment.durationDays,
          status: 'ACTIVE',
          startDate: startDateIso,
          paidThroughDate: validUntilIso,
          validUntil: validUntilIso,
          createdAt: nowIso,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'customer_entitlements',
        docId: `ent_${shopId}`,
        data: {
          id: `ent_${shopId}`,
          ownerId: ownerInfo.uid,
          ownerUid: ownerInfo.uid,
          businessId: shopId,
          subscriptionId,
          paymentSource: 'manual',
          subscriptionStatus: 'ACTIVE',
          mandateStatus: 'NONE',
          paymentStatus: 'PAID',
          accessStatus: 'ACTIVE',
          paidThroughDate: validUntilIso,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'invoices',
        docId: invoiceId,
        mustNotExist: true,
        data: {
          id: invoiceId,
          invoiceNumber,
          documentType: 'INVOICE',
          paymentType: 'manual',
          immutable: true,
          orderId: paymentId,
          paymentId,
          subscriptionId,
          userId: ownerInfo.uid,
          ownerUid: ownerInfo.uid,
          customerName: owner.name,
          customerEmail: owner.email.toLowerCase(),
          businessId: shopId,
          shopId,
          businessName: shop.businessName,
          planId,
          planName,
          amount: payment.amount,
          baseAmount,
          taxAmount: gstAmount,
          totalAmount: payment.amount,
          taxApplicable: payment.gstApplicable,
          currency: 'INR',
          status: 'PAID',
          billingType: 'Manual One-Time Payment',
          durationDays: payment.durationDays,
          validUntil: validUntilIso,
          description: `${planName} — ${payment.durationDays} Days Access (Ref: ${payment.referenceNumber})`,
          issuedAt: nowIso,
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'counters',
        docId: 'invoices',
        data: {
          lastNumber: nextSeq,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'audit_logs',
        docId: auditId,
        mustNotExist: true,
        data: {
          id: auditId,
          action: 'MANUAL_CUSTOMER_ONBOARDED',
          actorUid: ctx.authUser?.uid || '',
          actorEmail: ctx.authUser?.email || '',
          reason: payment.reason,
          targetCollection: 'businesses',
          targetId: shopId,
          metadata: JSON.stringify({
            ownerUid: ownerInfo.uid,
            paymentId,
            invoiceNumber,
            amount: payment.amount,
            mode: payment.mode,
            referenceNumber: payment.referenceNumber
          }),
          createdAt: nowIso
        }
      }
    ];

    try {
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        writes,
        authHeader: adminAuthHeader
      });
    } catch (err: unknown) {
      if (err instanceof FirestoreConflictError) {
        return errorResponse(
          'DUPLICATE_PAYMENT_REFERENCE',
          'Duplicate payment reference or conflicting resource detected.',
          409
        );
      }
      return errorResponse(
        'MANUAL_ONBOARD_FAILED',
        err instanceof Error ? err.message : 'Atomic manual onboarding transaction failed.',
        502
      );
    }

    return jsonResponse(
      {
        success: true,
        ownerUid: ownerInfo.uid,
        ownerExisted: ownerInfo.existed,
        inviteEmailSent: ownerInfo.inviteEmailSent,
        shopId,
        uniqueCode,
        dynamicUrl,
        paymentId,
        subscriptionId,
        invoiceId,
        invoiceNumber,
        validUntil: validUntilIso,
        amount: payment.amount,
        baseAmount,
        gstAmount
      },
      201
    );
  }

  // Immutable guard: manual payment records CANNOT be edited or deleted directly
  const paymentDocMatch = url.pathname.match(/^\/api\/admin\/payments\/([^/]+)$/);
  if (
    paymentDocMatch &&
    (request.method === 'PUT' || request.method === 'PATCH' || request.method === 'DELETE')
  ) {
    return errorResponse(
      'IMMUTABLE_PAYMENT_RECORD',
      'Manual and verified payment records cannot be edited or deleted. Corrections require reversal with a credit note.',
      403
    );
  }

  // POST /api/admin/payments/:id/reverse — Reversal + Credit Note (atomic)
  const reverseMatch = url.pathname.match(/^\/api\/admin\/payments\/([^/]+)\/reverse$/);
  if (reverseMatch && request.method === 'POST') {
    const mfaErr = await requireSuperAdminMfa(ctx);
    if (mfaErr) return mfaErr;

    const paymentId = decodeURIComponent(reverseMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminReversePaymentSchema);
    if (!parsed.ok) return parsed.response;

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    if (!adminAuthHeader) {
      return errorResponse('SERVER_CREDENTIALS_REQUIRED', 'Admin credentials required for reversal.', 503);
    }

    const paymentDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'payments',
      docId: paymentId,
      authHeader: adminAuthHeader
    }).catch(() => null);

    if (!paymentDoc) {
      return errorResponse('PAYMENT_NOT_FOUND', 'Payment record not found.', 404);
    }
    if (paymentDoc.status === 'REVERSED' || paymentDoc.status === 'REFUNDED') {
      return errorResponse('ALREADY_REVERSED', 'This payment has already been reversed.', 409);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const suffix = crypto.randomUUID().replace(/-/g, '').substring(0, 8);
    const creditCounter = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'counters',
      docId: 'credit_notes',
      authHeader: adminAuthHeader
    }).catch(() => null);
    const nextSeq =
      (typeof creditCounter?.lastNumber === 'number' && Number.isFinite(creditCounter.lastNumber)
        ? creditCounter.lastNumber
        : 0) + 1;
    const year = new Date(nowMs).getUTCFullYear();
    const creditNoteNumber = `CN-${year}-${String(nextSeq).padStart(4, '0')}`;
    const creditNoteId = `cn_${paymentId}`;
    const invoiceId = typeof paymentDoc.invoiceId === 'string' && paymentDoc.invoiceId
      ? paymentDoc.invoiceId
      : `inv_${paymentId}`;
    const origAmount = Number(paymentDoc.amount || 0);
    const origTax = Number(paymentDoc.gstAmount || 0);

    const existingInv = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'invoices',
      docId: invoiceId,
      authHeader: adminAuthHeader
    }).catch(() => null);

    const writes: AtomicWriteOperation[] = [
      {
        collectionPath: 'payments',
        docId: paymentId,
        data: {
          ...paymentDoc,
          status: 'REVERSED',
          reversalReason: parsed.data.reason,
          reversedByAdminUid: ctx.authUser?.uid || '',
          reversedByAdminEmail: ctx.authUser?.email || '',
          reversedAt: nowIso,
          creditNoteId,
          creditNoteNumber,
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'credit_notes',
        docId: creditNoteId,
        mustNotExist: true,
        data: {
          id: creditNoteId,
          creditNoteNumber,
          originalPaymentId: paymentId,
          originalInvoiceId: invoiceId,
          originalInvoiceNumber: String(existingInv?.invoiceNumber || ''),
          userId: String(paymentDoc.userId || paymentDoc.ownerUid || ''),
          ownerUid: String(paymentDoc.ownerUid || paymentDoc.userId || ''),
          businessId: String(paymentDoc.businessId || paymentDoc.shopId || ''),
          amount: -origAmount,
          taxAmount: -origTax,
          currency: String(paymentDoc.currency || 'INR'),
          reason: parsed.data.reason,
          adminUid: ctx.authUser?.uid || '',
          adminEmail: ctx.authUser?.email || '',
          issuedAt: nowIso,
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'counters',
        docId: 'credit_notes',
        data: { lastNumber: nextSeq, updatedAt: nowIso }
      },
      {
        collectionPath: 'audit_logs',
        docId: `audit_rev_${Date.now()}_${suffix}`,
        mustNotExist: true,
        data: {
          id: `audit_rev_${Date.now()}_${suffix}`,
          action: 'PAYMENT_REVERSED_CREDIT_NOTE',
          actorUid: ctx.authUser?.uid || '',
          actorEmail: ctx.authUser?.email || '',
          reason: parsed.data.reason,
          targetCollection: 'payments',
          targetId: paymentId,
          metadata: JSON.stringify({ creditNoteNumber, creditNoteId, originalAmount: origAmount }),
          createdAt: nowIso
        }
      }
    ];

    if (existingInv) {
      writes.push({
        collectionPath: 'invoices',
        docId: invoiceId,
        data: {
          ...existingInv,
          status: 'CANCELLED',
          creditNoteNumber,
          cancellationReason: parsed.data.reason,
          updatedAt: nowIso
        }
      });
    }

    await commitFirestoreWrites({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      writes,
      authHeader: adminAuthHeader
    });

    return jsonResponse({
      success: true,
      paymentId,
      status: 'REVERSED',
      creditNoteId,
      creditNoteNumber
    });
  }

  // POST /api/admin/businesses/:id/extend — Extend validity
  const extendMatch = url.pathname.match(/^\/api\/admin\/businesses\/([^/]+)\/extend$/);
  if (extendMatch && request.method === 'POST') {
    const mfaErr = await requireSuperAdminMfa(ctx);
    if (mfaErr) return mfaErr;

    const bizId = decodeURIComponent(extendMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminExtendShopSchema);
    if (!parsed.ok) return parsed.response;

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const authHdr = adminAuthHeader || ctx.authHeader;

    const existingBiz = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: bizId,
      authHeader: authHdr
    }).catch(() => null);

    if (!existingBiz) {
      return errorResponse('BUSINESS_NOT_FOUND', 'Shop not found.', 404);
    }

    const nowMs = Date.now();
    const curValid =
      typeof existingBiz.validUntil === 'string' ? Date.parse(existingBiz.validUntil) : 0;
    const baseMs = Number.isFinite(curValid) && curValid > nowMs ? curValid : nowMs;
    const nextValidUntil = new Date(baseMs + parsed.data.days * 86_400_000).toISOString();
    const nowIso = new Date(nowMs).toISOString();

    await patchFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: bizId,
      data: {
        validUntil: nextValidUntil,
        status: 'ACTIVE',
        subscriptionStatus: 'ACTIVE',
        updatedAt: nowIso
      },
      authHeader: authHdr
    });

    const auditId = `audit_ext_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').substring(0, 6)}`;
    if (adminAuthHeader) {
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: adminAuthHeader,
        writes: [
          {
            collectionPath: 'audit_logs',
            docId: auditId,
            mustNotExist: true,
            data: {
              id: auditId,
              action: 'SHOP_VALIDITY_EXTENDED',
              actorUid: ctx.authUser?.uid || '',
              actorEmail: ctx.authUser?.email || '',
              reason: parsed.data.reason,
              targetCollection: 'businesses',
              targetId: bizId,
              metadata: JSON.stringify({ addedDays: parsed.data.days, validUntil: nextValidUntil }),
              createdAt: nowIso
            }
          }
        ]
      }).catch(() => undefined);
    }

    return jsonResponse({
      success: true,
      businessId: bizId,
      validUntil: nextValidUntil,
      addedDays: parsed.data.days
    });
  }

  // POST /api/admin/businesses/:id/reissue-qr — Reissue physical stand keeping exact same uniqueCode
  const reissueMatch = url.pathname.match(/^\/api\/admin\/businesses\/([^/]+)\/reissue-qr$/);
  if (reissueMatch && request.method === 'POST') {
    const bizId = decodeURIComponent(reissueMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminReissueQrSchema);
    if (!parsed.ok) return parsed.response;

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const authHdr = adminAuthHeader || ctx.authHeader;

    const existingBiz = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: bizId,
      authHeader: authHdr
    }).catch(() => null);

    if (!existingBiz) {
      return errorResponse('BUSINESS_NOT_FOUND', 'Shop not found.', 404);
    }

    const existingCode =
      typeof existingBiz.uniqueQrCode === 'string' && existingBiz.uniqueQrCode
        ? existingBiz.uniqueQrCode
        : `code_${bizId.replace('biz_', '').substring(0, 8)}`;
    const nowIso = new Date().toISOString();
    const reissueCount = Number(existingBiz.qrReissueCount || 0) + 1;

    await patchFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: bizId,
      data: {
        uniqueQrCode: existingCode,
        qrReissueCount: reissueCount,
        lastReissuedAt: nowIso,
        updatedAt: nowIso
      },
      authHeader: authHdr
    });

    return jsonResponse({
      success: true,
      businessId: bizId,
      uniqueCode: existingCode,
      dynamicUrl: `https://qorbiqai.com/r/${existingCode}`,
      reissueCount,
      message: 'Stand reissued with the exact same permanent QR code.'
    });
  }

  return null;
}
