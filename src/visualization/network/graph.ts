/**
 * Research network builders (pure).
 * Every node is a real entity in the loaded dataset and every link is a real, counted
 * relationship between them. Nothing decorative is represented as data.
 */
import type { ClassificationKey, DatasetKey, ResearchRecord } from '../../types/research';
import { CLASSIFICATION_META, isManual, recordCategories, recordClassification } from '../../data/config';
import type { FilterState } from '../../data/filters';

export type NetworkMode = 'category' | 'repository' | 'skill';
export type NodeKind = 'category' | 'classification' | 'reason' | 'repository' | 'skill';
export type LinkKind = 'category-classification' | 'co-occurrence' | 'category-reason' | 'repository-category' | 'repository-classification' | 'skill-category' | 'skill-classification';

export interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
  /** Number of records represented by this node (within the current graph's record set). */
  records: number;
  /** For skill nodes: the record id. */
  recordId?: string;
  classification?: ClassificationKey;
}

export interface GraphLink {
  source: string;
  target: string;
  kind: LinkKind;
  /** Number of records sharing this relationship. */
  count: number;
}

export interface Graph {
  nodes: GraphNode[];
  links: GraphLink[];
  /** Records the graph was built from (after the category restriction). */
  recordCount: number;
  /** Explanation of any aggregation/truncation applied. */
  notes: string[];
}

export interface BuildOptions {
  dataset: DatasetKey;
  mode: NetworkMode;
  /** Restrict to records that carry any of these categories (empty = all). */
  categories?: string[];
  /** For skill mode: focus entity (a category or repository node id). */
  focus?: string | null;
  repoLimit?: number;
  skillLimit?: number;
}

export const nodeId = {
  category: (c: string) => `cat:${c}`,
  classification: (c: ClassificationKey) => `cls:${c}`,
  reason: (r: string) => `rsn:${r}`,
  repository: (r: string) => `repo:${r}`,
  skill: (id: string) => `skill:${id}`,
};

export const KIND_LABEL: Record<NodeKind, string> = {
  category: 'Security category',
  classification: 'Classification',
  reason: 'Reason for flagging',
  repository: 'Repository',
  skill: 'Skill',
};

export const LINK_LABEL: Record<LinkKind, string> = {
  'category-classification': 'records in category with classification',
  'co-occurrence': 'records carrying both categories',
  'category-reason': 'records with category and reason',
  'repository-category': 'records from repository in category',
  'repository-classification': 'records from repository with classification',
  'skill-category': 'skill carries category',
  'skill-classification': 'skill classification',
};

class Builder {
  nodes = new Map<string, GraphNode>();
  links = new Map<string, GraphLink>();
  node(id: string, label: string, kind: NodeKind, extra: Partial<GraphNode> = {}) {
    let n = this.nodes.get(id);
    if (!n) this.nodes.set(id, (n = { id, label, kind, records: 0, ...extra }));
    return n;
  }
  link(a: string, b: string, kind: LinkKind, symmetric = false) {
    const [s, t] = symmetric && a > b ? [b, a] : [a, b];
    const key = `${s}→${t}`;
    const l = this.links.get(key);
    if (l) l.count++;
    else this.links.set(key, { source: s, target: t, kind, count: 1 });
  }
  graph(recordCount: number, notes: string[]): Graph {
    return { nodes: [...this.nodes.values()], links: [...this.links.values()], recordCount, notes };
  }
}

export function restrictRecords<T extends ResearchRecord>(records: T[], categories: string[] | undefined): T[] {
  if (!categories?.length) return records;
  return records.filter((r) => recordCategories(r).some((c) => categories.includes(c)));
}

function topRepositories(records: ResearchRecord[], limit: number): string[] {
  const m = new Map<string, number>();
  for (const r of records) if (r.repository) m.set(r.repository, (m.get(r.repository) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([k]) => k);
}

export function buildGraph(all: ResearchRecord[], opts: BuildOptions): Graph {
  const records = restrictRecords(all, opts.categories);
  const b = new Builder();
  const notes: string[] = [];
  const manual = opts.dataset === 'manual';

  if (opts.mode === 'category') {
    for (const r of records) {
      const cats = recordCategories(r);
      for (const c of cats) b.node(nodeId.category(c), c, 'category').records++;
      if (manual && isManual(r)) {
        const cls = r.classification;
        b.node(nodeId.classification(cls), CLASSIFICATION_META[cls].label, 'classification', { classification: cls }).records++;
        for (const c of cats) b.link(nodeId.category(c), nodeId.classification(cls), 'category-classification');
        for (let i = 0; i < cats.length; i++) for (let j = i + 1; j < cats.length; j++) b.link(nodeId.category(cats[i]), nodeId.category(cats[j]), 'co-occurrence', true);
      } else if (!isManual(r)) {
        for (const x of r.reasons) {
          b.node(nodeId.reason(x), x, 'reason').records++;
          for (const c of cats) b.link(nodeId.category(c), nodeId.reason(x), 'category-reason');
        }
      }
    }
    if (manual) {
      const uncategorised = records.filter((r) => recordCategories(r).length === 0).length;
      if (uncategorised) notes.push(`${uncategorised.toLocaleString('en-US')} records carry no security category; they appear only through their classification.`);
    }
  } else if (opts.mode === 'repository') {
    const limit = opts.repoLimit ?? 40;
    const top = topRepositories(records, limit);
    const set = new Set(top);
    const totalRepos = new Set(records.map((r) => r.repository).filter(Boolean)).size;
    if (totalRepos > top.length) notes.push(`Showing the ${top.length} repositories with the most records, out of ${totalRepos.toLocaleString('en-US')} repositories.`);
    for (const r of records) {
      if (!r.repository || !set.has(r.repository)) continue;
      const rid = nodeId.repository(r.repository);
      b.node(rid, r.repository, 'repository').records++;
      for (const c of recordCategories(r)) {
        b.node(nodeId.category(c), c, 'category').records++;
        b.link(rid, nodeId.category(c), 'repository-category');
      }
      if (manual && isManual(r)) {
        const cls = r.classification;
        b.node(nodeId.classification(cls), CLASSIFICATION_META[cls].label, 'classification', { classification: cls }).records++;
        b.link(rid, nodeId.classification(cls), 'repository-classification');
      }
    }
  } else {
    const focus = opts.focus ?? null;
    let subset: ResearchRecord[] = [];
    if (focus?.startsWith('cat:')) {
      const c = focus.slice(4);
      subset = records.filter((r) => recordCategories(r).includes(c));
    } else if (focus?.startsWith('repo:')) {
      const repo = focus.slice(5);
      subset = records.filter((r) => r.repository === repo);
    }
    const limit = opts.skillLimit ?? 150;
    if (subset.length > limit) notes.push(`Showing the first ${limit} of ${subset.length.toLocaleString('en-US')} skills in source order.`);
    for (const r of subset.slice(0, limit)) {
      const sid = nodeId.skill(r.id);
      b.node(sid, r.skillName || r.id, 'skill', { recordId: r.id, classification: recordClassification(r) }).records = 1;
      for (const c of recordCategories(r)) {
        b.node(nodeId.category(c), c, 'category').records++;
        b.link(sid, nodeId.category(c), 'skill-category');
      }
      if (manual && isManual(r)) {
        const cls = r.classification;
        b.node(nodeId.classification(cls), CLASSIFICATION_META[cls].label, 'classification', { classification: cls }).records++;
        b.link(sid, nodeId.classification(cls), 'skill-classification');
      }
    }
    return b.graph(Math.min(subset.length, limit), notes);
  }
  return b.graph(records.length, notes);
}

/** Filters that reproduce a node's records in the dataset workspace. */
export function filtersForNode(node: GraphNode, restrictCategories: string[] = []): Partial<FilterState> | null {
  const base: Partial<FilterState> = restrictCategories.length ? { categories: [...restrictCategories] } : {};
  switch (node.kind) {
    case 'category':
      return { ...base, categories: [node.label] };
    case 'classification':
      return node.classification ? { ...base, classifications: [node.classification] } : null;
    case 'reason':
      return { ...base, reasons: [node.label] };
    case 'repository':
      return { ...base, repositories: [node.label] };
    case 'skill':
      return null;
  }
}

/** Neighbours of a node with link counts, strongest first. */
export function neighbours(graph: Graph, id: string): { node: GraphNode; count: number; kind: LinkKind }[] {
  const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
  const out: { node: GraphNode; count: number; kind: LinkKind }[] = [];
  for (const l of graph.links) {
    const s = typeof l.source === 'string' ? l.source : (l.source as GraphNode).id;
    const t = typeof l.target === 'string' ? l.target : (l.target as GraphNode).id;
    if (s === id && byId.get(t)) out.push({ node: byId.get(t)!, count: l.count, kind: l.kind });
    else if (t === id && byId.get(s)) out.push({ node: byId.get(s)!, count: l.count, kind: l.kind });
  }
  return out.sort((a, b) => b.count - a.count || a.node.label.localeCompare(b.node.label));
}

export function focusOptions(records: ResearchRecord[]): { categories: string[]; repositories: { name: string; count: number }[] } {
  const cats = new Map<string, number>();
  const repos = new Map<string, number>();
  for (const r of records) {
    for (const c of recordCategories(r)) cats.set(c, (cats.get(c) ?? 0) + 1);
    if (r.repository) repos.set(r.repository, (repos.get(r.repository) ?? 0) + 1);
  }
  return {
    categories: [...cats.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k),
    repositories: [...repos.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count })),
  };
}

