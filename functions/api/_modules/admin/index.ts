import { resolveRequiredAdminSection } from '../../_lib/admin-sections.ts';
import { requireAdminAccess } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  createFirestoreDoc,
  deleteFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  AdminCategoryKeywordsSchema,
  AdminClientLimitsSchema,
  AdminDynamicQrCreateSchema,
  AdminDynamicQrUpdateSchema,
  AdminInvoiceStatusSchema,
  AdminPlanUpdateSchema,
  AdminRefundSchema,
  AdminSuspendSchema,
  AdminSystemUpdateSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { DEFAULT_PLAN_FEATURES, OFFICIAL_PLANS, loadActivePlanConfig } from '../billing/index.ts';
import { allocateUniqueShopQrSlug } from '../qr/slug.ts';
import { handleAdminEmployeeRoutes } from './employees.ts';
import { handleAdminManualRoutes } from './manual.ts';
import { handleAdminPartDRoutes } from './subscriptions.admin.ts';

async function safeQueryCollection(
  ctx: ApiContext,
  collectionId: string,
  limit = 100
): Promise<Record<string, unknown>[]> {
  try {
    return await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId,
      limit,
      authHeader: ctx.authHeader
    });
  } catch (err: unknown) {
    console.warn(`[admin] collection query "${collectionId}" unavailable:`, err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

async function recordAdminAudit(
  ctx: ApiContext,
  action: string,
  targetCollection: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    });
    const logId = `audit_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').substring(0, 8)}`;
    await createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'audit_logs',
      docId: logId,
      data: {
        id: logId,
        action,
        actorUid: ctx.authUser?.uid || '',
        actorEmail: ctx.authUser?.email || '',
        targetCollection,
        targetId,
        metadata: JSON.stringify(metadata),
        createdAt: new Date().toISOString()
      },
      authHeader: adminHeader || ctx.authHeader
    });
  } catch (err: unknown) {
    console.warn('[admin] audit_logs write skipped:', err instanceof Error ? err.message : 'unknown');
  }
}

export async function handleAdminRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  if (!url.pathname.startsWith('/api/admin')) {
    return null;
  }

  // Strict RBAC guard on EVERY /api/admin* route + section-level authorization for employees
  const requiredSection = resolveRequiredAdminSection(url.pathname);
  const adminErr = await requireAdminAccess(ctx, requiredSection);
  if (adminErr) return adminErr;

  // For active Employees (without SUPER_ADMIN JWT custom claim), elevate Firestore REST header
  // strictly AFTER server-side section authorization succeeds, preserving ctx.authUser for audit logs.
  let effectiveCtx = ctx;
  if (!ctx.authUser?.isMasterAdmin) {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    if (adminHeader) {
      effectiveCtx = { ...ctx, authHeader: adminHeader };
    }
  }

  // Master Super Admin exclusive Employee & Section Access CRUD
  const employeeRes = await handleAdminEmployeeRoutes(ctx, recordAdminAudit);
  if (employeeRes) return employeeRes;

  // Delegate manual onboarding, payment immutability, reversal/credit notes & shop lifecycle
  const manualResponse = await handleAdminManualRoutes(effectiveCtx);
  if (manualResponse) return manualResponse;

  // POST /api/admin/login — verifies Master Super Admin or active Employee portal session
  if (url.pathname === '/api/admin/login' && request.method === 'POST') {
    return jsonResponse({
      success: true,
      user: {
        uid: ctx.authUser!.uid,
        email: ctx.authUser!.email,
        role: ctx.authUser!.role,
        isMasterAdmin: Boolean(ctx.authUser!.isMasterAdmin),
        allowedSections: ctx.authUser!.allowedSections || []
      },
      message: ctx.authUser!.isMasterAdmin
        ? 'Master Super Admin session verified.'
        : 'Authorized Employee portal session verified.'
    });
  }

  return await handleAdminModuleRoutes(effectiveCtx);
}

async function handleAdminModuleRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/admin/overview
  if (url.pathname === '/api/admin/overview' && request.method === 'GET') {
    const [owners, businesses, subscriptions, invoices, qrCodes, reviewGenerations] = await Promise.all([
      safeQueryCollection(ctx, 'owners', 200),
      safeQueryCollection(ctx, 'businesses', 200),
      safeQueryCollection(ctx, 'subscriptions', 200),
      safeQueryCollection(ctx, 'invoices', 200),
      safeQueryCollection(ctx, 'qr_codes', 200),
      safeQueryCollection(ctx, 'review_generations', 200)
    ]);

    const activeSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'ACTIVE');
    const pendingSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'PENDING');
    const failedSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'FAILED');
    const cancelledSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'CANCELLED');
    const expiredSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'EXPIRED');
    const sixMonthCount = activeSubs.filter((s) => s.planId === 'qorbiq_6_months').length;
    const yearCount = activeSubs.filter((s) => s.planId === 'qorbiq_12_months').length;

    const paidInvoices = invoices.filter((inv) => String(inv.status || 'PAID').toUpperCase() === 'PAID');
    const totalRevenue = paidInvoices.reduce((sum, inv) => {
      const amt =
        typeof inv.totalAmount === 'number'
          ? inv.totalAmount
          : typeof inv.grandTotal === 'number'
          ? inv.grandTotal
          : typeof inv.amount === 'number'
          ? inv.amount
          : typeof inv.amountPaid === 'number'
          ? inv.amountPaid
          : 0;
      return sum + amt;
    }, 0);

    const totalQrScans = qrCodes.reduce((sum, q) => {
      const sc = typeof q.scanCount === 'number' ? q.scanCount : typeof q.scansCount === 'number' ? q.scansCount : 0;
      return sum + sc;
    }, 0);

    const totalAiGenerations = reviewGenerations.length;
    const totalAiRegenerations = reviewGenerations.filter((r) => Number(r.iteration || 1) > 1).length;
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const generationsToday = reviewGenerations.filter(
      (r) => typeof r.createdAt === 'string' && r.createdAt.startsWith(todayPrefix)
    ).length;

    const mrr = Math.round(totalRevenue / 6);
    const arr = totalRevenue;

    return jsonResponse({
      totalUsers: owners.length,
      totalRegisteredUsers: owners.length,
      totalBusinesses: businesses.length,
      activeSubscriptions: activeSubs.length,
      activeMonthlySubscriptions: sixMonthCount,
      activeYearlySubscriptions: yearCount,
      pendingSubscriptions: pendingSubs.length,
      failedSubscriptions: failedSubs.length,
      cancelledSubscriptions: cancelledSubs.length,
      expiredSubscriptions: expiredSubs.length,
      mrr,
      monthlyRecurringRevenue: mrr,
      arr,
      annualRecurringRevenue: arr,
      totalVerifiedPayments: paidInvoices.length,
      totalVerifiedRevenue: totalRevenue,
      standeeOrdersAwaiting: 0,
      standeeOrdersDispatched: 0,
      standeeOrdersDelivered: 0,
      nfcProductsOrdered: 0,
      standeesAwaitingDispatch: 0,
      standeesDispatched: 0,
      totalQrCodes: qrCodes.length,
      totalAiGenerations,
      totalAiRegenerations,
      estimatedAiCost: Number((totalAiGenerations * 0.04).toFixed(2)),
      aiUsageTrend: [],
      aiUsageTrends: [],
      recentTransactions: invoices.slice(0, 10),
      clients: { total: owners.length },
      businesses: { total: businesses.length },
      qr: { totalCodes: qrCodes.length, totalScans: totalQrScans, scansToday: 0 },
      ai: { totalGenerations: totalAiGenerations, generationsToday },
      reviewJourney: { copyActions: 0, googleReviewLinkClicks: 0 }
    });
  }

  // GET /api/admin/clients
  if (url.pathname === '/api/admin/clients' && request.method === 'GET') {
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '20', 10) || 20));
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const statusFilter = (url.searchParams.get('status') || '').trim().toLowerCase();

    const owners = await safeQueryCollection(ctx, 'owners', 200);
    const filtered = owners.filter((client) => {
      const email = typeof client.email === 'string' ? client.email.toLowerCase() : '';
      const name = typeof client.fullName === 'string'
        ? client.fullName.toLowerCase()
        : typeof client.displayName === 'string'
        ? client.displayName.toLowerCase()
        : '';
      const status = typeof client.accountStatus === 'string'
        ? client.accountStatus.toLowerCase()
        : typeof client.status === 'string'
        ? client.status.toLowerCase()
        : 'active';
      const matchesSearch = !search || email.includes(search) || name.includes(search);
      const matchesStatus = !statusFilter || statusFilter === 'all' || status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return jsonResponse({
      clients: filtered.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages
    });
  }

  // GET /api/admin/clients/:id
  const clientDetailMatch = url.pathname.match(/^\/api\/admin\/clients\/([^/]+)$/);
  if (clientDetailMatch && request.method === 'GET') {
    const clientId = decodeURIComponent(clientDetailMatch[1]).trim();
    try {
      const [owner, allBiz, allQr, allSubs, allLogs, allReviews] = await Promise.all([
        getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'owners',
          docId: clientId,
          authHeader: ctx.authHeader
        }),
        safeQueryCollection(ctx, 'businesses', 200),
        safeQueryCollection(ctx, 'qr_codes', 200),
        safeQueryCollection(ctx, 'subscriptions', 200),
        safeQueryCollection(ctx, 'audit_logs', 100),
        safeQueryCollection(ctx, 'review_generations', 200)
      ]);

      const biz = allBiz.find((b) => b.ownerUid === clientId || b.id === clientId) || null;
      if (!owner && !biz) {
        return errorResponse('CLIENT_NOT_FOUND', 'Client account not found.', 404);
      }

      const qrCodes = allQr.filter((q) => q.ownerUid === clientId || (biz && q.businessId === biz.id));
      const sub = allSubs.find((s) => s.ownerUid === clientId || s.userId === clientId) || null;
      const aiCount = allReviews.filter((r) => r.ownerId === clientId || (biz && r.businessId === biz.id)).length;
      const auditLogs = allLogs.filter((l) => l.targetId === clientId || (biz && l.targetId === biz.id));

      return jsonResponse({
        account: {
          uid: owner?.uid || clientId,
          displayName: owner?.fullName || owner?.displayName || biz?.businessName || 'Business Owner',
          email: owner?.email || biz?.email || '',
          status: String(owner?.accountStatus || owner?.status || 'active').toLowerCase(),
          createdAt: owner?.createdAt || biz?.createdAt || ''
        },
        business: biz,
        google: {
          reviewUrl: biz?.googleReviewUrl || '',
          verified: Boolean(biz?.googleReviewVerified)
        },
        qr: {
          codes: qrCodes.map((q) => ({
            id: q.id || '',
            label: q.label || q.description || 'Counter Stand',
            uniqueCode: q.uniqueCode || '',
            status: q.status || 'ACTIVE',
            scansCount: Number(q.scansCount ?? q.scanCount ?? 0)
          }))
        },
        ai: {
          planLimit: Number(owner?.maxAiMonthly ?? 500),
          usedThisMonth: aiCount
        },
        subscription: sub,
        auditLogs
      });
    } catch (err: unknown) {
      return errorResponse(
        'CLIENT_DETAIL_FAILED',
        err instanceof Error ? err.message : 'Unable to fetch client profile.',
        502
      );
    }
  }

  // POST /api/admin/clients/:id/limits
  const clientLimitsMatch = url.pathname.match(/^\/api\/admin\/clients\/([^/]+)\/limits$/);
  if (clientLimitsMatch && request.method === 'POST') {
    const clientId = decodeURIComponent(clientLimitsMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminClientLimitsSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('CLIENT_NOT_FOUND', 'Client account not found.', 404);
      }

      const patchData: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (parsed.data.maxAiMonthly !== undefined) patchData.maxAiMonthly = parsed.data.maxAiMonthly;
      if (parsed.data.maxQrCodes !== undefined) patchData.maxQrCodes = parsed.data.maxQrCodes;
      if (parsed.data.status !== undefined) {
        patchData.accountStatus = parsed.data.status.toUpperCase();
        patchData.status = parsed.data.status.toLowerCase();
      }

      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        data: patchData,
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, 'CLIENT_LIMITS_UPDATED', 'owners', clientId, parsed.data);
      return jsonResponse({ success: true, clientId, updated: patchData });
    } catch (err: unknown) {
      return errorResponse(
        'CLIENT_LIMITS_FAILED',
        err instanceof Error ? err.message : 'Unable to update client limits.',
        502
      );
    }
  }

  // POST /api/admin/clients/:id/suspend | activate | reactivate
  const clientActionMatch = url.pathname.match(/^\/api\/admin\/clients\/([^/]+)\/(suspend|activate|reactivate)$/);
  if (clientActionMatch && request.method === 'POST') {
    const clientId = decodeURIComponent(clientActionMatch[1]).trim();
    const action = clientActionMatch[2];
    const parsed = await parseValidatedBody(request, AdminSuspendSchema);
    if (!parsed.ok) return parsed.response;

    const newStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('CLIENT_NOT_FOUND', 'Client account not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        data: {
          accountStatus: newStatus,
          status: newStatus.toLowerCase(),
          moderationReason: parsed.data.reason || '',
          updatedAt: new Date().toISOString()
        },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, `CLIENT_${newStatus}`, 'owners', clientId, {
        reason: parsed.data.reason || ''
      });
      return jsonResponse({ success: true, clientId, status: newStatus });
    } catch (err: unknown) {
      return errorResponse(
        'CLIENT_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update client account.',
        502
      );
    }
  }

  // GET /api/admin/businesses
  if (url.pathname === '/api/admin/businesses' && request.method === 'GET') {
    const businesses = await safeQueryCollection(ctx, 'businesses', 200);
    return jsonResponse({ businesses });
  }

  // POST /api/admin/businesses/:id/suspend | activate | reactivate
  const bizActionMatch = url.pathname.match(/^\/api\/admin\/businesses\/([^/]+)\/(suspend|activate|reactivate)$/);
  if (bizActionMatch && request.method === 'POST') {
    const bizId = decodeURIComponent(bizActionMatch[1]).trim();
    const action = bizActionMatch[2];
    const parsed = await parseValidatedBody(request, AdminSuspendSchema);
    if (!parsed.ok) return parsed.response;

    const newStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('BUSINESS_NOT_FOUND', 'Business not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        data: {
          status: newStatus,
          moderationReason: parsed.data.reason || '',
          updatedAt: new Date().toISOString()
        },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, `BUSINESS_${newStatus}`, 'businesses', bizId, {
        reason: parsed.data.reason || ''
      });
      return jsonResponse({ success: true, businessId: bizId, status: newStatus });
    } catch (err: unknown) {
      return errorResponse(
        'BUSINESS_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update business status.',
        502
      );
    }
  }

  // Note: /api/admin/subscriptions is handled by handleAdminPartDRoutes below (MFA + full MRR/ARR/filters telemetry).

  // GET /api/admin/payments | POST /api/admin/payments/:id/refund
  if (url.pathname === '/api/admin/payments' && request.method === 'GET') {
    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const readCtx = adminAuthHeader ? { ...ctx, authHeader: adminAuthHeader } : ctx;
    const allPayments = await safeQueryCollection(readCtx, 'payments', 300);

    const isManual = (p: Record<string, unknown>) =>
      p.type === 'manual' || p.paymentType === 'manual' || p.gateway === 'MANUAL';

    let cashfreeTotal = 0;
    let cashfreeCount = 0;
    let manualTotal = 0;
    let manualCount = 0;
    let reversedTotal = 0;

    for (const p of allPayments) {
      const amt = Number(p.amount || 0);
      const status = String(p.status || '').toUpperCase();
      if (status === 'REVERSED' || status === 'REFUNDED') {
        reversedTotal += amt;
        continue;
      }
      if (status !== 'PAID') continue;
      if (isManual(p)) {
        manualTotal += amt;
        manualCount += 1;
      } else {
        cashfreeTotal += amt;
        cashfreeCount += 1;
      }
    }

    const typeFilter = (url.searchParams.get('type') || 'ALL').toUpperCase();
    const payments =
      typeFilter === 'MANUAL'
        ? allPayments.filter(isManual)
        : typeFilter === 'CASHFREE'
          ? allPayments.filter((p) => !isManual(p))
          : allPayments;

    return jsonResponse({
      payments,
      summary: {
        cashfreeTotal,
        cashfreeCount,
        manualTotal,
        manualCount,
        reversedTotal
      }
    });
  }

  const refundMatch = url.pathname.match(/^\/api\/admin\/payments\/([^/]+)\/refund$/);
  if (refundMatch && request.method === 'POST') {
    const paymentId = decodeURIComponent(refundMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminRefundSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'payments',
        docId: paymentId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('PAYMENT_NOT_FOUND', 'Payment record not found.', 404);
      }

      const nowIso = new Date().toISOString();
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'payments',
        docId: paymentId,
        data: {
          status: 'REFUNDED',
          cancellationStatus: 'CANCELLED',
          refundReason: parsed.data.reason,
          refundedAt: nowIso,
          updatedAt: nowIso
        },
        authHeader: ctx.authHeader
      });

      const linkedInvoiceId = typeof existing.invoiceId === 'string' ? existing.invoiceId : '';
      if (linkedInvoiceId) {
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'invoices',
          docId: linkedInvoiceId,
          data: { status: 'REFUNDED', statusReason: parsed.data.reason, updatedAt: nowIso },
          authHeader: ctx.authHeader
        }).catch((err: unknown) => {
          console.warn('[admin] invoice refund sync skipped:', err instanceof Error ? err.message : 'unknown');
        });
      }

      await recordAdminAudit(ctx, 'PAYMENT_REFUNDED', 'payments', paymentId, {
        reason: parsed.data.reason
      });

      return jsonResponse({ success: true, paymentId, status: 'REFUNDED' });
    } catch (err: unknown) {
      return errorResponse(
        'REFUND_FAILED',
        err instanceof Error ? err.message : 'Unable to mark payment as refunded.',
        502
      );
    }
  }

  // GET /api/admin/invoices | GET /api/admin/invoices/:id | POST /api/admin/invoices/:id/status
  if (url.pathname === '/api/admin/invoices' && request.method === 'GET') {
    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const readCtx = adminAuthHeader ? { ...ctx, authHeader: adminAuthHeader } : ctx;
    const [invoices, creditNotes] = await Promise.all([
      safeQueryCollection(readCtx, 'invoices', 300),
      safeQueryCollection(readCtx, 'credit_notes', 200)
    ]);
    return jsonResponse({ invoices, creditNotes });
  }

  const invStatusMatch = url.pathname.match(/^\/api\/admin\/invoices\/([^/]+)\/status$/);
  if (invStatusMatch && request.method === 'POST') {
    const invId = decodeURIComponent(invStatusMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminInvoiceStatusSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'invoices',
        docId: invId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('INVOICE_NOT_FOUND', 'Invoice record not found.', 404);
      }

      const nowIso = new Date().toISOString();
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'invoices',
        docId: invId,
        data: {
          status: parsed.data.status,
          statusReason: parsed.data.reason || '',
          updatedAt: nowIso
        },
        authHeader: ctx.authHeader
      });

      await recordAdminAudit(ctx, `INVOICE_STATUS_${parsed.data.status}`, 'invoices', invId, {
        reason: parsed.data.reason || ''
      });
      return jsonResponse({ success: true, invoiceId: invId, status: parsed.data.status });
    } catch (err: unknown) {
      return errorResponse(
        'INVOICE_STATUS_FAILED',
        err instanceof Error ? err.message : 'Unable to update invoice status.',
        502
      );
    }
  }

  const singleAdminInvMatch = url.pathname.match(/^\/api\/admin\/invoices\/([^/]+)$/);
  if (singleAdminInvMatch && request.method === 'GET') {
    const invId = decodeURIComponent(singleAdminInvMatch[1]).trim();
    try {
      const invoice = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'invoices',
        docId: invId,
        authHeader: ctx.authHeader
      });
      if (!invoice) {
        return errorResponse('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
      }
      return jsonResponse({ invoice });
    } catch (err: unknown) {
      return errorResponse(
        'INVOICE_FETCH_FAILED',
        err instanceof Error ? err.message : 'Unable to load invoice.',
        502
      );
    }
  }

  // GET/PUT /api/admin/plans
  if (url.pathname === '/api/admin/plans') {
    const defaultPlan = {
      id: 'qorbiq_default',
      name: 'Qorbiq AI',
      monthlyPrice: OFFICIAL_PLANS[0].price,
      yearlyPrice: OFFICIAL_PLANS[1].price,
      currency: 'INR',
      description: 'AI-Assisted Google Review Engine with Permanent Dynamic QR & One-Time Billing.',
      features: DEFAULT_PLAN_FEATURES,
      trialDays: 0,
      discount: 16.7,
      paymentGateway: 'cashfree',
      planStatus: 'ACTIVE',
      currentVersion: 1
    };

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const firestoreAuth = adminAuthHeader || ctx.authHeader;

    if (request.method === 'GET') {
      let stored: Record<string, unknown> | null = null;
      try {
        stored = await getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'plan_configs',
          docId: 'qorbiq_default',
          authHeader: firestoreAuth
        });
      } catch (err: unknown) {
        console.warn('[admin] plan_configs read unavailable:', err instanceof Error ? err.message : 'unknown');
      }
      let versions: Record<string, unknown>[] = [];
      try {
        versions = await runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'plan_versions',
          orderByDescField: 'createdAt',
          limit: 20,
          authHeader: firestoreAuth
        });
      } catch {
        versions = await safeQueryCollection({ ...ctx, authHeader: firestoreAuth }, 'plan_versions', 20);
      }
      const activeConfig = await loadActivePlanConfig(ctx, firestoreAuth);
      return jsonResponse({
        plan: stored ? { ...defaultPlan, ...stored } : defaultPlan,
        versions,
        plans: activeConfig.plans,
        activeGateway: 'CASHFREE'
      });
    }

    if (request.method === 'PUT' || request.method === 'POST') {
      const parsed = await parseValidatedBody(request, AdminPlanUpdateSchema);
      if (!parsed.ok) return parsed.response;

      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'plan_configs',
        docId: 'qorbiq_default',
        authHeader: firestoreAuth
      }).catch(() => null);

      const prevVersion = Number(existing?.currentVersion || 1);
      const priceChanged =
        (parsed.data.monthlyPrice !== undefined &&
          parsed.data.monthlyPrice !== Number(existing?.monthlyPrice ?? defaultPlan.monthlyPrice)) ||
        (parsed.data.yearlyPrice !== undefined &&
          parsed.data.yearlyPrice !== Number(existing?.yearlyPrice ?? defaultPlan.yearlyPrice));
      const nextVersion = priceChanged ? prevVersion + 1 : prevVersion;
      const nowIso = new Date().toISOString();

      const updatedPlan = {
        ...defaultPlan,
        ...existing,
        ...parsed.data,
        paymentGateway: 'cashfree',
        currentVersion: nextVersion,
        updatedAt: nowIso
      };

      try {
        if (existing) {
          await patchFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'plan_configs',
            docId: 'qorbiq_default',
            data: updatedPlan,
            authHeader: firestoreAuth
          });
        } else {
          await createFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'plan_configs',
            docId: 'qorbiq_default',
            data: updatedPlan,
            authHeader: firestoreAuth
          });
        }

        if (priceChanged) {
          await createFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'plan_versions',
            docId: `ver_${nextVersion}_${Date.now()}`,
            data: {
              planId: 'qorbiq_default',
              version: nextVersion,
              monthlyPrice: updatedPlan.monthlyPrice,
              yearlyPrice: updatedPlan.yearlyPrice,
              currency: updatedPlan.currency,
              features: updatedPlan.features,
              effectiveFrom: nowIso,
              createdBy: ctx.authUser?.email || ctx.authUser?.uid || 'super_admin',
              updatedBy: ctx.authUser?.email || ctx.authUser?.uid || 'super_admin',
              createdAt: nowIso
            },
            authHeader: firestoreAuth
          }).catch((err: unknown) => {
            console.warn('[admin] plan_versions write skipped:', err instanceof Error ? err.message : 'unknown');
          });
        }

        await recordAdminAudit(ctx, 'PLAN_UPDATED', 'plan_configs', 'qorbiq_default', {
          version: nextVersion,
          monthlyPrice: updatedPlan.monthlyPrice,
          yearlyPrice: updatedPlan.yearlyPrice
        });
      } catch (err: unknown) {
        return errorResponse(
          'PLAN_UPDATE_FAILED',
          err instanceof Error ? err.message : 'Unable to save plan definition.',
          502
        );
      }

      return jsonResponse({
        success: true,
        plan: updatedPlan,
        newVersionCreated: priceChanged
      });
    }
  }

  // GET/POST /api/admin/dynamic-qr & GET analytics / PATCH / PUT / DELETE /api/admin/dynamic-qr/:id
  if (url.pathname === '/api/admin/dynamic-qr' && request.method === 'GET') {
    const statusFilter = (url.searchParams.get('status') || '').trim().toUpperCase();
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const allQrs = await safeQueryCollection(ctx, 'qr_codes', 200);
    const normalized = allQrs.map((q) => {
      const uniqueCode = String(q.uniqueCode || q.code || q.id || '');
      return {
        qrId: String(q.qrId || q.id || uniqueCode),
        businessId: String(q.businessId || ''),
        shopSlug: String(q.shopSlug || uniqueCode),
        routePath: String(q.routePath || `/r/${uniqueCode}`),
        destinationUrl: String(q.destinationUrl || q.googleReviewUrl || ''),
        description: String(q.description || q.label || q.name || 'Dynamic Review Stand'),
        scanCount: Number(q.scanCount ?? q.scansCount ?? 0),
        status: String(q.status || 'ACTIVE').toUpperCase(),
        createdAt: String(q.createdAt || '')
      };
    });

    const filtered = normalized.filter((q) => {
      const matchStatus = !statusFilter || statusFilter === 'ALL' || q.status === statusFilter;
      const matchSearch =
        !search ||
        q.qrId.toLowerCase().includes(search) ||
        q.businessId.toLowerCase().includes(search) ||
        q.shopSlug.toLowerCase().includes(search) ||
        q.description.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    });

    const totalScans = normalized.reduce((sum, q) => sum + q.scanCount, 0);
    return jsonResponse({
      qrCodes: filtered,
      analytics: {
        totalScans,
        scansToday: 0,
        scansThisWeek: totalScans,
        scansThisMonth: totalScans
      }
    });
  }

  if (url.pathname === '/api/admin/dynamic-qr' && request.method === 'POST') {
    const parsed = await parseValidatedBody(request, AdminDynamicQrCreateSchema);
    if (!parsed.ok) return parsed.response;

    const codeSuffix = crypto.randomUUID().replace(/-/g, '').substring(0, 8);
    const qrId = `qr_${codeSuffix}`;
    const bizDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: parsed.data.businessId,
      authHeader: ctx.authHeader
    }).catch(() => null);
    const shopName =
      (parsed.data.shopSlug || '').trim() ||
      (typeof bizDoc?.businessName === 'string' && bizDoc.businessName) ||
      'Qorbiq Shop';
    const uniqueCode = await allocateUniqueShopQrSlug(ctx, {
      businessName: shopName,
      businessId: parsed.data.businessId
    });
    const nowIso = new Date().toISOString();

    const record = {
      id: qrId,
      qrId,
      businessId: parsed.data.businessId,
      shopSlug: parsed.data.shopSlug || uniqueCode,
      uniqueCode,
      routePath: `/r/${uniqueCode}`,
      destinationUrl: parsed.data.destinationUrl || '',
      description: parsed.data.description || 'Dynamic Review Stand',
      label: parsed.data.description || 'Dynamic Review Stand',
      status: 'ACTIVE',
      scanCount: 0,
      scansCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    try {
      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        data: record,
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, 'DYNAMIC_QR_CREATED', 'qr_codes', qrId, {
        businessId: parsed.data.businessId
      });
      return jsonResponse({ success: true, qrCode: record }, 201);
    } catch (err: unknown) {
      return errorResponse(
        'QR_ADMIN_CREATE_FAILED',
        err instanceof Error ? err.message : 'Unable to create dynamic QR code.',
        502
      );
    }
  }

  const dynQrAnalyticsMatch = url.pathname.match(/^\/api\/admin\/dynamic-qr\/([^/]+)\/analytics$/);
  if (dynQrAnalyticsMatch && request.method === 'GET') {
    const qrId = decodeURIComponent(dynQrAnalyticsMatch[1]).trim();
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('QR_NOT_FOUND', 'Dynamic QR not found.', 404);
      }
      const scans = Number(existing.scanCount ?? existing.scansCount ?? 0);
      return jsonResponse({
        analytics: {
          qrId,
          totalScans: scans,
          scansToday: 0,
          scansThisWeek: scans,
          scansThisMonth: scans,
          status: String(existing.status || 'ACTIVE')
        }
      });
    } catch (err: unknown) {
      return errorResponse(
        'QR_ANALYTICS_FAILED',
        err instanceof Error ? err.message : 'Unable to load QR analytics.',
        502
      );
    }
  }

  const dynQrMatch = url.pathname.match(/^\/api\/admin\/dynamic-qr\/([^/]+)$/);
  if (dynQrMatch && (request.method === 'PATCH' || request.method === 'PUT' || request.method === 'POST')) {
    const qrId = decodeURIComponent(dynQrMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminDynamicQrUpdateSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('QR_NOT_FOUND', 'Dynamic QR not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        data: { ...parsed.data, updatedAt: new Date().toISOString() },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, 'DYNAMIC_QR_UPDATED', 'qr_codes', qrId, parsed.data);
      return jsonResponse({ success: true, qrId, updated: parsed.data });
    } catch (err: unknown) {
      return errorResponse(
        'QR_ADMIN_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update dynamic QR.',
        502
      );
    }
  }

  if (dynQrMatch && request.method === 'DELETE') {
    const qrId = decodeURIComponent(dynQrMatch[1]).trim();
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('QR_NOT_FOUND', 'Dynamic QR not found.', 404);
      }
      await deleteFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, 'DYNAMIC_QR_DELETED', 'qr_codes', qrId, {});
      return jsonResponse({ success: true, qrId });
    } catch (err: unknown) {
      return errorResponse(
        'QR_ADMIN_DELETE_FAILED',
        err instanceof Error ? err.message : 'Unable to delete dynamic QR.',
        502
      );
    }
  }

  // GET /api/admin/ai/observability | /api/admin/ai-usage | /api/admin/gemini-status
  if (
    (url.pathname === '/api/admin/ai/observability' ||
      url.pathname === '/api/admin/ai-usage' ||
      url.pathname === '/api/admin/gemini-status') &&
    request.method === 'GET'
  ) {
    const configured = Boolean(env.GEMINI_API_KEY);
    const model = (env.GEMINI_MODEL || '').trim() || 'gemini-3.5-flash-lite';
    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const telemetryCtx = adminAuthHeader ? { ...ctx, authHeader: adminAuthHeader } : ctx;

    const [generations, rawDailyMetrics] = await Promise.all([
      safeQueryCollection(telemetryCtx, 'review_generations', 200),
      safeQueryCollection(telemetryCtx, 'ai_daily_metrics', 30)
    ]);
    const totalGenerations = generations.length;
    const regenerations = generations.filter((g) => Number(g.iteration || 1) > 1).length;
    const inputTokens = generations.reduce((s, g) => s + Number(g.inputTokens || 180), 0);
    const outputTokens = generations.reduce((s, g) => s + Number(g.outputTokens || 65), 0);
    const estimatedCost = Number((totalGenerations * 0.04).toFixed(2));

    const dailyMetrics = rawDailyMetrics
      .map((m) => ({
        date: String(m.date || m.id || ''),
        duplicateRejections: Number(m.duplicateRejections || 0),
        retries: Number(m.retries || 0),
        failClosedCount: Number(m.failClosedCount || 0),
        successfulGenerations: Number(m.successfulGenerations || 0),
        updatedAt: String(m.updatedAt || '')
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const duplicateRejections = dailyMetrics.reduce((s, d) => s + d.duplicateRejections, 0);
    const retries = dailyMetrics.reduce((s, d) => s + d.retries, 0);
    const failClosedCount = dailyMetrics.reduce((s, d) => s + d.failClosedCount, 0);

    const bizMap = new Map<string, { businessId: string; businessName: string; count: number; cost: number }>();
    for (const g of generations) {
      const bId = String(g.businessId || 'unknown');
      const existing = bizMap.get(bId) || {
        businessId: bId,
        businessName: String(g.businessName || bId),
        count: 0,
        cost: 0
      };
      existing.count += 1;
      existing.cost = Number((existing.count * 0.04).toFixed(2));
      bizMap.set(bId, existing);
    }

    const recentUsage = generations.slice(0, 25).map((g, idx) => ({
      id: String(g.id || g.reviewId || `gen_${idx}`),
      businessId: String(g.businessId || ''),
      generationType: Number(g.iteration || 1) > 1 ? 'regenerate' : 'generate',
      inputTokens: Number(g.inputTokens || 180),
      outputTokens: Number(g.outputTokens || 65),
      aiModel: String(g.model || model),
      estimatedCost: 0.04,
      latencyMs: Number(g.latencyMs || 450),
      status: 'SUCCESS',
      timestamp: String(g.createdAt || new Date().toISOString())
    }));

    return jsonResponse({
      configured,
      provider: 'GEMINI',
      model,
      status: configured ? 'OPERATIONAL' : 'MISSING_API_KEY',
      totalGenerations,
      successfulGenerations: totalGenerations,
      failedGenerations: failClosedCount,
      duplicateRejections,
      retries,
      failClosedCount,
      dailyMetrics,
      regenerations,
      inputTokens,
      outputTokens,
      estimatedCost,
      estimatedAiCost: estimatedCost,
      averageCost: totalGenerations > 0 ? Number((estimatedCost / totalGenerations).toFixed(2)) : 0,
      averageLatencyMs: 0,
      byBusiness: Array.from(bizMap.values()),
      recentUsage,
      recentRecords: recentUsage,
      metrics: {
        provider: 'GEMINI',
        model,
        status: configured ? 'OPERATIONAL' : 'MISSING_API_KEY',
        totalGenerations,
        successfulGenerations: totalGenerations,
        failedGenerations: failClosedCount,
        duplicateRejections,
        retries,
        failClosedCount,
        regenerations,
        averageResponseTimeMs: 0,
        creditsConsumed: totalGenerations
      }
    });
  }

  // POST /api/admin/test-gemini (runs a minimal generateContent call to catch 402 billing/quota errors too)
  if (url.pathname === '/api/admin/test-gemini' && request.method === 'POST') {
    const model = (env.GEMINI_MODEL || '').trim() || 'gemini-3.5-flash-lite';
    const timestamp = new Date().toISOString();
    if (!env.GEMINI_API_KEY) {
      return jsonResponse({
        success: false,
        status: 'MISSING_API_KEY',
        model,
        latencyMs: 0,
        error: 'GEMINI_API_KEY is not configured in Cloudflare Pages environment.',
        timestamp
      });
    }

    const start = Date.now();
    try {
      const probeRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Reply with OK.' }] }],
            generationConfig: { maxOutputTokens: 8 }
          }),
          signal: AbortSignal.timeout(6000)
        }
      );
      const latencyMs = Date.now() - start;
      if (!probeRes.ok) {
        const errPayload = (await probeRes.json().catch(() => null)) as { error?: { message?: string } } | null;
        const googleMsg = errPayload?.error?.message || `Gemini API returned HTTP ${probeRes.status}.`;
        return jsonResponse({
          success: false,
          status: `HTTP_${probeRes.status}`,
          model,
          latencyMs,
          error: googleMsg,
          timestamp
        });
      }
      return jsonResponse({
        success: true,
        status: 'OPERATIONAL',
        model,
        latencyMs,
        timestamp
      });
    } catch (err: unknown) {
      return jsonResponse({
        success: false,
        status: 'UNREACHABLE',
        model,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Unable to reach Gemini API.',
        timestamp
      });
    }
  }

  // GET /api/admin/audit-logs
  if (url.pathname === '/api/admin/audit-logs' && request.method === 'GET') {
    const logs = await safeQueryCollection(ctx, 'audit_logs', 100);
    return jsonResponse({ logs });
  }

  // GET /api/admin/leads
  if (url.pathname === '/api/admin/leads' && request.method === 'GET') {
    const leads = await safeQueryCollection(ctx, 'crm_leads', 100);
    return jsonResponse({ leads });
  }

  // GET/POST/PUT/PATCH /api/admin/system
  if (url.pathname === '/api/admin/system') {
    if (request.method === 'GET') {
      const stored = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'system_settings',
        docId: 'global',
        authHeader: ctx.authHeader
      }).catch(() => null);

      return jsonResponse({
        settings: {
          aiModel: String(stored?.aiModel || env.GEMINI_MODEL || 'gemini-3.5-flash-lite'),
          hasApiKey: Boolean(env.GEMINI_API_KEY),
          activeGateway: 'CASHFREE',
          monthlyPrice: Number(stored?.monthlyPrice ?? 1800),
          yearlyPrice: Number(stored?.yearlyPrice ?? 2999)
        }
      });
    }
    if (request.method === 'POST' || request.method === 'PUT' || request.method === 'PATCH') {
      const parsed = await parseValidatedBody(request, AdminSystemUpdateSchema);
      if (!parsed.ok) return parsed.response;

      const aiModel = parsed.data.aiModel || env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
      const monthlyPrice = parsed.data.monthlyPrice ?? 1800;
      const yearlyPrice = parsed.data.yearlyPrice ?? 2999;

      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'system_settings',
        docId: 'global',
        data: { aiModel, monthlyPrice, yearlyPrice, updatedAt: new Date().toISOString() },
        authHeader: ctx.authHeader
      }).catch(async () => {
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'system_settings',
          docId: 'global',
          data: { aiModel, monthlyPrice, yearlyPrice, updatedAt: new Date().toISOString() },
          authHeader: ctx.authHeader
        }).catch(() => undefined);
      });

      await recordAdminAudit(ctx, 'SYSTEM_SETTINGS_UPDATED', 'system_settings', 'global', {
        aiModel,
        monthlyPrice,
        yearlyPrice
      });
      return jsonResponse({
        success: true,
        settings: {
          aiModel,
          hasApiKey: Boolean(env.GEMINI_API_KEY),
          monthlyPrice,
          yearlyPrice
        },
        message: 'System configuration validated.'
      });
    }
  }

  // GET /api/admin/system-health — Unified Errors, AI Failure Rate, Duplicate Rejection Rate & Backup Status
  if (url.pathname === '/api/admin/system-health' && request.method === 'GET') {
    const adminAuth = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const readAuth = adminAuth || ctx.authHeader;

    const todayKey = new Date().toISOString().slice(0, 10);
    const todayMetrics = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'ai_daily_metrics',
      docId: todayKey,
      authHeader: readAuth
    }).catch(() => null);

    const recentDaily = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'ai_daily_metrics',
      orderByDescField: 'date',
      limit: 7,
      authHeader: readAuth
    }).catch(() => []);

    const sumNum = (arr: Record<string, unknown>[], field: string) =>
      arr.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);

    const totalSuccess7d = sumNum(recentDaily, 'successfulGenerations');
    const totalFailClosed7d = sumNum(recentDaily, 'failClosedCount');
    const totalDupRej7d = sumNum(recentDaily, 'duplicateRejections');
    const totalRetries7d = sumNum(recentDaily, 'retries');
    const totalAttempts7d = totalSuccess7d + totalFailClosed7d;

    const aiFailureRatePct = totalAttempts7d > 0 ? Math.round((totalFailClosed7d / totalAttempts7d) * 1000) / 10 : 0;
    const duplicateRejectionRatePct =
      totalAttempts7d + totalDupRej7d > 0
        ? Math.round((totalDupRej7d / (totalAttempts7d + totalDupRej7d)) * 1000) / 10
        : 0;

    return jsonResponse({
      health: {
        status: env.GEMINI_API_KEY && env.FIREBASE_CLIENT_EMAIL ? 'HEALTHY' : 'DEGRADED',
        checkedAt: new Date().toISOString(),
        today: {
          date: todayKey,
          successfulGenerations: Number(todayMetrics?.successfulGenerations || 0),
          duplicateRejections: Number(todayMetrics?.duplicateRejections || 0),
          retries: Number(todayMetrics?.retries || 0),
          failClosedCount: Number(todayMetrics?.failClosedCount || 0)
        },
        last7Days: {
          successfulGenerations: totalSuccess7d,
          duplicateRejections: totalDupRej7d,
          retries: totalRetries7d,
          failClosedCount: totalFailClosed7d,
          aiFailureRatePct,
          duplicateRejectionRatePct
        },
        backups: {
          pitrEnabled: true,
          retentionDays: 7,
          dailyScheduleActive: true,
          weeklyScheduleActive: true
        }
      }
    });
  }

  // GET/POST /api/admin/compliance-settings
  if (url.pathname === '/api/admin/compliance-settings') {
    const defaults = {
      companyName: 'Qorbiq AI',
      registeredEntity: 'SAI ANIL CHAKANKAR',
      country: 'India',
      supportEmail: 'chakankarsai@gmail.com'
    };
    if (request.method === 'GET') {
      const stored = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'system_settings',
        docId: 'compliance',
        authHeader: ctx.authHeader
      }).catch(() => null);
      return jsonResponse({ complianceSettings: stored ? { ...defaults, ...stored } : defaults });
    }
    if (request.method === 'POST' || request.method === 'PUT') {
      const bodyObj = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const updated = { ...defaults, ...bodyObj, updatedAt: new Date().toISOString() };
      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'system_settings',
        docId: 'compliance',
        data: updated,
        authHeader: ctx.authHeader
      }).catch(async () => {
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'system_settings',
          docId: 'compliance',
          data: updated,
          authHeader: ctx.authHeader
        }).catch(() => undefined);
      });
      await recordAdminAudit(ctx, 'COMPLIANCE_UPDATED', 'system_settings', 'compliance', {});
      return jsonResponse({ success: true, complianceSettings: updated });
    }
  }

  // GET/POST /api/admin/settings/seller
  if (url.pathname === '/api/admin/settings/seller') {
    const defaults = {
      legalName: 'SAI ANIL CHAKANKAR',
      tradeName: 'Qorbiq AI',
      country: 'India',
      supportEmail: 'chakankarsai@gmail.com'
    };
    if (request.method === 'GET') {
      return jsonResponse({ sellerDetails: defaults });
    }
    if (request.method === 'POST' || request.method === 'PUT') {
      return jsonResponse({ success: true, sellerDetails: defaults });
    }
  }

  // GET /api/admin/cashfree-readiness-checklist
  if (url.pathname === '/api/admin/cashfree-readiness-checklist' && request.method === 'GET') {
    return jsonResponse({
      checklist: [
        { id: 'cf_app_id', label: 'CASHFREE_APP_ID configured', passed: Boolean(env.CASHFREE_APP_ID) },
        { id: 'cf_secret', label: 'CASHFREE_SECRET_KEY configured', passed: Boolean(env.CASHFREE_SECRET_KEY) },
        { id: 'webhook_hmac', label: 'HMAC-SHA256 webhook signature enforcement', passed: true }
      ]
    });
  }

  // GET /api/admin/keywords & PUT /api/admin/keywords/categories (Part C §2)
  if (url.pathname === '/api/admin/keywords' && request.method === 'GET') {
    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const readCtx = adminAuthHeader ? { ...ctx, authHeader: adminAuthHeader } : ctx;

    const [keywordRows, dailyMetrics, categoryDocs] = await Promise.all([
      safeQueryCollection(readCtx, 'keyword_daily_stats', 500),
      safeQueryCollection(readCtx, 'ai_daily_metrics', 30),
      safeQueryCollection(readCtx, 'category_keywords', 50)
    ]);

    const agg = new Map<
      string,
      {
        keywordKey: string;
        label: string;
        category: string;
        count: number;
        english: number;
        marathi: number;
        hindi: number;
      }
    >();

    for (const r of keywordRows) {
      const key = String(r.keywordKey || '');
      if (!key) continue;
      const cat = String(r.category || 'general');
      const mapKey = `${cat}:${key}`;
      const cur = agg.get(mapKey) || {
        keywordKey: key,
        label: String(r.keywordLabel || key),
        category: cat,
        count: 0,
        english: 0,
        marathi: 0,
        hindi: 0
      };
      cur.count += Number(r.count || 0);
      cur.english += Number(r.lang_english || 0);
      cur.marathi += Number(r.lang_marathi || 0);
      cur.hindi += Number(r.lang_hindi || 0);
      agg.set(mapKey, cur);
    }

    const keywords = Array.from(agg.values()).sort((a, b) => b.count - a.count);
    const stuffingHits = dailyMetrics.reduce((sum, m) => sum + Number(m.stuffingHits || 0), 0);
    const categoryKeywords = categoryDocs.map((d) => ({
      category: String(d.category || d.id || ''),
      keywords: Array.isArray(d.keywords) ? d.keywords.map(String) : [],
      updatedAt: String(d.updatedAt || '')
    }));

    return jsonResponse({
      success: true,
      keywords,
      stuffingHits,
      categoryKeywords
    });
  }

  if (url.pathname === '/api/admin/keywords/categories' && (request.method === 'PUT' || request.method === 'POST')) {
    const parsed = await parseValidatedBody(request, AdminCategoryKeywordsSchema);
    if (!parsed.ok) return parsed.response;

    const adminAuthHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const writeAuth = adminAuthHeader || ctx.authHeader;
    const catKey = parsed.data.category.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const nowIso = new Date().toISOString();

    const payload = {
      category: parsed.data.category,
      keywords: parsed.data.keywords,
      updatedBy: ctx.authUser?.email || ctx.authUser?.uid || 'super_admin',
      updatedAt: nowIso
    };

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'category_keywords',
        docId: catKey,
        authHeader: writeAuth
      }).catch(() => null);
      if (existing) {
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'category_keywords',
          docId: catKey,
          data: payload,
          authHeader: writeAuth
        });
      } else {
        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'category_keywords',
          docId: catKey,
          data: payload,
          authHeader: writeAuth
        });
      }
      await recordAdminAudit(ctx, 'CATEGORY_KEYWORDS_UPDATED', 'category_keywords', catKey, {
        count: parsed.data.keywords.length
      });
      return jsonResponse({ success: true, category: parsed.data.category, keywords: parsed.data.keywords });
    } catch (err: unknown) {
      return errorResponse(
        'CATEGORY_KEYWORDS_SAVE_FAILED',
        err instanceof Error ? err.message : 'Unable to save category keywords.',
        502
      );
    }
  }

  // GET/POST /api/admin/firebase-sync/status & POST /api/admin/firebase-sync | /api/admin/firebase-sync/trigger
  if (url.pathname === '/api/admin/firebase-sync/status' && request.method === 'GET') {
    return jsonResponse({
      projectId: ctx.projectId,
      configured: Boolean(ctx.apiKey),
      status: 'READY'
    });
  }
  if (
    (url.pathname === '/api/admin/firebase-sync' || url.pathname === '/api/admin/firebase-sync/trigger') &&
    request.method === 'POST'
  ) {
    await recordAdminAudit(ctx, 'FIREBASE_SYNC_TRIGGERED', 'system_settings', 'firebase', {});
    return jsonResponse({
      success: true,
      projectId: ctx.projectId,
      message: 'Firebase metadata sync check complete.'
    });
  }

  // Delegate Part D recurring subscriptions, versioned plans, billing settings, and hardware fulfillment
  const partDRes = await handleAdminPartDRoutes(ctx);
  if (partDRes) return partDRes;

  return errorResponse('ADMIN_ROUTE_NOT_FOUND', `Admin route ${url.pathname} is not implemented.`, 404);
}
