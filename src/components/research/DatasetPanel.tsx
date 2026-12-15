import { forwardRef, useEffect, useRef } from 'react';
import { ArrowRight, FileSearch, Layers } from 'lucide-react';
import type { DatasetKey } from '../../types/research';
import { DATASET_COPY } from '../../data/config';
import { countTo } from '../../animation/timelines';
import { gsap, DUR, isReducedMotion } from '../../animation/motion';

interface Props {
  dataset: DatasetKey;
  count: number | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
  animateCount: boolean;
  onOpen: (dataset: DatasetKey) => void;
}

/** Homepage dataset selection panel. Hover choreography is deliberately small and precise. */
export const DatasetPanel = forwardRef<HTMLAnchorElement, Props>(function DatasetPanel({ dataset, count, status, animateCount, onOpen }, ref) {
  const copy = DATASET_COPY[dataset];
  const num = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLAnchorElement | null>(null);
  const Icon = dataset === 'manual' ? FileSearch : Layers;

  useEffect(() => {
    if (count === null || !num.current) return;
    if (animateCount) {
      const t = countTo(num.current, count, { duration: 1.2, delay: 0.15 });
      return () => {
        t.kill();
      };
    }
    num.current.textContent = count.toLocaleString('en-US');
  }, [count, animateCount]);

  const hover = (on: boolean) => {
    const el = inner.current;
    if (!el || isReducedMotion()) return;
    gsap.to(el, { y: on ? -4 : 0, duration: DUR.hover, ease: 'power2.out', overwrite: 'auto' });
    gsap.to(el.querySelector('[data-icon]'), { rotate: on ? -6 : 0, y: on ? -1 : 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
    gsap.to(el.querySelector('[data-arrow]'), { x: on ? 5 : 0, duration: DUR.hover, ease: 'power2.out', overwrite: 'auto' });
    gsap.to(el.querySelector('[data-accent]'), { scaleX: on ? 1 : 0, duration: 0.3, ease: 'power3.out', overwrite: 'auto' });
  };

  return (
    <a
      ref={(el) => {
        inner.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      href={copy.route}
      data-dataset-panel={dataset}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onOpen(dataset);
      }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && hover(true)}
      onPointerLeave={() => hover(false)}
      onFocus={() => hover(true)}
      onBlur={() => hover(false)}
      className="group relative flex min-h-[220px] flex-col rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-sm)] outline-none transition-[border-color,box-shadow] duration-200 hover:border-accent/60 hover:shadow-[var(--shadow-md)] focus-visible:border-accent focus-visible:shadow-[var(--shadow-md)] xl:p-6"
      aria-label={`${copy.title}: ${count !== null ? `${count.toLocaleString('en-US')} instances. ` : ''}${copy.panelDescription} ${copy.panelAction}`}
    >
      <span data-accent aria-hidden="true" className="absolute left-5 right-5 top-0 h-[2px] origin-left scale-x-0 rounded-full bg-accent xl:left-6 xl:right-6" />
      <div className="flex items-start justify-between gap-4">
        <span className="t-eyebrow">{copy.panelLabel}</span>
        <span data-icon className="grid h-9 w-9 place-items-center rounded-md border border-line text-accent">
          <Icon size={17} strokeWidth={1.6} />
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-3">
        <span data-flip-id={`count-${dataset}`} className="t-num text-[42px] font-medium leading-none text-ink xl:text-[48px]">
          <span ref={num}>{count === null ? (status === 'error' ? '—' : '0') : count.toLocaleString('en-US')}</span>
        </span>
        <span className="text-[13px] text-muted">{status === 'error' ? 'unavailable' : 'instances'}</span>
      </div>
      <h2 data-flip-id={`title-${dataset}`} className="t-ui mt-3 text-[20px] font-bold tracking-[-0.015em] text-ink">
        {copy.title}
      </h2>
      <p className="mt-1.5 max-w-[46ch] text-[15px] leading-relaxed text-body">{copy.panelDescription}</p>
      <p className="mt-2 text-[12.5px] text-muted">{copy.panelMeta}</p>
      <span className="t-ui mt-auto inline-flex items-center gap-2 pt-4 text-[14px] font-semibold text-accent group-hover:text-accent-strong">
        {copy.panelAction}
        <ArrowRight data-arrow size={16} strokeWidth={2} />
      </span>
    </a>
  );
});
