import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_ADMIN_SECTIONS,
  ASSIGNABLE_EMPLOYEE_SECTIONS,
  resolveRequiredAdminSection,
  sanitizeEmployeeSections
} from '../functions/api/_lib/admin-sections.ts';
import { handleAdminRoutes } from '../functions/api/_modules/admin/index.ts';
import type { ApiContext } from '../functions/api/_lib/types.ts';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

function makeCtx(pathname: string, method = 'GET', authHeader = ''): ApiContext {
  const url = new URL(`https://qorbiqai.com${pathname}`);
  return {
    request: new Request(url.toString(), {
      method,
      headers: authHeader ? { Authorization: authHeader } : {}
    }),
    url,
    env: {},
    projectId: 'localos-ai-prod-saas',
    apiKey: 'fake-test-key',
    authHeader
  };
}

async function main() {
  console.log('=== MASTER ADMIN LOCK & EMPLOYEE SECTION ACCESS TEST SUITE ===\n');

  await test('resolveRequiredAdminSection maps all Super Admin sections accurately', () => {
    assert.equal(resolveRequiredAdminSection('/api/admin/login'), null);
    assert.equal(resolveRequiredAdminSection('/api/admin/employees'), 'employees');
    assert.equal(resolveRequiredAdminSection('/api/admin/employees/emp_123'), 'employees');
    assert.equal(resolveRequiredAdminSection('/api/admin/overview'), 'dashboard');
    assert.equal(resolveRequiredAdminSection('/api/admin/businesses'), 'businesses');
    assert.equal(resolveRequiredAdminSection('/api/admin/clients/abc'), 'businesses');
    assert.equal(resolveRequiredAdminSection('/api/admin/onboard-manual'), 'businesses');
    assert.equal(resolveRequiredAdminSection('/api/admin/subscriptions'), 'subscriptions');
    assert.equal(resolveRequiredAdminSection('/api/admin/billing-settings'), 'subscriptions');
    assert.equal(resolveRequiredAdminSection('/api/admin/invoices'), 'invoices');
    assert.equal(resolveRequiredAdminSection('/api/admin/payments/pay_1/reverse'), 'invoices');
    assert.equal(resolveRequiredAdminSection('/api/admin/payments'), 'payments');
    assert.equal(resolveRequiredAdminSection('/api/admin/recurring-plans'), 'plans');
    assert.equal(resolveRequiredAdminSection('/api/admin/dynamic-qr'), 'dynamic-qr');
    assert.equal(resolveRequiredAdminSection('/api/admin/ai-usage'), 'ai-usage');
    assert.equal(resolveRequiredAdminSection('/api/admin/keywords'), 'ai-usage');
    assert.equal(resolveRequiredAdminSection('/api/admin/leads'), 'leads');
    assert.equal(resolveRequiredAdminSection('/api/crm/leads'), 'leads');
    assert.equal(resolveRequiredAdminSection('/api/admin/analytics'), 'analytics');
    assert.equal(resolveRequiredAdminSection('/api/admin/audit-logs'), 'audit-logs');
    assert.equal(resolveRequiredAdminSection('/api/admin/system'), 'settings');
  });

  await test('sanitizeEmployeeSections prevents privilege escalation to employees management', () => {
    assert.equal(ALL_ADMIN_SECTIONS.includes('employees'), true);
    assert.equal((ASSIGNABLE_EMPLOYEE_SECTIONS as readonly string[]).includes('employees'), false);
    const cleaned = sanitizeEmployeeSections([
      'dashboard',
      'employees',
      'leads',
      'unknown_section',
      'leads',
      'businesses'
    ]);
    assert.deepEqual(cleaned, ['dashboard', 'leads', 'businesses']);
  });

  await test('Unauthenticated requests to /api/admin/employees fail closed with 401', async () => {
    const res = await handleAdminRoutes(makeCtx('/api/admin/employees', 'GET'));
    assert.ok(res);
    assert.equal(res!.status, 401);
  });

  await test('Frontend routing strictly enforces Master Admin & section-filtered Employee access', () => {
    const authGate = fs.readFileSync(path.join(ROOT, 'src/components/AuthGate.tsx'), 'utf8');
    const authPages = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/AuthPages.tsx'), 'utf8');
    const billingReturn = fs.readFileSync(path.join(ROOT, 'src/pages/BillingReturnPage.tsx'), 'utf8');
    const adminLayout = fs.readFileSync(path.join(ROOT, 'src/components/super-admin/SuperAdminLayout.tsx'), 'utf8');

    assert.equal(authGate.includes('if (!requireSuperAdmin && hasAdminPortalAccess)'), true);
    assert.equal(authGate.includes('Section Access Restricted'), true);
    assert.equal(authPages.includes("navigate(isAdminPortalUser ? '/super-admin' : redirectUrl"), true);
    assert.equal(billingReturn.includes('/super-admin/subscriptions'), true);
    assert.equal(adminLayout.includes('allowedEmployeeSections.includes(item.section)'), true);
    assert.equal(adminLayout.includes('isMasterAdmin'), true);
  });

  await test('Public landing page remains decoupled from auth/admin & uses live /api/recurring-plans', () => {
    const landing = fs.readFileSync(path.join(ROOT, 'src/pages/LandingPage.tsx'), 'utf8');
    const belowFold = fs.readFileSync(path.join(ROOT, 'src/components/public/LandingBelowFold.tsx'), 'utf8');
    assert.equal(landing.includes('AuthProvider'), false);
    assert.equal(landing.includes('firebase'), false);
    assert.equal(belowFold.includes('/api/recurring-plans'), true);
    assert.equal(belowFold.includes('/api/public/contact'), true);
  });

  console.log(`\nMaster Admin & Landing Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main();
