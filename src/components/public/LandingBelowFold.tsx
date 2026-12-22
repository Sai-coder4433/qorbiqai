import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  ArrowRight,
  ShieldCheck,
  Lock,
  Sparkles,
  BarChart3,
  ExternalLink,
  Check,
  MessageSquareQuote,
  Copy,
  Languages,
  AlertCircle,
  Loader2
} from 'lucide-react';

export const LandingBelowFold: React.FC = () => {
  const [monthlyPrice, setMonthlyPrice] = useState(299);
  const [sixMonthPrice, setSixMonthPrice] = useState(1699);
  const [annualPrice, setAnnualPrice] = useState(2999);
  const [inquiryName, setInquiryName] = useState('');
  const [inquiryBusiness, setInquiryBusiness] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState('');
  const [inquiryEmail, setInquiryEmail] = useState('');
  const [inquiryCategory, setInquiryCategory] = useState('Restaurant');
  const [inquiryCity, setInquiryCity] = useState('');
  const [inquiryGoogleUrl, setInquiryGoogleUrl] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [inquirySubmitted, setInquirySubmitted] = useState(false);
  const [inquiryError, setInquiryError] = useState('');

  useEffect(() => {
    fetch('/api/recurring-plans', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: any) => {
        if (Array.isArray(data?.plans)) {
          for (const p of data.plans) {
            if (p?.code === 'MONTHLY' && typeof p.price === 'number') setMonthlyPrice(p.price);
            if (p?.code === 'SIX_MONTHS' && typeof p.price === 'number') setSixMonthPrice(p.price);
            if (p?.code === 'ANNUAL' && typeof p.price === 'number') setAnnualPrice(p.price);
          }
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
          city: inquiryCity.trim() || 'Local',
          googleBusinessUrl: inquiryGoogleUrl.trim() || undefined,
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

  return (
    <>
      {/* 1. How It Works in 3 Steps */}
      <section id="how-it-works" className="py-16 bg-white border-y border-slate-200 px-6">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">3-Step Flow</span>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">How Qorbiq AI Works</h2>
            <p className="text-sm text-slate-600">
              From scanning your counter stand to copying a unique draft and posting independently on Google.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Scan Permanent QR or Tap NFC',
                desc: 'Customer scans your table stand without downloading any app. Links never expire or need reprinting.'
              },
              {
                step: '02',
                title: 'Write Real Experience in Any Language',
                desc: 'Customer writes a short note in English, Marathi, or Hindi. Server Uniqueness Gate reserves a distinct draft.'
              },
              {
                step: '03',
                title: 'Auto-Copy & Open Google Review',
                desc: 'Customer edits if they wish, taps Copy & Open Google Review, and publishes their review directly on Google.'
              }
            ].map((item) => (
              <div
                key={item.step}
                className="qorbiq-card-lift p-6 sm:p-7 rounded-3xl bg-gradient-to-b from-slate-50 to-white border border-slate-200/90 shadow-xs space-y-3.5"
              >
                <div className="inline-flex items-center gap-2">
                  <span className="w-10 h-10 rounded-2xl bg-slate-950 text-white font-black text-sm flex items-center justify-center shadow-xs">
                    {item.step}
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Step</span>
                </div>
                <h3 className="font-bold text-base text-slate-900">{item.title}</h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Features & Languages */}
      <section id="features" className="py-16 bg-slate-100/70 border-b border-slate-200 px-6">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Core Capabilities</span>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Built For Honest Local Growth</h2>
            <p className="text-sm text-slate-600">
              Strict anti-duplication, multilingual comfort, and transparent funnel analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: ShieldCheck,
                title: 'Server Uniqueness Gate',
                desc: 'Global hash, sentence, and MinHash LSH checks guarantee no two customers receive the same AI draft.'
              },
              {
                icon: Languages,
                title: 'English, मराठी & हिंदी',
                desc: 'Natural everyday tone across all three languages—never robotic translation or marketing hype.'
              },
              {
                icon: QrCode,
                title: 'Immutable Dynamic QR & NFC',
                desc: 'Update your Google destination anytime without changing printed stands. Download 3000px PNG & SVG.'
              },
              {
                icon: Copy,
                title: 'One-Tap Auto-Copy to Google',
                desc: 'Copies the edited draft to clipboard and opens your Google Business review page in one tap.'
              },
              {
                icon: MessageSquareQuote,
                title: 'Observational Keyword Insights',
                desc: 'See aggregated topics customers actually mention (no raw customer text stored, zero keyword injection).'
              },
              {
                icon: Lock,
                title: 'Fail-Closed Isolation',
                desc: 'Even if AI is offline, QR scans and your direct Google Review link continue working at the edge.'
              }
            ].map((f, i) => {
              const Icon = f.icon;
              return (
                <div
                  key={i}
                  className="qorbiq-card-lift bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-2.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-sm text-slate-900">{f.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Analytics & Keyword Insights Preview (Observational Only) */}
      <section className="py-16 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="relative overflow-hidden bg-slate-950 text-white rounded-3xl p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center shadow-2xl border border-slate-800">
          <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-blue-600/20 blur-3xl" />
          <div className="relative space-y-4">
            <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 inline-block">
              Owner Analytics Preview
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
              Track Scans, Copies &amp; What Customers Talk About
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Monitor real step-by-step customer activity without guesswork, alongside aggregated English, Marathi, and Hindi topic insights derived from real visit notes.
            </p>
            <p className="text-[11px] text-amber-300 font-semibold">
              Insights only — no Google ranking or star rating guarantee. Customers always post their own reviews directly on Google.
            </p>
          </div>

          <div className="relative bg-slate-900/90 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 text-xs shadow-inner">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <span>Sample Dashboard Funnel</span>
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                Preview Layout
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="text-[10px] text-slate-400">Step 1</div>
                <div className="font-bold text-white mt-0.5">QR Scans</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="text-[10px] text-slate-400">Step 2</div>
                <div className="font-bold text-blue-300 mt-0.5">AI Drafts</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800">
                <div className="text-[10px] text-slate-400">Step 3</div>
                <div className="font-bold text-emerald-300 mt-0.5">Google Clicks</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {['Quality & Purity', 'Quick Billing', 'Staff Guidance', 'Cleanliness'].map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-200 border border-blue-400/20 text-[11px]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Official Recurring AutoPay Pricing (INR 299 / Monthly, INR 1,699 / 6M, INR 2,999 / Annual) */}
      <section className="py-16 px-6 max-w-6xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Cashfree AutoPay · GST Inclusive</span>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
            Simple Recurring Plans. Cancel Anytime.
          </h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            Includes permanent dynamic QR, NFC smart stand entitlement, and sequential GST tax invoices.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="qorbiq-card-lift bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Monthly AutoPay</span>
                <h3 className="text-2xl font-black text-slate-900 mt-1">Qorbiq AI – Monthly</h3>
                <p className="text-xs text-slate-500 mt-1">NFC Stand ships after 2nd recurring debit</p>
              </div>
              <div className="pt-2 pb-4 border-b border-slate-100">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900">₹{monthlyPrice.toLocaleString('en-IN')}</span>
                  <span className="text-sm font-semibold text-slate-500">/ Month</span>
                </div>
              </div>
              <div className="space-y-2.5 text-xs text-slate-700">
                {[
                  'Permanent Dynamic QR & NFC link',
                  'Unique AI review drafts (EN, MR, HI)',
                  'Cancel anytime in My Subscription',
                  'NFC Stand eligible after 2nd debit'
                ].map((feat) => (
                  <div key={feat} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
            <Link
              to="/pricing?planId=plan_monthly"
              className="w-full py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm text-center border-2 border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white transition-colors flex items-center justify-center gap-2"
            >
              <span>Subscribe Monthly — ₹{monthlyPrice.toLocaleString('en-IN')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="qorbiq-card-lift bg-white rounded-3xl border border-slate-200 p-7 shadow-sm flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">6 Months AutoPay</span>
                <h3 className="text-2xl font-black text-slate-900 mt-1">Qorbiq AI – 6 Months</h3>
                <p className="text-xs text-slate-500 mt-1">NFC Stand ships immediately on activation</p>
              </div>
              <div className="pt-2 pb-4 border-b border-slate-100">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900">₹{sixMonthPrice.toLocaleString('en-IN')}</span>
                  <span className="text-sm font-semibold text-slate-500">/ 6 Months</span>
                </div>
              </div>
              <div className="space-y-2.5 text-xs text-slate-700">
                {[
                  'Permanent Dynamic QR & NFC link',
                  'Immediate NFC Stand shipping eligibility',
                  'Funnel & observational keyword analytics',
                  'Sequential downloadable GST invoice'
                ].map((feat) => (
                  <div key={feat} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
            <Link
              to="/pricing?planId=plan_six_months"
              className="w-full py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm text-center border-2 border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white transition-colors flex items-center justify-center gap-2"
            >
              <span>Subscribe 6 Months — ₹{sixMonthPrice.toLocaleString('en-IN')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="qorbiq-card-lift bg-white rounded-3xl border-2 border-blue-600 p-7 shadow-xl flex flex-col justify-between space-y-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-blue-600 text-white font-extrabold text-[10px] uppercase tracking-widest px-4 py-1 rounded-bl-xl">
              Best Value
            </div>
            <div className="space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Annual AutoPay</span>
                <h3 className="text-2xl font-black text-slate-900 mt-1">Qorbiq AI – Annual</h3>
                <p className="text-xs text-slate-500 mt-1">Save ₹589/yr · Stand ships on activation</p>
              </div>
              <div className="pt-2 pb-4 border-b border-slate-100">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900">₹{annualPrice.toLocaleString('en-IN')}</span>
                  <span className="text-sm font-semibold text-slate-500">/ Year</span>
                </div>
              </div>
              <div className="space-y-2.5 text-xs text-slate-700">
                {[
                  'Full 12 months access per shop',
                  '3000px Print-Ready PNG & Vector SVG QR',
                  'Immediate NFC Stand shipping eligibility',
                  'Verified Cashfree AutoPay + GST invoice'
                ].map((feat) => (
                  <div key={feat} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
            <Link
              to="/pricing?planId=plan_annual"
              className="w-full py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm text-center bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-colors flex items-center justify-center gap-2"
            >
              <span>Subscribe Annual — ₹{annualPrice.toLocaleString('en-IN')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Local Business Categories */}
      <section className="py-14 bg-white border-y border-slate-200 px-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-1">
            <h2 className="text-2xl font-black text-slate-900">Built For Local Businesses</h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Works across cafes, clinics, salons, retail stores, workshops, and hotels.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center text-xs font-bold text-slate-800">
            {[
              'Restaurants & Cafes',
              'Clinics & Healthcare',
              'Salons & Spas',
              'Retail & Electronics',
              'Auto & Repair',
              'Jewellery & Boutiques'
            ].map((cat) => (
              <div key={cat} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                {cat}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Inquiry Form */}
      <section id="inquiry" className="py-16 px-6 max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
            Get In Touch
          </span>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Interested in Qorbiq AI?</h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            Questions about multi-shop onboarding or printed QR standees? Send us a note.
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10">
          {inquirySubmitted ? (
            <div className="text-center py-10 space-y-3">
              <Check className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-xl font-bold text-slate-900">Thank you. Our team will contact you shortly.</h3>
            </div>
          ) : (
            <form onSubmit={handleInquirySubmit} className="space-y-4">
              {inquiryError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{inquiryError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  required
                  value={inquiryName}
                  onChange={(e) => setInquiryName(e.target.value)}
                  placeholder="Full Name *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  required
                  value={inquiryBusiness}
                  onChange={(e) => setInquiryBusiness(e.target.value)}
                  placeholder="Business Name *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="tel"
                  required
                  value={inquiryPhone}
                  onChange={(e) => setInquiryPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="email"
                  required
                  value={inquiryEmail}
                  onChange={(e) => setInquiryEmail(e.target.value)}
                  placeholder="Email Address *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  required
                  value={inquiryCategory}
                  onChange={(e) => setInquiryCategory(e.target.value)}
                  placeholder="Category"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
                <input
                  type="text"
                  required
                  value={inquiryCity}
                  onChange={(e) => setInquiryCity(e.target.value)}
                  placeholder="City *"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
                />
              </div>
              <input
                type="url"
                value={inquiryGoogleUrl}
                onChange={(e) => setInquiryGoogleUrl(e.target.value)}
                placeholder="Google Review Link (optional)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
              />
              <textarea
                rows={3}
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                placeholder="Your message..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={inquiryLoading}
                className="px-7 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {inquiryLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{inquiryLoading ? 'Submitting...' : 'Submit Inquiry'}</span>
              </button>
            </form>
          )}
        </div>
      </section>

      {/* 7. FAQ */}
      <section id="faq" className="py-16 px-6 max-w-4xl mx-auto space-y-6">
        <h2 className="text-3xl font-black text-slate-900 text-center">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {[
            {
              q: 'Does Qorbiq AI automatically post reviews to Google?',
              a: 'No. Customers always write their own experience, copy the optional editable draft, and publish directly on Google themselves.'
            },
            {
              q: 'Is there any review gating or star filtering?',
              a: 'Never. The Open Google Review flow is identical regardless of rating.'
            },
            {
              q: 'How does AutoPay cancellation & legacy access work?',
              a: `New subscriptions support AutoPay (₹${monthlyPrice.toLocaleString('en-IN')}/mo, ₹${sixMonthPrice.toLocaleString('en-IN')}/6m, ₹${annualPrice.toLocaleString('en-IN')}/yr) and can be cancelled anytime in My Subscription while keeping paid access until your paid-through date. Existing paid one-time plans stay valid until expiry.`
            }
          ].map((item) => (
            <div key={item.q} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-1.5">
              <h3 className="font-bold text-sm text-slate-900">{item.q}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
};
