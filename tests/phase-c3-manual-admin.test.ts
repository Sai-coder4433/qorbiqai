import assert from 'node:assert/strict';
import crypto from 'node:crypto';

async function runPhaseC3Tests() {
  console.log('=== PHASE C3: MANUAL ONBOARDING, MFA, CREDIT NOTES & LIFECYCLE TESTS ===\n');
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

  const { onRequest } = await import('../functions/api/[[catchall]].ts');
  const { resetFirebaseAdminTokenCacheForTests } = await import('../functions/api/_lib/firebase-admin.ts');
  resetFirebaseAdminTokenCacheForTests();

  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const testJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'c3_kid_1', use: 'sig', alg: 'RS256' };
  const b64Url = (buf: Buffer | string) =>
    Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const signJwt = (sub: string, email: string, extra: Record<string, unknown> = {}) => {
    const now = Math.floor(Date.now() / 1000);
    const h = b64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'c3_kid_1' }));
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

  const fsDocs = new Map<string, Record<string, unknown>>([
    [
      'payments/cf_pay_existing_1',
      {
        id: 'cf_pay_existing_1',
        gateway: 'CASHFREE',
        amount: 1800,
        status: 'PAID',
        currency: 'INR'
      }
    ]
  ]);
  const identityCalls: Array<{ path: string; body: Record<string, unknown> }> = [];

  const fromFs = (fields: Record<string, any>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields || {})) {
      if (!val || typeof val !== 'object') continue;
      if ('stringValue' in val) out[k] = val.stringValue;
      else if ('integerValue' in val) out[k] = parseInt(String(val.integerValue), 10);
      else if ('doubleValue' in val) out[k] = Number(val.doubleValue);
      else if ('booleanValue' in val) out[k] = val.booleanValue;
      else if ('arrayValue' in val) {
        out[k] = (val.arrayValue?.values || []).map((v: any) => v.stringValue ?? Number(v.integerValue ?? 0));
      }
    }
    return out;
  };
  const toFs = (docPath: string, obj: Record<string, unknown>) => {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') fields[k] = { stringValue: v };
      else if (typeof v === 'number') fields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
      else if (Array.isArray(v)) fields[k] = { arrayValue: { values: v.map((i) => ({ stringValue: String(i) })) } };
    }
    return { name: `projects/localos-ai-prod-saas/databases/(default)/documents/${docPath}`, fields };
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
      return new Response(JSON.stringify({ keys: [testJwk] }), { status: 200 });
    }
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock_sa_c3', expires_in: 3600 }), { status: 200 });
    }
    if (urlStr.includes('identitytoolkit.googleapis.com')) {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      identityCalls.push({ path: urlStr, body });
      if (urlStr.includes(':lookup')) {
        return new Response(JSON.stringify({ users: [] }), { status: 200 });
      }
      if (urlStr.endsWith('/accounts')) {
        return new Response(JSON.stringify({ localId: 'uid_manual_owner_1' }), { status: 200 });
      }
      if (urlStr.includes(':sendOobCode')) {
        return new Response(JSON.stringify({ email: body.email }), { status: 200 });
      }
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      if (urlStr.includes(':commit')) {
        const writes = (JSON.parse(String(init?.body || '{}')).writes || []) as Array<any>;
        for (const w of writes) {
          const rel = String(w.update?.name || '').split('/documents/')[1];
          if (w.currentDocument?.exists === false && fsDocs.has(rel)) {
            return new Response(JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS' } }), { status: 409 });
          }
        }
        for (const w of writes) {
          if (w.update) {
            const rel = String(w.update.name || '').split('/documents/')[1];
            fsDocs.set(rel, fromFs(w.update.fields || {}));
          }
        }
        return new Response(JSON.stringify({ commitTime: new Date().toISOString() }), { status: 200 });
      }
      if (urlStr.includes(':runQuery')) {
        const q = JSON.parse(String(init?.body || '{}')).structuredQuery;
        const colId = q?.from?.[0]?.collectionId;
        const results: Array<{ document: unknown }> = [];
        for (const [docPath, data] of fsDocs.entries()) {
          if (docPath.startsWith(`${colId}/`)) {
            results.push({ document: toFs(docPath, data) });
          }
        }
        return new Response(JSON.stringify(results.length ? results : [{ readTime: new Date().toISOString() }]), { status: 200 });
      }
      const docMatch = urlStr.match(/\/documents\/([^?]+)/);
      if (docMatch && (!init?.method || init.method === 'GET')) {
        const rel = decodeURIComponent(docMatch[1]);
        const found = fsDocs.get(rel);
        if (!found) return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
        return new Response(JSON.stringify(toFs(rel, found)), { status: 200 });
      }
      if (docMatch && init?.method === 'PATCH') {
        const rel = decodeURIComponent(docMatch[1]);
        const body = JSON.parse(String(init.body || '{}')) as { fields?: Record<string, any> };
        fsDocs.set(rel, { ...(fsDocs.get(rel) || {}), ...fromFs(body.fields || {}) });
        return new Response(JSON.stringify(toFs(rel, fsDocs.get(rel)!)), { status: 200 });
      }
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const baseEnv = {
    FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
    FIREBASE_API_KEY: 'test_key',
    FIREBASE_CLIENT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: testPem,
    REQUIRE_ADMIN_MFA: 'true',
    MANUAL_APPROVAL_THRESHOLD: '10000'
  };

  try {
    const adminNoMfa = signJwt('admin_1', 'chakankarsai@gmail.com', { role: 'SUPER_ADMIN', admin: true });
    const adminWithMfa = signJwt('admin_1', 'chakankarsai@gmail.com', {
      role: 'SUPER_ADMIN',
      admin: true,
      firebase: { sign_in_second_factor: 'totp' }
    });

    const onboardPayload = {
      owner: { name: 'Ramesh Patil', email: 'ramesh@patilcafe.in', phone: '+91 9822001122' },
      shop: {
        businessName: 'Patil Misal House',
        category: 'restaurant',
        address: 'MG Road, Pune',
        city: 'Pune',
        googleReviewUrl: 'https://g.page/r/patilmisal/review',
        supportedLanguages: ['English', 'Marathi'],
        topics: ['Taste', 'Cleanliness']
      },
      payment: {
        durationDays: 180,
        mode: 'upi',
        amount: 1800,
        gstApplicable: true,
        gstRatePct: 18,
        paymentDate: '2026-12-21',
        referenceNumber: 'UTR_99887766',
        reason: 'Offline UPI settlement received'
      }
    };

    await test('Super Admin MFA enforcement blocks onboarding without second factor', async () => {
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/manual-customers/onboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminNoMfa}` },
          body: JSON.stringify(onboardPayload)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 403);
      const j = (await res.json()) as { error?: string };
      assert.equal(j.error, 'MFA_REQUIRED');
    });

    let createdPaymentId = '';
    let createdShopId = '';
    let createdUniqueCode = '';

    await test('Atomic manual onboarding creates owner invite (no password), permanent QR, manual payment, GST invoice & audit log', async () => {
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/manual-customers/onboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify(onboardPayload)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 201);
      const j = (await res.json()) as Record<string, unknown>;
      assert.equal(j.success, true);
      assert.equal(j.inviteEmailSent, true);
      assert.ok(String(j.invoiceNumber).startsWith('QOR-'));
      assert.equal(j.password, undefined, 'Must NEVER create or return owner passwords');

      createdPaymentId = String(j.paymentId);
      createdShopId = String(j.shopId);
      createdUniqueCode = String(j.uniqueCode);

      assert.ok(identityCalls.some((c) => c.path.includes(':sendOobCode') && c.body.requestType === 'PASSWORD_RESET'));
      const payDoc = fsDocs.get(`payments/${createdPaymentId}`);
      assert.equal(payDoc?.type, 'manual');
      assert.equal(payDoc?.immutable, true);
      assert.equal(payDoc?.gstAmount, 274.58);
    });

    await test('Duplicate payment reference check rejects repeat UTR with 409', async () => {
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/manual-customers/onboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify(onboardPayload)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 409);
      const j = (await res.json()) as { error?: string };
      assert.equal(j.error, 'DUPLICATE_PAYMENT_REFERENCE');
    });

    await test('Second-admin approval required above configured threshold', async () => {
      const highAmount = {
        ...onboardPayload,
        payment: { ...onboardPayload.payment, amount: 15000, referenceNumber: 'UTR_HIGH_001' }
      };
      const res = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/manual-customers/onboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify(highAmount)
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(res.status, 400);
      const j = (await res.json()) as { error?: string };
      assert.equal(j.error, 'SECOND_ADMIN_APPROVAL_REQUIRED');
    });

    await test('Manual payment edit/delete is blocked (403); reversal issues Credit Note CN-YYYY-XXXX & cancels invoice', async () => {
      const delRes = await onRequest({
        request: new Request(`https://qorbiqai.com/api/admin/payments/${createdPaymentId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminWithMfa}` }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(delRes.status, 403);

      const revRes = await onRequest({
        request: new Request(`https://qorbiqai.com/api/admin/payments/${createdPaymentId}/reverse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify({ reason: 'Wrong UTR recorded' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(revRes.status, 200);
      const revJson = (await revRes.json()) as { status?: string; creditNoteNumber?: string };
      assert.equal(revJson.status, 'REVERSED');
      assert.ok(String(revJson.creditNoteNumber).startsWith('CN-'));
      assert.equal(fsDocs.get(`invoices/inv_${createdPaymentId}`)?.status, 'CANCELLED');
    });

    await test('Cashfree vs Manual payments separated in reports + shop extend & QR reissue keep same uniqueCode', async () => {
      const payListRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/payments', {
          headers: { Authorization: `Bearer ${adminWithMfa}` }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(payListRes.status, 200);
      const payListJson = (await payListRes.json()) as {
        summary: { cashfreeTotal: number; manualTotal: number; reversedTotal: number };
      };
      assert.equal(payListJson.summary.cashfreeTotal, 1800);
      assert.equal(payListJson.summary.reversedTotal, 1800);

      const extRes = await onRequest({
        request: new Request(`https://qorbiqai.com/api/admin/businesses/${createdShopId}/extend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify({ days: 30, reason: 'Grace extension' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(extRes.status, 200);

      const reissueRes = await onRequest({
        request: new Request(`https://qorbiqai.com/api/admin/businesses/${createdShopId}/reissue-qr`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminWithMfa}` },
          body: JSON.stringify({ reason: 'Physical stand replacement' })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(reissueRes.status, 200);
      const reissueJson = (await reissueRes.json()) as { uniqueCode?: string };
      assert.equal(reissueJson.uniqueCode, createdUniqueCode, 'Reissue MUST preserve exact same uniqueCode');
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log(`\nPhase C3 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhaseC3Tests();
