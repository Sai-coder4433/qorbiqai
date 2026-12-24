import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Languages,
  LayoutDashboard,
  PenLine,
  QrCode,
  Radio,
  ShieldCheck,
  Store
} from 'lucide-react';
import { prefersReducedMotion, registerScrollReveal } from './landingMotion.ts';

gsap.registerPlugin(ScrollTrigger);

const TIMELINE_STEPS = [
  {
    num: '01',
    title: 'Customer visits your business.',
    desc: 'Right at billing, reception, or dining table while the visit experience is fresh.',
    icon: Store
  },
  {
    num: '02',
    title: 'Customer scans the QR code or taps the NFC stand.',
    desc: 'Opens your dedicated mobile flow instantly without installing any app.',
    icon: QrCode
  },
  {
    num: '03',
    title: 'Customer reaches the review experience.',
    desc: 'Selects relevant visit highlights and preferred language (English, मराठी, or हिंदी).',
    icon: PenLine
  },
  {
    num: '04',
    title: 'Customer shares genuine feedback.',
    desc: 'Reviews and approves their authentic wording, copies it, and posts directly on Google.',
    icon: ExternalLink
  }
];

type ShowcaseTabId = 'dashboard' | 'qr' | 'nfc' | 'ai' | 'analytics' | 'subscription';

interface ShowcaseTab {
  id: ShowcaseTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  desc: string;
  metrics: Array<{ label: string; value: string }>;
  previewNote: string;
}

const SHOWCASE_TABS: ShowcaseTab[] = [
  {
    id: 'dashboard',
    label: 'Business Dashboard',
    icon: LayoutDashboard,
    eyebrow: 'Owner Portal (/app)',
    title: 'Multi-Shop Control Workspace',
    desc: 'Manage individual business locations, Google destinations, permanent stands, billing validity, and real customer engagement per store.',
    metrics: [
      { label: 'Active Shops', value: 'Per-Shop Isolation' },
      { label: 'Plan & Validity', value: 'Server Verified' },
      { label: 'Access Control', value: 'Firebase Owner UID' }
    ],
    previewNote: 'Each shop keeps independent QR routes, invoices, and review history.'
  },
  {
    id: 'qr',
    label: 'QR Management',
    icon: QrCode,
    eyebrow: 'Permanent Dynamic Routes',
    title: 'Zero-Reprint Print & Digital Exports',
    desc: 'Download print-ready 3000px PNG, vector SVG, or Table Stand PDF linked permanently to qorbiqai.com/r/yourshop.',
    metrics: [
      { label: 'Route Format', value: '/r/yourshopname' },
      { label: 'Export Formats', value: 'PNG · SVG · Print PDF' },
      { label: 'Destination Edit', value: 'Instant Update' }
    ],
    previewNote: 'Change your Google Business Profile URL anytime without replacing printed stands.'
  },
  {
    id: 'nfc',
    label: 'NFC Management',
    icon: Radio,
    eyebrow: 'Counter Touchpoint',
    title: 'One-Tap Smart Stand Synchronisation',
    desc: 'Programmed with the exact permanent Qorbiq route so iOS and Android visitors open your review journey with a single tap.',
    metrics: [
      { label: 'Stand Tap URL', value: 'Shared With QR' },
      { label: 'Compatibility', value: 'iOS & Android' },
      { label: 'Stand Tracking', value: 'NFC Tap Counter' }
    ],
    previewNote: 'Physical stand activation tracks tap engagement separately from camera QR scans.'
  },
  {
    id: 'ai',
    label: 'AI Review Assistance',
    icon: PenLine,
    eyebrow: 'Uniqueness Gate Engine',
    title: 'Shop-Isolated AI Draft Generation',
    desc: 'Helps customers phrase their own real experience naturally across Short, Medium, and Long options without repeating previous drafts.',
    metrics: [
      { label: 'Uniqueness Check', value: 'Atomic DB Reservation' },
      { label: 'Draft Lengths', value: 'Short · Med · Long' },
      { label: 'Authenticity', value: 'Customer Words Only' }
    ],
    previewNote: 'No templates or reused sentences — customers approve every word before posting.'
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: BarChart3,
    eyebrow: 'Insights & Funnel Telemetry',
    title: 'Scans, Drafts, Handoffs & Keywords',
    desc: 'Track counter QR scans, NFC taps, generated AI drafts, Google handoff clicks, and observational customer keyword themes.',
    metrics: [
      { label: 'Funnel Events', value: 'Scan → Draft → Click' },
      { label: 'Keyword Insights', value: 'Aggregated Counters' },
      { label: 'Scope', value: 'Individual & All Shops' }
    ],
    previewNote: 'Keyword summaries highlight what customers already talk about — never forced.'
  },
  {
    id: 'subscription',
    label: 'Subscription & Plans',
    icon: CreditCard,
    eyebrow: 'My Subscription & GST Invoices',
    title: 'AutoPay Mandates, Validity & Billing Ledger',
    desc: 'Inspect active plan status, next debit dates, Cashfree AutoPay cancellation, hardware stand eligibility, and downloadable GST invoices.',
    metrics: [
      { label: 'Billing Gateway', value: 'Cashfree AutoPay' },
      { label: 'Tax Invoices', value: 'Sequential GST PDF' },
      { label: 'Control', value: 'Cancel Anytime' }
    ],
    previewNote: 'Cancelling AutoPay stops future charges while keeping full access until paid-through date.'
  }
];

export const ProductShowcaseSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTabId, setActiveTabId] = useState<ShowcaseTabId>('dashboard');

  const activeTab = SHOWCASE_TABS.find((t) => t.id === activeTabId) || SHOWCASE_TABS[0];

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();

    // Desktop Horizontal Progress Track + Step Cards
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        '.timeline-progress-fill-x',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.timeline-steps-grid',
            start: 'top 85%',
            end: 'top 42%',
            scrub: 0.55,
            invalidateOnRefresh: true
          }
        }
      );

      gsap.fromTo(
        '.showcase-phone-layer',
        { y: 18 },
        {
          y: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: '.showcase-device-stage',
            start: 'top 85%',
            end: 'bottom 25%',
            scrub: 0.6,
            invalidateOnRefresh: true
          }
        }
      );

      registerScrollReveal('.timeline-step-card', root, { y: 18, stagger: 0.06, triggerSelector: '.timeline-steps-grid' });
      ScrollTrigger.refresh();
    });

    // Mobile & Tablet Vertical Progress Track + Sequential Step Cards
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        '.timeline-progress-fill-y',
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.timeline-steps-grid',
            start: 'top 78%',
            end: 'bottom 68%',
            scrub: 0.45,
            invalidateOnRefresh: true
          }
        }
      );

      registerScrollReveal('.timeline-step-card', root, { y: 20, stagger: 0.08 });
      ScrollTrigger.refresh();
    });

    // Shared Showcase Entrance
    const ctx = gsap.context(() => {
      if (!prefersReducedMotion()) {
        registerScrollReveal('.showcase-device-stage', root, { y: 20 });
      }
    }, root);

    return () => {
      mm.revert();
      ctx.revert();
    };
  }, []);

  return (
    <div ref={containerRef}>
      {/* ================================================================= */}
      {/* SECTION 05: HOW IT WORKS (Desktop Horizontal / Mobile Vertical)   */}
      {/* ================================================================= */}
      <section id="how-it-works" className="bg-[#FFFFFF] py-20 sm:py-24 lg:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-10 sm:space-y-12">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
              <PenLine className="w-3.5 h-3.5" />
              <span>How It Works</span>
            </span>
            <h2 className="text-[clamp(1.85rem,3.8vw,3.25rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              From Customer Experience to Genuine Feedback.
            </h2>
          </div>

          <div className="relative space-y-6">
            {/* Desktop Dedicated Horizontal Connected Track Above Cards */}
            <div className="hidden lg:grid lg:grid-cols-4 gap-5 relative items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-12 right-12 top-1/2 -translate-y-1/2 h-1 rounded-full bg-[#E9EAF0] overflow-hidden"
              >
                <div className="timeline-progress-fill-x h-full w-full origin-left bg-[#5145D9]" />
              </div>
              {TIMELINE_STEPS.map((step) => (
                <div key={`track-${step.num}`} className="relative z-10 flex items-center gap-3 pl-2">
                  <span className="w-9 h-9 rounded-full bg-[#5145D9] text-white text-xs font-mono font-bold flex items-center justify-center ring-4 ring-white shadow-xs">
                    {step.num}
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#697080] bg-white px-2 py-0.5 rounded-full">
                    Step {step.num}
                  </span>
                </div>
              ))}
            </div>

            {/* Mobile Vertical Animated Progress Line (< lg) */}
            <div
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute left-4 top-6 bottom-6 w-[2px] bg-[#E9EAF0] overflow-hidden rounded-full"
            >
              <div className="timeline-progress-fill-y w-full h-full origin-top bg-[#5145D9]" />
            </div>

            <div className="timeline-steps-grid relative grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-5">
              {TIMELINE_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="timeline-step-card qorbiq-card-lift relative pl-12 lg:pl-0"
                  >
                    {/* Mobile Step Node Marker */}
                    <div className="lg:hidden absolute left-0 top-5 w-8 h-8 rounded-full bg-[#5145D9] text-white text-[11px] font-mono font-bold flex items-center justify-center ring-4 ring-white shadow-xs">
                      {step.num}
                    </div>

                    <div className="rounded-[20px] bg-[#F5F7FA] border border-[#E9EAF0] p-5 sm:p-6 flex flex-col justify-between space-y-5 h-full">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-bold text-[#5145D9] bg-white px-2.5 py-1 rounded-full border border-[#E9EAF0]">
                          STEP {step.num}
                        </span>
                        <div className="w-9 h-9 rounded-xl bg-white border border-[#E9EAF0] flex items-center justify-center text-[#302A91]">
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#111318] leading-snug">
                          {step.title}
                        </h3>
                        <p className="text-[13px] text-[#697080] leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SECTION 06: PRODUCT SHOWCASE (6 Real Implemented Modules)         */}
      {/* ================================================================= */}
      <section className="bg-[#EAF1FF] py-20 sm:py-24 lg:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0] overflow-x-clip">
        <div className="max-w-7xl mx-auto space-y-10 sm:space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#302A91]">
              Product Showcase
            </span>
            <h2 className="text-[clamp(1.85rem,4vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Simple for Customers. Powerful for Businesses.
            </h2>
            <p className="text-[15px] sm:text-[16.5px] text-[#697080] leading-relaxed">
              Inspect every live module in your workspace — from multi-shop setup and permanent QR/NFC exports to AI drafts, funnel analytics, and billing plans.
            </p>
          </div>

          {/* Responsive Switcher Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SHOWCASE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-[#5145D9] text-white border-[#5145D9] shadow-[0_10px_24px_rgba(81,69,217,0.22)]'
                      : 'bg-white text-[#111318] border-[#E9EAF0] hover:border-[#5145D9]/35 hover:text-[#5145D9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Aligned Layered Device Showcase */}
          <div className="showcase-device-stage relative max-w-6xl mx-auto pb-2 lg:pb-10">
            <div className="rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_28px_72px_rgba(48,42,145,0.1)] overflow-hidden lg:mr-36">
              <div className="px-5 sm:px-6 py-4 bg-[#F5F7FA] border-b border-[#E9EAF0] flex items-center justify-between gap-3 lg:pr-44">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-blue-700 via-blue-600 to-indigo-500 text-white flex items-center justify-center">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-semibold text-[#111318]">
                    Qorbiq AI · {activeTab.label}
                  </span>
                </div>
                <span className="hidden sm:inline-flex text-[11px] font-mono text-[#5145D9] bg-[#F0EEFF] px-2.5 py-0.5 rounded-full">
                  {activeTab.eyebrow}
                </span>
              </div>

              <div className="p-5 sm:p-8 lg:pr-48 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#111318]">
                      {activeTab.title}
                    </h3>
                    <p className="text-[14px] text-[#697080] leading-relaxed max-w-xl">
                      {activeTab.desc}
                    </p>
                  </div>
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111318] hover:bg-[#5145D9] text-white text-xs font-semibold transition-colors shrink-0 self-start"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {activeTab.metrics.map((m) => (
                    <div
                      key={m.label}
                      className="rounded-2xl bg-[#F5F7FA] border border-[#E9EAF0] p-4 space-y-1"
                    >
                      <div className="text-[11px] text-[#697080]">{m.label}</div>
                      <div className="text-[13px] font-semibold text-[#111318]">{m.value}</div>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl bg-[#FAFBFD] border border-[#E9EAF0] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-[#302A91]">
                    <ShieldCheck className="w-4 h-4 text-[#5145D9] shrink-0" />
                    <span>{activeTab.previewNote}</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5145D9]">
                    <Download className="w-3.5 h-3.5" />
                    <span>Live Integrated Module</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile Customer Device Card (Clean vertical below on mobile, layered right on desktop) */}
            <div className="showcase-phone-layer mt-5 lg:mt-0 lg:absolute lg:-bottom-2 lg:right-0 lg:w-[300px] rounded-[24px] bg-[#0B0B0F] p-2.5 shadow-[0_28px_64px_rgba(17,19,24,0.24)] border border-white/15">
              <div className="rounded-[18px] bg-white overflow-hidden">
                <div className="px-4 py-3 bg-[#F5F7FA] border-b border-[#E9EAF0] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center">
                      <QrCode className="w-3 h-3" />
                    </div>
                    <span className="text-[11px] font-bold text-[#111318]">Customer Review Page</span>
                  </div>
                  <span className="text-[9px] font-mono text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
                    /r/shop
                  </span>
                </div>

                <div className="p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between text-[10px] text-[#697080]">
                    <span className="flex items-center gap-1 font-medium text-[#111318]">
                      <Languages className="w-3.5 h-3.5 text-[#5145D9]" />
                      <span>EN · मराठी · हिंदी</span>
                    </span>
                    <span className="text-emerald-700 font-semibold flex items-center gap-0.5">
                      <Check className="w-3 h-3" />
                      <span>Unique</span>
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#F0EEFF] border border-[#5145D9]/15 p-3 text-[11px] text-[#302A91] leading-relaxed">
                    &ldquo;Helpful desk team, clean store layout, and quick billing made our visit pleasant.&rdquo;
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="px-3 py-2 rounded-lg border border-[#E9EAF0] bg-white text-[11px] font-semibold text-[#111318] flex items-center gap-1">
                      <Copy className="w-3 h-3 text-[#5145D9]" />
                      <span>Copy</span>
                    </div>
                    <div className="flex-1 py-2 px-3 rounded-lg bg-[#5145D9] text-white text-[11px] font-semibold flex items-center justify-center gap-1">
                      <span>Continue to Google</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
