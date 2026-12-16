import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { FlaggedRecord, ManualRecord } from '../types/research';
import { classificationDistribution, uniqueRepositories } from '../data/stats';
import { useData } from '../store/data';
import { useMedia } from '../hooks/useMedia';
import { EditorialPage, Pending } from '../components/research/EditorialPage';
import { AnimatedNumber } from '../components/research/AnimatedNumber';
import { gsap, EASE, isReducedMotion } from '../animation/motion';
import { emitAnimation } from '../animation/events';
import { StudyOverviewFigure } from '../components/charts/StudyOverviewFigure';

interface Fact {
  value?: number;
  suffix?: string;
  text: ReactNode;
}
interface Stage {
  title: string;
  facts: Fact[];
  procedure: ReactNode | null;
  link?: { to: string; label: string };
}

export default function MethodologyView() {
  const manual = useData((s) => s.manual);
  const flagged = useData((s) => s.flagged);
  const manifest = useData((s) => s.manifest);
  const [active, setActive] = useState(0);
  const horizontal = useMedia('(min-width: 1024px)');
  const timeline = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void useData.getState().loadAll();
    emitAnimation('SHOW_METHODOLOGY');
  }, []);

  const stages = useMemo<Stage[]>(() => {
    const m = manual.records as ManualRecord[];
    const f = flagged.records as FlaggedRecord[];
    const dist = classificationDistribution(m);
    const withFindings = m.filter((r) => r.findings.trim()).length;
    const flaggedIds = new Set(f.map((r) => r.id)).size;
    const flaggedLinks = new Set(f.map((r) => r.link)).size;
    const intendedManual = manifest?.datasets.manual.intendedCount;
    const intendedFlagged = manifest?.datasets.flagged.intendedCount;
    return [
      {
        title: 'Dataset collection',
        facts: [
          { value: uniqueRepositories(f), text: 'distinct GitHub repositories are referenced by the flagged dataset.' },
          { value: f.length, text: 'flagged records are available in the supplied file.' },
        ],
        procedure: null,
      },
      {
        title: 'Initial preparation',
        facts: [{ text: 'Each flagged record provides a skill identifier, skill name, repository, skill path, category, reason for flagging and source link.' }],
        procedure: null,
      },
      {
        title: 'Duplicate removal',
        facts: [
          { value: flaggedIds, text: 'distinct skill identifiers across the flagged records.' },
          { value: flaggedLinks, text: 'distinct source links across the flagged records.' },
        ],
        procedure: null,
      },
      { title: 'Repository availability checks', facts: [], procedure: null },
      {
        title: 'Sample selection',
        facts: [
          { value: m.length, text: <>manually investigated records are in the supplied file{intendedManual && intendedManual !== m.length ? <> (the research team's intended collection is <span className="t-num">{intendedManual}</span>)</> : null}.</> },
          { text: 'The manual collection is a random sample of the eligible flagged skills (see the study overview above). It is not presented as an estimate of how common poisoning is across all agent skills.' },
        ],
        procedure: null,
      },
      {
        title: 'Manual investigation',
        facts: [
          { value: withFindings, text: <>of <span className="t-num">{m.length}</span> manual records include written investigation findings.</> },
          { text: 'Skills were examined through static inspection of their source material. They were not executed in an experimental environment.' },
        ],
        procedure: null,
        link: { to: '/manual', label: 'Open the manual investigation' },
      },
      {
        title: 'Classification',
        facts: [
          { text: 'Each record carries three indicator columns — “Poison?”, “Not Poison”, “Conditional Risk” — from which its classification is derived.' },
          { value: dist.poisoning, text: 'records classified as poisoning.' },
          { value: dist.conditional, text: 'records classified as conditional risk.' },
          { value: dist['not-poisoning'], text: 'records classified as not poisoning.' },
          { value: dist.conflicting + dist.unclassified, text: 'records with conflicting or missing indicators.' },
        ],
        procedure: null,
        link: { to: '/framework', label: 'View the classification framework' },
      },
      {
        title: 'Research findings',
        facts: [{ text: 'Distributions of classifications, categories and repositories are computed directly from the loaded datasets.' }, ...(intendedFlagged && intendedFlagged !== f.length ? [{ text: <>The flagged collection's intended size is <span className="t-num">{intendedFlagged.toLocaleString('en-US')}</span>; <span className="t-num">{f.length.toLocaleString('en-US')}</span> records are present in the supplied file and only those are shown.</> }] : [])],
        procedure: null,
        link: { to: '/findings', label: 'Explore the research findings' },
      },
    ];
  }, [manual.records, flagged.records, manifest]);

  // Timeline entrance: line draws, markers appear.
  useLayoutEffect(() => {
    const el = timeline.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      if (isReducedMotion()) return;
      gsap.fromTo('[data-tl-line]', { scaleX: horizontal ? 0 : 1, scaleY: horizontal ? 1 : 0 }, { scaleX: 1, scaleY: 1, duration: 1.0, ease: EASE.inOut, delay: 0.25 });
      gsap.fromTo('[data-tl-marker]', { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, delay: 0.4, ease: EASE.out, clearProps: 'transform,opacity' });
    }, el);
    return () => ctx.revert();
  }, [horizontal]);

  // Indicator + detail transition on stage change.
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = timeline.current;
    const ind = el?.querySelector<HTMLElement>('[data-tl-indicator]');
    const btn = el?.querySelector<HTMLElement>(`[data-tl-index="${active}"] [data-tl-dot]`);
    if (ind && btn && el) {
      const er = el.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const vars = { x: br.left - er.left + br.width / 2 - 24, y: br.top - er.top + br.height / 2 - 24, opacity: 1 };
      if (first.current || isReducedMotion()) gsap.set(ind, vars);
      else gsap.to(ind, { ...vars, duration: 0.5, ease: EASE.out });
    }
    if (detail.current && !first.current) gsap.fromTo(detail.current.querySelectorAll('[data-d]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: isReducedMotion() ? 0.01 : 0.3, stagger: 0.04, ease: EASE.out });
    first.current = false;
  }, [active, horizontal]);

  const stage = stages[active];

  return (
    <EditorialPage
      eyebrow="Methodology"
      title={['From collection to', 'investigation.']}
      lede="How the research collections were assembled and examined. Each stage lists what can be verified directly from the supplied datasets; procedural descriptions are added only from approved research documentation."
      wide
    >
      <section aria-labelledby="overview-heading" className="mb-20">
        <h2 id="overview-heading" className="t-ui text-[13px] font-bold uppercase tracking-[0.1em] text-ink">
          Overview
        </h2>
        <div className="mt-4">
          <StudyOverviewFigure />
        </div>
      </section>

      <h2 className="t-ui mb-6 text-[13px] font-bold uppercase tracking-[0.1em] text-ink">Stages in the supplied data</h2>
      <div ref={timeline} className="relative">
        <ol className={`relative ${horizontal ? 'grid grid-cols-8 gap-2' : 'flex flex-col gap-1 pl-2'}`} aria-label="Methodology stages">
          <span data-tl-line aria-hidden="true" className={`absolute bg-line-strong ${horizontal ? 'left-[6%] right-[6%] top-[19px] h-px origin-left' : 'bottom-4 left-[19px] top-4 w-px origin-top'}`} />
          {stages.map((s, i) => (
            <li key={s.title} data-tl-index={i} data-tl-marker>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-current={active === i ? 'step' : undefined}
                onKeyDown={(e) => {
                  const nextKey = horizontal ? 'ArrowRight' : 'ArrowDown';
                  const prevKey = horizontal ? 'ArrowLeft' : 'ArrowUp';
                  if (e.key === nextKey || e.key === prevKey) {
                    e.preventDefault();
                    const n = Math.max(0, Math.min(stages.length - 1, i + (e.key === nextKey ? 1 : -1)));
                    setActive(n);
                    (timeline.current?.querySelector(`[data-tl-index="${n}"] button`) as HTMLElement | null)?.focus();
                  }
                }}
                className={`group flex w-full gap-3 rounded-md text-left ${horizontal ? 'flex-col items-center px-1 pb-2 text-center' : 'items-center py-2'}`}
              >
                <span data-tl-dot className={`relative z-[1] grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border bg-surface transition-colors ${active === i ? 'border-accent' : 'border-line-strong group-hover:border-accent/60'}`}>
                  <span className={`t-num text-[12.5px] ${active === i ? 'text-accent' : 'text-muted'}`}>{String(i + 1).padStart(2, '0')}</span>
                </span>
                <span className={`t-ui text-[13.5px] font-semibold leading-snug ${active === i ? 'text-ink' : 'text-muted group-hover:text-ink'}`}>{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <span data-tl-indicator aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-0 h-[48px] w-[48px] rounded-full border border-accent/40 bg-selected" style={{ opacity: 0 }} />
      </div>

      <div ref={detail} className="mt-10 grid grid-cols-12 gap-6 border-t border-line pt-8" aria-live="polite">
        <div className="col-span-12 lg:col-span-4">
          <p data-d className="t-num text-[13px] text-muted">
            Stage {String(active + 1).padStart(2, '0')} / {String(stages.length).padStart(2, '0')}
          </p>
          <h2 data-d className="t-section mt-2 !text-[clamp(1.8rem,2.6vw,2.5rem)]">
            {stage.title}
          </h2>
          {stage.link && (
            <Link data-d to={stage.link.to} className="t-ui mt-4 inline-flex items-center gap-1 text-[14px] font-semibold text-accent hover:text-accent-strong">
              {stage.link.label} <ArrowRight size={15} />
            </Link>
          )}
        </div>
        <div className="col-span-12 lg:col-span-8">
          <h3 data-d className="t-eyebrow">
            Verified in the supplied data
          </h3>
          {stage.facts.length ? (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {stage.facts.map((f, i) => (
                <li key={i} data-d className="flex items-baseline gap-4 py-3.5">
                  {f.value !== undefined ? <AnimatedNumber value={f.value} countUpOnMount className="w-[84px] shrink-0 text-[26px] text-ink" /> : <span className="w-[84px] shrink-0 text-[13px] text-muted">—</span>}
                  <span className="text-[15.5px] leading-relaxed text-body">{f.text}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p data-d className="mt-3 text-[15px] text-muted">
              No figures for this stage can be derived from the supplied datasets.
            </p>
          )}
          <h3 data-d className="t-eyebrow mt-8">
            Procedure
          </h3>
          <div data-d className="mt-3">
            {stage.procedure ?? <Pending>Awaiting approved methodology documentation from the research team.</Pending>}
          </div>
        </div>
      </div>

      <section aria-labelledby="limits" className="mt-24 grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-4">
          <p className="t-eyebrow">Research limitations</p>
          <h2 id="limits" className="t-section mt-3 !text-[clamp(1.9rem,3vw,2.8rem)]">
            Understanding the limitations.
          </h2>
        </div>
        <div className="col-span-12 lg:col-span-8">
          <p className="font-display text-[20px] leading-[1.5] text-ink">The investigation did not execute the examined skills in an experimental environment.</p>
          <p className="mt-4 text-[16px] leading-relaxed text-body">
            Classifications are based on repository content and static inspection of skill source material. They may therefore be subject to uncertainty or misclassification. No finding on this site should be read as a harmful behavior that was experimentally reproduced or independently confirmed.
          </p>
          <dl className="mt-8 grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-2">
            {[
              ['Potential harmful behavior', 'Behavior that the source material describes or instructs, and that could compromise a system if followed. Potential, not demonstrated.'],
              ['Manual static investigation', 'A researcher read the skill source material and recorded findings and a classification. Nothing was run.'],
              ['Flagged instances', 'Records identified for further review, each with a recorded reason. Not confirmed classifications.'],
              ['Experimentally verified behavior', 'None is documented in the supplied research materials.'],
            ].map(([t, d]) => (
              <div key={t} className="bg-surface p-5">
                <dt className="t-ui text-[15px] font-bold text-ink">{t}</dt>
                <dd className="mt-2 text-[14.5px] leading-relaxed text-body">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="counting" className="mt-24 grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-4">
          <p className="t-eyebrow">Statistical integrity</p>
          <h2 id="counting" className="t-ui mt-3 text-[24px] font-bold tracking-[-0.02em] text-ink">
            How figures are counted
          </h2>
        </div>
        <div className="col-span-12 lg:col-span-8">
          <ul className="space-y-3 text-[15px] leading-relaxed text-body">
            <li>
              <strong className="font-semibold text-ink">Records</strong> are rows in a dataset: one per manually investigated or flagged instance. Summary rows and columns in the source spreadsheet are not counted as records.
            </li>
            <li>
              <strong className="font-semibold text-ink">Category occurrences</strong> count one per record–category pair. A manual record may carry several categories, so category counts can sum to more than the number of records, and category percentages can exceed 100% when added together.
            </li>
            <li>
              <strong className="font-semibold text-ink">Percentages</strong> always state their denominator. Classification percentages use all reviewed manual records.
            </li>
            <li>
              <strong className="font-semibold text-ink">The two collections</strong> are kept separate. They are not assumed to be mutually exclusive, and records are never matched across them without a documented matching process.
            </li>
            <li>
              <strong className="font-semibold text-ink">Repositories</strong> for manual records are derived from each record's GitHub source link; flagged records state their repository directly.
            </li>
          </ul>
        </div>
      </section>
    </EditorialPage>
  );
}
