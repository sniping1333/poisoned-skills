import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import type { DatasetKey, ResearchRecord } from '../../types/research';
import { DATASET_COPY, isManual, recordCategories, recordClassification, type SortKey } from '../../data/config';
import { useResearch } from '../../store/research';
import { usePreferences } from '../../store/preferences';
import { ClassLabel } from '../research/ClassDot';
import { Highlight } from '../research/Highlight';
import { Flip, gsap, isReducedMotion } from '../../animation/motion';

const col = createColumnHelper<ResearchRecord>();

interface Props {
  dataset: DatasetKey;
  rows: ResearchRecord[];
  onSelect: (id: string) => void;
  resultsKey: string;
}

function CategoryCell({ cats, query }: { cats: string[]; query: string }) {
  if (!cats.length) return <span className="text-[13px] text-muted">—</span>;
  const shown = cats.slice(0, 1);
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {shown.map((c) => (
        <span key={c} className="truncate text-[13px] text-body" title={c}>
          <Highlight text={c} query={query} />
        </span>
      ))}
      {cats.length > 1 && (
        <span className="t-num shrink-0 rounded-[3px] border border-line px-1 text-[11.5px] text-muted" title={cats.slice(1).join(', ')}>
          +{cats.length - 1}
        </span>
      )}
    </span>
  );
}

export function ResearchTable({ dataset, rows, onSelect, resultsKey }: Props) {
  const ws = useResearch((s) => s.workspaces[dataset]);
  const setSort = useResearch((s) => s.setSort);
  const setScrollTop = useResearch((s) => s.setScrollTop);
  const density = usePreferences((s) => s.density);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const [width, setWidth] = useState(1000);
  const rowH = density === 'compact' ? 46 : 62;
  const q = ws.query;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const combined = width < 760 || !ws.columns.repository;
  const narrow = width < 560;

  const columns = useMemo<ColumnDef<ResearchRecord, unknown>[]>(() => {
    const c: ColumnDef<ResearchRecord, unknown>[] = [
      col.display({
        id: 'name',
        header: 'Skill name',
        meta: { sort: 'name', width: combined ? 'auto' : '30%' },
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="min-w-0">
              <a
                href={`${DATASET_COPY[dataset].route}/${encodeURIComponent(r.id)}`}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                }}
                tabIndex={-1}
                className="t-ui block truncate text-[14.5px] font-semibold text-ink transition-colors duration-200 group-hover:text-accent-strong"
                title={r.skillName}
              >
                <Highlight text={r.skillName.trim() || '(unnamed skill)'} query={q} />
              </a>
              {combined && (
                <span className="mt-0.5 block truncate font-mono text-[12px] text-muted" title={r.repository ?? undefined}>
                  {r.repository ? <Highlight text={r.repository} query={q} /> : 'Repository not derivable'}
                </span>
              )}
            </div>
          );
        },
      }),
    ];
    if (!combined)
      c.push(
        col.display({
          id: 'repository',
          header: 'Repository',
          meta: { sort: 'repository', width: '22%' },
          cell: ({ row }) => (
            <span className="block truncate font-mono text-[12.5px] text-muted" title={row.original.repository ?? undefined}>
              {row.original.repository ? <Highlight text={row.original.repository} query={q} /> : '—'}
            </span>
          ),
        }),
      );
    if (ws.columns.identifier && !narrow)
      c.push(
        col.display({
          id: 'identifier',
          header: dataset === 'manual' ? 'Record ID' : 'Skill ID',
          meta: { sort: dataset === 'flagged' ? 'id' : undefined, width: '110px' },
          cell: ({ row }) => <span className="t-num text-[12.5px] text-muted"><Highlight text={row.original.id} query={q} /></span>,
        }),
      );
    if (!narrow || dataset === 'manual')
      c.push(
        col.display({
          id: 'classification',
          header: dataset === 'manual' ? 'Classification' : 'Research status',
          meta: { sort: dataset === 'manual' ? 'classification' : undefined, width: dataset === 'manual' ? '150px' : '160px' },
          cell: ({ row }) => <ClassLabel value={recordClassification(row.original)} size="sm" />,
        }),
      );
    if (ws.columns.categories && !narrow)
      c.push(
        col.display({
          id: 'categories',
          header: dataset === 'manual' ? 'Security categories' : 'Flagged category',
          meta: { sort: 'category', width: '24%' },
          cell: ({ row }) => <CategoryCell cats={recordCategories(row.original)} query={q} />,
        }),
      );
    if (dataset === 'manual' && ws.columns.ranking && width >= 980)
      c.push(
        col.display({
          id: 'ranking',
          header: 'Ranking',
          meta: { sort: 'ranking', width: '15%' },
          cell: ({ row }) => {
            const r = row.original;
            const v = isManual(r) ? r.ranking : null;
            return v ? <span className="block truncate text-[13px] text-body" title={v}>{v}</span> : <span className="text-[13px] text-muted">—</span>;
          },
        }),
      );
    c.push(
      col.display({
        id: 'action',
        header: () => <span className="sr-only">Open investigation</span>,
        meta: { width: '44px' },
        cell: () => <ChevronRight size={16} className="ml-auto text-muted transition-transform duration-200 group-hover:translate-x-[3px] group-hover:text-accent" aria-hidden="true" />,
      }),
    );
    return c;
  }, [dataset, combined, narrow, ws.columns, width, q]);

  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.id, manualSorting: true, manualPagination: true });
  const modelRows = table.getRowModel().rows;

  const virtualizer = useVirtualizer({ count: modelRows.length, getScrollElement: () => scrollRef.current, estimateSize: () => rowH, overscan: 10 });
  useEffect(() => virtualizer.measure(), [rowH, virtualizer]);

  // Restore scroll position when returning to this dataset.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = ws.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset]);

  // Keep the selected row visible.
  useEffect(() => {
    if (!ws.selectedId) return;
    const i = modelRows.findIndex((r) => r.id === ws.selectedId);
    if (i >= 0) virtualizer.scrollToIndex(i, { align: 'auto' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.selectedId]);

  // Shared-layout row transition when results change: persisting rows glide, new rows fade in.
  const flipState = useRef<Flip.FlipState | null>(null);
  const lastKey = useRef(resultsKey);
  if (lastKey.current !== resultsKey && tbodyRef.current && !isReducedMotion()) {
    try {
      flipState.current = Flip.getState(tbodyRef.current.querySelectorAll('[data-row]'));
    } catch {
      flipState.current = null;
    }
  }
  useLayoutEffect(() => {
    if (lastKey.current === resultsKey) return;
    lastKey.current = resultsKey;
    const st = flipState.current;
    flipState.current = null;
    if (!st || !tbodyRef.current) return;
    const targets = tbodyRef.current.querySelectorAll('[data-row]');
    const tl = Flip.from(st, {
      targets,
      duration: 0.32,
      ease: 'power2.out',
      onEnter: (els) => gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.24, stagger: 0.012 }),
    });
    return () => {
      tl.progress(1).kill();
    };
  }, [resultsKey]);

  const items = virtualizer.getVirtualItems();
  const padTop = items.length ? items[0].start : 0;
  const padBottom = items.length ? virtualizer.getTotalSize() - items[items.length - 1].end : 0;

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, index: number, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(id);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(0, Math.min(modelRows.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)));
      virtualizer.scrollToIndex(next);
      requestAnimationFrame(() => tbodyRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus());
    }
  };

  const headerSort = (key: SortKey | undefined) => {
    if (!key) return;
    setSort(dataset, key, ws.sort === key ? (ws.sortDir === 'asc' ? 'desc' : 'asc') : 'asc');
  };

  return (
    <div
      ref={scrollRef}
      className="relative h-full overflow-auto scroll-thin"
      onScroll={(e) => {
        const top = (e.target as HTMLDivElement).scrollTop;
        window.clearTimeout((scrollRef.current as unknown as { _t?: number })?._t);
        (scrollRef.current as unknown as { _t?: number })._t = window.setTimeout(() => setScrollTop(dataset, top), 150);
      }}
    >
      <table className="w-full table-fixed border-collapse text-left" aria-rowcount={rows.length + 1} aria-label={`${DATASET_COPY[dataset].title} records`}>
        <thead className="sticky top-0 z-10 bg-surface/95 backdrop-blur-sm">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id} className="border-b border-line" data-thead>
              {hg.headers.map((h) => {
                const meta = h.column.columnDef.meta as { sort?: SortKey; width?: string } | undefined;
                const sorted = meta?.sort && ws.sort === meta.sort;
                return (
                  <th key={h.id} scope="col" style={{ width: meta?.width }} aria-sort={sorted ? (ws.sortDir === 'asc' ? 'ascending' : 'descending') : undefined} className="t-ui px-4 py-2.5 text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted first:pl-5">
                    {meta?.sort ? (
                      <button type="button" onClick={() => headerSort(meta.sort)} className={`inline-flex items-center gap-1 uppercase hover:text-ink ${sorted ? 'text-ink' : ''}`}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {sorted ? ws.sortDir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} /> : null}
                      </button>
                    ) : (
                      flexRender(h.column.columnDef.header, h.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody ref={tbodyRef}>
          {padTop > 0 && (
            <tr aria-hidden="true">
              <td style={{ height: padTop }} colSpan={columns.length} />
            </tr>
          )}
          {items.map((vi) => {
            const row = modelRows[vi.index];
            const selected = row.id === ws.selectedId;
            return (
              <tr
                key={row.id}
                data-row
                data-flip-id={`row-${row.id}`}
                data-index={vi.index}
                aria-rowindex={ws.pageIndex * ws.pageSize + vi.index + 2}
                aria-selected={selected}
                tabIndex={selected || (!ws.selectedId && vi.index === 0) ? 0 : -1}
                onClick={() => onSelect(row.id)}
                onKeyDown={(e) => onRowKey(e, vi.index, row.id)}
                style={{ height: rowH }}
                className={`group relative cursor-pointer border-b border-line/80 outline-none transition-colors duration-150 focus-visible:bg-selected ${selected ? 'bg-selected' : 'hover:bg-selected/60'}`}
              >
                {row.getVisibleCells().map((cell, ci) => (
                  <td key={cell.id} className={`overflow-hidden px-4 align-middle first:pl-5 ${ci === 0 ? 'relative' : ''}`}>
                    {ci === 0 && <span aria-hidden="true" className={`absolute bottom-2 left-0 top-2 w-[2px] rounded-r-full bg-accent transition-opacity duration-200 ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'}`} />}
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            );
          })}
          {padBottom > 0 && (
            <tr aria-hidden="true">
              <td style={{ height: padBottom }} colSpan={columns.length} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
