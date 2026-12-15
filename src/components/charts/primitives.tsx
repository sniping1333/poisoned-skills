/**
 * Shared chart primitives: count-up numbers, masked headings, the dataset switch,
 * figure frames with accessible table alternatives, tooltips and selection cards.
 */
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Table2, X, BarChart3 } from 'lucide-react';
import { gsap, DUR, EASE, d, isReducedMotion } from '../../animation/motion';
import type { DatasetKey } from '../../types/research';
import { DATASET_COPY } from '../../data/config';
import { fmt } from './analytics';

/* ------------------------------------------------------------ CountUp */
export function CountUp({ value, className = '', format = fmt, duration = 0.9 }: { value: number; className?: string; format?: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (isReducedMotion()) {
      el.textContent = format(value);
      last.current = value;
      return;
    }
    const obj = { v: last.current };
    const tw = gsap.to(obj, {
      v: value,
      duration,
      ease: EASE.out,
      onUpdate: () => {
        el.textContent = format(Math.round(obj.v));
      },
      onComplete: () => {
        el.textContent = format(value);
      },
    });
    last.current = value;
    return () => {
      tw.kill();
      el.textContent = format(value);
    };
  }, [value, format, duration]);
  // Screen readers get the final value immediately.
  return (
    <span className={`t-num ${className}`}>
      <span ref={ref} aria-hidden="true">
        {format(value)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/* ------------------------------------------------------------ Masked heading */
export function MaskedHeading({ lines, as: Tag = 'h1', className = 't-section', delay = 0 }: { lines: string[]; as?: 'h1' | 'h2'; className?: string; delay?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const inners = el.querySelectorAll('.line-inner');
    if (isReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(inners, { yPercent: 105 }, { yPercent: 0, duration: 0.8, ease: EASE.expo, stagger: 0.08, delay });
    }, el);
    return () => ctx.revert();
  }, [delay]);
  return (
    <Tag ref={ref} className={className}>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="line-mask">
            <span className="line-inner">{l}</span>
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}

/* ------------------------------------------------------------ Dataset switch */
export function DatasetSwitch({ value, onChange, label = 'Dataset' }: { value: DatasetKey; onChange: (d: DatasetKey) => void; label?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  const keys: DatasetKey[] = ['manual', 'flagged'];
  useLayoutEffect(() => {
    const w = wrap.current;
    const i = ind.current;
    if (!w || !i) return;
    const place = (animate: boolean) => {
      const btn = w.querySelector<HTMLButtonElement>(`[data-key="${value}"]`);
      if (!btn) return;
      const props = { x: btn.offsetLeft, width: btn.offsetWidth };
      if (animate) gsap.to(i, { ...props, duration: d(DUR.datasetSwitch * 0.6), ease: EASE.inOut, overwrite: true });
      else gsap.set(i, props);
    };
    place(!first.current);
    first.current = false;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(w);
    return () => ro.disconnect();
  }, [value]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = value === 'manual' ? 'flagged' : 'manual';
      onChange(next);
      wrap.current?.querySelector<HTMLButtonElement>(`[data-key="${next}"]`)?.focus();
    }
  };
  return (
    <div ref={wrap} role="radiogroup" aria-label={label} onKeyDown={onKey} className="relative inline-flex self-start rounded-[7px] border border-line bg-surface p-[3px] shadow-[var(--shadow-sm)] lg:self-end">
      <span ref={ind} aria-hidden="true" className="absolute left-0 top-[3px] bottom-[3px] rounded-[5px] bg-selected ring-1 ring-[color-mix(in_srgb,var(--c-accent)_28%,transparent)]" />
      {keys.map((k) => (
        <button
          key={k}
          data-key={k}
          role="radio"
          aria-checked={value === k}
          tabIndex={value === k ? 0 : -1}
          onClick={() => onChange(k)}
          className={`t-ui relative z-[1] rounded-[5px] px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors duration-200 ${value === k ? 'text-accent' : 'text-muted hover:text-ink'}`}
        >
          {DATASET_COPY[k].title}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ Figure */
export interface FigureProps {
  id: string;
  index: string;
  title: string;
  description?: ReactNode;
  note?: ReactNode;
  table: ReactNode;
  children: ReactNode;
  className?: string;
  footer?: ReactNode;
}

export function Figure({ id, index, title, description, note, table, children, className = '', footer }: FigureProps) {
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  const body = useRef<HTMLDivElement>(null);
  const toggle = () => {
    const el = body.current;
    if (el && !isReducedMotion()) gsap.fromTo(el, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: DUR.content, ease: EASE.out });
    setAsTable((v) => !v);
  };
  return (
    <figure id={id} aria-labelledby={titleId} className={`flex min-w-0 flex-col rounded-[var(--radius-lg)] border border-line bg-surface ${className}`}>
      <header className="flex items-start justify-between gap-4 border-b border-line px-5 pb-3.5 pt-4 sm:px-6">
        <div className="min-w-0">
          <div className="t-num mb-1 text-[11.5px] text-muted">Figure {index}</div>
          <h3 id={titleId} className="t-ui text-[16.5px] font-bold leading-snug text-ink">
            {title}
          </h3>
          {description && <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-body">{description}</p>}
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={asTable}
          className="t-ui mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border border-line px-2.5 py-1.5 text-[12.5px] font-semibold text-muted transition-colors duration-200 hover:border-line-strong hover:text-ink"
        >
          {asTable ? <BarChart3 size={14} aria-hidden /> : <Table2 size={14} aria-hidden />}
          {asTable ? 'View chart' : 'View as table'}
        </button>
      </header>
      <div ref={body} className="relative min-w-0 flex-1 px-5 py-5 sm:px-6">
        {asTable ? <div className="scroll-thin max-h-[420px] overflow-auto">{table}</div> : children}
      </div>
      {note && <div className="border-t border-line px-5 py-3 text-[13px] leading-relaxed text-muted sm:px-6">{note}</div>}
      {footer}
    </figure>
  );
}

/* ------------------------------------------------------------ Data table */
export function DataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full border-collapse text-left text-[13.5px]">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={c} scope="col" className={`t-ui sticky top-0 border-b border-line bg-surface py-2 pr-4 text-[12px] font-bold uppercase tracking-[0.08em] text-muted ${i > 0 ? 'text-right' : ''}`}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-line last:border-0">
            {r.map((v, j) => (
              <td key={j} className={`py-2 pr-4 align-top ${j > 0 ? 't-num text-right text-ink' : 'text-ink'}`}>
                {typeof v === 'number' ? fmt(v) : v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------ Tooltip */
export interface TipState {
  x: number;
  y: number;
  title: string;
  lines: string[];
}

export function ChartTooltip({ tip }: { tip: TipState | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (tip) {
      gsap.to(el, { x: tip.x, y: tip.y, duration: shown.current ? 0.12 : 0, ease: 'power2.out', overwrite: 'auto' });
      if (!shown.current) gsap.fromTo(el, { opacity: 0, scale: 0.97 }, { opacity: 1, scale: 1, duration: d(0.16), ease: EASE.out });
      shown.current = true;
    } else if (shown.current) {
      gsap.to(el, { opacity: 0, duration: 0.12 });
      shown.current = false;
    }
  }, [tip]);
  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute left-0 top-0 z-20 max-w-[280px] -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-[6px] border border-line bg-surface px-3 py-2 opacity-0 shadow-[var(--shadow-md)]"
    >
      {tip && (
        <>
          <div className="t-ui text-[13px] font-bold leading-snug text-ink">{tip.title}</div>
          {tip.lines.map((l) => (
            <div key={l} className="t-num text-[12px] leading-relaxed text-body">
              {l}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/** Position helper: tooltip anchored above an element, relative to a container. */
export function tipFor(container: HTMLElement | null, target: Element, title: string, lines: string[], at?: { x: number; y: number }): TipState | null {
  if (!container) return null;
  const c = container.getBoundingClientRect();
  if (at) return { x: at.x - c.left, y: at.y - c.top, title, lines };
  const r = target.getBoundingClientRect();
  return { x: Math.min(Math.max(r.left + r.width / 2 - c.left, 70), c.width - 70), y: r.top - c.top, title, lines };
}

/* ------------------------------------------------------------ Selection card */
export function SelectionCard({ title, description, count, actionLabel, onExplore, onClose }: { title: string; description: ReactNode; count: number | null; actionLabel?: string; onExplore?: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || isReducedMotion()) return;
    const tw = gsap.fromTo(el, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: DUR.content + 0.06, ease: EASE.out });
    return () => {
      tw.kill();
    };
  }, [title]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div ref={ref} className="overflow-hidden border-t border-line bg-surface-2" role="region" aria-label={`Selection: ${title}`}>
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <div className="t-eyebrow mb-1">Research summary</div>
          <div className="t-ui text-[15px] font-bold leading-snug text-ink">{title}</div>
          <div className="mt-0.5 text-[14px] leading-relaxed text-body">{description}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onExplore && count !== null && (
            <button
              type="button"
              onClick={onExplore}
              className="group t-ui inline-flex items-center gap-2 rounded-[6px] bg-accent px-3.5 py-2 text-[13.5px] font-semibold text-white transition-colors duration-200 hover:bg-accent-strong dark:text-[#101b2a]"
            >
              {actionLabel ?? `Explore ${fmt(count)} ${count === 1 ? 'record' : 'records'}`}
              <ArrowRight size={15} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Close research summary" className="rounded-[6px] border border-line p-2 text-muted transition-colors hover:text-ink">
            <X size={15} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Stat */
export function Stat({ label, value, sub }: { label: string; value: number; sub?: ReactNode }) {
  return (
    <div className="min-w-0 border-l border-line pl-4 first:border-l-0 first:pl-0">
      <div className="t-ui text-[12.5px] font-semibold leading-snug text-muted md:min-h-[2.6em]">{label}</div>
      <CountUp value={value} className="mt-1 block text-[28px] font-medium leading-none text-ink sm:text-[32px]" />
      {sub && <div className="mt-1.5 text-[12.5px] leading-snug text-muted">{sub}</div>}
    </div>
  );
}
