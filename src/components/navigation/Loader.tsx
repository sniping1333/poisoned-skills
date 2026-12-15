/**
 * "Preparing the investigation" loader. Progress reflects genuine readiness steps:
 * fonts, research manifest, manual dataset, and the flask renderer (ready, failed, or not used).
 * Nothing is artificially delayed; returning visits get a shortened sequence.
 */
import { useEffect, useRef, useState } from 'react';
import { FLASK_INNER, FLASK_OUTLINE, FLASK_RIM } from './FlaskMark';
import { useData } from '../../store/data';
import { useUi } from '../../store/ui';
import { gsap, isReducedMotion } from '../../animation/motion';
import { emitAnimation } from '../../animation/events';

const FLASK_WAIT_CAP_MS = 3500; // the flask is optional: never hold research access hostage to it

export function Loader({ needsFlask }: { needsFlask: boolean }) {
  const phase = useUi((s) => s.phase);
  const setPhase = useUi((s) => s.setPhase);
  const flaskReady = useUi((s) => s.flaskReady);
  const flaskFailed = useUi((s) => s.flaskFailed);
  const manifestStatus = useData((s) => s.manifestStatus);
  const manualStatus = useData((s) => s.manual.status);
  const [fontsReady, setFontsReady] = useState(false);
  const [flaskTimedOut, setFlaskTimedOut] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const outline = useRef<SVGPathElement>(null);
  const rim = useRef<SVGPathElement>(null);
  const liquid = useRef<SVGRectElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const returning = typeof document !== 'undefined' && document.documentElement.dataset.returning === '1';

  useEffect(() => {
    let alive = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const dataOk = manifestStatus === 'ready' && (manualStatus === 'ready' || manualStatus === 'error');
  // With reduced motion there is no flask entrance to stage, so research content is never held back for it.
  const holdForFlask = needsFlask && !isReducedMotion();
  useEffect(() => {
    if (!dataOk || !holdForFlask) return;
    const t = setTimeout(() => setFlaskTimedOut(true), FLASK_WAIT_CAP_MS);
    return () => clearTimeout(t);
  }, [dataOk, holdForFlask]);

  const flaskDone = !holdForFlask || flaskReady || flaskFailed || flaskTimedOut;
  const steps = [fontsReady, manifestStatus === 'ready', manualStatus === 'ready' || manualStatus === 'error', flaskDone];
  const done = steps.filter(Boolean).length;
  const progress = done / steps.length;
  const label = !steps[1] ? 'Loading research datasets.' : !steps[2] ? 'Loading the manual investigation.' : !steps[3] ? 'Preparing the laboratory flask.' : 'Research environment ready.';
  const failed = manifestStatus === 'error';

  // Draw the outline once.
  useEffect(() => {
    const p = outline.current;
    const r = rim.current;
    if (!p || !r) return;
    const len = p.getTotalLength();
    const rlen = r.getTotalLength();
    if (isReducedMotion() || returning) {
      gsap.set([p, r], { strokeDasharray: 'none', strokeDashoffset: 0 });
      return;
    }
    // Bottom-to-top: start the dash at the base by reversing direction.
    gsap.set(p, { strokeDasharray: `${len / 2} ${len}`, strokeDashoffset: -len / 2 });
    const tl = gsap.timeline();
    tl.fromTo(p, { strokeDasharray: `0 ${len}`, strokeDashoffset: -len / 2 }, { strokeDasharray: `${len} ${len}`, strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' });
    tl.fromTo(r, { strokeDasharray: `0 ${rlen}`, strokeDashoffset: -rlen / 2 }, { strokeDasharray: `${rlen} ${rlen}`, strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, '-=0.2');
    tl.fromTo('[data-loader-word]', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.08 }, '-=0.35');
    return () => {
      tl.kill();
    };
  }, [returning]);

  // Liquid + progress reflect real progress.
  useEffect(() => {
    const top = 109 - (0.06 + progress * 0.3) * 64;
    gsap.to(liquid.current, { attr: { y: top }, duration: isReducedMotion() ? 0 : 0.6, ease: 'power2.out' });
    gsap.to(bar.current, { scaleX: progress, duration: isReducedMotion() ? 0 : 0.5, ease: 'power2.out' });
  }, [progress]);

  // Hand off to the homepage when critical assets are available. The exit timeline must not be
  // killed by the phase change it triggers, so it is started once and owned by a ref.
  const handedOff = useRef(false);
  useEffect(() => {
    if (handedOff.current || phase !== 'loading' || failed) return;
    if (!(fontsReady && dataOk && flaskDone)) return;
    handedOff.current = true;
    try {
      sessionStorage.setItem('ps-visited', '1');
      localStorage.setItem('ps-visited', '1');
    } catch {
      /* storage unavailable */
    }
    emitAnimation('APP_INITIALIZED');
    const el = root.current;
    const tl = gsap.timeline({ onComplete: () => setPhase('ready') });
    if (isReducedMotion()) tl.to(el, { opacity: 0, duration: 0.12 });
    else tl.to('[data-loader-chrome]', { opacity: 0, y: 6, duration: 0.3, ease: 'power2.in' }).to(el, { opacity: 0, duration: 0.45, ease: 'sine.inOut' }, returning ? 0 : 0.15);
    setPhase('intro');
  }, [phase, failed, fontsReady, dataOk, flaskDone, setPhase, returning]);

  if (phase === 'ready') return null;

  return (
    <div ref={root} className="fixed inset-0 z-[60] grid place-items-center bg-bg" role="status" aria-live="polite" aria-busy={phase === 'loading'} style={{ pointerEvents: phase === 'loading' ? 'auto' : 'none' }}>
      <div className="flex flex-col items-center text-center">
        <div data-loader-anchor className="relative h-[168px] w-[140px]">
          <svg viewBox="0 0 100 120" className="h-full w-full overflow-visible" aria-hidden="true">
            <defs>
              <clipPath id="ld-inner">
                <path d={FLASK_INNER} />
              </clipPath>
            </defs>
            <g clipPath="url(#ld-inner)">
              <rect ref={liquid} x="0" y="105" width="100" height="40" fill="var(--c-liquid)" opacity="0.85" />
              {[30, 46, 61, 72].map((x, i) => (
                <circle key={x} cx={x} cy="108" r={1.1 + (i % 2) * 0.5} fill="var(--c-pale-emerald)" className="ld-bubble" style={{ animationDelay: `${i * 0.45}s` }} />
              ))}
            </g>
            <path ref={outline} d={FLASK_OUTLINE} fill="none" stroke="var(--c-ink)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
            <path ref={rim} d={FLASK_RIM} fill="none" stroke="var(--c-ink)" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
        <div data-loader-chrome className="mt-8 flex flex-col items-center">
          <p data-loader-word className="t-ui text-[19px] font-extrabold tracking-[-0.02em] text-ink">
            Poisoned Skills
          </p>
          {failed ? (
            <div className="mt-4 max-w-xs">
              <p className="text-[15px] text-body">This research collection could not be loaded. Please try again.</p>
              <button type="button" onClick={() => window.location.reload()} className="t-ui mt-4 rounded-md border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-accent hover:border-accent">
                Try again
              </button>
            </div>
          ) : (
            <>
              <p data-loader-word className="mt-3 font-display text-[19px] text-ink">
                Preparing the research environment.
              </p>
              <p data-loader-word className="mt-1 text-[14px] text-muted">
                {label}
              </p>
              <div data-loader-word className="mt-5 h-px w-44 overflow-hidden bg-line" aria-hidden="true">
                <div ref={bar} className="h-full origin-left scale-x-0 bg-accent" />
              </div>
              <span className="sr-only">{Math.round(progress * 100)}% loaded</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
