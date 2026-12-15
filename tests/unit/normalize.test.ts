import { describe, expect, it } from 'vitest';
import {
  csvCell,
  deriveClassification,
  findDuplicates,
  fnv1a64,
  isEmptyRow,
  manualRecordId,
  normalizeFlaggedRow,
  normalizeManualRow,
  parseBoolean,
  parseGitHubLink,
  splitCategories,
  splitReasons,
  spreadsheetSafe,
  stripBom,
  toCsv,
  validateUrl,
} from '../../src/data/normalize';

describe('parseBoolean', () => {
  it('recognises spreadsheet Boolean spellings', () => {
    for (const v of ['TRUE', 'true', ' True ', 'yes', '1', true]) expect(parseBoolean(v)).toBe(true);
    for (const v of ['FALSE', 'false', 'no', '0', false]) expect(parseBoolean(v)).toBe(false);
  });
  it('returns null for blanks and unrecognised values', () => {
    for (const v of ['', '   ', null, undefined, 'maybe', 'TRUE?']) expect(parseBoolean(v)).toBeNull();
  });
});

describe('deriveClassification', () => {
  it('maps exactly one true indicator to its classification', () => {
    expect(deriveClassification('TRUE', 'FALSE', 'FALSE')).toBe('poisoning');
    expect(deriveClassification('FALSE', 'TRUE', 'FALSE')).toBe('not-poisoning');
    expect(deriveClassification('FALSE', 'FALSE', 'TRUE')).toBe('conditional');
  });
  it('flags more than one true indicator as conflicting', () => {
    expect(deriveClassification('TRUE', 'TRUE', 'FALSE')).toBe('conflicting');
    expect(deriveClassification('TRUE', 'TRUE', 'TRUE')).toBe('conflicting');
  });
  it('treats no true indicator as unclassified', () => {
    expect(deriveClassification('FALSE', 'FALSE', 'FALSE')).toBe('unclassified');
    expect(deriveClassification('', '', '')).toBe('unclassified');
  });
});

describe('category and reason splitting', () => {
  it('splits comma lists, trims, drops empties and repeats, preserves wording', () => {
    expect(splitCategories(' Unsafe Command & Tool Execution, Security Control Bypass,, Security Control Bypass ')).toEqual([
      'Unsafe Command & Tool Execution',
      'Security Control Bypass',
    ]);
    expect(splitCategories('')).toEqual([]);
    expect(splitCategories(undefined)).toEqual([]);
  });
  it('splits reasons on "; " separators only', () => {
    expect(splitReasons('Downloads a binary; Runs it with sudo;')).toEqual(['Downloads a binary', 'Runs it with sudo']);
    expect(splitReasons('a;b')).toEqual(['a;b']);
  });
});

describe('validateUrl', () => {
  it('accepts http(s) URLs on a real host', () => {
    expect(validateUrl(' https://github.com/a/b ')).toBe('https://github.com/a/b');
    expect(validateUrl('http://example.org/x')).toBe('http://example.org/x');
  });
  it('rejects scriptable, credentialed and malformed URLs', () => {
    for (const v of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', 'file:///etc/passwd', 'https://user:pw@github.com/a', 'not a url', '', null])
      expect(validateUrl(v)).toBeNull();
  });
});

describe('parseGitHubLink', () => {
  it('derives repository and in-repo path from blob URLs', () => {
    expect(parseGitHubLink('https://github.com/Owner/repo/blob/main/skills/x/SKILL.md')).toEqual({ repository: 'Owner/repo', path: 'skills/x/SKILL.md' });
    expect(parseGitHubLink('https://github.com/Owner/repo')).toEqual({ repository: 'Owner/repo', path: null });
  });
  it('returns nulls for non-GitHub hosts', () => {
    expect(parseGitHubLink('https://gitlab.com/a/b')).toEqual({ repository: null, path: null });
    expect(parseGitHubLink(null)).toEqual({ repository: null, path: null });
  });
});

describe('stable identifiers', () => {
  it('fnv1a64 is deterministic and 16 hex chars', () => {
    expect(fnv1a64('abc')).toBe(fnv1a64('abc'));
    expect(fnv1a64('abc')).toMatch(/^[0-9a-f]{16}$/);
    expect(fnv1a64('abc')).not.toBe(fnv1a64('abd'));
  });
  it('manual IDs come from the normalized link, never the row number', () => {
    const a = manualRecordId('https://github.com/o/r/blob/main/SKILL.md', 'x');
    expect(a).toMatch(/^MI-[0-9A-F]{10}$/);
    expect(manualRecordId('https://www.github.com/o/r/blob/main/SKILL.md/', 'different name')).toBe(a);
    const row = { SkillName: 'x', Link: 'https://github.com/o/r/blob/main/SKILL.md' };
    expect(normalizeManualRow(row, 3).id).toBe(normalizeManualRow(row, 97).id);
  });
  it('falls back to the skill name when there is no link', () => {
    expect(manualRecordId('', 'alpha')).not.toBe(manualRecordId('', 'beta'));
  });
});

describe('row normalization', () => {
  it('preserves original text verbatim', () => {
    const findings = '  Line one\nLine "two" — with <b>markup</b> & mojibake â€” kept  ';
    const r = normalizeManualRow({ SkillName: 'n', Link: 'https://github.com/o/r', 'Poison?': 'TRUE', 'Not Poison': 'FALSE', 'Conditional Risk': 'FALSE', 'What was the Poison?': findings, Category: 'A, B', Ranking: '' }, 2);
    expect(r.findings).toBe(findings);
    expect(r.classification).toBe('poisoning');
    expect(r.categories).toEqual(['A', 'B']);
    expect(r.ranking).toBeNull();
    expect(r.repository).toBe('o/r');
  });
  it('does not link an unsafe URL but keeps the original text', () => {
    const r = normalizeManualRow({ SkillName: 'n', Link: 'javascript:alert(1)' }, 2);
    expect(r.link).toBe('javascript:alert(1)');
    expect(r.safeLink).toBeNull();
  });
  it('normalizes flagged rows with their own identifier', () => {
    const r = normalizeFlaggedRow({ skill_id: ' 42 ', skill_name: 's', repo: 'o/r', path: 'p', category: 'C', reason_why_poisoned: 'x; y', github_link: 'https://github.com/o/r' }, 5);
    expect(r.id).toBe('42');
    expect(r.reasons).toEqual(['x', 'y']);
    expect(r.reason).toBe('x; y');
  });
  it('detects empty rows and strips a BOM', () => {
    expect(isEmptyRow({ a: '', b: '  ', c: undefined })).toBe(true);
    expect(isEmptyRow({ a: 'x' })).toBe(false);
    expect(stripBom('﻿SkillName')).toBe('SkillName');
  });
});

describe('duplicates', () => {
  it('reports duplicates with their rows instead of removing them', () => {
    const items = [
      { k: 'a', row: 2 },
      { k: 'b', row: 3 },
      { k: 'a', row: 9 },
      { k: '', row: 10 },
    ];
    const d = findDuplicates(items, (i) => i.k, (i) => i.row);
    expect([...d.entries()]).toEqual([['a', [2, 9]]]);
    expect(items).toHaveLength(4);
  });
});

describe('CSV export safety', () => {
  it('neutralises formula triggers in spreadsheet-safe mode', () => {
    for (const v of ['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)', '\tx', '\rx']) expect(spreadsheetSafe(v).startsWith("'")).toBe(true);
    expect(spreadsheetSafe('plain')).toBe('plain');
  });
  it('quotes per RFC 4180', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });
  it('toCsv applies safety only when requested', () => {
    expect(toCsv(['h'], [['=1+1']], true)).toBe("h\r\n'=1+1\r\n");
    expect(toCsv(['h'], [['=1+1']], false)).toBe('h\r\n=1+1\r\n');
  });
});
