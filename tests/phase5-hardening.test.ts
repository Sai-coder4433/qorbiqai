import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

async function runPhase5Tests() {
  console.log('=== PHASE 5 SECURITY HARDENING, RATE LIMITS, INDEXES & CI TESTS ===\n');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed++;
    } catch (err: unknown) {
      console.error(`  FAIL: ${name}`);
      console.error('    ->', err instanceof Error ? err.message : String(err));
      failed++;
    }
  }

  await test('firestore.indexes.json is valid JSON containing required Qorbiq composite indexes', () => {
    const raw = fs.readFileSync(path.join(ROOT, 'firestore.indexes.json'), 'utf8');
    const parsed = JSON.parse(raw) as { indexes: Array<{ collectionGroup: string }> };
    const groups = new Set(parsed.indexes.map((i) => i.collectionGroup));
    for (const needed of ['businesses', 'qr_codes', 'qr_scan_events', 'invoices', 'subscriptions', 'minhash_buckets', 'reviewEvents', 'audit_logs']) {
      assert.equal(groups.has(needed), true, `Missing Firestore index for ${needed}`);
    }
  });

  await test('public/_headers defines CSP, HSTS, X-Frame-Options, X-Content-Type-Options', () => {
    const headersFile = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8');
    assert.equal(headersFile.includes('Content-Security-Policy:'), true);
    assert.equal(headersFile.includes('Strict-Transport-Security:'), true);
    assert.equal(headersFile.includes('X-Frame-Options: DENY'), true);
    assert.equal(headersFile.includes('X-Content-Type-Options: nosniff'), true);
  });

  await test('.github/workflows/ci.yml and docs/RESTORE_RUNBOOK.md exist and include required checks', () => {
    const ci = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
    assert.equal(ci.includes('npm run lint'), true);
    assert.equal(ci.includes('npm run build'), true);
    assert.equal(ci.includes('test:phase3'), true);
    assert.equal(ci.includes('test:phase5'), true);

    const runbook = fs.readFileSync(path.join(ROOT, 'docs/RESTORE_RUNBOOK.md'), 'utf8');
    assert.equal(runbook.includes('--enable-pitr'), true);
    assert.equal(runbook.includes('firestore import'), true);
  });

  // Runtime edge tests
  const { resetRateLimitsForTests } = await import('../functions/api/_lib/rate-limit.ts');
  const { resetFirebaseAdminTokenCacheForTests } = await import('../functions/api/_lib/firebase-admin.ts');
  const { onRequest } = await import('../functions/api/[[catchall]].ts');
  const { onRequest: qrOnRequest } = await import('../functions/r/[[catchall]].ts');

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const testJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'phase5_kid_1', use: 'sig', alg: 'RS256' };

  const b64Url = (buf: Buffer | string) =>
    Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const signJwt = (sub: string, email: string, extraClaims: Record<string, unknown> = {}) => {
    const now = Math.floor(Date.now() / 1000);
    const h = b64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'phase5_kid_1' }));
    const p = b64Url(
      JSON.stringify({
        iss: 'https://securetoken.google.com/localos-ai-prod-saas',
        aud: 'localos-ai-prod-saas',
        sub,
        email,
        iat: now - 10,
        exp: now + 3600,
        email_verified: true,
        ...extraClaims
      })
    );
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey);
    return `${h}.${p}.${b64Url(sig)}`;
  };

  const fsDocs = new Map<string, Record<string, unknown>>([
    [
      'businesses/shop_blk_1',
      {
        id: 'shop_blk_1',
        shopId: 'shop_blk_1',
        ownerUid: 'owner_blk_uid',
        ownerId: 'owner_blk_uid',
        businessName: 'Blk Test Shop',
        validUntil: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString()
      }
    ],
    [
      'payment_intents/order_wh_1',
      {
        orderId: 'order_wh_1',
        ownerUid: 'owner_blk_uid',
        shopId: 'shop_blk_1',
        planId: 'qorbiq_6_months',
        amount: 1800,
        status: 'PENDING'
      }
    ],
    [
      'public_qr_configs/code_evil',
      {
        businessId: 'shop_evil',
        businessName: 'Phishing Shop',
        googleReviewUrl: 'https://evil-phishing.example/redirect',
        status: 'ACTIVE'
      }
    ],
    [
      'public_qr_configs/code_good_g',
      {
        businessId: 'shop_blk_1',
        businessName: 'Blk Test Shop',
        googleReviewUrl: 'https://g.page/r/testGood/review',
        status: 'ACTIVE'
      }
    ]
  ]);

  const telemetryHolder: { payload: Record<string, unknown> | null } = { payload: null };

  const toFsFields = (obj: Record<string, unknown>) => {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') fields[k] = { stringValue: v };
      else if (typeof v === 'number') fields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
    }
    return fields;
  };
  const fromFsFields = (fields: Record<string, any>) => {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields || {})) {
      if (!val || typeof val !== 'object') continue;
      if ('stringValue' in val) out[k] = val.stringValue;
      else if ('integerValue' in val) out[k] = parseInt(String(val.integerValue), 10);
      else if ('doubleValue' in val) out[k] = Number(val.doubleValue);
      else if ('booleanValue' in val) out[k] = val.booleanValue;
    }
    return out;
  };

  const cashfreeOrderAmounts = new Map<string, number>();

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
      return new Response(JSON.stringify({ access_token: 'mock_sa_token', expires_in: 3600 }), { status: 200 });
    }
    if (urlStr === 'https://sandbox.cashfree.com/pg/orders' && init?.method === 'POST') {
      const reqBody = JSON.parse(String(init.body || '{}')) as { order_id?: string; order_amount?: number };
      const oid = String(reqBody.order_id || 'order_cf_mock');
      const amt = Number(reqBody.order_amount || 1800);
      cashfreeOrderAmounts.set(oid, amt);
      return new Response(
        JSON.stringify({
          order_id: oid,
          payment_session_id: `sess_${oid}`,
          order_amount: amt,
          order_currency: 'INR'
        }),
        { status: 200 }
      );
    }
    if (urlStr.startsWith('https://sandbox.cashfree.com/pg/orders/')) {
      const oid = decodeURIComponent(urlStr.split('/').pop() || '');
      return new Response(
        JSON.stringify({
          order_id: oid,
          order_status: 'PAID',
          order_amount: cashfreeOrderAmounts.get(oid) ?? 1800,
          order_currency: 'INR'
        }),
        { status: 200 }
      );
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      if (urlStr.includes('/documents/qr_scan_events') && init?.method === 'POST') {
        telemetryHolder.payload = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
        return new Response(JSON.stringify({ name: 'ev_1' }), { status: 200 });
      }
      if (urlStr.includes(':commit')) {
        const auth = init?.headers && (init.headers as Record<string, string>).Authorization;
        assert.equal(auth, 'Bearer mock_sa_token', 'Billing commit must use Service Account token');
        const writes = (JSON.parse(String(init?.body || '{}')).writes || []) as Array<any>;
        for (const w of writes) {
          const relPath = String(w.update?.name || '').split('/documents/')[1];
          if (w.currentDocument?.exists === false && fsDocs.has(relPath)) {
            return new Response(JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS' } }), { status: 409 });
          }
        }
        for (const w of writes) {
          const relPath = String(w.update?.name || '').split('/documents/')[1];
          fsDocs.set(relPath, fromFsFields(w.update?.fields || {}));
        }
        return new Response(JSON.stringify({ commitTime: new Date().toISOString() }), { status: 200 });
      }
      if (urlStr.includes(':runQuery')) {
        return new Response(JSON.stringify([{ readTime: new Date().toISOString() }]), { status: 200 });
      }
      const docMatch = urlStr.match(/\/documents\/([^?]+)/);
      if (docMatch && init?.method === 'POST') {
        const colPath = decodeURIComponent(docMatch[1]);
        const reqUrl = new URL(urlStr);
        const docId = reqUrl.searchParams.get('documentId') || `doc_${Date.now()}`;
        const body = JSON.parse(String(init.body || '{}')) as { fields?: Record<string, any> };
        const relPath = `${colPath}/${docId}`;
        fsDocs.set(relPath, fromFsFields(body.fields || {}));
        return new Response(
          JSON.stringify({
            name: `projects/localos-ai-prod-saas/databases/(default)/documents/${relPath}`,
            fields: body.fields || {}
          }),
          { status: 200 }
        );
      }
      if (docMatch && init?.method === 'PATCH') {
        const relPath = decodeURIComponent(docMatch[1]);
        const body = JSON.parse(String(init.body || '{}')) as { fields?: Record<string, any> };
        const prev = fsDocs.get(relPath) || {};
        fsDocs.set(relPath, { ...prev, ...fromFsFields(body.fields || {}) });
        return new Response(
          JSON.stringify({
            name: `projects/localos-ai-prod-saas/databases/(default)/documents/${relPath}`,
            fields: body.fields || {}
          }),
          { status: 200 }
        );
      }
      if (docMatch && (!init?.method || init.method === 'GET')) {
        const relPath = decodeURIComponent(docMatch[1]);
        const found = fsDocs.get(relPath);
        if (!found) return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
        return new Response(
          JSON.stringify({
            name: `projects/localos-ai-prod-saas/databases/(default)/documents/${relPath}`,
            fields: toFsFields(found)
          }),
          { status: 200 }
        );
      }
    }
    if (urlStr.includes('generativelanguage.googleapis.com')) {
      return new Response(JSON.stringify({ error: 'Mocked unavailable' }), { status: 503 });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const baseEnv = {
    FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
    FIREBASE_API_KEY: 'test_firebase_key',
    FIREBASE_CLIENT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: testPem,
    GEMINI_API_KEY: 'test_gemini_key',
    CASHFREE_APP_ID: 'cf_test_id',
    CASHFREE_SECRET_KEY: 'cf_test_secret_hmac',
    CASHFREE_ENV: 'sandbox'
  };

  try {
    await test('CORS allowlist accepts qorbiqai.com and blocks untrusted third-party Origin reflection', async () => {
      const okRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/health', {
          headers: { Origin: 'https://www.qorbiqai.com' }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(okRes.headers.get('Access-Control-Allow-Origin'), 'https://www.qorbiqai.com');
      assert.equal(okRes.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.equal(okRes.headers.get('X-Frame-Options'), 'DENY');
      assert.ok(okRes.headers.get('Strict-Transport-Security')?.includes('max-age=31536000'));

      const evilRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/health', {
          headers: { Origin: 'https://evil-phishing.example' }
        }),
        env: baseEnv,
        params: {}
      });
      assert.notEqual(evilRes.headers.get('Access-Control-Allow-Origin'), '*');
      assert.notEqual(evilRes.headers.get('Access-Control-Allow-Origin'), 'https://evil-phishing.example');
      assert.equal(evilRes.headers.get('Access-Control-Allow-Origin'), 'https://qorbiqai.com');
    });

    await test('Payload size limit (> 64 KB) rejects oversized JSON bodies with 413', async () => {
      const huge = 'x'.repeat(70_000);
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/public/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Test', email: 'test@example.com', message: huge })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 413);
    });

    await test('Rate limiter enforces IP limit on /api/public/contact (429 + Retry-After)', async () => {
      resetRateLimitsForTests();
      let lastStatus = 200;
      let retryHeader: string | null = null;
      for (let i = 0; i < 11; i++) {
        const res = await onRequest({
          request: new Request('https://qorbiqai.com/api/public/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '203.0.113.42' },
            body: JSON.stringify({ name: 'Test', email: 'test@example.com', message: 'Valid inquiry' })
          }),
          env: baseEnv,
          params: {}
        });
        lastStatus = res.status;
        retryHeader = res.headers.get('Retry-After');
      }
      assert.equal(lastStatus, 429);
      assert.ok(retryHeader && Number(retryHeader) > 0);
    });

    await test('Daily per-shop AI cap blocks runaway spend with 429 DAILY_SHOP_AI_CAP_REACHED', async () => {
      resetRateLimitsForTests();
      const callAi = () =>
        onRequest({
          request: new Request('https://qorbiqai.com/api/ai/review-draft', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.7' },
            body: JSON.stringify({
              businessName: 'Cap Test Shop',
              businessId: 'shop_cap_1',
              customerText: 'Quick service at counter.'
            })
          }),
          env: { ...baseEnv, DAILY_SHOP_AI_CAP: '2' },
          params: {}
        });

      const r1 = await callAi();
      const r2 = await callAi();
      const r3 = await callAi();
      assert.notEqual(r1.status, 429);
      assert.notEqual(r2.status, 429);
      assert.equal(r3.status, 429);
      const j3 = (await r3.json()) as Record<string, unknown>;
      assert.equal(j3.error, 'DAILY_SHOP_AI_CAP_REACHED');
    });

    await test('Turnstile check fails closed (403) when secret is configured and token is absent', async () => {
      resetRateLimitsForTests();
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/ai/review-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessName: 'Turnstile Shop',
            businessId: 'shop_ts_1',
            customerText: 'Friendly staff and neat showroom.'
          })
        }),
        env: { ...baseEnv, TURNSTILE_SECRET_KEY: 'secret_turnstile_key' },
        params: {}
      });
      assert.equal(res.status, 403);
      const j = (await res.json()) as Record<string, unknown>;
      assert.equal(j.error, 'TURNSTILE_FAILED');
    });

    await test('BLK-01: verify-payment fails closed without Service Account, otherwise atomically commits payments/sub/invoice & extends renewal', async () => {
      const ownerToken = signJwt('owner_blk_uid', 'owner@qorbiq.test');
      const otherToken = signJwt('attacker_uid', 'attacker@qorbiq.test');

      // 1. Missing Service Account fails closed (503)
      const failRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ order_id: 'order_pay_1', businessId: 'shop_blk_1' })
        }),
        env: { ...baseEnv, FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: '' },
        params: {}
      });
      assert.equal(failRes.status, 503);

      // 2. Atomic activation persists payment, subscription, sequential invoice, and extends 10-day existing expiry -> ~190 days
      const okRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ order_id: 'order_pay_1', businessId: 'shop_blk_1' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as Record<string, unknown>;
      assert.equal(okJson.alreadyProcessed, false);
      assert.ok(String(okJson.invoiceNumber).startsWith('QOR-'), `Expected QOR-YYYY-XXXX invoice, got ${okJson.invoiceNumber}`);
      const remainingDays = (Date.parse(String(okJson.validUntil)) - Date.now()) / (24 * 60 * 60 * 1000);
      assert.ok(remainingDays > 188, `Expected renewal to add 180d onto existing 10d (~190d), got ${remainingDays.toFixed(1)}d`);

      assert.equal(fsDocs.get('payments/order_pay_1')?.status, 'PAID');
      assert.equal(fsDocs.get('subscriptions/sub_order_pay_1')?.status, 'ACTIVE');
      assert.equal(fsDocs.get('invoices/inv_order_pay_1')?.invoiceNumber, okJson.invoiceNumber);

      // 3. Replaying verify-payment is idempotent (no duplicate invoice, same expiry)
      const replayRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ order_id: 'order_pay_1', businessId: 'shop_blk_1' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(replayRes.status, 200);
      const replayJson = (await replayRes.json()) as Record<string, unknown>;
      assert.equal(replayJson.alreadyProcessed, true);
      assert.equal(replayJson.invoiceNumber, okJson.invoiceNumber);

      // 4. Another owner trying to verify someone else's order gets 403
      const hijackRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherToken}` },
          body: JSON.stringify({ order_id: 'order_pay_1', businessId: 'shop_blk_1' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(hijackRes.status, 403);
    });

    await test('BLK-01 Webhook: Valid HMAC Cashfree webhook atomically activates payment_intents order & sequential invoice QOR-YYYY-0002', async () => {
      const ts = String(Date.now());
      const rawBody = JSON.stringify({
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: {
            order_id: 'order_wh_1',
            order_status: 'PAID',
            order_amount: 1800,
            order_currency: 'INR'
          },
          payment: {
            cf_payment_id: 'cf_pay_wh_999',
            payment_status: 'SUCCESS'
          }
        }
      });
      const sig = crypto.createHmac('sha256', 'cf_test_secret_hmac').update(`${ts}${rawBody}`).digest('base64');

      const whRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/webhooks/cashfree', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-webhook-timestamp': ts,
            'x-webhook-signature': sig
          },
          body: rawBody
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(whRes.status, 200);
      const whJson = (await whRes.json()) as Record<string, unknown>;
      assert.equal(whJson.activated, true);
      assert.ok(String(whJson.invoiceNumber).endsWith('0002'), `Expected sequential 0002 invoice, got ${whJson.invoiceNumber}`);
      assert.equal(fsDocs.get('invoices/inv_order_wh_1')?.paymentId, 'cf_pay_wh_999');
    });

    await test('BLK-02: /r/:code blocks non-Google open redirects and hashes visitor IP (never logs raw IP)', async () => {
      const evilRes = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/code_evil?direct=1'),
        env: baseEnv,
        params: {},
        waitUntil: () => {}
      });
      assert.equal(evilRes.status, 400);
      assert.equal(evilRes.headers.get('Location'), null, 'Non-Google destination must NEVER emit 302 Location');

      telemetryHolder.payload = null;
      const pendingPromises: Promise<unknown>[] = [];
      const goodRes = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/code_good_g?direct=1', {
          headers: { 'cf-connecting-ip': '203.0.113.88' }
        }),
        env: baseEnv,
        params: {},
        waitUntil: (p) => {
          pendingPromises.push(p);
        }
      });
      assert.equal(goodRes.status, 302);
      assert.equal(goodRes.headers.get('Location'), 'https://g.page/r/testGood/review');
      await Promise.all(pendingPromises);
      const captured = telemetryHolder.payload as { fields?: Record<string, { stringValue?: string }> } | null;
      const fields = captured?.fields || {};
      assert.equal(fields.ip, undefined, 'Raw ip field must NEVER be logged in qr_scan_events');
      assert.ok(fields.ipHash?.stringValue && fields.ipHash.stringValue.length === 16, 'Expected 16-hex SHA-256 ipHash');
      assert.notEqual(fields.ipHash?.stringValue, '203.0.113.88');
    });

    await test('Dynamic Plans & Pricing: Super Admin update bumps version and flows through /api/plans, Cashfree intent, and verify-payment', async () => {
      const adminToken = signJwt('admin_plans_uid', 'chakankarsai@gmail.com', { role: 'SUPER_ADMIN', admin: true });
      const ownerToken = signJwt('owner_blk_uid', 'owner@qorbiq.test');

      // 1. Super Admin updates Half-Yearly price to ₹1 and Yearly price to ₹2999
      const putRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/plans', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            name: 'Qorbiq AI',
            monthlyPrice: 1,
            yearlyPrice: 2999,
            currency: 'INR',
            paymentGateway: 'cashfree',
            planStatus: 'ACTIVE'
          })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(putRes.status, 200);
      const putJson = (await putRes.json()) as { success?: boolean; newVersionCreated?: boolean; plan?: Record<string, unknown> };
      assert.equal(putJson.success, true);
      assert.equal(putJson.newVersionCreated, true);
      assert.equal(putJson.plan?.monthlyPrice, 1);
      assert.equal(putJson.plan?.currentVersion, 2);

      // 2. Public /api/plans returns the updated ₹1 price
      const plansRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/plans'),
        env: baseEnv,
        params: {}
      });
      assert.equal(plansRes.status, 200);
      const plansJson = (await plansRes.json()) as { plans?: Array<{ id: string; price: number }> };
      const halfYear = plansJson.plans?.find((p) => p.id === 'qorbiq_6_months');
      assert.equal(halfYear?.price, 1);

      // 3. Checkout intent uses ₹1 and locks payment_intents
      const intentRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ planId: 'qorbiq_6_months', shopId: 'shop_blk_1' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(intentRes.status, 200);
      const intentJson = (await intentRes.json()) as { orderId: string; amount: number };
      assert.equal(intentJson.amount, 1);

      // 4. Even if Super Admin reverts pricing to ₹1800 mid-checkout, verify-payment honors locked ₹1 order
      await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/plans', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ monthlyPrice: 1800, yearlyPrice: 2999 })
        }),
        env: baseEnv,
        params: {}
      });

      const verifyRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/subscriptions/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
          body: JSON.stringify({ order_id: intentJson.orderId, businessId: 'shop_blk_1' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(verifyRes.status, 200);
      const verifyJson = (await verifyRes.json()) as { verified?: boolean; status?: string };
      assert.equal(verifyJson.verified, true);
      assert.equal(verifyJson.status, 'PAID');
    });
  } finally {
    globalThis.fetch = originalFetch;
    resetRateLimitsForTests();
    resetFirebaseAdminTokenCacheForTests();
  }

  console.log(`\nPhase 5 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase5Tests();
