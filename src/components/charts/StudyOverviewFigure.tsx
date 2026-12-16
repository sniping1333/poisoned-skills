/**
 * The research team's study-overview figure (skill screening → sample selection → manual review →
 * risk analysis), rebuilt as an accessible, responsive figure. Labels and counts come verbatim from
 * src/data/methodology.ts.
 *
 * ≥1024px: each phase is a left-to-right row, as in the original drawing.
 * Smaller screens: the same flow stacked top-to-bottom.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, ChevronDown, Database, Filter, ListTree, Shuffle, Users } from 'lucide-react';
import { STUDY_OVERVIEW as S } from '../../data/methodology';
import { ClassDot } from '../research/ClassDot';
import { datasetUrl } from '../../utils/urlState';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';

const fmt = (n: number) => n.toLocaleString('en-US');

/** A flow arrow: vertical on small screens, horizontal from lg. The label is read in order by screen readers. */
function Arrow({ label, icon, className = '' }: { label?: string; icon?: ReactNode; className?: string }) {
  return (
    <div data-ov="arrow" className={`flex shrink-0 items-center justify-center gap-3 py-1.5 lg:flex-col lg:gap-1.5 lg:py-0 ${className}`}>
      <span aria-hidden="true" className="relative block h-8 w-px bg-line-strong lg:order-2 lg:h-px lg:w-full" data-ov-line>
        <span className="absolute -bottom-px left-1/2 -translate-x-1/2 border-x-[4px] border-t-[6px] border-x-transparent border-t-line-strong lg:hidden" />
        <span className="absolute -right-px top-1/2 hidden -translate-y-1/2 border-y-[4px] border-l-[6px] border-y-transparent border-l-line-strong lg:block" />
      </span>
      {label && (
        <span className="flex max-w-[22ch] items-center gap-1.5 text-[12.5px] leading-snug text-muted lg:order-1 lg:max-w-[13ch] lg:flex-col lg:gap-1 lg:text-center">
          {icon}
          {label}
        </span>
      )}
    </div>
  );
}

function Node({ children, dark, className = '' }: { children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <div
      data-ov="node"
      className={`flex flex-col items-center justify-center rounded-md border px-4 py-3.5 text-center shadow-[var(--shadow-sm)] ${
        dark ? 'border-ink bg-ink text-surface' : 'border-line-strong bg-surface text-ink'
      } ${className}`}
    >
      {children}
    </div>
  );
}

const Big = ({ children }: { children: ReactNode }) => <span className="t-ui block whitespace-nowrap text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums">{children}</span>;
const Small = ({ children, dark }: { children: ReactNode; dark?: boolean }) => (
  <span className={`mt-1.5 block text-[12.5px] leading-snug ${dark ? 'text-surface/80' : 'text-muted'}`}>{children}</span>
);

function PhaseHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h4 id={id} data-ov="node" className="t-ui mb-4 text-[13px] font-bold uppercase tracking-[0.08em] text-ink">
      {children}
    </h4>
  );
}

/** Grey grouping panel, as in the original figure. */
function Group({ heading, icon, children, className = '' }: { heading?: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div data-ov="node" className={`rounded-lg border border-line-strong bg-bg p-3 ${className}`}>
      {heading && (
        <p className="t-ui mb-2.5 flex items-center gap-2 px-1 text-[13px] font-bold text-ink">
          {icon}
          {heading}
        </p>
      )}
      {children}
    </div>
  );
}

export function StudyOverviewFigure() {
  const root = useRef<HTMLElement>(null);
  const c = S.collection;
  const r = S.review;
  const cls = r.classification;

  // Reveal once in view: phases, nodes and arrows in reading order.
  useEffect(() => {
    const el = root.current;
    if (!el || isReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const items = el.querySelectorAll('[data-ov]');
        gsap.fromTo(items, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.42, stagger: 0.045, ease: EASE.out, clearProps: 'transform,opacity' });
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={root} aria-labelledby="overview-title" className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-5 pb-3.5 pt-4 sm:px-6">
        <div className="min-w-0">
          <h3 id="overview-title" className="t-ui text-[16.5px] font-bold leading-snug text-ink">
            Study overview
          </h3>
          <p className="mt-1 max-w-[70ch] text-[14px] leading-relaxed text-body">{S.caption}</p>
        </div>
        <span className="t-ui inline-flex shrink-0 items-center rounded-[4px] border border-line px-2 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          {S.source}
        </span>
      </header>

      <div className="px-5 py-6 sm:px-6">
        {/* ── Step 1 ─────────────────────────────────────────────── */}
        <section aria-labelledby="overview-step1">
          <PhaseHeading id="overview-step1">{c.heading}</PhaseHeading>
          <div className="flex flex-col items-stretch lg:flex-row lg:items-start">
            <Node dark className="lg:mt-px lg:min-h-[130px] lg:w-[140px]">
              <Database size={18} aria-hidden="true" className="mb-1.5 opacity-80" />
              <span className="t-ui block text-[13.5px] font-bold">{c.source.name}</span>
              <span className="t-ui mt-1 block whitespace-nowrap text-[20px] font-bold leading-tight tabular-nums">{c.source.size}</span>
              <Small dark>{c.source.unit}</Small>
            </Node>

            <Arrow label={c.screening} className="lg:w-[118px] lg:px-2 lg:pt-[30px]" />

            <div className="min-w-0 lg:flex-1">
              <Group>
                <div className="flex flex-col items-stretch sm:flex-row sm:items-center">
                  <Link
                    to={datasetUrl('flagged', {})}
                    aria-label={`${fmt(c.flagged.skills)} flagged skills from ${fmt(c.flagged.repositories)} repositories. Open the flagged dataset.`}
                    className="group/fl rounded-md focus-visible:outline-offset-2 sm:flex-1"
                  >
                    <Node dark className="h-full transition-transform group-hover/fl:-translate-y-0.5">
                      <Big>{fmt(c.flagged.skills)}</Big>
                      <Small dark>flagged skills from {fmt(c.flagged.repositories)} repositories</Small>
                      <span className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-surface/80 group-hover/fl:text-surface">
                        Open dataset <ArrowRight size={12} aria-hidden="true" />
                      </span>
                    </Node>
                  </Link>
                  <div data-ov="arrow" className="flex shrink-0 items-center justify-center gap-2 py-2 sm:w-[64px] sm:flex-col sm:py-0" aria-hidden="true">
                    <Filter size={20} className="fill-accent/25 text-accent" />
                  </div>
                  <Node className="sm:flex-1">
                    <Big>{fmt(c.eligible)}</Big>
                    <Small>eligible skills</Small>
                  </Node>
                </div>
              </Group>
              <div data-ov="node" className="mt-2.5 px-1">
                <p className="text-[12.5px] leading-snug text-muted">{c.exclusionSummary}</p>
                <details className="group/ex mt-1.5">
                  <summary className="t-ui inline-flex cursor-pointer list-none items-center gap-1 rounded text-[12.5px] font-semibold text-accent hover:text-accent-strong [&::-webkit-details-marker]:hidden">
                    Exclusion steps <ChevronDown size={13} aria-hidden="true" className="transition-transform group-open/ex:rotate-180" />
                  </summary>
                  <ol className="mt-2 space-y-1.5 border-l border-line-strong pl-3 text-[12.5px] leading-snug">
                    <li className="t-num text-ink">{fmt(c.flagged.skills)} flagged skills</li>
                    {c.exclusions.map((e) => (
                      <li key={e.label}>
                        <span className="text-muted">
                          <span className="t-num">−{fmt(e.removed)}</span> {e.label}
                        </span>
                        <span className="t-num block text-ink">{fmt(e.remaining)} {e.remaining === c.eligible ? 'eligible skills' : 'skills remaining'}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            </div>

            <Arrow label={c.sampling} icon={<Shuffle size={14} aria-hidden="true" />} className="lg:w-[104px] lg:px-2 lg:pt-[38px]" />

            <Node className="lg:mt-px lg:min-h-[130px] lg:w-[140px]">
              <Big>{fmt(c.sample.skills)}</Big>
              <Small>skills from {fmt(c.sample.repositories)} repositories</Small>
            </Node>
          </div>
        </section>

        {/* Step 1 → Step 2 */}
        <div data-ov="arrow" aria-hidden="true" className="flex justify-center py-3 lg:py-4">
          <span className="relative block h-9 w-px bg-line-strong">
            <span className="absolute -bottom-px left-1/2 -translate-x-1/2 border-x-[4px] border-t-[6px] border-x-transparent border-t-line-strong" />
          </span>
        </div>

        {/* ── Step 2 ─────────────────────────────────────────────── */}
        <section aria-labelledby="overview-step2">
          <PhaseHeading id="overview-step2">{r.heading}</PhaseHeading>
          <div className="flex flex-col items-stretch lg:grid lg:grid-cols-[minmax(250px,300px)_48px_minmax(0,1fr)] lg:items-stretch">
            <div className="flex flex-col justify-center">
              <Group heading={cls.heading} icon={<Users size={16} aria-hidden="true" className="text-accent" />}>
                <div className="rounded-md border border-line-strong bg-surface px-4 py-3">
                  <p className="t-ui text-center text-[14px] font-bold text-ink">
                    <span className="t-num">{fmt(cls.included)}</span> skills
                  </p>
                  <ul className="mt-2 space-y-1 text-[13.5px] text-body">
                    <li className="flex items-center gap-2">
                      <ClassDot value="poisoning" /> <span className="t-num text-ink">{fmt(cls.poisoned)}</span> poisoned
                    </li>
                    <li className="flex items-center gap-2">
                      <ClassDot value="conditional" /> <span className="t-num text-ink">{fmt(cls.conditional)}</span> conditional risk
                    </li>
                  </ul>
                </div>
                <div className="mt-2.5 flex items-center gap-2 rounded-md border border-line-strong bg-surface px-4 py-2.5 text-[13.5px] text-body">
                  <ClassDot value="not-poisoning" /> <span className="t-num text-ink">{fmt(cls.notPoisoned)}</span> not poisoned
                </div>
              </Group>
              <p data-ov="node" className="mt-2.5 px-1 text-[12.5px] leading-snug text-muted">
                {cls.agreement}
              </p>
            </div>

            {/* Branch: the 185 skills feed both analyses (desktop elbow; stacked arrow on small screens). */}
            <div aria-hidden="true" data-ov="arrow" className="relative hidden lg:block">
              <span className="absolute left-0 top-1/2 h-px w-1/2 bg-line-strong" />
              <span className="absolute left-1/2 top-1/4 h-1/2 w-px bg-line-strong" />
            </div>
            <Arrow className="lg:hidden" />

            <div className="grid grid-cols-1 gap-y-4 lg:grid-rows-2 lg:gap-y-5">
              {[
                {
                  heading: r.categories.heading,
                  icon: <ListTree size={18} aria-hidden="true" />,
                  body: (
                    <Link to="/framework" className="group/tx flex flex-col rounded focus-visible:outline-offset-2">
                      <span className="t-ui text-[14px] font-semibold text-ink">
                        <span className="t-num">{r.categories.categories}</span> risk categories
                        <br />
                        <span className="t-num">{r.categories.subcategories}</span> subcategories
                      </span>
                      <span className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted group-hover/tx:text-accent">
                        View the taxonomy <ArrowRight size={12} aria-hidden="true" />
                      </span>
                    </Link>
                  ),
                  q: r.questions[0],
                },
                {
                  heading: r.severity.heading,
                  icon: <BarChart3 size={18} aria-hidden="true" />,
                  body: <span className="t-ui text-[14px] font-semibold text-ink">{r.severity.label}</span>,
                  q: r.questions[1],
                },
              ].map((row) => (
                <div key={row.heading} className="relative flex flex-col items-stretch lg:flex-row lg:items-center">
                  {/* Desktop: arrow in from the branch rail. */}
                  <span aria-hidden="true" className="absolute -left-6 top-1/2 hidden h-px w-6 bg-line-strong lg:block">
                    <span className="absolute -right-px top-1/2 -translate-y-1/2 border-y-[4px] border-l-[6px] border-y-transparent border-l-line-strong" />
                  </span>
                  <Group heading={row.heading} className="lg:w-[250px] lg:shrink-0">
                    <div className="flex items-center gap-3 rounded-md border border-line-strong bg-surface px-3.5 py-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-selected text-accent">{row.icon}</span>
                      {row.body}
                    </div>
                  </Group>
                  <Arrow className="lg:w-[44px]" />
                  <div data-ov="node" className="flex min-w-0 flex-1 items-stretch overflow-hidden rounded-lg border border-line-strong bg-bg">
                    <span className="t-ui flex shrink-0 items-center border-r border-line-strong bg-surface px-3 text-[13px] font-bold text-ink">{row.q.id}</span>
                    <p className="px-3.5 py-3 text-[13.5px] leading-snug text-body">{row.q.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </figure>
  );
}
