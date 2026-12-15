import { useLayoutEffect, useRef } from 'react';
import type { DatasetKey } from '../../types/research';
import { DATASET_COPY } from '../../data/config';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';

/** Segmented dataset switcher with a sliding indicator. */
export function DatasetSwitcher({ value, onChange, className = '', size = 'md' }: { value: DatasetKey; onChange: (d: DatasetKey) => void; className?: string; size?: 'sm' | 'md' }) {
  const wrap = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    const w = wrap.current;
    const i = ind.current;
    if (!w || !i) return;
    const place = (animate: boolean) => {
      const btn = w.querySelector<HTMLElement>(`[data-key="${value}"]`);
      if (!btn) return;
      const vars = { x: btn.offsetLeft, width: btn.offsetWidth };
      if (animate && !isReducedMotion()) gsap.to(i, { ...vars, duration: 0.45, ease: EASE.out });
      else gsap.set(i, vars);
    };
    place(placed.current);
    placed.current = true;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(w);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div ref={wrap} role="radiogroup" aria-label="Research dataset" className={`relative inline-flex rounded-md border border-line bg-surface p-[3px] ${className}`}>
      <span ref={ind} aria-hidden="true" className="absolute bottom-[3px] left-0 top-[3px] rounded-[4px] bg-selected shadow-[inset_0_0_0_1px_var(--c-line-strong)]" />
      {(['manual', 'flagged'] as const).map((d) => (
        <button
          key={d}
          data-key={d}
          type="button"
          role="radio"
          aria-checked={value === d}
          onClick={() => value !== d && onChange(d)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault();
              onChange(d === 'manual' ? 'flagged' : 'manual');
            }
          }}
          tabIndex={value === d ? 0 : -1}
          className={`t-ui relative z-[1] rounded-[4px] font-semibold transition-colors duration-200 ${size === 'sm' ? 'px-2.5 py-1 text-[12.5px]' : 'px-3.5 py-1.5 text-[13.5px]'} ${value === d ? 'text-ink' : 'text-muted hover:text-ink'}`}
        >
          {DATASET_COPY[d].title}
        </button>
      ))}
    </div>
  );
}
