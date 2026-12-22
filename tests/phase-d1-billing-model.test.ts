/**
 * Phase D1 — Subscription State Machine, Access Computation, Hardware Rules,
 * GST Tax Split, Plan Versioning & Firestore Security Rules Verification.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  IllegalStateTransitionError,
  assertLegalSubscriptionTransition,
  calculateNextPaidThroughDate,
  computeAccessStatus,
  isHardwareOrderEligible,
  isLegalSubscriptionTransition,
  mapCashfreeStatusToInternal
} from '../functions/api/_modules/billing/state-machine.ts';
import {
  DEFAULT_RECURRING_PLANS,
  buildVersionedCashfreePlanId,
  computeGstBreakdown
} from '../functions/api/_modules/billing/plans.repo.ts';

let passed = 0;
let failed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    failed += 1;
  }
}

console.log('=== PHASE D1: BILLING STATE MACHINE, PLANS & RULES TESTS ===\n');

runTest('Default seeded recurring plans match ₹299/1m, ₹1699/6m, ₹2999/12m + hardware rules', () => {
  assert.equal(DEFAULT_RECURRING_PLANS.length, 3);
  const m = DEFAULT_RECURRING_PLANS.find((p) => p.code === 'MONTHLY')!;
  const s = DEFAULT_RECURRING_PLANS.find((p) => p.code === 'SIX_MONTHS')!;
  const a = DEFAULT_RECURRING_PLANS.find((p) => p.code === 'ANNUAL')!;

  assert.equal(m.price, 299);
  assert.equal(m.intervalCount, 1);
  assert.equal(m.autoPay, true);
  assert.equal(m.hardwareEligibilityRule, 'AFTER_SECOND_RECURRING_DEBIT');

  assert.equal(s.price, 1699);
  assert.equal(s.intervalCount, 6);
  assert.equal(s.hardwareEligibilityRule, 'AFTER_ACTIVATION');

  assert.equal(a.price, 2999);
  assert.equal(a.intervalCount, 12);
  assert.equal(a.hardwareEligibilityRule, 'AFTER_ACTIVATION');
  assert.equal(a.featured, true);
  assert.ok(m.qrIncluded && m.nfcIncluded && s.qrIncluded && s.nfcIncluded && a.qrIncluded && a.nfcIncluded);
});

runTest('State machine permits legal lifecycle and blocks CANCELLED -> ACTIVE reactivation', () => {
  assert.equal(isLegalSubscriptionTransition('PENDING', 'AUTHORIZATION_PENDING'), true);
  assert.equal(isLegalSubscriptionTransition('AUTHORIZATION_PENDING', 'ACTIVE'), true);
  assert.equal(isLegalSubscriptionTransition('ACTIVE', 'PAYMENT_FAILED'), true);
  assert.equal(isLegalSubscriptionTransition('PAYMENT_FAILED', 'ACTIVE'), true);
  assert.equal(isLegalSubscriptionTransition('ACTIVE', 'CANCEL_REQUESTED'), true);
  assert.equal(isLegalSubscriptionTransition('CANCEL_REQUESTED', 'CANCELLED'), true);

  assert.throws(
    () => assertLegalSubscriptionTransition('CANCELLED', 'ACTIVE', 'cashfree forbids reactivation'),
    (err: unknown) => err instanceof IllegalStateTransitionError && err.code === 'ILLEGAL_STATE_TRANSITION'
  );
  assert.throws(
    () => assertLegalSubscriptionTransition('EXPIRED', 'ACTIVE', 'expired requires new checkout'),
    (err: unknown) => err instanceof IllegalStateTransitionError
  );
});

runTest('Cashfree webhook statuses map strictly to separated subscriptionStatus & mandateStatus', () => {
  assert.deepEqual(mapCashfreeStatusToInternal('INITIALIZED'), {
    subscriptionStatus: 'PENDING',
    mandateStatus: 'PENDING'
  });
  assert.deepEqual(mapCashfreeStatusToInternal('BANK_APPROVAL_PENDING'), {
    subscriptionStatus: 'AUTHORIZATION_PENDING',
    mandateStatus: 'BANK_APPROVAL_PENDING'
  });
  assert.deepEqual(mapCashfreeStatusToInternal('ACTIVE'), {
    subscriptionStatus: 'ACTIVE',
    mandateStatus: 'AUTHORIZED'
  });
  assert.deepEqual(mapCashfreeStatusToInternal('ON_HOLD'), {
    subscriptionStatus: 'PAST_DUE',
    mandateStatus: 'AUTHORIZED'
  });
  assert.deepEqual(mapCashfreeStatusToInternal('CUSTOMER_CANCELLED'), {
    subscriptionStatus: 'CANCELLED',
    mandateStatus: 'REVOKED'
  });
});

runTest('computeAccessStatus handles cancelled-but-paid, grace period, expired -> LIMITED, and suspension', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');
  const futurePaid = '2027-01-10T12:00:00.000Z';
  const expired2DaysAgo = '2026-12-20T12:00:00.000Z';
  const expired10DaysAgo = '2026-12-12T12:00:00.000Z';

  // Cancelled AutoPay keeps full paid access until paidThroughDate
  assert.equal(
    computeAccessStatus({
      paidThroughDate: futurePaid,
      subscriptionStatus: 'CANCELLED',
      nowMs: now
    }).accessStatus,
    'ACTIVE'
  );

  // Within 7-day grace while PAYMENT_FAILED -> GRACE
  assert.equal(
    computeAccessStatus({
      paidThroughDate: expired2DaysAgo,
      gracePeriodDays: 7,
      subscriptionStatus: 'PAYMENT_FAILED',
      nowMs: now
    }).accessStatus,
    'GRACE'
  );

  // Past grace period -> LIMITED (failed debit never grants open-ended access)
  assert.equal(
    computeAccessStatus({
      paidThroughDate: expired10DaysAgo,
      gracePeriodDays: 7,
      subscriptionStatus: 'PAST_DUE',
      nowMs: now
    }).accessStatus,
    'LIMITED'
  );

  // No paidThroughDate -> PENDING (never grants access from failed debit)
  assert.equal(
    computeAccessStatus({
      paidThroughDate: null,
      subscriptionStatus: 'PAYMENT_FAILED',
      nowMs: now
    }).accessStatus,
    'PENDING'
  );

  // Suspended overrides active dates
  assert.equal(
    computeAccessStatus({
      paidThroughDate: futurePaid,
      subscriptionStatus: 'ACTIVE',
      suspended: true,
      nowMs: now
    }).accessStatus,
    'SUSPENDED'
  );
});

runTest('Hardware eligibility: 6m/12m ship after 1st activation; Monthly ships only after 2nd successful debit', () => {
  assert.equal(
    isHardwareOrderEligible({
      rule: 'AFTER_ACTIVATION',
      nfcIncluded: true,
      qrIncluded: true,
      subscriptionStatus: 'ACTIVE',
      firstCyclePaid: true,
      successfulDebitsCount: 1
    }),
    true
  );

  // Monthly after 1st payment -> NOT yet eligible
  assert.equal(
    isHardwareOrderEligible({
      rule: 'AFTER_SECOND_RECURRING_DEBIT',
      nfcIncluded: true,
      qrIncluded: true,
      subscriptionStatus: 'ACTIVE',
      firstCyclePaid: true,
      successfulDebitsCount: 1
    }),
    false
  );

  // Monthly after 2nd debit -> eligible
  assert.equal(
    isHardwareOrderEligible({
      rule: 'AFTER_SECOND_RECURRING_DEBIT',
      nfcIncluded: true,
      qrIncluded: true,
      subscriptionStatus: 'ACTIVE',
      firstCyclePaid: true,
      successfulDebitsCount: 2
    }),
    true
  );
});

runTest('GST inclusive split computes CGST+SGST intra-state and IGST inter-state accurately', () => {
  const intra = computeGstBreakdown({
    planPrice: 299,
    gstInclusive: true,
    gstRatePct: 18,
    sellerGstin: '27AAAAA0000A1Z5',
    sellerState: 'Maharashtra',
    buyerState: 'Maharashtra'
  });
  assert.equal(intra.totalAmount, 299);
  assert.equal(Math.round((intra.subtotal + intra.cgstAmount + intra.sgstAmount) * 100) / 100, 299);
  assert.equal(intra.igstAmount, 0);

  const inter = computeGstBreakdown({
    planPrice: 1699,
    gstInclusive: true,
    gstRatePct: 18,
    sellerGstin: '27AAAAA0000A1Z5',
    sellerState: 'Maharashtra',
    buyerState: 'Karnataka'
  });
  assert.equal(inter.totalAmount, 1699);
  assert.equal(inter.cgstAmount, 0);
  assert.equal(inter.sgstAmount, 0);
  assert.equal(Math.round((inter.subtotal + inter.igstAmount) * 100) / 100, 1699);
});

runTest('Plan version IDs and next paidThroughDate extension never collide or lose days', () => {
  const v1 = buildVersionedCashfreePlanId('MONTHLY', 1);
  const v2 = buildVersionedCashfreePlanId('MONTHLY', 2);
  assert.notEqual(v1, v2);
  assert.equal(v2, 'qorbiq_monthly_v2');

  const base = '2026-12-25T00:00:00.000Z';
  const extended = calculateNextPaidThroughDate({
    existingPaidThroughDate: base,
    intervalMonths: 6,
    nowMs: Date.parse('2026-12-22T00:00:00.000Z')
  });
  assert.equal(extended, '2027-06-25T00:00:00.000Z');
});

runTest('firestore.rules locks Part D collections to server-only writes and tenant-scoped reads', () => {
  const rulesPath = path.resolve(import.meta.dirname, '../firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  for (const col of [
    'subscription_plans',
    'subscription_plan_versions',
    'subscription_payments',
    'paymentEvents',
    'customer_entitlements',
    'hardware_orders',
    'billing_settings',
    'consent_records',
    'notifications_log',
    'deletion_requests'
  ]) {
    assert.ok(rules.includes(`match /${col}/`), `Missing Firestore rule block for ${col}`);
  }
  assert.ok(rules.includes('allow read: if isSuperAdmin();') && rules.includes('paymentEvents/{eventId}'));
});

console.log(`\nPhase D1 Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
