/**
 * Canonical Super Admin Section Catalog & Route-to-Section Access Mapper.
 * Master Super Admin has full access to all sections (including 'employees').
 * Employees only gain access to the exact sections enabled for them by the Master Super Admin.
 */

export const ALL_ADMIN_SECTIONS = [
  'dashboard',
  'businesses',
  'subscriptions',
  'invoices',
  'payments',
  'plans',
  'dynamic-qr',
  'ai-usage',
  'leads',
  'analytics',
  'audit-logs',
  'settings',
  'employees'
] as const;

export type AdminSectionKey = (typeof ALL_ADMIN_SECTIONS)[number];

export const ASSIGNABLE_EMPLOYEE_SECTIONS: Exclude<AdminSectionKey, 'employees'>[] = [
  'dashboard',
  'businesses',
  'subscriptions',
  'invoices',
  'payments',
  'plans',
  'dynamic-qr',
  'ai-usage',
  'leads',
  'analytics',
  'audit-logs',
  'settings'
];

const ASSIGNABLE_SET = new Set<string>(ASSIGNABLE_EMPLOYEE_SECTIONS);

export function sanitizeEmployeeSections(input: unknown): Exclude<AdminSectionKey, 'employees'>[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Exclude<AdminSectionKey, 'employees'>[] = [];
  for (const raw of input) {
    const clean = String(raw || '').trim();
    if (ASSIGNABLE_SET.has(clean) && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean as Exclude<AdminSectionKey, 'employees'>);
    }
  }
  return out;
}

/**
 * Maps an /api/admin/* or /api/crm/* API pathname to its required section key.
 * Returns null for /api/admin/login (which any authorized Master Admin or active Employee may call).
 */
export function resolveRequiredAdminSection(pathname: string): AdminSectionKey | null {
  if (pathname === '/api/admin/login') return null;

  if (pathname.startsWith('/api/admin/employees')) return 'employees';
  if (pathname === '/api/admin/overview') return 'dashboard';

  if (
    pathname.startsWith('/api/admin/clients') ||
    pathname.startsWith('/api/admin/businesses') ||
    pathname.startsWith('/api/admin/shops') ||
    pathname === '/api/admin/onboard-manual'
  ) {
    return 'businesses';
  }

  if (
    pathname.startsWith('/api/admin/subscriptions') ||
    pathname.startsWith('/api/admin/hardware-orders') ||
    pathname === '/api/admin/billing-settings'
  ) {
    return 'subscriptions';
  }

  if (
    pathname.startsWith('/api/admin/invoices') ||
    /^\/api\/admin\/payments\/[^/]+\/reverse$/.test(pathname)
  ) {
    return 'invoices';
  }

  if (pathname.startsWith('/api/admin/payments')) return 'payments';

  if (
    pathname.startsWith('/api/admin/plans') ||
    pathname.startsWith('/api/admin/recurring-plans')
  ) {
    return 'plans';
  }

  if (pathname.startsWith('/api/admin/dynamic-qr')) return 'dynamic-qr';

  if (
    pathname.startsWith('/api/admin/ai-usage') ||
    pathname.startsWith('/api/admin/keywords')
  ) {
    return 'ai-usage';
  }

  if (
    pathname.startsWith('/api/admin/leads') ||
    pathname.startsWith('/api/admin/crm') ||
    pathname.startsWith('/api/crm/')
  ) {
    return 'leads';
  }

  if (pathname.startsWith('/api/admin/analytics')) return 'analytics';
  if (pathname.startsWith('/api/admin/audit-logs')) return 'audit-logs';

  if (
    pathname.startsWith('/api/admin/system') ||
    pathname.startsWith('/api/admin/compliance-settings') ||
    pathname === '/api/admin/cashfree-readiness-checklist' ||
    pathname.startsWith('/api/admin/firebase-sync') ||
    pathname === '/api/admin/gemini-status' ||
    pathname === '/api/admin/test-gemini'
  ) {
    return 'settings';
  }

  // Default unknown admin sub-routes to settings/dashboard master protection
  return 'dashboard';
}
