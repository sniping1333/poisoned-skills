/**
 * Results reported in the research paper for the complete manual review (340 flagged skills).
 * These are published figures, transcribed exactly as printed; they are NOT computed from the
 * dataset files loaded by this site. Against the 340-record manual dataset, one poisoned skill is
 * counted under a different set (dataset: 40 Instruction Hijacking + Unsafe Command, 9 Instruction
 * Hijacking only; published: 39 and 10). The table is kept exactly as published.
 * tests/unit/published.test.ts checks every total and printed percentage against the counts.
 */

export interface PublishedCell {
  count: number;
  /** Percentage exactly as printed in the paper (whole numbers). */
  pct: number;
}

export interface PublishedRow {
  label: string;
  poisoned: PublishedCell;
  conditional: PublishedCell;
  total: PublishedCell;
}

export interface PublishedTable {
  id: string;
  number: string;
  title: string;
  firstColumn: string;
  rows: PublishedRow[];
  totals: { poisoned: number; conditional: number; total: number };
  note: string;
}

const row = (label: string, p: [number, number], c: [number, number], t: [number, number]): PublishedRow => ({
  label,
  poisoned: { count: p[0], pct: p[1] },
  conditional: { count: c[0], pct: c[1] },
  total: { count: t[0], pct: t[1] },
});

export const PUBLISHED_REVIEW = {
  reviewedSkills: 340,
  poisoned: 110,
  conditional: 75,
  source: 'Research paper',
} as const;

export const CATEGORY_SETS_TABLE: PublishedTable = {
  id: 'table-ii',
  number: 'II',
  title: 'Most common sets of categories',
  firstColumn: 'Set of categories',
  rows: [
    row('Instruction Hijacking + Unsafe Command', [39, 35], [0, 0], [39, 21]),
    row('Unsafe Command only', [23, 21], [7, 9], [30, 16]),
    row('Sensitive Data only', [2, 2], [26, 35], [28, 15]),
    row('Instruction Hijacking only', [10, 9], [4, 5], [14, 8]),
    row('Unsafe Command + Unauthorized Resource Access', [1, 1], [7, 9], [8, 4]),
    row('Sensitive Data + Unauthorized Resource Access', [3, 3], [5, 7], [8, 4]),
    row('Sensitive Data + Security Control Bypass', [0, 0], [7, 9], [7, 4]),
    row('Sensitive Data + Unsafe Command + Instruction Hijacking', [6, 5], [0, 0], [6, 3]),
    row('Unsafe Command + Unauthorized Modification', [4, 4], [1, 1], [5, 3]),
    row('Sensitive Data + Unsafe Command', [5, 5], [0, 0], [5, 3]),
    row('All other sets (20 sets)', [17, 15], [18, 24], [35, 19]),
  ],
  totals: { poisoned: 110, conditional: 75, total: 185 },
  note: 'Each skill is counted once, under its exact combination of security categories. Percentages are of each column’s total and are shown as published, rounded to whole numbers.',
};
