import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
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
    lines: [string, string, string];
    sub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trust: string;
    statementHeading: string;
    statementSub: string;
    reviewInput: string;
    reviewDraft: string;
  }
> = {
  en: {
    eyebrow: 'QR · NFC · AI Review Infrastructure',
    lines: ['Turn Every Customer', 'Experience Into', 'Your Next 5-Star Opportunity.'],
    sub: 'AI-powered reviews, QR and NFC technology designed to turn everyday customer experiences into stronger business relationships.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trust: 'Customers write from real visits and post directly on Google.',
    statementHeading: 'Every Review Is An Opportunity To Grow.',
    statementSub:
      'Qorbiq AI brings your physical customer experience and digital reputation together in one intelligent ecosystem.',
    reviewInput: '"Friendly guidance at the desk, neat display, and quick billing."',
    reviewDraft:
      'Attentive counter assistance, tidy showroom, and clear billing made our visit smooth and effortless.'
  },
  mr: {
    eyebrow: 'QR · NFC · AI रिव्ह्यू प्रणाली',
    lines: ['प्रत्येक ग्राहक', 'अनुभवाला बनवा तुमची', 'पुढची ५-स्टार संधी.'],
    sub: 'ग्राहकांचे दैनंदिन अनुभव मजबूत व्यावसायिक संबंधांमध्ये बदलण्यासाठी तयार केलेली AI-सक्षम रिव्ह्यू, QR आणि NFC प्रणाली.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trust: 'ग्राहक स्वतःच्या खऱ्या अनुभवातून लिहितात आणि थेट Google वर पोस्ट करतात.',
    statementHeading: 'प्रत्येक रिव्ह्यू ही वाढीची एक नवी संधी असते.',
    statementSub:
      'Qorbiq AI तुमचा प्रत्यक्ष दुकान अनुभव आणि डिजिटल प्रतिष्ठा एकाच बुद्धिमान व्यवस्थेत एकत्र आणते.',
    reviewInput: '"काउंटरवर छान मार्गदर्शन, स्वच्छ जागा आणि वेगवान बिलिंग."',
    reviewDraft:
      'काउंटरवरील स्टाफचे सहकार्य उत्तम होते, स्वच्छ वातावरण आणि जलद बिलिंगमुळे आमचा अनुभव खूप चांगला राहिला.'
  },
  hi: {
    eyebrow: 'QR · NFC · AI रिव्यू प्लेटफ़ॉर्म',
    lines: ['हर ग्राहक अनुभव', 'को बनाएं अपना अगला', '5-स्टार अवसर।'],
    sub: 'रोज़मर्रा के ग्राहक अनुभवों को मज़बूत व्यावसायिक रिश्तों में बदलने के लिए बनाई गई AI रिव्यू, QR और NFC तकनीक।',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trust: 'ग्राहक अपने वास्तविक अनुभव से लिखते हैं और सीधे Google पर पोस्ट करते हैं।',
    statementHeading: 'हर रिव्यू आगे बढ़ने का एक नया अवसर है।',
    statementSub:
      'Qorbiq AI आपके स्टोर के वास्तविक अनुभव और डिजिटल प्रतिष्ठा को एक बुद्धिमान सिस्टम में जोड़ता है।',
    reviewInput: '"काउंटर पर अच्छा व्यवहार, साफ माहौल और तेज़ बिलिंग।"',
    reviewDraft:
      'काउंटर पर स्टाफ का व्यवहार बहुत अच्छा रहा, साफ-सुथरी जगह और तेज़ बिलिंग से पूरा अनुभव सहज रहा।'
  }
};

export const LandingPage: React.FC = () => {
  const [lang, setLang] = useState<LandingLang>('en');
  const heroPinRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const quickRotateX = useRef<((val: number) => void) | null>(null);
  const quickRotateY = useRef<((val: number) => void) | null>(null);

  useEffect(() => {
    document.title = 'Qorbiq AI — QR, NFC & AI Google Review SaaS';
  }, []);

  useEffect(() => {
    const scopeEl = heroPinRef.current;
    if (!scopeEl) return;

    const mm = gsap.matchMedia();

    // 1. Desktop Cinematic 5-Phase Scrubbed & Pinned Choreography
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      // Smooth pointer tilt via gsap.quickTo (fine pointer only)
      const stage = scopeEl.querySelector('.hero-3d-stage');
      if (stage && window.matchMedia('(pointer: fine)').matches) {
        quickRotateX.current = gsap.quickTo(stage, 'rotateX', { duration: 0.45, ease: 'power3.out' });
        quickRotateY.current = gsap.quickTo(stage, 'rotateY', { duration: 0.45, ease: 'power3.out' });
      }

      // PHASE 1: Initial Hero Load Reveal
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      intro
        .from('.hero-eyebrow', { y: 18, opacity: 0, duration: 0.55 })
        .from('.hero-line-word', { y: 42, opacity: 0, duration: 0.75, stagger: 0.12 }, '-=0.35')
        .from('.hero-sub', { y: 20, opacity: 0, duration: 0.6 }, '-=0.4')
        .from('.hero-cta', { y: 18, opacity: 0, duration: 0.55, stagger: 0.08 }, '-=0.38')
        .from('.hero-trust', { opacity: 0, duration: 0.5 }, '-=0.25')
        .from('.hero-3d-wrapper', { opacity: 0, y: 24, duration: 0.8 }, '-=0.6');

      // PHASES 2 -> 5: Real User-Scroll Scrubbed Pinned Timeline
      const scrollTl = gsap.timeline({
        scrollTrigger: {
          trigger: scopeEl,
          start: 'top 64px',
          end: '+=185%',
          pin: true,
          scrub: 0.9,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
            }
          }
        }
      });

      // PHASE 2 (0.0 -> 0.36): Elements enter from different directions, scales & 3D angles
      scrollTl
        .fromTo(
          '.hero-nfc-stand',
          { y: 110, rotateX: 22, rotateY: -18, scale: 0.9, opacity: 0.45 },
          { y: 0, rotateX: 4, rotateY: 8, scale: 1, opacity: 1, duration: 0.36, ease: 'power2.out' },
          0
        )
        .fromTo(
          '.hero-phone',
          { x: 120, rotateY: -24, scale: 0.9, opacity: 0.65 },
          { x: 0, rotateY: -7, scale: 1, opacity: 1, duration: 0.36, ease: 'power2.out' },
          0
        )
        .fromTo(
          '.hero-qr-card',
          { x: -115, rotateZ: -10, opacity: 0 },
          { x: 0, rotateZ: -2, opacity: 1, duration: 0.32, ease: 'power2.out' },
          0.04
        )
        .fromTo(
          '.hero-ai-card',
          { y: -95, rotateX: -14, opacity: 0 },
          { y: 0, rotateX: 0, opacity: 1, duration: 0.32, ease: 'power2.out' },
          0.06
        )
        .fromTo(
          '.hero-analytics-card',
          { x: 85, y: 85, scale: 0.84, opacity: 0 },
          { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.34, ease: 'power2.out' },
          0.08
        )
        .fromTo(
          '.hero-rating-card',
          { x: -90, y: 40, rotateY: 14, opacity: 0 },
          { x: 0, y: 0, rotateY: 3, opacity: 1, duration: 0.34, ease: 'power2.out' },
          0.1
        )
        .to('.hero-orb-a', { y: -36, x: 18, duration: 0.4, ease: 'none' }, 0)
        .to('.hero-orb-b', { y: 28, x: -14, duration: 0.4, ease: 'none' }, 0);

      // PHASE 3 (0.36 -> 0.62): Assemble cleanly into refined floating 3D Bento composition
      scrollTl
        .to('.hero-qr-card', { x: 8, y: -6, rotateZ: 0, duration: 0.26, ease: 'power1.inOut' }, 0.36)
        .to('.hero-ai-card', { x: 12, y: 4, duration: 0.26, ease: 'power1.inOut' }, 0.36)
        .to('.hero-analytics-card', { y: -8, x: -6, duration: 0.26, ease: 'power1.inOut' }, 0.36)
        .to('.hero-rating-card', { x: 10, rotateY: 0, duration: 0.26, ease: 'power1.inOut' }, 0.36);

      // PHASE 4 (0.62 -> 0.84): Cinematic Focus — Smartphone centers & scales, headline lifts gently
      scrollTl
        .to('.hero-copy-col', { y: -34, opacity: 0.32, duration: 0.24, ease: 'power2.inOut' }, 0.62)
        .to(
          '.hero-phone',
          { x: -34, y: -8, rotateY: 0, scale: 1.07, duration: 0.24, ease: 'power2.inOut' },
          0.62
        )
        .to('.hero-nfc-stand', { x: -16, y: 10, scale: 1.04, rotateY: 4, duration: 0.24, ease: 'power2.inOut' }, 0.62)
        .to('.hero-analytics-card', { scale: 0.92, opacity: 0.7, duration: 0.24 }, 0.62)
        .to('.hero-bg-halo', { scale: 1.15, opacity: 0.95, duration: 0.24 }, 0.62);

      // PHASE 5 (0.84 -> 1.0): Smooth Fan-Out Transition into Brand Statement Section
      scrollTl
        .to('.hero-copy-col', { y: -70, opacity: 0, duration: 0.16, ease: 'power2.in' }, 0.84)
        .to('.hero-phone', { y: -48, scale: 0.94, opacity: 0.15, duration: 0.16, ease: 'power2.in' }, 0.84)
        .to('.hero-nfc-stand', { y: 45, x: -36, opacity: 0, duration: 0.16, ease: 'power2.in' }, 0.84)
        .to('.hero-qr-card', { x: -55, opacity: 0, duration: 0.15, ease: 'power2.in' }, 0.84)
        .to('.hero-ai-card', { y: -45, opacity: 0, duration: 0.15, ease: 'power2.in' }, 0.84)
        .to('.hero-analytics-card', { x: 55, opacity: 0, duration: 0.15, ease: 'power2.in' }, 0.84)
        .to('.hero-rating-card', { x: -45, y: 30, opacity: 0, duration: 0.15, ease: 'power2.in' }, 0.84);
    });

    // 2. Tablet & Mobile (< 1024px): Non-pinned smooth reveal + lightweight scroll drift
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const mobileIntro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      mobileIntro
        .from('.hero-line-word', { y: 24, opacity: 0, duration: 0.6, stagger: 0.09 })
        .from('.hero-sub, .hero-cta', { y: 14, opacity: 0, duration: 0.5, stagger: 0.07 }, '-=0.35')
        .from('.hero-3d-wrapper', { y: 18, opacity: 0, duration: 0.6 }, '-=0.35');

      gsap.to('.hero-phone', {
        y: -14,
        scrollTrigger: {
          trigger: scopeEl,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.6
        }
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
    quickRotateX.current(ny * -5.5);
    quickRotateY.current(nx * 6.5);
  }, []);

  const handleMouseLeave = useCallback(() => {
    quickRotateX.current?.(0);
    quickRotateY.current?.(0);
  }, []);

  const copy = HERO_CONTENT[lang];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111318] flex flex-col overflow-x-hidden selection:bg-[#F0EEFF] selection:text-[#302A91]">
      <PublicNavbar activePage="home" />

      {/* ================================================================= */}
      {/* CINEMATIC SCROLL-CONTROLLED 3D HERO SECTION                       */}
      {/* ================================================================= */}
      <section
        ref={heroPinRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FAFBFD] to-[#F4F7FC] pt-10 pb-14 sm:pt-14 sm:pb-20 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]"
      >
        {/* Subtle Architectural Hairline Grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E9EAF048_1px,transparent_1px),linear-gradient(to_bottom,#E9EAF048_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_at_60%_35%,black_25%,transparent_80%)]"
        />

        <div className="relative max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Editorial Column */}
          <div className="hero-copy-col lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="hero-eyebrow flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EAF1FF] border border-[#5145D9]/15 text-[#302A91] text-[11px] font-semibold tracking-wide">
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

            <h1 className="text-[clamp(2.25rem,4.7vw,4.55rem)] font-bold tracking-[-0.035em] text-[#111318] leading-[1.06]">
              {copy.lines.map((line, idx) => (
                <span key={`${lang}-${idx}`} className="block overflow-hidden pb-1">
                  <span
                    className={`hero-line-word inline-block ${
                      idx === 2
                        ? 'bg-gradient-to-r from-[#302A91] via-[#5145D9] to-[#4F46E5] bg-clip-text text-transparent'
                        : ''
                    }`}
                  >
                    {line}
                  </span>
                </span>
              ))}
            </h1>

            <p className="hero-sub text-[16px] sm:text-[18px] text-[#697080] max-w-xl mx-auto lg:mx-0 leading-[1.65] font-normal">
              {copy.sub}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
              <Link
                to="/signup"
                className="hero-cta group w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-[15px] shadow-[0_14px_30px_rgba(81,69,217,0.26)] hover:shadow-[0_18px_36px_rgba(48,42,145,0.34)] transition-all duration-200 flex items-center justify-center gap-2"
              >
                <span>{copy.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#platform"
                className="hero-cta w-full sm:w-auto px-7 py-3.5 rounded-full bg-white border border-[#E9EAF0] hover:border-[#5145D9]/35 hover:bg-[#F5F7FA] text-[#111318] font-semibold text-[15px] transition-colors flex items-center justify-center gap-2"
              >
                <span>{copy.ctaSecondary}</span>
              </a>
            </div>

            <div className="hero-trust pt-1 flex items-center justify-center lg:justify-start gap-2 text-[12px] text-[#697080]">
              <ShieldCheck className="w-4 h-4 text-[#5145D9] shrink-0" />
              <span>{copy.trust}</span>
            </div>

            {/* Desktop Scroll Film Progress Indicator */}
            <div className="hidden lg:flex items-center gap-3 pt-2 max-w-xs">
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

          {/* Right Side: Multi-Directional 3D Product Ecosystem */}
          <div className="lg:col-span-6">
            <Hero3DComposition
              reviewInputText={copy.reviewInput}
              reviewDraftText={copy.reviewDraft}
            />
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* EDITORIAL BRAND STATEMENT TRANSITION                              */}
      {/* ================================================================= */}
      <section className="relative overflow-hidden bg-[#FFFFFF] py-24 sm:py-32 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[280px] rounded-full bg-[#F0EEFF] blur-3xl opacity-80"
        />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#5145D9]">
            <Check className="w-3.5 h-3.5" />
            <span>Physical Experience Meets Digital Trust</span>
          </span>
          <h2 className="text-[clamp(2rem,4.4vw,3.75rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
            {copy.statementHeading}
          </h2>
          <p className="text-[16px] sm:text-[19px] text-[#697080] max-w-2xl mx-auto leading-[1.65] font-normal">
            {copy.statementSub}
          </p>
        </div>
      </section>

      {/* Below-the-Fold Lazy Product Showcases, Pricing, Security & Footer */}
      <Suspense fallback={<div className="py-20 text-center text-xs text-[#697080]">Loading platform experience...</div>}>
        <LandingBelowFold />
        <PublicFooter />
      </Suspense>
    </div>
  );
};
