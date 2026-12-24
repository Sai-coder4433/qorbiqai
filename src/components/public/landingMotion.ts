import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Qorbiq AI Public Design Tokens
 * Single source of truth for typography scale, surface contrast, and GSAP motion easing.
 */
export const QORBIQ_TOKENS = {
  colors: {
    white: '#FFFFFF',
    surface: '#F5F7FA',
    primary: '#5145D9',
    deepIndigo: '#302A91',
    lavender: '#F0EEFF',
    iceBlue: '#EAF1FF',
    ink: '#111318',
    muted: '#697080',
    border: '#E9EAF0',
    dark: '#0B0B0F',
    darkCard: '#15151D'
  },
  motion: {
    easeOut: 'power3.out',
    easeInOut: 'power2.inOut',
    revealDuration: 0.45,
    cardRadius: 'rounded-[20px]'
  }
} as const;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Standard reversible entrance for section blocks & cards.
 * Keeps initial opacity high enough (0.35 -> 1 via fromTo) or fast completion at 96% viewport
 * so cards never stall washed-out during rapid scroll or anchor jumps, while still animating cleanly.
 */
export function registerScrollReveal(
  selector: string,
  root: HTMLElement,
  options?: { y?: number; x?: number; stagger?: number; triggerSelector?: string }
) {
  if (prefersReducedMotion()) return;
  const targets = gsap.utils.toArray<HTMLElement>(selector, root);
  if (targets.length === 0) return;

  const y = options?.y ?? 20;
  const x = options?.x ?? 0;

  if (options?.triggerSelector) {
    gsap.fromTo(
      targets,
      { y, x, opacity: 0.25 },
      {
        y: 0,
        x: 0,
        opacity: 1,
        duration: 0.42,
        stagger: options?.stagger ?? 0.06,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: options.triggerSelector,
          start: 'top 92%',
          toggleActions: 'play none none reverse',
          invalidateOnRefresh: true
        }
      }
    );
    return;
  }

  targets.forEach((el) => {
    gsap.fromTo(
      el,
      { y, x, opacity: 0.25 },
      {
        y: 0,
        x: 0,
        opacity: 1,
        duration: 0.42,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 94%',
          toggleActions: 'play none none reverse',
          invalidateOnRefresh: true
        }
      }
    );
  });
}
