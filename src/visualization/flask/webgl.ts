let cached: boolean | null = null;

/** True when a WebGL (2 or 1) context can be created. Result is cached. */
export function isWebGLAvailable(): boolean {
  if (cached !== null) return cached;
  try {
    if (typeof document === 'undefined') return (cached = false);
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    cached = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

/** Rough starting quality before the scene measures real frame times. */
export function suggestInitialQuality(): 'high' | 'standard' | 'low' {
  if (typeof window === 'undefined') return 'standard';
  const nav = navigator as Navigator & { deviceMemory?: number; hardwareConcurrency?: number };
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const mem = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  if (small || mem <= 2 || cores <= 2) return 'low';
  if (mem <= 4 || cores <= 4) return 'standard';
  return 'high';
}
