import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  ExternalLink,
  Globe,
  Languages,
  Loader2,
  Lock,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Store
} from 'lucide-react';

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
    description: 'Billed every 1 month via Cashfree AutoPay.',
    price: 299,
    intervalUnit: 'MONTH',
    intervalCount: 1,
    durationDays: 30,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_SECOND_RECURRING_DEBIT',
    featured: false,
    features: [
      'NFC Review Stand (eligible after 2nd recurring debit)',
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
    description: 'Billed every 6 months via Cashfree AutoPay.',
    price: 1699,
    intervalUnit: 'MONTH',
    intervalCount: 6,
    durationDays: 180,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    featured: false,
    features: [
      'Free NFC Review Stand dispatched after activation',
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
    description: 'Billed every 12 months via Cashfree AutoPay.',
    price: 2999,
    intervalUnit: 'YEAR',
    intervalCount: 1,
    durationDays: 365,
    qrIncluded: true,
    nfcIncluded: true,
    hardwareEligibilityRule: 'AFTER_ACTIVATION',
    featured: true,
    features: [
      'Free NFC Review Stand dispatched after activation',
      'Permanent Dynamic QR Code included',
      'AI Review Assistant (English, Marathi, Hindi)',
      'Sequential GST Tax Invoices & Analytics'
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
  const shouldReduceMotion = useReducedMotion();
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

  const revealMotion = shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 20 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.18 },
        transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const }
      };

  return (
    <>
      {/* ================================================================= */}
      {/* 06. CORE FEATURES — STICKY SPLIT BENTO GRID                       */}
      {/* ================================================================= */}
      <section id="platform" className="bg-[#FFFFFF] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div id="features" className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-start">
          {/* Sticky Left Heading */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Core Infrastructure</span>
            </span>
            <h2 className="text-[clamp(2rem,3.8vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Everything You Need To Build A Stronger Digital Reputation.
            </h2>
            <p className="text-[16px] text-[#697080] leading-[1.65] max-w-md">
              From the first NFC tap to customer feedback and business insights, manage your reputation through one connected platform.
            </p>
            <div className="pt-2">
              <Link
                to="/features"
                className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#5145D9] hover:text-[#302A91] transition-colors"
              >
                <span>Explore all platform capabilities</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Right Staggered Bento Grid (6 Distinct Product Cards) */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* 01. NFC Review Stand */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-6 sm:p-7 flex flex-col justify-between space-y-6"
            >
              <div className="rounded-2xl bg-[#0B0B0F] text-white p-5 flex items-center justify-between border border-white/10">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#A9A2FF]">01 · Counter Tap</span>
                  <div className="text-sm font-semibold">NFC Smart Stand</div>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C4BEFF]">
                  <Radio className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  NFC Review Stand
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Make customer feedback effortless with a simple tap.
                </p>
              </div>
            </motion.div>

            {/* 02. Dynamic QR Management */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#F0EEFF] border border-[#5145D9]/15 p-6 sm:p-7 flex flex-col justify-between space-y-6 sm:mt-6"
            >
              <div className="rounded-2xl bg-white border border-[#E9EAF0] p-4 flex items-center gap-3.5 shadow-xs">
                <div className="w-12 h-12 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center shrink-0">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#111318]">Permanent Shop Route</div>
                  <div className="text-[11px] font-mono text-[#5145D9] truncate">qorbiqai.com/r/shopname</div>
                  <div className="text-[10px] text-[#697080] mt-0.5">3000px PNG · SVG · Print PDF</div>
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Dynamic QR Management
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Create and manage business-specific QR experiences.
                </p>
              </div>
            </motion.div>

            {/* 03. AI Review Assistant */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-6 sm:p-7 flex flex-col justify-between space-y-5 shadow-[0_12px_32px_rgba(17,19,24,0.04)]"
            >
              <div className="rounded-2xl bg-[#F5F7FA] border border-[#E9EAF0] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span className="text-[#5145D9] flex items-center gap-1">
                    <Languages className="w-3.5 h-3.5" />
                    <span>EN · मराठी · हिंदी</span>
                  </span>
                  <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Unique Draft
                  </span>
                </div>
                <p className="text-[12px] text-[#111318] leading-relaxed">
                  "Polite staff guidance and prompt service made our counter experience smooth."
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  AI Review Assistant
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Generate natural, business-relevant review suggestions with AI assistance.
                </p>
              </div>
            </motion.div>

            {/* 04. Google Review Integration */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#EAF1FF] border border-[#5145D9]/10 p-6 sm:p-7 flex flex-col justify-between space-y-6 sm:mt-6"
            >
              <div className="rounded-2xl bg-white border border-[#E9EAF0] p-4 flex items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111318]">
                  <Copy className="w-4 h-4 text-[#5145D9]" />
                  <span>Copy &amp; Open Google</span>
                </div>
                <span className="w-7 h-7 rounded-full bg-[#111318] text-white flex items-center justify-center">
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Google Review Integration
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Connect customers directly to your business review destination.
                </p>
              </div>
            </motion.div>

            {/* 05. Business Analytics */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-6 sm:p-7 flex flex-col justify-between space-y-6"
            >
              <div className="rounded-2xl bg-white border border-[#E9EAF0] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#111318]">
                  <span className="flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-[#5145D9]" />
                    <span>Activity Funnel</span>
                  </span>
                  <span className="text-[10px] text-[#697080]">Insights only</span>
                </div>
                <div className="space-y-1.5">
                  {[
                    { label: 'QR Scans', w: '92%', color: 'bg-[#5145D9]' },
                    { label: 'AI Drafts', w: '74%', color: 'bg-[#7A71E8]' },
                    { label: 'Google Handoffs', w: '64%', color: 'bg-[#B6B0F7]' }
                  ].map((row) => (
                    <div key={row.label} className="space-y-0.5">
                      <div className="flex justify-between text-[10px] text-[#697080]">
                        <span>{row.label}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F5F7FA] overflow-hidden">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: row.w }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Business Analytics
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Understand engagement and track your business activity.
                </p>
              </div>
            </motion.div>

            {/* 06. Multi-Business Management */}
            <motion.div
              {...revealMotion}
              className="qorbiq-card-lift rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-6 sm:p-7 flex flex-col justify-between space-y-6 sm:mt-6 shadow-[0_12px_32px_rgba(17,19,24,0.04)]"
            >
              <div className="space-y-2">
                {[
                  { name: 'Main Flagship Store', code: '/r/flagship' },
                  { name: 'City Center Branch', code: '/r/flagship2' }
                ].map((shop) => (
                  <div
                    key={shop.code}
                    className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] px-3.5 py-2.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-[#5145D9]" />
                      <span className="text-xs font-semibold text-[#111318]">{shop.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#697080]">{shop.code}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Multi-Business Management
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed">
                  Manage multiple business locations from one account.
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 07. PRODUCT EXPERIENCE — WEB AND MOBILE (#EAF1FF)                 */}
      {/* ================================================================= */}
      <section className="bg-[#EAF1FF] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0] overflow-hidden">
        <div className="max-w-7xl mx-auto space-y-14">
          <motion.div {...revealMotion} className="max-w-3xl mx-auto text-center space-y-4">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#302A91]">
              Web &amp; Mobile Experience
            </span>
            <h2 className="text-[clamp(2rem,4vw,3.5rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Your Business Reputation. One Intelligent Workspace.
            </h2>
            <p className="text-[16px] text-[#697080] leading-relaxed max-w-2xl mx-auto">
              Manage QR stands, review topics, AI draft generation, and per-shop billing from desktop while customers complete a fast mobile experience in seconds.
            </p>
          </motion.div>

          {/* Overlapping Desktop Workspace + Floating Mobile Interface */}
          <motion.div {...revealMotion} className="relative max-w-5xl mx-auto pb-8 sm:pb-12">
            {/* Desktop Dashboard UI */}
            <div className="rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_30px_80px_rgba(48,42,145,0.12)] overflow-hidden lg:mr-28">
              <div className="px-6 py-4 bg-[#F5F7FA] border-b border-[#E9EAF0] flex items-center justify-between lg:pr-52">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#5145D9] text-white flex items-center justify-center">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-[#111318]">Qorbiq AI Owner Portal</span>
                </div>
                <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-[#697080]">
                  <span className="text-[#5145D9] font-semibold">AI Reviews</span>
                  <span>QR &amp; NFC</span>
                  <span>Analytics</span>
                  <span>Invoices</span>
                </div>
              </div>

              <div className="p-6 sm:p-8 lg:pr-52 grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="md:col-span-2 rounded-2xl border border-[#E9EAF0] bg-[#FFFFFF] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5145D9]">
                        AI Review Assistant
                      </div>
                      <div className="text-sm font-semibold text-[#111318] mt-0.5">
                        Shop-Isolated Review Memory
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#F0EEFF] text-[#5145D9]">
                      EN · MR · HI
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-medium">
                    <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3">
                      <div className="text-[#697080]">Length</div>
                      <div className="text-[#111318] font-semibold mt-0.5">Short · Med · Long</div>
                    </div>
                    <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3">
                      <div className="text-[#697080]">Topics</div>
                      <div className="text-[#111318] font-semibold mt-0.5">Shop-Specific</div>
                    </div>
                    <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3">
                      <div className="text-[#697080]">Gate</div>
                      <div className="text-[#111318] font-semibold mt-0.5">Atomic DB Lock</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E9EAF0] bg-[#F5F7FA] p-5 space-y-3">
                  <div className="text-xs font-semibold text-[#111318]">QR &amp; NFC Status</div>
                  <div className="rounded-xl bg-white border border-[#E9EAF0] p-3 space-y-1">
                    <div className="text-[10px] text-[#697080]">Stand Route</div>
                    <div className="text-[11px] font-mono text-[#5145D9] truncate">/r/yourshop</div>
                  </div>
                  <div className="text-[11px] text-[#697080] leading-relaxed">
                    Permanent route stays active even if Google review URL changes later.
                  </div>
                </div>
              </div>
            </div>

            {/* Overlapping Mobile Interface */}
            <div className="mt-6 lg:mt-0 lg:absolute lg:-bottom-4 lg:right-0 lg:w-[300px] rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_28px_70px_rgba(17,19,24,0.16)] p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#111318] text-white flex items-center justify-center">
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#111318]">Public Review Page</div>
                    <div className="text-[10px] text-[#697080]">No customer login needed</div>
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-[11px]">
                <div className="text-[#697080] font-medium">Customer selects visit topics &amp; language</div>
                <div className="rounded-xl bg-[#F0EEFF] border border-[#5145D9]/15 p-3 text-[#302A91] leading-relaxed">
                  Clean, effortless mobile review assistance ready in 1 tap.
                </div>
                <div className="w-full py-2.5 rounded-xl bg-[#5145D9] text-white text-center font-semibold">
                  Copy &amp; Post on Google
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 08. HOW IT WORKS — 3-STEP CUSTOMER JOURNEY                        */}
      {/* ================================================================= */}
      <section id="how-it-works" className="bg-[#FFFFFF] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-14">
          <motion.div {...revealMotion} className="max-w-2xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              Simple Customer Journey
            </span>
            <h2 className="text-[clamp(2rem,3.8vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              From Setup To Authentic Google Reviews.
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
            {[
              {
                num: '01',
                title: 'Create Your Business Profile',
                desc: 'Set up your business and configure your Google Review destination.',
                icon: Store
              },
              {
                num: '02',
                title: 'Connect QR & NFC',
                desc: 'Activate your QR and NFC customer interaction experience.',
                icon: QrCode
              },
              {
                num: '03',
                title: 'Grow Through Customer Feedback',
                desc: 'Make it easier for customers to share their genuine experiences.',
                icon: Sparkles
              }
            ].map((step) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.num}
                  {...revealMotion}
                  className="qorbiq-card-lift rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-7 sm:p-8 flex flex-col justify-between space-y-8"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-white border border-[#E9EAF0] text-[#5145D9]">
                      {step.num}
                    </span>
                    <div className="w-10 h-10 rounded-2xl bg-white border border-[#E9EAF0] text-[#111318] flex items-center justify-center">
                      <Icon className="w-4 h-4 text-[#5145D9]" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#111318]">
                      {step.title}
                    </h3>
                    <p className="text-[14px] text-[#697080] leading-relaxed">{step.desc}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 09. DARK PRODUCT SHOWCASE (#0B0B0F)                               */}
      {/* ================================================================= */}
      <section className="relative overflow-hidden bg-[#0B0B0F] text-white py-24 sm:py-32 px-4 sm:px-6 lg:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[340px] rounded-full bg-[radial-gradient(circle,rgba(81,69,217,0.34),transparent_70%)] blur-3xl"
        />

        <div className="relative max-w-6xl mx-auto space-y-12">
          <motion.div {...revealMotion} className="text-center max-w-2xl mx-auto space-y-4">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
              Engineered Infrastructure
            </span>
            <h2 className="text-[clamp(2rem,4vw,3.5rem)] font-medium tracking-[-0.03em] text-white leading-[1.08]">
              Powerful Technology. Simple Experience.
            </h2>
            <p className="text-[16px] text-slate-400 leading-relaxed">
              Every scan routes cleanly at the edge while server-side uniqueness checks and per-shop billing stay isolated and reliable.
            </p>
          </motion.div>

          {/* 3D Architectural Laptop Mockup */}
          <motion.div {...revealMotion} className="max-w-4xl mx-auto">
            <div className="rounded-t-[24px] bg-[#15151D] border border-white/12 p-3 sm:p-4 shadow-[0_32px_90px_rgba(0,0,0,0.65)]">
              <div className="rounded-[16px] bg-[#0F1016] border border-white/10 p-5 sm:p-7 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-[#5145D9] text-white flex items-center justify-center">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-semibold text-white">Qorbiq AI Dashboard</span>
                  </div>
                  <span className="text-[11px] font-mono text-[#A9A2FF]">Edge Modular Architecture</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      title: 'Uniqueness Gate',
                      val: 'Server Atomic Lock',
                      desc: 'Global & per-shop duplicate filtering before any draft returns.'
                    },
                    {
                      title: 'Fault-Isolated /r/ Flow',
                      val: 'Direct Google Link',
                      desc: 'QR scans keep routing to Google even if AI or billing pauses.'
                    },
                    {
                      title: 'Server Billing Ledger',
                      val: 'GST Tax Invoices',
                      desc: 'Cashfree AutoPay webhooks verified with HMAC-SHA256.'
                    }
                  ].map((pane) => (
                    <div
                      key={pane.title}
                      className="rounded-2xl bg-[#15151D] border border-white/10 p-4 space-y-1.5"
                    >
                      <div className="text-[11px] text-slate-400">{pane.title}</div>
                      <div className="text-sm font-semibold text-white">{pane.val}</div>
                      <p className="text-xs text-slate-400 leading-relaxed pt-1">{pane.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {/* Laptop Plinth / Base Reflection */}
            <div className="h-3.5 sm:h-4 mx-auto w-[96%] rounded-b-2xl bg-gradient-to-b from-[#282936] to-[#15151D] border-x border-b border-white/10 shadow-[0_18px_40px_rgba(81,69,217,0.22)]" />
          </motion.div>

          <div className="text-center">
            <Link
              to="/features"
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white text-[#111318] hover:bg-[#F0EEFF] font-semibold text-[14px] transition-colors"
            >
              <span>Explore The Platform</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 10. TRUST AND SECURITY BENTO                                      */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <motion.div {...revealMotion} className="max-w-2xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              Platform Security &amp; Reliability
            </span>
            <h2 className="text-[clamp(2rem,3.8vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Built With Business Trust At Its Core.
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Dark Security Card */}
            <motion.div
              {...revealMotion}
              className="md:col-span-5 rounded-[24px] bg-[#15151D] text-white p-7 sm:p-8 flex flex-col justify-between space-y-6"
            >
              <div className="w-10 h-10 rounded-2xl bg-white/10 text-[#A9A2FF] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-[22px] font-semibold tracking-[-0.02em]">Secure Account Access</h3>
                <p className="text-[14px] text-slate-300 leading-relaxed">
                  Authenticated through Firebase Authentication with server-side JWT verification and role-based access enforcement on every API call.
                </p>
              </div>
            </motion.div>

            {/* Lavender Isolation Card */}
            <motion.div
              {...revealMotion}
              className="md:col-span-7 rounded-[24px] bg-[#F0EEFF] border border-[#5145D9]/15 p-7 sm:p-8 flex flex-col justify-between space-y-6"
            >
              <div className="w-10 h-10 rounded-2xl bg-white text-[#5145D9] flex items-center justify-center shadow-2xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Business-Specific Data Isolation
                </h3>
                <p className="text-[14px] text-[#697080] leading-relaxed max-w-xl">
                  Each shop maintains separate ownership checks, QR routing, analytics counters, billing records, and isolated AI review memory in Firestore.
                </p>
              </div>
            </motion.div>

            {/* White Payment Card */}
            <motion.div
              {...revealMotion}
              className="md:col-span-4 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-7 space-y-4"
            >
              <CreditCard className="w-6 h-6 text-[#5145D9]" />
              <h3 className="text-[19px] font-semibold text-[#111318]">Payment Verification</h3>
              <p className="text-[14px] text-[#697080] leading-relaxed">
                Access activates only after signed Cashfree webhook and server-to-server payment confirmation — never from redirect URLs alone.
              </p>
            </motion.div>

            {/* Ice-Blue QR/NFC Card */}
            <motion.div
              {...revealMotion}
              className="md:col-span-4 rounded-[24px] bg-[#EAF1FF] border border-[#5145D9]/10 p-7 space-y-4"
            >
              <QrCode className="w-6 h-6 text-[#302A91]" />
              <h3 className="text-[19px] font-semibold text-[#111318]">Reliable QR &amp; NFC Management</h3>
              <p className="text-[14px] text-[#697080] leading-relaxed">
                Permanent stand routes stay active with zero reprinting required, keeping your direct Google Review link reachable at all times.
              </p>
            </motion.div>

            {/* White Subscription Card */}
            <motion.div
              {...revealMotion}
              className="md:col-span-4 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-7 space-y-4"
            >
              <Check className="w-6 h-6 text-[#5145D9]" />
              <h3 className="text-[19px] font-semibold text-[#111318]">Subscription Management</h3>
              <p className="text-[14px] text-[#697080] leading-relaxed">
                Manage AutoPay mandates, download sequential GST invoices, or cancel anytime while keeping access until your paid-through date.
              </p>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 11. BUSINESS VALUE — INDUSTRIES                                   */}
      {/* ================================================================= */}
      <section className="bg-[#F5F7FA] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <motion.div {...revealMotion} className="max-w-2xl space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              Built For Physical Counters
            </span>
            <h2 className="text-[clamp(2rem,3.8vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Designed For Businesses That Grow Through Trust.
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                name: 'Restaurants & Cafes',
                placement: 'Table tents & billing desk QR/NFC',
                note: 'Guests share dish, ambience, and service notes right after dining.'
              },
              {
                name: 'Retail Stores',
                placement: 'Checkout counter acrylic stand',
                note: 'Shoppers share genuine feedback on product selection and billing speed.'
              },
              {
                name: 'Jewellery Stores',
                placement: 'Private consultation desk stand',
                note: 'Clients highlight craftsmanship, purity clarity, and showroom service.'
              },
              {
                name: 'Salons & Spas',
                placement: 'Reception & styling mirror card',
                note: 'Visitors write natural feedback on hygiene and stylist care in seconds.'
              },
              {
                name: 'Hotels & Hospitality',
                placement: 'Front-desk check-out & keycard tap',
                note: 'Guests share room comfort and hospitality remarks directly on Google.'
              },
              {
                name: 'Local Services & Clinics',
                placement: 'Appointment reception counter',
                note: 'Patients and clients share consultation clarity in EN, मराठी, or हिंदी.'
              }
            ].map((ind) => (
              <motion.div
                key={ind.name}
                {...revealMotion}
                className="qorbiq-card-lift rounded-[22px] bg-[#FFFFFF] border border-[#E9EAF0] p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F0EEFF] text-[#5145D9]">
                    {ind.placement}
                  </span>
                  <Radio className="w-4 h-4 text-[#697080]" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-[19px] font-semibold text-[#111318]">{ind.name}</h3>
                  <p className="text-[14px] text-[#697080] leading-relaxed">{ind.note}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 12. LIVE BACKEND-DRIVEN PRICING SECTION                           */}
      {/* ================================================================= */}
      <section id="pricing" className="bg-[#FFFFFF] py-24 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <motion.div {...revealMotion} className="text-center max-w-2xl mx-auto space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              Transparent AutoPay Plans
            </span>
            <h2 className="text-[clamp(2rem,4vw,3.5rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Choose How You Grow.
            </h2>
            <p className="text-[16px] text-[#697080] leading-relaxed">
              Recurring Cashfree AutoPay plans with permanent QR &amp; NFC stand entitlement and sequential GST invoices. Cancel anytime from My Subscription.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => {
              const unitLabel =
                plan.intervalUnit === 'YEAR'
                  ? 'year'
                  : plan.intervalCount === 1
                  ? 'month'
                  : `${plan.intervalCount} months`;
              const hardwareLine =
                plan.hardwareEligibilityRule === 'AFTER_SECOND_RECURRING_DEBIT'
                  ? 'NFC Stand eligible after 2nd recurring debit'
                  : 'NFC Stand included after activation';
              return (
                <motion.div
                  key={plan.id}
                  {...revealMotion}
                  className={`qorbiq-card-lift rounded-[24px] p-7 sm:p-8 flex flex-col justify-between space-y-7 border ${
                    plan.featured
                      ? 'bg-[#0B0B0F] text-white border-[#5145D9] shadow-[0_28px_70px_rgba(81,69,217,0.22)]'
                      : 'bg-[#FFFFFF] text-[#111318] border-[#E9EAF0] shadow-[0_12px_32px_rgba(17,19,24,0.04)]'
                  }`}
                >
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full ${
                          plan.featured
                            ? 'bg-[#5145D9] text-white'
                            : 'bg-[#F0EEFF] text-[#5145D9]'
                        }`}
                      >
                        {plan.intervalUnit === 'YEAR'
                          ? 'Annual'
                          : plan.intervalCount === 6
                          ? 'Six Months'
                          : 'Monthly'}
                      </span>
                      <span className={`text-[11px] font-medium ${plan.featured ? 'text-slate-400' : 'text-[#697080]'}`}>
                        AutoPay
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[22px] font-semibold tracking-[-0.02em]">{plan.name}</h3>
                      <p className={`text-[13px] mt-1 ${plan.featured ? 'text-slate-300' : 'text-[#697080]'}`}>
                        {hardwareLine}
                      </p>
                    </div>

                    <div className={`py-4 border-y ${plan.featured ? 'border-white/10' : 'border-[#E9EAF0]'}`}>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl font-semibold tracking-tight">
                          ₹{Number(plan.price).toLocaleString('en-IN')}
                        </span>
                        <span className={`text-sm font-medium ${plan.featured ? 'text-slate-400' : 'text-[#697080]'}`}>
                          / {unitLabel}
                        </span>
                      </div>
                      <div className={`text-[11px] mt-1.5 ${plan.featured ? 'text-slate-400' : 'text-[#697080]'}`}>
                        Recurring every {plan.intervalCount} {plan.intervalUnit.toLowerCase()}(s) · Bank sends 24h pre-debit notice
                      </div>
                    </div>

                    <div className="space-y-2.5 text-[13px]">
                      {(plan.features && plan.features.length > 0
                        ? plan.features
                        : [
                            'NFC Stand included free',
                            'Permanent Dynamic QR Code included',
                            'AI review assistance (EN, MR, HI)',
                            'Business dashboard & analytics'
                          ]
                      ).map((feat) => (
                        <div key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              plan.featured ? 'text-[#A9A2FF]' : 'text-[#5145D9]'
                            }`}
                          />
                          <span className={plan.featured ? 'text-slate-200' : 'text-[#111318]'}>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Link
                    to={`/pricing?planId=${encodeURIComponent(plan.id)}`}
                    className={`w-full py-3.5 px-6 rounded-full font-semibold text-[14px] text-center transition-all flex items-center justify-center gap-2 ${
                      plan.featured
                        ? 'bg-[#5145D9] hover:bg-[#302A91] text-white'
                        : 'bg-[#111318] hover:bg-[#5145D9] text-white'
                    }`}
                  >
                    <span>Subscribe — ₹{Number(plan.price).toLocaleString('en-IN')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 13. HONEST EDITORIAL PRINCIPLES (ZERO FAKE SOCIAL PROOF)          */}
      {/* ================================================================= */}
      <section className="bg-[#F5F7FA] py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: 'Customer-Authored Reviews',
                desc: 'Drafts are composed strictly from the customer’s real words and posted by the customer directly on Google.'
              },
              {
                title: 'Zero Fake Ratings or Claims',
                desc: 'No star gating, no incentive tricks, and no exaggerated claims — designed for long-term Google Business compliance.'
              },
              {
                title: 'Every Draft Reserved Once',
                desc: 'Our server-side Uniqueness Gate guarantees distinct phrasing across customers of your shop.'
              }
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-[20px] bg-white border border-[#E9EAF0] p-6 space-y-2"
              >
                <div className="text-[15px] font-semibold text-[#111318]">{item.title}</div>
                <p className="text-[13px] text-[#697080] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 14. FINAL ROYAL INDIGO CTA + FAQ & CONTACT                        */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-20 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-20">
          {/* High-Conversion Royal Indigo CTA */}
          <motion.div
            {...revealMotion}
            className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#302A91] via-[#4539C8] to-[#5145D9] text-white p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center shadow-[0_32px_80px_rgba(48,42,145,0.28)]"
          >
            <div className="lg:col-span-7 space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#D7D3FF]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Start Today</span>
              </span>
              <h2 className="text-[clamp(2rem,4vw,3.35rem)] font-medium tracking-[-0.03em] leading-[1.08]">
                Your Next Customer Could Be Your Next 5-Star Review.
              </h2>
              <p className="text-[16px] text-[#E6E3FF] max-w-xl leading-relaxed">
                Give your customers a simpler way to connect, share feedback and engage with your business.
              </p>
              <div className="flex flex-col sm:flex-row items-center gap-3.5 pt-1">
                <Link
                  to="/signup"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-white text-[#111318] hover:bg-[#F0EEFF] font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Start With Qorbiq AI</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/pricing"
                  className="w-full sm:w-auto px-7 py-3.5 rounded-full border border-white/25 hover:bg-white/10 text-white font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Explore Pricing</span>
                </Link>
              </div>
            </div>

            {/* Floating Product Card inside Final CTA */}
            <div className="lg:col-span-5">
              <div className="rounded-[22px] bg-white/10 backdrop-blur-xl border border-white/20 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Live Counter Experience</span>
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/15">
                    /r/yourshop
                  </span>
                </div>
                <div className="rounded-xl bg-white text-[#111318] p-4 space-y-2 shadow-lg">
                  <div className="text-[11px] font-semibold text-[#5145D9]">Ready To Copy &amp; Post</div>
                  <p className="text-xs text-[#111318] leading-relaxed">
                    "Friendly counter staff and well-maintained showroom. Smooth billing from start to finish."
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-[#E6E3FF]">
                  <span>QR + NFC Included</span>
                  <span>Direct Google Handoff</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Compact FAQ & Inquiry Grid */}
          <div id="contact" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* FAQ Column */}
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

            {/* Contact Form Column */}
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
    </>
  );
};
