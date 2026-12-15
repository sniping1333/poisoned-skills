/**
 * A results table reproduced from the research paper. Values are rendered exactly as published;
 * nothing here is computed from the loaded dataset files.
 */
import { useEffect, useId, useRef } from 'react';
import type { PublishedCell, PublishedTable as Table } from '../../data/published';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';
import { staggerRows } from '../../animation/timelines';
import { fmt } from './analytics';

const COLS = [
  { key: 'poisoned', label: 'Poisoned', color: 'var(--c-poison)' },
  { key: 'conditional', label: 'Conditional', color: 'var(--c-conditional)' },
  { key: 'total', label: 'Total', color: 'var(--c-accent)' },
] as const;

function Cell({ cell, color, strong }: { cell: PublishedCell; color: string; strong?: boolean }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      <span className={`t-num whitespace-nowrap text-[14px] ${strong ? 'font-semibold text-ink' : 'text-ink'}`}>
        {fmt(cell.count)} <span className="text-muted">({cell.pct}%)</span>
      </span>
      {/* Share of the column total, as published. Decorative: the number above carries the value. */}
      <span aria-hidden="true" className="block h-[3px] w-full max-w-[92px] overflow-hidden rounded-full bg-line/70">
        <span data-bar className="block h-full origin-left rounded-full" style={{ width: `${cell.pct}%`, background: color }} />
      </span>
    </div>
  );
}

export function PublishedTable({ table, source }: { table: Table; source: string }) {
  const captionId = useId();
  const body = useRef<HTMLTableSectionElement>(null);

  // Rows and share bars draw in once, when the table first scrolls into view.
  useEffect(() => {
    const el = body.current;
    if (!el || isReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        staggerRows(el, { max: 20 });
        gsap.fromTo(el.querySelectorAll('[data-bar]'), { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: EASE.out, stagger: 0.012, delay: 0.1, clearProps: 'transform' });
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure id={table.id} aria-labelledby={captionId} className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-5 pb-3.5 pt-4 sm:px-6">
        <div className="min-w-0">
          <div className="t-num mb-1 text-[11.5px] text-muted">Table {table.number}</div>
          <h3 id={captionId} className="t-ui text-[16.5px] font-bold leading-snug text-ink">
            {table.title}
          </h3>
        </div>
        <span className="t-ui inline-flex shrink-0 items-center rounded-[4px] border border-line px-2 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          {source} · Table {table.number}
        </span>
      </header>

      <div className="scroll-thin overflow-x-auto px-5 sm:px-6">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <caption className="sr-only">
            Table {table.number}: {table.title}. {table.note}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="t-ui border-b border-line py-3 pr-4 text-[12px] font-bold uppercase tracking-[0.08em] text-muted">
                {table.firstColumn}
              </th>
              {COLS.map((c) => (
                <th key={c.key} scope="col" className="t-ui w-[132px] border-b border-line py-3 pl-4 text-right text-[12px] font-bold uppercase tracking-[0.08em] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                    {c.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody ref={body}>
            {table.rows.map((r) => (
              <tr key={r.label} data-row className="border-b border-line/70 transition-colors hover:bg-selected/60">
                <th scope="row" className="py-3 pr-4 align-top text-[14.5px] font-normal leading-snug text-ink">
                  {r.label}
                </th>
                {COLS.map((c) => (
                  <td key={c.key} className="py-3 pl-4 align-top">
                    <Cell cell={r[c.key]} color={c.color} strong={c.key === 'total'} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-ink/80">
              <th scope="row" className="t-ui py-3 pr-4 text-left text-[14.5px] font-bold text-ink">
                Total
              </th>
              {COLS.map((c) => (
                <td key={c.key} className="t-num py-3 pl-4 text-right text-[14px] font-semibold text-ink">
                  {fmt(table.totals[c.key])} <span className="font-normal text-muted">(100%)</span>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="border-t border-line px-5 py-3 text-[12.5px] leading-relaxed text-muted sm:px-6">{table.note}</p>
    </figure>
  );
}
