import { requireAuthenticated } from '../../_lib/auth.ts';
import { verifyCashfreeWebhookSignature } from '../../_lib/cashfree.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  AtomicWriteOperation,
  FirestoreConflictError,
  commitFirestoreWrites,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  CancelSubscriptionSchema,
  CreatePaymentIntentSchema,
  CreateSubscriptionCheckoutSchema,
  ShippingAddressSchema,
  SubscriptionPlanChangeSchema,
  VerifyPaymentSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';
import { listSubscriptionPlans, loadBillingSettings } from './plans.repo.ts';
import {
  approveSubscriptionPlanChange,
  cancelAutopaySubscription,
  createRecurringSubscriptionIntent,
  processVerifiedSubscriptionEvent,
  reconcileSubscriptionsWithCashfree,
  verifySubscriptionS2S
} from './subscriptions.service.ts';

export interface OfficialPlan {
  id: 'qorbiq_6_months' | 'qorbiq_12_months';
  name: string;
  price: number;
  currency: 'INR';
  durationDays: 180 | 365;
  billingType: 'One-Time Payment';
  autoRenew: false;
  renewal: 'Manual';
}

export const DEFAULT_PLAN_FEATURES: string[] = [
  'Permanent Dynamic QR Code & NFC Link',
  'Unlimited Unique AI Review Drafts (Marathi, Hindi, English)',
  'Direct Google Review Funnel Analytics',
  'One-Time Manual Renewal — Zero Auto-Debit'
];

export const OFFICIAL_PLANS: OfficialPlan[] = [
  {
    id: 'qorbiq_6_months',
    name: 'Qorbiq AI – 6 Months',
    price: 1800,
    currency: 'INR',
    durationDays: 180,
    billingType: 'One-Time Payment',
    autoRenew: false,
    renewal: 'Manual'
  },
  {
    id: 'qorbiq_12_months',
    name: 'Qorbiq AI – 12 Months',
    price: 2999,
    currency: 'INR',
    durationDays: 365,
    billingType: 'One-Time Payment',
    autoRenew: false,
    renewal: 'Manual'
  }
];

export interface ActivePlanConfig {
  id: string;
  name: string;
  tagline: string;
  currency: 'INR';
  features: string[];
  currentVersion: number;
  discount: number;
  plans: OfficialPlan[];
}

/**
 * Loads the live Super-Admin-configured plan pricing from `plan_configs/qorbiq_default`,
 * falling back cleanly to `OFFICIAL_PLANS` defaults when no override exists.
 */
export async function loadActivePlanConfig(
  ctx: ApiContext,
  authHeaderOverride?: string
): Promise<ActivePlanConfig> {
  let stored: Record<string, unknown> | null = null;
  try {
    stored = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'plan_configs',
      docId: 'qorbiq_default',
      authHeader: authHeaderOverride || ctx.authHeader || undefined
    });
  } catch (err: unknown) {
    console.warn('[billing] plan_configs lookup skipped:', err instanceof Error ? err.message : 'unknown');
  }

  const baseName =
    stored && typeof stored.name === 'string' && stored.name.trim()
      ? stored.name.trim()
      : 'Qorbiq AI';
  const rawHalfYear = stored ? Number(stored.monthlyPrice) : NaN;
  const rawYearly = stored ? Number(stored.yearlyPrice) : NaN;
  const halfYearPrice =
    Number.isFinite(rawHalfYear) && rawHalfYear > 0 ? rawHalfYear : OFFICIAL_PLANS[0].price;
  const yearlyPrice =
    Number.isFinite(rawYearly) && rawYearly > 0 ? rawYearly : OFFICIAL_PLANS[1].price;
  const features =
    stored && Array.isArray(stored.features) && stored.features.length > 0
      ? stored.features.map((f) => String(f)).filter(Boolean)
      : DEFAULT_PLAN_FEATURES;
  const currentVersion =
    stored && Number.isFinite(Number(stored.currentVersion)) && Number(stored.currentVersion) >= 1
      ? Math.trunc(Number(stored.currentVersion))
      : 1;
  const discount =
    stored && Number.isFinite(Number(stored.discount)) ? Number(stored.discount) : 16.7;
  const tagline =
    stored && typeof stored.description === 'string' && stored.description.trim()
      ? stored.description.trim()
      : `One-Time Payment plans (₹${halfYearPrice.toLocaleString('en-IN')} / 180 Days & ₹${yearlyPrice.toLocaleString('en-IN')} / 365 Days) with Permanent Dynamic QR.`;

  return {
    id: 'qorbiq_default',
    name: baseName,
    tagline,
    currency: 'INR',
    features,
    currentVersion,
    discount,
    plans: [
      {
        ...OFFICIAL_PLANS[0],
        name: `${baseName} – 6 Months`,
        price: halfYearPrice
      },
      {
        ...OFFICIAL_PLANS[1],
        name: `${baseName} – 12 Months`,
        price: yearlyPrice
      }
    ]
  };
}

async function resolvePlanForVerifiedOrder(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  orderId: string;
  ownerUid?: string;
  verifiedAmount: number;
}): Promise<
  | { ok: true; matchedPlan: OfficialPlan; intent: Record<string, unknown> | null }
  | { ok: false; code: string; message: string; status: number }
> {
  const { ctx, adminAuthHeader, orderId, ownerUid, verifiedAmount } = params;
  const [activeConfig, intent] = await Promise.all([
    loadActivePlanConfig(ctx, adminAuthHeader),
    getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'payment_intents',
      docId: orderId,
      authHeader: adminAuthHeader
    }).catch(() => null)
  ]);

  if (intent && typeof intent.amount === 'number' && intent.amount > 0) {
    if (
      ownerUid &&
      typeof intent.ownerUid === 'string' &&
      intent.ownerUid &&
      intent.ownerUid !== ownerUid
    ) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'This payment order belongs to another account.',
        status: 403
      };
    }
    if (Math.abs(intent.amount - verifiedAmount) >= 0.01) {
      return {
        ok: false,
        code: 'AMOUNT_MISMATCH',
        message: 'Verified Cashfree order amount does not match the checkout order amount.',
        status: 400
      };
    }
    const intentPlanId = typeof intent.planId === 'string' ? intent.planId : '';
    const basePlan =
      activeConfig.plans.find((p) => p.id === intentPlanId) ??
      OFFICIAL_PLANS.find((p) => p.id === intentPlanId) ??
      activeConfig.plans[0];
    return {
      ok: true,
      matchedPlan: { ...basePlan, price: verifiedAmount },
      intent
    };
  }

  const matched =
    activeConfig.plans.find((p) => Math.abs(p.price - verifiedAmount) < 0.01) ??
    OFFICIAL_PLANS.find((p) => Math.abs(p.price - verifiedAmount) < 0.01);

  if (!matched) {
    return {
      ok: false,
      code: 'AMOUNT_MISMATCH',
      message: 'Verified Cashfree order amount does not match any active Qorbiq AI plan.',
      status: 400
    };
  }

  return { ok: true, matchedPlan: matched, intent: null };
}

interface CashfreeOrderCreateResponse {
  order_id?: string;
  payment_session_id?: string;
  type?: string;
  code?: string;
  message?: string;
}

interface CashfreeOrderStatusResponse {
  order_id?: string;
  order_status?: string;
  order_amount?: number | string;
  order_currency?: string;
}

interface CashfreeWebhookPayload {
  type?: string;
  cf_event?: string;
  event?: string;
  event_time?: string;
  subscription_id?: string;
  data?: {
    order?: {
      order_id?: string;
      order_amount?: number | string;
      order_currency?: string;
      order_status?: string;
    };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number | string;
      payment_currency?: string;
      payment_method?: string;
      failure_reason?: string;
      payment_message?: string;
    };
    subscription_details?: Record<string, unknown>;
    authorization_details?: Record<string, unknown>;
    payment_details?: Record<string, unknown>;
    subscription_id?: string;
    subscription_status?: string;
  };
}

async function activateVerifiedPaymentAtomically(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  orderId: string;
  paymentId: string;
  userUid: string;
  businessId: string;
  matchedPlan: OfficialPlan;
  verifiedAmount: number;
  currency: string;
}): Promise<
  | {
      ok: true;
      alreadyProcessed: boolean;
      business: Record<string, unknown>;
      subscriptionId: string;
      invoiceId: string;
      invoiceNumber: string;
      validUntil: string;
      durationDays: number;
    }
  | { ok: false; status: number; code: string; message: string }
> {
  const { ctx, adminAuthHeader, orderId, paymentId, userUid, businessId, matchedPlan, verifiedAmount, currency } =
    params;

  // 1. Idempotency & ownership verification (process each order event once)
  const existingPayment = await getFirestoreDoc({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    collectionPath: 'payments',
    docId: orderId,
    authHeader: adminAuthHeader
  });

  if (existingPayment) {
    const paymentOwner =
      typeof existingPayment.userId === 'string' && existingPayment.userId
        ? existingPayment.userId
        : typeof existingPayment.ownerUid === 'string'
        ? existingPayment.ownerUid
        : '';

    if (paymentOwner && paymentOwner !== userUid) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'This payment order belongs to a different account.'
      };
    }

    const [existingSub, existingInv, existingBiz] = await Promise.all([
      getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'subscriptions',
        docId: `sub_${orderId}`,
        authHeader: adminAuthHeader
      }),
      getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'invoices',
        docId: `inv_${orderId}`,
        authHeader: adminAuthHeader
      }),
      getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: businessId,
        authHeader: adminAuthHeader
      })
    ]);

    return {
      ok: true,
      alreadyProcessed: true,
      business: existingBiz || { id: businessId, shopId: businessId, ownerUid: userUid },
      subscriptionId: String(existingSub?.id || `sub_${orderId}`),
      invoiceId: String(existingInv?.id || `inv_${orderId}`),
      invoiceNumber: String(existingInv?.invoiceNumber || ''),
      validUntil: String(existingSub?.validUntil || existingBiz?.validUntil || ''),
      durationDays: Number(existingSub?.durationDays || matchedPlan.durationDays)
    };
  }

  // 2. Renewal expiry rule: extend from later of now or existing active validUntil
  const [existingBiz, counterDoc] = await Promise.all([
    getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: businessId,
      authHeader: adminAuthHeader
    }),
    getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'counters',
      docId: 'invoices',
      authHeader: adminAuthHeader
    })
  ]);

  const nowMs = Date.now();
  const existingValidMs =
    existingBiz && typeof existingBiz.validUntil === 'string' ? Date.parse(existingBiz.validUntil) : 0;
  const baseMs = Number.isFinite(existingValidMs) && existingValidMs > nowMs ? existingValidMs : nowMs;
  const validUntil = new Date(baseMs + matchedPlan.durationDays * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date(nowMs).toISOString();

  // 3. Server-generated sequential invoice number (QOR-YYYY-XXXX)
  const prevSeq = typeof counterDoc?.lastNumber === 'number' && Number.isFinite(counterDoc.lastNumber)
    ? counterDoc.lastNumber
    : 0;
  const nextSeq = prevSeq + 1;
  const year = new Date(nowMs).getUTCFullYear();
  const invoiceNumber = `QOR-${year}-${String(nextSeq).padStart(4, '0')}`;
  const subscriptionId = `sub_${orderId}`;
  const invoiceId = `inv_${orderId}`;
  const resolvedBizName =
    typeof existingBiz?.businessName === 'string' && existingBiz.businessName
      ? existingBiz.businessName
      : matchedPlan.name;

  const businessData: Record<string, unknown> = {
    ...(existingBiz || {}),
    id: businessId,
    shopId: businessId,
    ownerUid: userUid,
    ownerId: userUid,
    planId: matchedPlan.id,
    subscriptionId,
    amountPaid: verifiedAmount,
    currency,
    billingType: 'One-Time Payment',
    durationDays: matchedPlan.durationDays,
    validUntil,
    status: 'ACTIVE',
    subscriptionStatus: 'ACTIVE',
    paymentStatus: 'paid',
    onboardingStatus:
      typeof existingBiz?.onboardingStatus === 'string' && existingBiz.onboardingStatus === 'COMPLETED'
        ? 'COMPLETED'
        : 'IN_PROGRESS',
    onboardingCompleted: Boolean(existingBiz?.onboardingCompleted),
    createdAt: typeof existingBiz?.createdAt === 'string' ? existingBiz.createdAt : nowIso,
    updatedAt: nowIso
  };

  const writes: AtomicWriteOperation[] = [
    {
      collectionPath: 'payments',
      docId: orderId,
      mustNotExist: true,
      data: {
        id: orderId,
        orderId,
        paymentId,
        userId: userUid,
        ownerUid: userUid,
        businessId,
        shopId: businessId,
        planId: matchedPlan.id,
        planName: matchedPlan.name,
        amount: verifiedAmount,
        currency,
        billingType: 'One-Time Payment',
        gateway: 'CASHFREE',
        status: 'PAID',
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
        orderId,
        ownerUid: userUid,
        userId: userUid,
        businessId,
        shopId: businessId,
        planId: matchedPlan.id,
        planName: matchedPlan.name,
        amountPaid: verifiedAmount,
        currency,
        billingType: 'One-Time Payment',
        autoRenew: false,
        renewal: 'Manual',
        durationDays: matchedPlan.durationDays,
        status: 'ACTIVE',
        startDate: nowIso,
        validUntil,
        createdAt: nowIso,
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
        orderId,
        paymentId,
        subscriptionId,
        userId: userUid,
        ownerUid: userUid,
        businessId,
        shopId: businessId,
        businessName: resolvedBizName,
        planId: matchedPlan.id,
        planName: matchedPlan.name,
        amount: verifiedAmount,
        taxAmount: 0,
        taxApplicable: false,
        currency,
        status: 'PAID',
        billingType: 'One-Time Payment',
        durationDays: matchedPlan.durationDays,
        validUntil,
        description: `${matchedPlan.name} — ${matchedPlan.durationDays} Days Access`,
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
      collectionPath: 'businesses',
      docId: businessId,
      data: businessData
    }
  ];

  try {
    await commitFirestoreWrites({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      writes,
      authHeader: adminAuthHeader
    });

    return {
      ok: true,
      alreadyProcessed: false,
      business: businessData,
      subscriptionId,
      invoiceId,
      invoiceNumber,
      validUntil,
      durationDays: matchedPlan.durationDays
    };
  } catch (err: unknown) {
    if (err instanceof FirestoreConflictError) {
      // Another concurrent verification or webhook won the lock; return the persisted state cleanly
      const [existingSub, existingInv, reloadedBiz] = await Promise.all([
        getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'subscriptions',
          docId: subscriptionId,
          authHeader: adminAuthHeader
        }),
        getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'invoices',
          docId: invoiceId,
          authHeader: adminAuthHeader
        }),
        getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'businesses',
          docId: businessId,
          authHeader: adminAuthHeader
        })
      ]);
      return {
        ok: true,
        alreadyProcessed: true,
        business: reloadedBiz || businessData,
        subscriptionId,
        invoiceId,
        invoiceNumber: String(existingInv?.invoiceNumber || invoiceNumber),
        validUntil: String(existingSub?.validUntil || validUntil),
        durationDays: matchedPlan.durationDays
      };
    }
    throw err;
  }
}

export async function handleBillingRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/recurring-plans — Part D versioned recurring AutoPay plans (DB-backed)
  if (url.pathname === '/api/recurring-plans' && request.method === 'GET') {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const [recurringPlans, billingSettings] = await Promise.all([
      listSubscriptionPlans({ ctx, adminAuthHeader: adminHeader || undefined }),
      loadBillingSettings(ctx, adminHeader || undefined)
    ]);
    return jsonResponse(
      {
        plans: recurringPlans,
        termsVersion: billingSettings.termsVersion,
        environment: billingSettings.environment,
        gracePeriodDays: billingSettings.gracePeriodDays,
        taxRegistered: Boolean(billingSettings.sellerGstin && billingSettings.sellerGstin.length >= 15)
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  // GET /api/plans | /api/plans/current | /api/reviewflow/plans
  if (
    (url.pathname === '/api/plans' ||
      url.pathname === '/api/plans/current' ||
      url.pathname === '/api/reviewflow/plans') &&
    request.method === 'GET'
  ) {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const [activeConfig, recurringPlans] = await Promise.all([
      loadActivePlanConfig(ctx, adminHeader || undefined),
      listSubscriptionPlans({ ctx, adminAuthHeader: adminHeader || undefined })
    ]);
    return jsonResponse(
      {
        plans: activeConfig.plans,
        recurringPlans,
        currentVersion: activeConfig.currentVersion
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  // GET /api/plans/reviewflow_unlimited (legacy plan config alias used by BusinessesPage)
  if (url.pathname === '/api/plans/reviewflow_unlimited' && request.method === 'GET') {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const activeConfig = await loadActivePlanConfig(ctx, adminHeader || undefined);
    return jsonResponse(
      {
        success: true,
        plan: {
          id: activeConfig.id,
          name: activeConfig.name,
          tagline: activeConfig.tagline,
          monthlyPrice: activeConfig.plans[0].price,
          yearlyPrice: activeConfig.plans[1].price,
          currency: activeConfig.currency,
          features: activeConfig.features,
          currentVersion: activeConfig.currentVersion,
          discount: activeConfig.discount
        }
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  // GET /api/config/cashfree (public App ID + environment only)
  if (url.pathname === '/api/config/cashfree' && request.method === 'GET') {
    return jsonResponse({
      appId: env.CASHFREE_APP_ID || '1484017e62c1227b55e6c70a03d7104841',
      environment: env.CASHFREE_ENV || 'production',
      apiVersion: '2023-08-01',
      merchantName: 'Qorbiq AI',
      currency: 'INR'
    });
  }

  // GET /api/subscription | /api/subscriptions
  if (
    (url.pathname === '/api/subscription' || url.pathname === '/api/subscriptions') &&
    request.method === 'GET'
  ) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    let subs: Record<string, unknown>[] = [];
    try {
      subs = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'subscriptions',
        field: 'ownerUid',
        value: ownerUid,
        limit: 50,
        authHeader: ctx.authHeader
      });
    } catch (err: unknown) {
      console.warn('[billing] subscriptions query failed:', err instanceof Error ? err.message : 'unknown');
    }

    if (url.pathname === '/api/subscription') {
      return jsonResponse({
        subscription: subs[0] || null,
        subscriptions: subs
      });
    }
    return jsonResponse({ subscriptions: subs });
  }

  // POST /api/subscriptions/intent
  if (url.pathname === '/api/subscriptions/intent' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const parsed = await parseValidatedBody(request, CreatePaymentIntentSchema);
    if (!parsed.ok) return parsed.response;

    const adminHeaderForPlan = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const activeConfig = await loadActivePlanConfig(ctx, adminHeaderForPlan || undefined);
    const selectedPlan =
      activeConfig.plans.find((p) => p.id === parsed.data.planId) ?? activeConfig.plans[0];
    const targetShopId = (parsed.data.shopId || parsed.data.businessId || '').trim();

    if (targetShopId) {
      const ownership = await verifyShopOwnership(ctx, targetShopId, { allowPendingOwnPrefix: true });
      if (!ownership.ok) return ownership.response;
    }

    const appId = env.CASHFREE_APP_ID;
    const secretKey = env.CASHFREE_SECRET_KEY;
    if (!appId || !secretKey) {
      return errorResponse(
        'CASHFREE_NOT_CONFIGURED',
        'Cashfree gateway credentials are not configured on the server.',
        500
      );
    }

    const cfEnv = env.CASHFREE_ENV || 'production';
    const cfBaseUrl = cfEnv === 'production' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';
    const orderId = `order_cf_${crypto.randomUUID().replace(/-/g, '').substring(0, 16)}`;
    const paymentId = `pay_cf_${crypto.randomUUID().replace(/-/g, '').substring(0, 16)}`;
    const returnUrl = `${url.origin}/billing/return?order_id={order_id}&payment_id=${paymentId}${
      targetShopId ? `&shopId=${encodeURIComponent(targetShopId)}` : ''
    }`;

    try {
      const cfRes = await fetch(`${cfBaseUrl}/pg/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
          'x-request-id': crypto.randomUUID()
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: selectedPlan.price,
          order_currency: 'INR',
          customer_details: {
            customer_id: `cust_${authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '')}`.substring(0, 50),
            customer_email: parsed.data.customerEmail || authUser.email || 'subscriber@qorbiqai.com',
            customer_phone: '9999999999',
            customer_name: parsed.data.customerName || 'Subscriber'
          },
          order_meta: {
            return_url: returnUrl,
            notify_url: `${url.origin}/api/webhooks/cashfree`
          },
          order_note: `${selectedPlan.name} for ${targetShopId || 'shop'} (${selectedPlan.durationDays} Days Access - One-Time Payment)`
        }),
        signal: AbortSignal.timeout(10000)
      });

      const cfData = (await cfRes.json()) as CashfreeOrderCreateResponse;
      if (!cfRes.ok || cfData.type === 'error' || cfData.code) {
        return errorResponse(
          'CASHFREE_ORDER_FAILED',
          cfData.message || `Cashfree Order API returned status ${cfRes.status}`,
          400
        );
      }

      const resolvedOrderId = cfData.order_id || orderId;
      const resolvedShopId = targetShopId || `biz_${authUser.uid}`;

      // Record server payment intent mapping for webhook/return correlation
      try {
        const adminAuthHeader = await getFirebaseAdminAuthHeader({
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY
        });
        if (adminAuthHeader) {
          await commitFirestoreWrites({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            authHeader: adminAuthHeader,
            writes: [
              {
                collectionPath: 'payment_intents',
                docId: resolvedOrderId,
                mustNotExist: true,
                data: {
                  orderId: resolvedOrderId,
                  paymentId,
                  ownerUid: authUser.uid,
                  shopId: resolvedShopId,
                  planId: selectedPlan.id,
                  planVersion: activeConfig.currentVersion,
                  amount: selectedPlan.price,
                  currency: selectedPlan.currency,
                  status: 'PENDING',
                  createdAt: new Date().toISOString()
                }
              }
            ]
          });
        }
      } catch (intentSaveErr: unknown) {
        console.warn('[billing] payment_intents save skipped:', intentSaveErr instanceof Error ? intentSaveErr.message : 'unknown');
      }

      return jsonResponse({
        success: true,
        provider: 'CASHFREE',
        paymentId,
        orderId: resolvedOrderId,
        paymentSessionId: cfData.payment_session_id,
        environment: cfEnv,
        amount: selectedPlan.price,
        currency: selectedPlan.currency,
        keyId: appId,
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        durationDays: selectedPlan.durationDays,
        billingType: selectedPlan.billingType,
        autoRenew: selectedPlan.autoRenew,
        renewal: selectedPlan.renewal,
        businessName: selectedPlan.name,
        description: `${selectedPlan.name} — ₹${selectedPlan.price} (One-Time Payment, ${selectedPlan.durationDays} Days Access)`
      });
    } catch (err: unknown) {
      return errorResponse(
        'CASHFREE_ORDER_ERROR',
        err instanceof Error ? err.message : 'Failed to create Cashfree payment session.',
        502
      );
    }
  }

  // POST /api/subscriptions/verify-payment
  if (url.pathname === '/api/subscriptions/verify-payment' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const parsed = await parseValidatedBody(request, VerifyPaymentSchema);
    if (!parsed.ok) return parsed.response;

    const orderId = (parsed.data.order_id || parsed.data.cfOrderId || parsed.data.orderId || '').trim();
    if (!orderId) {
      return errorResponse('ORDER_ID_REQUIRED', 'Valid Cashfree order_id is required.', 400);
    }

    const appId = env.CASHFREE_APP_ID;
    const secretKey = env.CASHFREE_SECRET_KEY;
    if (!appId || !secretKey) {
      return errorResponse(
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Payment verification credentials are not configured on the server.',
        500
      );
    }

    let adminAuthHeader: string | null = null;
    try {
      adminAuthHeader = await getFirebaseAdminAuthHeader({
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY
      });
    } catch (saErr: unknown) {
      return errorResponse(
        'SERVER_BILLING_AUTH_ERROR',
        saErr instanceof Error ? saErr.message : 'Server billing credentials invalid.',
        503
      );
    }

    if (!adminAuthHeader) {
      return errorResponse(
        'SERVER_BILLING_NOT_CONFIGURED',
        'Server Service Account credentials are required to atomically activate paid subscriptions and invoices.',
        503
      );
    }

    const cfEnv = env.CASHFREE_ENV || 'production';
    const cfBaseUrl = cfEnv === 'production' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';

    try {
      const cfRes = await fetch(`${cfBaseUrl}/pg/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers: {
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01'
        },
        signal: AbortSignal.timeout(10000)
      });

      if (!cfRes.ok) {
        return errorResponse('CASHFREE_ORDER_LOOKUP_FAILED', 'Could not verify order with Cashfree.', 400);
      }

      const cfOrder = (await cfRes.json()) as CashfreeOrderStatusResponse;
      if (cfOrder.order_status !== 'PAID') {
        return jsonResponse(
          {
            success: false,
            pending: cfOrder.order_status === 'ACTIVE',
            status: cfOrder.order_status || 'UNPAID',
            message: 'Payment has not been confirmed as PAID by Cashfree.'
          },
          cfOrder.order_status === 'ACTIVE' ? 202 : 402
        );
      }

      const verifiedCurrency = (cfOrder.order_currency || 'INR').toUpperCase();
      if (verifiedCurrency !== 'INR') {
        return errorResponse('CURRENCY_MISMATCH', 'Order currency must be INR.', 400);
      }

      const verifiedAmount = Number(cfOrder.order_amount);
      const resolvedOrder = await resolvePlanForVerifiedOrder({
        ctx,
        adminAuthHeader,
        orderId,
        ownerUid: authUser.uid,
        verifiedAmount
      });
      if (!resolvedOrder.ok) {
        return errorResponse(resolvedOrder.code, resolvedOrder.message, resolvedOrder.status);
      }
      const matchedPlan = resolvedOrder.matchedPlan;

      const userUid = authUser.uid;
      const businessId = (
        parsed.data.businessId ||
        parsed.data.shopId ||
        url.searchParams.get('shopId') ||
        `biz_${userUid}`
      ).trim();

      const ownership = await verifyShopOwnership(ctx, businessId, { allowPendingOwnPrefix: true });
      if (!ownership.ok) return ownership.response;

      const paymentId = (parsed.data.paymentId || `pay_${orderId}`).trim();
      const activation = await activateVerifiedPaymentAtomically({
        ctx,
        adminAuthHeader,
        orderId,
        paymentId,
        userUid,
        businessId,
        matchedPlan,
        verifiedAmount,
        currency: verifiedCurrency
      });

      if (!activation.ok) {
        return errorResponse(activation.code, activation.message, activation.status);
      }

      return jsonResponse({
        success: true,
        verified: true,
        alreadyProcessed: activation.alreadyProcessed,
        status: 'PAID',
        business: activation.business,
        subscriptionId: activation.subscriptionId,
        invoiceId: activation.invoiceId,
        invoiceNumber: activation.invoiceNumber,
        validUntil: activation.validUntil,
        durationDays: activation.durationDays,
        message: 'Payment verified and workspace access activated successfully.'
      });
    } catch (err: unknown) {
      return errorResponse(
        'PAYMENT_VERIFICATION_FAILED',
        err instanceof Error ? err.message : 'Payment verification failed.',
        502
      );
    }
  }

  // POST /api/subscriptions/create — Part D AutoPay Recurring Subscription Checkout (Idempotent + Consent proof)
  if (url.pathname === '/api/subscriptions/create' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const parsed = await parseValidatedBody(request, CreateSubscriptionCheckoutSchema);
    if (!parsed.ok) return parsed.response;

    const targetShopId = (parsed.data.shopId || parsed.data.businessId || `biz_${authUser.uid}`).trim();
    const ownership = await verifyShopOwnership(ctx, targetShopId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const result = await createRecurringSubscriptionIntent({
      ctx,
      ownerUid: authUser.uid,
      planId: parsed.data.planId,
      businessId: targetShopId,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerPhone: parsed.data.customerPhone,
      idempotencyKey: parsed.data.idempotencyKey,
      consentTermsVersion: parsed.data.consentTermsVersion,
      shippingAddress: parsed.data.shippingAddress as Record<string, unknown> | undefined,
      origin: url.origin
    });

    if (!result.ok) {
      return errorResponse(result.code, result.message, result.status);
    }

    return jsonResponse({ success: true, ...result });
  }

  // POST /api/subscriptions/verify — S2S Cashfree status & payment check (never activates from URL alone)
  if (url.pathname === '/api/subscriptions/verify' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const body = (await request.json().catch(() => ({}))) as { subscriptionId?: string; subscription_id?: string };
    const subId = (body.subscriptionId || body.subscription_id || '').trim();
    if (!subId) {
      return errorResponse('SUBSCRIPTION_ID_REQUIRED', 'Subscription ID is required.', 400);
    }
    const verifyRes = await verifySubscriptionS2S({
      ctx,
      subscriptionId: subId,
      actorUid: ctx.authUser!.uid
    });
    if (!verifyRes.ok) {
      return errorResponse('SUBSCRIPTION_VERIFY_FAILED', verifyRes.message || 'Verification failed.', verifyRes.status);
    }
    return jsonResponse({ success: true, subscription: verifyRes.data });
  }

  // POST /api/subscriptions/change-plan — Customer-approved versioned upgrade/downgrade
  if (url.pathname === '/api/subscriptions/change-plan' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const parsed = await parseValidatedBody(request, SubscriptionPlanChangeSchema);
    if (!parsed.ok) return parsed.response;

    const changeRes = await approveSubscriptionPlanChange({
      ctx,
      subscriptionId: parsed.data.subscriptionId,
      targetPlanId: parsed.data.targetPlanId,
      actorUid: ctx.authUser!.uid,
      customerApproved: parsed.data.customerApproved
    });
    if (!changeRes.ok) {
      return errorResponse('PLAN_CHANGE_FAILED', changeRes.message, changeRes.status);
    }
    return jsonResponse({ success: true, ...changeRes });
  }

  // GET /api/my-subscription — Separated Part D state view (paymentStatus, mandateStatus, subscriptionStatus, accessStatus, paidThroughDate, hardwareOrders)
  if (url.pathname === '/api/my-subscription' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const readAuth = adminHeader || ctx.authHeader;

    const [subs, subPayments, legacyPayments, invoices, creditNotes, hardwareOrders, consentRecords, recurringPlans, billingSettings] =
      await Promise.all([
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'subscriptions',
          field: 'ownerUid',
          value: ownerUid,
          limit: 50,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'subscription_payments',
          field: 'ownerUid',
          value: ownerUid,
          limit: 100,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'payments',
          field: 'userId',
          value: ownerUid,
          limit: 50,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'invoices',
          field: 'ownerUid',
          value: ownerUid,
          limit: 100,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'credit_notes',
          field: 'ownerUid',
          value: ownerUid,
          limit: 50,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'hardware_orders',
          field: 'ownerUid',
          value: ownerUid,
          limit: 50,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'consent_records',
          field: 'ownerUid',
          value: ownerUid,
          limit: 20,
          authHeader: readAuth
        }).catch(() => []),
        listSubscriptionPlans({ ctx, adminAuthHeader: adminHeader || undefined }),
        loadBillingSettings(ctx, adminHeader || undefined)
      ]);

    return jsonResponse(
      {
        subscriptions: subs,
        payments: [...subPayments, ...legacyPayments],
        invoices,
        creditNotes,
        hardwareOrders,
        consentRecords,
        recurringPlans,
        support: {
          email: billingSettings.supportEmail,
          phone: billingSettings.supportPhone,
          gracePeriodDays: billingSettings.gracePeriodDays
        }
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  // POST /api/hardware-orders/address — Validate & save shipping address on pending hardware order/subscription
  if (url.pathname === '/api/hardware-orders/address' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    const rawBody = (await request.json().catch(() => ({}))) as {
      subscriptionId?: string;
      address?: unknown;
    };
    const subId = (rawBody.subscriptionId || '').trim();
    if (!subId) {
      return errorResponse('SUBSCRIPTION_ID_REQUIRED', 'subscriptionId is required.', 400);
    }

    const parsedAddr = ShippingAddressSchema.safeParse(rawBody.address ?? rawBody);
    if (!parsedAddr.success) {
      return errorResponse(
        'VALIDATION_ERROR',
        parsedAddr.error.issues[0]?.message || 'Invalid shipping address.',
        400
      );
    }

    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const writeAuth = adminHeader || ctx.authHeader;

    const subDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: subId,
      authHeader: writeAuth
    });
    if (!subDoc) {
      return errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription not found.', 404);
    }
    if (subDoc.ownerUid !== ownerUid && subDoc.ownerId !== ownerUid && ctx.authUser!.role !== 'SUPER_ADMIN') {
      return errorResponse('FORBIDDEN', 'You do not own this subscription.', 403);
    }

    const nowIso = new Date().toISOString();
    await patchFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: subId,
      data: { shippingAddress: parsedAddr.data, updatedAt: nowIso },
      authHeader: writeAuth
    });

    const hwDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'hardware_orders',
      docId: `hw_${subId}`,
      authHeader: writeAuth
    }).catch(() => null);
    if (hwDoc && hwDoc.status !== 'DISPATCHED' && hwDoc.status !== 'DELIVERED') {
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'hardware_orders',
        docId: `hw_${subId}`,
        data: { shippingAddress: parsedAddr.data, updatedAt: nowIso },
        authHeader: writeAuth
      }).catch(() => undefined);
    }

    return jsonResponse({ success: true, shippingAddress: parsedAddr.data });
  }

  // POST /api/internal/reconcile-subscriptions — Cron-secret protected daily reconciliation
  if (url.pathname === '/api/internal/reconcile-subscriptions' && request.method === 'POST') {
    const cronSecret = (env.CRON_SECRET || '').trim();
    const authHeaderVal = request.headers.get('Authorization') || '';
    if (!cronSecret || authHeaderVal !== `Bearer ${cronSecret}`) {
      return errorResponse('UNAUTHORIZED', 'Valid reconciliation cron token required.', 401);
    }
    const result = await reconcileSubscriptionsWithCashfree({
      ctx,
      triggeredBy: 'cron_daily_reconciliation'
    });
    return jsonResponse({ success: true, ...result });
  }

  // POST /api/subscriptions/cancel
  if (url.pathname === '/api/subscriptions/cancel' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, CancelSubscriptionSchema);
    if (!parsed.ok) return parsed.response;

    const subId = (parsed.data.subscriptionId || parsed.data.id || '').trim();
    if (!subId) {
      return errorResponse('SUBSCRIPTION_ID_REQUIRED', 'Subscription ID is required.', 400);
    }

    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const existingSub = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'subscriptions',
      docId: subId,
      authHeader: adminHeader || ctx.authHeader
    }).catch(() => null);

    if (!existingSub) {
      return errorResponse('SUBSCRIPTION_NOT_FOUND', 'Subscription record not found.', 404);
    }

    if (existingSub.paymentSource === 'cashfree_autopay') {
      const cancelRes = await cancelAutopaySubscription({
        ctx,
        subscriptionId: subId,
        actorUid: ctx.authUser!.uid,
        isAdmin: ctx.authUser!.role === 'SUPER_ADMIN',
        reason: parsed.data.reason
      });
      if (!cancelRes.ok) {
        return errorResponse('CANCEL_FAILED', cancelRes.message, cancelRes.status);
      }
      return jsonResponse({
        success: true,
        subscriptionId: subId,
        status: 'CANCELLED',
        message: cancelRes.message,
        subscription: cancelRes.subscription
      });
    }

    const isOwner =
      ctx.authUser!.role === 'SUPER_ADMIN' ||
      existingSub.ownerId === ctx.authUser!.uid ||
      existingSub.ownerUid === ctx.authUser!.uid ||
      existingSub.userId === ctx.authUser!.uid;
    if (!isOwner) {
      return errorResponse('FORBIDDEN', 'You do not have permission to cancel this subscription.', 403);
    }
    if (String(existingSub.subscriptionStatus || existingSub.status || '').toUpperCase() === 'CANCELLED') {
      return errorResponse('ALREADY_CANCELLED', 'This subscription is already cancelled.', 409);
    }

    const nowIso = new Date().toISOString();
    const cleanReason = (parsed.data.reason || 'Owner cancelled subscription').trim().slice(0, 300);
    const effectiveCancellationDate = String(
      existingSub.paidThroughDate || existingSub.validUntil || existingSub.currentPeriodEnd || nowIso
    );
    if (adminHeader) {
      await commitFirestoreWrites({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        authHeader: adminHeader,
        writes: [
          {
            collectionPath: 'subscriptions',
            docId: subId,
            data: {
              subscriptionStatus: 'CANCELLED',
              status: 'CANCELLED',
              autoRenew: false,
              cancellationReason: cleanReason,
              cancelledAt: nowIso,
              effectiveCancellationDate,
              updatedAt: nowIso
            }
          }
        ]
      });
    }

    return jsonResponse({
      success: true,
      subscriptionId: subId,
      status: 'CANCELLED',
      message: 'Subscription cancelled. Paid access continues until validity expiry.'
    });
  }

  // GET /api/billing/history | GET /api/invoices | GET /api/invoices/:id
  const singleInvoiceMatch = url.pathname.match(/^\/api\/invoices\/([^/]+)$/);
  if (
    (url.pathname === '/api/billing/history' ||
      url.pathname === '/api/invoices' ||
      singleInvoiceMatch) &&
    request.method === 'GET'
  ) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    if (singleInvoiceMatch) {
      const invId = decodeURIComponent(singleInvoiceMatch[1]).trim();
      try {
        const inv = await getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'invoices',
          docId: invId,
          authHeader: ctx.authHeader
        });
        if (!inv) {
          return errorResponse('INVOICE_NOT_FOUND', 'Invoice not found.', 404);
        }
        const invOwner = typeof inv.userId === 'string' ? inv.userId : typeof inv.ownerUid === 'string' ? inv.ownerUid : '';
        if (ctx.authUser!.role !== 'SUPER_ADMIN' && invOwner !== ownerUid) {
          return errorResponse('FORBIDDEN', 'You do not have permission to view this invoice.', 403);
        }
        return jsonResponse({ success: true, invoice: { id: invId, ...inv } });
      } catch (err: unknown) {
        return errorResponse(
          'INVOICE_LOOKUP_FAILED',
          err instanceof Error ? err.message : 'Unable to fetch invoice.',
          502
        );
      }
    }

    let invoices: Record<string, unknown>[] = [];
    try {
      invoices = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'invoices',
        field: 'userId',
        value: ownerUid,
        limit: 50,
        authHeader: ctx.authHeader
      });
    } catch (err: unknown) {
      console.warn('[billing] invoice query failed:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({ success: true, invoices });
  }

  // GET /api/credits
  if (url.pathname === '/api/credits' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    return jsonResponse({
      creditsRemaining: 0,
      totalCreditsEarned: 0,
      creditsUsed: 0,
      packages: []
    });
  }

  // POST /api/webhooks/cashfree — STRICT HMAC-SHA256 VERIFICATION + ATOMIC ACTIVATION (Subscriptions + Legacy One-Time)
  if (url.pathname === '/api/webhooks/cashfree' && request.method === 'POST') {
    const rawBody = await request.text();
    const activeSecret =
      env.CASHFREE_ENV === 'sandbox' && env.CASHFREE_SANDBOX_SECRET_KEY
        ? env.CASHFREE_SANDBOX_SECRET_KEY
        : env.CASHFREE_SECRET_KEY;

    const sigCheck = await verifyCashfreeWebhookSignature({
      secretKey: activeSecret,
      timestamp: request.headers.get('x-webhook-timestamp'),
      signature: request.headers.get('x-webhook-signature'),
      rawBody
    });

    if (!sigCheck.ok) {
      console.warn('[webhook] Rejected Cashfree webhook with invalid HMAC signature');
      return errorResponse('INVALID_WEBHOOK_SIGNATURE', sigCheck.error || 'Invalid Cashfree webhook signature.', 401);
    }

    let payload: CashfreeWebhookPayload = {};
    try {
      payload = rawBody ? (JSON.parse(rawBody) as CashfreeWebhookPayload) : {};
    } catch {
      return errorResponse('INVALID_WEBHOOK_JSON', 'Webhook body is not valid JSON.', 400);
    }

    const eventType = String(payload.type || payload.cf_event || payload.event || '').toUpperCase();
    const isSubscriptionEvent =
      eventType.startsWith('SUBSCRIPTION_') || Boolean(payload.data?.subscription_details);

    if (isSubscriptionEvent) {
      const subDetails = (payload.data?.subscription_details || {}) as Record<string, unknown>;
      const authDetails = (payload.data?.authorization_details || {}) as Record<string, unknown>;
      const payDetails = (payload.data?.payment_details || payload.data?.payment || {}) as Record<string, unknown>;
      const subscriptionId = String(
        subDetails.subscription_id || payload.data?.subscription_id || payload.subscription_id || ''
      ).trim();

      if (!subscriptionId) {
        return jsonResponse({ status: 'OK', verified: true, activated: false });
      }

      try {
        const adminAuthHeader = await getFirebaseAdminAuthHeader({
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
          privateKey: env.FIREBASE_PRIVATE_KEY
        });
        if (!adminAuthHeader) {
          return errorResponse('ADMIN_UNAVAILABLE', 'Webhook persistence unavailable.', 503);
        }

        const cfPaymentId = String(
          payDetails.cf_payment_id || authDetails.cf_payment_id || payDetails.payment_id || ''
        ).trim();
        const rawSubStatus = String(
          subDetails.subscription_status || payload.data?.subscription_status || ''
        ).trim();
        const authStatus = String(authDetails.authorization_status || '').trim();
        const eventTime = String(payload.event_time || '');
        const uniqueEventKey = `${eventType}_${subscriptionId}_${cfPaymentId || rawSubStatus || authStatus || eventTime}`;

        const procRes = await processVerifiedSubscriptionEvent({
          ctx,
          adminAuthHeader,
          eventKey: uniqueEventKey,
          input: {
            eventType,
            eventTime: eventTime || undefined,
            subscriptionId,
            cfSubscriptionId: subDetails.cf_subscription_id ? String(subDetails.cf_subscription_id) : undefined,
            rawSubscriptionStatus: rawSubStatus || undefined,
            authorizationStatus: authStatus || undefined,
            cfPaymentId: cfPaymentId || undefined,
            paymentAmount: Number(payDetails.payment_amount || authDetails.authorization_amount || 0) || undefined,
            paymentCurrency: String(payDetails.payment_currency || 'INR'),
            paymentMethod: String(authDetails.payment_method || payDetails.payment_method || ''),
            failureReason: String(payDetails.failure_reason || payDetails.payment_message || '')
          }
        });

        if (!procRes.ok && procRes.error !== 'SUBSCRIPTION_NOT_FOUND') {
          return errorResponse('WEBHOOK_PROCESSING_ERROR', procRes.error || 'Failed to process event.', 503);
        }

        return jsonResponse({
          status: 'OK',
          verified: true,
          alreadyProcessed: procRes.alreadyProcessed,
          subscriptionStatus: procRes.subscriptionStatus,
          accessStatus: procRes.accessStatus,
          invoiceNumber: procRes.invoiceNumber,
          hardwareOrderId: procRes.hardwareOrderId
        });
      } catch (subWhErr: unknown) {
        return errorResponse(
          'WEBHOOK_PERSISTENCE_FAILED',
          subWhErr instanceof Error ? subWhErr.message : 'Unable to persist subscription webhook.',
          503
        );
      }
    }

    const orderId = (payload.data?.order?.order_id || '').trim();
    const orderStatus = (payload.data?.order?.order_status || '').toUpperCase();
    const paymentStatus = (payload.data?.payment?.payment_status || '').toUpperCase();
    const isPaidEvent =
      orderStatus === 'PAID' ||
      paymentStatus === 'SUCCESS' ||
      (payload.type || '').toUpperCase() === 'PAYMENT_SUCCESS_WEBHOOK';

    if (!orderId || !isPaidEvent) {
      return jsonResponse({ status: 'OK', verified: true, activated: false });
    }

    const verifiedCurrency = (payload.data?.order?.order_currency || 'INR').toUpperCase();
    const verifiedAmount = Number(payload.data?.order?.order_amount);

    if (verifiedCurrency !== 'INR' || !Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
      return jsonResponse({ status: 'OK', verified: true, activated: false });
    }

    try {
      const adminAuthHeader = await getFirebaseAdminAuthHeader({
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY
      });
      if (!adminAuthHeader) {
        return jsonResponse({ status: 'OK', verified: true, activated: false });
      }

      const resolvedOrder = await resolvePlanForVerifiedOrder({
        ctx,
        adminAuthHeader,
        orderId,
        verifiedAmount
      });
      if (!resolvedOrder.ok) {
        return jsonResponse({ status: 'OK', verified: true, activated: false });
      }

      const intent = resolvedOrder.intent;
      const ownerUid = typeof intent?.ownerUid === 'string' ? intent.ownerUid : '';
      const shopId = typeof intent?.shopId === 'string' ? intent.shopId : '';
      if (!ownerUid || !shopId) {
        return jsonResponse({ status: 'OK', verified: true, activated: false });
      }

      const cfPaymentId = payload.data?.payment?.cf_payment_id
        ? String(payload.data.payment.cf_payment_id)
        : `pay_${orderId}`;

      const result = await activateVerifiedPaymentAtomically({
        ctx,
        adminAuthHeader,
        orderId,
        paymentId: cfPaymentId,
        userUid: ownerUid,
        businessId: shopId,
        matchedPlan: resolvedOrder.matchedPlan,
        verifiedAmount,
        currency: verifiedCurrency
      });

      if (!result.ok) {
        return errorResponse(result.code, result.message, result.status);
      }

      return jsonResponse({
        status: 'OK',
        verified: true,
        activated: true,
        alreadyProcessed: result.alreadyProcessed,
        subscriptionId: result.subscriptionId,
        invoiceId: result.invoiceId,
        invoiceNumber: result.invoiceNumber
      });
    } catch (whErr: unknown) {
      return errorResponse(
        'WEBHOOK_PERSISTENCE_FAILED',
        whErr instanceof Error ? whErr.message : 'Unable to persist verified webhook payment.',
        503
      );
    }
  }

  return null;
}
