import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Compass, MessageSquareText, QrCode, ShieldCheck } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface BenefitCard {
  num: string;
  tag: string;
  shortLabel: string;
  title: string;
  description: string;
  footerNote: string;
  icon: React.ComponentType<{ className?: string }>;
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
    icon: ShieldCheck
  },
  {
    num: '02',
    tag: 'BUSINESS DISCOVERY',
    shortLabel: 'Discovery',
    title: 'Help Customers Understand What You Offer.',
    description:
      'Relevant details in genuine reviews give people a clearer picture of your products and services.',
    footerNote: 'Clarity across Google Search & Maps',
    icon: Compass
  },
  {
    num: '03',
    tag: 'CUSTOMER INSIGHTS',
    shortLabel: 'Insights',
    title: 'Understand What Customers Value.',
    description:
      'Learn from customer feedback and identify what your business is doing well.',
    footerNote: 'Actionable patterns across feedback',
    icon: MessageSquareText
  },
  {
    num: '04',
    tag: 'CONSISTENT FEEDBACK',
    shortLabel: 'Feedback',
    title: 'Make Sharing Feedback Easier.',
    description:
      'Give customers a simple way to access your review experience through QR codes and NFC.',
    footerNote: 'Seamless QR & NFC access',
    icon: QrCode
  }
];

export const GrowthSignalsSection: React.FC = () => {
  const trackRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const mm = gsap.matchMedia();

    // 1. Desktop (1024px+): Single master ScrollTrigger on deterministic CSS sticky track.
    // Strictly one card at a time enters from below, settles, holds readable, and exits upward
    // before the next card starts entering — preventing any overlap or self-covering.
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.growth-benefit-card', trackEl);
      if (cards.length !== 4) return;

      gsap.set('.growth-header-col', { opacity: 1, y: 0 });
      gsap.set(cards, {
        opacity: 0,
        y: 44,
        scale: 0.96,
        rotateX: 4,
        transformPerspective: 1200,
        transformOrigin: 'center center'
      });

      const masterTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackEl,
          start: 'top 66%',
          end: 'bottom bottom',
          scrub: 0.55,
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

      // Subtle header entrance right as section arrives
      masterTl.fromTo(
        '.growth-header-col',
        { y: 20, opacity: 0.35 },
        { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' },
        0
      );

      // CARD 01 (0.08 -> 1.24): Completes entrance right as sticky locks, holds crisp, exits before 02
      masterTl
        .fromTo(
          cards[0],
          { y: 44, opacity: 0, scale: 0.96, rotateX: 4 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.42, ease: 'power2.out' },
          0.08
        )
        .to(cards[0], { y: 0, opacity: 1, duration: 0.48, ease: 'none' }, 0.5)
        .to(
          cards[0],
          { y: -38, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          0.98
        );

      // CARD 02 (1.24 -> 2.14): Enters cleanly only after Card 01 reaches opacity 0
      masterTl
        .fromTo(
          cards[1],
          { y: 44, opacity: 0, scale: 0.96, rotateX: 4 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.28, ease: 'power2.out' },
          1.24
        )
        .to(cards[1], { y: 0, opacity: 1, duration: 0.36, ease: 'none' }, 1.52)
        .to(
          cards[1],
          { y: -38, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          1.88
        );

      // CARD 03 (2.14 -> 3.04): Enters cleanly after Card 02 clears
      masterTl
        .fromTo(
          cards[2],
          { y: 44, opacity: 0, scale: 0.96, rotateX: 4 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.28, ease: 'power2.out' },
          2.14
        )
        .to(cards[2], { y: 0, opacity: 1, duration: 0.36, ease: 'none' }, 2.42)
        .to(
          cards[2],
          { y: -38, opacity: 0, scale: 0.97, rotateX: -3, duration: 0.26, ease: 'power2.in' },
          2.78
        );

      // CARD 04 (3.04 -> 4.00): Enters cleanly and stays crisp & readable to section exit
      masterTl
        .fromTo(
          cards[3],
          { y: 44, opacity: 0, scale: 0.96, rotateX: 4 },
          { y: 0, opacity: 1, scale: 1, rotateX: 0, duration: 0.32, ease: 'power2.out' },
          3.04
        )
        .to(cards[3], { y: 0, opacity: 1, duration: 0.64, ease: 'none' }, 3.36);

      ScrollTrigger.refresh();
    });

    // 2. Tablet & Mobile (< 1024px): Natural vertical sequence with gentle reversible entrances (no pinning)
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.growth-benefit-card', trackEl);
      cards.forEach((card) => {
        gsap.fromTo(
          card,
          { y: 24, opacity: 0.25, scale: 0.985 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.45,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: card,
              start: 'top 92%',
              toggleActions: 'play none none reverse'
            }
          }
        );
      });
      ScrollTrigger.refresh();
    });

    return () => mm.revert();
  }, []);

  return (
    <section
      id="growth-signals"
      ref={trackRef}
      className="relative bg-[#FAFAFC] border-b border-[#E9EAF0] lg:motion-safe:h-[310vh] motion-reduce:h-auto"
    >
      <div className="lg:motion-safe:sticky lg:motion-safe:top-16 lg:motion-safe:h-[calc(100vh-4rem)] lg:motion-safe:min-h-[580px] flex items-center py-20 sm:py-24 lg:motion-safe:py-0 px-4 sm:px-6 lg:px-8 overflow-x-clip">
        <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          {/* Left Editorial Story Anchor */}
          <div className="growth-header-col lg:col-span-5 space-y-6">
            <div className="space-y-4">
              <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
                Business Growth &amp; Benefits
              </span>
              <h2 className="text-[clamp(2rem,3.6vw,3.15rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.1]">
                Your Reviews Are More Than Feedback.{' '}
                <span className="text-[#5145D9]">They&apos;re Growth Signals.</span>
              </h2>
              <p className="text-[15px] sm:text-[17px] text-[#697080] leading-[1.68] max-w-lg">
                Every genuine customer review helps your business build credibility, communicate what makes it different and strengthen its presence across Google Search and Maps.
              </p>
            </div>

            {/* Minimal Desktop Step Rail & Progress Hairline */}
            <div className="hidden lg:motion-safe:block pt-4 space-y-3 max-w-md border-t border-[#E9EAF0]">
              <div className="grid grid-cols-4 gap-2">
                {BENEFIT_CARDS.map((card, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <div key={card.num} className="space-y-0.5">
                      <div
                        className={`text-[10px] font-mono font-semibold transition-colors ${
                          isActive ? 'text-[#5145D9]' : 'text-[#697080]/70'
                        }`}
                      >
                        {card.num}
                      </div>
                      <div
                        className={`text-[12px] font-medium transition-colors ${
                          isActive ? 'text-[#111318] font-semibold' : 'text-[#697080]'
                        }`}
                      >
                        {card.shortLabel}
                      </div>
                    </div>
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

          {/* Right Presentation Stage: Desktop = 1 Card at a Time | Tablet/Mobile = Natural Vertical Stack */}
          <div className="lg:col-span-7 flex justify-center lg:justify-end">
            <div className="w-full motion-reduce:grid motion-reduce:grid-cols-1 motion-reduce:sm:grid-cols-2 motion-reduce:gap-5 motion-safe:flex motion-safe:flex-col motion-safe:gap-5 motion-safe:lg:block motion-safe:lg:relative motion-safe:lg:w-full motion-safe:lg:max-w-[560px] motion-safe:lg:h-[330px]">
              {BENEFIT_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.num}
                    className="growth-benefit-card motion-safe:lg:absolute motion-safe:lg:inset-0 w-full rounded-[20px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_20px_50px_rgba(17,19,24,0.05)] p-7 sm:p-9 flex flex-col justify-between space-y-6"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] font-mono font-semibold text-[#5145D9]">
                          CARD {card.num}
                        </span>
                        <span className="text-[#E9EAF0]">—</span>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#697080]">
                          {card.tag}
                        </span>
                      </div>
                      <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] text-[#5145D9] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-[22px] sm:text-[26px] font-medium tracking-[-0.025em] text-[#111318] leading-[1.2]">
                        {card.title}
                      </h3>
                      <p className="text-[15px] sm:text-[16px] text-[#697080] leading-[1.65]">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#E9EAF0] flex items-center justify-between text-[12px] text-[#697080]">
                      <span>{card.footerNote}</span>
                      <span className="font-mono text-[11px] text-[#111318]/60">{card.num} / 04</span>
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
