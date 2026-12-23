import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Clock,
  Compass,
  EyeOff,
  FileSearch,
  QrCode,
  Radio,
  Repeat,
  ShieldCheck,
  Sparkles,
  UserCheck
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const PAIN_POINTS = [
  {
    num: '01',
    title: 'Customers Forget to Leave Reviews',
    desc: 'Customers may enjoy their experience but forget to share feedback later.',
    insight: 'On-counter capture removes the delay once a visitor leaves your premise.',
    span: 'md:col-span-7',
    tone: 'bg-[#FFFFFF]',
    icon: Clock
  },
  {
    num: '02',
    title: 'No Consistent Review Collection Process',
    desc: 'Businesses depend on manually asking customers for reviews.',
    insight: 'Standardized QR + NFC touchpoints replace awkward verbal reminders.',
    span: 'md:col-span-5',
    tone: 'bg-[#F5F7FA]',
    icon: Repeat
  },
  {
    num: '03',
    title: 'Limited Online Social Proof',
    desc: 'A business may provide excellent service but have limited visible customer feedback.',
    insight: 'Consistent invitations help real offline satisfaction become visible online.',
    span: 'md:col-span-5',
    tone: 'bg-[#EAF1FF]',
    icon: EyeOff
  },
  {
    num: '04',
    title: 'Difficult to Understand Customer Feedback',
    desc: 'Owners struggle to identify recurring compliments, complaints and improvement opportunities.',
    insight: 'Shop-level observational keyword summaries highlight recurring themes.',
    span: 'md:col-span-7',
    tone: 'bg-[#FFFFFF]',
    icon: FileSearch
  },
  {
    num: '05',
    title: 'Inconsistent Customer Follow-Up',
    desc: 'Without a simple process, review collection becomes inconsistent.',
    insight: 'Every billing counter or table shares one predictable, reliable workflow.',
    span: 'md:col-span-6',
    tone: 'bg-[#F0EEFF]',
    icon: UserCheck
  },
  {
    num: '06',
    title: 'Missed Customer Discovery Opportunities',
    desc: 'Potential customers may have difficulty understanding a business’s products, service and strengths from its online presence.',
    insight: 'Genuine visitor descriptions make strengths clear on Search & Maps.',
    span: 'md:col-span-6',
    tone: 'bg-[#0B0B0F] text-white border-white/10',
    icon: Compass,
    dark: true
  }
];

const SOLUTION_MODULES = [
  {
    num: '01',
    tag: 'NFC REVIEW STAND',
    desc: 'Customers tap their phone and reach the business review experience.',
    detail: 'Instant counter touchpoint with zero app downloads required.',
    icon: Radio,
    dirClass: 'solution-dir-left',
    badgeClass: 'bg-[#0B0B0F] text-[#A9A2FF]'
  },
  {
    num: '02',
    tag: 'SMART QR EXPERIENCE',
    desc: 'Customers scan a QR code and access the business’s review page.',
    detail: 'Permanent /r/shopname route that works forever without reprints.',
    icon: QrCode,
    dirClass: 'solution-dir-up',
    badgeClass: 'bg-[#EAF1FF] text-[#302A91]'
  },
  {
    num: '03',
    tag: 'AI REVIEW ASSISTANCE',
    desc: 'Help customers express their genuine experiences in natural language. They must review and choose whether to post their own words.',
    detail: 'Server Uniqueness Gate reserves every draft once in EN, मराठी, or हिंदी.',
    icon: Sparkles,
    dirClass: 'solution-dir-down',
    badgeClass: 'bg-[#F0EEFF] text-[#5145D9]'
  },
  {
    num: '04',
    tag: 'BUSINESS INSIGHTS',
    desc: 'Help business owners understand feedback activity and their review journey.',
    detail: 'Track QR scans, NFC taps, Google handoffs, and multi-shop billing.',
    icon: BarChart3,
    dirClass: 'solution-dir-right',
    badgeClass: 'bg-[#EAF1FF] text-[#302A91]'
  }
];

export const PainPointsAndSolutionSection: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      gsap.fromTo(
        '.pain-bento-card',
        { y: 18, opacity: 0.2 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          stagger: 0.04,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.pain-bento-grid',
            start: 'top 95%',
            toggleActions: 'play none none reverse'
          }
        }
      );

      // Connected 4-module directional entrances (contained safely on desktop & subtle on mobile)
      gsap.fromTo(
        '.solution-dir-left',
        { x: -20, opacity: 0.2 },
        {
          x: 0,
          opacity: 1,
          duration: 0.35,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: '.solution-flow-grid', start: 'top 95%', toggleActions: 'play none none reverse' }
        }
      );
      gsap.fromTo(
        '.solution-dir-up',
        { y: 20, opacity: 0.2 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          delay: 0.04,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: '.solution-flow-grid', start: 'top 95%', toggleActions: 'play none none reverse' }
        }
      );
      gsap.fromTo(
        '.solution-dir-down',
        { y: -16, opacity: 0.2 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          delay: 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: '.solution-flow-grid', start: 'top 95%', toggleActions: 'play none none reverse' }
        }
      );
      gsap.fromTo(
        '.solution-dir-right',
        { x: 20, opacity: 0.2 },
        {
          x: 0,
          opacity: 1,
          duration: 0.35,
          delay: 0.12,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: '.solution-flow-grid', start: 'top 95%', toggleActions: 'play none none reverse' }
        }
      );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={containerRef}>
      {/* ================================================================= */}
      {/* PART 4: BUSINESS PAIN POINTS (Asymmetric Bento Grid)              */}
      {/* ================================================================= */}
      <section className="bg-[#FFFFFF] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5F7FA] border border-[#E9EAF0] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#302A91]">
              <AlertCircle className="w-3.5 h-3.5 text-[#5145D9]" />
              <span>The Problem With Traditional Reviews</span>
            </span>
            <h2 className="text-[clamp(2rem,3.9vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
              Your Customers Have Great Experiences.{' '}
              <span className="text-[#697080]">But Are Those Experiences Visible Online?</span>
            </h2>
          </div>

          {/* 12-Col Asymmetric Bento Grid */}
          <div className="pain-bento-grid grid grid-cols-1 md:grid-cols-12 gap-5">
            {PAIN_POINTS.map((item) => {
              const Icon = item.icon;
              const isDark = Boolean(item.dark);
              return (
                <div
                  key={item.num}
                  className={`pain-bento-card group qorbiq-card-lift ${item.span} rounded-[24px] ${
                    item.tone
                  } ${isDark ? '' : 'border border-[#E9EAF0]'} p-6 sm:p-7 flex flex-col justify-between space-y-6 shadow-[0_10px_28px_rgba(17,19,24,0.03)]`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border ${
                        isDark
                          ? 'bg-white/10 border-white/15 text-[#A9A2FF]'
                          : 'bg-white border-[#E9EAF0] text-[#5145D9]'
                      }`}
                    >
                      {item.num}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                        isDark
                          ? 'bg-[#5145D9]/25 text-[#C4BEFF] border border-[#5145D9]/40'
                          : 'bg-[#F5F7FA] text-[#5145D9] border border-[#E9EAF0]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3
                      className={`text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] ${
                        isDark ? 'text-white' : 'text-[#111318]'
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p
                      className={`text-[14px] leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-[#697080]'
                      }`}
                    >
                      {item.desc}
                    </p>
                  </div>

                  <div
                    className={`pt-3 border-t text-[12px] font-medium flex items-center gap-2 transition-colors ${
                      isDark
                        ? 'border-white/10 text-[#C4BEFF]'
                        : 'border-[#E9EAF0] text-[#302A91]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 opacity-80" />
                    <span>{item.insight}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* PART 5: HOW QORBIQ AI SOLVES THESE PROBLEMS (4 Connected Modules) */}
      {/* ================================================================= */}
      <section id="platform" className="bg-[#F5F7FA] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div id="features" className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Connected Solution Modules</span>
              </span>
              <h2 className="text-[clamp(2rem,3.9vw,3.35rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
                Turn Every Customer Interaction Into an Opportunity.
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

          {/* Connected 4-Module Grid */}
          <div className="relative">
            {/* Desktop Horizontal Connector Hairline */}
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute top-11 left-[10%] right-[10%] h-px bg-gradient-to-r from-[#5145D9]/20 via-[#5145D9]/55 to-[#5145D9]/20"
            />

            <div className="solution-flow-grid relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {SOLUTION_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.num}
                    className={`${mod.dirClass} qorbiq-card-lift rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] p-6 flex flex-col justify-between space-y-6 shadow-[0_12px_32px_rgba(17,19,24,0.04)]`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-11 h-11 rounded-2xl ${mod.badgeClass} flex items-center justify-center shadow-2xs`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-mono font-bold text-[#697080]">{mod.num}</span>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="text-[13px] font-bold tracking-[0.06em] text-[#5145D9] uppercase">
                        {mod.tag}
                      </h3>
                      <p className="text-[15px] font-medium text-[#111318] leading-snug">
                        {mod.desc}
                      </p>
                      <p className="text-[12px] text-[#697080] leading-relaxed">{mod.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
