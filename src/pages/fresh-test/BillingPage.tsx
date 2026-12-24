import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  HelpCircle,
  Lock,
  Package,
  Printer,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Truck,
  X
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context.tsx';
import { useBusiness } from '../../lib/business-context.tsx';
import { RecurringPlanItem, freshTestApi } from '../../lib/fresh-test-api.ts';
import { buildInvoicePdfData, downloadInvoicePdf, openInvoicePdfForPrint } from '../../lib/invoice-pdf.ts';

interface MySubData {
  subscriptions: Array<Record<string, unknown>>;
  payments: Array<Record<string, unknown>>;
  invoices: Array<Record<string, unknown>>;
  creditNotes: Array<Record<string, unknown>>;
  hardwareOrders: Array<Record<string, unknown>>;
  recurringPlans: RecurringPlanItem[];
  support: { email: string; phone: string; gracePeriodDays: number };
}

function formatDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const BillingPage: React.FC = () => {
  const { user } = useAuth();
  const { activeBusiness } = useBusiness();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MySubData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Cancel Subscription confirm modal (2-step: Reason selection -> Final confirmation)
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelStep, setCancelStep] = useState<'reason' | 'confirm'>('reason');
  const [cancelReasonOption, setCancelReasonOption] = useState('');
  const [cancelOtherText, setCancelOtherText] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const CANCELLATION_REASONS = [
    'Too expensive.',
    'Not using the platform enough.',
    'Missing a feature I need.',
    'Technical issues.',
    'Moving to another solution.',
    'Business temporarily closed.',
    'Other.'
  ] as const;

  // Upgrade / Downgrade modal
  const [targetChangePlan, setTargetChangePlan] = useState<RecurringPlanItem | null>(null);
  const [changingPlan, setChangingPlan] = useState(false);

  // Shipping address form
  const [recipientName, setRecipientName] = useState('');
  const [shipPhone, setShipPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    loadData();
  }, [activeBusiness?.id]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = (await freshTestApi.getMySubscriptionFull()) as MySubData;
      setData(res);
      const primarySub = res.subscriptions?.[0];
      const addr = (primarySub?.shippingAddress || res.hardwareOrders?.[0]?.shippingAddress) as
        | Record<string, string>
        | undefined;
      if (addr) {
        setRecipientName(addr.recipientName || '');
        setShipPhone(addr.phone || '');
        setAddressLine1(addr.addressLine1 || '');
        setCity(addr.city || '');
        setStateName(addr.state || 'Maharashtra');
        setPincode(addr.pincode || '');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load subscription details.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center space-y-3 font-sans">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
        <p className="text-sm text-slate-600">Loading subscription, mandate, invoices, and hardware tracking...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
        <p className="text-sm font-bold text-rose-900">{error}</p>
        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const sub =
    data?.subscriptions.find((s) => activeBusiness?.id && (s.businessId === activeBusiness.id || s.shopId === activeBusiness.id)) ||
    data?.subscriptions[0] ||
    null;

  const subId = sub ? String(sub.id || sub.subscriptionId || '') : '';
  const paymentSource = sub
    ? String(sub.paymentSource || (String(sub.billingType || '').toLowerCase().includes('manual') ? 'manual' : 'legacy_one_time'))
    : 'none';
  const subscriptionStatus = sub ? String(sub.subscriptionStatus || sub.status || 'PENDING').toUpperCase() : 'NONE';
  const mandateStatus = sub ? String(sub.mandateStatus || (paymentSource === 'cashfree_autopay' ? 'PENDING' : 'NONE')).toUpperCase() : 'NONE';
  const paymentStatus = sub ? String(sub.paymentStatus || 'PAID').toUpperCase() : 'UNPAID';
  const accessStatus = sub ? String(sub.accessStatus || (subscriptionStatus === 'ACTIVE' ? 'ACTIVE' : 'PENDING')).toUpperCase() : 'NONE';
  const paidThroughDate = sub ? String(sub.paidThroughDate || sub.validUntil || sub.currentPeriodEnd || '') : '';
  const nextBillingDate = sub?.nextBillingDate ? String(sub.nextBillingDate) : '';
  const planPrice = Number(sub?.price || sub?.amount || sub?.amountPaid || 0);

  const hardwareOrder =
    data?.hardwareOrders.find((h) => subId && h.subscriptionId === subId) || data?.hardwareOrders[0] || null;
  const lastPayment = data?.payments[0] || null;
  const recurringPlans = data?.recurringPlans || [];

  const resolvedCancelReason =
    cancelReasonOption === 'Other.'
      ? cancelOtherText.trim()
        ? `Other: ${cancelOtherText.trim()}`
        : 'Other.'
      : cancelReasonOption;

  const openCancelModal = () => {
    setCancelStep('reason');
    setCancelReasonOption('');
    setCancelOtherText('');
    setShowCancelModal(true);
  };

  const handleConfirmCancelAutopay = async () => {
    if (!subId || !cancelReasonOption) return;
    try {
      setCancelling(true);
      setError(null);
      const res = await freshTestApi.cancelAutopaySubscription(subId, resolvedCancelReason);
      setShowCancelModal(false);
      setCancelStep('reason');
      setNotice(String(res.message || 'Subscription cancelled. Your paid access remains active until period expiry.'));
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to cancel subscription right now.');
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmPlanChange = async () => {
    if (!subId || !targetChangePlan) return;
    try {
      setChangingPlan(true);
      setError(null);
      const res = await freshTestApi.changeSubscriptionPlan({
        subscriptionId: subId,
        targetPlanId: targetChangePlan.id,
        customerApproved: true,
        approvalNote: 'Customer approved plan change in My Subscription'
      });
      if (res.requiresNewMandate) {
        window.location.href = `/app/pricing?planId=${encodeURIComponent(targetChangePlan.id)}&shopId=${encodeURIComponent(
          String(sub?.businessId || activeBusiness?.id || '')
        )}`;
        return;
      }
      setTargetChangePlan(null);
      setNotice(String(res.message || 'Subscription plan updated cleanly.'));
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to change plan.');
    } finally {
      setChangingPlan(false);
    }
  };

  const handleSaveShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subId) return;
    try {
      setSavingAddr(true);
      setError(null);
      await freshTestApi.saveHardwareShippingAddress(subId, {
        recipientName: recipientName.trim(),
        phone: shipPhone.trim(),
        addressLine1: addressLine1.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim()
      });
      setNotice('Hardware shipping address saved.');
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not validate or save shipping address.');
    } finally {
      setSavingAddr(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <CreditCard className="w-7 h-7 text-blue-600" />
            <span>My Subscription &amp; Billing</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            View separated subscription, mandate, payment, and access statuses, GST invoices, and NFC + QR hardware shipping.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/pricing"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <span>Compare Plans</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {notice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Separated State Matrix Card (Part D §3 & §8) */}
      {sub ? (
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  Subscription: {subscriptionStatus}
                </span>
                <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Mandate: {mandateStatus}
                </span>
                <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                  Payment: {paymentStatus}
                </span>
                <span
                  className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${
                    accessStatus === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : accessStatus === 'GRACE'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  Access: {accessStatus}
                </span>
              </div>

              <h2 className="text-2xl font-black text-slate-900">
                {String(sub.planName || 'Qorbiq AI Plan')}
              </h2>
              <p className="text-xs text-slate-500 font-mono">
                ID: {subId} · Source: {paymentSource}
                {sub.planVersion ? ` · Version v${sub.planVersion}` : ''}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-3xl font-black text-slate-900">
                {planPrice > 0 ? `₹${planPrice.toLocaleString('en-IN')}` : '—'}
              </div>
              <span className="text-xs text-slate-500 block">
                {paymentSource === 'cashfree_autopay'
                  ? `Every ${sub.intervalCount || 1} ${String(sub.intervalUnit || 'month').toLowerCase()}`
                  : paymentSource === 'manual'
                    ? 'Manual Validity Plan'
                    : 'Grandfathered Legacy One-Time'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Paid Through</span>
              <span className="font-bold text-slate-900">{formatDate(paidThroughDate)}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Next Auto-Debit</span>
              <span className="font-bold text-slate-900">
                {paymentSource === 'cashfree_autopay' && subscriptionStatus === 'ACTIVE'
                  ? formatDate(nextBillingDate || paidThroughDate)
                  : 'Not scheduled'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">Last Payment</span>
              <span className="font-bold text-slate-900">
                {lastPayment
                  ? `₹${Number(lastPayment.amount || 0).toLocaleString('en-IN')} (${String(lastPayment.paymentStatus || lastPayment.status || '')})`
                  : '—'}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">AutoPay Debits</span>
              <span className="font-bold text-slate-900">{Number(sub.successfulDebitsCount || 0)} completed</span>
            </div>
          </div>

          {paymentSource === 'legacy_one_time' && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <strong>Legacy Plan Protected:</strong> Your existing one-time validity remains uninterrupted through{' '}
              <strong>{formatDate(paidThroughDate)}</strong>. You may subscribe to an AutoPay plan anytime after expiry.
            </div>
          )}

          {(accessStatus === 'GRACE' || accessStatus === 'LIMITED') && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>
                  {accessStatus === 'GRACE'
                    ? 'Payment Failed — Grace Period Active:'
                    : 'Access Limited After Grace Period:'}
                </strong>{' '}
                Your printed QR stand continues working cleanly (redirecting customers directly to your Google Review link). Renew or subscribe below to restore AI Review Drafts.
              </div>
            </div>
          )}

          {/* Customer Self-Service Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {subscriptionStatus !== 'CANCELLED' &&
                subscriptionStatus !== 'EXPIRED' && (
                  <button
                    type="button"
                    onClick={openCancelModal}
                    className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                  >
                    Cancel Subscription
                  </button>
                )}

              <Link
                to="/subscription-terms"
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
              >
                <span>Subscription Policy</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
              <Link
                to="/app/support"
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Support ({data?.support.email || 'chakankarsai@gmail.com'})</span>
              </Link>
            </div>

            {(subscriptionStatus === 'CANCELLED' || subscriptionStatus === 'EXPIRED' || paymentSource === 'legacy_one_time') && (
              <Link
                to={`/app/pricing?shopId=${encodeURIComponent(String(sub.businessId || activeBusiness?.id || ''))}`}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Start Recurring AutoPay Plan
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-4">
          <CreditCard className="w-10 h-10 text-blue-600 mx-auto" />
          <h2 className="text-xl font-black text-slate-900">No Active Subscription Yet</h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Subscribe to Monthly (₹299/mo), 6 Months (₹1,699/6m), or Annual (₹2,999/yr) AutoPay to activate your AI review workspace &amp; NFC QR stand.
          </p>
          <Link
            to="/app/pricing"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
          >
            <span>View Plans</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      )}

      {/* Upgrade / Downgrade Section */}
      {sub && paymentSource === 'cashfree_autopay' && subscriptionStatus === 'ACTIVE' && recurringPlans.length > 0 && (
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 space-y-4">
          <h3 className="text-base font-black text-slate-900">Upgrade or Switch Plan</h3>
          <p className="text-xs text-slate-500">
            Switching plans always requires your explicit approval. Upgrades above your current mandate limit authorize a fresh Cashfree mandate cleanly.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recurringPlans.map((p) => {
              const isCurrent = p.id === sub.planId && p.currentVersion === Number(sub.planVersion || 1);
              return (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="text-lg font-black text-blue-700 mt-1">₹{p.price.toLocaleString('en-IN')}</div>
                    <div className="text-[11px] text-slate-500">
                      Every {p.intervalCount} {p.intervalUnit.toLowerCase()} · v{p.currentVersion}
                    </div>
                  </div>
                  {isCurrent ? (
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-center">
                      Current Plan Version
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTargetChangePlan(p)}
                      className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                    >
                      Switch to {p.code}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Hardware Order Tracking & Shipping Address */}
      {sub && (
        <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-blue-600" />
                <span>QR + NFC Stand Hardware Fulfillment</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Monthly plans ship after 2nd successful AutoPay debit; 6-Month &amp; Annual plans ship after activation (1 stand per subscription).
              </p>
            </div>
            {hardwareOrder && (
              <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-extrabold uppercase self-start">
                Status: {String(hardwareOrder.status || 'PENDING')}
              </span>
            )}
          </div>

          {hardwareOrder ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Order ID</span>
                <span className="font-mono font-bold text-slate-900">{String(hardwareOrder.id)}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Fulfillment</span>
                <span className="font-bold text-slate-900">{String(hardwareOrder.status || 'PENDING')}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Courier</span>
                <span className="font-bold text-slate-900">{String(hardwareOrder.courierName || 'Assigning')}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Tracking ID</span>
                <span className="font-mono font-bold text-slate-900">{String(hardwareOrder.trackingId || 'Pending')}</span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Package className="w-4 h-4 text-slate-500" />
              <span>
                Hardware stand order is generated automatically once eligibility is met (debits completed: {Number(sub.successfulDebitsCount || 0)}).
              </span>
            </div>
          )}

          <form onSubmit={handleSaveShipping} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100">
            <input
              type="text"
              required
              placeholder="Recipient Name *"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              type="tel"
              required
              placeholder="10-digit Delivery Phone *"
              value={shipPhone}
              onChange={(e) => setShipPhone(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              type="text"
              required
              placeholder="6-digit PIN Code *"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              type="text"
              required
              placeholder="Shop / Street Address *"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200"
            />
            <div className="flex gap-2">
              <input
                type="text"
                required
                placeholder="City *"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
              <button
                type="submit"
                disabled={savingAddr}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold shrink-0 cursor-pointer disabled:opacity-50"
              >
                {savingAddr ? 'Saving...' : 'Save Address'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Payment History & Sequential GST Invoices */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-blue-600" />
          <span>GST Tax Invoices &amp; Payment History</span>
        </h3>

        {(data?.invoices || []).length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No verified invoices issued yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Plan &amp; Source</th>
                  <th className="py-2.5 px-3">Amount (GST Split)</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.invoices || []).map((inv) => (
                  <tr key={String(inv.id || inv.invoiceNumber)} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-mono font-bold text-slate-900">{String(inv.invoiceNumber || inv.id)}</td>
                    <td className="py-3 px-3 text-slate-600">{formatDate(inv.issuedAt || inv.createdAt)}</td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-slate-900 block">{String(inv.planName || 'Qorbiq AI')}</span>
                      <span className="text-[10px] text-slate-500">{String(inv.paymentSource || inv.paymentType || 'verified')}</span>
                    </td>
                    <td className="py-3 px-3">
                      <strong className="text-slate-900">₹{Number(inv.grandTotal || inv.amount || 0).toLocaleString('en-IN')}</strong>
                      {Number(inv.gstAmount || 0) > 0 && (
                        <span className="text-[10px] text-slate-500 block">
                          Base ₹{Number(inv.subtotal || 0)} + GST ₹{Number(inv.gstAmount || 0)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                        {String(inv.status || 'PAID')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            openInvoicePdfForPrint(
                              buildInvoicePdfData(inv, { name: user?.displayName || undefined, email: user?.email || undefined })
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadInvoicePdf(
                              buildInvoicePdfData(inv, { name: user?.displayName || undefined, email: user?.email || undefined })
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Cancel Subscription 2-Step Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                {cancelStep === 'reason' ? 'Before You Go' : 'Are you sure you want to cancel your subscription?'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cancelStep === 'reason' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Could you tell us why you are cancelling your subscription?
                </p>
                <div className="space-y-2">
                  {CANCELLATION_REASONS.map((reasonOption) => (
                    <label
                      key={reasonOption}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                        cancelReasonOption === reasonOption
                          ? 'bg-blue-50 border-blue-300 text-blue-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reasonOption}
                        checked={cancelReasonOption === reasonOption}
                        onChange={() => setCancelReasonOption(reasonOption)}
                        className="accent-blue-600"
                      />
                      <span>{reasonOption}</span>
                    </label>
                  ))}
                </div>
                {cancelReasonOption === 'Other.' && (
                  <textarea
                    rows={2}
                    value={cancelOtherText}
                    onChange={(e) => setCancelOtherText(e.target.value)}
                    placeholder="Optional: share any additional details..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Keep My Subscription
                  </button>
                  <button
                    type="button"
                    disabled={!cancelReasonOption}
                    onClick={() => setCancelStep('confirm')}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Continue
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Current Plan</span>
                    <span className="font-bold text-slate-900">{String(sub?.planName || 'Qorbiq AI')}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Current Status</span>
                    <span className="font-bold text-slate-900">{subscriptionStatus}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Valid / Paid Through</span>
                    <span className="font-bold text-slate-900">{formatDate(paidThroughDate)}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 shrink-0">Reason</span>
                    <span className="font-semibold text-slate-800 text-right">{resolvedCancelReason}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {paymentSource === 'cashfree_autopay'
                    ? `Future recurring AutoPay debits will stop immediately with Cashfree. Your workspace stays active until ${formatDate(paidThroughDate)}, after which a new checkout is needed to reactivate.`
                    : `Auto-renewal will remain disabled and your access continues until ${formatDate(paidThroughDate)}.`}{' '}
                  <Link to="/subscription-terms" className="text-blue-600 underline font-semibold">
                    View Subscription Policy
                  </Link>
                </p>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Keep My Subscription
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleConfirmCancelAutopay}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Plan Change Approval Modal */}
      {targetChangePlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
            <h3 className="text-lg font-black text-slate-900">Approve Plan Change</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You are approving switching to <strong>{targetChangePlan.name}</strong> (v{targetChangePlan.currentVersion}) at{' '}
              <strong>₹{targetChangePlan.price.toLocaleString('en-IN')}</strong> per {targetChangePlan.intervalCount}{' '}
              {targetChangePlan.intervalUnit.toLowerCase()}.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTargetChangePlan(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={changingPlan}
                onClick={handleConfirmPlanChange}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {changingPlan ? 'Updating...' : 'Approve & Switch Plan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
