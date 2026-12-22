import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// Helper to mint real RS256 signed JWTs using Node crypto so we test the REAL WebCrypto verifier!
function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function runPhase2Tests() {
  console.log('=== PHASE 2 MODULAR MONOLITH, RBAC, SCHEMA & FAULT ISOLATION TESTS ===\n');
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  FAIL: ${name}\n    -> ${err.message}`);
      failed++;
    }
  }

  // Generate ephemeral RS256 test keypair
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048
  });
  const jwk = publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
  const kid = 'phase2_test_kid_1';
  const testJwk = { ...jwk, kid, alg: 'RS256', use: 'sig' };

  function signTestJwt(claims: Record<string, unknown>): string {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
    const payload = base64UrlEncode(
      JSON.stringify({
        iss: 'https://securetoken.google.com/localos-ai-prod-saas',
        aud: 'localos-ai-prod-saas',
        iat: now - 10,
        exp: now + 3600,
        email_verified: true,
        ...claims
      })
    );
    const signingInput = `${header}.${payload}`;
    const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput), privateKey);
    return `${signingInput}.${base64UrlEncode(sig)}`;
  }

  const ownerAToken = signTestJwt({ sub: 'owner_a_uid', email: 'ownera@test.com' });
  const ownerBToken = signTestJwt({ sub: 'owner_b_uid', email: 'ownerb@test.com' });
  const superAdminToken = signTestJwt({ sub: 'admin_uid', email: 'admin@qorbiq.test', role: 'SUPER_ADMIN', admin: true });

  // Verify modular structure first
  await test('Catchall entry is modular (< 250 lines) and modules exist under functions/api/_modules/', () => {
    const catchallLines = fs.readFileSync(path.join(ROOT, 'functions/api/[[catchall]].ts'), 'utf8').split('\n').length;
    assert.ok(catchallLines < 250, `[[catchall]].ts is too big (${catchallLines} lines)`);
    for (const mod of ['auth', 'shops', 'qr', 'reviews', 'billing', 'analytics', 'crm', 'admin']) {
      assert.ok(
        fs.existsSync(path.join(ROOT, `functions/api/_modules/${mod}/index.ts`)),
        `Missing module: functions/api/_modules/${mod}/index.ts`
      );
    }
  });

  // Mock fetch for Google JWKs + Firestore REST repository (isolated in-test, no network calls)
  const originalFetch = globalThis.fetch;
  let forceAnalyticsDown = false;
  let forceCrmDown = false;
  let forceAiDown = false;

  const mockShops = new Map<string, Record<string, any>>([
    [
      'shop_owned_by_b',
      {
        id: 'shop_owned_by_b',
        shopId: 'shop_owned_by_b',
        ownerUid: 'owner_b_uid',
        ownerId: 'owner_b_uid',
        businessName: 'Owner B Store',
        category: 'retail_store',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        googleReviewUrl: 'https://g.page/r/testB/review'
      }
    ],
    [
      'shop_owned_by_a',
      {
        id: 'shop_owned_by_a',
        shopId: 'shop_owned_by_a',
        ownerUid: 'owner_a_uid',
        ownerId: 'owner_a_uid',
        businessName: 'Owner A Cafe',
        category: 'cafe_bistro',
        city: 'Pune',
        state: 'Maharashtra',
        country: 'India',
        googleReviewUrl: 'https://g.page/r/testA/review'
      }
    ]
  ]);

  const mockPublicQrs = new Map<string, Record<string, unknown>>([
    [
      'code_test_a',
      {
        businessId: 'shop_owned_by_a',
        businessName: 'Owner A Cafe',
        googleReviewUrl: 'https://g.page/r/testA/review',
        category: 'cafe_bistro',
        status: 'ACTIVE'
      }
    ]
  ]);

  const toFsFields = (obj: Record<string, any>) => {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') fields[k] = { stringValue: v };
      else if (typeof v === 'number') fields[k] = { integerValue: String(v) };
      else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
    }
    return { name: `projects/localos-ai-prod-saas/databases/(default)/documents/businesses/${obj.id}`, fields };
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (urlStr.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
      return new Response(JSON.stringify({ keys: [testJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' }
      });
    }

    if (urlStr.includes('generativelanguage.googleapis.com') && forceAiDown) {
      throw new Error('Simulated Gemini outage');
    }

    if (urlStr.includes('firestore.googleapis.com')) {
      if (forceAnalyticsDown && (urlStr.includes('qr_scan_events') || urlStr.includes('reviewEvents'))) {
        return new Response(JSON.stringify({ error: 'Simulated analytics outage' }), { status: 503 });
      }
      if (forceCrmDown && urlStr.includes('crm_leads')) {
        return new Response(JSON.stringify({ error: 'Simulated CRM outage' }), { status: 503 });
      }

      if (urlStr.includes('/documents/owners/owner_a_uid') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            name: 'projects/localos-ai-prod-saas/databases/(default)/documents/owners/owner_a_uid',
            fields: {
              uid: { stringValue: 'owner_a_uid' },
              fullName: { stringValue: 'Owner A' },
              email: { stringValue: 'ownerA@qorbiqai.com' },
              accountStatus: { stringValue: 'ACTIVE' }
            }
          }),
          { status: 200 }
        );
      }

      if (urlStr.includes('/documents/qr_codes/code_test_a') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            name: 'projects/localos-ai-prod-saas/databases/(default)/documents/qr_codes/code_test_a',
            fields: {
              id: { stringValue: 'code_test_a' },
              ownerUid: { stringValue: 'owner_a_uid' },
              businessId: { stringValue: 'shop_owned_by_a' },
              uniqueCode: { stringValue: 'code_test_a' },
              status: { stringValue: 'ACTIVE' }
            }
          }),
          { status: 200 }
        );
      }

      if (urlStr.includes('/documents/payments/pay_1') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            name: 'projects/localos-ai-prod-saas/databases/(default)/documents/payments/pay_1',
            fields: {
              id: { stringValue: 'pay_1' },
              status: { stringValue: 'PAID' },
              amount: { integerValue: '1800' },
              invoiceId: { stringValue: 'inv_1' }
            }
          }),
          { status: 200 }
        );
      }

      if (urlStr.includes('/documents/invoices/inv_1') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            name: 'projects/localos-ai-prod-saas/databases/(default)/documents/invoices/inv_1',
            fields: {
              id: { stringValue: 'inv_1' },
              invoiceNumber: { stringValue: 'QOR-2026-001' },
              status: { stringValue: 'PAID' },
              amount: { integerValue: '1800' }
            }
          }),
          { status: 200 }
        );
      }

      if (urlStr.includes('/documents/crm_leads/lead_1') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            name: 'projects/localos-ai-prod-saas/databases/(default)/documents/crm_leads/lead_1',
            fields: {
              id: { stringValue: 'lead_1' },
              name: { stringValue: 'Test Lead' },
              email: { stringValue: 'lead@qorbiqai.com' },
              status: { stringValue: 'NEW' }
            }
          }),
          { status: 200 }
        );
      }

      if (init?.method === 'DELETE') {
        return new Response(JSON.stringify({}), { status: 200 });
      }

      const pubGetMatch = urlStr.match(/\/documents\/public_qr_configs\/([^/?]+)/);
      if (pubGetMatch && (!init?.method || init.method === 'GET')) {
        const id = decodeURIComponent(pubGetMatch[1]);
        const found = mockPublicQrs.get(id);
        if (!found) return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
        return new Response(
          JSON.stringify({
            name: `projects/localos-ai-prod-saas/databases/(default)/documents/public_qr_configs/${id}`,
            fields: toFsFields(found).fields
          }),
          { status: 200 }
        );
      }

      if (init?.method === 'POST' && urlStr.includes('/documents/public_qr_configs?')) {
        const u = new URL(urlStr);
        const docId = u.searchParams.get('documentId') || '';
        const bodyJson = init.body ? (JSON.parse(String(init.body)) as { fields?: Record<string, { stringValue?: string }> }) : {};
        const fields = bodyJson.fields || {};
        if (docId) {
          mockPublicQrs.set(docId, {
            uniqueCode: fields.uniqueCode?.stringValue || docId,
            businessId: fields.businessId?.stringValue || '',
            businessName: fields.businessName?.stringValue || '',
            googleReviewUrl: fields.googleReviewUrl?.stringValue || '',
            category: fields.category?.stringValue || 'Retail',
            status: fields.status?.stringValue || 'ACTIVE'
          });
        }
        return new Response(JSON.stringify({ name: 'doc_ok', fields: {} }), { status: 200 });
      }

      const bizGetMatch = urlStr.match(/\/documents\/businesses\/([^/?]+)/);
      if (bizGetMatch && (!init?.method || init.method === 'GET')) {
        const id = decodeURIComponent(bizGetMatch[1]);
        const found = mockShops.get(id);
        if (!found) return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
        return new Response(JSON.stringify(toFsFields(found)), { status: 200 });
      }

      if (urlStr.includes(':runQuery')) {
        const bodyObj = init?.body ? JSON.parse(String(init.body)) : {};
        const col = bodyObj?.structuredQuery?.from?.[0]?.collectionId;
        if (col === 'businesses') {
          const val = bodyObj?.structuredQuery?.where?.fieldFilter?.value?.stringValue;
          const rows = Array.from(mockShops.values())
            .filter(s => !val || s.ownerUid === val)
            .map(s => ({ document: toFsFields(s) }));
          return new Response(JSON.stringify(rows.length > 0 ? rows : [{ readTime: new Date().toISOString() }]), { status: 200 });
        }
        return new Response(JSON.stringify([{ readTime: new Date().toISOString() }]), { status: 200 });
      }

      if (init?.method === 'POST' || init?.method === 'PATCH') {
        return new Response(JSON.stringify({ name: 'doc_ok', fields: {} }), { status: 200 });
      }

      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    }

    if (urlStr.includes('generativelanguage.googleapis.com') && urlStr.includes(':generateContent')) {
      const reqBody = init?.body ? JSON.parse(String(init.body)) : {};
      const promptText = String(reqBody?.contents?.[0]?.parts?.[0]?.text || '');
      const hasJewelleryDesc = promptText.includes('BIS 916 hallmark') || promptText.includes('bridal gold jewellery');
      const topicsPayload = hasJewelleryDesc
        ? [
            { title: 'Gold Purity & BIS Hallmark', description: 'Customer confidence in 916 hallmarked gold jewellery quality' },
            { title: 'Bridal & Festive Designs', description: 'Variety and artistry in wedding necklaces and traditional sets' },
            { title: 'Making Charges Transparency', description: 'Clear explanation of weight, wastage, and final billing' },
            { title: 'Staff Consultation & Patience', description: 'Helpful guidance while comparing traditional and modern ornaments' },
            { title: 'Custom Jewellery Craftsmanship', description: 'Finishing quality and timely delivery on custom orders' }
          ]
        : [
            { title: 'Specialty Brew Quality', description: 'Freshness and aroma of handcrafted beverages' },
            { title: 'Welcoming Cafe Seating', description: 'Clean tables and comfortable hangout ambiance' },
            { title: 'Friendly Barista Service', description: 'Warm greeting and quick recommendations at the counter' },
            { title: 'Fresh Snack Pairings', description: 'Tasty quick bites and consistent portion value' },
            { title: 'Smooth Counter Checkout', description: 'Accurate billing and prompt takeaway service' }
          ];
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ topics: topicsPayload }) }] } }]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { onRequest } = await import('../functions/api/[[catchall]].ts');
    const { onRequest: qrOnRequest } = await import('../functions/r/[[catchall]].ts');

    const callApi = async (urlPath: string, init: RequestInit = {}, extraEnv: Record<string, string> = {}) => {
      return onRequest({
        request: new Request(`https://staging.qorbiqai.com${urlPath}`, init),
        env: {
          FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
          FIREBASE_API_KEY: 'test_firebase_key',
          CASHFREE_APP_ID: 'test_app_id',
          CASHFREE_SECRET_KEY: 'test_secret_key',
          CASHFREE_ENV: 'sandbox',
          ...extraEnv
        },
        params: {}
      });
    };

    // 1. Every Release 1 route MUST NOT return 404
    const release1Endpoints: Array<{ method: string; path: string; token?: string; body?: unknown }> = [
      { method: 'GET', path: '/api/health' },
      { method: 'GET', path: '/api/plans' },
      { method: 'GET', path: '/api/config/cashfree' },
      { method: 'GET', path: '/api/public/compliance-settings' },
      { method: 'POST', path: '/api/public/contact', body: { name: 'Test', email: 'test@example.com', message: 'Hello Qorbiq' } },
      { method: 'GET', path: '/api/auth/me', token: ownerAToken },
      { method: 'GET', path: '/api/businesses', token: ownerAToken },
      { method: 'GET', path: '/api/businesses/shop_owned_by_a', token: ownerAToken },
      { method: 'POST', path: '/api/businesses/shop_owned_by_a/activate', token: ownerAToken },
      { method: 'GET', path: '/api/businesses/shop_owned_by_a/topics', token: ownerAToken },
      { method: 'POST', path: '/api/businesses/shop_owned_by_a/generate-topics', token: ownerAToken },
      { method: 'POST', path: '/api/businesses/shop_owned_by_a/complete-onboarding', token: ownerAToken },
      { method: 'POST', path: '/api/ai/analyze-business', token: ownerAToken, body: { businessName: 'Owner A Cafe', category: 'cafe_bistro', description: 'Fresh coffee and snacks in Pune' } },
      { method: 'POST', path: '/api/business/test-google-url', token: ownerAToken, body: { googleReviewUrl: 'https://g.page/r/testA/review' } },
      { method: 'GET', path: '/api/qr-codes?businessId=shop_owned_by_a', token: ownerAToken },
      { method: 'GET', path: '/api/nfc-card?businessId=shop_owned_by_a', token: ownerAToken },
      { method: 'GET', path: '/api/analytics?businessId=shop_owned_by_a', token: ownerAToken },
      { method: 'GET', path: '/api/subscription', token: ownerAToken },
      { method: 'GET', path: '/api/subscriptions', token: ownerAToken },
      { method: 'GET', path: '/api/invoices', token: ownerAToken },
      { method: 'GET', path: '/api/ai/review-history?businessId=shop_owned_by_a', token: ownerAToken },
      { method: 'GET', path: '/api/plans/reviewflow_unlimited' },
      { method: 'POST', path: '/api/ai/detect-category', token: ownerAToken, body: { description: 'Popular vegetarian restaurant and cafe in Pune' } },
      { method: 'POST', path: '/api/ai/suggest-custom-fields', token: ownerAToken, body: { businessName: 'Owner A Cafe', category: 'restaurant', description: 'Fresh coffee' } },
      { method: 'POST', path: '/api/business/test-google-url', token: ownerAToken, body: { url: 'https://g.page/r/testA/review' } },
      { method: 'DELETE', path: '/api/qr-codes/code_test_a', token: ownerAToken },
      { method: 'GET', path: '/api/admin/overview', token: superAdminToken },
      { method: 'GET', path: '/api/admin/clients', token: superAdminToken },
      { method: 'GET', path: '/api/admin/clients/owner_a_uid', token: superAdminToken },
      { method: 'POST', path: '/api/admin/clients/owner_a_uid/limits', token: superAdminToken, body: { maxAiMonthly: 1000, maxQrCodes: 5 } },
      { method: 'POST', path: '/api/admin/clients/owner_a_uid/reactivate', token: superAdminToken, body: { reason: 'Verified owner' } },
      { method: 'GET', path: '/api/admin/businesses', token: superAdminToken },
      { method: 'POST', path: '/api/admin/businesses/shop_owned_by_a/reactivate', token: superAdminToken, body: { reason: 'Verified shop' } },
      { method: 'GET', path: '/api/admin/subscriptions', token: superAdminToken },
      { method: 'GET', path: '/api/admin/payments', token: superAdminToken },
      { method: 'POST', path: '/api/admin/payments/pay_1/refund', token: superAdminToken, body: { reason: 'Duplicate charge' } },
      { method: 'GET', path: '/api/admin/invoices', token: superAdminToken },
      { method: 'GET', path: '/api/admin/invoices/inv_1', token: superAdminToken },
      { method: 'POST', path: '/api/admin/invoices/inv_1/status', token: superAdminToken, body: { status: 'PAID', reason: 'Confirmed' } },
      { method: 'GET', path: '/api/admin/plans', token: superAdminToken },
      { method: 'PUT', path: '/api/admin/plans', token: superAdminToken, body: { name: 'Qorbiq AI', monthlyPrice: 1800, yearlyPrice: 2999 } },
      { method: 'GET', path: '/api/admin/dynamic-qr', token: superAdminToken },
      { method: 'POST', path: '/api/admin/dynamic-qr', token: superAdminToken, body: { businessId: 'shop_owned_by_a', description: 'Billing Desk' } },
      { method: 'GET', path: '/api/admin/dynamic-qr/code_test_a/analytics', token: superAdminToken },
      { method: 'DELETE', path: '/api/admin/dynamic-qr/code_test_a', token: superAdminToken },
      { method: 'GET', path: '/api/admin/ai/observability', token: superAdminToken },
      { method: 'POST', path: '/api/admin/test-gemini', token: superAdminToken, body: {} },
      { method: 'GET', path: '/api/admin/audit-logs', token: superAdminToken },
      { method: 'GET', path: '/api/admin/system', token: superAdminToken },
      { method: 'PATCH', path: '/api/admin/system', token: superAdminToken, body: { monthlyPrice: 1800, yearlyPrice: 2999 } },
      { method: 'POST', path: '/api/admin/firebase-sync', token: superAdminToken, body: { mode: 'push' } },
      { method: 'GET', path: '/api/admin/leads', token: superAdminToken },
      { method: 'GET', path: '/api/crm/leads', token: superAdminToken },
      { method: 'GET', path: '/api/crm/leads/lead_1', token: superAdminToken },
      { method: 'PATCH', path: '/api/crm/leads/lead_1', token: superAdminToken, body: { status: 'CONTACTED' } },
      { method: 'POST', path: '/api/crm/leads/lead_1/convert', token: superAdminToken, body: {} },
      { method: 'POST', path: '/api/crm/notes', token: superAdminToken, body: { leadId: 'lead_1', text: 'Called merchant' } },
      { method: 'GET', path: '/api/admin/compliance-settings', token: superAdminToken },
      { method: 'GET', path: '/api/admin/cashfree-readiness-checklist', token: superAdminToken }
    ];

    await test('All 35 Release 1 routes are implemented (zero unexpected 404s)', async () => {
      for (const ep of release1Endpoints) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (ep.token) headers.Authorization = `Bearer ${ep.token}`;
        const res = await callApi(ep.path, {
          method: ep.method,
          headers,
          body: ep.body ? JSON.stringify(ep.body) : undefined
        });
        assert.notEqual(res.status, 404, `Route ${ep.method} ${ep.path} returned 404!`);
        assert.ok(res.status < 500, `Route ${ep.method} ${ep.path} returned ${res.status}`);
      }
    });

    // 2. Role & Admin Isolation Tests (CLIENT gets 403 on all Admin routes)
    await test('CLIENT token calling Super Admin endpoints receives 403 Forbidden', async () => {
      for (const adminPath of ['/api/admin/overview', '/api/admin/clients', '/api/admin/payments', '/api/admin/audit-logs', '/api/admin/system', '/api/admin/plans']) {
        const res = await callApi(adminPath, {
          method: 'GET',
          headers: { Authorization: `Bearer ${ownerAToken}` }
        });
        assert.equal(res.status, 403, `Expected 403 for CLIENT on ${adminPath}, got ${res.status}`);
      }
    });

    await test('POST /api/admin/login rejects CLIENT with 403 and accepts SUPER_ADMIN JWT with 200', async () => {
      const denyRes = await callApi('/api/admin/login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      assert.equal(denyRes.status, 403);

      const okRes = await callApi('/api/admin/login', {
        method: 'POST',
        headers: { Authorization: `Bearer ${superAdminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      assert.equal(okRes.status, 200);
    });

    // 3. Cross-Tenant Owner Isolation Tests (Owner A cannot access Owner B shop)
    await test('Cross-tenant isolation: Owner A gets 403 on Owner B shop across shops, analytics, topics, and reviews', async () => {
      const checks: Array<{ method: string; path: string; body?: unknown }> = [
        { method: 'GET', path: '/api/businesses/shop_owned_by_b' },
        { method: 'PUT', path: '/api/businesses/shop_owned_by_b', body: { businessName: 'Hijacked' } },
        { method: 'POST', path: '/api/businesses/shop_owned_by_b/activate' },
        { method: 'GET', path: '/api/businesses/shop_owned_by_b/topics' },
        { method: 'GET', path: '/api/analytics?businessId=shop_owned_by_b' },
        { method: 'GET', path: '/api/ai/review-history?businessId=shop_owned_by_b' },
        { method: 'POST', path: '/api/subscriptions/intent', body: { planId: 'qorbiq_6_months', shopId: 'shop_owned_by_b' } }
      ];

      for (const c of checks) {
        const res = await callApi(c.path, {
          method: c.method,
          headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
          body: c.body ? JSON.stringify(c.body) : undefined
        });
        assert.equal(res.status, 403, `Cross-tenant ${c.method} ${c.path} returned ${res.status} instead of 403!`);
      }
    });

    // 4. Schema Validation Tests (Zod 400 checks)
    await test('Zod schema validation returns 400 on malformed payloads and unsafe URLs', async () => {
      const r1 = await callApi('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'A', email: 'not-an-email', message: '' })
      });
      assert.equal(r1.status, 400, `Expected 400 for invalid contact, got ${r1.status}`);

      const r2 = await callApi('/api/business/test-google-url', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ googleReviewUrl: 'javascript:alert(1)' })
      });
      assert.equal(r2.status, 400, `Expected 400 for javascript: URL, got ${r2.status}`);

      const r3 = await callApi('/api/subscriptions/intent', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: 'free_lifetime_hack' })
      });
      assert.equal(r3.status, 400, `Expected 400 for invalid planId, got ${r3.status}`);

      const r4 = await callApi('/api/ai/review-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessName: '', reviewLength: 'huge' })
      });
      assert.equal(r4.status, 400, `Expected 400 for invalid review payload, got ${r4.status}`);
    });

    // 5. Fault Isolation Proofs (Switching off dependencies one at a time)
    await test('Fault Isolation 1: When AI/Gemini fails, public QR lookup and /r/:code direct redirect still succeed', async () => {
      forceAiDown = true;
      const qrLookup = await callApi('/api/public/qr-lookup/code_test_a', { method: 'GET' });
      assert.equal(qrLookup.status, 200);
      const qrData = await qrLookup.json() as any;
      assert.equal(qrData.googleReviewUrl, 'https://g.page/r/testA/review');

      const directRes = await qrOnRequest({
        request: new Request('https://staging.qorbiqai.com/r/code_test_a?direct=1'),
        env: { FIREBASE_PROJECT_ID: 'localos-ai-prod-saas', FIREBASE_API_KEY: 'test_firebase_key' },
        params: {},
        waitUntil: () => {}
      });
      assert.equal(directRes.status, 302);
      assert.equal(directRes.headers.get('Location'), 'https://g.page/r/testA/review');
      forceAiDown = false;
    });

    await test('Fault Isolation 2: When Analytics dependency is down (503), auth, QR lookup, and public contact still work', async () => {
      forceAnalyticsDown = true;
      const authRes = await callApi('/api/auth/me', { method: 'GET', headers: { Authorization: `Bearer ${ownerAToken}` } });
      assert.equal(authRes.status, 200);
      const qrRes = await callApi('/api/public/qr-lookup/code_test_a', { method: 'GET' });
      assert.equal(qrRes.status, 200);
      const eventRes = await callApi('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'PAGE_VIEW', qrCode: 'code_test_a' })
      });
      assert.equal(eventRes.status, 200);
      forceAnalyticsDown = false;
    });

    await test('Fault Isolation 3: When CRM Firestore is down (503), auth, shops, and QR lookup remain unaffected', async () => {
      forceCrmDown = true;
      const authRes = await callApi('/api/auth/me', { method: 'GET', headers: { Authorization: `Bearer ${ownerAToken}` } });
      assert.equal(authRes.status, 200);
      const shopRes = await callApi('/api/businesses/shop_owned_by_a', { method: 'GET', headers: { Authorization: `Bearer ${ownerAToken}` } });
      assert.equal(shopRes.status, 200);
      const qrRes = await callApi('/api/public/qr-lookup/code_test_a', { method: 'GET' });
      assert.equal(qrRes.status, 200);
      forceCrmDown = false;
    });

    await test('Fault Isolation 4: functions/r/[[catchall]].ts has ZERO imports from functions/api/ (standalone deployable path)', () => {
      const qrWorker = fs.readFileSync(path.join(ROOT, 'functions/r/[[catchall]].ts'), 'utf8');
      assert.equal(qrWorker.includes('../api/'), false, 'Customer QR worker must not depend on /api modules');
    });

    await test('Button & Auth Wiring Hygiene: zero legacy token/x-admin-auth headers or broken PDF href links in mounted UI', () => {
      const checkFiles = [
        'src/pages/super-admin/SuperAdminAiUsagePage.tsx',
        'src/pages/super-admin/SuperAdminPlansPage.tsx',
        'src/pages/super-admin/SuperAdminDynamicQrPage.tsx',
        'src/pages/super-admin/SuperAdminPaymentsPage.tsx',
        'src/pages/super-admin/SuperAdminInvoicesPage.tsx',
        'src/pages/fresh-test/BillingPage.tsx',
        'src/pages/fresh-test/HelpSupportPage.tsx',
        'src/pages/fresh-test/AccountSettingsPage.tsx',
        'src/pages/fresh-test/CustomerActivityPage.tsx',
        'src/pages/fresh-test/ReviewPageManagePage.tsx'
      ];
      for (const rel of checkFiles) {
        const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        assert.equal(content.includes("localStorage.getItem('token')"), false, `${rel} still reads legacy token!`);
        assert.equal(content.includes('x-admin-auth'), false, `${rel} still sends spoofed x-admin-auth!`);
        assert.equal(content.includes('href={`/api/'), false, `${rel} still uses broken unauthenticated /api PDF href!`);
      }
      const qrPage = fs.readFileSync(path.join(ROOT, 'src/pages/super-admin/SuperAdminDynamicQrPage.tsx'), 'utf8');
      assert.equal(qrPage.includes('reviewflow.ai'), false, 'SuperAdminDynamicQrPage must use qorbiqai.com, not reviewflow.ai');
      const crmDeny = callApi('/api/crm/leads', {
        method: 'GET',
        headers: { Authorization: `Bearer ${ownerAToken}` }
      });
      return crmDeny.then((r) => {
        assert.equal(r.status, 403, 'Non-admin must get 403 on /api/crm/leads');
      });
    });

    await test('Description-based Gemini Topic Generation produces 5 shop-specific topics and syncs to QR lookup', async () => {
      // Without GEMINI_API_KEY, /generate-topics fails cleanly (422) instead of silent generic fallback
      const missingKeyRes = await callApi('/api/businesses/shop_owned_by_a/generate-topics', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: 'Wafgaonkar Laxmi Jewellers',
          category: 'jewellery_gold',
          description: 'Trusted bridal gold jewellery showroom with BIS 916 hallmark ornaments and transparent making charges.'
        })
      });
      assert.equal(missingKeyRes.status, 422);

      // With GEMINI_API_KEY, Gemini analyzes the shop description and generates 5 bespoke topics
      const genRes = await callApi(
        '/api/businesses/shop_owned_by_a/generate-topics',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessName: 'Wafgaonkar Laxmi Jewellers',
            category: 'jewellery_gold',
            description: 'Trusted bridal gold jewellery showroom with BIS 916 hallmark ornaments and transparent making charges.'
          })
        },
        { GEMINI_API_KEY: 'AIzaTestKeyForUnitSpecOnly123456789' }
      );
      assert.equal(genRes.status, 200);
      const genJson = await genRes.json() as { source?: string; topics?: Array<{ title: string; description: string }> };
      assert.equal(genJson.source, 'gemini');
      assert.equal(genJson.topics?.length, 5);
      assert.ok(genJson.topics?.some(t => t.title.includes('BIS Hallmark')));
    });

    await test('Shop-name QR URL slugs: /r/wafgaonkarlaxmijewellers then 1, 2, 3 on duplicates + legacy code_ stands stay active', async () => {
      const r1 = await callApi('/api/qr-codes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: 'shop_owned_by_a',
          businessName: 'Wafgaonkar Laxmi Jewellers',
          destinationUrl: 'https://g.page/r/wafgaonkar/review'
        })
      });
      assert.equal(r1.status, 201);
      const j1 = (await r1.json()) as { qrCode: { uniqueCode: string; routePath: string } };
      assert.equal(j1.qrCode.uniqueCode, 'wafgaonkarlaxmijewellers');
      assert.equal(j1.qrCode.routePath, '/r/wafgaonkarlaxmijewellers');

      const r2 = await callApi('/api/qr-codes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: 'shop_owned_by_a',
          businessName: 'Wafgaonkar Laxmi Jewellers',
          destinationUrl: 'https://g.page/r/wafgaonkar/review'
        })
      });
      assert.equal(r2.status, 201);
      const j2 = (await r2.json()) as { qrCode: { uniqueCode: string; routePath: string } };
      assert.equal(j2.qrCode.uniqueCode, 'wafgaonkarlaxmijewellers1');

      const r3 = await callApi('/api/qr-codes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerAToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: 'shop_owned_by_a',
          businessName: 'Wafgaonkar Laxmi Jewellers',
          destinationUrl: 'https://g.page/r/wafgaonkar/review'
        })
      });
      assert.equal(r3.status, 201);
      const j3 = (await r3.json()) as { qrCode: { uniqueCode: string; routePath: string } };
      assert.equal(j3.qrCode.uniqueCode, 'wafgaonkarlaxmijewellers2');

      // Both new clean slug AND legacy code_test_a work seamlessly on public lookup & /r/:code
      const lookupNew = await callApi('/api/public/qr-lookup/wafgaonkarlaxmijewellers', { method: 'GET' });
      assert.equal(lookupNew.status, 200);
      const lookupLegacy = await callApi('/api/public/qr-lookup/code_test_a', { method: 'GET' });
      assert.equal(lookupLegacy.status, 200);

      const edgeNew = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/wafgaonkarlaxmijewellers', { method: 'GET' }),
        env: { FIREBASE_PROJECT_ID: 'localos-ai-prod-saas', FIREBASE_API_KEY: 'test_firebase_key' },
        params: {},
        waitUntil: () => {},
        next: async () => new Response('Customer SPA', { status: 200 })
      });
      assert.equal(edgeNew.status, 200);

      const edgeLegacy = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/code_test_a', { method: 'GET' }),
        env: { FIREBASE_PROJECT_ID: 'localos-ai-prod-saas', FIREBASE_API_KEY: 'test_firebase_key' },
        params: {},
        waitUntil: () => {},
        next: async () => new Response('Customer SPA', { status: 200 })
      });
      assert.equal(edgeLegacy.status, 200);

      const edgeDirectRedirect = await qrOnRequest({
        request: new Request('https://qorbiqai.com/r/wafgaonkarlaxmijewellers?direct=1', { method: 'GET' }),
        env: { FIREBASE_PROJECT_ID: 'localos-ai-prod-saas', FIREBASE_API_KEY: 'test_firebase_key' },
        params: {},
        waitUntil: () => {}
      });
      assert.equal(edgeDirectRedirect.status, 302);
      assert.equal(edgeDirectRedirect.headers.get('Location'), 'https://g.page/r/wafgaonkar/review');
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log(`\nPhase 2 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase2Tests();
