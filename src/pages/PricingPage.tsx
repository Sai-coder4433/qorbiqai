import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  PenLine,
  Store,
  X
} from 'lucide-react';
import { PublicFooter } from '../components/public/PublicFooter.tsx';
import { PublicNavbar } from '../components/public/PublicNavbar.tsx';
import { useAuth } from '../lib/auth-context.tsx';
import { useBusiness } from '../lib/business-context.tsx';
import { openCashfreeCheckout } from '../lib/cashfree.ts';
import { RecurringPlanItem, freshTestApi } from '../lib/fresh-test-api.ts';

const FALLBACK_RECURRING_PLANS: RecurringPlanItem[] = [
  {
    id: 'plan_monthly',
    code: 'MONTHLY',
    name: 'Qorbiq AI – Monthly AutoPay',
    tagline: 'Flexible monthly AutoPay',
    description: 'Billed ₹299 every 1 month. NFC + QR Stand available separately at ₹399.',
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
    maxCycles: 60,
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
      'NFC + QR Stand available separately at ₹399',
      'Instant Digital Payment Invoice'
    ]
  },
  {
    id: 'plan_six_months',
    code: 'SIX_MONTHS',
    name: 'Qorbiq AI – 6 Months AutoPay',
    tagline: 'Half-yearly AutoPay + Instant Hardware',
    description: 'Billed ₹1,699 every 6 months. Free Dynamic QR + NFC stand ships immediately after verified activation.',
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
    maxCycles: 20,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    visibility: 'PUBLIC',
    featured: false,
    archived: false,
    currentVersion: 1,
    cashfreePlanId: 'qorbiq_six_months_v1',
    features: [
      'Permanent Dynamic QR Code & NFC Stand included',
      'Hardware stand ships immediately after activation',
      'Unique AI Review Drafts (English, Marathi, Hindi)',
      'Observational keyword insights & funnel analytics',
      'Instant Digital Payment Invoice'
    ]
  },
  {
    id: 'plan_annual',
    code: 'ANNUAL',
    name: 'Qorbiq AI – Annual AutoPay',
    tagline: 'Best Value · Save ₹589/yr vs Monthly',
    description: 'Billed ₹2,999 every year. Free Dynamic QR + NFC stand ships immediately after verified activation.',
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
    maxCycles: 10,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    visibility: 'PUBLIC',
    featured: true,
    archived: false,
    currentVersion: 1,
    cashfreePlanId: 'qorbiq_annual_v1',
    features: [
      'Save ₹589/year compared to 12 monthly payments',
      'Permanent Dynamic QR + NFC Stand ships after activation',
      'Priority AI Review Drafts (English, Marathi, Hindi)',
      'Keyword intelligence & Google Profile wording insights',
      'Instant Digital Payment Invoice'
    ]
  }
];

function computeNextBillingDateLabel(plan: RecurringPlanItem): string {
  const next = new Date();
  const months = plan.intervalUnit === 'YEAR' ? plan.intervalCount * 12 : plan.intervalCount;
  next.setUTCMonth(next.getUTCMonth() + Math.max(1, months));
  return next.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const PricingPage: React.FC = () => {
  const { user } = useAuth();
  const { businesses, activeBusiness } = useBusiness();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const isInsideApp = location.pathname.startsWith('/app');
  const targetShopId =
    searchParams.get('shopId') ||
    searchParams.get('businessId') ||
    activeBusiness?.id ||
    (businesses[0]?.id ?? '');
  const targetShop = businesses.find((b) => b?.id === targetShopId) || activeBusiness || businesses[0] || null;
  const isJustRegistered = searchParams.get('registered') === '1' || searchParams.get('registered') === 'true';

  const [plans, setPlans] = useState<RecurringPlanItem[]>(FALLBACK_RECURRING_PLANS);
  const [termsVersion, setTermsVersion] = useState('2026-12-part-d-v1');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(searchParams.get('planId') || 'plan_annual');

  // Checkout Consent Modal state
  const [confirmingPlan, setConfirmingPlan] = useState<RecurringPlanItem | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [attemptKey, setAttemptKey] = useState('');
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.displayName || 'Business Owner');
      setCustomerEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    freshTestApi
      .getRecurringPlans()
      .then((res) => {
        if (Array.isArray(res?.plans) && res.plans.length > 0) {
          setPlans(res.plans);
          const requested = searchParams.get('planId');
          if (requested && res.plans.some((p) => p.id === requested || p.code === requested)) {
            setSelectedPlanId(requested);
          } else {
            const featured = res.plans.find((p) => p.featured) || res.plans[res.plans.length - 1];
            if (featured) setSelectedPlanId(featured.id);
          }
        }
        if (res?.termsVersion) setTermsVersion(res.termsVersion);
      })
      .catch(() => undefined);
  }, []);

  const handleOpenSubscribe = (plan: RecurringPlanItem) => {
    setCheckoutError(null);
    if (!user) {
      navigate(
        `/signup?planId=${encodeURIComponent(plan.id)}&amount=${plan.price}${
          targetShopId ? `&shopId=${encodeURIComponent(targetShopId)}` : ''
        }`
      );
      return;
    }
    setConsentChecked(false);
    setAttemptKey(`att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setConfirmingPlan(plan);
  };

  const handleProceedAutopayCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingPlan) return;
    if (!consentChecked) {
      setCheckoutError('Please review and accept the AutoPay recurring debit consent before proceeding.');
      return;
    }

    try {
      setCheckoutLoading(true);
      setCheckoutError(null);

      const res = await freshTestApi.createRecurringSubscription({
        planId: confirmingPlan.id,
        businessId: targetShopId || undefined,
        shopId: targetShopId || undefined,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        idempotencyKey: attemptKey,
        autopayConsentAccepted: true,
        consentTermsVersion: termsVersion
      });

      if (res?.subscriptionSessionId || res?.authLink) {
        await openCashfreeCheckout({
          subscriptionSessionId: res.subscriptionSessionId,
          authLink: res.authLink,
          mode: res.environment || 'production'
        });
        return;
      }

      throw new Error('Cashfree AutoPay session could not be initialized.');
    } catch (err: unknown) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to start AutoPay checkout.');
    } finally {
      setCheckoutLoading(false);
    }
  };

  const pricingContent = (
    <div className="space-y-10">
      {isJustRegistered && (
        <div className="max-w-2xl mx-auto p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-xs text-emerald-900 font-semibold shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>Account created! Select your recurring AutoPay plan below to activate your workspace &amp; QR stand.</span>
        </div>
      )}

      {isInsideApp && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200/80 gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
              <Link to="/app/shops" className="hover:text-blue-600">My Shops</Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-800 font-bold">Subscribe with AutoPay</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Choose Your Qorbiq AI Plan</h1>
          </div>
          <Link
            to="/app/billing"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 self-start sm:self-auto"
          >
            <Store className="w-4 h-4 text-blue-600" />
            <span>My Subscription &amp; Invoices</span>
          </Link>
        </div>
      )}

      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 bg-[#F0EEFF] border border-[#5145D9]/20 text-[#5145D9] px-3.5 py-1 rounded-full text-xs font-bold tracking-wide uppercase">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Transparent Plans · Cancel Anytime</span>
        </div>

        <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight">
          Transparent Recurring Plans
        </h2>

        <p className="text-xs sm:text-sm md:text-base text-slate-600 max-w-2xl mx-auto leading-relaxed">
          All three plans include permanent Dynamic QR, NFC smart stand entitlement, and instant digital invoices.
          Existing paid one-time customers keep their current paid validity uninterrupted until expiry.
        </p>

        {targetShopId && (
          <div className="max-w-md mx-auto p-3 bg-blue-50/90 border border-blue-200 rounded-2xl flex items-center justify-between text-xs text-blue-900">
            <div className="flex items-center gap-2 truncate">
              <Store className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">
                Workspace: <strong>{targetShop?.businessName || (targetShop as any)?.shopName || targetShopId}</strong>
              </span>
            </div>
            <span className="font-mono text-[10px] text-blue-700 bg-white px-2 py-0.5 rounded-md border border-blue-200 ml-2">
              {targetShopId.slice(0, 14)}
            </span>
          </div>
        )}
      </div>

      {/* 3 Official Plans */}
      <div className={`grid grid-cols-1 ${isInsideApp ? 'xl:grid-cols-3 gap-5' : 'lg:grid-cols-3 gap-6'} items-stretch`}>
        {plans.map((plan, idx) => {
          const isFeatured = Boolean(plan.featured);
          const isMiddleViolet = idx === 1 || plan.intervalCount === 6 || plan.code === 'SIX_MONTHS';
          const isSelected = selectedPlanId === plan.id;
          const isYearly = plan.intervalUnit === 'YEAR' || plan.intervalCount >= 12 || plan.code === 'ANNUAL';
          const intervalLabel = isYearly
            ? 'Yearly'
            : plan.intervalCount === 6
              ? '6 Months'
              : '1 Month';
          const unitDisplay = isYearly ? 'year' : plan.intervalCount === 6 ? '6 m' : 'month';
          const hardwareNote =
            plan.hardwareEligibilityRule === 'AFTER_SECOND_RECURRING_DEBIT'
              ? 'NFC + QR Stand available separately at ₹399'
              : 'NFC + QR Stand ships after activation';
          const cleanedFeatures = (plan.features || []).map((f) => {
            if (/sequential gst/i.test(f)) return 'Instant Digital Payment Invoice';
            if (/2nd.*debit/i.test(f)) return 'NFC + QR Stand available separately at ₹399';
            return f;
          });
          const isDarkFeatured = isFeatured && !isMiddleViolet;

          return (
            <div
              key={plan.id}
              onClick={() => setSelectedPlanId(plan.id)}
              className={`group relative overflow-hidden rounded-3xl p-6 sm:p-7 border-2 transition-all flex flex-col justify-between space-y-6 ${
                isMiddleViolet
                  ? 'bg-gradient-to-br from-[#5145D9] to-[#302A91] text-white border-[#5145D9] shadow-xl'
                  : isDarkFeatured
                    ? 'bg-[#0B0B0F] text-white border-[#5145D9] shadow-2xl'
                    : isSelected
                      ? 'bg-white border-[#5145D9] shadow-xl ring-2 ring-[#5145D9]/15'
                      : 'bg-white border-slate-200 shadow-xs hover:border-slate-300'
              }`}
            >
              {isMiddleViolet && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-0 w-2/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent translate-x-[180%] group-hover:-translate-x-[130%] transition-transform duration-700 ease-out"
                />
              )}
              {isDarkFeatured && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-0 w-2/3 -skew-x-12 bg-gradient-to-r from-transparent via-slate-100/40 to-transparent translate-x-[180%] group-hover:-translate-x-[130%] transition-transform duration-700 ease-out"
                />
              )}
              {isDarkFeatured && (
                <div className="absolute top-5 right-6 z-10">
                  <span className="inline-flex items-center gap-1 bg-emerald-600 text-white font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-xs">
                    <PenLine className="w-3 h-3" />
                    <span>Best Value</span>
                  </span>
                </div>
              )}

              <div className="relative z-10 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full border ${
                        isMiddleViolet
                          ? 'bg-white/15 text-white border-white/20'
                          : isDarkFeatured
                            ? 'bg-[#5145D9] text-white border-[#5145D9]'
                            : 'text-[#5145D9] bg-[#F0EEFF] border-[#5145D9]/20'
                      }`}
                    >
                      {intervalLabel}
                    </span>
                  </div>
                  <h3 className={`text-xl font-black ${isMiddleViolet || isDarkFeatured ? 'text-white' : 'text-slate-900'}`}>{plan.name}</h3>
                  <p className={`text-xs leading-relaxed ${isMiddleViolet ? 'text-white/80' : isDarkFeatured ? 'text-slate-300' : 'text-slate-500'}`}>{plan.description}</p>
                </div>

                <div className={`pt-2 pb-3 border-b ${isMiddleViolet ? 'border-white/15' : isDarkFeatured ? 'border-white/10' : 'border-slate-100'}`}>
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-4xl font-black ${isMiddleViolet || isDarkFeatured ? 'text-white' : 'text-slate-900'}`}>
                      ₹{plan.price.toLocaleString('en-IN')}
                    </span>
                    <span className={`text-xs font-semibold ${isMiddleViolet ? 'text-white/80' : isDarkFeatured ? 'text-slate-400' : 'text-slate-500'}`}>
                      / {unitDisplay}
                    </span>
                  </div>
                  <span className={`text-[11px] mt-1 block ${isMiddleViolet ? 'text-white/75' : isDarkFeatured ? 'text-slate-400' : 'text-slate-500'}`}>
                    Cancel anytime · Transparent billing
                  </span>
                </div>

                <div
                  className={`p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                    isMiddleViolet
                      ? 'bg-white/10 border-white/15 text-white'
                      : isDarkFeatured
                        ? 'bg-white/5 border-white/10 text-slate-200'
                        : 'bg-slate-50 border-slate-200/80 text-slate-700'
                  }`}
                >
                  <Package className={`w-4 h-4 shrink-0 ${isMiddleViolet ? 'text-white' : isDarkFeatured ? 'text-[#A9A2FF]' : 'text-[#5145D9]'}`} />
                  <span>{hardwareNote}</span>
                </div>

                <div className="space-y-2">
                  {cleanedFeatures.map((f, i) => (
                    <div key={i} className={`flex items-start gap-2 text-xs ${isMiddleViolet ? 'text-white/95' : isDarkFeatured ? 'text-slate-200' : 'text-slate-700'}`}>
                      <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isMiddleViolet ? 'text-white' : isDarkFeatured ? 'text-[#A9A2FF]' : 'text-[#5145D9]'}`} />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`relative z-10 pt-4 border-t space-y-2 ${isMiddleViolet ? 'border-white/15' : isDarkFeatured ? 'border-white/10' : 'border-slate-100'}`}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenSubscribe(plan);
                  }}
                  className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    isMiddleViolet
                      ? 'bg-white text-[#302A91] hover:bg-[#F0EEFF] shadow-md'
                      : isDarkFeatured
                        ? 'bg-[#5145D9] hover:bg-[#302A91] text-white shadow-md'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <span>Subscribe — ₹{plan.price.toLocaleString('en-IN')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className={`flex items-center justify-center gap-1.5 text-[11px] ${isMiddleViolet ? 'text-white/75' : isDarkFeatured ? 'text-slate-400' : 'text-slate-500'}`}>
                  <Lock className="w-3 h-3" />
                  <span>UPI / Card / eNACH</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-4">
        <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-blue-600" />
          <span>AutoPay Disclosure, Grandfathering &amp; QR Safety</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 leading-relaxed">
          <div>
            <strong className="text-slate-900 block mb-1">1. Transparent AutoPay &amp; Pre-Debit Alert</strong>
            Every recurring debit obeys RBI e-mandate rules: your bank sends an advance 24-hour pre-debit notification before scheduled charges. Cancel anytime in My Subscription; access remains active until paid-through date.
          </div>
          <div>
            <strong className="text-slate-900 block mb-1">2. Legacy One-Time Protection</strong>
            Existing paid one-time customers retain 100% of their remaining validity untouched until expiry, and may switch to a recurring plan afterwards.
          </div>
          <div>
            <strong className="text-slate-900 block mb-1">3. Printed QR Never Stops Working</strong>
            If a renewal payment fails, a 7-day grace window keeps service active while Cashfree retries. After expiry, QR codes redirect directly to Google Reviews cleanly.
          </div>
        </div>
      </section>

      {/* AutoPay Consent & Mandate Checkout Modal */}
      {confirmingPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleProceedAutopayCheckout}
            className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-black text-slate-900">Authorize AutoPay Subscription</h3>
                <p className="text-xs text-slate-500">Review mandate schedule &amp; confirm customer details</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmingPlan(null);
                  setCheckoutError(null);
                }}
                disabled={checkoutLoading}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkoutError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{checkoutError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Mobile Number (10-digit for UPI/eNACH) *</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-bold text-slate-700 block mb-1">Registered Email (Invoices &amp; Notices) *</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-900"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Plan (Version v{confirmingPlan.currentVersion}):</span>
                <strong className="text-slate-900">{confirmingPlan.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Recurring Amount:</span>
                <strong className="text-slate-900">
                  ₹{confirmingPlan.price.toLocaleString('en-IN')} every {confirmingPlan.intervalCount}{' '}
                  {confirmingPlan.intervalUnit.toLowerCase()}(s)
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">1st Cycle Payment (Today):</span>
                <strong className="text-slate-900">₹{confirmingPlan.price.toLocaleString('en-IN')} INR</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Next Auto-Debit Date:</span>
                <strong className="text-slate-900">{computeNextBillingDateLabel(confirmingPlan)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Pre-Debit Notice:</span>
                <span className="text-slate-800 font-medium">Bank sends mandatory 24h alert</span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span className="leading-relaxed">
                I authorize <strong>Qorbiq AI</strong> &amp; Cashfree AutoPay to charge{' '}
                <strong>₹{confirmingPlan.price.toLocaleString('en-IN')}</strong> today and automatically every{' '}
                <strong>
                  {confirmingPlan.intervalCount} {confirmingPlan.intervalUnit.toLowerCase()}
                </strong>{' '}
                starting <strong>{computeNextBillingDateLabel(confirmingPlan)}</strong>. I can cancel anytime from{' '}
                <strong>My Subscription</strong> (access continues until paid-through date), and agree to the{' '}
                <Link to="/subscription-terms" target="_blank" className="text-blue-700 underline">
                  Subscription Terms ({termsVersion})
                </Link>{' '}
                and{' '}
                <Link to="/refund-policy" target="_blank" className="text-blue-700 underline">
                  Refund Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={checkoutLoading}
              className="w-full py-3.5 px-4 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-700 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {checkoutLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Initializing Cashfree Mandate...</span>
                </>
              ) : (
                <>
                  <span>Authorize AutoPay — ₹{confirmingPlan.price.toLocaleString('en-IN')}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );

  if (isInsideApp) {
    return <div className="max-w-6xl mx-auto py-2">{pricingContent}</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <PublicNavbar activePage="pricing" />
      <main className="flex-1 py-14 px-4 sm:px-6 max-w-6xl mx-auto space-y-12 w-full">{pricingContent}</main>
      <PublicFooter />
    </div>
  );
};
