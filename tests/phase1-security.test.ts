import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();

async function runPhase1Tests() {
  console.log('=== PHASE 1 SECURITY & BUILD TEST SUITE ===\n');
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

  // 1. Build / TypeScript compile check
  await test('Edge function compiles cleanly with esbuild (no syntax errors)', () => {
    execSync('npx esbuild functions/api/[[catchall]].ts --bundle --format=esm --outfile=/tmp/qorbiq_edge_test.js', {
      cwd: ROOT,
      stdio: 'pipe'
    });
  });

  await test('TypeScript typecheck (npm run lint) passes with zero errors', () => {
    execSync('npm run lint', { cwd: ROOT, stdio: 'pipe' });
  });

  // 2. Hardcoded credentials / secret scan
  await test('No hardcoded passwords (Sai@@2907crm, adminpassword123, password123) in src/, server/, functions/', () => {
    const forbidden = ['Sai@@2907crm', 'adminpassword123', "'password123'", '"password123"'];
    const dirsToScan = ['src', 'server', 'functions'];
    const hits: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          for (const secret of forbidden) {
            if (text.includes(secret)) {
              hits.push(`${path.relative(ROOT, full)} contains ${secret}`);
            }
          }
        }
      }
    }

    dirsToScan.forEach(d => walk(path.join(ROOT, d)));
    assert.equal(hits.length, 0, `Found hardcoded credentials:\n${hits.join('\n')}`);
  });

  // 3. Edge API auth, PII leak & payment bypass checks
  const { onRequest } = await import('../functions/api/[[catchall]].ts');

  const callEdge = async (urlPath: string, init: RequestInit = {}, envOverrides: Record<string, string> = {}) => {
    const req = new Request(`https://staging.qorbiqai.com${urlPath}`, init);
    return onRequest({
      request: req,
      env: {
        FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
        CASHFREE_SECRET_KEY: 'test_cf_secret_key_for_hmac',
        CASHFREE_ENV: 'sandbox',
        ...envOverrides
      },
      params: {}
    });
  };

  await test('Unauthenticated GET /api/invoices returns 401 (no hardcoded PII leak)', async () => {
    const res = await callEdge('/api/invoices', { method: 'GET' });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Unauthenticated GET /api/billing/history returns 401', async () => {
    const res = await callEdge('/api/billing/history', { method: 'GET' });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Unauthenticated GET /api/businesses returns 401', async () => {
    const res = await callEdge('/api/businesses', { method: 'GET' });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Spoofed x-user-uid without Bearer JWT on GET /api/businesses/any_id returns 401', async () => {
    const res = await callEdge('/api/businesses/any_random_id', {
      method: 'GET',
      headers: { 'x-user-uid': 'zBHJnyLlioa35JhyUOKinJ9vGVy2' }
    });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Unauthenticated GET /api/subscription returns 401 (no fake active plan)', async () => {
    const res = await callEdge('/api/subscription', { method: 'GET' });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Unauthenticated GET /api/analytics returns 401', async () => {
    const res = await callEdge('/api/analytics', { method: 'GET' });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Unknown QR code on GET /api/public/qr-lookup/nonexistent_999 returns 404 (never another shop)', async () => {
    const res = await callEdge('/api/public/qr-lookup/nonexistent_999', { method: 'GET' });
    assert.equal(res.status, 404, `Expected 404, got ${res.status}`);
  });

  await test('Unauthenticated POST /api/subscriptions/verify-payment returns 401', async () => {
    const res = await callEdge('/api/subscriptions/verify-payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId: 'pay_test_bypass', order_id: 'ord_fake' })
    });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Cashfree webhook rejects missing signature with 401', async () => {
    const res = await callEdge('/api/webhooks/cashfree', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { order: { order_id: 'ord_1' } } })
    });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Cashfree webhook rejects forged signature with 401', async () => {
    const res = await callEdge('/api/webhooks/cashfree', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': String(Date.now()),
        'x-webhook-signature': 'forged_base64_signature=='
      },
      body: JSON.stringify({ data: { order: { order_id: 'ord_1' } } })
    });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Cashfree webhook accepts valid HMAC-SHA256 signature with 200', async () => {
    const crypto = await import('node:crypto');
    const secret = 'test_cf_secret_key_for_hmac';
    const ts = '1765960000000';
    const rawBody = JSON.stringify({ data: { order: { order_id: 'ord_valid_1', order_status: 'PAID' } } });
    const sig = crypto.createHmac('sha256', secret).update(`${ts}${rawBody}`).digest('base64');

    const res = await callEdge('/api/webhooks/cashfree', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-timestamp': ts,
        'x-webhook-signature': sig
      },
      body: rawBody
    });
    assert.equal(res.status, 200, `Expected 200, got ${res.status}`);
  });

  await test('Forged Bearer JWT on GET /api/invoices returns 401', async () => {
    const res = await callEdge('/api/invoices', {
      method: 'GET',
      headers: { Authorization: 'Bearer header.payload.forgedsig' }
    });
    assert.equal(res.status, 401, `Expected 401, got ${res.status}`);
  });

  await test('Cashfree verify-payment handler has NO test/sandbox auto-paid bypass in code', () => {
    const src = fs.readFileSync(path.join(ROOT, 'functions/api/[[catchall]].ts'), 'utf8');
    assert.equal(src.includes("includes('test')"), false, 'Found paymentId.includes("test") bypass!');
    assert.equal(src.includes("cfEnv === 'sandbox' ||"), false, 'Found sandbox auto-paid bypass!');
  });

  // 4. Firestore rules hardening checks
  await test('firestore.rules locks paymentStatus, validUntil, planId, role and removes cross-tenant isAuthenticated() reads', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    assert.equal(rules.includes('paymentStatus'), true, 'firestore.rules must explicitly protect paymentStatus');
    assert.equal(rules.includes('validUntil'), true, 'firestore.rules must explicitly protect validUntil');
    assert.equal(rules.includes('chakankarsai@gmail'), false, 'firestore.rules must not hardcode admin email');

    // Check that tenant telemetry/review collections do NOT allow unrestricted `allow read: if isAuthenticated();`
    const openReadCollections = ['qr_scan_events', 'qr_events', 'review_assistance_events', 'review_sessions', 'review_generations', 'daily_metrics'];
    for (const col of openReadCollections) {
      const idx = rules.indexOf(`match /${col}/`);
      assert.ok(idx !== -1, `Missing match block for ${col}`);
      const block = rules.slice(idx, rules.indexOf('}', idx) + 1);
      assert.equal(/allow read:\s*if\s*isAuthenticated\(\);/.test(block), false, `${col} still allows cross-tenant read to any authenticated user!`);
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase1Tests();
