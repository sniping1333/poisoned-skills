/**
 * Filtering, faceting and sorting (pure). Charts, tables and stats all use these
 * functions so that chart selections and table results always agree.
 */
import type { ClassificationKey, DatasetKey, ResearchRecord } from '../types/research';
import { CLASSIFICATION_META, isFlagged, isManual, recordCategories, recordClassification, type SortKey } from './config';

export interface FilterState {
  classifications: ClassificationKey[];
  categories: string[];
  rankings: string[];
  repositories: string[];
  reasons: string[];
}

export const EMPTY_FILTERS: FilterState = { classifications: [], categories: [], rankings: [], repositories: [], reasons: [] };

export type FacetKey = keyof FilterState;

export const NO_RANKING = '__none__';

function rankingOf(r: ResearchRecord): string {
  return isManual(r) ? (r.ranking ?? NO_RANKING) : NO_RANKING;
}
function repoOf(r: ResearchRecord): string {
  return r.repository ?? '';
}

export function matchesFacet(r: ResearchRecord, key: FacetKey, values: string[]): boolean {
  if (!values.length) return true;
  switch (key) {
    case 'classifications':
      return values.includes(recordClassification(r));
    case 'categories': {
      // Multiple selected categories: a record matches if it carries any of them.
      const cats = recordCategories(r);
      return values.some((v) => cats.includes(v));
    }
    case 'rankings':
      return values.includes(rankingOf(r));
    case 'repositories':
      return values.includes(repoOf(r));
    case 'reasons':
      return isFlagged(r) ? values.some((v) => r.reasons.includes(v)) : false;
  }
}

export function applyFilters<T extends ResearchRecord>(records: T[], filters: FilterState, allowedIds: Set<string> | null, except?: FacetKey): T[] {
  const keys = (Object.keys(filters) as FacetKey[]).filter((k) => k !== except && filters[k].length);
  return records.filter((r) => {
    if (allowedIds && !allowedIds.has(r.id)) return false;
    for (const k of keys) if (!matchesFacet(r, k, filters[k])) return false;
    return true;
  });
}

export function activeFilterCount(f: FilterState): number {
  return f.classifications.length + f.categories.length + f.rankings.length + f.repositories.length + f.reasons.length;
}

/** Facet counts: for each option, how many records match given the search and all *other* facets. */
export function facetCounts(records: ResearchRecord[], filters: FilterState, allowedIds: Set<string> | null, key: FacetKey): Map<string, number> {
  const base = applyFilters(records, filters, allowedIds, key);
  const out = new Map<string, number>();
  const add = (k: string) => out.set(k, (out.get(k) ?? 0) + 1);
  for (const r of base) {
    switch (key) {
      case 'classifications':
        add(recordClassification(r));
        break;
      case 'categories':
        for (const c of recordCategories(r)) add(c);
        break;
      case 'rankings':
        add(rankingOf(r));
        break;
      case 'repositories':
        add(repoOf(r));
        break;
      case 'reasons':
        if (isFlagged(r)) for (const x of r.reasons) add(x);
        break;
    }
  }
  return out;
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function sortRecords<T extends ResearchRecord>(records: T[], sort: SortKey, dir: 'asc' | 'desc', relevance: Map<string, number> | null): T[] {
  const arr = [...records];
  const m = dir === 'asc' ? 1 : -1;
  const by = (f: (r: T) => string | number) => (a: T, b: T) => {
    const x = f(a);
    const y = f(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
    return c * m || (a.sourceRow - b.sourceRow);
  };
  switch (sort) {
    case 'relevance':
      if (relevance) arr.sort((a, b) => ((relevance.get(a.id) ?? 1e9) - (relevance.get(b.id) ?? 1e9)) * m);
      else arr.sort(by((r) => r.sourceRow));
      break;
    case 'source':
      arr.sort(by((r) => r.sourceRow));
      break;
    case 'name':
      arr.sort(by((r) => r.skillName.trim()));
      break;
    case 'repository':
      arr.sort(by((r) => r.repository ?? '￿'));
      break;
    case 'classification':
      arr.sort(by((r) => CLASSIFICATION_META[recordClassification(r)].order));
      break;
    case 'category':
      arr.sort(by((r) => recordCategories(r)[0] ?? '￿'));
      break;
    case 'ranking':
      // Sorted by the original ranking label text only; no numeric severity is implied.
      arr.sort(by((r) => (isManual(r) && r.ranking ? r.ranking : '￿')));
      break;
    case 'id':
      arr.sort(by((r) => (/^\d+$/.test(r.id) ? Number(r.id) : r.id)));
      break;
  }
  return arr;
}

export function filtersForDataset(dataset: DatasetKey): FacetKey[] {
  return dataset === 'manual' ? ['classifications', 'categories', 'rankings', 'repositories'] : ['categories', 'reasons', 'repositories'];
}
