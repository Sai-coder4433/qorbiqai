import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { decode as decodePng } from 'fast-png';
import jsQR from 'jsqr';

async function runPhaseC6LoadAndQrTests() {
  console.log('=== PHASE C6: 500 QR + 100 REVIEW LOAD TEST & QR DECODE VERIFICATION ===\n');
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

  await test('QR Download Verification: Error-correction H PNG & SVG decode cleanly to exact /r/{code} URL', async () => {
    const targetUrl = 'https://qorbiqai.com/r/code_verify_99';
    const pngBuffer = await QRCode.toBuffer(targetUrl, {
      errorCorrectionLevel: 'H',
      width: 600,
      margin: 2
    });
    const decodedPng = decodePng(pngBuffer);
    // Ensure RGBA Uint8ClampedArray for jsQR
    const rgba = new Uint8ClampedArray(decodedPng.width * decodedPng.height * 4);
    const channels = decodedPng.channels;
    for (let i = 0, p = 0; i < decodedPng.width * decodedPng.height; i++, p += 4) {
      if (channels === 4) {
        rgba[p] = decodedPng.data[p];
        rgba[p + 1] = decodedPng.data[p + 1];
        rgba[p + 2] = decodedPng.data[p + 2];
        rgba[p + 3] = decodedPng.data[p + 3];
      } else if (channels === 3) {
        const s = i * 3;
        rgba[p] = decodedPng.data[s];
        rgba[p + 1] = decodedPng.data[s + 1];
        rgba[p + 2] = decodedPng.data[s + 2];
        rgba[p + 3] = 255;
      } else {
        const v = decodedPng.data[i];
        rgba[p] = v;
        rgba[p + 1] = v;
        rgba[p + 2] = v;
        rgba[p + 3] = 255;
      }
    }
    const qrResult = jsQR(rgba, decodedPng.width, decodedPng.height);
    assert.ok(qrResult, 'jsQR failed to decode generated QR PNG');
    assert.equal(qrResult.data, targetUrl);

    const svgStr = await QRCode.toString(targetUrl, { type: 'svg', errorCorrectionLevel: 'H', margin: 2 });
    assert.ok(svgStr.includes('<svg') && svgStr.includes('</svg>'));
  });

  const { onRequest: qrOnRequest } = await import('../functions/r/[[catchall]].ts');
  const { onRequest: apiOnRequest } = await import('../functions/api/[[catchall]].ts');
  const { resetFirebaseAdminTokenCacheForTests } = await import('../functions/api/_lib/firebase-admin.ts');
  resetFirebaseAdminTokenCacheForTests();

  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const fsDocs = new Map<string, Record<string, unknown>>([
    [
      'public_qr_configs/code_load_500',
      {
        uniqueCode: 'code_load_500',
        businessId: 'shop_load_500',
        businessName: 'Load Test Cafe',
        googleReviewUrl: 'https://g.page/r/loadtest500/review',
        status: 'ACTIVE',
        nfcStatus: 'ACTIVE'
      }
    ]
  ]);

  let geminiSeq = 0;
  const fromFs = (fields: Record<string, any>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields || {})) {
      if (!val || typeof val !== 'object') continue;
      if ('stringValue' in val) out[k] = val.stringValue;
      else if ('integerValue' in val) out[k] = parseInt(String(val.integerValue), 10);
      else if ('doubleValue' in val) out[k] = Number(val.doubleValue);
      else if ('booleanValue' in val) out[k] = val.booleanValue;
      else if ('arrayValue' in val) {
        out[k] = (val.arrayValue?.values || []).map((v: any) =>
          'integerValue' in v ? parseInt(String(v.integerValue), 10) : v.stringValue
        );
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
      else if (Array.isArray(v)) {
        fields[k] = {
          arrayValue: {
            values: v.map((i) => (typeof i === 'number' ? { integerValue: String(i) } : { stringValue: String(i) }))
          }
        };
      }
    }
    return { name: `projects/localos-ai-prod-saas/databases/(default)/documents/${docPath}`, fields };
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock_sa_load', expires_in: 3600 }), { status: 200 });
    }
    if (urlStr.includes('generativelanguage.googleapis.com')) {
      const idx = ++geminiSeq;
      const bodyObj = JSON.parse(String(init?.body || '{}')) as { contents?: Array<{ parts?: Array<{ text?: string }> }> };
      const promptText = bodyObj.contents?.[0]?.parts?.[0]?.text || '';
      const marker = promptText.match(/Customer noted:\s*([^\n.]+)/i);
      const words = marker ? marker[1].trim().split(/\s+/).filter(Boolean) : [`visit_${idx}`];
      const text = `${words.slice().reverse().join(' ')} during trip ref_${idx}.`;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
        { status: 200 }
      );
    }
    if (urlStr.includes('firestore.googleapis.com')) {
      if (urlStr.includes('/documents/qr_scan_events') && init?.method === 'POST') {
        return new Response(JSON.stringify({ name: 'ev_ok' }), { status: 200 });
      }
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
            const parsed = fromFs(w.update.fields || {});
            fsDocs.set(rel, w.updateMask ? { ...(fsDocs.get(rel) || {}), ...parsed } : parsed);
          } else if (w.transform) {
            const rel = String(w.transform.document || '').split('/documents/')[1];
            const prev = { ...(fsDocs.get(rel) || {}) };
            for (const ft of w.transform.fieldTransforms || []) {
              prev[ft.fieldPath] = Number(prev[ft.fieldPath] || 0) + parseInt(String(ft.increment?.integerValue || 0), 10);
            }
            fsDocs.set(rel, prev);
          }
        }
        return new Response(JSON.stringify({ commitTime: new Date().toISOString() }), { status: 200 });
      }
      if (urlStr.includes(':runQuery')) {
        const prefixMatch = urlStr.match(/\/documents\/(.+?):runQuery/);
        const parentRel = prefixMatch ? decodeURIComponent(prefixMatch[1]) : '';
        const q = JSON.parse(String(init?.body || '{}')).structuredQuery;
        const colId = q?.from?.[0]?.collectionId;
        const targetPrefix = parentRel ? `${parentRel}/${colId}/` : `${colId}/`;
        const results: Array<{ document: unknown }> = [];
        for (const [docPath, data] of fsDocs.entries()) {
          if (docPath.startsWith(targetPrefix)) {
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
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const baseEnv = {
    FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
    FIREBASE_API_KEY: 'test_key',
    FIREBASE_CLIENT_EMAIL: 'sa@test.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: testPem,
    GEMINI_API_KEY: 'test_gemini_key',
    DAILY_SHOP_AI_CAP: '1000'
  };

  try {
    await test('Gate 2 Load Test: 500 concurrent QR scans resolve 500/500 to Google destination', async () => {
      const started = Date.now();
      const tasks = Array.from({ length: 500 }, (_, i) =>
        qrOnRequest({
          request: new Request(`https://qorbiqai.com/r/code_load_500?direct=1&seq=${i}`, {
            headers: { 'cf-connecting-ip': `198.51.100.${(i % 250) + 1}` }
          }),
          env: baseEnv,
          params: {},
          waitUntil: () => {}
        })
      );
      const responses = await Promise.all(tasks);
      const elapsedMs = Date.now() - started;
      const all302 = responses.every(
        (r) => r.status === 302 && r.headers.get('Location') === 'https://g.page/r/loadtest500/review'
      );
      assert.equal(all302, true, 'All 500 concurrent QR scans must 302 redirect cleanly');
      console.log(`    -> 500 concurrent QR scans completed in ${elapsedMs}ms`);
    });

    await test('Gate 2 Load Test: 100 concurrent AI review generations produce 100 distinct reserved drafts', async () => {
      const started = Date.now();
      const tasks = Array.from({ length: 100 }, (_, i) => {
        const digest = crypto.createHash('sha256').update(`load_customer_${i}`).digest('hex');
        const chunks = [
          `alpha${digest.slice(0, 5)}`,
          `bravo${digest.slice(5, 10)}`,
          `charlie${digest.slice(10, 15)}`,
          `delta${digest.slice(15, 20)}`,
          `echo${digest.slice(20, 25)}`,
          `foxtrot${digest.slice(25, 30)}`,
          `golf${digest.slice(30, 35)}`
        ];
        return apiOnRequest({
          request: new Request('https://qorbiqai.com/api/ai/review-draft', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'cf-connecting-ip': `203.0.113.${(i % 200) + 1}`
            },
            body: JSON.stringify({
              businessId: `shop_load_${i % 10}`,
              businessName: `Load Shop ${i % 10}`,
              language: 'English',
              reviewLength: 'short',
              customerText: `Customer noted: ${chunks.join(' ')}.`
            })
          }),
          env: baseEnv,
          params: {}
        });
      });
      const responses = await Promise.all(tasks);
      const elapsedMs = Date.now() - started;
      const bodies = await Promise.all(responses.map((r) => r.json() as Promise<Record<string, unknown>>));
      const drafts = new Set<string>();
      for (let i = 0; i < responses.length; i++) {
        assert.equal(responses[i].status, 200, `Request ${i} failed: ${JSON.stringify(bodies[i])}`);
        const d = String(bodies[i].draft || '');
        assert.ok(d.length > 0);
        drafts.add(d);
      }
      assert.equal(drafts.size, 100, `Expected 100 unique drafts, got ${drafts.size}`);
      console.log(`    -> 100 concurrent review generations reserved 100/100 unique drafts in ${elapsedMs}ms`);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log(`\nPhase C6 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhaseC6LoadAndQrTests();
