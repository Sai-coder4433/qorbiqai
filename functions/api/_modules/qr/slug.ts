import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import { getFirestoreDoc, runFirestoreQuery } from '../../_lib/firestore.repo.ts';
import type { ApiContext } from '../../_lib/types.ts';

const RESERVED_SLUGS = new Set([
  'api',
  'app',
  'login',
  'signin',
  'signup',
  'register',
  'admin',
  'superadmin',
  'pricing',
  'features',
  'contact',
  'terms',
  'privacy',
  'privacypolicy',
  'refund',
  'refundpolicy',
  'subscriptionterms',
  'onboarding',
  'r',
  'review',
  'assets',
  'billing',
  'invoices',
  'support',
  'settings',
  'dashboard',
  'analytics',
  'qr',
  'nfc'
]);

/**
 * Converts a shop name like "Wafgaonkar Laxmi Jewellers" into
 * a clean lowercase URL slug: "wafgaonkarlaxmijewellers".
 */
export function sanitizeShopQrBaseSlug(businessName: string): string {
  const normalized = (businessName || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48);

  if (normalized.length < 2) {
    return 'qorbiqshop';
  }
  if (RESERVED_SLUGS.has(normalized)) {
    return `${normalized}shop`;
  }
  return normalized;
}

async function isSlugTaken(
  ctx: ApiContext,
  candidate: string,
  adminAuthHeader: string | null,
  excludeBusinessId?: string
): Promise<boolean> {
  try {
    const pubDoc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'public_qr_configs',
      docId: candidate
    });
    if (pubDoc) {
      return true;
    }
  } catch {
    // Continue checking
  }

  const queryHeader = adminAuthHeader || ctx.authHeader;
  try {
    const qrMatches = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'qr_codes',
      field: 'uniqueCode',
      value: candidate,
      limit: 2,
      authHeader: queryHeader
    });
    if (qrMatches.length > 0) {
      return true;
    }
  } catch {
    // Fallback query ignored if caller lacks index/permissions
  }

  try {
    const bizMatches = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'businesses',
      field: 'uniqueQrCode',
      value: candidate,
      limit: 2,
      authHeader: queryHeader
    });
    const conflict = bizMatches.find(
      (b) => !excludeBusinessId || (typeof b.id === 'string' && b.id !== excludeBusinessId)
    );
    if (conflict) {
      return true;
    }
  } catch {
    // Fallback query ignored if caller lacks cross-tenant read
  }

  return false;
}

/**
 * Allocates a unique clean slug for a shop QR stand:
 * - First shop / stand gets `<shopname>` (e.g. "wafgaonkarlaxmijewellers")
 * - Collisions / additional shops get `<shopname>1`, `<shopname>2`, `<shopname>3`, ...
 */
export async function allocateUniqueShopQrSlug(
  ctx: ApiContext,
  params: {
    businessName: string;
    businessId?: string;
    excludeBusinessId?: string;
  }
): Promise<string> {
  const baseSlug = sanitizeShopQrBaseSlug(params.businessName);
  const adminAuthHeader = await getFirebaseAdminAuthHeader({
    clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
    privateKey: ctx.env.FIREBASE_PRIVATE_KEY
  }).catch(() => null);

  // Try baseSlug first, then baseSlug1, baseSlug2, ..., baseSlug30
  for (let i = 0; i <= 30; i++) {
    const candidate = i === 0 ? baseSlug : `${baseSlug}${i}`;
    const taken = await isSlugTaken(ctx, candidate, adminAuthHeader, params.excludeBusinessId);
    if (!taken) {
      return candidate;
    }
  }

  // Deterministic numeric tail beyond 30 collisions
  const numericTail = (Date.now() % 9000) + 100;
  return `${baseSlug}${numericTail}`;
}
