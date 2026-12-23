/**
 * Cashfree Subscriptions REST API Client (x-api-version: 2025-01-01).
 * Uses ONLY server-side secrets (never VITE_*). Supports Sandbox and Production cleanly.
 */

import type { Env } from './types.ts';

export interface CashfreeSubsConfig {
  appId: string;
  secretKey: string;
  environment: 'sandbox' | 'production';
  baseUrl: string;
  apiVersion: string;
}

export function getCashfreeSubscriptionsConfig(
  env: Env,
  overrideEnv?: 'sandbox' | 'production'
): CashfreeSubsConfig | null {
  const environment: 'sandbox' | 'production' =
    overrideEnv || (env.CASHFREE_ENV === 'sandbox' ? 'sandbox' : 'production');

  const appId =
    environment === 'sandbox' && env.CASHFREE_SANDBOX_APP_ID
      ? env.CASHFREE_SANDBOX_APP_ID.trim()
      : (env.CASHFREE_APP_ID || '').trim();
  const secretKey =
    environment === 'sandbox' && env.CASHFREE_SANDBOX_SECRET_KEY
      ? env.CASHFREE_SANDBOX_SECRET_KEY.trim()
      : (env.CASHFREE_SECRET_KEY || '').trim();

  if (!appId || !secretKey) return null;

  return {
    appId,
    secretKey,
    environment,
    baseUrl: environment === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
    apiVersion: (env.CASHFREE_SUBSCRIPTIONS_API_VERSION || '2025-01-01').trim()
  };
}

function buildHeaders(cfg: CashfreeSubsConfig, requestId?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-client-id': cfg.appId,
    'x-client-secret': cfg.secretKey,
    'x-api-version': cfg.apiVersion,
    'x-request-id': requestId || crypto.randomUUID()
  };
}

function sanitizeCashfreePlanName(planName: string): string {
  const cleaned = planName
    .replace(/[–—]/g, '-')
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Qorbiq AI Plan').slice(0, 40);
}

function sanitizeCashfreePlanNote(note: string): string {
  const cleaned = note
    .replace(/₹/g, 'INR ')
    .replace(/\+/g, ' and ')
    .replace(/[–—]/g, '-')
    .replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Qorbiq AI AutoPay Plan').slice(0, 150);
}

function normalizeCashfreeFailureStatus(httpStatus: number): number {
  return httpStatus >= 400 && httpStatus < 500 ? 422 : 500;
}

export async function ensureCashfreePlan(params: {
  cfg: CashfreeSubsConfig;
  planId: string;
  planName: string;
  recurringAmount: number;
  maxAmount: number;
  maxCycles: number;
  intervalCount: number;
  intervalType: 'MONTH' | 'YEAR';
  note?: string;
}): Promise<{ ok: true; cfPlanId: string } | { ok: false; status: number; message: string }> {
  const { cfg } = params;
  // First check if plan already exists on Cashfree (immutable versioned plan_id)
  try {
    const getRes = await fetch(`${cfg.baseUrl}/plans/${encodeURIComponent(params.planId)}`, {
      method: 'GET',
      headers: buildHeaders(cfg),
      signal: AbortSignal.timeout(10000)
    });
    if (getRes.ok) {
      return { ok: true, cfPlanId: params.planId };
    }
  } catch {
    // Proceed to create
  }

  try {
    const createRes = await fetch(`${cfg.baseUrl}/plans`, {
      method: 'POST',
      headers: buildHeaders(cfg, `plan_${params.planId}`),
      body: JSON.stringify({
        plan_id: params.planId.slice(0, 40),
        plan_name: sanitizeCashfreePlanName(params.planName),
        plan_type: 'PERIODIC',
        plan_currency: 'INR',
        plan_recurring_amount: Number(params.recurringAmount.toFixed(2)),
        plan_max_amount: Number(Math.max(params.maxAmount, params.recurringAmount).toFixed(2)),
        plan_max_cycles: Math.max(1, Math.trunc(params.maxCycles)),
        plan_intervals: Math.max(1, Math.trunc(params.intervalCount)),
        plan_interval_type: params.intervalType,
        plan_note: sanitizeCashfreePlanNote(params.note || `${params.planName} recurring plan`)
      }),
      signal: AbortSignal.timeout(10000)
    });

    const payload = (await createRes.json().catch(() => ({}))) as {
      plan_id?: string;
      message?: string;
      code?: string;
    };

    if (createRes.ok || createRes.status === 409 || payload.code === 'plan_already_exists') {
      return { ok: true, cfPlanId: payload.plan_id || params.planId };
    }

    return {
      ok: false,
      status: normalizeCashfreeFailureStatus(createRes.status),
      message: payload.message || `Cashfree Create Plan returned status ${createRes.status}`
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 500,
      message:
        err instanceof Error
          ? `Cashfree Create Plan network error: ${err.message}`
          : 'Cashfree Create Plan request failed.'
    };
  }
}

export interface CashfreeCreateSubscriptionResult {
  subscription_id?: string;
  cf_subscription_id?: string;
  subscription_session_id?: string;
  subscription_status?: string;
  authorization_details?: {
    authorization_link?: string;
    auth_link?: string;
  };
  message?: string;
  code?: string;
  type?: string;
}

export async function createCashfreeSubscription(params: {
  cfg: CashfreeSubsConfig;
  subscriptionId: string;
  cfPlanId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  authorizationAmount: number;
  authorizationRefund: boolean;
  firstChargeTimeIso: string;
  expiryTimeIso: string;
  returnUrl: string;
  requestId: string;
}): Promise<
  | {
      ok: true;
      subscriptionId: string;
      cfSubscriptionId: string;
      subscriptionSessionId: string;
      authLink?: string;
      subscriptionStatus: string;
    }
  | { ok: false; status: number; message: string }
> {
  const { cfg } = params;
  try {
    const res = await fetch(`${cfg.baseUrl}/subscriptions`, {
      method: 'POST',
      headers: buildHeaders(cfg, params.requestId),
      body: JSON.stringify({
        subscription_id: params.subscriptionId,
        customer_details: {
          customer_id: params.customerId.slice(0, 50),
          customer_name: params.customerName.slice(0, 100),
          customer_email: params.customerEmail,
          customer_phone: params.customerPhone
        },
        plan_details: {
          plan_id: params.cfPlanId
        },
        authorization_details: {
          authorization_amount: Number(params.authorizationAmount.toFixed(2)),
          authorization_amount_refund: params.authorizationRefund,
          payment_methods: ['upi', 'card', 'enach']
        },
        subscription_meta: {
          return_url: params.returnUrl,
          notification_channel: ['EMAIL', 'SMS']
        },
        subscription_first_charge_time: params.firstChargeTimeIso,
        subscription_expiry_time: params.expiryTimeIso
      }),
      signal: AbortSignal.timeout(10000)
    });

    const data = (await res.json().catch(() => ({}))) as CashfreeCreateSubscriptionResult;
    if (!res.ok || data.type === 'error' || !data.subscription_session_id) {
      return {
        ok: false,
        status: normalizeCashfreeFailureStatus(res.status),
        message: data.message || `Cashfree Create Subscription failed (${res.status})`
      };
    }

    return {
      ok: true,
      subscriptionId: data.subscription_id || params.subscriptionId,
      cfSubscriptionId: String(data.cf_subscription_id || ''),
      subscriptionSessionId: data.subscription_session_id,
      authLink:
        data.authorization_details?.authorization_link || data.authorization_details?.auth_link,
      subscriptionStatus: data.subscription_status || 'INITIALIZED'
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 500,
      message:
        err instanceof Error
          ? `Cashfree Create Subscription network error: ${err.message}`
          : 'Cashfree Create Subscription request failed.'
    };
  }
}

export async function fetchCashfreeSubscription(params: {
  cfg: CashfreeSubsConfig;
  subscriptionId: string;
}): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; message: string }> {
  const res = await fetch(
    `${params.cfg.baseUrl}/subscriptions/${encodeURIComponent(params.subscriptionId)}`,
    {
      method: 'GET',
      headers: buildHeaders(params.cfg),
      signal: AbortSignal.timeout(10000)
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: normalizeCashfreeFailureStatus(res.status),
      message: String(data.message || `Cashfree subscription status fetch returned ${res.status}`)
    };
  }
  return { ok: true, data };
}

export async function fetchCashfreeSubscriptionPayments(params: {
  cfg: CashfreeSubsConfig;
  subscriptionId: string;
}): Promise<
  | { ok: true; payments: Record<string, unknown>[] }
  | { ok: false; status: number; message: string }
> {
  const res = await fetch(
    `${params.cfg.baseUrl}/subscriptions/${encodeURIComponent(params.subscriptionId)}/payments`,
    {
      method: 'GET',
      headers: buildHeaders(params.cfg),
      signal: AbortSignal.timeout(10000)
    }
  );
  const data = (await res.json().catch(() => ([]))) as unknown;
  if (!res.ok) {
    const errObj = data as { message?: string };
    return {
      ok: false,
      status: normalizeCashfreeFailureStatus(res.status),
      message: errObj.message || `Cashfree payments fetch returned ${res.status}`
    };
  }
  const payments = Array.isArray(data)
    ? (data as Record<string, unknown>[])
    : Array.isArray((data as { data?: unknown }).data)
      ? ((data as { data: Record<string, unknown>[] }).data)
      : [];
  return { ok: true, payments };
}

export async function manageCashfreeSubscription(params: {
  cfg: CashfreeSubsConfig;
  subscriptionId: string;
  action: 'CANCEL' | 'PAUSE' | 'ACTIVATE' | 'CHANGE_PLAN';
  remarks?: string;
  newCfPlanId?: string;
}): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; message: string }> {
  const body: Record<string, unknown> = {
    subscription_id: params.subscriptionId,
    action: params.action
  };
  if (params.action === 'CHANGE_PLAN' && params.newCfPlanId) {
    body.action_details = { plan_id: params.newCfPlanId };
  } else if (params.remarks) {
    body.action_details = { remarks: params.remarks.slice(0, 200) };
  }

  const res = await fetch(
    `${params.cfg.baseUrl}/subscriptions/${encodeURIComponent(params.subscriptionId)}/manage`,
    {
      method: 'POST',
      headers: buildHeaders(params.cfg),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: normalizeCashfreeFailureStatus(res.status),
      message: String(data.message || `Cashfree ${params.action} returned ${res.status}`)
    };
  }
  return { ok: true, data };
}

export async function retryCashfreeSubscriptionPayment(params: {
  cfg: CashfreeSubsConfig;
  subscriptionId: string;
  paymentId: string;
}): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; message: string }> {
  const res = await fetch(
    `${params.cfg.baseUrl}/subscriptions/${encodeURIComponent(params.subscriptionId)}/payments/${encodeURIComponent(params.paymentId)}/retry`,
    {
      method: 'POST',
      headers: buildHeaders(params.cfg),
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(10000)
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: normalizeCashfreeFailureStatus(res.status),
      message: String(data.message || `Cashfree retry payment returned ${res.status}`)
    };
  }
  return { ok: true, data };
}
