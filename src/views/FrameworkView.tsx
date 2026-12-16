import { useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import type { ClassificationKey, FlaggedRecord, ManualRecord } from '../types/research';
import { CLASSIFICATION_META } from '../data/config';
import { classificationDistribution, formatPct } from '../data/stats';
import { useData } from '../store/data';
import { EditorialPage } from '../components/research/EditorialPage';
import { ClassDot } from '../components/research/ClassDot';
import { CategoryIcon } from '../components/research/CategoryIcon';
import { SectionTabs } from '../components/research/SectionTabs';
import { TaxonomyDiagram } from '../components/charts/TaxonomyDiagram';
import { datasetUrl } from '../utils/urlState';
import { gsap, EASE, isReducedMotion } from '../animation/motion';

/** How each classification is recorded in the source data (provenance, not a definition). */
const RECORDING: Record<Exclude<ClassificationKey, 'conflicting' | 'unclassified'>, { source: string; scope: string }> = {
  poisoning: { source: 'The “Poison?” indicator column is TRUE and the other two indicators are FALSE.', scope: 'Manual investigation only.' },
  conditional: { source: 'The “Conditional Risk” indicator column is TRUE and the other two indicators are FALSE.', scope: 'Manual investigation only.' },
  'not-poisoning': { source: 'The “Not Poison” indicator column is TRUE and the other two indicators are FALSE.', scope: 'Manual investigation only.' },
  flagged: { source: 'Every record in the flagged dataset. It is a research status, not a classification outcome.', scope: 'Flagged dataset only. Not a confirmed classification.' },
};

export default function FrameworkView() {
  const manual = useData((s) => s.manual);
  const flagged = useData((s) => s.flagged);
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const openCat = sp.get('category');

  useEffect(() => {
    void useData.getState().loadAll();
  }, []);

  const dist = useMemo(() => classificationDistribution(manual.records as ManualRecord[]), [manual.records]);
  const categories = useMemo(() => {
    const m = new Map<string, { manual: number; byClass: Record<string, number>; flagged: number; reasons: Map<string, number> }>();
    const get = (c: string) => {
      let v = m.get(c);
      if (!v) m.set(c, (v = { manual: 0, byClass: {}, flagged: 0, reasons: new Map() }));
      return v;
    };
    for (const r of manual.records as ManualRecord[])
      for (const c of r.categories) {
        const v = get(c);
        v.manual++;
        v.byClass[r.classification] = (v.byClass[r.classification] ?? 0) + 1;
      }
    for (const r of flagged.records as FlaggedRecord[]) {
      if (!r.category) continue;
      const v = get(r.category);
      v.flagged++;
      for (const x of r.reasons) v.reasons.set(x, (v.reasons.get(x) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1].manual + b[1].flagged - (a[1].manual + a[1].flagged));
  }, [manual.records, flagged.records]);

  const ready = manual.status === 'ready' && flagged.status === 'ready';

  return (
    <EditorialPage
      eyebrow="Research findings / Classification framework"
      title={['Understanding the', 'classifications.']}
      lede="The manual investigation records one of three classifications for each skill. The flagged dataset carries a separate, neutral research status."
      aside={<SectionTabs />}
    >
      <div className="mb-10 rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-4 text-[14.5px] leading-relaxed text-body">
        Formal definitions of each classification and security category will appear here once approved by the research team. Until then, this page describes how each value is <em>recorded in the source data</em> and reports counts computed from the loaded datasets. Nothing on this page redefines the research criteria.
      </div>

      <section aria-labelledby="cls-heading">
        <h2 id="cls-heading" className="t-ui text-[13px] font-bold uppercase tracking-[0.1em] text-ink">
          Classifications
        </h2>
        <div className="mt-4 grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line md:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(RECORDING) as (keyof typeof RECORDING)[]).map((k) => {
            const n = k === 'flagged' ? flagged.records.length : dist[k];
            const d = k === 'flagged' ? null : manual.records.length;
            return (
              <article key={k} className="flex flex-col bg-surface p-5">
                <div className="flex items-center gap-2.5">
                  <ClassDot value={k} className="!h-[9px] !w-[9px]" />
                  <h3 className="t-ui text-[17px] font-bold text-ink">{CLASSIFICATION_META[k].label}</h3>
                </div>
                <p className="mt-3 text-[14px] leading-relaxed text-body">{RECORDING[k].source}</p>
                <p className="mt-2 text-[12.5px] text-muted">{RECORDING[k].scope}</p>
                <div className="mt-auto pt-5">
                  {ready && (
                    <p className="flex items-baseline gap-2">
                      <span className="t-num text-[28px] text-ink">{n.toLocaleString('en-US')}</span>
                      <span className="text-[12.5px] text-muted">{d ? `records · ${formatPct(n, d)} of ${d} reviewed` : 'records flagged for review'}</span>
                    </p>
                  )}
                  <Link to={k === 'flagged' ? '/flagged' : datasetUrl('manual', { classifications: [k] })} className="t-ui mt-2 inline-flex items-center gap-1 text-[13.5px] font-semibold text-accent hover:text-accent-strong">
                    Explore records <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
        {(dist.conflicting > 0 || dist.unclassified > 0) && (
          <p className="mt-3 text-[13px] text-muted">
            Records with conflicting indicators: <span className="t-num">{dist.conflicting}</span>. Records with no true indicator: <span className="t-num">{dist.unclassified}</span>.
          </p>
        )}
      </section>

      <section aria-labelledby="taxonomy-heading" className="mt-16">
        <h2 id="taxonomy-heading" className="t-ui text-[13px] font-bold uppercase tracking-[0.1em] text-ink">
          Taxonomy
        </h2>
        <div className="mt-4">
          <TaxonomyDiagram />
        </div>
      </section>

      <section aria-labelledby="cat-heading" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="cat-heading" className="t-ui text-[13px] font-bold uppercase tracking-[0.1em] text-ink">
              Security categories
            </h2>
            <p className="mt-2 max-w-[70ch] text-[14.5px] text-body">Category labels are taken verbatim from the datasets. A manually investigated record may carry several categories; each flagged record carries one.</p>
          </div>
        </div>
        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
          {categories.map(([name, v]) => (
            <CategoryRow
              key={name}
              name={name}
              v={v}
              manualTotal={manual.records.length}
              flaggedTotal={flagged.records.length}
              open={openCat === name}
              onToggle={() => {
                const next = new URLSearchParams(sp);
                if (openCat === name) next.delete('category');
                else next.set('category', name);
                setSp(next, { replace: true });
              }}
              onExplore={(ds) => navigate(datasetUrl(ds, { categories: [name] }))}
            />
          ))}
        </ul>
      </section>
    </EditorialPage>
  );
}

function CategoryRow({ name, v, open, onToggle, onExplore, manualTotal, flaggedTotal }: { name: string; v: { manual: number; byClass: Record<string, number>; flagged: number; reasons: Map<string, number> }; open: boolean; onToggle: () => void; onExplore: (d: 'manual' | 'flagged') => void; manualTotal: number; flaggedTotal: number }) {
  const body = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!body.current) return;
    const reduce = isReducedMotion();
    if (open) {
      gsap.fromTo(body.current, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: reduce ? 0 : 0.42, ease: EASE.out });
      gsap.to(icon.current, { scale: 1.08, color: 'var(--c-accent)', duration: 0.25 });
      body.current.parentElement?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    } else gsap.to(icon.current, { scale: 1, color: 'var(--c-muted)', duration: 0.25 });
  }, [open]);
  const reasons = [...v.reasons.entries()].sort((a, b) => b[1] - a[1]);
  const id = `cat-${name.replace(/\W+/g, '-')}`;
  return (
    <li>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className={`flex w-full items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-selected/60 ${open ? 'bg-selected/60' : ''}`}>
        <span ref={icon} className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-line text-muted">
          <CategoryIcon category={name} size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`t-ui block text-[16px] font-bold ${open ? 'text-accent-strong' : 'text-ink'}`}>{name}</span>
          <span className="mt-0.5 block text-[13px] text-muted">
            <span className="t-num">{v.manual}</span> manual records · <span className="t-num">{v.flagged.toLocaleString('en-US')}</span> flagged records
          </span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-muted transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div ref={body} id={id} className="overflow-hidden">
          <div className="grid gap-8 px-5 pb-6 pt-2 lg:grid-cols-2 lg:pl-[76px]">
            <div>
              <p className="t-eyebrow">Manual investigation</p>
              {v.manual ? (
                <>
                  <p className="mt-2 text-[14px] text-body">
                    Carried by <span className="t-num text-ink">{v.manual}</span> of <span className="t-num">{manualTotal}</span> reviewed records ({formatPct(v.manual, manualTotal)}).
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {(['poisoning', 'conditional', 'not-poisoning', 'conflicting', 'unclassified'] as const)
                      .filter((k) => v.byClass[k])
                      .map((k) => (
                        <li key={k} className="flex items-center justify-between gap-3 text-[13.5px]">
                          <span className="inline-flex items-center gap-2 text-body">
                            <ClassDot value={k} /> {CLASSIFICATION_META[k].label}
                          </span>
                          <span className="t-num text-ink">{v.byClass[k]}</span>
                        </li>
                      ))}
                  </ul>
                  <button type="button" onClick={() => onExplore('manual')} className="t-ui mt-4 inline-flex items-center gap-1 text-[13.5px] font-semibold text-accent hover:text-accent-strong">
                    Explore {v.manual} manual records <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <p className="mt-2 text-[14px] text-muted">Not recorded in the manual investigation.</p>
              )}
            </div>
            <div>
              <p className="t-eyebrow">Flagged dataset</p>
              {v.flagged ? (
                <>
                  <p className="mt-2 text-[14px] text-body">
                    <span className="t-num text-ink">{v.flagged.toLocaleString('en-US')}</span> of <span className="t-num">{flaggedTotal.toLocaleString('en-US')}</span> flagged records ({formatPct(v.flagged, flaggedTotal)}). Reasons for flagging recorded with this category:
                  </p>
                  <ul className="mt-3 space-y-1.5">
                    {reasons.slice(0, 8).map(([r, n]) => (
                      <li key={r} className="flex items-start justify-between gap-3 text-[13.5px]">
                        <span className="text-body">{r}</span>
                        <span className="t-num shrink-0 text-ink">{n.toLocaleString('en-US')}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[12px] text-muted">A record may list several reasons, so reason counts can exceed the record count.</p>
                  <button type="button" onClick={() => onExplore('flagged')} className="t-ui mt-4 inline-flex items-center gap-1 text-[13.5px] font-semibold text-accent hover:text-accent-strong">
                    Explore {v.flagged.toLocaleString('en-US')} flagged records <ArrowRight size={14} />
                  </button>
                </>
              ) : (
                <p className="mt-2 text-[14px] text-muted">Not used as a flagged category.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
