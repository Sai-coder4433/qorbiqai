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
 * Spatial 3D Product Ecosystem built on an explicit 12-column Bento grid so
 * no two product objects can ever collide or clip across laptop/desktop widths,
 * while GSAP ScrollTrigger drives multi-directional entrances and 3D depth.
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
      {/* Atmospheric Ice-Blue & Indigo Studio Halo */}
      <div
        aria-hidden="true"
        className="hero-bg-halo pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(234,241,255,0.95),rgba(81,69,217,0.13)_52%,transparent_76%)] blur-3xl"
      />

      {/* Abstract Translucent Glass Orbs */}
      <div
        aria-hidden="true"
        className="hero-orb-a hidden sm:block pointer-events-none absolute -top-4 right-8 w-16 h-16 rounded-full bg-gradient-to-br from-white via-[#EAF1FF] to-[#5145D9]/25 border border-white/80 shadow-[0_14px_34px_rgba(81,69,217,0.16)]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-b hidden sm:block pointer-events-none absolute bottom-6 left-2 w-12 h-12 rounded-full bg-gradient-to-tr from-[#302A91]/20 via-[#EAF1FF] to-white border border-white/90 shadow-md"
      />

      {/* Interactive 3D Perspective Stage — Zero Overlapping Grid Slots */}
      <div
        className="hero-3d-stage relative grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* LEFT COLUMN (5 cols): QR Card + NFC Counter Stand + Google Flow Card */}
        <div className="sm:col-span-5 flex flex-col items-center sm:items-end gap-3 z-20">
          {/* Dynamic QR Card (Enters from LEFT in Phase 2) */}
          <div className="hero-qr-card w-full max-w-[235px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3 shadow-[0_14px_36px_rgba(17,19,24,0.08)]">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#302A91] flex items-center justify-center shrink-0 border border-[#5145D9]/15">
                <QrCode className="w-5 h-5" strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#111318]">Dynamic QR Card</div>
                <div className="text-[10px] font-mono text-[#5145D9] truncate">qorbiqai.com/r/shop</div>
                <div className="text-[9px] text-[#697080]">Permanent · Zero Reprints</div>
              </div>
            </div>
          </div>

          {/* Sculpted Matte Obsidian & Indigo NFC Counter Stand (Enters from BOTTOM) */}
          <div className="hero-nfc-stand w-full max-w-[205px]">
            <div className="relative rounded-[22px] bg-gradient-to-b from-[#1C1F2B] via-[#12141D] to-[#0A0B10] p-3.5 text-white border border-white/15 shadow-[0_24px_50px_rgba(11,11,15,0.32),inset_0_1px_0_rgba(255,255,255,0.2)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-1.5 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
              />
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                  NFC Stand
                </span>
                <span className="w-5 h-5 rounded-full bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF]">
                  <Radio className="w-3 h-3" />
                </span>
              </div>

              <div className="my-2.5 rounded-xl bg-white p-2 text-[#111318] flex flex-col items-center gap-1 shadow-inner">
                <QrCode className="w-9 h-9 text-[#111318]" strokeWidth={1.6} />
                <span className="text-[9px] font-mono font-semibold text-[#5145D9]">
                  Tap NFC · Scan QR
                </span>
              </div>

              <div className="text-center text-[9px] text-slate-300 font-medium">
                Instant Counter Touchpoint
              </div>
            </div>
            <div className="mx-auto w-[86%] h-3 rounded-b-xl bg-gradient-to-b from-[#2E3140] to-[#13141D] border-x border-b border-white/15 shadow-[0_14px_28px_rgba(48,42,145,0.22)]" />
          </div>

          {/* Direct Google Review Flow Card (Enters from LEFT) */}
          <div className="hero-rating-card w-full max-w-[235px] rounded-2xl bg-[#F0EEFF]/95 backdrop-blur-md border border-[#5145D9]/15 p-3 shadow-[0_14px_34px_rgba(81,69,217,0.12)]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#302A91]">
                Direct Google Flow
              </span>
              <div className="flex items-center gap-0.5 text-amber-500">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Star key={i} className="w-2.5 h-2.5 fill-amber-400 text-amber-500" />
                ))}
              </div>
            </div>
            <p className="text-[10px] text-[#111318] leading-snug">
              Customers write genuine words and post directly on Google.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): AI Review Pill + Precision Smartphone + Analytics Panel */}
        <div className="sm:col-span-7 flex flex-col items-center sm:items-start gap-3 z-30">
          {/* AI Review Assistant Pill (Enters from TOP) */}
          <div className="hero-ai-card w-full max-w-[285px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] px-3.5 py-2.5 shadow-[0_14px_34px_rgba(17,19,24,0.08)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#111318]">AI Review Draft</div>
                  <div className="text-[9px] text-[#697080]">Server Uniqueness Gate</div>
                </div>
              </div>
              <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Unique Lock
              </span>
            </div>
          </div>

          {/* Focal Precision Smartphone Interface (Enters from RIGHT, scales in Phase 4) */}
          <div className="hero-phone w-full max-w-[290px] rounded-[30px] bg-[#111318] p-2 shadow-[0_30px_70px_rgba(17,19,24,0.22),0_0_0_1px_rgba(255,255,255,0.12)]">
            <div className="rounded-[22px] bg-white overflow-hidden border border-slate-200/70">
              <div className="px-3.5 py-2.5 bg-[#F8FAFC] border-b border-[#E9EAF0] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-4 rounded-md bg-blue-600 text-white flex items-center justify-center">
                    <QrCode className="w-2.5 h-2.5" />
                  </div>
                  <span className="text-[10px] font-bold text-[#111318]">Your Shop Name</span>
                </div>
                <span className="text-[9px] font-mono text-[#697080]">EN · मराठी · हिंदी</span>
              </div>

              <div className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap gap-1">
                  {['Customer Care', 'Cleanliness', 'Billing'].map((chip, idx) => (
                    <span
                      key={chip}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-medium border ${
                        idx < 2
                          ? 'bg-[#F0EEFF] text-[#5145D9] border-[#5145D9]/20'
                          : 'bg-[#F5F7FA] text-[#697080] border-[#E9EAF0]'
                      }`}
                    >
                      {chip}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2 space-y-0.5">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-[#697080]">
                    Customer Visit Input
                  </div>
                  <p className="text-[10px] text-[#111318] leading-snug">{reviewInputText}</p>
                </div>

                <div className="rounded-xl bg-[#EAF1FF]/80 border border-[#5145D9]/20 p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-semibold text-[#302A91] flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#5145D9]" />
                      <span>Unique Draft Ready</span>
                    </span>
                    <span className="text-[8px] font-semibold text-[#5145D9] flex items-center gap-0.5">
                      <Check className="w-2.5 h-2.5" />
                      <span>Reserved</span>
                    </span>
                  </div>
                  <p className="text-[10px] text-[#111318] leading-relaxed">{reviewDraftText}</p>
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <div className="px-2.5 py-1.5 rounded-lg border border-[#E9EAF0] bg-white text-[9px] font-semibold text-[#111318] flex items-center gap-1">
                    <Copy className="w-2.5 h-2.5 text-[#5145D9]" />
                    <span>Copy</span>
                  </div>
                  <div className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#5145D9] text-white text-[9px] font-semibold flex items-center justify-center gap-1 shadow-[0_6px_16px_rgba(81,69,217,0.28)]">
                    <span>Continue to Google</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Analytics Funnel Panel (Emerges from BOTTOM-RIGHT) */}
          <div className="hero-analytics-card w-full max-w-[285px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3 shadow-[0_16px_38px_rgba(17,19,24,0.1)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-[#111318] flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[#5145D9]" />
                <span>Funnel Activity</span>
              </span>
              <span className="text-[9px] font-semibold text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
                Live
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 items-end h-7">
              {[42, 60, 52, 76, 84, 96].map((h, i) => (
                <div
                  key={i}
                  className={`rounded-t-sm ${i >= 4 ? 'bg-[#5145D9]' : 'bg-[#EAF1FF]'}`}
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
            <div className="mt-1 text-[9px] text-[#697080]">
              QR Scans · AI Drafts · Google Clicks
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
