import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react';
import { gsap } from '../../animation/motion';
import { revealLines, riseIn } from '../../animation/timelines';

/** Shared editorial layout for framework, methodology, datasets and about views. */
export function EditorialPage({ eyebrow, title, lede, children, aside, wide }: { eyebrow: string; title: string[]; lede?: ReactNode; children: ReactNode; aside?: ReactNode; wide?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    const ctx = gsap.context(() => {
      revealLines(heading.current, { duration: 0.8 });
      riseIn(el.querySelectorAll('[data-rise]'), { delay: 0.2, stagger: 0.06 });
    }, el);
    return () => ctx.revert();
  }, []);
  return (
    <div ref={root} className="h-full overflow-y-auto scroll-thin">
      <div className={`mx-auto px-[var(--gutter)] pb-24 pt-10 lg:pt-14 ${wide ? 'max-w-[1440px]' : 'max-w-[1240px]'}`}>
        <div className="grid grid-cols-12 gap-x-6">
          <header className="col-span-12 lg:col-span-8">
            <p data-rise className="t-eyebrow">
              {eyebrow}
            </p>
            <h1 ref={heading} className="t-section mt-4 !text-[clamp(2.4rem,4.4vw,4.25rem)]">
              {title.map((l, i) => (
                <Fragment key={l}>
                  {i > 0 && ' '}
                  <span className="line-mask">
                    <span className="line-inner">{l}</span>
                  </span>
                </Fragment>
              ))}
            </h1>
            {lede && (
              <div data-rise className="mt-5 max-w-[62ch] font-display text-[clamp(1.15rem,1.5vw,1.4rem)] leading-[1.45] text-ink">
                {lede}
              </div>
            )}
          </header>
          {aside && (
            <div data-rise className="col-span-12 mt-6 lg:col-span-4 lg:mt-0 lg:self-end">
              {aside}
            </div>
          )}
        </div>
        <div className="mt-12 lg:mt-16">{children}</div>
      </div>
    </div>
  );
}

/** A clearly marked slot for information awaiting approval by the research team. */
export function Pending({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-[4px] border border-dashed border-line-strong px-2.5 py-1 text-[13px] text-muted">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full border border-muted" />
      {children}
    </p>
  );
}
