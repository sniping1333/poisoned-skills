/**
 * Persistent stage for the living flask. It lives in the application shell (outside routes) so the
 * same WebGL scene can travel between loader → homepage hero → exploration → compact brand mark,
 * instead of being torn down and recreated. Movement uses transforms only (no canvas resizes mid-tween).
 * When the flask is not visible, rendering stops entirely.
 */
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { useLocation } from 'react-router-dom';
import { useUi } from '../../store/ui';
import { usePreferences } from '../../store/preferences';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { gsap, DUR, EASE, isReducedMotion } from '../../animation/motion';
import { emitAnimation } from '../../animation/events';
import { isWebGLAvailable } from '../../visualization/flask/webgl';
import { FlaskFallback } from '../../visualization/flask/FlaskFallback';
import type { FlaskSceneProps } from '../../visualization/flask/FlaskScene';

const FlaskScene = lazy(() => import('../../visualization/flask/FlaskScene')) as unknown as ComponentType<FlaskSceneProps>;

type Mode = 'loader' | 'home' | 'explore' | 'away';

function rectOf(sel: string): DOMRect | null {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

export function FlaskStage() {
  const { pathname } = useLocation();
  const phase = useUi((s) => s.phase);
  const exploring = useUi((s) => s.flaskExploring);
  const setExploring = useUi((s) => s.setExploring);
  const resetToken = useUi((s) => s.flaskResetToken);
  const nudge = useUi((s) => s.flaskRotateNudge);
  const failed = useUi((s) => s.flaskFailed);
  const measured = useUi((s) => s.measuredQuality);
  const qualityPref = usePreferences((s) => s.quality);
  const theme = usePreferences((s) => s.theme);
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 440, h: 540 });
  const [active, setActive] = useState(true);
  const [webgl] = useState(() => isWebGLAvailable());
  const [hidden, setHidden] = useState(typeof document !== 'undefined' && document.hidden);

  const home = pathname === '/';
  const mode: Mode = phase === 'loading' ? (home ? 'loader' : 'away') : !home ? 'away' : exploring ? 'explore' : 'home';

  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  const autoQuality = measured ?? (coarse || (navigator.hardwareConcurrency ?? 8) <= 4 ? 'standard' : 'high');
  const quality = qualityPref === 'auto' || qualityPref === 'off' ? autoQuality : qualityPref;
  const useFallback = qualityPref === 'off' || !webgl || failed;

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Track the hero anchor's size (the canvas is sized once to it; travel uses transforms).
  useLayoutEffect(() => {
    if (!home) return;
    let ro: ResizeObserver | null = null;
    let raf = 0;
    const attach = () => {
      const el = document.querySelector('[data-flask-anchor]');
      if (!el) {
        raf = requestAnimationFrame(attach);
        return;
      }
      ro = new ResizeObserver(() => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) setSize((s) => (Math.abs(s.w - r.width) > 1 || Math.abs(s.h - r.height) > 1 ? { w: r.width, h: r.height } : s));
      });
      ro.observe(el);
    };
    attach();
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [home]);

  const place = useCallback(
    (animate: boolean) => {
      const el = stage.current;
      if (!el) return;
      let x = 0;
      let y = 0;
      let scale = 1;
      let opacity = 1;
      if (mode === 'loader') {
        const r = rectOf('[data-loader-anchor]');
        if (r) {
          scale = (r.height / size.h) * 1.18;
          x = r.left + r.width / 2 - (size.w * scale) / 2;
          y = r.top - r.height * 0.09;
        }
        opacity = 0;
      } else if (mode === 'home') {
        const r = rectOf('[data-flask-anchor]');
        if (r) {
          x = r.left;
          y = r.top;
        }
      } else if (mode === 'explore') {
        const r = rectOf('[data-flask-explore-anchor]') ?? rectOf('[data-flask-anchor]');
        if (r) {
          scale = Math.min(1.12, (r.height / size.h) * 1.0);
          x = r.left + r.width / 2 - (size.w * scale) / 2;
          y = r.top + r.height / 2 - (size.h * scale) / 2;
        }
      } else {
        const r = rectOf('[data-brand-anchor]');
        if (r) {
          scale = (r.height / size.h) * 1.6;
          x = r.left + r.width / 2 - (size.w * scale) / 2;
          y = r.top + r.height / 2 - (size.h * scale) / 2;
        }
        opacity = 0;
      }
      if (mode !== 'away') setActive(true);
      const vars = { x, y, scale, opacity, transformOrigin: '0 0' };
      if (!animate || isReducedMotion() || mode === 'loader') {
        gsap.killTweensOf(el);
        gsap.set(el, vars);
        if (mode === 'away') setActive(false);
        return;
      }
      const duration = mode === 'away' ? DUR.datasetOpen * 0.85 : mode === 'explore' || el.dataset.lastMode === 'explore' ? DUR.camera : 1.0;
      gsap.to(el, {
        ...vars,
        duration,
        ease: mode === 'away' ? EASE.inOut : 'power3.inOut',
        overwrite: 'auto',
        onComplete: () => {
          if (mode === 'away') setActive(false);
        },
      });
      el.dataset.lastMode = mode;
    },
    [mode, size],
  );

  // Re-place on mode changes (animated) and on layout changes (immediate).
  useLayoutEffect(() => {
    const first = !stage.current?.dataset.lastMode;
    // Wait one frame so destination anchors exist after a route change.
    const raf = requestAnimationFrame(() => place(!first));
    if (stage.current && first) stage.current.dataset.lastMode = mode;
    return () => cancelAnimationFrame(raf);
  }, [place, mode]);

  useEffect(() => {
    const onResize = () => place(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [place]);

  // Intro: crossfade the loader outline into the real flask.
  useEffect(() => {
    if (phase !== 'intro' || !home) return;
    emitAnimation('REVEAL_HOMEPAGE');
    gsap.to(stage.current, { opacity: 1, duration: isReducedMotion() ? 0.1 : 0.5, ease: 'sine.out' });
  }, [phase, home]);

  // Escape closes exploration.
  useEffect(() => {
    if (!exploring) return;
    emitAnimation('ENTER_FLASK_EXPLORATION');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExploring(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      emitAnimation('EXIT_FLASK_EXPLORATION');
    };
  }, [exploring, setExploring]);

  const onReady = useCallback(() => useUi.getState().setFlaskReady(true), []);
  const onError = useCallback(() => useUi.getState().setFlaskFailed(true), []);
  const onPerformance = useCallback((q: 'high' | 'standard' | 'low') => useUi.getState().setMeasuredQuality(q), []);

  useEffect(() => {
    if (useFallback) useUi.getState().setFlaskReady(true);
  }, [useFallback]);

  const rendering = active && !hidden && mode !== 'away';
  // Deep links into research views never pay for WebGL until the flask is actually needed.
  const [everShown, setEverShown] = useState(mode !== 'away');
  useEffect(() => {
    if (mode !== 'away') setEverShown(true);
  }, [mode]);

  return (
    <div
      ref={stage}
      aria-hidden={!exploring}
      className="pointer-events-none fixed left-0 top-0 z-[5]"
      style={{ width: size.w, height: size.h, opacity: 0, visibility: active ? 'visible' : 'hidden' }}
      data-mode={mode}
    >
      <div
        className={`h-full w-full ${mode === 'home' ? 'pointer-events-auto cursor-pointer' : mode === 'explore' ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : ''}`}
        onClick={() => {
          if (mode === 'home') setExploring(true);
        }}
        title={mode === 'home' ? 'Explore the concept' : undefined}
      >
        {!everShown ? null : useFallback ? (
          <FlaskFallback className="h-full w-full" theme={theme} />
        ) : (
          <Suspense fallback={<FlaskFallback className="h-full w-full" theme={theme} />}>
            <FlaskScene
              quality={quality}
              reducedMotion={reduced}
              active={rendering}
              exploring={exploring && mode === 'explore'}
              rotateNudge={nudge}
              resetToken={resetToken}
              onReady={onReady}
              onError={onError}
              onPerformance={onPerformance}
              backdrop={theme === 'dark' ? '#101B2A' : '#F7F8FA'}
              className="h-full w-full"
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
