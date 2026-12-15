import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type MotionPref = 'system' | 'full' | 'reduced';
export type QualityPref = 'auto' | 'high' | 'standard' | 'low' | 'off';
export type ThemePref = 'light' | 'dark';
export type Density = 'comfortable' | 'compact';

interface PreferencesState {
  motion: MotionPref;
  quality: QualityPref;
  theme: ThemePref;
  density: Density;
  setMotion: (m: MotionPref) => void;
  setQuality: (q: QualityPref) => void;
  setTheme: (t: ThemePref) => void;
  setDensity: (d: Density) => void;
}

const safeStorage = createJSONStorage(() => {
  try {
    const k = '__ps_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    const mem = new Map<string, string>();
    return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) };
  }
});

/** Non-sensitive interface preferences, persisted locally. */
export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      motion: 'system',
      quality: 'auto',
      theme: 'light',
      density: 'comfortable',
      setMotion: (motion) => set({ motion }),
      setQuality: (quality) => set({ quality }),
      setTheme: (theme) => set({ theme }),
      setDensity: (density) => set({ density }),
    }),
    {
      name: 'ps-preferences',
      storage: safeStorage,
      version: 1,
      // Older saved preferences are merged field-by-field; unknown values fall back to defaults.
      migrate: (persisted) => (persisted ?? {}) as PreferencesState,
    },
  ),
);
