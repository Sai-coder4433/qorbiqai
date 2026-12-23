import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';

interface PublicNavbarProps {
  activePage?: 'home' | 'features' | 'pricing' | 'contact' | 'terms' | 'privacy' | 'refund' | 'subscription';
}

export const QorbiqLogoMark: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'w-8 h-8 rounded-[10px]' : 'w-9 h-9 rounded-[11px]';
  return (
    <div
      className={`${dim} bg-gradient-to-br from-[#5145D9] to-[#302A91] flex items-center justify-center text-white shadow-[0_6px_18px_rgba(81,69,217,0.28)] shrink-0`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]'}
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="2" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="2" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.75" stroke="currentColor" strokeWidth="2" />
        <path
          d="M14.5 14.5h2.25v2.25H14.5zm3.75 0H20.5v2.25h-2.25zm0 3.75H20.5V20.5h-2.25zm-3.75 0h2.25V20.5H14.5z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
};

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ activePage }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/' || activePage === 'home';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navItems = [
    { label: 'Platform', to: isHome ? '/#platform' : '/features', active: false },
    { label: 'Features', to: '/features', active: activePage === 'features' || location.pathname === '/features' },
    { label: 'How It Works', to: '/#how-it-works', active: false },
    { label: 'Pricing', to: '/pricing', active: activePage === 'pricing' || location.pathname === '/pricing' },
    { label: 'Resources', to: '/contact', active: activePage === 'contact' || location.pathname === '/contact' }
  ];

  const handleAnchorOrRoute = (to: string) => {
    setMobileMenuOpen(false);
    if (to.startsWith('/#') && location.pathname === '/') {
      const targetId = to.slice(2);
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/85 backdrop-blur-xl border-b border-[#E9EAF0] shadow-[0_8px_30px_rgba(17,19,24,0.05)]'
          : 'bg-white/75 backdrop-blur-md border-b border-transparent'
      }`}
    >
      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between transition-[height] duration-300 ${
          scrolled ? 'h-16' : 'h-[74px]'
        }`}
      >
        {/* Left: Brand Logo & Wordmark */}
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="transition-transform duration-200 group-hover:scale-[1.04]">
            <QorbiqLogoMark />
          </div>
          <div className="leading-none">
            <span className="font-bold text-[17px] tracking-[-0.02em] text-[#111318] block">
              Qorbiq AI
            </span>
            <span className="text-[10px] font-medium text-[#697080] tracking-[0.04em] uppercase block mt-0.5">
              Reputation OS
            </span>
          </div>
        </Link>

        {/* Center Navigation */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2" aria-label="Primary">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              onClick={() => handleAnchorOrRoute(item.to)}
              className={`px-3.5 py-2 rounded-full text-[13px] font-medium transition-colors ${
                item.active
                  ? 'bg-[#F0EEFF] text-[#5145D9] font-semibold'
                  : 'text-[#697080] hover:text-[#111318] hover:bg-[#F5F7FA]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Right: Login + Get Started CTA */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <Link
            to="/login"
            className="px-4 py-2 rounded-full text-[13px] font-semibold text-[#111318] hover:bg-[#F5F7FA] transition-colors"
          >
            Login
          </Link>
          <Link
            to="/signup"
            className="px-5 py-2.5 rounded-full bg-[#5145D9] hover:bg-[#302A91] text-white text-[13px] font-semibold shadow-[0_8px_20px_rgba(81,69,217,0.24)] transition-all duration-200 flex items-center gap-1.5"
          >
            <span>Get Started</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Mobile Toggle */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            to="/signup"
            className="px-3.5 py-1.5 rounded-full bg-[#5145D9] text-white text-xs font-semibold"
          >
            Get Started
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="p-2 rounded-xl text-[#111318] hover:bg-[#F5F7FA] transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E9EAF0] bg-white/98 backdrop-blur-xl px-4 pt-3 pb-6 space-y-3 shadow-lg">
          <nav className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => handleAnchorOrRoute(item.to)}
                className={`px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-colors ${
                  item.active
                    ? 'bg-[#F0EEFF] text-[#5145D9] font-semibold'
                    : 'text-[#111318] hover:bg-[#F5F7FA]'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-[#E9EAF0] mt-2 grid grid-cols-2 gap-1">
              <Link
                to="/terms"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-xs font-medium text-[#697080] hover:text-[#111318]"
              >
                Terms
              </Link>
              <Link
                to="/privacy"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-xs font-medium text-[#697080] hover:text-[#111318]"
              >
                Privacy
              </Link>
              <Link
                to="/refund-policy"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-xs font-medium text-[#697080] hover:text-[#111318]"
              >
                Refund Policy
              </Link>
              <Link
                to="/subscription-terms"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-xs font-medium text-[#697080] hover:text-[#111318]"
              >
                AutoPay Terms
              </Link>
            </div>
          </nav>

          <div className="pt-3 border-t border-[#E9EAF0] flex flex-col gap-2">
            <Link
              to="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 text-[13px] font-semibold text-[#111318] hover:bg-[#F5F7FA] rounded-full border border-[#E9EAF0] transition-colors"
            >
              Login
            </Link>
            <Link
              to="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 bg-[#5145D9] hover:bg-[#302A91] text-white text-[13px] font-semibold rounded-full transition-colors flex items-center justify-center gap-1.5"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
