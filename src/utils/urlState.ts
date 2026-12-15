/**
 * Shareable research views: search, filters, sort and page are encoded in the query string;
 * the selected record is part of the path. Full investigation text is never put in URLs.
 */
import type { ClassificationKey, DatasetKey } from '../types/research';
import { DATASET_COPY, SORT_OPTIONS, type SortKey } from '../data/config';
import { EMPTY_FILTERS, type FilterState } from '../data/filters';
import type { WorkspaceState } from '../store/research';

export type UrlView = Pick<WorkspaceState, 'query' | 'filters' | 'sort' | 'sortDir' | 'pageIndex'>;

const CLASS_KEYS: ClassificationKey[] = ['poisoning', 'conditional', 'not-poisoning', 'conflicting', 'unclassified', 'flagged'];

export function parseView(dataset: DatasetKey, sp: URLSearchParams): UrlView {
  const filters: FilterState = {
    classifications: sp.getAll('class').filter((c): c is ClassificationKey => CLASS_KEYS.includes(c as ClassificationKey)),
    categories: sp.getAll('category'),
    rankings: sp.getAll('ranking'),
    repositories: sp.getAll('repo'),
    reasons: sp.getAll('reason'),
  };
  const query = (sp.get('q') ?? '').slice(0, 200);
  const sortRaw = sp.get('sort') as SortKey | null;
  const sort: SortKey = sortRaw && SORT_OPTIONS[dataset].some((o) => o.key === sortRaw) ? sortRaw : query ? 'relevance' : 'source';
  const sortDir = sp.get('dir') === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);
  return { query, filters, sort, sortDir, pageIndex: page - 1 };
}

export function serializeView(view: UrlView): string {
  const sp = new URLSearchParams();
  if (view.query) sp.set('q', view.query);
  const f = { ...EMPTY_FILTERS, ...view.filters };
  for (const v of f.classifications) sp.append('class', v);
  for (const v of f.categories) sp.append('category', v);
  for (const v of f.rankings) sp.append('ranking', v);
  for (const v of f.repositories) sp.append('repo', v);
  for (const v of f.reasons) sp.append('reason', v);
  const defaultSort = view.query ? 'relevance' : 'source';
  if (view.sort !== defaultSort) sp.set('sort', view.sort);
  if (view.sortDir === 'desc') sp.set('dir', 'desc');
  if (view.pageIndex > 0) sp.set('page', String(view.pageIndex + 1));
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function buildPath(dataset: DatasetKey, ws: UrlView & { selectedId: string | null }): string {
  const base = DATASET_COPY[dataset].route + (ws.selectedId ? `/${encodeURIComponent(ws.selectedId)}` : '');
  return base + serializeView(ws);
}

/** Build a workspace URL for a filter (used by charts, framework, network). */
export function datasetUrl(dataset: DatasetKey, filters: Partial<FilterState>, query = ''): string {
  return DATASET_COPY[dataset].route + serializeView({ query, filters: { ...EMPTY_FILTERS, ...filters }, sort: query ? 'relevance' : 'source', sortDir: 'asc', pageIndex: 0 });
}
