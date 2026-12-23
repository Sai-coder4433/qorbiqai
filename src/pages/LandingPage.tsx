import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform
} from 'motion/react';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../components/public/PublicNavbar.tsx';
import { Hero3DComposition } from '../components/public/Hero3DComposition.tsx';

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
    eyebrow: 'QR · NFC · AI Review Platform',
    lines: ['Every Customer.', 'A Better Review.', 'A Stronger Business.'],
    sub: 'Turn customer experiences into meaningful reviews with intelligent AI, QR and NFC technology — all from one simple platform.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trust: 'Customers write from real experiences and publish directly on Google.',
    statementHeading: 'Every Review Is An Opportunity To Grow.',
    statementSub:
      'Qorbiq AI brings your physical customer experience and digital reputation together in one intelligent ecosystem.',
    reviewInput: '"Friendly guidance at the desk, clean space, and smooth billing."',
    reviewDraft:
      'Helpful staff guidance, clean ambience, and quick counter billing made our visit genuinely effortless.'
  },
  mr: {
    eyebrow: 'QR · NFC · AI रिव्ह्यू प्रणाली',
    lines: ['प्रत्येक ग्राहक.', 'एक उत्तम रिव्ह्यू.', 'एक मजबूत व्यवसाय.'],
    sub: 'बुद्धिमान AI, QR आणि NFC तंत्रज्ञानाच्या मदतीने ग्राहकांच्या अनुभवाचे अर्थपूर्ण Google रिव्ह्यूमध्ये रूपांतर करा — एकाच सोप्या प्लॅटफॉर्मवरून.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trust: 'ग्राहक खऱ्या अनुभवातून लिहितात आणि स्वतः Google वर पोस्ट करतात.',
    statementHeading: 'प्रत्येक रिव्ह्यू ही वाढीची एक नवी संधी असते.',
    statementSub:
      'Qorbiq AI तुमचा प्रत्यक्ष दुकान अनुभव आणि डिजिटल प्रतिष्ठा एकाच बुद्धिमान व्यवस्थेत एकत्र आणते.',
    reviewInput: '"काउंटरवर छान मार्गदर्शन, स्वच्छ जागा आणि वेगवान बिलिंग."',
    reviewDraft:
      'काउंटरवरील स्टाफचे सहकार्य उत्तम होते, स्वच्छ वातावरण आणि जलद बिलिंगमुळे आमचा अनुभव खूप चांगला राहिला.'
  },
  hi: {
    eyebrow: 'QR · NFC · AI रिव्यू प्लेटफ़ॉर्म',
    lines: ['हर ग्राहक.', 'एक बेहतर रिव्यू.', 'एक मज़बूत व्यवसाय.'],
    sub: 'स्मार्ट AI, QR और NFC तकनीक के साथ ग्राहकों के अनुभव को सार्थक Google रिव्यू में बदलें — एक ही आसान प्लेटफ़ॉर्म से।',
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
  const shouldReduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLElement>(null);

  // Scroll-driven cinematic hero choreography
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start']
  });

  const smoothScroll = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });
  const textScrollY = useTransform(smoothScroll, [0, 0.9], shouldReduceMotion ? [0, 0] : [0, -48]);
  const textScrollOpacity = useTransform(smoothScroll, [0, 0.78], shouldReduceMotion ? [1, 1] : [1, 0.25]);
  const bgHaloY = useTransform(smoothScroll, [0, 1], shouldReduceMotion ? [0, 0] : [0, -56]);

  // Subtle pointer depth response (desktop fine pointer only)
  const rawMouseX = useMotionValue(0);
  const rawMouseY = useMotionValue(0);
  const mouseRotateX = useSpring(useTransform(rawMouseY, [-0.5, 0.5], [3.5, -3.5]), {
    stiffness: 90,
    damping: 22
  });
  const mouseRotateY = useSpring(useTransform(rawMouseX, [-0.5, 0.5], [-4, 4]), {
    stiffness: 90,
    damping: 22
  });

  useEffect(() => {
    document.title = 'Qorbiq AI — QR, NFC & AI Google Review SaaS';
  }, []);

  const handleHeroMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (shouldReduceMotion) return;
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      rawMouseX.set((e.clientX - rect.left) / rect.width - 0.5);
      rawMouseY.set((e.clientY - rect.top) / rect.height - 0.5);
    },
    [rawMouseX, rawMouseY, shouldReduceMotion]
  );

  const handleHeroMouseLeave = useCallback(() => {
    rawMouseX.set(0);
    rawMouseY.set(0);
  }, [rawMouseX, rawMouseY]);

  const copy = HERO_CONTENT[lang];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111318] flex flex-col overflow-x-hidden selection:bg-[#F0EEFF] selection:text-[#302A91]">
      <PublicNavbar activePage="home" />

      {/* ================================================================= */}
      {/* LUXURY-TECH CINEMATIC HERO SECTION                                */}
      {/* ================================================================= */}
      <section
        ref={heroRef}
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        className="relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FAFBFD] to-[#F4F7FC] pt-10 pb-16 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]"
      >
        {/* Soft Ice-Blue & Indigo Atmospheric Lighting */}
        <motion.div
          aria-hidden="true"
          style={{ y: bgHaloY }}
          className="pointer-events-none absolute -top-36 right-[-8%] w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle_at_45%_45%,rgba(234,241,255,0.95),rgba(81,69,217,0.12)_55%,transparent_75%)] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-28 -left-32 w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(240,238,255,0.85),transparent_70%)] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E9EAF044_1px,transparent_1px),linear-gradient(to_bottom,#E9EAF044_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_at_60%_30%,black_25%,transparent_80%)]"
        />

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Side: Staggered Editorial Headline & CTAs */}
          <motion.div
            style={{ y: textScrollY, opacity: textScrollOpacity }}
            className="lg:col-span-6 space-y-7 text-center lg:text-left"
          >
            {/* Eyebrow & Clean Language Toggle */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-wrap items-center justify-center lg:justify-start gap-3"
            >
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
            </motion.div>

            {/* Controlled Multi-Line Staggered Headline */}
            <h1 className="text-[clamp(2.35rem,4.9vw,4.75rem)] font-bold tracking-[-0.035em] text-[#111318] leading-[1.06]">
              {copy.lines.map((line, lineIdx) => (
                <span key={`${lang}-${lineIdx}`} className="block overflow-hidden pb-1">
                  <motion.span
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 28 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.6,
                      delay: 0.08 + lineIdx * 0.1,
                      ease: [0.22, 1, 0.36, 1]
                    }}
                    className={`inline-block ${
                      lineIdx === 2
                        ? 'bg-gradient-to-r from-[#302A91] via-[#5145D9] to-[#4F46E5] bg-clip-text text-transparent'
                        : ''
                    }`}
                  >
                    {line}
                  </motion.span>
                </span>
              ))}
            </h1>

            {/* Supporting Copy */}
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="text-[16px] sm:text-[18px] text-[#697080] max-w-xl mx-auto lg:mx-0 leading-[1.65] font-normal"
            >
              {copy.sub}
            </motion.p>

            {/* Primary & Secondary CTAs */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.46, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5"
            >
              <Link
                to="/signup"
                className="group w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-[15px] shadow-[0_14px_30px_rgba(81,69,217,0.26)] hover:shadow-[0_18px_36px_rgba(48,42,145,0.34)] transition-all duration-200 flex items-center justify-center gap-2"
              >
                <span>{copy.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <a
                href="#platform"
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-white border border-[#E9EAF0] hover:border-[#5145D9]/35 hover:bg-[#F5F7FA] text-[#111318] font-semibold text-[15px] transition-colors flex items-center justify-center gap-2"
              >
                <span>{copy.ctaSecondary}</span>
              </a>
            </motion.div>

            {/* Honest Platform Assurance */}
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.55 }}
              className="pt-2 flex items-center justify-center lg:justify-start gap-2 text-[12px] text-[#697080]"
            >
              <ShieldCheck className="w-4 h-4 text-[#5145D9] shrink-0" />
              <span>{copy.trust}</span>
            </motion.div>
          </motion.div>

          {/* Right Side: Premium 3D Product Composition (NFC Stand + Smartphone + QR Card) */}
          <div className="lg:col-span-6">
            <Hero3DComposition
              scrollYProgress={smoothScroll}
              mouseRotateX={mouseRotateX}
              mouseRotateY={mouseRotateY}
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
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative max-w-4xl mx-auto text-center space-y-6"
        >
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
        </motion.div>
      </section>

      {/* Below-the-Fold Lazy Product Showcases, Pricing, Security & Footer */}
      <Suspense fallback={<div className="py-20 text-center text-xs text-[#697080]">Loading platform experience...</div>}>
        <LandingBelowFold />
        <PublicFooter />
      </Suspense>
    </div>
  );
};
