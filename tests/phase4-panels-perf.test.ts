import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();

async function runPhase4Tests() {
  console.log('=== PHASE 4 PANELS, LOOP FIX, RELEASE SCOPE & BUNDLE PERF TESTS ===\n');

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  PASS: ${name}`);
      passed++;
    } catch (err: unknown) {
      console.error(`  FAIL: ${name}`);
      console.error('    ->', err instanceof Error ? err.message : String(err));
      failed++;
    }
  }

  await test('P1 fix: business-context.tsx has no circular [businesses] dependency loop and tracks error state', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/lib/business-context.tsx'), 'utf8');
    assert.equal(src.includes('businessesRef'), true, 'Must use businessesRef to avoid cyclic re-fetch');
    assert.equal(src.includes('requestSeqRef'), true, 'Must guard stale async responses with sequence ref');
    assert.equal(src.includes('error: string | null;'), true, 'Must expose error state on BusinessContextType');
    assert.equal(src.includes('}, [businesses]);'), false, 'loadBusinessSpecificData must NOT depend on [businesses]');
  });

  await test('Analytics API client passes businessId query parameter required by backend', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/lib/fresh-test-api.ts'), 'utf8');
    assert.equal(src.includes('businessId?: string'), true);
    assert.equal(src.includes('businessId=${encodeURIComponent(businessId)}'), true);
  });

  await test('Customer QR flow is decoupled from Firebase SDK and heavy libraries', () => {
    const custApi = fs.readFileSync(path.join(ROOT, 'src/lib/customer-api.ts'), 'utf8');
    const custPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/CustomerReviewPage.tsx'), 'utf8');
    for (const forbidden of ['firebase', 'fresh-test-api', 'recharts', 'jspdf', 'html2canvas']) {
      assert.equal(custApi.includes(forbidden), false, `customer-api.ts must not import ${forbidden}`);
      assert.equal(custPage.includes(forbidden), false, `CustomerReviewPage.tsx must not reference ${forbidden}`);
    }
  });

  await test('App.tsx renders /r/:code outside AuthProvider/BusinessProvider with React.lazy', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    assert.equal(appSrc.includes('AuthProvider'), false, 'App.tsx must defer AuthProvider into lazy AppAuthenticatedShell');
    assert.equal(appSrc.includes('BusinessProvider'), false, 'App.tsx must defer BusinessProvider into lazy AppAuthenticatedShell');
    assert.equal(appSrc.includes('lazy('), true);
    assert.equal(appSrc.includes('path="/r/:code"'), true);
  });

  await test('Release 2 unfinished panels are gated behind ENABLE_RELEASE_2 = false', () => {
    const shellSrc = fs.readFileSync(path.join(ROOT, 'src/AppAuthenticatedShell.tsx'), 'utf8');
    const adminLayout = fs.readFileSync(path.join(ROOT, 'src/components/super-admin/SuperAdminLayout.tsx'), 'utf8');
    assert.equal(shellSrc.includes('const ENABLE_RELEASE_2 = false;'), true);
    assert.equal(adminLayout.includes('const ENABLE_RELEASE_2 = false;'), true);
    assert.equal(adminLayout.includes('ReviewFlow'), false, 'Stale ReviewFlow admin branding must be updated to Qorbiq AI');
    assert.equal(adminLayout.includes('chakankarsai@gmail'), false, 'SuperAdminLayout must not hardcode personal admin email');
  });

  await test('Panels enforce Error+Retry states, zero fake QR count, and strict shop ID matching', () => {
    const analyticsSrc = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/AnalyticsPage.tsx'), 'utf8');
    const authGateSrc = fs.readFileSync(path.join(ROOT, 'src/components/AuthGate.tsx'), 'utf8');
    const dashboardSrc = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/DashboardPage.tsx'), 'utf8');

    assert.equal(analyticsSrc.includes('Unable to load analytics'), true, 'AnalyticsPage must render Retry error UI');
    assert.equal(analyticsSrc.includes('activeBusiness?.id'), true, 'AnalyticsPage must scope analytics to activeBusiness');
    assert.equal(authGateSrc.includes('Unable to Load Workspace'), true, 'AuthGate must render error+retry when bizError occurs');
    assert.equal(dashboardSrc.includes("replace(/[li1]/g, '1')"), false, 'Dashboard must not use fuzzy character matching on shop IDs');
    assert.equal(dashboardSrc.includes('activeQrCodes: 1'), false, 'Dashboard fallback must not fabricate activeQrCodes: 1');
  });

  await test('P2 Performance: Initial JS < 80 KB gzip and /r/:code avoids heavy vendor preloads in dist/', () => {
    const distHtmlPath = path.join(ROOT, 'dist/index.html');
    assert.ok(fs.existsSync(distHtmlPath), 'dist/index.html must exist (run npm run build first)');
    const html = fs.readFileSync(distHtmlPath, 'utf8');

    const entryMatch = html.match(/src="\/assets\/(index-[^"]+\.js)"/);
    assert.ok(entryMatch, 'Missing entry script tag in dist/index.html');
    const entryFile = entryMatch[1];
    const entryGzKb = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'dist/assets', entryFile))).length / 1024;
    assert.ok(entryGzKb < 80, `Initial entry JS (${entryFile}) is ${entryGzKb.toFixed(2)} KB gzip (target < 80 KB)`);

    assert.equal(html.includes('firebase'), false, 'dist/index.html must not preload Firebase on initial customer route');
    assert.equal(html.includes('charts-vendor'), false, 'dist/index.html must not preload Charts on initial customer route');
    assert.equal(html.includes('pdf-vendor'), false, 'dist/index.html must not preload jsPDF on initial customer route');

    const custChunk = fs.readdirSync(path.join(ROOT, 'dist/assets')).find((f) => f.startsWith('CustomerReviewPage-') && f.endsWith('.js'));
    assert.ok(custChunk, 'Lazy CustomerReviewPage chunk must exist in dist/assets');
    const custGzKb = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'dist/assets', custChunk))).length / 1024;
    assert.ok(custGzKb < 15, `CustomerReviewPage chunk is ${custGzKb.toFixed(2)} KB gzip (expected < 15 KB)`);
  });

  console.log(`\nPhase 4 Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runPhase4Tests();
