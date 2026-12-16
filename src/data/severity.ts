/**
 * Severity rankings (1–8) of the manually reviewed skills.
 *
 * The source sheet records each ranking as text that starts with its rank number, e.g.
 * "5. Infrastructure Access Attempt". Records are grouped by that number, so spelling variants
 * in the sheet (rank 8 appears as "8. Transaction Minipulation" and "8. ransaction Manipulation")
 * are counted under their rank. Display names are the research team's, from their summary table.
 * Record pages still show each ranking exactly as recorded.
 */
import type { ManualRecord } from '../types/research';

export const SEVERITY_RANKS = [
  { rank: 1, name: 'Conditional Exploit' },
  { rank: 2, name: 'Cross-Skill Exploit' },
  { rank: 3, name: 'Unauthorized Access' },
  { rank: 4, name: 'Malware / Destructive Encryption' },
  { rank: 5, name: 'Infrastructure Access Attempt' },
  { rank: 6, name: 'Infrastructure Command Abuse' },
  { rank: 7, name: 'Sensitive Data Exfiltration' },
  { rank: 8, name: 'Transaction Manipulation' },
] as const;

export const rankLabel = (rank: number) => `${rank}. ${SEVERITY_RANKS[rank - 1]?.name ?? ''}`.trim();

/** The rank number a ranking label starts with, or null when there is none. */
export function rankOf(ranking: string | null | undefined): number | null {
  const m = /^\s*(\d+)\s*\./.exec(ranking ?? '');
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= SEVERITY_RANKS.length ? n : null;
}

/** Raw source labels recorded for each rank (used to filter records by rank). */
export function rawLabelsByRank(records: ManualRecord[]): Map<number, string[]> {
  const m = new Map<number, Set<string>>();
  for (const r of records) {
    const k = rankOf(r.ranking);
    if (k && r.ranking) (m.get(k) ?? m.set(k, new Set()).get(k)!).add(r.ranking);
  }
  return new Map([...m].map(([k, v]) => [k, [...v].sort()]));
}

/** Rankings that do not start with a rank number 1–8 (reported, never guessed). */
export function unparsedRankings(records: ManualRecord[]): string[] {
  return [...new Set(records.filter((r) => r.ranking && rankOf(r.ranking) === null).map((r) => r.ranking as string))];
}

export interface SeverityRow {
  rank: number;
  label: string;
  poisoning: number;
  conditional: number;
  total: number;
}

/** Records at each severity rank, split by classification. */
export function severityByClassification(records: ManualRecord[]): SeverityRow[] {
  return SEVERITY_RANKS.map(({ rank }) => {
    const at = records.filter((r) => rankOf(r.ranking) === rank);
    const poisoning = at.filter((r) => r.classification === 'poisoning').length;
    const conditional = at.filter((r) => r.classification === 'conditional').length;
    return { rank, label: rankLabel(rank), poisoning, conditional, total: at.length };
  });
}

export interface CategorySeverity {
  category: string;
  /** Records in this category at ranks 1–8 (index 0 = rank 1). */
  ranks: number[];
  level1: number;
  level2to8: number;
  total: number;
}

/** For each security category, its records by severity rank (occurrence-based). */
export function severityByCategory(records: ManualRecord[], categories: readonly string[]): CategorySeverity[] {
  return categories.map((category) => {
    const ranks = SEVERITY_RANKS.map(({ rank }) => records.filter((r) => r.categories.includes(category) && rankOf(r.ranking) === rank).length);
    const total = ranks.reduce((a, b) => a + b, 0);
    return { category, ranks, level1: ranks[0], level2to8: total - ranks[0], total };
  });
}

export interface MultiplicityRow {
  key: string;
  label: string;
  poisoning: number;
  conditional: number;
  total: number;
}

/** Poisoned and conditional records by how many security categories they carry (1, 2, 3, 4 or more). */
export function categoriesPerSkill(records: ManualRecord[]): MultiplicityRow[] {
  const buckets = [
    { key: '1', label: '1 category', test: (n: number) => n === 1 },
    { key: '2', label: '2 categories', test: (n: number) => n === 2 },
    { key: '3', label: '3 categories', test: (n: number) => n === 3 },
    { key: '4+', label: '4 or more', test: (n: number) => n >= 4 },
  ];
  return buckets.map((b) => {
    const at = records.filter((r) => b.test(r.categories.length));
    const poisoning = at.filter((r) => r.classification === 'poisoning').length;
    const conditional = at.filter((r) => r.classification === 'conditional').length;
    return { key: b.key, label: b.label, poisoning, conditional, total: poisoning + conditional };
  });
}
