// ── senses/handShape.ts (v6.8.7.3 D6) — what one hand is doing in one frame ──
// A small, pure reading of a tracked hand for the replica gestures: is it open, closed (pinch or fist), pointing, or
// unclear; where does it hold; and which way is the wrist turned. No DOM, no model, no history.
//
// Every test here is a ratio inside ONE frame, measured against that hand's own palm (wrist to knuckle), so how big the
// hand looks (how near the camera it is, or how the wrist is tilted) never decides anything. Pinch, point and open come
// from the Desk Lab's `gestures()`; the fist is new: all four fingers folded into the palm.
import { confidentHand, gestures, reliableJoint, type Joint, type TrackedHand } from './deskLab';

export type HandKind = 'open' | 'pinch' | 'fist' | 'point' | 'other';
export interface HandShape {
  kind: HandKind;
  /** kind === 'open' */
  open: boolean;
  /** pinch or fist */
  closed: boolean;
  /** Where the hand holds: the pinch point when pinched, else the palm centre. Camera-frame 0–1, NOT mirrored. */
  grip: { x: number; y: number };
  /** Palm centre: mean of the wrist and the reliable MCP knuckles. Same coordinates. */
  palm: { x: number; y: number };
  /** Direction wrist → middle knuckle in degrees, atan2(dy, dx × aspect): the wrist's twist. */
  angle: number;
  /** Index fingertip (for pointing), or null when it is unreliable. */
  tip: { x: number; y: number } | null;
  /** Which face of the hand the camera sees, as a signed share: the 2D cross product (indexMCP − wrist) × (littleMCP −
   *  wrist), aspect-corrected, over the squared palm length (wrist → middle knuckle). Its SIGN flips when the wrist rolls
   *  over (palm-down ↔ palm-up); near 0 the hand is edge-on and the sign is noise. A ratio inside one frame (never the
   *  hand's size); what a sign means depends on chirality, so only a change of sign for the same hand is used. Null when
   *  a knuckle it needs is not reliably seen. */
  roll: number | null;
}

const FINGERS = ['index', 'middle', 'ring', 'little'] as const;
const dist = (a: Joint, b: Joint) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** All four fingers folded into the palm: each reliably seen fingertip lies nearer the wrist than its knuckle allows
 *  for an open finger, and at least three of the four fingers are reliably seen. */
function fist(h: TrackedHand, s: number): boolean {
  const j = h.joints, w = j.wrist!;
  let known = 0;
  for (const f of FINGERS) {
    const m = j[`${f}MCP`], t = j[`${f}Tip`];
    if (!reliableJoint(m) || !reliableJoint(t)) continue;
    known++;
    if (dist(w, t) >= dist(w, m) * (1.35 + 0.3 * s)) return false;
  }
  return known >= 3;
}

/** One hand in one frame; null when the hand is not confidently tracked. `aspect` is frame width / height. */
export function handShape(h: TrackedHand, sensitivity = 0.5, aspect = 16 / 9): HandShape | null {
  if (!confidentHand(h)) return null;
  const j = h.joints, w = j.wrist!, m = j.middleMCP!, s = Math.max(0, Math.min(1, sensitivity));
  const g = gestures(h, s);
  const kind: HandKind = g.pinch ? 'pinch' : g['middle-finger'] ? 'other' : g.point ? 'point' : fist(h, s) ? 'fist' : g['open-palm'] ? 'open' : 'other';
  const knuckles = [w, ...FINGERS.map(f => j[`${f}MCP`]).filter((p): p is Joint => reliableJoint(p))];
  const palm = { x: knuckles.reduce((a, p) => a + p[0], 0) / knuckles.length, y: knuckles.reduce((a, p) => a + p[1], 0) / knuckles.length };
  const t = j.thumbTip, i = j.indexTip;
  const grip = kind === 'pinch' && reliableJoint(t, 0.45) && reliableJoint(i, 0.45) ? { x: (t[0] + i[0]) / 2, y: (t[1] + i[1]) / 2 } : palm;
  const angle = Math.atan2(m[1] - w[1], (m[0] - w[0]) * aspect) * 180 / Math.PI;
  return { kind, open: kind === 'open', closed: kind === 'pinch' || kind === 'fist', grip, palm, angle, tip: reliableJoint(i) ? { x: i[0], y: i[1] } : null, roll: rollOf(h, aspect) };
}

/** See HandShape.roll. */
function rollOf(h: TrackedHand, aspect: number): number | null {
  const j = h.joints, w = j.wrist!, m = j.middleMCP!, a = j.indexMCP, l = j.littleMCP;
  if (!reliableJoint(a) || !reliableJoint(l)) return null;
  const palm2 = ((m[0] - w[0]) * aspect) ** 2 + (m[1] - w[1]) ** 2;
  if (!(palm2 > 1e-8)) return null;
  const ax = (a[0] - w[0]) * aspect, ay = a[1] - w[1], lx = (l[0] - w[0]) * aspect, ly = l[1] - w[1];
  return (ax * ly - ay * lx) / palm2;
}
