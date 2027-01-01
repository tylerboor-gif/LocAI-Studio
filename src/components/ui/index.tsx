// ── components/ui (v6.8.6.4 Gate 5) — LocAI's shared building blocks ─────────────────────────────────────────────────────
// One implementation of each control, in both themes, styled only by src/styles/78-ui-blocks.css. The rules are in
// docs/DESIGN_RULES.md; `npm run check:design` fails the build on a raw checkbox, a native <select> or a new ad-hoc card
// style outside this folder. Every block takes `className` and passes `data-*` through, so tests and probes keep their
// hooks. Accessibility is part of the contract: Toggle is a real switch, Select a real listbox, Disclosure a real
// expanded/collapsed button.
import { createPortal } from 'react-dom';
import {
  Children, createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type Ref, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes,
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
export function Button({ variant = 'secondary', size = 'md', className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md'; ref?: import('react').Ref<HTMLButtonElement> }) {
  return <button type={type} className={cx('ui-button', `ui-button--${variant}`, size === 'sm' && 'ui-button--sm', className)} {...rest} />;
}
export function ButtonRow({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div role="group" className={cx('ui-button-row', className)} {...rest}>{children}</div>;
}

/* ── Icon button (v6.8.7.1) ──────────────────────────────────────────────────────────────────────────────────────── */
/** A small square action with an icon. `label` is both the accessible name and the tooltip, so meaning is never icon-only. */
export type IconName = 'move' | 'restore' | 'close' | 'lock' | 'eye' | 'eye-off' | 'pause' | 'play' | 'stop' | 'hand' | 'star' | 'star-filled' | 'edit' | 'minimize';
const STAR_PATH = 'M8 1.8l1.9 4 4.3.5-3.2 3 .9 4.3L8 11.4l-3.9 2.2.9-4.3-3.2-3 4.3-.5z';
const ICON_PATHS: Record<IconName, string> = {
  move: 'M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2',
  restore: 'M2.5 6V2.5H6M13.5 10v3.5H10M2.5 2.5 7 7M13.5 13.5 9 9',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  minimize: 'M3.5 11.5h9',
  lock: 'M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5',
  eye: 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  'eye-off': 'M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8zM2.5 13.5l11-11',
  pause: 'M5 3v10M11 3v10',
  play: 'M5 3.5v9l7.5-4.5z',
  stop: 'M4 4h8v8H4z',
  star: STAR_PATH,
  edit: 'M10.8 2.7l2.5 2.5-7.6 7.6-3.2.7.7-3.2zM9.2 4.3l2.5 2.5',
  'star-filled': STAR_PATH,
  hand: 'M5 8V3.5a1 1 0 0 1 2 0V7M7 7V2.5a1 1 0 0 1 2 0V7M9 7V3.5a1 1 0 0 1 2 0V9c0 3-1.5 5-4 5S3.5 12.5 3 11L2 8.5a1 1 0 0 1 1.8-.8L5 9.5',
};
export function Icon({ name }: { name: IconName }) {
  return <svg className="ui-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d={ICON_PATHS[name]} fill={name === 'star-filled' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
export function IconButton({ icon, label, className, type = 'button', title, ref, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { icon: IconName; label: string; ref?: Ref<HTMLButtonElement> }) {
  return <button ref={ref} type={type} className={cx('ui-icon-button', className)} aria-label={rest['aria-label'] ?? label} title={title ?? label} {...rest}><Icon name={icon} /></button>;
}

/* ── Toggle ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Every on/off setting. A real switch (role="switch", aria-checked); the On/Off word is visible, not only the colour.
 *  `showLabel` also prints the label beside the switch, for a bare toggle (a filter row) that has no SettingRow around it. */
export function Toggle({ checked, onChange, label, disabled, className, showState = true, showLabel = false, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & { checked: boolean; onChange: (next: boolean) => void; label: string; showState?: boolean; showLabel?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className={cx('ui-toggle', checked && 'is-on', className)} onClick={() => onChange(!checked)} {...rest}>
      <span className="ui-toggle-track" aria-hidden="true"><span className="ui-toggle-thumb" /></span>
      {showState && <span className="ui-toggle-state" aria-hidden="true">{checked ? 'On' : 'Off'}</span>}
      {showLabel && <span className="ui-toggle-label" aria-hidden="true">{label}</span>}
    </button>
  );
}

/* ── Select / Menu ───────────────────────────────────────────────────────────────────────────────────────────────── */
/** v6.8.8.4 Gate D3: `disabled` shows an option that cannot be chosen now, with its reason as the hint (never omitted). */
export type SelectOption<T extends string> = { value: T; label: string; hint?: string; disabled?: boolean };
/** A styled menu in place of a native <select>: a button that opens a listbox. Keyboard: Up/Down/Home/End move,
 *  Enter/Space choose, Escape closes, typing a letter jumps. Clicking outside closes it. */
export function Select<T extends string>({ value, options, onChange, label, disabled, className, width = 'md', portal = false, action, ...rest }: { value: T; options: ReadonlyArray<SelectOption<T>>; onChange: (v: T) => void; label: string; disabled?: boolean; className?: string; width?: 'sm' | 'md' | 'lg' | 'full';
  /** v6.8.8.12 s1 (Gate B): the button says what it does ("Change", "Choose") where the current choice is already written
   *  beside it; it is still the same menu, and its spoken name still carries the choice. */ action?: string;
  /** v6.8.8.10 s5 (Gate Z0.4): the open list is placed on the app shell, fixed under its button, above any scrolling or
   *  clipping box around the Select (a drawer, a popover). Closes on a pick, a click outside it and its button, and Escape. */ portal?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'onChange'>) {
  const [open, setOpen] = useState(false), [active, setActive] = useState(0);
  const id = useId(), root = useRef<HTMLDivElement | null>(null), list = useRef<HTMLUListElement | null>(null);
  const current = options.find(o => o.value === value);
  const [at, setAt] = useState<{ left: number; top?: number; bottom?: number; width: number; maxH: number; maxW: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !portal) { setAt(null); return; }
    /* v6.8.8.12 s1: the list stays in the window. With little room under the button and more above, it opens upward; it is at most
       420 px wide and moves left when the button stands near the right edge. */
    const place = () => { const b = root.current?.getBoundingClientRect(); if (!b) return; const vh = Number.isFinite(window.innerHeight) ? window.innerHeight : 800, vw = Number.isFinite(window.innerWidth) ? window.innerWidth : 1280;
      const below = Math.round(vh - b.bottom - 18), above = Math.round(b.top - 18), up = below < 200 && above > below, maxW = Math.min(Math.max(420, Math.round(b.width)), vw - 24);
      const w = Math.min(maxW, list.current?.offsetWidth || Math.round(b.width));
      setAt({ left: Math.max(12, Math.min(Math.round(b.left), vw - 12 - w)), ...(up ? { bottom: Math.round(vh - b.top + 6) } : { top: Math.round(b.bottom + 6) }), width: Math.min(Math.round(b.width), maxW), maxH: Math.max(120, Math.min(280, up ? above : below)), maxW }); };
    place(); window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, portal]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { const t = e.target as Node; if (root.current && !root.current.contains(t) && !list.current?.contains(t)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  useEffect(() => { if (open && (!portal || at)) list.current?.focus(); }, [open, portal, !at]);   // v6.9 s2: a list on the shell is hidden until it is placed, and nothing hidden takes the focus
  const openAt = () => { setActive(Math.max(0, options.findIndex(o => o.value === value))); setOpen(true); };
  const choose = (i: number) => { const o = options[i]; if (o?.disabled) return; if (o) onChange(o.value); setOpen(false); (root.current?.querySelector('button') as HTMLButtonElement | null)?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    /* Escape closes the list alone, never the popover it was opened from. */
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); (root.current?.querySelector('button') as HTMLButtonElement | null)?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) { const i = options.findIndex(o => o.label.toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setActive(i); }
  };
  return (
    <div ref={root} className={cx('ui-select', action ? 'is-action' : `ui-field--${width}`, open && 'is-open', className)} {...rest}>
      <button type="button" className="ui-select-button" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} aria-label={`${label}: ${current?.label ?? 'not chosen'}`} disabled={disabled}
        onClick={() => (open ? setOpen(false) : openAt())} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openAt(); } }}>
        <span className="ui-select-value">{action ?? current?.label ?? 'Choose…'}</span>
        {!action && <svg className="ui-select-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </button>
      {open && (portal ? (x: ReactNode) => onShell(x) : (x: ReactNode) => x)(
        <ul ref={list} id={`${id}-list`} role="listbox" tabIndex={-1} aria-label={label} className={cx('ui-select-menu', portal && 'is-portaled')} aria-activedescendant={`${id}-o${active}`} onKeyDown={key}
          {...(portal ? { 'data-select-portal': '', style: at ? { left: at.left, ...(at.bottom != null ? { bottom: at.bottom, top: 'auto' } : { top: at.top }), minWidth: at.width, maxWidth: at.maxW, maxHeight: at.maxH } : { visibility: 'hidden' as const } } : {})}>
          {options.map((o, i) => (
            <li key={o.value} id={`${id}-o${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled || undefined} data-value={o.value}
              className={cx('ui-select-option', i === active && 'is-active', o.value === value && 'is-selected', o.disabled && 'is-disabled')}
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
export function Disclosure({ title, hint, defaultOpen = false, open: openProp, onOpenChange, children, className, lazy = false, ...rest }: { title: ReactNode; hint?: ReactNode; defaultOpen?: boolean; /** v6.8.7.2: mount the content only once first opened, so a closed fold reads nothing. */ lazy?: boolean; /** v6.8.7.1.1: optionally controlled */ open?: boolean; onOpenChange?: (open: boolean) => void; children: ReactNode; className?: string } & HTMLAttributes<HTMLDivElement>) {
  const [openState, setOpenState] = useState(defaultOpen), id = useId();
  const open = openProp ?? openState;
  const [everOpened, setEverOpened] = useState(open);
  if (open && !everOpened) setEverOpened(true);
  const setOpen = (f: (o: boolean) => boolean) => { const next = f(open); if (openProp === undefined) setOpenState(next); onOpenChange?.(next); };
  return (
    <div className={cx('ui-disclosure', open && 'is-open', className)} {...rest}>
      <button type="button" className="ui-disclosure-button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <svg className="ui-disclosure-chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4.5 3 7.5 6 4.5 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="ui-disclosure-title">{title}</span>
        {hint && <span className="ui-disclosure-hint">{hint}</span>}
      </button>
      <div id={id} className="ui-disclosure-body" hidden={!open}>{lazy && !everOpened ? null : children}</div>
    </div>
  );
}

/* ── Pill (v6.8.7.3) ─────────────────────────────────────────────────────────────────────────────────────────────── */
/** One pill of a PillGroup: its short label (a site's name), an optional tooltip, and what it opens to. */
export type PillItem = { id: string; label: string; hint?: string; content: ReactNode };
/** A row of small pill buttons; one opens at a time into a panel below the row. Each pill is a button with aria-expanded
 *  and aria-controls. Escape (on the pill or inside its panel) closes it and puts focus back on the pill; closing by
 *  clicking also returns focus to the pill. New pills may arrive while the row is shown (they append, nothing moves). */
export function PillGroup({ label, items, className, ...rest }: { label: string; items: ReadonlyArray<PillItem>; className?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const [openId, setOpenId] = useState<string | null>(null), id = useId();
  const pills = useRef(new Map<string, HTMLButtonElement | null>());
  const open = items.find(i => i.id === openId) ?? null;
  const close = () => { const was = openId; setOpenId(null); if (was) pills.current.get(was)?.focus(); };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Escape' && openId) { e.preventDefault(); e.stopPropagation(); close(); } };
  if (!items.length) return null;
  return (
    <div className={cx('ui-pill-group', className)} {...rest}>
      <div role="group" aria-label={label} className="ui-pill-row">
        {items.map((it, i) => (
          <button key={it.id} ref={el => { pills.current.set(it.id, el); }} type="button" className={cx('ui-pill', openId === it.id && 'is-open')} data-pill={it.id}
            aria-expanded={openId === it.id} aria-controls={`${id}-p${i}`} title={it.hint} onKeyDown={onKeyDown}
            onClick={() => (openId === it.id ? close() : setOpenId(it.id))}>
            <span className="ui-pill-label">{it.label}</span>
            <svg className="ui-pill-chevron" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        ))}
      </div>
      {open && <div id={`${id}-p${items.indexOf(open)}`} role="region" aria-label={open.label} className="ui-pill-panel" onKeyDown={onKeyDown}>{open.content}</div>}
    </div>
  );
}

/* ── SettingRow ──────────────────────────────────────────────────────────────────────────────────────────────────── */
/** Label, one line of help, and the control, on one row (stacked on narrow screens). No orphan text.
 *  v6.8.8 K2 (item 9): `chips` go on a line under the label; `helpFull` puts the help at the row's full width, under the
 *  label and the control; `children` (a row's own notes or settings) follow at the full width too. */
/* v6.8.8.3 corrective G2 (Ty: "I should not have to turn my head from reading a toggle's description to see the toggle").
   On TIA's pages (`SettingLayout` 'beside', provided by TIA's page frames) the control sits on the label's own line, right
   after it, and the help gets its own line under them at the full width of the card. Elsewhere the row is unchanged. */
export type SettingLayoutKind = 'row' | 'beside';
const SettingLayoutContext = createContext<SettingLayoutKind>('row');
export function SettingLayout({ kind, children }: { kind: SettingLayoutKind; children: ReactNode }) { return <SettingLayoutContext.Provider value={kind}>{children}</SettingLayoutContext.Provider>; }
export function SettingRow({ label, help, control, htmlFor, className, chips, helpFull = false, children, ...rest }: { label: ReactNode; help?: ReactNode; control: ReactNode; htmlFor?: string; className?: string; chips?: ReactNode; helpFull?: boolean } & HTMLAttributes<HTMLDivElement>) {
  const layout = useContext(SettingLayoutContext);
  if (layout === 'beside') return (
    <div className={cx('ui-setting-row', 'is-beside', className)} data-setting-layout="beside" {...rest}>
      <div className="ui-setting-head">{htmlFor ? <label htmlFor={htmlFor} className="ui-setting-label">{label}</label> : <span className="ui-setting-label">{label}</span>}
        <div className="ui-setting-control">{control}</div></div>
      {Children.toArray(chips).length > 0 && <div className="ui-setting-chips">{chips}</div>}
      {help && <p className="ui-setting-help">{help}</p>}
      {Children.toArray(children).length > 0 && <div className="ui-setting-more">{children}</div>}
    </div>
  );
  return (
    <div className={cx('ui-setting-row', className)} {...rest}>
      <div className="ui-setting-text">{htmlFor ? <label htmlFor={htmlFor} className="ui-setting-label">{label}</label> : <span className="ui-setting-label">{label}</span>}
        {Children.toArray(chips).length > 0 && <div className="ui-setting-chips">{chips}</div>}
        {help && !helpFull && <p className="ui-setting-help">{help}</p>}</div>
      <div className="ui-setting-control">{control}</div>
      {help && helpFull && <div className="ui-setting-help ui-setting-wide">{help}</div>}
      {Children.toArray(children).length > 0 && <div className="ui-setting-wide ui-setting-more">{children}</div>}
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

/* ── Insight blocks (v6.8.7.2 G0): Verdict, Meter, Trend, Donut, Tabs, Segmented ─────────────────────────────────────
   Colour is never the only signal: a Verdict always carries its word and a distinct icon shape, a Meter's zones sit
   beside a word and a spoken value, a Donut has a legend with counts. Motion is a one-time ease-in (78-ui-blocks.css). */
export type VerdictLevel = 'good' | 'ok' | 'struggling' | 'unknown';
export const VERDICT_WORDS: Readonly<Record<VerdictLevel, string>> = { good: 'Good', ok: 'OK', struggling: 'Struggling', unknown: 'Not measured yet' };
const VERDICT_ICON: Record<VerdictLevel, string> = {
  good: 'M3.5 8.5l3 3 6-7',                       // tick
  ok: 'M3.5 8h9',                                  // dash
  struggling: 'M8 3.5v5.5M8 12v.01',              // exclamation
  unknown: 'M6 6.2a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.6M8 12v.01', // question mark
};
/** The word, an icon and a tone: how well something is going. `label` overrides the default word. */
export function Verdict({ verdict, meaning, label, className, ...rest }: { verdict: VerdictLevel; meaning?: ReactNode; label?: string } & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>) {
  return (
    <span className={cx('ui-verdict', `is-${verdict}`, className)} data-verdict={verdict} {...rest}>
      <svg className="ui-verdict-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        {verdict === 'good' ? null : <circle cx="8" cy="8" r="6.75" fill="none" stroke="currentColor" strokeWidth="1.25" />}
        <path d={VERDICT_ICON[verdict]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="ui-verdict-word">{label ?? VERDICT_WORDS[verdict]}</span>
      {meaning != null && meaning !== '' && <span className="ui-verdict-meaning">{meaning}</span>}
    </span>
  );
}

/** A horizontal gauge with three tinted zones, a value marker and an optional "your normal" marker. */
export function Meter({ label, value, min, max, zones, normal, verdict, valueText, meaning, className, ...rest }: {
  label: string; value: number | null; min: number; max: number;
  zones: { good: [number, number]; ok: [number, number]; struggling: [number, number] };
  normal?: number | null; verdict: VerdictLevel; valueText: string; meaning?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const id = useId();
  const span = max - min || 1;
  const pct = (n: number) => Math.round(Math.min(100, Math.max(0, ((n - min) / span) * 100)) * 100) / 100;
  const shown: VerdictLevel = value == null || !Number.isFinite(value) ? 'unknown' : verdict;
  const hasValue = shown !== 'unknown' && value != null;
  const zoneEls = (['good', 'ok', 'struggling'] as const).map(z => {
    const a = pct(Math.min(zones[z][0], zones[z][1])), b = pct(Math.max(zones[z][0], zones[z][1]));
    return <span key={z} className={`ui-meter-zone is-${z}`} data-zone={z} style={{ left: `${a}%`, width: `${Math.max(0, b - a)}%` }} />;
  });
  const text = valueText ? `${VERDICT_WORDS[shown]}: ${valueText}` : VERDICT_WORDS[shown];
  return (
    <div className={cx('ui-meter', `is-${shown}`, className)} {...rest}>
      <div className="ui-meter-head">
        <span className="ui-meter-label" id={`${id}-l`}>{label}</span>
        <Verdict verdict={shown} meaning={meaning} />
      </div>
      <div className="ui-meter-track" role="meter" aria-labelledby={`${id}-l`} aria-valuemin={min} aria-valuemax={max}
        aria-valuenow={hasValue ? (value as number) : undefined} aria-valuetext={text}>
        {zoneEls}
        {normal != null && Number.isFinite(normal) && <span className="ui-meter-normal" data-meter-normal style={{ left: `${pct(normal)}%` }} title="Your normal" />}
        {hasValue && <span className="ui-meter-marker" data-meter-marker style={{ ['--ui-pos' as string]: `${pct(value as number)}%` }} />}
      </div>
      <div className="ui-meter-value" aria-hidden="true">{valueText}{normal != null && Number.isFinite(normal) && <span className="ui-meter-normal-key"> · diamond marks your normal</span>}</div>
    </div>
  );
}

/** A small sparkline with its summary in words. Zero or one point draws nothing; the summary still shows. */
export function Trend({ points, summary, label, className, ...rest }: { points: ReadonlyArray<number>; summary: string; label: string } & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const pts = points.filter(Number.isFinite);
  const W = 100, H = 28, pad = 2;
  let d = '', last: [number, number] | null = null;
  if (pts.length >= 2) {
    const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo;
    const xy = pts.map((p, i): [number, number] => [pad + (i / (pts.length - 1)) * (W - 2 * pad), span === 0 ? H / 2 : H - pad - ((p - lo) / span) * (H - 2 * pad)]);
    d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
    last = xy[xy.length - 1];
  }
  return (
    <div className={cx('ui-trend', className)} {...rest}>
      <svg className="ui-trend-svg" role="img" aria-label={`${label}: ${summary}`} viewBox={`0 0 ${W} ${H}`} width="96" height="28" preserveAspectRatio="none" focusable="false">
        {d && <path className="ui-trend-line" d={d} pathLength={100} strokeDasharray="100 100" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {last && <circle className="ui-trend-dot" cx={last[0]} cy={last[1]} r="1.8" fill="currentColor" />}
      </svg>
      <span className="ui-trend-summary">{summary}</span>
    </div>
  );
}

export type DonutTone = 'good' | 'ok' | 'bad' | 'unsafe' | 'neutral';
/** A ring split into toned segments, with a legend of counts. Zero total draws an empty ring. */
export function Donut({ segments, centre, label, className, ...rest }: { segments: ReadonlyArray<{ label: string; value: number; tone: DonutTone }>; centre?: ReactNode; label: string } & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const segs = segments.map(s => ({ ...s, value: Number.isFinite(s.value) && s.value > 0 ? s.value : 0 }));
  const total = segs.reduce((n, s) => n + s.value, 0);
  let acc = 0;
  const arcs = total === 0 ? [] : segs.filter(s => s.value > 0).map(s => { const len = (s.value / total) * 100, start = acc; acc += len; return { ...s, len, start }; });
  const spoken = segs.map(s => `${s.label} ${s.value}`).join(', ');
  return (
    <div className={cx('ui-donut', className)} {...rest}>
      <div className="ui-donut-ring">
        <svg viewBox="0 0 42 42" width="112" height="112" role="img" aria-label={`${label}: ${spoken || 'nothing yet'}`} focusable="false">
          <circle className="ui-donut-track" cx="21" cy="21" r="15.915" fill="none" strokeWidth="6" />
          <g transform="rotate(-90 21 21)">
            {arcs.map(a => (
              <circle key={a.label} className={`ui-donut-seg is-${a.tone}`} data-segment-tone={a.tone} cx="21" cy="21" r="15.915" fill="none" strokeWidth="6" pathLength={100}
                strokeDasharray={`${Math.max(0, a.len - (arcs.length > 1 ? 0.6 : 0))} ${100 - Math.max(0, a.len - (arcs.length > 1 ? 0.6 : 0))}`} strokeDashoffset={-a.start} />
            ))}
          </g>
        </svg>
        {centre != null && <div className="ui-donut-centre">{centre}</div>}
      </div>
      <ul className="ui-donut-legend" aria-label={`${label} legend`}>
        {segs.map(s => <li key={s.label} className="ui-donut-legend-item"><span className={`ui-donut-swatch is-${s.tone}`} aria-hidden="true" /><span className="ui-donut-legend-label">{s.label}</span><span className="ui-donut-legend-count">{s.value}</span></li>)}
      </ul>
    </div>
  );
}

/* ── Legend ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
export type LegendTone = 'accent' | 'green' | 'amber' | 'red' | 'text' | 'neutral' | 'green-accent';
export type LegendMark = 'line' | 'dot' | 'square' | 'diamond';
export interface LegendItem { id: string; label: ReactNode; tone: LegendTone; mark?: LegendMark; value?: ReactNode; detail?: ReactNode }
/** The key to a chart: one entry per plotted series, a mark drawn in the series' own shape and colour, and a plain-word
 *  name, so no colour is left to guess. The words carry the meaning; the mark only matches it to the chart. */
export function Legend({ items, label, className, ...rest }: { items: ReadonlyArray<LegendItem>; label: string } & Omit<HTMLAttributes<HTMLUListElement>, 'children'>) {
  return (
    <ul className={cx('ui-legend', className)} aria-label={label} {...rest}>
      {items.map(i => (
        <li key={i.id} className="ui-legend-item" data-legend-series={i.id}>
          <span className={`ui-legend-mark is-${i.mark ?? 'square'} is-${i.tone}`} aria-hidden="true" />
          <span className="ui-legend-label">{i.label}</span>
          {i.value != null && <span className="ui-legend-value">{i.value}</span>}
          {i.detail != null && <span className="ui-legend-detail">{i.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Shared roving-focus behaviour for Tabs and Segmented: Left/Right move and select (wrapping), Home/End jump. */
function useRoving<T extends string>(items: ReadonlyArray<{ id: T }>, value: T, onChange: (id: T) => void) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const found = items.findIndex(t => t.id === value);
  const current = found < 0 ? 0 : found;
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const n = items.length; if (!n) return;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (current + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (current - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    refs.current[next]?.focus();
  };
  return { refs, current, onKeyDown };
}
type ChoiceProps<T extends string> = { label: string; tabs: ReadonlyArray<{ id: T; label: string }>; value: T; onChange: (id: T) => void; className?: string };
/** Pill tabs. role="tablist"; Left/Right/Home/End move and select; one tab stop (roving tabIndex). */
export function Tabs<T extends string>({ label, tabs, value, onChange, className }: ChoiceProps<T>) {
  const { refs, current, onKeyDown } = useRoving(tabs, value, onChange);
  return (
    <div role="tablist" aria-label={label} className={cx('ui-tabs', className)} onKeyDown={onKeyDown}>
      {tabs.map((t, i) => (
        <button key={t.id} ref={el => { refs.current[i] = el; }} type="button" role="tab" data-tab={t.id} aria-selected={i === current}
          tabIndex={i === current ? 0 : -1} className={cx('ui-tab', i === current && 'is-selected')} onClick={() => onChange(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}
/** A segmented control: one of a few choices. role="radiogroup"; same keys as Tabs.
 *  v6.8.8 Gate C: `fill` — the choices share the full width in equal parts on one line, never wrapping, in the look of the
 *  rail's "LocAI Source: Off / Auto / Armed" control. For a narrow column such as TAI's settings rail.
 *  v6.8.8 P1b (item 5), for a choice of many in that rail:
 *  - `columns` (with `fill`): that many equal cells a row, on as many rows as it takes (seven choices at 4 are 4 + 3).
 *  - a choice's `title`: its full name where the visible label is a short form. It is the hover text and the name a
 *    screen reader says.
 *  - `mark`: a second, quieter mark on one choice that is not the selection (a dashed edge and a dot, not colour alone),
 *    with a `note` added to that choice's hover text and spoken name. The marked segment carries data-marked.
 *  - `disabled`: the choice is shown and cannot be changed (aria-disabled on the group, the buttons disabled, muted). */
export function Segmented<T extends string>({ label, tabs, value, onChange, className, fill = false, columns, mark, disabled = false }: Omit<ChoiceProps<T>, 'tabs'> & {
  tabs: ReadonlyArray<{ id: T; label: string; title?: string }>; fill?: boolean; columns?: number; mark?: { id: T; note?: string } | null; disabled?: boolean }) {
  const { refs, current, onKeyDown } = useRoving(tabs, value, onChange);
  // v6.8.8.9 s4 (S1): a value that names none of the segments selects none (two rows of one choice: the Deep brain selector).
  // The first segment still takes the keyboard's focus.
  const selected = tabs.findIndex(t => t.id === value);
  const grid = fill && !!columns;
  return (
    <div role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} className={cx('ui-segmented', fill && 'is-fill', grid && 'is-grid', disabled && 'is-disabled', className)}
      style={grid ? { '--ui-segmented-columns': columns } as CSSProperties : undefined} onKeyDown={disabled ? undefined : onKeyDown}>
      {tabs.map((t, i) => {
        const marked = mark?.id === t.id, name = marked && mark?.note ? `${t.title ?? t.label} · ${mark.note}` : t.title;
        return <button key={t.id} ref={el => { refs.current[i] = el; }} type="button" role="radio" data-segment={t.id} aria-checked={i === selected} title={name} aria-label={name}
          data-marked={marked || undefined} disabled={disabled} tabIndex={i === current ? 0 : -1} className={cx('ui-segment', i === selected && 'is-selected', marked && 'is-marked')}
          onClick={() => onChange(t.id)}>{t.label}</button>;
      })}
    </div>
  );
}

/* ── v6.8.8.3 corrective G2: the blocks of TIA's content areas (docs/reference/tia-design/README.md) ────────────────────
   A visual first (Stat, StackedBars), one row of chips with counts (ChipFilter), coloured badges only where they carry
   news (Badge), a long collection in a scrollable popover (Popover), and compact cards in an auto-fill grid (CardGrid,
   Card). Colour means something: `bad` red (failed), `warn` amber (needs you), `good` green (verified or on); the rest grey. */
export type Tone = 'bad' | 'warn' | 'good' | 'neutral';
/** A KPI card: a quiet label, a big number (coloured by its tone), one line of context and an optional action. */
export function Stat({ label, value, unit, hint, tone = 'neutral', action, className, children, ...rest }: { label: ReactNode; value: ReactNode; unit?: ReactNode; hint?: ReactNode; tone?: Tone; action?: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('ui-surface', 'ui-surface--1', 'ui-stat', `is-${tone}`, className)} {...rest}>
      <span className="ui-stat-label">{label}</span>
      <span className="ui-stat-value">{value}{unit && <span className="ui-stat-unit">{unit}</span>}</span>
      {hint && <span className="ui-stat-hint">{hint}</span>}
      {children}
      {action && <div className="ui-stat-action">{action}</div>}
    </div>
  );
}
export function StatStrip({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) { return <div className={cx('ui-stat-strip', className)} {...rest}>{children}</div>; }
/** A segment of a stacked bar: its value and its colour key (a CSS hue named by `hue`). */
export type BarSegment = { id: string; value: number; hue: string; label?: string };
/** One bar, horizontal: the segments side by side in proportion. */
export function MiniBar({ segments, label, className }: { segments: ReadonlyArray<BarSegment>; label: string; className?: string }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  return <span className={cx('ui-minibar', className)} role="img" aria-label={label}>{total > 0 && segments.filter(s => s.value > 0).map(s => <span key={s.id} className="ui-minibar-seg" data-hue={s.hue} style={{ flexGrow: s.value }} />)}</span>;
}
/** Days as vertical stacked bars; a day is a button (pick it to open it). Heights are relative to the busiest day. */
export function StackedBars({ days, selected, onPick, label, className }: { days: ReadonlyArray<{ id: string; short: string; name: string; segments: ReadonlyArray<BarSegment> }>; selected?: string | null; onPick?: (id: string) => void; label: string; className?: string }) {
  const max = Math.max(1, ...days.map(d => d.segments.reduce((a, s) => a + s.value, 0)));
  return (
    <div className={cx('ui-stackbars', className)} role="group" aria-label={label}>
      {days.map(d => {
        const t = d.segments.reduce((a, s) => a + s.value, 0);
        return <button key={d.id} type="button" className={cx('ui-stackbar', selected === d.id && 'is-selected')} aria-label={`${d.name}: ${t}`} aria-pressed={selected === d.id} data-day={d.id} onClick={() => onPick?.(d.id)}>
          <span className="ui-stackbar-col" style={{ height: `${t ? Math.round((t / max) * 100) : 0}%` }}>{d.segments.filter(s => s.value > 0).map(s => <span key={s.id} className="ui-minibar-seg" data-hue={s.hue} style={{ flexGrow: s.value }} />)}</span>
          <span className="ui-stackbar-day">{d.short}</span>
        </button>;
      })}
    </div>
  );
}
/** A legend of hues (dots and words). */
export function HueLegend({ items, label, className }: { items: ReadonlyArray<{ hue: string; label: string }>; label: string; className?: string }) {
  return <ul className={cx('ui-hue-legend', className)} aria-label={label}>{items.map(i => <li key={i.hue}><span className="ui-dot" data-hue={i.hue} aria-hidden="true" />{i.label}</li>)}</ul>;
}
/** One row of filter chips with counts; the selected one is the black pill. role="radiogroup" with the shared keys. */
export function ChipFilter<T extends string>({ label, chips, value, onChange, className }: { label: string; chips: ReadonlyArray<{ id: T; label: string; count?: number; hue?: string }>; value: T; onChange: (id: T) => void; className?: string }) {
  const { refs, current, onKeyDown } = useRoving(chips, value, onChange);
  return (
    <div role="radiogroup" aria-label={label} className={cx('ui-chipfilter', className)} onKeyDown={onKeyDown}>
      {chips.map((c, i) => <button key={c.id} ref={el => { refs.current[i] = el; }} type="button" role="radio" aria-checked={i === current} tabIndex={i === current ? 0 : -1}
        data-chip={c.id} className={cx('ui-chip', i === current && 'is-selected')} onClick={() => onChange(c.id)}>
        {c.hue && <span className="ui-dot" data-hue={c.hue} aria-hidden="true" />}{c.label}{c.count != null && <span className="ui-chip-count">{c.count}</span>}
      </button>)}
    </div>
  );
}
/** An outcome or status badge. Coloured only when it carries news (bad, warn, good); otherwise grey. */
export function Badge({ tone = 'neutral', className, children, ...rest }: { tone?: Tone } & HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('ui-badge', `is-${tone}`, className)} {...rest}>{children}</span>;
}
/** A long collection in a scrollable popover over the page (the page itself never grows). Escape or the backdrop closes it. */
export function Popover({ title, meta, onClose, children, className, label, ...rest }: { title: ReactNode; meta?: ReactNode; onClose: () => void; label: string } & Omit<HTMLAttributes<HTMLDivElement>, 'title'>) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <div className="ui-popover-layer">
      <div className="ui-popover-backdrop" onClick={onClose} />
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={cx('ui-surface', 'ui-surface--1', 'ui-popover', className)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} {...rest}>
        <div className="ui-popover-head"><h2 className="ui-popover-title">{title}</h2>{meta && <span className="ui-popover-meta">{meta}</span>}<IconButton icon="close" label="Close" onClick={onClose} /></div>
        <div className="ui-popover-body">{children}</div>
      </div>
    </div>
  );
}
/** A layer placed on the app shell, out of any glass surface or card (a backdrop filter would trap a fixed layer, and a
 *  card's grid would size it): every Popover opened from inside a card goes through this. v6.8.8.10 s3 (0.4): shared by
 *  DetailPill and the folder sheets of Abilities. */
export function onShell(layer: ReactNode): ReactNode {
  const host = typeof document !== 'undefined' ? document.querySelector('.app-shell') ?? document.body : null;
  return host ? createPortal(layer, host) : layer;
}
/** v6.8.8.3 G2b — detail on demand without a caret (docs/DESIGN_RULES.md: no caret folds on TIA's pages). A labelled pill
 *  that opens its content in a Popover; the content mounts only while open, so nothing is read until Ty asks. It takes a
 *  Disclosure's props (`defaultOpen` and `lazy` have no meaning here: a fold that should start open is shown instead).
 *  The popover is placed on the app shell, out of any glass surface (a backdrop filter would trap a fixed layer). */
export function DetailPill({ title, hint, children, className, defaultOpen: _open, lazy: _lazy, ...rest }: { title: ReactNode; hint?: ReactNode; children: ReactNode; className?: string; defaultOpen?: boolean; lazy?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'title'>) {
  const [open, setOpen] = useState(false), pill = useRef<HTMLButtonElement | null>(null);
  const label = typeof title === 'string' ? title : 'Details';
  const close = () => { setOpen(false); pill.current?.focus(); };
  const layer = open ? <Popover title={title} meta={hint} label={label} onClose={close} className="ui-detail-popover">{children}</Popover> : null;
  return (
    <div className={cx('ui-detail', className)} {...rest}>
      <button ref={pill} type="button" className="ui-detail-pill" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{title}</button>
      {hint && <span className="ui-detail-hint">{hint}</span>}
      {layer && onShell(layer)}
    </div>
  );
}
/* v6.8.8.8 s8 (Gate X4) [Ty, 12-12, said before: "cards do not move the stage"]. Cause: TIA's review cards (an event, a
   reminder, a read) were drawn in the page's flow under the composer, so one opening pushed the composer and the stage. */
/** Content on demand anchored to an element on the page (the first visible match of `anchor`, e.g. the composer): a fixed
 *  layer that opens above it, over whatever is there, and moves nothing; it follows the anchor as the window changes. With
 *  no visible anchor, or inside an element marked `data-anchored-inline` (a panel that already floats, like Mini TIA's),
 *  the content is shown where it stands. Non-modal: the page stays usable while it is open. */
export function AnchoredPopover({ anchor, label, children, className, gap = 8, width = 380, ...rest }: { anchor: string; label: string; children: ReactNode; className?: string; gap?: number; width?: number } & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
  const spot = useRef<HTMLSpanElement | null>(null);
  type Place = { left: number; bottom: number; maxH: number; w: number };
  const [place, setPlace] = useState<Place | 'inline'>('inline');
  useLayoutEffect(() => {
    const target = () => [...document.querySelectorAll<HTMLElement>(anchor)].find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) ?? null;
    const measure = () => {
      const el = !spot.current || spot.current.closest('[data-anchored-inline]') ? null : target();
      if (!el) { setPlace('inline'); return; }
      const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, w = Math.min(width, vw - 32);
      const next: Place = { left: Math.round(Math.max(16, Math.min(r.left, vw - w - 16))), bottom: Math.round(vh - r.top + gap), maxH: Math.max(160, Math.round(r.top - gap - 16)), w };
      setPlace(p => (p !== 'inline' && p.left === next.left && p.bottom === next.bottom && p.maxH === next.maxH && p.w === next.w ? p : next));
    };
    measure();
    const el = target(), ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener('resize', measure); window.addEventListener('scroll', measure, true);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [anchor, gap, width]);
  if (place === 'inline') return <><span ref={spot} hidden data-anchored-spot /><div role="group" aria-label={label} className={className} {...rest}>{children}</div></>;
  const host = typeof document !== 'undefined' ? document.querySelector('.app-shell') ?? document.body : null;
  const layer = <div role="dialog" aria-label={label} className={cx('ui-surface', 'ui-surface--2', 'ui-anchored-popover', className)} data-anchored-popover
    style={{ left: place.left, bottom: place.bottom, width: place.w, maxHeight: place.maxH }} {...rest}>{children}</div>;
  return <><span ref={spot} hidden data-anchored-spot />{host ? createPortal(layer, host) : layer}</>;
}
/** Compact cards in an auto-fill grid (about 300 px each); each card sizes to its content. */
export function CardGrid({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) { return <div className={cx('ui-card-grid', className)} {...rest}>{children}</div>; }
/** A compact card: its title line (the name, a status chip and the control, side by side), then its description on its
 *  own line at the card's width, then any sub-choices (chips or a segmented control) and a quiet foot line. */
export function Card({ title, status, control, description, foot, className, children, ...rest }: { title: ReactNode; status?: ReactNode; control?: ReactNode; description?: ReactNode; foot?: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'title'>) {
  return (
    <div className={cx('ui-surface', 'ui-surface--1', 'ui-card', className)} {...rest}>
      <div className="ui-card-head"><span className="ui-card-title">{title}</span>{status}{control && <span className="ui-card-control">{control}</span>}</div>
      {description && <p className="ui-card-text">{description}</p>}
      {children}
      {foot && <p className="ui-card-foot">{foot}</p>}
    </div>
  );
}
/** A section of a page of cards: a heading and one line saying what the group is. */
export function CardSection({ title, help, children, className, ...rest }: { title: ReactNode; help?: ReactNode } & Omit<HTMLAttributes<HTMLElement>, 'title'>) {
  return <section className={cx('ui-card-section', className)} {...rest}><div className="ui-card-section-head"><h3>{title}</h3>{help && <span>{help}</span>}</div><CardGrid>{children}</CardGrid></section>;
}
