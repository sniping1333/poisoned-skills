/**
 * Search engine (pure). Indexed once per dataset version.
 * Phase 1: exact, case-insensitive token matching across all searchable fields (all tokens must match).
 * Phase 2: fuzzy matching (Fuse.js) on names, repositories and categories — only appended after exact
 * matches, and never for identifier-shaped queries, so fuzzy results cannot obscure exact ID lookups.
 */
import Fuse from 'fuse.js';
import type { DatasetKey, ResearchRecord } from '../types/research';
import { CLASSIFICATION_META, isManual } from './config';

interface Doc {
  id: string;
  hay: string;
  name: string;
  repo: string;
  cats: string;
  idLower: string;
}

export interface SearchIndex {
  dataset: DatasetKey;
  version: string;
  docs: Doc[];
  fuse: Fuse<Doc>;
}

export interface SearchResult {
  query: string;
  /** Ordered matching record ids (exact first, then fuzzy). */
  ids: string[];
  /** ids that matched only through fuzzy matching. */
  fuzzy: string[];
}

function toDoc(r: ResearchRecord): Doc {
  if (isManual(r)) {
    const fields = [r.skillName, r.repository ?? '', r.path ?? '', r.link, r.findings, r.categories.join(' '), CLASSIFICATION_META[r.classification].label, r.ranking ?? '', r.id];
    return { id: r.id, hay: fields.join('\n').toLowerCase(), name: r.skillName, repo: r.repository ?? '', cats: r.categories.join(', '), idLower: r.id.toLowerCase() };
  }
  const fields = [r.skillName, r.repository, r.path, r.link, r.reason, r.category, 'Flagged for review', r.id];
  return { id: r.id, hay: fields.join('\n').toLowerCase(), name: r.skillName, repo: r.repository, cats: r.category, idLower: r.id.toLowerCase() };
}

export function buildIndex(dataset: DatasetKey, version: string, records: ResearchRecord[]): SearchIndex {
  const docs = records.map(toDoc);
  const fuse = new Fuse(docs, {
    keys: [
      { name: 'name', weight: 0.6 },
      { name: 'repo', weight: 0.25 },
      { name: 'cats', weight: 0.15 },
    ],
    threshold: 0.32,
    ignoreLocation: true,
    minMatchCharLength: 3,
  });
  return { dataset, version, docs, fuse };
}

export function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

const ID_SHAPED = /^(mi-[0-9a-f]{0,10}|\d{1,9})$/i;

export function search(index: SearchIndex, query: string): SearchResult {
  const q = query.trim();
  if (!q) return { query, ids: index.docs.map((d) => d.id), fuzzy: [] };
  const tokens = tokenize(q);
  const qLower = q.toLowerCase();

  const exactId: string[] = [];
  const exact: string[] = [];
  for (const d of index.docs) {
    if (d.idLower === qLower) {
      exactId.push(d.id);
      continue;
    }
    let ok = true;
    for (const t of tokens) {
      if (!d.hay.includes(t)) {
        ok = false;
        break;
      }
    }
    if (ok) exact.push(d.id);
  }
  // Rank exact matches: skill name first, then repository / identifier / path, then other text.
  const byId = new Map(index.docs.map((d) => [d.id, d] as const));
  const rank = (id: string) => {
    const d = byId.get(id)!;
    const name = d.name.toLowerCase();
    if (tokens.every((t) => name.includes(t))) return 0;
    if (tokens.every((t) => d.repo.toLowerCase().includes(t) || d.idLower.includes(t))) return 1;
    if (tokens.every((t) => d.cats.toLowerCase().includes(t))) return 2;
    return 3;
  };
  const ranked = exact.map((id, i) => ({ id, i, r: rank(id) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.id);
  const ids = [...exactId, ...ranked];
  const fuzzy: string[] = [];
  if (!ID_SHAPED.test(q) && q.length >= 4 && ids.length < 8) {
    const seen = new Set(ids);
    for (const res of index.fuse.search(q, { limit: 40 })) {
      if (!seen.has(res.item.id)) {
        seen.add(res.item.id);
        fuzzy.push(res.item.id);
      }
    }
  }
  return { query, ids: [...ids, ...fuzzy], fuzzy };
}

/** Split text into highlighted / plain segments for the query tokens. Text is returned verbatim. */
export function highlightSegments(text: string, query: string): { text: string; hit: boolean }[] {
  const tokens = tokenize(query).filter((t) => t.length >= 2);
  if (!tokens.length || !text) return [{ text, hit: false }];
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const out: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: text.slice(last, i), hit: false });
    out.push({ text: m[0], hit: true });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
