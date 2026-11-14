// ── senses/replicaGestures.ts (v6.8.7.3 D6) — handling a replica on the stage with the hands ──
// Local owner controls only, deterministic: no model, no stored imagery, and nothing fires on a hand at rest. The owner
// handles the copy the way he would handle a real object on the desk:
//
//   Close a hand over it (pinch or fist)   grab it; it then moves with the hand, one to one
//   Open the hand                          drop it where it is
//   Twist the wrist while holding it       turn it, continuously
//   Close both hands on it                 turn and resize it together; it also follows the midpoint of the hands
//   Release it at a side edge              put it on the shelf (dock)
//   A fast open-hand shove off the copy    let it go: away from you is the push, sideways is the swipe
//
// Why it is built this way (D6): the first version failed on the owner's desk (move, rotate, loupe, shelf, flip all 0).
// A pinch had to start on the copy, turning needed both hands pinched, ONE unclear frame ended a gesture, and the push
// guessed depth from how big the hand looked, which changes more with wrist tilt than with height. So now:
// - nothing compares a hand's size between frames; every shape test is a ratio inside one frame (handShape.ts);
// - a gesture survives up to GRACE_MS of a missing, unclear or stale hand, and picks up again from where the hand now is
//   without a jump;
// - a grab only lands when the hand CLOSES over the copy (it was seen not closed nearby just before), so a hand that
//   arrives already closed, e.g. carrying something, does not drag the copy about;
// - the other hand may rest in view; it only takes part when it, too, closes on the copy.
// Magnifier and flip are buttons for now (history: v6.8.7.3 D7 gestures; Owner Checkpoint B receipt, every one-hand
// gesture 0 with both hands on the desk).
//
// Positions are "as shown": x is mirrored (1 − x) when the preview is mirrored. Frames must be fresh and in order to be
// used; a frame that is not is treated as a lost frame (grace), never as a reset.
import { handShape, type HandKind, type HandShape } from './handShape';
import type { TrackedHand } from './deskLab';

export type ReplicaEvent =
  | { type: 'grab'; shape: 'pinch' | 'fist' }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'rotate'; degrees: number }
  | { type: 'scale'; factor: number }
  | { type: 'drop' }
  | { type: 'dock'; side: 'left' | 'right' }
  | { type: 'dismiss'; how: 'push' | 'swipe' };
/** 'turning' = both hands closed on it. */
export type ReplicaMode = 'free' | 'hover' | 'grabbed' | 'turning';
export interface HoldCount { held: number; missed: number }
export interface ReplicaReading {
  events: ReplicaEvent[];
  mode: ReplicaMode;
  /** Where to draw the small hand cursor (as shown, 0–1) and its shape; null with no hand. */
  cursor: { x: number; y: number; shape: 'open' | 'closed' | 'other' } | null;
  /** Pinch against fist, cumulative since reset(): frames a grab was held while the hand moved, and frames the closed
   *  shape was not read but the grab was carried through by the grace (counted once the hand is read closed again). */
  hold: { pinch: HoldCount; fist: HoldCount };
}
/** The frame facts this tracker needs (the Desk Lab's joints message). */
export interface HandsFrame { seq: number; hands: TrackedHand[]; receivedAt: number }
export interface ReplicaOptions {
  active: boolean; mirror: boolean; sensitivity: number;
  /** Where the copy is as shown (centre and reach radius, 0–1 of stage width/height); null = no copy. */
  copy?: { x: number; y: number; r: number } | null;
  /** Frame width / height, default 16/9. */
  aspect?: number;
  /** Unit vector, as shown, that means "away from you" on the picture (from calibration); default up the picture. */
  away?: { x: number; y: number };
}

export const GRACE_MS = 250, HOVER_MS = 150, GRAB_SETTLE_MS = 80, DROP_SETTLE_MS = 120, CLOSE_WINDOW_MS = 1500;
export const EDGE = 0.1, JITTER = 0.002, JUMP = 0.25, HELD_MOVE = 0.004, MATCH = 0.35, FRESH_MS = 450;
export const TWIST_STEP_DEG = 1.5, TWIST_JUMP_DEG = 40, SCALE_STEP = 0.01, SCALE_MIN_GAP = 0.06, SCALE_MIN = 0.8, SCALE_MAX = 1.25;
export const SHOVE_DISTANCE = 0.14, SHOVE_WITHIN_MS = 450, SHOVE_SPEED = 0.9, SHOVE_REST_SPEED = 0.4, SHOVE_CONE_DEG = 50, COOLDOWN_MS = 600;

type Pt = { x: number; y: number };
type Closed = 'pinch' | 'fist';
const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const wrap = (d: number) => (d > 180 ? d - 360 : d < -180 ? d + 360 : d);
const isClosed = (k: HandKind | undefined): k is Closed => k === 'pinch' || k === 'fist';

/** The line between two holding hands: its midpoint, its angle (true degrees on the frame) and its length. */
function pairOf(ra: HandShape, rb: HandShape, aspect: number) {
  const dx = (rb.grip.x - ra.grip.x) * aspect, dy = rb.grip.y - ra.grip.y;
  return { mid: { x: (ra.grip.x + rb.grip.x) / 2, y: (ra.grip.y + rb.grip.y) / 2 }, angle: Math.atan2(dy, dx) * 180 / Math.PI, span: Math.hypot(dx, dy) };
}
/** One hand followed across frames (matched by where its palm is). */
interface Track {
  id: number;
  /** This frame's reading, if the hand was confidently seen in it. */
  now: HandShape | null;
  palm: Pt; grip: Pt; kind: HandKind; seenAt: number;
  closedAt: number; closedSince: number | null;
  openAt: number; openSince: number | null;
  /** Last time it was seen not closed (open or pointing) near the copy: a grab must close there. */
  unclosedNearAt: number;
  hoverSince: number | null;
  /** Where an open hand last rested (for the shove), and its previous palm for speed. */
  rest: (Pt & { at: number }) | null; prev: (Pt & { at: number }) | null;
}
interface Holder { id: number; shape: Closed; base: { grip: Pt; angle: number; kind: Closed } | null; pending: number }
interface Grab {
  a: Holder;
  b: Holder | null;
  pair: { mid: Pt; angle: number; span: number } | null;
  turn: number; size: number;
}

export class ReplicaGestureTracker {
  private lastSeq = -1; private lastAt = -Infinity; private config = '';
  private cooldownUntil = 0; private needRelease = false; private nextId = 1;
  private tracks: Track[] = [];
  private grab: Grab | null = null;
  private hold = { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } };

  reset() { this.lastSeq = -1; this.lastAt = -Infinity; this.hold = { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } }; this.clear(); }
  private clear() { this.tracks = []; this.grab = null; this.cooldownUntil = 0; this.needRelease = false; }
  private reading(events: ReplicaEvent[], mode: ReplicaMode, cursor: ReplicaReading['cursor']): ReplicaReading {
    return { events, mode, cursor, hold: { pinch: { ...this.hold.pinch }, fist: { ...this.hold.fist } } };
  }

  update(f: HandsFrame, o: ReplicaOptions, now = Date.now()): ReplicaReading {
    const aspect = o.aspect && Number.isFinite(o.aspect) && o.aspect > 0 ? o.aspect : 16 / 9;
    const config = `${o.mirror}:${o.sensitivity}:${aspect}`;
    if (config !== this.config) { this.clear(); this.config = config; }
    const fresh = Number.isFinite(f.receivedAt) && f.receivedAt <= now + 50 && now - f.receivedAt <= FRESH_MS && Number.isSafeInteger(f.seq) && f.seq > this.lastSeq && now > this.lastAt;
    // Read the hands (only from a usable frame; more than two hands is not readable).
    const shown = (p: Pt): Pt => ({ x: o.mirror ? 1 - p.x : p.x, y: p.y });
    let reads: HandShape[] = [];
    if (fresh) {
      this.lastSeq = f.seq; this.lastAt = now;
      if (f.hands.length <= 2) reads = f.hands.map(h => handShape(h, o.sensitivity, aspect)).filter((s): s is HandShape => !!s)
        .map(s => ({ ...s, grip: shown(s.grip), palm: shown(s.palm), tip: s.tip && shown(s.tip), angle: o.mirror ? 180 - s.angle : s.angle }));
    }
    if (!o.active) {
      this.clear();
      const h = reads[0];
      return this.reading([], 'free', h ? { ...h.grip, shape: h.closed ? 'closed' : h.open ? 'open' : 'other' } : null);
    }
    const copy = o.copy && [o.copy.x, o.copy.y, o.copy.r].every(Number.isFinite) && o.copy.r > 0 ? o.copy : null;
    const away = o.away && Math.hypot(o.away.x, o.away.y) > 1e-6 ? o.away : { x: 0, y: -1 };
    const events: ReplicaEvent[] = [];

    // 1. The grace, judged on what was known BEFORE this frame: a holding hand not read closed for too long lets go.
    if (this.grab) {
      const g = this.grab, lost = (h: Holder) => { const t = this.track(h.id); return !t || now - t.closedAt > GRACE_MS; };
      if (g.b && lost(g.b)) this.single(g, g.a);
      if (lost(g.a)) { if (g.b) this.single(g, g.b); else events.push(...this.release(now)); }
    }

    // 2. Match this frame's hands to the hands already followed, nearest palm first.
    for (const t of this.tracks) t.now = null;
    const pairs: Array<[number, number, number]> = [];
    reads.forEach((r, i) => this.tracks.forEach((t, k) => { const d = gap(r.palm, t.palm); if (d <= MATCH) pairs.push([d, i, k]); }));
    pairs.sort((p, q) => p[0] - q[0]);
    const usedR = new Set<number>(), usedT = new Set<number>();
    for (const [, i, k] of pairs) if (!usedR.has(i) && !usedT.has(k)) { usedR.add(i); usedT.add(k); this.tracks[k]!.now = reads[i]!; }
    reads.forEach((r, i) => { if (!usedR.has(i)) this.tracks.push({ id: this.nextId++, now: r, palm: r.palm, grip: r.grip, kind: r.kind, seenAt: now, closedAt: -Infinity, closedSince: null, openAt: -Infinity, openSince: null, unclosedNearAt: -Infinity, hoverSince: null, rest: null, prev: null }); });
    const near = (r: HandShape, reach: number) => !!copy && Math.min(gap(r.palm, copy), r.tip ? gap(r.tip, copy) : Infinity) <= reach;
    for (const t of this.tracks) {
      const r = t.now;
      if (r) {
        t.palm = r.palm; t.grip = r.grip; t.kind = r.kind; t.seenAt = now;
        if (r.closed) { t.closedAt = now; t.closedSince ??= now; t.openSince = null; }
        else if (r.kind === 'open' || r.kind === 'point') { t.openAt = now; t.openSince ??= now; t.closedSince = null; if (near(r, 2 * (copy?.r ?? 0))) t.unclosedNearAt = now; }
        if (r.kind === 'open' && copy && gap(r.palm, copy) <= copy.r) t.hoverSince ??= now;
        else if (r.kind !== 'other') t.hoverSince = null;
        // The shove's starting point: where an open hand last moved slowly. Any other definite shape forgets it.
        if (r.kind === 'open') {
          const speed = t.prev ? gap(r.palm, t.prev) / Math.max(1, now - t.prev.at) * 1000 : 0;
          if (!this.needRelease && (!t.prev || speed < SHOVE_REST_SPEED)) t.rest = { ...r.palm, at: now };
          t.prev = { ...r.palm, at: now };
        } else if (r.kind !== 'other') { t.rest = null; t.prev = null; }
      }
      if (now - t.closedAt > GRACE_MS) t.closedSince = null;
      if (now - t.openAt > GRACE_MS) { t.hoverSince = null; t.rest = null; t.prev = null; }
    }

    // 3. After a dock, dismiss or drop, the hands must leave the copy (or the copy go) once before a shove.
    if (this.needRelease && fresh && now >= this.cooldownUntil && !reads.some(r => (r.open || r.closed) && !!copy && gap(r.open ? r.palm : r.grip, copy) <= copy.r)) this.needRelease = false;

    if (!copy) this.grab = null;   // the copy left the stage: nothing to hold
    if (this.grab) events.push(...this.holding(now, copy!, aspect));
    else if (copy && now >= this.cooldownUntil) {
      // 4. Grab: a hand that has just closed over the copy (it was seen not closed near it moments ago).
      const ready = this.tracks.filter(t => isClosed(t.now?.kind) && t.closedSince !== null && now - t.closedSince >= GRAB_SETTLE_MS && gap(t.grip, copy) <= copy.r && now - t.unclosedNearAt <= CLOSE_WINDOW_MS)
        .sort((p, q) => gap(p.grip, copy) - gap(q.grip, copy));
      const t = ready[0];
      if (t) {
        const shape = t.now!.kind as Closed;
        this.grab = { a: { id: t.id, shape, base: { grip: t.grip, angle: t.now!.angle, kind: shape }, pending: 0 }, b: null, pair: null, turn: 0, size: 1 };
        for (const u of this.tracks) u.hoverSince = null, u.rest = null;
        events.push({ type: 'grab', shape });
        this.join(now, copy);
        const b = this.grab.b && this.track(this.grab.b.id)?.now;
        if (b) this.grab.pair = pairOf(t.now!, b, aspect);   // both closed together: turn from here
      } else if (!this.needRelease) {
        // 5. Shove: an open hand that rested on the copy, then left it fast while staying open.
        for (const u of this.tracks) {
          const r = u.now, s = u.rest;
          if (r?.kind !== 'open' || !s || gap(s, copy) > copy.r || now - s.at > SHOVE_WITHIN_MS || now <= s.at) continue;
          const dx = r.palm.x - s.x, dy = r.palm.y - s.y, d = Math.hypot(dx, dy);
          if (d < SHOVE_DISTANCE || d / (now - s.at) * 1000 < SHOVE_SPEED) continue;
          const along = (dx * away.x + dy * away.y) / (d * Math.hypot(away.x, away.y)), deg = Math.acos(Math.max(-1, Math.min(1, along))) * 180 / Math.PI;
          const how = deg <= SHOVE_CONE_DEG ? 'push' : Math.abs(deg - 90) <= SHOVE_CONE_DEG ? 'swipe' : null;
          u.rest = null;
          if (!how) continue;   // toward the owner: nothing
          events.push({ type: 'dismiss', how }); this.fired(now);
          break;
        }
      }
    }

    // Forget hands unseen for longer than the grace (a holding hand was already let go in step 1).
    this.tracks = this.tracks.filter(t => now - t.seenAt <= GRACE_MS || (this.grab && (this.grab.a.id === t.id || this.grab.b?.id === t.id)));
    const mode: ReplicaMode = this.grab ? (this.grab.b ? 'turning' : 'grabbed') : this.tracks.some(t => t.hoverSince !== null && now - t.hoverSince >= HOVER_MS) ? 'hover' : 'free';
    const lead = (this.grab && this.track(this.grab.a.id)?.now) || (copy ? [...reads].sort((p, q) => gap(p.grip, copy) - gap(q.grip, copy))[0] : reads[0]);
    return this.reading(events, mode, lead ? { ...lead.grip, shape: lead.closed ? 'closed' : lead.open ? 'open' : 'other' } : null);
  }

  private track(id: number) { return this.tracks.find(t => t.id === id); }
  private fired(now: number) { this.cooldownUntil = now + COOLDOWN_MS; this.needRelease = true; for (const t of this.tracks) t.rest = null, t.hoverSince = null; }
  /** Back to one holding hand (the other let go): it carries on from where it is, without a jump. */
  private single(g: Grab, h: Holder) { g.a = { ...h, base: null }; g.b = null; g.pair = null; }
  /** The holding hand let go: dock at a side edge, else drop where it is. */
  private release(now: number): ReplicaEvent[] {
    const g = this.grab!; this.grab = null;
    const t = this.track(g.a.id), x = t?.grip.x ?? 0.5;
    const side = x <= EDGE ? 'left' : x >= 1 - EDGE ? 'right' : null;
    if (side) { this.fired(now); return [{ type: 'dock', side }]; }
    this.needRelease = true;   // the hand that just let go is open on the copy: don't read pulling it away as a shove
    for (const u of this.tracks) u.rest = null;
    return [{ type: 'drop' }];
  }
  /** A second hand that closes on (or near) the copy while it is held: both hands turn and resize it. */
  private join(now: number, copy: Pt & { r: number }) {
    const g = this.grab!;
    if (g.b) return;
    const t = this.tracks.find(u => u.id !== g.a.id && isClosed(u.now?.kind) && u.closedSince !== null && now - u.closedSince >= GRAB_SETTLE_MS && gap(u.grip, copy) <= 2 * copy.r && now - u.unclosedNearAt <= CLOSE_WINDOW_MS);
    if (t) { g.b = { id: t.id, shape: t.now!.kind as Closed, base: null, pending: 0 }; g.pair = null; }
  }

  /** One frame of a held copy. */
  private holding(now: number, copy: Pt & { r: number }, aspect: number): ReplicaEvent[] {
    const g = this.grab!, events: ReplicaEvent[] = [];
    // A hand read open (or pointing) for DROP_SETTLE_MS has let go on purpose.
    const opened = (h: Holder) => { const t = this.track(h.id); return !!t && !isClosed(t.now?.kind) && t.openSince !== null && now - t.openSince >= DROP_SETTLE_MS; };
    if (g.b && opened(g.b)) this.single(g, g.a);
    if (opened(g.a)) { if (g.b) this.single(g, g.b); else return this.release(now); }
    // Hold counts for the hand that grabbed: held while moving; missed (carried by the grace) once it is back.
    const a = this.track(g.a.id)!, r = a.now, count = this.hold[g.a.shape];
    if (isClosed(r?.kind)) {
      if (g.a.base && gap(r!.grip, g.a.base.grip) > HELD_MOVE) count.held++;
      count.missed += g.a.pending; g.a.pending = 0;
    } else g.a.pending++;
    this.join(now, copy);

    if (g.b) {
      // Both hands: the line between the grips turns and stretches; the copy follows their midpoint.
      const b = this.track(g.b.id)!, ra = a.now, rb = b.now;
      g.a.base = null; g.b.base = null;
      if (!ra || !rb || !isClosed(ra.kind) || !isClosed(rb.kind)) { g.pair = null; return events; }
      const p = g.pair; g.pair = pairOf(ra, rb, aspect);
      const { mid, angle, span } = g.pair;
      if (!p) return events;
      const mx = mid.x - p.mid.x, my = mid.y - p.mid.y;
      if (Math.hypot(mx, my) > JUMP) return events;
      if (Math.hypot(mx, my) >= JITTER) events.push({ type: 'move', dx: mx, dy: my }); else g.pair.mid = p.mid;
      // Which hand is "first" can swap between frames; a turn of about 180° is that, not a turn.
      const d = wrap(angle - p.angle);
      if (Math.abs(d) <= TWIST_JUMP_DEG) g.turn += d;
      const factor = span / p.span;
      if (span >= SCALE_MIN_GAP && p.span >= SCALE_MIN_GAP && factor >= SCALE_MIN && factor <= SCALE_MAX) g.size *= factor;
      events.push(...this.flush(g));
      return events;
    }
    // One hand: the grip moves the copy one to one; the wrist's twist turns it.
    if (!r || !isClosed(r.kind)) { g.a.base = null; return events; }
    const base = g.a.base;
    if (!base || base.kind !== r.kind) { g.a.base = { grip: r.grip, angle: r.angle, kind: r.kind as Closed }; return events; }   // back after a gap, or the grip point changed: re-base
    const dx = r.grip.x - base.grip.x, dy = r.grip.y - base.grip.y, moved = Math.hypot(dx, dy);
    if (moved > JUMP) { g.a.base = { grip: r.grip, angle: r.angle, kind: base.kind }; return events; }   // a tracking swap
    if (moved >= JITTER) { events.push({ type: 'move', dx, dy }); base.grip = r.grip; }
    const d = wrap(r.angle - base.angle); base.angle = r.angle;
    if (Math.abs(d) <= TWIST_JUMP_DEG) g.turn += d;
    events.push(...this.flush(g));
    return events;
  }
  /** Emit the turn and resize carried so far once they are big enough to show. */
  private flush(g: Grab): ReplicaEvent[] {
    const out: ReplicaEvent[] = [];
    if (Math.abs(g.turn) >= TWIST_STEP_DEG) { out.push({ type: 'rotate', degrees: Math.round(g.turn * 10) / 10 }); g.turn -= Math.round(g.turn * 10) / 10; }
    if (Math.abs(g.size - 1) >= SCALE_STEP) { out.push({ type: 'scale', factor: g.size }); g.size = 1; }
    return out;
  }
}
