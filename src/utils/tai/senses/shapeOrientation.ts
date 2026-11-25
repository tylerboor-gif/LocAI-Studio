// ── senses/shapeOrientation.ts (v6.8.8.1 Gate D) — a 3D copy's orientation: one state, clamped in one function ──
//
// A 3D copy (Replica.shape, phase `ready`) has `orientation { yaw, pitch, roll }` in degrees. Every input (a ticker slid
// by a pointing finger, dragged with the mouse or stepped with the arrow keys; a one-hand twist; a two-hand turn) goes
// through `clampOrientation`: yaw and pitch stay within ±SHARP_TILT_DEG, what SHARP's one view can show, and a hand
// turn at the limit stops there (no wrap); roll, a turn in the picture's own plane, shows nothing new and is free.
// The tickers and the 3D layer only read it. Nothing here resets it: show, hide, shelf and return keep the values.
// Ticker geometry: yaw and pitch bars show the whole circle (±TICKER_SPAN) as greyed hash marks with the live range
// bright; a bar's position 0–1 maps linearly onto −TICKER_SPAN…+TICKER_SPAN. Roll is a wheel, live all the way round.
import { SHARP_TILT_DEG } from './deskScan';
import type { Orientation } from './replicaStage';

export const TICKER_SPAN = 180;
/** Degrees one arrow-key press moves a ticker (Shift: ten times). */
export const TICKER_KEY_STEP = 1;
export const ZERO: Readonly<Orientation> = Object.freeze({ yaw: 0, pitch: 0, roll: 0 });

const round1 = (n: number) => Math.round(n * 10) / 10;
/** Roll in (−180, 180]. */
export const wrapDeg = (d: number) => { const w = ((d % 360) + 360) % 360; return w > 180 ? w - 360 : w; };
/** The one clamp every input goes through. */
export function clampOrientation(o: Orientation, limit = SHARP_TILT_DEG): Orientation {
  const lim = Math.max(0, Math.min(TICKER_SPAN, limit)), c = (n: number) => round1(Math.max(-lim, Math.min(lim, Number.isFinite(n) ? n : 0)));
  return { yaw: c(o.yaw), pitch: c(o.pitch), roll: round1(wrapDeg(Number.isFinite(o.roll) ? o.roll : 0)) };
}
/** A bar's position (0–1, left to right or top to bottom) as degrees, and back. */
export const degreesAt = (t: number) => round1((Math.max(0, Math.min(1, t)) * 2 - 1) * TICKER_SPAN);
export const positionOf = (deg: number) => (Math.max(-TICKER_SPAN, Math.min(TICKER_SPAN, deg)) + TICKER_SPAN) / (2 * TICKER_SPAN);
/** The bright (live) part of a bar, as positions 0–1. */
export const liveRange = (limit = SHARP_TILT_DEG): [number, number] => [positionOf(-limit), positionOf(limit)];
/** Greyed hash marks every `every` degrees across the whole circle, as positions 0–1 (with whether each is live). */
export function hashMarks(every = 15, limit = SHARP_TILT_DEG): Array<{ t: number; deg: number; live: boolean; major: boolean }> {
  const out = [];
  for (let d = -TICKER_SPAN; d <= TICKER_SPAN; d += every) out.push({ t: positionOf(d), deg: d, live: Math.abs(d) <= limit, major: d % 45 === 0 });
  return out;
}
/** The roll wheel: the angle of a point around the wheel's centre, in degrees (0 at the top, clockwise). */
export function wheelDegrees(cx: number, cy: number, x: number, y: number): number { return round1(wrapDeg(Math.atan2(x - cx, -(y - cy)) * 180 / Math.PI)); }
/** A short readout, e.g. "−12°". */
export const degreesWords = (d: number) => `${d < 0 ? '−' : ''}${Math.abs(Math.round(d))}°`;

/** Re-check (Ty, 11-24): "Pin the controls". On: a 3D copy's tickers stay where they are on screen while the copy is
 *  grabbed or moved (ShapeTickers). A per-Mac convenience; off unless turned on. */
const PIN_KEY = 'locai.deskLab.pinControls';
export function deskPinControls(): boolean { try { return globalThis.localStorage?.getItem(PIN_KEY) === 'on'; } catch { return false; } }
export function setDeskPinControls(on: boolean): void { try { if (on) localStorage.setItem(PIN_KEY, 'on'); else localStorage.removeItem(PIN_KEY); } catch { /* a convenience */ } }
