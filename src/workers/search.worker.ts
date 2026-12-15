/// <reference lib="webworker" />
/** Search worker: builds each dataset's index once per version and answers queries off the main thread. */
import { buildIndex, search, type SearchIndex } from '../data/search';
import type { DatasetKey, ResearchRecord } from '../types/research';

type InMsg =
  | { type: 'index'; dataset: DatasetKey; version: string; records: ResearchRecord[] }
  | { type: 'search'; reqId: number; dataset: DatasetKey; version: string; query: string };

const indexes = new Map<DatasetKey, SearchIndex>();

self.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === 'index') {
    const cur = indexes.get(msg.dataset);
    if (!cur || cur.version !== msg.version) indexes.set(msg.dataset, buildIndex(msg.dataset, msg.version, msg.records));
    (self as unknown as Worker).postMessage({ type: 'indexed', dataset: msg.dataset, version: msg.version });
    return;
  }
  const idx = indexes.get(msg.dataset);
  if (!idx || idx.version !== msg.version) {
    (self as unknown as Worker).postMessage({ type: 'result', reqId: msg.reqId, error: 'not-indexed' });
    return;
  }
  const res = search(idx, msg.query);
  (self as unknown as Worker).postMessage({ type: 'result', reqId: msg.reqId, dataset: msg.dataset, result: res });
};
