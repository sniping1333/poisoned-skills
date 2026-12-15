/**
 * Pure, isomorphic dataset normalization functions.
 * Used by the build-time pipeline (scripts/process-data.ts) and unit tests.
 * Nothing here rewrites research text: original values are preserved verbatim.
 */
import type { FlaggedRecord, ManualClassification, ManualRecord } from '../types/research';

export const MANUAL_COLUMNS = [
  'SkillName',
  'Link',
  'Poison?',
  'Not Poison',
  'Conditional Risk',
  'What was the Poison?',
  'Category',
  'Ranking',
  'Classification',
  'Total',
] as const;

/** Columns that hold sheet-level summary values, never per-record classifications. */
export const MANUAL_SUMMARY_COLUMNS = ['Classification', 'Total'] as const;

export const FLAGGED_COLUMNS = [
  'skill_id',
  'skill_name',
  'repo',
  'path',
  'category',
  'reason_why_poisoned',
  'github_link',
] as const;

/** Normalize a spreadsheet Boolean cell. Returns null when the value is not a recognised Boolean. */
export function parseBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined) return null;
  const v = String(value).trim().toLowerCase();
  if (v === '') return null;
  if (['true', 'yes', 'y', '1', 'x', '✓'].includes(v)) return true;
  if (['false', 'no', 'n', '0'].includes(v)) return false;
  return null;
}

/**
 * Derive a manual classification from the three Boolean indicator columns.
 * Exactly one true → that classification. More than one true → conflicting. None → unclassified.
 */
export function deriveClassification(poison: unknown, notPoison: unknown, conditional: unknown): ManualClassification {
  const flags: [boolean, ManualClassification][] = [
    [parseBoolean(poison) === true, 'poisoning'],
    [parseBoolean(notPoison) === true, 'not-poisoning'],
    [parseBoolean(conditional) === true, 'conditional'],
  ];
  const on = flags.filter(([f]) => f);
  if (on.length === 1) return on[0][1];
  if (on.length > 1) return 'conflicting';
  return 'unclassified';
}

/** Split a comma-separated category cell. Exact terminology is preserved; empty pieces dropped. */
export function splitCategories(value: string | undefined | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of value.split(',')) {
    const t = part.trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

/** Split a flagged reason cell on its "; " separators (for filtering only). */
export function splitReasons(value: string | undefined | null): string[] {
  if (!value) return [];
  return value
    .split(/;\s+/)
    .map((s) => s.trim())
    .map((s) => s.replace(/;$/, ''))
    .filter(Boolean);
}

/** Only https (and http) URLs on a real host are considered safe to link. */
export function validateUrl(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!u.hostname || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Derive owner/repo and in-repo path from a GitHub blob URL. Returns nulls if the URL is not GitHub. */
export function parseGitHubLink(url: string | null): { repository: string | null; path: string | null } {
  if (!url) return { repository: null, path: null };
  try {
    const u = new URL(url);
    if (u.hostname !== 'github.com' && u.hostname !== 'www.github.com') return { repository: null, path: null };
    const parts = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.length < 2) return { repository: null, path: null };
    const repository = `${parts[0]}/${parts[1]}`;
    let path: string | null = null;
    if ((parts[2] === 'blob' || parts[2] === 'tree') && parts.length > 4) path = parts.slice(4).join('/');
    return { repository, path };
  } catch {
    return { repository: null, path: null };
  }
}

/** FNV-1a 64-bit hash, hex. Deterministic and isomorphic (browser + Node). */
export function fnv1a64(input: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const bytes = new TextEncoder().encode(input);
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

/**
 * Stable manual identifier: derived from the normalized source link (lower-cased host,
 * trimmed, no trailing slash). The visible row number is never used.
 * Falls back to the skill name when no link exists.
 */
export function manualRecordId(link: string, skillName: string): string {
  const basis = link.trim() ? link.trim().replace(/\/+$/, '').replace(/^https?:\/\/(www\.)?github\.com/i, 'github.com') : `name:${skillName.trim()}`;
  return `MI-${fnv1a64(basis).slice(0, 10).toUpperCase()}`;
}

/** Remove a UTF-8 BOM if present. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

type Row = Record<string, string | undefined>;

export function isEmptyRow(row: Row): boolean {
  return Object.values(row).every((v) => v === undefined || String(v).trim() === '');
}

export function normalizeManualRow(row: Row, sourceRow: number): ManualRecord {
  const link = row['Link'] ?? '';
  const skillName = row['SkillName'] ?? '';
  const safeLink = validateUrl(link);
  const { repository, path } = parseGitHubLink(safeLink);
  const categoryRaw = row['Category'] ?? '';
  const rankingRaw = row['Ranking'] ?? '';
  return {
    id: manualRecordId(link, skillName),
    skillName,
    link,
    safeLink,
    repository,
    path,
    classification: deriveClassification(row['Poison?'], row['Not Poison'], row['Conditional Risk']),
    indicators: {
      poison: row['Poison?'] ?? '',
      notPoison: row['Not Poison'] ?? '',
      conditionalRisk: row['Conditional Risk'] ?? '',
    },
    findings: row['What was the Poison?'] ?? '',
    categoryRaw,
    categories: splitCategories(categoryRaw),
    ranking: rankingRaw.trim() === '' ? null : rankingRaw,
    sourceRow,
  };
}

export function normalizeFlaggedRow(row: Row, sourceRow: number): FlaggedRecord {
  const link = row['github_link'] ?? '';
  const reason = row['reason_why_poisoned'] ?? '';
  return {
    id: (row['skill_id'] ?? '').trim(),
    skillName: row['skill_name'] ?? '',
    repository: row['repo'] ?? '',
    path: row['path'] ?? '',
    category: row['category'] ?? '',
    reason,
    reasons: splitReasons(reason),
    link,
    safeLink: validateUrl(link),
    sourceRow,
  };
}

/** Find values that occur more than once. Returns value → list of 1-based rows. */
export function findDuplicates<T>(items: T[], key: (t: T) => string, rowOf: (t: T) => number): Map<string, number[]> {
  const map = new Map<string, number[]>();
  for (const it of items) {
    const k = key(it);
    if (!k) continue;
    const list = map.get(k);
    if (list) list.push(rowOf(it));
    else map.set(k, [rowOf(it)]);
  }
  for (const [k, v] of map) if (v.length < 2) map.delete(k);
  return map;
}

/**
 * Spreadsheet-safe cell: values starting with a formula trigger are prefixed with an apostrophe
 * so spreadsheet applications treat them as text. Used only for "spreadsheet-safe" exports.
 */
export function spreadsheetSafe(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

/** RFC 4180 CSV cell quoting. */
export function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(header: string[], rows: string[][], safe: boolean): string {
  const fmt = (v: string) => csvCell(safe ? spreadsheetSafe(v) : v);
  return [header.map(fmt).join(','), ...rows.map((r) => r.map(fmt).join(','))].join('\r\n') + '\r\n';
}
