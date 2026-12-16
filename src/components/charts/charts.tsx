/**
 * Research charts. d3 provides scales and shapes; React renders; GSAP choreographs
 * entrances. Entrances replay only when the underlying data changes (revealKey),
 * never on hover. Every element is keyboard focusable and carries an accurate label.
 */
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import * as d3 from 'd3';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';
import { ChartTooltip, tipFor, type TipState } from './primitives';
import { fmt, fmtPct } from './analytics';

const activate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fn();
  }
};

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ================================================================ Horizontal bars */
export interface BarDatum {
  key: string;
  label: string;
  count: number;
  color?: string;
  /** Optional muted styling (e.g. "no ranking"). */
  muted?: boolean;
}

export function HBars({
  data,
  denominator,
  denominatorLabel,
  selectedKey,
  onSelect,
  revealKey,
  compact = false,
}: {
  data: BarDatum[];
  denominator: number;
  denominatorLabel: string;
  selectedKey?: string | null;
  onSelect?: (d: BarDatum) => void;
  revealKey: string;
  compact?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const max = d3.max(data, (x) => x.count) ?? 1;
  const x = d3.scaleLinear().domain([0, max]).range([0, 100]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || isReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.bar-fill', { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: EASE.out, stagger: 0.045 });
      gsap.fromTo('.bar-value', { opacity: 0, x: -4 }, { opacity: 1, x: 0, duration: 0.3, ease: EASE.out, stagger: 0.045, delay: 0.32 });
      gsap.fromTo('.bar-label', { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.03 });
    }, el);
    return () => ctx.revert();
  }, [revealKey]);

  const emph = hover ?? selectedKey ?? null;
  return (
    <div ref={root} className="relative" onPointerLeave={() => (setHover(null), setTip(null))}>
      <ul className={`flex flex-col ${compact ? 'gap-2' : 'gap-3'}`}>
        {data.map((dt) => {
          const dim = emph !== null && emph !== dt.key;
          const sel = selectedKey === dt.key;
          const share = fmtPct(dt.count, denominator);
          const label = `${dt.label}: ${fmt(dt.count)} ${denominatorLabel} (${share})`;
          const show = (el: Element) => {
            setHover(dt.key);
            setTip(tipFor(root.current, el, dt.label, [`${fmt(dt.count)} ${denominatorLabel}`, `${share} of ${fmt(denominator)}`]));
          };
          return (
            <li key={dt.key}>
              <button
                type="button"
                aria-label={label}
                aria-pressed={onSelect ? sel : undefined}
                disabled={!onSelect}
                onClick={() => onSelect?.(dt)}
                onPointerEnter={(e) => show(e.currentTarget)}
                onFocus={(e) => show(e.currentTarget)}
                onBlur={() => (setHover(null), setTip(null))}
                className={`group block w-full rounded-[4px] text-left transition-opacity duration-200 disabled:cursor-default ${dim ? 'opacity-45' : 'opacity-100'}`}
              >
                <span className="flex items-baseline justify-between gap-4">
                  <span className={`bar-label min-w-0 text-[14px] leading-snug ${dt.muted ? 'italic text-muted' : 'text-ink'} ${sel ? 'font-semibold' : ''}`}>{dt.label}</span>
                  <span className="bar-value t-num shrink-0 text-[13px] text-body">
                    <span className="text-ink">{fmt(dt.count)}</span>
                    <span className="ml-2 text-muted">{share}</span>
                  </span>
                </span>
                <span className="mt-1.5 block h-[7px] w-full overflow-hidden rounded-[2px] bg-[color-mix(in_srgb,var(--c-line)_55%,transparent)]">
                  <span
                    className="bar-fill block h-full origin-left rounded-[2px] transition-[filter,background-color] duration-200"
                    style={{
                      width: `${Math.max(x(dt.count), dt.count ? 0.6 : 0)}%`,
                      background: dt.muted ? 'var(--c-missing)' : (dt.color ?? 'var(--c-accent)'),
                      opacity: dt.muted ? 0.55 : 1,
                      outline: sel ? '1.5px solid var(--c-accent-strong)' : undefined,
                      outlineOffset: 1,
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <ChartTooltip tip={tip} />
    </div>
  );
}

/* ================================================================ Donut */
export interface DonutDatum {
  key: string;
  label: string;
  count: number;
  color: string;
}

export function Donut({
  data,
  total,
  centerLabel,
  selectedKey,
  onSelect,
  revealKey,
}: {
  data: DonutDatum[];
  total: number;
  centerLabel: string;
  selectedKey?: string | null;
  onSelect?: (d: DonutDatum) => void;
  revealKey: string;
}) {
  const size = 216;
  const r = size / 2;
  const root = useRef<HTMLDivElement>(null);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const shown = useMemo(() => data.filter((x) => x.count > 0), [data]);
  const arcs = useMemo(() => d3.pie<DonutDatum>().sort(null).value((x) => x.count).padAngle(0.014)(shown), [shown]);
  const arcsRef = useRef(arcs);
  arcsRef.current = arcs;
  const arcGen = useMemo(() => d3.arc<d3.PieArcDatum<DonutDatum>>().innerRadius(r * 0.7).outerRadius(r - 6).cornerRadius(1.5), [r]);
  const arcHover = useMemo(() => d3.arc<d3.PieArcDatum<DonutDatum>>().innerRadius(r * 0.7).outerRadius(r - 1).cornerRadius(1.5), [r]);

  useLayoutEffect(() => {
    if (isReducedMotion()) return;
    const arcs = arcsRef.current;
    const sweep = { t: 0 };
    const tw = gsap.to(sweep, {
      t: Math.PI * 2,
      duration: 0.95,
      ease: 'power2.inOut',
      onUpdate: () => {
        arcs.forEach((a, i) => {
          const p = paths.current[i];
          if (!p) return;
          const end = Math.min(a.endAngle, Math.max(a.startAngle, sweep.t));
          p.setAttribute('d', arcGen({ ...a, endAngle: end }) ?? '');
        });
      },
      onComplete: () => arcs.forEach((a, i) => paths.current[i]?.setAttribute('d', arcGen(a) ?? '')),
    });
    const legend = root.current?.querySelectorAll('.legend-row');
    const lt = legend ? gsap.fromTo(legend, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.07, delay: 0.45, ease: EASE.out }) : null;
    return () => {
      tw.kill();
      lt?.revert();
      arcs.forEach((a, i) => paths.current[i]?.setAttribute('d', arcGen(a) ?? ''));
    };
    // Replays only when the data changes, never on hover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  const emph = hover ?? selectedKey ?? null;
  const show = (dt: DonutDatum, el: Element, at?: { x: number; y: number }) => {
    setHover(dt.key);
    setTip(tipFor(root.current, el, dt.label, [`${fmt(dt.count)} of ${fmt(total)} records`, fmtPct(dt.count, total)], at));
  };
  return (
    <div ref={root} className="relative flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-8" onPointerLeave={() => (setHover(null), setTip(null))}>
      <svg width={size} height={size} viewBox={`${-r} ${-r} ${size} ${size}`} role="img" aria-label={`${centerLabel}: ${shown.map((x) => `${x.label} ${x.count}`).join(', ')}`} className="shrink-0 overflow-visible">
        {arcs.map((a, i) => {
          const dt = a.data;
          const dim = emph !== null && emph !== dt.key;
          return (
            <path
              key={dt.key}
              ref={(el) => {
                paths.current[i] = el;
              }}
              d={(emph === dt.key ? arcHover(a) : arcGen(a)) ?? ''}
              fill={dt.color}
              opacity={dim ? 0.3 : 1}
              tabIndex={-1}
              className="cursor-pointer transition-opacity duration-200"
              onPointerMove={(e) => show(dt, e.currentTarget, { x: e.clientX, y: e.clientY - 6 })}
              onClick={() => onSelect?.(dt)}
            />
          );
        })}
        <text textAnchor="middle" y={-2} className="t-num" style={{ fontSize: 34, fill: 'var(--c-ink)', fontWeight: 500 }}>
          {fmt(total)}
        </text>
        <text textAnchor="middle" y={22} className="t-ui" style={{ fontSize: 12, fill: 'var(--c-muted)', fontWeight: 600 }}>
          {centerLabel}
        </text>
      </svg>
      <ul className="flex w-full min-w-0 flex-col gap-1">
        {data.map((dt) => {
          const dim = emph !== null && emph !== dt.key;
          return (
            <li key={dt.key} className="legend-row">
              <button
                type="button"
                aria-pressed={selectedKey === dt.key}
                aria-label={`${dt.label}: ${fmt(dt.count)} of ${fmt(total)} records (${fmtPct(dt.count, total)})`}
                onClick={() => onSelect?.(dt)}
                onPointerEnter={(e) => show(dt, e.currentTarget)}
                onFocus={(e) => show(dt, e.currentTarget)}
                onBlur={() => (setHover(null), setTip(null))}
                className={`flex w-full items-center gap-3 rounded-[5px] px-2 py-2 text-left transition-[opacity,background-color] duration-200 hover:bg-selected ${dim ? 'opacity-45' : ''} ${selectedKey === dt.key ? 'bg-selected' : ''}`}
              >
                <span aria-hidden className="h-[9px] w-[9px] shrink-0 rounded-full" style={{ background: dt.color }} />
                <span className="min-w-0 flex-1 text-[14.5px] text-ink">{dt.label}</span>
                <span className="t-num text-[14px] text-ink">{fmt(dt.count)}</span>
                <span className="t-num w-[54px] text-right text-[13px] text-muted">{fmtPct(dt.count, total)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <ChartTooltip tip={tip} />
    </div>
  );
}

/* ================================================================ Stacked bars */
export interface StackRow {
  key: string;
  label: string;
  total: number;
  segments: { key: string; label: string; count: number; color: string }[];
}

export function StackedBars({
  rows,
  legend,
  revealKey,
  selected,
  onSelectSegment,
  onSelectRow,
}: {
  rows: StackRow[];
  legend: { key: string; label: string; color: string }[];
  revealKey: string;
  selected?: string | null;
  onSelectSegment?: (row: StackRow, seg: StackRow['segments'][number]) => void;
  onSelectRow?: (row: StackRow) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const max = d3.max(rows, (r) => r.total) ?? 1;

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || isReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.stack-track', { scaleX: 0 }, { scaleX: 1, duration: 0.75, ease: EASE.out, stagger: 0.05 });
      gsap.fromTo('.stack-num', { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.05, delay: 0.4 });
    }, el);
    return () => ctx.revert();
  }, [revealKey]);

  return (
    <div ref={root} className="relative" onPointerLeave={() => (setHover(null), setTip(null))}>
      <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-1.5" aria-label="Legend">
        {legend.map((l) => (
          <li key={l.key} className="flex items-center gap-2 text-[13px] text-body">
            <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: l.color }} />
            {l.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-4">
        {rows.map((row) => (
          <li key={row.key} className="grid grid-cols-1 gap-1.5 md:grid-cols-[minmax(0,15rem)_1fr] md:items-center md:gap-5">
            <button
              type="button"
              onClick={() => onSelectRow?.(row)}
              aria-label={`${row.label}: ${fmt(row.total)} records`}
              className={`min-w-0 text-left text-[14px] leading-snug transition-colors hover:text-accent ${selected === `row:${row.key}` ? 'font-semibold text-accent' : 'text-ink'}`}
            >
              {row.label}
            </button>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <div className="stack-track flex h-[14px] origin-left overflow-hidden rounded-[3px]" style={{ width: `${(row.total / max) * 100}%` }}>
                  {row.segments
                    .filter((s) => s.count > 0)
                    .map((s) => {
                      const id = `${row.key}::${s.key}`;
                      const dim = hover !== null && hover !== id;
                      const sel = selected === id;
                      const show = (el: Element) => {
                        setHover(id);
                        setTip(tipFor(root.current, el, `${row.label}`, [`${s.label}: ${fmt(s.count)} of ${fmt(row.total)} records`, fmtPct(s.count, row.total)]));
                      };
                      return (
                        <span
                          key={s.key}
                          role="button"
                          tabIndex={0}
                          aria-label={`${row.label}, ${s.label}: ${fmt(s.count)} of ${fmt(row.total)} records (${fmtPct(s.count, row.total)})`}
                          onClick={() => onSelectSegment?.(row, s)}
                          onKeyDown={activate(() => onSelectSegment?.(row, s))}
                          onPointerEnter={(e) => show(e.currentTarget)}
                          onFocus={(e) => show(e.currentTarget)}
                          onBlur={() => (setHover(null), setTip(null))}
                          className="h-full cursor-pointer border-r border-surface transition-opacity duration-200 last:border-r-0 focus-visible:outline-offset-1"
                          style={{ width: `${(s.count / row.total) * 100}%`, background: s.color, opacity: dim ? 0.35 : 1, boxShadow: sel ? 'inset 0 0 0 2px var(--c-ink)' : undefined }}
                        />
                      );
                    })}
                </div>
              </div>
              <span className="stack-num t-num w-10 shrink-0 text-right text-[13px] text-ink">{fmt(row.total)}</span>
            </div>
          </li>
        ))}
      </ul>
      <ChartTooltip tip={tip} />
    </div>
  );
}

/* ================================================================ Column histogram */
export function Columns({
  data,
  revealKey,
  xLabel,
  yLabel,
  valueLabel,
  selectedKey,
  onSelect,
}: {
  data: { key: string; count: number }[];
  revealKey: string;
  xLabel: string;
  yLabel: string;
  valueLabel: (d: { key: string; count: number }) => string[];
  selectedKey?: string | null;
  onSelect?: (d: { key: string; count: number }) => void;
}) {
  const [wrap, width] = useElementWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const h = 230;
  const m = { t: 22, r: 8, b: 44, l: 44 };
  const w = Math.max(width, 260);
  const x = d3.scaleBand().domain(data.map((d) => d.key)).range([m.l, w - m.r]).padding(0.28);
  const y = d3.scaleLinear().domain([0, d3.max(data, (d) => d.count) ?? 1]).nice(4).range([h - m.b, m.t]);
  const ticks = y.ticks(4);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg || !width || isReducedMotion()) return;
    const ctx = gsap.context(() => {
      svg.querySelectorAll<SVGRectElement>('rect.col').forEach((rect, i) => {
        const fy = Number(rect.getAttribute('y'));
        const fh = Number(rect.getAttribute('height'));
        gsap.fromTo(rect, { attr: { y: h - m.b, height: 0 } }, { attr: { y: fy, height: fh }, duration: 0.7, ease: EASE.out, delay: i * 0.06 });
      });
      gsap.fromTo(svg.querySelectorAll('.col-val'), { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.06, delay: 0.45 });
      gsap.fromTo(svg.querySelectorAll('.axis'), { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.03 });
    }, svg);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey, width > 0]);

  const emph = hover ?? selectedKey ?? null;
  return (
    <div ref={wrap} className="relative w-full" onPointerLeave={() => (setHover(null), setTip(null))}>
      {width > 0 && (
        <svg ref={svgRef} width={w} height={h} role="group" aria-label={`${yLabel} by ${xLabel}`} className="block overflow-visible">
          {ticks.map((t) => (
            <g key={t} className="axis" transform={`translate(0,${y(t)})`}>
              <line x1={m.l} x2={w - m.r} stroke="var(--c-line)" strokeDasharray={t === 0 ? undefined : '2 3'} />
              <text x={m.l - 8} dy="0.32em" textAnchor="end" className="t-num" style={{ fontSize: 11, fill: 'var(--c-muted)' }}>
                {fmt(t)}
              </text>
            </g>
          ))}
          {data.map((dt) => {
            const bx = x(dt.key) ?? 0;
            const by = y(dt.count);
            const dim = emph !== null && emph !== dt.key;
            const show = (el: Element) => {
              setHover(dt.key);
              setTip(tipFor(wrap.current, el, `${xLabel}: ${dt.key}`, valueLabel(dt)));
            };
            return (
              <g
                key={dt.key}
                role="button"
                tabIndex={0}
                aria-label={`${xLabel} ${dt.key}: ${valueLabel(dt).join(', ')}`}
                aria-pressed={selectedKey === dt.key}
                onClick={() => onSelect?.(dt)}
                onKeyDown={activate(() => onSelect?.(dt))}
                onPointerEnter={(e) => show(e.currentTarget)}
                onFocus={(e) => show(e.currentTarget)}
                onBlur={() => (setHover(null), setTip(null))}
                className="cursor-pointer outline-none [&:focus-visible>rect.col]:stroke-[var(--c-ink)] [&:focus-visible>rect.col]:stroke-2"
                style={{ opacity: dim ? 0.4 : 1, transition: 'opacity 200ms' }}
              >
                <rect x={bx} y={m.t} width={x.bandwidth()} height={h - m.b - m.t} fill="transparent" />
                <rect className="col" x={bx} y={by} width={x.bandwidth()} height={Math.max(0, h - m.b - by)} rx={2} fill="var(--c-accent)" />
                <text className="col-val t-num" x={bx + x.bandwidth() / 2} y={by - 6} textAnchor="middle" style={{ fontSize: 11.5, fill: 'var(--c-ink)' }}>
                  {fmt(dt.count)}
                </text>
                <text className="axis t-num" x={bx + x.bandwidth() / 2} y={h - m.b + 18} textAnchor="middle" style={{ fontSize: 12, fill: 'var(--c-body)' }}>
                  {dt.key}
                </text>
              </g>
            );
          })}
          <text className="axis t-ui" x={(m.l + w - m.r) / 2} y={h - 4} textAnchor="middle" style={{ fontSize: 11.5, fill: 'var(--c-muted)', fontWeight: 600 }}>
            {xLabel}
          </text>
          <text className="axis t-ui" x={m.l - 36} y={m.t - 10} style={{ fontSize: 11.5, fill: 'var(--c-muted)', fontWeight: 600 }}>
            {yLabel}
          </text>
        </svg>
      )}
      <ChartTooltip tip={tip} />
    </div>
  );
}

/* ================================================================ Heat matrix */
export function HeatMatrix({
  rows,
  columns,
  value,
  revealKey,
  rowLabel,
  rowContext = 'in this repository',
  columnNoun = 'flagged category',
  labelWidth = '13.5rem',
  monoLabels = true,
  showShare = false,
  selected,
  onSelect,
}: {
  rows: string[];
  columns: string[];
  value: (row: string, col: string) => number;
  revealKey: string;
  rowLabel: string;
  /** How a row is described in tooltips, e.g. "in this repository". */
  rowContext?: string;
  /** What the columns are, for the grid's accessible name. */
  columnNoun?: string;
  /** Minimum width of the row-label column. */
  labelWidth?: string;
  /** Row labels in the monospace face (identifiers) or the text face (names). */
  monoLabels?: boolean;
  /** Show each cell as a whole-number share of its row total (shaded by that share) instead of a count. */
  showShare?: boolean;
  selected?: string | null;
  onSelect?: (row: string, col: string, count: number) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const [hover, setHover] = useState<{ r: string; c: string } | null>(null);
  const max = d3.max(rows.flatMap((r) => columns.map((c) => value(r, c)))) ?? 1;
  const alpha = d3.scaleSqrt().domain([0, max]).range([0, 0.85]);
  const shareAlpha = d3.scaleSqrt().domain([0, 100]).range([0, 0.85]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || isReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.heat-cell', { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.4, ease: EASE.out, stagger: { each: 0.008, from: 'start' } });
    }, el);
    return () => ctx.revert();
  }, [revealKey]);
  const rowTotal = (r: string) => columns.reduce((a, c) => a + value(r, c), 0);
  const share = (r: string, v: number) => (rowTotal(r) ? Math.round((v / rowTotal(r)) * 100) : 0);
  const shadeOf = (r: string, v: number) => (showShare ? shareAlpha(share(r, v)) : alpha(v));
  return (
    <div ref={root} className="relative" onPointerLeave={() => (setHover(null), setTip(null))}>
      <div className="scroll-thin overflow-x-auto">
        <div role="grid" aria-label={`${rowLabel} by ${columnNoun}`} className="grid min-w-[620px] gap-[3px]" style={{ gridTemplateColumns: `minmax(${labelWidth},1.7fr) repeat(${columns.length}, minmax(${monoLabels ? '5rem' : '3.5rem'},1fr))` }}>
          <div role="row" className="contents">
            <div role="columnheader" className="t-ui self-end pb-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted">
              {rowLabel}
            </div>
            {columns.map((c) => (
              <div role="columnheader" key={c} className={`self-end pb-2 text-center text-[12px] leading-tight transition-colors ${hover?.c === c ? 'text-ink' : 'text-body'}`}>
                {c}
              </div>
            ))}
          </div>
          {rows.map((r) => (
            <div role="row" key={r} className="contents">
              <div role="rowheader" className={`${monoLabels ? 't-num' : ''} flex items-center justify-between gap-2 truncate pr-2 text-[12.5px] transition-colors ${hover?.r === r ? 'text-ink' : 'text-body'}`} title={r}>
                <span className="truncate">{r}</span>
                <span className="text-muted">{fmt(rowTotal(r))}</span>
              </div>
              {columns.map((c) => {
                const v = value(r, c);
                const id = `${r}::${c}`;
                const dim = hover !== null && hover.r !== r && hover.c !== c;
                const show = (el: Element) => {
                  setHover({ r, c });
                  setTip(tipFor(root.current, el, r, [`${c}`, `${fmt(v)} of ${fmt(rowTotal(r))} records ${rowContext} (${fmtPct(v, rowTotal(r))})`]));
                };
                return (
                  <button
                    role="gridcell"
                    type="button"
                    key={c}
                    disabled={!v}
                    aria-label={`${r}, ${c}: ${fmt(v)} records${showShare ? `, ${share(r, v)}% of the row` : ''}`}
                    onClick={() => v && onSelect?.(r, c, v)}
                    onPointerEnter={(e) => show(e.currentTarget)}
                    onFocus={(e) => show(e.currentTarget)}
                    onBlur={() => (setHover(null), setTip(null))}
                    className="heat-cell t-num flex h-9 items-center justify-center rounded-[3px] text-[12.5px] transition-opacity duration-200 disabled:cursor-default"
                    style={{
                      background: v ? `color-mix(in srgb, var(--c-accent) ${Math.round(shadeOf(r, v) * 100)}%, var(--c-surface))` : 'color-mix(in srgb, var(--c-line) 35%, transparent)',
                      color: shadeOf(r, v) > 0.5 ? '#fff' : 'var(--c-ink)',
                      opacity: dim ? 0.45 : 1,
                      boxShadow: selected === id ? 'inset 0 0 0 2px var(--c-ink)' : undefined,
                    }}
                  >
                    {v ? (showShare ? `${share(r, v)}%` : fmt(v)) : '·'}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <ChartTooltip tip={tip} />
    </div>
  );
}
