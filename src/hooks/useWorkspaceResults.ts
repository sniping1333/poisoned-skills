import { useEffect, useMemo, useState } from 'react';
import type { DatasetKey, ResearchRecord } from '../types/research';
import { useData } from '../store/data';
import { useResearch } from '../store/research';
import { applyFilters, facetCounts, filtersForDataset, sortRecords, type FacetKey } from '../data/filters';
import { runSearch } from '../data/searchClient';
import type { SearchResult } from '../data/search';

export interface WorkspaceResults {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  all: ResearchRecord[];
  /** Filtered + sorted records (complete list, not paginated). */
  results: ResearchRecord[];
  page: ResearchRecord[];
  pageCount: number;
  search: SearchResult | null;
  searching: boolean;
  facets: Record<FacetKey, Map<string, number>>;
}

/** All derived workspace data for a dataset: search (worker) → filters → sort → page. */
export function useWorkspaceResults(dataset: DatasetKey): WorkspaceResults {
  const slot = useData((s) => s[dataset]);
  const ws = useResearch((s) => s.workspaces[dataset]);
  const [search, setSearch] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (slot.status === 'idle') void useData.getState().loadDataset(dataset);
  }, [dataset, slot.status]);

  // Debounced, cancellable search.
  useEffect(() => {
    if (slot.status !== 'ready' || !slot.version) return;
    const q = ws.query.trim();
    if (!q) {
      setSearch(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(() => {
      runSearch(dataset, slot.version!, slot.records as ResearchRecord[], q).then((r) => {
        if (!cancelled) {
          setSearch(r);
          setSearching(false);
        }
      });
    }, 90);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [dataset, slot.status, slot.version, slot.records, ws.query]);

  const all = slot.records as ResearchRecord[];
  // Ignore a stale search result whose query no longer matches.
  const activeSearch = search && search.query.trim() === ws.query.trim() ? search : null;
  const allowed = useMemo(() => (activeSearch ? new Set(activeSearch.ids) : null), [activeSearch]);
  const relevance = useMemo(() => (activeSearch ? new Map(activeSearch.ids.map((id, i) => [id, i])) : null), [activeSearch]);
  const waitingForSearch = !!ws.query.trim() && !activeSearch;

  const results = useMemo(() => {
    if (waitingForSearch) return null;
    const filtered = applyFilters(all, ws.filters, allowed);
    return sortRecords(filtered, ws.sort, ws.sortDir, relevance);
  }, [all, ws.filters, allowed, ws.sort, ws.sortDir, relevance, waitingForSearch]);

  // Keep showing the previous results while a new search is computed (no flashing empty state).
  const [lastResults, setLastResults] = useState<ResearchRecord[]>([]);
  useEffect(() => {
    if (results) setLastResults(results);
  }, [results]);
  const shown = results ?? lastResults;

  const facets = useMemo(() => {
    const out = {} as Record<FacetKey, Map<string, number>>;
    for (const k of filtersForDataset(dataset)) out[k] = facetCounts(all, ws.filters, allowed, k);
    return out;
  }, [all, ws.filters, allowed, dataset]);

  const pageCount = Math.max(1, Math.ceil(shown.length / ws.pageSize));
  const pageIndex = Math.min(ws.pageIndex, pageCount - 1);
  const page = useMemo(() => shown.slice(pageIndex * ws.pageSize, (pageIndex + 1) * ws.pageSize), [shown, pageIndex, ws.pageSize]);

  return { status: slot.status, error: slot.error, all, results: shown, page, pageCount, search: activeSearch, searching: searching || waitingForSearch, facets };
}
