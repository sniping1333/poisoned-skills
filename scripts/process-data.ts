/**
 * Reproducible dataset pipeline.
 *
 *   npm run validate:data
 *
 * Reads the untouched original CSVs in public/datasets/original/, validates them,
 * writes normalized JSON + CSV exports to public/datasets/processed/, a manifest,
 * and a human-readable validation report at docs/validation-report.md.
 *
 * Exits non-zero only on structural failures (missing file, missing columns, broken IDs).
 * Count discrepancies against the research team's intended totals are reported, never "fixed".
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import {
  FLAGGED_COLUMNS,
  MANUAL_COLUMNS,
  findDuplicates,
  isEmptyRow,
  normalizeFlaggedRow,
  normalizeManualRow,
  stripBom,
  toCsv,
} from '../src/data/normalize';
import type { DatasetManifest, DatasetManifestEntry, DatasetWarning, FlaggedRecord, ManualClassification, ManualRecord } from '../src/types/research';

const PIPELINE_VERSION = '1.0.0';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGINAL = resolve(root, 'public/datasets/original');
const PROCESSED = resolve(root, 'public/datasets/processed');

/** Intended collection sizes supplied by the research team (for discrepancy reporting only). */
const SOURCES = {
  manual: {
    file: 'manual-investigation.csv',
    sourceFilename: 'PoisonSkills Instances- Additional 100.xlsx - First 100.csv',
    displayName: 'Manual Investigation',
    intended: 340,
  },
  flagged: {
    file: 'flagged-dataset.csv',
    sourceFilename: 'poisoned_unique_skills(in).csv',
    displayName: 'Flagged Dataset',
    intended: 4021,
  },
} as const;

let fatal = false;
const fail = (msg: string) => {
  console.error(`✗ ${msg}`);
  fatal = true;
};

function readCsv(file: string) {
  const path = resolve(ORIGINAL, file);
  const buf = readFileSync(path);
  const text = stripBom(buf.toString('utf8'));
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy' });
  const sha256 = createHash('sha256').update(buf).digest('hex');
  return { parsed, sha256, size: statSync(path).size };
}

function checkColumns(fields: string[] | undefined, expected: readonly string[], label: string, warnings: DatasetWarning[]) {
  const have = new Set((fields ?? []).map((f) => f.trim()));
  const missing = expected.filter((c) => !have.has(c));
  if (missing.length) fail(`${label}: missing required columns: ${missing.join(', ')}`);
  const extra = [...have].filter((c) => c && !expected.includes(c));
  if (extra.length) warnings.push({ code: 'EXTRA_COLUMNS', message: `Unrecognised columns ignored: ${extra.join(', ')}` });
}

function parseErrors(errors: Papa.ParseError[], warnings: DatasetWarning[]) {
  const real = errors.filter((e) => e.code !== 'UndetectableDelimiter');
  if (real.length) warnings.push({ code: 'CSV_PARSE', message: `${real.length} CSV parse issue(s): ${real.slice(0, 3).map((e) => `row ${(e.row ?? 0) + 2}: ${e.message}`).join('; ')}` });
}

function hashVersion(sha: string) {
  return sha.slice(0, 12);
}

function count<T>(items: T[], key: (t: T) => string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) for (const k of key(it)) out[k] = (out[k] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
}

// ---------------- Manual ----------------
/** Text that looks like UTF-8 decoded as Windows-1252 (e.g. "â€”"). Reported, never altered. */
const MOJIBAKE = /â€|Ã[\u0080-\u00BF]|Â[\u00A0-\u00BF]/;
function encodingWarning(records: { sourceRow: number }[]): DatasetWarning | null {
  const rows = records.filter((r) => Object.values(r).some((v) => typeof v === 'string' && MOJIBAKE.test(v))).map((r) => r.sourceRow);
  return rows.length
    ? { code: 'POSSIBLE_ENCODING_ARTIFACT', message: `${rows.length} record(s) contain character sequences that look like an encoding conversion error in the source file (for example "â€"). Text is preserved exactly as supplied.`, rows }
    : null;
}

function processManual(): { entry: DatasetManifestEntry; records: ManualRecord[] } {
  const src = SOURCES.manual;
  const warnings: DatasetWarning[] = [];
  const { parsed, sha256, size } = readCsv(src.file);
  checkColumns(parsed.meta.fields, MANUAL_COLUMNS, 'manual', warnings);
  parseErrors(parsed.errors, warnings);

  const records: ManualRecord[] = [];
  const summaryRows: number[] = [];
  parsed.data.forEach((row, i) => {
    const sourceRow = i + 1;
    if (isEmptyRow(row)) return;
    // Rows that carry only summary columns (no skill) are not instances.
    if (!(row['SkillName'] ?? '').trim() && !(row['Link'] ?? '').trim()) {
      warnings.push({ code: 'NON_RECORD_ROW', message: `Row ${sourceRow} has no skill name or link and was not counted as an instance.`, rows: [sourceRow] });
      return;
    }
    if ((row['Classification'] ?? '').trim() || (row['Total'] ?? '').trim()) summaryRows.push(sourceRow);
    records.push(normalizeManualRow(row, sourceRow));
  });

  if (summaryRows.length)
    warnings.push({
      code: 'SUMMARY_COLUMNS_IGNORED',
      message: `The "Classification" and "Total" columns hold sheet-level summary values on ${summaryRows.length} row(s). They are not used as per-record classifications; classifications are derived from the Boolean indicators.`,
      rows: summaryRows,
    });

  const dist: Record<ManualClassification, number> = { poisoning: 0, conditional: 0, 'not-poisoning': 0, conflicting: 0, unclassified: 0 };
  for (const r of records) dist[r.classification]++;
  const conflicting = records.filter((r) => r.classification === 'conflicting').map((r) => r.sourceRow);
  const unclassified = records.filter((r) => r.classification === 'unclassified').map((r) => r.sourceRow);
  if (conflicting.length) warnings.push({ code: 'CONFLICTING_CLASSIFICATION', message: `${conflicting.length} record(s) have more than one true classification indicator.`, rows: conflicting });
  if (unclassified.length) warnings.push({ code: 'UNCLASSIFIED', message: `${unclassified.length} record(s) have no true classification indicator.`, rows: unclassified });

  const dupIds = findDuplicates(records, (r) => r.id, (r) => r.sourceRow);
  if (dupIds.size) fail(`manual: ${dupIds.size} identifier collision(s): ${[...dupIds.entries()].map(([k, v]) => `${k} rows ${v.join('/')}`).join('; ')}`);
  const dupLinks = findDuplicates(records, (r) => r.link.trim(), (r) => r.sourceRow);
  for (const [link, rows] of dupLinks) warnings.push({ code: 'DUPLICATE_LINK', message: `Source link appears ${rows.length} times (rows ${rows.join(', ')}): ${link}`, rows });
  const dupNames = findDuplicates(records, (r) => r.skillName.trim().toLowerCase(), (r) => r.sourceRow);
  for (const [name, rows] of dupNames)
    warnings.push({ code: 'DUPLICATE_SKILL_NAME', message: `Skill name "${name}" appears on rows ${rows.join(', ')} with different source links. Both are kept; review whether they are distinct skills.`, rows });

  const badUrls = records.filter((r) => !r.safeLink).map((r) => r.sourceRow);
  if (badUrls.length) warnings.push({ code: 'INVALID_URL', message: `${badUrls.length} record(s) have a link that failed URL validation and will not be linked.`, rows: badUrls });
  const noRepo = records.filter((r) => r.safeLink && !r.repository).map((r) => r.sourceRow);
  if (noRepo.length) warnings.push({ code: 'NON_GITHUB_LINK', message: `${noRepo.length} record(s) link outside GitHub; repository could not be derived.`, rows: noRepo });
  const encManual = encodingWarning(records);
  if (encManual) warnings.push(encManual);
  const emptyFindings = records.filter((r) => !r.findings.trim()).map((r) => r.sourceRow);
  if (emptyFindings.length) warnings.push({ code: 'EMPTY_FINDINGS', message: `${emptyFindings.length} record(s) have no investigation findings text.`, rows: emptyFindings });
  const noRanking = records.filter((r) => r.ranking === null).length;
  if (noRanking) warnings.push({ code: 'MISSING_RANKING', message: `${noRanking} record(s) have no ranking value.` });

  if (records.length !== src.intended)
    warnings.push({ code: 'COUNT_DISCREPANCY', message: `Verified ${records.length} records; the research team's intended collection size is ${src.intended}. The interface displays the verified count.` });

  const header = ['id', 'skill_name', 'source_link', 'repository_derived', 'path_derived', 'classification_derived', 'poison_indicator', 'not_poison_indicator', 'conditional_risk_indicator', 'investigation_findings', 'categories', 'ranking', 'source_row'];
  const rows = records.map((r) => [r.id, r.skillName, r.link, r.repository ?? '', r.path ?? '', r.classification, r.indicators.poison, r.indicators.notPoison, r.indicators.conditionalRisk, r.findings, r.categories.join(' | '), r.ranking ?? '', String(r.sourceRow)]);
  writeFileSync(resolve(PROCESSED, 'manual-investigation.normalized.csv'), toCsv(header, rows, true));

  const version = hashVersion(sha256);
  return {
    records,
    entry: {
      id: 'manual',
      displayName: src.displayName,
      version,
      sourceFilename: src.sourceFilename,
      originalFile: `/datasets/original/${src.file}`,
      normalizedJson: `/datasets/processed/manual.${version}.json`,
      normalizedCsv: '/datasets/processed/manual-investigation.normalized.csv',
      intendedCount: src.intended,
      verifiedCount: records.length,
      uniqueRepositories: new Set(records.map((r) => r.repository).filter(Boolean)).size,
      uniqueSkillNames: new Set(records.map((r) => r.skillName.trim())).size,
      fields: [...MANUAL_COLUMNS],
      categoryValues: Object.keys(count(records, (r) => r.categories)),
      categoryOccurrences: count(records, (r) => r.categories),
      classificationDistribution: dist,
      rankingValues: Object.keys(count(records, (r) => (r.ranking ? [r.ranking] : []))).sort(),
      fileSizeBytes: size,
      sha256,
      warnings,
    },
  };
}

// ---------------- Flagged ----------------
function processFlagged(): { entry: DatasetManifestEntry; records: FlaggedRecord[] } {
  const src = SOURCES.flagged;
  const warnings: DatasetWarning[] = [];
  const { parsed, sha256, size } = readCsv(src.file);
  checkColumns(parsed.meta.fields, FLAGGED_COLUMNS, 'flagged', warnings);
  parseErrors(parsed.errors, warnings);

  const records: FlaggedRecord[] = [];
  parsed.data.forEach((row, i) => {
    if (isEmptyRow(row)) return;
    records.push(normalizeFlaggedRow(row, i + 1));
  });

  const missingIds = records.filter((r) => !r.id).map((r) => r.sourceRow);
  if (missingIds.length) fail(`flagged: ${missingIds.length} record(s) have no skill_id (rows ${missingIds.slice(0, 10).join(', ')})`);
  const dupIds = findDuplicates(records, (r) => r.id, (r) => r.sourceRow);
  if (dupIds.size) fail(`flagged: ${dupIds.size} duplicate skill_id value(s)`);
  const dupLinks = findDuplicates(records, (r) => r.link.trim(), (r) => r.sourceRow);
  if (dupLinks.size) warnings.push({ code: 'DUPLICATE_LINK', message: `${dupLinks.size} source link(s) appear more than once. Records are kept for research-team review.`, rows: [...dupLinks.values()].flat().slice(0, 50) });
  const dupPaths = findDuplicates(records, (r) => `${r.repository}::${r.path}`, (r) => r.sourceRow);
  if (dupPaths.size) warnings.push({ code: 'DUPLICATE_REPO_PATH', message: `${dupPaths.size} repository + path combination(s) appear more than once.`, rows: [...dupPaths.values()].flat().slice(0, 50) });
  const badUrls = records.filter((r) => !r.safeLink).map((r) => r.sourceRow);
  if (badUrls.length) warnings.push({ code: 'INVALID_URL', message: `${badUrls.length} record(s) have a link that failed URL validation.`, rows: badUrls.slice(0, 50) });
  const encFlagged = encodingWarning(records);
  if (encFlagged) warnings.push(encFlagged);
  const emptyReason = records.filter((r) => !r.reason.trim()).map((r) => r.sourceRow);
  if (emptyReason.length) warnings.push({ code: 'EMPTY_REASON', message: `${emptyReason.length} record(s) have no reason for flagging.`, rows: emptyReason.slice(0, 50) });
  const emptyCat = records.filter((r) => !r.category.trim()).map((r) => r.sourceRow);
  if (emptyCat.length) warnings.push({ code: 'EMPTY_CATEGORY', message: `${emptyCat.length} record(s) have no flagged category.`, rows: emptyCat.slice(0, 50) });

  if (records.length !== src.intended)
    warnings.push({ code: 'COUNT_DISCREPANCY', message: `Verified ${records.length} records; the research team's intended collection size is ${src.intended} (difference ${src.intended - records.length}). No records were generated to close the gap. The interface displays the verified count.` });

  const header = ['skill_id', 'skill_name', 'repository', 'skill_path', 'flagged_category', 'reason_for_flagging', 'source_link', 'research_status'];
  const rows = records.map((r) => [r.id, r.skillName, r.repository, r.path, r.category, r.reason, r.link, 'Flagged for review']);
  writeFileSync(resolve(PROCESSED, 'flagged-dataset.normalized.csv'), toCsv(header, rows, true));

  const version = hashVersion(sha256);
  return {
    records,
    entry: {
      id: 'flagged',
      displayName: src.displayName,
      version,
      sourceFilename: src.sourceFilename,
      originalFile: `/datasets/original/${src.file}`,
      normalizedJson: `/datasets/processed/flagged.${version}.json`,
      normalizedCsv: '/datasets/processed/flagged-dataset.normalized.csv',
      intendedCount: src.intended,
      verifiedCount: records.length,
      uniqueRepositories: new Set(records.map((r) => r.repository.trim()).filter(Boolean)).size,
      uniqueSkillNames: new Set(records.map((r) => r.skillName.trim())).size,
      fields: [...FLAGGED_COLUMNS],
      categoryValues: Object.keys(count(records, (r) => (r.category ? [r.category] : []))),
      categoryOccurrences: count(records, (r) => (r.category ? [r.category] : [])),
      reasonValues: Object.keys(count(records, (r) => r.reasons)),
      fileSizeBytes: size,
      sha256,
      warnings,
    },
  };
}

// ---------------- Run ----------------
mkdirSync(PROCESSED, { recursive: true });
const manual = processManual();
const flagged = processFlagged();

// Remove stale versioned JSON files so old versions are not served.
for (const f of readdirSync(PROCESSED))
  if (/^(manual|flagged)\.[0-9a-f]{12}\.json$/.test(f) && f !== `manual.${manual.entry.version}.json` && f !== `flagged.${flagged.entry.version}.json`) unlinkSync(resolve(PROCESSED, f));

writeFileSync(resolve(root, 'public', manual.entry.normalizedJson.slice(1)), JSON.stringify({ id: 'manual', version: manual.entry.version, records: manual.records }));
writeFileSync(resolve(root, 'public', flagged.entry.normalizedJson.slice(1)), JSON.stringify({ id: 'flagged', version: flagged.entry.version, records: flagged.records }));

const manifest: DatasetManifest = {
  generatedAt: new Date().toISOString(),
  pipelineVersion: PIPELINE_VERSION,
  datasets: { manual: manual.entry, flagged: flagged.entry },
};
writeFileSync(resolve(PROCESSED, 'manifest.json'), JSON.stringify(manifest, null, 2));

// Human-readable report
const lines: string[] = ['# Dataset validation report', '', `Generated ${manifest.generatedAt} by pipeline v${PIPELINE_VERSION}.`, ''];
for (const e of [manual.entry, flagged.entry]) {
  lines.push(`## ${e.displayName}`, '', `- Source file: \`${e.sourceFilename}\``, `- SHA-256: \`${e.sha256}\``, `- Verified records: **${e.verifiedCount}** (intended: ${e.intendedCount})`, `- Unique repositories: ${e.uniqueRepositories}`, `- Unique skill names: ${e.uniqueSkillNames}`);
  if (e.classificationDistribution) lines.push(`- Classification (derived from Boolean indicators): ${Object.entries(e.classificationDistribution).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  lines.push(`- Category occurrences: ${Object.entries(e.categoryOccurrences).map(([k, v]) => `${k} ${v}`).join('; ')}`, '', '### Warnings', '');
  if (!e.warnings.length) lines.push('None.');
  for (const w of e.warnings) lines.push(`- \`${w.code}\` ${w.message}`);
  lines.push('');
}
mkdirSync(resolve(root, 'docs'), { recursive: true });
writeFileSync(resolve(root, 'docs/validation-report.md'), lines.join('\n'));

console.log(`manual: ${manual.entry.verifiedCount} records`, manual.entry.classificationDistribution);
console.log(`flagged: ${flagged.entry.verifiedCount} records, ${flagged.entry.uniqueRepositories} repositories`);
for (const e of [manual.entry, flagged.entry]) for (const w of e.warnings) console.log(`  ⚠ [${e.id}] ${w.code}: ${w.message}`);
if (fatal) process.exit(1);
