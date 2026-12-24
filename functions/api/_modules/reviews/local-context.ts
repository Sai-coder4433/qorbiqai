/**
 * Business-Specific Local SEO Context Builder (Part 03)
 *
 * Reads the saved business profile from Firestore (`shops` / `businesses`, resolving
 * `qr_codes` when only `uniqueCode` is supplied) and builds a structured local context
 * for Gemini review generation without keyword stuffing or fabricated claims.
 */

import { getFirestoreDoc } from '../../_lib/firestore.repo.ts';

export interface BusinessLocalContext {
  businessId: string;
  businessName: string;
  category: string;
  subcategory: string;
  location: string;
  city: string;
  state: string;
  description: string;
  offerings: string[];
  localSearchPhrases: string[];
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.replace(/\s+/g, ' ').trim() : '';
}

function extractOfferingsFromDoc(doc: Record<string, unknown>): string[] {
  const items: string[] = [];
  const pushTitle = (raw: unknown) => {
    const s = cleanStr(raw);
    if (s && s.toLowerCase() !== 'something else' && !items.includes(s)) {
      items.push(s);
    }
  };

  if (Array.isArray(doc.topics)) {
    for (const t of doc.topics) {
      if (t && typeof t === 'object') {
        const rec = t as Record<string, unknown>;
        pushTitle(rec.title || rec.topic);
      } else {
        pushTitle(t);
      }
    }
  }
  if (Array.isArray(doc.experienceCards)) {
    for (const c of doc.experienceCards) {
      if (c && typeof c === 'object') {
        pushTitle((c as Record<string, unknown>).title);
      }
    }
  }
  if (Array.isArray(doc.services)) {
    for (const s of doc.services) pushTitle(s);
  }
  if (Array.isArray(doc.products)) {
    for (const p of doc.products) pushTitle(p);
  }
  return items.slice(0, 8);
}

function buildLocalSearchPhrases(params: {
  category: string;
  subcategory: string;
  city: string;
  location: string;
  offerings: string[];
}): string[] {
  const phrases: string[] = [];
  const cat = params.subcategory || params.category;
  const area = params.city || params.location.split(',')[0]?.trim() || '';

  if (cat && area) {
    phrases.push(`${cat.toLowerCase()} in ${area}`);
  }
  if (cat) {
    phrases.push(cat.toLowerCase());
  }
  for (const item of params.offerings.slice(0, 4)) {
    phrases.push(item.toLowerCase());
  }
  return Array.from(new Set(phrases)).slice(0, 6);
}

export async function loadBusinessLocalContext(params: {
  projectId: string;
  apiKey: string;
  adminAuthHeader: string;
  businessId: string;
  uniqueCode?: string;
  fallbackBusinessName: string;
}): Promise<BusinessLocalContext> {
  let resolvedBizId = params.businessId;
  let doc: Record<string, unknown> | null = null;

  try {
    if (params.uniqueCode && (!resolvedBizId || resolvedBizId === params.uniqueCode || resolvedBizId === 'default_business')) {
      const qrDoc = await getFirestoreDoc({
        projectId: params.projectId,
        apiKey: params.apiKey,
        collectionPath: 'qr_codes',
        docId: params.uniqueCode,
        authHeader: params.adminAuthHeader
      });
      const mappedId = cleanStr(qrDoc?.businessId || qrDoc?.shopId);
      if (mappedId) resolvedBizId = mappedId;
    }

    if (resolvedBizId && resolvedBizId !== 'default_business') {
      doc = await getFirestoreDoc({
        projectId: params.projectId,
        apiKey: params.apiKey,
        collectionPath: 'shops',
        docId: resolvedBizId,
        authHeader: params.adminAuthHeader
      });
      if (!doc) {
        doc = await getFirestoreDoc({
          projectId: params.projectId,
          apiKey: params.apiKey,
          collectionPath: 'businesses',
          docId: resolvedBizId,
          authHeader: params.adminAuthHeader
        });
      }
    }
  } catch (err: unknown) {
    console.warn('[reviews/local-context] Firestore profile lookup skipped:', err instanceof Error ? err.message : 'unknown');
  }

  const businessName = cleanStr(doc?.businessName || doc?.shopName) || params.fallbackBusinessName;
  const category = cleanStr(doc?.category);
  const subcategory = cleanStr(doc?.subcategory);
  const city = cleanStr(doc?.city);
  const state = cleanStr(doc?.state);
  const rawLocation = cleanStr(doc?.location);
  const location = rawLocation || [city, state].filter(Boolean).join(', ');
  const description = cleanStr(doc?.description).slice(0, 600);
  const offerings = doc ? extractOfferingsFromDoc(doc) : [];
  const localSearchPhrases = buildLocalSearchPhrases({
    category,
    subcategory,
    city,
    location,
    offerings
  });

  return {
    businessId: resolvedBizId,
    businessName,
    category,
    subcategory,
    location,
    city,
    state,
    description,
    offerings,
    localSearchPhrases
  };
}

/**
 * Returns normalized tokens from the business's saved profile (category, city, offerings, description)
 * so the hallucination guard permits genuine business context while still blocking unrelated claims.
 */
export function extractAllowedBusinessContextText(ctx: BusinessLocalContext): string {
  return [ctx.businessName, ctx.category, ctx.subcategory, ctx.location, ctx.city, ctx.offerings.join(' ')]
    .filter(Boolean)
    .join(' ');
}
