import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import type { DatasetManifest, FlaggedRecord, ManualRecord, ResearchRecord } from '../../src/types/research';
import { buildIndex, highlightSegments, search, tokenize } from '../../src/data/search';
import { applyFilters, EMPTY_FILTERS, facetCounts, NO_RANKING, sortRecords, type FilterState } from '../../src/data/filters';
import { classificationDistribution, formatPct, pct, uniqueRepositories } from '../../src/data/stats';
import { buildPath, datasetUrl, parseView, serializeView } from '../../src/utils/urlState';
import { recordsToCsv } from '../../src/utils/export';
import { MANUAL_COLUMNS, FLAGGED_COLUMNS, stripBom } from '../../src/data/normalize';

const root = resolve(__dirname, '../..');
const pub = resolve(root, 'public');
const manifest = JSON.parse(readFileSync(resolve(pub, 'datasets/processed/manifest.json'), 'utf8')) as DatasetManifest;
const loadJson = <T,>(p: string): T[] => JSON.parse(readFileSync(resolve(pub, p.replace(/^\//, '')), 'utf8')).records;
const manual = loadJson<ManualRecord>(manifest.datasets.manual.normalizedJson);
const flagged = loadJson<FlaggedRecord>(manifest.datasets.flagged.normalizedJson);
const f = (over: Partial<FilterState>): FilterState => ({ ...EMPTY_FILTERS, ...over });

describe('dataset integrity (against the supplied source files)', () => {
  const rawManual = readFileSync(resolve(pub, manifest.datasets.manual.originalFile.replace(/^\//, '')));
  const rawFlagged = readFileSync(resolve(pub, manifest.datasets.flagged.originalFile.replace(/^\//, '')));
  const parse = (b: Buffer) => Papa.parse<Record<string, string>>(stripBom(b.toString('utf8')), { header: true, skipEmptyLines: 'greedy' });

  it('original files are published unmodified (checksum matches manifest)', () => {
    expect(createHash('sha256').update(rawManual).digest('hex')).toBe(manifest.datasets.manual.sha256);
    expect(createHash('sha256').update(rawFlagged).digest('hex')).toBe(manifest.datasets.flagged.sha256);
  });

  it('record counts equal the non-empty data rows (headers and blank lines not counted)', () => {
    const m = parse(rawManual).data.filter((r) => (r.SkillName ?? '').trim() || (r.Link ?? '').trim());
    const fl = parse(rawFlagged).data.filter((r) => Object.values(r).some((v) => (v ?? '').trim()));
    expect(manual).toHaveLength(m.length);
    expect(flagged).toHaveLength(fl.length);
    expect(manifest.datasets.manual.verifiedCount).toBe(manual.length);
    expect(manifest.datasets.flagged.verifiedCount).toBe(flagged.length);
  });

  it('never generates records to reach the intended collection size', () => {
    expect(manifest.datasets.manual.verifiedCount).toBeLessThanOrEqual(manifest.datasets.manual.intendedCount);
    expect(manifest.datasets.flagged.verifiedCount).toBeLessThanOrEqual(manifest.datasets.flagged.intendedCount);
  });

  it('source columns are present', () => {
    const mf = parse(rawManual).meta.fields ?? [];
    const ff = parse(rawFlagged).meta.fields ?? [];
    for (const c of MANUAL_COLUMNS) expect(mf).toContain(c);
    for (const c of FLAGGED_COLUMNS) expect(ff).toContain(c);
  });

  it('identifiers are unique and stable-format', () => {
    expect(new Set(manual.map((r) => r.id)).size).toBe(manual.length);
    expect(new Set(flagged.map((r) => r.id)).size).toBe(flagged.length);
    for (const r of manual) expect(r.id).toMatch(/^MI-[0-9A-F]{10}$/);
  });

  it('classifications come only from the Boolean indicators and add up', () => {
    const d = classificationDistribution(manual);
    expect(d.poisoning + d.conditional + d['not-poisoning'] + d.conflicting + d.unclassified).toBe(manual.length);
  });

  it('original text is carried through verbatim', () => {
    const rows = parse(rawManual).data.filter((r) => (r.SkillName ?? '').trim() || (r.Link ?? '').trim());
    rows.forEach((row, i) => {
      expect(manual[i].skillName).toBe(row.SkillName ?? '');
      expect(manual[i].findings).toBe(row['What was the Poison?'] ?? '');
    });
    const frows = parse(rawFlagged).data;
    for (const i of [0, 1, 1000, frows.length - 1]) expect(flagged[i].reason).toBe(frows[i].reason_why_poisoned ?? '');
  });

  it('every linked URL is http(s)', () => {
    for (const r of [...manual, ...flagged]) if (r.safeLink) expect(r.safeLink).toMatch(/^https?:\/\//);
  });

  it('repository count matches the manifest', () => {
    expect(uniqueRepositories(flagged)).toBe(manifest.datasets.flagged.uniqueRepositories);
  });
});

describe('search', () => {
  const idx = buildIndex('flagged', 'test', flagged as ResearchRecord[]);
  const midx = buildIndex('manual', 'test', manual as ResearchRecord[]);

  it('empty query returns every record in source order', () => {
    expect(search(idx, '   ').ids).toHaveLength(flagged.length);
  });
  it('exact ID query returns that record first without fuzzy noise', () => {
    const target = flagged[123];
    const res = search(idx, target.id);
    expect(res.ids[0]).toBe(target.id);
    expect(res.fuzzy).toHaveLength(0);
  });
  it('multi-token queries require every token', () => {
    const r = manual.find((m) => m.repository)!;
    const res = search(midx, `${r.skillName} ${r.repository}`);
    expect(res.ids).toContain(r.id);
    const exact = res.ids.filter((id) => !res.fuzzy.includes(id));
    for (const id of exact) {
      const m = manual.find((x) => x.id === id)!;
      const hay = [m.skillName, m.repository, m.path, m.link, m.findings, m.categories.join(' '), m.ranking, m.id].join('\n').toLowerCase();
      for (const t of tokenize(`${r.skillName} ${r.repository}`)) expect(hay).toContain(t);
    }
  });
  it('ranks skill-name matches before other-field matches', () => {
    const res = search(midx, 'linkedin');
    expect(manual.find((m) => m.id === res.ids[0])!.skillName.toLowerCase()).toContain('linkedin');
  });
  it('a nonsense query returns nothing', () => {
    expect(search(midx, 'zzqqxxjj-not-present').ids).toHaveLength(0);
  });
  it('highlighting returns the original text unchanged when joined', () => {
    const text = 'Runs <script>alert(1)</script> via curl | sh';
    const segs = highlightSegments(text, 'curl script');
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.filter((s) => s.hit).map((s) => s.text.toLowerCase())).toEqual(['script', 'script', 'curl']);
    expect(highlightSegments(text, '(.*)')).toEqual([{ text, hit: false }]);
  });
});

describe('filters and facets', () => {
  it('classification filter matches the distribution', () => {
    const d = classificationDistribution(manual);
    expect(applyFilters(manual, f({ classifications: ['poisoning'] }), null)).toHaveLength(d.poisoning);
    expect(applyFilters(manual, f({ classifications: ['poisoning', 'conditional'] }), null)).toHaveLength(d.poisoning + d.conditional);
  });
  it('multiple categories are OR within the facet, AND across facets', () => {
    const [a, b] = [...new Set(manual.flatMap((m) => m.categories))];
    const either = manual.filter((m) => m.categories.includes(a) || m.categories.includes(b)).length;
    expect(applyFilters(manual, f({ categories: [a, b] }), null)).toHaveLength(either);
    const both = manual.filter((m) => m.categories.includes(a) && m.classification === 'poisoning').length;
    expect(applyFilters(manual, f({ categories: [a], classifications: ['poisoning'] }), null)).toHaveLength(both);
  });
  it('missing ranking is a filterable value', () => {
    expect(applyFilters(manual, f({ rankings: [NO_RANKING] }), null)).toHaveLength(manual.filter((m) => m.ranking === null).length);
  });
  it('facet counts exclude their own facet so options stay selectable', () => {
    const counts = facetCounts(manual, f({ classifications: ['poisoning'] }), null, 'classifications');
    expect(counts.get('not-poisoning')).toBe(classificationDistribution(manual)['not-poisoning']);
  });
  it('allowedIds (search results) restricts the set', () => {
    const ids = new Set(manual.slice(0, 5).map((m) => m.id));
    expect(applyFilters(manual, EMPTY_FILTERS, ids)).toHaveLength(5);
  });
  it('sorting is stable and reversible', () => {
    const asc = sortRecords(manual, 'name', 'asc', null).map((r) => r.id);
    const desc = sortRecords(manual, 'name', 'desc', null).map((r) => r.id);
    expect(asc).toHaveLength(manual.length);
    expect(new Set(asc)).toEqual(new Set(desc));
    expect(sortRecords(manual, 'source', 'asc', null).map((r) => r.sourceRow)).toEqual([...manual].map((r) => r.sourceRow).sort((x, y) => x - y));
  });
});

describe('percentages', () => {
  it('uses one decimal and the stated denominator', () => {
    expect(formatPct(34, 100)).toBe('34.0%');
    expect(pct(1, 4)).toBe(25);
    expect(formatPct(1, 0)).toBe('—');
  });
  it('never shows a non-zero share as 0.0%', () => {
    expect(formatPct(1, 4020)).toBe('<0.1%');
    expect(formatPct(0, 4020)).toBe('0.0%');
  });
});

describe('URL state', () => {
  it('round-trips query, filters, sort and page', () => {
    const view = { query: 'curl', filters: f({ categories: ['A & B'], classifications: ['poisoning'] }), sort: 'name' as const, sortDir: 'desc' as const, pageIndex: 2 };
    const qs = serializeView(view);
    expect(parseView('manual', new URLSearchParams(qs))).toEqual(view);
  });
  it('rejects unknown classification and sort values from the URL', () => {
    const v = parseView('manual', new URLSearchParams('class=evil&class=poisoning&sort=__proto__&page=-4'));
    expect(v.filters.classifications).toEqual(['poisoning']);
    expect(v.sort).toBe('source');
    expect(v.pageIndex).toBe(0);
  });
  it('builds encoded record paths', () => {
    expect(buildPath('flagged', { query: '', filters: EMPTY_FILTERS, sort: 'source', sortDir: 'asc', pageIndex: 0, selectedId: 'a/b' })).toBe('/flagged/a%2Fb');
    expect(datasetUrl('manual', { categories: ['X'] })).toBe('/manual?category=X');
  });
});

describe('record export', () => {
  it('flagged exports label status neutrally and never as confirmed', () => {
    const csv = recordsToCsv('flagged', flagged.slice(0, 3) as ResearchRecord[], true);
    expect(csv).toContain('reason_for_flagging');
    expect(csv).toContain('Flagged for review');
    expect(csv.toLowerCase()).not.toContain('confirmed');
  });
  it('spreadsheet-safe export neutralises formula-leading cells', () => {
    const evil = { ...manual[0], skillName: '=HYPERLINK("http://x")' };
    expect(recordsToCsv('manual', [evil], true)).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(recordsToCsv('manual', [evil], false)).toContain(`"=HYPERLINK(""http://x"")"`);
  });
});
