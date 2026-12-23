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
 * Spatial 3D Product Ecosystem for Qorbiq AI Hero.
 * Built with strict CSS Grid containers so every card has deterministic dimensions
 * and cannot collide with sibling cards or the left editorial headline column.
 */
export const Hero3DComposition: React.FC<Hero3DCompositionProps> = ({
  reviewInputText,
  reviewDraftText
}) => {
  return (
    <div
      className="hero-3d-wrapper relative mx-auto w-full max-w-[660px] lg:max-w-none lg:pl-4 select-none"
      style={{ perspective: '1600px' }}
    >
      {/* Atmospheric Ice-Blue & Indigo Studio Halo (decorative only) */}
      <div
        aria-hidden="true"
        className="hero-bg-halo pointer-events-none absolute -inset-4 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(234,241,255,0.95),rgba(81,69,217,0.12)_52%,transparent_76%)] blur-3xl"
      />

      {/* Abstract Frosted Depth Orbs (decorative only, non-colliding outer corners) */}
      <div
        aria-hidden="true"
        className="hero-orb-a hidden lg:block pointer-events-none absolute -top-3 right-6 w-14 h-14 rounded-full bg-gradient-to-br from-white via-[#EAF1FF] to-[#5145D9]/25 border border-white/80 shadow-[0_14px_34px_rgba(81,69,217,0.16)]"
      />
      <div
        aria-hidden="true"
        className="hero-orb-b hidden lg:block pointer-events-none absolute bottom-4 left-4 w-11 h-11 rounded-full bg-gradient-to-tr from-[#302A91]/20 via-[#EAF1FF] to-white border border-white/90 shadow-md"
      />

      {/* Mouse-Responsive 3D Perspective Stage */}
      <div
        className="hero-3d-stage relative grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* LEFT SUB-GRID (5 cols): Dynamic QR Card -> Matte NFC Stand -> Google Rating Card */}
        <div className="sm:col-span-5 flex flex-col items-center sm:items-end gap-3.5 z-20 min-w-0">
          <div className="hero-qr-card w-full max-w-[232px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3 shadow-[0_14px_36px_rgba(17,19,24,0.08)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#302A91] flex items-center justify-center shrink-0 border border-[#5145D9]/15">
                <QrCode className="w-5 h-5" strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#111318]">Dynamic QR Card</div>
                <div className="text-[10px] font-mono text-[#5145D9] truncate">qorbiqai.com/r/shop</div>
                <div className="text-[9px] text-[#697080]">Permanent · Zero Reprints</div>
              </div>
            </div>
          </div>

          <div className="hero-nfc-stand w-full max-w-[204px]">
            <div className="relative rounded-[22px] bg-gradient-to-b from-[#1C1F2B] via-[#12141D] to-[#0A0B10] p-3 text-white border border-white/15 shadow-[0_22px_48px_rgba(11,11,15,0.3),inset_0_1px_0_rgba(255,255,255,0.2)]">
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

              <div className="my-2 rounded-xl bg-white p-2 text-[#111318] flex flex-col items-center gap-1 shadow-inner">
                <QrCode className="w-8 h-8 text-[#111318]" strokeWidth={1.6} />
                <span className="text-[9px] font-mono font-semibold text-[#5145D9]">
                  Tap NFC · Scan QR
                </span>
              </div>

              <div className="text-center text-[9px] text-slate-300 font-medium">
                Instant Counter Touchpoint
              </div>
            </div>
            <div className="mx-auto w-[86%] h-2.5 rounded-b-xl bg-gradient-to-b from-[#2E3140] to-[#13141D] border-x border-b border-white/15 shadow-[0_12px_24px_rgba(48,42,145,0.22)]" />
          </div>

          <div className="hero-rating-card w-full max-w-[232px] rounded-2xl bg-[#F0EEFF]/95 backdrop-blur-md border border-[#5145D9]/15 p-3 shadow-[0_14px_34px_rgba(81,69,217,0.12)]">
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

        {/* RIGHT SUB-GRID (7 cols): AI Draft Pill -> Focal Smartphone -> Funnel Analytics */}
        <div className="sm:col-span-7 flex flex-col items-center sm:items-start gap-3.5 z-30 min-w-0">
          <div className="hero-ai-card w-full max-w-[280px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] px-3.5 py-2.5 shadow-[0_14px_34px_rgba(17,19,24,0.08)]">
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

          <div className="hero-phone w-full max-w-[284px] rounded-[28px] bg-[#111318] p-2 shadow-[0_28px_64px_rgba(17,19,24,0.22),0_0_0_1px_rgba(255,255,255,0.12)]">
            <div className="rounded-[20px] bg-white overflow-hidden border border-slate-200/70">
              <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E9EAF0] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-4 h-4 rounded-md bg-blue-600 text-white flex items-center justify-center">
                    <QrCode className="w-2.5 h-2.5" />
                  </div>
                  <span className="text-[10px] font-bold text-[#111318]">Your Shop Name</span>
                </div>
                <span className="text-[9px] font-mono text-[#697080]">EN · मराठी · हिंदी</span>
              </div>

              <div className="p-3 space-y-2">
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
                  <p className="text-[10px] text-[#111318] leading-snug">{reviewDraftText}</p>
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

          <div className="hero-analytics-card w-full max-w-[280px] rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] p-3 shadow-[0_16px_38px_rgba(17,19,24,0.1)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-[#111318] flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[#5145D9]" />
                <span>Funnel Activity</span>
              </span>
              <span className="text-[9px] font-semibold text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
                Live
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5 items-end h-6">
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
