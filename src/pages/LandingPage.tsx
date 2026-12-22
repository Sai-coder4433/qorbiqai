import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, ArrowRight, Sparkles, Check, ExternalLink } from 'lucide-react';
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
    badge: 'English · मराठी · हिंदी Supported',
    h1Top: 'Turn Real Customer Visits',
    h1Accent: 'Into Authentic Google Reviews.',
    sub: 'Customers scan your permanent counter QR, write what they actually experienced, copy a fresh unique draft, and post it on Google themselves.',
    ctaPrimary: 'Create Free Account',
    ctaSecondary: 'Sign In',
    disclosure: 'Customers write and post their own reviews directly on Google. Zero fake reviews, zero gating.',
    demoNote: 'Customer wrote: "Hot misal, clean tables, quick billing."',
    demoDraft: 'Fresh misal and clean seating with prompt billing at the counter made our stop smooth.'
  },
  mr: {
    badge: 'English · मराठी · हिंदी मध्ये उपलब्ध',
    h1Top: 'खऱ्या ग्राहक अनुभवांचे',
    h1Accent: 'अस्सल Google रिव्ह्यूमध्ये रूपांतर करा.',
    sub: 'ग्राहक तुमच्या काउंटरवरील कायमचा QR स्कॅन करतात, स्वतःचा अनुभव लिहितात, युनिक ड्राफ्ट कॉपी करून स्वतः Google वर पोस्ट करतात.',
    ctaPrimary: 'मोफत खाते उघडा',
    ctaSecondary: 'लॉगिन करा',
    disclosure: 'ग्राहक स्वतःचा रिव्ह्यू स्वतःच Google वर पोस्ट करतात. कोणतेही बनावट रिव्ह्यू नाहीत.',
    demoNote: 'ग्राहकाची नोंद: "मिसळ छान होती, स्वच्छ जागा आणि झटपट बिलिंग."',
    demoDraft: 'मिसळची चव उत्तम होती, स्वच्छ बैठक आणि झटपट बिलिंगमुळे अनुभव समाधानकारक वाटला.'
  },
  hi: {
    badge: 'English · मराठी · हिंदी में उपलब्ध',
    h1Top: 'असली ग्राहक अनुभव को',
    h1Accent: 'सच्चे Google रिव्यू में बदलें।',
    sub: 'ग्राहक आपके काउंटर का स्थायी QR स्कैन करते हैं, अपना अनुभव लिखते हैं, अनोखा ड्राफ्ट कॉपी करके खुद Google पर पोस्ट करते हैं।',
    ctaPrimary: 'मुफ़्त अकाउंट बनाएं',
    ctaSecondary: 'साइन इन करें',
    disclosure: 'ग्राहक अपना रिव्यू खुद Google पर पोस्ट करते हैं। कोई नकली रिव्यू या गेटिंग नहीं।',
    demoNote: 'ग्राहक ने लिखा: "चाय बढ़िया थी, साफ जगह और तेज़ बिलिंग।"',
    demoDraft: 'गरम चाय का स्वाद बढ़िया था, साफ जगह और तेज़ बिलिंग से अनुभव अच्छा रहा।'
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
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  const copy = HERO_COPY[lang];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-blue-100 selection:text-blue-900">
      <PublicNavbar activePage="home" />

      {/* Above-the-Fold Hero (optimized for <2.5s 4G LCP) */}
      <section className="relative overflow-hidden py-14 sm:py-20 px-6 bg-gradient-to-b from-white via-blue-50/40 to-slate-50">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{copy.badge}</span>
              </span>
              <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-full p-0.5 text-[11px] font-bold">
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
                      lang === item.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-slate-900 leading-[1.12]">
              {copy.h1Top}{' '}
              <span className="text-blue-600 block sm:inline">{copy.h1Accent}</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
              {copy.sub}
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3">
              <Link
                to="/signup"
                className="w-full sm:w-auto px-7 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md transition-colors flex items-center justify-center gap-2"
              >
                <span>{copy.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="w-full sm:w-auto px-6 py-3.5 bg-white border border-slate-200 hover:bg-slate-100 font-semibold text-sm text-slate-800 rounded-xl transition-colors flex items-center justify-center"
              >
                <span>{copy.ctaSecondary}</span>
              </Link>
            </div>

            <p className="text-[11px] text-slate-500 font-medium">{copy.disclosure}</p>
          </div>

          {/* Live QR-to-Review Demo Card (transform/opacity only) */}
          <div className="lg:col-span-5">
            <div className="qorbiq-demo-pulse bg-white rounded-3xl border border-slate-200 shadow-xl p-6 space-y-4">
              <div className="flex items-center justify-between text-xs border-b border-slate-100 pb-3">
                <span className="font-bold text-slate-900 flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-blue-600" />
                  <span>Live QR-to-Review Preview</span>
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Step {demoStep + 1} / 3
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div
                  className={`p-3 rounded-xl border transition-opacity ${
                    demoStep === 0 ? 'bg-blue-50 border-blue-200 opacity-100' : 'bg-slate-50 border-slate-200 opacity-65'
                  }`}
                >
                  <div className="font-bold text-slate-900">1. Customer scans counter QR stand</div>
                  <div className="text-[11px] font-mono text-blue-700 mt-0.5">https://qorbiqai.com/r/code_********</div>
                </div>

                <div
                  className={`p-3 rounded-xl border transition-opacity ${
                    demoStep === 1 ? 'bg-blue-50 border-blue-200 opacity-100' : 'bg-slate-50 border-slate-200 opacity-65'
                  }`}
                >
                  <div className="font-bold text-slate-900">2. Shares genuine visit note</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{copy.demoNote}</div>
                </div>

                <div
                  className={`p-3 rounded-xl border transition-opacity ${
                    demoStep === 2 ? 'bg-emerald-50 border-emerald-200 opacity-100' : 'bg-slate-50 border-slate-200 opacity-65'
                  }`}
                >
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>3. Unique draft copied — ready for Google</span>
                  </div>
                  <div className="text-[11px] text-emerald-800 mt-1 leading-relaxed">{copy.demoDraft}</div>
                  <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-blue-700">
                    <span>Copy &amp; Open Google Review</span>
                    <ExternalLink className="w-3 h-3" />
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
