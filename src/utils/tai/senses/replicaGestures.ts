// ── senses/replicaGestures.ts (v6.8.7.3 D7) — handling a replica on the stage with the hands ──
// Local owner controls only, in the same deterministic style as deskGestures.ts: no model, no stored imagery, and no
// gesture triggers on a hand at rest. Lift, enlarge and shrink stay deskGestures' expand and collapse. These act on the
// replica once one is on the stage:
//
//   Pinch and drag        move it                       a pinch that starts on the copy and travels
//   Two-hand twist        rotate it                     two pinched hands; the line between them turns
//   Pinch and hold        loupe (magnified view)        a pinch on the copy held still PINCH_HOLD_MS; follows the pinch
//   Flick to the edge     dock it on the shelf          a drag released near a side edge, or released moving fast outward
//   Open-palm push        dismiss it                    an open palm that grows toward the camera without sliding
//   Flip (wrist turn)     show the other side           an open hand that turns over in place
//
// Owner Checkpoint B (receipt on c34e6835: rotate 18, every one-hand gesture 0): these used to need exactly ONE hand in
// view, and at a desk the other hand is nearly always in view. Now the hand that acts is the one that pinches, pushes or
// turns; the other may rest in view. A pinch has to start on the copy (`copy`), so a hand that is pinching because it
// holds something small elsewhere doesn't drag the copy about.
//
// Every frame must be fresh and in order (the same guard as the desk gestures). A discrete action is followed by a
// cooldown, and the hand must change (release the pinch, lower, rest) before another one.
import { confidentHand, gestures, reliableJoint, type TrackedHand } from './deskLab';

export type ReplicaEvent =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'rotate'; degrees: number }
  | { type: 'loupe'; on: boolean; x: number; y: number }
  | { type: 'dock'; side: 'left' | 'right' }
  | { type: 'dismiss' }
  | { type: 'flip' };
export type ReplicaMode = 'drag' | 'loupe' | 'twist' | 'push' | 'flip' | null;
export interface ReplicaReading { events: ReplicaEvent[]; mode: ReplicaMode }
/** The frame facts this tracker needs (the Desk Lab's joints message). */
export interface HandsFrame { seq: number; hands: TrackedHand[]; receivedAt: number }

export const PINCH_SETTLE_MS = 120, PINCH_HOLD_MS = 600, HOLD_STILL = 0.03, DRAG_START = 0.04, EDGE = 0.1, FLICK_SPEED = 1.2;
export const TWIST_STEP_DEG = 3, PUSH_GROWTH = 1.25, PUSH_WITHIN_MS = 700, PUSH_SLIDE = 0.06, FLIP_WITHIN_MS = 900, FLIP_HOLD_MS = 150, FLIP_DRIFT = 0.08, COOLDOWN_MS = 600;

type P = { x: number; y: number; size: number; hand: TrackedHand };
const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
function point(h: TrackedHand, mirror: boolean, sensitivity: number): P | null {
  const w = h.joints.wrist, m = h.joints.middleMCP;
  if (!confidentHand(h) || !w || !m) return null;
  // A pinched hand is placed by its pinch; any other hand by its palm.
  const t = h.joints.thumbTip, i = h.joints.indexTip, pinched = gestures(h, sensitivity).pinch && reliableJoint(t, 0.45) && reliableJoint(i, 0.45);
  const cx = pinched ? (t![0] + i![0]) / 2 : (w[0] + m[0]) / 2, cy = pinched ? (t![1] + i![1]) / 2 : (w[1] + m[1]) / 2;
  return { x: mirror ? 1 - cx : cx, y: cy, size: dist(w, m), hand: h };
}
/** Which way the palm faces, from the knuckle line: its sign flips when the hand turns over. */
function facing(h: TrackedHand): number | null {
  const w = h.joints.wrist, a = h.joints.indexMCP, b = h.joints.littleMCP;
  if (!reliableJoint(w) || !reliableJoint(a) || !reliableJoint(b)) return null;
  const cross = (a[0] - w[0]) * (b[1] - w[1]) - (a[1] - w[1]) * (b[0] - w[0]);
  return Math.abs(cross) < 1e-4 ? null : Math.sign(cross);
}

export class ReplicaGestureTracker {
  private lastSeq = -1; private lastAt = -Infinity; private config = '';
  private cooldownUntil = 0; private needRelease = false;
  private pinch: { since: number; origin: P; last: P; lastAt: number; mode: 'pending' | 'drag' | 'loupe'; vx: number } | null = null;
  private twist: { angle: number; gap: number; carried: number } | null = null;
  private palms: Array<{ since: number; origin: P; last: P; facing: number | null; turnedAt: number | null }> = [];
  reset() { this.lastSeq = -1; this.lastAt = -Infinity; this.cooldownUntil = 0; this.needRelease = false; this.clear(); }
  private clear() { this.pinch = null; this.twist = null; this.palms = []; }
  private fired(now: number) { this.cooldownUntil = now + COOLDOWN_MS; this.needRelease = true; this.clear(); }

  /** `active`: a replica is on the stage and gestures are armed. `copy`: where it is on the stage (centre and reach,
   *  0–1 as shown); without it a pinch anywhere counts. `now` is the local receive clock. */
  update(f: HandsFrame, o: { active: boolean; mirror: boolean; sensitivity: number; copy?: { x: number; y: number; r: number } | null }, now = Date.now()): ReplicaReading {
    const config = `${o.active}:${o.mirror}:${o.sensitivity}`;
    if (config !== this.config) { this.reset(); this.config = config; }
    const none = (mode: ReplicaMode = null): ReplicaReading => ({ events: [], mode });
    if (!o.active) return none();
    const fresh = Number.isFinite(f.receivedAt) && f.receivedAt <= now + 50 && now - f.receivedAt <= 450 && Number.isSafeInteger(f.seq) && f.seq > this.lastSeq && now > this.lastAt;
    if (!fresh) { const ending = this.endPinch(now, false); this.clear(); return { events: ending, mode: null }; }
    const gap = now - this.lastAt; this.lastSeq = f.seq; this.lastAt = now;
    if (gap > 650) { const ending = this.endPinch(now, false); this.clear(); if (ending.length) return { events: ending, mode: null }; }
    if (f.hands.length > 2 || f.hands.some(h => !confidentHand(h))) { const ending = this.endPinch(now, false); this.clear(); return { events: ending, mode: null }; }
    const hands = f.hands.map(h => point(h, o.mirror, o.sensitivity)).filter((p): p is P => !!p).sort((a, b) => a.x - b.x);
    const shape = hands.map(p => gestures(p.hand, o.sensitivity));
    const pinched = shape.map(g => g.pinch);

    // After a discrete action the hand must change before another: no pinch, no open palm, or no hand at all.
    if (this.needRelease) {
      if (now >= this.cooldownUntil && !pinched.some(Boolean) && !shape.some(g => g['open-palm'])) this.needRelease = false;
      return none();
    }

    // ── two pinched hands: twist ──
    if (hands.length === 2 && pinched[0] && pinched[1]) {
      const ending = this.endPinch(now, false); this.pinch = null; this.palms = [];
      const [a, b] = hands as [P, P], angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, span = dist([a.x, a.y], [b.x, b.y]);
      if (!this.twist || span < 0.08) { this.twist = span < 0.08 ? null : { angle, gap: span, carried: 0 }; return { events: ending, mode: this.twist ? 'twist' : null }; }
      // The hands turn about each other; pulling apart or together is expand and collapse, not a twist.
      if (span / this.twist.gap > 1.35 || this.twist.gap / span > 1.35) { this.twist = { angle, gap: span, carried: 0 }; return { events: ending, mode: 'twist' }; }
      let d = angle - this.twist.angle; if (d > 180) d -= 360; if (d < -180) d += 360;
      this.twist.angle = angle; this.twist.carried += Math.abs(d) > 40 ? 0 : d;   // a jump is a tracking swap, not a turn
      if (Math.abs(this.twist.carried) >= TWIST_STEP_DEG) { const degrees = Math.round(this.twist.carried * 10) / 10; this.twist.carried = 0; return { events: [...ending, { type: 'rotate', degrees }], mode: 'twist' }; }
      return { events: ending, mode: 'twist' };
    }
    this.twist = null;

    // ── one pinched hand (the other may rest in view): drag, or hold for the loupe ──
    const acting = pinched.filter(Boolean).length === 1 ? hands[pinched.indexOf(true)]! : null;
    const onCopy = (p: P) => !o.copy || Math.hypot(p.x - o.copy.x, p.y - o.copy.y) <= o.copy.r;
    if (acting && (this.pinch || onCopy(acting))) {
      this.palms = [];
      const p = acting;
      if (!this.pinch) { this.pinch = { since: now, origin: p, last: p, lastAt: now, mode: 'pending', vx: 0 }; return none(); }
      const s = this.pinch, moved = dist([p.x, p.y], [s.origin.x, s.origin.y]), dt = Math.max(1, now - s.lastAt);
      const dx = p.x - s.last.x, dy = p.y - s.last.y;
      if (Math.hypot(dx, dy) > 0.2) { this.pinch = onCopy(p) ? { since: now, origin: p, last: p, lastAt: now, mode: 'pending', vx: 0 } : null; return none(); }   // a jump is another hand
      s.vx = dx / dt * 1000; s.last = p; s.lastAt = now;
      if (s.mode === 'pending') {
        if (now - s.since < PINCH_SETTLE_MS) return none();
        if (moved >= DRAG_START) { s.mode = 'drag'; return { events: [{ type: 'move', dx: p.x - s.origin.x, dy: p.y - s.origin.y }], mode: 'drag' }; }
        if (now - s.since >= PINCH_HOLD_MS && moved <= HOLD_STILL) { s.mode = 'loupe'; return { events: [{ type: 'loupe', on: true, x: p.x, y: p.y }], mode: 'loupe' }; }
        return none();
      }
      if (s.mode === 'drag') return Math.hypot(dx, dy) > 0.002 ? { events: [{ type: 'move', dx, dy }], mode: 'drag' } : none('drag');
      return Math.hypot(dx, dy) > 0.004 ? { events: [{ type: 'loupe', on: true, x: p.x, y: p.y }], mode: 'loupe' } : none('loupe');
    }
    // The pinch opened (or the hand left): a drag near a side edge, or released moving fast outward, docks the replica.
    const ending = this.endPinch(now, true);
    if (ending.length) return { events: ending, mode: null };

    // ── open palms, each on its own: push toward the camera (dismiss), or turn over (flip). A palm at rest does neither. ──
    const next: typeof this.palms = [];
    let mode: ReplicaMode = null;
    for (let i = 0; i < hands.length; i++) {
      if (!shape[i]!['open-palm']) continue;
      const p = hands[i]!, face = facing(p.hand);
      const s = this.palms.find(q => !next.includes(q) && dist([p.x, p.y], [q.last.x, q.last.y]) <= 0.12);
      if (!s) { next.push({ since: now, origin: p, last: p, facing: face, turnedAt: null }); continue; }
      s.last = p; next.push(s);
      const slide = dist([p.x, p.y], [s.origin.x, s.origin.y]), elapsed = now - s.since;
      // Flip: the knuckle line reverses and stays reversed, in place.
      if (face !== null && s.facing !== null && face !== s.facing && slide <= FLIP_DRIFT && elapsed <= FLIP_WITHIN_MS) {
        s.turnedAt ??= now;
        if (now - s.turnedAt >= FLIP_HOLD_MS) { this.fired(now); return { events: [{ type: 'flip' }], mode: null }; }
        mode = 'flip'; continue;
      }
      if (face === s.facing) s.turnedAt = null;
      // Push: the palm grows toward the camera without sliding sideways. A resting palm does not grow.
      if (elapsed <= PUSH_WITHIN_MS && elapsed >= 150 && p.size / s.origin.size >= PUSH_GROWTH && slide <= PUSH_SLIDE) { this.fired(now); return { events: [{ type: 'dismiss' }], mode: null }; }
      if (elapsed > Math.max(PUSH_WITHIN_MS, FLIP_WITHIN_MS) || slide > Math.max(PUSH_SLIDE, FLIP_DRIFT)) { next[next.length - 1] = { since: now, origin: p, last: p, facing: face, turnedAt: null }; continue; }   // start again from here
      if (p.size / s.origin.size > 1.08) mode ??= 'push';
    }
    this.palms = next;
    return none(mode);
  }

  /** Close the pinch that was open. `released`: the hand let go on purpose (not lost frames). */
  private endPinch(now: number, released: boolean): ReplicaEvent[] {
    const s = this.pinch; this.pinch = null;
    if (!s) return [];
    if (s.mode === 'loupe') return [{ type: 'loupe', on: false, x: s.last.x, y: s.last.y }];
    if (s.mode === 'drag' && released && now - s.lastAt <= 400) {
      const side = s.last.x <= EDGE || s.vx <= -FLICK_SPEED ? 'left' : s.last.x >= 1 - EDGE || s.vx >= FLICK_SPEED ? 'right' : null;
      if (side) { this.fired(now); return [{ type: 'dock', side }]; }
    }
    return [];
  }
}
