import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  BarChart3,
  Check,
  PenLine,
  QrCode,
  Radio,
  ShieldCheck
} from 'lucide-react';
import { BusinessProblemSection } from './BusinessProblemSection.tsx';
import { registerScrollReveal } from './landingMotion.ts';

gsap.registerPlugin(ScrollTrigger);

interface SolutionCapability {
  id: 'nfc' | 'qr' | 'ai' | 'insights';
  num: string;
  title: string;
  desc: string;
  previewBadge: string;
  previewHeading: string;
  previewDetail: string;
  bullets: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const CAPABILITIES: SolutionCapability[] = [
  {
    id: 'nfc',
    num: '01',
    title: 'NFC REVIEW STAND',
    desc: 'A simple tap experience that helps customers reach the business review page.',
    previewBadge: 'Counter Tap Experience',
    previewHeading: 'Instant Mobile Opening via NFC',
    previewDetail:
      'Customers simply tap their smartphone on your counter stand — no app install or searching required.',
    bullets: ['Works on modern iOS & Android phones', 'Encoded with your permanent shop URL'],
    icon: Radio
  },
  {
    id: 'qr',
    num: '02',
    title: 'SMART QR CODE',
    desc: 'A scannable QR experience that gives customers quick access to the business review destination.',
    previewBadge: 'qorbiqai.com/r/yourshop',
    previewHeading: 'Permanent Dynamic QR Management',
    previewDetail:
      'Download 3000px print PNG, vector SVG, or Table Stand PDF. Update Google links anytime without reprinting.',
    bullets: ['3000px HD print-ready exports', 'Zero reprinting when links change'],
    icon: QrCode
  },
  {
    id: 'ai',
    num: '03',
    title: 'AI REVIEW ASSISTANCE',
    desc: 'Helps customers express their genuine experiences in their own words. Customers must review and approve their own feedback.',
    previewBadge: 'Uniqueness Gate · EN / मराठी / हिंदी',
    previewHeading: 'Authentic Customer-Approved Drafts',
    previewDetail:
      'Turns brief customer visit notes into clear, natural phrasing while keeping every draft unique per shop.',
    bullets: ['Strictly uses real customer words', 'Customer reviews, copies & posts on Google'],
    icon: PenLine
  },
  {
    id: 'insights',
    num: '04',
    title: 'BUSINESS INSIGHTS',
    desc: 'Understand feedback activity and manage your review experience from one place.',
    previewBadge: 'Owner Telemetry (/app)',
    previewHeading: 'Track Funnel Activity Per Shop',
    previewDetail:
      'Monitor QR scans, NFC taps, AI drafts, Google handoffs, and aggregated observational keyword themes.',
    bullets: ['All-shops & single-shop analytics', 'Observational keyword summaries only'],
    icon: BarChart3
  }
];

export const PainPointsAndSolutionSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedCapId, setSelectedCapId] = useState<SolutionCapability['id']>('nfc');

  const activeCap = CAPABILITIES.find((c) => c.id === selectedCapId) || CAPABILITIES[0];
  const ActiveIcon = activeCap.icon;

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      registerScrollReveal('.solution-mobile-card', root, { y: 22, stagger: 0.06 });
      registerScrollReveal('.solution-split-anchor', root, { y: 18 });
      ScrollTrigger.refresh();
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef}>
      {/* ================================================================= */}
      {/* SECTION 03: THE BUSINESS PROBLEM (3D Film + 5 Sequential Cards)   */}
      {/* ================================================================= */}
      <BusinessProblemSection />

      {/* ================================================================= */}
      {/* SECTION 04: HOW QORBIQ AI SOLVES IT                               */}
      {/* Desktop: Interactive Split Product Presentation                   */}
      {/* Mobile: Dedicated Full-Width Product Cards with Own Animation     */}
      {/* ================================================================= */}
      <section id="platform" className="bg-[#F5F7FA] py-20 sm:py-24 lg:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div id="features" className="max-w-7xl mx-auto space-y-10 sm:space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
                <PenLine className="w-3.5 h-3.5" />
                <span>How Qorbiq AI Solves It</span>
              </span>
              <h2 className="text-[clamp(1.85rem,3.8vw,3.25rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
                Everything You Need to Make Feedback Easier.
              </h2>
            </div>
            <Link
              to="/features"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-[#E9EAF0] hover:border-[#5145D9]/35 text-[13px] font-semibold text-[#111318] hover:text-[#5145D9] transition-colors self-start lg:self-auto"
            >
              <span>Explore All Features</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {/* DESKTOP SPLIT PRODUCT PRESENTATION (lg+) */}
          <div className="solution-split-anchor hidden lg:grid lg:grid-cols-12 gap-8 items-start">
            {/* Left Interactive Capabilities Selector */}
            <div className="lg:col-span-5 space-y-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                const isSelected = cap.id === activeCap.id;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => setSelectedCapId(cap.id)}
                    className={`w-full text-left rounded-[20px] p-5 border transition-all cursor-pointer flex items-start gap-4 ${
                      isSelected
                        ? 'bg-[#FFFFFF] border-[#5145D9] shadow-[0_16px_40px_rgba(81,69,217,0.1)]'
                        : 'bg-[#FFFFFF]/70 border-[#E9EAF0] hover:bg-[#FFFFFF] hover:border-[#5145D9]/30'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? 'bg-[#5145D9] text-white' : 'bg-[#F5F7FA] text-[#5145D9]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-semibold text-[#5145D9]">
                          {cap.num}
                        </span>
                        <span className="text-[12px] font-bold tracking-[0.06em] text-[#111318] uppercase">
                          {cap.title}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#697080] leading-relaxed">{cap.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Interactive Product Preview Frame */}
            <div className="lg:col-span-7 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_24px_60px_rgba(17,19,24,0.06)] p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center">
                    <ActiveIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5145D9]">
                      {activeCap.num} · {activeCap.title}
                    </div>
                    <h3 className="text-[20px] font-semibold text-[#111318]">
                      {activeCap.previewHeading}
                    </h3>
                  </div>
                </div>
                <span className="text-[11px] font-mono px-3 py-1 rounded-full bg-[#F5F7FA] border border-[#E9EAF0] text-[#302A91]">
                  {activeCap.previewBadge}
                </span>
              </div>

              <p className="text-[15px] text-[#697080] leading-relaxed">{activeCap.previewDetail}</p>

              {/* Dynamic Accurate Module Screen Preview */}
              <div className="rounded-2xl bg-[#F5F7FA] border border-[#E9EAF0] p-6 space-y-4">
                {activeCap.id === 'nfc' && (
                  <div className="flex items-center justify-between gap-4 rounded-xl bg-[#0B0B0F] text-white p-5">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#A9A2FF]">
                        Physical Smart Stand
                      </span>
                      <div className="text-base font-semibold">Tap Smartphone to Open /r/shop</div>
                      <div className="text-xs text-slate-400">NFC tag triggers instant browser review flow</div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C4BEFF] shrink-0">
                      <Radio className="w-6 h-6" />
                    </div>
                  </div>
                )}

                {activeCap.id === 'qr' && (
                  <div className="rounded-xl bg-white border border-[#E9EAF0] p-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center">
                        <QrCode className="w-8 h-8" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-[#111318]">Permanent Shop Route</div>
                        <div className="text-xs font-mono text-[#5145D9]">https://qorbiqai.com/r/yourshop</div>
                        <div className="text-[11px] text-[#697080] mt-0.5">3000px PNG · SVG · Table Tent PDF</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#EAF1FF] text-[#302A91]">
                      Zero Expiry
                    </span>
                  </div>
                )}

                {activeCap.id === 'ai' && (
                  <div className="rounded-xl bg-white border border-[#E9EAF0] p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#302A91] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#5145D9]" />
                        <span>Unique Customer Draft (Shop Memory Isolated)</span>
                      </span>
                      <span className="text-[10px] font-mono bg-[#F0EEFF] text-[#5145D9] px-2.5 py-0.5 rounded-full">
                        EN · मराठी · हिंदी
                      </span>
                    </div>
                    <p className="text-[13px] text-[#111318] leading-relaxed rounded-lg bg-[#F5F7FA] p-3">
                      &ldquo;Polite desk staff and clean showroom made our purchase smooth. Customer reviews and copies to post directly on Google.&rdquo;
                    </p>
                  </div>
                )}

                {activeCap.id === 'insights' && (
                  <div className="rounded-xl bg-white border border-[#E9EAF0] p-5 space-y-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#111318]">
                      <span>Per-Shop Engagement Telemetry</span>
                      <span className="text-[10px] font-medium text-[#697080]">Real counters only</span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-center">
                      {['QR Scans', 'NFC Taps', 'Google Clicks'].map((label) => (
                        <div key={label} className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3">
                          <BarChart3 className="w-4 h-4 text-[#5145D9] mx-auto mb-1" />
                          <div className="text-[11px] font-semibold text-[#111318]">{label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  {activeCap.bullets.map((b) => (
                    <div key={b} className="flex items-center gap-2 text-xs text-[#111318] font-medium">
                      <Check className="w-3.5 h-3.5 text-[#5145D9] shrink-0" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* MOBILE & TABLET FULL-WIDTH PRODUCT CARDS (< 1024px) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.id}
                  className="solution-mobile-card rounded-[20px] bg-[#FFFFFF] border border-[#E9EAF0] p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[0_10px_28px_rgba(17,19,24,0.04)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-semibold text-[#5145D9] bg-[#F0EEFF] px-2.5 py-0.5 rounded-md">
                      {cap.num}
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] text-[#5145D9] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-[14px] font-bold tracking-[0.04em] text-[#111318] uppercase">
                      {cap.title}
                    </h3>
                    <p className="text-[14px] text-[#697080] leading-relaxed">{cap.desc}</p>
                  </div>

                  <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3 text-[12px] text-[#302A91] flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{cap.previewHeading}</span>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded-md border border-[#E9EAF0] shrink-0">
                      {cap.num}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
