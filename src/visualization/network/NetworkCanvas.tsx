/**
 * Force-directed research network (d3-force + d3-zoom on SVG).
 * The simulation runs once per graph, settles, and stops. Positions are written directly to
 * the DOM on each tick; React only owns the surrounding controls.
 */
import { useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { gsap, EASE } from '../../animation/motion';
import type { Graph, GraphLink, GraphNode, NodeKind } from './graph';
import { CLASSIFICATION_META } from '../../data/config';

type SimNode = GraphNode & d3.SimulationNodeDatum;
type SimLink = Omit<GraphLink, 'source' | 'target'> & d3.SimulationLinkDatum<SimNode>;

export interface NetworkCanvasProps {
  graph: Graph;
  graphKey: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  highlight: string;
  reduced: boolean;
  resetToken: number;
  zoomToken: { dir: 1 | -1; n: number };
  label: string;
}

const CENTRAL: NodeKind[] = ['category', 'classification'];

export function nodeColor(n: GraphNode): string {
  if (n.kind === 'category') return 'var(--c-accent)';
  if (n.kind === 'classification' && n.classification) return CLASSIFICATION_META[n.classification].color;
  return 'var(--c-sage)';
}

function truncate(s: string, n: number) {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function NetworkCanvas({ graph, graphKey, selectedId, onSelect, highlight, reduced, resetToken, zoomToken, label }: NetworkCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const api = useRef<{
    zoom: d3.ZoomBehavior<SVGSVGElement, unknown>;
    fit: (animate: boolean) => void;
    nodes: SimNode[];
    links: SimLink[];
    sim: d3.Simulation<SimNode, SimLink>;
    showLabel: (n: SimNode) => boolean;
  } | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  /* ---------------- build & simulate ---------------- */
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    const width = svgEl.clientWidth || 800;
    const height = svgEl.clientHeight || 600;

    const nodes: SimNode[] = graph.nodes.map((n) => ({ ...n }));
    const links: SimLink[] = graph.links.map((l) => ({ ...l }));
    const maxRecords = d3.max(nodes, (n) => n.records) ?? 1;
    const maxCount = d3.max(links, (l) => l.count) ?? 1;
    const rScale = d3.scaleSqrt().domain([1, Math.max(2, maxRecords)]).range([5, 24]);
    const radius = (n: SimNode) => (n.kind === 'skill' ? 4.5 : rScale(Math.max(1, n.records)));
    const wScale = d3.scaleSqrt().domain([1, Math.max(2, maxCount)]).range([0.7, 4]);
    const manyNodes = nodes.length > 60;
    // Labels: central nodes always; secondary nodes when few, otherwise the largest ones.
    // Every label appears on hover, focus in the node list, or selection.
    const secondary = nodes.filter((n) => !CENTRAL.includes(n.kind)).sort((a, b) => b.records - a.records);
    const narrow = width < 560;
    const labelled = new Set(narrow ? [] : secondary.length <= 24 ? secondary.map((n) => n.id) : secondary.filter((n) => n.kind !== 'skill').slice(0, 14).map((n) => n.id));
    const showLabel = (n: SimNode) => CENTRAL.includes(n.kind) || labelled.has(n.id);

    // Seed central nodes near the centre for a calm, deterministic-feeling layout.
    const central = nodes.filter((n) => CENTRAL.includes(n.kind));
    central.forEach((n, i) => {
      const a = (i / Math.max(1, central.length)) * Math.PI * 2;
      n.x = width / 2 + Math.cos(a) * 60;
      n.y = height / 2 + Math.sin(a) * 60;
    });
    nodes.forEach((n, i) => {
      if (n.x === undefined) {
        const a = (i / nodes.length) * Math.PI * 2 * 7;
        n.x = width / 2 + Math.cos(a) * (180 + (i % 5) * 20);
        n.y = height / 2 + Math.sin(a) * (180 + (i % 5) * 20);
      }
    });

    let labelScale = 1;
    const root = svg.append('g').attr('class', 'zoom-layer');
    const linkG = root.append('g').attr('class', 'links');
    const nodeG = root.append('g').attr('class', 'nodes');

    const linkSel = linkG
      .selectAll<SVGLineElement, SimLink>('line')
      .data(links)
      .join('line')
      .attr('pathLength', 1)
      .style('stroke', 'var(--c-line-strong)')
      .style('stroke-width', (l) => wScale(l.count))
      .style('stroke-linecap', 'round')
        .style('stroke-dasharray', (l) => (l.kind === 'co-occurrence' ? '0.012 0.01' : '1'))
      .style('opacity', 0.85);

    const nodeSel = nodeG
      .selectAll<SVGGElement, SimNode>('g')
      .data(nodes, (n) => n.id)
      .join('g')
      .attr('class', 'node')
      .style('cursor', 'pointer')
      .on('click', (e: MouseEvent, n) => {
        e.stopPropagation();
        onSelectRef.current(n.id);
      })
      .on('pointerenter', function () {
        d3.select(this).raise().select('text.label').style('display', 'inline');
      })
      .on('pointerleave', function (_e, n) {
        const sel = svgEl.dataset.selectedNeighbours?.split('\u0001') ?? [];
        d3.select(this).select('text.label').style('display', showLabel(n) || sel.includes(n.id) ? 'inline' : 'none');
      });
    nodeSel.append('title').text((n) => `${n.label} — ${n.records.toLocaleString('en-US')} ${n.records === 1 ? 'record' : 'records'}`);
    nodeSel
      .append('circle')
      .attr('class', 'halo')
      .attr('r', (n) => radius(n) + 5)
      .style('fill', 'none')
      .style('stroke', 'var(--c-accent)')
      .style('stroke-width', 1.5)
      .style('opacity', 0);
    nodeSel
      .append('circle')
      .attr('class', 'dot')
      .attr('r', radius)
      .style('fill', (n) => (n.kind === 'skill' ? 'var(--c-surface)' : nodeColor(n)))
      .style('fill-opacity', (n) => (n.kind === 'category' ? 0.92 : n.kind === 'classification' ? 0.85 : 0.75))
      .style('stroke', (n) => (n.kind === 'skill' ? (n.classification ? CLASSIFICATION_META[n.classification].color : 'var(--c-sage)') : 'var(--c-surface)'))
      .style('stroke-width', (n) => (n.kind === 'skill' ? 1.6 : 1.5));
    const labelSel = nodeSel
      .append('text')
      .attr('class', 'label')
      .attr('x', (n) => radius(n) + 6)
      .attr('dy', '0.34em')
      .text((n) => truncate(n.label, n.kind === 'reason' ? 42 : 34))
      .style('font-family', 'var(--font-sans)')
      .style('font-size', (n) => (CENTRAL.includes(n.kind) ? '12.5px' : '11.5px'))
      .style('font-weight', (n) => (CENTRAL.includes(n.kind) ? 600 : 400))
      .style('fill', (n) => (CENTRAL.includes(n.kind) ? 'var(--c-ink)' : 'var(--c-body)'))
      .style('paint-order', 'stroke')
      .style('stroke', 'var(--c-bg)')
      .style('stroke-width', 3)
      .style('stroke-linejoin', 'round')
      .style('pointer-events', 'none')
      .style('display', (n) => (showLabel(n) ? null : 'none'));

    const sim = d3
      .forceSimulation<SimNode, SimLink>(nodes)
      .force(
        'link',
        d3
          .forceLink<SimNode, SimLink>(links)
          .id((n) => n.id)
          .distance((l) => {
            const s = l.source as SimNode;
            const t = l.target as SimNode;
            if (s.kind === 'skill' || t.kind === 'skill') return 80;
            return l.kind === 'co-occurrence' ? 120 : 95 + radius(s) + radius(t);
          })
          .strength((l) => 0.12 + 0.5 * (l.count / maxCount)),
      )
      .force('charge', d3.forceManyBody<SimNode>().strength((n) => (n.kind === 'skill' ? -120 : manyNodes ? -170 : -320)))
      .force('collide', d3.forceCollide<SimNode>().radius((n) => radius(n) + (showLabel(n) ? 14 : 7)).iterations(2))
      .force('x', d3.forceX(width / 2).strength(0.05))
      .force('y', d3.forceY(height / 2).strength(0.07))
      .alphaDecay(0.035)
      .velocityDecay(0.42);
    // Secondary nodes (reasons, repositories, skills) settle on a ring around the central
    // categories/classifications, which keeps labels legible and the layout calm.
    const ring = central.length > 0 && secondary.length > 8;
    if (ring) {
      const R = Math.max(180, Math.min(380, 140 + secondary.length * 4));
      const inner = central.length > 1 ? R * 0.32 : 0;
      sim.force('radial', d3.forceRadial<SimNode>((n) => (CENTRAL.includes(n.kind) ? inner : R), width / 2, height / 2).strength((n) => (CENTRAL.includes(n.kind) ? 0.5 : 0.65)));
      sim.force('x', d3.forceX<SimNode>(width / 2).strength((n) => (CENTRAL.includes(n.kind) ? 0.08 : 0)));
      sim.force('y', d3.forceY<SimNode>(height / 2).strength((n) => (CENTRAL.includes(n.kind) ? 0.08 : 0)));
      (sim.force('link') as d3.ForceLink<SimNode, SimLink>).strength((l) => 0.03 + 0.12 * (l.count / maxCount));
      sim.force('charge', d3.forceManyBody<SimNode>().strength((n) => (CENTRAL.includes(n.kind) ? -520 : secondary.length > 60 ? -60 : -140)));
    }

    const tick = () => {
      linkSel
        .attr('x1', (l) => (l.source as SimNode).x ?? 0)
        .attr('y1', (l) => (l.source as SimNode).y ?? 0)
        .attr('x2', (l) => (l.target as SimNode).x ?? 0)
        .attr('y2', (l) => (l.target as SimNode).y ?? 0);
      nodeSel.attr('transform', (n) => `translate(${n.x ?? 0},${n.y ?? 0})`);
      if (ring)
        labelSel
          .attr('text-anchor', (n) => (!CENTRAL.includes(n.kind) && (n.x ?? 0) < width / 2 ? 'end' : 'start'))
          .attr('x', (n) => (!CENTRAL.includes(n.kind) && (n.x ?? 0) < width / 2 ? -1 : 1) * (radius(n) + 6 * labelScale));
    };

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.25, 4])
      .on('zoom', (e) => {
        root.attr('transform', e.transform.toString());
        // Counter-scale labels so they stay legible without dominating when zoomed in.
        const f = 1 / Math.sqrt(Math.max(0.5, e.transform.k));
        labelScale = f;
        labelSel.style('font-size', (n) => `${(CENTRAL.includes(n.kind) ? 12.5 : 11.5) * f}px`);
        tick();
      });
    svg.call(zoom).on('dblclick.zoom', null);
    svg.on('click', () => onSelectRef.current(null));

    const fit = (animate: boolean) => {
      if (!nodes.length) return;
      // Fit to the rendered bounds (nodes and visible labels) in layout coordinates.
      const bb = (root.node() as SVGGElement).getBBox();
      const w = svgEl.clientWidth || width;
      const h = svgEl.clientHeight || height;
      const pad = 28;
      const k = Math.min(1.25, Math.max(0.3, Math.min((w - pad * 2) / Math.max(1, bb.width), (h - pad * 2) / Math.max(1, bb.height))));
      const target = d3.zoomIdentity.translate(w / 2 - k * (bb.x + bb.width / 2), h / 2 - k * (bb.y + bb.height / 2)).scale(k);
      if (animate) svg.transition().duration(800).ease(d3.easeCubicInOut).call(zoom.transform, target);
      else svg.call(zoom.transform, target);
    };

    api.current = { zoom, fit, nodes, links, sim, showLabel };

    const tweens: gsap.core.Animation[] = [];
    if (reduced) {
      sim.stop();
      sim.tick(320);
      tick();
      fit(false);
    } else {
      // Progressive reveal: central nodes, then related nodes, then connecting lines.
      sim.on('tick', tick);
      const order = [...nodes].sort((a, b) => Number(!CENTRAL.includes(a.kind)) - Number(!CENTRAL.includes(b.kind)) || b.records - a.records);
      const rank = new Map(order.map((n, i) => [n.id, i] as const));
      nodeSel.style('opacity', 0);
      const els = nodeSel.nodes().sort((a, b) => (rank.get(d3.select<SVGGElement, SimNode>(a).datum().id) ?? 0) - (rank.get(d3.select<SVGGElement, SimNode>(b).datum().id) ?? 0));
      const centralCount = nodes.filter((n) => CENTRAL.includes(n.kind)).length;
      const later = els.slice(centralCount);
      if (centralCount) tweens.push(gsap.to(els.slice(0, centralCount), { opacity: 1, duration: 0.45, stagger: 0.06, ease: EASE.out }));
      if (later.length) tweens.push(gsap.to(later, { opacity: 1, duration: 0.4, stagger: Math.min(0.02, 0.9 / Math.max(1, els.length)), delay: 0.3, ease: EASE.out }));
      const solid = linkSel.filter((l) => l.kind !== 'co-occurrence').style('stroke-dashoffset', 1).nodes();
      if (solid.length) tweens.push(gsap.to(solid, { strokeDashoffset: 0, duration: 0.9, delay: 0.45, stagger: Math.min(0.01, 0.6 / Math.max(1, solid.length)), ease: 'power2.inOut' }));
      const dotted = linkSel.filter((l) => l.kind === 'co-occurrence').style('opacity', 0).nodes();
      if (dotted.length) tweens.push(gsap.to(dotted, { opacity: 0.85, duration: 0.6, delay: 0.8 }));
      tick();
      fit(false);
      let fitted = false;
      sim.on('tick.fit', () => {
        if (!fitted && sim.alpha() < 0.12) {
          fitted = true;
          fit(true);
        }
      });
    }

    return () => {
      sim.stop();
      sim.on('tick', null).on('tick.fit', null);
      tweens.forEach((t) => t.kill());
      svg.interrupt();
      svg.on('.zoom', null).on('click', null);
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphKey, reduced]);

  /* ---------------- selection & search emphasis ---------------- */
  useEffect(() => {
    const svgEl = svgRef.current;
    const a = api.current;
    if (!svgEl || !a) return;
    const svg = d3.select(svgEl);
    const term = highlight.trim().toLowerCase();
    const neighbours = new Set<string>();
    if (selectedId) {
      neighbours.add(selectedId);
      for (const l of a.links) {
        const s = (l.source as SimNode).id;
        const t = (l.target as SimNode).id;
        if (s === selectedId) neighbours.add(t);
        if (t === selectedId) neighbours.add(s);
      }
    }
    const dur = reduced ? 0 : 200;
    svg
      .selectAll<SVGGElement, SimNode>('g.node')
      .transition()
      .duration(dur)
      .style('opacity', (n) => (selectedId ? (neighbours.has(n.id) ? 1 : 0.14) : term ? (n.label.toLowerCase().includes(term) ? 1 : 0.25) : 1));
    svg
      .selectAll<SVGCircleElement, SimNode>('circle.halo')
      .style('opacity', (n) => (n.id === selectedId || (term && !selectedId && n.label.toLowerCase().includes(term)) ? 1 : 0))
      .style('stroke', (n) => (n.id === selectedId ? 'var(--c-ink)' : 'var(--c-accent)'));
    svg
      .selectAll<SVGTextElement, SimNode>('text.label')
      .style('display', (n) => (a.showLabel(n) || (selectedId && neighbours.has(n.id)) || (term && n.label.toLowerCase().includes(term)) ? null : 'none'));
    svgEl.dataset.selectedNeighbours = [...neighbours].join('\u0001');
    svg
      .selectAll<SVGLineElement, SimLink>('line')
      .transition()
      .duration(dur)
      .style('opacity', (l) => {
        if (!selectedId) return term ? 0.35 : 0.85;
        const s = (l.source as SimNode).id;
        const t = (l.target as SimNode).id;
        return s === selectedId || t === selectedId ? 1 : 0.06;
      })
      .style('stroke', (l) => {
        const s = (l.source as SimNode).id;
        const t = (l.target as SimNode).id;
        return selectedId && (s === selectedId || t === selectedId) ? 'var(--c-accent)' : 'var(--c-line-strong)';
      });

    // Gently move toward the selected region.
    if (selectedId) {
      const n = a.nodes.find((x) => x.id === selectedId);
      if (n && n.x !== undefined && n.y !== undefined) {
        const cur = d3.zoomTransform(svgEl);
        const k = Math.max(cur.k, 1.15);
        const w = svgEl.clientWidth;
        const h = svgEl.clientHeight;
        const target = d3.zoomIdentity.translate(w / 2 - k * n.x, h / 2 - k * n.y).scale(k);
        const s = svg.transition().duration(reduced ? 0 : 750).ease(d3.easeCubicInOut);
        s.call(a.zoom.transform, target);
      }
    }
  }, [selectedId, highlight, graphKey, reduced]);

  /* ---------------- reset & zoom controls ---------------- */
  useEffect(() => {
    if (resetToken) api.current?.fit(!reduced);
  }, [resetToken, reduced]);
  useEffect(() => {
    const svgEl = svgRef.current;
    const a = api.current;
    if (!svgEl || !a || !zoomToken.n) return;
    d3.select(svgEl)
      .transition()
      .duration(reduced ? 0 : 280)
      .call(a.zoom.scaleBy, zoomToken.dir > 0 ? 1.3 : 1 / 1.3);
  }, [zoomToken, reduced]);

  return <svg ref={svgRef} role="img" aria-label={label} className="block h-full w-full touch-none select-none" />;
}
