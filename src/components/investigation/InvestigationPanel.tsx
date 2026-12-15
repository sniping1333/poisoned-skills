import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, Copy, Download, ExternalLink, Info, Link2, Maximize2, Minimize2, ShieldAlert, X } from 'lucide-react';
import type { DatasetKey, FlaggedRecord, ManualRecord, ResearchRecord } from '../../types/research';
import { DATASET_COPY, MISSING, isManual, recordClassification } from '../../data/config';
import { ClassLabel } from '../research/ClassDot';
import { copyText } from '../../utils/clipboard';
import { downloadText, recordsToCsv } from '../../utils/export';
import { useUi } from '../../store/ui';
import { contentIn } from '../../animation/timelines';
import { gsap, isReducedMotion } from '../../animation/motion';
import { emitAnimation } from '../../animation/events';
import { ROUTER_BASENAME } from '../../utils/base';

interface Props {
  dataset: DatasetKey;
  record: ResearchRecord;
  index: number;
  total: number;
  expanded: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleExpand: () => void;
  onApplyCategory: (c: string) => void;
  onApplyReason?: (r: string) => void;
}

function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div data-reveal className="grid grid-cols-[132px_1fr] gap-3 border-b border-line/70 py-2.5 last:border-0">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-[13.5px] text-ink ${mono ? 'font-mono text-[12.5px]' : ''}`}>{children}</dd>
    </div>
  );
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section data-reveal className="border-t border-line pt-5">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h3 className="t-ui text-[13px] font-bold uppercase tracking-[0.08em] text-ink">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function SmallButton({ onClick, icon, children, label }: { onClick: () => void; icon: ReactNode; children?: ReactNode; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="t-ui inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-[12.5px] font-semibold text-accent transition-colors hover:bg-selected hover:text-accent-strong">
      {icon}
      {children}
    </button>
  );
}

export function recordLink(dataset: DatasetKey, id: string): string {
  return `${window.location.origin}${ROUTER_BASENAME}${DATASET_COPY[dataset].route}/${encodeURIComponent(id)}`;
}

/** The research case file. Persistent across record switches; only the content transitions. */
export function InvestigationPanel(props: Props) {
  const { dataset, record, index, total, expanded, onClose, onPrev, onNext, onToggleExpand } = props;
  const contentRef = useRef<HTMLDivElement>(null);
  const prevId = useRef<string | null>(null);
  const manual = isManual(record);
  const copy = DATASET_COPY[dataset];

  // Record switch: short out/in content transition (panel itself stays in place).
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (prevId.current && prevId.current !== record.id) {
      emitAnimation('SWITCH_RECORD', record.id);
      el.scrollTop = 0;
      contentIn(el);
    } else if (!prevId.current) {
      // First open: header, classification, then findings settle in.
      if (!isReducedMotion()) gsap.fromTo(el.querySelectorAll('[data-reveal]'), { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.32, stagger: 0.045, delay: 0.14, ease: 'power3.out', clearProps: 'transform,opacity' });
    }
    prevId.current = record.id;
  }, [record.id]);

  const sourceUrl = record.safeLink;
  const exportOne = () => {
    const ok = downloadText(`poisoned-skills-${dataset}-${record.id}.csv`, recordsToCsv(dataset, [record], true));
    useUi.getState().showToast(ok ? 'Download started: 1 record.' : 'The download could not be started.');
  };

  return (
    <div className="flex h-full flex-col bg-surface">
      {/* Header */}
      <div className="border-b border-line px-5 pb-4 pt-4 lg:px-6">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="t-ui -ml-2 inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[13px] font-semibold text-accent md:hidden">
            <ChevronLeft size={16} /> Back to results
          </button>
          <p className="t-eyebrow hidden md:block">{copy.recordLabel}</p>
          <div className="flex items-center gap-0.5">
            <span className="t-num mr-2 text-[12px] text-muted" aria-live="polite">
              {index >= 0 ? `${index + 1} of ${total.toLocaleString('en-US')}` : 'Not in current results'}
            </span>
            <button type="button" onClick={onPrev} disabled={index <= 0} aria-label="Previous record" className="grid h-8 w-8 place-items-center rounded-[4px] text-ink hover:bg-selected disabled:text-muted disabled:opacity-40">
              <ArrowLeft size={16} />
            </button>
            <button type="button" onClick={onNext} disabled={index < 0 || index >= total - 1} aria-label="Next record" className="grid h-8 w-8 place-items-center rounded-[4px] text-ink hover:bg-selected disabled:text-muted disabled:opacity-40">
              <ArrowRight size={16} />
            </button>
            <button type="button" onClick={onToggleExpand} aria-label={expanded ? 'Collapse investigation panel' : 'Expand investigation panel'} aria-pressed={expanded} className="hidden h-8 w-8 place-items-center rounded-[4px] text-ink hover:bg-selected lg:grid">
              {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button type="button" onClick={onClose} aria-label="Close investigation panel" className="hidden h-8 w-8 place-items-center rounded-[4px] text-ink hover:bg-selected md:grid">
              <X size={17} />
            </button>
          </div>
        </div>
      </div>

      <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 pt-5 scroll-thin lg:px-6">
        <div className={expanded ? 'mx-auto max-w-[760px]' : ''}>
          <div data-reveal>
            <h2 id="investigation-title" className="t-ui break-words text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink lg:text-[26px]">
              {record.skillName.trim() || '(unnamed skill)'}
            </h2>
            <p className="mt-1.5 break-all font-mono text-[12.5px] text-muted">{record.repository ?? 'Repository could not be derived from the source link'}</p>
          </div>
          <div data-reveal className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <ClassLabel value={recordClassification(record)} />
            <span className="text-[13px] text-muted">{manual ? 'Manually reviewed by the research team' : 'Identified for further investigation. Not a confirmed classification.'}</span>
            <span className="t-num text-[12px] text-muted">{manual ? record.id : `skill_id ${record.id}`}</span>
          </div>

          <div className="mt-6 space-y-6">
            {manual ? <ManualBody {...props} record={record} /> : <FlaggedBody {...props} record={record as FlaggedRecord} />}

            <Section title="Source information">
              <dl>
                <Field label="Repository" mono>
                  {record.repository ?? MISSING}
                </Field>
                <Field label={manual ? 'Skill path' : 'Skill path'} mono>
                  {record.path || MISSING}
                </Field>
                <Field label="Original source" mono>
                  {sourceUrl ? <span className="break-all">{record.link}</span> : <span>{record.link ? `${record.link} (not a valid web address; not linked)` : MISSING}</span>}
                </Field>
                <Field label="Source dataset">{copy.title}</Field>
                <Field label={manual ? 'Record identifier' : 'Skill identifier'} mono>
                  {record.id}
                </Field>
              </dl>
              <div className="mt-3 flex items-start gap-2 rounded-[var(--radius)] border border-line bg-bg px-3 py-2.5 text-[12.5px] leading-snug text-body">
                <ShieldAlert size={15} className="mt-[1px] shrink-0 text-conditional" aria-hidden="true" />
                Source repositories may contain potentially unsafe instructions or content.
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {sourceUrl && (
                  <a href={sourceUrl} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" className="t-ui inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-[12.5px] font-semibold text-accent hover:bg-selected hover:text-accent-strong">
                    <ExternalLink size={14} /> View original source
                  </a>
                )}
                {sourceUrl && <SmallButton onClick={() => copyText(sourceUrl)} icon={<Copy size={14} />}>Copy source link</SmallButton>}
                <SmallButton onClick={() => copyText(recordLink(dataset, record.id))} icon={<Link2 size={14} />}>Copy record link</SmallButton>
                <SmallButton onClick={exportOne} icon={<Download size={14} />}>Export record</SmallButton>
              </div>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}

function ManualBody({ record, onApplyCategory }: Props & { record: ManualRecord }) {
  return (
    <>
      <Section title="Investigation findings" action={<SmallButton onClick={() => copyText(record.findings)} icon={<Copy size={14} />} label="Copy investigation findings">Copy</SmallButton>}>
        {record.findings.trim() ? (
          <p className="whitespace-pre-wrap break-words text-[15.5px] leading-[1.7] text-body">{record.findings}</p>
        ) : (
          <p className="text-[14px] text-muted">{MISSING}</p>
        )}
        <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-snug text-muted">
          <Info size={14} className="mt-[1px] shrink-0" aria-hidden="true" />
          Findings are based on static investigation of source material, not execution of the skill. Original wording preserved.
        </p>
      </Section>
      <Section title="Security categories">
        {record.categories.length ? (
          <ul className="flex flex-col gap-1.5">
            {record.categories.map((c) => (
              <li key={c} className="flex items-center justify-between gap-3 rounded-[var(--radius)] border border-line px-3 py-2">
                <span className="text-[14px] text-ink">{c}</span>
                <button type="button" onClick={() => onApplyCategory(c)} className="t-ui shrink-0 text-[12px] font-semibold text-accent hover:text-accent-strong">
                  Filter by category
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-muted">No security category recorded in the source dataset.</p>
        )}
      </Section>
      <Section title="Research ranking">
        {record.ranking ? <p className="text-[15px] text-ink">{record.ranking}</p> : <p className="text-[14px] text-muted">{MISSING}</p>}
        <p className="mt-1.5 text-[12.5px] text-muted">Shown exactly as recorded. Not interpreted as a severity score.</p>
      </Section>
      <Section title="Classification indicators">
        <dl>
          <Field label="Poison?" mono>{record.indicators.poison || '—'}</Field>
          <Field label="Not Poison" mono>{record.indicators.notPoison || '—'}</Field>
          <Field label="Conditional Risk" mono>{record.indicators.conditionalRisk || '—'}</Field>
        </dl>
        <p className="mt-2 text-[12.5px] leading-snug text-muted">The classification is derived from these source columns. Records with more than one or no true indicator are shown as conflicting or unclassified.</p>
      </Section>
    </>
  );
}

function FlaggedBody({ record, onApplyCategory, onApplyReason }: Props & { record: FlaggedRecord }) {
  return (
    <>
      <div data-reveal className="flex items-start gap-2.5 rounded-[var(--radius)] border border-line bg-bg px-3.5 py-3 text-[13.5px] leading-snug text-body">
        <Info size={16} className="mt-[1px] shrink-0 text-flagged" aria-hidden="true" />
        Identified for further investigation. Not a confirmed classification.
      </div>
      <Section title="Reason for flagging" action={<SmallButton onClick={() => copyText(record.reason)} icon={<Copy size={14} />} label="Copy reason for flagging">Copy</SmallButton>}>
        {record.reason.trim() ? <p className="whitespace-pre-wrap break-words text-[15.5px] leading-[1.7] text-body">{record.reason}</p> : <p className="text-[14px] text-muted">{MISSING}</p>}
        {record.reasons.length > 0 && onApplyReason && (
          <ul className="mt-3 flex flex-col gap-1">
            {record.reasons.map((r) => (
              <li key={r}>
                <button type="button" onClick={() => onApplyReason(r)} className="text-left text-[12.5px] font-medium text-accent hover:text-accent-strong">
                  Filter by: {r}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Flagged category">
        {record.category ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius)] border border-line px-3 py-2">
            <span className="text-[14px] text-ink">{record.category}</span>
            <button type="button" onClick={() => onApplyCategory(record.category)} className="t-ui shrink-0 text-[12px] font-semibold text-accent hover:text-accent-strong">
              Filter by category
            </button>
          </div>
        ) : (
          <p className="text-[14px] text-muted">{MISSING}</p>
        )}
      </Section>
      <Section title="Research status">
        <ClassLabel value="flagged" />
      </Section>
    </>
  );
}
