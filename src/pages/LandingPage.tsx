import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../components/public/PublicNavbar.tsx';
import { Hero3DComposition } from '../components/public/Hero3DComposition.tsx';

gsap.registerPlugin(ScrollTrigger);

const LandingBelowFold = lazy(() =>
  import('../components/public/LandingBelowFold.tsx').then((m) => ({ default: m.LandingBelowFold }))
);
const PublicFooter = lazy(() =>
  import('../components/public/PublicFooter.tsx').then((m) => ({ default: m.PublicFooter }))
);

type LandingLang = 'en' | 'mr' | 'hi';

const HERO_CONTENT: Record<
  LandingLang,
  {
    eyebrow: string;
    lines: [string, string];
    sub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trust: string;
    reviewInput: string;
    reviewDraft: string;
  }
> = {
  en: {
    eyebrow: 'QR · NFC · AI Review Infrastructure',
    lines: ['Turn Every Customer', 'Experience Into Growth.'],
    sub: 'Collect genuine customer feedback, simplify Google review sharing and understand what your customers think — all through one intelligent platform.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore How It Works',
    trust: 'Customers write from real visits and post directly on Google.',
    reviewInput: '"Friendly guidance at the desk, neat display, and quick billing."',
    reviewDraft:
      'Attentive counter assistance, tidy showroom, and clear billing made our visit smooth and effortless.'
  },
  mr: {
    eyebrow: 'QR · NFC · AI रिव्ह्यू प्रणाली',
    lines: ['प्रत्येक ग्राहक अनुभव', 'बदला खऱ्या वाढीत.'],
    sub: 'ग्राहकांचा अस्सल अभिप्राय गोळा करा, Google रिव्ह्यू शेअरिंग सोपे करा आणि तुमच्या ग्राहकांना काय आवडते ते समजून घ्या — एकाच स्मार्ट प्लॅटफॉर्मवरून.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore How It Works',
    trust: 'ग्राहक स्वतःच्या खऱ्या अनुभवातून लिहितात आणि थेट Google वर पोस्ट करतात.',
    reviewInput: '"काउंटरवर छान मार्गदर्शन, स्वच्छ जागा आणि वेगवान बिलिंग."',
    reviewDraft:
      'काउंटरवरील स्टाफचे सहकार्य उत्तम होते, स्वच्छ वातावरण आणि जलद बिलिंगमुळे आमचा अनुभव खूप चांगला राहिला.'
  },
  hi: {
    eyebrow: 'QR · NFC · AI रिव्यू प्लेटफ़ॉर्म',
    lines: ['हर ग्राहक अनुभव को', 'बदलें असली विकास में।'],
    sub: 'ग्राहकों की वास्तविक प्रतिक्रिया जुटाएं, Google रिव्यू शेयर करना आसान बनाएं और समझें कि ग्राहक क्या पसंद करते हैं — एक ही स्मार्ट प्लेटफ़ॉर्म से।',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore How It Works',
    trust: 'ग्राहक अपने वास्तविक अनुभव से लिखते हैं और सीधे Google पर पोस्ट करते हैं।',
    reviewInput: '"काउंटर पर अच्छा व्यवहार, साफ माहौल और तेज़ बिलिंग।"',
    reviewDraft:
      'काउंटर पर स्टाफ का व्यवहार बहुत अच्छा रहा, साफ-सुथरी जगह और तेज़ बिलिंग से पूरा अनुभव सहज रहा।'
  }
};

export const LandingPage: React.FC = () => {
  const [lang, setLang] = useState<LandingLang>('en');
  const heroTrackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const quickRotateX = useRef<((val: number) => void) | null>(null);
  const quickRotateY = useRef<((val: number) => void) | null>(null);

  useEffect(() => {
    document.title = 'Qorbiq AI — QR, NFC & AI Google Review SaaS';
  }, []);

  useEffect(() => {
    const trackEl = heroTrackRef.current;
    if (!trackEl) return;

    const mm = gsap.matchMedia();

    // Desktop (1024px+): Single master ScrollTrigger on deterministic CSS sticky track (175vh)
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const stage = trackEl.querySelector('.hero-3d-stage');
      if (stage && window.matchMedia('(pointer: fine)').matches) {
        quickRotateX.current = gsap.quickTo(stage, 'rotateX', { duration: 0.45, ease: 'power3.out' });
        quickRotateY.current = gsap.quickTo(stage, 'rotateY', { duration: 0.45, ease: 'power3.out' });
      }

      // STAGE 1: Ordered cinematic entrance
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      intro
        .fromTo('.hero-eyebrow', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, clearProps: 'transform,opacity' })
        .fromTo('.hero-line-word', { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.1, clearProps: 'transform,opacity' }, '-=0.2')
        .fromTo('.hero-sub', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, clearProps: 'transform,opacity' }, '-=0.3')
        .fromTo('.hero-cta', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.08, clearProps: 'transform,opacity' }, '-=0.25')
        .fromTo('.hero-trust', { opacity: 0 }, { opacity: 1, duration: 0.35, clearProps: 'opacity' }, '-=0.15')
        .fromTo('.hero-phone', { y: 20, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.55, clearProps: 'transform,opacity' }, '-=0.45')
        .fromTo('.hero-dashboard-card', { y: -16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, clearProps: 'transform,opacity' }, '-=0.35')
        .fromTo('.hero-qr-card', { x: 18, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, clearProps: 'transform,opacity' }, '-=0.3')
        .fromTo('.hero-nfc-stand', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, clearProps: 'transform,opacity' }, '-=0.3');

      // STAGES 2 -> 3: Scrubbed scroll composition refinement & natural transition into Section 02
      const scrollTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackEl,
          start: 'top 64px',
          end: 'bottom bottom',
          scrub: 0.65,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.08, self.progress)})`;
            }
          }
        }
      });

      scrollTl
        .to('.hero-phone', { scale: 1.03, rotateY: -2, duration: 0.55, ease: 'power1.inOut' }, 0)
        .to('.hero-nfc-stand', { y: -8, rotateY: 4, duration: 0.55, ease: 'power1.inOut' }, 0)
        .to('.hero-dashboard-card, .hero-qr-card', { y: -6, duration: 0.55, ease: 'power1.inOut' }, 0)
        .to('.hero-copy-col', { y: -18, opacity: 0.72, duration: 0.45, ease: 'power1.in' }, 0.55)
        .to('.hero-3d-wrapper', { y: -14, scale: 0.98, duration: 0.45, ease: 'power1.in' }, 0.55);
    });

    // Mobile & Tablet (< 1024px): Dedicated staged vertical choreography (immediate copy + card-by-card entrance)
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const mobileIntro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      mobileIntro
        .fromTo('.hero-eyebrow', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, clearProps: 'transform,opacity' })
        .fromTo('.hero-line-word', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.08, clearProps: 'transform,opacity' }, '-=0.2')
        .fromTo('.hero-sub, .hero-cta', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.06, clearProps: 'transform,opacity' }, '-=0.25');

      // Mobile Hero Visual elements animate into view smoothly when scrolled / mounted
      ['.hero-dashboard-card', '.hero-qr-card', '.hero-nfc-stand', '.hero-phone'].forEach((sel, idx) => {
        const el = trackEl.querySelector(sel);
        if (!el) return;
        gsap.fromTo(
          el,
          { y: 20, scale: 0.96, opacity: 0.3 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.45,
            delay: idx * 0.04,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 95%',
              toggleActions: 'play none none reverse',
              invalidateOnRefresh: true
            }
          }
        );
      });
    });

    return () => {
      quickRotateX.current = null;
      quickRotateY.current = null;
      mm.revert();
    };
  }, [lang]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (!quickRotateX.current || !quickRotateY.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    quickRotateX.current(ny * -4);
    quickRotateY.current(nx * 5);
  }, []);

  const handleMouseLeave = useCallback(() => {
    quickRotateX.current?.(0);
    quickRotateY.current?.(0);
  }, []);

  const copy = HERO_CONTENT[lang];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111318] flex flex-col overflow-x-clip selection:bg-[#F0EEFF] selection:text-[#302A91]">
      <PublicNavbar activePage="home" />

      {/* ================================================================= */}
      {/* SECTION 01: PRODUCT-LED HERO                                      */}
      {/* ================================================================= */}
      <div
        ref={heroTrackRef}
        className="relative lg:h-[175vh] bg-[#FFFFFF] border-b border-[#E9EAF0]"
      >
        <section
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="relative lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:min-h-[600px] lg:overflow-hidden flex items-center pt-8 pb-12 sm:pt-10 sm:pb-14 lg:py-4 px-4 sm:px-6 lg:px-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E9EAF040_1px,transparent_1px),linear-gradient(to_bottom,#E9EAF040_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_at_60%_35%,black_25%,transparent_80%)]"
          />

          <div className="relative max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="hero-copy-col lg:col-span-5 space-y-5 text-center lg:text-left min-w-0 z-10">
              <div className="hero-eyebrow flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EAF1FF] border border-[#5145D9]/15 text-[#302A91] text-[11px] font-semibold tracking-wide">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#5145D9]" />
                  <span>{copy.eyebrow}</span>
                </span>

                <div className="inline-flex items-center gap-0.5 rounded-full bg-white border border-[#E9EAF0] p-1 text-[11px] font-semibold shadow-2xs">
                  {[
                    { id: 'en' as const, label: 'EN' },
                    { id: 'mr' as const, label: 'मराठी' },
                    { id: 'hi' as const, label: 'हिंदी' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLang(item.id)}
                      className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                        lang === item.id
                          ? 'bg-[#F0EEFF] text-[#5145D9]'
                          : 'text-[#697080] hover:text-[#111318]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <h1 className="text-[clamp(2.1rem,4.2vw,4.1rem)] font-semibold tracking-[-0.035em] text-[#111318] leading-[1.06]">
                {copy.lines.map((line, idx) => (
                  <span key={`${lang}-${idx}`} className="block overflow-hidden pb-1">
                    <span
                      className={`hero-line-word inline-block ${
                        idx === 1 ? 'text-[#5145D9]' : ''
                      }`}
                    >
                      {line}
                    </span>
                  </span>
                ))}
              </h1>

              <p className="hero-sub text-[15px] sm:text-[17px] text-[#697080] max-w-lg mx-auto lg:mx-0 leading-[1.65] font-normal">
                {copy.sub}
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
                <Link
                  to="/signup"
                  className="hero-cta group w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-[15px] shadow-[0_14px_30px_rgba(81,69,217,0.22)] transition-[background-color,box-shadow] duration-200 flex items-center justify-center gap-2"
                >
                  <span>{copy.ctaPrimary}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
                <a
                  href="#how-it-works"
                  className="hero-cta w-full sm:w-auto px-7 py-3.5 rounded-full bg-white border border-[#E9EAF0] hover:border-[#5145D9]/35 hover:bg-[#F5F7FA] text-[#111318] font-semibold text-[15px] transition-colors flex items-center justify-center gap-2"
                >
                  <span>{copy.ctaSecondary}</span>
                </a>
              </div>

              <div className="hero-trust pt-1 flex items-center justify-center lg:justify-start gap-2 text-[12px] text-[#697080]">
                <ShieldCheck className="w-4 h-4 text-[#5145D9] shrink-0" />
                <span>{copy.trust}</span>
              </div>

              <div className="hidden lg:flex items-center gap-3 pt-1 max-w-xs">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#697080] whitespace-nowrap">
                  Scroll to explore
                </span>
                <div className="flex-1 h-1 rounded-full bg-[#E9EAF0] overflow-hidden">
                  <div
                    ref={progressBarRef}
                    className="h-full w-full origin-left rounded-full bg-[#5145D9]"
                    style={{ transform: 'scaleX(0.08)' }}
                  />
                </div>
              </div>
            </div>

            <div className="hero-3d-intro lg:col-span-7 min-w-0">
              <Hero3DComposition
                reviewInputText={copy.reviewInput}
                reviewDraftText={copy.reviewDraft}
              />
            </div>
          </div>
        </section>
      </div>

      <Suspense fallback={<div className="py-20 text-center text-xs text-[#697080]">Loading platform experience...</div>}>
        <LandingBelowFold />
        <PublicFooter />
      </Suspense>
    </div>
  );
};
