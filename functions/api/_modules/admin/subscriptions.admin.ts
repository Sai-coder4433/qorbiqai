/**
 * Part D §1, §5, §7, §10 — Super Admin Recurring Subscriptions, Plans Versioning,
 * Billing Settings & Hardware Fulfillment APIs (MFA + Server RBAC + Audited).
 */

import { requireSuperAdminMfa } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  AtomicWriteOperation,
  commitFirestoreWrites,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  AdminBillingSettingsSchema,
  AdminRecurringPlanSaveSchema,
  HardwareOrderUpdateSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { sendDeduplicatedNotification } from '../billing/fulfillment.service.ts';
import {
  BillingSettingsRecord,
  DEFAULT_BILLING_SETTINGS,
  SubscriptionPlanRecord,
  buildVersionedCashfreePlanId,
  listSubscriptionPlans,
  loadBillingSettings,
  seedDefaultPlansIfEmpty
} from '../billing/plans.repo.ts';
import {
  SubscriptionStatus,
  assertLegalSubscriptionTransition,
  computeAccessStatus
} from '../billing/state-machine.ts';
import {
  cancelAutopaySubscription,
  reconcileSubscriptionsWithCashfree,
  retryFailedCharge
} from '../billing/subscriptions.service.ts';

async function auditAdminEvent(
  ctx: ApiContext,
  adminAuthHeader: string,
  action: string,
  targetId: string,
  details: Record<string, unknown>
): Promise<void> {
  await commitFirestoreWrites({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    authHeader: adminAuthHeader,
    writes: [
      {
        collectionPath: 'admin_audit_logs',
        docId: `audit_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
        data: {
          action,
          targetId,
          adminUid: ctx.authUser?.uid || '',
          adminEmail: ctx.authUser?.email || '',
          details,
          createdAt: new Date().toISOString()
        }
      }
    ]
  }).catch(() => undefined);
}

export async function handleAdminPartDRoutes(ctx: ApiContext): Promise<Response | null> {
  const mfaErr = await requireSuperAdminMfa(ctx);
  if (mfaErr) return mfaErr;

  const { url, request, env } = ctx;
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY
  }).catch(() => null);
  const auth = adminHeader || ctx.authHeader;

  // 1. GET/POST /api/admin/recurring-plans (Create, Edit as New Version, Hide, Feature, Archive)
  if (url.pathname === '/api/admin/recurring-plans') {
    if (!adminHeader) {
      return errorResponse('ADMIN_UNAVAILABLE', 'Firebase admin service unavailable.', 503);
    }
    await seedDefaultPlansIfEmpty(ctx, adminHeader);

    if (request.method === 'GET') {
      const [plans, versions] = await Promise.all([
        listSubscriptionPlans({ ctx, adminAuthHeader: auth, includeHidden: true, includeArchived: true }),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'subscription_plan_versions',
          limit: 100,
          authHeader: auth
        }).catch(() => [])
      ]);
      return jsonResponse({ plans, versions });
    }

    if (request.method === 'POST' || request.method === 'PUT') {
      const parsed = await parseValidatedBody(request, AdminRecurringPlanSaveSchema);
      if (!parsed.ok) return parsed.response;

      const d = parsed.data;
      const planDocId = d.id || `plan_${d.code.toLowerCase()}`;
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'subscription_plans',
        docId: planDocId,
        authHeader: auth
      }).catch(() => null);

      const nowIso = new Date().toISOString();
      const prevVersion = existing ? Number(existing.currentVersion || 1) : 0;

      // Any price, interval, cycles, QR/NFC, or hardware change bumps version & creates a brand-new Cashfree plan ID
      const materialChange =
        !existing ||
        Number(existing.price) !== d.price ||
        String(existing.intervalUnit) !== d.intervalUnit ||
        Number(existing.intervalCount) !== d.intervalCount ||
        (d.qrIncluded !== undefined && Boolean(existing.qrIncluded) !== d.qrIncluded) ||
        (d.nfcIncluded !== undefined && Boolean(existing.nfcIncluded) !== d.nfcIncluded) ||
        (d.hardwareEligibilityRule !== undefined &&
          String(existing.hardwareEligibilityRule) !== d.hardwareEligibilityRule) ||
        (d.maxCycles !== undefined && Number(existing.maxCycles) !== d.maxCycles);

      const nextVersion = existing ? (materialChange ? prevVersion + 1 : prevVersion) : 1;
      const cfPlanId = buildVersionedCashfreePlanId(d.code, nextVersion);
      const durationDays = d.intervalUnit === 'YEAR' ? d.intervalCount * 365 : d.intervalCount * 30;

      const updatedPlan: SubscriptionPlanRecord = {
        id: planDocId,
        code: d.code,
        name: d.name,
        tagline: d.tagline || (existing ? String(existing.tagline || '') : d.name),
        description: d.description,
        price: d.price,
        currency: 'INR',
        intervalUnit: d.intervalUnit,
        intervalCount: d.intervalCount,
        durationDays,
        autoPay: d.autoPay ?? (existing ? existing.autoPay !== false : true),
        qrIncluded: d.qrIncluded ?? (existing ? existing.qrIncluded !== false : true),
        nfcIncluded: d.nfcIncluded ?? (existing ? existing.nfcIncluded !== false : true),
        gstInclusive: d.gstInclusive ?? (existing ? existing.gstInclusive !== false : true),
        gstRatePct: d.gstRatePct ?? (existing ? Number(existing.gstRatePct ?? 18) : 18),
        sacCode: existing ? String(existing.sacCode || '998314') : '998314',
        maxCycles: d.maxCycles ?? (existing ? Number(existing.maxCycles || 24) : 24),
        maxAmount: d.price,
        hardwareEligibilityRule:
          d.hardwareEligibilityRule ||
          (existing?.hardwareEligibilityRule === 'AFTER_SECOND_RECURRING_DEBIT'
            ? 'AFTER_SECOND_RECURRING_DEBIT'
            : d.intervalCount === 1 && d.intervalUnit === 'MONTH'
              ? 'AFTER_SECOND_RECURRING_DEBIT'
              : 'AFTER_ACTIVATION'),
        visibility: d.visibility ?? (existing?.visibility === 'HIDDEN' ? 'HIDDEN' : 'PUBLIC'),
        featured: d.featured ?? Boolean(existing?.featured),
        archived: d.archived ?? Boolean(existing?.archived),
        currentVersion: nextVersion,
        cashfreePlanId: cfPlanId,
        features: d.features || (Array.isArray(existing?.features) ? existing.features.map(String) : []),
        createdAt: existing ? String(existing.createdAt || nowIso) : nowIso,
        updatedAt: nowIso
      };

      const versionDocId = `${planDocId}_v${nextVersion}`;
      const writes: AtomicWriteOperation[] = [
        {
          collectionPath: 'subscription_plans',
          docId: planDocId,
          data: updatedPlan as unknown as Record<string, unknown>
        }
      ];
      if (materialChange) {
        writes.push({
          collectionPath: 'subscription_plan_versions',
          docId: versionDocId,
          mustNotExist: true,
          data: {
            ...updatedPlan,
            planDocId,
            version: nextVersion,
            versionId: versionDocId
          }
        });
      }

      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: auth,
        writes
      });

      await auditAdminEvent(ctx, auth, 'RECURRING_PLAN_SAVED', planDocId, {
        version: nextVersion,
        newVersionCreated: materialChange,
        price: updatedPlan.price,
        cashfreePlanId: cfPlanId
      });

      return jsonResponse({
        success: true,
        newVersionCreated: materialChange,
        plan: updatedPlan
      });
    }
  }

  // 2. GET/PUT /api/admin/billing-settings (Never stores or returns secrets)
  if (url.pathname === '/api/admin/billing-settings') {
    if (request.method === 'GET') {
      const settings = await loadBillingSettings(ctx, auth);
      return jsonResponse({ settings });
    }
    if (request.method === 'PUT' || request.method === 'POST') {
      const parsed = await parseValidatedBody(request, AdminBillingSettingsSchema);
      if (!parsed.ok) return parsed.response;
      const existing = await loadBillingSettings(ctx, auth);
      const updated: BillingSettingsRecord = {
        ...DEFAULT_BILLING_SETTINGS,
        ...existing,
        ...parsed.data,
        id: 'default',
        updatedAt: new Date().toISOString()
      };
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: auth,
        writes: [
          {
            collectionPath: 'billing_settings',
            docId: 'default',
            data: updated as unknown as Record<string, unknown>
          }
        ]
      });
      await auditAdminEvent(ctx, auth, 'BILLING_SETTINGS_UPDATED', 'default', {
        gracePeriodDays: updated.gracePeriodDays,
        environment: updated.environment,
        taxRegistered: Boolean(updated.sellerGstin && updated.sellerGstin.length >= 15)
      });
      return jsonResponse({ success: true, settings: updated });
    }
  }

  // 3. POST /api/admin/subscriptions/reconcile — On-demand S2S reconciliation
  if (url.pathname === '/api/admin/subscriptions/reconcile' && request.method === 'POST') {
    const res = await reconcileSubscriptionsWithCashfree({
      ctx,
      triggeredBy: `super_admin:${ctx.authUser?.uid || ''}`
    });
    return jsonResponse({ success: true, ...res });
  }

  // 4. GET /api/admin/subscriptions (Metrics, Search, Filters, Cashfree vs Manual separation)
  if (url.pathname === '/api/admin/subscriptions' && request.method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const statusFilter = (url.searchParams.get('status') || '').trim().toUpperCase();
    const sourceFilter = (url.searchParams.get('source') || '').trim().toLowerCase();
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('pageSize') || 25)));

    const [subs, subPayments, legacyPayments, owners, events] = await Promise.all([
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'subscriptions', limit: 400, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'subscription_payments', limit: 400, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'payments', limit: 400, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'owners', limit: 400, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'paymentEvents', limit: 100, authHeader: auth }).catch(() => [])
    ]);

    const ownerByUid = new Map<string, Record<string, unknown>>();
    for (const o of owners) {
      ownerByUid.set(String(o.uid || o.id || ''), o);
    }

    interface EnrichedAdminSub extends Record<string, unknown> {
      id: string;
      subscriptionStatus: string;
      mandateStatus: string;
      paymentStatus: string;
      accessStatus: string;
      paymentSource: string;
      paidThroughDate: string;
      ownerEmail: string;
      ownerName: string;
      ownerPhone: string;
    }

    const enriched: EnrichedAdminSub[] = subs.map((s): EnrichedAdminSub => {
      const uid = String(s.ownerUid || s.ownerId || s.userId || '');
      const owner = ownerByUid.get(uid);
      const subStatus = String(s.subscriptionStatus || s.status || 'PENDING').toUpperCase();
      return {
        ...s,
        id: String(s.id || s.subscriptionId || ''),
        subscriptionStatus: subStatus,
        mandateStatus: String(s.mandateStatus || (s.paymentSource === 'manual' ? 'NONE' : 'PENDING')).toUpperCase(),
        paymentStatus: String(s.paymentStatus || 'PAID').toUpperCase(),
        accessStatus: String(s.accessStatus || (subStatus === 'ACTIVE' ? 'ACTIVE' : 'PENDING')).toUpperCase(),
        paymentSource: String(s.paymentSource || (s.billingType?.toString().toLowerCase().includes('manual') ? 'manual' : 'legacy_one_time')),
        paidThroughDate: String(s.paidThroughDate || s.validUntil || s.currentPeriodEnd || ''),
        ownerEmail: String(s.customerEmail || owner?.email || ''),
        ownerName: String(owner?.fullName || owner?.displayName || ''),
        ownerPhone: String(owner?.mobile || owner?.phone || '')
      };
    });

    const active = enriched.filter((s) => s.subscriptionStatus === 'ACTIVE');
    const pendingMandates = enriched.filter(
      (s) => s.subscriptionStatus === 'PENDING' || s.subscriptionStatus === 'AUTHORIZATION_PENDING'
    );
    const failed = enriched.filter(
      (s) => s.subscriptionStatus === 'PAYMENT_FAILED' || s.subscriptionStatus === 'PAST_DUE'
    );
    const cancelled = enriched.filter(
      (s) => s.subscriptionStatus === 'CANCELLED' || s.subscriptionStatus === 'CANCEL_REQUESTED'
    );
    const expired = enriched.filter((s) => s.subscriptionStatus === 'EXPIRED');

    let mrr = 0;
    for (const s of active) {
      const price = Number(s.price || s.amount || s.amountPaid || 0);
      const months =
        String(s.intervalUnit || '') === 'YEAR'
          ? 12 * Number(s.intervalCount || 1)
          : Number(s.intervalCount || (Number(s.durationDays || 30) >= 300 ? 12 : Number(s.durationDays || 30) >= 150 ? 6 : 1));
      mrr += price / Math.max(1, months);
    }
    mrr = Math.round(mrr * 100) / 100;
    const arr = Math.round(mrr * 12 * 100) / 100;

    const nowMs = Date.now();
    const upcomingHorizon = nowMs + 14 * 86_400_000;
    const upcomingRenewals = active.filter((s) => {
      const d = s.nextBillingDate ? Date.parse(String(s.nextBillingDate)) : NaN;
      return Number.isFinite(d) && d >= nowMs && d <= upcomingHorizon;
    }).length;

    const allPayRecords = [...subPayments, ...legacyPayments];
    const paidCount = allPayRecords.filter((p) => String(p.paymentStatus || p.status || '').toUpperCase() === 'PAID').length;
    const failedPayCount = allPayRecords.filter((p) => String(p.paymentStatus || p.status || '').toUpperCase() === 'FAILED').length;
    const failureRatePct =
      paidCount + failedPayCount > 0
        ? Math.round((failedPayCount / (paidCount + failedPayCount)) * 1000) / 10
        : 0;

    const cashfreeRevenue = allPayRecords
      .filter((p) => p.paymentSource === 'cashfree_autopay' || (!p.paymentType && p.provider === 'CASHFREE'))
      .filter((p) => String(p.paymentStatus || p.status || '').toUpperCase() === 'PAID')
      .reduce((acc, p) => acc + (Number(p.amount || 0) || 0), 0);
    const manualRevenue = allPayRecords
      .filter((p) => p.paymentType === 'manual' || p.paymentSource === 'manual')
      .filter((p) => String(p.paymentStatus || p.status || '').toUpperCase() === 'PAID')
      .reduce((acc, p) => acc + (Number(p.amount || 0) || 0), 0);

    const filtered = enriched.filter((s) => {
      if (statusFilter && s.subscriptionStatus !== statusFilter) return false;
      if (sourceFilter && s.paymentSource !== sourceFilter) return false;
      if (q) {
        const hay = `${s.id} ${s.ownerName} ${s.ownerEmail} ${s.ownerPhone} ${s.businessName} ${s.cfSubscriptionId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const startIdx = (page - 1) * pageSize;

    return jsonResponse({
      overview: {
        totalSubscribers: enriched.length,
        activeCount: active.length,
        pendingMandatesCount: pendingMandates.length,
        failedCount: failed.length,
        cancelledCount: cancelled.length,
        expiredCount: expired.length,
        mrr,
        arr,
        upcomingRenewals,
        failureRatePct,
        cashfreeRevenue,
        manualRevenue,
        recentWebhookEventsCount: events.length
      },
      subscriptions: filtered.slice(startIdx, startIdx + pageSize),
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) }
    });
  }

  // 5. GET /api/admin/subscriptions/:id — Full subscription timeline & details
  const subDetailMatch = url.pathname.match(/^\/api\/admin\/subscriptions\/([^/]+)$/);
  if (subDetailMatch && request.method === 'GET') {
    const subId = decodeURIComponent(subDetailMatch[1]).trim();
    const subDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: subId,
      authHeader: auth
    });
    if (!subDoc) {
      return errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found.', 404);
    }

    const [payments, events, invoices, hwOrder, notes] = await Promise.all([
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'subscription_payments', field: 'subscriptionId', value: subId, limit: 50, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'paymentEvents', field: 'subscriptionId', value: subId, limit: 50, authHeader: auth }).catch(() => []),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'invoices', field: 'subscriptionId', value: subId, limit: 50, authHeader: auth }).catch(() => []),
      getFirestoreDoc({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionPath: 'hardware_orders', docId: `hw_${subId}`, authHeader: auth }).catch(() => null),
      runFirestoreQuery({ projectId: ctx.projectId, apiKey: ctx.apiKey, collectionId: 'subscription_notes', field: 'subscriptionId', value: subId, limit: 50, authHeader: auth }).catch(() => [])
    ]);

    return jsonResponse({
      subscription: { id: subId, ...subDoc },
      payments,
      events,
      invoices,
      hardwareOrder: hwOrder,
      notes
    });
  }

  // 6. POST /api/admin/subscriptions/:id/action — Confirmed & Audited Admin Operations
  const subActionMatch = url.pathname.match(/^\/api\/admin\/subscriptions\/([^/]+)\/action$/);
  if (subActionMatch && request.method === 'POST') {
    const subId = decodeURIComponent(subActionMatch[1]).trim();
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      reason?: string;
      paymentId?: string;
      extendDays?: number;
      targetPlanId?: string;
      note?: string;
    };
    const action = (body.action || '').trim().toLowerCase();
    const reason = (body.reason || '').trim();
    if (!reason || reason.length < 3) {
      return errorResponse('REASON_REQUIRED', 'Audit reason (min 3 chars) is required for admin subscription actions.', 400);
    }

    const subDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: subId,
      authHeader: auth
    });
    if (!subDoc) return errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found.', 404);

    if (action === 'cancel') {
      const cancelRes = await cancelAutopaySubscription({
        ctx,
        subscriptionId: subId,
        actorUid: ctx.authUser!.uid,
        isAdmin: true,
        reason
      });
      if (!cancelRes.ok) {
        return errorResponse('CASHFREE_CANCEL_FAILED', cancelRes.message, cancelRes.status);
      }
      await auditAdminEvent(ctx, auth, 'ADMIN_CANCEL_SUBSCRIPTION', subId, { reason });
      return jsonResponse({ success: true, message: cancelRes.message });
    }

    if (action === 'retry_payment') {
      if (!body.paymentId) {
        return errorResponse('PAYMENT_ID_REQUIRED', 'Failed paymentId required for retry.', 400);
      }
      const retryRes = await retryFailedCharge({
        ctx,
        subscriptionId: subId,
        paymentId: body.paymentId,
        actorUid: ctx.authUser!.uid
      });
      if (!retryRes.ok) return errorResponse('RETRY_FAILED', retryRes.message, retryRes.status);
      return jsonResponse({ success: true, message: retryRes.message });
    }

    if (action === 'suspend' || action === 'restore') {
      const currentSt = String(subDoc.subscriptionStatus || subDoc.status || 'ACTIVE').toUpperCase() as SubscriptionStatus;
      const targetSt: SubscriptionStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
      try {
        assertLegalSubscriptionTransition(currentSt, targetSt, `admin_${action}`);
      } catch (e) {
        return errorResponse('ILLEGAL_TRANSITION', e instanceof Error ? e.message : 'Illegal state transition.', 409);
      }
      const access = computeAccessStatus({
        paidThroughDate: typeof subDoc.paidThroughDate === 'string' ? subDoc.paidThroughDate : null,
        suspended: action === 'suspend',
        subscriptionStatus: targetSt
      });
      const nowIso = new Date().toISOString();
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: auth,
        writes: [
          {
            collectionPath: 'subscriptions',
            docId: subId,
            data: {
              subscriptionStatus: targetSt,
              status: targetSt,
              suspended: action === 'suspend',
              accessStatus: access.accessStatus,
              updatedAt: nowIso
            }
          },
          ...(subDoc.businessId
            ? [
                {
                  collectionPath: 'businesses',
                  docId: String(subDoc.businessId),
                  data: {
                    paymentStatus: action === 'suspend' ? 'suspended' : 'paid',
                    updatedAt: nowIso
                  }
                }
              ]
            : [])
        ]
      });
      await auditAdminEvent(ctx, auth, `ADMIN_${action.toUpperCase()}_SUBSCRIPTION`, subId, { reason });
      return jsonResponse({ success: true, subscriptionStatus: targetSt, accessStatus: access.accessStatus });
    }

    if (action === 'extend_validity') {
      const days = Math.max(1, Math.min(365, Number(body.extendDays || 30)));
      const baseMs = Math.max(Date.now(), Date.parse(String(subDoc.paidThroughDate || '')) || 0);
      const nextValid = new Date(baseMs + days * 86_400_000).toISOString();
      const nowIso = new Date().toISOString();
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: auth,
        writes: [
          {
            collectionPath: 'subscriptions',
            docId: subId,
            data: {
              paidThroughDate: nextValid,
              validUntil: nextValid,
              currentPeriodEnd: nextValid,
              accessStatus: 'ACTIVE',
              updatedAt: nowIso
            }
          },
          ...(subDoc.businessId
            ? [
                {
                  collectionPath: 'businesses',
                  docId: String(subDoc.businessId),
                  data: { validUntil: nextValid, paymentStatus: 'paid', updatedAt: nowIso }
                }
              ]
            : [])
        ]
      });
      await auditAdminEvent(ctx, auth, 'ADMIN_EXTEND_VALIDITY', subId, { days, nextValid, reason });
      return jsonResponse({ success: true, paidThroughDate: nextValid });
    }

    if (action === 'request_plan_change') {
      if (!body.targetPlanId) {
        return errorResponse('TARGET_PLAN_REQUIRED', 'targetPlanId is required.', 400);
      }
      const nowIso = new Date().toISOString();
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'subscriptions',
        docId: subId,
        data: {
          pendingPlanChangeRequest: {
            targetPlanId: body.targetPlanId,
            requestedBy: ctx.authUser!.uid,
            reason,
            requestedAt: nowIso,
            awaitingCustomerApproval: true
          },
          updatedAt: nowIso
        },
        authHeader: auth
      });
      await auditAdminEvent(ctx, auth, 'ADMIN_REQUEST_PLAN_CHANGE', subId, {
        targetPlanId: body.targetPlanId,
        reason
      });
      return jsonResponse({ success: true, message: 'Plan change request recorded; awaiting explicit customer approval.' });
    }

    if (action === 'add_note') {
      const noteId = `note_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: auth,
        writes: [
          {
            collectionPath: 'subscription_notes',
            docId: noteId,
            mustNotExist: true,
            data: {
              id: noteId,
              subscriptionId: subId,
              note: (body.note || reason).slice(0, 800),
              authorUid: ctx.authUser!.uid,
              authorEmail: ctx.authUser!.email || '',
              createdAt: new Date().toISOString()
            }
          }
        ]
      });
      await auditAdminEvent(ctx, auth, 'ADMIN_ADD_SUB_NOTE', subId, { noteId });
      return jsonResponse({ success: true, noteId });
    }

    return errorResponse('INVALID_ACTION', `Unsupported admin subscription action: ${action}`, 400);
  }

  // 7. Hardware Orders Fulfillment Admin Routes
  if (url.pathname === '/api/admin/hardware-orders' && request.method === 'GET') {
    const orders = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'hardware_orders',
      limit: 300,
      authHeader: auth
    }).catch(() => []);
    return jsonResponse({ orders });
  }

  const hwMatch = url.pathname.match(/^\/api\/admin\/hardware-orders\/([^/]+)$/);
  if (hwMatch && (request.method === 'PATCH' || request.method === 'POST')) {
    const orderId = decodeURIComponent(hwMatch[1]).trim();
    const parsed = await parseValidatedBody(request, HardwareOrderUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const existing = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'hardware_orders',
      docId: orderId,
      authHeader: auth
    });
    if (!existing) return errorResponse('ORDER_NOT_FOUND', 'Hardware order not found.', 404);

    const nowIso = new Date().toISOString();
    const updates = {
      status: parsed.data.status,
      ...(parsed.data.courierName !== undefined ? { courierName: parsed.data.courierName } : {}),
      ...(parsed.data.trackingId !== undefined ? { trackingId: parsed.data.trackingId } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      updatedAt: nowIso
    };
    await patchFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'hardware_orders',
      docId: orderId,
      data: updates,
      authHeader: auth
    });
    await auditAdminEvent(ctx, auth, `HARDWARE_ORDER_${parsed.data.status}`, orderId, updates);

    if (parsed.data.status === 'DISPATCHED') {
      await sendDeduplicatedNotification({
        ctx,
        adminAuthHeader: auth,
        uniqueEventKey: `hw_dispatch_${orderId}`,
        ownerId: String(existing.ownerUid || existing.ownerId || ''),
        businessId: String(existing.businessId || ''),
        eventType: 'HARDWARE_DISPATCHED',
        businessName: String(existing.businessName || ''),
        planName: String(existing.itemDescription || 'NFC + QR Stand'),
        courierName: parsed.data.courierName || String(existing.courierName || ''),
        trackingId: parsed.data.trackingId || String(existing.trackingId || '')
      });
    }

    return jsonResponse({ success: true, order: { ...existing, ...updates } });
  }

  return null;
}
