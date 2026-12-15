import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { FlaskMark } from './FlaskMark';
import { PreferencesMenu } from './PreferencesMenu';
import { gsap, DUR, EASE, isReducedMotion } from '../../animation/motion';

export const NAV_ITEMS = [
  { to: '/', label: 'Overview', match: (p: string) => p === '/' || p.startsWith('/manual') || p.startsWith('/flagged') },
  { to: '/findings', label: 'Research Findings', match: (p: string) => p.startsWith('/findings') || p.startsWith('/network') || p.startsWith('/framework') },
  { to: '/methodology', label: 'Methodology', match: (p: string) => p.startsWith('/methodology') },
  { to: '/datasets', label: 'Datasets', match: (p: string) => p.startsWith('/datasets') },
  { to: '/about', label: 'About', match: (p: string) => p.startsWith('/about') },
];

export function Nav() {
  const { pathname } = useLocation();
  const listRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  // Animated active underline.
  useLayoutEffect(() => {
    const list = listRef.current;
    const bar = barRef.current;
    if (!list || !bar) return;
    const place = (animate: boolean) => {
      const active = list.querySelector<HTMLElement>('[data-active="true"]');
      if (!active) {
        gsap.to(bar, { opacity: 0, duration: DUR.hover });
        return;
      }
      const lr = list.getBoundingClientRect();
      const ar = active.getBoundingClientRect();
      const vars = { x: ar.left - lr.left + 10, width: ar.width - 20, opacity: 1 };
      if (animate && !isReducedMotion()) gsap.to(bar, { ...vars, duration: 0.42, ease: EASE.out });
      else gsap.set(bar, vars);
    };
    place(true);
    const ro = new ResizeObserver(() => place(false));
    ro.observe(list);
    document.fonts?.ready.then(() => place(false));
    return () => ro.disconnect();
  }, [pathname]);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <header data-nav className="relative z-40 flex h-[var(--nav-h)] shrink-0 items-center border-b border-line/70 bg-bg/85 px-[var(--gutter)] backdrop-blur-md">
      <Link to="/" className="group flex items-center gap-3 rounded-md" aria-label="Poisoned Skills — Research Repository, overview">
        <span data-brand-anchor className="relative grid h-9 w-8 place-items-center">
          <FlaskMark size={24} className="transition-transform duration-300 group-hover:-rotate-6" />
        </span>
        <span className="flex flex-col leading-none">
          <span className="t-ui text-[17px] font-extrabold tracking-[-0.02em] text-ink">Poisoned Skills</span>
          <span className="mt-1 text-[11.5px] font-medium tracking-[0.02em] text-muted">Research Repository</span>
        </span>
      </Link>

      <nav aria-label="Primary" className="ml-auto hidden md:block">
        <ul ref={listRef} className="relative flex items-center">
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  data-active={active}
                  aria-current={active ? 'page' : undefined}
                  className={`t-ui block rounded-md px-[10px] py-2 text-[13.5px] font-semibold transition-colors duration-200 ${active ? 'text-ink' : 'text-muted hover:text-ink'}`}
                >
                  {item.label}
                </NavLink>
              </li>
            );
          })}
          <span ref={barRef} aria-hidden="true" className="pointer-events-none absolute bottom-[2px] left-0 h-[2px] rounded-full bg-accent opacity-0" />
        </ul>
      </nav>
      <div className="ml-auto flex items-center gap-1 md:ml-4">
        <PreferencesMenu />
        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-md text-ink hover:bg-selected md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Primary" className="absolute inset-x-0 top-full border-b border-line bg-surface px-[var(--gutter)] py-3 shadow-[var(--shadow-md)] md:hidden">
          <ul className="flex flex-col">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} aria-current={item.match(pathname) ? 'page' : undefined} className={`t-ui flex min-h-12 items-center border-b border-line/60 text-[16px] font-semibold last:border-0 ${item.match(pathname) ? 'text-accent' : 'text-ink'}`}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
