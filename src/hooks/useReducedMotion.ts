import { useEffect, useState } from 'react';
import { usePreferences } from '../store/preferences';
import { onSystemMotionChange } from '../animation/motion';

/** True when the researcher prefers reduced motion (explicit preference wins over the OS setting). */
export function useReducedMotion(): boolean {
  const pref = usePreferences((s) => s.motion);
  const [system, setSystem] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => onSystemMotionChange(() => setSystem(!!window.matchMedia('(prefers-reduced-motion: reduce)').matches)), []);
  if (pref === 'reduced') return true;
  if (pref === 'full') return false;
  return system;
}
