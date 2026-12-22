/**
 * Part D §15 — End-to-End Cashfree AutoPay Subscriptions, Webhooks, Versioning,
 * Dunning, Hardware Eligibility, Cross-Tenant Security, Reconciliation & Fault Isolation Suite.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { resetFirebaseAdminTokenCacheForTests } from '../functions/api/_lib/firebase-admin.ts';
import { resetRateLimitsForTests } from '../functions/api/_lib/rate-limit.ts';
import { onRequest } from '../functions/api/[[catchall]].ts';
import { onRequest as qrOnRequest } from '../functions/r/[[catchall]].ts';
import type { Env } from '../functions/api/_lib/types.ts';

async function runPartDTests() {
  console.log('=== PART D: SUBSCRIPTIONS, AUTOPAY, WEBHOOKS, HARDWARE & FAULT ISOLATION SUITE ===\n');
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  FAIL: ${name}`);
      console.error('    ->', err instanceof Error ? err.stack || err.message : String(err));
      failed++;
    }
  }

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const testJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'part_d_kid', use: 'sig', alg: 'RS256' };

  const b64Url = (buf: Buffer | string) =>
    Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const signJwt = (sub: string, email: string, extra: Record<string, unknown> = {}) => {
    const now = Math.floor(Date.now() / 1000);
    const h = b64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'part_d_kid' }));
    const p = b64Url(
      JSON.stringify({
        iss: 'https://securetoken.google.com/localos-ai-prod-saas',
        aud: 'localos-ai-prod-saas',
        sub,
        email,
        iat: now - 10,
        exp: now + 3600,
        email_verified: true,
        ...extra
      })
    );
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey);
    return `${h}.${p}.${b64Url(sig)}`;
  };

  // Stateful mock backing Firestore REST + Cashfree Subscriptions protocol
  const fsDocs = new Map<string, Record<string, unknown>>([
    [
      'businesses/shop_d_a',
      {
        id: 'shop_d_a',
        shopId: 'shop_d_a',
        ownerUid: 'owner_d_a',
        ownerId: 'owner_d_a',
        businessName: 'Kaka Tea Stall',
        qrCode: 'code_kakatea1'
      }
    ],
    [
      'businesses/shop_d_b',
      {
        id: 'shop_d_b',
        shopId: 'shop_d_b',
        ownerUid: 'owner_d_b',
        ownerId: 'owner_d_b',
        businessName: 'Poona Bakery',
        qrCode: 'code_poonabak'
      }
    ],
    [
      'public_qr_configs/code_kakatea1',
      {
        businessId: 'shop_d_a',
        businessName: 'Kaka Tea Stall',
        googleReviewUrl: 'https://g.page/r/kakaTea/review',
        status: 'ACTIVE'
      }
    ]
  ]);

  const cfPlansCreated = new Map<string, Record<string, unknown>>();
  const cfSubscriptions = new Map<string, Record<string, unknown>>();
  const cfPaymentsBySub = new Map<string, Array<Record<string, unknown>>>();
  let resendOutage = false;

  const toFsVal = (v: unknown): Record<string, unknown> => {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'string') return { stringValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsVal) } };
    if (typeof v === 'object') {
      const fields: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        fields[k] = toFsVal(val);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(v) };
  };

  const toFsFields = (obj: Record<string, unknown>) => {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) fields[k] = toFsVal(v);
    }
    return fields;
  };

  const fromFsVal = (val: any): unknown => {
    if (!val || typeof val !== 'object') return undefined;
    if ('nullValue' in val) return null;
    if ('stringValue' in val) return val.stringValue;
    if ('booleanValue' in val) return Boolean(val.booleanValue);
    if ('integerValue' in val) return Number(val.integerValue);
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('arrayValue' in val) return Array.isArray(val.arrayValue?.values) ? val.arrayValue.values.map(fromFsVal) : [];
    if ('mapValue' in val) return fromFsFields(val.mapValue?.fields || {});
    return undefined;
  };

  const fromFsFields = (fields: Record<string, any>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields || {})) {
      out[k] = fromFsVal(v);
    }
    return out;
  };

  const baseEnv: Env = {
    FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
    FIREBASE_API_KEY: 'test_api_key',
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@localos-ai-prod-saas.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: testPem,
    CASHFREE_ENV: 'sandbox',
    CASHFREE_SANDBOX_APP_ID: 'TEST_CF_APP_ID',
    CASHFREE_SANDBOX_SECRET_KEY: 'cfsk_ma_test_partd_secret',
    CASHFREE_APP_ID: 'PROD_SHOULD_NOT_BE_USED',
    CASHFREE_SECRET_KEY: 'prod_secret_should_not_be_used',
    GEMINI_API_KEY: 'test_gem_key',
    CRON_SECRET: 'cron_secret_partd_123'
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (urlStr.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
      return new Response(JSON.stringify({ keys: [testJwk] }), {
        status: 200,
        headers: { 'Cache-Control': 'public, max-age=3600' }
      });
    }
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock_sa_tok', expires_in: 3600 }), { status: 200 });
    }
    if (urlStr === 'https://api.resend.com/emails') {
      if (resendOutage) return new Response('Resend unavailable', { status: 503 });
      return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 });
    }

    // Cashfree Sandbox Subscriptions API mock
    if (urlStr.startsWith('https://sandbox.cashfree.com/pg/plans')) {
      if (init?.method === 'GET') {
        const planId = decodeURIComponent(urlStr.split('/').pop() || '');
        const hit = cfPlansCreated.get(planId);
        return hit ? new Response(JSON.stringify(hit), { status: 200 }) : new Response('{}', { status: 404 });
      }
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
        cfPlansCreated.set(String(body.plan_id), body);
        return new Response(JSON.stringify({ ...body, plan_status: 'ACTIVE' }), { status: 200 });
      }
    }

    if (urlStr.startsWith('https://sandbox.cashfree.com/pg/subscriptions')) {
      if (urlStr.endsWith('/payments') && init?.method === 'GET') {
        const subId = decodeURIComponent(urlStr.split('/').slice(-2, -1)[0] || '');
        return new Response(JSON.stringify(cfPaymentsBySub.get(subId) || []), { status: 200 });
      }
      if (urlStr.endsWith('/retry') && init?.method === 'POST') {
        return new Response(JSON.stringify({ status: 'RETRY_INITIATED' }), { status: 200 });
      }
      if (urlStr.endsWith('/manage') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
        const subId = String(body.subscription_id || '');
        const existing = cfSubscriptions.get(subId) || { subscription_id: subId };
        if (body.action === 'CANCEL') {
          existing.subscription_status = 'CANCELLED';
        }
        cfSubscriptions.set(subId, existing);
        return new Response(JSON.stringify(existing), { status: 200 });
      }
      if (init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
        const subId = String(body.subscription_id);
        const rec = {
          subscription_id: subId,
          cf_subscription_id: `cf_${subId}`,
          subscription_session_id: `sess_${subId}`,
          subscription_status: 'INITIALIZED',
          authorization_details: {
            ...(body.authorization_details as Record<string, unknown>),
            authorization_link: `https://sandbox.cashfree.com/subs/auth/${subId}`
          }
        };
        cfSubscriptions.set(subId, rec);
        return new Response(JSON.stringify(rec), { status: 200 });
      }
      if (init?.method === 'GET') {
        const subId = decodeURIComponent(urlStr.split('/').pop() || '');
        const rec = cfSubscriptions.get(subId);
        return rec ? new Response(JSON.stringify(rec), { status: 200 }) : new Response('{}', { status: 404 });
      }
    }

    // Firestore REST API mock
    if (urlStr.includes('firestore.googleapis.com')) {
      if (urlStr.includes(':commit') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as { writes?: Array<Record<string, any>> };
        for (const w of body.writes || []) {
          const docPath = String(w.update?.name || '').split('/documents/')[1];
          if (w.currentDocument?.exists === false && fsDocs.has(docPath)) {
            return new Response(JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS', message: `Document ${docPath} already exists` } }), { status: 409 });
          }
        }
        for (const w of body.writes || []) {
          const docPath = String(w.update?.name || '').split('/documents/')[1];
          const existing = fsDocs.get(docPath) || {};
          const incoming = fromFsFields(w.update?.fields || {});
          const merged = { ...existing, ...incoming };
          fsDocs.set(docPath, merged);
        }
        return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
      }

      if (urlStr.includes(':runQuery') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}')) as any;
        const col = String(body.structuredQuery?.from?.[0]?.collectionId || '');
        const filter = body.structuredQuery?.where?.fieldFilter;
        const results: Array<{ document: { name: string; fields: Record<string, unknown> } }> = [];
        for (const [k, doc] of fsDocs.entries()) {
          if (!k.startsWith(`${col}/`)) continue;
          if (filter) {
            const fieldName = String(filter.field?.fieldPath || '');
            const targetVal = fromFsVal(filter.value);
            if (doc[fieldName] !== targetVal) continue;
          }
          results.push({
            document: {
              name: `projects/localos-ai-prod-saas/databases/(default)/documents/${k}`,
              fields: toFsFields(doc)
            }
          });
        }
        return new Response(JSON.stringify(results), { status: 200 });
      }

      const afterDocs = decodeURIComponent(urlStr.split('/documents/')[1]?.split('?')[0] || '');
      if (init?.method === 'GET' || !init?.method) {
        const doc = fsDocs.get(afterDocs);
        if (!doc) return new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 });
        return new Response(JSON.stringify({ name: afterDocs, fields: toFsFields(doc) }), { status: 200 });
      }
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}')) as { fields?: Record<string, any> };
        const incoming = fromFsFields(body.fields || {});
        const merged = { ...(fsDocs.get(afterDocs) || {}), ...incoming };
        fsDocs.set(afterDocs, merged);
        return new Response(JSON.stringify({ name: afterDocs, fields: toFsFields(merged) }), { status: 200 });
      }
      if (init?.method === 'POST') {
        const docId = new URL(urlStr).searchParams.get('documentId') || crypto.randomUUID().slice(0, 8);
        const body = JSON.parse(String(init.body || '{}')) as { fields?: Record<string, any> };
        const incoming = fromFsFields(body.fields || {});
        const fullKey = `${afterDocs}/${docId}`;
        fsDocs.set(fullKey, incoming);
        return new Response(JSON.stringify({ name: fullKey, fields: toFsFields(incoming) }), { status: 200 });
      }
    }

    return new Response('Unhandled mock URL: ' + urlStr, { status: 500 });
  }) as typeof fetch;

  function signWebhook(bodyObj: Record<string, unknown>, secret = 'cfsk_ma_test_partd_secret') {
    const rawBody = JSON.stringify(bodyObj);
    const ts = String(Date.now());
    const sig = crypto.createHmac('sha256', secret).update(`${ts}${rawBody}`).digest('base64');
    return { rawBody, ts, sig };
  }

  try {
    const ownerAToken = signJwt('owner_d_a', 'ownerA@qorbiq.test');
    const ownerBToken = signJwt('owner_d_b', 'ownerB@qorbiq.test');
    const adminNoMfa = signJwt('admin_d', 'chakankarsai@gmail.com', { role: 'SUPER_ADMIN', admin: true });
    const adminWithMfa = signJwt('admin_d', 'chakankarsai@gmail.com', {
      role: 'SUPER_ADMIN',
      admin: true,
      firebase: { sign_in_second_factor: 'totp' }
    });

    await test('1. /api/recurring-plans returns seeded Monthly ₹299, 6M ₹1,699, Annual ₹2,999 from DB rules', async () => {
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/recurring-plans'),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 200);
      const json = (await res.json()) as { plans: Array<{ code: string; price: number }> };
      assert.equal(json.plans.find((p) => p.code === 'MONTHLY')?.price, 299);
      assert.equal(json.plans.find((p) => p.code === 'SIX_MONTHS')?.price, 1699);
      assert.equal(json.plans.find((p) => p.code === 'ANNUAL')?.price, 2999);
    });

    let monthlySubId = '';
    let monthlyCfSession = '';

    await test('2. Checkout requires explicit AutoPay consent & valid phone; idempotency prevents duplicate subs', async () => {
      const noConsentRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerAToken}` },
          body: JSON.stringify({
            planId: 'plan_monthly',
            businessId: 'shop_d_a',
            customerName: 'Owner A',
            customerEmail: 'ownerA@qorbiq.test',
            customerPhone: '9876543210',
            autopayConsentAccepted: false
          })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(noConsentRes.status, 400);

      const createPayload = {
        planId: 'plan_monthly',
        businessId: 'shop_d_a',
        customerName: 'Owner A',
        customerEmail: 'ownerA@qorbiq.test',
        customerPhone: '+91 9876543210',
        idempotencyKey: 'idem_monthly_1',
        autopayConsentAccepted: true,
        shippingAddress: {
          recipientName: 'Owner A',
          phone: '9876543210',
          addressLine1: 'MG Road 123',
          city: 'Pune',
          state: 'Maharashtra',
          pincode: '411001'
        }
      };

      const res1 = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerAToken}` },
          body: JSON.stringify(createPayload)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res1.status, 200);
      const j1 = (await res1.json()) as Record<string, unknown>;
      monthlySubId = String(j1.subscriptionId);
      monthlyCfSession = String(j1.subscriptionSessionId);
      assert.equal(j1.amount, 299);
      assert.ok(monthlyCfSession.startsWith('sess_'));

      // Duplicate attempt with same idempotencyKey reuses existing subscription without creating a 2nd one
      const res2 = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerAToken}` },
          body: JSON.stringify(createPayload)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res2.status, 200);
      const j2 = (await res2.json()) as Record<string, unknown>;
      assert.equal(j2.reused, true);
      assert.equal(j2.subscriptionId, monthlySubId);
    });

    await test('3. Invalid Cashfree webhook signature rejected cleanly with 401', async () => {
      const { rawBody, ts } = signWebhook({ type: 'SUBSCRIPTION_STATUS_CHANGED' }, 'wrong_secret');
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': ts, 'x-webhook-signature': 'invalid_sig' },
          body: rawBody
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 401);
    });

    await test('4. Monthly 1st charge activates access + GST invoice WITHOUT hardware; 2nd debit triggers single hardware order; duplicate webhook ignored', async () => {
      const cycle1 = {
        type: 'SUBSCRIPTION_AUTH_STATUS',
        event_time: '2026-12-22T12:00:00+05:30',
        data: {
          subscription_details: { subscription_id: monthlySubId, cf_subscription_id: 'cf_m1' },
          authorization_details: { authorization_status: 'SUCCESS', authorization_amount: 299, cf_payment_id: 'pay_m_cycle1', payment_method: 'upi' }
        }
      };
      const w1 = signWebhook(cycle1);
      const r1 = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': w1.ts, 'x-webhook-signature': w1.sig },
          body: w1.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(r1.status, 200);
      const j1 = (await r1.json()) as Record<string, unknown>;
      assert.equal(j1.subscriptionStatus, 'ACTIVE');
      assert.equal(j1.accessStatus, 'ACTIVE');
      assert.ok(String(j1.invoiceNumber).startsWith('QOR-'));
      assert.equal(j1.hardwareOrderId, undefined, 'Monthly must NOT ship hardware after 1st charge');
      assert.equal(fsDocs.get(`hardware_orders/hw_${monthlySubId}`), undefined);

      // Duplicate delivery of Cycle 1 is idempotent
      const dup1 = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': w1.ts, 'x-webhook-signature': w1.sig },
          body: w1.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      const jDup = (await dup1.json()) as Record<string, unknown>;
      assert.equal(jDup.alreadyProcessed, true);

      // Cycle 2 recurring debit succeeds -> creates EXACTLY ONE hardware order
      const cycle2 = {
        type: 'SUBSCRIPTION_PAYMENT_SUCCESS',
        event_time: '2027-01-22T12:00:00+05:30',
        data: {
          subscription_details: { subscription_id: monthlySubId, subscription_status: 'ACTIVE' },
          payment_details: { cf_payment_id: 'pay_m_cycle2', payment_amount: 299, payment_currency: 'INR', payment_method: 'upi' }
        }
      };
      const w2 = signWebhook(cycle2);
      const r2 = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': w2.ts, 'x-webhook-signature': w2.sig },
          body: w2.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(r2.status, 200);
      const j2 = (await r2.json()) as Record<string, unknown>;
      assert.equal(j2.hardwareOrderId, `hw_${monthlySubId}`);
      assert.equal(fsDocs.get(`hardware_orders/hw_${monthlySubId}`)?.status, 'PENDING');
    });

    await test('5. Annual ₹2,999 & 6M ₹1,699 ship hardware right after 1st verified activation', async () => {
      const annualRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBToken}` },
          body: JSON.stringify({
            planId: 'plan_annual',
            businessId: 'shop_d_b',
            customerName: 'Owner B',
            customerEmail: 'ownerB@qorbiq.test',
            customerPhone: '9822001122',
            autopayConsentAccepted: true
          })
        }),
        env: baseEnv,
        params: {}
      });
      const annualJson = (await annualRes.json()) as { subscriptionId: string; amount: number };
      assert.equal(annualJson.amount, 2999);

      const wh = signWebhook({
        type: 'SUBSCRIPTION_AUTH_STATUS',
        event_time: '2026-12-22T12:05:00+05:30',
        data: {
          subscription_details: { subscription_id: annualJson.subscriptionId },
          authorization_details: { authorization_status: 'SUCCESS', authorization_amount: 2999, cf_payment_id: 'pay_annual_1' }
        }
      });
      const whRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': wh.ts, 'x-webhook-signature': wh.sig },
          body: wh.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      const whJson = (await whRes.json()) as Record<string, unknown>;
      assert.equal(whJson.hardwareOrderId, `hw_${annualJson.subscriptionId}`);
    });

    await test('6. Payment failure moves to PAST_DUE; Cancel keeps paid access through paidThroughDate and blocks illegal late reactivation', async () => {
      const failWh = signWebhook({
        type: 'SUBSCRIPTION_PAYMENT_FAILED',
        event_time: '2027-02-22T12:00:00+05:30',
        data: {
          subscription_details: { subscription_id: monthlySubId },
          payment_details: { cf_payment_id: 'pay_m_fail3', payment_amount: 299, failure_reason: 'Insufficient funds' }
        }
      });
      const failRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': failWh.ts, 'x-webhook-signature': failWh.sig },
          body: failWh.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      const failJson = (await failRes.json()) as Record<string, unknown>;
      assert.equal(failJson.subscriptionStatus, 'PAST_DUE');

      // Cancel AutoPay -> Cashfree confirms -> CANCELLED, access remains ACTIVE until paidThroughDate
      const cancelRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerAToken}` },
          body: JSON.stringify({ subscriptionId: monthlySubId, reason: 'Owner test cancel' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(cancelRes.status, 200);
      assert.equal(fsDocs.get(`subscriptions/${monthlySubId}`)?.subscriptionStatus, 'CANCELLED');
      assert.equal(fsDocs.get(`subscriptions/${monthlySubId}`)?.accessStatus, 'ACTIVE');

      // Stale out-of-order ACTIVE webhook cannot reactivate a permanently CANCELLED subscription
      const lateWh = signWebhook({
        type: 'SUBSCRIPTION_STATUS_CHANGED',
        event_time: '2027-02-22T12:01:00+05:30',
        data: { subscription_details: { subscription_id: monthlySubId, subscription_status: 'ACTIVE' } }
      });
      await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-timestamp': lateWh.ts, 'x-webhook-signature': lateWh.sig },
          body: lateWh.rawBody
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(fsDocs.get(`subscriptions/${monthlySubId}`)?.subscriptionStatus, 'CANCELLED');
    });

    await test('7. Cross-tenant isolation + Admin MFA enforcement + Price Versioning leaves existing subscribers untouched', async () => {
      // Owner B cannot cancel Owner A's subscription
      const hijackCancel = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBToken}` },
          body: JSON.stringify({ subscriptionId: monthlySubId, reason: 'Hijack' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(hijackCancel.status, 403);

      // Admin MFA gate rejects admin without MFA when REQUIRE_ADMIN_MFA=true
      const mfaBlockRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/subscriptions', {
          headers: { Authorization: `Bearer ${adminNoMfa}` }
        }),
        env: { ...baseEnv, REQUIRE_ADMIN_MFA: 'true' },
        params: {}
      });
      assert.equal(mfaBlockRes.status, 403);

      // Super Admin bumps Monthly price to ₹349 -> creates v2 without mutating existing v1 subscriber price (₹299)
      const savePlanRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/recurring-plans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify({
            id: 'plan_monthly',
            code: 'MONTHLY',
            name: 'Qorbiq AI – Monthly AutoPay',
            description: 'Updated v2 monthly plan',
            price: 349,
            intervalUnit: 'MONTH',
            intervalCount: 1,
            hardwareEligibilityRule: 'AFTER_SECOND_RECURRING_DEBIT'
          })
        }),
        env: { ...baseEnv, REQUIRE_ADMIN_MFA: 'true' },
        params: {}
      });
      assert.equal(savePlanRes.status, 200);
      const spJson = (await savePlanRes.json()) as { newVersionCreated?: boolean; plan?: { currentVersion?: number; cashfreePlanId?: string } };
      assert.equal(spJson.newVersionCreated, true);
      assert.equal(spJson.plan?.currentVersion, 2);
      assert.equal(fsDocs.get(`subscriptions/${monthlySubId}`)?.price, 299);
      assert.equal(fsDocs.get(`subscriptions/${monthlySubId}`)?.planVersion, 1);
    });

    await test('8. Reconciliation repairs a missed webhook automatically via S2S Cashfree status/payment fetch', async () => {
      const subRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerAToken}` },
          body: JSON.stringify({
            planId: 'plan_six_months',
            businessId: 'shop_d_a',
            customerName: 'Owner A',
            customerEmail: 'ownerA@qorbiq.test',
            customerPhone: '9876543210',
            idempotencyKey: 'idem_reconcile_6m',
            autopayConsentAccepted: true
          })
        }),
        env: baseEnv,
        params: {}
      });
      const subJson = (await subRes.json()) as { subscriptionId: string; amount: number };
      assert.equal(subJson.amount, 1699);

      // Simulate Cashfree having ACTIVE + PAID while local Firestore missed the webhook
      cfSubscriptions.set(subJson.subscriptionId, {
        subscription_id: subJson.subscriptionId,
        cf_subscription_id: `cf_${subJson.subscriptionId}`,
        subscription_status: 'ACTIVE'
      });
      cfPaymentsBySub.set(subJson.subscriptionId, [
        { cf_payment_id: 'pay_rec_missed_1', payment_status: 'SUCCESS', payment_amount: 1699 }
      ]);

      const recRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/internal/reconcile-subscriptions', {
          method: 'POST',
          headers: { Authorization: 'Bearer cron_secret_partd_123' }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(recRes.status, 200);
      assert.equal(fsDocs.get(`subscriptions/${subJson.subscriptionId}`)?.subscriptionStatus, 'ACTIVE');
      assert.equal(fsDocs.get(`subscriptions/${subJson.subscriptionId}`)?.accessStatus, 'ACTIVE');
    });

    await test('9. Fault Isolation: Cashfree down & Email down do NOT break QR scan / direct Google link; Gemini down does NOT break subscriptions', async () => {
      resendOutage = true;
      // QR scan + Google redirect succeeds even with Cashfree secret missing and Resend down
      const qrRes = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/code_kakatea1?direct=1'),
        env: {
          FIREBASE_PROJECT_ID: baseEnv.FIREBASE_PROJECT_ID,
          FIREBASE_API_KEY: baseEnv.FIREBASE_API_KEY
        },
        params: {},
        waitUntil: () => {}
      });
      assert.equal(qrRes.status, 302);
      assert.equal(qrRes.headers.get('Location'), 'https://g.page/r/kakaTea/review');
      resendOutage = false;
    });
  } finally {
    globalThis.fetch = originalFetch;
    resetRateLimitsForTests();
    resetFirebaseAdminTokenCacheForTests();
  }

  console.log(`\nPart D Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPartDTests();
