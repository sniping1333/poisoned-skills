import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, RotateCcw, Sparkle, X } from 'lucide-react';
import type { DatasetKey } from '../types/research';
import { DATASET_COPY } from '../data/config';
import { useData } from '../store/data';
import { useUi } from '../store/ui';
import { DatasetPanel } from '../components/research/DatasetPanel';
import { ScientificBackground } from '../components/research/ScientificBackground';
import { gsap, Flip, DUR, EASE, isReducedMotion } from '../animation/motion';
import { revealLines, riseIn } from '../animation/timelines';
import { emitAnimation, runOnChannel, setPendingFlip, takePendingFlip } from '../animation/events';

let introPlayed = false;

export default function OverviewView() {
  const navigate = useNavigate();
  const phase = useUi((s) => s.phase);
  const exploring = useUi((s) => s.flaskExploring);
  const setExploring = useUi((s) => s.setExploring);
  const manifest = useData((s) => s.manifest);
  const manifestStatus = useData((s) => s.manifestStatus);
  const root = useRef<HTMLDivElement>(null);
  const headline = useRef<HTMLHeadingElement>(null);
  const [bgRevealed, setBgRevealed] = useState(introPlayed);
  const [animateCounts, setAnimateCounts] = useState(false);
  const returning = useRef<ReturnType<typeof takePendingFlip>>(null);

  // Initial hidden state before the intro (prevents a flash of the final composition).
  useLayoutEffect(() => {
    returning.current = takePendingFlip('return-home');
    if (introPlayed || returning.current) return;
    gsap.set(root.current!.querySelectorAll('[data-intro]'), { opacity: 0 });
  }, []);

  // Homepage choreography (runs once the loader hands off; never re-run by later phase changes).
  const started = phase !== 'loading';
  useEffect(() => {
    if (!started) return;
    const el = root.current!;
    const items = (k: string) => el.querySelectorAll(`[data-intro="${k}"]`);
    const ctx = gsap.context(() => {
      if (returning.current) {
        // Reverse shared-layout transition from a workspace.
        const st = returning.current.state;
        Flip.from(st, { targets: el.querySelectorAll('[data-flip-id]'), duration: isReducedMotion() ? 0 : 0.75, ease: EASE.inOut, absolute: true, scale: true });
        riseIn(el.querySelectorAll('[data-intro]:not([data-intro="panels"])'), { stagger: 0.04, y: 10, duration: 0.5 });
        setBgRevealed(true);
        return;
      }
      if (introPlayed) return;
      introPlayed = true;
      if (isReducedMotion()) {
        // Everything at once: no staggered timeline offsets.
        gsap.set(el.querySelectorAll('[data-intro]'), { opacity: 1 });
        gsap.set(el.querySelectorAll('.line-inner'), { clearProps: 'transform' });
        setBgRevealed(true);
        setAnimateCounts(true);
        return;
      }
      const tl = gsap.timeline({ defaults: { ease: EASE.out } });
      tl.add(riseIn(items('eyebrow'), { y: 8, duration: 0.5 }), 0.1);
      tl.set(items('headline'), { opacity: 1 }, 0.15);
      tl.add(revealLines(headline.current, { stagger: 0.1, duration: 0.85 }), 0.15);
      tl.add(riseIn(items('copy'), { stagger: 0.08, duration: 0.6 }), 0.45);
      tl.call(() => setBgRevealed(true), [], 0.35);
      tl.add(riseIn(items('panels'), { stagger: 0.1, y: 18, duration: 0.7 }), 0.7);
      tl.call(() => setAnimateCounts(true), [], 0.75);
      tl.add(riseIn(items('aside'), { duration: 0.5 }), 0.9);
    }, el);
    return () => ctx.revert();
  }, [started]);

  // Exploration choreography: surrounding content recedes; explanation panel appears.
  const everExplored = useRef(false);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // Nothing to restore until exploration has been opened once; running the "close" path on mount would fight the intro.
    if (!exploring && !everExplored.current) return;
    everExplored.current = true;
    const content = el.querySelectorAll('[data-recede]');
    const panel = el.querySelector('[data-explore-panel]');
    runOnChannel('flask-explore', () => {
      const tl = gsap.timeline();
      if (exploring) {
        tl.to(content, { opacity: 0.08, y: -6, filter: isReducedMotion() ? 'none' : 'blur(3px)', duration: isReducedMotion() ? 0.1 : 0.55, ease: EASE.inOut, stagger: 0.03, pointerEvents: 'none' });
        tl.fromTo(panel, { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: isReducedMotion() ? 0.1 : 0.55, ease: EASE.out }, isReducedMotion() ? 0 : 0.35);
        tl.fromTo(el.querySelectorAll('[data-explore-item]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, stagger: 0.05, duration: 0.4 }, '<0.1');
        tl.call(() => (el.querySelector('[data-explore-close]') as HTMLElement | null)?.focus());
      } else {
        tl.to(panel, { opacity: 0, x: 16, duration: isReducedMotion() ? 0.1 : 0.3, ease: 'power2.in' });
        tl.to(content, { opacity: 1, y: 0, filter: 'blur(0px)', duration: isReducedMotion() ? 0.1 : 0.6, ease: EASE.inOut, stagger: 0.02, clearProps: 'filter,transform,pointerEvents' }, '<0.1');
      }
      return tl;
    });
  }, [exploring]);

  const openDataset = (d: DatasetKey) => {
    const el = root.current!;
    emitAnimation('OPEN_DATASET', d);
    const go = () => {
      setPendingFlip({ kind: 'open-dataset', state: Flip.getState(el.querySelectorAll(`[data-flip-id$="-${d}"]`)), dataset: d });
      navigate(DATASET_COPY[d].route, { state: { fromApp: true } });
    };
    if (isReducedMotion()) return go();
    const selected = el.querySelector(`[data-dataset-panel="${d}"]`);
    const other = el.querySelector(`[data-dataset-panel="${d === 'manual' ? 'flagged' : 'manual'}"]`);
    runOnChannel('route', () =>
      gsap
        .timeline({ onComplete: go })
        .to(selected, { borderColor: 'var(--c-accent)', boxShadow: 'var(--shadow-lg)', y: -4, duration: 0.22, ease: 'power2.out' }, 0)
        .to(other, { opacity: 0.2, y: 14, scale: 0.985, duration: 0.26, ease: 'power2.in' }, 0)
        .to(el.querySelectorAll('[data-intro="headline"], [data-intro="copy"], [data-intro="eyebrow"], [data-intro="aside"]'), { opacity: 0, y: -10, filter: 'blur(6px)', duration: 0.26, ease: 'power2.in', stagger: 0.02 }, 0.02),
    );
  };

  const counts = useMemo(
    () => ({
      manual: manifest?.datasets.manual.verifiedCount ?? null,
      flagged: manifest?.datasets.flagged.verifiedCount ?? null,
    }),
    [manifest],
  );
  const status = manifestStatus === 'error' ? 'error' : manifest ? 'ready' : 'loading';

  return (
    <div ref={root} className="relative h-full overflow-y-auto overflow-x-hidden scroll-thin lg:overflow-hidden">
      <ScientificBackground revealed={bgRevealed} className="absolute inset-y-0 right-0 hidden h-full w-[62%] lg:block" />
      <div className="relative mx-auto grid min-h-full max-w-[1520px] grid-cols-12 gap-x-6 px-[var(--gutter)] pb-10 pt-8 lg:content-center lg:py-6">
        {/* Editorial column */}
        <div className="col-span-12 flex flex-col lg:col-span-7">
          <div data-recede>
            <p data-intro="eyebrow" className="t-eyebrow">
              Security research / Agent skills
            </p>
            <h1 ref={headline} data-intro="headline" className="t-display t-hero mt-4 lg:mt-5">
              <span className="line-mask">
                <span className="line-inner lg:whitespace-nowrap">What lies beneath</span>
              </span>{' '}
              <span className="line-mask">
                <span className="line-inner">the skill?</span>
              </span>
            </h1>
            <p data-intro="copy" className="mt-5 max-w-[52ch] font-display text-[clamp(1.2rem,1.55vw,1.5rem)] leading-[1.4] text-ink">
              An investigation into potentially malicious behaviors embedded within agent skills.
            </p>
            <p data-intro="copy" className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-body">
              Explore our manually investigated instances, examine potential poisoning behaviors, and access the broader flagged dataset for further research.
            </p>
          </div>

          {/* Mobile flask position */}
          <div className="relative col-span-12 my-6 h-[300px] lg:hidden" data-recede>
            <div data-flask-anchor-mobile className="h-full w-full" />
          </div>

          <div data-recede className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:mt-8 lg:gap-5">
            {(['manual', 'flagged'] as const).map((d) => (
              <div key={d} data-intro="panels" className="h-full [&>a]:h-full">
                <DatasetPanel dataset={d} count={counts[d]} status={status} animateCount={animateCounts} onOpen={openDataset} />
              </div>
            ))}
          </div>
        </div>

        {/* Flask column */}
        <div className="relative col-span-12 hidden lg:col-span-5 lg:flex lg:flex-col">
          <div data-flask-anchor className="relative mx-auto h-[min(70vh,640px)] w-full max-w-[520px]" />
          <div data-intro="aside" data-recede className="mx-auto mt-1 flex w-full max-w-[520px] items-center justify-between gap-4 border-t border-line pt-3">
            <p className="text-[12.5px] leading-snug text-muted">A visual metaphor. The flask does not represent a measured threat level.</p>
            <button type="button" onClick={() => setExploring(true)} className="t-ui inline-flex shrink-0 items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-accent transition-colors hover:border-accent hover:text-accent-strong">
              <Sparkle size={14} strokeWidth={1.8} />
              Explore the concept
            </button>
          </div>
        </div>
      </div>

      <MobileFlaskAnchorBridge />
      <ExplorePanel open={exploring} onClose={() => setExploring(false)} />
    </div>
  );
}

/** On small screens the hero anchor sits inline; mirror its rect onto the shared anchor attribute. */
function MobileFlaskAnchorBridge() {
  useLayoutEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const apply = () => {
      const mobile = document.querySelector('[data-flask-anchor-mobile]');
      const desktop = document.querySelector('[data-flask-anchor]');
      if (!mobile || !desktop) return;
      if (mq.matches) {
        mobile.removeAttribute('data-flask-anchor');
        desktop.setAttribute('data-flask-anchor', '');
      } else {
        desktop.removeAttribute('data-flask-anchor');
        mobile.setAttribute('data-flask-anchor', '');
      }
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  return null;
}

function ExplorePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const manifest = useData((s) => s.manifest);
  const category = useUi((s) => s.flaskCategory);
  const setCategory = useUi((s) => s.setFlaskCategory);
  const nudge = useUi((s) => s.nudgeFlask);
  const reset = useUi((s) => s.resetFlask);
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(() => {
    if (!manifest) return [];
    const m = manifest.datasets.manual.categoryOccurrences;
    const f = manifest.datasets.flagged.categoryOccurrences;
    const all = new Set([...Object.keys(m), ...Object.keys(f)]);
    return [...all].map((c) => ({ name: c, manual: m[c] ?? 0, flagged: f[c] ?? 0 })).sort((a, b) => b.manual + b.flagged - (a.manual + a.flagged));
  }, [manifest]);

  useEffect(() => {
    if (detailRef.current && category) gsap.fromTo(detailRef.current, { opacity: 0, height: 0 }, { opacity: 1, height: 'auto', duration: isReducedMotion() ? 0.1 : DUR.content + 0.08, ease: EASE.out });
  }, [category]);

  // Focus trap while open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !panelRef.current) return;
      const f = panelRef.current.querySelectorAll<HTMLElement>('button, a[href]');
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const selected = categories.find((c) => c.name === category);

  return (
    <div className={`pointer-events-none absolute inset-0 z-10 ${open ? '' : 'invisible'}`} aria-hidden={!open}>
      <div className="mx-auto grid h-full max-w-[1520px] grid-cols-12 gap-x-6 px-[var(--gutter)] py-6">
        <div data-flask-explore-anchor className="col-span-12 h-[46vh] lg:col-span-7 lg:h-full" />
        <div
          ref={panelRef}
          data-explore-panel
          role="dialog"
          aria-modal="true"
          aria-labelledby="explore-title"
          className="pointer-events-auto col-span-12 self-center overflow-y-auto rounded-[var(--radius-lg)] border border-line bg-surface/95 p-6 opacity-0 shadow-[var(--shadow-lg)] backdrop-blur-sm scroll-thin lg:col-span-5 lg:max-h-[calc(100%-2rem)] lg:p-8"
        >
          <div className="flex items-start justify-between gap-4" data-explore-item>
            <p className="t-eyebrow">The research problem</p>
            <button data-explore-close type="button" onClick={onClose} aria-label="Close concept exploration (Escape)" className="-mr-2 -mt-2 grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-selected hover:text-ink">
              <X size={18} />
            </button>
          </div>
          <h2 id="explore-title" data-explore-item className="t-section mt-3 !text-[clamp(1.9rem,2.6vw,2.6rem)]">
            Poisoning is not always visible.
          </h2>
          <p data-explore-item className="mt-4 font-display text-[19px] leading-snug text-ink">
            A skill may appear legitimate while containing instructions or behaviors that introduce security risks.
          </p>
          <p data-explore-item className="mt-3 text-[15.5px] leading-relaxed text-body">
            Agent skills package instructions, scripts and resources that an AI agent reads and acts upon. Because an agent may follow those materials with the permissions it has been given, a harmful instruction can sit beneath an ordinary-looking description. This research examines skill source material to identify such behaviors and records them by security category.
          </p>

          <div data-explore-item className="mt-6">
            <p className="t-eyebrow mb-2">Security categories in the datasets</p>
            <ul className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <li key={c.name}>
                  <button
                    type="button"
                    aria-pressed={category === c.name}
                    onClick={() => setCategory(category === c.name ? null : c.name)}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors ${category === c.name ? 'border-accent bg-selected text-ink' : 'border-line text-body hover:border-accent/60 hover:text-ink'}`}
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
            {selected && (
              <div ref={detailRef} className="overflow-hidden">
                <div className="mt-4 rounded-md border border-line bg-bg p-4">
                  <p className="t-ui text-[15px] font-bold text-ink">{selected.name}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-[12.5px] text-muted">Manual investigation</dt>
                      <dd className="t-num text-[20px] text-ink">{selected.manual}</dd>
                      <dd className="text-[12px] text-muted">records carrying this category</dd>
                    </div>
                    <div>
                      <dt className="text-[12.5px] text-muted">Flagged dataset</dt>
                      <dd className="t-num text-[20px] text-ink">{selected.flagged.toLocaleString('en-US')}</dd>
                      <dd className="text-[12px] text-muted">records flagged under this category</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[13px] leading-snug text-muted">The research team's approved definition for this category has not yet been published. Counts are computed from the loaded datasets.</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/framework?category=${encodeURIComponent(selected.name)}`);
                    }}
                    className="t-ui mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-accent hover:text-accent-strong"
                  >
                    Open in the classification framework <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div data-explore-item className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="mr-auto text-[12.5px] text-muted">A visual metaphor — colour, bubbles and motion do not encode any measurement.</span>
            <button type="button" onClick={() => nudge(-1)} aria-label="Rotate flask left" className="grid h-9 w-9 place-items-center rounded-md border border-line text-ink hover:border-accent">
              <ChevronLeft size={17} />
            </button>
            <button type="button" onClick={() => nudge(1)} aria-label="Rotate flask right" className="grid h-9 w-9 place-items-center rounded-md border border-line text-ink hover:border-accent">
              <ChevronRight size={17} />
            </button>
            <button type="button" onClick={reset} aria-label="Reset flask view" className="grid h-9 w-9 place-items-center rounded-md border border-line text-ink hover:border-accent">
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
