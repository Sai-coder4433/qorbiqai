/**
 * Part D §9, §10, §14 — Sequential GST Invoices, Credit Notes, Single-Per-Subscription
 * Hardware Orders & Deduplicated Lifecycle Notifications (Fault-Isolated).
 */

import {
  AtomicWriteOperation,
  FirestoreConflictError,
  commitFirestoreWrites,
  getFirestoreDoc,
  patchFirestoreDoc
} from '../../_lib/firestore.repo.ts';
import type { ApiContext } from '../../_lib/types.ts';
import {
  BillingSettingsRecord,
  SubscriptionPlanRecord,
  computeGstBreakdown
} from './plans.repo.ts';
import { PaymentSource, SubscriptionStatus, isHardwareOrderEligible } from './state-machine.ts';

export type LifecycleNotificationEvent =
  | 'SUBSCRIPTION_CREATED'
  | 'MANDATE_PENDING'
  | 'MANDATE_AUTHORIZED'
  | 'FIRST_PAYMENT_SUCCESS'
  | 'RECURRING_PAYMENT_SUCCESS'
  | 'UPCOMING_RENEWAL_NOTICE'
  | 'PAYMENT_FAILED'
  | 'GRACE_ENDING'
  | 'ACCESS_LIMITED'
  | 'SUBSCRIPTION_CANCELLED'
  | 'SUBSCRIPTION_EXPIRED'
  | 'HARDWARE_DISPATCHED';

export interface NotificationRender {
  subject: string;
  body: string;
}

export function renderLifecycleNotification(params: {
  eventType: LifecycleNotificationEvent;
  businessName: string;
  planName: string;
  amount?: number;
  nextBillingDate?: string;
  trackingId?: string;
  courierName?: string;
}): NotificationRender {
  const amtText = params.amount ? `₹${params.amount.toLocaleString('en-IN')}` : '';
  const dateText = params.nextBillingDate
    ? new Date(params.nextBillingDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    : '';

  switch (params.eventType) {
    case 'SUBSCRIPTION_CREATED':
      return {
        subject: `Qorbiq AI Subscription Initiated — ${params.planName}`,
        body: `Subscription started for ${params.businessName} (${params.planName} ${amtText}). Complete AutoPay mandate authorization to activate.`
      };
    case 'MANDATE_PENDING':
      return {
        subject: `AutoPay Mandate Approval Pending — ${params.businessName}`,
        body: `Your bank/UPI AutoPay mandate for ${params.planName} is awaiting confirmation.`
      };
    case 'MANDATE_AUTHORIZED':
      return {
        subject: `AutoPay Mandate Authorized — ${params.businessName}`,
        body: `Your ${params.planName} AutoPay mandate is authorized. Note: Your bank/UPI app sends a mandatory 24-hour pre-debit notice before scheduled renewals.`
      };
    case 'FIRST_PAYMENT_SUCCESS':
      return {
        subject: `Payment Verified & Active — ${params.businessName}`,
        body: `Payment of ${amtText} for ${params.planName} is verified. Next billing date: ${dateText || 'As per cycle'}. Your bank will send a mandatory 24-hour pre-debit notice prior to each auto-debit.`
      };
    case 'RECURRING_PAYMENT_SUCCESS':
      return {
        subject: `Recurring Renewal Payment Received — ${params.businessName}`,
        body: `Recurring payment of ${amtText} for ${params.planName} succeeded. Access extended through ${dateText}.`
      };
    case 'UPCOMING_RENEWAL_NOTICE':
      return {
        subject: `Upcoming Renewal Reminder — ${params.planName}`,
        body: `Your ${params.planName} (${amtText}) renews on ${dateText}. Your bank will also send its mandatory 24-hour pre-debit notice prior to the debit.`
      };
    case 'PAYMENT_FAILED':
      return {
        subject: `Action Needed: Subscription Debit Failed — ${params.businessName}`,
        body: `AutoPay debit of ${amtText} failed. Automatic retries will run during your grace period. Your printed QR continues working.`
      };
    case 'GRACE_ENDING':
      return {
        subject: `Grace Period Ending Soon — ${params.businessName}`,
        body: `Please update payment or retry debit to keep AI Review Drafts active beyond the grace period.`
      };
    case 'ACCESS_LIMITED':
      return {
        subject: `AI Access Paused After Grace Period — ${params.businessName}`,
        body: `Paid validity & grace period ended. Your printed QR still redirects customers directly to Google Reviews. Renew anytime from your dashboard.`
      };
    case 'SUBSCRIPTION_CANCELLED':
      return {
        subject: `AutoPay Cancelled — ${params.businessName}`,
        body: `AutoPay mandate has been cancelled. Future debits are stopped and your access continues until ${dateText || 'period end'}.`
      };
    case 'SUBSCRIPTION_EXPIRED':
      return {
        subject: `Subscription Expired — ${params.businessName}`,
        body: `Your subscription period ended. Your QR code remains active with direct Google Review redirect; renew anytime.`
      };
    case 'HARDWARE_DISPATCHED':
      return {
        subject: `Qorbiq QR + NFC Stand Dispatched — ${params.businessName}`,
        body: `Your hardware stand has shipped via ${params.courierName || 'Courier'} (Tracking: ${params.trackingId || 'Pending'}).`
      };
  }
}

/**
 * Persists a create-only deduplicated notification log entry (and delivers via Resend if configured).
 * Always fault-isolated: failures log warnings and NEVER throw back into billing or QR paths.
 */
export async function sendDeduplicatedNotification(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  uniqueEventKey: string;
  ownerId: string;
  businessId: string;
  recipientEmail?: string;
  eventType: LifecycleNotificationEvent;
  businessName: string;
  planName: string;
  amount?: number;
  nextBillingDate?: string;
  trackingId?: string;
  courierName?: string;
}): Promise<{ sent: boolean; deduplicated: boolean }> {
  const safeKey = `notif_${params.uniqueEventKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)}`;
  const rendered = renderLifecycleNotification(params);
  const nowIso = new Date().toISOString();

  try {
    await commitFirestoreWrites({
      projectId: params.ctx.projectId,
      apiKey: params.ctx.apiKey,
      authHeader: params.adminAuthHeader,
      writes: [
        {
          collectionPath: 'notifications_log',
          docId: safeKey,
          mustNotExist: true,
          data: {
            id: safeKey,
            ownerId: params.ownerId,
            ownerUid: params.ownerId,
            businessId: params.businessId,
            eventType: params.eventType,
            channel: params.ctx.env.RESEND_API_KEY ? 'EMAIL' : 'IN_APP_LEDGER',
            recipientEmail: params.recipientEmail || '',
            subject: rendered.subject,
            body: rendered.body,
            deliveryStatus: 'RECORDED',
            createdAt: nowIso
          }
        }
      ]
    });
  } catch (err: unknown) {
    if (err instanceof FirestoreConflictError) {
      return { sent: false, deduplicated: true };
    }
    console.warn('[notifications] log write skipped:', err instanceof Error ? err.message : 'unknown');
    return { sent: false, deduplicated: false };
  }

  // Optional Resend email delivery when configured (strict timeout, fault-isolated)
  const resendKey = (params.ctx.env.RESEND_API_KEY || '').trim();
  if (resendKey && params.recipientEmail) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`
        },
        body: JSON.stringify({
          from: params.ctx.env.RESEND_FROM_EMAIL || 'Qorbiq AI Billing <noreply@qorbiqai.com>',
          to: [params.recipientEmail],
          subject: rendered.subject,
          text: rendered.body
        }),
        signal: AbortSignal.timeout(5000)
      });
      await patchFirestoreDoc({
        projectId: params.ctx.projectId,
        apiKey: params.ctx.apiKey,
        collectionPath: 'notifications_log',
        docId: safeKey,
        data: { deliveryStatus: res.ok ? 'EMAIL_SENT' : `EMAIL_HTTP_${res.status}` },
        authHeader: params.adminAuthHeader
      }).catch(() => undefined);
    } catch (emailErr: unknown) {
      console.warn('[notifications] email delivery skipped:', emailErr instanceof Error ? emailErr.message : 'unknown');
    }
  }

  return { sent: true, deduplicated: false };
}

/**
 * Generates an immutable sequential GST invoice write + counter bump for a verified payment.
 */
export async function prepareSequentialGstInvoiceWrites(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  invoiceId: string;
  ownerId: string;
  businessId: string;
  businessName: string;
  buyerState?: string;
  subscriptionId: string;
  paymentId: string;
  orderId: string;
  plan: SubscriptionPlanRecord;
  paidAmount: number;
  paymentSource: PaymentSource;
  billingSettings: BillingSettingsRecord;
}): Promise<{ invoiceNumber: string; writes: AtomicWriteOperation[] }> {
  const counterDoc = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'counters',
    docId: 'invoices',
    authHeader: params.adminAuthHeader
  }).catch(() => null);

  const prevSeq =
    typeof counterDoc?.lastNumber === 'number' && Number.isFinite(counterDoc.lastNumber)
      ? counterDoc.lastNumber
      : 0;
  const nextSeq = prevSeq + 1;
  const nowIso = new Date().toISOString();
  const year = new Date().getUTCFullYear();
  const invoiceNumber = `QOR-${year}-${String(nextSeq).padStart(4, '0')}`;

  const gst = computeGstBreakdown({
    planPrice: params.paidAmount,
    gstInclusive: params.plan.gstInclusive,
    gstRatePct: params.plan.gstRatePct,
    sellerGstin: params.billingSettings.sellerGstin,
    sellerState: params.billingSettings.sellerState,
    buyerState: params.buyerState
  });

  const writes: AtomicWriteOperation[] = [
    {
      collectionPath: 'counters',
      docId: 'invoices',
      data: { lastNumber: nextSeq, updatedAt: nowIso }
    },
    {
      collectionPath: 'invoices',
      docId: params.invoiceId,
      mustNotExist: true,
      data: {
        id: params.invoiceId,
        invoiceNumber,
        userId: params.ownerId,
        ownerId: params.ownerId,
        ownerUid: params.ownerId,
        businessId: params.businessId,
        shopId: params.businessId,
        businessName: params.businessName,
        subscriptionId: params.subscriptionId,
        paymentId: params.paymentId,
        orderId: params.orderId,
        paymentSource: params.paymentSource,
        planId: params.plan.id,
        planVersion: params.plan.currentVersion,
        planName: params.plan.name,
        sacCode: params.plan.sacCode || params.billingSettings.sacCode || '998314',
        sellerLegalName: params.billingSettings.sellerLegalName,
        sellerGstin: params.billingSettings.sellerGstin,
        sellerAddress: params.billingSettings.sellerAddress,
        subtotal: gst.subtotal,
        cgstAmount: gst.cgstAmount,
        sgstAmount: gst.sgstAmount,
        igstAmount: gst.igstAmount,
        gstAmount: gst.gstAmount,
        gstRatePct: gst.gstRatePct,
        gstInclusive: gst.gstInclusive,
        taxRegistered: gst.taxRegistered,
        grandTotal: gst.totalAmount,
        amount: gst.totalAmount,
        currency: 'INR',
        status: 'PAID',
        immutable: true,
        issuedAt: nowIso,
        createdAt: nowIso
      }
    }
  ];

  return { invoiceNumber, writes };
}

/**
 * Issues a sequential Credit Note atomically for any refunded or reversed invoice without deleting/editing the original invoice.
 */
export async function issueSequentialCreditNote(params: {
  ctx: ApiContext;
  adminAuthHeader: string;
  invoiceId: string;
  ownerId: string;
  businessId: string;
  amount: number;
  reason: string;
  actorUid: string;
}): Promise<{ creditNoteId: string; creditNoteNumber: string }> {
  const existingNoteId = `cn_${params.invoiceId}`;
  const existing = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'credit_notes',
    docId: existingNoteId,
    authHeader: params.adminAuthHeader
  }).catch(() => null);

  if (existing) {
    return {
      creditNoteId: existingNoteId,
      creditNoteNumber: String(existing.creditNoteNumber || existingNoteId)
    };
  }

  const counterDoc = await getFirestoreDoc({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    collectionPath: 'counters',
    docId: 'credit_notes',
    authHeader: params.adminAuthHeader
  }).catch(() => null);
  const nextSeq = (typeof counterDoc?.lastNumber === 'number' ? counterDoc.lastNumber : 0) + 1;
  const nowIso = new Date().toISOString();
  const year = new Date().getUTCFullYear();
  const creditNoteNumber = `CN-${year}-${String(nextSeq).padStart(4, '0')}`;

  await commitFirestoreWrites({
    projectId: params.ctx.projectId,
    apiKey: params.ctx.apiKey,
    authHeader: params.adminAuthHeader,
    writes: [
      { collectionPath: 'counters', docId: 'credit_notes', data: { lastNumber: nextSeq, updatedAt: nowIso } },
      {
        collectionPath: 'credit_notes',
        docId: existingNoteId,
        mustNotExist: true,
        data: {
          id: existingNoteId,
          creditNoteNumber,
          originalInvoiceId: params.invoiceId,
          ownerId: params.ownerId,
          ownerUid: params.ownerId,
          userId: params.ownerId,
          businessId: params.businessId,
          amount: params.amount,
          currency: 'INR',
          reason: params.reason,
          issuedBy: params.actorUid,
          createdAt: nowIso
        }
      }
    ]
  });

  return { creditNoteId: existingNoteId, creditNoteNumber };
}

/**
 * Ensures AT MOST ONE hardware order per subscription (`hw_{subscriptionId}` with mustNotExist=true)
 * once plan eligibility rules are met. Duplicate webhooks cannot create a second order.
 */
export function buildSingleHardwareOrderWrite(params: {
  subscriptionId: string;
  ownerId: string;
  businessId: string;
  businessName: string;
  qrCode?: string;
  plan: SubscriptionPlanRecord;
  subscriptionStatus: SubscriptionStatus;
  firstCyclePaid: boolean;
  successfulDebitsCount: number;
  shippingAddress?: Record<string, unknown> | null;
}): AtomicWriteOperation | null {
  const eligible = isHardwareOrderEligible({
    rule: params.plan.hardwareEligibilityRule,
    nfcIncluded: params.plan.nfcIncluded,
    qrIncluded: params.plan.qrIncluded,
    subscriptionStatus: params.subscriptionStatus,
    firstCyclePaid: params.firstCyclePaid,
    successfulDebitsCount: params.successfulDebitsCount
  });
  if (!eligible) return null;

  const orderId = `hw_${params.subscriptionId}`;
  const nowIso = new Date().toISOString();
  return {
    collectionPath: 'hardware_orders',
    docId: orderId,
    mustNotExist: true,
    data: {
      id: orderId,
      uniqueKey: orderId,
      subscriptionId: params.subscriptionId,
      ownerId: params.ownerId,
      ownerUid: params.ownerId,
      businessId: params.businessId,
      businessName: params.businessName,
      qrCode: params.qrCode || '',
      planId: params.plan.id,
      planVersion: params.plan.currentVersion,
      itemDescription: 'Qorbiq AI Dynamic QR + NFC Counter Stand',
      status: 'PENDING',
      shippingAddress: params.shippingAddress || null,
      courierName: '',
      trackingId: '',
      createdAt: nowIso,
      updatedAt: nowIso
    }
  };
}
