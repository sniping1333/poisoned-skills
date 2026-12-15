import { useEffect, useRef } from 'react';
import { gsap, isReducedMotion } from '../../animation/motion';

/** Monospaced number that tweens between verified values. The DOM always settles on the exact value. */
export function AnimatedNumber({ value, className = '', format, duration = 0.6, countUpOnMount = false }: { value: number; className?: string; format?: (n: number) => string; duration?: number; countUpOnMount?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<number | null>(null);
  const fmt = format ?? ((n: number) => Math.round(n).toLocaleString('en-US'));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = last.current ?? (countUpOnMount ? 0 : value);
    last.current = value;
    if (isReducedMotion() || from === value) {
      el.textContent = fmt(value);
      return;
    }
    const o = { v: from };
    const t = gsap.to(o, { v: value, duration, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)), onComplete: () => (el.textContent = fmt(value)) });
    return () => {
      t.kill();
      el.textContent = fmt(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={ref} className={`t-num ${className}`} aria-label={fmt(value)}>
      {fmt(value)}
    </span>
  );
}
