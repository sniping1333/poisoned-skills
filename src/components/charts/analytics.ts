/**
 * Analytics helpers (pure). Chart selections resolve to FilterState fragments, and the
 * record count shown for a selection is computed with the same applyFilters() the
 * workspace table uses — so a chart and the table it opens can never disagree.
 */
import type { DatasetKey, FlaggedRecord, ManualRecord, ResearchRecord } from '../../types/research';
import { applyFilters, EMPTY_FILTERS, NO_RANKING, type FilterState } from '../../data/filters';
import { formatPct, repositoryCounts } from '../../data/stats';

export interface ChartSelection {
  dataset: DatasetKey;
  /** Which figure the selection came from. */
  figure: string;
  /** Identifier of the selected chart element (for emphasis). */
  key?: string;
  title: string;
  /** Human description of what the selection represents. */
  description: string;
  /** Filters reproducing the selection's records; null when no workspace filter can express it. */
  filters: Partial<FilterState> | null;
}

export function countForFilters(records: ResearchRecord[], filters: Partial<FilterState>): number {
  return applyFilters(records, { ...EMPTY_FILTERS, ...filters }, null).length;
}

export function rankingFilterValue(key: string | null): string {
  return key ?? NO_RANKING;
}

export interface ManualSummary {
  records: number;
  repositories: number;
  categories: number;
  withCategory: number;
  withRanking: number;
}

export function manualSummary(records: ManualRecord[]): ManualSummary {
  return {
    records: records.length,
    repositories: new Set(records.map((r) => r.repository).filter(Boolean)).size,
    categories: new Set(records.flatMap((r) => r.categories)).size,
    withCategory: records.filter((r) => r.categories.length > 0).length,
    withRanking: records.filter((r) => r.ranking !== null).length,
  };
}

export interface FlaggedSummary {
  records: number;
  repositories: number;
  multiRepositories: number;
  categories: number;
  reasons: number;
  multiReasonRecords: number;
}

export function flaggedSummary(records: FlaggedRecord[]): FlaggedSummary {
  const repos = repositoryCounts(records);
  return {
    records: records.length,
    repositories: repos.length,
    multiRepositories: repos.filter((r) => r.count > 1).length,
    categories: new Set(records.map((r) => r.category).filter(Boolean)).size,
    reasons: new Set(records.flatMap((r) => r.reasons)).size,
    multiReasonRecords: records.filter((r) => r.reasons.length > 1).length,
  };
}

/** Records held by repositories that contain more than one flagged record. */
export function recordsInMultiRepositories(records: FlaggedRecord[]): number {
  return repositoryCounts(records)
    .filter((r) => r.count > 1)
    .reduce((a, r) => a + r.count, 0);
}

export const fmt = (n: number) => n.toLocaleString('en-US');

/** Percentage with its denominator implied by context; tiny non-zero shares show as "<0.1%". */
/** One percentage rule everywhere: one decimal, and never "0.0%" for a non-zero share. */
export function fmtPct(n: number, d: number): string {
  return formatPct(n, d, 1);
}
