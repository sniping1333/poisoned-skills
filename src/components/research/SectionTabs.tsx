import { useLayoutEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { gsap, EASE, isReducedMotion } from '../../animation/motion';

const TABS = [
  { to: '/findings', label: 'Analytics' },
  { to: '/network', label: 'Network' },
  { to: '/framework', label: 'Classifications' },
];

let lastX: { x: number; w: number } | null = null;

/** Sub-navigation within the Research Findings section, with a sliding indicator. */
export function SectionTabs({ className = '' }: { className?: string }) {
  const { pathname } = useLocation();
  const wrap = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const w = wrap.current;
    const b = bar.current;
    const a = w?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!w || !b || !a) return;
    const to = { x: a.offsetLeft, w: a.offsetWidth };
    if (lastX && !isReducedMotion()) gsap.fromTo(b, { x: lastX.x, width: lastX.w }, { x: to.x, width: to.w, duration: 0.45, ease: EASE.out });
    else gsap.set(b, { x: to.x, width: to.w });
    lastX = to;
  }, [pathname]);
  return (
    <nav aria-label="Research findings sections" className={className}>
      <div ref={wrap} className="relative inline-flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end className={({ isActive }) => `t-ui px-3 pb-2.5 pt-1 text-[14px] font-semibold transition-colors ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`}>
            {t.label}
          </NavLink>
        ))}
        <span ref={bar} aria-hidden="true" className="absolute -bottom-px left-0 h-[2px] bg-accent" />
      </div>
    </nav>
  );
}
