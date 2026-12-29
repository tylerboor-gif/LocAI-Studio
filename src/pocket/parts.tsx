// ── pocket/parts.tsx (v6.8.8.14 session 1) — the small pieces the phone's screens are made of ──
//
// The app's own words are set in the system's sans; hers in New York (`Hers`). LocAI's desktop blocks are not used here: they are made for a
// pointer and a wide window (Ty, 22 December: the phone is designed from the ground up).
import { useEffect, useRef, useState, type ReactNode } from 'react';

export const PATHS = {
  phone: 'M8 3.5h8A1.5 1.5 0 0 1 17.5 5v14a1.5 1.5 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 19V5A1.500 1.500 0 0 1 8 3.500zM10.500 17.800h3', mac: 'M4.500 4.500h15A1.500 1.500 0 0 1 21 6v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 15V6a1.500 1.500 0 0 1 1.500-1.500zM9 20h6M12 16.500V20',
  mic: 'M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11.500a6 6 0 0 0 12 0M12 17.500V21', micOff: 'M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11.500a6 6 0 0 0 12 0M12 17.500V21M4 4l16 16', keys: 'M3 7.500A2.500 2.500 0 0 1 5.500 5h13A2.500 2.500 0 0 1 21 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16.500zM7 9.500h.01M12 9.500h.01M17 9.500h.01M8.500 15h7',
  x: 'M6 6l12 12M18 6L6 18', down: 'M6 9.500l6 6 6-6', back: 'M14.500 5.500L8 12l6.500 6.500', go: 'M9.500 5.500L16 12l-6.500 6.500', up: 'M12 19V6M6.500 11L12 5.500 17.500 11', stop: 'M8 8h8v8H8z', check: 'M5 12.500l4.500 4.500L19 7.500', wait: 'M7 4h10M7 20h10M8 4c0 4 4 5 4 8s-4 4-4 8M16 4c0 4-4 5-4 8s4 4 4 8',
  today: 'M4.500 7A1.500 1.500 0 0 1 6 5.500h12A1.500 1.500 0 0 1 19.500 7v11a1.500 1.500 0 0 1-1.500 1.500H6A1.500 1.500 0 0 1 4.500 18zM4.500 10h15M8.500 3.500v3.500M15.500 3.500v3.500', moon: 'M19.500 14.200A8 8 0 1 1 9.800 4.500a6.300 6.300 0 0 0 9.700 9.700z', person: 'M12 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM5 19.500c.600-3.300 3.300-5 7-5s6.400 1.700 7 5', brain: 'M12 4.500a3 3 0 0 0-5 2 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 5 2zM12 4.500a3 3 0 0 1 5 2 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-5 2z',
  shield: 'M12 3.500l7 2.500v5.500c0 4.300-2.900 7.500-7 9-4.100-1.500-7-4.700-7-9V6z', cash: 'M3.500 7h17v10h-17zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', note: 'M6 4.500h8.500L18 8v11.500H6zM9 11h6M9 14.500h6', key: 'M14.500 9.500a4 4 0 1 0-3.300 3.930L13 15.200h2v2h2v2.300h3v-3.200l-5.800-5.800c.200-.300.300-.650.300-1z', warn: 'M12 4.500l8.500 15h-17zM12 10v4.500M12 17h.01', share: 'M12 15V4M8 7.500L12 3.500l4 4M7 11H5.500v9h13v-9H17', plus: 'M5.500 4.500h13v15h-13zM12 8.500v7M8.500 12h7',
  add: 'M12 5.500v13M5.500 12h13', cam: 'M4 8.500A1.500 1.500 0 0 1 5.500 7h2l1.500-2.500h6L16.500 7h2A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500zM12 16a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 12 16z', photo: 'M4 6.500A1.500 1.500 0 0 1 5.500 5h13A1.500 1.500 0 0 1 20 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500zM4.500 16l4.500-5 4 4.500 2.500-2.500 4 4M15 9h.01', redo: 'M19 12a7 7 0 1 1-2.300-5.200M19 4.500v4h-4',
  mix: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.700 0 2.800-1.100 3.700-2.500M13.300 9.500C14.200 8.100 15.300 7 17 7h3M17.500 4.500L20 7l-2.500 2.500M17.500 14.500L20 17l-2.500 2.500', table: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.500 14.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.500 14.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', keep: 'M7 4.500h10v15l-5-3.800-5 3.800z', pen: 'M5 19l1-4L16 5l3 3L9 18z', play: 'M8 5.500v13l10.500-6.500z', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.500 11h13v9h-13z',
  gauge: 'M4.500 17a8 8 0 1 1 15 0M12 14l4-4.500',
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>;

/** Words of hers. */
export const Hers = ({ children, className = '', ...rest }: { children: ReactNode; className?: string; id?: string }) => <p className={`hers ${className}`} {...rest}>{children}</p>;

/** The top of a screen: one way back, said in words, and its name. The name takes the focus as the screen opens, so VoiceOver says where he is. */
export function Top({ title, back, backTo = 'TIA', end, big = true }: { title: string; back: () => void; backTo?: string; end?: ReactNode; big?: boolean }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, []);
  return <><div className="bar"><button type="button" className="pill" onClick={back}><Icon name={backTo === 'TIA' ? 'down' : 'back'} />{backTo}</button>{end}</div><h1 ref={h} tabIndex={-1} className={big ? 'title' : 'sr'}>{title}</h1></>;
}
export function Row({ icon, title, sub, end, tone, onClick, label }: { icon: IconName; title: ReactNode; sub?: ReactNode; end?: ReactNode; tone?: 'warn' | 'off'; onClick?: () => void; label?: string }) {
  const inside = <><Icon name={icon} /><span className="row-main"><b>{title}</b>{sub ? <small>{sub}</small> : null}</span>{end ? <span className="end">{end}</span> : null}</>;
  return onClick ? <button type="button" className={`row ${tone ?? ''}`} onClick={onClick} aria-label={label}>{inside}</button> : <div className={`row ${tone ?? ''}`}>{inside}</div>;
}
/** Two presses, the second one naming what happens. For what cannot be taken back from here. */
export function Sure({ ask, yes, no = 'Keep it', onYes, onNo }: { ask: ReactNode; yes: string; no?: string; onYes: () => void; onNo: () => void }) {
  const b = useRef<HTMLButtonElement>(null); useEffect(() => { b.current?.focus(); }, []);
  return <div className="sure" role="group"><p>{ask}</p><div><button ref={b} type="button" className="act small" onClick={onYes}>{yes}</button><button type="button" className="quiet" onClick={onNo}>{no}</button></div></div>;
}

export const HOLD_MS = 950;
/** A yes is a hold (D30): it fills while he presses and does nothing if he lets go early. A single tap, which is all VoiceOver, Switch Control and a
 *  keyboard can give, asks once more in words instead: nothing is approved by one tap, and nobody is shut out. */
export function HoldToConfirm({ children, confirm, onConfirm, busy = false, onHold, onStart, lift = false }: { children: ReactNode; confirm: string; onConfirm: () => void; busy?: boolean; /** 0 to 1 */ onHold?: (p: number) => void;
  /** v6.9 s5: he has begun: what the yes needs can be made ready */ onStart?: () => void; /** The yes is given as the finger lifts from a full hold: Safari shows Face ID for that touch, and not for one that is still down. */ lift?: boolean }) {
  const [full, setFull] = useState(false), [p, setP] = useState(0), [asking, setAsking] = useState(false), held = useRef({ on: false, at: 0, p: 0, raf: 0, done: false, letGo: 0 }), sure = useRef<HTMLButtonElement>(null);
  const say = (v: number) => { held.current.p = v; setP(v); onHold?.(v); };
  const step = (t: number) => {
    const h = held.current, dt = Math.max(0, Math.min(250, t - h.at)); h.at = t; const v = Math.max(0, Math.min(1, h.p + (h.on ? dt / HOLD_MS : -dt / 260))); say(v);
    if (h.on && v >= 1 && !h.done) { h.done = true; h.raf = 0; if (lift) { setFull(true); return; } h.on = false; say(0); onConfirm(); return; }
    h.raf = h.on || v > 0 ? requestAnimationFrame(step) : 0;
  };
  const down = () => { const h = held.current; if (busy) return; Object.assign(h, { on: true, done: false, at: performance.now() }); onStart?.(); if (!h.raf) h.raf = requestAnimationFrame(step); };
  /** The finger left the button, or iOS took the touch: no yes. A finger that slides off is still the button's own to the browser, which says nothing of
   *  it until it lifts, so where it is is looked at as it moves and as it lifts. Cause (v6.9 s5): it was not, and a hold that slid off still counted. */
  const away = () => { const h = held.current; if (h.on && h.done) { h.done = false; setFull(false); h.at = performance.now(); h.raf = requestAnimationFrame(step); } h.on = false; };
  const off = (e: React.PointerEvent<HTMLButtonElement>) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  /** Let go on the button after a hold: the browser says a click next, and that one is the hold's own, not a tap. */
  const up = (e: React.PointerEvent<HTMLButtonElement>) => { const h = held.current; if (off(e)) return away(); if (h.done || h.p > 0.25) h.letGo = e.timeStamp; if (!lift || !h.on || !h.done) return away(); h.on = false; setFull(false); say(0); onConfirm(); };
  useEffect(() => () => cancelAnimationFrame(held.current.raf), []);
  useEffect(() => { if (asking) sure.current?.focus(); }, [asking]);
  if (asking) return <div className="holding"><p role="status">Say yes to exactly this?</p><button ref={sure} type="button" className="act" disabled={busy} onClick={() => { setAsking(false); onConfirm(); }}>{confirm}</button><button type="button" className="quiet" onClick={() => setAsking(false)}>Not yet</button></div>;
  return <div className="holding"><button type="button" className={`act hold ${p > 0.5 ? 'go' : ''}`} disabled={busy} style={{ '--p': p } as React.CSSProperties} aria-describedby="hold-help"
    onPointerDown={down} onPointerMove={e => { if (held.current.on && off(e)) away(); }} onPointerUp={up} onPointerCancel={away} onPointerLeave={away} onContextMenu={e => e.preventDefault()}
    onClick={e => { const h = held.current, own = h.letGo > 0 && e.timeStamp - h.letGo < 700; h.letGo = 0; if (own) return; onStart?.(); setAsking(true); }}><i aria-hidden="true" /><span>{full ? 'Now lift your finger' : children}</span></button>
    <small id="hold-help" className="fine">{lift ? 'Hold for a second, then lift your finger. Or tap once to be asked again.' : 'Hold for a second, or tap once to be asked again.'}</small></div>;
}
/** A switch that shows how the Mac is set. From here it can only be made tighter. */
export function Switch({ label, on, sub, onPress, disabled }: { label: string; on: boolean; sub?: string; onPress: () => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} className="row switch" onClick={onPress} disabled={disabled}><span className="row-main"><b>{label}</b>{sub ? <small>{sub}</small> : null}</span><span className="end"><span className="sw-word">{on ? 'On' : 'Off'}</span><i className={`sw ${on ? 'on' : ''}`} aria-hidden="true" /></span></button>;
}
export const Choice = <T extends string>({ label, value, options, onPick }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onPick: (v: T) => void }) => <div className="choice" role="radiogroup" aria-label={label}>{options.map(([v, name]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onPick(v)}>{name}</button>)}</div>;

export const money = (n: number) => `$${n.toFixed(2)}`;
export const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** "1:20 PM" today, "Yesterday 1:20 PM", else the day. `now` is passed in, so a test holds the clock. */
export function when(at: number, now = Date.now()): string {
  const day = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }, days = Math.round((day(now) - day(at)) / 86_400_000);
  return days === 0 ? clock(at) : days === 1 ? `Yesterday ${clock(at)}` : `${new Date(at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${clock(at)}`;
}
