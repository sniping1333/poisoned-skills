import { publicUrl } from '../../utils/base';
/**
 * Static flask presentation: a capture of the real-time scene, used when WebGL is
 * unavailable, the device cannot render efficiently, reduced motion is preferred,
 * or visual effects are switched off.
 *
 * The images are captures of FlaskScene itself (same camera, 760×960 framing, aspect 0.79),
 * so with object-fit: contain in the same container the swap is visually seamless.
 */
export function FlaskFallback({ className = '', priority = false, theme = 'light' }: { className?: string; priority?: boolean; theme?: 'light' | 'dark' }) {
  const suffix = theme === 'dark' ? '-dark' : '';
  return (
    <picture className={className} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
      <source media="(max-width: 640px)" srcSet={publicUrl(`/assets/images/flask-fallback${suffix}-mobile.webp`)} type="image/webp" />
      <source srcSet={publicUrl(`/assets/images/flask-fallback${suffix}.webp`)} type="image/webp" />
      <img
        src={publicUrl('/assets/images/flask-fallback.png')}
        alt="A glass laboratory flask holding translucent green liquid — the visual motif of the Poisoned Skills research repository."
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={{ width: '100%', height: '100%', objectFit: 'contain', userSelect: 'none' }}
      />
    </picture>
  );
}

export default FlaskFallback;
