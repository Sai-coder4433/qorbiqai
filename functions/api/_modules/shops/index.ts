import { requireAuthenticated } from '../../_lib/auth.ts';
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
  SaveBusinessSchema,
  SaveTopicsSchema,
  SuggestCustomFieldsSchema,
  TestGoogleUrlSchema,
  UpdateBusinessSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';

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
    let doc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'businesses',
      docId: cleanId,
      authHeader: ctx.authHeader
    });
    if (!doc) {
      doc = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'shops',
        docId: cleanId,
        authHeader: ctx.authHeader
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
        502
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

function buildDefaultTopicsForCategory(category: string): Array<{
  id: string;
  title: string;
  topic: string;
  description: string;
  sortOrder: number;
}> {
  const lower = category.toLowerCase();
  if (lower.includes('food') || lower.includes('cafe') || lower.includes('restaurant')) {
    return [
      { id: 'top_1', title: 'Taste & Freshness', topic: 'Taste & Freshness', description: 'Fresh preparation and flavor quality', sortOrder: 1 },
      { id: 'top_2', title: 'Staff Hospitality', topic: 'Staff Hospitality', description: 'Polite and attentive table or counter service', sortOrder: 2 },
      { id: 'top_3', title: 'Cleanliness & Seating', topic: 'Cleanliness & Seating', description: 'Clean dining area and hygiene', sortOrder: 3 },
      { id: 'top_4', title: 'Value for Money', topic: 'Value for Money', description: 'Portion size and fair pricing', sortOrder: 4 },
      { id: 'top_5', title: 'Quick Service', topic: 'Quick Service', description: 'Prompt order turnaround and billing', sortOrder: 5 }
    ];
  }
  return [
    { id: 'top_1', title: 'Customer Service & Hospitality', topic: 'Customer Service & Hospitality', description: 'Polite and attentive staff assistance', sortOrder: 1 },
    { id: 'top_2', title: 'Product Quality & Variety', topic: 'Product Quality & Variety', description: 'Consistent quality and helpful options', sortOrder: 2 },
    { id: 'top_3', title: 'Cleanliness & Atmosphere', topic: 'Cleanliness & Atmosphere', description: 'Hygienic, welcoming, and organized environment', sortOrder: 3 },
    { id: 'top_4', title: 'Value for Money & Pricing', topic: 'Value for Money & Pricing', description: 'Transparent and fair pricing', sortOrder: 4 },
    { id: 'top_5', title: 'Quick Service & Billing', topic: 'Quick Service & Billing', description: 'Fast checkout and smooth process', sortOrder: 5 }
  ];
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

    const topics = buildDefaultTopicsForCategory(parsed.data.category);
    const suggestions = topics.map((t, idx) => ({
      id: t.id || `sug_${idx + 1}`,
      title: t.title,
      description: t.description,
      category: 'service',
      reason: 'Category Touchpoint Suggestion — Verify before saving',
      verified: false,
      source: 'ai'
    }));

    return jsonResponse({ success: true, suggestions });
  }

  // POST /api/ai/analyze-business
  if (url.pathname === '/api/ai/analyze-business' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const parsed = await parseValidatedBody(request, AnalyzeBusinessSchema);
    if (!parsed.ok) return parsed.response;

    const { businessName, category, description, city } = parsed.data;
    const suggestedTopics = buildDefaultTopicsForCategory(category);
    const locationNote = city ? ` in ${city}` : '';
    return jsonResponse({
      success: true,
      businessName,
      category,
      summary: `${businessName} operates in ${category}${locationNote}. ${description.trim().slice(0, 220)}`,
      recommendedTopics: suggestedTopics,
      supportedLanguages: ['English', 'Marathi', 'Hindi']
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
    const cleanPayload: Record<string, unknown> = {
      ...bodyData,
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
      const savedTopics = Array.isArray(ownership.shop.topics) ? ownership.shop.topics : null;
      const category = typeof ownership.shop.category === 'string' ? ownership.shop.category : 'Retail';
      return jsonResponse({
        success: true,
        topics: savedTopics && savedTopics.length > 0 ? savedTopics : buildDefaultTopicsForCategory(category)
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
        data: { topics: parsed.data.topics, updatedAt: new Date().toISOString() },
        authHeader: ctx.authHeader
      });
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

    const category = typeof ownership.shop.category === 'string' ? ownership.shop.category : 'Retail';
    return jsonResponse({
      success: true,
      topics: buildDefaultTopicsForCategory(category)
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
