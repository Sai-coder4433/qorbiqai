import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';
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
    reviewInput: '"काउंटर पर अच्छा व्यवहार, साफ माहौल और तेज़ बिलिंग।"',
    reviewDraft:
      'काउंटर पर स्टाफ का व्यवहार बहुत अच्छा रहा, साफ-सुथरी जगह और तेज़ बिलिंग से पूरा अनुभव सहज रहा।'
  }
};

export const LandingPage: React.FC = () => {
  const [lang, setLang] = useState<LandingLang>('en');
  const heroSectionRef = useRef<HTMLElement>(null);
  const quickRotateX = useRef<((val: number) => void) | null>(null);
  const quickRotateY = useRef<((val: number) => void) | null>(null);

  useEffect(() => {
    document.title = 'Qorbiq AI — QR, NFC & AI Google Review SaaS';
  }, []);

  useEffect(() => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;

    const mm = gsap.matchMedia();

    // Desktop (1024px+): Immediate arrival choreography where all 4 product boxes animate in from distinct directions and settle into their grid positions
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const stage = heroEl.querySelector('.hero-3d-stage');
      if (stage && window.matchMedia('(pointer: fine)').matches) {
        quickRotateX.current = gsap.quickTo(stage, 'rotateX', { duration: 0.45, ease: 'power3.out' });
        quickRotateY.current = gsap.quickTo(stage, 'rotateY', { duration: 0.45, ease: 'power3.out' });
      }

      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      intro
        .fromTo('.hero-eyebrow', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.38, clearProps: 'transform,opacity' })
        .fromTo('.hero-line-word', { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.52, stagger: 0.09, clearProps: 'transform,opacity' }, '-=0.2')
        .fromTo('.hero-sub', { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.42, clearProps: 'transform,opacity' }, '-=0.28')
        .fromTo('.hero-cta', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.38, stagger: 0.07, clearProps: 'transform,opacity' }, '-=0.24')
        .fromTo(
          '.hero-dashboard-card',
          { x: -48, y: -28, scale: 0.9, rotateY: -10, opacity: 0 },
          { x: 0, y: 0, scale: 1, rotateY: 0, opacity: 1, duration: 0.65, clearProps: 'transform,opacity' },
          0.16
        )
        .fromTo(
          '.hero-qr-card',
          { x: -56, y: 10, scale: 0.9, rotateY: -8, opacity: 0 },
          { x: 0, y: 0, scale: 1, rotateY: 0, opacity: 1, duration: 0.62, clearProps: 'transform,opacity' },
          0.28
        )
        .fromTo(
          '.hero-nfc-stand',
          { x: -24, y: 48, scale: 0.88, rotateX: 14, opacity: 0 },
          { x: 0, y: 0, scale: 1, rotateX: 0, opacity: 1, duration: 0.66, clearProps: 'transform,opacity' },
          0.4
        )
        .fromTo(
          '.hero-phone',
          { x: 56, y: 26, scale: 0.9, rotateY: 12, opacity: 0 },
          { x: 0, y: 0, scale: 1, rotateY: 0, opacity: 1, duration: 0.72, clearProps: 'transform,opacity' },
          0.24
        );
    });

    // Mobile & Tablet (< 1024px): Immediate copy entrance + directional entrance as each hero box enters view, settling cleanly in place
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const mobileIntro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      mobileIntro
        .fromTo('.hero-eyebrow', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35, clearProps: 'transform,opacity' })
        .fromTo('.hero-line-word', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.08, clearProps: 'transform,opacity' }, '-=0.2')
        .fromTo('.hero-sub, .hero-cta', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.06, clearProps: 'transform,opacity' }, '-=0.25');

      const boxAnimations = [
        { sel: '.hero-dashboard-card', x: -28, y: 18 },
        { sel: '.hero-qr-card', x: 28, y: 18 },
        { sel: '.hero-nfc-stand', x: -24, y: 24 },
        { sel: '.hero-phone', x: 24, y: 28 }
      ];

      boxAnimations.forEach(({ sel, x, y }, idx) => {
        const el = heroEl.querySelector(sel);
        if (!el) return;
        gsap.fromTo(
          el,
          { x, y, scale: 0.92, opacity: 0 },
          {
            x: 0,
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.55,
            delay: idx * 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 98%',
              once: true,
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
      <section
        ref={heroSectionRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative bg-[#FFFFFF] border-b border-[#E9EAF0] lg:min-h-[calc(100vh-4rem)] lg:overflow-hidden flex items-center pt-8 pb-12 sm:pt-10 sm:pb-16 lg:py-10 px-4 sm:px-6 lg:px-8"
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
            </div>

            <div className="hero-3d-intro lg:col-span-7 min-w-0">
              <Hero3DComposition
                reviewInputText={copy.reviewInput}
                reviewDraftText={copy.reviewDraft}
              />
            </div>
          </div>
      </section>

      <Suspense fallback={<div className="py-20 text-center text-xs text-[#697080]">Loading platform experience...</div>}>
        <LandingBelowFold />
        <PublicFooter />
      </Suspense>
    </div>
  );
};
