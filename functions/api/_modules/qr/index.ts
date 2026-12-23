import { requireAuthenticated } from '../../_lib/auth.ts';
import {
  createFirestoreDoc,
  deleteFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { CreateQrSchema, UpdateQrSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';
import { allocateUniqueShopQrSlug, sanitizeShopQrBaseSlug } from './slug.ts';

async function safeGetDoc(
  ctx: ApiContext,
  collectionPath: string,
  docId: string
): Promise<Record<string, unknown> | null> {
  try {
    return await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath,
      docId
    });
  } catch (err: unknown) {
    console.warn(`[qr] ${collectionPath}/${docId} lookup skipped:`, err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

async function safeQueryCollection(
  ctx: ApiContext,
  collectionId: string,
  field: string,
  value: string
): Promise<Record<string, unknown>[]> {
  try {
    return await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId,
      field,
      value,
      limit: 1
    });
  } catch (err: unknown) {
    console.warn(`[qr] ${collectionId} query skipped:`, err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

interface PublicExperienceCard {
  id: string;
  title: string;
  description?: string;
  icon: string;
}

function normalizePublicExperienceCards(raw: unknown): PublicExperienceCard[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const cards: PublicExperienceCard[] = [];
  for (let i = 0; i < raw.length && cards.length < 8; i++) {
    const item = raw[i];
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const title =
      (typeof rec.title === 'string' && rec.title.trim()) ||
      (typeof rec.topic === 'string' && rec.topic.trim()) ||
      '';
    if (!title) continue;
    cards.push({
      id: (typeof rec.id === 'string' && rec.id.trim()) || `card_${cards.length + 1}`,
      title,
      description: typeof rec.description === 'string' ? rec.description : '',
      icon: (typeof rec.icon === 'string' && rec.icon.trim()) || (cards.length === 0 ? 'Smile' : cards.length === 1 ? 'ThumbsUp' : 'BadgeCheck')
    });
  }
  if (cards.length > 0 && !cards.some((c) => c.title.toLowerCase() === 'something else')) {
    cards.push({ id: 'card_other', title: 'Something Else', icon: 'MessageSquare' });
  }
  return cards;
}

function pickShopLocation(obj: Record<string, unknown> | null): string {
  if (!obj) return '';
  if (typeof obj.location === 'string' && obj.location.trim()) return obj.location.trim();
  const city = typeof obj.city === 'string' ? obj.city.trim() : '';
  const state = typeof obj.state === 'string' ? obj.state.trim() : '';
  return [city, state].filter(Boolean).join(', ');
}

async function resolvePublicShopByQrCode(
  ctx: ApiContext,
  cleanCode: string
): Promise<{
  businessId: string;
  businessName: string;
  category: string;
  location: string;
  logoUrl: string;
  googleReviewUrl: string;
  routingMode: string;
  experienceCards: PublicExperienceCard[];
} | null> {
  // 1. Primary public QR config collection (allowed unauthenticated by firestore.rules)
  const publicCfg = await safeGetDoc(ctx, 'public_qr_configs', cleanCode);
  if (publicCfg && typeof publicCfg.googleReviewUrl === 'string' && publicCfg.googleReviewUrl) {
    if (publicCfg.status === 'PAUSED' || publicCfg.status === 'DISABLED') {
      return null;
    }
    const businessId = typeof publicCfg.businessId === 'string' && publicCfg.businessId ? publicCfg.businessId : cleanCode;
    let experienceCards = normalizePublicExperienceCards(publicCfg.experienceCards);
    let logoUrl = typeof publicCfg.logoUrl === 'string' ? publicCfg.logoUrl : '';
    let location = pickShopLocation(publicCfg);

    if ((experienceCards.length === 0 || !logoUrl || !location) && businessId !== cleanCode) {
      const biz = await safeGetDoc(ctx, 'businesses', businessId);
      if (biz) {
        if (experienceCards.length === 0) {
          experienceCards = normalizePublicExperienceCards(biz.topics ?? biz.experienceCards);
        }
        if (!logoUrl && typeof biz.logoUrl === 'string') {
          logoUrl = biz.logoUrl;
        }
        if (!location) {
          location = pickShopLocation(biz);
        }
      }
    }
    return {
      businessId,
      businessName: typeof publicCfg.businessName === 'string' && publicCfg.businessName ? publicCfg.businessName : 'Local Business',
      category: typeof publicCfg.category === 'string' ? publicCfg.category : 'Business',
      location,
      logoUrl,
      googleReviewUrl: publicCfg.googleReviewUrl,
      routingMode: typeof publicCfg.routingMode === 'string' ? publicCfg.routingMode : 'AI_ASSISTANCE_PAGE',
      experienceCards
    };
  }

  // 2. Fallback to qr_codes document ID
  const tryDoc = await safeGetDoc(ctx, 'qr_codes', cleanCode);
  if (tryDoc && typeof tryDoc.businessId === 'string' && tryDoc.businessId) {
    const biz = await safeGetDoc(ctx, 'businesses', tryDoc.businessId);
    if (biz) {
      return {
        businessId: tryDoc.businessId,
        businessName: typeof biz.businessName === 'string' && biz.businessName ? biz.businessName : 'Local Business',
        category: typeof biz.category === 'string' ? biz.category : 'Business',
        location: pickShopLocation(biz),
        logoUrl: typeof biz.logoUrl === 'string' ? biz.logoUrl : '',
        googleReviewUrl: typeof biz.googleReviewUrl === 'string' ? biz.googleReviewUrl : '',
        routingMode: typeof biz.routingMode === 'string' ? biz.routingMode : 'AI_ASSISTANCE_PAGE',
        experienceCards: normalizePublicExperienceCards(biz.topics ?? biz.experienceCards)
      };
    }
  }

  // 3. Fallback to qr_codes query by uniqueCode
  const qrMatches = await safeQueryCollection(ctx, 'qr_codes', 'uniqueCode', cleanCode);
  if (qrMatches[0] && typeof qrMatches[0].businessId === 'string' && qrMatches[0].businessId) {
    const biz = await safeGetDoc(ctx, 'businesses', qrMatches[0].businessId);
    if (biz) {
      return {
        businessId: qrMatches[0].businessId,
        businessName: typeof biz.businessName === 'string' && biz.businessName ? biz.businessName : 'Local Business',
        category: typeof biz.category === 'string' ? biz.category : 'Business',
        location: pickShopLocation(biz),
        logoUrl: typeof biz.logoUrl === 'string' ? biz.logoUrl : '',
        googleReviewUrl: typeof biz.googleReviewUrl === 'string' ? biz.googleReviewUrl : '',
        routingMode: typeof biz.routingMode === 'string' ? biz.routingMode : 'AI_ASSISTANCE_PAGE',
        experienceCards: normalizePublicExperienceCards(biz.topics ?? biz.experienceCards)
      };
    }
  }

  // 4. Fallback to businesses query by uniqueQrCode
  const bizByCode = await safeQueryCollection(ctx, 'businesses', 'uniqueQrCode', cleanCode);
  if (bizByCode[0]) {
    const b = bizByCode[0];
    return {
      businessId: typeof b.id === 'string' ? b.id : cleanCode,
      businessName: typeof b.businessName === 'string' && b.businessName ? b.businessName : 'Local Business',
      category: typeof b.category === 'string' ? b.category : 'Business',
      location: pickShopLocation(b),
      logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl : '',
      googleReviewUrl: typeof b.googleReviewUrl === 'string' ? b.googleReviewUrl : '',
      routingMode: typeof b.routingMode === 'string' ? b.routingMode : 'AI_ASSISTANCE_PAGE',
      experienceCards: normalizePublicExperienceCards(b.topics ?? b.experienceCards)
    };
  }

  return null;
}

export async function handleQrRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request } = ctx;

  // Public QR Lookup (GET /api/public/qr-lookup/:code)
  const qrLookupMatch = url.pathname.match(/^\/api\/public\/qr-lookup\/([^/]+)$/);
  if (qrLookupMatch && request.method === 'GET') {
    const cleanCode = decodeURIComponent(qrLookupMatch[1]).trim();
    if (!cleanCode) {
      return errorResponse('INVALID_QR_CODE', 'QR code parameter is required.', 400);
    }

    try {
      const found = await resolvePublicShopByQrCode(ctx, cleanCode);
      if (!found || !found.googleReviewUrl) {
        return errorResponse(
          'QR_NOT_FOUND',
          'This QR code is not linked to an active business destination.',
          404
        );
      }

      return jsonResponse({
        valid: true,
        uniqueCode: cleanCode,
        businessId: found.businessId,
        qrLabel: 'Official Table Stand',
        businessName: found.businessName,
        category: found.category,
        location: found.location || '',
        logoUrl: found.logoUrl || '',
        googleReviewUrl: found.googleReviewUrl,
        routingMode: found.routingMode,
        supportedLanguages: ['English', 'मराठी', 'हिंदी'],
        welcomeMessage: `Welcome to ${found.businessName}! Please take 15 seconds to share your review on Google.`,
        experienceCards:
          found.experienceCards.length > 0
            ? found.experienceCards
            : [
              { id: 'card_1', title: 'Customer Service & Hospitality', icon: 'Smile' },
              { id: 'card_2', title: 'Product Quality', icon: 'ThumbsUp' },
              { id: 'card_3', title: 'Cleanliness & Ambience', icon: 'BadgeCheck' },
              { id: 'card_4', title: 'Value for Money', icon: 'BadgeCheck' },
              { id: 'card_5', title: 'Quick Service & Billing', icon: 'Clock' },
              { id: 'card_other', title: 'Something Else', icon: 'MessageSquare' }
            ]
      });
    } catch (err: unknown) {
      return errorResponse(
        'QR_LOOKUP_FAILED',
        err instanceof Error ? err.message : 'Unable to resolve QR code.',
        502
      );
    }
  }

  // GET /api/qr-codes or /api/qr
  if ((url.pathname === '/api/qr-codes' || url.pathname === '/api/qr') && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;
    const bizId = (url.searchParams.get('businessId') || '').trim();

    if (bizId) {
      const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
      if (!ownership.ok) return ownership.response;
    }

    let qrCodes: Record<string, unknown>[] = [];
    try {
      const allOwnerQrs = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'qr_codes',
        field: 'ownerUid',
        value: ownerUid,
        limit: 50,
        authHeader: ctx.authHeader
      });
      qrCodes = bizId ? allOwnerQrs.filter((q) => q.businessId === bizId) : allOwnerQrs;
    } catch (err: unknown) {
      console.warn('[qr] list failed:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({
      qrCodes,
      qrCode: qrCodes[0] || null
    });
  }

  // POST /api/qr-codes or /api/qr
  if ((url.pathname === '/api/qr-codes' || url.pathname === '/api/qr') && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    const parsed = await parseValidatedBody(request, CreateQrSchema);
    if (!parsed.ok) return parsed.response;

    const bizId = (parsed.data.businessId || `biz_${ownerUid}`).trim();
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const shopName =
      (parsed.data.businessName || '').trim() ||
      (typeof ownership.shop.businessName === 'string' && ownership.shop.businessName.trim()) ||
      'Local Business';

    const qrId = `qr_${crypto.randomUUID().replace(/-/g, '').substring(0, 12)}`;
    const code = await allocateUniqueShopQrSlug(ctx, {
      businessName: shopName,
      businessId: bizId
    });
    const label = parsed.data.label || parsed.data.name || 'Primary Dynamic Stand';
    const nowIso = new Date().toISOString();

    const qrItem: Record<string, unknown> = {
      id: qrId,
      businessId: bizId,
      ownerUid,
      name: label,
      label,
      uniqueCode: code,
      destinationUrl: parsed.data.destinationUrl || '',
      routePath: `/r/${code}`,
      status: 'ACTIVE',
      scanCount: 0,
      scansCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    try {
      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        data: qrItem,
        authHeader: ctx.authHeader
      });
      const cards = normalizePublicExperienceCards(ownership.shop.topics ?? ownership.shop.experienceCards);
      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'public_qr_configs',
        docId: code,
        data: {
          uniqueCode: code,
          businessId: bizId,
          ownerUid,
          businessName: shopName,
          category: typeof ownership.shop.category === 'string' ? ownership.shop.category : 'Retail',
          location: pickShopLocation(ownership.shop),
          logoUrl: typeof ownership.shop.logoUrl === 'string' ? ownership.shop.logoUrl : '',
          googleReviewUrl: parsed.data.destinationUrl || (typeof ownership.shop.googleReviewUrl === 'string' ? ownership.shop.googleReviewUrl : ''),
          status: 'ACTIVE',
          experienceCards: cards,
          createdAt: nowIso,
          updatedAt: nowIso
        },
        authHeader: ctx.authHeader
      }).catch(() => undefined);

      // Ensure any previous code_ placeholder stays active in public_qr_configs forever before switching display slug
      const currentShopCode = typeof ownership.shop.uniqueQrCode === 'string' ? ownership.shop.uniqueQrCode.trim() : '';
      const isCompleted = Boolean(ownership.shop.onboardingCompleted) || ownership.shop.onboardingStatus === 'COMPLETED';
      if (currentShopCode && currentShopCode !== code) {
        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'public_qr_configs',
          docId: currentShopCode,
          data: {
            uniqueCode: currentShopCode,
            businessId: bizId,
            ownerUid,
            businessName: shopName,
            category: typeof ownership.shop.category === 'string' ? ownership.shop.category : 'Retail',
            googleReviewUrl: parsed.data.destinationUrl || (typeof ownership.shop.googleReviewUrl === 'string' ? ownership.shop.googleReviewUrl : ''),
            status: 'ACTIVE',
            experienceCards: cards,
            createdAt: nowIso,
            updatedAt: nowIso
          },
          authHeader: ctx.authHeader
        }).catch(() => undefined);
      }
      if (!currentShopCode || (currentShopCode.startsWith('code_') && (!isCompleted || parsed.data.claimCleanSlug))) {
        const slugPatch = {
          uniqueQrCode: code,
          dynamicQrUrl: `${url.origin}/r/${code}`,
          updatedAt: nowIso
        };
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'businesses',
          docId: bizId,
          data: slugPatch,
          authHeader: ctx.authHeader
        }).catch(() => undefined);
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'shops',
          docId: bizId,
          data: slugPatch,
          authHeader: ctx.authHeader
        }).catch(() => undefined);
      }
    } catch (err: unknown) {
      console.warn('[qr] create persistence skipped:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({ qrCode: qrItem, message: 'QR code generated successfully.' }, 201);
  }

  // PATCH/PUT /api/qr-codes/:id
  const qrUpdateMatch = url.pathname.match(/^\/api\/qr-codes\/([^/]+)$/);
  if (qrUpdateMatch && (request.method === 'PATCH' || request.method === 'PUT')) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const qrId = decodeURIComponent(qrUpdateMatch[1]).trim();
    const parsed = await parseValidatedBody(request, UpdateQrSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existingQr = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existingQr) {
        return errorResponse('QR_NOT_FOUND', 'QR code not found.', 404);
      }
      if (ctx.authUser!.role !== 'SUPER_ADMIN' && existingQr.ownerUid !== ctx.authUser!.uid) {
        return errorResponse('FORBIDDEN', 'You do not have permission to update this QR code.', 403);
      }

      const patchData: Record<string, unknown> = { updatedAt: new Date().toISOString() };
      if (parsed.data.label) {
        patchData.label = parsed.data.label;
        patchData.name = parsed.data.label;
      }
      if (parsed.data.status) {
        patchData.status = parsed.data.status;
      }

      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        data: patchData,
        authHeader: ctx.authHeader
      });

      return jsonResponse({
        success: true,
        qrCode: { ...existingQr, ...patchData, id: qrId },
        message: 'QR code updated successfully.'
      });
    } catch (err: unknown) {
      return errorResponse(
        'QR_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update QR code.',
        502
      );
    }
  }

  // DELETE /api/qr-codes/:id
  if (qrUpdateMatch && request.method === 'DELETE') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const qrId = decodeURIComponent(qrUpdateMatch[1]).trim();
    try {
      const existingQr = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existingQr) {
        return errorResponse('QR_NOT_FOUND', 'QR code not found.', 404);
      }
      if (ctx.authUser!.role !== 'SUPER_ADMIN' && existingQr.ownerUid !== ctx.authUser!.uid) {
        return errorResponse('FORBIDDEN', 'You do not have permission to delete this QR code.', 403);
      }

      await deleteFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });

      return jsonResponse({ success: true, id: qrId, message: 'QR stand removed successfully.' });
    } catch (err: unknown) {
      return errorResponse(
        'QR_DELETE_FAILED',
        err instanceof Error ? err.message : 'Unable to delete QR code.',
        502
      );
    }
  }

  // GET/POST /api/nfc-card
  if (url.pathname === '/api/nfc-card' && (request.method === 'GET' || request.method === 'POST')) {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const ownerUid = ctx.authUser!.uid;
    const bizId = (url.searchParams.get('businessId') || `biz_${ownerUid}`).trim();
    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const existingCode = typeof ownership.shop.uniqueQrCode === 'string' && ownership.shop.uniqueQrCode
      ? ownership.shop.uniqueQrCode
      : sanitizeShopQrBaseSlug(typeof ownership.shop.businessName === 'string' ? ownership.shop.businessName : '');

    const nfcItem = {
      id: `nfc_${bizId}`,
      businessId: bizId,
      ownerUid,
      uniqueCode: existingCode,
      dynamicUrl: `${url.origin}/r/${existingCode}`,
      status: 'ACTIVE',
      totalTaps: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    return jsonResponse({ nfcCard: nfcItem });
  }

  return null;
}
