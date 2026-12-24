/**
 * Part D §3–8, §10, §14 — Authoritative Subscription, AutoPay, Webhook,
 * Dunning & Reconciliation Orchestration Service.
 */

import {
  createCashfreeSubscription,
  ensureCashfreePlan,
  fetchCashfreeSubscription,
  fetchCashfreeSubscriptionPayments,
  getCashfreeSubscriptionsConfig,
  manageCashfreeSubscription,
  retryCashfreeSubscriptionPayment
} from '../../_lib/cashfree-subscriptions.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  AtomicWriteOperation,
  FirestoreConflictError,
  commitFirestoreWrites,
  getFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import type { ApiContext } from '../../_lib/types.ts';
import {
  buildSingleHardwareOrderWrite,
  prepareSequentialGstInvoiceWrites,
  sendDeduplicatedNotification
} from './fulfillment.service.ts';
import {
  loadBillingSettings,
  resolveServerPlanById,
  seedDefaultPlansIfEmpty
} from './plans.repo.ts';
import {
  IllegalStateTransitionError,
  MandateStatus,
  PaymentStatus,
  SubscriptionStatus,
  assertLegalSubscriptionTransition,
  calculateNextPaidThroughDate,
  computeAccessStatus,
  mapCashfreeStatusToInternal
} from './state-machine.ts';

export interface SubscriptionWebhookInput {
  eventType: string;
  eventTime?: string;
  subscriptionId: string;
  cfSubscriptionId?: string;
  rawSubscriptionStatus?: string;
  authorizationStatus?: string;
  cfPaymentId?: string;
  paymentAmount?: number;
  paymentCurrency?: string;
  paymentMethod?: string;
  failureReason?: string;
}

export async function createRecurringSubscriptionIntent(params: {
  ctx: ApiContext;
  ownerUid: string;
  planId: string;
  businessId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  idempotencyKey?: string;
  consentTermsVersion?: string;
  shippingAddress?: Record<string, unknown>;
  origin: string;
}): Promise<
  | {
      ok: true;
      reused: boolean;
      subscriptionId: string;
      cfSubscriptionId: string;
      subscriptionSessionId: string;
      authLink?: string;
      environment: 'sandbox' | 'production';
      planId: string;
      planName: string;
      planVersion: number;
      amount: number;
      intervalCount: number;
      intervalUnit: 'MONTH' | 'YEAR';
      firstBillingDate: string;
      nextAutoDebitDate: string;
      appId: string;
    }
  | { ok: false; status: number; code: string; message: string }
> {
  const { ctx, ownerUid, businessId } = params;
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) {
    return {
      ok: false,
      status: 503,
      code: 'ADMIN_UNAVAILABLE',
      message: 'Billing service credentials unavailable.'
    };
  }

  await seedDefaultPlansIfEmpty(ctx, adminHeader);
  const [plan, billingSettings] = await Promise.all([
    resolveServerPlanById({ ctx, planId: params.planId, adminAuthHeader: adminHeader }),
    loadBillingSettings(ctx, adminHeader)
  ]);

  if (!plan || plan.archived) {
    return {
      ok: false,
      status: 404,
      code: 'PLAN_NOT_FOUND',
      message: 'Selected subscription plan does not exist or is archived.'
    };
  }

  const cfCfg = getCashfreeSubscriptionsConfig(ctx.env, billingSettings.environment);
  if (!cfCfg) {
    return {
      ok: false,
      status: 500,
      code: 'CASHFREE_NOT_CONFIGURED',
      message: 'Cashfree gateway credentials are not configured on the server.'
    };
  }

  const cleanKey = (params.idempotencyKey || `${ownerUid}_${businessId}_${plan.id}_v${plan.currentVersion}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);

  // Check idempotency ledger so double-clicking checkout returns the existing subscription session
  const existingIntent = await getFirestoreDoc({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    collectionPath: 'payment_intents',
    docId: `sub_idem_${cleanKey}`,
    authHeader: adminHeader
  }).catch(() => null);

  if (existingIntent && existingIntent.ownerUid === ownerUid && typeof existingIntent.subscriptionSessionId === 'string') {
    const existingSub = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: String(existingIntent.subscriptionId),
      authHeader: adminHeader
    }).catch(() => null);

    if (
      existingSub &&
      (existingSub.subscriptionStatus === 'PENDING' ||
        existingSub.subscriptionStatus === 'AUTHORIZATION_PENDING')
    ) {
      return {
        ok: true,
        reused: true,
        subscriptionId: String(existingIntent.subscriptionId),
        cfSubscriptionId: String(existingIntent.cfSubscriptionId || ''),
        subscriptionSessionId: String(existingIntent.subscriptionSessionId),
        authLink: typeof existingIntent.authLink === 'string' ? existingIntent.authLink : undefined,
        environment: cfCfg.environment,
        planId: plan.id,
        planName: plan.name,
        planVersion: plan.currentVersion,
        amount: plan.price,
        intervalCount: plan.intervalCount,
        intervalUnit: plan.intervalUnit,
        firstBillingDate: String(existingIntent.createdAt || new Date().toISOString()),
        nextAutoDebitDate: String(existingIntent.nextAutoDebitDate || ''),
        appId: cfCfg.appId
      };
    }
  }

  const ensurePlanRes = await ensureCashfreePlan({
    cfg: cfCfg,
    planId: plan.cashfreePlanId,
    planName: plan.name,
    recurringAmount: plan.price,
    maxAmount: Math.max(plan.maxAmount, plan.price),
    maxCycles: plan.maxCycles,
    intervalCount: plan.intervalCount,
    intervalType: plan.intervalUnit,
    note: plan.description
  });
  if (!ensurePlanRes.ok) {
    return {
      ok: false,
      status: ensurePlanRes.status >= 400 && ensurePlanRes.status < 500 ? ensurePlanRes.status : 422,
      code: 'CASHFREE_PLAN_ERROR',
      message: ensurePlanRes.message
    };
  }

  const nowIso = new Date().toISOString();
  const subscriptionId = `sub_ap_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const nextAutoDebitDate = calculateNextPaidThroughDate({
    intervalMonths: plan.intervalUnit === 'YEAR' ? plan.intervalCount * 12 : plan.intervalCount
  });
  const expiryDate = new Date();
  expiryDate.setUTCFullYear(expiryDate.getUTCFullYear() + 10);

  const returnUrl = `${params.origin}/billing/return?subscription_id=${encodeURIComponent(
    subscriptionId
  )}&shopId=${encodeURIComponent(businessId)}`;

  const cfSub = await createCashfreeSubscription({
    cfg: cfCfg,
    subscriptionId,
    cfPlanId: ensurePlanRes.cfPlanId,
    customerId: `cust_${ownerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36)}`,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    customerPhone: params.customerPhone,
    // First cycle is collected upfront via verified AUTH so Day-0 access only activates after full Cycle-1 settlement,
    // while recurring AutoPay charges commence cleanly on Cycle 2 after the mandatory 24h RBI Pre-Debit Notice.
    authorizationAmount: plan.price,
    authorizationRefund: false,
    firstChargeTimeIso: nextAutoDebitDate,
    expiryTimeIso: expiryDate.toISOString(),
    returnUrl,
    requestId: `req_${cleanKey}`
  });

  if (!cfSub.ok) {
    return {
      ok: false,
      status: cfSub.status >= 400 && cfSub.status < 500 ? cfSub.status : 422,
      code: 'CASHFREE_SUBSCRIPTION_FAILED',
      message: cfSub.message
    };
  }

  const consentId = `cons_${subscriptionId}`;
  const existingBiz = await getFirestoreDoc({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    collectionPath: 'businesses',
    docId: businessId,
    authHeader: adminHeader
  }).catch(() => null);

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: adminHeader,
    writes: [
      {
        collectionPath: 'payment_intents',
        docId: `sub_idem_${cleanKey}`,
        data: {
          id: `sub_idem_${cleanKey}`,
          subscriptionId,
          cfSubscriptionId: cfSub.cfSubscriptionId,
          subscriptionSessionId: cfSub.subscriptionSessionId,
          authLink: cfSub.authLink || '',
          ownerUid,
          businessId,
          planId: plan.id,
          planVersion: plan.currentVersion,
          amount: plan.price,
          nextAutoDebitDate,
          status: 'PENDING',
          createdAt: nowIso
        }
      },
      {
        collectionPath: 'consent_records',
        docId: consentId,
        mustNotExist: true,
        data: {
          id: consentId,
          ownerId: ownerUid,
          ownerUid,
          businessId,
          subscriptionId,
          planId: plan.id,
          planVersion: plan.currentVersion,
          authorizedAmount: plan.price,
          frequency: `Every ${plan.intervalCount} ${plan.intervalUnit.toLowerCase()}`,
          firstChargeDate: nowIso,
          nextAutoDebitDate,
          termsVersion: params.consentTermsVersion || billingSettings.termsVersion,
          acceptedAt: nowIso
        }
      },
      {
        collectionPath: 'subscriptions',
        docId: subscriptionId,
        mustNotExist: true,
        data: {
          id: subscriptionId,
          subscriptionId,
          cfSubscriptionId: cfSub.cfSubscriptionId,
          cfPlanId: ensurePlanRes.cfPlanId,
          ownerId: ownerUid,
          ownerUid,
          userId: ownerUid,
          businessId,
          shopId: businessId,
          businessName: String(existingBiz?.businessName || params.customerName),
          customerEmail: params.customerEmail,
          planId: plan.id,
          planCode: plan.code,
          planName: plan.name,
          planVersion: plan.currentVersion,
          price: plan.price,
          amount: plan.price,
          currency: 'INR',
          intervalUnit: plan.intervalUnit,
          intervalCount: plan.intervalCount,
          durationDays: plan.durationDays,
          autoRenew: true,
          paymentSource: 'cashfree_autopay',
          paymentStatus: 'PENDING',
          mandateStatus: 'PENDING',
          subscriptionStatus: 'PENDING',
          status: 'PENDING',
          accessStatus: 'PENDING',
          paidThroughDate: existingBiz && typeof existingBiz.validUntil === 'string' ? existingBiz.validUntil : null,
          nextBillingDate: nextAutoDebitDate,
          successfulDebitsCount: 0,
          firstCyclePaid: false,
          failedAttempts: 0,
          hardwareEligibilityRule: plan.hardwareEligibilityRule,
          qrIncluded: plan.qrIncluded,
          nfcIncluded: plan.nfcIncluded,
          shippingAddress: params.shippingAddress || null,
          consentId,
          createdAt: nowIso,
          updatedAt: nowIso
        }
      }
    ]
  });

  await sendDeduplicatedNotification({
    ctx,
    adminAuthHeader: adminHeader,
    uniqueEventKey: `sub_created_${subscriptionId}`,
    ownerId: ownerUid,
    businessId,
    recipientEmail: params.customerEmail,
    eventType: 'SUBSCRIPTION_CREATED',
    businessName: String(existingBiz?.businessName || params.customerName),
    planName: plan.name,
    amount: plan.price,
    nextBillingDate: nextAutoDebitDate
  });

  return {
    ok: true,
    reused: false,
    subscriptionId,
    cfSubscriptionId: cfSub.cfSubscriptionId,
    subscriptionSessionId: cfSub.subscriptionSessionId,
    authLink: cfSub.authLink,
    environment: cfCfg.environment,
    planId: plan.id,
    planName: plan.name,
    planVersion: plan.currentVersion,
    amount: plan.price,
    intervalCount: plan.intervalCount,
    intervalUnit: plan.intervalUnit,
    firstBillingDate: nowIso,
    nextAutoDebitDate,
    appId: cfCfg.appId
  };
}

/**
 * Processes a verified webhook event (or S2S status sync) safely, enforcing idempotency in `paymentEvents`,
 * strict server state-machine transitions, atomic invoices & at-most-once hardware order generation.
 */
export async function processVerifiedSubscriptionEvent(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  eventKey: string;
  input: SubscriptionWebhookInput;
  recordEventFirst?: boolean;
}): Promise<{
  ok: boolean;
  alreadyProcessed: boolean;
  subscriptionStatus?: SubscriptionStatus;
  accessStatus?: string;
  invoiceNumber?: string;
  hardwareOrderId?: string;
  error?: string;
}> {
  const { ctx, adminAuthHeader, eventKey, input } = params;
  const safeEventDocId = `evt_${eventKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)}`;
  const nowIso = new Date().toISOString();

  // 1. Store raw/sanitized event first in paymentEvents with create-only unique key
  if (params.recordEventFirst !== false) {
    try {
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: adminAuthHeader,
        writes: [
          {
            collectionPath: 'paymentEvents',
            docId: safeEventDocId,
            mustNotExist: true,
            data: {
              id: safeEventDocId,
              eventKey,
              eventType: input.eventType,
              subscriptionId: input.subscriptionId,
              cfSubscriptionId: input.cfSubscriptionId || '',
              cfPaymentId: input.cfPaymentId || '',
              rawStatus: input.rawSubscriptionStatus || input.authorizationStatus || '',
              processedAt: nowIso
            }
          }
        ]
      });
    } catch (err: unknown) {
      if (err instanceof FirestoreConflictError) {
        return { ok: true, alreadyProcessed: true };
      }
      throw err;
    }
  }

  const subDoc = await getFirestoreDoc({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    collectionPath: 'subscriptions',
    docId: input.subscriptionId,
    authHeader: adminAuthHeader
  });

  if (!subDoc) {
    return { ok: false, alreadyProcessed: false, error: 'SUBSCRIPTION_NOT_FOUND' };
  }

  const currentSubStatus = (String(subDoc.subscriptionStatus || subDoc.status || 'PENDING').toUpperCase()) as SubscriptionStatus;
  let nextSubStatus: SubscriptionStatus = currentSubStatus;
  let nextMandateStatus: MandateStatus = (String(subDoc.mandateStatus || 'PENDING').toUpperCase()) as MandateStatus;
  let nextPaymentStatus: PaymentStatus = (String(subDoc.paymentStatus || 'PENDING').toUpperCase()) as PaymentStatus;
  let paidThroughDate: string | null =
    typeof subDoc.paidThroughDate === 'string' && subDoc.paidThroughDate ? subDoc.paidThroughDate : null;
  let nextBillingDate: string | null =
    typeof subDoc.nextBillingDate === 'string' && subDoc.nextBillingDate ? subDoc.nextBillingDate : null;
  let successfulDebitsCount = Number(subDoc.successfulDebitsCount || 0);
  let firstCyclePaid = Boolean(subDoc.firstCyclePaid);
  let failedAttempts = Number(subDoc.failedAttempts || 0);

  const eventUpper = input.eventType.toUpperCase();
  const billingSettings = await loadBillingSettings(ctx, adminAuthHeader);
  const ownerId = String(subDoc.ownerId || subDoc.ownerUid || subDoc.userId || '');
  const businessId = String(subDoc.businessId || subDoc.shopId || '');
  const businessName = String(subDoc.businessName || 'Qorbiq Business');
  const planId = String(subDoc.planId || 'plan_annual');
  const planObj = (await resolveServerPlanById({ ctx, planId, adminAuthHeader })) || {
    id: planId,
    code: String(subDoc.planCode || 'ANNUAL'),
    name: String(subDoc.planName || 'Qorbiq AI'),
    price: Number(subDoc.price || 2999),
    currency: 'INR' as const,
    intervalUnit: (subDoc.intervalUnit === 'YEAR' ? 'YEAR' : 'MONTH') as 'MONTH' | 'YEAR',
    intervalCount: Number(subDoc.intervalCount || 12),
    durationDays: Number(subDoc.durationDays || 365),
    autoPay: true,
    qrIncluded: subDoc.qrIncluded !== false,
    nfcIncluded: subDoc.nfcIncluded !== false,
    gstInclusive: true,
    gstRatePct: billingSettings.defaultGstRatePct,
    sacCode: billingSettings.sacCode,
    maxCycles: 20,
    maxAmount: Number(subDoc.price || 2999),
    hardwareEligibilityRule: (subDoc.hardwareEligibilityRule === 'AFTER_SECOND_RECURRING_DEBIT'
      ? 'AFTER_SECOND_RECURRING_DEBIT'
      : 'AFTER_ACTIVATION') as 'AFTER_ACTIVATION' | 'AFTER_SECOND_RECURRING_DEBIT',
    visibility: 'PUBLIC' as const,
    featured: false,
    archived: false,
    currentVersion: Number(subDoc.planVersion || 1),
    cashfreePlanId: String(subDoc.cfPlanId || 'qorbiq_annual_v1'),
    description: '',
    tagline: '',
    features: [],
    createdAt: nowIso,
    updatedAt: nowIso
  };

  let isPaidSuccessEvent = false;
  let paidAmount = Number(input.paymentAmount || subDoc.price || planObj.price);
  const paymentDocId = input.cfPaymentId ? `subpay_${input.cfPaymentId}` : '';

  if (eventUpper === 'SUBSCRIPTION_AUTH_STATUS') {
    const authSt = (input.authorizationStatus || '').toUpperCase();
    if (authSt === 'SUCCESS') {
      nextMandateStatus = 'AUTHORIZED';
      if (paidAmount >= planObj.price * 0.99) {
        isPaidSuccessEvent = true;
        nextPaymentStatus = 'PAID';
        nextSubStatus = 'ACTIVE';
      } else {
        // Only ₹1 test auth occurred; await real full Cycle-1 settlement before granting paid access
        nextPaymentStatus = 'AUTHORIZED';
        nextSubStatus = currentSubStatus === 'ACTIVE' ? 'ACTIVE' : 'AUTHORIZATION_PENDING';
      }
    } else if (authSt === 'PENDING') {
      nextMandateStatus = 'BANK_APPROVAL_PENDING';
      nextSubStatus = 'AUTHORIZATION_PENDING';
    } else if (authSt === 'FAILED') {
      nextMandateStatus = 'FAILED';
      nextPaymentStatus = 'FAILED';
      nextSubStatus = 'PAYMENT_FAILED';
      failedAttempts += 1;
    }
  } else if (eventUpper === 'SUBSCRIPTION_PAYMENT_SUCCESS') {
    isPaidSuccessEvent = true;
    nextMandateStatus = 'AUTHORIZED';
    nextPaymentStatus = 'PAID';
    nextSubStatus = 'ACTIVE';
    failedAttempts = 0;
  } else if (eventUpper === 'SUBSCRIPTION_PAYMENT_FAILED') {
    nextPaymentStatus = 'FAILED';
    nextSubStatus = currentSubStatus === 'ACTIVE' || currentSubStatus === 'PAST_DUE' ? 'PAST_DUE' : 'PAYMENT_FAILED';
    failedAttempts += 1;
  } else if (eventUpper === 'SUBSCRIPTION_PAYMENT_CANCELLED') {
    nextPaymentStatus = 'FAILED';
    nextSubStatus = 'CANCELLED';
    nextMandateStatus = 'REVOKED';
  } else if (eventUpper === 'SUBSCRIPTION_STATUS_CHANGED' && input.rawSubscriptionStatus) {
    const mapped = mapCashfreeStatusToInternal(input.rawSubscriptionStatus);
    nextMandateStatus = mapped.mandateStatus;
    // Ignore stale downgrade from CANCELLED -> ACTIVE or EXPIRED -> ACTIVE
    try {
      nextSubStatus = assertLegalSubscriptionTransition(currentSubStatus, mapped.subscriptionStatus, input.eventType);
    } catch (transErr) {
      if (transErr instanceof IllegalStateTransitionError) {
        await commitFirestoreWrites({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          authHeader: adminAuthHeader,
          writes: [
            {
              collectionPath: 'admin_audit_logs',
              docId: `audit_illegal_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`,
              data: {
                action: 'ILLEGAL_STATE_TRANSITION_REJECTED',
                subscriptionId: input.subscriptionId,
                fromState: transErr.fromState,
                toState: transErr.toState,
                eventType: input.eventType,
                createdAt: nowIso
              }
            }
          ]
        }).catch(() => undefined);
        return { ok: true, alreadyProcessed: true, subscriptionStatus: currentSubStatus };
      }
      throw transErr;
    }
  }

  // Enforce legal state machine even for non-status-changed paths
  try {
    assertLegalSubscriptionTransition(currentSubStatus, nextSubStatus, eventUpper);
  } catch {
    return { ok: true, alreadyProcessed: true, subscriptionStatus: currentSubStatus };
  }

  const atomicWrites: AtomicWriteOperation[] = [];
  let createdInvoiceNumber: string | undefined;
  let createdHardwareOrderId: string | undefined;

  if (isPaidSuccessEvent && paymentDocId) {
    const existingPayDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscription_payments',
      docId: paymentDocId,
      authHeader: adminAuthHeader
    }).catch(() => null);

    if (!existingPayDoc) {
      successfulDebitsCount += 1;
      firstCyclePaid = true;
      const intervalMonths = planObj.intervalUnit === 'YEAR' ? planObj.intervalCount * 12 : planObj.intervalCount;
      paidThroughDate = calculateNextPaidThroughDate({
        existingPaidThroughDate: paidThroughDate,
        intervalMonths
      });
      nextBillingDate = paidThroughDate;

      const invoiceId = `inv_${paymentDocId}`;
      const invPrep = await prepareSequentialGstInvoiceWrites({
        ctx,
        adminAuthHeader,
        invoiceId,
        ownerId,
        businessId,
        businessName,
        subscriptionId: input.subscriptionId,
        paymentId: input.cfPaymentId || paymentDocId,
        orderId: input.subscriptionId,
        plan: planObj,
        paidAmount,
        paymentSource: 'cashfree_autopay',
        billingSettings
      });
      createdInvoiceNumber = invPrep.invoiceNumber;

      atomicWrites.push(
        ...invPrep.writes,
        {
          collectionPath: 'subscription_payments',
          docId: paymentDocId,
          mustNotExist: true,
          data: {
            id: paymentDocId,
            cfPaymentId: input.cfPaymentId || paymentDocId,
            subscriptionId: input.subscriptionId,
            ownerId,
            ownerUid: ownerId,
            businessId,
            planId: planObj.id,
            planVersion: planObj.currentVersion,
            amount: paidAmount,
            currency: 'INR',
            paymentSource: 'cashfree_autopay',
            paymentMethod: input.paymentMethod || 'autopay',
            paymentStatus: 'PAID',
            cycleNumber: successfulDebitsCount,
            invoiceId,
            invoiceNumber: createdInvoiceNumber,
            paidAt: input.eventTime || nowIso,
            createdAt: nowIso
          }
        }
      );

      // Conditionally create AT MOST ONE hardware order if eligible and not already present
      const hwDocId = `hw_${input.subscriptionId}`;
      const existingHw = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'hardware_orders',
        docId: hwDocId,
        authHeader: adminAuthHeader
      }).catch(() => null);

      if (!existingHw) {
        const bizDoc = businessId
          ? await getFirestoreDoc({
              projectId: ctx.projectId,
              apiKey: ctx.apiKey,
              collectionPath: 'businesses',
              docId: businessId,
              authHeader: adminAuthHeader
            }).catch(() => null)
          : null;

        const hwWrite = buildSingleHardwareOrderWrite({
          subscriptionId: input.subscriptionId,
          ownerId,
          businessId,
          businessName,
          qrCode: typeof bizDoc?.qrCode === 'string' ? bizDoc.qrCode : undefined,
          plan: planObj,
          subscriptionStatus: nextSubStatus,
          firstCyclePaid,
          successfulDebitsCount,
          shippingAddress: (subDoc.shippingAddress as Record<string, unknown>) || null
        });
        if (hwWrite) {
          createdHardwareOrderId = hwWrite.docId;
          atomicWrites.push(hwWrite);
        }
      }
    }
  } else if (nextPaymentStatus === 'FAILED' && input.cfPaymentId) {
    const failedPayDocId = `subpay_${input.cfPaymentId}_fail`;
    atomicWrites.push({
      collectionPath: 'subscription_payments',
      docId: failedPayDocId,
      data: {
        id: failedPayDocId,
        cfPaymentId: input.cfPaymentId,
        subscriptionId: input.subscriptionId,
        ownerId,
        ownerUid: ownerId,
        businessId,
        planId: planObj.id,
        planVersion: planObj.currentVersion,
        amount: paidAmount,
        currency: 'INR',
        paymentSource: 'cashfree_autopay',
        paymentStatus: 'FAILED',
        failureReason: input.failureReason || 'Debit attempt failed',
        createdAt: nowIso
      }
    });
  }

  const accessEval = computeAccessStatus({
    paidThroughDate,
    gracePeriodDays: billingSettings.gracePeriodDays,
    suspended: Boolean(subDoc.suspended || nextSubStatus === 'SUSPENDED'),
    subscriptionStatus: nextSubStatus
  });

  atomicWrites.push(
    {
      collectionPath: 'subscriptions',
      docId: input.subscriptionId,
      data: {
        ...(input.cfSubscriptionId ? { cfSubscriptionId: input.cfSubscriptionId } : {}),
        paymentStatus: nextPaymentStatus,
        mandateStatus: nextMandateStatus,
        subscriptionStatus: nextSubStatus,
        status: nextSubStatus,
        accessStatus: accessEval.accessStatus,
        paidThroughDate,
        currentPeriodEnd: paidThroughDate,
        validUntil: paidThroughDate,
        nextBillingDate: nextSubStatus === 'CANCELLED' ? null : nextBillingDate,
        successfulDebitsCount,
        firstCyclePaid,
        failedAttempts,
        updatedAt: nowIso
      }
    },
    {
      collectionPath: 'customer_entitlements',
      docId: `ent_${businessId || input.subscriptionId}`,
      data: {
        id: `ent_${businessId || input.subscriptionId}`,
        ownerId,
        ownerUid: ownerId,
        businessId,
        subscriptionId: input.subscriptionId,
        paymentSource: 'cashfree_autopay',
        subscriptionStatus: nextSubStatus,
        mandateStatus: nextMandateStatus,
        paymentStatus: nextPaymentStatus,
        accessStatus: accessEval.accessStatus,
        paidThroughDate,
        graceEndsAt: accessEval.graceEndsAt,
        updatedAt: nowIso
      }
    }
  );

  if (businessId) {
    const bizPaymentStatus =
      accessEval.accessStatus === 'ACTIVE' || accessEval.accessStatus === 'GRACE'
        ? 'paid'
        : accessEval.accessStatus === 'SUSPENDED'
          ? 'suspended'
          : accessEval.accessStatus === 'LIMITED'
            ? 'expired'
            : 'pending';

    atomicWrites.push({
      collectionPath: 'businesses',
      docId: businessId,
      data: {
        paymentStatus: bizPaymentStatus,
        subscriptionId: input.subscriptionId,
        planId: planObj.id,
        planVersion: planObj.currentVersion,
        ...(paidThroughDate ? { validUntil: paidThroughDate } : {}),
        updatedAt: nowIso
      }
    });
  }

  await commitFirestoreWrites({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    authHeader: adminAuthHeader,
    writes: atomicWrites
  });

  // Deduplicated lifecycle notification (fault-isolated)
  const recipientEmail = String(subDoc.customerEmail || '');
  if (isPaidSuccessEvent) {
    await sendDeduplicatedNotification({
      ctx,
      adminAuthHeader,
      uniqueEventKey: `${successfulDebitsCount <= 1 ? 'first_pay' : 'rec_pay'}_${input.cfPaymentId || eventKey}`,
      ownerId,
      businessId,
      recipientEmail,
      eventType: successfulDebitsCount <= 1 ? 'FIRST_PAYMENT_SUCCESS' : 'RECURRING_PAYMENT_SUCCESS',
      businessName,
      planName: planObj.name,
      amount: paidAmount,
      nextBillingDate: paidThroughDate || undefined
    });
  } else if (nextPaymentStatus === 'FAILED') {
    await sendDeduplicatedNotification({
      ctx,
      adminAuthHeader,
      uniqueEventKey: `pay_fail_${input.cfPaymentId || eventKey}`,
      ownerId,
      businessId,
      recipientEmail,
      eventType: accessEval.accessStatus === 'LIMITED' ? 'ACCESS_LIMITED' : 'PAYMENT_FAILED',
      businessName,
      planName: planObj.name,
      amount: paidAmount
    });
  } else if (nextSubStatus === 'CANCELLED') {
    await sendDeduplicatedNotification({
      ctx,
      adminAuthHeader,
      uniqueEventKey: `sub_cancel_${input.subscriptionId}`,
      ownerId,
      businessId,
      recipientEmail,
      eventType: 'SUBSCRIPTION_CANCELLED',
      businessName,
      planName: planObj.name,
      nextBillingDate: paidThroughDate || undefined
    });
  }

  return {
    ok: true,
    alreadyProcessed: false,
    subscriptionStatus: nextSubStatus,
    accessStatus: accessEval.accessStatus,
    invoiceNumber: createdInvoiceNumber,
    hardwareOrderId: createdHardwareOrderId
  };
}

/**
 * Performs Server-to-Server (S2S) verification with Cashfree Subscriptions API.
 * Never activates based on browser return URL parameters.
 */
export async function verifySubscriptionS2S(params: {
  ctx: ApiContext;
  subscriptionId: string;
  actorUid?: string;
}): Promise<{ ok: boolean; status: number; data?: Record<string, unknown>; message?: string }> {
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: params.ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: params.ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) {
    return { ok: false, status: 503, message: 'Admin credentials unavailable.' };
  }

  const subDoc = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'subscriptions',
    docId: params.subscriptionId,
    authHeader: adminHeader
  });
  if (!subDoc) {
    return { ok: false, status: 404, message: 'Subscription not found.' };
  }

  if (
    params.actorUid &&
    subDoc.ownerId !== params.actorUid &&
    subDoc.ownerUid !== params.actorUid &&
    subDoc.userId !== params.actorUid
  ) {
    return { ok: false, status: 403, message: 'Forbidden: you do not own this subscription.' };
  }

  const settings = await loadBillingSettings(params.ctx, adminHeader);
  const cfg = getCashfreeSubscriptionsConfig(params.ctx.env, settings.environment);
  if (!cfg) {
    return { ok: false, status: 500, message: 'Cashfree credentials missing.' };
  }

  const [cfSubRes, cfPaysRes] = await Promise.all([
    fetchCashfreeSubscription({ cfg, subscriptionId: params.subscriptionId }),
    fetchCashfreeSubscriptionPayments({ cfg, subscriptionId: params.subscriptionId })
  ]);

  if (!cfSubRes.ok) {
    return {
      ok: false,
      status: cfSubRes.status >= 400 && cfSubRes.status < 500 ? cfSubRes.status : 422,
      message: cfSubRes.message
    };
  }

  const cfStatus = String(cfSubRes.data.subscription_status || '');
  const authDetails = (cfSubRes.data.authorization_details || {}) as Record<string, unknown>;

  if (String(authDetails.authorization_status || '').toUpperCase() === 'SUCCESS') {
    await processVerifiedSubscriptionEvent({
      ctx: params.ctx,
      adminAuthHeader: adminHeader,
      eventKey: `s2s_auth_${params.subscriptionId}_${String(authDetails.cf_payment_id || 'init')}`,
      input: {
        eventType: 'SUBSCRIPTION_AUTH_STATUS',
        subscriptionId: params.subscriptionId,
        cfSubscriptionId: String(cfSubRes.data.cf_subscription_id || ''),
        authorizationStatus: 'SUCCESS',
        cfPaymentId: authDetails.cf_payment_id ? String(authDetails.cf_payment_id) : `auth_${params.subscriptionId}`,
        paymentAmount: Number(authDetails.authorization_amount || subDoc.price || 0)
      }
    });
  }

  if (cfPaysRes.ok) {
    for (const p of cfPaysRes.payments) {
      const pStatus = String(p.payment_status || '').toUpperCase();
      const cfPayId = String(p.cf_payment_id || p.payment_id || '');
      if (!cfPayId) continue;
      if (pStatus === 'SUCCESS') {
        await processVerifiedSubscriptionEvent({
          ctx: params.ctx,
          adminAuthHeader: adminHeader,
          eventKey: `s2s_pay_${cfPayId}`,
          input: {
            eventType: 'SUBSCRIPTION_PAYMENT_SUCCESS',
            subscriptionId: params.subscriptionId,
            cfPaymentId: cfPayId,
            paymentAmount: Number(p.payment_amount || subDoc.price || 0),
            paymentCurrency: 'INR',
            eventTime: typeof p.payment_initiated_date === 'string' ? p.payment_initiated_date : undefined
          }
        });
      } else if (pStatus === 'FAILED') {
        await processVerifiedSubscriptionEvent({
          ctx: params.ctx,
          adminAuthHeader: adminHeader,
          eventKey: `s2s_fail_${cfPayId}`,
          input: {
            eventType: 'SUBSCRIPTION_PAYMENT_FAILED',
            subscriptionId: params.subscriptionId,
            cfPaymentId: cfPayId,
            paymentAmount: Number(p.payment_amount || subDoc.price || 0),
            failureReason: String(p.payment_message || 'Payment failed')
          }
        });
      }
    }
  }

  if (cfStatus) {
    await processVerifiedSubscriptionEvent({
      ctx: params.ctx,
      adminAuthHeader: adminHeader,
      eventKey: `s2s_status_${params.subscriptionId}_${cfStatus}_${nowDateBucket()}`,
      input: {
        eventType: 'SUBSCRIPTION_STATUS_CHANGED',
        subscriptionId: params.subscriptionId,
        rawSubscriptionStatus: cfStatus
      }
    });
  }

  const refreshed = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'subscriptions',
    docId: params.subscriptionId,
    authHeader: adminHeader
  });

  return { ok: true, status: 200, data: refreshed || subDoc };
}

function nowDateBucket(): string {
  return new Date().toISOString().slice(0, 16);
}

/**
 * Cancels AutoPay ONLY after Cashfree confirms cancellation via server API.
 * Retains customer access until paidThroughDate while halting future debits.
 */
export async function cancelAutopaySubscription(params: {
  ctx: ApiContext;
  subscriptionId: string;
  actorUid: string;
  isAdmin?: boolean;
  reason?: string;
}): Promise<{ ok: boolean; status: number; message: string; subscription?: Record<string, unknown> }> {
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: params.ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: params.ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) {
    return { ok: false, status: 503, message: 'Admin service unavailable.' };
  }

  const subDoc = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'subscriptions',
    docId: params.subscriptionId,
    authHeader: adminHeader
  });
  if (!subDoc) {
    return { ok: false, status: 404, message: 'Subscription not found.' };
  }

  if (
    !params.isAdmin &&
    subDoc.ownerId !== params.actorUid &&
    subDoc.ownerUid !== params.actorUid &&
    subDoc.userId !== params.actorUid
  ) {
    return { ok: false, status: 403, message: 'Forbidden: access denied.' };
  }

  const currentStatus = String(subDoc.subscriptionStatus || subDoc.status || '').toUpperCase();
  if (currentStatus === 'CANCELLED') {
    return {
      ok: false,
      status: 409,
      message: 'This subscription is already cancelled. Duplicate cancellation is not allowed.'
    };
  }

  const settings = await loadBillingSettings(params.ctx, adminHeader);
  const cfg = getCashfreeSubscriptionsConfig(params.ctx.env, settings.environment);
  if (!cfg) {
    return { ok: false, status: 500, message: 'Cashfree configuration missing.' };
  }

  const cleanReason = (params.reason || 'User cancelled subscription').trim().slice(0, 300);

  const cfRes = await manageCashfreeSubscription({
    cfg,
    subscriptionId: params.subscriptionId,
    action: 'CANCEL',
    remarks: cleanReason
  });
  if (!cfRes.ok) {
    return {
      ok: false,
      status: cfRes.status >= 400 && cfRes.status < 500 ? cfRes.status : 422,
      message: `Cashfree cancellation failed: ${cfRes.message}`
    };
  }

  await processVerifiedSubscriptionEvent({
    ctx: params.ctx,
    adminAuthHeader: adminHeader,
    eventKey: `api_cancel_${params.subscriptionId}`,
    input: {
      eventType: 'SUBSCRIPTION_STATUS_CHANGED',
      subscriptionId: params.subscriptionId,
      rawSubscriptionStatus: 'CANCELLED'
    }
  });

  const nowIso = new Date().toISOString();
  const effectiveCancellationDate = String(
    subDoc.paidThroughDate || subDoc.validUntil || subDoc.currentPeriodEnd || nowIso
  );

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: adminHeader,
    writes: [
      {
        collectionPath: 'subscriptions',
        docId: params.subscriptionId,
        data: {
          autoRenew: false,
          cancellationReason: cleanReason,
          cancelledAt: nowIso,
          effectiveCancellationDate,
          cancellationDetails: {
            cancelledAt: nowIso,
            cancelledBy: params.actorUid,
            reason: cleanReason,
            effectiveCancellationDate
          },
          updatedAt: nowIso
        }
      },
      {
        collectionPath: 'admin_audit_logs',
        docId: `sub_cancel_${params.subscriptionId}_${Date.now()}`,
        data: {
          action: 'CUSTOMER_SUBSCRIPTION_CANCELLED',
          subscriptionId: params.subscriptionId,
          actorUid: params.actorUid,
          reason: cleanReason,
          effectiveCancellationDate,
          createdAt: nowIso
        }
      }
    ]
  });

  const updated = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'subscriptions',
    docId: params.subscriptionId,
    authHeader: adminHeader
  });

  return {
    ok: true,
    status: 200,
    message: 'Subscription AutoPay cancelled with Cashfree. Paid access continues until period expiry.',
    subscription: updated || subDoc
  };
}

/**
 * Daily & Admin-triggered Reconciliation:
 * Compares non-final subscriptions with Cashfree S2S status/payments, fixes discrepancies, and writes audit log.
 */
export async function reconcileSubscriptionsWithCashfree(params: {
  ctx: ApiContext;
  triggeredBy: string;
}): Promise<{
  checked: number;
  updated: number;
  failed: number;
  details: Array<{ subscriptionId: string; status: string; error?: string }>;
}> {
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: params.ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: params.ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) {
    return { checked: 0, updated: 0, failed: 1, details: [{ subscriptionId: 'global', status: 'ERROR', error: 'Admin unavailable' }] };
  }

  const allSubs = await runFirestoreQuery({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionId: 'subscriptions',
    limit: 200,
    authHeader: adminHeader
  }).catch(() => []);

  const targetSubs = allSubs.filter((s) => {
    const src = String(s.paymentSource || '');
    const st = String(s.subscriptionStatus || s.status || '').toUpperCase();
    return src === 'cashfree_autopay' && st !== 'EXPIRED' && st !== 'CANCELLED';
  });

  const billingSettings = await loadBillingSettings(params.ctx, adminHeader);
  const details: Array<{ subscriptionId: string; status: string; error?: string }> = [];
  let updated = 0;
  let failed = 0;

  for (const sub of targetSubs) {
    const subId = String(sub.id || sub.subscriptionId || '');
    if (!subId) continue;

    // 1. Check S2S status with Cashfree
    const res = await verifySubscriptionS2S({ ctx: params.ctx, subscriptionId: subId });
    if (res.ok) {
      updated += 1;
      details.push({ subscriptionId: subId, status: String(res.data?.subscriptionStatus || 'RECONCILED') });
    } else {
      failed += 1;
      // Still recompute local grace -> LIMITED transition cleanly so unpaid grace never stays open-ended
      const evalAccess = computeAccessStatus({
        paidThroughDate: typeof sub.paidThroughDate === 'string' ? sub.paidThroughDate : null,
        gracePeriodDays: billingSettings.gracePeriodDays,
        suspended: Boolean(sub.suspended),
        subscriptionStatus: (String(sub.subscriptionStatus || 'ACTIVE').toUpperCase()) as SubscriptionStatus
      });
      if (evalAccess.accessStatus === 'LIMITED' && sub.accessStatus !== 'LIMITED') {
        await commitFirestoreWrites({
          projectId: params.ctx.projectId,
          apiKey: params.ctx.apiKey,
          authHeader: adminHeader,
          writes: [
            {
              collectionPath: 'subscriptions',
              docId: subId,
              data: { accessStatus: 'LIMITED', subscriptionStatus: 'EXPIRED', status: 'EXPIRED', updatedAt: new Date().toISOString() }
            },
            ...(sub.businessId
              ? [
                  {
                    collectionPath: 'businesses',
                    docId: String(sub.businessId),
                    data: { paymentStatus: 'expired', updatedAt: new Date().toISOString() }
                  }
                ]
              : [])
          ]
        }).catch(() => undefined);
      }
      details.push({ subscriptionId: subId, status: 'ERROR', error: res.message });
    }
  }

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: adminHeader,
    writes: [
      {
        collectionPath: 'admin_audit_logs',
        docId: `audit_reconcile_${Date.now()}`,
        data: {
          action: 'SUBSCRIPTIONS_RECONCILIATION_RUN',
          triggeredBy: params.triggeredBy,
          checked: targetSubs.length,
          updated,
          failed,
          createdAt: new Date().toISOString()
        }
      }
    ]
  }).catch(() => undefined);

  return { checked: targetSubs.length, updated, failed, details };
}

export async function retryFailedCharge(params: {
  ctx: ApiContext;
  subscriptionId: string;
  paymentId: string;
  actorUid: string;
}): Promise<{ ok: boolean; status: number; message: string }> {
  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: params.ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: params.ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) return { ok: false, status: 503, message: 'Admin unavailable.' };

  const settings = await loadBillingSettings(params.ctx, adminHeader);
  const cfg = getCashfreeSubscriptionsConfig(params.ctx.env, settings.environment);
  if (!cfg) return { ok: false, status: 500, message: 'Cashfree config missing.' };

  const res = await retryCashfreeSubscriptionPayment({
    cfg,
    subscriptionId: params.subscriptionId,
    paymentId: params.paymentId
  });
  if (!res.ok) {
    return {
      ok: false,
      status: res.status >= 400 && res.status < 500 ? res.status : 422,
      message: res.message
    };
  }

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: adminHeader,
    writes: [
      {
        collectionPath: 'admin_audit_logs',
        docId: `audit_retry_${Date.now()}`,
        data: {
          action: 'SUBSCRIPTION_PAYMENT_RETRY',
          subscriptionId: params.subscriptionId,
          paymentId: params.paymentId,
          actorUid: params.actorUid,
          createdAt: new Date().toISOString()
        }
      }
    ]
  }).catch(() => undefined);

  return { ok: true, status: 200, message: 'Retry initiated cleanly with Cashfree.' };
}

export async function approveSubscriptionPlanChange(params: {
  ctx: ApiContext;
  subscriptionId: string;
  targetPlanId: string;
  actorUid: string;
  isAdmin?: boolean;
  customerApproved: boolean;
}): Promise<{ ok: boolean; status: number; message: string; requiresNewMandate?: boolean }> {
  if (!params.customerApproved) {
    return {
      ok: false,
      status: 400,
      message: 'Explicit customer approval is required before switching subscription plan or price version.'
    };
  }

  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: params.ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: params.ctx.env.FIREBASE_PRIVATE_KEY
  });
  if (!adminHeader) return { ok: false, status: 503, message: 'Admin unavailable.' };

  const [subDoc, targetPlan] = await Promise.all([
    getFirestoreDoc({
      projectId: params.ctx.projectId,
      apiKey: params.ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: params.subscriptionId,
      authHeader: adminHeader
    }),
    resolveServerPlanById({ ctx: params.ctx, planId: params.targetPlanId, adminAuthHeader: adminHeader })
  ]);

  if (!subDoc) return { ok: false, status: 404, message: 'Subscription not found.' };
  if (!targetPlan) return { ok: false, status: 404, message: 'Target plan not found.' };
  if (!params.isAdmin && subDoc.ownerId !== params.actorUid && subDoc.ownerUid !== params.actorUid) {
    return { ok: false, status: 403, message: 'Forbidden.' };
  }

  // Cashfree CHANGE_PLAN only allows amount <= existing mandate plan maxAmount
  if (targetPlan.price > Number(subDoc.price || 0)) {
    return {
      ok: true,
      status: 200,
      requiresNewMandate: true,
      message: 'Target plan amount exceeds your current AutoPay mandate limit. Proceed to authorize the new plan.'
    };
  }

  const settings = await loadBillingSettings(params.ctx, adminHeader);
  const cfg = getCashfreeSubscriptionsConfig(params.ctx.env, settings.environment);
  if (!cfg) return { ok: false, status: 500, message: 'Cashfree config missing.' };

  await ensureCashfreePlan({
    cfg,
    planId: targetPlan.cashfreePlanId,
    planName: targetPlan.name,
    recurringAmount: targetPlan.price,
    maxAmount: Math.max(targetPlan.maxAmount, targetPlan.price),
    maxCycles: targetPlan.maxCycles,
    intervalCount: targetPlan.intervalCount,
    intervalType: targetPlan.intervalUnit
  });

  const manageRes = await manageCashfreeSubscription({
    cfg,
    subscriptionId: params.subscriptionId,
    action: 'CHANGE_PLAN',
    newCfPlanId: targetPlan.cashfreePlanId
  });
  if (!manageRes.ok) {
    return {
      ok: false,
      status: manageRes.status >= 400 && manageRes.status < 500 ? manageRes.status : 422,
      message: `Cashfree plan change failed: ${manageRes.message}`
    };
  }

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: adminHeader,
    writes: [
      {
        collectionPath: 'subscriptions',
        docId: params.subscriptionId,
        data: {
          planId: targetPlan.id,
          planCode: targetPlan.code,
          planName: targetPlan.name,
          planVersion: targetPlan.currentVersion,
          cfPlanId: targetPlan.cashfreePlanId,
          price: targetPlan.price,
          amount: targetPlan.price,
          intervalCount: targetPlan.intervalCount,
          intervalUnit: targetPlan.intervalUnit,
          updatedAt: new Date().toISOString()
        }
      },
      {
        collectionPath: 'admin_audit_logs',
        docId: `audit_planchange_${Date.now()}`,
        data: {
          action: 'SUBSCRIPTION_PLAN_CHANGED',
          subscriptionId: params.subscriptionId,
          targetPlanId: targetPlan.id,
          targetVersion: targetPlan.currentVersion,
          actorUid: params.actorUid,
          createdAt: new Date().toISOString()
        }
      }
    ]
  });

  return { ok: true, status: 200, message: `Subscription updated to ${targetPlan.name} (v${targetPlan.currentVersion}).` };
}
