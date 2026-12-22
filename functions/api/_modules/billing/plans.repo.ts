/**
 * Part D §1 & §9 — Versioned Subscription Plans Repository & Tax Split Calculator.
 * Plans live in Firestore (`subscription_plans` + immutable `subscription_plan_versions`),
 * never trusted from the client. Supports grandfathering for existing one-time & old-version subscribers.
 */

import {
  AtomicWriteOperation,
  commitFirestoreWrites,
  getFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import type { ApiContext } from '../../_lib/types.ts';
import type { HardwareEligibilityRule } from './state-machine.ts';

export type PlanCode = 'MONTHLY' | 'SIX_MONTHS' | 'ANNUAL' | string;

export interface SubscriptionPlanRecord {
  id: string;
  code: PlanCode;
  name: string;
  description: string;
  tagline: string;
  price: number;
  currency: 'INR';
  intervalUnit: 'MONTH' | 'YEAR';
  intervalCount: number;
  durationDays: number;
  autoPay: boolean;
  qrIncluded: boolean;
  nfcIncluded: boolean;
  gstInclusive: boolean;
  gstRatePct: number;
  sacCode: string;
  maxCycles: number;
  maxAmount: number;
  hardwareEligibilityRule: HardwareEligibilityRule;
  visibility: 'PUBLIC' | 'HIDDEN';
  featured: boolean;
  archived: boolean;
  currentVersion: number;
  cashfreePlanId: string;
  features: string[];
  updatedAt: string;
  createdAt: string;
}

export interface SubscriptionPlanVersionRecord extends SubscriptionPlanRecord {
  planDocId: string;
  version: number;
  versionId: string;
}

export interface BillingSettingsRecord {
  id: 'default';
  environment: 'sandbox' | 'production';
  gracePeriodDays: number;
  maxAutoRetries: number;
  retryIntervalHours: number;
  gstInclusiveDefault: boolean;
  defaultGstRatePct: number;
  sellerLegalName: string;
  sellerTradeName: string;
  sellerGstin: string;
  sellerState: string;
  sellerStateCode: string;
  sellerAddress: string;
  sacCode: string;
  supportEmail: string;
  supportPhone: string;
  termsVersion: string;
  updatedAt: string;
}

export const DEFAULT_BILLING_SETTINGS: BillingSettingsRecord = {
  id: 'default',
  environment: 'production',
  gracePeriodDays: 7,
  maxAutoRetries: 3,
  retryIntervalHours: 24,
  gstInclusiveDefault: true,
  defaultGstRatePct: 18,
  sellerLegalName: 'SAI ANIL CHAKANKAR',
  sellerTradeName: 'Qorbiq AI',
  sellerGstin: '',
  sellerState: 'Maharashtra',
  sellerStateCode: '27',
  sellerAddress: 'Pune, Maharashtra, India',
  sacCode: '998314',
  supportEmail: 'chakankarsai@gmail.com',
  supportPhone: '+91 9960549106',
  termsVersion: '2026-12-part-d-v1',
  updatedAt: '2026-12-22T00:00:00.000Z'
};

export const DEFAULT_RECURRING_PLANS: SubscriptionPlanRecord[] = [
  {
    id: 'plan_monthly',
    code: 'MONTHLY',
    name: 'Qorbiq AI – Monthly AutoPay',
    tagline: 'Flexible monthly AutoPay with full AI & QR features.',
    description: 'INR 299 billed every 1 month via Cashfree AutoPay (GST inclusive). Free QR + NFC stand eligible after the 2nd successful recurring debit.',
    price: 299,
    currency: 'INR',
    intervalUnit: 'MONTH',
    intervalCount: 1,
    durationDays: 30,
    autoPay: true,
    qrIncluded: true,
    nfcIncluded: true,
    gstInclusive: true,
    gstRatePct: 18,
    sacCode: '998314',
    maxCycles: 60,
    maxAmount: 299,
    hardwareEligibilityRule: 'AFTER_SECOND_RECURRING_DEBIT',
    visibility: 'PUBLIC',
    featured: false,
    archived: false,
    currentVersion: 1,
    cashfreePlanId: 'qorbiq_monthly_v1',
    features: [
      'Permanent Dynamic QR Code & NFC Smart Link',
      'Unique AI Review Drafts (English, Marathi, Hindi)',
      'AutoPay UPI / Card / eNACH Mandate (Cancel anytime)',
      'NFC + QR Stand ships after 2nd successful recurring debit',
      'Sequential GST Tax Invoice on every cycle'
    ],
    createdAt: '2026-12-22T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z'
  },
  {
    id: 'plan_six_months',
    code: 'SIX_MONTHS',
    name: 'Qorbiq AI – 6 Months AutoPay',
    tagline: 'Half-yearly billing with instant NFC Stand eligibility.',
    description: 'INR 1,699 billed every 6 months via Cashfree AutoPay (GST inclusive). Free Dynamic QR + NFC stand ships immediately after verified activation.',
    price: 1699,
    currency: 'INR',
    intervalUnit: 'MONTH',
    intervalCount: 6,
    durationDays: 180,
    autoPay: true,
    qrIncluded: true,
    nfcIncluded: true,
    gstInclusive: true,
    gstRatePct: 18,
    sacCode: '998314',
    maxCycles: 20,
    maxAmount: 1699,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    visibility: 'PUBLIC',
    featured: false,
    archived: false,
    currentVersion: 1,
    cashfreePlanId: 'qorbiq_six_months_v1',
    features: [
      'Permanent Dynamic QR Code & NFC Smart Stand included',
      'Hardware stand queued for shipping right after activation',
      'Unique AI Review Drafts (English, Marathi, Hindi)',
      'Observational keyword insights & funnel analytics',
      'Sequential GST Tax Invoice on every 6-month cycle'
    ],
    createdAt: '2026-12-22T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z'
  },
  {
    id: 'plan_annual',
    code: 'ANNUAL',
    name: 'Qorbiq AI – Annual AutoPay',
    tagline: 'Best Value: Save ₹589 vs 12 monthly payments.',
    description: 'INR 2,999 billed every 12 months via Cashfree AutoPay (GST inclusive). Free Dynamic QR + NFC stand ships immediately after verified activation.',
    price: 2999,
    currency: 'INR',
    intervalUnit: 'MONTH',
    intervalCount: 12,
    durationDays: 365,
    autoPay: true,
    qrIncluded: true,
    nfcIncluded: true,
    gstInclusive: true,
    gstRatePct: 18,
    sacCode: '998314',
    maxCycles: 10,
    maxAmount: 2999,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    visibility: 'PUBLIC',
    featured: true,
    archived: false,
    currentVersion: 1,
    cashfreePlanId: 'qorbiq_annual_v1',
    features: [
      'Save ₹589/year compared to 12 monthly cycles',
      'Permanent Dynamic QR Code & NFC Smart Stand ships after activation',
      'Priority AI Review Drafts (English, Marathi, Hindi)',
      'Google Business Profile keyword insights & funnel analytics',
      'Sequential GST Tax Invoice generated automatically'
    ],
    createdAt: '2026-12-22T00:00:00.000Z',
    updatedAt: '2026-12-22T00:00:00.000Z'
  }
];

export interface GstBreakdown {
  subtotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstAmount: number;
  gstRatePct: number;
  gstInclusive: boolean;
  totalAmount: number;
  taxRegistered: boolean;
}

export function computeGstBreakdown(params: {
  planPrice: number;
  gstInclusive: boolean;
  gstRatePct?: number;
  sellerGstin?: string;
  sellerState?: string;
  buyerState?: string;
}): GstBreakdown {
  const rate = Math.max(0, Math.min(28, Number(params.gstRatePct ?? 18)));
  const taxRegistered = Boolean(params.sellerGstin && params.sellerGstin.trim().length >= 15);
  const price = Math.round(params.planPrice * 100) / 100;

  if (!taxRegistered || rate === 0) {
    return {
      subtotal: price,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      gstAmount: 0,
      gstRatePct: rate,
      gstInclusive: params.gstInclusive,
      totalAmount: price,
      taxRegistered
    };
  }

  let subtotal: number;
  let totalAmount: number;
  if (params.gstInclusive) {
    subtotal = Math.round((price / (1 + rate / 100)) * 100) / 100;
    totalAmount = price;
  } else {
    subtotal = price;
    totalAmount = Math.round(price * (1 + rate / 100) * 100) / 100;
  }

  const gstAmount = Math.round((totalAmount - subtotal) * 100) / 100;
  const sameState =
    !params.buyerState ||
    !params.sellerState ||
    params.buyerState.trim().toLowerCase() === params.sellerState.trim().toLowerCase();

  if (sameState) {
    const half = Math.round((gstAmount / 2) * 100) / 100;
    const otherHalf = Math.round((gstAmount - half) * 100) / 100;
    return {
      subtotal,
      cgstAmount: half,
      sgstAmount: otherHalf,
      igstAmount: 0,
      gstAmount,
      gstRatePct: rate,
      gstInclusive: params.gstInclusive,
      totalAmount,
      taxRegistered
    };
  }

  return {
    subtotal,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: gstAmount,
    gstAmount,
    gstRatePct: rate,
    gstInclusive: params.gstInclusive,
    totalAmount,
    taxRegistered
  };
}

export async function loadBillingSettings(
  ctx: ApiContext,
  adminAuthHeader?: string
): Promise<BillingSettingsRecord> {
  try {
    const doc = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'billing_settings',
      docId: 'default',
      authHeader: adminAuthHeader || ctx.authHeader || undefined
    });
    if (!doc) {
      return {
        ...DEFAULT_BILLING_SETTINGS,
        environment: ctx.env.CASHFREE_ENV === 'sandbox' ? 'sandbox' : 'production'
      };
    }
    return {
      ...DEFAULT_BILLING_SETTINGS,
      ...(doc as Partial<BillingSettingsRecord>),
      id: 'default',
      environment:
        ctx.env.CASHFREE_ENV === 'sandbox'
          ? 'sandbox'
          : (doc.environment === 'sandbox' ? 'sandbox' : 'production')
    };
  } catch {
    return {
      ...DEFAULT_BILLING_SETTINGS,
      environment: ctx.env.CASHFREE_ENV === 'sandbox' ? 'sandbox' : 'production'
    };
  }
}

export function buildVersionedCashfreePlanId(planCode: string, version: number): string {
  const safeCode = planCode.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 28);
  return `qorbiq_${safeCode}_v${version}`.slice(0, 40);
}

/**
 * Loads active recurring plans from Firestore (`subscription_plans`), seeding defaults on first write
 * or returning clean defaults on read if the collection is uninitialized.
 */
export async function listSubscriptionPlans(params: {
  ctx: ApiContext;
  adminAuthHeader?: string;
  includeHidden?: boolean;
  includeArchived?: boolean;
}): Promise<SubscriptionPlanRecord[]> {
  const auth = params.adminAuthHeader || params.ctx.authHeader || undefined;
  let storedDocs: Record<string, unknown>[] = [];
  try {
    storedDocs = await runFirestoreQuery({
      projectId: params.ctx.projectId,
      apiKey: params.ctx.apiKey,
      collectionId: 'subscription_plans',
      limit: 100,
      authHeader: auth
    });
  } catch {
    storedDocs = [];
  }

  const baseList: SubscriptionPlanRecord[] =
    storedDocs.length > 0
      ? storedDocs.map((d) => ({
          ...(d as unknown as SubscriptionPlanRecord),
          id: String(d.id || d._docId || ''),
          price: Number(d.price || 0),
          intervalCount: Number(d.intervalCount || 1),
          durationDays: Number(d.durationDays || 30),
          gstRatePct: Number(d.gstRatePct ?? 18),
          maxCycles: Number(d.maxCycles || 12),
          maxAmount: Number(d.maxAmount || d.price || 0),
          currentVersion: Number(d.currentVersion || 1),
          autoPay: d.autoPay !== false,
          qrIncluded: d.qrIncluded !== false,
          nfcIncluded: d.nfcIncluded !== false,
          gstInclusive: d.gstInclusive !== false,
          featured: Boolean(d.featured),
          archived: Boolean(d.archived),
          visibility: d.visibility === 'HIDDEN' ? 'HIDDEN' : 'PUBLIC',
          features: Array.isArray(d.features) ? d.features.map(String) : []
        }))
      : DEFAULT_RECURRING_PLANS;

  return baseList
    .filter((p) => (params.includeArchived ? true : !p.archived))
    .filter((p) => (params.includeHidden ? true : p.visibility === 'PUBLIC'))
    .sort((a, b) => a.durationDays - b.durationDays);
}

export async function seedDefaultPlansIfEmpty(
  ctx: ApiContext,
  adminAuthHeader: string
): Promise<SubscriptionPlanRecord[]> {
  const existing = await runFirestoreQuery({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    collectionId: 'subscription_plans',
    limit: 5,
    authHeader: adminAuthHeader
  }).catch(() => []);

  if (existing.length > 0) {
    return listSubscriptionPlans({ ctx, adminAuthHeader, includeHidden: true, includeArchived: true });
  }

  const writes: AtomicWriteOperation[] = [];
  for (const plan of DEFAULT_RECURRING_PLANS) {
    const versionId = `${plan.id}_v1`;
    writes.push(
      {
        collectionPath: 'subscription_plans',
        docId: plan.id,
        mustNotExist: true,
        data: plan as unknown as Record<string, unknown>
      },
      {
        collectionPath: 'subscription_plan_versions',
        docId: versionId,
        mustNotExist: true,
        data: {
          ...plan,
          planDocId: plan.id,
          version: 1,
          versionId
        }
      }
    );
  }

  await commitFirestoreWrites({
    projectId: ctx.projectId,
    apiKey: ctx.apiKey,
    authHeader: adminAuthHeader,
    writes
  }).catch(() => undefined);

  return DEFAULT_RECURRING_PLANS;
}

export async function resolveServerPlanById(params: {
  ctx: ApiContext;
  planId: string;
  adminAuthHeader?: string;
}): Promise<SubscriptionPlanRecord | null> {
  const plans = await listSubscriptionPlans({
    ctx: params.ctx,
    adminAuthHeader: params.adminAuthHeader,
    includeHidden: true,
    includeArchived: false
  });
  return (
    plans.find(
      (p) =>
        p.id === params.planId ||
        p.code === params.planId ||
        p.cashfreePlanId === params.planId
    ) ?? null
  );
}
