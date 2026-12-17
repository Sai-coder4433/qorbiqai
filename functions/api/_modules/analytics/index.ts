import { requireAuthenticated } from '../../_lib/auth.ts';
import { createFirestoreDoc, runFirestoreQuery } from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { RecordEventSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';

export async function handleAnalyticsRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request } = ctx;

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
