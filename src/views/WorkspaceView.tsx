import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import type { DatasetKey } from '../types/research';
import { DATASET_COPY, PAGE_SIZES } from '../data/config';
import { useData } from '../store/data';
import { useResearch } from '../store/research';
import { useUi } from '../store/ui';
import { useWorkspaceResults } from '../hooks/useWorkspaceResults';
import { useMedia } from '../hooks/useMedia';
import { buildPath, parseView, serializeView } from '../utils/urlState';
import { StatsRow } from '../components/research/StatsRow';
import { DatasetSwitcher } from '../components/research/DatasetSwitcher';
import { FilterSidebar } from '../components/filters/FilterSidebar';
import { ActiveFilters, Toolbar } from '../components/research/Toolbar';
import { ResearchTable } from '../components/tables/ResearchTable';
import { InvestigationPanel } from '../components/investigation/InvestigationPanel';
import { gsap, Flip, DUR, EASE, isReducedMotion } from '../animation/motion';
import { staggerRows } from '../animation/timelines';
import { emitAnimation, runOnChannel, setPendingFlip, takePendingFlip } from '../animation/events';

const PANEL_W = 460;
const SIDEBAR_W = 248;

export default function WorkspaceView({ dataset }: { dataset: DatasetKey }) {
  const navigate = useNavigate();
  const location = useLocation();
  const navType = useNavigationType();
  const params = useParams();
  const ws = useResearch((s) => s.workspaces[dataset]);
  const { select, setPanel, setPage, setPageSize, applyView, toggleFilter } = useResearch.getState();
  const manifest = useData((s) => s.manifest);
  const res = useWorkspaceResults(dataset);
  const desktop = useMedia('(min-width: 1024px)');
  const mobile = useMedia('(max-width: 767px)');
  const wide = useMedia('(min-width: 1280px)');
  const filtersOpen = useUi((s) => s.mobileFiltersOpen);
  // Between 1024 and 1279px an open case file needs the room, so the sidebar folds away and filters move to the sheet.
  const sidebarHidden = desktop && (ws.panel === 'expanded' || (!wide && ws.panel === 'open'));
  const setFiltersOpen = useUi((s) => s.setMobileFiltersOpen);
  const copy = DATASET_COPY[dataset];

  const root = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tableWrap = useRef<HTMLDivElement>(null);

  // ---------------- URL ⇄ state synchronisation ----------------
  const skipWrite = useRef(false);
  useLayoutEffect(() => {
    const sp = new URLSearchParams(location.search);
    const rid = params.recordId ? decodeURIComponent(params.recordId) : null;
    const cur = useResearch.getState().workspaces[dataset];
    const urlWins = [...sp.keys()].length > 0 || rid !== null || navType === 'POP';
    if (!urlWins) return;
    const view = parseView(dataset, sp);
    let changed = false;
    if (serializeView(view) !== serializeView(cur)) {
      applyView(dataset, view);
      changed = true;
    }
    if (rid !== cur.selectedId) {
      select(dataset, rid);
      changed = true;
    }
    if (changed) skipWrite.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, dataset]);

  const target = buildPath(dataset, ws);
  useEffect(() => {
    if (skipWrite.current) {
      skipWrite.current = false;
      return;
    }
    const current = location.pathname + location.search;
    if (target === current) return;
    const curRid = params.recordId ? decodeURIComponent(params.recordId) : null;
    navigate(target, { replace: curRid === ws.selectedId, state: { fromApp: true } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  // ---------------- Derived ----------------
  const selected = ws.selectedId ? (useData.getState()[dataset].byId.get(ws.selectedId) ?? null) : null;
  const selIndex = useMemo(() => (selected ? res.results.findIndex((r) => r.id === selected.id) : -1), [selected, res.results]);
  const resultsKey = `${dataset}|${ws.query}|${JSON.stringify(ws.filters)}|${ws.sort}|${ws.sortDir}|${ws.pageIndex}|${ws.pageSize}`;

  // Clamp page if results shrink.
  useEffect(() => {
    if (ws.pageIndex > res.pageCount - 1) setPage(dataset, res.pageCount - 1);
  }, [res.pageCount, ws.pageIndex, dataset, setPage]);

  const goTo = useCallback(
    (index: number) => {
      const r = res.results[index];
      if (!r) return;
      const page = Math.floor(index / ws.pageSize);
      if (page !== ws.pageIndex) setPage(dataset, page);
      select(dataset, r.id);
    },
    [res.results, ws.pageSize, ws.pageIndex, dataset, select, setPage],
  );

  // Keyboard: Escape closes the panel; [ and ] move between records.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'Escape' && ws.panel !== 'closed' && !filtersOpen) {
        if (ws.panel === 'expanded') setPanel(dataset, 'open');
        else setPanel(dataset, 'closed');
      } else if ((e.key === ']' || e.key === 'j') && selected) goTo(selIndex + 1);
      else if ((e.key === '[' || e.key === 'k') && selected) goTo(selIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ws.panel, selected, selIndex, goTo, dataset, setPanel, filtersOpen]);

  // ---------------- Entrance: shared-layout transition from the homepage ----------------
  useLayoutEffect(() => {
    const el = root.current!;
    const pending = takePendingFlip('open-dataset');
    const ctx = gsap.context(() => {
      if (pending && !isReducedMotion()) {
        const tl = gsap.timeline();
        tl.add(
          Flip.from(pending.state, {
            targets: el.querySelectorAll(`[data-flip-id="title-${dataset}"], [data-flip-id="count-${dataset}"]`),
            duration: DUR.datasetOpen * 0.8,
            ease: EASE.inOut,
            absolute: true,
            scale: true,
            zIndex: 30,
          }),
          0,
        );
        tl.fromTo(el.querySelectorAll('[data-enter="meta"]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.04, clearProps: 'transform,opacity' }, 0.18);
        tl.fromTo(sidebarRef.current, { opacity: 0, x: -18 }, { opacity: 1, x: 0, duration: 0.5, ease: EASE.out, clearProps: 'transform,opacity' }, 0.25);
        tl.fromTo(el.querySelector('[data-enter="toolbar"]'), { opacity: 0, scaleX: 0.97, transformOrigin: 'left center' }, { opacity: 1, scaleX: 1, duration: 0.45, clearProps: 'transform,opacity' }, 0.32);
        tl.fromTo(el.querySelectorAll('[data-thead]'), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.42);
        tl.add(() => void staggerRows(tableWrap.current), 0.48);
      } else if (!isReducedMotion()) {
        gsap.fromTo(el.querySelectorAll('[data-enter]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.03, clearProps: 'transform,opacity' });
      }
    }, el);
    return () => ctx.revert();
    // Only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------- Dataset switching ----------------
  const firstDataset = useRef(dataset);
  useLayoutEffect(() => {
    if (firstDataset.current === dataset) return;
    firstDataset.current = dataset;
    const el = root.current!;
    runOnChannel('switch', () => {
      const tl = gsap.timeline();
      if (isReducedMotion()) return tl.fromTo(el.querySelectorAll('[data-switch]'), { opacity: 0 }, { opacity: 1, duration: 0.1 });
      tl.fromTo(el.querySelectorAll('[data-switch-heading] .line-inner'), { yPercent: 100 }, { yPercent: 0, duration: 0.55, ease: EASE.expo });
      tl.fromTo(el.querySelectorAll('[data-switch]'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.42, stagger: 0.04, ease: EASE.out, clearProps: 'transform,opacity' }, 0.05);
      tl.add(() => void staggerRows(tableWrap.current), 0.18);
      return tl;
    });
  }, [dataset]);

  const switchDataset = (d: DatasetKey) => {
    emitAnimation('SWITCH_DATASET', d);
    const el = root.current!;
    const go = () => {
      const next = useResearch.getState().workspaces[d];
      navigate(buildPath(d, next), { state: { fromApp: true } });
    };
    if (isReducedMotion()) return go();
    runOnChannel('switch', () => gsap.timeline({ onComplete: go }).to(el.querySelectorAll('[data-switch]'), { opacity: 0, y: -6, duration: 0.16, ease: 'power2.in', stagger: 0.015 }));
  };

  const backToOverview = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    emitAnimation('RETURN_TO_OVERVIEW');
    const el = root.current!;
    setPendingFlip({ kind: 'return-home', state: Flip.getState(el.querySelectorAll(`[data-flip-id="title-${dataset}"], [data-flip-id="count-${dataset}"]`)) });
    if (isReducedMotion()) return navigate('/');
    runOnChannel('route', () =>
      gsap
        .timeline({ onComplete: () => navigate('/') })
        .to(el.querySelectorAll('[data-switch], [data-enter="toolbar"], [data-enter="meta"]'), { opacity: 0, y: 6, duration: 0.2, stagger: 0.01, ease: 'power2.in' }, 0)
        .to(sidebarRef.current, { opacity: 0, x: -12, duration: 0.2 }, 0),
    );
  };

  // ---------------- Investigation panel layout choreography ----------------
  const [renderedId, setRenderedId] = useState<string | null>(ws.panel !== 'closed' ? ws.selectedId : null);
  useEffect(() => {
    if (ws.panel !== 'closed' && ws.selectedId) setRenderedId(ws.selectedId);
  }, [ws.panel, ws.selectedId]);
  const panelRecord = renderedId ? (useData.getState()[dataset].byId.get(renderedId) ?? null) : null;
  const lastPanel = useRef(ws.panel);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const body = bodyRef.current;
    if (!panel || !body) return;
    const prev = lastPanel.current;
    lastPanel.current = ws.panel;
    const reduce = isReducedMotion();
    if (mobile) {
      // Full-width focused view.
      if (ws.panel !== 'closed') {
        gsap.set(panel, { width: '100%', display: 'block' });
        if (prev === 'closed') gsap.fromTo(panel, { xPercent: 100 }, { xPercent: 0, duration: reduce ? 0 : 0.36, ease: EASE.out });
      } else if (prev !== 'closed') {
        gsap.to(panel, { xPercent: 100, duration: reduce ? 0 : 0.28, ease: 'power2.in', onComplete: () => setRenderedId(null) });
      }
      return;
    }
    const full = body.clientWidth - (desktop && !sidebarHidden ? SIDEBAR_W : 0);
    const targetW = ws.panel === 'closed' ? 0 : ws.panel === 'expanded' ? Math.max(PANEL_W, body.clientWidth) : Math.min(PANEL_W, Math.max(360, full * 0.55));
    const sidebarW = sidebarHidden || !desktop ? 0 : SIDEBAR_W;
    emitAnimation(ws.panel === 'closed' ? 'CLOSE_INVESTIGATION' : ws.panel === 'expanded' ? 'EXPAND_INVESTIGATION' : 'OPEN_INVESTIGATION');
    runOnChannel('panel', () => {
      const tl = gsap.timeline({ defaults: { duration: reduce ? 0 : DUR.panel, ease: EASE.inOut } });
      tl.set(panel, { display: 'block', xPercent: 0 });
      tl.to(panel, { width: targetW }, 0);
      if (sidebarRef.current && desktop) tl.to(sidebarRef.current, { width: sidebarW, opacity: sidebarW ? 1 : 0 }, 0);
      if (tableWrap.current) tl.to(tableWrap.current, { opacity: ws.panel === 'expanded' ? 0 : 1 }, 0);
      if (ws.panel === 'closed')
        tl.call(() => {
          gsap.set(panel, { display: 'none' });
          setRenderedId(null);
        });
      return tl;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.panel, desktop, mobile, wide]);

  const onSelect = (id: string) => {
    if (id === ws.selectedId && ws.panel !== 'closed') return;
    select(dataset, id);
  };

  const applyCategory = (c: string) => {
    if (!ws.filters.categories.includes(c)) toggleFilter(dataset, 'categories', c);
  };
  const applyReason = (r: string) => {
    if (!ws.filters.reasons.includes(r)) toggleFilter(dataset, 'reasons', r);
  };

  // Rows enter after a filter update (only the visible region).
  const prevKey = useRef(resultsKey);
  useEffect(() => {
    if (prevKey.current === resultsKey) return;
    prevKey.current = resultsKey;
    emitAnimation('UPDATE_FILTERS');
  }, [resultsKey]);

  const showingFrom = res.results.length ? ws.pageIndex * ws.pageSize + 1 : 0;
  const showingTo = Math.min(res.results.length, (ws.pageIndex + 1) * ws.pageSize);
  const entry = manifest?.datasets[dataset];

  return (
    <div ref={root} className="scroll-thin flex h-full flex-col overflow-hidden max-md:overflow-y-auto">
      {/* Header */}
      <header className="shrink-0 px-[var(--gutter)] pt-4 lg:pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" data-enter="meta" className="text-[13px] text-muted">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link to="/" onClick={backToOverview} className="hover:text-accent">
                  Research Repository
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="text-ink">
                {copy.title}
              </li>
            </ol>
          </nav>
          <div data-enter="meta">
            <DatasetSwitcher value={dataset} onChange={switchDataset} size={mobile ? 'sm' : 'md'} />
          </div>
        </div>
        <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(320px,1fr)_minmax(560px,1.35fr)] xl:items-end">
          <div>
            <p data-enter="meta" className="t-eyebrow">
              {copy.eyebrow}
            </p>
            <h1 data-switch-heading className="mt-1.5">
              <span className="line-mask">
                <span className="line-inner">
                  <span data-flip-id={`title-${dataset}`} className="t-ui inline-block text-[28px] font-extrabold leading-[1.1] tracking-[-0.025em] text-ink lg:text-[34px]">
                    {copy.headline}
                  </span>
                </span>
              </span>
            </h1>
            <p data-switch className="mt-1 text-[15px] text-body">
              {dataset === 'manual' ? copy.supporting : copy.tagline}
            </p>
          </div>
          <div data-switch>{res.status === 'ready' && <StatsRow dataset={dataset} all={res.all} matching={res.results.length} />}</div>
        </div>
        {copy.notice && (
          <p data-switch className="mt-3 flex items-start gap-2 rounded-[var(--radius)] border border-line bg-surface px-3 py-2 text-[13.5px] leading-snug text-body">
            <Info size={15} className="mt-[2px] shrink-0 text-flagged" aria-hidden="true" />
            {copy.notice}
          </p>
        )}
      </header>

      {/* Body */}
      <div ref={bodyRef} className="mt-4 flex min-h-0 flex-1 border-t border-line max-md:h-[calc(100dvh-var(--nav-h))] max-md:flex-none">
        {desktop && (
          <aside ref={sidebarRef} aria-label="Filters" inert={sidebarHidden} className="shrink-0 overflow-hidden border-r border-line bg-bg" style={{ width: sidebarHidden ? 0 : SIDEBAR_W }}>
            <div className="h-full w-[248px] px-4 pt-4" data-switch>
              {res.status === 'ready' && <FilterSidebar dataset={dataset} all={res.all} facets={res.facets} />}
            </div>
          </aside>
        )}

        <section aria-label="Research records" className="flex min-w-0 flex-1 flex-col bg-surface">
          <div className="shrink-0 space-y-2 border-b border-line px-4 py-3 lg:px-5" data-enter="toolbar">
            <Toolbar dataset={dataset} results={res.results} onOpenFilters={() => setFiltersOpen(true)} showFiltersButton={!desktop || sidebarHidden} />
            <ActiveFilters dataset={dataset} />
          </div>
          <div ref={tableWrap} className="relative min-h-0 flex-1" data-switch>
            {res.status === 'error' ? (
              <div className="grid h-full place-items-center p-8 text-center">
                <div>
                  <p className="text-[15px] text-body">This research collection could not be loaded. Please try again.</p>
                  <button type="button" onClick={() => useData.getState().loadDataset(dataset)} className="t-ui mt-3 rounded-md border border-line px-3 py-1.5 text-[13.5px] font-semibold text-accent hover:border-accent">
                    Try again
                  </button>
                </div>
              </div>
            ) : res.status !== 'ready' ? (
              <div className="grid h-full place-items-center text-[14px] text-muted" role="status">
                Loading research datasets.
              </div>
            ) : res.results.length === 0 && !res.searching ? (
              <div className="grid h-full place-items-center p-8 text-center">
                <div>
                  <p className="t-ui text-[16px] font-semibold text-ink">No instances match your current filters.</p>
                  <p className="mt-1 text-[14px] text-muted">Try removing a filter or broadening your search.</p>
                  <button
                    type="button"
                    onClick={() => {
                      useResearch.getState().resetFilters(dataset);
                      useResearch.getState().setQuery(dataset, '');
                    }}
                    className="t-ui mt-4 rounded-md border border-line px-3 py-1.5 text-[13.5px] font-semibold text-accent hover:border-accent"
                  >
                    Reset search and filters
                  </button>
                </div>
              </div>
            ) : (
              <ResearchTable dataset={dataset} rows={res.page} onSelect={onSelect} resultsKey={resultsKey} />
            )}
          </div>
          {/* Footer */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line bg-surface px-4 py-2.5 text-[13px] text-muted lg:px-5" data-switch>
            <p aria-live="polite">
              {res.status === 'ready' ? (
                <>
                  Showing <span className="t-num text-ink">{showingFrom.toLocaleString('en-US')}–{showingTo.toLocaleString('en-US')}</span> of <span className="t-num text-ink">{res.results.length.toLocaleString('en-US')}</span> instances
                  {res.results.length !== res.all.length && (
                    <span>
                      {' '}
                      (filtered from <span className="t-num">{res.all.length.toLocaleString('en-US')}</span>)
                    </span>
                  )}
                  {res.searching && <span className="ml-2 italic">Searching…</span>}
                  {res.search && res.search.fuzzy.length > 0 && <span className="ml-2">· includes {res.search.fuzzy.length} approximate {res.search.fuzzy.length === 1 ? 'match' : 'matches'}</span>}
                </>
              ) : (
                ' '
              )}
            </p>
            <div className="flex items-center gap-3">
              {entry && <span className="t-num hidden text-[12px] 2xl:inline">v{entry.version}</span>}
              <label className="flex items-center gap-1.5">
                <span className="hidden sm:inline">Rows</span>
                <select value={ws.pageSize} onChange={(e) => setPageSize(dataset, Number(e.target.value))} className="t-num rounded-[4px] border border-line bg-surface px-1.5 py-1 text-[12.5px] text-ink focus:border-accent focus:outline-none" aria-label="Rows per page">
                  {PAGE_SIZES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <nav aria-label="Pagination" className="flex items-center gap-1">
                <button type="button" disabled={ws.pageIndex === 0} onClick={() => setPage(dataset, ws.pageIndex - 1)} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-[4px] border border-line text-ink hover:border-accent disabled:opacity-40">
                  <ChevronLeft size={15} />
                </button>
                <span className="t-num px-1.5 text-[12.5px]">
                  <span className="sr-only">Page </span>
                  {ws.pageIndex + 1} / {res.pageCount}
                </span>
                <button type="button" disabled={ws.pageIndex >= res.pageCount - 1} onClick={() => setPage(dataset, ws.pageIndex + 1)} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-[4px] border border-line text-ink hover:border-accent disabled:opacity-40">
                  <ChevronRight size={15} />
                </button>
              </nav>
            </div>
          </div>
        </section>

        {/* Investigation panel */}
        <aside
          ref={panelRef}
          aria-label={copy.recordLabel}
          aria-labelledby={panelRecord ? 'investigation-title' : undefined}
          className={`shrink-0 overflow-hidden border-l border-line bg-surface ${mobile ? 'fixed inset-0 top-[var(--nav-h)] z-30 border-0' : 'relative'}`}
          style={{ width: 0, display: 'none' }}
        >
          <div className="h-full" style={{ minWidth: mobile ? undefined : 360 }}>
            {panelRecord && (
              <InvestigationPanel
                dataset={dataset}
                record={panelRecord}
                index={selIndex}
                total={res.results.length}
                expanded={ws.panel === 'expanded'}
                onClose={() => setPanel(dataset, 'closed')}
                onPrev={() => goTo(selIndex - 1)}
                onNext={() => goTo(selIndex + 1)}
                onToggleExpand={() => setPanel(dataset, ws.panel === 'expanded' ? 'open' : 'expanded')}
                onApplyCategory={applyCategory}
                onApplyReason={dataset === 'flagged' ? applyReason : undefined}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Mobile / tablet filter sheet */}
      {(!desktop || sidebarHidden) && filtersOpen && (
        <FilterSheet onClose={() => setFiltersOpen(false)} count={res.results.length}>
          {res.status === 'ready' && <FilterSidebar dataset={dataset} all={res.all} facets={res.facets} />}
        </FilterSheet>
      )}
    </div>
  );
}

function FilterSheet({ children, onClose, count }: { children: React.ReactNode; onClose: () => void; count: number }) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduce = isReducedMotion();
    gsap.fromTo(scrim.current, { opacity: 0 }, { opacity: 1, duration: reduce ? 0 : 0.25 });
    gsap.fromTo(sheet.current, { yPercent: 100 }, { yPercent: 0, duration: reduce ? 0 : 0.38, ease: EASE.out });
    const prev = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLElement>('button, input')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => {
    const reduce = isReducedMotion();
    gsap.to(scrim.current, { opacity: 0, duration: reduce ? 0 : 0.2 });
    gsap.to(sheet.current, { yPercent: 100, duration: reduce ? 0 : 0.26, ease: 'power2.in', onComplete: onClose });
  };
  return (
    <div className="fixed inset-0 z-50">
      <div ref={scrim} className="absolute inset-0 bg-[rgb(20_38_61/0.28)]" onClick={close} aria-hidden="true" />
      <div ref={sheet} role="dialog" aria-modal="true" aria-label="Filters" className="absolute inset-x-0 bottom-0 flex max-h-[86dvh] flex-col rounded-t-[14px] border-t border-line bg-surface shadow-[var(--shadow-lg)]">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="mx-auto h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
          <button type="button" onClick={close} aria-label="Close filters" className="absolute right-3 top-2 grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-selected">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden px-5 pt-3">{children}</div>
        <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={close} className="t-ui h-12 w-full rounded-md bg-accent text-[15px] font-semibold text-white hover:bg-accent-strong">
            Show {count.toLocaleString('en-US')} {count === 1 ? 'instance' : 'instances'}
          </button>
        </div>
      </div>
    </div>
  );
}
