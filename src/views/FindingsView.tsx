/**
 * Research findings: interactive analytics for both collections.
 * Every figure is computed in the browser from the loaded dataset records.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info } from 'lucide-react';
import type { FlaggedRecord, ManualClassification, ManualRecord } from '../types/research';
import { CLASSIFICATION_META, DATASET_COPY } from '../data/config';
import {
  categoryByRepository,
  classificationDistribution,
  classificationWithinCategories,
  flaggedCategoryFrequency,
  manualCategoryFrequency,
  reasonFrequency,
  repositoryCounts,
  repositorySizeHistogram,
} from '../data/stats';
import { useData } from '../store/data';
import { useMedia } from '../hooks/useMedia';
import { useResearch } from '../store/research';
import { gsap, EASE, isReducedMotion } from '../animation/motion';
import { countForFilters, flaggedSummary, fmt, fmtPct, manualSummary, recordsInMultiRepositories, type ChartSelection } from '../components/charts/analytics';
import { DataTable, DatasetSwitch, Figure, MaskedHeading, SelectionCard, Stat } from '../components/charts/primitives';
import { Columns, Donut, HBars, HeatMatrix, StackedBars, type StackRow } from '../components/charts/charts';
import { DatasetState } from '../components/charts/DatasetState';
import { PublishedTable } from '../components/charts/PublishedTable';
import { CATEGORY_SETS_TABLE, PUBLISHED_REVIEW } from '../data/published';
import { SectionTabs } from '../components/research/SectionTabs';
import { SEVERITY_RANKS, categoriesPerSkill, rankLabel, rawLabelsByRank, severityByCategory, severityByClassification } from '../data/severity';
import { TAXONOMY } from '../data/taxonomy';

const CLASS_ORDER: ManualClassification[] = ['poisoning', 'conditional', 'not-poisoning', 'conflicting', 'unclassified'];

interface SectionProps<T> {
  records: T[];
  version: string;
  selection: ChartSelection | null;
  select: (s: ChartSelection | null) => void;
  card: (figure: string) => React.ReactNode;
}

export default function FindingsView() {
  const dataset = useResearch((s) => s.analyticsDataset);
  const setDataset = useResearch((s) => s.setAnalyticsDataset);
  const manual = useData((s) => s.manual);
  const flagged = useData((s) => s.flagged);
  const navigate = useNavigate();
  const [selection, setSelection] = useState<ChartSelection | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    void useData.getState().loadDataset('manual');
    void useData.getState().loadDataset('flagged');
  }, []);

  useEffect(() => setSelection(null), [dataset]);

  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = content.current;
    if (!el || isReducedMotion()) return;
    const tw = gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: EASE.out });
    return () => {
      tw.kill();
    };
  }, [dataset]);

  const slot = dataset === 'manual' ? manual : flagged;
  const records = slot.records as (ManualRecord | FlaggedRecord)[];

  const explore = useCallback(
    (sel: ChartSelection) => {
      if (!sel.filters) return;
      useResearch.getState().applyView(sel.dataset, { filters: { classifications: [], categories: [], rankings: [], repositories: [], reasons: [], ...sel.filters }, query: '', pageIndex: 0 });
      navigate(DATASET_COPY[sel.dataset].route);
    },
    [navigate],
  );

  const card = useCallback(
    (figure: string) => {
      if (!selection || selection.figure !== figure) return null;
      const count = selection.filters ? countForFilters(records, selection.filters) : null;
      return (
        <SelectionCard
          title={selection.title}
          description={selection.description}
          count={count}
          onExplore={selection.filters ? () => explore(selection) : undefined}
          onClose={() => setSelection(null)}
        />
      );
    },
    [selection, records, explore],
  );

  return (
    <div className="scroll-thin h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1440px] px-[var(--gutter)] pb-24 pt-10 lg:pt-14">
        <header className="grid grid-cols-1 gap-8 border-b border-line pb-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <SectionTabs className="mb-6" />
            <div className="t-eyebrow mb-4">Research findings</div>
            <MaskedHeading lines={['Patterns within the research.']} />
            <p className="mt-5 max-w-[56ch] text-[17px] leading-relaxed text-body">Explore the distribution of classifications, security categories, and repository-level findings.</p>
          </div>
          <div className="flex flex-col gap-4 lg:col-span-5 lg:items-end">
            <DatasetSwitch value={dataset} onChange={setDataset} label="Analytics dataset" />
            <p className="max-w-[46ch] text-[13.5px] leading-relaxed text-muted lg:text-right">
              Every figure is calculated in your browser from the loaded dataset file
              {slot.version && (
                <>
                  {' '}
                  (version <span className="t-num">{slot.version}</span>)
                </>
              )}
              . Each figure states its denominator. Select any element to open the corresponding records.
              {dataset === 'manual' && ' Results reproduced from the research paper are shown separately and labelled as published.'}
            </p>
          </div>
        </header>

        <div ref={content} className="pt-8">
          {slot.status !== 'ready' ? (
            <DatasetState dataset={dataset} />
          ) : dataset === 'manual' ? (
            <ManualFindings records={manual.records} version={manual.version ?? ''} selection={selection} select={setSelection} card={card} />
          ) : (
            <FlaggedFindings records={flagged.records} version={flagged.version ?? ''} selection={selection} select={setSelection} card={card} />
          )}
        </div>
      </div>
    </div>
  );
}

/* ====================================================================== Manual */
function ManualFindings({ records, version, selection, select, card }: SectionProps<ManualRecord>) {
  const n = records.length;
  const summary = useMemo(() => manualSummary(records), [records]);
  const dist = useMemo(() => classificationDistribution(records), [records]);
  const cats = useMemo(() => manualCategoryFrequency(records), [records]);
  const severity = useMemo(() => severityByClassification(records), [records]);
  const rawRanks = useMemo(() => rawLabelsByRank(records), [records]);
  const perSkill = useMemo(() => categoriesPerSkill(records), [records]);
  const catSeverity = useMemo(() => severityByCategory(records, TAXONOMY.categories.map((c) => c.name)).filter((c) => c.total > 0), [records]);
  const ranked = severity.reduce((a, r) => a + r.total, 0);
  const notPoisonedNoCategory = records.filter((r) => r.classification === 'not-poisoning' && r.categories.length === 0).length;
  const spellingVariants = [...rawRanks].filter(([, labels]) => labels.length > 1);
  const within = useMemo(() => classificationWithinCategories(records), [records]);
  const occurrences = cats.reduce((a, c) => a + c.count, 0);
  const sel = (fig: string) => (selection?.figure === fig ? selection : null);
  const rk = `manual-${version}`;

  const donutData = useMemo(
    () => CLASS_ORDER.filter((k) => dist[k] > 0 || k === 'poisoning' || k === 'conditional' || k === 'not-poisoning').map((k) => ({ key: k, label: CLASSIFICATION_META[k].label, count: dist[k], color: CLASSIFICATION_META[k].color })),
    [dist],
  );
  const catData = useMemo(() => cats.map((c) => ({ key: c.key, label: c.key, count: c.count })), [cats]);
  const pcSegments = (p: number, c: number) => [
    { key: 'poisoning', label: CLASSIFICATION_META.poisoning.label, count: p, color: CLASSIFICATION_META.poisoning.color },
    { key: 'conditional', label: CLASSIFICATION_META.conditional.label, count: c, color: CLASSIFICATION_META.conditional.color },
  ];
  const pcLegend = (['poisoning', 'conditional'] as const).map((k) => ({ key: k, label: CLASSIFICATION_META[k].label, color: CLASSIFICATION_META[k].color }));
  const severityRows: StackRow[] = useMemo(() => severity.map((r) => ({ key: String(r.rank), label: r.label, total: r.total, segments: pcSegments(r.poisoning, r.conditional) })), [severity]);
  const perSkillRows: StackRow[] = useMemo(() => perSkill.map((r) => ({ key: r.key, label: r.label, total: r.total, segments: pcSegments(r.poisoning, r.conditional) })), [perSkill]);
  const rankColumns = SEVERITY_RANKS.map((r) => `Rank ${r.rank}`);
  const narrow = !useMedia('(min-width: 768px)');
  const presentClasses = CLASS_ORDER.filter((k) => within.some((w) => w.by[k] > 0));
  const stackRows: StackRow[] = useMemo(
    () =>
      within.map((w) => ({
        key: w.category,
        label: w.category,
        total: w.total,
        segments: CLASS_ORDER.map((k) => ({ key: k, label: CLASSIFICATION_META[k].label, count: w.by[k], color: CLASSIFICATION_META[k].color })),
      })),
    [within],
  );

  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Collection summary" className="grid grid-cols-2 gap-x-6 gap-y-6 rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-5 sm:px-6 md:grid-cols-4">
        <Stat label="Manually investigated records" value={summary.records} sub={<>in the current source file</>} />
        <Stat label="Repositories" value={summary.repositories} sub="derived from source links" />
        <Stat label="Security categories" value={summary.categories} sub={<>recorded on {fmt(summary.withCategory)} records</>} />
        <Stat label="Records with a ranking" value={summary.withRanking} sub={<>{fmtPct(summary.withRanking, n)} of records</>} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Figure
          id="fig-classification"
          index="1"
          title="Classification distribution"
          description="Each record's classification is derived from its Poison?, Not Poison and Conditional Risk indicators."
          note={<>Denominator: {fmt(n)} manually investigated records. Describes this sample only; it is not an estimate of prevalence across all agent skills.</>}
          className="lg:col-span-5"
          table={<DataTable caption="Classification distribution" columns={['Classification', 'Records', `% of ${n}`]} rows={donutData.map((d) => [d.label, d.count, fmtPct(d.count, n)])} />}
          footer={card('classification')}
        >
          <Donut
            data={donutData}
            total={n}
            centerLabel="records"
            revealKey={rk}
            selectedKey={sel('classification')?.filters?.classifications?.[0] ?? null}
            onSelect={(d) =>
              select({
                dataset: 'manual',
                figure: 'classification',
                title: d.label,
                description: `${fmt(d.count)} of ${fmt(n)} manually investigated records (${fmtPct(d.count, n)}).`,
                filters: { classifications: [d.key as ManualClassification] },
              })
            }
          />
        </Figure>

        <Figure
          id="fig-categories"
          index="2"
          title="Security category frequency"
          description="How many manually investigated records carry each security category."
          note={
            <>
              Occurrence-based: a record may carry several categories, so the {fmt(occurrences)} category occurrences across {fmt(summary.withCategory)} categorised records sum to more than 100% of the {fmt(n)}-record denominator.{' '}
              {n - summary.withCategory > 0 && <>{fmt(n - summary.withCategory)} records carry no security category.</>}
            </>
          }
          className="lg:col-span-7"
          table={<DataTable caption="Security category frequency" columns={['Security category', 'Records', `% of ${n}`]} rows={cats.map((c) => [c.key, c.count, fmtPct(c.count, n)])} />}
          footer={card('categories')}
        >
          <HBars
            data={catData}
            denominator={n}
            denominatorLabel="records"
            revealKey={rk}
            selectedKey={sel('categories')?.filters?.categories?.[0] ?? null}
            onSelect={(d) => select({ dataset: 'manual', figure: 'categories', title: d.label, description: `${fmt(d.count)} of ${fmt(n)} records carry this category (${fmtPct(d.count, n)}).`, filters: { categories: [d.key] } })}
          />
        </Figure>

        <Figure
          id="fig-ranking"
          index="3"
          title="Severity ranking"
          description="The severity rank (1 to 8, where 1 is the lowest) given to each poisoned or conditional skill during the manual review."
          note={
            <>
              Denominator: {fmt(ranked)} ranked records. Records are grouped by the rank number their label starts with
              {spellingVariants.length ? (
                <>
                  ; the source sheet spells rank{spellingVariants.length > 1 ? 's' : ''} {spellingVariants.map(([k]) => k).join(', ')} in more than one way (
                  {spellingVariants.map(([, labels]) => labels.map((l) => `“${l}”`).join(', ')).join('; ')}), and each record page shows the label as recorded
                </>
              ) : null}
              .
            </>
          }
          className="lg:col-span-7"
          table={
            <DataTable
              caption="Severity ranking"
              columns={['Severity rank', 'Poisoned', 'Conditional', 'Total', `% of ${ranked}`]}
              rows={severity.map((r) => [r.label, r.poisoning, r.conditional, r.total, fmtPct(r.total, ranked)])}
            />
          }
          footer={card('ranking')}
        >
          <StackedBars
            rows={severityRows}
            legend={pcLegend}
            revealKey={rk}
            selected={selection?.figure === 'ranking' ? selection.key ?? null : null}
            onSelectSegment={(row, sg) =>
              select({
                dataset: 'manual',
                figure: 'ranking',
                key: `${row.key}::${sg.key}`,
                title: `${row.label} · ${sg.label}`,
                description: `${fmt(sg.count)} of the ${fmt(row.total)} records at this rank (${fmtPct(sg.count, row.total)}).`,
                filters: { rankings: rawRanks.get(Number(row.key)) ?? [], classifications: [sg.key as ManualClassification] },
              })
            }
            onSelectRow={(row) =>
              select({
                dataset: 'manual',
                figure: 'ranking',
                key: `row:${row.key}`,
                title: row.label,
                description: `${fmt(row.total)} of ${fmt(ranked)} ranked records (${fmtPct(row.total, ranked)}).`,
                filters: { rankings: rawRanks.get(Number(row.key)) ?? [] },
              })
            }
          />
        </Figure>

        <Figure
          id="fig-multiplicity"
          index="4"
          title="Security categories per skill"
          description="How many security categories each poisoned or conditional skill carries."
          note={
            <>
              Denominator: {fmt(ranked)} poisoned or conditional records{notPoisonedNoCategory ? <>; the {fmt(notPoisonedNoCategory)} not-poisoning records carry no category</> : null}. Skills with
              several categories are why the category counts in Figure 2 add up to more than the number of skills.
            </>
          }
          className="lg:col-span-5"
          table={
            <DataTable
              caption="Security categories per skill"
              columns={['Categories per skill', 'Poisoned', 'Conditional', 'Total']}
              rows={perSkill.map((r) => [r.label, r.poisoning, r.conditional, r.total])}
            />
          }
        >
          <StackedBars rows={perSkillRows} legend={pcLegend} revealKey={rk} />
        </Figure>

        <Figure
          id="fig-within"
          index="5"
          title="Classification within security categories"
          description="For each security category, the classifications of the records that carry it."
          note={<>Occurrence-based: a record with several categories appears in each of its category rows. Select a segment to open records with that category and classification.</>}
          className="lg:col-span-12"
          table={
            <DataTable
              caption="Classification within security categories"
              columns={['Security category', ...presentClasses.map((k) => CLASSIFICATION_META[k].label), 'Records']}
              rows={within.map((w) => [w.category, ...presentClasses.map((k) => w.by[k]), w.total])}
            />
          }
          footer={card('within')}
        >
          <StackedBars
            rows={stackRows}
            legend={presentClasses.map((k) => ({ key: k, label: CLASSIFICATION_META[k].label, color: CLASSIFICATION_META[k].color }))}
            revealKey={rk}
            selected={selection?.figure === 'within' ? (selection.filters?.classifications?.length ? `${selection.filters.categories?.[0]}::${selection.filters.classifications[0]}` : `row:${selection.filters?.categories?.[0]}`) : null}
            onSelectSegment={(row, s) =>
              select({
                dataset: 'manual',
                figure: 'within',
                title: `${row.label} · ${s.label}`,
                description: `${fmt(s.count)} of the ${fmt(row.total)} records in this category (${fmtPct(s.count, row.total)}).`,
                filters: { categories: [row.key], classifications: [s.key as ManualClassification] },
              })
            }
            onSelectRow={(row) => select({ dataset: 'manual', figure: 'within', title: row.label, description: `${fmt(row.total)} of ${fmt(n)} records carry this category.`, filters: { categories: [row.key] } })}
          />
        </Figure>

        <Figure
          id="fig-severity-category"
          index="6"
          title="Severity within security categories"
          description="For each security category, the percentage of its skills given each severity rank (1 to 8, where 1 is the lowest)."
          note={<>Percentages are of each category's skills, rounded to whole numbers, so a row may not add up to exactly 100%. Occurrence-based: a skill with several categories appears in each of its category rows. Select a cell to open those records.</>}
          className="lg:col-span-12"
          table={
            <DataTable
              caption="Severity within security categories"
              columns={['Security category', ...SEVERITY_RANKS.map((r) => `${r.rank}. ${r.name}`), 'Rank 1', 'Ranks 2–8', 'Total']}
              rows={catSeverity.map((c) => [c.category, ...[...c.ranks, c.level1, c.level2to8].map((v) => (v ? `${v} (${Math.round((v / c.total) * 100)}%)` : '–')), c.total])}
            />
          }
          footer={card('severity-category')}
        >
          <HeatMatrix
            rows={catSeverity.map((c) => c.category)}
            columns={rankColumns}
            value={(row, col) => catSeverity.find((c) => c.category === row)?.ranks[rankColumns.indexOf(col)] ?? 0}
            revealKey={rk}
            rowLabel="Security category"
            rowContext="in this category"
            columnNoun="severity rank"
            labelWidth={narrow ? '9.5rem' : '21rem'}
            monoLabels={false}
            showShare
            selected={selection?.figure === 'severity-category' ? selection.key ?? null : null}
            onSelect={(row, col, count) => {
              const rank = rankColumns.indexOf(col) + 1;
              const total = catSeverity.find((c) => c.category === row)?.total ?? 0;
              select({
                dataset: 'manual',
                figure: 'severity-category',
                key: `${row}::${col}`,
                title: `${row} · ${rankLabel(rank)}`,
                description: `${fmt(count)} of the ${fmt(total)} ranked records in this category (${fmtPct(count, total)}).`,
                filters: { categories: [row], rankings: rawRanks.get(rank) ?? [] },
              });
            }}
          />
          <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-line pt-3 text-[12.5px] text-muted sm:grid-cols-2 xl:grid-cols-4">
            {SEVERITY_RANKS.map((r) => (
              <div key={r.rank} className="flex gap-1.5">
                <dt className="t-num text-ink">Rank {r.rank}</dt>
                <dd>{r.name}</dd>
              </div>
            ))}
          </dl>
        </Figure>
      </div>

      <section aria-labelledby="published-heading" className="mt-4 border-t border-line pt-10">
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="t-eyebrow mb-3">Published results</div>
            <h2 id="published-heading" className="t-section !text-[clamp(1.7rem,2.6vw,2.4rem)]">
              From the full manual review
            </h2>
          </div>
          <p className="max-w-[60ch] text-[14.5px] leading-relaxed text-body lg:col-span-5">
            The figures above are calculated from the {fmt(n)} records in the loaded file. The table below reproduces results reported in the research paper for the complete review of{' '}
            <span className="t-num">{fmt(PUBLISHED_REVIEW.reviewedSkills)}</span> flagged skills, of which <span className="t-num">{fmt(PUBLISHED_REVIEW.poisoned)}</span> were classified as poisoned and{' '}
            <span className="t-num">{fmt(PUBLISHED_REVIEW.conditional)}</span> as conditional.
          </p>
        </div>
        <PublishedTable table={CATEGORY_SETS_TABLE} source={PUBLISHED_REVIEW.source} />
      </section>
    </div>
  );
}

/* ====================================================================== Flagged */
function FlaggedFindings({ records, version, selection, select, card }: SectionProps<FlaggedRecord>) {
  const n = records.length;
  const summary = useMemo(() => flaggedSummary(records), [records]);
  const cats = useMemo(() => flaggedCategoryFrequency(records), [records]);
  const hist = useMemo(() => repositorySizeHistogram(records), [records]);
  const topRepos = useMemo(() => repositoryCounts(records).slice(0, 15), [records]);
  const matrix = useMemo(() => categoryByRepository(records, 12), [records]);
  const reasons = useMemo(() => reasonFrequency(records), [records]);
  const multiRecords = useMemo(() => recordsInMultiRepositories(records), [records]);
  const rk = `flagged-${version}`;
  const sel = (fig: string) => (selection?.figure === fig ? selection : null);
  const catData = useMemo(() => cats.map((c) => ({ key: c.key, label: c.key, count: c.count })), [cats]);
  const repoData = useMemo(() => topRepos.map((c) => ({ key: c.key, label: c.key, count: c.count })), [topRepos]);
  const reasonData = useMemo(() => reasons.map((c) => ({ key: c.key, label: c.key, count: c.count })), [reasons]);
  const reasonOcc = reasons.reduce((a, r) => a + r.count, 0);
  const repoN = summary.repositories;

  return (
    <div className="flex flex-col gap-8">
      <p className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-4 text-[14.5px] leading-relaxed text-body sm:px-6">
        <Info size={17} className="mt-0.5 shrink-0 text-muted" aria-hidden />
        <span>
          These instances have been identified for further review and do not represent confirmed poisoning classifications. The figures below describe the composition of the flagged collection; they are not poisoning rates.
        </span>
      </p>

      <section aria-label="Collection summary" className="grid grid-cols-2 gap-x-6 gap-y-6 rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-5 sm:px-6 md:grid-cols-5">
        <Stat label="Flagged records" value={summary.records} sub="identified for further review" />
        <Stat label="Unique repositories" value={summary.repositories} />
        <Stat label="Repositories with multiple flagged skills" value={summary.multiRepositories} sub={<>{fmtPct(summary.multiRepositories, repoN)} of repositories</>} />
        <Stat label="Flagged categories" value={summary.categories} />
        <Stat label="Distinct reasons for flagging" value={summary.reasons} />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Figure
          id="fig-flagged-categories"
          index="1"
          title="Flagged category distribution"
          description="Each flagged record carries a single flagged category."
          note={<>Denominator: {fmt(n)} flagged records. Shares sum to 100%.</>}
          className="lg:col-span-6"
          table={<DataTable caption="Flagged category distribution" columns={['Flagged category', 'Records', `% of ${fmt(n)}`]} rows={cats.map((c) => [c.key, c.count, fmtPct(c.count, n)])} />}
          footer={card('categories')}
        >
          <HBars
            data={catData}
            denominator={n}
            denominatorLabel="flagged records"
            revealKey={rk}
            selectedKey={sel('categories')?.filters?.categories?.[0] ?? null}
            onSelect={(d) => select({ dataset: 'flagged', figure: 'categories', title: d.label, description: `${fmt(d.count)} of ${fmt(n)} flagged records (${fmtPct(d.count, n)}).`, filters: { categories: [d.key] } })}
          />
        </Figure>

        <Figure
          id="fig-repo-size"
          index="2"
          title="Flagged records per repository"
          description="How many repositories hold one, two or more flagged records."
          note={
            <>
              {fmt(summary.multiRepositories)} of {fmt(repoN)} repositories ({fmtPct(summary.multiRepositories, repoN)}) contain more than one flagged skill, together holding {fmt(multiRecords)} of {fmt(n)} flagged records ({fmtPct(multiRecords, n)}).
            </>
          }
          className="lg:col-span-6"
          table={<DataTable caption="Flagged records per repository" columns={['Flagged records per repository', 'Repositories', `% of ${fmt(repoN)}`]} rows={hist.map((h) => [h.key, h.count, fmtPct(h.count, repoN)])} />}
          footer={card('repo-size')}
        >
          <Columns
            data={hist}
            revealKey={rk}
            xLabel="Flagged records per repository"
            yLabel="Repositories"
            valueLabel={(d) => [`${fmt(d.count)} repositories`, `${fmtPct(d.count, repoN)} of ${fmt(repoN)} repositories`]}
            selectedKey={sel('repo-size')?.key ?? null}
            onSelect={(d) =>
              select({
                dataset: 'flagged',
                figure: 'repo-size',
                key: d.key,
                title: `${d.key} flagged ${d.key === '1' ? 'record' : 'records'} per repository`,
                description: `${fmt(d.count)} of ${fmt(repoN)} repositories (${fmtPct(d.count, repoN)}). Use Figure 3 or the workspace repository filter to open individual repositories.`,
                filters: null,
              })
            }
          />
        </Figure>

        <Figure
          id="fig-top-repos"
          index="3"
          title="Repositories with the most flagged records"
          description={`The ${topRepos.length} repositories holding the largest number of flagged records.`}
          note={<>Denominator: {fmt(n)} flagged records. Repository names are shown exactly as recorded in the source dataset.</>}
          className="lg:col-span-5"
          table={<DataTable caption="Repositories with the most flagged records" columns={['Repository', 'Records', `% of ${fmt(n)}`]} rows={topRepos.map((r) => [r.key, r.count, fmtPct(r.count, n)])} />}
          footer={card('top-repos')}
        >
          <HBars
            data={repoData}
            denominator={n}
            denominatorLabel="flagged records"
            revealKey={rk}
            compact
            selectedKey={sel('top-repos')?.filters?.repositories?.[0] ?? null}
            onSelect={(d) => select({ dataset: 'flagged', figure: 'top-repos', title: d.label, description: `${fmt(d.count)} flagged records (${fmtPct(d.count, n)} of ${fmt(n)}).`, filters: { repositories: [d.key] } })}
          />
        </Figure>

        <Figure
          id="fig-matrix"
          index="4"
          title="Flagged categories within leading repositories"
          description="Category composition of the repositories in Figure 3 with the most flagged records."
          note="Cell values are record counts. Shading is relative to the largest cell shown and carries no severity meaning."
          className="lg:col-span-7"
          table={
            <DataTable
              caption="Flagged categories within leading repositories"
              columns={['Repository', ...matrix.categories]}
              rows={matrix.repos.map((r) => [r, ...matrix.categories.map((c) => matrix.cells.get(`${r}::${c}`) ?? 0)])}
            />
          }
          footer={card('matrix')}
        >
          <HeatMatrix
            rows={matrix.repos}
            columns={matrix.categories}
            value={(r, c) => matrix.cells.get(`${r}::${c}`) ?? 0}
            revealKey={rk}
            rowLabel="Repository"
            selected={sel('matrix') ? `${selection?.filters?.repositories?.[0]}::${selection?.filters?.categories?.[0]}` : null}
            onSelect={(r, c, v) => select({ dataset: 'flagged', figure: 'matrix', title: `${r} · ${c}`, description: `${fmt(v)} flagged records from this repository carry this category.`, filters: { repositories: [r], categories: [c] } })}
          />
        </Figure>

        <Figure
          id="fig-reasons"
          index="5"
          title="Reason for flagging"
          description="The supporting reasons recorded for flagged records, as worded in the source dataset."
          note={
            <>
              A record may list several reasons ({fmt(summary.multiReasonRecords)} of {fmt(n)} do), so the {fmt(reasonOcc)} reason occurrences sum to more than 100% of the {fmt(n)}-record denominator.
            </>
          }
          className="lg:col-span-12"
          table={<DataTable caption="Reason for flagging" columns={['Reason for flagging', 'Records', `% of ${fmt(n)}`]} rows={reasons.map((r) => [r.key, r.count, fmtPct(r.count, n)])} />}
          footer={card('reasons')}
        >
          <HBars
            data={reasonData}
            denominator={n}
            denominatorLabel="flagged records"
            revealKey={rk}
            compact
            selectedKey={sel('reasons')?.filters?.reasons?.[0] ?? null}
            onSelect={(d) => select({ dataset: 'flagged', figure: 'reasons', title: d.label, description: `Recorded as a reason for flagging on ${fmt(d.count)} of ${fmt(n)} flagged records (${fmtPct(d.count, n)}).`, filters: { reasons: [d.key] } })}
          />
        </Figure>
      </div>
    </div>
  );
}

