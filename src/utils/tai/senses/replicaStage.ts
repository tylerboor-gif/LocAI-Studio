// ── senses/replicaStage.ts (v6.8.7.3 D7) — the replicator: copies of held objects on the Desk Lab stage, outside React ──
//
// One store for everything a replica is and does. React reads `state()` and re-renders only when it changes.
//   Notice    `frame()` feeds LiftWatcher (liftTriggers.ts): a gripping hand held still, or two framing hands, and LocAI
//             Senses is asked where the object is (no picture made). `spot` is the border drawn around it.
//   Lift      Raising the spotted object toward the camera, the Expand gesture around something framed with both hands,
//             or the button → one still, and the object in the part of it around the hand (or between the hands) becomes
//             a replica, or the other side of the replica already on the stage (flip pairing). With the iPhone chosen
//             for close-ups a held object's still comes from it (falling back to the desk webcam with one line).
//             With a copy on the stage the Expand gesture enlarges it instead.
//   Handle    `frame()` feeds ReplicaGestureTracker while a replica is on the stage: move, rotate, loupe, dock on the
//             shelf (up to three), dismiss, flip.
//   Look      TAI looks ONLY when a replica is enlarged (`expand`): the launcher puts that lift's cut-out in the local
//             model's single-use slot (objectLift.liftLook) and it goes down the existing look path (look.ts: showCapture
//             → confirmLook → the owner's turn). Nothing else in this file reaches a model. His answer becomes the notes
//             beside the replica; the name and the parts he names become callouts.
//   Nothing is saved. Cut-outs live in this object's memory and go when the run stops (`clear`).
// Seam for keeping objects (Gate 6): `expandedReplica()` (front and back PNG bytes, name, notes) and `addReplica()`.
import { confirmLook, discardCapture, discardLook, lookState, requestLook, showCapture, subscribeLook, type LookState } from './look';
import { liftLook, liftObject, liftRelease, liftStandby, liftNumbers, pngDataUri, spotObject, type LiftAim, type LiftBox, type LiftNumbers, type LiftResult } from './objectLift';
import { ReplicaGestureTracker, type HandsFrame, type ReplicaEvent, type ReplicaMode } from './replicaGestures';
import { LiftWatcher, framedAim, type LiftCue } from './liftTriggers';
import type { TrackedHand } from './deskLab';

export const SHELF_MAX = 3;
/** Where callout `i` sits around the copy, in units of its own box (0 is the centre, ±0.5 the edges). */
export const CALLOUT_SLOTS: ReadonlyArray<readonly [number, number]> = [[-0.6, -0.38], [0.6, -0.38], [-0.6, 0.38], [0.6, 0.38], [0, -0.62], [0, 0.62], [-0.64, 0], [0.64, 0]];
export const MOMENT_MS = 1400;
export const NOTHING_IN_HAND = "I don't see anything in your hand";
export const LOOKING_LINE = 'TAI is looking at this object.';
export const GETTING_CLOSE_UP = 'Getting the close-up…';
export const FIRST_QUESTION = 'What is this object? Say its name first, then name the parts you can see.';
export const QUESTIONS = { what: 'What is this?', label: 'Read the label on this object.' } as const;
const SHELF_FULL = 'The shelf is full. Push one away to make room.';
export const NOTHING_FRAMED = 'I couldn’t pick out one object between your hands';
export const LOST_SIGHT = 'I lost sight of it. Hold it still until the border appears, then raise it.';
/** What Ty may ask out loud while a copy is enlarged for the picture to go along (his answer at Owner Checkpoint B). */
export function asksAboutTheObject(text: string): boolean {
  return /\bwhat(?:'s|’s| is| are)?\s+(?:this|that|it|these)\b|\bwhat\s+am\s+i\s+holding\b|\bwhat\s+(?:do|did)\s+you\s+see\b|\bread\b.{0,24}\b(?:label|text|writing|it|this|that)\b|\bwhat\s+does\s+(?:it|this|that|the\s+\w+)\s+say\b/i.test(text);
}

export interface ReplicaSide { png: Uint8Array; dataUri: string; width: number; height: number; /** what the launcher knows this cut-out by; null for one put back from keeping */ sha256: string | null }
export interface Callout { id: string; label: string; kind: 'text' | 'part' }
export type ReplicaLook =
  | { phase: 'none' }
  | { phase: 'looking' }                       // the still is on its way to TAI, or he is answering
  | { phase: 'answered'; listening: boolean }  // listening: one more look is armed for the next thing Ty asks
  | { phase: 'unavailable' | 'failed'; detail: string };
export interface Replica {
  id: string; front: ReplicaSide; back: ReplicaSide | null; showing: 'front' | 'back';
  /** centre on the stage, 0–1 of its width and height; scale 1 is the resting size; rotation in degrees */
  x: number; y: number; scale: number; rotation: number;
  name: string | null; notes: string | null; callouts: Callout[]; look: ReplicaLook; origin: 'lift' | 'kept'; liftedAt: number;
  /** its still came from the close-up camera (the iPhone): that picture is the inset while it is enlarged */ closeUp: boolean;
}
export interface ReplicaMoment { id: string; box: LiftBox; side: 'front' | 'back'; at: number }
export interface ReplicaState {
  /** the replica on the stage (selected: the one the hands act on), or null */
  stage: Replica | null; shelf: Replica[]; expanded: boolean; loupe: { x: number; y: number; u: number; v: number } | null; mode: ReplicaMode;
  /** the lift moment in progress: scan line over `box`, then the cut-out peels off */
  moment: ReplicaMoment | null; busy: boolean; line: string | null;
  /** what LocAI Senses found in Ty's hand or between his hands, not lifted yet: the border on the picture (as shown) */
  spot: { hand: string; mode: 'held' | 'framed'; box: LiftBox; at: number } | null;
  /** the iPhone's close-up, shown small only during a lift and while a replica is enlarged */
  inset: { dataUri: string | null; label: string } | null;
  closeUp: { id: string; label: string; standby: 'off' | 'warm' | 'on-demand' } | null;
}
export type ExpandOutcome = 'lifted' | 'paired' | 'enlarged' | 'nothing' | 'busy';
/** What the Desk Lab hands over so TAI can look: the conversation's own "say this" and whether he can look right now. */
export interface ReplicaTai { /** null when TAI can look now; otherwise one plain line saying why not */ unavailable(): string | null; ask(text: string): Promise<unknown> | void }
export interface ReplicaStageDeps {
  lift?: typeof liftObject; spot?: typeof spotObject; standby?: typeof liftStandby; release?: typeof liftRelease; look?: typeof liftLook;
  show?: typeof showCapture; confirm?: typeof confirmLook; discard?: typeof discardLook;
  /** Text Apple Vision reads on the cut-out (lines), asked only when a replica is enlarged. */
  readText?: (dataUri: string) => Promise<string[]>;
  /** One numbers-and-flags record per standby, lift, first use of a gesture and look (no picture, no text). */
  record?: (event: 'replica-standby' | 'replica-lift' | 'replica-spot' | 'replica-gesture' | 'replica-look', metrics: Record<string, number | boolean>) => void;
  now?: () => number; cue?: () => void; aspect?: () => number; momentMs?: number; /** wait this long after an answer before the next look is armed */ rearmMs?: number;
}

const EMPTY: ReplicaState = { stage: null, shelf: [], expanded: false, loupe: null, mode: null, moment: null, busy: false, line: null, spot: null, inset: null, closeUp: null };
const clamp = (n: number, lo = 0.04, hi = 0.96) => Math.max(lo, Math.min(hi, n));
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
  private watcher = new LiftWatcher();
  private spotting = false;
  private tai: ReplicaTai | null = null;
  private deskCamera: string | null = null;
  private momentTimer: ReturnType<typeof setTimeout> | null = null;
  private lookOp = 0;
  private lookFor: string | null = null;   // the replica the current look operation belongs to
  private unsubLook: (() => void) | null = null;
  private gen = 0;
  private gestureOpen: string | null = null;
  private record(event: Parameters<NonNullable<ReplicaStageDeps['record']>>[0], metrics: Record<string, number | boolean>) { try { this.deps.record?.(event, metrics); } catch { /* a record never breaks the stage */ } }
  /** Numbers from the latest lift (no picture): the probes and the tests read these. */
  lastLift: (LiftNumbers & { found: boolean; fellBack: boolean; outcome: ExpandOutcome; gestureToReplicaMs: number }) | null = null;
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
  /** A Desk Lab run started on `deskCamera`. With a close-up camera chosen and `standby` warm, it is held ready from the
   *  run's first joints on (the launcher allows standby only while the run is tracking); frames are dropped in Senses. */
  runStarted(deskCamera: string, closeUp: { id: string; label: string } | null, standby: 'warm' | 'on-demand' = 'warm') {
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
    this.set({ closeUp: { id: closeUp.id, label: closeUp.label, standby: r.ok ? 'warm' : 'on-demand' }, ...(r.ok ? {} : { line: `${closeUp.label} isn’t connected, so close-ups come from the desk webcam.` }) });
  }
  /** The run stopped: the close-up camera is released and every replica goes (nothing was saved). */
  clear() {
    this.gen++; this.deskCamera = null; this.wantStandby = false;
    if (this.st.closeUp) void (this.deps.release ?? liftRelease)();
    this.dropLook(); this.unsubLook?.(); this.unsubLook = null;
    if (this.momentTimer) clearTimeout(this.momentTimer); this.momentTimer = null;
    this.tracker.reset(); this.watcher.reset(); this.spotting = false; this.st = EMPTY; for (const f of [...this.fns]) f();
  }

  /* ── lift ── */
  /** The Expand gesture. A copy on the stage is enlarged (the moment TAI looks). With none, what Ty framed with both
   *  hands (`hands`: the joints at the gesture) is lifted; when LocAI Senses picks out no single object there the answer
   *  is 'nothing' and the Desk Lab enlarges the view, as it always did.
   *  `mirror`: the picture is flipped, so the border and the scan line are drawn where the object appears. */
  async expandGesture(o: { mirror: boolean; hands?: TrackedHand[]; aspect?: number }): Promise<ExpandOutcome> {
    if (this.st.busy || !this.deskCamera) return 'busy';
    if (this.st.stage && !this.st.expanded) { void this.expand(); return 'enlarged'; }
    const aim = o.hands ? framedAim(o.hands, o.aspect) : null;
    if (o.hands && !aim) { this.set({ line: `${NOTHING_FRAMED}.` }); return 'nothing'; }
    return this.lift({ mirror: o.mirror, aim, via: 'frame' });
  }
  /** "Lift what I’m holding" (the button), or the spotted object raised toward the camera. */
  async liftHeld(o: { mirror: boolean; aim?: LiftAim | null; via?: 'button' | 'raise' }): Promise<ExpandOutcome> {
    return this.lift({ mirror: o.mirror, aim: o.aim ?? null, via: o.via ?? 'button' });
  }
  private async lift(o: { mirror: boolean; aim: LiftAim | null; via: 'frame' | 'button' | 'raise' }): Promise<ExpandOutcome> {
    if (this.st.busy || !this.deskCamera) return 'busy';
    const framed = o.aim?.mode === 'framed';
    // The iPhone sees from another angle: it takes a held object's close-up, and is told nothing about where the hand is.
    const gen = this.gen, started = this.now(), cu = framed ? null : this.st.closeUp, lift = this.deps.lift ?? liftObject;
    this.set({ busy: true, spot: null, line: cu && cu.standby !== 'warm' ? GETTING_CLOSE_UP : null, inset: cu ? { dataUri: null, label: cu.label } : null });
    let r: LiftResult = await lift(cu?.id ?? this.deskCamera, cu ? {} : { aim: o.aim }), fellBack = false, line: string | null = null;
    if (gen !== this.gen) return 'busy';
    if (cu && !r.found) {
      // The iPhone sees from another angle, may be out of view of the object, or may be gone: the desk webcam's own still.
      line = 'stillMs' in r ? `${cu.label} didn’t find anything in your hand, so this close-up is from the desk webcam.` : `${cu.label} isn’t connected, so this close-up is from the desk webcam.`;
      fellBack = true; r = await lift(this.deskCamera, { aim: o.aim });
      if (gen !== this.gen) return 'busy';
    }
    const finish = (outcome: ExpandOutcome, patch: Partial<ReplicaState> = {}): ExpandOutcome => {
      const n = liftNumbers(r);
      this.lastLift = { ...(n ?? { stillWidth: 0, stillHeight: 0, hands: 0, stillMs: 0, totalMs: 0, warm: false, camera: '', analyzeMs: null, width: null, height: null, bytes: null }), found: r.found, fellBack, outcome, gestureToReplicaMs: this.now() - started };
      const l = this.lastLift;
      this.record('replica-lift', { found: l.found, fellBack, lifted: outcome === 'lifted', paired: outcome === 'paired', enlarged: outcome === 'enlarged', closeUpChosen: !!cu, framed, aimed: !!o.aim, raised: o.via === 'raise', button: o.via === 'button',
        noClearObject: !r.found && 'stillMs' in r && r.reason === 'no-clear-object', iphone: l.camera === 'continuity' || l.camera === 'desk-view', warm: l.warm,
        stillMs: l.stillMs, analyzeMs: l.analyzeMs ?? -1, totalMs: l.totalMs, gestureToReplicaMs: l.gestureToReplicaMs, stillWidth: l.stillWidth, stillHeight: l.stillHeight, cutoutWidth: l.width ?? -1, cutoutHeight: l.height ?? -1, cutoutBytes: l.bytes ?? -1, hands: l.hands });
      this.set({ busy: false, ...patch }); return outcome;
    };
    if (!r.found) {
      const cameraLine = 'message' in r && r.reason === 'camera-gone' ? 'The camera for close-ups disconnected.' : null;
      // Nothing found: say so (after the Expand gesture the Desk Lab then enlarges the view, as before).
      return finish('nothing', { inset: null, line: cameraLine ?? (framed ? `${NOTHING_FRAMED}.` : o.via === 'raise' ? LOST_SIGHT : `${NOTHING_IN_HAND}.`) });
    }
    const side: ReplicaSide = { png: r.png, dataUri: r.dataUri, width: r.width, height: r.height, sha256: r.sha256 };
    const box = o.mirror && !(cu && !fellBack) ? { ...r.box, x: 1 - r.box.x - r.box.w } : r.box;
    const inset = cu && !fellBack ? { dataUri: r.dataUri, label: cu.label } : null;
    const current = this.st.stage;
    // Flip pairing: a replica is on the stage with one side only, so this lift is its other side.
    if (current && !current.back && !this.st.expanded) {
      this.patchReplica(current.id, { back: side, showing: 'back', closeUp: current.closeUp || !!inset });
      this.moment(current.id, box, 'back'); this.deps.cue?.();
      return finish('paired', { inset, line: line ?? 'That’s the other side. Turn your hand over to flip it.' });
    }
    if (current && this.st.shelf.length >= SHELF_MAX) return finish('nothing', { inset: null, line: SHELF_FULL });
    if (this.st.expanded) this.collapse();
    const rep: Replica = { id: `replica-${++ids}`, front: side, back: null, showing: 'front', x: clamp(box.x + box.w / 2), y: clamp(box.y + box.h / 2), scale: 1, rotation: 0, name: null, notes: null, callouts: [], look: { phase: 'none' }, origin: 'lift', liftedAt: this.now(), closeUp: !!inset };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null });
    this.moment(rep.id, box, 'front'); this.deps.cue?.();
    return finish('lifted', { inset, line });
  }
  private moment(id: string, box: LiftBox, side: 'front' | 'back') {
    if (this.momentTimer) clearTimeout(this.momentTimer);
    this.set({ moment: { id, box, side, at: this.now() } });
    this.momentTimer = setTimeout(() => { this.momentTimer = null; this.set({ moment: null, ...(this.st.expanded ? {} : { inset: null }) }); }, this.deps.momentMs ?? MOMENT_MS);
  }

  /* ── handling with the hands ── */
  /** Every analysed frame while the run is on. Does nothing (and costs nothing) without a replica on the stage. */
  frame(f: HandsFrame & { sourceWidth?: number; sourceHeight?: number }, o: { armed: boolean; mirror: boolean; sensitivity: number }, now = this.now()) {
    if (this.wantStandby) { this.wantStandby = false; void this.warmUp(); }
    const active = o.armed && !!this.st.stage && !this.st.busy;
    // Where the copy is, as shown: a pinch has to start on it to handle it (generously: Ty reaches for it, not at it).
    const rep0 = this.st.stage, copy = rep0 ? { x: this.st.expanded ? 0.5 : rep0.x, y: this.st.expanded ? 0.5 : rep0.y, r: Math.max(0.2, replicaWidth(rep0, this.st.expanded) * 0.9) } : null;
    // Noticing what Ty holds or frames (the border, and the raise that lifts it). Off while a copy is enlarged or handled.
    const watching = o.armed && !!this.deskCamera && !this.st.busy && !this.st.expanded && this.st.mode === null && !this.st.loupe;
    for (const cue of this.watcher.update(f, { active: watching, sensitivity: o.sensitivity, onCopy: copy ? (x, y) => Math.hypot((o.mirror ? 1 - x : x) - copy.x, y - copy.y) <= copy.r : undefined }, now)) this.onCue(cue, o.mirror);
    if (!active && this.st.mode === null && !this.st.loupe) { this.tracker.update(f, { active: false, mirror: o.mirror, sensitivity: o.sensitivity }, now); return; }
    const r = this.tracker.update(f, { active, mirror: o.mirror, sensitivity: o.sensitivity, copy }, now);
    for (const e of r.events) {
      // Recorded once per gesture: when a move, a turn or the loupe begins, and each dock, dismiss and flip.
      const open = e.type === 'move' || e.type === 'rotate' || (e.type === 'loupe' && e.on) ? e.type : null;
      if (open ? this.gestureOpen !== open : e.type !== 'loupe') this.record('replica-gesture', { twoHandsInView: f.hands.length === 2, move: e.type === 'move', rotate: e.type === 'rotate', loupe: e.type === 'loupe', dock: e.type === 'dock', dismiss: e.type === 'dismiss', flip: e.type === 'flip' });
      this.gestureOpen = open;
      this.apply(e);
    }
    if (r.mode === null && !r.events.length) this.gestureOpen = null;
    if (r.mode !== this.st.mode) this.set({ mode: r.mode });
  }
  /** What the watcher noticed. A spot asks LocAI Senses where the object is (no picture is made) and draws its border. */
  private onCue(c: LiftCue, mirror: boolean) {
    const spot = this.st.spot;
    if (c.type === 'lost') { if (spot?.hand === c.hand) this.set({ spot: null }); return; }
    if (c.type === 'follow') { if (spot?.hand === c.hand) this.set({ spot: { ...spot, box: { ...spot.box, x: spot.box.x + (mirror ? -c.dx : c.dx), y: spot.box.y + c.dy } } }); return; }
    if (c.type === 'raise') { if (spot?.hand === c.hand && spot.mode === 'held') void this.liftHeld({ mirror, aim: c.aim, via: 'raise' }); return; }
    if (this.spotting || !this.deskCamera) return;
    const gen = this.gen, camera = this.deskCamera;
    this.spotting = true;
    void (this.deps.spot ?? spotObject)(camera, c.aim).then(r => {
      this.spotting = false;
      if (gen !== this.gen) return;
      this.record('replica-spot', { found: r.found, framed: c.aim.mode === 'framed', ms: r.ms, boxWidth: r.found ? Math.round(r.box.w * 1000) / 1000 : -1, boxHeight: r.found ? Math.round(r.box.h * 1000) / 1000 : -1 });
      if (!r.found) { if (this.st.spot?.hand === c.hand) this.set({ spot: null }); return; }
      if (this.st.busy || this.st.expanded) return;
      this.set({ spot: { hand: c.hand, mode: c.aim.mode, box: mirror ? { ...r.box, x: 1 - r.box.x - r.box.w } : r.box, at: this.now() } });
    }, () => { this.spotting = false; });
  }
  apply(e: ReplicaEvent) {
    const rep = this.st.stage;
    if (!rep) return;
    if (e.type === 'move') this.patchReplica(rep.id, { x: clamp(rep.x + e.dx), y: clamp(rep.y + e.dy) });
    else if (e.type === 'rotate') this.patchReplica(rep.id, { rotation: Math.round(((rep.rotation + e.degrees) % 360) * 10) / 10 });
    else if (e.type === 'loupe') {
      // Pinching a callout on the enlarged copy has TAI say more about it; anywhere else the pinch opens the loupe.
      const callout = e.on && !this.st.loupe ? this.calloutAt(rep, e.x, e.y) : null;
      if (callout) this.sayMore(callout); else this.set({ loupe: e.on ? { x: e.x, y: e.y, ...this.pointOn(rep, e.x, e.y) } : null });
    }
    else if (e.type === 'flip') { if (rep.back) this.patchReplica(rep.id, { showing: rep.showing === 'front' ? 'back' : 'front' }); else this.set({ line: 'Hold the other side up and lift again, then you can flip it.' }); }
    else if (e.type === 'dock') this.dock();
    else if (e.type === 'dismiss') this.dismiss(rep.id);
  }
  /** Where a stage point lands on the replica's picture (0–1 across and down), for the loupe. */
  private pointOn(rep: Replica, x: number, y: number) {
    const a = this.deps.aspect?.() || 16 / 9, side = rep.showing === 'back' && rep.back ? rep.back : rep.front;
    const w = replicaWidth(rep, this.st.expanded), h = w * (side.height / Math.max(1, side.width));
    const cx = this.st.expanded ? 0.5 : rep.x, cy = this.st.expanded ? 0.5 : rep.y;
    const ox = x - cx, oy = (y - cy) / a, t = -rep.rotation * Math.PI / 180;
    return { u: Math.max(0, Math.min(1, 0.5 + (ox * Math.cos(t) - oy * Math.sin(t)) / w)), v: Math.max(0, Math.min(1, 0.5 + (ox * Math.sin(t) + oy * Math.cos(t)) / h)) };
  }
  private calloutAt(rep: Replica, x: number, y: number): string | null {
    if (!this.st.expanded) return null;
    const a = this.deps.aspect?.() || 16 / 9, side = this.side(rep), w = replicaWidth(rep, true), h = w * (side.height / Math.max(1, side.width)) * a;
    const hit = rep.callouts.find((_, i) => { const [sx, sy] = CALLOUT_SLOTS[i % CALLOUT_SLOTS.length]!; return Math.hypot(x - (0.5 + sx * w), (y - (0.5 + sy * h)) / a) <= 0.07; });
    return hit?.id ?? null;
  }
  dock() {
    const rep = this.st.stage;
    if (!rep) return;
    if (this.st.shelf.length >= SHELF_MAX) { this.set({ line: SHELF_FULL }); return; }
    if (this.st.expanded) this.collapse();
    this.set({ stage: null, shelf: [...this.st.shelf, rep], loupe: null, line: null });
  }
  /** Bring a docked replica back to the stage (the one there, if any, takes its place on the shelf). */
  undock(id: string) {
    const rep = this.st.shelf.find(r => r.id === id);
    if (!rep) return;
    if (this.st.expanded) this.collapse();
    const rest = this.st.shelf.filter(r => r.id !== id);
    this.set({ stage: rep, shelf: this.st.stage ? [...rest, this.st.stage] : rest, loupe: null });
  }
  dismiss(id: string) {
    if (this.st.stage?.id === id) { if (this.st.expanded) this.collapse(); this.set({ stage: null, loupe: null, moment: null, inset: null, line: null }); }
    else this.set({ shelf: this.st.shelf.filter(r => r.id !== id) });
  }

  /* ── enlarge: the one moment TAI looks ── */
  async expand() {
    const rep = this.st.stage;
    if (!rep || this.st.expanded) return;
    this.set({ expanded: true, loupe: null, line: null, inset: this.st.closeUp && rep.closeUp ? { dataUri: this.side(rep).dataUri, label: this.st.closeUp.label } : null });
    if (rep.notes && rep.origin === 'kept') return;   // a kept object comes back with the notes it was kept with
    await this.ask(FIRST_QUESTION, true);
  }
  /** Shrink it back. A look that TAI hasn't taken yet is withdrawn. */
  collapse() {
    if (!this.st.expanded) return;
    const rep = this.st.stage;
    this.dropLook();
    this.set({ expanded: false, loupe: null, inset: null });
    if (rep && rep.look.phase === 'looking') this.patchReplica(rep.id, { look: { phase: 'none' } });
    else if (rep && rep.look.phase === 'answered') this.patchReplica(rep.id, { look: { phase: 'answered', listening: false } });
  }
  private side(rep: Replica) { return rep.showing === 'back' && rep.back ? rep.back : rep.front; }
  private dropLook() {
    if (this.lookFor && lookState().operationId === this.lookOp && ['confirming', 'armed'].includes(lookState().phase)) (this.deps.discard ?? discardLook)('owner');
    this.lookFor = null;
  }
  /** One look at the enlarged replica. With `text`, TAI is asked it now; without, the look waits for what Ty says next. */
  async ask(text: string | null, first = false) {
    const rep = this.st.stage;
    if (!rep || !this.st.expanded) return;
    const side = this.side(rep), why = this.tai ? this.tai.unavailable() : 'Start a conversation with TAI and he’ll look at what you enlarge.';
    const fail = (phase: 'unavailable' | 'failed', detail: string) => { if (text) this.patchReplica(rep.id, { look: { phase, detail } }); else this.patchReplica(rep.id, { look: { phase: 'answered', listening: false } }); };
    if (why) { if (text) this.record('replica-look', { sent: false, unavailable: true, expanded: this.st.expanded, first }); return fail('unavailable', why); }
    if (!side.sha256) return fail('unavailable', 'This copy came back from your kept objects, so TAI has the notes he made then.');
    if (text) this.patchReplica(rep.id, { look: { phase: 'looking' } });
    try {
      this.record('replica-look', { sent: true, unavailable: false, expanded: this.st.expanded, first, asked: !!text });
      const capture = await (this.deps.look ?? liftLook)({ sha256: side.sha256, dataUri: side.dataUri, width: side.width, height: side.height, bytes: side.png.length });
      if (this.st.stage?.id !== rep.id || !this.st.expanded) { void discardCapture(capture.imageRef).catch(() => undefined); return; }
      // One look operation, run by the host for the owner (no "Show TAI this image" card): the same path a spoken look takes.
      const operationId = requestLook('camera', text, { direct: true });
      if (!(this.deps.show ?? showCapture)(capture, { targetLabel: 'the object you lifted', operationId })) return fail('failed', 'The close-up expired before TAI could look. Shrink it and enlarge it again.');
      this.lookOp = operationId; this.lookFor = rep.id;
      // With no question of the stage's own, the look waits for Ty's next words, and only words about the object take it.
      await (this.deps.confirm ?? confirmLook)(text ? { question: text } : { accept: asksAboutTheObject });
      if (!text) { this.patchReplica(rep.id, { look: { phase: 'answered', listening: true } }); return; }
      if (first && this.deps.readText) void this.deps.readText(side.dataUri).then(lines => this.addCallouts(rep.id, lines, 'text')).catch(() => undefined);
      await this.tai!.ask(text);
    } catch (e) {
      fail('failed', `TAI couldn’t look: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    }
  }
  /** A callout was pinched or pressed: TAI says more about that part or that text. */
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
      this.patchReplica(id, { notes: answer ? (rep.notes ? `${rep.notes}\n\n${answer}` : answer) : rep.notes, name: rep.name ?? read.name, look: { phase: 'answered', listening: false } });
      this.addCallouts(id, read.parts, 'part');
      // While it stays enlarged, one more look waits for what Ty asks next ("what is this?", "read the label").
      if (this.st.expanded && this.st.stage?.id === id) { const gen = this.gen; setTimeout(() => { if (gen === this.gen && this.st.expanded && this.st.stage?.id === id && !this.lookFor) void this.ask(null); }, this.deps.rearmMs ?? 1200); }
    } else if (s.phase === 'refused' || s.phase === 'failed' || s.phase === 'cancelled' || s.phase === 'discarded') {
      this.lookFor = null;
      if (rep.look.phase === 'looking') this.patchReplica(id, { look: s.phase === 'discarded' || s.phase === 'cancelled' ? { phase: 'none' } : { phase: 'failed', detail: s.detail ?? 'TAI couldn’t look at it.' } });
      else if (rep.look.phase === 'answered') this.patchReplica(id, { look: { phase: 'answered', listening: false } });
    }
  }

  /* ── the seam for keeping objects (Gate 6) ── */
  /** The enlarged replica as something that can be kept: its cut-out (and other side), TAI's name for it and his notes. */
  expandedReplica(): { id: string; front: Uint8Array; back: Uint8Array | null; name: string | null; notes: string | null } | null {
    const r = this.st.expanded ? this.st.stage : null;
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
    const rep: Replica = { id: `replica-${++ids}`, front: { ...side(o.front), width: o.width ?? size.width, height: o.height ?? size.height }, back: o.back ? side(o.back) : null, showing: 'front', x: 0.5, y: 0.5, scale: 1, rotation: 0,
      name: o.name ?? null, notes: o.notes ?? null, callouts: [], look: { phase: 'none' }, origin: 'kept', liftedAt: this.now(), closeUp: false };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null, line: null });
    return rep.id;
  }
}

/** A replica's width as a share of the stage's width. */
export function replicaWidth(r: Replica, expanded: boolean) { return (expanded ? 0.46 : 0.24) * r.scale; }
/** Width and height from a PNG's header (0 when it isn't one). */
export function pngSize(png: Uint8Array): { width: number; height: number } {
  if (png.length < 24 || png[0] !== 0x89 || png[1] !== 0x50) return { width: 0, height: 0 };
  const d = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: d.getUint32(16), height: d.getUint32(20) };
}
