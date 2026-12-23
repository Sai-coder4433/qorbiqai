import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
  Store
} from 'lucide-react';
import { PublicNavbar } from '../components/public/PublicNavbar.tsx';

const LandingBelowFold = lazy(() =>
  import('../components/public/LandingBelowFold.tsx').then((m) => ({ default: m.LandingBelowFold }))
);
const PublicFooter = lazy(() =>
  import('../components/public/PublicFooter.tsx').then((m) => ({ default: m.PublicFooter }))
);

type LandingLang = 'en' | 'mr' | 'hi';

const HERO_COPY: Record<
  LandingLang,
  {
    eyebrow: string;
    headlineStart: string;
    headlineAccent: string;
    sub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    trustLine: string;
    statementHeading: string;
    statementSub: string;
    phoneInput: string;
    phoneDraft: string;
  }
> = {
  en: {
    eyebrow: 'QR · NFC · AI Review Infrastructure',
    headlineStart: 'Turn Every Customer Experience Into Your Next ',
    headlineAccent: '5-Star Opportunity.',
    sub: 'One intelligent platform to collect customer feedback, simplify Google Reviews and manage your business reputation through QR, NFC and AI.',
    ctaPrimary: 'Get Started',
    ctaSecondary: 'Explore Platform',
    trustLine: 'Built for businesses that value every customer interaction.',
    statementHeading: 'Every Review Is An Opportunity To Grow.',
    statementSub:
      'Qorbiq AI brings your physical customer experience and digital reputation together in one intelligent ecosystem.',
    phoneInput: 'Attentive staff guidance, neat display, and quick counter billing.',
    phoneDraft:
      'Warm hospitality at the counter, clean display area, and clear billing made our visit smooth and comfortable.'
  },
  mr: {
    eyebrow: 'QR · NFC · AI रिव्ह्यू प्रणाली',
    headlineStart: 'प्रत्येक ग्राहक अनुभवाला बनवा तुमची पुढची ',
    headlineAccent: '५-स्टार संधी.',
    sub: 'ग्राहकांचा खरा अभिप्राय मिळवण्यासाठी, Google रिव्ह्यू सोपे करण्यासाठी आणि QR, NFC व AI द्वारे व्यवसायाची प्रतिष्ठा वाढवण्यासाठी एकच स्मार्ट प्लॅटफॉर्म.',
    ctaPrimary: 'सुरू करा',
    ctaSecondary: 'प्लॅटफॉर्म पहा',
    trustLine: 'प्रत्येक ग्राहक भेटीला महत्त्व देणाऱ्या व्यवसायांसाठी निर्मित.',
    statementHeading: 'प्रत्येक रिव्ह्यू ही वाढीची एक नवी संधी असते.',
    statementSub:
      'Qorbiq AI तुमचा प्रत्यक्ष दुकान अनुभव आणि डिजिटल प्रतिष्ठा एकाच बुद्धिमान व्यवस्थेत एकत्र आणते.',
    phoneInput: 'स्टाफचे सहकार्य छान होते, शोरूम स्वच्छ आणि बिलिंग जलद झाले.',
    phoneDraft:
      'काउंटरवरील स्टाफचे सहकार्य उत्तम होते, स्वच्छ वातावरण आणि जलद बिलिंगमुळे आमचा अनुभव खूप चांगला राहिला.'
  },
  hi: {
    eyebrow: 'QR · NFC · AI रिव्यू प्लेटफ़ॉर्म',
    headlineStart: 'हर ग्राहक अनुभव को बनाएं अपना अगला ',
    headlineAccent: '5-स्टार अवसर।',
    sub: 'QR, NFC और AI के माध्यम से ग्राहक फ़ीडबैक एकत्र करने, Google रिव्यू प्रक्रिया को आसान बनाने और व्यवसाय की प्रतिष्ठा प्रबंधित करने का एक स्मार्ट प्लेटफ़ॉर्म।',
    ctaPrimary: 'शुरू करें',
    ctaSecondary: 'प्लेटफ़ॉर्म देखें',
    trustLine: 'उन व्यवसायों के लिए निर्मित जो हर ग्राहक अनुभव को महत्व देते हैं।',
    statementHeading: 'हर रिव्यू आगे बढ़ने का एक नया अवसर है।',
    statementSub:
      'Qorbiq AI आपके स्टोर के वास्तविक अनुभव और डिजिटल प्रतिष्ठा को एक बुद्धिमान सिस्टम में जोड़ता है।',
    phoneInput: 'स्टाफ का व्यवहार बढ़िया था, साफ जगह और तेज़ बिलिंग हुई।',
    phoneDraft:
      'काउंटर पर स्टाफ का व्यवहार बहुत अच्छा रहा, साफ-सुथरा माहौल और तेज़ बिलिंग से पूरा अनुभव सहज रहा।'
  }
};

export const LandingPage: React.FC = () => {
  const [lang, setLang] = useState<LandingLang>('en');
  const [activeScene, setActiveScene] = useState<0 | 1 | 2>(0);
  const shouldReduceMotion = useReducedMotion();
  const heroRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start']
  });

  const tabletY = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, -28]);
  const phoneY = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, 22]);
  const orbParallax = useTransform(scrollYProgress, [0, 1], shouldReduceMotion ? [0, 0] : [0, -45]);

  useEffect(() => {
    document.title = 'Qorbiq AI — QR, NFC & AI Google Review SaaS';
  }, []);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveScene((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [shouldReduceMotion]);

  const copy = HERO_COPY[lang];

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111318] flex flex-col overflow-x-hidden selection:bg-[#F0EEFF] selection:text-[#302A91]">
      <PublicNavbar activePage="home" />

      {/* ================================================================= */}
      {/* 04. SIGNATURE HERO SECTION                                        */}
      {/* ================================================================= */}
      <section
        ref={heroRef}
        className="relative overflow-hidden bg-[#FFFFFF] pt-12 pb-20 sm:pt-16 sm:pb-28 lg:pt-20 lg:pb-32 px-4 sm:px-6 lg:px-8 border-b border-[#E9EAF0]"
      >
        {/* Depth-of-field 3D Violet & Ice-Blue Orbs */}
        <motion.div
          aria-hidden="true"
          style={{ y: orbParallax }}
          className="pointer-events-none absolute -top-28 -right-24 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(81,69,217,0.18),rgba(234,241,255,0.6)_55%,transparent_75%)] blur-2xl"
        />
        <div
          aria-hidden="true"
          className="qorbiq-orb-float pointer-events-none absolute top-40 -left-32 w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle_at_50%_50%,rgba(240,238,255,0.95),rgba(234,241,255,0.35)_60%,transparent_78%)] blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#E9EAF055_1px,transparent_1px),linear-gradient(to_bottom,#E9EAF055_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_70%_25%,black_25%,transparent_78%)]"
        />

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Editorial Column */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6 text-center lg:text-left"
          >
            {/* Eyebrow & Language Toggle */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F0EEFF] border border-[#5145D9]/15 text-[#5145D9] text-xs font-semibold tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-[#5145D9]" />
                <span>{copy.eyebrow}</span>
              </span>

              <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F5F7FA] border border-[#E9EAF0] p-1 text-[11px] font-semibold">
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
                        ? 'bg-white text-[#5145D9] shadow-xs'
                        : 'text-[#697080] hover:text-[#111318]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Editorial Headline */}
            <h1 className="text-[clamp(2.25rem,4.7vw,4.75rem)] font-medium tracking-[-0.032em] text-[#111318] leading-[1.06]">
              {copy.headlineStart}
              <span className="font-semibold text-[#5145D9]">{copy.headlineAccent}</span>
            </h1>

            {/* Supporting Copy */}
            <p className="text-[16px] sm:text-[18px] text-[#697080] max-w-xl mx-auto lg:mx-0 leading-[1.65] font-normal">
              {copy.sub}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
              <Link
                to="/signup"
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white font-semibold text-[15px] shadow-[0_14px_30px_rgba(81,69,217,0.28)] hover:shadow-[0_16px_34px_rgba(48,42,145,0.34)] transition-all duration-200 flex items-center justify-center gap-2"
              >
                <span>{copy.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#platform"
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[#FFFFFF] border border-[#E9EAF0] hover:border-[#5145D9]/35 hover:bg-[#F5F7FA] text-[#111318] font-semibold text-[15px] transition-colors flex items-center justify-center gap-2"
              >
                <span>{copy.ctaSecondary}</span>
              </a>
            </div>

            {/* Trust Statement & Transparency Line */}
            <div className="pt-3 space-y-1.5">
              <p className="text-[13px] font-medium text-[#111318] flex items-center justify-center lg:justify-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5145D9] shrink-0" />
                <span>{copy.trustLine}</span>
              </p>
              <p className="text-[12px] text-[#697080]">
                Customers compose drafts from their own experience and publish directly on Google.
              </p>
            </div>
          </motion.div>

          {/* Right Column: Signature 3D Product Composition */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative pt-4 pb-10 sm:pb-6"
          >
            {/* 3D Spheres Behind Product */}
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute -top-6 right-10 w-24 h-24 rounded-full bg-gradient-to-br from-[#5145D9] via-[#6D63E8] to-[#EAF1FF] opacity-85 shadow-[0_20px_50px_rgba(81,69,217,0.3)]"
            />
            <div
              aria-hidden="true"
              className="hidden sm:block pointer-events-none absolute bottom-10 -left-4 w-14 h-14 rounded-full bg-gradient-to-tr from-[#302A91] to-[#F0EEFF] opacity-90 shadow-lg"
            />

            {/* Main Glass-Frame Dashboard Tablet */}
            <motion.div
              style={{ y: tabletY }}
              className="relative lg:ml-6 rounded-[24px] border border-[#E9EAF0] bg-white/95 backdrop-blur-xl shadow-[0_32px_80px_rgba(17,19,24,0.10)] overflow-hidden sm:transform sm:[transform:perspective(1400px)_rotateY(-5deg)_rotateX(2deg)]"
            >
              {/* Tablet Top Chrome */}
              <div className="px-5 py-3.5 bg-[#F5F7FA] border-b border-[#E9EAF0] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E9EAF0]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E9EAF0]" />
                  <span className="text-[11px] font-semibold text-[#111318] ml-1 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#5145D9]" />
                    <span>Owner Workspace</span>
                  </span>
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F0EEFF] text-[#5145D9] border border-[#5145D9]/15">
                  Uniqueness Gate Active
                </span>
              </div>

              {/* Tablet Screen Content */}
              <div className="p-5 sm:p-6 space-y-5">
                {/* KPI Strip (Product-accurate labels, zero fake revenue claims) */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Active Stands', value: 'QR + NFC', sub: 'Permanent route' },
                    { label: 'AI Review Gate', value: 'Server Lock', sub: 'Zero duplicates' },
                    { label: 'Languages', value: 'EN · MR · HI', sub: 'Natural script' }
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl bg-[#F5F7FA] border border-[#E9EAF0] p-3"
                    >
                      <div className="text-[10px] font-medium text-[#697080]">{stat.label}</div>
                      <div className="text-xs sm:text-sm font-semibold text-[#111318] mt-1">{stat.value}</div>
                      <div className="text-[10px] text-[#5145D9] font-medium mt-0.5">{stat.sub}</div>
                    </div>
                  ))}
                </div>

                {/* Activity Chart Bars & Live Route Card */}
                <div className="rounded-2xl border border-[#E9EAF0] bg-[#FFFFFF] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111318]">
                      Customer Funnel Activity
                    </span>
                    <span className="text-[10px] font-mono text-[#697080]">qorbiqai.com/r/yourshop</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-20 pt-2">
                    {[38, 52, 46, 68, 61, 82, 92].map((height, idx) => (
                      <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-500 ${
                            idx >= 5 ? 'bg-[#5145D9]' : 'bg-[#EAF1FF]'
                          }`}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#697080] pt-1 border-t border-[#E9EAF0]">
                    <span>QR Scans → AI Drafts → Direct Google Handoff</span>
                    <span className="text-[#5145D9] font-semibold">Live</span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Foreground Floating Smartphone + NFC Stand */}
            <motion.div
              style={{ y: phoneY }}
              className="mt-5 sm:mt-0 sm:absolute sm:-bottom-6 sm:left-0 sm:w-[270px] z-10 rounded-[24px] border border-[#E9EAF0] bg-[#FFFFFF] shadow-[0_24px_60px_rgba(17,19,24,0.16)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-[#F0EEFF] text-[#5145D9] flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-[#111318]">Customer Review Flow</div>
                    <div className="text-[10px] text-[#697080] font-mono">/r/yourshop</div>
                  </div>
                </div>
                <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#302A91]">
                  {activeScene === 0 ? 'Scan' : activeScene === 1 ? 'Draft' : 'Google'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['Staff Guidance', 'Cleanliness', 'Billing'].map((chip) => (
                  <span
                    key={chip}
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#F0EEFF] text-[#5145D9]"
                  >
                    {chip}
                  </span>
                ))}
              </div>

              <div className="rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2.5 text-[11px] text-[#111318] leading-relaxed">
                <div className="text-[9px] font-semibold uppercase tracking-wider text-[#697080] mb-1">
                  {activeScene === 0 ? 'Customer Input' : 'Unique AI Draft'}
                </div>
                {activeScene === 0 ? copy.phoneInput : copy.phoneDraft}
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5145D9]">
                  <Copy className="w-3 h-3" />
                  <span>Auto-Copy</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#111318] text-white text-[10px] font-semibold">
                  <span>Google Review</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </span>
              </div>
            </motion.div>

            {/* Foreground Compact NFC Review Stand Visual */}
            <div className="hidden sm:flex items-center gap-3 absolute -bottom-3 right-2 z-10 rounded-2xl bg-[#0B0B0F] text-white px-4 py-3 shadow-[0_20px_45px_rgba(11,11,15,0.32)] border border-white/10">
              <div className="w-9 h-9 rounded-xl bg-[#5145D9]/25 border border-[#5145D9]/50 flex items-center justify-center text-[#A9A2FF]">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-semibold">NFC + QR Counter Stand</div>
                <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                  <QrCode className="w-3 h-3 text-[#A9A2FF]" />
                  <span>Tap or scan to review</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 05. EDITORIAL BRAND STATEMENT                                     */}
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
