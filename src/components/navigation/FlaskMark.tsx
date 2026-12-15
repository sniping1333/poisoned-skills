/** Original minimalist Erlenmeyer flask mark. Geometry shared by the nav icon and the loader outline. */
export const FLASK_OUTLINE = 'M42 8 L42 44 L14 100 Q10.5 111 21 112 L79 112 Q89.5 111 86 100 L58 44 L58 8';
export const FLASK_RIM = 'M36.5 8 L63.5 8';
export const FLASK_INNER = 'M45 11 L45 45 L18 99 Q15.5 107.5 22.5 109 L77.5 109 Q84.5 107.5 82 99 L55 45 L55 11 Z';

export function FlaskMark({ size = 28, liquid = 0.32, className = '', title }: { size?: number; liquid?: number; className?: string; title?: string }) {
  // Liquid surface height, measured from the base (y=109) up the inner volume.
  const top = 109 - liquid * 64;
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <clipPath id="fm-inner">
          <path d={FLASK_INNER} />
        </clipPath>
      </defs>
      <rect x="0" y={top} width="100" height="120" fill="var(--c-liquid)" opacity="0.92" clipPath="url(#fm-inner)" />
      <rect x="0" y={top} width="100" height="3.2" fill="var(--c-pale-emerald)" clipPath="url(#fm-inner)" />
      <path d={FLASK_OUTLINE} fill="none" stroke="var(--c-ink)" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <path d={FLASK_RIM} fill="none" stroke="var(--c-ink)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
