/** Client-side CSV exports of research records. Original datasets are never modified. */
import type { DatasetKey, ResearchRecord } from '../types/research';
import { CLASSIFICATION_META, isManual } from '../data/config';
import { toCsv } from '../data/normalize';

export function recordsToCsv(dataset: DatasetKey, records: ResearchRecord[], safe: boolean): string {
  if (dataset === 'manual') {
    const header = ['id', 'skill_name', 'source_link', 'repository_derived', 'path_derived', 'classification_derived', 'poison_indicator', 'not_poison_indicator', 'conditional_risk_indicator', 'investigation_findings', 'categories', 'ranking'];
    const rows = records.filter(isManual).map((r) => [r.id, r.skillName, r.link, r.repository ?? '', r.path ?? '', CLASSIFICATION_META[r.classification].label, r.indicators.poison, r.indicators.notPoison, r.indicators.conditionalRisk, r.findings, r.categories.join(' | '), r.ranking ?? '']);
    return toCsv(header, rows, safe);
  }
  const header = ['skill_id', 'skill_name', 'repository', 'skill_path', 'flagged_category', 'reason_for_flagging', 'source_link', 'research_status'];
  const rows = records.filter((r) => !isManual(r)).map((r) => {
    const f = r as Extract<ResearchRecord, { reason: string }>;
    return [f.id, f.skillName, f.repository, f.path, f.category, f.reason, f.link, 'Flagged for review'];
  });
  return toCsv(header, rows, safe);
}

/** Trigger a real browser download of generated text. Returns false if the browser refused. */
export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): boolean {
  try {
    const blob = new Blob(['﻿', text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch {
    return false;
  }
}

export function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}
