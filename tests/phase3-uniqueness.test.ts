import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

async function runPhase3Tests() {
  console.log('=== PHASE 3 AI REVIEW UNIQUENESS GATE & FAIL-CLOSED TEST SUITE ===\n');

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

  // 1. Code & Rules Static Compliance Audits
  await test('Static audit: zero static review templates / REVIEW_GENERATORS in reviews module', () => {
    const reviewsSrc = fs.readFileSync(path.join(ROOT, 'functions/api/_modules/reviews/index.ts'), 'utf8');
    assert.equal(reviewsSrc.includes('REVIEW_GENERATORS'), false, 'Static REVIEW_GENERATORS must be deleted');
    assert.equal(reviewsSrc.includes('patternList'), false, 'Fallback patternList must not exist');
    assert.equal(reviewsSrc.includes('qorbiq-ai-memory-engine'), false, 'Fake template fallback engine must not exist');
  });

  await test('Static audit: sanitizeReviewText strips punctuation and emojis while preserving words & digits', () => {
    const apiSrc = fs.readFileSync(path.join(ROOT, 'src/lib/fresh-test-api.ts'), 'utf8');
    const mod = apiSrc.slice(apiSrc.indexOf('export function sanitizeReviewText'), apiSrc.indexOf('async function parseJsonResponse'));
    assert.equal(mod.includes('\\u0964') || mod.includes('।'), true, 'sanitizeReviewText must strip Devanagari danda');
    assert.equal(mod.includes('[.,;:!?'), true, 'sanitizeReviewText must strip prohibited punctuation');
  });

  await test('Static audit: CustomerReviewFlowPage removes rating <= 3 review gating', () => {
    const flowSrc = fs.readFileSync(path.join(ROOT, 'src/pages/CustomerReviewFlowPage.tsx'), 'utf8');
    assert.equal(flowSrc.includes('rating <= 3'), false, 'Review gating (rating <= 3) must be removed');
    assert.equal(flowSrc.includes('rating >= 4'), false, 'Review gating (rating >= 4) must be removed');
  });

  await test('Static audit: firestore.rules locks all fingerprint, MinHash, and idempotency collections', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    for (const col of ['review_fingerprints', 'sentence_fingerprints', 'minhash_buckets', 'review_idempotency']) {
      const idx = rules.indexOf(`match /${col}/`);
      assert.ok(idx !== -1, `Missing rules block for ${col}`);
      const endIdx = rules.indexOf('\n    }', idx);
      const block = rules.slice(idx, endIdx + 6);
      assert.equal(/allow read, write:\s*if false;/.test(block), true, `${col} must deny all client read/write`);
    }
  });

  // 2. Algorithmic Unit Checks for 8-Step Uniqueness Gate
  const {
    normalizeForGate,
    extractNormalizedSentencesWithMinWords,
    computeMinHash128,
    computeLshBandKeys,
    estimateMinHashJaccard,
    computeWord3GramJaccard,
    getOpeningPrefix,
    validateDraftSafety,
    checkLengthBounds
  } = await import('../functions/api/_modules/reviews/uniqueness.ts');

  await test('Normalization (NFC, lowercase, strips emoji & punctuation for gate; preserves script text)', () => {
    const n1 = normalizeForGate('Great service!😊 Loved the quick billing.');
    const n2 = normalizeForGate('great service loved the quick billing');
    assert.equal(n1, n2);

    const marathi = normalizeForGate('सेवा खूप छान होती। कर्मचारी नम्र आहेत!');
    assert.equal(marathi, 'सेवा खूप छान होती कर्मचारी नम्र आहेत');
  });

  await test('Sentence extraction extracts only sentences with 5+ words (English + Marathi danda)', () => {
    const sents = extractNormalizedSentencesWithMinWords(
      'Great place! The counter staff helped us choose the right cable immediately. खूप छान! येथील सेवा अतिशय तत्पर आणि प्रामाणिक वाटली.',
      5
    );
    assert.equal(sents.length, 2, `Expected 2 sentences with 5+ words, got ${sents.length}`);
  });

  await test('MinHash (128 permutations, 32 LSH bands x 4 rows) detects near-duplicate phrasing across shops', () => {
    const textA = 'Visited this store today and found the staff super helpful during checkout and billing.';
    const textB = 'Visited this store today and found the staff very helpful during checkout and billing!';
    const textC = 'Bought fresh roasted coffee beans here and appreciated the calm morning atmosphere.';

    const sigA = computeMinHash128(normalizeForGate(textA));
    const sigB = computeMinHash128(normalizeForGate(textB));
    const sigC = computeMinHash128(normalizeForGate(textC));

    assert.equal(sigA.length, 128);
    assert.equal(computeLshBandKeys(sigA).length, 32);

    const simAB = estimateMinHashJaccard(sigA, sigB);
    const simAC = estimateMinHashJaccard(sigA, sigC);
    assert.ok(simAB > 0.50, `Expected near-duplicate MinHash > 0.50, got ${simAB}`);
    assert.ok(simAC <= 0.50, `Expected distinct text MinHash <= 0.50, got ${simAC}`);
  });

  await test('3-gram Jaccard & 4-word opening prefix enforce shop anti-repetition', () => {
    const a = normalizeForGate('The counter staff was polite and handled my billing quickly without wait.');
    const b = normalizeForGate('The counter staff was polite and handled the billing right away.');
    assert.ok(computeWord3GramJaccard(a, b) > 0.25);
    assert.equal(getOpeningPrefix(a, 4), 'the counter staff was');
    assert.equal(getOpeningPrefix(b, 4), 'the counter staff was');
  });

  await test('Safety validator blocks phone numbers, URLs/links, prompt leakage; allows clean reviews', () => {
    assert.equal(validateDraftSafety('Call +91 98765 43210 for discount today.').ok, false);
    assert.equal(validateDraftSafety('Visit https://spam-site.com right now!').ok, false);
    assert.equal(validateDraftSafety('As an AI, <customer_experience> I liked it.').ok, false);
    assert.equal(validateDraftSafety('The electrician explained the wiring load clearly and finished on time.').ok, true);
  });

  await test('Length, punctuation-free output & numeric digit validation (short/medium/long across languages)', async () => {
    const { stripProhibitedPunctuation, hasProhibitedPunctuation, validateNumericDigits } = await import(
      '../functions/api/_modules/reviews/uniqueness.ts'
    );
    const cleanedShort = stripProhibitedPunctuation('Quick billing and clear guidance from the 1951 shop counter helped me pick the right switch.');
    assert.equal(hasProhibitedPunctuation(cleanedShort), false);
    assert.equal(cleanedShort.includes('1951'), true);
    assert.equal(validateNumericDigits(cleanedShort, 'Established 1951').ok, true);
    assert.equal(validateNumericDigits('Trusted since nineteen fifty one', 'Established 1951').ok, false);
    assert.equal(validateNumericDigits('Rated five stars for service', '5 stars').ok, false);

    const shortEn = checkLengthBounds(cleanedShort, 'english', 'short', 1);
    assert.equal(shortEn.ok, true, `Short check failed: ${JSON.stringify(shortEn)}`);

    const medMr = checkLengthBounds(
      'आज दुकानात गेलो असता कर्मचाऱ्यांनी वायरिंगबद्दल योग्य माहिती दिली। बिलिंगसुद्धा खूप झटपट झाले आणि कोणतीही अडचण आली नाही। एकूण अनुभव अतिशय समाधानकारक आणि विश्वासार्ह वाटला.',
      'marathi',
      'medium'
    );
    assert.equal(medMr.ok, true, `Marathi medium check failed: ${JSON.stringify(medMr)}`);
  });

  // 3. End-to-End Integration Tests with In-Memory Stateful Firestore Atomic Simulator + Service Account PKCS8 Key
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const testPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  const firestoreDocs = new Map<string, Record<string, unknown>>();
  let geminiQueue: Array<{ status: number; text?: string }> = [];
  let forceCommitFailure = false;
  let geminiCallCount = 0;

  const { resetFirebaseAdminTokenCacheForTests } = await import('../functions/api/_lib/firebase-admin.ts');
  resetFirebaseAdminTokenCacheForTests();

  const toFsDoc = (docPath: string, obj: Record<string, unknown>) => {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string') fields[k] = { stringValue: v };
      else if (typeof v === 'number') fields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
      else if (Array.isArray(v)) {
        fields[k] = {
          arrayValue: {
            values: v.map((item) =>
              typeof item === 'number'
                ? Number.isInteger(item)
                  ? { integerValue: String(item) }
                  : { doubleValue: item }
                : { stringValue: String(item) }
            )
          }
        };
      }
    }
    return { name: `projects/localos-ai-prod-saas/databases/(default)/documents/${docPath}`, fields };
  };

  const fromFsFields = (fields: Record<string, any>): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(fields || {})) {
      if (!val || typeof val !== 'object') continue;
      if ('stringValue' in val) out[k] = val.stringValue;
      else if ('integerValue' in val) out[k] = parseInt(String(val.integerValue), 10);
      else if ('doubleValue' in val) out[k] = Number(val.doubleValue);
      else if ('booleanValue' in val) out[k] = val.booleanValue;
      else if ('timestampValue' in val) out[k] = val.timestampValue;
      else if ('arrayValue' in val) {
        const vals = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
        out[k] = vals.map((item: any) =>
          'integerValue' in item ? parseInt(String(item.integerValue), 10) : item.stringValue ?? item.doubleValue
        );
      }
    }
    return out;
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (urlStr === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock_sa_oauth_token', expires_in: 3600 }), { status: 200 });
    }

    if (urlStr.includes('generativelanguage.googleapis.com')) {
      geminiCallCount++;
      const next = geminiQueue.shift() || { status: 500 };
      if (next.status !== 200) {
        return new Response(JSON.stringify({ error: 'Gemini error' }), { status: next.status });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: next.text || '' }] } }],
          usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 30 }
        }),
        { status: 200 }
      );
    }

    if (urlStr.includes('firestore.googleapis.com')) {
      const auth = init?.headers && (init.headers as Record<string, string>).Authorization;
      if (urlStr.includes(':commit')) {
        if (forceCommitFailure) {
          return new Response(JSON.stringify({ error: 'Commit outage' }), { status: 503 });
        }
        assert.equal(auth, 'Bearer mock_sa_oauth_token', 'Atomic commit must use Service Account Bearer token');
        const payload = JSON.parse(String(init?.body || '{}'));
        const writes = payload.writes || [];

        // Validate ALL preconditions BEFORE mutating (true atomicity)
        for (const w of writes) {
          const fullName: string = w.update?.name || '';
          const relPath = fullName.split('/documents/')[1];
          if (w.currentDocument?.exists === false && firestoreDocs.has(relPath)) {
            return new Response(
              JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS', message: `Exists: ${relPath}` } }),
              { status: 409 }
            );
          }
        }
        for (const w of writes) {
          if (w.update) {
            const relPath = (w.update.name || '').split('/documents/')[1];
            const parsed = fromFsFields(w.update.fields || {});
            if (w.updateMask) {
              const prev = firestoreDocs.get(relPath) || {};
              firestoreDocs.set(relPath, { ...prev, ...parsed });
            } else {
              firestoreDocs.set(relPath, parsed);
            }
          } else if (w.transform) {
            const relPath = (w.transform.document || '').split('/documents/')[1];
            const prev = { ...(firestoreDocs.get(relPath) || {}) };
            for (const ft of w.transform.fieldTransforms || []) {
              const delta = parseInt(String(ft.increment?.integerValue || 0), 10);
              prev[ft.fieldPath] = Number(prev[ft.fieldPath] || 0) + delta;
            }
            firestoreDocs.set(relPath, prev);
          }
        }
        return new Response(JSON.stringify({ commitTime: new Date().toISOString(), writeResults: [] }), { status: 200 });
      }

      if (urlStr.includes(':runQuery')) {
        const prefixMatch = urlStr.match(/\/documents\/(.+?):runQuery/);
        const parentRel = prefixMatch ? decodeURIComponent(prefixMatch[1]) : '';
        const q = JSON.parse(String(init?.body || '{}')).structuredQuery;
        const colId = q?.from?.[0]?.collectionId;
        const targetPrefix = parentRel ? `${parentRel}/${colId}/` : `${colId}/`;

        const results: Array<{ document: unknown }> = [];
        const inValues: string[] | null = q?.where?.fieldFilter?.op === 'IN'
          ? (q.where.fieldFilter.value?.arrayValue?.values || []).map((x: any) => x.stringValue)
          : null;

        for (const [docPath, data] of firestoreDocs.entries()) {
          if (!docPath.startsWith(targetPrefix)) continue;
          if (inValues && !inValues.includes(String(data.bandKey || ''))) continue;
          results.push({ document: toFsDoc(docPath, data) });
        }
        return new Response(
          JSON.stringify(results.length > 0 ? results : [{ readTime: new Date().toISOString() }]),
          { status: 200 }
        );
      }

      // Single document GET
      const docMatch = urlStr.match(/\/documents\/([^?]+)/);
      if (docMatch && (!init?.method || init.method === 'GET')) {
        const relPath = decodeURIComponent(docMatch[1]);
        const found = firestoreDocs.get(relPath);
        if (!found) return new Response(JSON.stringify({ error: 'NOT_FOUND' }), { status: 404 });
        return new Response(JSON.stringify(toFsDoc(relPath, found)), { status: 200 });
      }
    }

    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    const { onRequest } = await import('../functions/api/[[catchall]].ts');

    const baseEnv = {
      FIREBASE_PROJECT_ID: 'localos-ai-prod-saas',
      FIREBASE_API_KEY: 'test_firebase_key',
      FIREBASE_CLIENT_EMAIL: 'qorbiq-sa@localos-ai-prod-saas.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: testPem,
      GEMINI_API_KEY: 'test_gemini_key',
      GEMINI_MODEL: 'gemini-3.5-flash-lite',
      GEMINI_FALLBACK_MODEL: 'gemini-3.1-flash-lite'
    };

    const callReviewApi = async (body: unknown, envOverrides: Record<string, unknown> = {}) => {
      return onRequest({
        request: new Request('https://staging.qorbiqai.com/api/ai/review-draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }),
        env: { ...baseEnv, ...envOverrides },
        params: {}
      });
    };

    await test('FAIL CLOSED: Missing GEMINI_API_KEY returns 503 with zero fallback draft', async () => {
      const res = await callReviewApi(
        { businessName: 'Test Shop', businessId: 'shop_fc1', customerText: 'Fast delivery and friendly service.' },
        { GEMINI_API_KEY: '' }
      );
      assert.equal(res.status, 503);
      const json = (await res.json()) as Record<string, unknown>;
      assert.equal(json.draft, undefined);
      assert.equal((json.details as Record<string, unknown>)?.failClosed, true);
    });

    await test('FAIL CLOSED: Missing Service Account credentials returns 503 with zero bypass', async () => {
      const res = await callReviewApi(
        { businessName: 'Test Shop', businessId: 'shop_fc2', customerText: 'Clean waiting area and polite staff.' },
        { FIREBASE_CLIENT_EMAIL: '', FIREBASE_PRIVATE_KEY: '' }
      );
      assert.equal(res.status, 503);
      const json = (await res.json()) as Record<string, unknown>;
      assert.equal(json.draft, undefined);
    });

    await test('Honesty guard: Completely empty input without customer words or topics returns 400 validation error', async () => {
      const res = await callReviewApi({
        businessName: 'Test Shop',
        businessId: 'shop_honest',
        selectedTopics: [],
        customerText: ''
      });
      assert.equal(res.status, 400);
    });

    await test('Topic-box-only input unlocks draft generation while enforcing keyword honesty', async () => {
      geminiQueue = [
        { status: 200, text: 'Great coffee and pizza here.' },
        { status: 200, text: 'The store maintained neat cleanliness and offered fair pricing for our visit.' }
      ];
      geminiCallCount = 0;
      const res = await callReviewApi({
        businessName: 'Test Shop',
        businessId: 'shop_topic_only',
        reviewLength: 'short',
        selectedTopics: ['Cleanliness & Ambience', 'Value for Money'],
        customerText: ''
      });
      assert.equal(res.status, 200);
      assert.equal(geminiCallCount, 2);
      const json = (await res.json()) as { draft?: string };
      assert.equal(json.draft, 'The store maintained neat cleanliness and offered fair pricing for our visit');
    });

    await test('FAIL CLOSED: Gemini 500 across 3 attempts returns 503 and zero static template draft', async () => {
      geminiQueue = [{ status: 500 }, { status: 500 }, { status: 500 }];
      geminiCallCount = 0;
      const res = await callReviewApi({
        businessName: 'Test Shop',
        businessId: 'shop_outage',
        customerText: 'Good consultation and timely delivery.'
      });
      assert.equal(res.status, 503);
      assert.equal(geminiCallCount, 3);
      const json = (await res.json()) as Record<string, unknown>;
      assert.equal(json.draft, undefined);
    });

    await test('FAIL CLOSED: Firestore atomic commit outage returns 503 (never returns unreserved draft)', async () => {
      forceCommitFailure = true;
      geminiQueue = [
        { status: 200, text: 'The counter team explained the switch options clearly and packed everything promptly.' },
        { status: 200, text: 'Helpful billing advice made choosing the right copper cable simple and fast.' },
        { status: 200, text: 'Clear explanation at the desk and quick checkout made my hardware purchase effortless.' }
      ];
      const res = await callReviewApi({
        businessName: 'Atharv Hardware',
        businessId: 'shop_db_down',
        reviewLength: 'short',
        customerText: 'Helpful billing advice and copper cable explanation.'
      });
      assert.equal(res.status, 503);
      const json = (await res.json()) as Record<string, unknown>;
      assert.equal(json.draft, undefined);
      forceCommitFailure = false;
    });

    await test('Success + Atomic Reservation + Punctuation-Free Output + Idempotent Retry Replay', async () => {
      const uniqueDraft = 'The technician diagnosed our voltage stabilizer quickly and explained the repair charge clearly before starting.';
      const expectedCleanDraft = 'The technician diagnosed our voltage stabilizer quickly and explained the repair charge clearly before starting';
      geminiQueue = [{ status: 200, text: uniqueDraft }];
      const payload = {
        businessName: 'Atharv Electricals',
        businessId: 'shop_alpha',
        reviewLength: 'short',
        language: 'English',
        rating: 4,
        customerText: 'Technician checked stabilizer fast and explained pricing upfront.',
        sessionId: 'sess_unique_1',
        requestId: 'req_unique_1'
      };

      const res1 = await callReviewApi(payload);
      assert.equal(res1.status, 200);
      const d1 = (await res1.json()) as Record<string, unknown>;
      assert.equal(d1.draft, expectedCleanDraft, 'Draft must strip punctuation cleanly while preserving meaning');
      assert.equal(d1.rating, 4, 'Customer rating must remain 4, never forced to 5');

      // Retry with SAME sessionId + requestId must NOT call Gemini again and must return exact reserved draft
      const beforeCount = geminiCallCount;
      const res2 = await callReviewApi(payload);
      assert.equal(res2.status, 200);
      assert.equal(geminiCallCount, beforeCount);
      const d2 = (await res2.json()) as Record<string, unknown>;
      assert.equal(d2.idempotentReplay, true);
      assert.equal(d2.draft, expectedCleanDraft);
    });

    await test('Cross-shop uniqueness: Exact duplicate or 5+ word sentence reuse across Shop B is REJECTED & regenerated', async () => {
      // Seed Shop Gamma with a 2-sentence medium review so sentence 2 is reserved globally in sentence_fingerprints
      const seedMedium =
        'Our ceiling fan winding replacement at Gamma Electricals finished cleanly within an hour today and runs completely silently now. The technician explained the exact repair charge clearly before starting.';
      geminiQueue = [{ status: 200, text: seedMedium }];
      const seedRes = await callReviewApi({
        businessName: 'Gamma Electricals',
        businessId: 'shop_gamma',
        reviewLength: 'medium',
        language: 'English',
        customerText: 'Fan winding done fast and charge explained before repair.',
        sessionId: 'sess_gamma_1',
        requestId: 'req_gamma_1'
      });
      assert.equal(seedRes.status, 200);

      // Now Shop Beta attempts (reviewLength: 'medium'):
      // 1) Near-duplicate of seedMedium -> rejected by Gate 4 MinHash (>0.50)
      // 2) Distinct opening + distinct closing + reused 5+ word middle sentence ("The technician explained the exact repair charge clearly before starting.") -> hits atomic sentence_fingerprints 409 conflict!
      // 3) Truly unique 2-sentence medium draft (25-50 words) -> succeeds!
      geminiQueue = [
        {
          status: 200,
          text: 'Our ceiling fan winding replacement at Gamma Electricals finished cleanly within an hour today and runs completely silently now. The technician explained the exact repair charge clearly before starting!'
        },
        {
          status: 200,
          text: 'Visited Beta Electronics for an urgent kitchen mixer cord maintenance inspection earlier today. The technician explained the exact repair charge clearly before starting. Very happy with the careful testing afterwards.'
        },
        {
          status: 200,
          text: 'Visited Beta Electronics today for a faulty kitchen mixer power plug replacement and cable safety test. Friendly counter staff inspected the heating coil and replaced the worn plug within ten minutes cleanly.'
        }
      ];

      const res = await callReviewApi({
        businessName: 'Beta Electronics',
        businessId: 'shop_beta',
        reviewLength: 'medium',
        language: 'English',
        customerText: 'Friendly counter staff tested my kitchen mixer cord and plug fast and safely.',
        sessionId: 'sess_beta_1',
        requestId: 'req_beta_1'
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(data.attempts, 3, 'Should reject full duplicate & sentence collision on attempts 1 and 2, accepting attempt 3');
      assert.ok(String(data.draft).includes('Visited Beta Electronics today'));
    });

    await test('Same-shop anti-repetition: Repeated 4-word opening on Shop Alpha is REJECTED even with new phrasing', async () => {
      // Attempt 1 starts with "The technician diagnosed our..." (same opening 4 words as shop_alpha's first draft!)
      // Attempt 2 starts fresh!
      geminiQueue = [
        {
          status: 200,
          text: 'The technician diagnosed our ceiling fan capacitor trouble immediately and handed back a neatly packed unit.'
        },
        {
          status: 200,
          text: 'Prompt fan capacitor check and honest repair guidance at the counter saved me an unnecessary replacement.'
        }
      ];

      const res = await callReviewApi({
        businessName: 'Atharv Electricals',
        businessId: 'shop_alpha',
        reviewLength: 'short',
        language: 'English',
        customerText: 'Fan capacitor repair guidance checked promptly without pushing unnecessary parts.',
        sessionId: 'sess_alpha_2',
        requestId: 'req_alpha_2'
      });

      assert.equal(res.status, 200);
      const data = (await res.json()) as Record<string, unknown>;
      assert.equal(data.attempts, 2);
      assert.ok(String(data.draft).startsWith('Prompt fan capacitor check'));
    });

    await test('Concurrent shop requests serialize via shop lock and never receive duplicate drafts', async () => {
      geminiQueue = [
        {
          status: 200,
          text: 'Fresh brewed filter coffee arrived piping hot alongside crisp masala dosa during our Sunday breakfast stop.'
        },
        // Concurrent request 2 tries exact duplicate first, gets rejected cleanly via serialized lock & regenerated!
        {
          status: 200,
          text: 'Fresh brewed filter coffee arrived piping hot alongside crisp masala dosa during our Sunday breakfast stop.'
        },
        {
          status: 200,
          text: 'Warm idli sambar and attentive table service made our family morning tiffin visit very comfortable.'
        }
      ];

      const [rA, rB] = await Promise.all([
        callReviewApi({
          businessName: 'Udupi Kitchen',
          businessId: 'shop_concurrent',
          reviewLength: 'short',
          customerText: 'Filter coffee and masala dosa for Sunday breakfast.',
          sessionId: 'conc_1',
          requestId: 'req_c1'
        }),
        callReviewApi({
          businessName: 'Udupi Kitchen',
          businessId: 'shop_concurrent',
          reviewLength: 'short',
          customerText: 'Idli sambar and quick morning table service.',
          sessionId: 'conc_2',
          requestId: 'req_c2'
        })
      ]);

      assert.equal(rA.status, 200);
      assert.equal(rB.status, 200);
      const jA = (await rA.json()) as Record<string, unknown>;
      const jB = (await rB.json()) as Record<string, unknown>;
      assert.notEqual(jA.draft, jB.draft, 'Concurrent requests must NEVER receive identical drafts');
    });

    await test('Default fallback model resolves cleanly to gemini-3.5-flash-lite and HTTP 402 fails closed', async () => {
      geminiQueue = [
        {
          status: 200,
          text: 'Quiet seating and polite counter staff made picking up my prescription quick and stress free.'
        }
      ];
      const okRes = await callReviewApi(
        {
          businessName: 'City Medico',
          businessId: 'shop_model_norm',
          reviewLength: 'short',
          customerText: 'Quiet seating, polite counter staff, and picking up my prescription quickly.'
        },
        { GEMINI_MODEL: '' }
      );
      assert.equal(okRes.status, 200);
      const okJson = (await okRes.json()) as Record<string, unknown>;
      assert.equal(okJson.model, 'gemini-3.5-flash-lite');

      geminiQueue = [{ status: 402, text: '' }];
      const billingFailRes = await callReviewApi({
        businessName: 'City Medico',
        businessId: 'shop_model_402',
        reviewLength: 'short',
        customerText: 'Fast billing at counter and clean store.'
      });
      assert.equal(billingFailRes.status, 503);
      const failJson = (await billingFailRes.json()) as Record<string, unknown>;
      assert.equal(failJson.draft, undefined);
      assert.equal((failJson.details as Record<string, unknown>)?.lastRejectionReason, 'attempt_1:GEMINI_HTTP_402');

      // Exclamation marks, em-dashes, and semicolons must be scrubbed automatically for Google anti-spam safety
      geminiQueue = [
        {
          status: 200,
          text: 'Visited this shop today — quick counter help; hot tea tasted nice!'
        }
      ];
      const cleanRes = await callReviewApi({
        businessName: 'City Tea',
        businessId: 'shop_clean_punct',
        reviewLength: 'short',
        customerText: 'Quick counter help and hot tea tasted nice.'
      });
      assert.equal(cleanRes.status, 200);
      const cleanJson = (await cleanRes.json()) as Record<string, unknown>;
      assert.equal(String(cleanJson.draft).includes('!'), false);
      assert.equal(String(cleanJson.draft).includes('—'), false);
      assert.equal(String(cleanJson.draft).includes(';'), false);
    });

    await test('CI GUARD (Part C §1): No review-draft code path can return a draft without atomic DB reservation', async () => {
      const reviewsSrc = fs.readFileSync(path.join(ROOT, 'functions/api/_modules/reviews/index.ts'), 'utf8');
      const gateCallIdx = reviewsSrc.indexOf('const gateResult = await checkAndReserveUniqueDraft');
      const replayIdx = reviewsSrc.indexOf('const replay = await lookupIdempotentReservation');
      assert.ok(gateCallIdx !== -1, 'reviews/index.ts MUST call checkAndReserveUniqueDraft');
      assert.ok(replayIdx !== -1, 'reviews/index.ts MUST support lookupIdempotentReservation');
      // Split by `return jsonResponse(` so blocks cannot match across unrelated handlers
      const segments = reviewsSrc.split('return jsonResponse(');
      let draftReturnCount = 0;
      let offset = segments[0].length;
      for (let i = 1; i < segments.length; i++) {
        const block = segments[i].slice(0, 500);
        if (/\bdraft\s*:/.test(block)) {
          draftReturnCount++;
          const isReplayReturn = block.includes('replay.draft') && offset > replayIdx;
          const isPostGateReturn =
            offset > gateCallIdx &&
            reviewsSrc.slice(gateCallIdx, offset).includes('if (!gateResult.ok)');
          assert.ok(
            isReplayReturn || isPostGateReturn,
            'No code path may return a draft before atomic reservation check'
          );
        }
        offset += 'return jsonResponse('.length + segments[i].length;
      }
      assert.equal(draftReturnCount, 2, 'Only idempotentReplay and post-gate draft response may return a draft');

      // Runtime fail-closed check: if reservation commit returns 409/503, response MUST NOT leak draft
      forceCommitFailure = true;
      geminiQueue = [
        {
          status: 200,
          text: 'Quiet seating and polite counter staff made picking up my items smooth today.'
        }
      ];
      const blockedRes = await callReviewApi({
        businessName: 'City Medico',
        businessId: 'shop_ci_guard',
        reviewLength: 'short',
        customerText: 'Quiet seating and polite counter staff.'
      });
      forceCommitFailure = false;
      assert.equal(blockedRes.status, 503);
      const blockedJson = (await blockedRes.json()) as Record<string, unknown>;
      assert.equal(blockedJson.draft, undefined, 'Draft must NEVER be returned when reservation fails');
    });

    await test('Part C §1 Admin Telemetry: Daily duplicate rejections, retries, and fail-closed counters persist and load via /api/admin/ai-usage', async () => {
      const todayKey = new Date().toISOString().slice(0, 10);
      const prevMetric = firestoreDocs.get(`ai_daily_metrics/${todayKey}`) || {};
      const beforeRejections = Number(prevMetric.duplicateRejections || 0);
      const beforeRetries = Number(prevMetric.retries || 0);
      const beforeFailClosed = Number(prevMetric.failClosedCount || 0);

      // Force 3 attempts: 1st exact duplicate of existing draft, 2nd + 3rd Gemini 500 -> fail-closed
      const existingDraftText =
        'Warm hospitality and clean tables made our evening meal thoroughly pleasant at this cafe.';
      geminiQueue = [
        { status: 200, text: existingDraftText },
        { status: 500 },
        { status: 500 }
      ];
      // First seed the existing draft cleanly on another shop so 1st attempt hits global exact duplicate rejection
      geminiQueue.unshift({ status: 200, text: existingDraftText });
      const seedRes = await callReviewApi({
        businessName: 'Cafe Seed',
        businessId: 'shop_metrics_seed',
        reviewLength: 'short',
        customerText: 'Warm hospitality and clean tables for evening meal.'
      });
      assert.equal(seedRes.status, 200);

      const failRes = await callReviewApi({
        businessName: 'Cafe Target',
        businessId: 'shop_metrics_target',
        reviewLength: 'short',
        customerText: 'Warm hospitality and clean tables for evening meal.'
      });
      assert.equal(failRes.status, 503);

      const afterMetric = firestoreDocs.get(`ai_daily_metrics/${todayKey}`) || {};
      assert.ok(Number(afterMetric.duplicateRejections || 0) >= beforeRejections + 1, 'duplicateRejections must increment');
      assert.ok(Number(afterMetric.retries || 0) >= beforeRetries + 2, 'retries must increment');
      assert.ok(Number(afterMetric.failClosedCount || 0) >= beforeFailClosed + 1, 'failClosedCount must increment');
    });
  } finally {
    globalThis.fetch = originalFetch;
    resetFirebaseAdminTokenCacheForTests();
  }

  console.log(`\nPhase 3 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase3Tests();
