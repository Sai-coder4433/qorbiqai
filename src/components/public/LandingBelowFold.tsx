import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  Loader2,
  Lock,
  QrCode,
  Radio,
  ShieldCheck,
  PenLine
} from 'lucide-react';
import { GrowthSignalsSection } from './GrowthSignalsSection.tsx';
import { PainPointsAndSolutionSection } from './PainPointsAndSolutionSection.tsx';
import { ProductShowcaseSection } from './ProductShowcaseSection.tsx';
import { registerScrollReveal } from './landingMotion.ts';

gsap.registerPlugin(ScrollTrigger);

interface LiveRecurringPlan {
  id: string;
  code: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  intervalUnit: 'MONTH' | 'YEAR';
  intervalCount: number;
  durationDays: number;
  qrIncluded: boolean;
  nfcIncluded: boolean;
  hardwareEligibilityRule: string;
  featured: boolean;
  features: string[];
}

const DEFAULT_FALLBACK_PLANS: LiveRecurringPlan[] = [
  {
    id: 'plan_monthly',
    code: 'MONTHLY',
    name: 'Qorbiq AI – Monthly AutoPay',
    tagline: 'Flexible monthly billing with full QR & AI platform access.',
    description: 'Billed every 1 month.',
    price: 299,
    intervalUnit: 'MONTH',
    intervalCount: 1,
    durationDays: 30,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_SECOND_RECURRING_DEBIT',
    featured: false,
    features: [
      'NFC Review Stand included (eligible after 2nd debit)',
      'Permanent Dynamic QR Code included',
      'AI Review Assistant (English, Marathi, Hindi)',
      'Business Dashboard & Funnel Analytics'
    ]
  },
  {
    id: 'plan_six_months',
    code: 'SIX_MONTHS',
    name: 'Qorbiq AI – 6 Months AutoPay',
    tagline: 'Half-yearly billing with immediate NFC Stand dispatch.',
    description: 'Billed every 6 months.',
    price: 1699,
    intervalUnit: 'MONTH',
    intervalCount: 6,
    durationDays: 180,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    featured: false,
    features: [
      'NFC Review Stand included after activation',
      'Permanent Dynamic QR Code included',
      'AI Review Assistant (English, Marathi, Hindi)',
      'Business Dashboard & Funnel Analytics'
    ]
  },
  {
    id: 'plan_annual',
    code: 'ANNUAL',
    name: 'Qorbiq AI – Annual AutoPay',
    tagline: 'Full-year coverage with priority stand dispatch.',
    description: 'Billed every 12 months.',
    price: 2999,
    intervalUnit: 'YEAR',
    intervalCount: 1,
    durationDays: 365,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    featured: true,
    features: [
      'NFC Review Stand included after activation',
      'Permanent Dynamic QR Code included',
      'AI Review Assistant (English, Marathi, Hindi)',
      'Instant Digital Payment Invoice'
    ]
  }
];

const FAQ_ITEMS = [
  {
    q: 'Do customers post reviews themselves on Google?',
    a: 'Yes. Customers tap your NFC stand or scan your QR code, optionally share what they liked in their own words, copy a clean draft, and submit it directly on Google Business Profile.'
  },
  {
    q: 'How does Qorbiq AI prevent duplicate AI drafts?',
    a: 'Every draft passes our server-side Uniqueness Gate and atomic database reservation before it is displayed, ensuring two customers never receive the same wording.'
  },
  {
    q: 'Do I ever need to reprint my QR or NFC counter stand?',
    a: 'No. Each shop receives a permanent route (qorbiqai.com/r/yourshop). You can update your Google Review link inside your dashboard anytime without replacing physical stands.'
  },
  {
    q: 'How does AutoPay billing and cancellation work?',
    a: 'Payments are processed via Cashfree AutoPay with a mandatory 24-hour pre-debit notice from your bank. You can cancel anytime inside My Subscription and retain full access until your paid-through date.'
  }
];

export const LandingBelowFold: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [plans, setPlans] = useState<LiveRecurringPlan[]>(DEFAULT_FALLBACK_PLANS);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [inquiryName, setInquiryName] = useState('');
  const [inquiryBusiness, setInquiryBusiness] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState('');
  const [inquiryEmail, setInquiryEmail] = useState('');
  const [inquiryCategory, setInquiryCategory] = useState('Restaurants & Cafes');
  const [inquiryCity, setInquiryCity] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [inquiryError, setInquiryError] = useState('');

  useEffect(() => {
    fetch('/api/recurring-plans', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { plans?: LiveRecurringPlan[] } | null) => {
        if (Array.isArray(data?.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryName.trim() || !inquiryBusiness.trim() || !inquiryPhone.trim() || !inquiryEmail.trim()) {
      setInquiryError('Please fill in your name, business name, phone number, and email.');
      return;
    }

    setInquiryLoading(true);
    setInquiryError('');
    try {
      const res = await fetch('/api/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inquiryName.trim(),
          businessName: inquiryBusiness.trim(),
          phone: inquiryPhone.trim(),
          email: inquiryEmail.trim(),
          category: inquiryCategory,
          city: inquiryCity.trim() || 'India',
          message: inquiryMessage.trim() || undefined
        })
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
        throw new Error(errData.message || errData.error || 'Failed to submit inquiry.');
      }
      setInquirySubmitted(true);
    } catch (err: unknown) {
      setInquiryError(err instanceof Error ? err.message : 'Failed to submit inquiry. Please try again.');
    } finally {
      setInquiryLoading(false);
    }
  };

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      registerScrollReveal('.qorbiq-reveal', root, { y: 18 });
      ScrollTrigger.refresh();
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef}>
      {/* ================================================================= */}
      {/* PART 3 (SECTION 02): BUSINESS GROWTH & KEYWORD RELEVANCE          */}
      {/* ================================================================= */}
      <GrowthSignalsSection />

      {/* ================================================================= */}
      {/* PART 4 & PART 5: PAIN POINTS BENTO + 4 CONNECTED SOLUTION MODULES */}
      {/* ================================================================= */}
      <PainPointsAndSolutionSection />

      {/* ================================================================= */}
      {/* PART 6 & PART 7: 4-STEP TIMELINE + INTERACTIVE PRODUCT SHOWCASE   */}
      {/* ================================================================= */}
      <ProductShowcaseSection />

      {/* ================================================================= */}
      {/* TRUST, SECURITY ARCHITECTURE & BUSINESS CATEGORIES                */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-20 sm:py-24 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="qorbiq-reveal max-w-2xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              Platform Security &amp; Reliability
            </span>
            <h2 className="text-[clamp(2rem,3.8vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Built With Business Trust At Its Core.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="qorbiq-reveal md:col-span-5 rounded-[24px] bg-[#0B0B0F] text-white p-7 sm:p-8 flex flex-col justify-between space-y-6 border border-white/10">
              <div className="w-10 h-10 rounded-2xl bg-white/10 text-[#A9A2FF] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-[21px] font-semibold tracking-[-0.02em]">Secure Account Access</h3>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Authenticated through Firebase Authentication with server-side JWT verification and role-based enforcement on every API route.
                </p>
              </div>
            </div>

            <div className="qorbiq-reveal md:col-span-7 rounded-[24px] bg-[#F0EEFF] border border-[#5145D9]/15 p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="w-10 h-10 rounded-2xl bg-white text-[#5145D9] flex items-center justify-center shadow-2xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-[21px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Business-Specific Data Isolation
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed max-w-xl">
                  Each shop maintains separate ownership verification, QR routing, analytics counters, billing records, and isolated AI review memory.
                </p>
              </div>
            </div>

            <div className="qorbiq-reveal md:col-span-4 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-7 space-y-3.5">
              <CreditCard className="w-6 h-6 text-[#5145D9]" />
              <h3 className="text-[18px] font-semibold text-[#111318]">Server Payment Verification</h3>
              <p className="text-[13px] text-[#697080] leading-relaxed">
                Access activates only after signed Cashfree webhook and server-to-server verification — never from redirect URLs alone.
              </p>
            </div>

            <div className="qorbiq-reveal md:col-span-4 rounded-[24px] bg-[#EAF1FF] border border-[#5145D9]/10 p-7 space-y-3.5">
              <QrCode className="w-6 h-6 text-[#302A91]" />
              <h3 className="text-[18px] font-semibold text-[#111318]">Fault-Isolated /r/ Redirects</h3>
              <p className="text-[13px] text-[#697080] leading-relaxed">
                Printed QR and NFC stands keep routing directly to your Google destination even if analytics or billing maintenance occurs.
              </p>
            </div>

            <div className="qorbiq-reveal md:col-span-4 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-7 space-y-3.5">
              <Radio className="w-6 h-6 text-[#5145D9]" />
              <h3 className="text-[18px] font-semibold text-[#111318]">Built For Counter Businesses</h3>
              <p className="text-[13px] text-[#697080] leading-relaxed">
                Tailored for cafes, restaurants, jewellery stores, salons, clinics, hotels, and retail desks across India.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* PART 8: LIVE BACKEND-DRIVEN PRICING SECTION                       */}
      {/* ================================================================= */}
      <section id="pricing" className="bg-[#F5F7FA] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="qorbiq-reveal text-center max-w-2xl mx-auto space-y-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
              Transparent Plans
            </span>
            <h2 className="text-[clamp(1.9rem,4vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Choose a Plan. Start Building Trust.
            </h2>
            <p className="text-[15px] sm:text-[16px] text-[#697080] leading-relaxed">
              NFC Stand + QR Code included free with every plan, with instant digital invoices and cancel-anytime flexibility.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan, idx) => {
              const isYearly = plan.intervalUnit === 'YEAR' || plan.intervalCount >= 12 || plan.code === 'ANNUAL';
              const isMiddleViolet = idx === 1 || plan.intervalCount === 6 || plan.code === 'SIX_MONTHS';
              const isDarkFeatured = Boolean(plan.featured) && !isMiddleViolet;
              const unitLabel = isYearly ? 'year' : plan.intervalCount === 6 ? '6 m' : 'month';
              const badgeLabel = isYearly ? 'Yearly' : plan.intervalCount === 6 ? '6 Months' : 'Monthly';
              const hardwareLine =
                plan.hardwareEligibilityRule === 'AFTER_SECOND_RECURRING_DEBIT'
                  ? 'NFC + QR Stand available separately for ₹399'
                  : 'Includes QR Code + NFC Stand shipped after activation';
              const cleanedFeatures = (
                plan.features && plan.features.length > 0
                  ? plan.features
                  : [
                      'NFC Stand included',
                      'Permanent Dynamic QR Code included',
                      'AI review assistance (EN, MR, HI)',
                      'Business dashboard & analytics'
                    ]
              ).map((f) => {
                if (/sequential gst/i.test(f)) return 'Instant Digital Payment Invoice';
                if (/2nd.*debit/i.test(f)) return 'NFC + QR Stand available separately at ₹399';
                return f;
              });

              return (
                <div
                  key={plan.id}
                  className={`group relative overflow-hidden qorbiq-reveal qorbiq-card-lift rounded-[24px] p-7 sm:p-8 flex flex-col justify-between space-y-7 border ${
                    isMiddleViolet
                      ? 'bg-gradient-to-br from-[#5145D9] to-[#302A91] text-white border-[#5145D9] shadow-[0_28px_70px_rgba(81,69,217,0.30)]'
                      : isDarkFeatured
                        ? 'bg-[#0B0B0F] text-white border-[#5145D9] shadow-[0_28px_70px_rgba(81,69,217,0.22)]'
                        : 'bg-[#FFFFFF] text-[#111318] border-[#E9EAF0] shadow-[0_12px_32px_rgba(17,19,24,0.04)]'
                  }`}
                >
                  {isMiddleViolet && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -inset-x-10 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent translate-x-[260%] group-hover:-translate-x-[260%] transition-transform duration-700 ease-out"
                    />
                  )}
                  {isDarkFeatured && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -inset-x-10 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-slate-300/25 to-transparent translate-x-[260%] group-hover:-translate-x-[260%] transition-transform duration-700 ease-out"
                    />
                  )}
                  <div className="relative z-10 space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full ${
                          isMiddleViolet
                            ? 'bg-white/15 text-white border border-white/20'
                            : isDarkFeatured
                              ? 'bg-[#5145D9] text-white'
                              : 'bg-[#F0EEFF] text-[#5145D9]'
                        }`}
                      >
                        {badgeLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[22px] font-semibold tracking-[-0.02em]">{plan.name}</h3>
                      <p className={`text-[13px] mt-1 ${isMiddleViolet || isDarkFeatured ? 'text-white/80' : 'text-[#697080]'}`}>
                        {hardwareLine}
                      </p>
                    </div>

                    <div className={`py-4 border-y ${isMiddleViolet || isDarkFeatured ? 'border-white/15' : 'border-[#E9EAF0]'}`}>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-semibold tracking-tight">
                          ₹{Number(plan.price).toLocaleString('en-IN')}
                        </span>
                        <span className={`text-sm font-medium ${isMiddleViolet || isDarkFeatured ? 'text-white/80' : 'text-[#697080]'}`}>
                          / {unitLabel}
                        </span>
                      </div>
                      <div className={`text-[11px] mt-1.5 ${isMiddleViolet || isDarkFeatured ? 'text-white/75' : 'text-[#697080]'}`}>
                        {isYearly ? 'Billed every year' : `Billed every ${plan.intervalCount} ${plan.intervalUnit.toLowerCase()}(s)`} · Cancel anytime
                      </div>
                    </div>

                    <div className="space-y-2.5 text-[13px]">
                      {cleanedFeatures.map((feat) => (
                        <div key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isMiddleViolet ? 'text-white' : isDarkFeatured ? 'text-[#A9A2FF]' : 'text-[#5145D9]'
                            }`}
                          />
                          <span className={isMiddleViolet || isDarkFeatured ? 'text-white/95' : 'text-[#111318]'}>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Link
                    to={`/pricing?planId=${encodeURIComponent(plan.id)}`}
                    className={`relative z-10 w-full py-3.5 px-6 rounded-full font-semibold text-[14px] text-center transition-colors flex items-center justify-center gap-2 ${
                      isMiddleViolet
                        ? 'bg-white text-[#302A91] hover:bg-[#F0EEFF]'
                        : isDarkFeatured
                          ? 'bg-[#5145D9] hover:bg-[#302A91] text-white'
                          : 'bg-[#111318] hover:bg-[#5145D9] text-white'
                    }`}
                  >
                    <span>Subscribe — ₹{Number(plan.price).toLocaleString('en-IN')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="text-center text-xs text-[#697080]">
            Need full billing terms? Review our{' '}
            <Link to="/subscription-terms" className="text-[#5145D9] font-semibold hover:underline">
              Subscription Terms
            </Link>{' '}
            and{' '}
            <Link to="/refund-policy" className="text-[#5145D9] font-semibold hover:underline">
              Cancellation &amp; Refund Policy
            </Link>
            .
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* HONEST EDITORIAL PRINCIPLES (ZERO FAKE SOCIAL PROOF)              */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-16 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: 'Customer-Authored Reviews',
              desc: 'Drafts are composed strictly from the customer’s real words and posted by the customer directly on Google.'
            },
            {
              title: 'Zero Fake Ratings or Claims',
              desc: 'No star gating, no incentive tricks, and no exaggerated claims — built for long-term Google Business compliance.'
            },
            {
              title: 'Every Draft Reserved Once',
              desc: 'Our server-side Uniqueness Gate guarantees distinct phrasing across customers of your shop.'
            }
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[20px] bg-[#F5F7FA] border border-[#E9EAF0] p-6 space-y-2"
            >
              <div className="text-[15px] font-semibold text-[#111318]">{item.title}</div>
              <p className="text-[13px] text-[#697080] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* PART 9: HIGH-CONTRAST FINAL CTA + FAQ & CONTACT                   */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-20 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-20">
          <div className="qorbiq-reveal relative overflow-hidden rounded-[28px] bg-[#0B0B0F] text-white p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-[0_32px_80px_rgba(11,11,15,0.28)] border border-white/10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[radial-gradient(circle,rgba(81,69,217,0.45),transparent_70%)] blur-3xl"
            />
            <div className="relative lg:col-span-7 space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                <PenLine className="w-3.5 h-3.5" />
                <span>Ready To Launch</span>
              </span>
              <h2 className="text-[clamp(2rem,4vw,3.35rem)] font-medium tracking-[-0.03em] leading-[1.08]">
                Make Every Customer Experience Count.
              </h2>
              <p className="text-[16px] text-slate-300 max-w-xl leading-relaxed">
                Give your customers a simpler way to share genuine feedback and give your business a stronger foundation for customer trust.
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-3.5 pt-1">
                <Link
                  to="/signup"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors shadow-[0_14px_30px_rgba(81,69,217,0.35)]"
                >
                  <span>Start Growing with Qorbiq AI</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/pricing"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full border border-white/20 hover:bg-white/10 text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors"
                >
                  <span>View Plans</span>
                </Link>
              </div>
            </div>

            <div className="relative lg:col-span-5">
              <div className="rounded-[22px] bg-[#15151D] border border-white/12 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Live Counter Flow</span>
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/10 text-[#A9A2FF]">
                    /r/yourshop
                  </span>
                </div>
                <div className="rounded-xl bg-white text-[#111318] p-4 space-y-2 shadow-lg">
                  <div className="text-[11px] font-semibold text-[#5145D9]">Customer-Verified Draft</div>
                  <p className="text-xs text-[#111318] leading-relaxed">
                    &ldquo;Friendly counter staff and well-maintained showroom. Smooth billing from start to finish.&rdquo;
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>QR + NFC Stand Ready</span>
                  <span>Direct Google Handoff</span>
                </div>
              </div>
            </div>
          </div>

          {/* FAQ & Contact Grid */}
          <div id="contact" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div id="faq" className="lg:col-span-6 space-y-5">
              <div className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
                  Questions &amp; Answers
                </span>
                <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111318]">
                  Frequently Asked Questions
                </h3>
              </div>

              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.q}
                      className="rounded-2xl border border-[#E9EAF0] bg-[#FFFFFF] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <span className="text-[14px] font-semibold text-[#111318]">{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#697080] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180 text-[#5145D9]' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 text-[13px] text-[#697080] leading-relaxed border-t border-[#E9EAF0] pt-3">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-6 sm:p-8 space-y-5">
              <div className="space-y-1">
                <h3 className="text-xl font-semibold text-[#111318]">Talk With Our Team</h3>
                <p className="text-[13px] text-[#697080]">
                  Have multi-location shops or NFC counter questions? Send a quick inquiry.
                </p>
              </div>

              {inquirySubmitted ? (
                <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                  <Check className="w-6 h-6 text-emerald-600 mx-auto" />
                  <div className="text-sm font-semibold text-emerald-950">Inquiry Received</div>
                  <p className="text-xs text-emerald-800">
                    Thank you. Our team will contact you shortly.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleInquirySubmit} className="space-y-3.5 text-xs">
                  {inquiryError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{inquiryError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Your Full Name *"
                      value={inquiryName}
                      onChange={(e) => setInquiryName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Business / Shop Name *"
                      value={inquiryBusiness}
                      onChange={(e) => setInquiryBusiness(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Mobile Number *"
                      value={inquiryPhone}
                      onChange={(e) => setInquiryPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address *"
                      value={inquiryEmail}
                      onChange={(e) => setInquiryEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    />
                    <input
                      type="text"
                      placeholder="City"
                      value={inquiryCity}
                      onChange={(e) => setInquiryCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    />
                    <select
                      value={inquiryCategory}
                      onChange={(e) => setInquiryCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                    >
                      <option>Restaurants &amp; Cafes</option>
                      <option>Retail Stores</option>
                      <option>Jewellery Stores</option>
                      <option>Salons &amp; Spas</option>
                      <option>Hotels</option>
                      <option>Local Businesses</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Optional notes or number of locations..."
                    value={inquiryMessage}
                    onChange={(e) => setInquiryMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9EAF0] text-[#111318] focus:border-[#5145D9] outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={inquiryLoading}
                    className="w-full py-3 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {inquiryLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting Inquiry...</span>
                      </>
                    ) : (
                      <>
                        <span>Submit Inquiry</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
