import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Compass,
  Info,
  MapPin,
  MessageSquareHeart,
  QrCode,
  ShieldCheck,
  Sparkles,
  TrendingUp
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface GrowthStage {
  id: string;
  step: string;
  label: string;
  detail: string;
  x: number;
  y: number;
}

const GROWTH_STAGES: GrowthStage[] = [
  {
    id: 'exp',
    step: '01',
    label: 'Customer Experience',
    detail: 'Memorable service at your counter or table',
    x: 44,
    y: 196
  },
  {
    id: 'collect',
    step: '02',
    label: 'Feedback Collection',
    detail: 'Effortless QR scan or NFC tap in seconds',
    x: 198,
    y: 158
  },
  {
    id: 'reviews',
    step: '03',
    label: 'Genuine Customer Reviews',
    detail: 'Customer writes & posts their own words on Google',
    x: 356,
    y: 118
  },
  {
    id: 'info',
    step: '04',
    label: 'Relevant Business Information',
    detail: 'Real offerings & strengths clearly described',
    x: 514,
    y: 78
  },
  {
    id: 'trust',
    step: '05',
    label: 'Customer Trust & Discovery Opportunities',
    detail: 'Credibility across Google Search & Maps',
    x: 668,
    y: 38
  }
];

interface KeywordHighlight {
  id: string;
  phrase: string;
  category: string;
  explanation: string;
}

const KEYWORD_HIGHLIGHTS: KeywordHighlight[] = [
  {
    id: 'italian-food',
    phrase: 'Italian food',
    category: 'Cuisine Identity',
    explanation:
      'Helps prospective diners browsing Search & Maps quickly confirm the restaurant’s authentic culinary specialty from a real visitor.'
  },
  {
    id: 'fresh-pasta',
    phrase: 'fresh pasta',
    category: 'Signature Offering',
    explanation:
      'Describes a specific menu highlight in the customer’s own words — giving future guests useful dish-level expectations.'
  },
  {
    id: 'friendly-staff',
    phrase: 'friendly staff',
    category: 'Hospitality Quality',
    explanation:
      'Communicates service warmth and responsiveness naturally, helping families and first-time visitors feel confident choosing the place.'
  },
  {
    id: 'beautiful-ambience',
    phrase: 'beautiful ambience',
    category: 'Atmosphere Context',
    explanation:
      'Sets clear atmosphere expectations for date nights or celebrations without needing promotional claims from the business.'
  }
];

const GBP_BENEFITS = [
  {
    num: '01',
    title: 'BUILD CUSTOMER TRUST',
    desc: 'Genuine reviews provide prospective customers with useful experiences and social proof.',
    icon: ShieldCheck,
    accent: 'bg-[#F0EEFF] text-[#5145D9]'
  },
  {
    num: '02',
    title: 'IMPROVE BUSINESS DISCOVERY',
    desc: 'A complete and well-maintained Google Business Profile, combined with relevant reviews, can support local discovery. Rankings always depend on multiple factors.',
    icon: Compass,
    accent: 'bg-[#EAF1FF] text-[#302A91]'
  },
  {
    num: '03',
    title: 'UNDERSTAND CUSTOMER SENTIMENT',
    desc: 'Learn what customers appreciate about your products, service, ambience and overall experience.',
    icon: MessageSquareHeart,
    accent: 'bg-[#F0EEFF] text-[#5145D9]'
  },
  {
    num: '04',
    title: 'CREATE MORE REVIEW OPPORTUNITIES',
    desc: 'Make it easier for satisfied customers to find your feedback and review journey using QR and NFC.',
    icon: QrCode,
    accent: 'bg-[#EAF1FF] text-[#302A91]'
  }
];

export const GrowthSignalsSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const curvePathRef = useRef<SVGPathElement>(null);
  const areaPathRef = useRef<SVGPathElement>(null);
  const [activeKeywordId, setActiveKeywordId] = useState<string>('italian-food');

  const activeKeyword =
    KEYWORD_HIGHLIGHTS.find((k) => k.id === activeKeywordId) || KEYWORD_HIGHLIGHTS[0];

  useEffect(() => {
    const root = sectionRef.current;
    const curve = curvePathRef.current;
    const area = areaPathRef.current;
    if (!root || !curve) return;

    const length = curve.getTotalLength ? curve.getTotalLength() : 780;

    const ctx = gsap.context(() => {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        gsap.set(curve, { strokeDasharray: length, strokeDashoffset: 0 });
        if (area) gsap.set(area, { opacity: 1 });
        return;
      }

      gsap.set(curve, { strokeDasharray: length, strokeDashoffset: length });
      if (area) gsap.set(area, { opacity: 0 });

      // Scrubbed ScrollTrigger for SVG line draw & nodes — naturally reverses when scrolling up
      const graphTl = gsap.timeline({
        scrollTrigger: {
          trigger: '.growth-dashboard-panel',
          start: 'top 88%',
          end: 'top 38%',
          scrub: 0.55,
          invalidateOnRefresh: true
        }
      });

      graphTl
        .to(curve, { strokeDashoffset: 0, duration: 1, ease: 'none' }, 0)
        .to(area, { opacity: 1, duration: 0.6, ease: 'power1.out' }, 0.35)
        .fromTo(
          '.growth-stage-node',
          { scale: 0.55, opacity: 0 },
          { scale: 1, opacity: 1, stagger: 0.14, duration: 0.3, ease: 'back.out(1.6)' },
          0.08
        );

      // Directional side card entrances with reversible scroll actions
      gsap.fromTo(
        '.growth-card-left',
        { x: -24, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.growth-secondary-grid',
            start: 'top 86%',
            toggleActions: 'play none none reverse'
          }
        }
      );

      gsap.fromTo(
        '.growth-card-right',
        { x: 24, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.growth-secondary-grid',
            start: 'top 86%',
            toggleActions: 'play none none reverse'
          }
        }
      );

      gsap.fromTo(
        '.gbp-benefit-card',
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.5,
          stagger: 0.08,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.gbp-benefits-grid',
            start: 'top 88%',
            toggleActions: 'play none none reverse'
          }
        }
      );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="growth-signals"
      ref={sectionRef}
      className="relative overflow-hidden bg-[#F5F7FA] py-20 sm:py-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]"
    >
      {/* Subtle Parallax Background Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E2E5F060_1px,transparent_1px),linear-gradient(to_bottom,#E2E5F060_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_50%_20%,black_30%,transparent_80%)]"
      />

      <div className="relative max-w-7xl mx-auto space-y-12 sm:space-y-14">
        {/* Section Header */}
        <div className="qorbiq-reveal max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EAF1FF] border border-[#5145D9]/15 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#302A91]">
            <TrendingUp className="w-3.5 h-3.5 text-[#5145D9]" />
            <span>The Power Of Better Reviews</span>
          </span>
          <h2 className="text-[clamp(2rem,4vw,3.45rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
            Your Reviews Are More Than Feedback.{' '}
            <span className="text-[#5145D9]">They&apos;re Growth Signals.</span>
          </h2>
          <p className="text-[16px] sm:text-[18px] text-[#697080] leading-[1.65]">
            Every genuine customer review helps your business build credibility, communicate what makes it different and strengthen its presence across Google Search and Maps.
          </p>
        </div>

        {/* Interactive Growth Dashboard Composition */}
        <div className="growth-dashboard-panel rounded-[28px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_24px_70px_rgba(17,19,24,0.06)] p-5 sm:p-8 space-y-6">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9EAF0] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#111318]">
                  Customer Experience to Discovery Journey
                </h3>
                <p className="text-[11px] text-[#697080]">
                  Conceptual feedback cycle across Search &amp; Maps
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-3 py-1 rounded-full bg-[#F5F7FA] border border-[#E9EAF0] text-[#697080]">
              <Info className="w-3.5 h-3.5 text-[#5145D9]" />
              <span>Illustrative Sample View · No Guaranteed Rankings</span>
            </span>
          </div>

          {/* 5-Stage Progressive SVG Growth Graph */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 rounded-2xl bg-[#FAFBFD] border border-[#E9EAF0] p-4 sm:p-5">
              <div className="w-full overflow-hidden">
                <svg
                  viewBox="0 0 720 240"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Five stage conceptual growth curve from customer experience to customer trust and discovery opportunities"
                >
                  <defs>
                    <linearGradient id="qorbiqStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#302A91" />
                      <stop offset="55%" stopColor="#5145D9" />
                      <stop offset="100%" stopColor="#4F46E5" />
                    </linearGradient>
                    <linearGradient id="qorbiqAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#5145D9" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#5145D9" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Reference Lines */}
                  {[48, 98, 148, 198].map((yPos) => (
                    <line
                      key={yPos}
                      x1="28"
                      y1={yPos}
                      x2="692"
                      y2={yPos}
                      stroke="#E9EAF0"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                  ))}

                  {/* Gradient Area Fill */}
                  <path
                    ref={areaPathRef}
                    d="M 44 196 C 120 182, 145 168, 198 158 C 258 146, 296 130, 356 118 C 420 105, 456 90, 514 78 C 578 65, 622 48, 668 38 L 668 214 L 44 214 Z"
                    fill="url(#qorbiqAreaGrad)"
                  />

                  {/* Animated Progressive Curve */}
                  <path
                    ref={curvePathRef}
                    d="M 44 196 C 120 182, 145 168, 198 158 C 258 146, 296 130, 356 118 C 420 105, 456 90, 514 78 C 578 65, 622 48, 668 38"
                    fill="none"
                    stroke="url(#qorbiqStrokeGrad)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Stage Data Points */}
                  {GROWTH_STAGES.map((stage) => (
                    <g
                      key={stage.id}
                      className="growth-stage-node"
                      style={{ transformOrigin: `${stage.x}px ${stage.y}px` }}
                    >
                      <circle cx={stage.x} cy={stage.y} r="11" fill="#F0EEFF" />
                      <circle
                        cx={stage.x}
                        cy={stage.y}
                        r="5.5"
                        fill="#5145D9"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={stage.x}
                        y={stage.y + 24}
                        textAnchor="middle"
                        fill="#302A91"
                        fontSize="10"
                        fontWeight="700"
                      >
                        {stage.step}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              {/* Stage Labels Below Chart */}
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                {GROWTH_STAGES.map((stage) => (
                  <div
                    key={stage.id}
                    className="rounded-xl bg-white border border-[#E9EAF0] p-2.5 space-y-1"
                  >
                    <div className="text-[10px] font-mono font-bold text-[#5145D9]">{stage.step}</div>
                    <div className="text-[11px] font-semibold text-[#111318] leading-snug">
                      {stage.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column Inside Dashboard: Sample Activity + GBP Insights Preview */}
            <div className="lg:col-span-4 space-y-4">
              {/* Sample Review Activity Card */}
              <div className="rounded-2xl bg-[#0B0B0F] text-white p-5 space-y-4 border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A9A2FF]">
                    Review Activity (Sample)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                    Demo Preview
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: 'Stand Taps', val: 'Sample' },
                    { label: 'Unique Drafts', val: '1-Per-User' },
                    { label: 'Google Clicks', val: 'Direct' }
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl bg-[#15151D] border border-white/10 p-2.5"
                    >
                      <div className="text-[12px] font-semibold text-white">{metric.val}</div>
                      <div className="text-[9px] text-slate-400 mt-0.5">{metric.label}</div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Real shop accounts display live scan, draft, and Google redirect metrics per location.
                </p>
              </div>

              {/* Google Business Profile Insights-Inspired Card */}
              <div className="rounded-2xl bg-[#EAF1FF] border border-[#5145D9]/15 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#302A91]" />
                    <span className="text-xs font-semibold text-[#111318]">
                      Google Profile Signals
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-[#302A91] bg-white px-2 py-0.5 rounded-full">
                    Search &amp; Maps
                  </span>
                </div>
                <p className="text-[12px] text-[#302A91]/90 leading-relaxed">
                  Clear, consistent customer descriptions help Search &amp; Maps visitors understand your menu, hygiene, and service strengths before visiting.
                </p>
              </div>
            </div>
          </div>

          {/* Secondary Row: Interactive Keyword Relevance Card (Italian Cafe) + Customer Trust Card */}
          <div className="growth-secondary-grid grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
            {/* Keyword Relevance Interactive Visual */}
            <div className="growth-card-left lg:col-span-7 rounded-2xl bg-[#FAFBFD] border border-[#E9EAF0] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-[#F0EEFF] text-[#5145D9] text-[10px] font-semibold uppercase tracking-wider">
                    Keyword Relevance Example
                  </span>
                  <span className="text-xs font-semibold text-[#111318]">Italian Cafe (Sample)</span>
                </div>
                <span className="text-[11px] text-[#697080]">Hover or tap highlighted phrases</span>
              </div>

              <div className="rounded-xl bg-white border border-[#E9EAF0] p-4 sm:p-5 text-[15px] sm:text-[16px] text-[#111318] leading-relaxed">
                &ldquo;Great{' '}
                {KEYWORD_HIGHLIGHTS.map((kw, idx) => {
                  const isActive = kw.id === activeKeyword.id;
                  const suffix = idx < 2 ? ',' : idx === 2 ? ' and' : '.”';
                  return (
                    <React.Fragment key={kw.id}>
                      <span className="inline-flex items-baseline whitespace-nowrap">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveKeywordId(kw.id)}
                          onFocus={() => setActiveKeywordId(kw.id)}
                          onClick={() => setActiveKeywordId(kw.id)}
                          className={`inline-block px-2 py-0.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#5145D9] text-white shadow-xs'
                              : 'bg-[#F0EEFF] text-[#302A91] hover:bg-[#5145D9]/15'
                          }`}
                        >
                          {kw.phrase}
                        </button>
                        <span>{suffix}</span>
                      </span>
                      {idx < KEYWORD_HIGHLIGHTS.length - 1 ? ' ' : ''}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Active Highlight Explanation */}
              <div className="rounded-xl bg-[#F0EEFF]/80 border border-[#5145D9]/15 p-4 flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-[#5145D9] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#302A91]">
                      &ldquo;{activeKeyword.phrase}&rdquo;
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#5145D9]">
                      {activeKeyword.category}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#111318]/85 leading-relaxed">
                    {activeKeyword.explanation}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#697080] leading-relaxed">
                <strong>Strict Authenticity Rule:</strong> Qorbiq AI never suggests required keywords or injects unverified claims. Customers always decide their own authentic words, and relevant language does not guarantee Google rankings.
              </p>
            </div>

            {/* Customer Feedback & Trust Visual */}
            <div className="growth-card-right lg:col-span-5 rounded-2xl bg-[#FFFFFF] border border-[#E9EAF0] p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5145D9]">
                  Customer Trust Foundation
                </span>
                <h4 className="text-[19px] font-semibold tracking-[-0.02em] text-[#111318]">
                  Observational Insights Without Manipulation
                </h4>
                <p className="text-[13px] text-[#697080] leading-relaxed">
                  Your dashboard aggregates recurring customer themes per shop automatically — helping you spot what delights guests without altering anyone&apos;s authentic review.
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-4 space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#697080]">
                  Sample Customer Highlights Detected
                </div>
                <div className="flex flex-wrap gap-2">
                  {KEYWORD_HIGHLIGHTS.map((kw) => (
                    <button
                      key={kw.id}
                      type="button"
                      onClick={() => setActiveKeywordId(kw.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                        activeKeywordId === kw.id
                          ? 'bg-[#5145D9] text-white border-[#5145D9]'
                          : 'bg-white text-[#111318] border-[#E9EAF0] hover:border-[#5145D9]/40'
                      }`}
                    >
                      {kw.phrase}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Google Business Profile Benefit Cards */}
        <div className="gbp-benefits-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {GBP_BENEFITS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.num}
                className="gbp-benefit-card qorbiq-card-lift rounded-[22px] bg-[#FFFFFF] border border-[#E9EAF0] p-6 flex flex-col justify-between space-y-5 shadow-[0_10px_28px_rgba(17,19,24,0.03)]"
              >
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-xl ${item.accent} flex items-center justify-center`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-[#697080]">{item.num}</span>
                </div>
                <div className="space-y-2">
                  <h3 className="text-[13px] font-bold tracking-[0.04em] text-[#111318] uppercase">
                    {item.title}
                  </h3>
                  <p className="text-[13px] text-[#697080] leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
