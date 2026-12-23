import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Languages,
  LayoutDashboard,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Store
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const TIMELINE_STEPS = [
  {
    num: '01',
    title: 'Customer visits your business.',
    desc: 'At billing, reception, or table checkout while the visit is still fresh.',
    icon: Store
  },
  {
    num: '02',
    title: 'Customer scans QR or taps NFC.',
    desc: 'Works instantly in any mobile browser with zero app installation.',
    icon: QrCode
  },
  {
    num: '03',
    title: 'Customer reaches the review experience.',
    desc: 'Selects real visit topics and language (English, मराठी, or हिंदी).',
    icon: Sparkles
  },
  {
    num: '04',
    title: 'Customer shares genuine feedback.',
    desc: 'Reviews their own authentic draft, copies it, and posts directly on Google.',
    icon: ExternalLink
  }
];

type ShowcaseTabId = 'dashboard' | 'review' | 'ai' | 'qr' | 'nfc' | 'analytics';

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
    desc: 'Manage individual shops, Google destinations, permanent stands, billing validity, and real customer engagement per store.',
    metrics: [
      { label: 'Active Shops', value: 'Per-Shop Isolation' },
      { label: 'Plan & Validity', value: 'Server Verified' },
      { label: 'Access Control', value: 'Firebase Owner UID' }
    ],
    previewNote: 'Each shop keeps independent QR routes, invoices, and review history.'
  },
  {
    id: 'review',
    label: 'Review Experience',
    icon: Globe,
    eyebrow: 'Public Customer Route (/r/:code)',
    title: 'Distraction-Free Mobile Customer Page',
    desc: 'Customers land directly on a fast, unauthenticated mobile flow displaying your shop identity, language selector, and Google handoff.',
    metrics: [
      { label: 'Login Required', value: 'Zero Customer Sign-In' },
      { label: 'Languages', value: 'EN · मराठी · हिंदी' },
      { label: 'Bundle Weight', value: 'Fault-Isolated Edge' }
    ],
    previewNote: 'Even if billing or AI is unavailable, direct Google review redirect keeps working.'
  },
  {
    id: 'ai',
    label: 'AI Review Assistance',
    icon: Sparkles,
    eyebrow: 'Uniqueness Gate Engine',
    title: 'Shop-Isolated AI Draft Generation',
    desc: 'Helps customers phrase their own real experience naturally across Short, Medium, and Long options without repeating previous drafts.',
    metrics: [
      { label: 'Uniqueness Check', value: 'Atomic DB Reservation' },
      { label: 'Draft Lengths', value: 'Short · Med · Long' },
      { label: 'Authenticity', value: 'Customer Words Only' }
    ],
    previewNote: 'No templates or reused sentences — if AI or uniqueness fails, it fails closed.'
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
  }
];

export const ProductShowcaseSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTabId, setActiveTabId] = useState<ShowcaseTabId>('dashboard');

  const activeTab = SHOWCASE_TABS.find((t) => t.id === activeTabId) || SHOWCASE_TABS[0];

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      gsap.fromTo(
        '.timeline-progress-fill',
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '.timeline-steps-grid',
            start: 'top 88%',
            end: 'top 45%',
            scrub: 0.5,
            invalidateOnRefresh: true
          }
        }
      );

      gsap.fromTo(
        '.timeline-step-card',
        { y: 16, opacity: 0.25 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.timeline-steps-grid',
            start: 'top 95%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef}>
      {/* ================================================================= */}
      {/* PART 6: HOW IT WORKS — 4-STEP HORIZONTAL / VERTICAL TIMELINE      */}
      {/* ================================================================= */}
      <section id="how-it-works" className="bg-[#FFFFFF] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>How It Works</span>
            </span>
            <h2 className="text-[clamp(2rem,3.9vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Simple for Your Customers.{' '}
              <span className="text-[#5145D9]">Powerful for Your Business.</span>
            </h2>
          </div>

          <div className="relative space-y-6">
            {/* Desktop Dedicated Horizontal Track Above Cards (zero line cut-through) */}
            <div className="hidden lg:grid lg:grid-cols-4 gap-5 relative items-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-12 right-12 top-1/2 -translate-y-1/2 h-1 rounded-full bg-[#E9EAF0] overflow-hidden"
              >
                <div className="timeline-progress-fill h-full w-full origin-left bg-gradient-to-r from-[#302A91] via-[#5145D9] to-[#4F46E5]" />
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

            {/* Mobile Vertical Connector */}
            <div
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute left-6 top-6 bottom-6 w-px bg-[#E9EAF0]"
            />

            <div className="timeline-steps-grid relative grid grid-cols-1 lg:grid-cols-4 gap-5">
              {TIMELINE_STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="timeline-step-card qorbiq-card-lift relative pl-14 lg:pl-0"
                  >
                    {/* Mobile Timeline Node */}
                    <div className="lg:hidden absolute left-2 top-5 w-8 h-8 rounded-full bg-[#5145D9] text-white text-[11px] font-mono font-bold flex items-center justify-center shadow-xs">
                      {step.num}
                    </div>

                    <div className="rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-6 flex flex-col justify-between space-y-6 h-full">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-bold text-[#5145D9] bg-white px-2.5 py-1 rounded-full border border-[#E9EAF0]">
                          STEP {step.num}
                        </span>
                        <div className="w-10 h-10 rounded-xl bg-white border border-[#E9EAF0] flex items-center justify-center text-[#302A91]">
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[#111318] leading-snug">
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
      {/* PART 7: PREMIUM PRODUCT SHOWCASE (Interactive Modules + Devices)   */}
      {/* ================================================================= */}
      <section className="bg-[#EAF1FF] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0] overflow-hidden">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#302A91]">
              Interactive Product Tour
            </span>
            <h2 className="text-[clamp(2rem,4vw,3.45rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Inside the Qorbiq AI Workspace.
            </h2>
            <p className="text-[16px] text-[#697080] leading-relaxed">
              Explore every implemented module — from the owner dashboard and permanent QR/NFC tools to the public customer review experience.
            </p>
          </div>

          {/* Interactive Module Switcher Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SHOWCASE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-[#5145D9] text-white border-[#5145D9] shadow-[0_10px_24px_rgba(81,69,217,0.24)]'
                      : 'bg-white text-[#111318] border-[#E9EAF0] hover:border-[#5145D9]/35 hover:text-[#5145D9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Controlled Layered Device Showcase: Desktop Console + Floating Customer Phone */}
          <div className="relative max-w-6xl mx-auto pb-4 lg:pb-12">
            {/* Desktop Owner Console Frame */}
            <div className="rounded-[26px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_30px_80px_rgba(48,42,145,0.12)] overflow-hidden lg:mr-36">
              {/* Console Browser Top Bar */}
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

              {/* Console Body */}
              <div className="p-6 sm:p-8 lg:pr-48 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111318]">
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
                    <span>Real-time Synced</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Intentionally Layered Floating Customer Mobile Interface */}
            <div className="mt-6 lg:mt-0 lg:absolute lg:-bottom-2 lg:right-0 lg:w-[300px] rounded-[26px] bg-[#0B0B0F] p-2.5 shadow-[0_30px_70px_rgba(17,19,24,0.25)] border border-white/15">
              <div className="rounded-[20px] bg-white overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E9EAF0] flex items-center justify-between">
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
