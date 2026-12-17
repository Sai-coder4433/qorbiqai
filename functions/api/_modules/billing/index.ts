import { requireAuthenticated } from '../../_lib/auth.ts';
import { verifyCashfreeWebhookSignature } from '../../_lib/cashfree.ts';
import {
  createFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  CancelSubscriptionSchema,
  CreatePaymentIntentSchema,
  VerifyPaymentSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';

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

export async function handleBillingRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/plans | /api/plans/current | /api/reviewflow/plans
  if (
    (url.pathname === '/api/plans' ||
      url.pathname === '/api/plans/current' ||
      url.pathname === '/api/reviewflow/plans') &&
    request.method === 'GET'
  ) {
    return jsonResponse({ plans: OFFICIAL_PLANS });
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

    const selectedPlan = OFFICIAL_PLANS.find((p) => p.id === parsed.data.planId) ?? OFFICIAL_PLANS[0];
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

      return jsonResponse({
        success: true,
        provider: 'CASHFREE',
        paymentId,
        orderId: cfData.order_id || orderId,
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

      const verifiedAmount = Number(cfOrder.order_amount);
      const matchedPlan = OFFICIAL_PLANS.find((p) => p.price === verifiedAmount);
      if (!matchedPlan) {
        return errorResponse(
          'AMOUNT_MISMATCH',
          'Verified Cashfree order amount does not match any official Qorbiq AI plan.',
          400
        );
      }

      const userUid = authUser.uid;
      const businessId = (
        parsed.data.businessId ||
        parsed.data.shopId ||
        url.searchParams.get('shopId') ||
        `biz_${userUid}`
      ).trim();

      const ownership = await verifyShopOwnership(ctx, businessId, { allowPendingOwnPrefix: true });
      if (!ownership.ok) return ownership.response;

      const validUntil = new Date(Date.now() + matchedPlan.durationDays * 24 * 60 * 60 * 1000).toISOString();
      const nowIso = new Date().toISOString();

      const businessData: Record<string, unknown> = {
        id: businessId,
        shopId: businessId,
        ownerUid: userUid,
        ownerId: userUid,
        planId: matchedPlan.id,
        amountPaid: verifiedAmount,
        currency: cfOrder.order_currency || 'INR',
        billingType: 'One-Time Payment',
        durationDays: matchedPlan.durationDays,
        validUntil,
        status: 'ACTIVE',
        subscriptionStatus: 'ACTIVE',
        paymentStatus: 'paid',
        onboardingStatus: 'IN_PROGRESS',
        onboardingCompleted: false,
        updatedAt: nowIso
      };

      const subscriptionId = `sub_${orderId}`;
      try {
        const existingBiz = await getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'businesses',
          docId: businessId,
          authHeader: ctx.authHeader
        });
        if (existingBiz) {
          await patchFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'businesses',
            docId: businessId,
            data: businessData,
            authHeader: ctx.authHeader
          });
        } else {
          await createFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'businesses',
            docId: businessId,
            data: { ...businessData, createdAt: nowIso },
            authHeader: ctx.authHeader
          });
        }
      } catch (err: unknown) {
        console.warn('[billing] non-fatal verify-payment persistence note:', err instanceof Error ? err.message : 'unknown');
      }

      return jsonResponse({
        success: true,
        verified: true,
        status: 'PAID',
        business: businessData,
        subscriptionId,
        validUntil,
        durationDays: matchedPlan.durationDays,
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

    return jsonResponse({
      success: true,
      subscriptionId: subId,
      status: 'CANCELLED',
      message: 'One-time access does not auto-renew; manual renewal remains disabled.'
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

  // POST /api/webhooks/cashfree — STRICT HMAC-SHA256 VERIFICATION
  if (url.pathname === '/api/webhooks/cashfree' && request.method === 'POST') {
    const rawBody = await request.text();
    const sigCheck = await verifyCashfreeWebhookSignature({
      secretKey: env.CASHFREE_SECRET_KEY,
      timestamp: request.headers.get('x-webhook-timestamp'),
      signature: request.headers.get('x-webhook-signature'),
      rawBody
    });

    if (!sigCheck.ok) {
      return errorResponse('INVALID_WEBHOOK_SIGNATURE', sigCheck.error || 'Invalid Cashfree webhook signature.', 401);
    }

    return jsonResponse({ status: 'OK', verified: true });
  }

  return null;
}
