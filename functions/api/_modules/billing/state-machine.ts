/**
 * Part D §3 — Server-Authoritative Subscription State Machine,
 * Separated Status Computation & Hardware Eligibility Rules.
 */

export type PaymentStatus =
  | 'UNPAID'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'PAID'
  | 'FAILED'
  | 'REFUNDED'
  | 'REVERSED';

export type MandateStatus =
  | 'NONE'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'BANK_APPROVAL_PENDING'
  | 'PAUSED'
  | 'REVOKED'
  | 'EXPIRED'
  | 'FAILED';

export type SubscriptionStatus =
  | 'PENDING'
  | 'AUTHORIZATION_PENDING'
  | 'ACTIVE'
  | 'PAYMENT_FAILED'
  | 'PAST_DUE'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'SUSPENDED';

export type AccessStatus = 'PENDING' | 'ACTIVE' | 'GRACE' | 'LIMITED' | 'SUSPENDED';

export type PaymentSource = 'cashfree_autopay' | 'manual' | 'legacy_one_time';

export type HardwareEligibilityRule = 'AFTER_ACTIVATION' | 'AFTER_SECOND_RECURRING_DEBIT';

export const LEGAL_SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, ReadonlySet<SubscriptionStatus>> = {
  PENDING: new Set<SubscriptionStatus>([
    'PENDING',
    'AUTHORIZATION_PENDING',
    'ACTIVE',
    'PAYMENT_FAILED',
    'CANCELLED'
  ]),
  AUTHORIZATION_PENDING: new Set<SubscriptionStatus>([
    'AUTHORIZATION_PENDING',
    'ACTIVE',
    'PAYMENT_FAILED',
    'CANCEL_REQUESTED',
    'CANCELLED',
    'EXPIRED'
  ]),
  ACTIVE: new Set<SubscriptionStatus>([
    'ACTIVE',
    'PAYMENT_FAILED',
    'PAST_DUE',
    'CANCEL_REQUESTED',
    'CANCELLED',
    'EXPIRED',
    'SUSPENDED'
  ]),
  PAYMENT_FAILED: new Set<SubscriptionStatus>([
    'PAYMENT_FAILED',
    'ACTIVE',
    'PAST_DUE',
    'CANCEL_REQUESTED',
    'CANCELLED',
    'EXPIRED',
    'SUSPENDED'
  ]),
  PAST_DUE: new Set<SubscriptionStatus>([
    'PAST_DUE',
    'ACTIVE',
    'PAYMENT_FAILED',
    'CANCEL_REQUESTED',
    'CANCELLED',
    'EXPIRED',
    'SUSPENDED'
  ]),
  CANCEL_REQUESTED: new Set<SubscriptionStatus>([
    'CANCEL_REQUESTED',
    'CANCELLED',
    'EXPIRED',
    'SUSPENDED'
  ]),
  // Cashfree Subscriptions forbids reactivating a permanently CANCELLED mandate.
  CANCELLED: new Set<SubscriptionStatus>(['CANCELLED', 'EXPIRED', 'SUSPENDED']),
  EXPIRED: new Set<SubscriptionStatus>(['EXPIRED', 'SUSPENDED']),
  SUSPENDED: new Set<SubscriptionStatus>(['SUSPENDED', 'ACTIVE', 'EXPIRED', 'CANCELLED'])
};

export class IllegalStateTransitionError extends Error {
  public readonly code = 'ILLEGAL_STATE_TRANSITION';
  public readonly fromState: SubscriptionStatus;
  public readonly toState: SubscriptionStatus;

  constructor(fromState: SubscriptionStatus, toState: SubscriptionStatus, context?: string) {
    super(
      `Illegal subscription state transition ${fromState} -> ${toState}${context ? ` (${context})` : ''}`
    );
    this.fromState = fromState;
    this.toState = toState;
  }
}

export function isLegalSubscriptionTransition(
  fromState: SubscriptionStatus,
  toState: SubscriptionStatus
): boolean {
  const allowed = LEGAL_SUBSCRIPTION_TRANSITIONS[fromState];
  return Boolean(allowed && allowed.has(toState));
}

export function assertLegalSubscriptionTransition(
  fromState: SubscriptionStatus,
  toState: SubscriptionStatus,
  context?: string
): SubscriptionStatus {
  if (!isLegalSubscriptionTransition(fromState, toState)) {
    throw new IllegalStateTransitionError(fromState, toState, context);
  }
  return toState;
}

export function mapCashfreeStatusToInternal(rawCashfreeStatus: string): {
  subscriptionStatus: SubscriptionStatus;
  mandateStatus: MandateStatus;
} {
  const normalized = rawCashfreeStatus.trim().toUpperCase();
  switch (normalized) {
    case 'INITIALIZED':
      return { subscriptionStatus: 'PENDING', mandateStatus: 'PENDING' };
    case 'BANK_APPROVAL_PENDING':
      return { subscriptionStatus: 'AUTHORIZATION_PENDING', mandateStatus: 'BANK_APPROVAL_PENDING' };
    case 'ACTIVE':
      return { subscriptionStatus: 'ACTIVE', mandateStatus: 'AUTHORIZED' };
    case 'ON_HOLD':
      return { subscriptionStatus: 'PAST_DUE', mandateStatus: 'AUTHORIZED' };
    case 'PAUSED':
    case 'CUSTOMER_PAUSED':
      return { subscriptionStatus: 'PAST_DUE', mandateStatus: 'PAUSED' };
    case 'CANCELLED':
    case 'CUSTOMER_CANCELLED':
      return { subscriptionStatus: 'CANCELLED', mandateStatus: 'REVOKED' };
    case 'COMPLETED':
    case 'EXPIRED':
    case 'LINK_EXPIRED':
      return { subscriptionStatus: 'EXPIRED', mandateStatus: 'EXPIRED' };
    case 'FAILED':
      return { subscriptionStatus: 'PAYMENT_FAILED', mandateStatus: 'FAILED' };
    default:
      return { subscriptionStatus: 'PENDING', mandateStatus: 'PENDING' };
  }
}

/**
 * Computes effective shop AI access strictly from verified server facts:
 * paidThroughDate, active grace period, and administrative suspension.
 * Failed debits NEVER grant open-ended access.
 * Cancelled AutoPay retains access strictly through paidThroughDate.
 */
export function computeAccessStatus(params: {
  paidThroughDate?: string | null;
  gracePeriodDays?: number;
  suspended?: boolean;
  subscriptionStatus: SubscriptionStatus;
  nowMs?: number;
}): {
  accessStatus: AccessStatus;
  inGrace: boolean;
  graceEndsAt: string | null;
  daysRemaining: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const graceDays = Math.max(0, Math.min(30, Number(params.gracePeriodDays ?? 7)));

  if (params.suspended || params.subscriptionStatus === 'SUSPENDED') {
    return { accessStatus: 'SUSPENDED', inGrace: false, graceEndsAt: null, daysRemaining: 0 };
  }

  const paidEndMs = params.paidThroughDate ? Date.parse(params.paidThroughDate) : NaN;
  if (!Number.isFinite(paidEndMs)) {
    return { accessStatus: 'PENDING', inGrace: false, graceEndsAt: null, daysRemaining: 0 };
  }

  if (nowMs <= paidEndMs) {
    const daysRemaining = Math.max(1, Math.ceil((paidEndMs - nowMs) / 86_400_000));
    return { accessStatus: 'ACTIVE', inGrace: false, graceEndsAt: null, daysRemaining };
  }

  const graceEndMs = paidEndMs + graceDays * 86_400_000;
  const graceEndsAt = new Date(graceEndMs).toISOString();

  if (
    graceDays > 0 &&
    nowMs <= graceEndMs &&
    (params.subscriptionStatus === 'PAYMENT_FAILED' ||
      params.subscriptionStatus === 'PAST_DUE' ||
      params.subscriptionStatus === 'ACTIVE')
  ) {
    return { accessStatus: 'GRACE', inGrace: true, graceEndsAt, daysRemaining: 0 };
  }

  return { accessStatus: 'LIMITED', inGrace: false, graceEndsAt, daysRemaining: 0 };
}

/**
 * Computes paidThroughDate accurately by extending from the later of now or existing paidThroughDate.
 */
export function calculateNextPaidThroughDate(params: {
  existingPaidThroughDate?: string | null;
  intervalMonths: number;
  nowMs?: number;
}): string {
  const nowMs = params.nowMs ?? Date.now();
  const existingMs = params.existingPaidThroughDate ? Date.parse(params.existingPaidThroughDate) : NaN;
  const baseDate = new Date(Number.isFinite(existingMs) && existingMs > nowMs ? existingMs : nowMs);
  const nextDate = new Date(baseDate.getTime());
  nextDate.setUTCMonth(nextDate.getUTCMonth() + Math.max(1, Math.trunc(params.intervalMonths)));
  return nextDate.toISOString();
}

/**
 * Part D §1 hardware entitlement rule (default or configurable per plan):
 * - AFTER_ACTIVATION (6m / 12m): eligible after verified subscription activation + 1st paid charge.
 * - AFTER_SECOND_RECURRING_DEBIT (Monthly): eligible only once successfulDebitsCount >= 2.
 */
export function isHardwareOrderEligible(params: {
  rule: HardwareEligibilityRule;
  nfcIncluded: boolean;
  qrIncluded: boolean;
  subscriptionStatus: SubscriptionStatus;
  firstCyclePaid: boolean;
  successfulDebitsCount: number;
}): boolean {
  if (!params.nfcIncluded && !params.qrIncluded) return false;
  if (params.subscriptionStatus === 'SUSPENDED' || params.subscriptionStatus === 'CANCELLED') {
    return false;
  }
  if (!params.firstCyclePaid) return false;

  if (params.rule === 'AFTER_SECOND_RECURRING_DEBIT') {
    return params.successfulDebitsCount >= 2;
  }
  return params.subscriptionStatus === 'ACTIVE' && params.successfulDebitsCount >= 1;
}
