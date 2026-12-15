import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDownUp, Columns3, Download, ListFilter, Rows3, Search, X } from 'lucide-react';
import type { DatasetKey, ResearchRecord } from '../../types/research';
import { CLASSIFICATION_META, DATASET_COPY, SORT_OPTIONS, type SortKey } from '../../data/config';
import { NO_RANKING, activeFilterCount, type FacetKey } from '../../data/filters';
import { useResearch, type WorkspaceState } from '../../store/research';
import { usePreferences } from '../../store/preferences';
import { useUi } from '../../store/ui';
import { recordsToCsv, downloadText, stamp } from '../../utils/export';
import { gsap, DUR } from '../../animation/motion';

function Popover({ label, icon, children, badge }: { label: string; icon: ReactNode; children: (close: () => void) => ReactNode; badge?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    gsap.fromTo(pop.current, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: DUR.content });
    const onDown = (e: PointerEvent) => !pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="relative">
      <button ref={btn} type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="t-ui inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-3 text-[13px] font-semibold text-ink transition-colors hover:border-accent/60">
        {icon}
        <span className="hidden xl:inline">{label}</span>
        <span className="sr-only xl:hidden">{label}</span>
        {badge && <span className="t-num hidden text-[12px] font-normal text-muted 2xl:inline">{badge}</span>}
      </button>
      {open && (
        <div ref={pop} className="absolute right-0 top-[calc(100%+6px)] z-30 min-w-[240px] rounded-[var(--radius-lg)] border border-line bg-surface p-2 shadow-[var(--shadow-lg)]">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Toolbar({ dataset, results, onOpenFilters, showFiltersButton }: { dataset: DatasetKey; results: ResearchRecord[]; onOpenFilters: () => void; showFiltersButton: boolean }) {
  const ws = useResearch((s) => s.workspaces[dataset]);
  const { setQuery, setSort, toggleColumn } = useResearch.getState();
  const density = usePreferences((s) => s.density);
  const setDensity = usePreferences((s) => s.setDensity);
  const [local, setLocal] = useState(ws.query);
  const input = useRef<HTMLInputElement>(null);
  const clearBtn = useRef<HTMLButtonElement>(null);

  // Keep the input in sync if the query changes elsewhere (URL, chart selection, dataset switch).
  useEffect(() => setLocal(ws.query), [ws.query, dataset]);
  useEffect(() => {
    if (local === ws.query) return;
    const t = setTimeout(() => setQuery(dataset, local), 120);
    return () => clearTimeout(t);
  }, [local, ws.query, dataset, setQuery]);
  useEffect(() => {
    if (clearBtn.current) gsap.fromTo(clearBtn.current, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: DUR.feedback });
  }, [local !== '']); // eslint-disable-line react-hooks/exhaustive-deps

  // "/" focuses search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filterCount = activeFilterCount(ws.filters);
  const sortLabel = SORT_OPTIONS[dataset].find((o) => o.key === ws.sort)?.label ?? 'Sort';
  const columnLabels: Record<keyof WorkspaceState['columns'], string> = dataset === 'manual' ? { repository: 'Repository', categories: 'Security categories', ranking: 'Research ranking', identifier: 'Record identifier' } : { repository: 'Repository', categories: 'Flagged category', ranking: 'Research ranking', identifier: 'Skill identifier' };

  const exportCsv = (safe: boolean) => {
    const name = `poisoned-skills-${dataset}-${filterCount || ws.query ? 'filtered' : 'all'}-${safe ? 'spreadsheet-safe' : 'original-values'}-${stamp()}.csv`;
    const ok = downloadText(name, recordsToCsv(dataset, results, safe));
    useUi.getState().showToast(ok ? `Download started: ${results.length.toLocaleString('en-US')} records.` : 'The download could not be started.');
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[220px] flex-1">
        <label htmlFor={`search-${dataset}`} className="sr-only">
          Search {DATASET_COPY[dataset].title}
        </label>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          ref={input}
          id={`search-${dataset}`}
          type="search"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && local) {
              e.stopPropagation();
              setLocal('');
              setQuery(dataset, '');
            }
          }}
          placeholder="Search skills, repositories, categories, or findings..."
          autoComplete="off"
          spellCheck={false}
          className="h-10 w-full rounded-md border border-line bg-surface pl-9 pr-9 text-[14.5px] text-ink shadow-[var(--shadow-sm)] placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {local && (
          <button
            ref={clearBtn}
            type="button"
            onClick={() => {
              setLocal('');
              setQuery(dataset, '');
              input.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[4px] text-muted hover:bg-selected hover:text-ink"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <button type="button" onClick={onOpenFilters} className={`t-ui inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:border-accent/60 ${showFiltersButton ? '' : 'hidden'}`}>
        <ListFilter size={15} /> Filters
        {filterCount > 0 && <span className="t-num rounded-[3px] bg-selected px-1.5 text-[11.5px] text-accent">{filterCount}</span>}
      </button>
      {filterCount > 0 && (
        <span className="t-ui hidden h-10 items-center rounded-md px-1 text-[12.5px] font-semibold text-muted lg:inline-flex" aria-live="polite">
          <span className="t-num mr-1 text-accent">{filterCount}</span> active {filterCount === 1 ? 'filter' : 'filters'}
        </span>
      )}

      <Popover label="Sort" badge={sortLabel} icon={<ArrowDownUp size={15} />}>
        {(close) => (
          <div role="group" aria-label="Sort records">
            {SORT_OPTIONS[dataset].map((o) => (
              <button
                key={o.key}
                type="button"
                disabled={o.key === 'relevance' && !ws.query}
                onClick={() => {
                  setSort(dataset, o.key as SortKey, ws.sort === o.key ? (ws.sortDir === 'asc' ? 'desc' : 'asc') : 'asc');
                  close();
                }}
                className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-2 text-left text-[13.5px] disabled:opacity-40 ${ws.sort === o.key ? 'bg-selected text-ink' : 'text-body hover:bg-selected'}`}
              >
                {o.label}
                {ws.sort === o.key && <span className="t-num text-[11.5px] text-muted">{ws.sortDir === 'asc' ? 'Ascending' : 'Descending'}</span>}
              </button>
            ))}
            {ws.sort === 'ranking' && <p className="px-2.5 pb-1 pt-2 text-[12px] leading-snug text-muted">Sorted by ranking label text; no severity order is implied.</p>}
          </div>
        )}
      </Popover>

      <Popover label="Columns" icon={<Columns3 size={15} />}>
        {() => (
          <div role="group" aria-label="Visible columns" className="py-1">
            {(Object.keys(ws.columns) as (keyof WorkspaceState['columns'])[])
              .filter((c) => !(dataset === 'flagged' && c === 'ranking'))
              .map((c) => (
                <label key={c} className="flex cursor-pointer items-center gap-2.5 rounded-[4px] px-2.5 py-2 text-[13.5px] text-body hover:bg-selected">
                  <input type="checkbox" checked={ws.columns[c]} onChange={() => toggleColumn(dataset, c)} className="accent-[var(--c-accent)]" />
                  {columnLabels[c]}
                </label>
              ))}
            <div className="mt-1 border-t border-line px-2.5 pt-2">
              <button type="button" onClick={() => setDensity(density === 'compact' ? 'comfortable' : 'compact')} className="flex w-full items-center gap-2 py-1.5 text-left text-[13.5px] text-body hover:text-ink">
                <Rows3 size={15} /> {density === 'compact' ? 'Comfortable rows' : 'Compact rows'}
              </button>
            </div>
          </div>
        )}
      </Popover>

      <Popover label="Export CSV" icon={<Download size={15} />}>
        {(close) => (
          <div className="w-[300px] p-1">
            <p className="px-2 pb-2 pt-1 text-[12.5px] leading-snug text-muted">
              Exports the <span className="t-num text-ink">{results.length.toLocaleString('en-US')}</span> records matching your current search and filters.
            </p>
            <button type="button" onClick={() => (exportCsv(true), close())} className="block w-full rounded-[4px] px-2.5 py-2 text-left hover:bg-selected">
              <span className="block text-[13.5px] font-medium text-ink">Spreadsheet-safe CSV</span>
              <span className="block text-[12px] text-muted">Formula-like cells are prefixed so spreadsheets treat them as text.</span>
            </button>
            <button type="button" onClick={() => (exportCsv(false), close())} className="block w-full rounded-[4px] px-2.5 py-2 text-left hover:bg-selected">
              <span className="block text-[13.5px] font-medium text-ink">Original values CSV</span>
              <span className="block text-[12px] text-muted">Values exactly as in the source. Open with care in spreadsheet software.</span>
            </button>
          </div>
        )}
      </Popover>
    </div>
  );
}

export function ActiveFilters({ dataset }: { dataset: DatasetKey }) {
  const ws = useResearch((s) => s.workspaces[dataset]);
  const { toggleFilter, resetFilters, setQuery } = useResearch.getState();
  const chips: { key: FacetKey; value: string; label: string }[] = [];
  for (const v of ws.filters.classifications) chips.push({ key: 'classifications', value: v, label: CLASSIFICATION_META[v].label });
  for (const v of ws.filters.categories) chips.push({ key: 'categories', value: v, label: v });
  for (const v of ws.filters.rankings) chips.push({ key: 'rankings', value: v, label: v === NO_RANKING ? 'No ranking' : v });
  for (const v of ws.filters.reasons) chips.push({ key: 'reasons', value: v, label: v });
  for (const v of ws.filters.repositories) chips.push({ key: 'repositories', value: v, label: v });
  if (!chips.length && !ws.query) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
      {ws.query && (
        <button type="button" onClick={() => setQuery(dataset, '')} className="group inline-flex max-w-[320px] items-center gap-1.5 rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] text-body hover:border-accent/60" aria-label={`Remove search “${ws.query}”`}>
          <span className="text-muted">Search:</span> <span className="truncate text-ink">“{ws.query}”</span>
          <X size={12} className="text-muted group-hover:text-ink" />
        </button>
      )}
      {chips.map((c) => (
        <button key={`${c.key}:${c.value}`} type="button" onClick={() => toggleFilter(dataset, c.key, c.value)} className="group inline-flex max-w-[340px] items-center gap-1.5 rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] text-ink hover:border-accent/60" aria-label={`Remove filter ${c.label}`}>
          <span className="truncate">{c.label}</span>
          <X size={12} className="shrink-0 text-muted group-hover:text-ink" />
        </button>
      ))}
      {chips.length > 1 && (
        <button type="button" onClick={() => resetFilters(dataset)} className="px-1.5 text-[12.5px] font-medium text-accent hover:text-accent-strong">
          Clear all
        </button>
      )}
    </div>
  );
}
