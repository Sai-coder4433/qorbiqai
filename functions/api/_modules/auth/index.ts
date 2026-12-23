import { requireAuthenticated, resolveAdminPortalAccess } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  getFirestoreDoc,
  patchFirestoreDoc,
  createFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { AuthSignupSchema, AuthSyncSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';

async function loadOwnerProfile(ctx: ApiContext, uid: string): Promise<Record<string, unknown> | null> {
  try {
    const ownerDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'owners',
      docId: uid,
      authHeader: ctx.authHeader
    });
    if (ownerDoc) return ownerDoc;

    return await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'users',
      docId: uid,
      authHeader: ctx.authHeader
    });
  } catch (err: unknown) {
    console.warn('[auth] owner profile lookup fallback:', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

export async function handleAuthRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request } = ctx;

  // POST /api/auth/signup
  if (url.pathname === '/api/auth/signup' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const parsed = await parseValidatedBody(request, AuthSignupSchema);
    if (!parsed.ok) return parsed.response;

    const { name, businessName, phone, termsAccepted } = parsed.data;
    const userId = authUser.uid;
    const businessId = `biz_${userId}`;
    const cleanEmail = authUser.email;
    const cleanName = name.trim() || cleanEmail.split('@')[0] || 'Business Owner';
    const cleanBizName = (businessName || `${cleanName}'s Business`).trim();
    const nowIso = new Date().toISOString();

    const ownerRecord = {
      uid: userId,
      email: cleanEmail,
      fullName: cleanName,
      displayName: cleanName,
      mobile: phone ? phone.trim() : '',
      phone: phone ? phone.trim() : '',
      role: 'CLIENT',
      accountStatus: 'active',
      status: 'active',
      emailVerified: authUser.emailVerified,
      termsAccepted: termsAccepted ?? true,
      profileCompleted: true,
      onboardingStatus: 'NOT_STARTED',
      updatedAt: nowIso
    };

    try {
      const existing = await getFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'owners',
        docId: userId,
        authHeader: ctx.authHeader
      });
      if (existing) {
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'owners',
          docId: userId,
          data: ownerRecord,
          authHeader: ctx.authHeader
        });
      } else {
        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'owners',
          docId: userId,
          data: { ...ownerRecord, createdAt: nowIso },
          authHeader: ctx.authHeader
        });
      }
    } catch (err: unknown) {
      console.warn('[auth] non-fatal owner persistence skip:', err instanceof Error ? err.message : 'unknown');
    }

    return jsonResponse(
      {
        user: {
          uid: userId,
          email: cleanEmail,
          displayName: cleanName,
          phone: phone ? phone.trim() : '',
          role: 'CLIENT',
          status: 'active',
          emailVerified: authUser.emailVerified,
          termsAccepted: termsAccepted ?? true,
          onboardingStatus: 'NOT_STARTED',
          onboardingCompletedAt: null,
          onboardingVersion: 1
        },
        subscription: null,
        business: {
          id: businessId,
          ownerUid: userId,
          businessName: cleanBizName,
          category: 'Retail & Store',
          description: '',
          city: '',
          state: '',
          country: 'India',
          primaryLanguage: 'en',
          googleReviewUrl: '',
          onboardingStatus: 'NOT_STARTED',
          onboardingCompleted: false
        },
        message: 'Account created successfully.'
      },
      201
    );
  }

  // POST /api/auth/login
  if (url.pathname === '/api/auth/login' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const [profile, adminAccess] = await Promise.all([
      loadOwnerProfile(ctx, authUser.uid),
      resolveAdminPortalAccess(ctx)
    ]);
    const displayName =
      typeof profile?.displayName === 'string' && profile.displayName
        ? profile.displayName
        : typeof profile?.fullName === 'string' && profile.fullName
        ? profile.fullName
        : authUser.email.split('@')[0] || 'User';

    return jsonResponse({
      user: {
        uid: authUser.uid,
        email: authUser.email,
        displayName,
        role: adminAccess.isMasterAdmin
          ? 'SUPER_ADMIN'
          : adminAccess.allowed
          ? String(adminAccess.employeeDoc?.role || 'STAFF')
          : authUser.role,
        isMasterAdmin: adminAccess.isMasterAdmin,
        allowedAdminSections: adminAccess.allowedSections,
        status: typeof profile?.status === 'string' ? profile.status : 'active',
        onboardingStatus:
          adminAccess.allowed || authUser.role === 'SUPER_ADMIN'
            ? 'COMPLETED'
            : typeof profile?.onboardingStatus === 'string'
            ? profile.onboardingStatus
            : 'NOT_STARTED'
      },
      message: 'Login successful.'
    });
  }

  // POST /api/auth/sync
  if (url.pathname === '/api/auth/sync' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const parsed = await parseValidatedBody(request, AuthSyncSchema);
    if (!parsed.ok) return parsed.response;

    const cleanName = (parsed.data.displayName || authUser.email.split('@')[0] || 'User').trim();
    const [profile, adminAccess] = await Promise.all([
      loadOwnerProfile(ctx, authUser.uid),
      resolveAdminPortalAccess(ctx)
    ]);

    return jsonResponse({
      user: {
        uid: authUser.uid,
        email: authUser.email,
        displayName: cleanName,
        role: adminAccess.isMasterAdmin
          ? 'SUPER_ADMIN'
          : adminAccess.allowed
          ? String(adminAccess.employeeDoc?.role || 'STAFF')
          : authUser.role,
        isMasterAdmin: adminAccess.isMasterAdmin,
        allowedAdminSections: adminAccess.allowedSections,
        status: typeof profile?.status === 'string' ? profile.status : 'active',
        emailVerified: authUser.emailVerified,
        onboardingStatus:
          adminAccess.allowed || authUser.role === 'SUPER_ADMIN'
            ? 'COMPLETED'
            : typeof profile?.onboardingStatus === 'string'
            ? profile.onboardingStatus
            : 'NOT_STARTED',
        onboardingCompletedAt:
          adminAccess.allowed || authUser.role === 'SUPER_ADMIN'
            ? new Date().toISOString()
            : profile?.onboardingCompletedAt ?? null,
        onboardingVersion: 1
      },
      subscription: null,
      business: null
    });
  }

  // GET /api/auth/me
  if (url.pathname === '/api/auth/me' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const authUser = ctx.authUser!;

    const [profile, adminAccess] = await Promise.all([
      loadOwnerProfile(ctx, authUser.uid),
      resolveAdminPortalAccess(ctx)
    ]);
    const displayName =
      typeof profile?.displayName === 'string' && profile.displayName
        ? profile.displayName
        : typeof profile?.fullName === 'string' && profile.fullName
        ? profile.fullName
        : authUser.email.split('@')[0] || 'User';

    return jsonResponse({
      user: {
        uid: authUser.uid,
        email: authUser.email,
        displayName,
        role: adminAccess.isMasterAdmin
          ? 'SUPER_ADMIN'
          : adminAccess.allowed
          ? String(adminAccess.employeeDoc?.role || 'STAFF')
          : authUser.role,
        isMasterAdmin: adminAccess.isMasterAdmin,
        allowedAdminSections: adminAccess.allowedSections,
        status: typeof profile?.status === 'string' ? profile.status : 'active',
        onboardingStatus:
          adminAccess.allowed || authUser.role === 'SUPER_ADMIN'
            ? 'COMPLETED'
            : typeof profile?.onboardingStatus === 'string'
            ? profile.onboardingStatus
            : 'NOT_STARTED'
      },
      subscription: null,
      business: null
    });
  }

  // POST /api/auth/verify-email
  if (url.pathname === '/api/auth/verify-email' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    return jsonResponse({
      emailVerified: ctx.authUser!.emailVerified,
      message: ctx.authUser!.emailVerified
        ? 'Email is verified.'
        : 'Verification status is managed via Firebase Authentication.'
    });
  }

  // POST /api/auth/forgot-password & /api/auth/reset-password
  if (url.pathname === '/api/auth/forgot-password' && request.method === 'POST') {
    return errorResponse(
      'NOT_SUPPORTED',
      'Use Firebase Authentication password recovery on the /forgot-password screen.',
      400
    );
  }

  // GET /api/auth/export-data — Privacy Data Portability Export (Owner scoped)
  if (url.pathname === '/api/auth/export-data' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;

    const [profile, businesses, subscriptions, invoices] = await Promise.all([
      loadOwnerProfile(ctx, ownerUid),
      runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'businesses',
        field: 'ownerUid',
        value: ownerUid,
        limit: 100,
        authHeader: ctx.authHeader
      }).catch(() => []),
      runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'subscriptions',
        field: 'ownerUid',
        value: ownerUid,
        limit: 100,
        authHeader: ctx.authHeader
      }).catch(() => []),
      runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'invoices',
        field: 'ownerUid',
        value: ownerUid,
        limit: 100,
        authHeader: ctx.authHeader
      }).catch(() => [])
    ]);

    return jsonResponse(
      {
        exportedAt: new Date().toISOString(),
        ownerUid,
        email: ctx.authUser!.email,
        profile,
        businesses,
        subscriptions,
        invoices
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  // POST /api/auth/delete-request — Privacy Account Deletion Request (Audit logged, never destroys invoices/hashes)
  if (url.pathname === '/api/auth/delete-request' && request.method === 'POST') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;
    const ownerUid = ctx.authUser!.uid;
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : 'Owner requested deletion';

    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);

    const requestId = `del_${ownerUid}_${Date.now()}`;
    const nowIso = new Date().toISOString();
    await createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'deletion_requests',
      docId: requestId,
      data: {
        id: requestId,
        ownerUid,
        email: ctx.authUser!.email,
        reason,
        status: 'PENDING_REVIEW',
        createdAt: nowIso
      },
      authHeader: adminHeader || ctx.authHeader
    });

    return jsonResponse(
      {
        success: true,
        requestId,
        status: 'PENDING_REVIEW',
        message: 'Account deletion request recorded. Legal GST invoices remain archived per statutory retention rules.'
      },
      201
    );
  }

  if (url.pathname === '/api/auth/reset-password' && request.method === 'POST') {
    return errorResponse('NOT_SUPPORTED', 'Use Firebase Authentication password reset flow.', 400);
  }

  return null;
}
