/**
 * Procedural, decorative scientific linework (molecular nodes + fine technical grid).
 * Purely decorative: these connections do NOT represent research relationships.
 */
import { useEffect, useMemo, useRef } from 'react';
import { gsap, isReducedMotion } from '../../animation/motion';

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Props {
  className?: string;
  /** 0–1 visibility; animated by parents (e.g. intro choreography). */
  revealed?: boolean;
  parallax?: boolean;
  density?: number;
  seed?: number;
}

export function ScientificBackground({ className = '', revealed = true, parallax = true, density = 1, seed = 7 }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const { nodes, edges, rings } = useMemo(() => {
    const rand = mulberry32(seed);
    const W = 1200;
    const H = 800;
    // Hexagonal "molecule" clusters with a few long bonds between them.
    const nodes: { x: number; y: number; r: number; layer: number }[] = [];
    const edges: [number, number][] = [];
    const clusters = Math.round(5 * density);
    for (let c = 0; c < clusters; c++) {
      const cx = 120 + rand() * (W - 240);
      const cy = 80 + rand() * (H - 160);
      const size = 26 + rand() * 22;
      const rot = rand() * Math.PI;
      const start = nodes.length;
      const layer = rand() < 0.5 ? 0 : 1;
      for (let i = 0; i < 6; i++) {
        const a = rot + (i * Math.PI) / 3;
        nodes.push({ x: cx + Math.cos(a) * size, y: cy + Math.sin(a) * size, r: 2.2, layer });
        edges.push([start + i, start + ((i + 1) % 6)]);
      }
      // Side chains
      const chains = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < chains; k++) {
        const from = start + Math.floor(rand() * 6);
        const a = Math.atan2(nodes[from].y - cy, nodes[from].x - cx) + (rand() - 0.5) * 0.6;
        let prev = from;
        const len = 1 + Math.floor(rand() * 3);
        for (let s = 0; s < len; s++) {
          const p = nodes[prev];
          const ang = a + (s % 2 ? 0.5 : -0.5);
          nodes.push({ x: p.x + Math.cos(ang) * size * 0.95, y: p.y + Math.sin(ang) * size * 0.95, r: 1.8, layer });
          edges.push([prev, nodes.length - 1]);
          prev = nodes.length - 1;
        }
      }
    }
    const rings = Array.from({ length: 3 }, () => ({ x: rand() * W, y: rand() * H, r: 90 + rand() * 160 }));
    return { nodes, edges, rings };
  }, [density, seed]);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const ctx = gsap.context(() => {
      const lines = svg.querySelectorAll<SVGLineElement>('[data-edge]');
      const dots = svg.querySelectorAll('[data-node]');
      if (revealed) {
        if (isReducedMotion()) {
          gsap.set(svg, { opacity: 1 });
        } else {
          gsap.fromTo(svg, { opacity: 0 }, { opacity: 1, duration: 1.2, ease: 'sine.out' });
          lines.forEach((l) => {
            const len = Math.hypot(+l.getAttribute('x2')! - +l.getAttribute('x1')!, +l.getAttribute('y2')! - +l.getAttribute('y1')!);
            gsap.fromTo(l, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.out', delay: Math.random() * 0.6 });
          });
          gsap.fromTo(dots, { scale: 0, transformOrigin: 'center' }, { scale: 1, duration: 0.6, stagger: 0.01, delay: 0.3, ease: 'back.out(1.4)' });
        }
      } else gsap.set(svg, { opacity: 0 });
    }, svg);
    return () => ctx.revert();
  }, [revealed]);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || !parallax) return;
    const layers = svg.querySelectorAll<SVGGElement>('[data-layer]');
    const qx = Array.from(layers).map((l) => gsap.quickTo(l, 'x', { duration: 1.4, ease: 'power3.out' }));
    const qy = Array.from(layers).map((l) => gsap.quickTo(l, 'y', { duration: 1.4, ease: 'power3.out' }));
    const onMove = (e: PointerEvent) => {
      if (isReducedMotion() || e.pointerType === 'touch') return;
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      layers.forEach((_, i) => {
        const depth = i === 0 ? 6 : 12;
        qx[i](-nx * depth);
        qy[i](-ny * depth);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [parallax]);

  return (
    <svg ref={ref} aria-hidden="true" className={`pointer-events-none select-none ${className}`} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" style={{ opacity: 0 }}>
      <defs>
        <pattern id="sb-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="var(--c-line)" strokeWidth="0.6" opacity="0.55" />
        </pattern>
        <radialGradient id="sb-fade" cx="62%" cy="45%" r="65%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="sb-mask">
          <rect width="1200" height="800" fill="url(#sb-fade)" />
        </mask>
      </defs>
      <g mask="url(#sb-mask)">
        <rect width="1200" height="800" fill="url(#sb-grid)" />
        {rings.map((r, i) => (
          <circle key={i} cx={r.x} cy={r.y} r={r.r} fill="none" stroke="var(--c-line-strong)" strokeWidth="0.6" strokeDasharray="2 6" opacity="0.6" />
        ))}
        {[0, 1].map((layer) => (
          <g key={layer} data-layer={layer}>
            {edges
              .filter(([a]) => nodes[a].layer === layer)
              .map(([a, b], i) => (
                <line key={i} data-edge x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} stroke={layer ? 'var(--c-sage)' : 'var(--c-line-strong)'} strokeWidth={0.9} opacity={layer ? 0.55 : 0.9} />
              ))}
            {nodes
              .filter((n) => n.layer === layer)
              .map((n, i) => (
                <circle key={i} data-node cx={n.x} cy={n.y} r={n.r} fill="var(--c-surface)" stroke={layer ? 'var(--c-sage)' : 'var(--c-line-strong)'} strokeWidth="1" />
              ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
