// ── TaiCountdowns (v6.8.8.7 session 4, Gate C2) — one visual for anything counting down ──
// On her stage and on Mini TIA: each countdown (a timer he set, or an event or reminder at its ten-minute mark) is one pill
// beside her, as the "5 ideas" pill sits: its label and the time left, and a way to cancel a timer. The horizon's outer rim
// drains over the soonest one's length: an arc drawn just outside the ring, full when it starts and gone at zero. "Due in 8
// minutes" and a timer look alike. Reads standing/timers.ts countdownsNow(); sends nothing but a cancel he presses.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { countdownsNow, subscribeCountdowns, countdownsRevision, fractionLeft, clockLeft, cancelTimer, type Countdown } from '../../utils/tai/standing/timers';

export type CountdownAnchor = { mini: true; orb: { left: number; top: number; width: number; height: number } } | { mini: false; ring: { cx: number; cy: number; rh: number } };
/** Where the pills start and the rim's circle, from her anchor. Pure. */
/** `up`: the pills stack upward from above Mini TIA's orb; on the stage they stack down from under the ring. */
export function countdownPlace(a: CountdownAnchor): { pillX: number; pillY: number; cx: number; cy: number; r: number; up: boolean } {
  if (a.mini) { const cx = a.orb.left + a.orb.width / 2, cy = a.orb.top + a.orb.height / 2, r = Math.min(a.orb.width, a.orb.height) / 2 + 5; return { pillX: cx, pillY: a.orb.top - 10, cx, cy, r, up: true }; }
  const { cx, cy, rh } = a.ring; return { pillX: cx, pillY: cy + rh * 1.04 + 14, cx, cy, r: rh * 1.04, up: false };
}
/** The pill's words: "Tea · 4:12", "Mix review · in 8 min". Pure. */
export function countdownWords(c: Pick<Countdown, 'kind' | 'label' | 'endsAt'>, now: number): string {
  const left = c.endsAt - now;
  if (c.kind === 'due') return `${c.label} · in ${Math.max(1, Math.round(left / 60_000))} min`;
  return `${c.label ? `${c.label[0]!.toUpperCase()}${c.label.slice(1)}` : 'Timer'} · ${clockLeft(left)}`;
}

export function TaiCountdowns({ anchor }: { anchor: CountdownAnchor }) {
  useSyncExternalStore(subscribeCountdowns, countdownsRevision, countdownsRevision);
  const [now, setNow] = useState(() => Date.now());
  const list = countdownsNow(now);
  useEffect(() => { if (!list.length) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [list.length]);
  if (!list.length) return null;
  const p = countdownPlace(anchor), soonest = list[0]!, left = fractionLeft(soonest, now), circ = 2 * Math.PI * p.r;
  return <>
    <svg className="tai-countdown-rim" data-tai-countdown-rim={soonest.id} data-left={left.toFixed(3)} aria-hidden="true"
      style={{ left: p.cx - p.r - 4, top: p.cy - p.r - 4, width: 2 * p.r + 8, height: 2 * p.r + 8 }} viewBox={`0 0 ${2 * p.r + 8} ${2 * p.r + 8}`}>
      <circle cx={p.r + 4} cy={p.r + 4} r={p.r} className="tai-countdown-rim-track" />
      <circle cx={p.r + 4} cy={p.r + 4} r={p.r} className="tai-countdown-rim-left" strokeDasharray={`${circ * left} ${circ}`} transform={`rotate(-90 ${p.r + 4} ${p.r + 4})`} />
    </svg>
    <div className={`tai-countdowns${p.up ? ' is-up' : ''}`} data-tai-countdowns={anchor.mini ? 'mini' : 'stage'} style={{ left: p.pillX, top: p.pillY }} role="timer" aria-live="off">
      {list.map(c => <span key={c.id} className="tai-countdown-pill" data-tai-countdown={c.kind} data-tai-countdown-id={c.id}>
        <span>{countdownWords(c, now)}</span>
        {c.kind === 'timer' && <button type="button" className="tai-countdown-cancel" aria-label={`Cancel the ${c.label || ''} timer`.replace('  ', ' ')} onClick={() => void cancelTimer({ id: c.id })} data-tai-countdown-cancel>×</button>}
      </span>)}
    </div>
  </>;
}
