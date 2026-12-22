import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, ArrowRight, Sparkles, Check, ExternalLink, ShieldCheck } from 'lucide-react';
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
    badge: string;
    h1Top: string;
    h1Accent: string;
    sub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    disclosure: string;
    demoNote: string;
    demoDraft: string;
  }
> = {
  en: {
    badge: 'Built for Indian Local Businesses · EN · मराठी · हिंदी',
    h1Top: 'Turn Every Real Customer Visit',
    h1Accent: 'Into an Authentic Google Review.',
    sub: 'Customers scan your permanent counter QR or tap NFC, share a quick note in English, Marathi, or Hindi, copy a unique server-verified draft, and post it directly on Google.',
    ctaPrimary: 'Start With Your Shop',
    ctaSecondary: 'Sign In to Dashboard',
    disclosure: 'Customers write and post their own reviews directly on Google. Zero fake reviews, zero star gating.',
    demoNote: '"Warm service, clean showroom, and transparent billing at the counter."',
    demoDraft: 'Courteous staff guidance, tidy showroom, and clear billing made our visit smooth and effortless.'
  },
  mr: {
    badge: 'भारतीय व्यवसायांसाठी खास · English · मराठी · हिंदी',
    h1Top: 'प्रत्येक खऱ्या ग्राहक भेटीचे',
    h1Accent: 'अस्सल Google रिव्ह्यूमध्ये रूपांतर करा.',
    sub: 'ग्राहक तुमच्या काउंटरवरील कायमचा QR स्कॅन करतात किंवा NFC टॅप करतात, मराठी/हिंदी/इंग्रजीतून अनुभव नोंदवतात आणि युनिक ड्राफ्ट कॉपी करून स्वतः Google वर पोस्ट करतात.',
    ctaPrimary: 'खाते सुरू करा',
    ctaSecondary: 'डॅशबोर्ड लॉगिन',
    disclosure: 'ग्राहक स्वतःचा रिव्ह्यू स्वतःच Google वर पोस्ट करतात. कोणतेही बनावट रिव्ह्यू किंवा गेटिंग नाही.',
    demoNote: '"स्टाफची मदत छान होती, स्वच्छ शोरूम आणि पारदर्शक बिलिंग."',
    demoDraft: 'स्टाफचे सहकार्य उत्तम होते, स्वच्छ शोरूम आणि पारदर्शक बिलिंगमुळे आमचा अनुभव खूप चांगला राहिला.'
  },
  hi: {
    badge: 'भारतीय व्यवसायों के लिए निर्मित · English · मराठी · हिंदी',
    h1Top: 'हर असली ग्राहक अनुभव को',
    h1Accent: 'सच्चे Google रिव्यू में बदलें।',
    sub: 'ग्राहक आपके काउंटर का स्थायी QR स्कैन करते हैं या NFC टैप करते हैं, हिंदी/मराठी/इंग्लिश में अनुभव लिखते हैं, और अनोखा ड्राफ्ट कॉपी कर खुद Google पर पोस्ट करते हैं।',
    ctaPrimary: 'अपना अकाउंट बनाएं',
    ctaSecondary: 'साइन इन करें',
    disclosure: 'ग्राहक अपना रिव्यू खुद Google पर पोस्ट करते हैं। कोई नकली रिव्यू या स्टार गेटिंग नहीं।',
    demoNote: '"बढ़िया व्यवहार, साफ दुकान और तेज़ बिलिंग।"',
    demoDraft: 'स्टाफ का व्यवहार बहुत अच्छा था, साफ जगह और तेज़ बिलिंग से खरीदारी का अनुभव शानदार रहा।'
  }
};

export const LandingPage: React.FC = () => {
  const [lang, setLang] = useState<LandingLang>('en');
  const [demoStep, setDemoStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    document.title = 'Qorbiq AI — Authentic QR & AI Google Review Assistant';
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDemoStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  const copy = HERO_COPY[lang];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900 overflow-x-hidden">
      <PublicNavbar activePage="home" />

      {/* Above-the-Fold Executive Hero (optimized for <2.5s 4G LCP) */}
      <section className="relative overflow-hidden py-12 sm:py-20 lg:py-24 px-4 sm:px-6 bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.08),transparent_62%)] border-b border-slate-200/80">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#e2e8f033_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f033_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_85%)]"
        />

        <div className="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-blue-50/90 border border-blue-200/80 text-blue-700 text-xs font-bold shadow-2xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{copy.badge}</span>
              </span>

              <div className="inline-flex items-center gap-0.5 bg-slate-100/90 border border-slate-200 rounded-full p-1 text-[11px] font-bold">
                {[
                  { id: 'en' as const, label: 'EN' },
                  { id: 'mr' as const, label: 'मराठी' },
                  { id: 'hi' as const, label: 'हिंदी' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLang(item.id)}
                    className={`px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                      lang === item.id
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[3.35rem] font-black tracking-tight text-slate-950 leading-[1.09]">
              {copy.h1Top}{' '}
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 bg-clip-text text-transparent block sm:inline">
                {copy.h1Accent}
              </span>
            </h1>

            <p className="text-sm sm:text-base lg:text-[17px] text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              {copy.sub}
            </p>

            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <Link
                to="/signup"
                className="w-full sm:w-auto px-7 py-3.5 bg-slate-950 hover:bg-blue-700 text-white font-bold text-sm rounded-2xl shadow-lg shadow-slate-900/15 transition-colors flex items-center justify-center gap-2"
              >
                <span>{copy.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/pricing"
                className="w-full sm:w-auto px-6 py-3.5 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 font-bold text-sm text-slate-800 rounded-2xl shadow-2xs transition-colors flex items-center justify-center gap-2"
              >
                <span>View Plans</span>
              </Link>
              <Link
                to="/login"
                className="text-xs font-bold text-slate-600 hover:text-blue-700 px-3 py-2 transition-colors"
              >
                {copy.ctaSecondary}
              </Link>
            </div>

            {/* Verifiable Architectural Highlights (No fake stats) */}
            <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
              {[
                { title: 'Zero Duplicate Drafts', desc: 'Server Uniqueness Gate & DB lock' },
                { title: 'Permanent QR & NFC', desc: 'Custom /r/shopname links forever' },
                { title: 'Direct Google Posting', desc: 'Honest, non-gated customer flow' }
              ].map((pill) => (
                <div
                  key={pill.title}
                  className="flex items-start gap-2 rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-2.5"
                >
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 leading-tight">{pill.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{pill.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500 font-medium">{copy.disclosure}</p>
          </div>

          {/* Right Column: Interactive Flagship Product Frame (transform/opacity only) */}
          <div className="lg:col-span-5">
            <div className="qorbiq-demo-pulse rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/10 overflow-hidden">
              {/* Simulated Window Top Bar */}
              <div className="bg-slate-950 text-white px-5 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                </div>
                <span className="font-mono text-[11px] text-slate-300 truncate">
                  qorbiqai.com/r/yourshop
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  Live Flow
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                {/* Interactive Step Selector Pills */}
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  {[
                    { idx: 0 as const, label: '1. Scan QR' },
                    { idx: 1 as const, label: '2. Customer Note' },
                    { idx: 2 as const, label: '3. Copy to Google' }
                  ].map((s) => (
                    <button
                      key={s.idx}
                      type="button"
                      onClick={() => setDemoStep(s.idx)}
                      className={`py-1.5 px-2 rounded-lg transition-opacity cursor-pointer text-center ${
                        demoStep === s.idx
                          ? 'bg-white text-blue-700 shadow-xs opacity-100'
                          : 'text-slate-600 opacity-75 hover:opacity-100'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3 text-xs">
                  <div
                    className={`p-3.5 rounded-2xl border transition-opacity ${
                      demoStep === 0
                        ? 'bg-blue-50/70 border-blue-200 opacity-100'
                        : 'bg-slate-50 border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-blue-600" />
                        <span>1. Permanent Shop Stand</span>
                      </span>
                      <span className="text-[10px] font-mono text-blue-700 bg-white px-2 py-0.5 rounded-md border border-blue-100">
                        4G Instant
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-blue-700 mt-1 break-all">
                      https://qorbiqai.com/r/yourshopname
                    </div>
                  </div>

                  <div
                    className={`p-3.5 rounded-2xl border transition-opacity ${
                      demoStep === 1
                        ? 'bg-blue-50/70 border-blue-200 opacity-100'
                        : 'bg-slate-50 border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="font-bold text-slate-900">2. Genuine Experience Input</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-blue-700 text-[10px] font-semibold">
                        Staff Guidance ✓
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-blue-700 text-[10px] font-semibold">
                        Billing Clarity ✓
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700 mt-1.5 italic">{copy.demoNote}</div>
                  </div>

                  <div
                    className={`p-4 rounded-2xl border transition-opacity ${
                      demoStep === 2
                        ? 'bg-emerald-50/80 border-emerald-200 opacity-100'
                        : 'bg-slate-50 border-slate-200 opacity-70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>3. Server-Reserved Unique Draft</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                        Unique Lock
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900 mt-1.5 leading-relaxed font-medium">
                      {copy.demoDraft}
                    </p>
                    <div className="mt-2.5 pt-2 border-t border-emerald-200/70 flex items-center justify-between text-[11px] font-bold text-blue-700">
                      <span>Copy &amp; Open Google Review</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lazy-Loaded Below-the-Fold Sections */}
      <Suspense fallback={<div className="py-12 text-center text-xs text-slate-600">Loading details...</div>}>
        <LandingBelowFold />
        <PublicFooter />
      </Suspense>
    </div>
  );
};
