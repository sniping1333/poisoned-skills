/**
 * Reusable GSAP timeline factories. Each returns a timeline so callers can sequence,
 * reverse or kill it. All factories honour reduced motion via isReducedMotion().
 */
import { DUR, EASE, gsap, isReducedMotion } from './motion';

type Targets = gsap.TweenTarget;

/** Masked line reveal: expects `.line-mask > .line-inner` children. Text stays selectable. */
export function revealLines(root: Element | null, opts: { delay?: number; stagger?: number; duration?: number } = {}) {
  const tl = gsap.timeline({ delay: opts.delay ?? 0 });
  if (!root) return tl;
  const lines = root.querySelectorAll('.line-inner');
  if (isReducedMotion()) {
    tl.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.12 });
    return tl;
  }
  tl.fromTo(lines, { yPercent: 105 }, { yPercent: 0, duration: opts.duration ?? 0.8, ease: EASE.expo, stagger: opts.stagger ?? 0.09, clearProps: 'transform' });
  return tl;
}

/** Gentle upward fade for blocks of content. */
export function riseIn(targets: Targets, opts: { delay?: number; stagger?: number; y?: number; duration?: number } = {}) {
  if (isReducedMotion()) return gsap.fromTo(targets, { opacity: 0 }, { opacity: 1, duration: 0.12, delay: opts.delay ?? 0, clearProps: 'opacity' });
  return gsap.fromTo(
    targets,
    { opacity: 0, y: opts.y ?? 14 },
    { opacity: 1, y: 0, duration: opts.duration ?? 0.6, ease: EASE.out, stagger: opts.stagger ?? 0.06, delay: opts.delay ?? 0, clearProps: 'transform,opacity' },
  );
}

/** Animated number. Writes formatted text into the element; final value is always exact. */
export function countTo(el: HTMLElement | null, to: number, opts: { from?: number; duration?: number; delay?: number; format?: (n: number) => string } = {}) {
  const fmt = opts.format ?? ((n: number) => Math.round(n).toLocaleString('en-US'));
  if (!el) return gsap.timeline();
  if (isReducedMotion()) {
    el.textContent = fmt(to);
    return gsap.timeline();
  }
  const obj = { v: opts.from ?? 0 };
  return gsap.to(obj, {
    v: to,
    duration: opts.duration ?? 1.1,
    delay: opts.delay ?? 0,
    ease: 'power2.out',
    onUpdate: () => {
      el.textContent = fmt(obj.v);
    },
    onComplete: () => {
      el.textContent = fmt(to);
    },
  });
}

/** Stagger the first visible table rows into place (only visible rows — never thousands). */
export function staggerRows(container: Element | null, opts: { delay?: number; max?: number } = {}) {
  if (!container) return gsap.timeline();
  const rows = Array.from(container.querySelectorAll('[data-row]')).slice(0, opts.max ?? 14);
  if (isReducedMotion() || !rows.length) return gsap.timeline();
  return gsap.fromTo(rows, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.36, ease: EASE.out, stagger: 0.025, delay: opts.delay ?? 0, clearProps: 'transform,opacity' });
}

/** Short content swap used when switching records inside a persistent panel. */
export function contentIn(root: Element | null) {
  if (!root) return gsap.timeline();
  const parts = root.querySelectorAll('[data-reveal]');
  if (isReducedMotion()) return gsap.fromTo(parts, { opacity: 0 }, { opacity: 1, duration: 0.1 });
  return gsap.fromTo(parts, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: DUR.content, ease: EASE.out, stagger: 0.04, clearProps: 'transform,opacity' });
}
