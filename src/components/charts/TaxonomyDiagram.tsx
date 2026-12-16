/**
 * Figure 2 of the research paper: the taxonomy of poisoned skills, rebuilt as an accessible,
 * responsive tree. Structure and labels come from src/data/taxonomy.ts (transcribed verbatim).
 *
 * Desktop: root → six category columns → subcategory lists, with drawn connectors as in the paper.
 * Smaller screens: the same tree, stacked as cards (connectors simplified).
 */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { TAXONOMY } from '../../data/taxonomy';
import { CategoryIcon } from '../research/CategoryIcon';
import { datasetUrl } from '../../utils/urlState';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';

const LINE = 'bg-line-strong group-hover/branch:bg-accent group-focus-within/branch:bg-accent transition-colors';

export function TaxonomyDiagram() {
  const root = useRef<HTMLElement>(null);
  const total = TAXONOMY.categories.reduce((a, c) => a + c.subcategories.length, 0);
  const last = TAXONOMY.categories.length - 1;

  // Draw the tree once when it first scrolls into view: root, rail, stems, categories, then leaves.
  useEffect(() => {
    const el = root.current;
    if (!el || isReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const q = (s: string) => el.querySelectorAll(s);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const tl = gsap.timeline({ defaults: { ease: EASE.out } });
        tl.fromTo(q('[data-tx="root"]'), { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: 0.4, clearProps: 'transform,opacity' });
        tl.fromTo(q('[data-tx="trunk"]'), { scaleY: 0 }, { scaleY: 1, duration: 0.2, transformOrigin: 'top', clearProps: 'transform' }, '-=0.1');
        tl.fromTo(q('[data-tx="rail"]'), { scaleX: 0 }, { scaleX: 1, duration: 0.5, transformOrigin: 'center', clearProps: 'transform' }, '-=0.02');
        tl.fromTo(q('[data-tx="stem"]'), { scaleY: 0 }, { scaleY: 1, duration: 0.22, transformOrigin: 'top', stagger: 0.04, clearProps: 'transform' }, '-=0.15');
        tl.fromTo(q('[data-tx="cat"]'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, clearProps: 'transform,opacity' }, '-=0.15');
        tl.fromTo(q('[data-tx="leaf"]'), { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.32, stagger: 0.018, clearProps: 'transform,opacity' }, '-=0.25');
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={root} aria-labelledby="taxonomy-title" className="min-w-0 rounded-[var(--radius-lg)] border border-line bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-5 pb-3.5 pt-4 sm:px-6">
        <div className="min-w-0">
          <div className="t-num mb-1 text-[11.5px] text-muted">Figure {TAXONOMY.figure}</div>
          <h3 id="taxonomy-title" className="t-ui text-[16.5px] font-bold leading-snug text-ink">
            {TAXONOMY.title}
          </h3>
          <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-body">
            {TAXONOMY.categories.length} security categories and {total} subcategories used to categorise the risks found in the manual review. Select a category to open its records.
          </p>
        </div>
        <span className="t-ui inline-flex shrink-0 items-center rounded-[4px] border border-line px-2 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          {TAXONOMY.source} · Figure {TAXONOMY.figure}
        </span>
      </header>

      <div className="px-5 pb-6 pt-6 sm:px-6 [--gap:12px]">
        {/* Root */}
        <div className="flex flex-col items-center">
          <div data-tx="root" className="t-ui rounded-md border border-ink/70 bg-surface px-5 py-2.5 text-center text-[14px] font-bold text-ink shadow-[var(--shadow-sm)]">
            {TAXONOMY.title}
          </div>
          <span data-tx="trunk" aria-hidden="true" className="hidden h-5 w-px bg-line-strong xl:block" />
        </div>

        <ul aria-label={`${TAXONOMY.title}: ${TAXONOMY.categories.length} categories`} className="mt-5 grid grid-cols-1 gap-[var(--gap)] sm:grid-cols-2 lg:grid-cols-3 xl:mt-0 xl:grid-cols-6">
          {TAXONOMY.categories.map((c, i) => (
            <li key={c.name} className="group/branch relative flex min-w-0 flex-col xl:pt-6">
              {/* Rail segment across this column (desktop), meeting its neighbours in the gaps. */}
              <span
                data-tx="rail"
                aria-hidden="true"
                className="absolute top-0 hidden h-px bg-line-strong xl:block"
                style={{ left: i === 0 ? '50%' : 'calc(var(--gap) / -2)', right: i === last ? '50%' : 'calc(var(--gap) / -2)' }}
              />
              {/* Stem from the rail down to the category, with an arrowhead. */}
              <span data-tx="stem" aria-hidden="true" className={`absolute left-1/2 top-0 hidden h-6 w-px -translate-x-1/2 xl:block ${LINE}`} />
              <span aria-hidden="true" className="absolute left-1/2 top-[18px] hidden -translate-x-1/2 border-x-[4px] border-t-[6px] border-x-transparent border-t-line-strong transition-colors group-hover/branch:border-t-accent group-focus-within/branch:border-t-accent xl:block" />

              <Link
                data-tx="cat"
                to={datasetUrl('manual', { categories: [c.name] })}
                aria-label={`${c.name}: ${c.subcategories.length} subcategories. Open manual investigation records in this category.`}
                className="group/cat flex min-h-[76px] items-start xl:min-h-[7.6rem] 2xl:min-h-[6.4rem] gap-2.5 rounded-md border border-line-strong bg-surface px-3 py-2.5 shadow-[var(--shadow-sm)] transition-colors hover:border-accent focus-visible:border-accent"
              >
                <CategoryIcon category={c.name} size={18} className="mt-0.5 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="t-ui block text-[13.5px] font-bold leading-snug text-ink">{c.name}</span>
                  <span className="mt-1 flex items-center gap-1 whitespace-nowrap text-[12px] text-muted group-hover/cat:text-accent">
                    {c.subcategories.length} subcategories <ArrowRight size={12} aria-hidden="true" className="transition-transform group-hover/cat:translate-x-0.5" />
                  </span>
                </span>
              </Link>

              {/* Subcategories: a left rail with an arrow into each item, as in the paper. */}
              <ul aria-label={`Subcategories of ${c.name}`} className="relative ml-3 mt-2 space-y-2 pl-5">
                {c.subcategories.map((s, j) => {
                  const isLast = j === c.subcategories.length - 1;
                  return (
                    <li key={s} data-tx="leaf" className="relative">
                      <span aria-hidden="true" className={`absolute -left-5 top-[-8px] w-px ${LINE}`} style={{ height: isLast ? 'calc(50% + 8px)' : 'calc(100% + 8px)' }} />
                      <span aria-hidden="true" className={`absolute -left-5 top-1/2 h-px w-[14px] ${LINE}`} />
                      <span aria-hidden="true" className="absolute -left-[7px] top-1/2 -translate-y-1/2 border-y-[4px] border-l-[6px] border-y-transparent border-l-line-strong transition-colors group-hover/branch:border-l-accent group-focus-within/branch:border-l-accent" />
                      <span className="block rounded-[5px] border border-line bg-bg px-2.5 py-1.5 text-center text-[12.5px] leading-snug text-body">{s}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <p className="border-t border-line px-5 py-3 text-[12.5px] leading-relaxed text-muted sm:px-6">
        Reproduced from the research paper. Category names match the security categories recorded in the datasets; subcategories are shown as published and are not recorded per skill in the
        supplied files.
      </p>
    </figure>
  );
}
