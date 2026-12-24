import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  MapPin,
  MessageSquareText,
  QrCode,
  Radio,
  ShieldCheck,
  Star
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface BenefitCard {
  num: string;
  tag: string;
  shortLabel: string;
  title: string;
  description: string;
  footerNote: string;
  icon: React.ComponentType<{ className?: string }>;
  specimen: React.ReactNode;
}

const BENEFIT_CARDS: BenefitCard[] = [
  {
    num: '01',
    tag: 'BUILD CUSTOMER TRUST',
    shortLabel: 'Trust',
    title: 'Build Trust, One Review at a Time.',
    description:
      'Genuine customer experiences help new customers feel more confident about choosing your business.',
    footerNote: 'Credible social proof from real visits',
    icon: ShieldCheck,
    specimen: (
      <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3 sm:p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-500" />
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-2.5 h-2.5" />
            <span>Customer-Posted</span>
          </span>
        </div>
        <p className="text-[11px] sm:text-[12.5px] text-[#111318] leading-snug font-medium">
          &ldquo;Helpful desk staff, clean store ambience, and smooth billing made our visit pleasant.&rdquo;
        </p>
      </div>
    )
  },
  {
    num: '02',
    tag: 'BUSINESS DISCOVERY',
    shortLabel: 'Discovery',
    title: 'Help Customers Understand What You Offer.',
    description:
      'Relevant details in genuine reviews give people a clearer picture of your products and services.',
    footerNote: 'Clarity across Google Search & Maps',
    icon: Compass,
    specimen: (
      <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3 sm:p-3.5 space-y-2">
        <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#302A91]">
            <MapPin className="w-3.5 h-3.5 text-[#5145D9]" />
            <span>Google Search &amp; Maps Context</span>
          </span>
          <span className="text-[#697080]">Genuine visitor words</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['Product Quality', 'Clean Ambience', 'Attentive Staff', 'Prompt Service'].map((chip) => (
            <span
              key={chip}
              className="px-2 py-0.5 rounded-lg bg-white border border-[#E9EAF0] text-[10px] sm:text-[11px] font-medium text-[#111318]"
            >
              {chip}
            </span>
          ))}
        </div>
      </div>
    )
  },
  {
    num: '03',
    tag: 'CUSTOMER INSIGHTS',
    shortLabel: 'Insights',
    title: 'Understand What Customers Value.',
    description:
      'Learn from customer feedback and identify what your business is doing well.',
    footerNote: 'Clear patterns across your shop feedback',
    icon: MessageSquareText,
    specimen: (
      <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-3 sm:p-3.5 space-y-1.5">
        {[
          { label: 'Service & Hospitality', width: '86%', tone: 'bg-[#5145D9]' },
          { label: 'Cleanliness & Ambience', width: '74%', tone: 'bg-[#7A71E8]' },
          { label: 'Billing & Convenience', width: '62%', tone: 'bg-[#A9A2FF]' }
        ].map((row) => (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#111318] font-medium">
              <span>{row.label}</span>
              <span className="text-[9px] sm:text-[10px] text-[#697080]">Customer theme</span>
            </div>
            <div className="h-1.5 rounded-full bg-white border border-[#E9EAF0] overflow-hidden">
              <div className={`h-full rounded-full ${row.tone}`} style={{ width: row.width }} />
            </div>
          </div>
        ))}
      </div>
    )
  },
  {
    num: '04',
    tag: 'CONSISTENT FEEDBACK',
    shortLabel: 'Feedback',
    title: 'Make Sharing Feedback Easier.',
    description:
      'Give customers a simple way to access your review experience through QR codes and NFC.',
    footerNote: 'One permanent counter flow',
    icon: QrCode,
    specimen: (
      <div className="rounded-xl bg-[#0B0B0F] text-white p-3 sm:p-3.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF] shrink-0">
            <Radio className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] sm:text-[12px] font-semibold text-white truncate">Tap NFC Stand or Scan QR</div>
            <div className="text-[10px] font-mono text-[#A9A2FF] truncate">qorbiqai.com/r/yourshop</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 text-[10px] font-semibold text-white shrink-0">
          <span>Google</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </span>
      </div>
    )
  }
];

export const GrowthSignalsSection: React.FC = () => {
  const trackRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const handleStepSelect = (idx: number) => {
    const trackEl = trackRef.current;
    if (!trackEl) return;
    const rect = trackEl.getBoundingClientRect();
    const trackTop = rect.top + window.scrollY;
    const totalScrollable = Math.max(0, trackEl.offsetHeight - window.innerHeight);
    if (totalScrollable <= 0) return;

    const targetRatios = [0.12, 0.38, 0.65, 0.9];
    const targetY = trackTop - 64 + totalScrollable * (targetRatios[idx] ?? 0);
    window.scrollTo({ top: Math.round(targetY), behavior: 'smooth' });
  };

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const mm = gsap.matchMedia();

    // 1. Desktop & Laptop (1024px+): Editorial split presentation, one active card at a time.
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.growth-benefit-card', trackEl);
      if (cards.length !== 4) return;

      gsap.set(cards, {
        opacity: 0,
        y: 36,
        scale: 0.97,
        rotateX: 3.5,
        transformPerspective: 1200,
        transformOrigin: 'center center'
      });

      const masterTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackEl,
          start: 'top 66%',
          end: 'bottom bottom',
          scrub: 0.5,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
            }
            const t = self.progress * 4;
            const nextIdx = t < 1.25 ? 0 : t < 2.15 ? 1 : t < 3.05 ? 2 : 3;
            setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
          }
        }
      });

      masterTl.fromTo(
        '.growth-header-col',
        { y: 16, opacity: 0.4 },
        { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' },
        0
      );

      // CARD 01 (0.06 -> 1.24)
      masterTl
        .fromTo(
          cards[0],
          { y: 36, opacity: 0, scale: 0.97, rotateX: 3.5 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.42, ease: 'power2.out' },
          0.06
        )
        .to(cards[0], { y: 0, opacity: 1, duration: 0.5, ease: 'none' }, 0.48)
        .to(
          cards[0],
          { y: -32, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          0.98
        );

      // CARD 02 (1.24 -> 2.14)
      masterTl
        .fromTo(
          cards[1],
          { y: 36, opacity: 0, scale: 0.97, rotateX: 3.5 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.28, ease: 'power2.out' },
          1.24
        )
        .to(cards[1], { y: 0, opacity: 1, duration: 0.36, ease: 'none' }, 1.52)
        .to(
          cards[1],
          { y: -32, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          1.88
        );

      // CARD 03 (2.14 -> 3.04)
      masterTl
        .fromTo(
          cards[2],
          { y: 36, opacity: 0, scale: 0.97, rotateX: 3.5 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.28, ease: 'power2.out' },
          2.14
        )
        .to(cards[2], { y: 0, opacity: 1, duration: 0.36, ease: 'none' }, 2.42)
        .to(
          cards[2],
          { y: -32, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          2.78
        );

      // CARD 04 (3.04 -> 4.00)
      masterTl
        .fromTo(
          cards[3],
          { y: 36, opacity: 0, scale: 0.97, rotateX: 3.5 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.32, ease: 'power2.out' },
          3.04
        )
        .to(cards[3], { y: 0, opacity: 1, duration: 0.64, ease: 'none' }, 3.36);

      ScrollTrigger.refresh();
    });

    // 2. SIGNATURE MOBILE & TABLET STACKED-CARD STORYTELLING (< 1024px)
    // Card 01 enters cleanly -> Card 02 slides up over it while Card 01 recedes smoothly behind -> Card 03 -> Card 04.
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.growth-benefit-card', trackEl);
      if (cards.length !== 4) return;

      cards.forEach((c, idx) => {
        gsap.set(c, {
          zIndex: (idx + 1) * 10,
          transformPerspective: 1000,
          transformOrigin: 'center top',
          y: idx === 0 ? 0 : 48,
          scale: idx === 0 ? 1 : 0.94,
          opacity: idx === 0 ? 1 : 0
        });
      });

      const mobileStackTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackEl,
          start: 'top 72px',
          end: 'bottom bottom',
          scrub: 0.45,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
            }
            const t = self.progress * 4;
            const nextIdx = t < 1.0 ? 0 : t < 2.0 ? 1 : t < 3.0 ? 2 : 3;
            setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
          }
        }
      });

      // Beat 0: Card 01 holds settled and 100% readable cleanly across 0 -> 0.88
      mobileStackTl
        .to(cards[0], { y: 0, scale: 1, opacity: 1, duration: 0.88, ease: 'none' }, 0)

        // Beat 1: Card 02 rises from below while Card 01 shifts subtly behind (0.88 -> 1.38)
        .to(cards[0], { y: -12, scale: 0.94, opacity: 0.35, duration: 0.5, ease: 'power2.inOut' }, 0.88)
        .fromTo(
          cards[1],
          { y: 48, scale: 0.94, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
          0.88
        )
        .to(cards[1], { y: 0, scale: 1, opacity: 1, duration: 0.54, ease: 'none' }, 1.38)

        // Beat 2: Card 03 enters while Card 02 steps behind and Card 01 clears (1.92 -> 2.42)
        .to(cards[0], { y: -22, scale: 0.9, opacity: 0, duration: 0.4, ease: 'power2.inOut' }, 1.92)
        .to(cards[1], { y: -12, scale: 0.94, opacity: 0.35, duration: 0.5, ease: 'power2.inOut' }, 1.92)
        .fromTo(
          cards[2],
          { y: 48, scale: 0.94, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
          1.92
        )
        .to(cards[2], { y: 0, scale: 1, opacity: 1, duration: 0.54, ease: 'none' }, 2.42)

        // Beat 3: Card 04 enters while Card 03 steps behind and holds readable cleanly before release (2.96 -> 4.00)
        .to(cards[1], { y: -22, scale: 0.9, opacity: 0, duration: 0.4, ease: 'power2.inOut' }, 2.96)
        .to(cards[2], { y: -12, scale: 0.94, opacity: 0.35, duration: 0.5, ease: 'power2.inOut' }, 2.96)
        .fromTo(
          cards[3],
          { y: 48, scale: 0.94, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'power2.out' },
          2.96
        )
        .to(cards[3], { y: 0, scale: 1, opacity: 1, duration: 0.54, ease: 'none' }, 3.46);

      ScrollTrigger.refresh();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="growth-signals"
      ref={trackRef}
      className="relative bg-[#F5F7FA] border-b border-[#E9EAF0] motion-safe:h-[290vh] lg:motion-safe:h-[310vh] motion-reduce:h-auto"
    >
      <div className="motion-safe:sticky motion-safe:top-16 motion-safe:h-[calc(100vh-4rem)] motion-safe:min-h-[500px] flex items-center py-3 sm:py-10 lg:py-6 px-4 sm:px-6 lg:px-8 overflow-x-clip">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-7 lg:gap-12 xl:gap-16 items-center">
          {/* Editorial Heading & Step Indicator */}
          <div className="growth-header-col lg:col-span-5 space-y-2.5 sm:space-y-5">
            <div className="space-y-1.5 sm:space-y-3.5">
              <span className="inline-block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
                Business Growth &amp; Benefits
              </span>
              <h2 className="text-[1.35rem] sm:text-[2.1rem] lg:text-[2.75rem] xl:text-[3.05rem] font-medium tracking-[-0.03em] text-[#111318] leading-[1.1]">
                Your Reviews Are More Than Feedback.{' '}
                <span className="text-[#5145D9]">They&apos;re Growth Signals.</span>
              </h2>
              <p className="text-[12.5px] sm:text-[15.5px] lg:text-[16.5px] text-[#697080] leading-[1.45] sm:leading-[1.65] max-w-lg">
                Every genuine customer review helps your business build credibility, communicate what makes it different and strengthen its presence across Google Search and Maps.
              </p>
            </div>

            {/* Unified Interactive 4-Step Indicator Rail (Both Mobile & Desktop) */}
            <div className="motion-reduce:hidden pt-1.5 sm:pt-3 space-y-1.5 sm:space-y-2 max-w-md border-t border-[#E9EAF0]">
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {BENEFIT_CARDS.map((card, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={card.num}
                      type="button"
                      onClick={() => handleStepSelect(idx)}
                      className="text-left space-y-0.5 cursor-pointer group focus:outline-none py-1"
                    >
                      <div
                        className={`text-[10px] font-mono font-semibold transition-colors ${
                          isActive ? 'text-[#5145D9]' : 'text-[#697080]/70 group-hover:text-[#5145D9]'
                        }`}
                      >
                        {card.num}
                      </div>
                      <div
                        className={`text-[11px] sm:text-[12px] font-medium transition-colors truncate ${
                          isActive
                            ? 'text-[#111318] font-semibold'
                            : 'text-[#697080] group-hover:text-[#111318]'
                        }`}
                      >
                        {card.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="h-[2px] w-full bg-[#E9EAF0] rounded-full overflow-hidden">
                <div
                  ref={progressBarRef}
                  className="h-full w-full origin-left bg-[#5145D9] rounded-full"
                  style={{ transform: 'scaleX(0.06)' }}
                />
              </div>
            </div>
          </div>

          {/* Bounded Layered Card Stage:
              - Motion-safe: Stacked layer stage controlled cleanly by scroll progress on Mobile & Desktop
              - Reduced-motion: Clean static 2x2 grid */}
          <div className="lg:col-span-7 flex justify-center lg:justify-end">
            <div className="w-full max-w-[540px] lg:max-w-[590px] motion-reduce:max-w-none motion-reduce:grid motion-reduce:grid-cols-1 motion-reduce:sm:grid-cols-2 motion-reduce:gap-5 motion-safe:relative motion-safe:h-[290px] sm:motion-safe:h-[350px] lg:motion-safe:h-[390px] xl:motion-safe:h-[400px]">
              {BENEFIT_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.num}
                    className="growth-benefit-card motion-safe:absolute motion-safe:inset-0 w-full rounded-[20px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_20px_50px_rgba(17,19,24,0.06)] p-4 sm:p-7 lg:p-8 flex flex-col justify-between gap-2.5 sm:gap-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] sm:text-[11px] font-mono font-semibold text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-md shrink-0">
                          {card.num}
                        </span>
                        <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-[#697080] truncate">
                          {card.tag}
                        </span>
                      </div>
                      <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] text-[#5145D9] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="space-y-1.5 sm:space-y-2">
                      <h3 className="text-[18px] sm:text-[22px] lg:text-[25px] font-medium tracking-[-0.025em] text-[#111318] leading-[1.2]">
                        {card.title}
                      </h3>
                      <p className="text-[13px] sm:text-[15px] text-[#697080] leading-[1.5] sm:leading-[1.6]">
                        {card.description}
                      </p>
                    </div>

                    <div>{card.specimen}</div>

                    <div className="pt-2.5 sm:pt-3 border-t border-[#E9EAF0] flex items-center justify-between text-[11px] sm:text-[12px] text-[#697080]">
                      <span className="truncate pr-2">{card.footerNote}</span>
                      <span className="font-mono text-[10px] sm:text-[11px] text-[#111318]/60 shrink-0">
                        {card.num} / 04
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
