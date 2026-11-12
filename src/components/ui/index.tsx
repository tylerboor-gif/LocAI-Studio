// ── components/ui (v6.8.6.4 Gate 5) — LocAI's shared building blocks ─────────────────────────────────────────────────────
// One implementation of each control, in both themes, styled only by src/styles/78-ui-blocks.css. The rules are in
// docs/DESIGN_RULES.md; `npm run check:design` fails the build on a raw checkbox, a native <select> or a new ad-hoc card
// style outside this folder. Every block takes `className` and passes `data-*` through, so tests and probes keep their
// hooks. Accessibility is part of the contract: Toggle is a real switch, Select a real listbox, Disclosure a real
// expanded/collapsed button.
import {
  useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type HTMLAttributes, type Ref, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes,
} from 'react';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/* ── Surface ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** A card: translucent glass with depth. `level` 1 sits on the page, 2 sits on a level-1 surface. One style per level. */
export function Surface({ level = 1, as: Tag = 'section', className, children, ...rest }: HTMLAttributes<HTMLElement> & { level?: 1 | 2; as?: 'section' | 'article' | 'div' | 'aside' }) {
  return <Tag className={cx('ui-surface', `ui-surface--${level}`, className)} {...rest}>{children}</Tag>;
}
/** The heading row of a Surface: title, one line of help, optional actions on the right. */
export function SurfaceHead({ title, help, actions, id, level = 3 }: { title: ReactNode; help?: ReactNode; actions?: ReactNode; id?: string; level?: 2 | 3 | 4 }) {
  const H = `h${level}` as 'h2' | 'h3' | 'h4';
  return <header className="ui-surface-head"><div><H id={id} className="ui-surface-title">{title}</H>{help && <p className="ui-surface-help">{help}</p>}</div>{actions && <div className="ui-surface-actions">{actions}</div>}</header>;
}

/* ── Button set ──────────────────────────────────────────────────────────────────────────────────────────────────── */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' }) {
  return <button type={type} className={cx('ui-button', `ui-button--${variant}`, size === 'sm' && 'ui-button--sm', className)} {...rest} />;
}
export function ButtonRow({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div role="group" className={cx('ui-button-row', className)} {...rest}>{children}</div>;
}

/* ── Icon button (v6.8.7.1) ──────────────────────────────────────────────────────────────────────────────────────── */
/** A small square action with an icon. `label` is both the accessible name and the tooltip, so meaning is never icon-only. */
export type IconName = 'move' | 'restore' | 'close' | 'lock' | 'eye' | 'eye-off' | 'pause' | 'play' | 'stop' | 'hand';
const ICON_PATHS: Record<IconName, string> = {
  move: 'M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2',
  restore: 'M2.5 6V2.5H6M13.5 10v3.5H10M2.5 2.5 7 7M13.5 13.5 9 9',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  lock: 'M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5',
  eye: 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  'eye-off': 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8zM2.5 13.5l11-11',
  pause: 'M5 3v10M11 3v10',
  play: 'M5 3.5v9l7.5-4.5z',
  stop: 'M4 4h8v8H4z',
  hand: 'M5 8V3.5a1 1 0 0 1 2 0V7M7 7V2.5a1 1 0 0 1 2 0V7M9 7V3.5a1 1 0 0 1 2 0V9c0 3-1.5 5-4 5S3.5 12.5 3 11L2 8.5a1 1 0 0 1 1.8-.8L5 9.5',
};
export function Icon({ name }: { name: IconName }) {
  return <svg className="ui-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d={ICON_PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export function IconButton({ icon, label, className, type = 'button', title, ref, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: IconName; label: string; ref?: Ref<HTMLButtonElement> }) {
  return <button ref={ref} type={type} className={cx('ui-icon-button', className)} aria-label={rest['aria-label'] ?? label} title={title ?? label} {...rest}><Icon name={icon} /></button>;
}

/* ── Toggle ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Every on/off setting. A real switch (role="switch", aria-checked); the On/Off word is visible, not only the colour. */
export function Toggle({ checked, onChange, label, disabled, className, showState = true, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & { checked: boolean; onChange: (next: boolean) => void; label: string; showState?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className={cx('ui-toggle', checked && 'is-on', className)} onClick={() => onChange(!checked)} {...rest}>
      <span className="ui-toggle-track" aria-hidden="true"><span className="ui-toggle-thumb" /></span>
      {showState && <span className="ui-toggle-state" aria-hidden="true">{checked ? 'On' : 'Off'}</span>}
    </button>
  );
}

/* ── Select / Menu ───────────────────────────────────────────────────────────────────────────────────────────────── */
export type SelectOption<T extends string> = { value: T; label: string; hint?: string };
/** A styled menu in place of a native <select>: a button that opens a listbox. Keyboard: Up/Down/Home/End move,
 *  Enter/Space choose, Escape closes, typing a letter jumps. Clicking outside closes it. */
export function Select<T extends string>({ value, options, onChange, label, disabled, className, width = 'md', ...rest }: { value: T; options: ReadonlyArray<SelectOption<T>>; onChange: (v: T) => void; label: string; disabled?: boolean; className?: string; width?: 'sm' | 'md' | 'lg' } & Omit<HTMLAttributes<HTMLDivElement>, 'onChange'>) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const id = useId(), root = useRef<HTMLDivElement | null>(null), list = useRef<HTMLUListElement | null>(null);
  const current = options.find(o => o.value === value);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => { if (open) list.current?.focus(); }, [open]);
  const openAt = () => { setActive(Math.max(0, options.findIndex(o => o.value === value))); setOpen(true); };
  const choose = (i: number) => { const o = options[i]; if (o) onChange(o.value); setOpen(false); (root.current?.querySelector('button') as HTMLButtonElement | null)?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) { const i = options.findIndex(o => o.label.toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setActive(i); }
  };
  return (
    <div ref={root} className={cx('ui-select', `ui-field--${width}`, open && 'is-open', className)} {...rest}>
      <button type="button" className="ui-select-button" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-label={`${label}: ${current?.label ?? 'not chosen'}`} disabled={disabled}
        onClick={() => (open ? setOpen(false) : openAt())} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openAt(); } }}>
        <span className="ui-select-value">{current?.label ?? 'Choose…'}</span>
        <svg className="ui-select-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" tabIndex={-1} aria-label={label} className="ui-select-menu" aria-activedescendant={`${id}-o${active}`} onKeyDown={key}>
          {options.map((o, i) => (
            <li key={o.value} id={`${id}-o${i}`} role="option" aria-selected={o.value === value} data-value={o.value}
              className={cx('ui-select-option', i === active && 'is-active', o.value === value && 'is-selected')}
              onMouseEnter={() => setActive(i)} onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}>
              <span>{o.label}</span>{o.hint && <small>{o.hint}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Disclosure ──────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Replaces a bare "▶" details toggle: a labelled button with a chevron, and the region it opens. */
export function Disclosure({ title, hint, defaultOpen = false, open: openProp, onOpenChange, children, className, ...rest }: { title: ReactNode; hint?: ReactNode; defaultOpen?: boolean; /** v6.8.7.1.1: optionally controlled */ open?: boolean; onOpenChange?: (open: boolean) => void; children: ReactNode; className?: string } & HTMLAttributes<HTMLDivElement>) {
  const [openState, setOpenState] = useState(defaultOpen), id = useId();
  const open = openProp ?? openState;
  const setOpen = (f: (o: boolean) => boolean) => { const next = f(open); if (openProp === undefined) setOpenState(next); onOpenChange?.(next); };
  return (
    <div className={cx('ui-disclosure', open && 'is-open', className)} {...rest}>
      <button type="button" className="ui-disclosure-button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <svg className="ui-disclosure-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 3 7.5 6 4.5 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="ui-disclosure-title">{title}</span>
        {hint && <span className="ui-disclosure-hint">{hint}</span>}
      </button>
      <div id={id} className="ui-disclosure-body" hidden={!open}>{children}</div>
    </div>
  );
}

/* ── SettingRow ──────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Label, one line of help, and the control, on one row (stacked on narrow screens). No orphan text. */
export function SettingRow({ label, help, control, htmlFor, className, ...rest }: { label: ReactNode; help?: ReactNode; control: ReactNode; htmlFor?: string; className?: string } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('ui-setting-row', className)} {...rest}>
      <div className="ui-setting-text">{htmlFor ? <label htmlFor={htmlFor} className="ui-setting-label">{label}</label> : <span className="ui-setting-label">{label}</span>}{help && <p className="ui-setting-help">{help}</p>}</div>
      <div className="ui-setting-control">{control}</div>
    </div>
  );
}

/* ── Field ───────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Text and number inputs at a sensible width (sm 8rem · md 18rem · lg 28rem), never full-bleed by default. */
export function Field({ width = 'md', className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { width?: 'sm' | 'md' | 'lg' | 'full' }) {
  return <input className={cx('ui-field', `ui-field--${width}`, className)} {...rest} />;
}
export function TextArea({ width = 'lg', className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { width?: 'md' | 'lg' | 'full' }) {
  return <textarea className={cx('ui-field', 'ui-textarea', `ui-field--${width}`, className)} {...rest} />;
}

/* ── Readout ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** The Live Readings look as a block: a quiet label, a big value, an optional unit and one line of context. */
export function Readout({ label, value, unit, hint, tone, className, ...rest }: { label: ReactNode; value: ReactNode; unit?: ReactNode; hint?: ReactNode; tone?: 'ok' | 'warn' | 'bad' } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('ui-readout', tone && `is-${tone}`, className)} {...rest}>
      <span className="ui-readout-label">{label}</span>
      <span className="ui-readout-value">{value}{unit && <span className="ui-readout-unit">{unit}</span>}</span>
      {hint && <span className="ui-readout-hint">{hint}</span>}
    </div>
  );
}
export function ReadoutGrid({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ui-readout-grid', className)} {...rest}>{children}</div>;
}

/* ── Page layout ─────────────────────────────────────────────────────────────────────────────────────────────────── */
/** One column structure per page (DESIGN_RULES): `main` + `side` columns top to bottom, or a single column. */
export function PageColumns({ main, side, className, ...rest }: { main: ReactNode; side?: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('ui-page-columns', !side && 'is-single', className)} {...rest}><div className="ui-page-main">{main}</div>{side && <div className="ui-page-side">{side}</div>}</div>;
}
