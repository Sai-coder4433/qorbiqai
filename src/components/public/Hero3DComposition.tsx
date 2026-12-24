import React from 'react';
import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  LayoutDashboard,
  QrCode,
  Radio,
  ShieldCheck
} from 'lucide-react';

interface Hero3DCompositionProps {
  reviewInputText: string;
  reviewDraftText: string;
}

/**
 * Product-Led Hero Composition for Qorbiq AI.
 * Built on a bounded 12-column CSS Grid displaying the 4 real platform pillars:
 * 1) Business Dashboard strip, 2) Dynamic QR card, 3) NFC Review Stand, 4) Customer Review Mobile UI.
 * Uses restrained elevation, crisp #E9EAF0 hairlines, and deterministic dimensions for 0px collisions.
 */
export const Hero3DComposition: React.FC<Hero3DCompositionProps> = ({
  reviewInputText,
  reviewDraftText
}) => {
  return (
    <div
      className="hero-3d-wrapper relative mx-auto w-full max-w-[650px] lg:max-w-none lg:pl-2 select-none"
      style={{ perspective: '1400px' }}
    >
      {/* Subtle Architectural Halo */}
      <div
        aria-hidden="true"
        className="hero-bg-halo pointer-events-none absolute -inset-2 rounded-[32px] bg-[radial-gradient(circle_at_58%_45%,rgba(234,241,255,0.85),rgba(240,238,255,0.35)_55%,transparent_78%)]"
      />

      <div
        className="hero-3d-stage relative grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 items-center"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* LEFT COLUMN (5 cols on sm+): Business Dashboard + QR Card + NFC Stand */}
        <div className="sm:col-span-5 flex flex-col items-stretch sm:items-end gap-3.5 min-w-0 z-20">
          {/* 1. Real Business Dashboard Mini-Card */}
          <div className="hero-dashboard-card w-full sm:max-w-[244px] rounded-[20px] bg-[#FFFFFF] border border-[#E9EAF0] p-3.5 shadow-[0_14px_34px_rgba(17,19,24,0.06)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#EAF1FF] text-[#302A91] flex items-center justify-center shrink-0">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                </div>
                <div className="text-[11px] font-semibold text-[#111318]">Owner Portal</div>
              </div>
              <span className="text-[9px] font-mono text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
                /app
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] px-2.5 py-2">
                <div className="text-[#697080]">Funnel</div>
                <div className="font-semibold text-[#111318] flex items-center gap-1 mt-0.5">
                  <BarChart3 className="w-3 h-3 text-[#5145D9]" />
                  <span>Scans &amp; Clicks</span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] px-2.5 py-2">
                <div className="text-[#697080]">Shops</div>
                <div className="font-semibold text-[#111318] mt-0.5">Multi-Branch</div>
              </div>
            </div>
          </div>

          {/* 2. Permanent Dynamic QR Card */}
          <div className="hero-qr-card w-full sm:max-w-[244px] rounded-[20px] bg-[#FFFFFF] border border-[#E9EAF0] p-3.5 shadow-[0_14px_34px_rgba(17,19,24,0.06)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center shrink-0 border border-[#5145D9]/15">
                <QrCode className="w-5 h-5" strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-semibold text-[#111318]">Smart QR Code</div>
                <div className="text-[10px] font-mono text-[#5145D9] truncate">qorbiqai.com/r/shop</div>
                <div className="text-[10px] text-[#697080]">Permanent · Zero Reprints</div>
              </div>
            </div>
          </div>

          {/* 3. Matte Hardware NFC Review Stand */}
          <div className="hero-nfc-stand w-full sm:max-w-[218px]">
            <div className="relative rounded-[20px] bg-[#0B0B0F] p-3.5 text-white border border-white/12 shadow-[0_22px_48px_rgba(11,11,15,0.28)]">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                  NFC Stand
                </span>
                <span className="w-5 h-5 rounded-full bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF]">
                  <Radio className="w-3 h-3" />
                </span>
              </div>

              <div className="my-2.5 rounded-xl bg-white p-2.5 text-[#111318] flex items-center justify-center gap-2.5">
                <QrCode className="w-7 h-7 text-[#111318] shrink-0" strokeWidth={1.6} />
                <div className="text-left">
                  <div className="text-[10px] font-semibold text-[#111318]">Tap NFC or Scan</div>
                  <div className="text-[9px] font-mono text-[#5145D9]">Instant Review Page</div>
                </div>
              </div>
            </div>
            <div className="mx-auto w-[84%] h-2 rounded-b-xl bg-[#1E202B] border-x border-b border-white/10" />
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols on sm+): Primary Customer Review Mobile Frame */}
        <div className="sm:col-span-7 flex justify-center sm:justify-start min-w-0 z-30">
          <div className="hero-phone w-full max-w-[310px] rounded-[28px] bg-[#111318] p-2 shadow-[0_28px_64px_rgba(17,19,24,0.18)] border border-white/10">
            <div className="rounded-[21px] bg-white overflow-hidden">
              {/* Top Bar */}
              <div className="px-4 py-2.5 bg-[#F5F7FA] border-b border-[#E9EAF0] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center">
                    <QrCode className="w-3 h-3" />
                  </div>
                  <span className="text-[11px] font-bold text-[#111318]">Customer Review Page</span>
                </div>
                <span className="text-[9px] font-mono text-[#697080]">EN · मराठी · हिंदी</span>
              </div>

              <div className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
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

                <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2.5 space-y-1">
                  <div className="text-[8px] font-semibold uppercase tracking-wider text-[#697080]">
                    Customer Visit Notes
                  </div>
                  <p className="text-[10px] text-[#111318] leading-snug">{reviewInputText}</p>
                </div>

                <div className="rounded-xl bg-[#EAF1FF]/85 border border-[#5145D9]/20 p-2.5 space-y-1.5">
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
                  <div className="px-2.5 py-2 rounded-lg border border-[#E9EAF0] bg-white text-[9px] font-semibold text-[#111318] flex items-center gap-1">
                    <Copy className="w-2.5 h-2.5 text-[#5145D9]" />
                    <span>Copy</span>
                  </div>
                  <div className="flex-1 py-2 px-3 rounded-lg bg-[#5145D9] text-white text-[9px] font-semibold flex items-center justify-center gap-1">
                    <span>Continue to Google</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
