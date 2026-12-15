/**
 * Shared research data types.
 * These describe the normalized JSON produced by scripts/process-data.ts.
 * Original source values are always preserved verbatim.
 */

export type DatasetKey = 'manual' | 'flagged';

/** Classification derived from the manual Boolean indicator columns. */
export type ManualClassification =
  | 'poisoning'
  | 'conditional'
  | 'not-poisoning'
  | 'conflicting'
  | 'unclassified';

/** Neutral research status used for every flagged record. */
export type FlaggedStatus = 'flagged';

export type ClassificationKey = ManualClassification | FlaggedStatus;

export interface ManualRecord {
  /** Stable deterministic identifier: "MI-" + FNV-1a 64 hash of the normalized source link. */
  id: string;
  skillName: string;
  /** Original "Link" value. */
  link: string;
  /** Validated https URL or null if the original link failed validation. */
  safeLink: string | null;
  /** owner/repo, derived from the GitHub link (documented derivation). */
  repository: string | null;
  /** File path inside the repository, derived from the GitHub link. */
  path: string | null;
  classification: ManualClassification;
  /** Original Boolean indicator cell values, verbatim. */
  indicators: { poison: string; notPoison: string; conditionalRisk: string };
  /** Original "What was the Poison?" text, verbatim. */
  findings: string;
  /** Original "Category" text, verbatim. */
  categoryRaw: string;
  /** Categories split on commas, trimmed, exact source terminology. */
  categories: string[];
  /** Original "Ranking" value, verbatim, or null when empty. */
  ranking: string | null;
  /** 1-based data row number in the source file (reference only, not an identifier). */
  sourceRow: number;
}

export interface FlaggedRecord {
  /** Original skill_id. */
  id: string;
  skillName: string;
  repository: string;
  path: string;
  category: string;
  /** Original reason_why_poisoned text, verbatim. Presented as "Reason for flagging". */
  reason: string;
  /** Reason split on "; " separators, for filtering only. */
  reasons: string[];
  link: string;
  safeLink: string | null;
  sourceRow: number;
}

export type ResearchRecord = ManualRecord | FlaggedRecord;

export interface DatasetWarning {
  code: string;
  message: string;
  rows?: number[];
}

export interface DatasetManifestEntry {
  id: DatasetKey;
  displayName: string;
  version: string;
  sourceFilename: string;
  originalFile: string;
  normalizedJson: string;
  normalizedCsv: string;
  intendedCount: number;
  verifiedCount: number;
  uniqueRepositories: number;
  uniqueSkillNames: number;
  fields: string[];
  categoryValues: string[];
  categoryOccurrences: Record<string, number>;
  classificationDistribution?: Record<ManualClassification, number>;
  rankingValues?: string[];
  reasonValues?: string[];
  fileSizeBytes: number;
  sha256: string;
  warnings: DatasetWarning[];
}

export interface DatasetManifest {
  generatedAt: string;
  pipelineVersion: string;
  datasets: Record<DatasetKey, DatasetManifestEntry>;
}

export interface ProcessedDataset<T> {
  id: DatasetKey;
  version: string;
  records: T[];
}
