import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { ClassificationKey, DatasetKey, ResearchRecord } from '../../types/research';
import { CLASSIFICATION_META } from '../../data/config';
import { NO_RANKING, activeFilterCount, filtersForDataset, type FacetKey } from '../../data/filters';
import { useResearch } from '../../store/research';
import { ClassDot } from '../research/ClassDot';

export function Checkbox({ checked, children, count, onChange, radio }: { checked: boolean; children: ReactNode; count?: number; onChange: () => void; radio?: boolean }) {
  return (
    <label className={`group flex min-h-[32px] cursor-pointer items-start gap-2.5 rounded-[4px] px-1.5 py-1 text-[13.5px] leading-snug transition-colors hover:bg-selected ${count === 0 && !checked ? 'opacity-55' : ''}`}>
      <input type={radio ? 'radio' : 'checkbox'} className="peer sr-only" checked={checked} onChange={onChange} />
      <span
        aria-hidden="true"
        className={`mt-[2px] grid h-[15px] w-[15px] shrink-0 place-items-center border transition-[background-color,border-color] duration-150 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${radio ? 'rounded-full' : 'rounded-[3px]'} ${checked ? 'border-accent bg-accent' : 'border-line-strong bg-surface group-hover:border-accent/60'}`}
      >
        {radio ? (
          <span className={`h-[5px] w-[5px] rounded-full bg-white transition-transform duration-150 ${checked ? 'scale-100' : 'scale-0'}`} />
        ) : (
          <svg viewBox="0 0 12 12" className={`h-[10px] w-[10px] transition-[transform,opacity] duration-150 ${checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}>
            <path d="M2.2 6.3 4.8 8.8 9.8 3.4" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="min-w-0 flex-1 text-body group-hover:text-ink">{children}</span>
      {count !== undefined && <span className="t-num mt-[1px] text-[12px] text-muted">{count.toLocaleString('en-US')}</span>}
    </label>
  );
}

function Section({ title, children, defaultOpen = true, active = 0, onClear }: { title: string; children: ReactNode; defaultOpen?: boolean; active?: number; onClear?: () => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = `fs-${title.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <section className="border-b border-line py-3 last:border-0">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="t-ui flex flex-1 items-center gap-1.5 py-1 text-left text-[12.5px] font-bold uppercase tracking-[0.08em] text-ink">
          <ChevronDown size={14} className={`text-muted transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
          {title}
          {active > 0 && <span className="t-num ml-1 rounded-[3px] bg-selected px-1.5 text-[11px] font-medium normal-case tracking-normal text-accent">{active}</span>}
        </button>
        {active > 0 && onClear && (
          <button type="button" onClick={onClear} className="text-[12px] font-medium text-accent hover:text-accent-strong">
            Clear
          </button>
        )}
      </div>
      <div id={id} hidden={!open} className="mt-1.5">
        {children}
      </div>
    </section>
  );
}

function SearchableList({ dataset, facet, counts, label, placeholder, initial = 8 }: { dataset: DatasetKey; facet: FacetKey; counts: Map<string, number>; label: string; placeholder: string; initial?: number }) {
  const selected = useResearch((s) => s.workspaces[dataset].filters[facet]) as string[];
  const toggle = useResearch((s) => s.toggleFilter);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const entries = useMemo(() => {
    const list = [...counts.entries()].filter(([k]) => k && k !== NO_RANKING).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // Keep selected values visible even when their count is zero.
    for (const s of selected) if (!counts.has(s)) list.unshift([s, 0]);
    const ql = q.trim().toLowerCase();
    return ql ? list.filter(([k]) => k.toLowerCase().includes(ql)) : list;
  }, [counts, q, selected]);
  const limit = more || q ? 60 : initial;
  return (
    <div>
      <label className="relative mb-1.5 block">
        <span className="sr-only">{label}</span>
        <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="w-full rounded-[4px] border border-line bg-surface py-1.5 pl-7 pr-2 text-[13px] text-ink placeholder:text-muted focus:border-accent focus:outline-none" />
      </label>
      {entries.slice(0, limit).map(([k, n]) => (
        <Checkbox key={k} checked={selected.includes(k)} count={n} onChange={() => toggle(dataset, facet, k)}>
          <span className="break-words font-mono text-[12.5px]">{k}</span>
        </Checkbox>
      ))}
      {entries.length > limit && (
        <button type="button" onClick={() => setMore(true)} className="mt-1 px-1.5 text-[12.5px] font-medium text-accent hover:text-accent-strong">
          Show more ({(entries.length - limit).toLocaleString('en-US')} more{q ? ' — refine search' : ''})
        </button>
      )}
      {!entries.length && <p className="px-1.5 py-1 text-[13px] text-muted">No matching values.</p>}
    </div>
  );
}

export function FilterSidebar({ dataset, all, facets }: { dataset: DatasetKey; all: ResearchRecord[]; facets: Record<FacetKey, Map<string, number>> }) {
  const filters = useResearch((s) => s.workspaces[dataset].filters);
  const toggle = useResearch((s) => s.toggleFilter);
  const setFilter = useResearch((s) => s.setFilter);
  const reset = useResearch((s) => s.resetFilters);
  const keys = filtersForDataset(dataset);
  const total = activeFilterCount(filters);

  const presentClassifications = useMemo(() => {
    const set = new Set<ClassificationKey>(['poisoning', 'conditional', 'not-poisoning']);
    for (const r of all) if ('classification' in r) set.add(r.classification);
    return [...set].sort((a, b) => CLASSIFICATION_META[a].order - CLASSIFICATION_META[b].order);
  }, [all]);

  const categoryOptions = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of all) for (const c of 'categories' in r ? r.categories : [r.category]) if (c) m.set(c, (m.get(c) ?? 0) + 1);
    return [...m.keys()].sort((a, b) => (m.get(b) ?? 0) - (m.get(a) ?? 0));
  }, [all]);

  const rankingOptions = useMemo(() => {
    const s = new Set<string>();
    let none = false;
    for (const r of all)
      if ('ranking' in r) {
        if (r.ranking) s.add(r.ranking);
        else none = true;
      }
    return { values: [...s].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), none };
  }, [all]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between pb-2">
        <h2 className="t-ui text-[15px] font-bold text-ink">Filters</h2>
        <button type="button" disabled={!total} onClick={() => reset(dataset)} className="text-[12.5px] font-medium text-accent hover:text-accent-strong disabled:text-muted disabled:opacity-60">
          Reset all
        </button>
      </div>
      <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2 scroll-thin">
        {keys.includes('classifications') && (
          <Section title="Classification" active={filters.classifications.length} onClear={() => setFilter(dataset, 'classifications', [])}>
            <Checkbox radio checked={!filters.classifications.length} onChange={() => setFilter(dataset, 'classifications', [])}>
              All classifications
            </Checkbox>
            {presentClassifications.map((c) => (
              <Checkbox key={c} checked={filters.classifications.includes(c)} count={facets.classifications?.get(c) ?? 0} onChange={() => toggle(dataset, 'classifications', c)}>
                <span className="inline-flex items-center gap-2">
                  <ClassDot value={c} />
                  {c === 'conflicting' || c === 'unclassified' ? 'Unclassified or conflicting' : CLASSIFICATION_META[c].label}
                </span>
              </Checkbox>
            ))}
          </Section>
        )}
        {keys.includes('categories') && (
          <Section title={dataset === 'manual' ? 'Security categories' : 'Flagged category'} active={filters.categories.length} onClear={() => setFilter(dataset, 'categories', [])}>
            {categoryOptions.map((c) => (
              <Checkbox key={c} checked={filters.categories.includes(c)} count={facets.categories?.get(c) ?? 0} onChange={() => toggle(dataset, 'categories', c)}>
                {c}
              </Checkbox>
            ))}
            {dataset === 'manual' && <p className="mt-1.5 px-1.5 text-[12px] leading-snug text-muted">Records may carry several categories; selecting more than one shows records with any of them.</p>}
          </Section>
        )}
        {keys.includes('rankings') && (
          <Section title="Research ranking" active={filters.rankings.length} onClear={() => setFilter(dataset, 'rankings', [])} defaultOpen={false}>
            {rankingOptions.values.map((r) => (
              <Checkbox key={r} checked={filters.rankings.includes(r)} count={facets.rankings?.get(r) ?? 0} onChange={() => toggle(dataset, 'rankings', r)}>
                {r}
              </Checkbox>
            ))}
            {rankingOptions.none && (
              <Checkbox checked={filters.rankings.includes(NO_RANKING)} count={facets.rankings?.get(NO_RANKING) ?? 0} onChange={() => toggle(dataset, 'rankings', NO_RANKING)}>
                <span className="italic">No ranking in source</span>
              </Checkbox>
            )}
          </Section>
        )}
        {keys.includes('reasons') && (
          <Section title="Reason for flagging" active={filters.reasons.length} onClear={() => setFilter(dataset, 'reasons', [])} defaultOpen={false}>
            {[...(facets.reasons ?? new Map()).entries()]
              .sort((a, b) => b[1] - a[1])
              .concat(filters.reasons.filter((r) => !facets.reasons?.has(r)).map((r) => [r, 0] as [string, number]))
              .map(([r, n]) => (
                <Checkbox key={r} checked={filters.reasons.includes(r)} count={n} onChange={() => toggle(dataset, 'reasons', r)}>
                  {r}
                </Checkbox>
              ))}
          </Section>
        )}
        {keys.includes('repositories') && (
          <Section title="Repository" active={filters.repositories.length} onClear={() => setFilter(dataset, 'repositories', [])} defaultOpen={dataset === 'flagged'}>
            <SearchableList dataset={dataset} facet="repositories" counts={facets.repositories ?? new Map()} label="Filter repositories" placeholder="Find a repository" />
          </Section>
        )}
        {dataset === 'flagged' && <p className="px-1.5 pt-3 text-[12px] leading-snug text-muted">Skill name, identifier and path are matched by the search field above the table.</p>}
      </div>
    </div>
  );
}
