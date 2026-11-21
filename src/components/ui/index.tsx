// ── components/ui (v6.8.6.4 Gate 5) — LocAI's shared building blocks ─────────────────────────────────────────────────────
// One implementation of each control, in both themes, styled only by src/styles/78-ui-blocks.css. The rules are in
// docs/DESIGN_RULES.md; `npm run check:design` fails the build on a raw checkbox, a native <select> or a new ad-hoc card
// style outside this folder. Every block takes `className` and passes `data-*` through, so tests and probes keep their
// hooks. Accessibility is part of the contract: Toggle is a real switch, Select a real listbox, Disclosure a real
// expanded/collapsed button.
import {
  Children, useEffect, useId, useRef, useState,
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
export function SettingRow({ label, help, control, htmlFor, className, chips, helpFull = false, children, ...rest }: { label: ReactNode; help?: ReactNode; control: ReactNode; htmlFor?: string; className?: string; chips?: ReactNode; helpFull?: boolean } & HTMLAttributes<HTMLDivElement>) {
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
  const grid = fill && !!columns;
  return (
    <div role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} className={cx('ui-segmented', fill && 'is-fill', grid && 'is-grid', disabled && 'is-disabled', className)}
      style={grid ? { '--ui-segmented-columns': columns } as CSSProperties : undefined} onKeyDown={disabled ? undefined : onKeyDown}>
      {tabs.map((t, i) => {
        const marked = mark?.id === t.id, name = marked && mark?.note ? `${t.title ?? t.label} · ${mark.note}` : t.title;
        return <button key={t.id} ref={el => { refs.current[i] = el; }} type="button" role="radio" data-segment={t.id} aria-checked={i === current} title={name} aria-label={name}
          data-marked={marked || undefined} disabled={disabled} tabIndex={i === current ? 0 : -1} className={cx('ui-segment', i === current && 'is-selected', marked && 'is-marked')}
          onClick={() => onChange(t.id)}>{t.label}</button>;
      })}
    </div>
  );
}
