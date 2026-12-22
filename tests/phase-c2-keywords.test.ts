import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

async function runPhaseC2Tests() {
  console.log('=== PHASE C2: KEYWORD INTELLIGENCE & STUFFING DETECTOR TESTS ===\n');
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

  const { extractKeywordsMultilingual, validateKeywordIntegrity } = await import(
    '../functions/api/_modules/reviews/keywords.ts'
  );
  const { onRequest } = await import('../functions/api/[[catchall]].ts');
  const { resetFirebaseAdminTokenCacheForTests } = await import('../functions/api/_lib/firebase-admin.ts');
  resetFirebaseAdminTokenCacheForTests();

  await test('Multilingual keyword extraction normalizes English, Marathi, and Hindi variants', () => {
    const en = extractKeywordsMultilingual('Hot tea and quick billing with clean seating.');
    const mr = extractKeywordsMultilingual('गरम चहा आणि झटपट बिलिंग, स्वच्छता छान होती.');
    const hi = extractKeywordsMultilingual('गरम चाय और बहुत अच्छी सफाई थी।');

    assert.ok(en.some((k) => k.key === 'chai_tea'));
    assert.ok(en.some((k) => k.key === 'billing_speed'));
    assert.ok(mr.some((k) => k.key === 'chai_tea'));
    assert.ok(mr.some((k) => k.key === 'cleanliness'));
    assert.ok(hi.some((k) => k.key === 'chai_tea'));
    assert.ok(hi.some((k) => k.key === 'cleanliness'));
  });

  await test('Rejects AI draft containing a domain keyword absent from customer input (zero hallucination/injection)', () => {
    const check = validateKeywordIntegrity({
      customerInput: 'Polite staff helped me quickly at the billing desk.',
      draft: 'Polite staff offered free parking and extra discount at the billing desk.',
      reviewLength: 'short',
      langKey: 'english'
    });
    assert.equal(check.ok, false);
    if (!check.ok) {
      assert.ok(check.reason.startsWith('KEYWORD_NOT_IN_INPUT'));
    }
  });

  await test('Rejects AI draft with unnatural keyword repetition (stuffing detector)', () => {
    const check = validateKeywordIntegrity({
      customerInput: 'Ordered coffee.',
      draft: 'Coffee was hot and coffee tasted fresh so coffee became my favorite coffee stop.',
      reviewLength: 'medium',
      langKey: 'english'
    });
    assert.equal(check.ok, false);
    if (!check.ok) {
      assert.equal(check.isStuffing, true);
      assert.ok(check.reason.startsWith('KEYWORD_STUFFING'));
    }
  });

  await test('End-to-end: Sharded keyword stats store zero raw customer text, record stuffingHits, and serve Owner + Admin analytics', async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const testJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'c2_kid_1', use: 'sig', alg: 'RS256' };
    const b64Url = (buf: Buffer | string) =>
      Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const signJwt = (sub: string, email: string, extra: Record<string, unknown> = {}) => {
      const now = Math.floor(Date.now() / 1000);
      const h = b64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'c2_kid_1' }));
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
        'businesses/shop_c2_demo',
        { id: 'shop_c2_demo', ownerUid: 'owner_c2', businessName: 'Katta Tea House', category: 'cafe', city: 'Pune' }
      ]
    ]);

    const geminiQueue: Array<{ status: number; text?: string }> = [
      // Attempt 1: stuffed draft -> rejected!
      { status: 200, text: 'Great chai and hot chai at Katta Tea House made chai unforgettable.' },
      // Attempt 2: clean grounded draft -> accepted!
      { status: 200, text: 'Fresh hot chai and prompt billing at Katta Tea House made my stop pleasant.' }
    ];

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
        return new Response(JSON.stringify({ access_token: 'mock_sa_c2', expires_in: 3600 }), { status: 200 });
      }
      if (urlStr.includes('generativelanguage.googleapis.com')) {
        const nxt = geminiQueue.shift() || { status: 500 };
        if (nxt.status !== 200) return new Response(JSON.stringify({ error: 'fail' }), { status: nxt.status });
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: nxt.text || '' }] } }] }),
          { status: 200 }
        );
      }
      if (urlStr.includes('firestore.googleapis.com')) {
        if (urlStr.includes(':commit')) {
          const writes = (JSON.parse(String(init?.body || '{}')).writes || []) as Array<any>;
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
          const filterVal = q?.where?.fieldFilter?.value?.stringValue;
          const filterField = q?.where?.fieldFilter?.field?.fieldPath;
          const results: Array<{ document: unknown }> = [];
          for (const [docPath, data] of fsDocs.entries()) {
            if (!docPath.startsWith(targetPrefix)) continue;
            if (filterField && filterVal && data[filterField] !== filterVal) continue;
            results.push({ document: toFs(docPath, data) });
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
        if (docMatch && (init?.method === 'POST' || init?.method === 'PATCH')) {
          const colOrDoc = decodeURIComponent(docMatch[1]);
          const reqUrl = new URL(urlStr);
          const docId = reqUrl.searchParams.get('documentId');
          const rel = docId ? `${colOrDoc}/${docId}` : colOrDoc;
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
      GEMINI_API_KEY: 'test_gemini_key'
    };

    try {
      const secretRawSentence = 'Fresh chai and quick billing without delay today.';
      const genRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/ai/review-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessId: 'shop_c2_demo',
            businessName: 'Katta Tea House',
            language: 'English',
            reviewLength: 'short',
            rating: 5,
            customerText: secretRawSentence
          })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(genRes.status, 200);
      const genJson = (await genRes.json()) as { attempts?: number };
      assert.equal(genJson.attempts, 2, 'Stuffed attempt 1 should be rejected and regenerated on attempt 2');

      // Verify zero raw customer text in shop_keyword_stats
      const kwDocs = Array.from(fsDocs.entries()).filter(([k]) => k.startsWith('shop_keyword_stats/'));
      assert.ok(kwDocs.length >= 1, 'Expected sharded shop_keyword_stats entries');
      for (const [, val] of kwDocs) {
        const serialized = JSON.stringify(val);
        assert.equal(serialized.includes(secretRawSentence), false, 'Raw customer text must NEVER be stored in keyword analytics');
        assert.equal(val.customerText, undefined);
      }

      // Owner keyword insights + Profile Suggestions
      const ownerToken = signJwt('owner_c2', 'owner@katta.test');
      const ownerKwRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/analytics/keywords?businessId=shop_c2_demo', {
          headers: { Authorization: `Bearer ${ownerToken}` }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(ownerKwRes.status, 200);
      const ownerKwJson = (await ownerKwRes.json()) as {
        topKeywords: Array<{ label: string; count: number; avgRating: number | null }>;
        profileSuggestions: { disclaimer: string; descriptionDraft: string };
      };
      assert.ok(ownerKwJson.topKeywords.length >= 1);
      assert.ok(ownerKwJson.profileSuggestions.disclaimer.toLowerCase().includes('no google ranking guarantee'));

      // Super Admin Keyword Analytics + stuffingHits + category curation
      const adminToken = signJwt('admin_uid', 'chakankarsai@gmail.com', { role: 'SUPER_ADMIN', admin: true });
      const putCatRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/keywords/categories', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ category: 'cafe', keywords: ['Tea / Chai', 'Coffee', 'Seating'] })
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(putCatRes.status, 200);

      const adminKwRes = await onRequest({
        request: new Request('https://qorbiqai.com/api/admin/keywords', {
          headers: { Authorization: `Bearer ${adminToken}` }
        }),
        env: baseEnv,
        params: {}
      });
      assert.equal(adminKwRes.status, 200);
      const adminKwJson = (await adminKwRes.json()) as {
        stuffingHits: number;
        keywords: unknown[];
        categoryKeywords: Array<{ category: string }>;
      };
      assert.equal(adminKwJson.stuffingHits, 1);
      assert.ok(adminKwJson.keywords.length >= 1);
      assert.ok(adminKwJson.categoryKeywords.some((c) => c.category === 'cafe'));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // Verify CustomerReviewPage chunk stays lightweight (<15 KB gzip)
  await test('Static audit: CustomerReviewPage keeps neutral question and never instructs "mention X"', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/pages/fresh-test/CustomerReviewPage.tsx'), 'utf8');
    assert.equal(src.includes('What did you order or use?'), true);
    assert.equal(/mention\s+[a-z]/i.test(src), false);
  });

  console.log(`\nPhase C2 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhaseC2Tests();
