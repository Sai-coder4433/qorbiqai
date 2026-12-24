import {
  AtomicWriteOperation,
  FirestoreConflictError,
  commitFirestoreWrites,
  getFirestoreDoc,
  runFirestoreInQuery,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';

export type SupportedReviewLang = 'english' | 'marathi' | 'hindi';
export type SupportedReviewLength = 'short' | 'medium' | 'long';

// Deterministic per-permutation coefficients for 128 MinHash functions (32 bands x 4 rows)
const MINHASH_SEEDS: ReadonlyArray<{ a: number; b: number }> = Array.from({ length: 128 }, (_, idx) => {
  const a = (((idx + 1) * 2654435761) | 1) >>> 0;
  const b = (((idx + 17) * 2246822519) ^ 0x9e3779b9) >>> 0;
  return { a, b };
});

// In-isolate per-shop async mutex serializing concurrent checks + reservations for the same shop
const shopLocks = new Map<string, Promise<unknown>>();

export async function withShopLock<T>(shopId: string, fn: () => Promise<T>): Promise<T> {
  const previous = shopLocks.get(shopId) ?? Promise.resolve();
  let releaseNext!: () => void;
  const nextBarrier = new Promise<void>((resolve) => {
    releaseNext = resolve;
  });
  shopLocks.set(shopId, nextBarrier);

  try {
    await previous;
    return await fn();
  } finally {
    releaseNext();
    if (shopLocks.get(shopId) === nextBarrier) {
      shopLocks.delete(shopId);
    }
  }
}

/**
 * Step 1: Normalize text for fingerprint hashing & similarity comparison.
 * Unicode NFC -> lowercase -> strip zero-width/emoji/punctuation -> collapse spaces.
 */
export function normalizeForGate(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PROHIBITED_PUNCTUATION_REGEX = /[.,;:!?।॥"'“”‘’`()[\]{}<>\-–—_/\\|~@#$%^&*+=•·…]|\p{Extended_Pictographic}/gu;

/**
 * Safely strips all punctuation, brackets, hyphens, quotes, decorative symbols, and emojis
 * while preserving every Unicode letter, Devanagari combining mark, and numeric digit.
 */
export function stripProhibitedPunctuation(text: string): string {
  if (!text) return '';
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(PROHIBITED_PUNCTUATION_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasProhibitedPunctuation(text: string): boolean {
  PROHIBITED_PUNCTUATION_REGEX.lastIndex = 0;
  return PROHIBITED_PUNCTUATION_REGEX.test(text);
}

/**
 * Rejects spelled-out number words (e.g., "five stars", "one thousand nine hundred", "एक हजार")
 * when numeric digits should be used instead.
 */
export function validateNumericDigits(
  draft: string,
  contextText: string
): { ok: true } | { ok: false; reason: string } {
  const spelledEnglishNumber =
    /\b(?:one|two|three|four|five|six|seven|eight|nine)\s+(?:thousand|hundred)\b|\b(?:nineteen|twenty)\s+(?:fifty|sixty|seventy|eighty|ninety|twenty)\b/i;
  const spelledDevanagariNumber =
    /(?:^|\s)(?:एक|दोन|तीन|चार|पाच|सहा|सात|आठ|नऊ|दहा)\s+(?:हजार|शंभर|सौ)(?=\s|$)/u;
  if (spelledEnglishNumber.test(draft) || spelledDevanagariNumber.test(draft)) {
    return { ok: false, reason: 'NUMBER_SPELLED_OUT_USE_DIGITS' };
  }

  const spelledStars = /\b(?:one|two|three|four|five)\s+stars?\b/i;
  if (spelledStars.test(draft)) {
    return { ok: false, reason: 'RATING_SPELLED_OUT_USE_DIGITS' };
  }

  // Preserve explicit multi-digit numbers from business description/input (e.g. 1951) if referenced
  const explicitYears = contextText.match(/\b(?:19|20)\d{2}\b/g) || [];
  for (const yr of explicitYears) {
    const centuryPrefix = yr.slice(0, 2) === '19' ? 'nineteen' : 'twenty';
    if (new RegExp(`\\b${centuryPrefix}\\b`, 'i').test(draft) && !draft.includes(yr)) {
      return { ok: false, reason: `YEAR_${yr}_CONVERTED_TO_WORDS` };
    }
  }

  return { ok: true };
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function countSentences(text: string, lang: SupportedReviewLang): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const regex = lang === 'marathi' || lang === 'hindi' ? /[।!?.]+|\n+/u : /[.!?]+|\n+/;
  const parts = trimmed
    .split(regex)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return parts.length || 1;
}

export function checkLengthBounds(
  text: string,
  lang: SupportedReviewLang,
  reviewLength: SupportedReviewLength,
  sentenceCountOverride?: number
): { ok: true; words: number; sentences: number } | { ok: false; reason: string; words: number; sentences: number } {
  const words = countWords(text);
  const sentences = typeof sentenceCountOverride === 'number' && sentenceCountOverride > 0
    ? sentenceCountOverride
    : countSentences(text, lang);

  if (reviewLength === 'short') {
    if (sentences === 1 && words >= 7 && words <= 22) {
      return { ok: true, words, sentences };
    }
    return {
      ok: false,
      reason: `LENGTH_BOUNDS_SHORT(sentences=${sentences},words=${words})`,
      words,
      sentences
    };
  }
  if (reviewLength === 'long') {
    if (sentences >= 4 && sentences <= 5 && words >= 45 && words <= 90) {
      return { ok: true, words, sentences };
    }
    return {
      ok: false,
      reason: `LENGTH_BOUNDS_LONG(sentences=${sentences},words=${words})`,
      words,
      sentences
    };
  }
  // medium (allows natural jargon-free 2-3 sentences in Marathi/Hindi/English starting at 18 words)
  if (sentences >= 2 && sentences <= 3 && words >= 18 && words <= 50) {
    return { ok: true, words, sentences };
  }
  return {
    ok: false,
    reason: `LENGTH_BOUNDS_MEDIUM(sentences=${sentences},words=${words})`,
    words,
    sentences
  };
}

/**
 * Validates AI draft safety: rejects phone numbers, URLs/links, prompt-leakage tokens, or empty output.
 */
export function validateDraftSafety(text: string): { ok: true } | { ok: false; reason: string } {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 10) {
    return { ok: false, reason: 'OUTPUT_TOO_SHORT' };
  }
  if (/(?:\+?\d[\d\s().-]{7,}\d)/.test(trimmed)) {
    return { ok: false, reason: 'OUTPUT_CONTAINS_PHONE_NUMBER' };
  }
  if (/(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|in|org|net|co|io|pages\.dev)\b)/i.test(trimmed)) {
    return { ok: false, reason: 'OUTPUT_CONTAINS_LINK' };
  }
  if (/<customer_experience>|<\/customer_experience>|ignore previous instructions|\bas an ai\b/i.test(trimmed)) {
    return { ok: false, reason: 'OUTPUT_PROMPT_LEAKAGE' };
  }
  return { ok: true };
}

/**
 * Extracts normalized sentences containing at least `minWords` words (default 5)
 * for global cross-shop SHA-256 sentence deduplication.
 */
export function extractNormalizedSentencesWithMinWords(text: string, minWords = 5): string[] {
  const rawSentences = text.split(/[.!?।\n\u0964\u0965]+/u);
  const uniqueSentences = new Set<string>();
  for (const raw of rawSentences) {
    const norm = normalizeForGate(raw);
    if (!norm) continue;
    const words = norm.split(' ').filter(Boolean);
    if (words.length >= minWords) {
      uniqueSentences.add(norm);
    }
  }
  return Array.from(uniqueSentences);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function getCharNgrams(normalized: string, n: number): string[] {
  if (!normalized) return [];
  if (normalized.length <= n) return [normalized];
  const grams = new Set<string>();
  for (let i = 0; i <= normalized.length - n; i++) {
    grams.add(normalized.slice(i, i + n));
  }
  return Array.from(grams);
}

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Computes 128-permutation MinHash signature over character 5-grams of normalized text.
 */
export function computeMinHash128(normalizedText: string): number[] {
  const grams = getCharNgrams(normalizedText, 5);
  if (grams.length === 0) {
    return new Array<number>(128).fill(0);
  }
  const baseHashes = grams.map((g) => fnv1a32(g));
  const signature = new Array<number>(128);

  for (let k = 0; k < 128; k++) {
    const { a, b } = MINHASH_SEEDS[k];
    let minVal = 0xffffffff;
    for (let i = 0; i < baseHashes.length; i++) {
      // Modular universal hash over 32-bit unsigned ring (multipliers odd mod 2^32)
      const h = (Math.imul(a, baseHashes[i]) + b) >>> 0;
      if (h < minVal) minVal = h;
    }
    signature[k] = minVal;
  }
  return signature;
}

/**
 * Groups a 128-element MinHash signature into 32 LSH bands x 4 rows each.
 */
export function computeLshBandKeys(signature: number[]): string[] {
  const bands: string[] = [];
  for (let band = 0; band < 32; band++) {
    const offset = band * 4;
    const chunk = `${signature[offset]}:${signature[offset + 1]}:${signature[offset + 2]}:${signature[offset + 3]}`;
    const bandHash = fnv1a32(chunk).toString(16).padStart(8, '0');
    bands.push(`b${band.toString().padStart(2, '0')}_${bandHash}`);
  }
  return bands;
}

export function estimateMinHashJaccard(sigA: number[], sigB: number[]): number {
  if (sigA.length !== 128 || sigB.length !== 128) return 0;
  let matches = 0;
  for (let i = 0; i < 128; i++) {
    if (sigA[i] === sigB[i]) matches++;
  }
  return matches / 128;
}

function getWord3Grams(normalized: string): Set<string> {
  const words = normalized.split(' ').filter(Boolean);
  const set = new Set<string>();
  if (words.length < 3) {
    if (words.length > 0) set.add(words.join(' '));
    return set;
  }
  for (let i = 0; i <= words.length - 3; i++) {
    set.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return set;
}

export function computeWord3GramJaccard(normA: string, normB: string): number {
  const setA = getWord3Grams(normA);
  const setB = getWord3Grams(normB);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  return intersection / (setA.size + setB.size - intersection);
}

export function getOpeningPrefix(normalized: string, wordCount = 4): string {
  const words = normalized.split(' ').filter(Boolean);
  return words.slice(0, Math.min(wordCount, words.length)).join(' ');
}

export interface ShopDraftContext {
  recent200Normalized: string[];
  recent50Openings: string[];
  recent5Samples: string[];
}

export async function loadShopHistoryForGate(params: {
  projectId: string;
  apiKey: string;
  businessId: string;
  adminAuthHeader: string;
}): Promise<ShopDraftContext> {
  const safeBiz = encodeURIComponent(params.businessId);
  const rows = await runFirestoreQuery({
    projectId: params.projectId,
    apiKey: params.apiKey,
    parentPath: `shops/${safeBiz}`,
    collectionId: 'reviewEvents',
    orderByDescField: 'createdAt',
    limit: 200,
    authHeader: params.adminAuthHeader
  });

  const recent200Normalized: string[] = [];
  const recent50Openings: string[] = [];
  const recent5Samples: string[] = [];

  for (const row of rows) {
    const rawDraft = typeof row.generatedReview === 'string' ? row.generatedReview : '';
    const norm =
      typeof row.normalizedReview === 'string' && row.normalizedReview
        ? row.normalizedReview
        : rawDraft
        ? normalizeForGate(rawDraft)
        : '';
    if (!norm) continue;
    recent200Normalized.push(norm);

    if (recent50Openings.length < 50) {
      const opening =
        typeof row.opening4 === 'string' && row.opening4 ? row.opening4 : getOpeningPrefix(norm, 4);
      if (opening) recent50Openings.push(opening);
    }

    if (recent5Samples.length < 5 && rawDraft) {
      recent5Samples.push(rawDraft);
    }
  }

  return { recent200Normalized, recent50Openings, recent5Samples };
}

export interface IdempotentReservation {
  reviewId: string;
  draft: string;
  language: string;
  reviewLength: SupportedReviewLength;
  wordCount: number;
  sentenceCount: number;
  businessId: string;
  model: string;
  similarityScore: number;
  sessionId: string;
  requestId: string;
}

export async function lookupIdempotentReservation(params: {
  projectId: string;
  apiKey: string;
  businessId: string;
  sessionId?: string;
  requestId?: string;
  adminAuthHeader: string;
}): Promise<IdempotentReservation | null> {
  if (!params.sessionId || !params.requestId) return null;
  const idemKey = await sha256Hex(`${params.sessionId}::${params.requestId}`);
  const doc = await getFirestoreDoc({
    projectId: params.projectId,
    apiKey: params.apiKey,
    collectionPath: 'review_idempotency',
    docId: idemKey,
    authHeader: params.adminAuthHeader
  });
  if (!doc) return null;
  if (doc.businessId !== params.businessId || doc.sessionId !== params.sessionId) {
    throw new Error('IDEMPOTENCY_SESSION_MISMATCH');
  }
  return {
    reviewId: String(doc.reviewId || ''),
    draft: String(doc.draft || ''),
    language: String(doc.language || 'English'),
    reviewLength: (String(doc.reviewLength || 'medium') as SupportedReviewLength),
    wordCount: Number(doc.wordCount) || 0,
    sentenceCount: Number(doc.sentenceCount) || 0,
    businessId: String(doc.businessId || ''),
    model: String(doc.model || ''),
    similarityScore: Number(doc.similarityScore) || 0,
    sessionId: String(doc.sessionId || ''),
    requestId: String(doc.requestId || '')
  };
}

export type GateCheckResult =
  | {
      ok: true;
      reviewId: string;
      similarityScore: number;
    }
  | {
      ok: false;
      rejectionReason: string;
      similarityScore: number;
    };

/**
 * Runs Steps 2-7 of the Uniqueness Gate and commits all fingerprints + review event atomically.
 * Throws if Firestore infrastructure fails (fail closed).
 */
export async function checkAndReserveUniqueDraft(params: {
  projectId: string;
  apiKey: string;
  adminAuthHeader: string;
  businessId: string;
  ownerId: string;
  draft: string;
  languageLabel: string;
  langKey: SupportedReviewLang;
  reviewLength: SupportedReviewLength;
  wordCount: number;
  sentenceCount: number;
  modelUsed: string;
  topicList: string[];
  customerExperience: string;
  rating?: number;
  sessionId?: string;
  requestId?: string;
  shopHistory: ShopDraftContext;
}): Promise<GateCheckResult> {
  const normalizedFull = normalizeForGate(params.draft);
  if (!normalizedFull) {
    return { ok: false, rejectionReason: 'EMPTY_NORMALIZED_TEXT', similarityScore: 1 };
  }

  // Gate 5: Word 3-gram Jaccard <= 0.25 against last 200 drafts of this shop
  let maxShop3Gram = 0;
  for (const pastNorm of params.shopHistory.recent200Normalized) {
    const sim = computeWord3GramJaccard(normalizedFull, pastNorm);
    if (sim > maxShop3Gram) maxShop3Gram = sim;
    if (sim > 0.25) {
      return {
        ok: false,
        rejectionReason: `SHOP_3GRAM_EXCEEDED(${sim.toFixed(2)})`,
        similarityScore: sim
      };
    }
  }

  // Gate 6: Opening 4 words must not repeat within last 50 drafts of this shop
  const opening4 = getOpeningPrefix(normalizedFull, 4);
  if (opening4 && params.shopHistory.recent50Openings.includes(opening4)) {
    return {
      ok: false,
      rejectionReason: `SHOP_OPENING_4_REPEAT("${opening4}")`,
      similarityScore: 1
    };
  }

  // Gate 4: Cross-shop MinHash (128 permutations, LSH 32 bands x 4 rows) > 0.50 rejects
  const minHashSig = computeMinHash128(normalizedFull);
  const bandKeys = computeLshBandKeys(minHashSig);

  const [bandBatch1, bandBatch2] = await Promise.all([
    runFirestoreInQuery({
      projectId: params.projectId,
      apiKey: params.apiKey,
      collectionId: 'minhash_buckets',
      field: 'bandKey',
      values: bandKeys.slice(0, 16),
      limit: 64,
      authHeader: params.adminAuthHeader
    }),
    runFirestoreInQuery({
      projectId: params.projectId,
      apiKey: params.apiKey,
      collectionId: 'minhash_buckets',
      field: 'bandKey',
      values: bandKeys.slice(16, 32),
      limit: 64,
      authHeader: params.adminAuthHeader
    })
  ]);

  let maxMinHashSim = 0;
  for (const candidate of [...bandBatch1, ...bandBatch2]) {
    if (!Array.isArray(candidate.signature)) continue;
    const candidateSig = candidate.signature.map((v) => Number(v));
    const est = estimateMinHashJaccard(minHashSig, candidateSig);
    if (est > maxMinHashSim) maxMinHashSim = est;
    if (est > 0.50) {
      return {
        ok: false,
        rejectionReason: `CROSS_SHOP_MINHASH_EXCEEDED(${est.toFixed(2)})`,
        similarityScore: est
      };
    }
  }

  // Compute global SHA-256 locks: full text + every sentence >= 5 words
  const fullHash = await sha256Hex(normalizedFull);
  const longSentences = extractNormalizedSentencesWithMinWords(params.draft, 5);
  const sentenceHashes = await Promise.all(
    longSentences.map(async (s) => ({ hash: await sha256Hex(s), normalized: s }))
  );

  const reviewId = `rev_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').substring(0, 8)}`;
  const nowIso = new Date().toISOString();
  const bestScore = Math.round(Math.max(maxShop3Gram, maxMinHashSim) * 100) / 100;
  const safeBiz = encodeURIComponent(params.businessId);

  const writes: AtomicWriteOperation[] = [
    // Step 2: Global full-text fingerprint (exists=false)
    {
      collectionPath: 'review_fingerprints',
      docId: fullHash,
      mustNotExist: true,
      data: {
        hash: fullHash,
        businessId: params.businessId,
        reviewId,
        createdAt: nowIso
      }
    },
    // Step 3: Global 5+ word sentence fingerprints (exists=false)
    ...sentenceHashes.map((s) => ({
      collectionPath: 'sentence_fingerprints',
      docId: s.hash,
      mustNotExist: true,
      data: {
        hash: s.hash,
        businessId: params.businessId,
        reviewId,
        createdAt: nowIso
      }
    })),
    // Immutable shop review event log (exists=false)
    {
      collectionPath: `shops/${safeBiz}/reviewEvents`,
      docId: reviewId,
      mustNotExist: true,
      data: {
        reviewId,
        businessId: params.businessId,
        ownerId: params.ownerId,
        generatedReview: params.draft,
        normalizedReview: normalizedFull,
        opening4,
        selectedTopics: params.topicList,
        customerExperience: params.customerExperience,
        language: params.languageLabel,
        reviewLength: params.reviewLength,
        rating: params.rating ?? null,
        wordCount: params.wordCount,
        sentenceCount: params.sentenceCount,
        createdAt: nowIso,
        duplicateCheckStatus: 'passed',
        generationModel: params.modelUsed,
        similarityScore: bestScore
      }
    },
    // Cross-shop LSH MinHash buckets (32 bands)
    ...bandKeys.map((bandKey) => ({
      collectionPath: 'minhash_buckets',
      docId: `${bandKey}_${reviewId}`,
      mustNotExist: true,
      data: {
        bandKey,
        businessId: params.businessId,
        reviewId,
        signature: minHashSig,
        createdAt: nowIso
      }
    }))
  ];

  if (params.sessionId && params.requestId) {
    const idemKey = await sha256Hex(`${params.sessionId}::${params.requestId}`);
    writes.push({
      collectionPath: 'review_idempotency',
      docId: idemKey,
      mustNotExist: true,
      data: {
        reviewId,
        businessId: params.businessId,
        sessionId: params.sessionId,
        requestId: params.requestId,
        draft: params.draft,
        language: params.languageLabel,
        reviewLength: params.reviewLength,
        wordCount: params.wordCount,
        sentenceCount: params.sentenceCount,
        model: params.modelUsed,
        similarityScore: bestScore,
        createdAt: nowIso
      }
    });
  }

  try {
    await commitFirestoreWrites({
      projectId: params.projectId,
      apiKey: params.apiKey,
      writes,
      authHeader: params.adminAuthHeader
    });
    return { ok: true, reviewId, similarityScore: bestScore };
  } catch (err: unknown) {
    if (err instanceof FirestoreConflictError) {
      return {
        ok: false,
        rejectionReason: 'ATOMIC_HASH_CONFLICT',
        similarityScore: 1
      };
    }
    throw err;
  }
}
