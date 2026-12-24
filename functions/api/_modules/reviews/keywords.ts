/**
 * Multilingual Keyword Intelligence & Stuffing/Hallucination Guard (Part C §2)
 *
 * Strictly observational:
 * - NEVER injects, suggests, or requires keywords in customer reviews.
 * - Rejects AI drafts that invent domain concepts absent from the customer's own input
 *   or repeat keywords unnaturally (stuffing detector).
 * - Stores ONLY sharded aggregated counters (never raw customer text).
 */

import { incrementFirestoreCounters } from '../../_lib/firestore.repo.ts';
import type { ApiContext } from '../../_lib/types.ts';
import type { SupportedReviewLang, SupportedReviewLength } from './uniqueness.ts';

export interface CanonicalKeywordDef {
  key: string;
  label: string;
  aliases: ReadonlyArray<string>;
}

export interface ExtractedKeyword {
  key: string;
  label: string;
}

export const KEYWORD_SHARD_COUNT = 5;

export const CANONICAL_KEYWORDS: ReadonlyArray<CanonicalKeywordDef> = [
  { key: 'chai_tea', label: 'Tea / Chai', aliases: ['tea', 'chai', 'chaha', 'चहा', 'चाय'] },
  { key: 'coffee', label: 'Coffee', aliases: ['coffee', 'kapi', 'कॉफी', 'कॉफ़ी'] },
  { key: 'misal', label: 'Misal', aliases: ['misal', 'missal', 'मिसळ'] },
  { key: 'snacks_food', label: 'Food & Snacks', aliases: ['food', 'meal', 'meals', 'snack', 'snacks', 'nashta', 'nasta', 'नाश्ता', 'जेवण', 'खाना', 'khana', 'dish', 'dishes'] },
  { key: 'taste_flavor', label: 'Taste & Flavor', aliases: ['taste', 'tasty', 'flavor', 'flavour', 'swad', 'स्वादिष्ट', 'चव', 'चविष्ट', 'स्वाद'] },
  { key: 'staff_service', label: 'Staff & Service', aliases: ['staff', 'service', 'hospitality', 'waiter', 'seva', 'सेवा', 'कर्मचारी'] },
  { key: 'billing_speed', label: 'Quick Billing', aliases: ['billing', 'bill', 'quick', 'quickly', 'fast', 'झटपट', 'त्वरित', 'जल्दी', 'बिल'] },
  { key: 'cleanliness', label: 'Cleanliness & Hygiene', aliases: ['clean', 'cleanliness', 'hygiene', 'hygienic', 'svachh', 'swachh', 'स्वच्छ', 'स्वच्छता', 'साफ', 'सफाई'] },
  { key: 'ambience', label: 'Ambience & Seating', aliases: ['ambience', 'ambiance', 'seating', 'atmosphere', 'decor', 'वातावरण', 'बैठक'] },
  { key: 'pricing_value', label: 'Value & Pricing', aliases: ['value', 'money', 'price', 'pricing', 'charge', 'charges', 'cost', 'worth', 'किंमत', 'दाम', 'स्वस्त', 'सस्ता'] },
  { key: 'parking', label: 'Parking', aliases: ['parking', 'पार्किंग'] },
  { key: 'packaging_delivery', label: 'Packaging & Delivery', aliases: ['packing', 'packaging', 'parcel', 'delivery', 'takeaway', 'पॅकिंग', 'पार्सल'] },
  { key: 'doctor_care', label: 'Care & Consultation', aliases: ['doctor', 'treatment', 'checkup', 'prescription', 'medicine', 'डॉक्टर', 'उपचार', 'औषध'] },
  { key: 'salon_grooming', label: 'Hair & Grooming', aliases: ['haircut', 'hair', 'styling', 'facial', 'salon', 'massage', 'कटिंग', 'हेअरकट'] },
  { key: 'repair_support', label: 'Repair & Installation', aliases: ['repair', 'technician', 'wiring', 'fitting', 'installation', 'switch', 'switches', 'दुरुस्ती'] },
  { key: 'discount_offer', label: 'Discount & Offers', aliases: ['discount', 'discounts', 'offer', 'offers', 'coupon', 'cashback', 'सूट', 'ऑफर'] }
];

const STOPWORDS = new Set<string>([
  'the', 'and', 'for', 'that', 'this', 'with', 'was', 'were', 'very', 'good', 'nice', 'great',
  'really', 'from', 'they', 'their', 'have', 'been', 'here', 'today', 'visit', 'visited',
  'place', 'shop', 'store', 'experience', 'made', 'felt', 'also', 'just', 'well', 'much',
  'more', 'only', 'time', 'some', 'when', 'what', 'which', 'about', 'after', 'before',
  'आणि', 'आहे', 'होते', 'होता', 'होती', 'खूप', 'छान', 'चांगले', 'चांगला', 'चांगली',
  'मी', 'आज', 'इथे', 'दुकानात', 'अनुभव', 'केले', 'झाले', 'वाटले', 'एकदम',
  'और', 'है', 'हैं', 'था', 'थी', 'थे', 'बहुत', 'अच्छा', 'अच्छी', 'अच्छे',
  'मैं', 'आज', 'यहाँ', 'यहा', 'अनुभव', 'किया', 'हुआ', 'लगा', 'बढ़िया'
]);

function normalizeTokens(text: string): string[] {
  const nfc = text.normalize('NFC').toLowerCase();
  const cleaned = nfc.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ');
  return cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function findMatchingCanonicalConcepts(tokens: string[]): Map<string, CanonicalKeywordDef> {
  const tokenSet = new Set(tokens);
  const matched = new Map<string, CanonicalKeywordDef>();
  for (const def of CANONICAL_KEYWORDS) {
    for (const alias of def.aliases) {
      if (tokenSet.has(alias)) {
        matched.set(def.key, def);
        break;
      }
    }
  }
  return matched;
}

/**
 * Extracts normalized keywords across English, Marathi, and Hindi strictly from the customer's own text.
 */
export function extractKeywordsMultilingual(customerInput: string): ExtractedKeyword[] {
  const tokens = normalizeTokens(customerInput);
  if (tokens.length === 0) return [];

  const resultMap = new Map<string, ExtractedKeyword>();
  const canonicalMatches = findMatchingCanonicalConcepts(tokens);
  for (const [key, def] of canonicalMatches.entries()) {
    resultMap.set(key, { key, label: def.label });
  }

  // Also capture distinct non-stopword content terms (>= 4 chars) not already covered by canonical aliases
  const coveredAliases = new Set<string>();
  for (const def of canonicalMatches.values()) {
    for (const a of def.aliases) coveredAliases.add(a);
  }

  for (const tok of tokens) {
    if (tok.length < 4 || STOPWORDS.has(tok) || coveredAliases.has(tok)) continue;
    const key = `term_${tok.replace(/[^a-z0-9\u0900-\u097f]/g, '')}`;
    if (key.length > 5 && !resultMap.has(key)) {
      const label = tok.charAt(0).toUpperCase() + tok.slice(1);
      resultMap.set(key, { key, label });
    }
    if (resultMap.size >= 8) break;
  }

  return Array.from(resultMap.values());
}

/**
 * Validates that an AI draft:
 * 1. Does NOT inject canonical domain keywords/claims absent from the customer's own input.
 * 2. Does NOT unnaturally repeat any keyword (stuffing detector).
 */
export function validateKeywordIntegrity(params: {
  customerInput: string;
  draft: string;
  reviewLength: SupportedReviewLength;
  langKey: SupportedReviewLang;
  businessContextText?: string;
}): { ok: true } | { ok: false; reason: string; isStuffing?: boolean } {
  const combinedAllowedSource = [params.customerInput, params.businessContextText || '']
    .filter(Boolean)
    .join(' ');
  const inputTokens = normalizeTokens(combinedAllowedSource);
  const draftTokens = normalizeTokens(params.draft);
  if (draftTokens.length === 0) return { ok: true };

  // 1. Stuffing detector: flag unnatural repetition of any individual content keyword
  const maxTokenRepeats = params.reviewLength === 'short' ? 1 : 2;
  const aliasSet = new Set<string>();
  for (const def of CANONICAL_KEYWORDS) {
    for (const alias of def.aliases) {
      aliasSet.add(alias);
    }
  }

  const tokenCounts = new Map<string, number>();
  for (const tok of draftTokens) {
    if ((tok.length >= 4 || aliasSet.has(tok)) && !STOPWORDS.has(tok)) {
      const nextCount = (tokenCounts.get(tok) || 0) + 1;
      tokenCounts.set(tok, nextCount);
      if (nextCount > maxTokenRepeats + (params.reviewLength === 'long' ? 1 : 0)) {
        return {
          ok: false,
          reason: `KEYWORD_STUFFING(${tok}:${nextCount})`,
          isStuffing: true
        };
      }
    }
  }

  // 2. Reject any canonical domain concept appearing in the draft that the customer never mentioned
  const inputConcepts = findMatchingCanonicalConcepts(inputTokens);
  const draftConcepts = findMatchingCanonicalConcepts(draftTokens);
  for (const [key] of draftConcepts.entries()) {
    if (!inputConcepts.has(key)) {
      return {
        ok: false,
        reason: `KEYWORD_NOT_IN_INPUT(${key})`
      };
    }
  }

  return { ok: true };
}

/**
 * Records sharded per-shop and platform-wide keyword counters ONLY from the customer's input.
 * Never persists raw customer text or AI draft text. Fault-isolated: callers await safely or swallow logs.
 */
export async function recordShardedKeywordStats(params: {
  ctx: ApiContext;
  adminAuthHeader: string | null;
  businessId: string;
  shopCategory?: string;
  customerInput: string;
  langKey: SupportedReviewLang;
  rating?: number;
}): Promise<void> {
  if (!params.adminAuthHeader || !params.businessId) return;
  const keywords = extractKeywordsMultilingual(params.customerInput);
  if (keywords.length === 0) return;

  const dateKey = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const shard = Math.floor(Math.random() * KEYWORD_SHARD_COUNT);
  const category = (params.shopCategory || 'general').trim() || 'general';
  const safeShop = params.businessId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);

  const ratingIncrements: Record<string, number> =
    typeof params.rating === 'number' && params.rating >= 1 && params.rating <= 5
      ? { ratingSum: Math.trunc(params.rating), ratingCount: 1 }
      : {};

  await Promise.all(
    keywords.slice(0, 6).map(async (kw) => {
      const safeKey = kw.key.replace(/[^a-zA-Z0-9_\u0900-\u097f-]/g, '').slice(0, 48);
      if (!safeKey) return;
      const increments: Record<string, number> = {
        count: 1,
        [`lang_${params.langKey}`]: 1,
        ...ratingIncrements
      };

      await Promise.all([
        incrementFirestoreCounters({
          projectId: params.ctx.projectId,
          apiKey: params.ctx.apiKey,
          collectionPath: 'shop_keyword_stats',
          docId: `${safeShop}_${dateKey}_${safeKey}_s${shard}`,
          setFields: {
            businessId: params.businessId,
            shopId: params.businessId,
            category,
            date: dateKey,
            keywordKey: kw.key,
            keywordLabel: kw.label,
            updatedAt: nowIso
          },
          increments,
          authHeader: params.adminAuthHeader!
        }),
        incrementFirestoreCounters({
          projectId: params.ctx.projectId,
          apiKey: params.ctx.apiKey,
          collectionPath: 'keyword_daily_stats',
          docId: `${dateKey}_${safeKey}_s${shard}`,
          setFields: {
            date: dateKey,
            keywordKey: kw.key,
            keywordLabel: kw.label,
            category,
            updatedAt: nowIso
          },
          increments,
          authHeader: params.adminAuthHeader!
        })
      ]);
    })
  );
}
