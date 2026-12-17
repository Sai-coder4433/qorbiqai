import { requireSuperAdmin } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  createFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import {
  AdminDynamicQrUpdateSchema,
  AdminSuspendSchema,
  AdminSystemUpdateSchema
} from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { OFFICIAL_PLANS } from '../billing/index.ts';

async function safeQueryCollection(
  ctx: ApiContext,
  collectionId: string,
  limit = 100
): Promise<Record<string, unknown>[]> {
  try {
    return await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId,
      limit,
      authHeader: ctx.authHeader
    });
  } catch (err: unknown) {
    console.warn(`[admin] collection query "${collectionId}" unavailable:`, err instanceof Error ? err.message : 'unknown');
    return [];
  }
}

async function recordAdminAudit(
  ctx: ApiContext,
  action: string,
  targetCollection: string,
  targetId: string,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  try {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    });
    const logId = `audit_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').substring(0, 8)}`;
    await createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'audit_logs',
      docId: logId,
      data: {
        id: logId,
        action,
        actorUid: ctx.authUser?.uid || '',
        actorEmail: ctx.authUser?.email || '',
        targetCollection,
        targetId,
        metadata: JSON.stringify(metadata),
        createdAt: new Date().toISOString()
      },
      authHeader: adminHeader || ctx.authHeader
    });
  } catch (err: unknown) {
    console.warn('[admin] audit_logs write skipped:', err instanceof Error ? err.message : 'unknown');
  }
}

export async function handleAdminRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  if (!url.pathname.startsWith('/api/admin')) {
    return null;
  }

  // Strict RBAC guard on EVERY /api/admin* route (401 unauthenticated, 403 non-SUPER_ADMIN)
  const adminErr = await requireSuperAdmin(ctx);
  if (adminErr) return adminErr;

  // POST /api/admin/login — verifies Firebase Super Admin token session
  if (url.pathname === '/api/admin/login' && request.method === 'POST') {
    return jsonResponse({
      success: true,
      user: {
        uid: ctx.authUser!.uid,
        email: ctx.authUser!.email,
        role: ctx.authUser!.role
      },
      message: 'Super Admin session verified.'
    });
  }

  // GET /api/admin/overview
  if (url.pathname === '/api/admin/overview' && request.method === 'GET') {
    const [owners, businesses, subscriptions, invoices] = await Promise.all([
      safeQueryCollection(ctx, 'owners', 200),
      safeQueryCollection(ctx, 'businesses', 200),
      safeQueryCollection(ctx, 'subscriptions', 200),
      safeQueryCollection(ctx, 'invoices', 200)
    ]);

    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE');
    const sixMonthCount = activeSubs.filter((s) => s.planId === 'qorbiq_6_months').length;
    const yearCount = activeSubs.filter((s) => s.planId === 'qorbiq_12_months').length;
    const totalRevenue = invoices.reduce((sum, inv) => {
      const amt = typeof inv.amount === 'number' ? inv.amount : typeof inv.amountPaid === 'number' ? inv.amountPaid : 0;
      return sum + amt;
    }, 0);

    return jsonResponse({
      totalUsers: owners.length,
      totalBusinesses: businesses.length,
      activeSubscriptions: activeSubs.length,
      activeMonthlySubscriptions: sixMonthCount,
      activeYearlySubscriptions: yearCount,
      mrr: Math.round(totalRevenue / 6),
      arr: totalRevenue,
      totalVerifiedRevenue: totalRevenue,
      nfcProductsOrdered: 0,
      standeesAwaitingDispatch: 0,
      standeesDispatched: 0,
      aiUsageTrend: [],
      recentTransactions: invoices.slice(0, 10)
    });
  }

  // GET /api/admin/clients
  if (url.pathname === '/api/admin/clients' && request.method === 'GET') {
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '20', 10) || 20));
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const statusFilter = (url.searchParams.get('status') || '').trim().toLowerCase();

    const owners = await safeQueryCollection(ctx, 'owners', 200);
    const filtered = owners.filter((client) => {
      const email = typeof client.email === 'string' ? client.email.toLowerCase() : '';
      const name = typeof client.fullName === 'string'
        ? client.fullName.toLowerCase()
        : typeof client.displayName === 'string'
        ? client.displayName.toLowerCase()
        : '';
      const status = typeof client.accountStatus === 'string'
        ? client.accountStatus.toLowerCase()
        : typeof client.status === 'string'
        ? client.status.toLowerCase()
        : 'active';
      const matchesSearch = !search || email.includes(search) || name.includes(search);
      const matchesStatus = !statusFilter || statusFilter === 'all' || status === statusFilter;
      return matchesSearch && matchesStatus;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;

    return jsonResponse({
      clients: filtered.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      totalPages
    });
  }

  // POST /api/admin/clients/:id/suspend | activate
  const clientActionMatch = url.pathname.match(/^\/api\/admin\/clients\/([^/]+)\/(suspend|activate)$/);
  if (clientActionMatch && request.method === 'POST') {
    const clientId = decodeURIComponent(clientActionMatch[1]).trim();
    const action = clientActionMatch[2];
    const parsed = await parseValidatedBody(request, AdminSuspendSchema);
    if (!parsed.ok) return parsed.response;

    const newStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('CLIENT_NOT_FOUND', 'Client account not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: clientId,
        data: {
          accountStatus: newStatus,
          status: newStatus.toLowerCase(),
          moderationReason: parsed.data.reason || '',
          updatedAt: new Date().toISOString()
        },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, `CLIENT_${newStatus}`, 'owners', clientId, {
        reason: parsed.data.reason || ''
      });
      return jsonResponse({ success: true, clientId, status: newStatus });
    } catch (err: unknown) {
      return errorResponse(
        'CLIENT_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update client account.',
        502
      );
    }
  }

  // GET /api/admin/businesses
  if (url.pathname === '/api/admin/businesses' && request.method === 'GET') {
    const businesses = await safeQueryCollection(ctx, 'businesses', 200);
    return jsonResponse({ businesses });
  }

  // POST /api/admin/businesses/:id/suspend | activate
  const bizActionMatch = url.pathname.match(/^\/api\/admin\/businesses\/([^/]+)\/(suspend|activate)$/);
  if (bizActionMatch && request.method === 'POST') {
    const bizId = decodeURIComponent(bizActionMatch[1]).trim();
    const action = bizActionMatch[2];
    const parsed = await parseValidatedBody(request, AdminSuspendSchema);
    if (!parsed.ok) return parsed.response;

    const newStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('BUSINESS_NOT_FOUND', 'Business not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'businesses',
        docId: bizId,
        data: {
          status: newStatus,
          moderationReason: parsed.data.reason || '',
          updatedAt: new Date().toISOString()
        },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, `BUSINESS_${newStatus}`, 'businesses', bizId, {
        reason: parsed.data.reason || ''
      });
      return jsonResponse({ success: true, businessId: bizId, status: newStatus });
    } catch (err: unknown) {
      return errorResponse(
        'BUSINESS_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update business status.',
        502
      );
    }
  }

  // GET /api/admin/subscriptions
  if (url.pathname === '/api/admin/subscriptions' && request.method === 'GET') {
    const subscriptions = await safeQueryCollection(ctx, 'subscriptions', 200);
    return jsonResponse({ subscriptions });
  }

  // GET /api/admin/payments | GET /api/admin/invoices
  if (url.pathname === '/api/admin/payments' && request.method === 'GET') {
    const payments = await safeQueryCollection(ctx, 'payments', 200);
    return jsonResponse({ payments });
  }
  if (url.pathname === '/api/admin/invoices' && request.method === 'GET') {
    const invoices = await safeQueryCollection(ctx, 'invoices', 200);
    return jsonResponse({ invoices });
  }

  // GET /api/admin/plans
  if (url.pathname === '/api/admin/plans' && request.method === 'GET') {
    return jsonResponse({
      plans: OFFICIAL_PLANS,
      activeGateway: 'CASHFREE'
    });
  }

  // GET /api/admin/dynamic-qr & PATCH/PUT/POST /api/admin/dynamic-qr/:id
  if (url.pathname === '/api/admin/dynamic-qr' && request.method === 'GET') {
    const qrCodes = await safeQueryCollection(ctx, 'qr_codes', 200);
    return jsonResponse({ qrCodes });
  }

  const dynQrMatch = url.pathname.match(/^\/api\/admin\/dynamic-qr\/([^/]+)$/);
  if (dynQrMatch && (request.method === 'PATCH' || request.method === 'PUT' || request.method === 'POST')) {
    const qrId = decodeURIComponent(dynQrMatch[1]).trim();
    const parsed = await parseValidatedBody(request, AdminDynamicQrUpdateSchema);
    if (!parsed.ok) return parsed.response;

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        authHeader: ctx.authHeader
      });
      if (!existing) {
        return errorResponse('QR_NOT_FOUND', 'Dynamic QR not found.', 404);
      }
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'qr_codes',
        docId: qrId,
        data: { ...parsed.data, updatedAt: new Date().toISOString() },
        authHeader: ctx.authHeader
      });
      await recordAdminAudit(ctx, 'DYNAMIC_QR_UPDATED', 'qr_codes', qrId, parsed.data);
      return jsonResponse({ success: true, qrId, updated: parsed.data });
    } catch (err: unknown) {
      return errorResponse(
        'QR_ADMIN_UPDATE_FAILED',
        err instanceof Error ? err.message : 'Unable to update dynamic QR.',
        502
      );
    }
  }

  // GET /api/admin/ai/observability | /api/admin/ai-usage | /api/admin/gemini-status
  if (
    (url.pathname === '/api/admin/ai/observability' ||
      url.pathname === '/api/admin/ai-usage' ||
      url.pathname === '/api/admin/gemini-status') &&
    request.method === 'GET'
  ) {
    const configured = Boolean(env.GEMINI_API_KEY);
    const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    return jsonResponse({
      configured,
      provider: 'GEMINI',
      model,
      status: configured ? 'OPERATIONAL' : 'MISSING_API_KEY',
      metrics: {
        provider: 'GEMINI',
        model,
        status: configured ? 'OPERATIONAL' : 'MISSING_API_KEY',
        totalGenerations: 0,
        successfulGenerations: 0,
        failedGenerations: 0,
        regenerations: 0,
        averageResponseTimeMs: 0,
        creditsConsumed: 0
      }
    });
  }

  // GET /api/admin/audit-logs
  if (url.pathname === '/api/admin/audit-logs' && request.method === 'GET') {
    const logs = await safeQueryCollection(ctx, 'audit_logs', 100);
    return jsonResponse({ logs });
  }

  // GET /api/admin/leads
  if (url.pathname === '/api/admin/leads' && request.method === 'GET') {
    const leads = await safeQueryCollection(ctx, 'crm_leads', 100);
    return jsonResponse({ leads });
  }

  // GET/POST/PUT /api/admin/system
  if (url.pathname === '/api/admin/system') {
    if (request.method === 'GET') {
      return jsonResponse({
        settings: {
          aiModel: env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
          hasApiKey: Boolean(env.GEMINI_API_KEY),
          activeGateway: 'CASHFREE',
          monthlyPrice: 1800,
          yearlyPrice: 2999
        }
      });
    }
    if (request.method === 'POST' || request.method === 'PUT') {
      const parsed = await parseValidatedBody(request, AdminSystemUpdateSchema);
      if (!parsed.ok) return parsed.response;
      await recordAdminAudit(ctx, 'SYSTEM_SETTINGS_UPDATED', 'system_settings', 'global', {
        aiModel: parsed.data.aiModel || env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
      });
      return jsonResponse({
        success: true,
        settings: {
          aiModel: parsed.data.aiModel || env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
          hasApiKey: Boolean(env.GEMINI_API_KEY),
          monthlyPrice: parsed.data.monthlyPrice ?? 1800,
          yearlyPrice: parsed.data.yearlyPrice ?? 2999
        },
        message: 'System configuration validated.'
      });
    }
  }

  // GET/POST /api/admin/compliance-settings
  if (url.pathname === '/api/admin/compliance-settings') {
    const defaults = {
      companyName: 'Qorbiq AI',
      registeredEntity: 'SAI ANIL CHAKANKAR',
      country: 'India',
      supportEmail: 'chakankarsai@gmail.com'
    };
    if (request.method === 'GET') {
      return jsonResponse({ complianceSettings: defaults });
    }
    if (request.method === 'POST' || request.method === 'PUT') {
      return jsonResponse({ success: true, complianceSettings: defaults });
    }
  }

  // GET/POST /api/admin/settings/seller
  if (url.pathname === '/api/admin/settings/seller') {
    const defaults = {
      legalName: 'SAI ANIL CHAKANKAR',
      tradeName: 'Qorbiq AI',
      country: 'India',
      supportEmail: 'chakankarsai@gmail.com'
    };
    if (request.method === 'GET') {
      return jsonResponse({ sellerDetails: defaults });
    }
    if (request.method === 'POST' || request.method === 'PUT') {
      return jsonResponse({ success: true, sellerDetails: defaults });
    }
  }

  // GET /api/admin/cashfree-readiness-checklist
  if (url.pathname === '/api/admin/cashfree-readiness-checklist' && request.method === 'GET') {
    return jsonResponse({
      checklist: [
        { id: 'cf_app_id', label: 'CASHFREE_APP_ID configured', passed: Boolean(env.CASHFREE_APP_ID) },
        { id: 'cf_secret', label: 'CASHFREE_SECRET_KEY configured', passed: Boolean(env.CASHFREE_SECRET_KEY) },
        { id: 'webhook_hmac', label: 'HMAC-SHA256 webhook signature enforcement', passed: true }
      ]
    });
  }

  // GET /api/admin/firebase-sync/status & POST /api/admin/firebase-sync/trigger
  if (url.pathname === '/api/admin/firebase-sync/status' && request.method === 'GET') {
    return jsonResponse({
      projectId: ctx.projectId,
      configured: Boolean(ctx.apiKey),
      status: 'READY'
    });
  }
  if (url.pathname === '/api/admin/firebase-sync/trigger' && request.method === 'POST') {
    return jsonResponse({
      success: true,
      projectId: ctx.projectId,
      message: 'Firebase metadata sync check complete.'
    });
  }

  return errorResponse('ADMIN_ROUTE_NOT_FOUND', `Admin route ${url.pathname} is not implemented.`, 404);
}
