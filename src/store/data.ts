/**
 * Research data store: manifest + loaded datasets. Each dataset is fetched once per version.
 */
import { create } from 'zustand';
import type { DatasetKey, DatasetManifest, FlaggedRecord, ManualRecord, ProcessedDataset } from '../types/research';
import { publicUrl } from '../utils/base';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

interface DatasetSlot<T> {
  status: LoadStatus;
  version: string | null;
  records: T[];
  byId: Map<string, T>;
  error: string | null;
}

interface DataState {
  manifestStatus: LoadStatus;
  manifest: DatasetManifest | null;
  manual: DatasetSlot<ManualRecord>;
  flagged: DatasetSlot<FlaggedRecord>;
  /** Number of completed critical loading steps (for the loader's real progress). */
  progress: { done: number; total: number; label: string };
  loadAll: () => Promise<void>;
  loadDataset: (key: DatasetKey) => Promise<void>;
  bumpProgress: (label: string) => void;
}

const emptySlot = <T,>(): DatasetSlot<T> => ({ status: 'idle', version: null, records: [], byId: new Map(), error: null });

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(publicUrl(url), { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

let manifestPromise: Promise<DatasetManifest> | null = null;
const datasetPromises: Partial<Record<DatasetKey, Promise<void>>> = {};

export const useData = create<DataState>()((set, get) => ({
  manifestStatus: 'idle',
  manifest: null,
  manual: emptySlot<ManualRecord>(),
  flagged: emptySlot<FlaggedRecord>(),
  progress: { done: 0, total: 4, label: 'Loading research datasets.' },

  bumpProgress: (label) => set((s) => ({ progress: { ...s.progress, done: Math.min(s.progress.total, s.progress.done + 1), label } })),

  loadAll: async () => {
    await Promise.allSettled([get().loadDataset('manual'), get().loadDataset('flagged')]);
  },

  loadDataset: (key) => {
    const existing = datasetPromises[key];
    if (existing && get()[key].status !== 'error') return existing;
    const p = (async () => {
      set((s) => ({ [key]: { ...s[key], status: 'loading', error: null } }) as Partial<DataState>);
      try {
        if (!manifestPromise || get().manifestStatus === 'error') {
          set({ manifestStatus: 'loading' });
          manifestPromise = fetchJson<DatasetManifest>('/datasets/processed/manifest.json').then((m) => {
            set({ manifest: m, manifestStatus: 'ready' });
            get().bumpProgress('Research manifest verified.');
            return m;
          });
        }
        const manifest = await manifestPromise;
        const entry = manifest.datasets[key];
        const data = await fetchJson<ProcessedDataset<ManualRecord | FlaggedRecord>>(entry.normalizedJson);
        if (data.version !== entry.version) throw new Error('Dataset version does not match the manifest.');
        const byId = new Map(data.records.map((r) => [r.id, r] as const));
        set({ [key]: { status: 'ready', version: data.version, records: data.records, byId, error: null } } as Partial<DataState>);
        get().bumpProgress(key === 'manual' ? 'Manual investigation loaded.' : 'Flagged dataset loaded.');
      } catch (err) {
        if (get().manifestStatus === 'loading') set({ manifestStatus: 'error' });
        set((s) => ({ [key]: { ...s[key], status: 'error', error: err instanceof Error ? err.message : String(err) } }) as Partial<DataState>);
        delete datasetPromises[key];
      }
    })();
    datasetPromises[key] = p;
    return p;
  },
}));
