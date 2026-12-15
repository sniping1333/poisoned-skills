import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { usePreferences, type MotionPref, type QualityPref, type ThemePref } from '../../store/preferences';
import { useUi } from '../../store/ui';
import { gsap, DUR } from '../../animation/motion';
import { emitAnimation } from '../../animation/events';

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="mb-4 last:mb-0">
      <legend className="t-eyebrow mb-2 !text-[10.5px]">{label}</legend>
      <div className="flex rounded-md border border-line bg-bg p-[3px]">
        {options.map((o) => (
          <label key={o.value} className={`relative flex-1 cursor-pointer rounded-[4px] px-2 py-1.5 text-center text-[13px] font-medium transition-colors ${value === o.value ? 'bg-surface text-ink shadow-[var(--shadow-sm)]' : 'text-muted hover:text-ink'}`}>
            <input type="radio" className="sr-only" name={label} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Appearance, motion and visual-quality controls. */
export function PreferencesMenu() {
  const [open, setOpen] = useState(false);
  const { motion, quality, theme, setMotion, setQuality, setTheme } = usePreferences();
  const measured = useUi((s) => s.measuredQuality);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    gsap.fromTo(panel.current, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: DUR.content });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btn.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const changeTheme = (t: ThemePref) => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    setTheme(t);
    emitAnimation('CHANGE_THEME', t);
    window.setTimeout(() => root.classList.remove('theme-transition'), 320);
  };

  return (
    <div className="relative">
      <button ref={btn} type="button" aria-expanded={open} aria-haspopup="dialog" aria-label="Display preferences" onClick={() => setOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-md text-muted transition-colors hover:bg-selected hover:text-ink">
        <SlidersHorizontal size={17} strokeWidth={1.8} />
      </button>
      {open && (
        <div ref={panel} role="dialog" aria-label="Display preferences" className="absolute right-0 top-[calc(100%+8px)] z-50 w-[280px] rounded-[var(--radius-lg)] border border-line bg-surface p-4 shadow-[var(--shadow-lg)]">
          <Segmented<ThemePref> label="Appearance" value={theme} onChange={changeTheme} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          <Segmented<MotionPref> label="Motion" value={motion} onChange={setMotion} options={[{ value: 'system', label: 'System' }, { value: 'full', label: 'Full' }, { value: 'reduced', label: 'Reduced' }]} />
          <Segmented<QualityPref>
            label="Visual effects"
            value={quality}
            onChange={setQuality}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'high', label: 'High' },
              { value: 'standard', label: 'Std' },
              { value: 'low', label: 'Low' },
              { value: 'off', label: 'Off' },
            ]}
          />
          <p className="mt-3 text-[12.5px] leading-snug text-muted">
            {quality === 'auto' && measured ? `Auto selected ${measured} quality from measured rendering performance.` : quality === 'off' ? 'The 3D flask is replaced by a static illustration.' : 'Preferences are stored only in this browser.'}
          </p>
        </div>
      )}
    </div>
  );
}
