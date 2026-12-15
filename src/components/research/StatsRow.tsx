import { useMemo } from 'react';
import type { ClassificationKey, DatasetKey, FlaggedRecord, ManualRecord, ResearchRecord } from '../../types/research';
import { CLASSIFICATION_META } from '../../data/config';
import { classificationDistribution, formatPct, uniqueRepositories } from '../../data/stats';
import { useResearch } from '../../store/research';
import { AnimatedNumber } from './AnimatedNumber';
import { ClassDot } from './ClassDot';

interface StatProps {
  label: string;
  value: number;
  note?: string;
  dot?: ClassificationKey;
  selected?: boolean;
  onSelect?: () => void;
  flipId?: string;
  muted?: boolean;
}

function Stat({ label, value, note, dot, selected, onSelect, flipId, muted }: StatProps) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-[12.5px] font-medium text-muted">
        {dot && <ClassDot value={dot} />}
        {label}
      </span>
      <span className="mt-1.5 flex items-baseline gap-2">
        <span data-flip-id={flipId} className={`text-[26px] leading-none lg:text-[30px] ${muted ? 'text-body' : 'text-ink'}`}>
          <AnimatedNumber value={value} />
        </span>
        {note && <span className="t-num text-[12.5px] text-muted">{note}</span>}
      </span>
    </>
  );
  const cls = `relative flex min-w-0 flex-col rounded-[var(--radius)] border bg-surface px-4 py-3 text-left transition-[border-color,box-shadow] duration-200 ${selected ? 'border-accent shadow-[0_0_0_1px_var(--c-accent)]' : 'border-line'}`;
  if (!onSelect) return <div className={cls}>{body}</div>;
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect} className={`${cls} hover:border-accent/60`}>
      {body}
    </button>
  );
}

/**
 * Complete-dataset statistics. These never change with filtering; the currently-matching
 * count is shown separately and labelled as such.
 */
export function StatsRow({ dataset, all, matching }: { dataset: DatasetKey; all: ResearchRecord[]; matching: number }) {
  const ws = useResearch((s) => s.workspaces[dataset]);
  const setClassification = useResearch((s) => s.setClassification);

  const manualStats = useMemo(() => (dataset === 'manual' ? classificationDistribution(all as ManualRecord[]) : null), [all, dataset]);
  const flaggedStats = useMemo(() => {
    if (dataset !== 'flagged') return null;
    const recs = all as FlaggedRecord[];
    return { repos: uniqueRepositories(recs), cats: new Set(recs.map((r) => r.category).filter(Boolean)).size };
  }, [all, dataset]);

  if (manualStats) {
    const total = all.length;
    const active = ws.filters.classifications.length === 1 ? ws.filters.classifications[0] : null;
    const extra = (['conflicting', 'unclassified'] as const).filter((k) => manualStats[k] > 0);
    return (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:gap-3">
          <Stat label="Total reviewed" value={total} flipId="count-manual" selected={ws.filters.classifications.length === 0} onSelect={() => setClassification('manual', null)} />
          {(['poisoning', 'conditional', 'not-poisoning'] as const).map((k) => (
            <Stat key={k} label={CLASSIFICATION_META[k].label} value={manualStats[k]} note={formatPct(manualStats[k], total)} dot={k} selected={active === k} onSelect={() => setClassification('manual', active === k ? null : k)} />
          ))}
        </div>
        <p className="text-[12.5px] text-muted">
          Percentages of all <span className="t-num">{total}</span> reviewed records. Currently matching your search and filters: <span className="t-num text-ink">{matching.toLocaleString('en-US')}</span>
          {extra.map((k) => (
            <span key={k}>
              {' '}
              · {CLASSIFICATION_META[k].label}: <span className="t-num">{manualStats[k]}</span>
            </span>
          ))}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:gap-3">
      <Stat label="Total flagged instances" value={all.length} flipId="count-flagged" />
      <Stat label="Unique repositories" value={flaggedStats?.repos ?? 0} />
      <Stat label="Flagged categories" value={flaggedStats?.cats ?? 0} />
      <Stat label="Currently matching" value={matching} muted />
    </div>
  );
}
