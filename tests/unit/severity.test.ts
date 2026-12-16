import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DatasetManifest, ManualRecord } from '../../src/types/research';
import { categoriesPerSkill, rankOf, rawLabelsByRank, severityByCategory, severityByClassification, unparsedRankings } from '../../src/data/severity';
import { TAXONOMY } from '../../src/data/taxonomy';

const pub = resolve(__dirname, '../../public');
const manifest = JSON.parse(readFileSync(resolve(pub, 'datasets/processed/manifest.json'), 'utf8')) as DatasetManifest;
const records: ManualRecord[] = JSON.parse(readFileSync(resolve(pub, manifest.datasets.manual.normalizedJson.replace(/^\//, '')), 'utf8')).records;
const cats = TAXONOMY.categories.map((c) => c.name);

describe('severity rankings', () => {
  it('reads the rank number, including misspelled labels', () => {
    expect(rankOf('8. ransaction Manipulation')).toBe(8);
    expect(rankOf(' 3. Unauthorized Access')).toBe(3);
    expect(rankOf('Unranked')).toBeNull();
    expect(rankOf('9. Not a rank')).toBeNull();
    expect(unparsedRankings(records)).toEqual([]);
    expect(rawLabelsByRank(records).get(8)).toHaveLength(2);
  });

  it('every poisoned and conditional skill has exactly one rank; no not-poisoned skill has one', () => {
    const rows = severityByClassification(records);
    expect(rows.reduce((a, r) => a + r.poisoning, 0)).toBe(110);
    expect(rows.reduce((a, r) => a + r.conditional, 0)).toBe(75);
    expect(records.filter((r) => r.classification === 'not-poisoning' && r.ranking)).toHaveLength(0);
  });

  // Matches the research team's "Poisoned by Ranking" summary table.
  it('severity by classification matches the summary table', () => {
    expect(severityByClassification(records).map((r) => [r.poisoning, r.conditional, r.total])).toEqual([
      [82, 43, 125], [2, 3, 5], [8, 4, 12], [1, 0, 1], [4, 7, 11], [1, 3, 4], [9, 15, 24], [3, 0, 3],
    ]);
  });

  it('severity by category: level 1 and levels 2–8 per category', () => {
    const rows = severityByCategory(records, cats);
    const byName = Object.fromEntries(rows.map((r) => [r.category, [r.level1, r.level2to8, r.total]]));
    // The summary table has Unsafe Command at 86 / 20 / 106; the rows give 87 / 20 / 107 (one skill
    // is tagged Instruction Hijacking + Unsafe Command in the rows but counted without Unsafe Command
    // in the summary). The site shows what the rows record.
    expect(byName).toEqual({
      'Sensitive Data Exposure & Exfiltration': [24, 41, 65],
      'Unsafe Command & Tool Execution': [87, 20, 107],
      'Security Control Bypass': [10, 20, 30],
      'Unauthorized Resource Access & Scope Expansion': [13, 19, 32],
      'Instruction Hijacking & Agent Deception': [55, 12, 67],
      'Unauthorized Modification & Persistence': [6, 8, 14],
    });
    for (const r of rows) expect(r.ranks.reduce((a, b) => a + b, 0)).toBe(r.total);
  });

  it('categories per skill covers all 185 poisoned and conditional skills', () => {
    const rows = categoriesPerSkill(records);
    expect(rows.map((r) => [r.poisoning, r.conditional])).toEqual([[37, 42], [56, 30], [13, 3], [4, 0]]);
    expect(rows.reduce((a, r) => a + r.total, 0)).toBe(185);
  });
});
