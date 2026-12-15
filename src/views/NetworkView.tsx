/**
 * Interactive research network. Nodes are real dataset entities; links are counted
 * relationships. Aggregation keeps the graph readable; the accessible list and
 * relationship table expose exactly the same data.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Info, Maximize2, Minus, Network, Plus, Search, Table2, X } from 'lucide-react';
import type { DatasetKey, ResearchRecord } from '../types/research';
import { CLASSIFICATION_META, DATASET_COPY } from '../data/config';
import { EMPTY_FILTERS } from '../data/filters';
import { useData } from '../store/data';
import { useResearch } from '../store/research';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { gsap, DUR, EASE } from '../animation/motion';
import { DataTable, DatasetSwitch, MaskedHeading } from '../components/charts/primitives';
import { DatasetState } from '../components/charts/DatasetState';
import { SectionTabs } from '../components/research/SectionTabs';
import { countForFilters, fmt } from '../components/charts/analytics';
import { buildGraph, filtersForNode, focusOptions, KIND_LABEL, LINK_LABEL, neighbours, nodeId, type GraphNode, type NetworkMode } from '../visualization/network/graph';
import { NetworkCanvas, nodeColor } from '../visualization/network/NetworkCanvas';

const MODES: { key: NetworkMode; label: string; hint: string }[] = [
  { key: 'category', label: 'Category relationships', hint: 'Security categories and how they connect to classifications or reasons.' },
  { key: 'repository', label: 'Repository relationships', hint: 'Repositories with the most records and the categories they carry.' },
  { key: 'skill', label: 'Individual skill relationships', hint: 'Individual skills within one category or repository.' },
];

export default function NetworkView() {
  const dataset = useResearch((s) => s.networkDataset);
  const mode = useResearch((s) => s.networkMode);
  const selectedId = useResearch((s) => s.networkSelection);
  const setNetwork = useResearch((s) => s.setNetwork);
  const slot = useData((s) => s[dataset]);
  const reduced = useReducedMotion();
  const navigate = useNavigate();

  const [restrict, setRestrict] = useState<string[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [asTable, setAsTable] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const [zoomToken, setZoomToken] = useState<{ dir: 1 | -1; n: number }>({ dir: 1, n: 0 });
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void useData.getState().loadDataset(dataset);
  }, [dataset]);

  const records = slot.records as ResearchRecord[];
  const options = useMemo(() => focusOptions(records), [records]);

  // Reset dataset-specific controls when the dataset changes.
  useEffect(() => {
    setRestrict([]);
    setFocus(null);
    setQuery('');
  }, [dataset]);

  const effectiveFocus = mode === 'skill' ? (focus ?? (options.categories[0] ? nodeId.category(options.categories[0]) : null)) : null;
  const graph = useMemo(
    () => (slot.status === 'ready' ? buildGraph(records, { dataset, mode, categories: mode === 'skill' ? [] : restrict, focus: effectiveFocus }) : { nodes: [], links: [], recordCount: 0, notes: [] }),
    [records, slot.status, dataset, mode, restrict, effectiveFocus],
  );
  const graphKey = `${dataset}|${slot.version}|${mode}|${restrict.join(',')}|${effectiveFocus ?? ''}`;
  const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n] as const)), [graph]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  // Drop a selection that no longer exists in the current graph.
  useEffect(() => {
    if (selectedId && !byId.has(selectedId)) setNetwork({ networkSelection: null });
  }, [byId, selectedId, setNetwork]);

  const select = (id: string | null) => setNetwork({ networkSelection: id });

  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el || reduced) return;
    const tw = gsap.fromTo(el.children, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: DUR.content, stagger: 0.04, ease: EASE.out });
    return () => {
      tw.kill();
    };
  }, [selectedId, reduced]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const kinds = ['category', 'classification', 'reason', 'repository', 'skill'];
    return graph.nodes
      .filter((n) => !q || n.label.toLowerCase().includes(q))
      .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || b.records - a.records || a.label.localeCompare(b.label));
  }, [graph, query]);

  const openRecords = (n: GraphNode) => {
    if (n.kind === 'skill' && n.recordId) {
      navigate(`${DATASET_COPY[dataset].route}/${encodeURIComponent(n.recordId)}`);
      return;
    }
    const f = filtersForNode(n, mode === 'skill' ? [] : restrict);
    if (!f) return;
    useResearch.getState().applyView(dataset, { filters: { ...EMPTY_FILTERS, ...f }, query: '', pageIndex: 0 });
    navigate(DATASET_COPY[dataset].route);
  };

  const relRows = useMemo(
    () =>
      graph.links
        .map((l) => [byId.get(l.source)?.label ?? l.source, LINK_LABEL[l.kind], byId.get(l.target)?.label ?? l.target, l.count] as (string | number)[])
        .sort((a, b) => (b[3] as number) - (a[3] as number)),
    [graph, byId],
  );

  const categoryOptions = options.categories;
  const nodeCount = graph.nodes.length;

  return (
    <div className="scroll-thin h-full overflow-y-auto lg:overflow-hidden">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col px-[var(--gutter)] pb-10 pt-8 lg:h-full lg:pb-6">
        <header className="grid grid-cols-1 gap-5 pb-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <SectionTabs className="mb-4" />
            <div className="t-eyebrow mb-3">Research network</div>
            <MaskedHeading lines={['Explore the connections.']} />
          </div>
          <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
            <DatasetSwitch value={dataset} onChange={(d: DatasetKey) => setNetwork({ networkDataset: d, networkSelection: null })} label="Network dataset" />
            <p className="max-w-[48ch] text-[13.5px] leading-relaxed text-muted lg:text-right">Every connection represents a counted relationship in the loaded dataset. Line weight reflects the number of records sharing it.</p>
          </div>
        </header>

        {slot.status !== 'ready' ? (
          <DatasetState dataset={dataset} />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)_320px]">
            {/* ---------------- Controls ---------------- */}
            <aside aria-label="Network controls" className="scroll-thin flex min-h-0 flex-col gap-5 rounded-[var(--radius-lg)] border border-line bg-surface p-4 lg:overflow-y-auto">
              <fieldset>
                <legend className="t-ui mb-2 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">Relationships</legend>
                <div className="flex flex-col gap-1">
                  {MODES.map((m) => (
                    <label key={m.key} className={`flex cursor-pointer flex-col rounded-[6px] border px-3 py-2 transition-colors duration-200 ${mode === m.key ? 'border-[color-mix(in_srgb,var(--c-accent)_45%,transparent)] bg-selected' : 'border-transparent hover:bg-selected'}`}>
                      <span className="flex items-center gap-2">
                        <input type="radio" name="network-mode" className="accent-[var(--c-accent)]" checked={mode === m.key} onChange={() => setNetwork({ networkMode: m.key, networkSelection: null })} />
                        <span className="t-ui text-[13.5px] font-semibold text-ink">{m.label}</span>
                      </span>
                      <span className="pl-5 text-[12.5px] leading-snug text-muted">{m.hint}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {mode === 'skill' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="t-ui text-[12px] font-bold uppercase tracking-[0.1em] text-muted">Focus</span>
                  <select
                    value={effectiveFocus ?? ''}
                    onChange={(e) => {
                      setFocus(e.target.value);
                      select(null);
                    }}
                    className="w-full rounded-[6px] border border-line bg-surface px-2.5 py-2 text-[13.5px] text-ink"
                  >
                    <optgroup label="Security categories">
                      {categoryOptions.map((c) => (
                        <option key={c} value={nodeId.category(c)}>
                          {c}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Repositories (by number of records)">
                      {options.repositories.slice(0, 300).map((r) => (
                        <option key={r.name} value={nodeId.repository(r.name)}>
                          {r.name} ({fmt(r.count)})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  {options.repositories.length > 300 && <span className="text-[12px] text-muted">Showing the 300 repositories with the most records.</span>}
                </label>
              ) : (
                <fieldset>
                  <legend className="t-ui mb-2 flex w-full items-center justify-between text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
                    Categories
                    {restrict.length > 0 && (
                      <button type="button" onClick={() => setRestrict([])} className="t-ui text-[12px] font-semibold normal-case tracking-normal text-accent hover:underline">
                        Clear
                      </button>
                    )}
                  </legend>
                  <div className="flex flex-col gap-1">
                    {categoryOptions.map((c) => (
                      <label key={c} className="flex cursor-pointer items-start gap-2 rounded-[5px] px-1 py-1 text-[13px] leading-snug text-ink hover:bg-selected">
                        <input
                          type="checkbox"
                          className="mt-[3px] accent-[var(--c-accent)]"
                          checked={restrict.includes(c)}
                          onChange={() => {
                            setRestrict((r) => (r.includes(c) ? r.filter((x) => x !== c) : [...r, c]));
                            select(null);
                          }}
                        />
                        {c}
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-[12px] leading-snug text-muted">Restricts the network to records carrying any selected category.</p>
                </fieldset>
              )}

              <div className="flex min-h-0 flex-col gap-2">
                <label htmlFor="network-search" className="t-ui text-[12px] font-bold uppercase tracking-[0.1em] text-muted">
                  Find a node
                </label>
                <div className="relative">
                  <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="network-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && list[0]) select(list[0].id);
                    }}
                    placeholder="Search nodes…"
                    className="w-full rounded-[6px] border border-line bg-surface py-2 pl-8 pr-8 text-[13.5px] text-ink placeholder:text-muted"
                  />
                  {query && (
                    <button type="button" aria-label="Clear node search" onClick={() => setQuery('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink">
                      <X size={13} aria-hidden />
                    </button>
                  )}
                </div>
                <div className="text-[12px] text-muted">
                  <span className="t-num">{fmt(list.length)}</span> of <span className="t-num">{fmt(nodeCount)}</span> nodes
                </div>
                <ul aria-label="Network nodes" className="scroll-thin -mx-1 max-h-[260px] overflow-y-auto lg:max-h-none lg:min-h-[120px] lg:flex-1">
                  {list.slice(0, 400).map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => select(n.id)}
                        aria-pressed={selectedId === n.id}
                        className={`flex w-full items-center gap-2 rounded-[5px] px-1.5 py-1.5 text-left text-[13px] transition-colors ${selectedId === n.id ? 'bg-selected text-ink' : 'text-body hover:bg-selected hover:text-ink'}`}
                      >
                        <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full" style={n.kind === 'skill' ? { boxShadow: `inset 0 0 0 1.5px ${n.classification ? CLASSIFICATION_META[n.classification].color : 'var(--c-sage)'}` } : { background: nodeColor(n) }} />
                        <span className="min-w-0 flex-1 truncate" title={n.label}>
                          {n.label}
                        </span>
                        <span className="t-num shrink-0 text-[12px] text-muted">{fmt(n.records)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* ---------------- Graph ---------------- */}
            <section aria-label="Network visualization" className="relative order-first flex min-h-[62vh] lg:order-none flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface lg:min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <div className="text-[13px] text-muted">
                  <span className="t-num text-ink">{fmt(nodeCount)}</span> nodes · <span className="t-num text-ink">{fmt(graph.links.length)}</span> relationships · <span className="t-num text-ink">{fmt(graph.recordCount)}</span> records
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} className="t-ui inline-flex items-center gap-1.5 rounded-[5px] border border-line px-2.5 py-1.5 text-[12.5px] font-semibold text-muted transition-colors hover:text-ink">
                    {asTable ? <Network size={14} aria-hidden /> : <Table2 size={14} aria-hidden />}
                    {asTable ? 'View network' : 'View relationships as table'}
                  </button>
                </div>
              </div>
              {asTable ? (
                <div className="scroll-thin min-h-0 flex-1 overflow-auto px-4 py-3">
                  <DataTable caption="Network relationships" columns={['Source', 'Relationship', 'Target', 'Records']} rows={relRows} />
                </div>
              ) : (
                <div className="relative min-h-0 flex-1 bg-grid [background-size:40px_40px]" style={{ backgroundColor: 'var(--c-surface)' }}>
                  {nodeCount === 0 ? (
                    <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[14px] text-muted">No relationships match the current selection.</p>
                  ) : (
                    <NetworkCanvas
                      graph={graph}
                      graphKey={graphKey}
                      selectedId={selectedId}
                      onSelect={select}
                      highlight={query}
                      reduced={reduced}
                      resetToken={resetToken}
                      zoomToken={zoomToken}
                      label={`Research network: ${MODES.find((m) => m.key === mode)?.label}. ${fmt(nodeCount)} nodes and ${fmt(graph.links.length)} relationships. Use the node list or relationship table for keyboard access.`}
                    />
                  )}
                  <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-[6px] border border-line bg-surface shadow-[var(--shadow-sm)]">
                    <button type="button" aria-label="Zoom in" onClick={() => setZoomToken((z) => ({ dir: 1, n: z.n + 1 }))} className="p-2 text-muted hover:bg-selected hover:text-ink">
                      <Plus size={15} aria-hidden />
                    </button>
                    <button type="button" aria-label="Zoom out" onClick={() => setZoomToken((z) => ({ dir: -1, n: z.n + 1 }))} className="border-t border-line p-2 text-muted hover:bg-selected hover:text-ink">
                      <Minus size={15} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Reset view"
                      onClick={() => {
                        select(null);
                        setResetToken((t) => t + 1);
                      }}
                      className="border-t border-line p-2 text-muted hover:bg-selected hover:text-ink"
                    >
                      <Maximize2 size={15} aria-hidden />
                    </button>
                  </div>
                  <Legend dataset={dataset} mode={mode} />
                </div>
              )}
            </section>

            {/* ---------------- Context panel ---------------- */}
            <aside aria-label="Selected node" aria-live="polite" className="scroll-thin flex min-h-0 flex-col rounded-[var(--radius-lg)] border border-line bg-surface lg:overflow-y-auto">
              <div ref={panelRef} className="flex flex-col gap-4 p-5">
                {selected ? (
                  <SelectedPanel
                    node={selected}
                    dataset={dataset}
                    count={selected.kind === 'skill' ? 1 : countForFilters(records, filtersForNode(selected, mode === 'skill' ? [] : restrict) ?? {})}
                    neighbours={neighbours(graph, selected.id)}
                    onSelect={select}
                    onOpen={() => openRecords(selected)}
                    onClose={() => select(null)}
                  />
                ) : (
                  <>
                    <div className="t-eyebrow">About this view</div>
                    <p className="text-[14.5px] leading-relaxed text-body">{MODES.find((m) => m.key === mode)?.hint} Select a node in the network or the node list to see its direct relationships and open the corresponding records.</p>
                    <ul className="flex flex-col gap-2 text-[13.5px] leading-relaxed text-body">
                      <li>Node size reflects the number of records the node represents.</li>
                      <li>Line weight reflects the number of records sharing the relationship.</li>
                      {dataset === 'manual' && mode === 'category' && <li>Dotted lines join categories recorded together on the same record.</li>}
                      {dataset === 'flagged' && <li>Flagged records are identified for further review; they are not confirmed poisoning classifications.</li>}
                    </ul>
                    {graph.notes.map((n) => (
                      <p key={n} className="flex items-start gap-2 rounded-[6px] bg-selected px-3 py-2.5 text-[13px] leading-snug text-body">
                        <Info size={14} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                        {n}
                      </p>
                    ))}
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

function SelectedPanel({
  node,
  dataset,
  count,
  neighbours: nbs,
  onSelect,
  onOpen,
  onClose,
}: {
  node: GraphNode;
  dataset: DatasetKey;
  count: number;
  neighbours: ReturnType<typeof neighbours>;
  onSelect: (id: string) => void;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="t-eyebrow mb-1.5">{KIND_LABEL[node.kind]}</div>
          <h2 className="t-ui break-words text-[17px] font-bold leading-snug text-ink">{node.label}</h2>
          {node.kind === 'skill' && node.recordId && <div className="t-num mt-1 text-[12.5px] text-muted">{node.recordId}</div>}
        </div>
        <button type="button" onClick={onClose} aria-label="Clear selection" className="rounded-[6px] border border-line p-1.5 text-muted hover:text-ink">
          <X size={14} aria-hidden />
        </button>
      </div>
      {node.kind !== 'skill' && (
        <div>
          <div className="t-num text-[30px] font-medium leading-none text-ink">{fmt(count)}</div>
          <div className="mt-1 text-[13px] text-muted">{dataset === 'flagged' ? 'flagged records' : 'records'} in the current view</div>
        </div>
      )}
      <button type="button" onClick={onOpen} className="group t-ui inline-flex items-center justify-center gap-2 rounded-[6px] bg-accent px-3.5 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-accent-strong dark:text-[#101b2a]">
        {node.kind === 'skill' ? 'Open record' : `Open ${fmt(count)} ${count === 1 ? 'record' : 'records'}`}
        <ArrowRight size={15} aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5" />
      </button>
      <div>
        <div className="t-ui mb-2 text-[12px] font-bold uppercase tracking-[0.1em] text-muted">Direct relationships ({fmt(nbs.length)})</div>
        <ul className="flex flex-col">
          {nbs.map((nb) => (
            <li key={nb.node.id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => onSelect(nb.node.id)} className="flex w-full items-start gap-2.5 py-2 text-left text-[13.5px] text-ink hover:text-accent">
                <span aria-hidden className="mt-[7px] h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: nodeColor(nb.node) }} />
                <span className="min-w-0 flex-1 leading-snug">
                  {nb.node.label}
                  <span className="block text-[12px] text-muted">{KIND_LABEL[nb.node.kind]}</span>
                </span>
                <span className="t-num shrink-0 text-[12.5px] text-body" title={LINK_LABEL[nb.kind]}>
                  {fmt(nb.count)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Legend({ dataset, mode }: { dataset: DatasetKey; mode: NetworkMode }) {
  const items: { label: string; style: React.CSSProperties }[] = [{ label: 'Security category', style: { background: 'var(--c-accent)' } }];
  if (dataset === 'manual') items.push({ label: 'Classification', style: { background: 'linear-gradient(90deg, var(--c-poison) 0 33%, var(--c-conditional) 33% 66%, var(--c-notpoison) 66%)' } });
  if (dataset === 'flagged' && mode === 'category') items.push({ label: 'Reason for flagging', style: { background: 'var(--c-sage)' } });
  if (mode === 'repository') items.push({ label: 'Repository', style: { background: 'var(--c-sage)' } });
  if (mode === 'skill') items.push({ label: 'Skill', style: { boxShadow: 'inset 0 0 0 1.5px var(--c-sage)', background: 'var(--c-surface)' } });
  return (
    <ul aria-label="Legend" className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1 rounded-[6px] border border-line bg-[color-mix(in_srgb,var(--c-surface)_88%,transparent)] px-2.5 py-2 text-[12px] text-body">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={i.style} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
