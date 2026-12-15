/**
 * Research workspace state. Each dataset keeps fully independent state so a researcher can
 * switch collections and return to exactly where they were.
 */
import { create } from 'zustand';
import type { ClassificationKey, DatasetKey } from '../types/research';
import { EMPTY_FILTERS, type FacetKey, type FilterState } from '../data/filters';
import type { SortKey } from '../data/config';

export interface WorkspaceState {
  query: string;
  filters: FilterState;
  sort: SortKey;
  sortDir: 'asc' | 'desc';
  pageIndex: number;
  pageSize: number;
  selectedId: string | null;
  panel: 'closed' | 'open' | 'expanded';
  scrollTop: number;
  columns: { repository: boolean; categories: boolean; ranking: boolean; identifier: boolean };
}

const initialWorkspace = (dataset: DatasetKey): WorkspaceState => ({
  query: '',
  filters: { ...EMPTY_FILTERS },
  sort: 'source',
  sortDir: 'asc',
  pageIndex: 0,
  pageSize: 25,
  selectedId: null,
  panel: 'closed',
  scrollTop: 0,
  columns: { repository: true, categories: true, ranking: dataset === 'manual', identifier: dataset === 'flagged' },
});

interface ResearchState {
  workspaces: Record<DatasetKey, WorkspaceState>;
  /** Analytics and network selections. */
  analyticsDataset: DatasetKey;
  networkDataset: DatasetKey;
  networkMode: 'category' | 'repository' | 'skill';
  networkSelection: string | null;

  setQuery: (d: DatasetKey, q: string) => void;
  toggleFilter: (d: DatasetKey, key: FacetKey, value: string) => void;
  setFilter: (d: DatasetKey, key: FacetKey, values: string[]) => void;
  setClassification: (d: DatasetKey, value: ClassificationKey | null) => void;
  resetFilters: (d: DatasetKey) => void;
  setSort: (d: DatasetKey, sort: SortKey, dir?: 'asc' | 'desc') => void;
  setPage: (d: DatasetKey, pageIndex: number) => void;
  setPageSize: (d: DatasetKey, size: number) => void;
  select: (d: DatasetKey, id: string | null) => void;
  setPanel: (d: DatasetKey, panel: WorkspaceState['panel']) => void;
  setScrollTop: (d: DatasetKey, top: number) => void;
  toggleColumn: (d: DatasetKey, col: keyof WorkspaceState['columns']) => void;
  /** Replace a workspace's search & filters (e.g. from a URL or a chart selection). */
  applyView: (d: DatasetKey, view: Partial<Pick<WorkspaceState, 'query' | 'filters' | 'sort' | 'sortDir' | 'pageIndex'>>) => void;
  setAnalyticsDataset: (d: DatasetKey) => void;
  setNetwork: (patch: Partial<Pick<ResearchState, 'networkDataset' | 'networkMode' | 'networkSelection'>>) => void;
}

const patchWs = (s: ResearchState, d: DatasetKey, patch: Partial<WorkspaceState>) => ({
  workspaces: { ...s.workspaces, [d]: { ...s.workspaces[d], ...patch } },
});

export const useResearch = create<ResearchState>()((set) => ({
  workspaces: { manual: initialWorkspace('manual'), flagged: initialWorkspace('flagged') },
  analyticsDataset: 'manual',
  networkDataset: 'manual',
  networkMode: 'category',
  networkSelection: null,

  setQuery: (d, query) =>
    set((s) => {
      const ws = s.workspaces[d];
      // When a query is entered from the default sort, sort by relevance; restore when cleared.
      const sort = query && ws.sort === 'source' ? 'relevance' : !query && ws.sort === 'relevance' ? 'source' : ws.sort;
      return patchWs(s, d, { query, pageIndex: 0, sort });
    }),
  toggleFilter: (d, key, value) =>
    set((s) => {
      const cur = s.workspaces[d].filters[key] as string[];
      const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
      return patchWs(s, d, { filters: { ...s.workspaces[d].filters, [key]: next }, pageIndex: 0 });
    }),
  setFilter: (d, key, values) => set((s) => patchWs(s, d, { filters: { ...s.workspaces[d].filters, [key]: values }, pageIndex: 0 })),
  setClassification: (d, value) =>
    set((s) => patchWs(s, d, { filters: { ...s.workspaces[d].filters, classifications: value ? [value] : [] }, pageIndex: 0 })),
  resetFilters: (d) => set((s) => patchWs(s, d, { filters: { ...EMPTY_FILTERS }, pageIndex: 0 })),
  setSort: (d, sort, dir) => set((s) => patchWs(s, d, { sort, sortDir: dir ?? s.workspaces[d].sortDir, pageIndex: 0 })),
  setPage: (d, pageIndex) => set((s) => patchWs(s, d, { pageIndex })),
  setPageSize: (d, pageSize) => set((s) => patchWs(s, d, { pageSize, pageIndex: 0 })),
  select: (d, selectedId) =>
    set((s) => {
      const ws = s.workspaces[d];
      const panel = selectedId ? (ws.panel === 'closed' ? 'open' : ws.panel) : 'closed';
      return patchWs(s, d, { selectedId, panel });
    }),
  setPanel: (d, panel) => set((s) => patchWs(s, d, panel === 'closed' ? { panel, selectedId: null } : { panel })),
  setScrollTop: (d, scrollTop) => set((s) => patchWs(s, d, { scrollTop })),
  toggleColumn: (d, col) => set((s) => patchWs(s, d, { columns: { ...s.workspaces[d].columns, [col]: !s.workspaces[d].columns[col] } })),
  applyView: (d, view) => set((s) => patchWs(s, d, { ...view, filters: view.filters ? { ...EMPTY_FILTERS, ...view.filters } : s.workspaces[d].filters })),
  setAnalyticsDataset: (analyticsDataset) => set({ analyticsDataset }),
  setNetwork: (patch) => set(patch),
}));
