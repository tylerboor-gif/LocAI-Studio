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
//   Roll the holding wrist over            flip it to its next side (one hand only; palm-down ↔ palm-up)
//   Close a hand over a shelf item         bring it back to the stage, held (an open hand there highlights it)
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
// The magnifier is a button (history: v6.8.7.3 D7 gestures; Owner Checkpoint B receipt, every one-hand gesture 0 with
// both hands on the desk). The flip is also a gesture since the owner's Mac test ("I expected it to flip over"): the roll
// is read from which face of the hand the camera sees (handShape.roll: the sign of a cross product of two knuckle
// vectors, a ratio inside one frame), and only a CHANGE of that sign for the same followed hand counts, held ROLL_SETTLE_MS
// on each side, above ROLL_FLOOR (an edge-on hand, where the sign is noise, never flips). While the hand is rolling the
// twist reading swings, so it turns nothing until the new face has settled.
//
// Positions are "as shown": x is mirrored (1 − x) when the preview is mirrored. Frames must be fresh and in order to be
// used; a frame that is not is treated as a lost frame (grace), never as a reset.
import { handShape, type HandKind, type HandShape } from './handShape';
import type { TrackedHand } from './deskLab';
import { overShelf, shelfItemAt } from './replicaShelf';

export type ReplicaEvent =
  | { type: 'grab'; shape: 'pinch' | 'fist' }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'rotate'; degrees: number }
  | { type: 'scale'; factor: number }
  | { type: 'drop' }
  | { type: 'dock'; side: 'left' | 'right' }
  | { type: 'dismiss'; how: 'push' | 'swipe' }
  /** the holding wrist rolled over: show the copy's next side */
  | { type: 'flip' }
  /** a hand closed over shelf slot `index`: that copy comes back to the stage at (x, y), already held */
  | { type: 'unshelve'; index: number; shape: 'pinch' | 'fist'; x: number; y: number };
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
  /** The shelf slot an open hand has rested over for HOVER_MS (it highlights: a grab there will land), or null. */
  shelfHover: number | null;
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
  /** How many copies are on the shelf (replicaShelf.ts places them); 0 or absent = an empty shelf. */
  shelf?: number;
}

export const GRACE_MS = 250, HOVER_MS = 150, GRAB_SETTLE_MS = 80, DROP_SETTLE_MS = 120, CLOSE_WINDOW_MS = 1500;
export const EDGE = 0.1, JITTER = 0.002, JUMP = 0.25, HELD_MOVE = 0.004, MATCH = 0.35, FRESH_MS = 450;
export const TWIST_STEP_DEG = 1.5, TWIST_JUMP_DEG = 40, SCALE_STEP = 0.01, SCALE_MIN_GAP = 0.06, SCALE_MIN = 0.8, SCALE_MAX = 1.25;
export const SHOVE_DISTANCE = 0.14, SHOVE_WITHIN_MS = 450, SHOVE_SPEED = 0.9, SHOVE_REST_SPEED = 0.4, SHOVE_CONE_DEG = 50, COOLDOWN_MS = 600;
/** The roll (flip): |handShape.roll| under ROLL_FLOOR is edge-on (no sign); a face counts once seen ROLL_SETTLE_MS; at
 *  most one flip per FLIP_GAP_MS. A hand square to the camera reads about 0.6–0.8. SHELF_REACH widens a shelf slot. */
export const ROLL_FLOOR = 0.15, ROLL_SETTLE_MS = 150, FLIP_GAP_MS = 600, SHELF_REACH = 0.03;
/** While |roll| has fallen under ROLL_TILT of its recent level on the settled face (perhaps the start of a roll; an
 *  in-plane twist never changes |roll|) the twist is held back: dropped if the hand then goes edge-on, applied if it
 *  comes back. That level fades by e per ROLL_FADE_MS, so a hand that simply rests tilted is soon its new level. */
export const ROLL_TILT = 0.85, ROLL_FADE_MS = 2000;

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
  /** The roll: the settled face (sign of handShape.roll, 0 = not yet known), the face now seen and since when, whether
   *  the hand was last read edge-on, and how many times the settled face has changed. */
  face: number; faceNow: number; faceSince: number; edgeOn: boolean; rolls: number;
  /** |roll| recently seen on the settled face (fading), when, and whether this reading fell well under it. */
  faceLevel: number; faceLevelAt: number; tilted: boolean;
  /** Last time it was seen not closed over the shelf (a shelf grab must close there); the slot an open hand rests over. */
  unclosedShelfAt: number; shelfSlot: number | null; shelfSince: number | null;
}
interface Holder { id: number; shape: Closed; base: { grip: Pt; angle: number; kind: Closed } | null; pending: number; /** the track's `rolls` already acted on */ rolls: number }
interface Grab {
  a: Holder;
  b: Holder | null;
  pair: { mid: Pt; angle: number; span: number } | null;
  turn: number; size: number;
  flipAt: number;
  /** twist held back while the hand is tilted toward edge-on */
  heldTurn: number;
}

export class ReplicaGestureTracker {
  private lastSeq = -1; private lastAt = -Infinity; private config = ''; private at = -Infinity;
  private cooldownUntil = 0; private needRelease = false; private nextId = 1;
  private tracks: Track[] = [];
  private grab: Grab | null = null;
  private hold = { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } };

  reset() { this.lastSeq = -1; this.lastAt = -Infinity; this.hold = { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } }; this.clear(); }
  private clear() { this.tracks = []; this.grab = null; this.cooldownUntil = 0; this.needRelease = false; }
  private reading(events: ReplicaEvent[], mode: ReplicaMode, cursor: ReplicaReading['cursor']): ReplicaReading {
    const t = this.grab ? null : this.tracks.find(u => u.shelfSince !== null && this.at - u.shelfSince >= HOVER_MS);
    return { events, mode, cursor, hold: { pinch: { ...this.hold.pinch }, fist: { ...this.hold.fist } }, shelfHover: t ? t.shelfSlot : null };
  }

  update(f: HandsFrame, o: ReplicaOptions, now = Date.now()): ReplicaReading {
    this.at = now;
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
    reads.forEach((r, i) => { if (!usedR.has(i)) this.tracks.push({ id: this.nextId++, now: r, palm: r.palm, grip: r.grip, kind: r.kind, seenAt: now, closedAt: -Infinity, closedSince: null, openAt: -Infinity, openSince: null, unclosedNearAt: -Infinity, hoverSince: null, rest: null, prev: null,
      face: 0, faceNow: 0, faceSince: -Infinity, edgeOn: false, rolls: 0, faceLevel: 0, faceLevelAt: -Infinity, tilted: false, unclosedShelfAt: -Infinity, shelfSlot: null, shelfSince: null }); });
    const shelfN = Math.max(0, Math.floor(o.shelf ?? 0));
    const near = (r: HandShape, reach: number) => !!copy && Math.min(gap(r.palm, copy), r.tip ? gap(r.tip, copy) : Infinity) <= reach;
    for (const t of this.tracks) {
      const r = t.now;
      if (r) {
        t.palm = r.palm; t.grip = r.grip; t.kind = r.kind; t.seenAt = now;
        if (r.closed) { t.closedAt = now; t.closedSince ??= now; t.openSince = null; }
        else if (r.kind === 'open' || r.kind === 'point') { t.openAt = now; t.openSince ??= now; t.closedSince = null; if (near(r, 2 * (copy?.r ?? 0))) t.unclosedNearAt = now; }
        if (r.kind === 'open' && copy && gap(r.palm, copy) <= copy.r) t.hoverSince ??= now;
        else if (r.kind !== 'other') t.hoverSince = null;
        this.roll(t, r, now);
        // The shelf: a hand seen not closed over it may close there to take one back; an open hand resting on a slot.
        if ((r.kind === 'open' || r.kind === 'point') && shelfN && (overShelf(r.palm.x, r.palm.y, SHELF_REACH) || (r.tip && overShelf(r.tip.x, r.tip.y, SHELF_REACH)))) t.unclosedShelfAt = now;
        const slot = r.kind === 'open' && shelfN ? shelfItemAt(r.palm.x, r.palm.y, shelfN, SHELF_REACH) : null;
        if (slot !== null) { if (t.shelfSlot !== slot) { t.shelfSlot = slot; t.shelfSince = now; } }
        else if (r.kind !== 'other') { t.shelfSlot = null; t.shelfSince = null; }
        // The shove's starting point: where an open hand last moved slowly. Any other definite shape forgets it.
        if (r.kind === 'open') {
          const speed = t.prev ? gap(r.palm, t.prev) / Math.max(1, now - t.prev.at) * 1000 : 0;
          if (!this.needRelease && (!t.prev || speed < SHOVE_REST_SPEED)) t.rest = { ...r.palm, at: now };
          t.prev = { ...r.palm, at: now };
        } else if (r.kind !== 'other') { t.rest = null; t.prev = null; }
      }
      if (now - t.closedAt > GRACE_MS) t.closedSince = null;
      if (now - t.openAt > GRACE_MS) { t.hoverSince = null; t.rest = null; t.prev = null; t.shelfSlot = null; t.shelfSince = null; }
      if (t.shelfSlot !== null && t.shelfSlot >= shelfN) { t.shelfSlot = null; t.shelfSince = null; }
    }

    // 3. After a dock, dismiss or drop, the hands must leave the copy (or the copy go) once before a shove.
    if (this.needRelease && fresh && now >= this.cooldownUntil && !reads.some(r => (r.open || r.closed) && !!copy && gap(r.open ? r.palm : r.grip, copy) <= copy.r)) this.needRelease = false;

    if (!copy) this.grab = null;   // the copy left the stage: nothing to hold
    const shelfTaken = !this.grab && now >= this.cooldownUntil && shelfN > 0 ? this.unshelve(now, shelfN) : null;
    if (shelfTaken) events.push(shelfTaken);
    else if (this.grab) events.push(...this.holding(now, copy!, aspect));
    else if (copy && now >= this.cooldownUntil) {
      // 4. Grab: a hand that has just closed over the copy (it was seen not closed near it moments ago).
      const ready = this.tracks.filter(t => isClosed(t.now?.kind) && t.closedSince !== null && now - t.closedSince >= GRAB_SETTLE_MS && gap(t.grip, copy) <= copy.r && now - t.unclosedNearAt <= CLOSE_WINDOW_MS)
        .sort((p, q) => gap(p.grip, copy) - gap(q.grip, copy));
      const t = ready[0];
      if (t) {
        const shape = t.now!.kind as Closed;
        this.grab = { a: { id: t.id, shape, base: { grip: t.grip, angle: t.now!.angle, kind: shape }, pending: 0, rolls: t.rolls }, b: null, pair: null, turn: 0, size: 1, flipAt: -Infinity, heldTurn: 0 };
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
  /** One reading of the hand's face (handShape.roll): edge-on, a face first seen, or a face held long enough to settle.
   *  A settled face that changes is a roll (`rolls` counts them). Only the change is used, never which face it is. */
  private roll(t: Track, r: HandShape, now: number) {
    if (r.roll === null || !Number.isFinite(r.roll)) return;   // a knuckle not seen: no news
    if (Math.abs(r.roll) < ROLL_FLOOR) { t.edgeOn = true; t.faceNow = 0; t.tilted = true; return; }
    const s = Math.sign(r.roll), v = Math.abs(r.roll);
    if (t.edgeOn || t.faceNow !== s) { t.faceNow = s; t.faceSince = now; }
    t.edgeOn = false;
    if (now - t.faceSince >= ROLL_SETTLE_MS && t.face !== s) { if (t.face !== 0) t.rolls++; t.face = s; t.faceLevel = 0; }
    if (t.face === s) {
      const level = t.faceLevel * Math.exp(-Math.max(0, now - t.faceLevelAt) / ROLL_FADE_MS);
      t.tilted = v < ROLL_TILT * level; t.faceLevel = Math.max(v, level); t.faceLevelAt = now;
    } else t.tilted = true;
  }
  /** Is the hand rolling (edge-on, or a face not yet settled)? Its twist reading is not trusted then. */
  private rolling(t: Track, now: number) { return t.edgeOn || (t.face !== 0 && t.faceNow !== t.face) || now - t.faceSince < ROLL_SETTLE_MS; }
  /** A hand that has just closed over a shelf slot (seen not closed over the shelf moments ago): that copy comes back,
   *  held by this hand. */
  private unshelve(now: number, shelfN: number): ReplicaEvent | null {
    for (const t of this.tracks) {
      if (!isClosed(t.now?.kind) || t.closedSince === null || now - t.closedSince < GRAB_SETTLE_MS || now - t.unclosedShelfAt > CLOSE_WINDOW_MS) continue;
      const index = shelfItemAt(t.grip.x, t.grip.y, shelfN, SHELF_REACH);
      if (index === null) continue;
      const shape = t.now!.kind as Closed;
      this.grab = { a: { id: t.id, shape, base: { grip: t.grip, angle: t.now!.angle, kind: shape }, pending: 0, rolls: t.rolls }, b: null, pair: null, turn: 0, size: 1, flipAt: -Infinity, heldTurn: 0 };
      for (const u of this.tracks) { u.hoverSince = null; u.rest = null; u.shelfSlot = null; u.shelfSince = null; }
      this.needRelease = false;
      return { type: 'unshelve', index, shape, x: t.grip.x, y: t.grip.y };
    }
    return null;
  }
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
    if (t) { g.b = { id: t.id, shape: t.now!.kind as Closed, base: null, pending: 0, rolls: t.rolls }; g.pair = null; }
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
      g.a.rolls = a.rolls; g.b.rolls = b.rolls;   // no flip while both hands hold it: a roll now is part of the turn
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
    // One hand: the wrist rolled over flips it (at most once per FLIP_GAP_MS; a roll the grace carried still counts).
    if (a.rolls !== g.a.rolls) { g.a.rolls = a.rolls; if (now - g.flipAt >= FLIP_GAP_MS) { g.flipAt = now; events.push({ type: 'flip' }); } }
    // The grip moves the copy one to one; the wrist's twist turns it (not while the hand is rolling over).
    if (!r || !isClosed(r.kind)) { g.a.base = null; return events; }
    const base = g.a.base;
    if (!base || base.kind !== r.kind) { g.a.base = { grip: r.grip, angle: r.angle, kind: r.kind as Closed }; return events; }   // back after a gap, or the grip point changed: re-base
    const dx = r.grip.x - base.grip.x, dy = r.grip.y - base.grip.y, moved = Math.hypot(dx, dy);
    if (moved > JUMP) { g.a.base = { grip: r.grip, angle: r.angle, kind: base.kind }; return events; }   // a tracking swap
    if (moved >= JITTER) { events.push({ type: 'move', dx, dy }); base.grip = r.grip; }
    const d = wrap(r.angle - base.angle); base.angle = r.angle;
    const step = Math.abs(d) <= TWIST_JUMP_DEG ? d : 0;
    if (this.rolling(a, now)) { g.turn = 0; g.heldTurn = 0; }
    else if (a.tilted) g.heldTurn += step;
    else { g.turn += g.heldTurn + step; g.heldTurn = 0; }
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
