/** Transient application/visual state (not persisted). */
import { create } from 'zustand';

export type AppPhase = 'loading' | 'intro' | 'ready';

interface UiState {
  phase: AppPhase;
  flaskExploring: boolean;
  flaskCategory: string | null;
  flaskResetToken: number;
  flaskRotateNudge: number;
  flaskReady: boolean;
  flaskFailed: boolean;
  /** Measured renderer capability: set by the flask scene after its first frames. */
  measuredQuality: 'high' | 'standard' | 'low' | null;
  mobileFiltersOpen: boolean;
  toast: { id: number; message: string } | null;
  setPhase: (p: AppPhase) => void;
  setExploring: (v: boolean) => void;
  setFlaskCategory: (c: string | null) => void;
  resetFlask: () => void;
  nudgeFlask: (dir: -1 | 1) => void;
  setFlaskReady: (v: boolean) => void;
  setFlaskFailed: (v: boolean) => void;
  setMeasuredQuality: (q: 'high' | 'standard' | 'low') => void;
  setMobileFiltersOpen: (v: boolean) => void;
  showToast: (message: string) => void;
}

export const useUi = create<UiState>()((set) => ({
  phase: 'loading',
  flaskExploring: false,
  flaskCategory: null,
  flaskResetToken: 0,
  flaskRotateNudge: 0,
  flaskReady: false,
  flaskFailed: false,
  measuredQuality: null,
  mobileFiltersOpen: false,
  toast: null,
  setPhase: (phase) => set({ phase }),
  setExploring: (flaskExploring) => set({ flaskExploring, ...(flaskExploring ? {} : { flaskCategory: null }) }),
  setFlaskCategory: (flaskCategory) => set({ flaskCategory }),
  resetFlask: () => set((s) => ({ flaskResetToken: s.flaskResetToken + 1, flaskRotateNudge: 0 })),
  nudgeFlask: (dir) => set((s) => ({ flaskRotateNudge: s.flaskRotateNudge + dir })),
  setFlaskReady: (flaskReady) => set({ flaskReady }),
  setFlaskFailed: (flaskFailed) => set({ flaskFailed }),
  setMeasuredQuality: (measuredQuality) => set({ measuredQuality }),
  setMobileFiltersOpen: (mobileFiltersOpen) => set({ mobileFiltersOpen }),
  showToast: (message) => set({ toast: { id: Date.now(), message } }),
}));
