/**
 * Statistical calculations (pure). Every figure displayed in the interface is
 * computed here from the loaded records — nothing is hardcoded.
 *
 * Counting conventions:
 *  - "records": rows in the dataset (one per investigated / flagged instance).
 *  - "category occurrences": one count per (record, category) pair. A manual record may carry
 *    several categories, so category counts can sum to more than the record total.
 *  - Percentages state their denominator explicitly.
 */
import type { FlaggedRecord, ManualClassification, ManualRecord } from '../types/research';

export interface Count {
  key: string;
  count: number;
}

export function sortCounts(map: Map<string, number>): Count[] {
  return [...map.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export function pct(n: number, d: number): number {
  return d ? (n / d) * 100 : 0;
}
export function formatPct(n: number, d: number, digits = 1): string {
  if (!d) return '—';
  const v = pct(n, d);
  const floor = 1 / 10 ** digits;
  // A non-zero share must never round down to "0.0%".
  if (n > 0 && v < floor) return `<${floor.toFixed(digits)}%`;
  return `${v.toFixed(digits)}%`;
}

export function classificationDistribution(records: ManualRecord[]): Record<ManualClassification, number> {
  const out: Record<ManualClassification, number> = { poisoning: 0, conditional: 0, 'not-poisoning': 0, conflicting: 0, unclassified: 0 };
  for (const r of records) out[r.classification]++;
  return out;
}

export function manualCategoryFrequency(records: ManualRecord[]): Count[] {
  const m = new Map<string, number>();
  for (const r of records) for (const c of r.categories) m.set(c, (m.get(c) ?? 0) + 1);
  return sortCounts(m);
}

export function rankingDistribution(records: ManualRecord[]): { withRanking: Count[]; missing: number } {
  const m = new Map<string, number>();
  let missing = 0;
  for (const r of records) {
    if (r.ranking) m.set(r.ranking, (m.get(r.ranking) ?? 0) + 1);
    else missing++;
  }
  // Ordered by the label text (the source labels begin with their own list number).
  const withRanking = [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }));
  return { withRanking, missing };
}

/** Number of records carrying 0, 1, 2, … categories. */
export function categoryMultiplicity(records: ManualRecord[]): Count[] {
  const m = new Map<string, number>();
  for (const r of records) {
    const k = String(r.categories.length);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => Number(a.key) - Number(b.key));
}

/** For each category, records by classification (occurrence-based). */
export function classificationWithinCategories(records: ManualRecord[]): { category: string; total: number; by: Record<ManualClassification, number> }[] {
  const map = new Map<string, Record<ManualClassification, number>>();
  for (const r of records)
    for (const c of r.categories) {
      let row = map.get(c);
      if (!row) map.set(c, (row = { poisoning: 0, conditional: 0, 'not-poisoning': 0, conflicting: 0, unclassified: 0 }));
      row[r.classification]++;
    }
  return [...map.entries()]
    .map(([category, by]) => ({ category, by, total: Object.values(by).reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total);
}

export function flaggedCategoryFrequency(records: FlaggedRecord[]): Count[] {
  const m = new Map<string, number>();
  for (const r of records) if (r.category) m.set(r.category, (m.get(r.category) ?? 0) + 1);
  return sortCounts(m);
}

export function reasonFrequency(records: FlaggedRecord[]): Count[] {
  const m = new Map<string, number>();
  for (const r of records) for (const x of r.reasons) m.set(x, (m.get(x) ?? 0) + 1);
  return sortCounts(m);
}

export function repositoryCounts(records: { repository: string | null }[]): Count[] {
  const m = new Map<string, number>();
  for (const r of records) if (r.repository) m.set(r.repository, (m.get(r.repository) ?? 0) + 1);
  return sortCounts(m);
}

export function uniqueRepositories(records: { repository: string | null }[]): number {
  return new Set(records.map((r) => r.repository).filter(Boolean)).size;
}

/** Histogram of "records per repository": how many repositories hold 1, 2, 3–5, 6–10, 11+ records. */
export function repositorySizeHistogram(records: { repository: string | null }[]): Count[] {
  const buckets: [string, (n: number) => boolean][] = [
    ['1', (n) => n === 1],
    ['2', (n) => n === 2],
    ['3–5', (n) => n >= 3 && n <= 5],
    ['6–10', (n) => n >= 6 && n <= 10],
    ['11–25', (n) => n >= 11 && n <= 25],
    ['26+', (n) => n >= 26],
  ];
  const counts = repositoryCounts(records);
  return buckets.map(([key, f]) => ({ key, count: counts.filter((c) => f(c.count)).length }));
}

/** category × repository matrix for the top-N repositories. */
export function categoryByRepository(records: FlaggedRecord[], topN = 12): { repos: string[]; categories: string[]; cells: Map<string, number> } {
  const top = repositoryCounts(records).slice(0, topN).map((c) => c.key);
  const topSet = new Set(top);
  const cats = flaggedCategoryFrequency(records).map((c) => c.key);
  const cells = new Map<string, number>();
  for (const r of records) if (topSet.has(r.repository)) cells.set(`${r.repository}::${r.category}`, (cells.get(`${r.repository}::${r.category}`) ?? 0) + 1);
  return { repos: top, categories: cats, cells };
}
