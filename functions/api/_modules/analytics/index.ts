import { requireAuthenticated } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import { createFirestoreDoc, runFirestoreQuery } from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { RecordEventSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';

function daysAgoKey(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

export async function handleAnalyticsRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/analytics/keywords?businessId=...&days=7|30 (Part C §2 Owner Keyword Intelligence)
  if (url.pathname === '/api/analytics/keywords' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = (url.searchParams.get('businessId') || '').trim();
    if (!bizId) {
      return errorResponse('BUSINESS_ID_REQUIRED', 'businessId query parameter is required.', 400);
    }

    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);

    let shardRows: Record<string, unknown>[] = [];
    try {
      shardRows = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'shop_keyword_stats',
        field: 'businessId',
        value: bizId,
        limit: 500,
        authHeader: adminHeader || ctx.authHeader
      });
    } catch (err: unknown) {
      console.warn('[analytics] shop_keyword_stats read skipped:', err instanceof Error ? err.message : 'unknown');
    }

    const cutoff7 = daysAgoKey(7);
    const cutoff14 = daysAgoKey(14);
    const cutoff30 = daysAgoKey(30);

    const agg = new Map<
      string,
      {
        keywordKey: string;
        label: string;
        count30d: number;
        count7d: number;
        prev7d: number;
        ratingSum: number;
        ratingCount: number;
        english: number;
        marathi: number;
        hindi: number;
      }
    >();

    for (const r of shardRows) {
      const dateStr = String(r.date || '');
      if (dateStr && dateStr < cutoff30) continue;
      const key = String(r.keywordKey || '');
      if (!key) continue;
      const entry = agg.get(key) || {
        keywordKey: key,
        label: String(r.keywordLabel || key),
        count30d: 0,
        count7d: 0,
        prev7d: 0,
        ratingSum: 0,
        ratingCount: 0,
        english: 0,
        marathi: 0,
        hindi: 0
      };
      const c = Number(r.count || 0);
      entry.count30d += c;
      if (!dateStr || dateStr >= cutoff7) {
        entry.count7d += c;
      } else if (dateStr >= cutoff14) {
        entry.prev7d += c;
      }
      entry.ratingSum += Number(r.ratingSum || 0);
      entry.ratingCount += Number(r.ratingCount || 0);
      entry.english += Number(r.lang_english || 0);
      entry.marathi += Number(r.lang_marathi || 0);
      entry.hindi += Number(r.lang_hindi || 0);
      agg.set(key, entry);
    }

    const topKeywords = Array.from(agg.values())
      .map((item) => {
        const avgRating =
          item.ratingCount > 0 ? Number((item.ratingSum / item.ratingCount).toFixed(1)) : null;
        const trendDelta = item.count7d - item.prev7d;
        return {
          keywordKey: item.keywordKey,
          label: item.label,
          count: item.count30d,
          count7d: item.count7d,
          trendDelta,
          avgRating,
          languageSplit: {
            english: item.english,
            marathi: item.marathi,
            hindi: item.hindi
          }
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    const shopName = String(ownership.shop.businessName || ownership.shop.shopName || 'Your Business');
    const shopCity = String(ownership.shop.city || '').trim();
    const shopCategory = String(ownership.shop.category || 'local business').replace(/_/g, ' ');
    const topLabels = topKeywords.slice(0, 4).map((k) => k.label);

    const profileSuggestions = {
      disclaimer: 'Insights only — no Google ranking guarantee.',
      descriptionDraft:
        topLabels.length > 0
          ? `${shopName} is a ${shopCategory}${shopCity ? ` in ${shopCity}` : ''}. Customers frequently mention ${topLabels.join(', ')} in their visit notes.`
          : `${shopName} is a ${shopCategory}${shopCity ? ` in ${shopCity}` : ''}. Collect real customer feedback to unlock tailored Google Business Profile wording suggestions.`,
      suggestedServices: topKeywords.slice(0, 6).map((k) => k.label)
    };

    return jsonResponse({
      success: true,
      businessId: bizId,
      topKeywords,
      profileSuggestions
    });
  }

  // GET /api/analytics?businessId=...
  if (url.pathname === '/api/analytics' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const bizId = (url.searchParams.get('businessId') || '').trim();
    if (!bizId) {
      return errorResponse('BUSINESS_ID_REQUIRED', 'businessId query parameter is required.', 400);
    }

    const ownership = await verifyShopOwnership(ctx, bizId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    let qrScans = 0;
    let assistancePageViews = 0;
    let aiDraftsGenerated = 0;
    let reviewsCopied = 0;
    let googleReviewClicks = 0;
    let recentActivity: Record<string, unknown>[] = [];

    try {
      const events = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'qr_scan_events',
        field: 'businessId',
        value: bizId,
        limit: 100,
        authHeader: ctx.authHeader
      });

      recentActivity = events.slice(0, 15);
      for (const ev of events) {
        const eventType = typeof ev.eventType === 'string' ? ev.eventType.toUpperCase() : '';
        if (eventType === 'QR_SCAN' || eventType === 'SCAN') qrScans++;
        else if (eventType === 'PAGE_VIEW' || eventType === 'ASSISTANCE_VIEW') assistancePageViews++;
        else if (eventType === 'AI_DRAFT_GENERATED') aiDraftsGenerated++;
        else if (eventType === 'REVIEW_COPIED') reviewsCopied++;
        else if (eventType === 'GOOGLE_REVIEW_CLICK') googleReviewClicks++;
      }
    } catch (err: unknown) {
      console.warn('[analytics] telemetry read fault isolated:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse({
      businessId: bizId,
      ownerUid: ctx.authUser!.uid,
      totalScans: qrScans,
      scansToday: 0,
      scansThisWeek: qrScans,
      scansThisMonth: qrScans,
      activeQrCodes: typeof ownership.shop.uniqueQrCode === 'string' && ownership.shop.uniqueQrCode ? 1 : 0,
      totalQrCodes: typeof ownership.shop.uniqueQrCode === 'string' && ownership.shop.uniqueQrCode ? 1 : 0,
      eventsBreakdown: {
        qrScans,
        assistancePageViews,
        aiDraftsGenerated,
        reviewsCopied,
        googleReviewClicks
      },
      chartData: [],
      qrBreakdown: [],
      recentActivity
    });
  }

  // POST /api/events — Fault-isolated customer/scan event tracking
  if (url.pathname === '/api/events' && request.method === 'POST') {
    const parsed = await parseValidatedBody(request, RecordEventSchema);
    if (!parsed.ok) return parsed.response;

    createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'qr_scan_events',
      data: {
        eventType: parsed.data.eventType,
        qrCode: parsed.data.qrCode || '',
        businessId: parsed.data.businessId || '',
        metadata: JSON.stringify(parsed.data.metadata || {}),
        createdAt: new Date().toISOString()
      }
    }).catch((err: unknown) => {
      console.warn('[analytics] event ingestion fault isolated:', err instanceof Error ? err.message : 'unknown');
    });

    return jsonResponse({ success: true });
  }

  return null;
}
