import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  MessageSquareOff,
  PenLine,
  QrCode,
  Radio,
  Repeat,
  Search,
  ShieldCheck,
  Star
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface JourneyStep {
  num: string;
  id: 'discover' | 'scan' | 'rate' | 'write' | 'done';
  label: string;
  summary: string;
}

const JOURNEY_STEPS: JourneyStep[] = [
  {
    num: '01',
    id: 'discover',
    label: 'QR Code Discovery',
    summary: 'QR/NFC counter stand and phone meet with an instant scan beam.'
  },
  {
    num: '02',
    id: 'scan',
    label: 'Customer Scans QR',
    summary: 'Camera viewfinder focuses on the QR code and opens your page.'
  },
  {
    num: '03',
    id: 'rate',
    label: 'Review Experience Opens',
    summary: 'Customer sees your business page and freely selects 1–5 stars.'
  },
  {
    num: '04',
    id: 'write',
    label: 'Customer Writes Feedback',
    summary: 'Editable review box with optional “Help me write” draft clarity.'
  },
  {
    num: '05',
    id: 'done',
    label: 'Journey Completed',
    summary: 'Customer approves their own words and finishes smoothly.'
  }
];

interface ProblemCard {
  num: string;
  tag: string;
  title: string;
  description: string;
  impactNote: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PROBLEM_CARDS: ProblemCard[] = [
  {
    num: '01',
    tag: 'MEMORY DROP-OFF',
    title: 'Customers Forget to Leave Reviews.',
    description:
      'Even after a great experience, customers may forget to share their feedback later.',
    impactNote: 'Without an immediate counter prompt, goodwill fades within minutes.',
    icon: Clock
  },
  {
    num: '02',
    tag: 'PROCESS GAP',
    title: 'Feedback Collection Is Inconsistent.',
    description:
      'Without a simple process, businesses can struggle to make feedback collection a regular part of the customer experience.',
    impactNote: 'Relying on verbal reminders breaks down during busy hours.',
    icon: Repeat
  },
  {
    num: '03',
    tag: 'SILENT SATISFACTION',
    title: 'Your Best Experiences Go Unshared.',
    description:
      'Many satisfied customers never get around to sharing what they genuinely appreciated.',
    impactNote: 'Everyday compliments stay offline instead of informing new visitors.',
    icon: MessageSquareOff
  },
  {
    num: '04',
    tag: 'INSIGHT EFFORT',
    title: 'Understanding Customer Feedback Takes Effort.',
    description:
      'Collecting feedback is only the beginning. Understanding what customers value also matters.',
    impactNote: 'Manual tracking hides recurring strengths across service and products.',
    icon: Compass
  },
  {
    num: '05',
    tag: 'ACCESS FRICTION',
    title: 'Traditional Review Sharing Has Friction.',
    description:
      'Customers may not know where to go or how to access the right review destination.',
    impactNote: 'Searching manually for a listing drops completion rates sharply.',
    icon: Search
  }
];

/** Recognizable static vector QR matrix (Finder patterns + crisp modules) */
const QrVectorGraphic: React.FC<{ className?: string }> = ({ className = 'w-20 h-20' }) => (
  <svg viewBox="0 0 84 84" className={className} aria-label="Qorbiq Dynamic QR Code" role="img">
    <rect width="84" height="84" rx="6" fill="#FFFFFF" />
    {/* Top-Left Finder */}
    <rect x="6" y="6" width="22" height="22" rx="3" fill="#111318" />
    <rect x="10" y="10" width="14" height="14" rx="1.5" fill="#FFFFFF" />
    <rect x="13" y="13" width="8" height="8" rx="1" fill="#5145D9" />
    {/* Top-Right Finder */}
    <rect x="56" y="6" width="22" height="22" rx="3" fill="#111318" />
    <rect x="60" y="10" width="14" height="14" rx="1.5" fill="#FFFFFF" />
    <rect x="63" y="13" width="8" height="8" rx="1" fill="#5145D9" />
    {/* Bottom-Left Finder */}
    <rect x="6" y="56" width="22" height="22" rx="3" fill="#111318" />
    <rect x="10" y="60" width="14" height="14" rx="1.5" fill="#FFFFFF" />
    <rect x="13" y="63" width="8" height="8" rx="1" fill="#5145D9" />
    {/* Center & Data Modules */}
    <rect x="34" y="8" width="6" height="6" rx="1" fill="#111318" />
    <rect x="44" y="8" width="6" height="6" rx="1" fill="#111318" />
    <rect x="34" y="18" width="16" height="5" rx="1" fill="#111318" />
    <rect x="8" y="34" width="6" height="6" rx="1" fill="#111318" />
    <rect x="18" y="34" width="6" height="14" rx="1" fill="#111318" />
    <rect x="30" y="32" width="10" height="10" rx="2" fill="#5145D9" />
    <rect x="46" y="34" width="6" height="6" rx="1" fill="#111318" />
    <rect x="58" y="34" width="8" height="6" rx="1" fill="#111318" />
    <rect x="70" y="34" width="8" height="8" rx="1" fill="#111318" />
    <rect x="34" y="48" width="14" height="6" rx="1" fill="#111318" />
    <rect x="54" y="46" width="6" height="10" rx="1" fill="#111318" />
    <rect x="66" y="48" width="12" height="6" rx="1" fill="#111318" />
    <rect x="34" y="60" width="8" height="8" rx="1" fill="#111318" />
    <rect x="46" y="60" width="14" height="6" rx="1" fill="#5145D9" />
    <rect x="66" y="60" width="12" height="12" rx="2" fill="#111318" />
    <rect x="34" y="72" width="18" height="6" rx="1" fill="#111318" />
    <rect x="56" y="72" width="6" height="6" rx="1" fill="#111318" />
  </svg>
);

export const BusinessProblemSection: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const filmTrackRef = useRef<HTMLDivElement>(null);
  const problemTrackRef = useRef<HTMLDivElement>(null);
  const filmProgressRef = useRef<HTMLDivElement>(null);
  const cardProgressRef = useRef<HTMLDivElement>(null);

  // Interactive product demo state (synced cleanly with scroll film + interactive taps)
  const [activeFilmIdx, setActiveFilmIdx] = useState(0);
  const [activeProblemIdx, setActiveProblemIdx] = useState(0);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);
  const [draftText, setDraftText] = useState(
    'Polite desk team, clean counter space, and fast checkout during our visit.'
  );
  const [aiPolished, setAiPolished] = useState(false);
  const userInteractedRef = useRef(false);

  const handleToggleAiHelp = () => {
    setAiPolished((prev) => {
      const next = !prev;
      setDraftText(
        next
          ? 'The counter team was attentive and welcoming, the store felt tidy, and billing was smooth from start to finish.'
          : 'Polite desk team, clean counter space, and fast checkout during our visit.'
      );
      return next;
    });
  };

  const scrollToFilmStep = (idx: number) => {
    const track = filmTrackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(0, track.offsetHeight - window.innerHeight);
    const ratios = [0.06, 0.28, 0.5, 0.72, 0.94];
    window.scrollTo({ top: Math.round(top - 64 + scrollable * (ratios[idx] ?? 0)), behavior: 'smooth' });
  };

  const scrollToProblemCard = (idx: number) => {
    const track = problemTrackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(0, track.offsetHeight - window.innerHeight);
    const ratios = [0.08, 0.3, 0.52, 0.73, 0.93];
    window.scrollTo({ top: Math.round(top - 64 + scrollable * (ratios[idx] ?? 0)), behavior: 'smooth' });
  };

  useEffect(() => {
    const root = rootRef.current;
    const filmTrack = filmTrackRef.current;
    const problemTrack = problemTrackRef.current;
    if (!root || !filmTrack || !problemTrack) return;

    const mm = gsap.matchMedia();

    // DESKTOP (1024px+): Master GSAP timelines for (1) Product Film & (2) 5 Problem Cards
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      // Heading text reveal (always high-contrast readable)
      gsap.fromTo(
        '.bp-intro-reveal',
        { y: 14, opacity: 0.85 },
        {
          y: 0,
          opacity: 1,
          duration: 0.4,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.bp-intro-header',
            start: 'top 96%',
            once: true
          }
        }
      );

      // Master Timeline 1: Scroll-Controlled 5-Step Customer Journey Film
      const standEl = filmTrack.querySelector('.bp-stand-3d');
      const phoneEl = filmTrack.querySelector('.bp-phone-3d');
      const qrBadge = filmTrack.querySelector('.bp-qr-detected-pill');
      const scanBeam = filmTrack.querySelector('.bp-qr-scan-beam');
      const screens = gsap.utils.toArray<HTMLElement>('.bp-desktop-screen', filmTrack);

      if (standEl && phoneEl && screens.length === 4) {
        // Screens: [0]=CameraScan, [1]=Rate(1-5), [2]=WriteFeedback, [3]=Completed
        gsap.set(screens, { opacity: 0, y: 12, pointerEvents: 'none' });
        gsap.set(screens[0], { opacity: 1, y: 0, pointerEvents: 'auto' });

        const filmTl = gsap.timeline({
          scrollTrigger: {
            trigger: filmTrack,
            start: 'top 64px',
            end: 'bottom bottom',
            scrub: 0.15,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (filmProgressRef.current) {
                filmProgressRef.current.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
              }
              const p = self.progress;
              const stepIdx = p < 0.2 ? 0 : p < 0.4 ? 1 : p < 0.62 ? 2 : p < 0.82 ? 3 : 4;
              setActiveFilmIdx((prev) => (prev === stepIdx ? prev : stepIdx));
            }
          }
        });

        // Step 01 (0.0 -> 1.0): Stand from left, Phone from right, QR beam sweeps, "QR Code Detected" reveals
        filmTl
          .fromTo(
            standEl,
            { x: -28, rotateY: 16, rotateX: 8, scale: 0.94, opacity: 0.8 },
            { x: 0, rotateY: 8, rotateX: 3, scale: 1, opacity: 1, duration: 0.55, ease: 'power2.out' },
            0
          )
          .fromTo(
            phoneEl,
            { x: 28, rotateY: -16, rotateX: 6, scale: 0.94, opacity: 0.8 },
            { x: 0, rotateY: -6, rotateX: 2, scale: 1, opacity: 1, duration: 0.55, ease: 'power2.out' },
            0
          )
          .fromTo(scanBeam, { y: 0, opacity: 0.3 }, { y: 74, opacity: 1, duration: 0.65, ease: 'power1.inOut' }, 0.1)
          .fromTo(qrBadge, { y: 8, scale: 0.9, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.35 }, 0.5)

          // Step 02 -> Step 03 (1.1 -> 2.4): Camera focusing finishes, transitions smoothly into Review Rating Screen
          .to(scanBeam, { y: 12, duration: 0.55, ease: 'power1.inOut' }, 1.05)
          .to(screens[0], { opacity: 0, y: -10, pointerEvents: 'none', duration: 0.25 }, 1.75)
          .to(phoneEl, { rotateY: -2, rotateX: 1, duration: 0.45, ease: 'power1.inOut' }, 1.8)
          .fromTo(
            screens[1],
            { opacity: 0, y: 12, pointerEvents: 'none' },
            { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.3, ease: 'power2.out' },
            1.95
          )
          .fromTo(
            '.bp-star-btn',
            { scale: 0.65, opacity: 0 },
            { scale: 1, opacity: 1, stagger: 0.06, duration: 0.22, ease: 'back.out(1.7)' },
            2.1
          )

          // Step 04 (2.95 -> 3.95): Customer Writes Feedback + Optional AI "Help me write"
          .to(screens[1], { opacity: 0, y: -10, pointerEvents: 'none', duration: 0.25 }, 2.95)
          .fromTo(
            screens[2],
            { opacity: 0, y: 12, pointerEvents: 'none' },
            { opacity: 1, y: 0, pointerEvents: 'auto', duration: 0.3, ease: 'power2.out' },
            3.12
          )

          // Step 05 (4.05 -> 5.0): Clean Completion State connected to Stand
          .to(screens[2], { opacity: 0, y: -10, pointerEvents: 'none', duration: 0.25 }, 4.0)
          .to(standEl, { rotateY: 4, scale: 0.98, duration: 0.4 }, 4.0)
          .to(phoneEl, { rotateY: 0, scale: 1.02, duration: 0.4 }, 4.0)
          .fromTo(
            screens[3],
            { opacity: 0, y: 12, scale: 0.97, pointerEvents: 'none' },
            { opacity: 1, y: 0, scale: 1, pointerEvents: 'auto', duration: 0.35, ease: 'power2.out' },
            4.18
          )
          .to(screens[3], { opacity: 1, duration: 0.47 }, 4.53);
      }

      // Master Timeline 2: Sequential 5 Business Problem Cards (Left, Right, Below, Depth/Scale, Final)
      const pCards = gsap.utils.toArray<HTMLElement>('.bp-problem-card', problemTrack);
      if (pCards.length === 5) {
        gsap.set(pCards, {
          opacity: 0,
          scale: 0.94,
          transformPerspective: 1200,
          transformOrigin: 'center center'
        });

        const cardTl = gsap.timeline({
          scrollTrigger: {
            trigger: problemTrack,
            start: 'top 64px',
            end: 'bottom bottom',
            scrub: 0.15,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (cardProgressRef.current) {
                cardProgressRef.current.style.transform = `scaleX(${Math.max(0.05, self.progress)})`;
              }
              const t = self.progress * 5;
              const nextIdx = Math.min(4, Math.max(0, Math.floor(t)));
              setActiveProblemIdx((prev) => (prev === nextIdx ? prev : nextIdx));
            }
          }
        });

        // Equal 1.0-unit windows matching 01..05 selector cleanly (0..5)
        cardTl
          // 01: Enters from LEFT -> Holds -> Exits
          .fromTo(pCards[0], { x: -56, y: 0, opacity: 0, scale: 0.94 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out' }, 0)
          .to(pCards[0], { opacity: 1, duration: 0.54 }, 0.24)
          .to(pCards[0], { x: 24, opacity: 0, scale: 0.96, duration: 0.2, ease: 'power2.in' }, 0.78)

          // 02: Enters from RIGHT -> Holds -> Exits
          .fromTo(pCards[1], { x: 56, y: 0, opacity: 0, scale: 0.94 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out' }, 1.0)
          .to(pCards[1], { opacity: 1, duration: 0.54 }, 1.24)
          .to(pCards[1], { x: -24, opacity: 0, scale: 0.96, duration: 0.2, ease: 'power2.in' }, 1.78)

          // 03: Enters from BELOW -> Holds -> Exits
          .fromTo(pCards[2], { x: 0, y: 44, opacity: 0, scale: 0.94 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out' }, 2.0)
          .to(pCards[2], { opacity: 1, duration: 0.54 }, 2.24)
          .to(pCards[2], { y: -26, opacity: 0, scale: 0.96, duration: 0.2, ease: 'power2.in' }, 2.78)

          // 04: Enters with subtle DEPTH & SCALE -> Holds -> Exits
          .fromTo(pCards[3], { x: 0, y: 12, rotateX: 5, scale: 0.9, opacity: 0 }, { x: 0, y: 0, rotateX: 0, scale: 1, opacity: 1, duration: 0.24, ease: 'power2.out' }, 3.0)
          .to(pCards[3], { opacity: 1, duration: 0.54 }, 3.24)
          .to(pCards[3], { scale: 0.94, rotateX: -3, opacity: 0, duration: 0.2, ease: 'power2.in' }, 3.78)

          // 05: Enters as FINAL FOCUSED CARD -> Stays readable
          .fromTo(pCards[4], { x: 0, y: 34, opacity: 0, scale: 0.94 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 0.24, ease: 'power2.out' }, 4.0)
          .to(pCards[4], { opacity: 1, duration: 0.76 }, 4.24);
      }

      ScrollTrigger.refresh();
    });

    // MOBILE & TABLET (< 1024px): Natural vertical scroll, visible & animated QR/Phone + independent card entrances
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        '.bp-intro-reveal',
        { y: 14, opacity: 0.85 },
        {
          y: 0,
          opacity: 1,
          duration: 0.35,
          stagger: 0.05,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: { trigger: '.bp-intro-header', start: 'top 98%', once: true }
        }
      );

      // Stand scan beam gentle continuous sweep + entrance
      const mobileStand = root.querySelector('.bp-mobile-stand');
      const mobilePhone = root.querySelector('.bp-mobile-phone');
      const mobileBeam = root.querySelector('.bp-mobile-scan-beam');

      if (mobileStand) {
        gsap.fromTo(
          mobileStand,
          { y: 18, scale: 0.97, opacity: 0.65 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.35,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: mobileStand, start: 'top 96%', toggleActions: 'play none none reverse' }
          }
        );
      }
      if (mobileBeam) {
        gsap.to(mobileBeam, { y: 66, duration: 1.5, repeat: -1, yoyo: true, ease: 'power1.inOut' });
      }
      if (mobilePhone) {
        gsap.fromTo(
          mobilePhone,
          { y: 18, scale: 0.97, opacity: 0.7 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.35,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: mobilePhone,
              start: 'top 96%',
              end: 'bottom 20%',
              toggleActions: 'play none none reverse',
              onUpdate: (self) => {
                if (userInteractedRef.current) return;
                const p = self.progress;
                const stage = p < 0.3 ? 0 : p < 0.58 ? 2 : p < 0.84 ? 3 : 4;
                setActiveFilmIdx((prev) => (prev === stage ? prev : stage));
              }
            }
          }
        );
      }

      // Independent vertical scroll animation for each of the 5 Business Problem Cards on mobile
      const pCards = gsap.utils.toArray<HTMLElement>('.bp-mobile-problem-card', root);
      pCards.forEach((card, idx) => {
        gsap.fromTo(
          card,
          { y: 20, scale: 0.97, opacity: 0.45 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.32,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: card,
              start: 'top 96%',
              toggleActions: 'play none none reverse',
              onEnter: () => setActiveProblemIdx(idx),
              onEnterBack: () => setActiveProblemIdx(idx)
            }
          }
        );
      });

      ScrollTrigger.refresh();
    });

    return () => mm.revert();
  }, []);

  /** Shared interactive Phone Screen inner UI renderer */
  const renderCameraScreen = () => (
    <div className="h-full flex flex-col justify-between bg-[#0B0B0F] text-white p-4">
      <div className="flex items-center justify-between text-[10px] text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Camera className="w-3.5 h-3.5 text-[#A9A2FF]" />
          <span>Camera Viewfinder</span>
        </span>
        <span className="px-2 py-0.5 rounded-full bg-[#5145D9]/30 text-[#C6C1FF] font-mono text-[9px]">
          Auto Focus
        </span>
      </div>

      {/* Camera Scanning Frame */}
      <div className="my-2 mx-auto w-36 h-36 rounded-2xl border border-white/15 bg-white/5 relative flex items-center justify-center p-3">
        <span className="absolute top-1.5 left-1.5 w-3.5 h-3.5 border-t-2 border-l-2 border-[#5145D9] rounded-tl-sm" />
        <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 border-t-2 border-r-2 border-[#5145D9] rounded-tr-sm" />
        <span className="absolute bottom-1.5 left-1.5 w-3.5 h-3.5 border-b-2 border-l-2 border-[#5145D9] rounded-bl-sm" />
        <span className="absolute bottom-1.5 right-1.5 w-3.5 h-3.5 border-b-2 border-r-2 border-[#5145D9] rounded-br-sm" />
        <QrVectorGraphic className="w-24 h-24 rounded-lg" />
        <div className="pointer-events-none absolute inset-x-3 top-1/2 h-0.5 bg-[#5145D9] shadow-[0_0_12px_#5145D9]" />
      </div>

      <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-center space-y-0.5">
        <div className="text-[10px] font-semibold text-emerald-300 flex items-center justify-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>QR Code Detected</span>
        </div>
        <div className="text-[9px] font-mono text-slate-300">Opening qorbiqai.com/r/yourshop</div>
      </div>
    </div>
  );

  const renderRatingScreen = () => (
    <div className="h-full flex flex-col justify-between bg-[#FFFFFF] p-4">
      <div className="flex items-center justify-between border-b border-[#E9EAF0] pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <QrCode className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#111318]">Your Business Name</div>
            <div className="text-[9px] text-[#697080]">Customer Feedback Page</div>
          </div>
        </div>
        <span className="text-[9px] font-mono text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-full">
          Verified
        </span>
      </div>

      <div className="my-auto space-y-3 text-center py-2">
        <div className="text-[10px] text-[#697080]">Welcome! Thank you for visiting today.</div>
        <h4 className="text-[15px] font-semibold text-[#111318]">How was your experience?</h4>

        {/* Interactive 1–5 Honest Rating Selector (No forced rating, no gating) */}
        <div className="flex items-center justify-center gap-2 py-1" role="radiogroup" aria-label="Select 1 to 5 stars">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = selectedRating !== null && star <= selectedRating;
            return (
              <button
                key={star}
                type="button"
                onClick={() => setSelectedRating(star)}
                aria-label={`${star} star rating`}
                className={`bp-star-btn w-9 h-9 rounded-xl border flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-amber-50 border-amber-300 text-amber-500 scale-105 shadow-2xs'
                    : 'bg-[#F5F7FA] border-[#E9EAF0] text-slate-400 hover:border-amber-300 hover:text-amber-500'
                }`}
              >
                <Star className={`w-4 h-4 ${active ? 'fill-amber-400 text-amber-500' : ''}`} />
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-[#697080] leading-snug">
          {selectedRating
            ? `You selected ${selectedRating} of 5 stars. Honest feedback at every rating.`
            : 'Tap any star (1–5) — customers freely share honest feedback.'}
        </p>
      </div>

      <div className="rounded-xl bg-[#EAF1FF] border border-[#5145D9]/15 px-3 py-2 text-[10px] text-[#302A91] text-center font-medium">
        Same open feedback journey for 1 star and 5 stars
      </div>
    </div>
  );

  const renderWriteScreen = () => (
    <div className="h-full flex flex-col justify-between bg-[#FFFFFF] p-4 space-y-2.5">
      <div className="space-y-0.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5145D9]">
          Your Genuine Feedback
        </div>
        <h4 className="text-[14px] font-semibold text-[#111318]">
          Tell us about your experience.
        </h4>
      </div>

      <div className="space-y-2">
        <textarea
          rows={4}
          aria-label="Editable customer feedback demo"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          className="w-full rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] p-2.5 text-[11px] text-[#111318] leading-relaxed focus:border-[#5145D9] outline-none resize-none"
        />
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleAiHelp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0EEFF] hover:bg-[#5145D9] text-[#5145D9] hover:text-white text-[10px] font-semibold transition-colors cursor-pointer"
          >
            <PenLine className="w-3 h-3" />
            <span>{aiPolished ? 'Show original input' : 'Help me write'}</span>
          </button>
          <span className="text-[9px] text-[#697080]">Fully editable</span>
        </div>
      </div>

      <div className="pt-1 border-t border-[#E9EAF0] flex items-center justify-between text-[10px] text-[#697080]">
        <span className="flex items-center gap-1 text-[#302A91] font-medium">
          <ShieldCheck className="w-3 h-3 text-[#5145D9]" />
          <span>Approve before posting</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#5145D9] text-white font-semibold">
          <span>Google</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </span>
      </div>
    </div>
  );

  const renderDoneScreen = () => (
    <div className="h-full flex flex-col items-center justify-center text-center bg-[#FFFFFF] p-5 space-y-3.5">
      <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
        <Check className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h4 className="text-[15px] font-semibold text-[#111318]">
          Thank you for sharing your experience.
        </h4>
        <p className="text-[11px] text-[#697080] leading-relaxed">
          Your own words were reviewed, copied, and posted directly on Google Business Profile.
        </p>
      </div>
      <div className="w-full rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] px-3 py-2 text-[10px] text-[#302A91] font-medium">
        QR &amp; NFC stand connected · Ready for the next guest
      </div>
    </div>
  );

  return (
    <section
      id="business-problem"
      ref={rootRef}
      className="relative bg-[#FFFFFF] border-b border-[#E9EAF0]"
    >
      {/* ================================================================= */}
      {/* PART A: SCROLL-DRIVEN 3D CUSTOMER JOURNEY DEMONSTRATION           */}
      {/* ================================================================= */}
      {/* DESKTOP STICKY STAGE (lg+) */}
      <div ref={filmTrackRef} className="hidden lg:block relative h-[320vh]">
        <div className="sticky top-16 h-[calc(100vh-4rem)] min-h-[600px] flex items-center px-8 overflow-x-clip">
          <div className="max-w-7xl mx-auto w-full grid grid-cols-12 gap-10 xl:gap-14 items-center">
            {/* Left Editorial Anchor & 5-Step Journey Tracker */}
            <div className="bp-intro-header col-span-5 space-y-6">
              <div className="space-y-3.5">
                <span className="bp-intro-reveal inline-block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
                  The Business Problem
                </span>
                <h2 className="bp-intro-reveal text-[clamp(2rem,3.4vw,3.1rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.08]">
                  Great Businesses Deserve to Be Discovered.
                </h2>
                <p className="bp-intro-reveal text-[15.5px] text-[#697080] leading-[1.65] max-w-md">
                  Your customers may love your business, but turning their experience into genuine online feedback isn&apos;t always easy.
                </p>
              </div>

              {/* 5-Step Interactive Journey Tracker */}
              <div className="space-y-2 pt-2 border-t border-[#E9EAF0]">
                {JOURNEY_STEPS.map((step, idx) => {
                  const isActive = idx === activeFilmIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => scrollToFilmStep(idx)}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition-colors duration-150 cursor-pointer flex items-start gap-3 ${
                        isActive
                          ? 'bg-[#F0EEFF]/75 border-[#5145D9]/30'
                          : 'bg-transparent border-transparent hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md mt-0.5 ${
                          isActive ? 'bg-[#5145D9] text-white' : 'bg-[#F5F7FA] text-[#697080]'
                        }`}
                      >
                        {step.num}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`text-[12.5px] font-semibold ${
                            isActive ? 'text-[#111318]' : 'text-[#697080]'
                          }`}
                        >
                          {step.label}
                        </div>
                        {isActive && (
                          <div className="text-[11px] text-[#302A91] leading-snug mt-0.5">
                            {step.summary}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
                <div className="h-[2px] w-full bg-[#E9EAF0] rounded-full overflow-hidden mt-2">
                  <div
                    ref={filmProgressRef}
                    className="h-full w-full origin-left bg-[#5145D9]"
                    style={{ transform: 'scaleX(0.06)' }}
                  />
                </div>
              </div>
            </div>

            {/* Right Tabletop 3D Product Stage (QR/NFC Stand + Realistic Smartphone) */}
            <div className="col-span-7 flex flex-col items-center justify-center" style={{ perspective: '1600px' }}>
              <div className="relative w-full max-w-[660px] rounded-[28px] bg-[#F5F7FA] border border-[#E9EAF0] p-8 xl:p-10 shadow-[0_24px_70px_rgba(17,19,24,0.06)]">
                {/* Subtle Tabletop Plinth Floor */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-10 bottom-6 h-10 rounded-full bg-[#111318]/8 blur-xl"
                />

                <div className="relative grid grid-cols-12 gap-6 items-center" style={{ transformStyle: 'preserve-3d' }}>
                  {/* 3D CSS Perspective Physical QR/NFC Stand (5 cols) */}
                  <div className="bp-stand-3d col-span-5 flex flex-col items-center">
                    <div className="relative w-full max-w-[220px] rounded-[24px] bg-[#111318] p-4 text-white border border-white/15 shadow-[0_24px_50px_rgba(17,19,24,0.3)]">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                          Qorbiq Stand
                        </span>
                        <span className="w-6 h-6 rounded-full bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF]">
                          <Radio className="w-3 h-3" />
                        </span>
                      </div>

                      {/* Recognizable QR Area + Animated Scan Beam */}
                      <div className="relative rounded-2xl bg-white p-3 flex flex-col items-center gap-2 overflow-hidden">
                        <QrVectorGraphic className="w-24 h-24" />
                        <div className="bp-qr-scan-beam pointer-events-none absolute inset-x-2 top-2 h-0.5 bg-[#5145D9] shadow-[0_0_12px_#5145D9]" />
                        <span className="text-[9px] font-mono font-semibold text-[#5145D9]">
                          Tap NFC · Scan QR
                        </span>
                      </div>

                      <div className="mt-3 text-center text-[10px] text-slate-300 font-medium">
                        Counter Touchpoint
                      </div>
                    </div>
                    {/* Stand Pedestal Plinth */}
                    <div className="w-[82%] h-3 rounded-b-xl bg-[#272A37] border-x border-b border-white/15 shadow-lg" />

                    <div className="bp-qr-detected-pill mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E9EAF0] shadow-xs text-[10px] font-semibold text-[#302A91]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>QR Code Detected</span>
                    </div>
                  </div>

                  {/* Realistic Interactive Smartphone Mockup (7 cols) */}
                  <div className="bp-phone-3d col-span-7 flex justify-center">
                    <div className="w-full max-w-[300px] rounded-[34px] bg-[#111318] p-2.5 shadow-[0_32px_70px_rgba(17,19,24,0.28)] border border-white/15">
                      {/* Phone Top Speaker Pill */}
                      <div className="mx-auto w-20 h-1.5 rounded-full bg-slate-800 mb-2" />
                      {/* Bounded Screen Viewport */}
                      <div className="relative h-[340px] rounded-[24px] bg-white overflow-hidden">
                        <div className="bp-desktop-screen absolute inset-0">{renderCameraScreen()}</div>
                        <div className="bp-desktop-screen absolute inset-0">{renderRatingScreen()}</div>
                        <div className="bp-desktop-screen absolute inset-0">{renderWriteScreen()}</div>
                        <div className="bp-desktop-screen absolute inset-0">{renderDoneScreen()}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* DESKTOP ACT B: 5 SEQUENTIAL BUSINESS PROBLEM CARDS                */}
      {/* Left: Editorial Anchor | Right: Sequential Directional Cards      */}
      {/* ================================================================= */}
      <div ref={problemTrackRef} className="hidden lg:block relative h-[330vh] bg-[#F5F7FA] border-t border-[#E9EAF0]">
        <div className="sticky top-16 h-[calc(100vh-4rem)] min-h-[560px] flex items-center px-8 overflow-x-clip">
          <div className="max-w-7xl mx-auto w-full grid grid-cols-12 gap-12 items-center">
            {/* Left Anchor & 5-Card Selector */}
            <div className="col-span-5 space-y-6">
              <div className="space-y-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
                  Why Reviews Slip Away
                </span>
                <h3 className="text-[clamp(1.85rem,3vw,2.75rem)] font-medium tracking-[-0.03em] text-[#111318] leading-[1.1]">
                  Five Friction Points Businesses Face Every Day.
                </h3>
                <p className="text-[15px] text-[#697080] leading-[1.65] max-w-md">
                  Without an effortless stand-to-phone journey, satisfied customers rarely make it to your Google profile.
                </p>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#E9EAF0] max-w-md">
                <div className="grid grid-cols-5 gap-1.5">
                  {PROBLEM_CARDS.map((card, idx) => {
                    const isActive = idx === activeProblemIdx;
                    return (
                      <button
                        key={card.num}
                        type="button"
                        onClick={() => scrollToProblemCard(idx)}
                        className={`py-2 px-2 rounded-lg text-center border text-[11px] font-mono font-semibold transition-colors duration-150 cursor-pointer ${
                          isActive
                            ? 'bg-[#5145D9] text-white border-[#5145D9]'
                            : 'bg-white text-[#697080] border-[#E9EAF0] hover:border-[#5145D9]/35'
                        }`}
                      >
                        {card.num}
                      </button>
                    );
                  })}
                </div>
                <div className="h-[2px] w-full bg-[#E9EAF0] rounded-full overflow-hidden">
                  <div
                    ref={cardProgressRef}
                    className="h-full w-full origin-left bg-[#5145D9]"
                    style={{ transform: 'scaleX(0.05)' }}
                  />
                </div>
              </div>
            </div>

            {/* Right Sequential Stage (Card 01 Left, 02 Right, 03 Below, 04 Depth, 05 Final) */}
            <div className="col-span-7 flex justify-end">
              <div className="relative w-full max-w-[580px] h-[340px]" style={{ perspective: '1200px' }}>
                {PROBLEM_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <article
                      key={card.num}
                      className="bp-problem-card absolute inset-0 rounded-[24px] bg-[#FFFFFF] border border-[#E9EAF0] shadow-[0_24px_60px_rgba(17,19,24,0.06)] p-8 flex flex-col justify-between gap-6"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="text-[11px] font-mono font-semibold text-[#5145D9] bg-[#F0EEFF] px-2.5 py-0.5 rounded-md">
                            CARD {card.num}
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#697080]">
                            {card.tag}
                          </span>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E9EAF0] text-[#5145D9] flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <h4 className="text-[26px] font-medium tracking-[-0.025em] text-[#111318] leading-[1.2]">
                          {card.title}
                        </h4>
                        <p className="text-[16px] text-[#697080] leading-[1.6]">{card.description}</p>
                      </div>

                      <div className="pt-4 border-t border-[#E9EAF0] flex items-center justify-between text-[12px] text-[#302A91]">
                        <span className="font-medium">{card.impactNote}</span>
                        <span className="font-mono text-[#697080]">{card.num} / 05</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MOBILE & TABLET DEDICATED EXPERIENCE (< 1024px)                   */}
      {/* Order: 1 Label -> 2 Heading -> 3 Text -> 4 QR Stand ->            */}
      {/*        5 Scan Demo -> 6 Review Screen -> 7 Vertical Cards         */}
      {/* ================================================================= */}
      <div className="lg:hidden py-16 sm:py-20 px-4 sm:px-6 space-y-8 overflow-x-clip">
        {/* 1, 2, 3: Label, Main Heading & Supporting Text */}
        <div className="bp-intro-header space-y-3 max-w-xl mx-auto">
          <span className="bp-intro-reveal inline-block text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
            The Business Problem
          </span>
          <h2 className="bp-intro-reveal text-[1.75rem] sm:text-[2.35rem] font-medium tracking-[-0.03em] text-[#111318] leading-[1.1]">
            Great Businesses Deserve to Be Discovered.
          </h2>
          <p className="bp-intro-reveal text-[14px] sm:text-[16px] text-[#697080] leading-[1.6]">
            Your customers may love your business, but turning their experience into genuine online feedback isn&apos;t always easy.
          </p>
        </div>

        {/* 4: Dedicated QR/NFC Product Visual (Clear & Readable on Mobile) */}
        <div className="bp-mobile-stand max-w-sm mx-auto rounded-[24px] bg-[#F5F7FA] border border-[#E9EAF0] p-5 sm:p-6 flex flex-col items-center space-y-4">
          <div className="relative w-full max-w-[230px] rounded-[20px] bg-[#111318] p-4 text-white border border-white/15 shadow-[0_18px_40px_rgba(17,19,24,0.25)]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#A9A2FF]">
                Qorbiq Stand
              </span>
              <span className="w-6 h-6 rounded-full bg-[#5145D9]/30 border border-[#5145D9]/60 flex items-center justify-center text-[#C6C1FF]">
                <Radio className="w-3 h-3" />
              </span>
            </div>
            <div className="relative rounded-xl bg-white p-3 flex flex-col items-center gap-1.5 overflow-hidden">
              <QrVectorGraphic className="w-24 h-24" />
              <div className="bp-mobile-scan-beam pointer-events-none absolute inset-x-2 top-2 h-0.5 bg-[#5145D9] shadow-[0_0_10px_#5145D9]" />
              <span className="text-[9px] font-mono font-semibold text-[#5145D9]">
                Tap NFC · Scan QR
              </span>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E9EAF0] text-[11px] font-semibold text-[#302A91] shadow-2xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>QR Code Detected</span>
          </div>
        </div>

        {/* 5 & 6: Smartphone Scanning & Interactive Review Screen Demonstration */}
        <div className="bp-mobile-phone max-w-md mx-auto space-y-4">
          <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Customer journey mobile demo stages">
            {[
              { idx: 0, label: 'Scan' },
              { idx: 2, label: 'Rate 1–5' },
              { idx: 3, label: 'Write' },
              { idx: 4, label: 'Done' }
            ].map((tab) => {
              const isSelected =
                (tab.idx === 0 && activeFilmIdx <= 1) || activeFilmIdx === tab.idx;
              return (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => {
                    userInteractedRef.current = true;
                    setActiveFilmIdx(tab.idx);
                  }}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold border transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#5145D9] text-white border-[#5145D9]'
                      : 'bg-[#F5F7FA] text-[#697080] border-[#E9EAF0]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="mx-auto w-full max-w-[320px] rounded-[32px] bg-[#111318] p-2.5 shadow-[0_24px_56px_rgba(17,19,24,0.22)] border border-white/15">
            <div className="mx-auto w-16 h-1 rounded-full bg-slate-800 mb-2" />
            <div className="rounded-[22px] bg-white overflow-hidden min-h-[310px]">
              {activeFilmIdx <= 1 && renderCameraScreen()}
              {activeFilmIdx === 2 && renderRatingScreen()}
              {activeFilmIdx === 3 && renderWriteScreen()}
              {activeFilmIdx === 4 && renderDoneScreen()}
            </div>
          </div>
        </div>

        {/* 7: Vertical Full-Width Business Problem Cards (Independent Scroll Entrance) */}
        <div className="pt-4 border-t border-[#E9EAF0] space-y-4 max-w-xl mx-auto">
          <div className="space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5145D9]">
              Five Friction Points
            </span>
            <h3 className="text-[1.35rem] sm:text-[1.65rem] font-medium tracking-[-0.02em] text-[#111318]">
              Where Customer Feedback Gets Lost
            </h3>
          </div>

          <div className="space-y-3.5">
            {PROBLEM_CARDS.map((card, idx) => {
              const Icon = card.icon;
              const isFocused = idx === activeProblemIdx;
              return (
                <article
                  key={card.num}
                  className={`bp-mobile-problem-card w-full rounded-[20px] border p-5 space-y-3 transition-colors ${
                    isFocused
                      ? 'bg-[#FFFFFF] border-[#5145D9]/35 shadow-[0_14px_34px_rgba(81,69,217,0.08)]'
                      : 'bg-[#F5F7FA] border-[#E9EAF0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-semibold text-[#5145D9] bg-[#F0EEFF] px-2 py-0.5 rounded-md">
                        {card.num}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#697080]">
                        {card.tag}
                      </span>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-white border border-[#E9EAF0] text-[#5145D9] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h4 className="text-[18px] font-medium text-[#111318] leading-snug">
                    {card.title}
                  </h4>
                  <p className="text-[13.5px] text-[#697080] leading-relaxed">{card.description}</p>
                  <div className="pt-2.5 border-t border-[#E9EAF0] text-[11.5px] font-medium text-[#302A91]">
                    {card.impactNote}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
