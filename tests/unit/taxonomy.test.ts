import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DatasetManifest, FlaggedRecord, ManualRecord } from '../../src/types/research';
import { TAXONOMY } from '../../src/data/taxonomy';

const pub = resolve(__dirname, '../../public');
const manifest = JSON.parse(readFileSync(resolve(pub, 'datasets/processed/manifest.json'), 'utf8')) as DatasetManifest;
const load = <T,>(p: string): T[] => JSON.parse(readFileSync(resolve(pub, p.replace(/^\//, '')), 'utf8')).records;

describe('published taxonomy (Figure 2)', () => {
  it('has 6 categories and 29 subcategories, as stated in the paper', () => {
    expect(TAXONOMY.categories).toHaveLength(6);
    expect(TAXONOMY.categories.reduce((a, c) => a + c.subcategories.length, 0)).toBe(29);
  });
  it('has no duplicate labels', () => {
    const all = TAXONOMY.categories.flatMap((c) => [c.name, ...c.subcategories]);
    expect(new Set(all).size).toBe(all.length);
  });
  it('category names match the categories recorded in the datasets exactly', () => {
    const manual = load<ManualRecord>(manifest.datasets.manual.normalizedJson);
    const flagged = load<FlaggedRecord>(manifest.datasets.flagged.normalizedJson);
    const inData = new Set([...manual.flatMap((r) => r.categories), ...flagged.map((r) => r.category).filter(Boolean)]);
    for (const c of TAXONOMY.categories) expect(inData.has(c.name), c.name).toBe(true);
  });
});
