import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, CreditCard, FileCheck2, Mail, MapPin, Phone, QrCode, ShieldCheck } from 'lucide-react';

interface ComplianceData {
  brandName: string;
  legalBusinessName: string;
  supportEmail: string;
  supportPhone?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  supportHours?: string;
  gstin?: string;
}

export const PublicFooter: React.FC = () => {
  const [compliance, setCompliance] = useState<ComplianceData>({
    brandName: 'Qorbiq AI',
    legalBusinessName: 'SAI ANIL CHAKANKAR',
    supportEmail: 'chakankarsai@gmail.com',
    supportPhone: '+91 9960549106',
    address: '',
    city: 'Pune',
    state: 'Maharashtra',
    pinCode: '',
    country: 'India',
    supportHours: 'Monday – Friday, 10:00 AM – 6:00 PM IST'
  });

  useEffect(() => {
    fetch('/api/public/compliance-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { complianceSettings?: ComplianceData } | null) => {
        if (res?.complianceSettings) {
          setCompliance(res.complianceSettings);
        }
      })
      .catch(() => undefined);
  }, []);

  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#0A0A0E] text-slate-400 border-t border-white/10 pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand & Official Operating Info */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <span className="font-black text-xl tracking-tight text-white block">
                  {compliance.brandName || 'Qorbiq AI'}
                </span>
                <span className="text-[10px] text-blue-400 font-semibold tracking-wider uppercase block">
                  Reputation &amp; Review Management Platform
                </span>
              </div>
            </Link>

            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              Intelligent QR, NFC, and AI-assisted Google review infrastructure for local businesses. Customers always write from real visits and post directly on Google.
            </p>

            <div className="space-y-2 pt-1 text-xs">
              {compliance.legalBusinessName && (
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Operated by: <strong className="text-white">{compliance.legalBusinessName}</strong>
                  </span>
                </div>
              )}
              {compliance.gstin ? (
                <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#A9A2FF] shrink-0" />
                  <span>
                    GSTIN: <span className="font-mono text-slate-300">{compliance.gstin}</span>
                  </span>
                </div>
              ) : null}
              <div className="flex items-center gap-2 text-slate-400 text-[11px]">
                <CreditCard className="w-3.5 h-3.5 text-[#A9A2FF] shrink-0" />
                <span>Payments &amp; AutoPay verified via Cashfree Payments</span>
              </div>
            </div>
          </div>

          {/* Platform */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Platform</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/features" className="hover:text-white transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link to="/#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/pricing" className="hover:text-white transition-colors">
                  Pricing
                </Link>
              </li>
            </ul>
          </div>

          {/* Company & Resources */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Company &amp; Help</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact
                </Link>
              </li>
              <li>
                <Link to="/#faq" className="hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Client Login
                </Link>
              </li>
              <li>
                <Link to="/signup" className="hover:text-white transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Legal</h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <Link to="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-white transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-white transition-colors">
                  Cancellation &amp; Refund Policy
                </Link>
              </li>
              <li>
                <Link to="/subscription-terms" className="hover:text-white transition-colors">
                  Subscription Terms
                </Link>
              </li>
            </ul>
          </div>

          {/* Support Details */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">Support</h4>
            <ul className="space-y-2.5 text-xs">
              {compliance.supportEmail && (
                <li className="flex items-start gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#A9A2FF] shrink-0 mt-0.5" />
                  <a
                    href={`mailto:${compliance.supportEmail}`}
                    className="text-slate-300 hover:text-white break-all"
                  >
                    {compliance.supportEmail}
                  </a>
                </li>
              )}
              {compliance.supportPhone && (
                <li className="flex items-start gap-2">
                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <a
                    href={`tel:${compliance.supportPhone.replace(/\s+/g, '')}`}
                    className="text-slate-300 hover:text-white"
                  >
                    {compliance.supportPhone}
                  </a>
                </li>
              )}
              {(compliance.city || compliance.state) && (
                <li className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="text-slate-400">
                    {[compliance.city, compliance.state, compliance.country].filter(Boolean).join(', ')}
                  </span>
                </li>
              )}
              {compliance.supportHours && (
                <li className="flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span className="text-slate-400">{compliance.supportHours}</span>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-[11px] text-slate-400">
          <div className="space-y-1 text-center md:text-left">
            <p>
              &copy; {currentYear} {compliance.brandName || 'Qorbiq AI'}. All rights reserved.
            </p>
            <p className="max-w-2xl leading-relaxed">
              Google and Google Business Profile are registered trademarks of Google LLC. Qorbiq AI is an independent software platform and is not affiliated with or endorsed by Google LLC.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/terms" className="hover:text-white transition-colors">
              Terms
            </Link>
            <Link to="/privacy" className="hover:text-white transition-colors">
              Privacy
            </Link>
            <Link to="/refund-policy" className="hover:text-white transition-colors">
              Refund Policy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
