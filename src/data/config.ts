/**
 * Dataset-specific configuration. Workspaces, filters, stats and the investigation
 * panel read wording and behaviour from here instead of duplicating components.
 */
import type { ClassificationKey, DatasetKey, FlaggedRecord, ManualRecord, ResearchRecord } from '../types/research';

export const CLASSIFICATION_META: Record<ClassificationKey, { label: string; color: string; order: number }> = {
  poisoning: { label: 'Poisoning', color: 'var(--c-poison)', order: 0 },
  conditional: { label: 'Conditional risk', color: 'var(--c-conditional)', order: 1 },
  'not-poisoning': { label: 'Not poisoning', color: 'var(--c-notpoison)', order: 2 },
  conflicting: { label: 'Conflicting classification', color: 'var(--c-missing)', order: 3 },
  unclassified: { label: 'Unclassified', color: 'var(--c-missing)', order: 4 },
  flagged: { label: 'Flagged for review', color: 'var(--c-flagged)', order: 5 },
};

export const MISSING = 'Not available in the source dataset.';

export interface DatasetCopy {
  key: DatasetKey;
  title: string;
  route: string;
  eyebrow: string;
  headline: string;
  tagline: string;
  supporting: string;
  panelLabel: string;
  panelDescription: string;
  panelMeta: string;
  panelAction: string;
  recordLabel: string;
  notice?: string;
}

export const DATASET_COPY: Record<DatasetKey, DatasetCopy> = {
  manual: {
    key: 'manual',
    title: 'Manual Investigation',
    route: '/manual',
    eyebrow: 'Manually reviewed by the research team',
    headline: 'Manual Investigation',
    tagline: 'Examined one skill at a time.',
    supporting: 'A closer look at the security implications of individual agent skills.',
    panelLabel: 'Manually reviewed',
    panelDescription: 'Explore individual skills manually investigated and classified by the research team.',
    panelMeta: 'Research classifications · Security categories · Investigation findings',
    panelAction: 'Explore investigation',
    recordLabel: 'Investigation details',
  },
  flagged: {
    key: 'flagged',
    title: 'Flagged Dataset',
    route: '/flagged',
    eyebrow: 'Identified for further review',
    headline: 'Flagged Dataset',
    tagline: 'A broader collection for further investigation.',
    supporting: 'A broader collection for further investigation.',
    panelLabel: 'Identified for further review',
    panelDescription: 'Explore the broader collection of skills identified as potentially containing poisoning behavior.',
    panelMeta: 'Repository information · Flagged categories · Supporting reasons',
    panelAction: 'Explore dataset',
    recordLabel: 'Research instance',
    notice: 'These instances have been identified for further review and do not represent confirmed poisoning classifications.',
  },
};

export function isManual(r: ResearchRecord): r is ManualRecord {
  return 'classification' in r;
}
export function isFlagged(r: ResearchRecord): r is FlaggedRecord {
  return 'reason' in r;
}

export function recordClassification(r: ResearchRecord): ClassificationKey {
  return isManual(r) ? r.classification : 'flagged';
}
export function recordCategories(r: ResearchRecord): string[] {
  return isManual(r) ? r.categories : r.category ? [r.category] : [];
}

export type SortKey = 'relevance' | 'name' | 'repository' | 'classification' | 'category' | 'ranking' | 'id' | 'source';
export const SORT_OPTIONS: Record<DatasetKey, { key: SortKey; label: string }[]> = {
  manual: [
    { key: 'source', label: 'Source order' },
    { key: 'relevance', label: 'Relevance' },
    { key: 'name', label: 'Skill name' },
    { key: 'repository', label: 'Repository' },
    { key: 'classification', label: 'Classification' },
    { key: 'category', label: 'Security category' },
    { key: 'ranking', label: 'Research ranking' },
  ],
  flagged: [
    { key: 'source', label: 'Source order' },
    { key: 'relevance', label: 'Relevance' },
    { key: 'name', label: 'Skill name' },
    { key: 'repository', label: 'Repository' },
    { key: 'category', label: 'Flagged category' },
    { key: 'id', label: 'Skill identifier' },
  ],
};

export const PAGE_SIZES = [25, 50, 100] as const;
