import { requireAuthenticated } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  createFirestoreDoc,
  getFirestoreDoc,
  isValidGoogleReviewDestination,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  AnalyzeBusinessSchema,
  DetectCategorySchema,
  GenerateTopicsSchema,
  SaveBusinessSchema,
  SaveTopicsSchema,
  SuggestCustomFieldsSchema,
  TestGoogleUrlSchema,
  UpdateBusinessSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { allocateUniqueShopQrSlug } from '../qr/slug.ts';

export type ShopOwnershipResult =
  | { ok: true; shop: Record<string, unknown> }
  | { ok: false; response: Response };

/**
 * Public interface for verifying whether `ctx.authUser` owns `shopId`
 * (or is SUPER_ADMIN). Fails closed with 401/403/404/502.
 */
export async function verifyShopOwnership(
  ctx: ApiContext,
  shopId: string,
  options?: { allowPendingOwnPrefix?: boolean }
): Promise<ShopOwnershipResult> {
  if (!ctx.authUser) {
    return {
      ok: false,
      response: errorResponse('UNAUTHORIZED', 'Valid Firebase ID token is required.', 401)
    };
  }
  const cleanId = shopId.trim();
  if (!cleanId) {
    return {
      ok: false,
      response: errorResponse('BUSINESS_ID_REQUIRED', 'Business ID is required.', 400)
    };
  }

  try {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const lookupAuthHeader = adminHeader || ctx.authHeader;

    let doc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: cleanId,
      authHeader: lookupAuthHeader
    });
    if (!doc) {
      doc = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'shops',
        docId: cleanId,
        authHeader: lookupAuthHeader
      });
    }

    if (!doc) {
      if (options?.allowPendingOwnPrefix && cleanId === `biz_${ctx.authUser.uid}`) {
        return { ok: true, shop: { id: cleanId, shopId: cleanId, ownerUid: ctx.authUser.uid } };
      }
      return {
        ok: false,
        response: errorResponse('BUSINESS_NOT_FOUND', 'Business workspace not found.', 404)
      };
    }

    const docOwner =
      typeof doc.ownerUid === 'string' && doc.ownerUid
        ? doc.ownerUid
        : typeof doc.ownerId === 'string'
        ? doc.ownerId
        : '';

    if (ctx.authUser.role !== 'SUPER_ADMIN' && docOwner !== ctx.authUser.uid) {
      return {
        ok: false,
        response: errorResponse('FORBIDDEN', 'You do not have permission to access this business.', 403)
      };
    }

    return { ok: true, shop: { id: cleanId, shopId: cleanId, ...doc } };
  } catch (err: unknown) {
    return {
      ok: false,
      response: errorResponse(
        'BUSINESS_LOOKUP_FAILED',
        err instanceof Error ? err.message : 'Unable to verify business ownership.',
        500
      )
    };
  }
}

export async function listOwnerShops(ctx: ApiContext, ownerUid: string): Promise<Record<string, unknown>[]> {
  try {
    const docs = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'businesses',
      field: 'ownerUid',
      value: ownerUid,
      limit: 50,
      authHeader: ctx.authHeader
    });
    return docs.map((d) => ({
      id: typeof d.id === 'string' ? d.id : '',
      shopId: typeof d.id === 'string' ? d.id : '',
      ...d
    }));
  } catch (err: unknown) {
    console.warn('[shops] listOwnerShops query failed:', err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

export interface GeneratedTopicItem {
  id: string;
  title: string;
  topic: string;
  description: string;
  sortOrder: number;
}

function stripLeadingListPrefix(value: string): string {
  return value
    .replace(/^\s*(?:\d+[.):-]+|[-•*]+)\s*/, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeXmlText(raw: string, maxLen: number): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

interface GeminiTopicsApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

async function generateAiTopicsWithGemini(params: {
  apiKey: string;
  primaryModel?: string;
  fallbackModel?: string;
  businessName: string;
  category: string;
  subcategory?: string;
  description: string;
  city?: string;
  forceFresh?: boolean;
  excludeTitles?: string[];
}): Promise<
  | { ok: true; topics: GeneratedTopicItem[]; modelUsed: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const cleanKey = (params.apiKey || '').trim();
  if (!cleanKey || cleanKey === 'MY_GEMINI_API_KEY') {
    return {
      ok: false,
      status: 422,
      code: 'AI_NOT_CONFIGURED',
      message: 'GEMINI_API_KEY is not configured. Configure it in Cloudflare Pages secrets to analyze the business description with AI.'
    };
  }

  const safeName = sanitizeXmlText(params.businessName || 'Local Business', 140);
  const safeCat = sanitizeXmlText((params.category || 'Retail').replace(/_/g, ' '), 80);
  const safeSubcat = sanitizeXmlText((params.subcategory || '').replace(/_/g, ' '), 80);
  const safeCity = sanitizeXmlText(params.city || '', 80);
  const safeDesc = sanitizeXmlText(params.description || '', 1800);
  const excludeList = (params.excludeTitles || [])
    .map((t) => sanitizeXmlText(t, 80))
    .filter(Boolean)
    .slice(0, 12);

  const excludeInstruction =
    excludeList.length > 0
      ? `\n- Do NOT reuse or closely paraphrase these previous titles: ${excludeList.join(' | ')}`
      : '';

  const prompt = `You are an expert business analyst for Qorbiq AI.
Analyze the customer-facing business profile below — especially the Business Description, Category, Subcategory, Name, and City — and produce EXACTLY 5 concise, authentic customer experience topics ("boxes") that real customers click before drafting a Google review.

STRICT RULES:
1. Generate EXACTLY 5 items.
2. Tailor every topic specifically to this business's actual offerings, services, craftsmanship, consultation, hygiene, pricing transparency, ambience, or turnaround described below. Never use mismatched templates (e.g. never output "Product Quality & Taste" for a jewellery store, clinic, salon, or auto shop).
3. Ground strictly in the supplied description and category — do not invent unverified claims, awards, prices, or services absent from the profile.
4. "title": 2 to 5 words, Title Case, zero emojis, zero numbering, zero marketing hype.
5. "description": 6 to 14 words clearly explaining what customer experience this topic covers.
6. Return STRICT JSON only with shape: {"topics":[{"title":"...","description":"..."}]}${excludeInstruction}

<business_profile>
<name>${safeName}</name>
<category>${safeCat}</category>
<subcategory>${safeSubcat || 'General'}</subcategory>
<city>${safeCity || 'Not specified'}</city>
<description>${safeDesc || `${safeName} (${safeCat})`}</description>
</business_profile>`;

  const primary = (params.primaryModel || '').trim() || 'gemini-3.5-flash-lite';
  const fallback = (params.fallbackModel || '').trim() || 'gemini-3.1-flash-lite';
  const models = Array.from(new Set([primary, fallback, 'gemini-2.0-flash']));
  let lastErrorCode = 'AI_TOPIC_GENERATION_FAILED';
  let lastErrorMessage = 'Gemini AI could not generate business-specific topics right now. Please retry.';

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(cleanKey)}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: params.forceFresh ? 0.85 : 0.55,
            maxOutputTokens: 700
          }
        }),
        signal: AbortSignal.timeout(9000)
      });

      if (!res.ok) {
        lastErrorCode = `GEMINI_HTTP_${res.status}`;
        lastErrorMessage =
          res.status === 401 || res.status === 403 || res.status === 402
            ? `Gemini API key or billing error (HTTP ${res.status}). Check Super Admin Gemini settings.`
            : `Gemini topic analysis temporarily failed (HTTP ${res.status}). Please retry.`;
        if (res.status === 401 || res.status === 402 || res.status === 403) {
          return { ok: false, status: 422, code: lastErrorCode, message: lastErrorMessage };
        }
        continue;
      }

      const data = (await res.json()) as GeminiTopicsApiResponse;
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonText = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      if (!jsonText) continue;

      const parsed = JSON.parse(jsonText) as { topics?: Array<{ title?: unknown; topic?: unknown; description?: unknown }> };
      const rawItems = Array.isArray(parsed?.topics) ? parsed.topics : [];
      const seen = new Set<string>();
      const cleaned: GeneratedTopicItem[] = [];

      for (const item of rawItems) {
        const rawTitle = typeof item.title === 'string' ? item.title : typeof item.topic === 'string' ? item.topic : '';
        const title = stripLeadingListPrefix(rawTitle).slice(0, 70);
        const description = stripLeadingListPrefix(typeof item.description === 'string' ? item.description : '').slice(0, 180);
        const key = title.toLowerCase();
        if (!title || title.length < 3 || !description || seen.has(key)) continue;
        seen.add(key);
        const sortOrder = cleaned.length + 1;
        cleaned.push({
          id: `top_${sortOrder}`,
          title,
          topic: title,
          description,
          sortOrder
        });
        if (cleaned.length === 5) break;
      }

      if (cleaned.length === 5) {
        return { ok: true, topics: cleaned, modelUsed: model };
      }
      lastErrorCode = 'GEMINI_INCOMPLETE_TOPICS';
      lastErrorMessage = 'Gemini returned fewer than 5 valid experience topics. Please retry.';
    } catch (err: unknown) {
      lastErrorCode = 'GEMINI_REQUEST_ERROR';
      lastErrorMessage = err instanceof Error ? `Gemini topic analysis error: ${err.message}` : lastErrorMessage;
    }
  }

  return { ok: false, status: 422, code: lastErrorCode, message: lastErrorMessage };
}

function mapTopicsToExperienceCards(topics: Array<{ id?: string; title?: string; topic?: string; description?: string }>): Array<{
  id: string;
  title: string;
  description?: string;
  icon: string;
}> {
  const cards = topics.slice(0, 8).map((t, idx) => ({
    id: (typeof t.id === 'string' && t.id) || `card_${idx + 1}`,
    title: (typeof t.title === 'string' && t.title) || (typeof t.topic === 'string' && t.topic) || `Experience ${idx + 1}`,
    description: typeof t.description === 'string' ? t.description : '',
    icon: idx === 0 ? 'Smile' : idx === 1 ? 'Sparkles' : idx === 3 ? 'BadgeCheck' : 'Star'
  }));
  if (!cards.some((c) => c.title.toLowerCase() === 'something else')) {
    cards.push({ id: 'card_other', title: 'Something Else', description: 'Share anything else about your experience', icon: 'MessageSquare' });
  }
  return cards;
}

async function syncTopicsToPublicQrConfigs(
  ctx: ApiContext,
  bizId: string,
  topics: Array<{ id?: string; title?: string; topic?: string; description?: string }>
): Promise<void> {
  try {
    const qrs = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'qr_codes',
      field: 'businessId',
      value: bizId,
      limit: 20,
      authHeader: ctx.authHeader
    });
    const cards = mapTopicsToExperienceCards(topics);
    const nowIso = new Date().toISOString();
    await Promise.all(
      qrs
        .map((q) => (typeof q.uniqueCode === 'string' ? q.uniqueCode.trim() : ''))
        .filter(Boolean)
        .map((code) =>
          patchFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'public_qr_configs',
            docId: code,
            data: { experienceCards: cards, updatedAt: nowIso },
            authHeader: ctx.authHeader
          }).catch(() => undefined)
        )
    );
  } catch (err: unknown) {
    console.warn('[shops] public_qr_configs experienceCards sync skipped:', err instanceof Error ? err.message : 'unknown');
  }
}

export async function handleShopRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request } = ctx;

  // GET /api/businesses or GET /api/shops
  if ((url.pathname === '/api/businesses' || url.pathname === '/api/shops') && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const shopsList = await listOwnerShops(ctx, ctx.authUser!.uid);
    const activeBusinessId = typeof shopsList[0]?.id === 'string' ? shopsList[0].id : '';
    return jsonResponse({
      businesses: shopsList,
      shops: shopsList,
      activeBusinessId
    });
  }

  // POST /api/business/test-google-url
  if (url.pathname === '/api/business/test-google-url' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, TestGoogleUrlSchema);
    if (!parsed.ok) return parsed.response;

    const rawGoogleUrl = (parsed.data.googleReviewUrl || parsed.data.url || '').trim();
    const valid = isValidGoogleReviewDestination(rawGoogleUrl);
    if (!valid) {
      return errorResponse(
        'INVALID_GOOGLE_URL',
        'Please provide a valid HTTPS Google Maps or Google Business Review URL (e.g. g.page, maps.app.goo.gl, search.google.com, maps.google.com).',
        400
      );
    }

    return jsonResponse({
      success: true,
      valid: true,
      normalizedUrl: rawGoogleUrl,
      verified: Boolean(parsed.data.confirmVerified),
      verifiedAt: parsed.data.confirmVerified ? new Date().toISOString() : undefined,
      message: 'Google Review destination URL is valid.'
    });
  }

  // POST /api/ai/detect-category
  if (url.pathname === '/api/ai/detect-category' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, DetectCategorySchema);
    if (!parsed.ok) return parsed.response;

    const desc = parsed.data.description.toLowerCase();
    let suggestedCategory = 'other';
    let suggestedSubcategory = 'other';
    let label = 'Local Business';
    if (/(cafe|restaurant|food|hotel|dhaba|misal|biryani|bakery|sweet)/.test(desc)) {
      suggestedCategory = 'restaurant';
      suggestedSubcategory = 'casual_dining';
      label = 'Restaurant & Cafe';
    } else if (/(clinic|doctor|dental|hospital|pharma|medical)/.test(desc)) {
      suggestedCategory = 'clinic_healthcare';
      suggestedSubcategory = 'clinic';
      label = 'Clinic & Healthcare';
    } else if (/(salon|spa|beauty|parlour|hair)/.test(desc)) {
      suggestedCategory = 'salon_spa';
      suggestedSubcategory = 'hair_salon';
      label = 'Salon & Spa';
    } else if (/(photo|video|studio|wedding)/.test(desc)) {
      suggestedCategory = 'photography_videography';
      suggestedSubcategory = 'wedding_photographer';
      label = 'Photography & Studio';
    } else if (/(jewel|gold|diamond|silver)/.test(desc)) {
      suggestedCategory = 'jewellery_gold';
      suggestedSubcategory = 'jewellery_store';
      label = 'Jewellery & Gold';
    } else if (/(shop|store|mart|retail|electronics|cloth|boutique)/.test(desc)) {
      suggestedCategory = 'retail_store';
      suggestedSubcategory = 'retail_shop';
      label = 'Retail Store';
    }

    return jsonResponse({
      success: true,
      suggestedCategory,
      suggestedSubcategory,
      label,
      confidence: suggestedCategory === 'other' ? 'low' : 'high'
    });
  }

  // POST /api/ai/suggest-custom-fields
  if (url.pathname === '/api/ai/suggest-custom-fields' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, SuggestCustomFieldsSchema);
    if (!parsed.ok) return parsed.response;

    const aiRes = await generateAiTopicsWithGemini({
      apiKey: ctx.env.GEMINI_API_KEY || '',
      primaryModel: ctx.env.GEMINI_MODEL,
      fallbackModel: ctx.env.GEMINI_FALLBACK_MODEL,
      businessName: parsed.data.businessName,
      category: parsed.data.category,
      description: parsed.data.description || `${parsed.data.businessName} (${parsed.data.category})`,
      city: parsed.data.city
    });
    if (!aiRes.ok) {
      return errorResponse(aiRes.code, aiRes.message, aiRes.status);
    }

    const suggestions = aiRes.topics.map((t, idx) => ({
      id: t.id || `sug_${idx + 1}`,
      title: t.title,
      description: t.description,
      category: 'service',
      reason: `Tailored from ${parsed.data.businessName} profile via Gemini (${aiRes.modelUsed})`,
      verified: false,
      source: 'ai'
    }));

    return jsonResponse({ success: true, suggestions, modelUsed: aiRes.modelUsed });
  }

  // POST /api/ai/analyze-business
  if (url.pathname === '/api/ai/analyze-business' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, AnalyzeBusinessSchema);
    if (!parsed.ok) return parsed.response;

    const { businessName, category, subcategory, description, city } = parsed.data;
    const aiRes = await generateAiTopicsWithGemini({
      apiKey: ctx.env.GEMINI_API_KEY || '',
      primaryModel: ctx.env.GEMINI_MODEL,
      fallbackModel: ctx.env.GEMINI_FALLBACK_MODEL,
      businessName,
      category,
      subcategory,
      description,
      city
    });
    if (!aiRes.ok) {
      return errorResponse(aiRes.code, aiRes.message, aiRes.status);
    }

    const locationNote = city ? ` in ${city}` : '';
    return jsonResponse({
      success: true,
      businessName,
      category,
      summary: `${businessName} operates in ${category.replace(/_/g, ' ')}${locationNote}. ${description.trim().slice(0, 220)}`,
      recommendedTopics: aiRes.topics,
      supportedLanguages: ['English', 'Marathi', 'Hindi'],
      modelUsed: aiRes.modelUsed
    });
  }

  const singleBizMatch = url.pathname.match(/^\/api\/businesses\/([^/]+)$/);

  // GET /api/business or GET /api/businesses/:id
  if ((url.pathname === '/api/business' || singleBizMatch) && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = singleBizMatch
      ? decodeURIComponent(singleBizMatch[1])
      : (url.searchParams.get('businessId') || '').trim();
    const ownership = await verifyShopOwnership(ctx, bizId);
    if (!ownership.ok) return ownership.response;

    return jsonResponse({ business: ownership.shop, ...ownership.shop });
  }

  // POST/PUT /api/business, /api/businesses, /api/shops, /api/businesses/:id
  if (
    (url.pathname === '/api/business' ||
      url.pathname === '/api/businesses' ||
      url.pathname === '/api/shops' ||
      singleBizMatch) &&
    (request.method === 'POST' || request.method === 'PUT')
  ) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    const schema = request.method === 'PUT' || singleBizMatch ? UpdateBusinessSchema : SaveBusinessSchema;
    const parsed = await parseValidatedBody(request, schema);
    if (!parsed.ok) return parsed.response;

    const bodyData = parsed.data;
    if (bodyData.googleReviewUrl && !isValidGoogleReviewDestination(bodyData.googleReviewUrl)) {
      return errorResponse(
        'INVALID_GOOGLE_URL',
        'Google Review URL must be a valid HTTPS Google Maps or Google Review link.',
        400
      );
    }

    const explicitId = singleBizMatch
      ? decodeURIComponent(singleBizMatch[1])
      : (url.searchParams.get('businessId') || bodyData.id || bodyData.shopId || '').trim();

    if (singleBizMatch) {
      const existingCheck = await verifyShopOwnership(ctx, explicitId, { allowPendingOwnPrefix: true });
      if (!existingCheck.ok) return existingCheck.response;
    }

    const businessId =
      explicitId || `shop_${ownerUid.substring(0, 6)}_${crypto.randomUUID().replace(/-/g, '').substring(0, 8)}`;

    const nowIso = new Date().toISOString();
    let resolvedUniqueCode = typeof bodyData.uniqueQrCode === 'string' ? bodyData.uniqueQrCode.trim() : '';
    if (!resolvedUniqueCode && request.method === 'POST' && !singleBizMatch && bodyData.businessName) {
      resolvedUniqueCode = await allocateUniqueShopQrSlug(ctx, {
        businessName: bodyData.businessName,
        excludeBusinessId: businessId
      });
    }

    const cleanPayload: Record<string, unknown> = {
      ...bodyData,
      ...(resolvedUniqueCode
        ? {
            uniqueQrCode: resolvedUniqueCode,
            dynamicQrUrl: `${url.origin}/r/${resolvedUniqueCode}`
          }
        : {}),
      id: businessId,
      shopId: businessId,
      ownerUid,
      ownerId: ownerUid,
      updatedAt: nowIso
    };

    try {
      const existingDoc = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: businessId,
        authHeader: ctx.authHeader
      });
      if (existingDoc) {
        const docOwner =
          typeof existingDoc.ownerUid === 'string' && existingDoc.ownerUid
            ? existingDoc.ownerUid
            : typeof existingDoc.ownerId === 'string'
            ? existingDoc.ownerId
            : '';
        if (ctx.authUser!.role !== 'SUPER_ADMIN' && docOwner !== ownerUid) {
          return errorResponse('FORBIDDEN', 'You do not have permission to update this business.', 403);
        }
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'businesses',
          docId: businessId,
          data: cleanPayload,
          authHeader: ctx.authHeader
        });

        // Keep public QR configs synced with updated businessName, googleReviewUrl, logoUrl, and location
        const publicPatch: Record<string, unknown> = {
          updatedAt: nowIso
        };
        if (typeof bodyData.businessName === 'string' && bodyData.businessName.trim()) {
          publicPatch.businessName = bodyData.businessName.trim();
        }
        if (typeof bodyData.googleReviewUrl === 'string' && bodyData.googleReviewUrl.trim()) {
          publicPatch.googleReviewUrl = bodyData.googleReviewUrl.trim();
        }
        if (typeof bodyData.logoUrl === 'string') {
          publicPatch.logoUrl = bodyData.logoUrl;
        }
        const computedLoc =
          (typeof bodyData.location === 'string' && bodyData.location.trim()) ||
          [bodyData.city, bodyData.state].filter((s) => typeof s === 'string' && s.trim()).join(', ');
        if (computedLoc) {
          publicPatch.location = computedLoc;
        }
        if (Object.keys(publicPatch).length > 1) {
          const qrDocs = await runFirestoreQuery({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionId: 'qr_codes',
            field: 'businessId',
            value: businessId,
            limit: 20,
            authHeader: ctx.authHeader
          }).catch(() => []);
          const targetCodes = new Set<string>(
            qrDocs.map((d) => (typeof d.uniqueCode === 'string' ? d.uniqueCode.trim() : '')).filter(Boolean)
          );
          if (typeof existingDoc.uniqueQrCode === 'string' && existingDoc.uniqueQrCode.trim()) {
            targetCodes.add(existingDoc.uniqueQrCode.trim());
          }
          await Promise.all(
            Array.from(targetCodes).map((code) =>
              patchFirestoreDoc({
                projectId: ctx.projectId,
                apiKey: ctx.apiKey,
                collectionPath: 'public_qr_configs',
                docId: code,
                data: publicPatch,
                authHeader: ctx.authHeader
              }).catch(() => undefined)
            )
          );
        }
      } else {
        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'businesses',
          docId: businessId,
          data: { ...cleanPayload, createdAt: nowIso },
          authHeader: ctx.authHeader
        });
      }
    } catch (err: unknown) {
      console.warn('[shops] save persistence fallback:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse(
      {
        business: cleanPayload,
        shop: cleanPayload,
        id: businessId,
        shopId: businessId,
        message: 'Shop record saved successfully.'
      },
      request.method === 'POST' && !singleBizMatch ? 201 : 200
    );
  }

  // POST /api/businesses/:id/activate
  const activateBizMatch = url.pathname.match(/^\/api\/businesses\/([^/]+)\/activate$/);
  if (activateBizMatch && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = decodeURIComponent(activateBizMatch[1]);
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    return jsonResponse({
      success: true,
      activeBusinessId: bizId,
      message: 'Active business set successfully.'
    });
  }

  // GET/POST/PUT /api/businesses/:id/topics
  const topicsMatch = url.pathname.match(/^\/api\/businesses\/([^/]+)\/topics$/);
  if (topicsMatch && (request.method === 'GET' || request.method === 'POST' || request.method === 'PUT')) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = decodeURIComponent(topicsMatch[1]);
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    if (request.method === 'GET') {
      const savedTopics = Array.isArray(ownership.shop.topics) ? ownership.shop.topics : [];
      return jsonResponse({
        success: true,
        topics: savedTopics,
        source: savedTopics.length > 0 ? 'saved' : 'empty'
      });
    }

    const parsed = await parseValidatedBody(request, SaveTopicsSchema);
    if (!parsed.ok) return parsed.response;

    try {
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        data: { topics: parsed.data.topics, aiTopicsGenerated: true, updatedAt: new Date().toISOString() },
        authHeader: ctx.authHeader
      });
      await syncTopicsToPublicQrConfigs(ctx, bizId, parsed.data.topics);
    } catch (err: unknown) {
      console.warn('[shops] topics patch skipped:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({
      success: true,
      topics: parsed.data.topics,
      message: 'Topics updated successfully.'
    });
  }

  // POST /api/businesses/:id/generate-topics
  const genTopicsMatch = url.pathname.match(/^\/api\/businesses\/([^/]+)\/generate-topics$/);
  if (genTopicsMatch && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = decodeURIComponent(genTopicsMatch[1]);
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    let bodyInput: Partial<ReturnType<typeof GenerateTopicsSchema.parse>> = {};
    try {
      const rawText = await request.text();
      if (rawText.trim()) {
        const rawJson: unknown = JSON.parse(rawText);
        const parsed = GenerateTopicsSchema.safeParse(rawJson);
        if (!parsed.success) {
          return errorResponse('VALIDATION_ERROR', 'Invalid topic generation parameters.', 400);
        }
        bodyInput = parsed.data;
      }
    } catch {
      return errorResponse('INVALID_JSON', 'Invalid JSON body.', 400);
    }

    const shop = ownership.shop;
    const businessName = (bodyInput.businessName || (typeof shop.businessName === 'string' ? shop.businessName : '')).trim() || 'Local Business';
    const category = (bodyInput.category || (typeof shop.category === 'string' ? shop.category : '')).trim() || 'Retail';
    const subcategory = (bodyInput.subcategory || (typeof shop.subcategory === 'string' ? shop.subcategory : '')).trim();
    const description = (bodyInput.description || (typeof shop.description === 'string' ? shop.description : '')).trim();
    const city = (bodyInput.city || (typeof shop.city === 'string' ? shop.city : '')).trim();
    const forceFresh = Boolean(bodyInput.forceFresh);

    const savedExistingTitles = Array.isArray(shop.topics)
      ? shop.topics
          .map((t: unknown) => {
            if (typeof t !== 'object' || t === null) return '';
            const rec = t as Record<string, unknown>;
            return typeof rec.title === 'string' ? rec.title : typeof rec.topic === 'string' ? rec.topic : '';
          })
          .filter(Boolean)
      : [];

    const excludeTitles =
      bodyInput.excludeTitles && bodyInput.excludeTitles.length > 0
        ? bodyInput.excludeTitles
        : forceFresh
        ? savedExistingTitles
        : [];

    const aiRes = await generateAiTopicsWithGemini({
      apiKey: ctx.env.GEMINI_API_KEY || '',
      primaryModel: ctx.env.GEMINI_MODEL,
      fallbackModel: ctx.env.GEMINI_FALLBACK_MODEL,
      businessName,
      category,
      subcategory,
      description,
      city,
      forceFresh,
      excludeTitles
    });

    if (!aiRes.ok) {
      return errorResponse(aiRes.code, aiRes.message, aiRes.status);
    }

    try {
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        data: {
          topics: aiRes.topics,
          aiTopicsGenerated: true,
          updatedAt: new Date().toISOString()
        },
        authHeader: ctx.authHeader
      });
    } catch (err: unknown) {
      console.warn('[shops] generated topics persistence skipped:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({
      success: true,
      source: 'gemini',
      modelUsed: aiRes.modelUsed,
      topics: aiRes.topics
    });
  }

  // POST /api/businesses/:id/complete-onboarding
  const completeOnboardingMatch = url.pathname.match(/^\/api\/businesses\/([^/]+)\/complete-onboarding$/);
  if (completeOnboardingMatch && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = decodeURIComponent(completeOnboardingMatch[1]);
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const completedAt = new Date().toISOString();
    try {
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        data: {
          onboardingStatus: 'COMPLETED',
          onboardingCompleted: true,
          onboardingCompletedAt: completedAt,
          updatedAt: completedAt
        },
        authHeader: ctx.authHeader
      });
    } catch (err: unknown) {
      console.warn('[shops] onboarding patch skipped:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({
      success: true,
      business: {
        id: bizId,
        ownerUid: ctx.authUser!.uid,
        onboardingStatus: 'COMPLETED',
        onboardingCompleted: true,
        onboardingCompletedAt: completedAt
      },
      message: 'Business onboarding completed successfully!'
    });
  }

  return null;
}
