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

  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock_sa_token', expires_in: 3600 }), { status: 200 });
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      return new Response(JSON.stringify([{ readTime: new Date().toISOString() }]), { status: 200 });
    }
    if (urlStr.includes('generativelanguage.googleapis.com')) {
      return new Response(JSON.stringify({ error: 'Mocked unavailable' }), { status: 503 });
    }
    return originalFetch(input);
  }) as typeof fetch;

  const baseEnv = {
    FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
    FIREBASE_API_KEY: 'test_firebase_key',
    FIREBASE_CLIENT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: testPem,
    GEMINI_API_KEY: 'test_gemini_key'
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
  } finally {
    globalThis.fetch = originalFetch;
    resetRateLimitsForTests();
    resetFirebaseAdminTokenCacheForTests();
  }

  console.log(`\nPhase 5 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase5Tests();
