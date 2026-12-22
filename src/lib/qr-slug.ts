import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase.ts';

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
 * Normalizes a shop name (e.g. "Wafgaonkar Laxmi Jewellers") to "wafgaonkarlaxmijewellers".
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

/**
 * Checks public_qr_configs to find an unused slug:
 * `<shopname>`, then `<shopname>1`, `<shopname>2`, `<shopname>3`, etc.
 */
export async function allocateClientShopQrSlug(businessName: string): Promise<string> {
  const baseSlug = sanitizeShopQrBaseSlug(businessName);
  if (!db) return baseSlug;

  for (let i = 0; i <= 25; i++) {
    const candidate = i === 0 ? baseSlug : `${baseSlug}${i}`;
    try {
      const snap = await getDoc(doc(db, 'public_qr_configs', candidate));
      if (!snap.exists()) {
        return candidate;
      }
    } catch {
      return candidate;
    }
  }

  const numericTail = (Date.now() % 9000) + 100;
  return `${baseSlug}${numericTail}`;
}
