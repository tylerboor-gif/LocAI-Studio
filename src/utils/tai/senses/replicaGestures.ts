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
// v6.8.8 D2 (Checkpoint D1R on 0b8d67c7), three causes named in code:
// - A held copy was let go when the holding hand had not been read CLOSED for GRACE_MS: a frame read 'other' or 'point',
//   or a hand not tracked, counted the same as an open hand (Ty's hold rates: pinch read on 0.773 of held frames, fist
//   0.838). Now only an open hand lets go: read 'open' for DROP_SETTLE_MS (as before); 'other', 'point' or not tracked
//   never lets go by itself; a holding hand not seen at all for HOLD_LOST_MS (a first value, 1,200 ms) lets go. While
//   the holding hand is read but not closed, the copy follows its palm; after a frame it was not seen it carries on from
//   where the hand is, without a jump.
// - "Away from you" came from the order the desk's corners were clicked (deskGeometry.away). Now it comes from the hands
//   themselves: the wrist-to-middle-knuckle direction of every hand seen while the Desk Lab runs points away from Ty.
//   Smoothed as the unit vector of an exponentially weighted mean (time constant AWAY_TAU_MS, 2 s), started from the
//   first hands seen; the corners' value (or "up the picture") only until then. Every open-hand move that started on
//   the copy is reported (ShoveTry: distance, speed, angle from "away", whether it stayed read 'open', the test it
//   failed); SHOVE_DISTANCE, SHOVE_WITHIN_MS and SHOVE_SPEED are unchanged. The shove survives up to GRACE_MS of
//   frames not read 'open', the way a grab does.
// - After a capture from the hand ends, the hand that held the real object is still in view and closed: `holdOff()`
//   (replicaStage calls it) stops every hand in view from grabbing, moving or shoving until it is read open once, and
//   any hand that comes in until no hand at all has been seen for HOLD_OFF_GONE_MS (it left the picture).
//
// Positions are "as shown": x is mirrored (1 − x) when the preview is mirrored. Frames must be fresh and in order to be
// used; a frame that is not is treated as a lost frame (grace), never as a reset.
import { handShape, type HandKind, type HandShape } from './handShape';
import type { TrackedHand } from './deskLab';
import { overShelf, shelfItemAt } from './replicaShelf';

export type ReplicaEvent =
  | { type: 'grab'; shape: 'pinch' | 'fist' }
  | { type: 'move'; dx: number; dy: number }
  | { type: 'rotate'; degrees: number; /** v6.8.8.1 D2: the turn of both hands (a 3D copy's roll); absent: one hand's wrist twist (its yaw) */ twoHands?: boolean }
  | { type: 'scale'; factor: number }
  /** `by` (v6.8.8 D2): the hand was read open / the hand was not seen for HOLD_LOST_MS; `closed`: its last definite reading was closed */
  | { type: 'drop'; by?: 'open' | 'lost'; closed?: boolean }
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
  /** v6.8.8 D2: the open-hand moves that started on the copy and ended in this frame (fired or not). */
  shoves: ShoveTry[];
}
/** v6.8.8 D2: one open-hand move that started where the hand rested on the copy and went at least SHOVE_MOVE_MIN. The
 *  numbers are taken where it went farthest within SHOVE_WITHIN_MS: `distance` (0–1 of the picture), `speed` (picture
 *  per second, from rest), `angle` (degrees from "away from you", 0–180). `stayedOpen`: every frame read 'open';
 *  `notOpen`: frames that were not. `failed`: the first test it failed in the shove's order ('none' when it fired):
 *  too short, too slow, toward you (outside both cones), or the hand was not read open for GRACE_MS. `awayFromHands`:
 *  "away" came from the hands seen (else the corners' start value); `awayVsCornersDeg`: the angle between the two, -1
 *  when either is not known. */
export interface ShoveTry { fired: 'push' | 'swipe' | null; distance: number; speed: number; angle: number; stayedOpen: boolean; notOpen: number;
  failed: 'none' | 'distance' | 'speed' | 'direction' | 'not-open'; awayFromHands: boolean; awayVsCornersDeg: number }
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
/** v6.8.8 D2 first values: a holding hand not seen at all this long lets go; an open-hand move off the copy is reported
 *  from this far (0–1 of the picture); "away from you" from the hands is smoothed with this time constant; after a
 *  capture, no hand seen for this long means the hand left the picture. */
export const HOLD_LOST_MS = 1200, SHOVE_MOVE_MIN = 0.05, AWAY_TAU_MS = 2000, HOLD_OFF_GONE_MS = 500;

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
  /** v6.8.8 D2: read 'open' since (not broken by 'other', a missed frame shorter than GRACE_MS, or nothing; broken by a
   *  closed or pointing reading): what lets a held copy go. Its last definite reading (not 'other'). */
  openRunSince: number | null; lastDefinite: HandKind | null;
  /** v6.8.8 D2: held off after a capture until read open once (no grab, move or shove). */
  blocked: boolean;
  /** v6.8.8 D2: the open-hand move in progress from `rest` (see ShoveTry), or null. */
  move: { restAt: number; d: number; speed: number; angle: number; open: number; notOpen: number } | null;
}
interface Holder { id: number; shape: Closed; base: { grip: Pt; angle: number; kind: Closed } | null; pending: number; /** the track's `rolls` already acted on */ rolls: number;
  /** v6.8.8 D2: where its palm was last read while it held (the copy follows the palm in frames not read closed) */ palm?: Pt | null }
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
  /** v6.8.8 D2: "away from you" learned from the hands (as shown, picture units), when it was last fed; null until hands are seen. */
  private awayHands: Pt | null = null; private awayAt = -Infinity;
  /** v6.8.8 D2: after a capture, new hands come in held off until no hand has been seen for HOLD_OFF_GONE_MS. */
  private holdOffNew = false; private noHandSince: number | null = null;
  private shoves: ShoveTry[] = [];
  private awayStart: Pt | null = null;

  reset() { this.lastSeq = -1; this.lastAt = -Infinity; this.hold = { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } }; this.clear(); this.awayHands = null; this.awayAt = -Infinity; this.holdOffNew = false; this.noHandSince = null; }
  private clear() { this.tracks = []; this.grab = null; this.cooldownUntil = 0; this.needRelease = false; }
  /** v6.8.8 D2: a capture from the hand has just ended (its copy may now be on the stage). Every hand in view, and any that
   *  comes in before the hands have left the picture, cannot grab, move or shove until it has been read open once. */
  holdOff() { this.holdOffNew = true; this.noHandSince = null; for (const t of this.tracks) { t.blocked = true; t.rest = null; t.move = null; } }
  /** v6.8.8 D2: "away from you" as used now (from the hands when they have been seen), as shown. */
  away(): { x: number; y: number; fromHands: boolean } { const a = this.awayHands ?? this.awayStart ?? { x: 0, y: -1 }; return { ...a, fromHands: !!this.awayHands }; }
  private reading(events: ReplicaEvent[], mode: ReplicaMode, cursor: ReplicaReading['cursor']): ReplicaReading {
    const t = this.grab ? null : this.tracks.find(u => u.shelfSince !== null && this.at - u.shelfSince >= HOVER_MS);
    const shoves = this.shoves; this.shoves = [];
    return { events, mode, cursor, hold: { pinch: { ...this.hold.pinch }, fist: { ...this.hold.fist } }, shelfHover: t ? t.shelfSlot : null, shoves };
  }
  /** v6.8.8 D2: feed "away from you" with this frame's hands (shown): the wrist → middle knuckle direction points away
   *  from the owner. An exponentially weighted mean of unit vectors (AWAY_TAU_MS), started from the first hands seen. */
  private learnAway(reads: HandShape[], aspect: number, now: number) {
    let x = 0, y = 0;
    for (const r of reads) { const a = r.angle * Math.PI / 180, ux = Math.cos(a) / aspect, uy = Math.sin(a), n = Math.hypot(ux, uy); if (n > 1e-9) { x += ux / n; y += uy / n; } }
    const n = Math.hypot(x, y);
    if (!(n > 1e-6)) return;
    const u = { x: x / n, y: y / n }, prev = this.awayHands;
    if (!prev) { this.awayHands = u; this.awayAt = now; return; }
    const k = 1 - Math.exp(-Math.max(0, now - this.awayAt) / AWAY_TAU_MS), mx = prev.x * (1 - k) + u.x * k, my = prev.y * (1 - k) + u.y * k, m = Math.hypot(mx, my);
    this.awayAt = now;
    if (m > 1e-6) this.awayHands = { x: mx / m, y: my / m };
  }
  /** v6.8.8 D2: an open-hand move off the copy ended (fired or not): reported once. */
  private endMove(t: Track, failed: ShoveTry['failed'], fired: ShoveTry['fired'] = null) {
    const m = t.move; t.move = null;
    if (!m) return;
    const a = this.away(), c = this.awayStart;
    const vs = a.fromHands && c ? Math.round(Math.acos(Math.max(-1, Math.min(1, a.x * c.x + a.y * c.y))) * 180 / Math.PI) : -1;
    this.shoves.push({ fired, distance: Math.round(m.d * 1000) / 1000, speed: Math.round(m.speed * 100) / 100, angle: Math.round(m.angle), stayedOpen: m.notOpen === 0, notOpen: m.notOpen, failed, awayFromHands: a.fromHands, awayVsCornersDeg: vs });
  }

  update(f: HandsFrame, o: ReplicaOptions, now = Date.now()): ReplicaReading {
    this.at = now;
    const aspect = o.aspect && Number.isFinite(o.aspect) && o.aspect > 0 ? o.aspect : 16 / 9;
    const config = `${o.mirror}:${o.sensitivity}:${aspect}`;
    if (config !== this.config) { this.clear(); this.config = config; this.awayHands = null; this.awayAt = -Infinity; }
    const fresh = Number.isFinite(f.receivedAt) && f.receivedAt <= now + 50 && now - f.receivedAt <= FRESH_MS && Number.isSafeInteger(f.seq) && f.seq > this.lastSeq && now > this.lastAt;
    // Read the hands (only from a usable frame; more than two hands is not readable).
    const shown = (p: Pt): Pt => ({ x: o.mirror ? 1 - p.x : p.x, y: p.y });
    let reads: HandShape[] = [];
    if (fresh) {
      this.lastSeq = f.seq; this.lastAt = now;
      if (f.hands.length <= 2) reads = f.hands.map(h => handShape(h, o.sensitivity, aspect)).filter((s): s is HandShape => !!s)
        .map(s => ({ ...s, grip: shown(s.grip), palm: shown(s.palm), tip: s.tip && shown(s.tip), angle: o.mirror ? 180 - s.angle : s.angle }));
    }
    // v6.8.8 D2: "away from you" is learned from every hand seen while the Desk Lab runs; the corners' value is the start.
    const corners = o.away && Math.hypot(o.away.x, o.away.y) > 1e-6 ? o.away : null;
    this.awayStart = corners ? { x: corners.x / Math.hypot(corners.x, corners.y), y: corners.y / Math.hypot(corners.x, corners.y) } : null;
    if (fresh && reads.length) this.learnAway(reads, aspect, now);
    // v6.8.8 D2: after a capture, hands that come in are held off until no hand at all has been seen for HOLD_OFF_GONE_MS
    if (fresh) {
      this.noHandSince = f.hands.length ? null : this.noHandSince ?? now;
      if (this.holdOffNew && this.noHandSince !== null && now - this.noHandSince >= HOLD_OFF_GONE_MS) this.holdOffNew = false;
    }
    if (!o.active) {
      this.clear();
      const h = reads[0];
      return this.reading([], 'free', h ? { ...h.grip, shape: h.closed ? 'closed' : h.open ? 'open' : 'other' } : null);
    }
    const copy = o.copy && [o.copy.x, o.copy.y, o.copy.r].every(Number.isFinite) && o.copy.r > 0 ? o.copy : null;
    const away = this.away();
    const events: ReplicaEvent[] = [];

    // 1. Judged on what was known BEFORE this frame: a holding hand not seen at all for HOLD_LOST_MS lets go (v6.8.8 D2:
    //    a frame read 'other' or 'point', or a hand not tracked for less than that, never lets go by itself).
    if (this.grab) {
      const g = this.grab, lost = (h: Holder) => { const t = this.track(h.id); return !t || now - t.seenAt > HOLD_LOST_MS; };
      if (g.b && lost(g.b)) this.single(g, g.a);
      if (lost(g.a)) { if (g.b) this.single(g, g.b); else events.push(...this.release(now, 'lost')); }
    }

    // 2. Match this frame's hands to the hands already followed, nearest palm first.
    for (const t of this.tracks) t.now = null;
    const pairs: Array<[number, number, number]> = [];
    reads.forEach((r, i) => this.tracks.forEach((t, k) => { const d = gap(r.palm, t.palm); if (d <= MATCH) pairs.push([d, i, k]); }));
    pairs.sort((p, q) => p[0] - q[0]);
    const usedR = new Set<number>(), usedT = new Set<number>();
    for (const [, i, k] of pairs) if (!usedR.has(i) && !usedT.has(k)) { usedR.add(i); usedT.add(k); this.tracks[k]!.now = reads[i]!; }
    reads.forEach((r, i) => { if (!usedR.has(i)) this.tracks.push({ id: this.nextId++, now: r, palm: r.palm, grip: r.grip, kind: r.kind, seenAt: now, closedAt: -Infinity, closedSince: null, openAt: -Infinity, openSince: null, unclosedNearAt: -Infinity, hoverSince: null, rest: null, prev: null,
      face: 0, faceNow: 0, faceSince: -Infinity, edgeOn: false, rolls: 0, faceLevel: 0, faceLevelAt: -Infinity, tilted: false, unclosedShelfAt: -Infinity, shelfSlot: null, shelfSince: null,
      openRunSince: null, lastDefinite: null, blocked: this.holdOffNew, move: null }); });
    const shelfN = Math.max(0, Math.floor(o.shelf ?? 0));
    const near = (r: HandShape, reach: number) => !!copy && Math.min(gap(r.palm, copy), r.tip ? gap(r.tip, copy) : Infinity) <= reach;
    for (const t of this.tracks) {
      const r = t.now;
      if (r) {
        t.palm = r.palm; t.grip = r.grip; t.kind = r.kind; t.seenAt = now;
        if (r.closed) { t.closedAt = now; t.closedSince ??= now; t.openSince = null; t.openRunSince = null; }
        else if (r.kind === 'open' || r.kind === 'point') { t.openAt = now; t.openSince ??= now; t.closedSince = null; if (near(r, 2 * (copy?.r ?? 0))) t.unclosedNearAt = now; }
        // v6.8.8 D2: what lets a held copy go is a run of 'open' readings; a pointing one breaks it. Read open once, a hand held off after a capture is free.
        if (r.kind === 'open') { t.openRunSince ??= now; t.blocked = false; } else if (r.kind === 'point') t.openRunSince = null;
        if (r.kind !== 'other') t.lastDefinite = r.kind;
        if (r.kind === 'open' && copy && gap(r.palm, copy) <= copy.r) t.hoverSince ??= now;
        else if (r.kind !== 'other') t.hoverSince = null;
        this.roll(t, r, now);
        // The shelf: a hand seen not closed over it may close there to take one back; an open hand resting on a slot.
        if ((r.kind === 'open' || r.kind === 'point') && shelfN && (overShelf(r.palm.x, r.palm.y, SHELF_REACH) || (r.tip && overShelf(r.tip.x, r.tip.y, SHELF_REACH)))) t.unclosedShelfAt = now;
        const slot = r.kind === 'open' && shelfN ? shelfItemAt(r.palm.x, r.palm.y, shelfN, SHELF_REACH) : null;
        if (slot !== null) { if (t.shelfSlot !== slot) { t.shelfSlot = slot; t.shelfSince = now; } }
        else if (r.kind !== 'other') { t.shelfSlot = null; t.shelfSince = null; }
        // The shove's starting point: where an open hand last moved slowly. v6.8.8 D2: a frame not read 'open' no longer
        // forgets it; it survives GRACE_MS without an open reading (below), the way a grab does. The palm's speed is
        // followed in every frame the hand is seen.
        const speed = t.prev ? gap(r.palm, t.prev) / Math.max(1, now - t.prev.at) * 1000 : 0;
        if (r.kind === 'open' && !this.needRelease && !t.blocked && (!t.prev || speed < SHOVE_REST_SPEED)) {
          if (t.move) this.endMove(t, this.missed(t.move));   // it came to rest again: that move is over
          t.rest = { ...r.palm, at: now };
        }
        t.prev = { ...r.palm, at: now };
      }
      if (now - t.closedAt > GRACE_MS) t.closedSince = null;
      if (now - t.openAt > GRACE_MS) {
        if (t.move) this.endMove(t, 'not-open');
        t.hoverSince = null; t.rest = null; t.prev = null; t.shelfSlot = null; t.shelfSince = null; t.openRunSince = null;
      }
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
      const ready = this.tracks.filter(t => !t.blocked && isClosed(t.now?.kind) && t.closedSince !== null && now - t.closedSince >= GRAB_SETTLE_MS && gap(t.grip, copy) <= copy.r && now - t.unclosedNearAt <= CLOSE_WINDOW_MS)
        .sort((p, q) => gap(p.grip, copy) - gap(q.grip, copy));
      const t = ready[0];
      if (t) {
        const shape = t.now!.kind as Closed;
        this.grab = { a: { id: t.id, shape, base: { grip: t.grip, angle: t.now!.angle, kind: shape }, pending: 0, rolls: t.rolls }, b: null, pair: null, turn: 0, size: 1, flipAt: -Infinity, heldTurn: 0 };
        for (const u of this.tracks) u.hoverSince = null, u.rest = null, u.move = null;
        events.push({ type: 'grab', shape });
        this.join(now, copy);
        const b = this.grab.b && this.track(this.grab.b.id)?.now;
        if (b) this.grab.pair = pairOf(t.now!, b, aspect);   // both closed together: turn from here
      } else if (!this.needRelease) {
        // 5. Shove: an open hand that rested on the copy, then left it fast. v6.8.8 D2: frames not read 'open' are
        //    carried up to GRACE_MS (a fast hand is often misread), and every such move is reported (ShoveTry).
        for (const u of this.tracks) {
          const r = u.now, s = u.rest;
          if (!r || u.blocked || !s || gap(s, copy) > copy.r || now - s.at > SHOVE_WITHIN_MS || now <= s.at) continue;
          const dx = r.palm.x - s.x, dy = r.palm.y - s.y, d = Math.hypot(dx, dy);
          if (d < SHOVE_MOVE_MIN && !u.move) continue;
          const speed = d / (now - s.at) * 1000;
          const along = d > 0 ? (dx * away.x + dy * away.y) / (d * Math.hypot(away.x, away.y)) : 1, deg = Math.acos(Math.max(-1, Math.min(1, along))) * 180 / Math.PI;
          const m = u.move ??= { restAt: s.at, d: 0, speed: 0, angle: 0, open: 0, notOpen: 0 };
          if (r.kind === 'open') m.open++; else m.notOpen++;
          if (d >= m.d) { m.d = d; m.speed = speed; m.angle = deg; }
          if (d < SHOVE_DISTANCE || speed < SHOVE_SPEED) continue;
          const how = deg <= SHOVE_CONE_DEG ? 'push' : Math.abs(deg - 90) <= SHOVE_CONE_DEG ? 'swipe' : null;
          if (!how) continue;   // toward the owner: nothing (the move is reported when its time is up)
          m.d = d; m.speed = speed; m.angle = deg;
          this.endMove(u, 'none', how);
          u.rest = null;
          events.push({ type: 'dismiss', how }); this.fired(now);
          break;
        }
      }
    }

    // v6.8.8 D2: a move whose time is up, or whose copy left, is over (reported once, with the first test it failed).
    for (const t of this.tracks) if (t.move && (!copy || !t.rest || now - t.move.restAt > SHOVE_WITHIN_MS)) this.endMove(t, this.missed(t.move));
    // Forget hands unseen for longer than the grace (a holding hand is kept until HOLD_LOST_MS, step 1).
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
      if (t.blocked || !isClosed(t.now?.kind) || t.closedSince === null || now - t.closedSince < GRAB_SETTLE_MS || now - t.unclosedShelfAt > CLOSE_WINDOW_MS) continue;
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
  /** v6.8.8 D2: the first test a move that did not fire failed, in the shove's order. */
  private missed(m: NonNullable<Track['move']>): ShoveTry['failed'] { return m.d < SHOVE_DISTANCE ? 'distance' : m.speed < SHOVE_SPEED ? 'speed' : 'direction'; }
  private fired(now: number) { this.cooldownUntil = now + COOLDOWN_MS; this.needRelease = true; for (const t of this.tracks) t.rest = null, t.hoverSince = null, t.move = null; }
  /** Back to one holding hand (the other let go): it carries on from where it is, without a jump. */
  private single(g: Grab, h: Holder) { g.a = { ...h, base: null }; g.b = null; g.pair = null; }
  /** The holding hand let go (`by`: read open, or not seen for HOLD_LOST_MS): dock at a side edge, else drop where it is. */
  private release(now: number, by: 'open' | 'lost'): ReplicaEvent[] {
    const g = this.grab!; this.grab = null;
    const t = this.track(g.a.id), x = t?.grip.x ?? 0.5;
    const side = x <= EDGE ? 'left' : x >= 1 - EDGE ? 'right' : null;
    if (side) { this.fired(now); return [{ type: 'dock', side }]; }
    this.needRelease = true;   // the hand that just let go is open on the copy: don't read pulling it away as a shove
    for (const u of this.tracks) u.rest = null, u.move = null;
    return [{ type: 'drop', by, closed: isClosed(t?.lastDefinite ?? undefined) }];
  }
  /** A second hand that closes on (or near) the copy while it is held: both hands turn and resize it. */
  private join(now: number, copy: Pt & { r: number }) {
    const g = this.grab!;
    if (g.b) return;
    const t = this.tracks.find(u => u.id !== g.a.id && !u.blocked && isClosed(u.now?.kind) && u.closedSince !== null && now - u.closedSince >= GRAB_SETTLE_MS && gap(u.grip, copy) <= 2 * copy.r && now - u.unclosedNearAt <= CLOSE_WINDOW_MS);
    if (t) { g.b = { id: t.id, shape: t.now!.kind as Closed, base: null, pending: 0, rolls: t.rolls }; g.pair = null; }
  }

  /** One frame of a held copy. */
  private holding(now: number, copy: Pt & { r: number }, aspect: number): ReplicaEvent[] {
    const g = this.grab!, events: ReplicaEvent[] = [];
    // A hand read open for DROP_SETTLE_MS has let go on purpose (v6.8.8 D2: read 'open' in this frame and since then;
    // pointing, 'other' or a missed frame is not letting go).
    const opened = (h: Holder) => { const t = this.track(h.id); return !!t && t.now?.kind === 'open' && t.openRunSince !== null && now - t.openRunSince >= DROP_SETTLE_MS; };
    if (g.b && opened(g.b)) this.single(g, g.a);
    if (opened(g.a)) { if (g.b) this.single(g, g.b); else return this.release(now, 'open'); }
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
      events.push(...this.flush(g, true));
      return events;
    }
    // One hand: the wrist rolled over flips it (at most once per FLIP_GAP_MS; a roll the grace carried still counts).
    if (a.rolls !== g.a.rolls) { g.a.rolls = a.rolls; if (now - g.flipAt >= FLIP_GAP_MS) { g.flipAt = now; events.push({ type: 'flip' }); } }
    // v6.8.8 D2: read but not closed ('other', 'point', or open before the drop settles): the copy follows the palm, so it
    // stays with the hand; not seen: it waits, and carries on from where the hand is when it is seen again (no jump).
    if (!r) { g.a.base = null; g.a.palm = null; return events; }
    if (!isClosed(r.kind)) {
      const p = g.a.palm, mx = p ? r.palm.x - p.x : 0, my = p ? r.palm.y - p.y : 0;
      if (p && Math.hypot(mx, my) >= JITTER && Math.hypot(mx, my) <= JUMP) events.push({ type: 'move', dx: mx, dy: my });
      g.a.base = null; g.a.palm = r.palm;
      return events;
    }
    g.a.palm = r.palm;
    // The grip moves the copy one to one; the wrist's twist turns it (not while the hand is rolling over).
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
  private flush(g: Grab, twoHands = false): ReplicaEvent[] {
    const out: ReplicaEvent[] = [];
    if (Math.abs(g.turn) >= TWIST_STEP_DEG) { out.push({ type: 'rotate', degrees: Math.round(g.turn * 10) / 10, ...(twoHands ? { twoHands: true } : {}) }); g.turn -= Math.round(g.turn * 10) / 10; }
    if (Math.abs(g.size - 1) >= SCALE_STEP) { out.push({ type: 'scale', factor: g.size }); g.size = 1; }
    return out;
  }
}
