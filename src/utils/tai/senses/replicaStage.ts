// ── senses/replicaStage.ts (v6.8.7.3 D7; Desk Lab rework D5–D7) — copies of desk objects on the Desk Lab stage, outside React ──
//
// One store for everything a replica is and does. React reads `state()` and re-renders only when it changes.
//   Lift      `liftObject`: the copy of an object the desk knows (deskObjects.ts) comes from the picture desk memory took
//             of it AT REST, with no hand on it. It peels off where the object lay. What starts it is decided elsewhere
//             (deskWatch.ts): the selected object leaving its spot in a closed hand, pointing a second longer, or the
//             Lift button on its tag. Never the hand's apparent size, and no still is taken at the gesture.
//   Handle    `frame()` feeds ReplicaGestureTracker while a replica is on the stage: close a hand on it to grab and move
//             it, twist the wrist to turn it, close both hands to turn and resize it (past ENLARGE_AT it is enlarged
//             for Ty to see, under RETURN_AT it returns), release at a side edge for the shelf (up to three), a fast
//             open-hand shove lets it go. Magnifier and flip are buttons.
//   Look      Enlarging does NOT make TAI look. The enlarged copy's two buttons ("What is this?", "Read the label") are
//             Ty's own explicit ask: the launcher puts that copy's cut-out in the local model's single-use slot
//             (objectLift.liftLook) and it goes down the existing look path (look.ts). His answer becomes the notes
//             beside the replica; the name and the parts he names become callouts.
//   Nothing is saved. Cut-outs live in this object's memory and go when the run stops (`clear`).
//   Sides     D5 "more sides" (Desk Checkpoint 2): closer views LocAI Senses took while the picked-up object was held in
//             view and steady arrive as `addSide` (up to SIDES_MAX); "Next side" (the flip) cycles front → side 1 → … →
//             front. While views can still come (SIDES_WINDOW_MS after a pick-up) the panel says "Hold it still and turn
//             it to add sides · N of 5" and, after a try that found nothing, why (`sideMissed`, one plain line). A copy
//             lifted with the button or by pointing says "Pick the object up to add more sides." until it is (`openSides`).
// Seam for keeping objects: `expandedReplica()` (front and back PNG bytes, name, notes) and `addReplica()`.
import { noteReplacingCause } from '../floor/replySpeaking';
import { confirmLook, discardCapture, discardLook, lookState, requestLook, showCapture, subscribeLook, type LookState } from './look';
import { liftLook, liftKnownObject, liftRelease, liftStandby, pngDataUri, type LiftBox, type LiftResult } from './objectLift';
import { deskVisionReady } from './deskLook';
import { ReplicaGestureTracker, type HandsFrame, type ReplicaEvent, type ReplicaMode, type ReplicaReading } from './replicaGestures';
import type { DeskRecords, DeskSideReason } from './deskProtocol';
import { SHELF, SHELF_ROWS } from './replicaShelf';

/** As many as the shelf has slots (replicaShelf.ts). */
export const SHELF_MAX = SHELF_ROWS;
/* Ty, desk-1: "if I accidentally stretch an object too large, it becomes unmanageable until swiped away". So the copy
 * never grows past SCALE_MAX (60% of the stage's width), an enlarged copy shrinks back as soon as it is squeezed under
 * SHRINK_AT (it used to need squeezing all the way under RETURN_AT from wherever the stretch ended), and "Normal size"
 * is a button. */
export const ENLARGE_AT = 1.6, SHRINK_AT = 1.3, RETURN_AT = 0.8, SCALE_MIN = 0.4, SCALE_MAX = 2.5;
/** Where callout `i` sits around the copy, in units of its own box (0 is the centre, ±0.5 the edges). */
export const CALLOUT_SLOTS: ReadonlyArray<readonly [number, number]> = [[-0.6, -0.38], [0.6, -0.38], [-0.6, 0.38], [0.6, 0.38], [0, -0.62], [0, 0.62], [-0.64, 0], [0.64, 0]];
export const MOMENT_MS = 1400;
export const NO_PICTURE_YET = 'I don’t have a picture of that one at rest yet. Set it down, take your hand away, and try again.';
export const LOOKING_LINE = 'TAI is looking at this object.';
export const QUESTIONS = { what: 'What is this object? Say its name first, then name the parts you can see.', label: 'Read the label on this object.' } as const;
const SHELF_FULL = 'The shelf is full. Shove one away to make room.';
/** D5 "more sides": at most this many closer views per copy, offered for this long after a pick-up (LocAI Senses' DeskSides). */
export const SIDES_MAX = 4, SIDES_WINDOW_MS = 30_000;
export const sidesLine = (n: number) => `Hold it still and turn it to add sides · ${n} of ${1 + SIDES_MAX}`;
/** D5: what Ty can do about a try that found nothing (null: say nothing). */
const CLOSER = 'Too small in the picture. Bring it closer to the camera.', PICK_OUT = 'I couldn’t pick it out. Hold it over a clear part of the desk.';
export const SIDE_REASON_LINES: Readonly<Record<DeskSideReason, string | null>> = {
  'only-hand': 'I mostly saw your hand. Hold it by the edges.', 'too-small': CLOSER, sliver: CLOSER, 'crop-too-small': CLOSER,
  'too-big': 'That looked bigger than the object. Hold only the object.', 'no-foreground': PICK_OUT, 'no-mask': PICK_OUT, 'no-picture': null };
/** D5: a copy that was not picked up (Lift button, pointing) gets no more sides until the object itself is picked up. */
export const PICK_UP_FOR_SIDES = 'Pick the object up to add more sides.';
/** The copy's sides line: views can still come (`open`, with the reason the last try found nothing), none can until the
 *  object is picked up (`pickUp`), or nothing to say (null). */
export function sidesStatus(r: Replica): { open: true; line: string; why: string | null } | { open: false; line: string } | null {
  if (r.origin !== 'lift') return null;
  if (r.sidesOpen && r.sides.length < SIDES_MAX) return { open: true, line: sidesLine(1 + r.sides.length), why: r.sidesWhy ? SIDE_REASON_LINES[r.sidesWhy] : null };
  if (!r.sidesOpen && r.sides.length === 0 && r.liftedBy !== 'pickup') return { open: false, line: PICK_UP_FOR_SIDES };
  return null;
}

export interface ReplicaSide { png: Uint8Array; dataUri: string; width: number; height: number; /** what the launcher knows this cut-out by; null for one put back from keeping */ sha256: string | null }
export interface Callout { id: string; label: string; kind: 'text' | 'part' }
export type ReplicaLook =
  | { phase: 'none' }
  | { phase: 'looking' }                       // the still is on its way to TAI, or he is answering
  | { phase: 'answered' }
  | { phase: 'unavailable' | 'failed'; detail: string };
export interface Replica {
  id: string; front: ReplicaSide; back: ReplicaSide | null; showing: 'front' | 'back';
  /** D5: closer views of a picked-up object (at most SIDES_MAX); `sideIndex` is the view shown in [front, ...sides, back?]
   *  (0 the front); `sidesOpen`: LocAI Senses may still add views (the pick-up's window); `sidesWhy`: why the last try
   *  in this window found nothing (null once a view is added); `liftedBy`: how it lifted (null for one put back from keeping) */
  sides: ReplicaSide[]; sideIndex: number; sidesOpen: boolean; sidesWhy: DeskSideReason | null; liftedBy: LiftVia | null;
  /** With only one view, "the other side" of the copy is that picture mirrored left to right (the flip toggles it). */
  mirrored: boolean;
  /** centre on the stage, 0–1 of its width and height; scale 1 is the resting size; rotation in degrees */
  x: number; y: number; scale: number; rotation: number;
  name: string | null; notes: string | null; callouts: Callout[]; look: ReplicaLook; origin: 'lift' | 'kept'; liftedAt: number;
  /** the desk object it is a copy of (its number tag), or null for one put back from keeping */ objectNumber: number | null;
  /** its still came from the close-up camera (the iPhone): that picture is the inset while it is enlarged */ closeUp: boolean;
}
export interface ReplicaMoment { id: string; box: LiftBox; side: 'front' | 'back'; at: number }
export interface ReplicaState {
  /** the replica on the stage (the one the hands act on), or null */
  stage: Replica | null; shelf: Replica[]; expanded: boolean; loupe: { x: number; y: number; u: number; v: number } | null;
  /** Free / Hover / Grabbed / Turning: the state chip */
  mode: ReplicaMode;
  /** the lift moment in progress: scan line over `box`, then the cut-out peels off */
  moment: ReplicaMoment | null; busy: boolean; line: string | null;
  /** the iPhone's close-up, shown small while a copy that came from it is enlarged */
  inset: { dataUri: string | null; label: string } | null;
  closeUp: { id: string; label: string; standby: 'off' | 'warm' | 'on-demand' } | null;
  /** The shelf copy an open hand rests over (it highlights: closing the hand there brings it back), or null. */
  shelfHover: string | null;
}
export type LiftVia = 'pickup' | 'point-hold' | 'button';
export type LiftOutcome = 'lifted' | 'nothing' | 'busy';
/** What the Desk Lab hands over so TAI can look: the conversation's own "say this" and whether he can look right now. */
export interface ReplicaTai { /** null when TAI can look now; otherwise one plain line saying why not */ unavailable(): string | null; ask(text: string): Promise<unknown> | void }
type RecordName = keyof DeskRecords | 'replica-standby' | 'replica-look';
export interface ReplicaStageDeps {
  lift?: typeof liftKnownObject; standby?: typeof liftStandby; release?: typeof liftRelease; look?: typeof liftLook;
  show?: typeof showCapture; confirm?: typeof confirmLook; discard?: typeof discardLook;
  /** Text Apple Vision reads on the cut-out (lines), asked with Ty's first question about an enlarged copy. */
  readText?: (dataUri: string) => Promise<string[]>;
  /** One numbers-and-flags record per standby, lift, first use of a gesture, hold and look (no picture, no text). */
  record?: (event: RecordName, metrics: Record<string, number | boolean>) => void;
  now?: () => number; cue?: () => void; aspect?: () => number; momentMs?: number;
  /** D11: Ty opened his hand and left the copy here (the Desk Lab checks whether that is on TAI: handing it to him). */
  onDrop?: (rep: Replica) => void;
  /** D11: a look at this copy was armed for TAI by `ask` (the Desk Lab flashes, and writes it to TAI Activity). */
  onLook?: (rep: Replica) => void;
}

const EMPTY: ReplicaState = { stage: null, shelf: [], expanded: false, loupe: null, mode: 'free', moment: null, busy: false, line: null, inset: null, closeUp: null, shelfHover: null };
const NO_GESTURE = { grab: false, grabPinch: false, grabFist: false, move: false, turn: false, twoHand: false, resize: false, enlarged: false, drop: false, dock: false, shovePush: false, shoveSwipe: false, hover: false, flip: false, fromShelf: false };
const clamp = (n: number, lo = 0.04, hi = 0.96) => Math.max(lo, Math.min(hi, n));
/** Every view of a copy, in the order "Next side" shows them: the front, the closer views, the back (kept objects). */
export const replicaViews = (r: Replica): ReplicaSide[] => [r.front, ...r.sides, ...(r.back ? [r.back] : [])];
/** The view of a copy shown now. */
export const shownSide = (r: Replica): ReplicaSide => replicaViews(r)[r.sideIndex] ?? r.front;
let ids = 0;

/** TAI's first answer → a short name and the parts he names. Lenient: no name is better than a wrong one. */
export function readAnswer(text: string): { name: string | null; parts: string[] } {
  const clean = text.replace(/\s+/g, ' ').trim();
  const first = (clean.split(/(?<=[.!?])\s/)[0] ?? '').replace(/^(?:name\s*:\s*)/i, '')
    .replace(/^(?:(?:this|that|it)(?:'s| is| looks like| appears to be| seems to be)|i (?:can )?see|you(?:'re| are) holding)\s+/i, '').replace(/^(?:an?|the|your)\s+/i, '');
  const cut = first.split(/[.,;:!?(]| with | that | which | and its /i)[0]!.trim();
  const words = cut.split(' ').filter(Boolean);
  const name = words.length >= 1 && words.length <= 5 && cut.length <= 40 && !/^(?:not sure|unclear|something|nothing)\b/i.test(cut) ? cut : null;
  const m = /\bparts?\b[^:.]{0,30}:\s*([^.]+)/i.exec(clean);
  const parts = m ? m[1]!.split(/,|;| and /).map(p => p.trim().replace(/^(?:an?|the)\s+/i, '').trim()).filter(p => p.length >= 2 && p.length <= 30).slice(0, 4) : [];
  return { name, parts };
}

export class ReplicaStage {
  private st: ReplicaState = EMPTY;
  private fns = new Set<() => void>();
  private tracker = new ReplicaGestureTracker();
  private tai: ReplicaTai | null = null;
  private deskCamera: string | null = null;
  private momentTimer: ReturnType<typeof setTimeout> | null = null;
  private sidesTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private lookOp = 0;
  private lookFor: string | null = null;   // the replica the current look operation belongs to
  private unsubLook: (() => void) | null = null;
  private gen = 0;
  private grab: { at: number; shape: 'pinch' | 'fist'; held: number; missed: number; seen: Set<string> } | null = null;
  private hoverAt = -Infinity;
  /** Where the acting hand is, as shown (the small hand cursor); read by the renderer every frame, never React state. */
  cursor: ReplicaReading['cursor'] = null;
  private record(event: RecordName, metrics: Record<string, number | boolean>) { try { this.deps.record?.(event, metrics); } catch { /* a record never breaks the stage */ } }
  /** Numbers from the latest lift (no picture): the tests read these. */
  lastLift: { found: boolean; via: LiftVia; ms: number; width: number; height: number; bytes: number } | null = null;
  constructor(private deps: ReplicaStageDeps = {}) {}
  private now() { return (this.deps.now ?? (() => Date.now()))(); }

  state = (): ReplicaState => this.st;
  subscribe = (fn: () => void) => { this.fns.add(fn); return () => { this.fns.delete(fn); }; };
  private set(patch: Partial<ReplicaState>) { this.st = { ...this.st, ...patch }; for (const f of [...this.fns]) f(); }
  private patchReplica(id: string, patch: Partial<Replica>) {
    const on = (r: Replica) => r.id === id ? { ...r, ...patch } : r;
    this.set({ stage: this.st.stage ? on(this.st.stage) : null, shelf: this.st.shelf.map(on) });
  }
  setTai(tai: ReplicaTai | null) { this.tai = tai; }

  /* ── the run ── */
  /** A Desk Lab run started on `deskCamera`. The iPhone is held ready only when Ty chose it AND turned "keep it ready"
   *  on (`standby` 'warm'); frames are dropped in Senses. Copies themselves come from the desk webcam's at-rest picture. */
  runStarted(deskCamera: string, closeUp: { id: string; label: string } | null, standby: 'warm' | 'on-demand' = 'on-demand') {
    this.deskCamera = deskCamera; this.gen++;
    this.unsubLook ??= subscribeLook(s => this.onLook(s));
    if (!closeUp || closeUp.id === deskCamera) { this.set({ closeUp: null }); return; }
    this.set({ closeUp: { ...closeUp, standby: standby === 'warm' ? 'off' : 'on-demand' } });
    if (standby !== 'warm') this.record('replica-standby', { warm: false, onDemand: true, standbyMs: -1 });
    else this.wantStandby = true;
  }
  private wantStandby = false;
  private async warmUp() {
    const closeUp = this.st.closeUp, gen = this.gen;
    if (!closeUp) return;
    const r = await (this.deps.standby ?? liftStandby)(closeUp.id);
    if (gen !== this.gen) return;
    this.record('replica-standby', { warm: r.ok, onDemand: false, standbyMs: r.ok ? r.ms : -1 });
    this.set({ closeUp: { id: closeUp.id, label: closeUp.label, standby: r.ok ? 'warm' : 'on-demand' }, ...(r.ok ? {} : { line: `${closeUp.label} isn’t connected.` }) });
  }
  /** The run stopped: the close-up camera is released and every replica goes (nothing was saved). */
  clear() {
    this.gen++; this.deskCamera = null; this.wantStandby = false;
    if (this.st.closeUp) void (this.deps.release ?? liftRelease)();
    this.dropLook(); this.unsubLook?.(); this.unsubLook = null;
    if (this.momentTimer) clearTimeout(this.momentTimer); this.momentTimer = null;
    for (const t of this.sidesTimers.values()) clearTimeout(t); this.sidesTimers.clear();
    this.tracker.reset(); this.grab = null; this.cursor = null; this.st = EMPTY; for (const f of [...this.fns]) f();
  }
  /** Is a copy being held, turned or shown enlarged? Then the desk shows no selection borders and no lift hints (D7). */
  get handling(): boolean { return this.st.expanded || this.st.mode === 'grabbed' || this.st.mode === 'turning'; }

  /* ── lift ── */
  /** A copy of a desk object from its at-rest picture. `since`: when what started it happened (the object left, the
   *  ring filled, the button was pressed), for the time to the copy. `mirror`: the picture is flipped, so the scan line
   *  and the copy are drawn where the object appears. The copy on the stage, if any, moves to the shelf. */
  async liftObject(o: { number: number; pictureId: number | null; box: LiftBox; name: string | null }, via: LiftVia, opts: { mirror: boolean; since?: number }): Promise<LiftOutcome> {
    if (this.st.busy || !this.deskCamera) return 'busy';
    const gen = this.gen, started = opts.since ?? this.now();
    const done = (r: LiftResult | null, outcome: LiftOutcome, patch: Partial<ReplicaState>): LiftOutcome => {
      const found = !!r && r.found;
      this.lastLift = { found, via, ms: Math.round(this.now() - started), width: found ? r.width : -1, height: found ? r.height : -1, bytes: found ? r.bytes : -1 };
      this.record('desk-lift', { number: o.number, byPickup: via === 'pickup', byPointHold: via === 'point-hold', byButton: via === 'button', found: outcome === 'lifted', ms: this.lastLift.ms, cutoutWidth: this.lastLift.width, cutoutHeight: this.lastLift.height, cutoutBytes: this.lastLift.bytes });
      this.set({ busy: false, ...patch }); return outcome;
    };
    if (this.st.stage && this.st.shelf.length >= SHELF_MAX) return done(null, 'nothing', { line: SHELF_FULL });
    if (o.pictureId == null) return done(null, 'nothing', { line: NO_PICTURE_YET });
    this.set({ busy: true, line: null });
    const r = await (this.deps.lift ?? liftKnownObject)(o.pictureId);
    if (gen !== this.gen) return 'busy';
    if (!r.found) return done(r, 'nothing', { line: 'message' in r && r.reason === 'desk-lab-off' ? 'The Desk Lab stopped.' : NO_PICTURE_YET });
    const side: ReplicaSide = { png: r.png, dataUri: r.dataUri, width: r.width, height: r.height, sha256: r.sha256 };
    const box = opts.mirror ? { ...o.box, x: 1 - o.box.x - o.box.w } : o.box, current = this.st.stage;
    if (this.st.expanded) this.collapse();
    const rep: Replica = { id: `replica-${++ids}`, front: side, back: null, showing: 'front', sides: [], sideIndex: 0, sidesOpen: via === 'pickup', sidesWhy: null, liftedBy: via, mirrored: false, x: clamp(box.x + box.w / 2), y: clamp(box.y + box.h / 2), scale: 1, rotation: 0, name: o.name, notes: null, callouts: [], look: { phase: 'none' }, origin: 'lift', liftedAt: this.now(), closeUp: false, objectNumber: o.number };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null });
    if (rep.sidesOpen) this.sidesTimer(rep.id);
    this.moment(rep.id, box, 'front'); this.deps.cue?.();
    return done(r, 'lifted', { line: null });
  }
  private moment(id: string, box: LiftBox, side: 'front' | 'back') {
    if (this.momentTimer) clearTimeout(this.momentTimer);
    this.set({ moment: { id, box, side, at: this.now() } });
    this.momentTimer = setTimeout(() => { this.momentTimer = null; this.set({ moment: null }); }, this.deps.momentMs ?? MOMENT_MS);
  }

  /* ── handling with the hands ── */
  /** Every analysed frame while the run is on. Without a replica on the stage it only places the hand cursor. */
  frame(f: HandsFrame, o: { armed: boolean; mirror: boolean; sensitivity: number; aspect?: number; away?: { x: number; y: number } }, now = this.now()) {
    if (this.wantStandby) { this.wantStandby = false; void this.warmUp(); }
    // Active with a copy on the stage, or with one on the shelf (a hand may close over it to bring it back).
    const rep0 = this.st.stage, active = o.armed && (!!rep0 || this.st.shelf.length > 0) && !this.st.busy;
    // Where the copy is, as shown, and how far a hand may be from its middle and still be "on" it (generous: Ty reaches for it).
    const copy = rep0 ? { x: this.st.expanded ? 0.5 : rep0.x, y: this.st.expanded ? 0.5 : rep0.y, r: Math.max(0.14, replicaWidth(rep0, this.st.expanded) * 0.75) } : null;
    const r = this.tracker.update(f, { active, mirror: o.mirror, sensitivity: o.sensitivity, copy, aspect: o.aspect, away: o.away, shelf: this.st.shelf.length }, now);
    this.cursor = r.cursor;
    for (const e of r.events) this.onGesture(e, r, f.hands.length === 2, now);
    if (r.mode === 'hover' && this.st.mode !== 'hover' && now - this.hoverAt > 5000) { this.hoverAt = now; this.record('replica-gesture', { ...NO_GESTURE, hover: true, twoHandsInView: f.hands.length === 2 }); }
    if (r.mode === 'turning' && this.grab && !this.grab.seen.has('twoHand')) { this.grab.seen.add('twoHand'); this.record('replica-gesture', { ...NO_GESTURE, twoHand: true, twoHandsInView: true }); }
    if (r.mode !== this.st.mode) this.set({ mode: r.mode });
    const hover = r.shelfHover !== null ? this.st.shelf[r.shelfHover]?.id ?? null : null;
    if (hover !== this.st.shelfHover) this.set({ shelfHover: hover });
  }
  /** One gesture event: recorded the first time it happens in a grab, then applied. */
  private onGesture(e: ReplicaEvent, r: ReplicaReading, two: boolean, now: number) {
    const once = (flag: keyof typeof NO_GESTURE) => { if (this.grab && this.grab.seen.has(flag)) return; this.grab?.seen.add(flag); this.record('replica-gesture', { ...NO_GESTURE, [flag]: true, twoHandsInView: two }); };
    if (e.type === 'unshelve') {
      // A hand closed over a shelf copy: it comes back to the stage under the hand, held (the one there swaps to the shelf).
      const id = this.st.shelf[e.index]?.id;
      if (!id) return;
      this.grab = { at: now, shape: e.shape, held: r.hold[e.shape].held, missed: r.hold[e.shape].missed, seen: new Set() };
      this.record('replica-gesture', { ...NO_GESTURE, grab: true, grabPinch: e.shape === 'pinch', grabFist: e.shape === 'fist', fromShelf: true, twoHandsInView: two });
      this.undock(id, { x: e.x, y: e.y });
      return;
    }
    if (e.type === 'flip') this.record('replica-gesture', { ...NO_GESTURE, flip: true, twoHandsInView: two });
    if (e.type === 'grab') { this.grab = { at: now, shape: e.shape, held: r.hold[e.shape].held, missed: r.hold[e.shape].missed, seen: new Set() }; this.record('replica-gesture', { ...NO_GESTURE, grab: true, grabPinch: e.shape === 'pinch', grabFist: e.shape === 'fist', twoHandsInView: two }); }
    else if (e.type === 'move') once('move');
    else if (e.type === 'rotate') once(r.mode === 'turning' ? 'twoHand' : 'turn');
    else if (e.type === 'scale') once('resize');
    else if (e.type === 'dismiss') this.record('replica-gesture', { ...NO_GESTURE, shovePush: e.how === 'push', shoveSwipe: e.how === 'swipe', twoHandsInView: two });
    if (e.type === 'drop' || e.type === 'dock') {
      this.record('replica-gesture', { ...NO_GESTURE, drop: e.type === 'drop', dock: e.type === 'dock', twoHandsInView: two });
      // pinch against fist: how well the closed shape that grabbed was read while the copy was carried
      const g = this.grab;
      if (g) this.record('desk-hold', { pinch: g.shape === 'pinch', fist: g.shape === 'fist', held: r.hold[g.shape].held - g.held, missed: r.hold[g.shape].missed - g.missed, ms: Math.round(now - g.at) });
      this.grab = null;
    }
    this.apply(e);
    if (e.type === 'drop' && this.st.stage) { try { this.deps.onDrop?.(this.st.stage); } catch { /* handing over never breaks handling */ } }
  }
  apply(e: Exclude<ReplicaEvent, { type: 'unshelve' }> | { type: 'loupe'; on: boolean }) {
    const rep = this.st.stage;
    if (!rep) return;
    if (e.type === 'move') { if (!this.st.expanded) this.patchReplica(rep.id, { x: clamp(rep.x + e.dx), y: clamp(rep.y + e.dy) }); }
    else if (e.type === 'rotate') this.patchReplica(rep.id, { rotation: Math.round(((rep.rotation + e.degrees) % 360) * 10) / 10 });
    else if (e.type === 'scale') this.resize(rep, rep.scale * e.factor);
    else if (e.type === 'loupe') this.set({ loupe: e.on ? { x: this.st.expanded ? 0.5 : rep.x, y: this.st.expanded ? 0.5 : rep.y, u: 0.5, v: 0.5 } : null });
    else if (e.type === 'flip') {   // "Next side": front → side 1 → … → (back) → front; one view: its mirror image is the other side
      const views = replicaViews(rep);
      if (views.length > 1) { const next = (rep.sideIndex + 1) % views.length; this.patchReplica(rep.id, { sideIndex: next, mirrored: false, showing: rep.back && next === views.length - 1 ? 'back' : 'front' }); }
      else this.patchReplica(rep.id, { mirrored: !rep.mirrored });
    }
    else if (e.type === 'dock') this.dock();
    else if (e.type === 'dismiss') this.dismiss(rep.id);
  }
  /** Two hands stretch or squeeze it. Past ENLARGE_AT it is enlarged for Ty to see; under RETURN_AT it returns. */
  private resize(rep: Replica, to: number) {
    const scale = Math.max(SCALE_MIN, Math.min(SCALE_MAX, to));
    if (!this.st.expanded && scale >= ENLARGE_AT) { this.patchReplica(rep.id, { scale }); this.record('replica-gesture', { ...NO_GESTURE, enlarged: true, twoHandsInView: true }); this.expand(); }
    else if (scale < (this.st.expanded ? SHRINK_AT : RETURN_AT)) { this.patchReplica(rep.id, { scale: 1 }); if (this.st.expanded) this.collapse(); }
    else this.patchReplica(rep.id, { scale });
  }
  /** "Normal size": back to the size and the way up it had when it lifted, wherever it is. */
  resetSize() {
    const rep = this.st.stage;
    if (!rep) return;
    if (this.st.expanded) this.collapse();
    this.patchReplica(rep.id, { scale: 1, rotation: 0 });
  }
  dock() {
    const rep = this.st.stage;
    if (!rep) return;
    if (this.st.shelf.length >= SHELF_MAX) { this.set({ line: SHELF_FULL }); return; }
    if (this.st.expanded) this.collapse();
    this.set({ stage: null, shelf: [...this.st.shelf, rep], loupe: null, line: null });
  }
  /** Bring a docked replica back to the stage (the one there, if any, takes its place on the shelf). */
  undock(id: string, at?: { x: number; y: number }) {
    const rep0 = this.st.shelf.find(r => r.id === id);
    if (!rep0) return;
    if (this.st.expanded) this.collapse();
    // `at`: where the hand that took it holds it. Otherwise (a click) it comes back clear of the shelf: it was docked at a
    // side edge, often right where the shelf is drawn, and used to come back hidden under it.
    const half = replicaWidth(rep0, false) / 2;
    const rep = at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { ...rep0, x: clamp(at.x), y: clamp(at.y) }
      : rep0.x + half > SHELF.left ? { ...rep0, x: clamp(Math.min(rep0.x, SHELF.left - half - 0.02)) } : rep0;
    const rest = this.st.shelf.filter(r => r.id !== id);
    this.set({ stage: rep, shelf: this.st.stage ? [...rest, this.st.stage] : rest, loupe: null, line: null, shelfHover: null });
  }
  dismiss(id: string) {
    if (this.st.stage?.id === id) { if (this.st.expanded) this.collapse(); this.set({ stage: null, loupe: null, moment: null, inset: null, line: null }); }
    else this.set({ shelf: this.st.shelf.filter(r => r.id !== id) });
  }

  /* ── enlarge: for Ty to see. TAI does not look unless Ty asks with one of the panel's buttons. ── */
  expand() {
    const rep = this.st.stage;
    if (!rep || this.st.expanded) return;
    if (rep.scale < ENLARGE_AT) this.patchReplica(rep.id, { scale: ENLARGE_AT });
    this.set({ expanded: true, loupe: null, line: null });
  }
  /** Shrink it back. A look that TAI hasn't taken yet is withdrawn. */
  collapse() {
    if (!this.st.expanded) return;
    const rep = this.st.stage;
    this.dropLook();
    this.set({ expanded: false, loupe: null, inset: null });
    if (rep) this.patchReplica(rep.id, { scale: 1, ...(rep.look.phase === 'looking' ? { look: { phase: 'none' as const } } : {}) });
  }
  private side(rep: Replica) { return shownSide(rep); }

  /* ── more sides (D5, Desk Checkpoint 2) ── */
  private copyOf(objectNumber: number) { return [this.st.stage, ...this.st.shelf].find(r => r?.origin === 'lift' && r.objectNumber === objectNumber) ?? null; }
  /** LocAI Senses found a closer view of a picked-up object (`pictureId`: its `side`). It is added to that object's copy,
   *  wherever it is, up to SIDES_MAX. Returns the copy's views now (the at-rest picture included), or null when it was
   *  not added (no copy of that object, already SIDES_MAX, or the picture could not be fetched). */
  async addSide(objectNumber: number, pictureId: number): Promise<number | null> {
    const gen = this.gen, rep0 = this.copyOf(objectNumber);
    if (!rep0 || rep0.sides.length >= SIDES_MAX) return null;
    const r = await (this.deps.lift ?? liftKnownObject)(pictureId);
    const rep = gen === this.gen ? this.copyOf(objectNumber) : null;
    if (!rep || !r.found || rep.sides.length >= SIDES_MAX) return null;
    const sides = [...rep.sides, { png: r.png, dataUri: r.dataUri, width: r.width, height: r.height, sha256: r.sha256 }];
    // the back (kept objects) stays last: a view shown after the new side moves along with it
    const sideIndex = rep.sideIndex > rep.sides.length ? rep.sideIndex + 1 : rep.sideIndex;
    this.patchReplica(rep.id, { sides, sideIndex, sidesWhy: null, ...(sides.length >= SIDES_MAX ? { sidesOpen: false } : {}) });
    return 1 + sides.length;
  }
  /** How many views the copy of an object has (the at-rest picture included); 0 without a copy. */
  sidesOf(objectNumber: number): number { const r = this.copyOf(objectNumber); return r ? 1 + r.sides.length : 0; }
  /** A try at a closer view of this object found nothing: its copy's panel says why while views can still come. */
  sideMissed(objectNumber: number, why: DeskSideReason | null) { const r = this.copyOf(objectNumber); if (r && r.sidesOpen && r.sidesWhy !== why) this.patchReplica(r.id, { sidesWhy: why }); }
  /** The object was picked up while its copy (lifted with the button or by pointing) was already out: views may come now. */
  openSides(objectNumber: number) {
    const r = this.copyOf(objectNumber);
    if (!r || r.sidesOpen || r.sides.length >= SIDES_MAX) return;
    this.patchReplica(r.id, { sidesOpen: true, sidesWhy: null }); this.sidesTimer(r.id);
  }
  private sidesTimer(id: string) {
    const old = this.sidesTimers.get(id); if (old) clearTimeout(old);
    this.sidesTimers.set(id, setTimeout(() => { this.sidesTimers.delete(id); this.closeSidesOf(id); }, SIDES_WINDOW_MS));
  }
  /** No more views will come for this object's copy (it was set down again). */
  closeSides(objectNumber: number) { const r = this.copyOf(objectNumber); if (r) this.closeSidesOf(r.id); }
  private closeSidesOf(id: string) {
    const t = this.sidesTimers.get(id); if (t) { clearTimeout(t); this.sidesTimers.delete(id); }
    if ([this.st.stage, ...this.st.shelf].some(r => r?.id === id && r.sidesOpen)) this.patchReplica(id, { sidesOpen: false, sidesWhy: null });
  }
  private dropLook() {
    if (this.lookFor && lookState().operationId === this.lookOp && ['confirming', 'armed'].includes(lookState().phase)) (this.deps.discard ?? discardLook)('owner');
    this.lookFor = null;
  }
  /** Ty asks TAI about the enlarged replica (one of the panel's buttons, or a callout): one look, with that question. */
  async ask(text: string) {
    const rep = this.st.stage;
    if (!rep || !this.st.expanded) return;
    const side = this.side(rep), why = this.tai ? this.tai.unavailable() : 'Start a conversation with TAI and he can look at it.', first = !rep.notes;
    const fail = (phase: 'unavailable' | 'failed', detail: string) => this.patchReplica(rep.id, { look: { phase, detail } });
    if (why) { this.record('replica-look', { sent: false, unavailable: true, expanded: this.st.expanded, first, asked: true }); return fail('unavailable', why); }
    if (!side.sha256) return fail('unavailable', 'This copy came back from your kept objects, so TAI has the notes he made then.');
    this.patchReplica(rep.id, { look: { phase: 'looking' } });
    try {
      this.record('replica-look', { sent: true, unavailable: false, expanded: this.st.expanded, first, asked: true });
      // The local model's vision check (Ty's desk-2 receipt: looks were refused without it). v6.8.7.4 D1.1: the answer the
      // Desk Lab checked at warm-up and keeps; checked here (bounded) only when there is none that says ready.
      if (!this.deps.look) await deskVisionReady();
      const capture = await (this.deps.look ?? liftLook)({ sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.png.length });
      if (this.st.stage?.id !== rep.id || !this.st.expanded) { void discardCapture(capture.imageRef).catch(() => undefined); return; }
      // One look operation, run by the host for the owner (no "Show TAI this image" card): the same path a spoken look takes.
      const operationId = requestLook('camera', text, { direct: true });
      if (!(this.deps.show ?? showCapture)(capture, { targetLabel: 'the object you lifted', operationId })) return fail('failed', 'The picture expired before TAI could look. Ask again.');
      this.lookOp = operationId; this.lookFor = rep.id;
      await (this.deps.confirm ?? confirmLook)({ question: text });
      try { this.deps.onLook?.(rep); } catch { /* a record never breaks the look */ }
      if (first && this.deps.readText) void this.deps.readText(side.dataUri).then(lines => this.addCallouts(rep.id, lines, 'text')).catch(() => undefined);
      noteReplacingCause('desk-event');   // v6.8.7.4 D0 (D1.7: nothing while a reply is speaking; the ask waits for it)
      await this.tai!.ask(text);
    } catch (e) {
      fail('failed', `TAI couldn’t look: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    }
  }
  /** A callout was pressed: TAI says more about that part or that text. */
  sayMore(calloutId: string) {
    const c = this.st.stage?.callouts.find(x => x.id === calloutId);
    if (c && this.st.expanded) void this.ask(c.kind === 'text' ? `Tell me more about the text “${c.label}” on this object.` : `Tell me more about the ${c.label} on this object.`);
  }
  private addCallouts(id: string, labels: string[], kind: Callout['kind']) {
    const rep = [this.st.stage, ...this.st.shelf].find(r => r?.id === id);
    if (!rep) return;
    const have = new Set(rep.callouts.map(c => c.label.toLowerCase()));
    const add = labels.map(l => l.trim().slice(0, 40)).filter(l => l.length >= 2 && !have.has(l.toLowerCase()) && have.add(l.toLowerCase())).slice(0, 4).map((label, i) => ({ id: `${kind}-${rep.callouts.length + i}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, label, kind }));
    if (add.length) this.patchReplica(id, { callouts: [...rep.callouts, ...add].slice(0, 8) });
  }
  /** The look path's own state: TAI's answer (or why not) for the look this stage started. */
  private onLook(s: LookState) {
    const id = this.lookFor;
    if (!id || s.operationId !== this.lookOp) return;
    const rep = [this.st.stage, ...this.st.shelf].find(r => r?.id === id);
    if (!rep) { this.lookFor = null; return; }
    if (s.phase === 'sending' || s.phase === 'examining' || s.phase === 'responding') { if (rep.look.phase !== 'looking') this.patchReplica(id, { look: { phase: 'looking' } }); return; }
    if (s.phase === 'answered') {
      this.lookFor = null;
      const answer = (s.evidence?.answer ?? '').trim(), firstAnswer = !rep.notes, read = firstAnswer ? readAnswer(answer) : { name: null, parts: [] };
      this.patchReplica(id, { notes: answer ? (rep.notes ? `${rep.notes}\n\n${answer}` : answer) : rep.notes, name: rep.name ?? read.name, look: { phase: 'answered' } });
      this.addCallouts(id, read.parts, 'part');
    } else if (s.phase === 'refused' || s.phase === 'failed' || s.phase === 'cancelled' || s.phase === 'discarded') {
      this.lookFor = null;
      if (rep.look.phase === 'looking') this.patchReplica(id, { look: s.phase === 'discarded' || s.phase === 'cancelled' ? { phase: 'none' } : { phase: 'failed', detail: s.detail ?? 'TAI couldn’t look at it.' } });
    }
  }

  /* ── the seam for keeping objects (Gate 6) ── */
  /** The enlarged replica as something that can be kept: its cut-out (and other side), TAI's name for it and his notes. */
  expandedReplica(): { id: string; front: Uint8Array; back: Uint8Array | null; name: string | null; notes: string | null } | null {
    const r = this.st.stage;
    return r ? { id: r.id, front: r.front.png, back: r.back?.png ?? null, name: r.name, notes: r.notes } : null;
  }
  /** The name a copy was kept under (Gate 6): the stage shows it and "keep ⟨name⟩" / "show me my ⟨name⟩" use it. */
  setName(id: string, name: string) { if ([this.st.stage, ...this.st.shelf].some(r => r?.id === id)) this.patchReplica(id, { name }); }
  /** Put a kept object on the stage (PNG bytes with transparency). The replica there, if any, moves to the shelf.
   *  Returns its id, or null when the shelf is full. */
  addReplica(o: { front: Uint8Array; back?: Uint8Array | null; name?: string | null; notes?: string | null; width?: number; height?: number }): string | null {
    const current = this.st.stage;
    if (current && this.st.shelf.length >= SHELF_MAX) { this.set({ line: SHELF_FULL }); return null; }
    if (this.st.expanded) this.collapse();
    const size = pngSize(o.front), side = (png: Uint8Array): ReplicaSide => { const s = pngSize(png); return { png, dataUri: pngDataUri(png), width: s.width, height: s.height, sha256: null }; };
    const rep: Replica = { id: `replica-${++ids}`, front: { ...side(o.front), width: o.width ?? size.width, height: o.height ?? size.height }, back: o.back ? side(o.back) : null, showing: 'front', sides: [], sideIndex: 0, sidesOpen: false, sidesWhy: null, liftedBy: null, mirrored: false, x: 0.5, y: 0.5, scale: 1, rotation: 0,
      name: o.name ?? null, notes: o.notes ?? null, callouts: [], look: { phase: 'none' }, origin: 'kept', liftedAt: this.now(), closeUp: false, objectNumber: null };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null, line: null });
    return rep.id;
  }
}

/** A replica's width as a share of the stage's width: its own size times how far Ty stretched it; enlarged, at least 0.46. */
export function replicaWidth(r: Replica, expanded: boolean) { return expanded ? Math.max(0.46, Math.min(0.8, 0.24 * r.scale)) : 0.24 * r.scale; }
/** Width and height from a PNG's header (0 when it isn't one). */
export function pngSize(png: Uint8Array): { width: number; height: number } {
  if (png.length < 24 || png[0] !== 0x89 || png[1] !== 0x50) return { width: 0, height: 0 };
  const d = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: d.getUint32(16), height: d.getUint32(20) };
}
