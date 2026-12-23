import React from 'react';
import { MotionValue, motion, useReducedMotion, useTransform } from 'motion/react';
import { Check, Copy, ExternalLink, QrCode, Radio, ShieldCheck } from 'lucide-react';

interface Hero3DCompositionProps {
  scrollYProgress: MotionValue<number>;
  mouseRotateX: MotionValue<number>;
  mouseRotateY: MotionValue<number>;
  reviewInputText: string;
  reviewDraftText: string;
}

export const Hero3DComposition: React.FC<Hero3DCompositionProps> = ({
  scrollYProgress,
  mouseRotateX,
  mouseRotateY,
  reviewInputText,
  reviewDraftText
}) => {
  const shouldReduceMotion = useReducedMotion();

  // Cinematic scroll-linked transforms (GPU transform & opacity only)
  const stageScale = useTransform(scrollYProgress, [0, 0.85], shouldReduceMotion ? [1, 1] : [1, 1.05]);
  const stageY = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, 26]);

  // Smartphone rotates subtly toward straight-on on scroll to showcase the review interface
  const phoneRotateY = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [-10, -1]);
  const phoneX = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [0, -10]);
  const phoneY = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [0, -14]);

  // Floating QR card glides closer into the stand/phone composition
  const qrCardX = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [12, -4]);
  const qrCardY = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [-8, 8]);

  // Subtle status notification elevation
  const pillY = useTransform(scrollYProgress, [0, 0.7], shouldReduceMotion ? [0, 0] : [0, -18]);

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.75, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      style={{
        scale: stageScale,
        y: stageY,
        perspective: 1600
      }}
      className="relative mx-auto w-full max-w-[560px] py-4 sm:py-6"
    >
      {/* Ambient Ice-Blue & Indigo Studio Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(234,241,255,0.95),rgba(81,69,217,0.12)_52%,transparent_76%)] blur-2xl"
      />

      {/* Abstract Translucent Glass Orbs for 3D Depth */}
      <div
        aria-hidden="true"
        className="qorbiq-orb-float hidden sm:block pointer-events-none absolute -top-2 right-6 w-20 h-20 rounded-full bg-gradient-to-br from-white via-[#EAF1FF] to-[#5145D9]/25 border border-white/80 shadow-[0_18px_40px_rgba(81,69,217,0.18)]"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block pointer-events-none absolute bottom-10 -left-4 w-12 h-12 rounded-full bg-gradient-to-tr from-[#302A91]/20 via-[#EAF1FF] to-white border border-white/90 shadow-md"
      />

      {/* Mouse-Responsive 3D Stage */}
      <motion.div
        style={{
          rotateX: shouldReduceMotion ? 0 : mouseRotateX,
          rotateY: shouldReduceMotion ? 0 : mouseRotateY,
          transformStyle: 'preserve-3d'
        }}
        className="relative grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-4 items-center"
      >
        {/* Minimal Server Notification Pill (Top Left Floating Layer) */}
        <motion.div
          style={{ y: pillY }}
          className="sm:col-span-12 flex justify-center sm:justify-start sm:pl-4 z-20"
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md border border-[#E9EAF0] px-3.5 py-1.5 shadow-[0_10px_28px_rgba(17,19,24,0.07)]">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-semibold text-[#111318]">
              Uniqueness Gate Reserved
            </span>
            <span className="text-[10px] font-mono text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
              EN · MR · HI
            </span>
          </div>
        </motion.div>

        {/* 1. LEFT PHYSICAL RENDER: Sculpted Matte Obsidian & Indigo NFC Counter Stand */}
        <div className="sm:col-span-5 flex flex-col items-center sm:items-end justify-center relative z-10 order-2 sm:order-1">
          <div className="relative w-[205px] sm:w-[215px]">
            {/* Tilted Acrylic/Anodized Stand Body */}
            <div className="rounded-[26px] bg-gradient-to-b from-[#1A1C26] via-[#11131B] to-[#0A0B10] p-5 text-white border border-white/15 shadow-[0_30px_60px_rgba(11,11,15,0.34),inset_0_1px_0_rgba(255,255,255,0.2)] sm:[transform:perspective(1000px)_rotateY(10deg)_rotateX(3deg)]">
              {/* Specular Light Reflection Strip */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-2 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
              />

              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#A9A2FF]">
                  Qorbiq Stand
                </span>
                <div className="w-7 h-7 rounded-full bg-[#5145D9]/25 border border-[#5145D9]/50 flex items-center justify-center text-[#C2BCFF]">
                  <Radio className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Embedded Minimal QR Matrix */}
              <div className="my-4 rounded-2xl bg-white p-3.5 text-[#111318] shadow-inner flex flex-col items-center space-y-2">
                <div className="w-20 h-20 rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] flex items-center justify-center">
                  <QrCode className="w-12 h-12 text-[#111318]" strokeWidth={1.6} />
                </div>
                <span className="text-[10px] font-mono font-semibold text-[#5145D9]">
                  /r/yourshop
                </span>
              </div>

              <div className="space-y-1 text-center">
                <div className="text-xs font-semibold tracking-tight text-white">
                  Tap NFC or Scan QR
                </div>
                <div className="text-[10px] text-slate-400">
                  Share your Google review in seconds
                </div>
              </div>
            </div>

            {/* Weighted Brushed Base Plinth */}
            <div className="mx-auto w-[86%] h-4 rounded-b-2xl bg-gradient-to-b from-[#2A2D3B] to-[#12131B] border-x border-b border-white/15 shadow-[0_18px_36px_rgba(48,42,145,0.22)]" />
          </div>
        </div>

        {/* 2. RIGHT FOREGROUND: Precision Smartphone Displaying Qorbiq Customer Review UI */}
        <motion.div
          style={{
            rotateY: phoneRotateY,
            x: phoneX,
            y: phoneY
          }}
          className="sm:col-span-7 relative z-20 order-1 sm:order-2"
        >
          <div className="mx-auto max-w-[300px] sm:max-w-[310px] rounded-[34px] bg-[#111318] p-2.5 shadow-[0_36px_80px_rgba(17,19,24,0.22),0_0_0_1px_rgba(255,255,255,0.1)]">
            {/* Inner Glass Screen */}
            <div className="rounded-[26px] bg-white overflow-hidden border border-slate-200/70">
              {/* Top Notch & Route Header */}
              <div className="px-4 pt-3 pb-2.5 bg-[#F8FAFC] border-b border-[#E9EAF0] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center">
                    <QrCode className="w-3 h-3" />
                  </div>
                  <span className="text-[11px] font-semibold text-[#111318]">
                    Your Shop Name
                  </span>
                </div>
                <span className="text-[9px] font-mono text-[#697080]">qorbiqai.com/r/shop</span>
              </div>

              {/* Clean Review Interface */}
              <div className="p-4 space-y-3">
                {/* Customer Visit Topics */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#697080]">
                    Selected Visit Highlights
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['Staff Hospitality', 'Cleanliness', 'Quick Billing'].map((topic, idx) => (
                      <span
                        key={topic}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                          idx < 2
                            ? 'bg-[#F0EEFF] text-[#5145D9] border-[#5145D9]/20'
                            : 'bg-[#F5F7FA] text-[#697080] border-[#E9EAF0]'
                        }`}
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Customer Input */}
                <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2.5 space-y-1">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-[#697080]">
                    Customer Note
                  </div>
                  <p className="text-[11px] text-[#111318] leading-snug">{reviewInputText}</p>
                </div>

                {/* AI Assisted Unique Draft */}
                <div className="rounded-xl bg-[#EAF1FF]/70 border border-[#5145D9]/20 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold text-[#302A91] flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#5145D9]" />
                      <span>Unique Draft Ready</span>
                    </span>
                    <span className="text-[9px] font-medium text-[#5145D9]">Editable</span>
                  </div>
                  <p className="text-[11px] text-[#111318] leading-relaxed">{reviewDraftText}</p>
                </div>

                {/* Copy & Open Google Review Action */}
                <div className="pt-0.5 flex items-center gap-2">
                  <div className="px-2.5 py-2 rounded-xl border border-[#E9EAF0] bg-[#FFFFFF] text-[10px] font-semibold text-[#111318] flex items-center gap-1">
                    <Copy className="w-3 h-3 text-[#5145D9]" />
                    <span>Copy</span>
                  </div>
                  <div className="flex-1 py-2 px-3 rounded-xl bg-[#5145D9] text-white text-[10px] font-semibold flex items-center justify-center gap-1.5 shadow-[0_8px_18px_rgba(81,69,217,0.28)]">
                    <span>Post on Google</span>
                    <ExternalLink className="w-3 h-3" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. SUPPORTING FLOATING QR CARD (glides smoothly into composition on scroll) */}
          <motion.div
            style={{ x: qrCardX, y: qrCardY }}
            className="hidden sm:flex items-center gap-3 absolute -bottom-5 -right-2 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E9EAF0] px-4 py-3 shadow-[0_18px_40px_rgba(17,19,24,0.12)]"
          >
            <div className="w-9 h-9 rounded-xl bg-[#EAF1FF] text-[#5145D9] flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-[#111318]">Dynamic QR Card</div>
              <div className="text-[10px] text-[#697080]">Permanent link · Zero reprints</div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
};
