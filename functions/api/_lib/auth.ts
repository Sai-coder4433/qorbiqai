/**
 * Server-side Firebase ID Token verifier for Cloudflare Pages Functions.
 * Uses WebCrypto RS256 against Google's official Secure Token JWKs.
 * Fail-closed: never falls back to client-supplied UID/email headers.
 */

import { ALL_ADMIN_SECTIONS, AdminSectionKey, sanitizeEmployeeSections } from './admin-sections.ts';
import { getFirebaseAdminAuthHeader } from './firebase-admin.ts';
import { getFirestoreDoc, runFirestoreQuery } from './firestore.repo.ts';
import { errorResponse } from './http.ts';
import type { ApiContext } from './types.ts';

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  role: 'SUPER_ADMIN' | 'SALES_TEAM' | 'SUPPORT' | 'CLIENT';
  emailVerified: boolean;
  mfaVerified: boolean;
  isMasterAdmin?: boolean;
  allowedSections?: string[];
}

export interface AuthVerificationResult {
  ok: boolean;
  user?: VerifiedAuthUser;
  status: number;
  error?: string;
}

interface JwkKey extends JsonWebKey {
  kid: string;
  alg?: string;
  use?: string;
}

interface JwkCacheEntry {
  keys: Map<string, CryptoKey>;
  expiresAt: number;
}

const JWK_ENDPOINT =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let jwkCache: JwkCacheEntry | null = null;

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

async function getGooglePublicKey(kid: string): Promise<CryptoKey | null> {
  const now = Date.now();
  if (jwkCache && now < jwkCache.expiresAt) {
    const cached = jwkCache.keys.get(kid);
    if (cached) return cached;
  }

  const res = await fetch(JWK_ENDPOINT, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(5000)
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase JWKs (HTTP ${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  const body = (await res.json()) as { keys?: JwkKey[] };
  if (!body.keys || !Array.isArray(body.keys)) {
    throw new Error('Malformed Firebase JWK response');
  }

  const keyMap = new Map<string, CryptoKey>();
  for (const jwk of body.keys) {
    if (!jwk.kid) continue;
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    keyMap.set(jwk.kid, cryptoKey);
  }

  jwkCache = {
    keys: keyMap,
    expiresAt: now + maxAgeSec * 1000
  };

  return keyMap.get(kid) || null;
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  role?: string;
  admin?: boolean;
  amr?: string[];
  firebase?: {
    sign_in_second_factor?: string;
    sign_in_provider?: string;
  };
}

export async function verifyFirebaseBearerToken(
  request: Request,
  projectId: string
): Promise<AuthVerificationResult> {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing or invalid Authorization Bearer token.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed authentication token.' };
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;

  let header: JwtHeader;
  let payload: FirebaseJwtPayload;
  try {
    header = decodeBase64UrlJson<JwtHeader>(headerSeg);
    payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadSeg);
  } catch {
    return { ok: false, status: 401, error: 'Invalid token encoding.' };
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return { ok: false, status: 401, error: 'Unsupported token signature algorithm.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (
    payload.iss !== expectedIssuer ||
    payload.aud !== projectId ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return { ok: false, status: 401, error: 'Token claims invalid or expired.' };
  }

  try {
    const publicKey = await getGooglePublicKey(header.kid);
    if (!publicKey) {
      return { ok: false, status: 401, error: 'Signing key not recognized.' };
    }

    const signedData = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const signatureBytes = base64UrlToUint8Array(sigSeg);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      signatureBytes,
      signedData
    );

    if (!valid) {
      return { ok: false, status: 401, error: 'Invalid token signature.' };
    }

    let role: VerifiedAuthUser['role'] = 'CLIENT';
    if (payload.admin === true || payload.role === 'SUPER_ADMIN' || payload.role === 'super_admin') {
      role = 'SUPER_ADMIN';
    } else if (payload.role === 'SALES_TEAM' || payload.role === 'sales') {
      role = 'SALES_TEAM';
    } else if (payload.role === 'SUPPORT' || payload.role === 'support') {
      role = 'SUPPORT';
    }

    const mfaVerified = Boolean(
      payload.firebase?.sign_in_second_factor ||
        (Array.isArray(payload.amr) && payload.amr.includes('mfa'))
    );

    return {
      ok: true,
      status: 200,
      user: {
        uid: payload.sub,
        email: (payload.email || '').toLowerCase().trim(),
        role,
        emailVerified: Boolean(payload.email_verified),
        mfaVerified
      }
    };
  } catch {
    return { ok: false, status: 401, error: 'Token cryptographic verification failed.' };
  }
}

export interface AdminPortalAccessResult {
  allowed: boolean;
  isMasterAdmin: boolean;
  allowedSections: string[];
  employeeDoc?: Record<string, unknown>;
}

/**
 * Resolves whether the authenticated caller is Master Super Admin (custom claim SUPER_ADMIN)
 * or an active Employee explicitly granted section-level access by the Master Super Admin.
 */
export async function resolveAdminPortalAccess(ctx: ApiContext): Promise<AdminPortalAccessResult> {
  if (!ctx.authUser) {
    return { allowed: false, isMasterAdmin: false, allowedSections: [] };
  }

  if (ctx.authUser.role === 'SUPER_ADMIN') {
    const all = [...ALL_ADMIN_SECTIONS];
    ctx.authUser.isMasterAdmin = true;
    ctx.authUser.allowedSections = all;
    return { allowed: true, isMasterAdmin: true, allowedSections: all };
  }

  try {
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    if (!adminHeader) {
      return { allowed: false, isMasterAdmin: false, allowedSections: [] };
    }

    let empDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'employees',
      docId: ctx.authUser.uid,
      authHeader: adminHeader
    }).catch(() => null);

    if (!empDoc && ctx.authUser.email) {
      const matches = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'employees',
        field: 'email',
        value: ctx.authUser.email.toLowerCase().trim(),
        limit: 1,
        authHeader: adminHeader
      }).catch(() => []);
      empDoc = matches[0] || null;
    }

    if (!empDoc) {
      return { allowed: false, isMasterAdmin: false, allowedSections: [] };
    }

    const isActive = String(empDoc.status || 'active').toLowerCase() === 'active';
    const portalEnabled = empDoc.portalAccess !== false;
    const allowedSections = sanitizeEmployeeSections(empDoc.allowedSections ?? empDoc.permissions);

    if (!isActive || !portalEnabled || allowedSections.length === 0) {
      return { allowed: false, isMasterAdmin: false, allowedSections: [] };
    }

    ctx.authUser.isMasterAdmin = false;
    ctx.authUser.allowedSections = allowedSections;
    return {
      allowed: true,
      isMasterAdmin: false,
      allowedSections,
      employeeDoc: empDoc
    };
  } catch {
    return { allowed: false, isMasterAdmin: false, allowedSections: [] };
  }
}

/**
 * Verifies the Bearer JWT on an ApiContext and attaches `ctx.authUser`.
 * Returns `null` when authenticated, or an HTTP 401 Response to fail closed.
 */
export async function requireAuthenticated(ctx: ApiContext): Promise<Response | null> {
  const result = await verifyFirebaseBearerToken(ctx.request, ctx.projectId);
  if (!result.ok || !result.user) {
    return errorResponse('UNAUTHORIZED', result.error || 'Valid Firebase ID token is required.', result.status);
  }
  ctx.authUser = result.user;
  return null;
}

/**
 * Enforces Master Super Admin OR authorized Employee with explicit section permission enabled.
 */
export async function requireAdminAccess(
  ctx: ApiContext,
  requiredSection?: AdminSectionKey | null
): Promise<Response | null> {
  const authErr = await requireAuthenticated(ctx);
  if (authErr) return authErr;

  const access = await resolveAdminPortalAccess(ctx);
  if (!access.allowed) {
    return errorResponse(
      'FORBIDDEN',
      'Super Admin or authorized employee access is required for this endpoint.',
      403
    );
  }

  if (requiredSection === 'employees' && !access.isMasterAdmin) {
    return errorResponse(
      'MASTER_ADMIN_REQUIRED',
      'Only Master Super Admin can access employee permissions management.',
      403
    );
  }

  if (requiredSection && !access.isMasterAdmin && !access.allowedSections.includes(requiredSection)) {
    return errorResponse(
      'SECTION_ACCESS_DENIED',
      `Your account does not have access to the "${requiredSection}" Super Admin section.`,
      403
    );
  }

  return null;
}

/**
 * Ensures the request has a valid Bearer token with SUPER_ADMIN role claims
 * (or Master-authorized Employee section access when requiredSection is verified).
 * Returns `null` when authorized, or HTTP 401/403 Response otherwise.
 */
export async function requireSuperAdmin(ctx: ApiContext): Promise<Response | null> {
  return requireAdminAccess(ctx, null);
}

/**
 * Enforces Master/Authorized Admin role plus MFA verification when `REQUIRE_ADMIN_MFA === 'true'`.
 */
export async function requireSuperAdminMfa(ctx: ApiContext): Promise<Response | null> {
  const adminErr = await requireSuperAdmin(ctx);
  if (adminErr) return adminErr;
  if (ctx.env.REQUIRE_ADMIN_MFA === 'true' && !ctx.authUser?.mfaVerified) {
    return errorResponse(
      'MFA_REQUIRED',
      'Multi-Factor Authentication (MFA) is required for privileged manual onboarding and billing actions.',
      403
    );
  }
  return null;
}
