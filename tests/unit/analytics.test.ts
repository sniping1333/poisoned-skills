import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DatasetManifest, FlaggedRecord, ManualRecord } from '../../src/types/research';
import {
  categoryByRepository,
  classificationDistribution,
  classificationWithinCategories,
  flaggedCategoryFrequency,
  manualCategoryFrequency,
  rankingDistribution,
  repositoryCounts,
  repositorySizeHistogram,
} from '../../src/data/stats';
import { countForFilters, flaggedSummary, manualSummary, recordsInMultiRepositories } from '../../src/components/charts/analytics';
import { buildGraph, filtersForNode, neighbours, nodeId } from '../../src/visualization/network/graph';
import { NO_RANKING } from '../../src/data/filters';

const pub = resolve(__dirname, '../../public');
const manifest = JSON.parse(readFileSync(resolve(pub, 'datasets/processed/manifest.json'), 'utf8')) as DatasetManifest;
const load = <T,>(p: string): T[] => JSON.parse(readFileSync(resolve(pub, p.slice(1)), 'utf8')).records;
const manual = load<ManualRecord>(manifest.datasets.manual.normalizedJson);
const flagged = load<FlaggedRecord>(manifest.datasets.flagged.normalizedJson);

// Integration fixtures for the supplied files. The manual counts are the published totals (340 = 110 + 75 + 155).
describe('current source files', () => {
  it('manual classification distribution', () => {
    const d = classificationDistribution(manual);
    expect(manual.length).toBe(340);
    expect(d.poisoning).toBe(110);
    expect(d.conditional).toBe(75);
    expect(d['not-poisoning']).toBe(155);
  });

  it('flagged category frequencies', () => {
    const f = Object.fromEntries(flaggedCategoryFrequency(flagged).map((c) => [c.key, c.count]));
    expect(flagged.length).toBe(4020);
    expect(f['Unsafe Command & Tool Execution']).toBe(1445);
    expect(f['Sensitive Data Exposure & Exfiltration']).toBe(999);
    expect(f['Instruction Hijacking & Agent Deception']).toBe(904);
    expect(f['Security Control Bypass']).toBe(672);
    expect(flaggedSummary(flagged).repositories).toBe(1271);
  });
});

describe('analytics invariants', () => {
  it('manual category occurrences can exceed record count and match filter counts', () => {
    const freq = manualCategoryFrequency(manual);
    const sum = freq.reduce((a, c) => a + c.count, 0);
    expect(sum).toBeGreaterThanOrEqual(manualSummary(manual).withCategory);
    for (const c of freq) expect(countForFilters(manual, { categories: [c.key] })).toBe(c.count);
  });

  it('ranking distribution preserves source labels and missing count matches the no-ranking filter', () => {
    const { withRanking, missing } = rankingDistribution(manual);
    expect(withRanking.reduce((a, c) => a + c.count, 0) + missing).toBe(manual.length);
    for (const r of withRanking) expect(manual.some((m) => m.ranking === r.key)).toBe(true);
    expect(countForFilters(manual, { rankings: [NO_RANKING] })).toBe(missing);
  });

  it('classification within categories matches combined filters', () => {
    for (const row of classificationWithinCategories(manual))
      for (const [cls, n] of Object.entries(row.by)) expect(countForFilters(manual, { categories: [row.category], classifications: [cls as never] })).toBe(n);
  });

  it('repository histogram covers every repository', () => {
    const h = repositorySizeHistogram(flagged);
    expect(h.reduce((a, c) => a + c.count, 0)).toBe(repositoryCounts(flagged).length);
    const multi = flaggedSummary(flagged).multiRepositories;
    expect(h.filter((b) => b.key !== '1').reduce((a, c) => a + c.count, 0)).toBe(multi);
    expect(recordsInMultiRepositories(flagged) + h[0].count).toBe(flagged.length);
  });

  it('category × repository cells match combined filters', () => {
    const m = categoryByRepository(flagged, 5);
    for (const [k, n] of m.cells) {
      const [repo, cat] = k.split('::');
      expect(countForFilters(flagged, { repositories: [repo], categories: [cat] })).toBe(n);
    }
  });
});

describe('network graph', () => {
  it('manual category graph links are real co-occurrence counts', () => {
    const g = buildGraph(manual, { dataset: 'manual', mode: 'category' });
    for (const l of g.links) {
      expect(l.count).toBeGreaterThan(0);
      if (l.kind === 'category-classification') {
        const cat = l.source.slice(4);
        const cls = l.target.slice(4);
        expect(countForFilters(manual, { categories: [cat], classifications: [cls as never] })).toBe(l.count);
      }
      if (l.kind === 'co-occurrence') {
        const a = l.source.slice(4);
        const b = l.target.slice(4);
        expect(manual.filter((r) => r.categories.includes(a) && r.categories.includes(b)).length).toBe(l.count);
      }
    }
  });

  it('flagged category graph links categories to reasons with true counts', () => {
    const g = buildGraph(flagged, { dataset: 'flagged', mode: 'category' });
    const cat = g.nodes.find((n) => n.kind === 'category')!;
    for (const nb of neighbours(g, cat.id)) expect(countForFilters(flagged, { categories: [cat.label], reasons: [nb.node.label] })).toBe(nb.count);
    expect(cat.records).toBe(countForFilters(flagged, filtersForNode(cat)!));
  });

  it('repository graph is limited and noted', () => {
    const g = buildGraph(flagged, { dataset: 'flagged', mode: 'repository', repoLimit: 40 });
    expect(g.nodes.filter((n) => n.kind === 'repository').length).toBe(40);
    expect(g.notes.length).toBe(1);
  });

  it('skill graph focuses on a category and caps nodes', () => {
    const g = buildGraph(flagged, { dataset: 'flagged', mode: 'skill', focus: nodeId.category('Security Control Bypass'), skillLimit: 150 });
    expect(g.nodes.filter((n) => n.kind === 'skill').length).toBe(150);
    expect(g.links.every((l) => l.kind === 'skill-category')).toBe(true);
  });
});
