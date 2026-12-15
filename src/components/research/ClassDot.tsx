import type { ClassificationKey } from '../../types/research';
import { CLASSIFICATION_META } from '../../data/config';

/** Small semantic dot + explicit text label. Colour is never the only signal. */
export function ClassLabel({ value, size = 'md', className = '' }: { value: ClassificationKey; size?: 'sm' | 'md'; className?: string }) {
  const meta = CLASSIFICATION_META[value];
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap ${size === 'sm' ? 'text-[13px]' : 'text-[14px]'} ${className}`}>
      <ClassDot value={value} />
      <span className="text-ink">{meta.label}</span>
    </span>
  );
}

export function ClassDot({ value, className = '' }: { value: ClassificationKey; className?: string }) {
  const meta = CLASSIFICATION_META[value];
  const hollow = value === 'flagged' || value === 'unclassified' || value === 'conflicting';
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-[7px] w-[7px] shrink-0 rounded-full ${className}`}
      style={hollow ? { boxShadow: `inset 0 0 0 1.5px ${meta.color}` } : { background: meta.color }}
    />
  );
}
