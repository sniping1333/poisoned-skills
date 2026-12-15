/**
 * Search client. Uses a Web Worker when available; falls back to the same engine on the main thread.
 * Stale responses are discarded by request id.
 */
import type { DatasetKey, ResearchRecord } from '../types/research';
import { buildIndex, search, type SearchIndex, type SearchResult } from './search';

let worker: Worker | null = null;
let reqSeq = 0;
const pending = new Map<number, (r: SearchResult | null) => void>();
const indexed = new Map<DatasetKey, string>();
const localIndexes = new Map<DatasetKey, SearchIndex>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('../workers/search.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'result') {
        const cb = pending.get(m.reqId);
        pending.delete(m.reqId);
        cb?.(m.error ? null : m.result);
      }
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      for (const cb of pending.values()) cb(null);
      pending.clear();
      indexed.clear();
    };
    return worker;
  } catch {
    return null;
  }
}

export function ensureIndexed(dataset: DatasetKey, version: string, records: ResearchRecord[]) {
  if (indexed.get(dataset) === version) return;
  indexed.set(dataset, version);
  const w = getWorker();
  if (w) w.postMessage({ type: 'index', dataset, version, records });
}

function localSearch(dataset: DatasetKey, version: string, records: ResearchRecord[], query: string): SearchResult {
  let idx = localIndexes.get(dataset);
  if (!idx || idx.version !== version) {
    idx = buildIndex(dataset, version, records);
    localIndexes.set(dataset, idx);
  }
  return search(idx, query);
}

export function runSearch(dataset: DatasetKey, version: string, records: ResearchRecord[], query: string): Promise<SearchResult> {
  ensureIndexed(dataset, version, records);
  const w = getWorker();
  if (!w) return Promise.resolve(localSearch(dataset, version, records, query));
  const reqId = ++reqSeq;
  return new Promise((resolve) => {
    pending.set(reqId, (r) => resolve(r ?? localSearch(dataset, version, records, query)));
    w.postMessage({ type: 'search', reqId, dataset, version, query });
  });
}
