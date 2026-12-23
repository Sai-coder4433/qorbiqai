import React from 'react';
import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Star
} from 'lucide-react';

interface Hero3DCompositionProps {
  reviewInputText: string;
  reviewDraftText: string;
}

/**
 * Qorbiq AI 3D Product Ecosystem for GSAP ScrollTrigger Choreography.
 * All animated layers expose stable `.hero-*` selectors targeted by LandingPage's
 * gsap.matchMedia() timeline so transforms & opacity stay 100% GPU-composited.
 */
export const Hero3DComposition: React.FC<Hero3DCompositionProps> = ({
  reviewInputText,
  reviewDraftText
}) => {
  return (
    <div
      className="hero-3d-wrapper relative mx-auto w-full max-w-[600px] lg:max-w-none select-none"
      style={{ perspective: '1700px' }}
    >
      {/* Atmospheric Ice-Blue & Indigo Lighting Halo */}
      <div
        aria-hidden="true"
        className="hero-bg-halo pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(234,241,255,0.95),rgba(81,69,217,0.14)_52%,transparent_76%)] blur-3xl"
      />

      {/* Abstract Frosted Glass Depth Orbs */}
      <div
        aria-hidden="true"
        className="hero-orb-a hidden sm:block pointer-events-none absolute -top-6 right-10 w-20 h-20 rounded-full bg-gradient-to-br from-white via-[#EAF1FF] to-[#5145D9]/25 border border-white/80 shadow-[0_18px_45px_rgba(81,69,217,0.18)]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-b hidden sm:block pointer-events-none absolute bottom-12 left-4 w-14 h-14 rounded-full bg-gradient-to-tr from-[#302A91]/20 via-[#EAF1FF] to-white border border-white/90 shadow-md"
      />

      {/* Interactive Mouse-Tilt 3D Stage */}
      <div
        className="hero-3d-stage relative min-h-[470px] sm:min-h-[540px] lg:min-h-[570px] flex flex-col lg:block items-center justify-center gap-4"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* TOP CARD — AI Review Assistant Card (Enters from TOP in Phase 2) */}
        <div className="hero-ai-card lg:absolute lg:top-1 lg:left-4 z-30 w-full max-w-[270px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] px-4 py-3 shadow-[0_18px_45px_rgba(17,19,24,0.09)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-[#111318]">AI Review Draft</div>
                <div className="text-[10px] text-[#697080]">Server Uniqueness Gate</div>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Unique
            </span>
          </div>
        </div>

        {/* LEFT CARD 1 — Dynamic QR Card (Enters from LEFT in Phase 2) */}
        <div className="hero-qr-card lg:absolute lg:top-24 lg:left-0 z-20 w-full max-w-[230px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3.5 shadow-[0_20px_50px_rgba(17,19,24,0.1)]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EAF1FF] text-[#302A91] flex items-center justify-center shrink-0 border border-[#5145D9]/15">
              <QrCode className="w-6 h-6" strokeWidth={1.7} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#111318]">Dynamic QR Card</div>
              <div className="text-[10px] font-mono text-[#5145D9] truncate">qorbiqai.com/r/shop</div>
              <div className="text-[10px] text-[#697080]">Permanent · Editable URL</div>
            </div>
          </div>
        </div>

        {/* LEFT CARD 2 — Google Review-Inspired Rating Card (Enters from LEFT in Phase 2) */}
        <div className="hero-rating-card hidden sm:block lg:absolute lg:bottom-20 lg:left-0 z-20 w-[235px] rounded-2xl bg-[#F0EEFF]/95 backdrop-blur-md border border-[#5145D9]/15 p-3.5 shadow-[0_18px_42px_rgba(81,69,217,0.14)]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#302A91]">
              Direct Google Flow
            </span>
            <div className="flex items-center gap-0.5 text-amber-500">
              {[0, 1, 2, 3, 4].map((i) => (
                <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-500" />
              ))}
            </div>
          </div>
          <p className="text-[11px] text-[#111318] leading-snug">
            Customer reviews their own experience and posts directly on Google.
          </p>
        </div>

        {/* BOTTOM-LEFT ANCHOR — Sculpted Matte Obsidian & Indigo NFC Counter Stand (Enters from BOTTOM) */}
        <div className="hero-nfc-stand lg:absolute lg:bottom-3 lg:left-16 z-30 w-[195px] sm:w-[205px]">
          <div className="relative rounded-[24px] bg-gradient-to-b from-[#1C1F2B] via-[#12141D] to-[#0A0B10] p-4 text-white border border-white/15 shadow-[0_30px_65px_rgba(11,11,15,0.34),inset_0_1px_0_rgba(255,255,255,0.22)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-2 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                NFC Stand
              </span>
              <span className="w-6 h-6 rounded-full bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF]">
                <Radio className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="my-3 rounded-xl bg-white p-2.5 text-[#111318] flex flex-col items-center gap-1.5 shadow-inner">
              <QrCode className="w-11 h-11 text-[#111318]" strokeWidth={1.6} />
              <span className="text-[9px] font-mono font-semibold text-[#5145D9]">
                Tap NFC · Scan QR
              </span>
            </div>

            <div className="text-center text-[10px] text-slate-300 font-medium">
              Instant Counter Touchpoint
            </div>
          </div>
          {/* Architectural Weighted Base Plinth */}
          <div className="mx-auto w-[86%] h-3.5 rounded-b-xl bg-gradient-to-b from-[#2E3140] to-[#13141D] border-x border-b border-white/15 shadow-[0_16px_32px_rgba(48,42,145,0.25)]" />
        </div>

        {/* CENTER/RIGHT FOCAL OBJECT — Precision Smartphone Interface (Enters from RIGHT, transforms to focal center) */}
        <div className="hero-phone lg:absolute lg:top-8 lg:right-8 z-[25] w-full max-w-[295px] sm:max-w-[305px]">
          <div className="rounded-[34px] bg-[#111318] p-2.5 shadow-[0_38px_90px_rgba(17,19,24,0.24),0_0_0_1px_rgba(255,255,255,0.12)]">
            <div className="rounded-[26px] bg-white overflow-hidden border border-slate-200/70">
              {/* Top Phone Bar */}
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E9EAF0] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center">
                    <QrCode className="w-3 h-3" />
                  </div>
                  <span className="text-[11px] font-bold text-[#111318]">Your Shop Name</span>
                </div>
                <span className="text-[9px] font-mono text-[#697080]">EN · मराठी · हिंदी</span>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {['Customer Care', 'Cleanliness', 'Billing'].map((chip, idx) => (
                    <span
                      key={chip}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                        idx < 2
                          ? 'bg-[#F0EEFF] text-[#5145D9] border-[#5145D9]/20'
                          : 'bg-[#F5F7FA] text-[#697080] border-[#E9EAF0]'
                      }`}
                    >
                      {chip}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2.5 space-y-1">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[#697080]">
                    Customer Visit Input
                  </div>
                  <p className="text-[11px] text-[#111318] leading-snug">{reviewInputText}</p>
                </div>

                <div className="rounded-xl bg-[#EAF1FF]/80 border border-[#5145D9]/20 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-[#302A91] flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#5145D9]" />
                      <span>Unique Draft Ready</span>
                    </span>
                    <span className="text-[9px] font-semibold text-[#5145D9] flex items-center gap-0.5">
                      <Check className="w-2.5 h-2.5" />
                      <span>Reserved</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-[#111318] leading-relaxed">{reviewDraftText}</p>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <div className="px-2.5 py-2 rounded-xl border border-[#E9EAF0] bg-white text-[10px] font-semibold text-[#111318] flex items-center gap-1">
                    <Copy className="w-3 h-3 text-[#5145D9]" />
                    <span>Copy</span>
                  </div>
                  <div className="flex-1 py-2 px-3 rounded-xl bg-[#5145D9] text-white text-[10px] font-semibold flex items-center justify-center gap-1.5 shadow-[0_8px_20px_rgba(81,69,217,0.3)]">
                    <span>Continue to Google</span>
                    <ExternalLink className="w-3 h-3" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT PANEL — Analytics Dashboard Panel (Emerges from BOTTOM-RIGHT in Phase 2) */}
        <div className="hero-analytics-card hidden sm:block lg:absolute lg:bottom-4 lg:right-0 z-30 w-[235px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3.5 shadow-[0_22px_50px_rgba(17,19,24,0.12)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-[#111318] flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#5145D9]" />
              <span>Funnel Activity</span>
            </span>
            <span className="text-[9px] font-semibold text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
              Live
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5 items-end h-10">
            {[42, 60, 52, 76, 84, 96].map((h, i) => (
              <div
                key={i}
                className={`rounded-t-md ${i >= 4 ? 'bg-[#5145D9]' : 'bg-[#EAF1FF]'}`}
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <div className="mt-1.5 text-[10px] text-[#697080]">
            Scans · AI Drafts · Google Clicks
          </div>
        </div>
      </div>
    </div>
  );
};
