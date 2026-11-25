// ── desklab/ShapeTickers.tsx (v6.8.8.1 Gate D, D3) — the three tickers of a 3D copy ──
// Only on a 3D copy (Replica.shape `ready`), fading in when it appears. Yaw: a horizontal bar under the copy; pitch: a
// vertical bar beside it; roll: a small wheel at a corner. Each shows its value in degrees. They sit just outside the
// copy's reach ring (replicaStage: max(0.14, its width × 0.75)), so reaching for one never starts a grab, follow the copy
// as it moves, and stay inside the stage (a bar goes to the other side near an edge).
// Yaw and pitch draw the whole circle (±180°) as greyed hash marks with the live ±SHARP_TILT_DEG bright; roll is live
// all the way round. They are a readout of the one orientation state (replicaStage.setOrientation): they never reset.
// Point and slide: a pointing fingertip resting on a bar for HOVER_MS engages it (it highlights); while engaged, the
// fingertip's place along the bar sets the value, clamped; another hand shape or leaving the bar releases it and the
// value stays (pointZones.ts). The mouse drags them; the arrow keys step them (Shift: ten degrees). Shared look only.
// Re-check (Ty, 11-24): "Pin the controls" (Desk Lab, Camera, under Work area). On, the tickers stay where they are on
// screen: placed once for the copy as it is when they appear (or when the switch goes on), then held while the copy is
// grabbed or moved; enlarging or shrinking the copy, or a new 3D copy, places them again. Off, they follow the copy.
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { HOVER_MS } from '../../utils/tai/senses/replicaGestures';
import { SHARP_TILT_DEG } from '../../utils/tai/senses/deskScan';
import type { PointZones } from '../../utils/tai/senses/pointZones';
import { TICKER_KEY_STEP, degreesAt, degreesWords, hashMarks, liveRange, positionOf, wheelDegrees } from '../../utils/tai/senses/shapeOrientation';
import { replicaWidth, type Orientation, type Replica, type ReplicaStage } from '../../utils/tai/senses/replicaStage';
import { useActiveZone, usePointZone } from './PointZone';

const pct = (n: number) => `${Math.round(n * 10000) / 100}%`;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const TICKER_GAP = 0.04, BAR_LONG = 0.3, BAR_THICK = 0.06;
/** The roll wheel's side (stage height). Ty, 11-24: 0.09 was too small to target by hand or mouse; 0.18 gives it the
 *  yaw bar's own target area (0.3 of the width × 0.06 of the height, at 16:9), and the whole square is its hit zone. */
export const WHEEL = 0.18;

type Rect = { x: number; y: number; w: number; h: number };
const inStage = (r: Rect) => r.x >= 0.01 && r.y >= 0.01 && r.x + r.w <= 0.99 && r.y + r.h <= 0.99;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** The nearest point of a rectangle to (cx, cy), as a distance (plain stage fractions, as the reach ring measures). */
const gapTo = (r: Rect, cx: number, cy: number) => Math.hypot(Math.max(r.x - cx, 0, cx - (r.x + r.w)), Math.max(r.y - cy, 0, cy - (r.y + r.h)));
/** Where the three tickers go for a copy at (x, y): outside its reach ring, inside the stage. Stage fractions. */
export function tickerLayout(rep: Pick<Replica, 'x' | 'y' | 'scale'>, expanded: boolean, aspect = 16 / 9) {
  const cx = expanded ? 0.5 : rep.x, cy = expanded ? 0.5 : rep.y, r = Math.max(0.14, replicaWidth(rep as Replica, expanded) * 0.75), out = r + TICKER_GAP;
  const below = cy + out + BAR_THICK <= 0.99, right = cx + out + BAR_THICK / aspect <= 0.99;
  const yaw = { x: clamp(cx - BAR_LONG / 2, 0.01, 0.99 - BAR_LONG), y: clamp(below ? cy + out : cy - out - BAR_THICK, 0.01, 0.99 - BAR_THICK), w: BAR_LONG, h: BAR_THICK };
  const pw = BAR_THICK / aspect, ph = BAR_LONG * aspect * 0.75;
  const pitch = { x: clamp(right ? cx + out : cx - out - pw, 0.01, 0.99 - pw), y: clamp(cy - ph / 2, 0.01, 0.99 - ph), w: pw, h: ph };
  // the wheel: the first place (the corners diagonally away from the bars first, then the sides) that is outside the
  // reach ring, inside the stage and clear of both bars; never clamped toward the copy
  // (near an edge the bars can wall off the near spots, so the search steps outward)
  const ww = WHEEL / aspect, wh = WHEEL, base = out / Math.SQRT2 + 0.005;
  const sx = right ? -1 : 1, sy = below ? -1 : 1;
  const corner = (dx: number, dy: number, d: number) => ({ x: dx > 0 ? cx + d : cx - d - ww, y: dy > 0 ? cy + d : cy - d - wh, w: ww, h: wh });
  const side = (dx: number, dy: number, o: number) => ({ x: dx > 0 ? cx + o : dx < 0 ? cx - o - ww : cx - ww / 2, y: dy > 0 ? cy + o : dy < 0 ? cy - o - wh : cy - wh / 2, w: ww, h: wh });
  const candidates = [0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.25, 0.3].flatMap(step => [corner(sx, sy, base + step), corner(-sx, sy, base + step), corner(sx, -sy, base + step), corner(-sx, -sy, base + step),
    side(sx, 0, out + step), side(0, sy, out + step), side(-sx, 0, out + step), side(0, -sy, out + step)]);
  const roll = candidates.find(c => inStage(c) && gapTo(c, cx, cy) >= out - 1e-9 && !overlaps(c, yaw) && !overlaps(c, pitch))
    ?? { x: clamp(cx + sx * base, 0.01, 0.99 - ww), y: clamp(cy + sy * base, 0.01, 0.99 - wh), w: ww, h: wh };   // an enlarged copy fills the stage: no room outside it
  return { yaw, pitch, roll };
}

/** The layout to draw: while pinned, the one held for this copy (placed afresh for a new copy or a change of size);
 *  otherwise a fresh one, which is also what a pin then holds. */
export function pinnedLayout<L>(held: { key: string; at: L } | null, key: string, pinned: boolean, place: () => L): { layout: L; held: { key: string; at: L } } {
  if (pinned && held && held.key === key) return { layout: held.at, held };
  const at = place();
  return { layout: at, held: { key, at } };
}

function Bar({ id, label, axis, value, rect, zones, set, engaged }: { id: string; label: string; axis: 'x' | 'y'; value: number; rect: { x: number; y: number; w: number; h: number };
  zones?: PointZones | null; set: (deg: number) => void; engaged: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null), drag = useRef(false);
  // pitch reads upward: the top of its bar is +180°
  const toDeg = (t: number) => axis === 'x' ? degreesAt(t) : -degreesAt(t), toT = (d: number) => axis === 'x' ? positionOf(d) : positionOf(-d);
  usePointZone(zones, id, ref, { kind: 'slide', axis, holdMs: HOVER_MS, onSlide: t => set(toDeg(t)) });
  const at = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); return axis === 'x' ? (e.clientX - b.left) / Math.max(1, b.width) : (e.clientY - b.top) / Math.max(1, b.height); };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 10 : 1) * TICKER_KEY_STEP, k = e.key;
    const d = axis === 'x' ? (k === 'ArrowRight' ? step : k === 'ArrowLeft' ? -step : 0) : (k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0);
    if (d) { e.preventDefault(); e.stopPropagation(); set(value + d); }
  };
  const [lo, hi] = liveRange(), live = axis === 'x' ? { left: pct(lo), width: pct(hi - lo) } : { top: pct(1 - hi), height: pct(hi - lo) };
  return <div ref={ref} className={`shape-ticker shape-ticker-${axis === 'x' ? 'yaw' : 'pitch'}${engaged ? ' is-engaged' : ''}`} style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
    role="slider" tabIndex={0} aria-label={label} aria-orientation={axis === 'x' ? 'horizontal' : 'vertical'} aria-valuemin={-SHARP_TILT_DEG} aria-valuemax={SHARP_TILT_DEG} aria-valuenow={Math.round(value)} aria-valuetext={degreesWords(value)}
    onKeyDown={key} onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); set(toDeg(at(e))); }} onPointerMove={e => { if (drag.current) set(toDeg(at(e))); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
    data-shape-ticker={axis === 'x' ? 'yaw' : 'pitch'} data-shape-ticker-value={Math.round(value)} data-shape-ticker-engaged={engaged ? 'yes' : 'no'}>
    <span className="shape-ticker-track">
      {hashMarks().map(m => <span key={m.deg} className={`shape-ticker-mark${m.live ? ' is-live' : ''}${m.major ? ' is-major' : ''}`} style={axis === 'x' ? { left: pct(m.t) } : { top: pct(1 - m.t) }} />)}
      <span className="shape-ticker-live" style={live} />
      <span className="shape-ticker-handle" style={axis === 'x' ? { left: pct(toT(value)) } : { top: pct(toT(value)) }} />
    </span>
    <span className="shape-ticker-value" aria-hidden="true">{degreesWords(value)}</span>
  </div>;
}

function Wheel({ value, rect, zones, set, engaged }: { value: number; rect: { x: number; y: number; w: number; h: number }; zones?: PointZones | null; set: (deg: number) => void; engaged: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null), drag = useRef(false);
  usePointZone(zones, 'ticker-roll', ref, { kind: 'slide', holdMs: HOVER_MS, onPoint: (u, v) => set(wheelDegrees(0.5, 0.5, u, v)) });
  const at = (e: PointerEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); return wheelDegrees(b.left + b.width / 2, b.top + b.height / 2, e.clientX, e.clientY); };
  const key = (e: KeyboardEvent<HTMLDivElement>) => { const step = (e.shiftKey ? 10 : 1) * TICKER_KEY_STEP, d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0; if (d) { e.preventDefault(); e.stopPropagation(); set(value + d); } };
  return <div ref={ref} className={`shape-ticker shape-ticker-roll${engaged ? ' is-engaged' : ''}`} style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
    role="slider" tabIndex={0} aria-label="Roll" aria-valuemin={-180} aria-valuemax={180} aria-valuenow={Math.round(value)} aria-valuetext={degreesWords(value)}
    onKeyDown={key} onPointerDown={e => { drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); set(at(e)); }} onPointerMove={e => { if (drag.current) set(at(e)); }} onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}
    data-shape-ticker="roll" data-shape-ticker-value={Math.round(value)} data-shape-ticker-engaged={engaged ? 'yes' : 'no'}>
    <span className="shape-wheel" style={{ transform: `rotate(${value}deg)` }}><span className="shape-wheel-pointer" /></span>
    <span className="shape-ticker-value" aria-hidden="true">{degreesWords(value)}</span>
  </div>;
}

/** The tickers of the 3D copy on the stage, or nothing. */
export function ShapeTickers({ stage, rep, expanded, zones, aspect, pinned = false }: { stage: ReplicaStage; rep: Replica; expanded: boolean; zones?: PointZones | null; aspect?: number; pinned?: boolean }) {
  const active = useActiveZone(zones), held = useRef<{ key: string; at: ReturnType<typeof tickerLayout> } | null>(null);
  if (rep.shape?.phase !== 'ready') return null;
  const o: Orientation = rep.shape.orientation, at = pinnedLayout(held.current, `${rep.id}:${expanded ? 'enlarged' : 'stage'}`, pinned, () => tickerLayout(rep, expanded, aspect));
  held.current = at.held;
  const set = (change: Partial<Orientation>) => stage.setOrientation(rep.id, change, 'ticker');
  const on = (id: string) => active?.id === id && active.engaged;
  return <div className="shape-tickers" data-shape-tickers={rep.id} data-shape-tickers-pinned={pinned ? 'yes' : 'no'}>
    <Bar id="ticker-yaw" label="Turn left or right" axis="x" value={o.yaw} rect={at.layout.yaw} zones={zones} set={yaw => set({ yaw })} engaged={on('ticker-yaw')} />
    <Bar id="ticker-pitch" label="Tilt up or down" axis="y" value={o.pitch} rect={at.layout.pitch} zones={zones} set={pitch => set({ pitch })} engaged={on('ticker-pitch')} />
    <Wheel value={o.roll} rect={at.layout.roll} zones={zones} set={roll => set({ roll })} engaged={on('ticker-roll')} />
  </div>;
}
