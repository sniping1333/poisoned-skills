import { RotateCw } from 'lucide-react';
import type { DatasetKey } from '../../types/research';
import { useData } from '../../store/data';

/** Genuine loading / unavailable states for a research collection. */
export function DatasetState({ dataset }: { dataset: DatasetKey }) {
  const slot = useData((s) => s[dataset]);
  if (slot.status === 'error')
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-surface px-6 py-6">
        <p className="text-[15px] text-ink">This research collection could not be loaded. Please try again.</p>
        <button
          type="button"
          onClick={() => useData.getState().loadDataset(dataset)}
          className="t-ui inline-flex items-center gap-2 rounded-[6px] border border-line px-3 py-1.5 text-[13.5px] font-semibold text-accent hover:border-accent"
        >
          <RotateCw size={14} aria-hidden /> Try again
        </button>
      </div>
    );
  return (
    <div role="status" className="flex items-center gap-3 px-1 py-10 text-[15px] text-muted">
      <span className="h-px w-10 animate-pulse bg-line-strong" aria-hidden /> Loading research datasets.
    </div>
  );
}
