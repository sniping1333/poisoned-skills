import { useEffect, useRef, useState } from 'react';
import { Check, Info } from 'lucide-react';
import { useUi } from '../../store/ui';
import { gsap, isReducedMotion } from '../../animation/motion';

export function Toast() {
  const toast = useUi((s) => s.toast);
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<typeof toast>(null);

  useEffect(() => {
    if (!toast) return;
    setShown(toast);
    const el = ref.current;
    const tl = gsap.timeline({ onComplete: () => setShown(null) });
    tl.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: isReducedMotion() ? 0.05 : 0.22, ease: 'power2.out' });
    tl.to(el, { opacity: 0, y: 6, duration: isReducedMotion() ? 0.05 : 0.2, ease: 'power2.in' }, '+=1.8');
    return () => {
      tl.kill();
    };
  }, [toast]);

  const ok = shown?.message === 'Copied to clipboard.' || shown?.message.startsWith('Download');
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4">
      <div ref={ref} className={`t-ui flex items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2 text-[13.5px] font-semibold text-ink shadow-[var(--shadow-lg)] ${shown ? '' : 'invisible'}`}>
        {shown && (ok ? <Check size={15} className="text-accent" /> : <Info size={15} className="text-muted" />)}
        {shown?.message}
      </div>
    </div>
  );
}
