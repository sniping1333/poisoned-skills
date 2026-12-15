/**
 * Motion system: the single source of timing, easing and reduced-motion policy.
 * Durations are in seconds (GSAP units). These are design targets, never artificial delays.
 */
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { usePreferences } from '../store/preferences';

gsap.registerPlugin(Flip);
gsap.defaults({ ease: 'power3.out' });

export const DUR = {
  feedback: 0.14, // buttons, checkboxes (100–180ms)
  hover: 0.22, // hover (180–250ms)
  content: 0.22, // individual content (150–300ms)
  panel: 0.38, // investigation panel (300–450ms)
  chart: 0.5, // chart updates (300–600ms)
  datasetSwitch: 0.62, // dataset switching (500–800ms)
  datasetOpen: 0.9, // homepage → dataset (700–1100ms)
  camera: 0.85, // major 3D camera (700–1000ms)
} as const;

export const EASE = {
  out: 'power3.out',
  inOut: 'power2.inOut',
  soft: 'sine.inOut',
  expo: 'expo.out',
} as const;

const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Non-hook check, for use inside timeline factories and event handlers. */
export function isReducedMotion(): boolean {
  const pref = usePreferences.getState().motion;
  if (pref === 'reduced') return true;
  if (pref === 'full') return false;
  return !!mq?.matches;
}

export function onSystemMotionChange(cb: () => void): () => void {
  if (!mq) return () => {};
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** Scale a duration for the current motion policy (reduced → near-instant fades). */
export function d(seconds: number): number {
  return isReducedMotion() ? Math.min(seconds, 0.12) : seconds;
}

export { gsap, Flip };
