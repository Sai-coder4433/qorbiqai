import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS: ${name}`);
  } catch (err: unknown) {
    failed++;
    console.error(`  FAIL: ${name}:`, err instanceof Error ? err.message : err);
  }
}

async function main() {
  console.log('=== AUDIT: AI REVIEW ENGINE, LOCAL SEO & SUBSCRIPTION CANCELLATION ===\n');

  const {
    stripProhibitedPunctuation,
    hasProhibitedPunctuation,
    validateNumericDigits,
    checkLengthBounds
  } = await import('../functions/api/_modules/reviews/uniqueness.ts');
  const { validateKeywordIntegrity } = await import('../functions/api/_modules/reviews/keywords.ts');

  await test('Default reviewLength is strictly "short" across UI, API clients, and server', () => {
    const custPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/CustomerReviewPage.tsx'), 'utf8');
    const ownerPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/AiReviewGeneratorPage.tsx'), 'utf8');
    const reviewsApi = fs.readFileSync(path.join(ROOT, 'functions/api/_modules/reviews/index.ts'), 'utf8');
    const custApi = fs.readFileSync(path.join(ROOT, 'src/lib/customer-api.ts'), 'utf8');
    const freshApi = fs.readFileSync(path.join(ROOT, 'src/lib/fresh-test-api.ts'), 'utf8');

    assert.equal(custPage.includes("useState<'short' | 'medium' | 'long'>('short')"), true);
    assert.equal(ownerPage.includes("useState<'short' | 'medium' | 'long'>('short')"), true);
    assert.equal(reviewsApi.includes("body.reviewLength ?? 'short'"), true);
    assert.equal(custApi.includes("params.reviewLength || 'short'"), true);
    assert.equal(freshApi.includes("params.reviewLength || 'short'"), true);
  });

  await test('Punctuation-free stripping preserves Marathi/Hindi matras and numeric digits', () => {
    const rawEn = 'Great service since 1951! Staff (polite & quick) gave us 5-star care, will visit again.';
    const cleanEn = stripProhibitedPunctuation(rawEn);
    assert.equal(hasProhibitedPunctuation(cleanEn), false);
    assert.equal(cleanEn.includes('1951'), true);
    assert.equal(cleanEn.includes('5'), true);

    const rawMr = 'चाकणमध्ये 1951 पासून उत्तम सेवा आणि दर्जेदार कामाचा खूप छान अनुभव आला। 😊';
    const cleanMr = stripProhibitedPunctuation(rawMr);
    assert.equal(hasProhibitedPunctuation(cleanMr), false);
    assert.equal(cleanMr, 'चाकणमध्ये 1951 पासून उत्तम सेवा आणि दर्जेदार कामाचा खूप छान अनुभव आला');

    const rawHi = 'बहुत अच्छी सेवा और साफ माहौल मिला! धन्यवाद।';
    const cleanHi = stripProhibitedPunctuation(rawHi);
    assert.equal(hasProhibitedPunctuation(cleanHi), false);
    assert.equal(cleanHi, 'बहुत अच्छी सेवा और साफ माहौल मिला धन्यवाद');
  });

  await test('Numeric digit validator keeps 1951/5/10 and rejects spelled-out words', () => {
    assert.equal(validateNumericDigits('Trusted family jewellery store since 1951 in Chakan', 'Established 1951').ok, true);
    assert.equal(validateNumericDigits('Trusted since nineteen fifty one in Chakan', 'Established 1951').ok, false);
    assert.equal(validateNumericDigits('Rated five stars for fast service', '5 stars').ok, false);
    assert.equal(validateNumericDigits('एक हजार नऊशे एकावन्न पासून सेवा', '1951').ok, false);
  });

  await test('Length bounds work cleanly with punctuation-free Short, Medium, and Long outputs', () => {
    const shortMr = checkLengthBounds('चाकणमध्ये उत्तम सेवा आणि दर्जेदार कामाचा खूप छान अनुभव आला', 'marathi', 'short', 1);
    assert.equal(shortMr.ok, true);

    const medEn = checkLengthBounds(
      'Staff greeted us warmly when we entered the showroom\nThey explained the designs clearly and billed quickly without any delay',
      'english',
      'medium',
      2
    );
    assert.equal(medEn.ok, true);
  });

  await test('Local SEO context allows business-specific terms while still blocking unrelated hallucinations', () => {
    const okJewellery = validateKeywordIntegrity({
      customerInput: 'Customer Service & Hospitality',
      draft: 'Friendly staff at this jewellery showroom in Chakan made our visit comfortable',
      reviewLength: 'short',
      langKey: 'english',
      businessContextText: 'Wafgaonkar Laxmi Jewellers Jewellery Store Chakan'
    });
    assert.equal(okJewellery.ok, true);

    const badHallucination = validateKeywordIntegrity({
      customerInput: 'Customer Service & Hospitality',
      draft: 'Best hot coffee and fresh misal served with smiling waiters',
      reviewLength: 'short',
      langKey: 'english',
      businessContextText: 'Wafgaonkar Laxmi Jewellers Jewellery Store Chakan'
    });
    assert.equal(badHallucination.ok, false);
  });

  await test('Review UI displays genuine experience reminder and editable draft textarea', () => {
    const custPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/CustomerReviewPage.tsx'), 'utf8');
    const ownerPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/AiReviewGeneratorPage.tsx'), 'utf8');
    const reminder = 'Share only your genuine experience and edit the suggestion to reflect what actually happened.';
    assert.equal(custPage.includes(reminder), true);
    assert.equal(ownerPage.includes(reminder), true);
    assert.equal(ownerPage.includes('<textarea'), true);
  });

  await test('Subscription Cancellation UI, 7 reasons, 2-step confirmation, duplicate guard, and Super Admin view', () => {
    const billingPage = fs.readFileSync(path.join(ROOT, 'src/pages/fresh-test/BillingPage.tsx'), 'utf8');
    const subsService = fs.readFileSync(path.join(ROOT, 'functions/api/_modules/billing/subscriptions.service.ts'), 'utf8');
    const adminSubs = fs.readFileSync(path.join(ROOT, 'src/pages/super-admin/SuperAdminSubscriptionsPage.tsx'), 'utf8');

    for (const expected of [
      'Cancel Subscription',
      'Before You Go',
      'Could you tell us why you are cancelling your subscription?',
      'Too expensive.',
      'Not using the platform enough.',
      'Missing a feature I need.',
      'Technical issues.',
      'Moving to another solution.',
      'Business temporarily closed.',
      'Other.',
      'Are you sure you want to cancel your subscription?',
      'Keep My Subscription',
      'Confirm Cancellation'
    ]) {
      assert.equal(billingPage.includes(expected), true, `BillingPage missing: ${expected}`);
    }

    assert.equal(subsService.includes("currentStatus === 'CANCELLED'"), true);
    assert.equal(subsService.includes('effectiveCancellationDate'), true);
    assert.equal(subsService.includes('CUSTOMER_SUBSCRIPTION_CANCELLED'), true);
    assert.equal(adminSubs.includes('cancellationReason'), true);
    assert.equal(adminSubs.includes('effectiveCancellationDate'), true);
  });

  console.log(`\nAudit AI/SEO/Cancellation Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main();
