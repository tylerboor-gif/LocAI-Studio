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
//   Look      Enlarging does NOT make TIA look. The enlarged copy's two buttons ("What is this?", "Read the label") are
//             Ty's own explicit ask: the launcher puts that copy's cut-out in the local model's single-use slot
//             (objectLift.liftLook) and it goes down the existing look path (look.ts). Her answer becomes the notes
//             beside the replica; the name and the parts she names become callouts.
//   Nothing is saved. Cut-outs live in this object's memory and go when the run stops (`clear`).
//   Turntable v6.8.8 D1 (it replaces D5 "more sides"). A copy has its at-rest picture and the views guided capture kept,
//             in capture order, in two sets: round (the front, then the views kept while the object was raised and
//             turned) and turned over. The rotate gesture steps through the set that is showing; the flip gesture, or
//             Turn over, goes to the other set; the arrow keys and the previous / next buttons go through every view
//             of both. TIA looks at the view showing.
//   Capture   v6.8.8 D1R, from the hand, BEFORE any copy exists (`startCapture`; v6.8.8.1: frozen, nothing on the
//             page starts it now, Ty 11-24). It is tied to no desk object, no "removed" event and no copy: LocAI Senses follows the hand that
//             holds something and tries views of it (deskLab.deskCapture; DeskMemory.swift decides what is kept: sharp
//             enough, big enough, mostly not hand, different enough). The preview prompts one step at a time (raise
//             it; turn it slowly, all the way round; turn it over) and it advances by itself: from start to end nothing
//             needs a click, a key or a scroll. It ends when the hand holds nothing for CAPTURE_RELEASED_TRIES tries in
//             a row, when the sets are full, or when no new view came for CAPTURE_IDLE_MS. Then the copy is MADE from
//             the kept views (the first is its front) and put on the stage with its turntable; with none kept there is
//             no copy and the preview says why. `discard` (the ✕ on the preview, Escape) ends a capture keeping
//             nothing, or lets the copy on the stage go. A copy lifted by pointing keeps its one picture.
//   Scan      v6.8.8.1 Gate C (`scan`): a 3D copy of a lifted copy, made on this Mac by SHARP from the object's at-rest
//             picture (way b, deskScan.ts). While it runs the copy's `shape` is `scanning` (the preview sweeps and says
//             SCAN_LINE); it becomes `ready` only once the launcher answered with the file, so nothing says a scan is
//             done before the file exists. `cancelScan` (the ✕, Escape) kills it, keeps no file, and the copy stays a
//             photo. A captured or kept copy has no at-rest picture: SET_IT_DOWN. Scratch scans go when the run stops.
// Seam for keeping objects: `expandedReplica()` (front and back PNG bytes, name, notes) and `addReplica()`.
import { noteReplacingCause } from '../floor/replySpeaking';
import { confirmLook, discardCapture, discardLook, lookState, requestLook, showCapture, subscribeLook, type LookState } from './look';
import { liftLook, liftKnownObject, liftRelease, liftStandby, pngDataUri, type LiftBox, type LiftResult } from './objectLift';
import { deskVisionReady } from './deskLook';
import { SWITCH_OFF_LINE, deskSeeAllowed } from './deskSense';
import { ReplicaGestureTracker, type HandsFrame, type ReplicaEvent, type ReplicaMode, type ReplicaReading } from './replicaGestures';
import type { DeskRecords, DeskSideReason } from './deskProtocol';
import { SHELF, SHELF_ROWS } from './replicaShelf';
import { SCAN_CANCELLED, SET_IT_DOWN, SHARP_TILT_DEG, runDeskScan, scanStatus, type ScanOutcome, type ScanStatus } from './deskScan';
import { clampOrientation } from './shapeOrientation';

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
export const LOOKING_LINE = 'TIA is looking at this object.';
export const QUESTIONS = { what: 'What is this object? Say its name first, then name the parts you can see.', label: 'Read the label on this object.' } as const;
const SHELF_FULL = 'The shelf is full. Shove one away to make room.';
/** v6.8.8 D1, the turntable: a copy has at most VIEWS_MAX views: its at-rest picture, up to ROUND_MAX kept while the
 *  object was raised and turned, and up to OVER_MAX kept after it was turned over (LocAI Senses' DESK_CAPTURE_MAX is
 *  their sum). TURN_STEP_DEG of the rotate gesture steps one view. */
export const ROUND_MAX = 8, OVER_MAX = 3, VIEWS_MAX = 1 + ROUND_MAX + OVER_MAX, TURN_STEP_DEG = 25;
/** A capture's prompts, one at a time, short enough to read large on the preview and to be spoken. */
export type CaptureStep = 'raise' | 'round' | 'over';
export const CAPTURE_LINES: Readonly<Record<CaptureStep, string>> = { raise: 'Raise it to the camera.', round: 'Turn it slowly, all the way round.', over: 'Turn it over.' };
/** The prompt until a hand is seen to hold something (no hand is followed yet). */
export const CAPTURE_HOLD_UP = 'Hold it up to the camera.';
export const CAPTURE_START = 'Capture what I’m holding';
export const CAPTURE_STARTED = 'Capture started · set it down or open your hand to finish';
export const CAPTURE_HAND_LOST = 'I lost your hand. Bring it back into the picture.';
export const CAPTURE_DISCARDED = 'Capture discarded. Nothing was kept.';
const CAPTURE_SHELF_FULL = 'The shelf is full. Let a copy go before you capture another.';
/** A capture advances by itself. "Raise it": until the first view is kept (the front). "Turn it round": until the round
 *  set is full, or no new view has been kept for CAPTURE_IDLE_MS. "Turn it over": the same, and then the capture ends. */
export const CAPTURE_IDLE_MS = 12_000;
/** "Raise it" gives up when no view at all has been kept for this long. */
export const CAPTURE_RAISE_IDLE_MS = 30_000;
/** v6.8.8 D1R: after at least one kept view, this many tries in a row in which no hand held anything end the capture
 *  (Ty set it down or opened his hand). A first value. */
export const CAPTURE_RELEASED_TRIES = 3;
/** v6.8.8 D1R: after at least one kept view, no hand in the picture at all for this long ends it too (he set it down and
 *  took his hand away: with no hand there is no try to count). A first value. */
export const CAPTURE_GONE_MS = 6_000;
/** What Ty can do about a try that kept nothing (null: say nothing). */
const CLOSER = 'Too small in the picture. Raise it to the camera.', PICK_OUT = 'I couldn’t pick it out. Hold it over a clear part of the desk.';
export const SIDE_REASON_LINES: Readonly<Record<DeskSideReason, string | null>> = {
  'only-hand': 'I mostly saw your hand. Hold it by the edges.', 'mostly-hand': 'I mostly saw your hand. Hold it by the edges.', 'too-small': CLOSER, sliver: CLOSER, 'crop-too-small': CLOSER,
  'too-big': 'That looked bigger than the object. Hold only the object.', 'no-foreground': PICK_OUT, 'no-mask': PICK_OUT, 'no-picture': null,
  blurry: 'That one was blurred. Hold it still for a moment.', 'same-view': 'That looks like the last view. Turn it a little more.',
  // v6.8.8 D2: what happened, not "your hand": only what was already on the desk was at the hand
  'nothing-new': 'I saw only what was already on the desk there, nothing new in your hand.' };
/** Why a capture ended: no new view for CAPTURE_IDLE_MS (CAPTURE_RAISE_IDLE_MS before the first) / every view it can
 *  hold was kept / the hand held nothing CAPTURE_RELEASED_TRIES tries in a row / no hand in the picture for
 *  CAPTURE_GONE_MS / Ty discarded it / the run stopped. */
export type CaptureEnd = 'idle' | 'full' | 'released' | 'hand-gone' | 'discarded' | 'stopped';
/** A capture from the hand, in progress. It owns its views until it ends: `front` (the first kept), `sides` (round),
 *  `over` (turned over). `number`: this run's captures counted from 1 (what the preview and the records call it);
 *  `sense`: LocAI Senses' own id for it, once known. `why`: why the last try kept nothing (null once a view is kept);
 *  `tried`, `kept`, `missed`: its tries so far. `following`: LocAI Senses follows a hand that holds something;
 *  `handLost`: the followed hand left the picture and is not back. `quietSince`: when this step began or last kept a
 *  view. `notHeld`: tries in a row in which no hand held anything. */
export interface CaptureState { number: number; sense: number | null; step: CaptureStep; why: DeskSideReason | null; since: number; tried: number; kept: number; missed: Partial<Record<DeskSideReason, number>>; by: 'button' | 'key'; quietSince: number;
  front: ReplicaSide | null; sides: ReplicaSide[]; over: ReplicaSide[]; following: boolean; handLost: boolean; lost: number; handsAtStart: number; notHeld: number; notHeldAll: number; followed: boolean }
/** The prompt showing for a capture. */
export const captureLine = (c: Pick<CaptureState, 'step' | 'following'>): string => c.step === 'raise' && !c.following ? CAPTURE_HOLD_UP : CAPTURE_LINES[c.step];
/** The dots under the prompt: views kept in this step's set, and how many are wanted. */
export function captureDots(c: Pick<CaptureState, 'step' | 'sides' | 'over'>): { kept: number; wanted: number } {
  return c.step === 'raise' ? { kept: 0, wanted: 1 } : c.step === 'round' ? { kept: Math.min(c.sides.length, ROUND_MAX), wanted: ROUND_MAX } : { kept: Math.min(c.over.length, OVER_MAX), wanted: OVER_MAX };
}
/** The view a capture kept last (shown small beside the dots), or null before the first. */
export const captureNewest = (c: Pick<CaptureState, 'front' | 'sides' | 'over'>): ReplicaSide | null => c.over[c.over.length - 1] ?? c.sides[c.sides.length - 1] ?? c.front;
/** Why a capture that kept nothing made no copy, in one line. */
export function noCopyLine(c: Pick<CaptureState, 'followed' | 'missed'>): string {
  if (!c.followed) return 'No copy was made: I never saw anything in your hand.';
  const top = (Object.entries(c.missed) as Array<[DeskSideReason, number]>).sort((a, b) => b[1] - a[1])[0]?.[0], line = top ? SIDE_REASON_LINES[top] : null;
  return `No copy was made: no view was kept.${line ? ` ${line}` : ''}`;
}
/** LocAI Senses' ids for captures from the hand are above this (DeskMemory.swift DESK_HELD_ID_MIN): never a desk
 *  object's id (1 on), a pointed object's (100001 on) or a kept view's (200001 on). */
export const CAPTURE_ID_MIN = 300000;
/** What LocAI Senses says about a capture with each analysed frame (HandPoseModule.swift `held`). */
export interface HeldStatus { object: number; following: boolean; lost: number; views: number }
/** One try at a view, as LocAI Senses reports it (deskProtocol DeskSideInfo; only what a capture reads). */
export interface CaptureTry { object: number; side: number; found: boolean; reason?: DeskSideReason | null; held?: boolean; following?: boolean }

export interface ReplicaSide { png: Uint8Array; dataUri: string; width: number; height: number; /** what the launcher knows this cut-out by; null for one put back from keeping */ sha256: string | null }
export interface Callout { id: string; label: string; kind: 'text' | 'part' }
export type ReplicaLook =
  | { phase: 'none' }
  | { phase: 'looking' }                       // the still is on its way to TIA, or she is answering
  | { phase: 'answered' }
  | { phase: 'unavailable' | 'failed'; detail: string };
export interface Replica {
  /** `showing`: which set of the turntable is showing: 'front' the round set, 'back' the turned-over set */
  id: string; front: ReplicaSide; showing: 'front' | 'back';
  /** v6.8.8 D1, the turntable. `sides`: the views kept while the object was raised and turned, in capture order (at
   *  most ROUND_MAX); the round set is [front, ...sides] and `sideIndex` is the one shown in it. `over`: the views
   *  kept after it was turned over (at most OVER_MAX; a kept object's other side is the first), `overIndex` the one
   *  shown. `liftedBy`: how it lifted (null for one captured from the hand or put back from keeping). */
  sides: ReplicaSide[]; sideIndex: number; over: ReplicaSide[]; overIndex: number; liftedBy: LiftVia | null;
  /** With only one view, "the other side" of the copy is that picture mirrored left to right (the flip toggles it). */
  mirrored: boolean;
  /** centre on the stage, 0–1 of its width and height; scale 1 is the resting size; rotation in degrees */
  x: number; y: number; scale: number; rotation: number;
  name: string | null; notes: string | null; callouts: Callout[]; look: ReplicaLook;
  /** `lift`: a copy of a desk object, from its picture at rest. `capture` (v6.8.8 D1R): made from the views of a capture
   *  from the hand. `kept`: put back from a kept object. */
  origin: 'lift' | 'capture' | 'kept'; liftedAt: number;
  /** the desk object it is a copy of (its number tag); null for one captured from the hand or put back from keeping */ objectNumber: number | null;
  /** v6.8.8 D1R: which of this run's captures made it (from 1); absent for any other copy */ captureNumber?: number;
  /** its still came from the close-up camera (the iPhone): that picture is the inset while it is enlarged */ closeUp: boolean;
  /** v6.8.8.1 Gate C: desk memory's id for the object's picture at rest (what a scan reads); absent when it has none */ pictureId?: number | null;
  /** v6.8.8.1 Gate C: its 3D copy, while scanning or once made */ shape?: ReplicaShape;
}
/** v6.8.8.1 Gate D: a 3D copy's orientation in degrees (yaw left/right, pitch up/down, roll in the picture's plane). */
export interface Orientation { yaw: number; pitch: number; roll: number }
/** v6.8.8.1 Gate C: a copy's 3D copy. `scanning`: a scan of it is running (`first`: the model compiles this time).
 *  `ready`: the file exists: a scratch scan (`scan`, its name) or a kept object's shape (`kept`, the object's id). */
export type ReplicaShape =
  | { phase: 'scanning'; first: boolean; since: number }
  | { phase: 'ready'; scan: string | null; kept: string | null; bytes: number; gaussians: number; scannedAt: number; sourceView: 'at-rest'; orientation: Orientation };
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
  /** v6.8.8 D1R: the capture from the hand in progress, or null */
  capture: CaptureState | null;
  /** the capture that last made a copy, said on the preview until the copy is turned, another capture starts or it leaves */
  captured: { replicaId: string; views: number } | null;
  /** v6.8.8 D1R: the camera is running (a run is on and it is not a replayed clip): a capture can be started */
  live: boolean;
  /** v6.8.8 D1R: one line on the preview about the last capture that made no copy (or could not start), until the next starts */
  note: string | null;
}
export type LiftVia = 'pickup' | 'point-hold' | 'button';
export type LiftOutcome = 'lifted' | 'nothing' | 'busy';
/** What the Desk Lab hands over so TIA can look: the conversation's own "say this" and whether she can look right now. */
export interface ReplicaTai { /** null when TIA can look now; otherwise one plain line saying why not */ unavailable(): string | null; ask(text: string): Promise<unknown> | void }
type RecordName = keyof DeskRecords | 'replica-standby' | 'replica-look' | 'desk-orient';
export interface ReplicaStageDeps {
  lift?: typeof liftKnownObject; standby?: typeof liftStandby; release?: typeof liftRelease; look?: typeof liftLook;
  show?: typeof showCapture; confirm?: typeof confirmLook; discard?: typeof discardLook;
  /** Ty's switch "Let TIA see the desk while the Desk Lab is on" (default: the stored setting). */
  allowed?: () => boolean;
  /** Text Apple Vision reads on the cut-out (lines), asked with Ty's first question about an enlarged copy. */
  readText?: (dataUri: string) => Promise<string[]>;
  /** One numbers-and-flags record per standby, lift, first use of a gesture, hold and look (no picture, no text). */
  record?: (event: RecordName, metrics: Record<string, number | boolean>) => void;
  now?: () => number; cue?: () => void; aspect?: () => number; momentMs?: number;
  /** D11: Ty opened his hand and left the copy here (the Desk Lab checks whether that is on TIA: handing it to her). */
  onDrop?: (rep: Replica) => void;
  /** D11: a look at this copy was armed for TIA by `ask` (the Desk Lab flashes, and writes it to TAI Activity). */
  onLook?: (rep: Replica) => void;
  /** v6.8.8 D1R: start or end LocAI Senses' capture from the hand (deskLab.deskCapture). On answers with its id. */
  capture?: (on: boolean) => Promise<{ object?: number } | null | undefined | void> | void;
  /** D1 correction: a capture's step began: its prompt, once (the Desk Lab speaks it when a voice session is on). */
  say?: (text: string, step: CaptureStep) => void;
  /** v6.8.8.1 Gate C: one scan (deskScan.ts runDeskScan) and what the launcher says about SHARP (scanStatus). */
  scan?: (o: { pictureId: number; name: string }, signal: AbortSignal) => Promise<ScanOutcome>;
  scanStatus?: () => Promise<ScanStatus>;
}

const EMPTY: ReplicaState = { stage: null, shelf: [], expanded: false, loupe: null, mode: 'free', moment: null, busy: false, line: null, inset: null, closeUp: null, shelfHover: null, capture: null, captured: null, live: false, note: null };
const NO_GESTURE = { grab: false, grabPinch: false, grabFist: false, move: false, turn: false, twoHand: false, resize: false, enlarged: false, drop: false, dock: false, shovePush: false, shoveSwipe: false, hover: false, flip: false, fromShelf: false };
const clamp = (n: number, lo = 0.04, hi = 0.96) => Math.max(lo, Math.min(hi, n));
/** The set of a copy's turntable that is showing, in capture order: the round set (the front first), or the turned-over set. */
export const replicaViews = (r: Replica): ReplicaSide[] => r.showing === 'back' && r.over.length ? r.over : [r.front, ...r.sides];
/** The view of a copy shown now (what Ty sees, and what TIA looks at). */
export const shownSide = (r: Replica): ReplicaSide => (r.showing === 'back' && r.over.length ? r.over[r.overIndex] : [r.front, ...r.sides][r.sideIndex]) ?? r.front;
/** Where the turntable is: view `index` (from 1) of `of` in the set showing, `over` when that is the turned-over set, and how many views the copy has in all. */
export function turntableOf(r: Replica): { index: number; of: number; over: boolean; views: number; hasOver: boolean } {
  const over = r.showing === 'back' && r.over.length > 0;
  return { index: 1 + (over ? Math.min(r.overIndex, r.over.length - 1) : Math.min(r.sideIndex, r.sides.length)), of: over ? r.over.length : 1 + r.sides.length, over, views: 1 + r.sides.length + r.over.length, hasOver: r.over.length > 0 };
}
/** One plain line for the stage: how many views and which one. */
export function turntableLine(r: Replica): string {
  const t = turntableOf(r);
  if (t.views === 1) return 'One view';
  return `View ${t.index} of ${t.of}${t.over ? ' · turned over' : ''}${t.hasOver ? ` · ${t.views} views in all` : ''}`;
}
let ids = 0;

/** TIA's first answer → a short name and the parts she names. Lenient: no name is better than a wrong one. */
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
  /** degrees of the rotate gesture not yet spent on a step of the turntable */
  private turnCarry = 0;
  /** v6.8.8 D1R: captures started in this run; the highest LocAI Senses id of a capture that has ended (a late try of
   *  an ended capture is never counted for the next); hands in the last frame; since when no hand has been in view. */
  private captures = 0; private endedSense = CAPTURE_ID_MIN; private lastHands = 0; private goneSince: number | null = null;

  private lookOp = 0;
  private lookFor: string | null = null;   // the replica the current look operation belongs to
  private unsubLook: (() => void) | null = null;
  private gen = 0;
  private grab: { at: number; shape: 'pinch' | 'fist'; held: number; missed: number; seen: Set<string> } | null = null;
  private hoverAt = -Infinity;
  /** v6.8.8.1 Gate C: the scan running (one at a time), by the copy it belongs to */
  private scanning: { id: string; ac: AbortController } | null = null;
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
  runStarted(deskCamera: string, closeUp: { id: string; label: string } | null, standby: 'warm' | 'on-demand' = 'on-demand', camera = true) {
    this.deskCamera = deskCamera; this.gen++; this.captures = 0; this.endedSense = CAPTURE_ID_MIN; this.lastHands = 0; this.goneSince = null;
    this.unsubLook ??= subscribeLook(s => this.onLook(s));
    if (!closeUp || closeUp.id === deskCamera) { this.set({ closeUp: null, live: camera }); return; }
    this.set({ live: camera, closeUp: { ...closeUp, standby: standby === 'warm' ? 'off' : 'on-demand' } });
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
    this.endCapture('stopped');
    this.cancelScan();
    this.gen++; this.deskCamera = null; this.wantStandby = false;
    if (this.st.closeUp) void (this.deps.release ?? liftRelease)();
    this.dropLook(); this.unsubLook?.(); this.unsubLook = null;
    if (this.momentTimer) clearTimeout(this.momentTimer); this.momentTimer = null;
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
    const rep: Replica = { id: `replica-${++ids}`, front: side, showing: 'front', sides: [], sideIndex: 0, over: [], overIndex: 0, liftedBy: via, mirrored: false, x: clamp(box.x + box.w / 2), y: clamp(box.y + box.h / 2), scale: 1, rotation: 0, name: o.name, notes: null, callouts: [], look: { phase: 'none' }, origin: 'lift', liftedAt: this.now(), closeUp: false, objectNumber: o.number, pictureId: o.pictureId };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null });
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
  frame(f: HandsFrame & { held?: HeldStatus }, o: { armed: boolean; mirror: boolean; sensitivity: number; aspect?: number; away?: { x: number; y: number } }, now = this.now()) {
    if (this.wantStandby) { this.wantStandby = false; void this.warmUp(); }
    this.lastHands = f.hands.length;
    this.captureTick(now, f.held);
    // Active with a copy on the stage, or with one on the shelf (a hand may close over it to bring it back).
    // Not during a capture: the hand in view then holds the real object, closed. Read as handling, it would grab,
    // turn or shove a copy away.
    const rep0 = this.st.stage, active = o.armed && (!!rep0 || this.st.shelf.length > 0) && !this.st.busy && !this.st.capture;
    // Where the copy is, as shown, and how far a hand may be from its middle and still be "on" it (generous: Ty reaches for it).
    const copy = rep0 ? { x: this.st.expanded ? 0.5 : rep0.x, y: this.st.expanded ? 0.5 : rep0.y, r: Math.max(0.14, replicaWidth(rep0, this.st.expanded) * 0.75) } : null;
    const r = this.tracker.update(f, { active, mirror: o.mirror, sensitivity: o.sensitivity, copy, aspect: o.aspect, away: o.away, shelf: this.st.shelf.length }, now);
    this.cursor = r.cursor;
    // v6.8.8 D2: every open-hand move that started on the copy, fired or not (numbers only)
    for (const t of r.shoves) this.record('desk-shove', { fired: t.fired !== null, push: t.fired === 'push', swipe: t.fired === 'swipe', distance: t.distance, speed: t.speed, angle: t.angle, stayedOpen: t.stayedOpen, notOpen: t.notOpen,
      failedDistance: t.failed === 'distance', failedSpeed: t.failed === 'speed', failedDirection: t.failed === 'direction', failedNotOpen: t.failed === 'not-open', awayFromHands: t.awayFromHands, awayVsCornersDeg: t.awayVsCornersDeg });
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
      // v6.8.8 D2: how it was let go: the hand read open, or not seen for HOLD_LOST_MS (`whileClosed`: its last reading was closed)
      if (g) this.record('desk-hold', { pinch: g.shape === 'pinch', fist: g.shape === 'fist', held: r.hold[g.shape].held - g.held, missed: r.hold[g.shape].missed - g.missed, ms: Math.round(now - g.at),
        dock: e.type === 'dock', byOpen: e.type === 'drop' && e.by === 'open', byLost: e.type === 'drop' && e.by === 'lost', whileClosed: e.type === 'drop' && e.by === 'lost' && e.closed === true });
      this.grab = null;
    }
    this.apply(e, 'gesture');
    if (e.type === 'drop' && this.st.stage) { try { this.deps.onDrop?.(this.st.stage); } catch { /* handing over never breaks handling */ } }
  }
  /** `by`: the hands did it, or a button (the mouse). `step`: the turntable's Previous / Next view buttons. */
  apply(e: Exclude<ReplicaEvent, { type: 'unshelve' }> | { type: 'loupe'; on: boolean } | { type: 'step'; dir: 1 | -1 }, by: 'gesture' | 'button' = 'button') {
    const rep = this.st.stage;
    if (!rep) return;
    if (e.type === 'move') { if (!this.st.expanded) this.patchReplica(rep.id, { x: clamp(rep.x + e.dx), y: clamp(rep.y + e.dy) }); }
    else if (e.type === 'step') this.step(rep, e.dir, by, true);
    else if (e.type === 'rotate' && rep.shape?.phase === 'ready') {
      // v6.8.8.1 D2: a 3D copy turns in 3D: one hand's twist is yaw, a turn of both hands is roll (pitch is ticker-only).
      // At the limit a hand turn stops there; it never wraps.
      this.setOrientation(rep.id, o => e.twoHands ? { ...o, roll: o.roll + e.degrees } : { ...o, yaw: o.yaw + e.degrees }, 'hand');
    }
    else if (e.type === 'rotate') {
      // The turntable: with more than one view in the set showing, turning steps through them (TURN_STEP_DEG a view);
      // a copy with one view turns in the plane, as it always did.
      if (replicaViews(rep).length > 1) {
        this.turnCarry += e.degrees;
        while (Math.abs(this.turnCarry) >= TURN_STEP_DEG) { const dir = this.turnCarry > 0 ? 1 : -1; this.turnCarry -= dir * TURN_STEP_DEG; const now = this.st.stage; if (now) this.step(now, dir, by); }
      } else this.patchReplica(rep.id, { rotation: Math.round(((rep.rotation + e.degrees) % 360) * 10) / 10 });
    }
    else if (e.type === 'scale') this.resize(rep, rep.scale * e.factor);
    else if (e.type === 'loupe') this.set({ loupe: e.on ? { x: this.st.expanded ? 0.5 : rep.x, y: this.st.expanded ? 0.5 : rep.y, u: 0.5, v: 0.5 } : null });
    else if (e.type === 'flip' && rep.shape?.phase === 'ready') { /* v6.8.8.1 D2: a 3D copy has no back to show: no flip, no turn over */ }
    else if (e.type === 'flip') {   // the turned-over set and back; with none, the picture's mirror image stands in for the other side
      this.turnCarry = 0;
      if (this.st.captured) this.set({ captured: null });
      if (rep.over.length) { this.patchReplica(rep.id, { showing: rep.showing === 'back' ? 'front' : 'back', mirrored: false }); this.recordTurn(rep.id, by, true); }
      else this.patchReplica(rep.id, { mirrored: !rep.mirrored });
    }
    else if (e.type === 'dock') this.dock();
    else if (e.type === 'dismiss') this.dismiss(rep.id);
  }
  /** One step of the turntable. The rotate gesture goes round and round the set that is showing. `through` (v6.8.8
   *  D1R: the arrow keys and the previous / next buttons): every view in turn, the round set and then the turned-over
   *  set, so all of them can be reached without a gesture. */
  private step(rep: Replica, dir: 1 | -1, by: 'gesture' | 'button', through = false) {
    if (through && rep.over.length) {
      const round = 1 + rep.sides.length, all = round + rep.over.length, wasOver = rep.showing === 'back';
      const to = ((wasOver ? round + Math.min(rep.overIndex, rep.over.length - 1) : Math.min(rep.sideIndex, rep.sides.length)) + dir + all) % all, over = to >= round;
      if (this.st.captured) this.set({ captured: null });
      this.turnCarry = 0;
      this.patchReplica(rep.id, over ? { showing: 'back', overIndex: to - round, mirrored: false } : { showing: 'front', sideIndex: to, mirrored: false });
      this.recordTurn(rep.id, by, over !== wasOver);
      return;
    }
    const n = replicaViews(rep).length;
    if (n < 2) return;
    if (this.st.captured) this.set({ captured: null });
    if (rep.showing === 'back' && rep.over.length) this.patchReplica(rep.id, { overIndex: (rep.overIndex + dir + n) % n, mirrored: false });
    else this.patchReplica(rep.id, { sideIndex: (rep.sideIndex + dir + n) % n, mirrored: false });
    this.recordTurn(rep.id, by, false);
  }
  /** One `desk-turntable` row: where the turntable is after a step or a turn-over (numbers and flags only). */
  private recordTurn(id: string, by: 'gesture' | 'button', flip: boolean) {
    const r = [this.st.stage, ...this.st.shelf].find(x => x?.id === id);
    if (!r) return;
    const t = turntableOf(r);
    this.record('desk-turntable', { number: r.captureNumber ?? r.objectNumber ?? -1, index: t.index, of: t.of, views: t.views, over: t.over, flip, byGesture: by === 'gesture', byButton: by === 'button', kept: r.origin === 'kept', captured: r.origin === 'capture' });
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
    this.set({ stage: null, shelf: [...this.st.shelf, rep], loupe: null, line: null, captured: null });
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
    if (this.scanning?.id === id) this.cancelScan();
    if (this.st.stage?.id === id) { if (this.st.expanded) this.collapse(); this.set({ stage: null, loupe: null, moment: null, inset: null, line: null, captured: null }); }
    else this.set({ shelf: this.st.shelf.filter(r => r.id !== id) });
  }

  /* ── enlarge: for Ty to see. TIA does not look unless Ty asks with one of the panel's buttons. ── */
  expand() {
    const rep = this.st.stage;
    if (!rep || this.st.expanded) return;
    if (rep.scale < ENLARGE_AT) this.patchReplica(rep.id, { scale: ENLARGE_AT });
    this.set({ expanded: true, loupe: null, line: null });
  }
  /** Shrink it back. A look that TIA hasn't taken yet is withdrawn. */
  collapse() {
    if (!this.st.expanded) return;
    const rep = this.st.stage;
    this.dropLook();
    this.set({ expanded: false, loupe: null, inset: null });
    if (rep) this.patchReplica(rep.id, { scale: 1, ...(rep.look.phase === 'looking' ? { look: { phase: 'none' as const } } : {}) });
  }
  private side(rep: Replica) { return shownSide(rep); }

  /* ── scan (v6.8.8.1 Gate C) ── */
  /** Is a scan running (on any copy)? */
  get scanRunning(): boolean { return !!this.scanning; }
  /** Scan a copy (the one on the stage unless `id` names one on the shelf). One at a time. Resolves when it ends:
   *  `ready` (the file exists), `failed` (the copy's line says why, in plain words), `cancelled`, or `nothing` (no copy,
   *  or it has no picture at rest) / `busy` (a scan is running). */
  async scan(id?: string): Promise<'ready' | 'failed' | 'cancelled' | 'nothing' | 'busy'> {
    const rep = id ? [this.st.stage, ...this.st.shelf].find(r => r?.id === id) ?? null : this.st.stage;
    if (!rep) return 'nothing';
    if (this.scanning) { this.set({ line: 'A scan is running. Wait for it, or press ✕ to cancel it.' }); return 'busy'; }
    if (rep.origin !== 'lift' || rep.pictureId == null) { this.set({ line: SET_IT_DOWN }); return 'nothing'; }
    const gen = this.gen, ac = new AbortController(), name = rep.name ?? (rep.objectNumber != null ? `object ${rep.objectNumber}` : 'the object');
    this.scanning = { id: rep.id, ac };
    const before = rep.shape;
    this.patchReplica(rep.id, { shape: { phase: 'scanning', first: false, since: this.now() } });
    this.set({ line: null });
    // the status line says how long: the first scan after the setup command compiles the model (up to a minute)
    void (this.deps.scanStatus ?? scanStatus)().then(st => { if (this.scanning?.ac === ac && !st.compiled && st.installed) this.patchReplica(rep.id, { shape: { phase: 'scanning', first: true, since: this.now() } }); }).catch(() => undefined);
    let r: ScanOutcome;
    try { r = await (this.deps.scan ?? runDeskScan)({ pictureId: rep.pictureId, name }, ac.signal); }
    catch { r = { ok: false, code: 'runner-failed', reason: 'The scanner failed.' }; }
    if (this.scanning?.ac === ac) this.scanning = null;
    if (gen !== this.gen) return 'cancelled';
    const still = [this.st.stage, ...this.st.shelf].some(x => x?.id === rep.id);
    if (!still) return ac.signal.aborted ? 'cancelled' : r.ok ? 'ready' : 'failed';
    if (r.ok && !ac.signal.aborted) {
      this.patchReplica(rep.id, { shape: { phase: 'ready', scan: r.file, kept: null, bytes: r.bytes, gaussians: r.gaussians, scannedAt: r.scannedAt, sourceView: 'at-rest', orientation: before?.phase === 'ready' ? before.orientation : { yaw: 0, pitch: 0, roll: 0 } } });
      return 'ready';
    }
    // not made: the copy stays as it was (a photo, or the 3D copy it already had)
    this.patchReplica(rep.id, { shape: before?.phase === 'ready' ? before : undefined });
    const cancelled = ac.signal.aborted || (!r.ok && r.code === 'cancelled');
    this.set({ line: cancelled ? SCAN_CANCELLED : !r.ok && (r.code === 'no-picture' || r.code === 'no-context') ? SET_IT_DOWN : `Scan didn’t finish: ${r.ok ? 'it was cancelled.' : r.reason}` });
    return cancelled ? 'cancelled' : 'failed';
  }
  /** Cancel the running scan: the scanner is killed and no file is kept. False when none was running. */
  cancelScan(): boolean {
    const s = this.scanning;
    if (!s) return false;
    this.scanning = null; s.ac.abort();
    return true;
  }
  /** v6.8.8.1 D2: the one way a 3D copy's orientation changes. Every input (a ticker, the mouse, the arrow keys, a hand
   *  turn) comes through here and is clamped by clampOrientation: yaw and pitch within ±SHARP_TILT_DEG, roll free. The
   *  tickers and the 3D layer only read the result. Returns the orientation now (null: no such 3D copy). */
  setOrientation(id: string, change: Partial<Orientation> | ((o: Orientation) => Orientation), by: 'ticker' | 'hand' | 'key' | 'mouse' = 'ticker'): Orientation | null {
    const rep = [this.st.stage, ...this.st.shelf].find(r => r?.id === id), sh = rep?.shape;
    if (!rep || sh?.phase !== 'ready') return null;
    const next = clampOrientation(typeof change === 'function' ? change(sh.orientation) : { ...sh.orientation, ...change });
    const o = sh.orientation;
    if (next.yaw !== o.yaw || next.pitch !== o.pitch || next.roll !== o.roll) {
      this.patchReplica(id, { shape: { ...sh, orientation: next } });
      if (!this.orientedBy.has(`${id}:${by}`)) {   // one row per copy and kind of input (numbers only)
        this.orientedBy.add(`${id}:${by}`); this.record('desk-orient', { byTicker: by === 'ticker', byHand: by === 'hand', byKey: by === 'key', byMouse: by === 'mouse', yaw: next.yaw, pitch: next.pitch, roll: next.roll, atLimit: Math.abs(next.yaw) >= SHARP_TILT_DEG || Math.abs(next.pitch) >= SHARP_TILT_DEG }); }
    }
    return next;
  }
  private orientedBy = new Set<string>();
  /** Keeping moved this copy's scan into its kept object (objects.mjs): it is drawn from there from now on. */
  shapeKept(id: string, objectId: string) {
    const rep = [this.st.stage, ...this.st.shelf].find(r => r?.id === id), sh = rep?.shape;
    if (sh?.phase === 'ready') this.patchReplica(id, { shape: { ...sh, scan: null, kept: objectId } });
  }

  /* ── capture from the hand (v6.8.8 D1R) ── */
  /** Start a capture of what Ty is holding. Nothing has to be selected, lifted or enlarged: it is tied to no desk object
   *  and no copy. LocAI Senses starts following the hand that holds something and trying views of it; the preview
   *  prompts one step at a time. False when one cannot start (the camera is not running, one is on already, or the
   *  stage and the shelf are both full: then the preview says so). */
  startCapture(by: 'button' | 'key' = 'button'): boolean {
    if (!this.st.live || this.st.capture || this.st.busy) return false;
    if (this.st.stage && this.st.shelf.length >= SHELF_MAX) { this.set({ note: CAPTURE_SHELF_FULL }); return false; }
    if (this.st.expanded) this.collapse();   // an enlarged copy would cover the hand
    const now = this.now(), number = ++this.captures, gen = this.gen;
    const c: CaptureState = { number, sense: null, step: 'raise', why: null, since: now, tried: 0, kept: 0, missed: {}, by, quietSince: now, front: null, sides: [], over: [],
      following: false, handLost: false, lost: 0, handsAtStart: this.lastHands, notHeld: 0, notHeldAll: 0, followed: false };
    this.goneSince = null;
    this.set({ capture: c, captured: null, note: null, line: null, loupe: null });
    // LocAI Senses answers with its own id for this capture: tries are counted for it by that id
    void Promise.resolve(this.deps.capture?.(true)).then(r => {
      const object = r && typeof r.object === 'number' ? r.object : 0, now = this.st.capture;
      if (gen !== this.gen || object <= 0) return;
      if (now && now.number === number) { if (now.sense == null) this.set({ capture: { ...now, sense: object } }); }
      else this.endedSense = Math.max(this.endedSense, object);
    }).catch(() => undefined);
    this.sayStep(c);
    return true;
  }
  private sayStep(c: CaptureState) { try { this.deps.say?.(captureLine(c), c.step); } catch { /* a spoken prompt never breaks a capture */ } }
  /** The capture a try or a status from LocAI Senses belongs to: the one that is on, when the id is its own (or, before
   *  LocAI Senses' answer is in, newer than every capture that has ended: then it is taken as its own). */
  private captureFor(object: number): CaptureState | null {
    const c = this.st.capture;
    if (!c || !(c.sense == null ? object > this.endedSense : object === c.sense)) return null;
    if (c.sense != null) return c;
    const known = { ...c, sense: object };
    this.set({ capture: known });
    return known;
  }
  /** Every analysed frame. What LocAI Senses says about the followed hand goes to the preview; a step with no new view
   *  for CAPTURE_IDLE_MS moves on by itself ("Turn it round" to "Turn it over"; after "Turn it over" the capture ends);
   *  "Raise it" waits for its first view, CAPTURE_RAISE_IDLE_MS at most; with a view kept and no hand in the picture
   *  for CAPTURE_GONE_MS it ends. */
  private captureTick(now: number, held?: HeldStatus) {
    let c = this.st.capture;
    if (!c) return;
    if (held) {
      const mine = this.captureFor(held.object);
      if (mine) {
        c = mine;
        const handLost = !held.following && (c.handLost || held.lost > c.lost);
        if (held.following !== c.following || handLost !== c.handLost || held.lost !== c.lost) { c = { ...c, following: held.following, followed: c.followed || held.following, handLost, lost: held.lost }; this.set({ capture: c }); }
      }
    }
    this.goneSince = this.lastHands > 0 ? null : this.goneSince ?? now;
    if (c.kept > 0 && this.goneSince != null && now - this.goneSince >= CAPTURE_GONE_MS) { this.endCapture('hand-gone'); return; }
    if (now - c.quietSince < (c.step === 'raise' ? CAPTURE_RAISE_IDLE_MS : CAPTURE_IDLE_MS)) return;
    if (c.step === 'round') this.toStep(c, 'over', now); else this.endCapture('idle');
  }
  private toStep(c: CaptureState, step: CaptureStep, now: number) {
    const next: CaptureState = { ...c, step, why: null, quietSince: now };
    this.set({ capture: next });
    this.sayStep(next);
  }
  /** The capture ends: LocAI Senses stops trying, one `desk-capture` row says what it kept and why not, and, with at
   *  least one view kept (and not discarded), the copy is made from the views and put on the stage with its turntable;
   *  the copy there, if any, moves to the shelf. With none kept there is no copy and the preview says why. */
  endCapture(why: CaptureEnd = 'idle') {
    const c = this.st.capture;
    if (!c) return;
    if (c.sense != null) this.endedSense = Math.max(this.endedSense, c.sense);
    void Promise.resolve(this.deps.capture?.(false)).catch(() => undefined);
    // v6.8.8 D2: the hand that held the real object is still in view, often closed: it cannot grab, move or shove the
    // new copy (or a shelf copy) until it has been read open once or has left the picture
    if (why !== 'stopped') this.tracker.holdOff();
    const front = why === 'discarded' || why === 'stopped' ? null : c.front, m = (k: DeskSideReason) => c.missed[k] ?? 0, views = c.front ? 1 + c.sides.length + c.over.length : 0;
    if (front) {
      const current = this.st.stage;
      const rep: Replica = { id: `replica-${++ids}`, front, showing: 'front', sides: c.sides, sideIndex: 0, over: c.over, overIndex: 0, liftedBy: null, mirrored: false, x: 0.5, y: 0.55, scale: 1, rotation: 0,
        name: null, notes: null, callouts: [], look: { phase: 'none' }, origin: 'capture', liftedAt: this.now(), closeUp: false, objectNumber: null, captureNumber: c.number };
      this.turnCarry = 0;
      this.set({ capture: null, stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, captured: { replicaId: rep.id, views }, note: null, loupe: null, line: null });
      this.deps.cue?.();
    } else this.set({ capture: null, captured: null, note: why === 'stopped' ? null : why === 'discarded' ? CAPTURE_DISCARDED : noCopyLine(c) });
    this.record('desk-capture', { number: c.number, views, round: c.sides.length, over: c.over.length, tried: c.tried, kept: c.kept, ms: Math.round(this.now() - c.since), copy: !!front,
      byButton: c.by === 'button', byKey: c.by === 'key', idle: why === 'idle', full: why === 'full', released: why === 'released', handGone: why === 'hand-gone', discarded: why === 'discarded', stopped: why === 'stopped',
      handsAtStart: c.handsAtStart, followed: c.followed, lost: c.lost, notHeld: c.notHeldAll,
      noForeground: m('no-foreground'), onlyHand: m('only-hand'), mostlyHand: m('mostly-hand'), tooSmall: m('too-small') + m('crop-too-small') + m('sliver'), tooBig: m('too-big'), blurry: m('blurry'), sameView: m('same-view'), noMask: m('no-mask') + m('no-picture'), nothingNew: m('nothing-new') });
  }
  /** Discard, always on the preview (the ✕, Escape): a capture in progress ends and keeps nothing; otherwise the copy on
   *  the stage is let go (the same as "Let it go"). False when there was neither. */
  discard(): boolean {
    if (this.st.capture) { this.endCapture('discarded'); return true; }
    const rep = this.st.stage;
    if (!rep) return false;
    if (this.scanning?.id === rep.id) return this.cancelScan();   // v6.8.8.1 C4: the ✕ or Escape cancels a scan; the copy stays a photo
    this.dismiss(rep.id);
    return true;
  }
  /** LocAI Senses kept a view of what the hand holds (`side`: the id its picture is held under). While that capture is
   *  on, it becomes the capture's front (the first), joins the round set, or the turned-over set once the prompt is
   *  "Turn it over". Returns the capture's views now and whether it went to the turned-over set, or null when it was not
   *  added (not this capture's, the set is full, or the picture could not be fetched). */
  async addView(t: CaptureTry): Promise<{ views: number; over: boolean; number: number } | null> {
    const gen = this.gen, c0 = this.captureFor(t.object);
    if (!c0) return null;
    const r = await (this.deps.lift ?? liftKnownObject)(t.side);
    const c = this.st.capture;
    if (gen !== this.gen || !c || c.number !== c0.number || !r.found) return null;
    const view: ReplicaSide = { png: r.png, dataUri: r.dataUri, width: r.width, height: r.height, sha256: r.sha256 }, over = !!c.front && c.step === 'over';
    if (c.front && (over ? c.over.length >= OVER_MAX : c.sides.length >= ROUND_MAX)) return null;
    // a kept view restarts the step's quiet time; the first one is the front and moves "Raise it" on to "Turn it round", a full round set to "Turn it over"
    const at = this.now();
    this.goneSince = null;   // a view was just kept: a hand was there
    const next: CaptureState = { ...c, ...(!c.front ? { front: view } : over ? { over: [...c.over, view] } : { sides: [...c.sides, view] }), tried: c.tried + 1, kept: c.kept + 1, why: null, quietSince: at, notHeld: 0, following: true, followed: true, handLost: false };
    this.set({ capture: next });
    const views = 1 + next.sides.length + next.over.length;
    if (next.over.length >= OVER_MAX) this.endCapture('full');
    else if (!over && next.sides.length >= ROUND_MAX) this.toStep(next, 'over', at);
    else if (c.step === 'raise') this.toStep(next, 'round', at);
    return { views, over, number: c.number };
  }
  /** A try kept nothing: the preview says why. After a view was kept, CAPTURE_RELEASED_TRIES tries in a row in which
   *  no hand held anything end the capture (Ty set it down or opened his hand). Returns the capture's number, or null
   *  when the try was not this capture's. */
  viewMissed(t: CaptureTry): number | null {
    const c = this.captureFor(t.object);
    if (!c) return null;
    const why = t.reason ?? null, empty = t.held === false, notHeld = empty ? c.notHeld + 1 : 0;
    const following = t.following ?? c.following;
    this.set({ capture: { ...c, tried: c.tried + 1, why, missed: why ? { ...c.missed, [why]: (c.missed[why] ?? 0) + 1 } : c.missed, notHeld, notHeldAll: c.notHeldAll + (empty ? 1 : 0), following, followed: c.followed || following || t.held === true } });
    if (c.kept > 0 && notHeld >= CAPTURE_RELEASED_TRIES) this.endCapture('released');
    return c.number;
  }
  /** Is this a try of the capture that is on? (Its number, or null.) */
  captureOf(object: number): number | null { return this.captureFor(object)?.number ?? null; }
  /** The views a capture has so far (0 with none on). */
  captureViews(): number { const c = this.st.capture; return c?.front ? 1 + c.sides.length + c.over.length : 0; }
  private dropLook() {
    if (this.lookFor && lookState().operationId === this.lookOp && ['confirming', 'armed'].includes(lookState().phase)) (this.deps.discard ?? discardLook)('owner');
    this.lookFor = null;
  }
  /** Ty asks TIA about the enlarged replica (one of the panel's buttons, or a callout): one look, with that question. */
  async ask(text: string) {
    const rep = this.st.stage;
    if (!rep || !this.st.expanded) return;
    const side = this.side(rep), why = this.tai ? this.tai.unavailable() : 'Start a conversation with TIA and she can look at it.', first = !rep.notes;
    const fail = (phase: 'unavailable' | 'failed', detail: string) => this.patchReplica(rep.id, { look: { phase, detail } });
    // v6.8.8 U3 (3a). Cause: only the panel's buttons checked Ty's switch (DeskLab.tsx onAsk); a callout pressed on an
    // enlarged copy (sayMore) came straight here and looked with the switch off. The check is here now, for every caller.
    if (!(this.deps.allowed ?? deskSeeAllowed)()) { this.record('replica-look', { sent: false, unavailable: true, expanded: this.st.expanded, first, asked: true }); return fail('unavailable', SWITCH_OFF_LINE); }
    if (why) { this.record('replica-look', { sent: false, unavailable: true, expanded: this.st.expanded, first, asked: true }); return fail('unavailable', why); }
    if (!side.sha256) return fail('unavailable', 'This copy came back from your kept objects, so TIA has the notes she made then.');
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
      if (!(this.deps.show ?? showCapture)(capture, { targetLabel: 'the object you lifted', operationId })) return fail('failed', 'The picture expired before TIA could look. Ask again.');
      this.lookOp = operationId; this.lookFor = rep.id;
      await (this.deps.confirm ?? confirmLook)({ question: text });
      try { this.deps.onLook?.(rep); } catch { /* a record never breaks the look */ }
      if (first && this.deps.readText) void this.deps.readText(side.dataUri).then(lines => this.addCallouts(rep.id, lines, 'text')).catch(() => undefined);
      noteReplacingCause('desk-event');   // v6.8.7.4 D0 (D1.7: nothing while a reply is speaking; the ask waits for it)
      await this.tai!.ask(text);
    } catch (e) {
      fail('failed', `TIA couldn’t look: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
    }
  }
  /** A callout was pressed: TIA says more about that part or that text. */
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
  /** The look path's own state: TIA's answer (or why not) for the look this stage started. */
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
      if (rep.look.phase === 'looking') this.patchReplica(id, { look: s.phase === 'discarded' || s.phase === 'cancelled' ? { phase: 'none' } : { phase: 'failed', detail: s.detail ?? 'TIA couldn’t look at it.' } });
    }
  }

  /* ── the seam for keeping objects (Gate 6) ── */
  /** The enlarged replica as something that can be kept: its cut-out (and other side), TIA's name for it and her notes. */
  expandedReplica(): { id: string; front: Uint8Array; views: Array<{ png: Uint8Array; over: boolean }>; name: string | null; notes: string | null; shape: ReplicaShape | null } | null {
    const r = this.st.stage;
    return r ? { id: r.id, front: r.front.png, views: turntableViews(r), name: r.name, notes: r.notes, shape: r.shape ?? null } : null;
  }
  /** The name a copy was kept under (Gate 6): the stage shows it and "keep ⟨name⟩" / "show me my ⟨name⟩" use it. */
  setName(id: string, name: string) { if ([this.st.stage, ...this.st.shelf].some(r => r?.id === id)) this.patchReplica(id, { name }); }
  /** Put a kept object on the stage (PNG bytes with transparency), with its turntable: `views` in capture order, each
   *  in the round or the turned-over set (`back`: an object kept before the turntable had one other side; it is the
   *  first of the turned-over set). The replica there, if any, moves to the shelf. Returns its id, or null when the shelf is full. */
  addReplica(o: { front: Uint8Array; back?: Uint8Array | null; views?: Array<{ png: Uint8Array; over: boolean }>; name?: string | null; notes?: string | null; width?: number; height?: number;
    /** v6.8.8.1 C5: the kept object's 3D copy (its id names the file the stage draws) */ shape?: { kept: string; bytes: number; gaussians: number; scannedAt: number } | null }): string | null {
    const current = this.st.stage;
    if (current && this.st.shelf.length >= SHELF_MAX) { this.set({ line: SHELF_FULL }); return null; }
    if (this.st.expanded) this.collapse();
    const size = pngSize(o.front), side = (png: Uint8Array): ReplicaSide => { const s = pngSize(png); return { png, dataUri: pngDataUri(png), width: s.width, height: s.height, sha256: null }; };
    const rep: Replica = { id: `replica-${++ids}`, front: { ...side(o.front), width: o.width ?? size.width, height: o.height ?? size.height }, showing: 'front', sides: (o.views ?? []).filter(v => !v.over).slice(0, ROUND_MAX).map(v => side(v.png)), sideIndex: 0,
      over: [...(o.back ? [o.back] : []), ...(o.views ?? []).filter(v => v.over).map(v => v.png)].slice(0, OVER_MAX).map(side), overIndex: 0, liftedBy: null, mirrored: false, x: 0.5, y: 0.5, scale: 1, rotation: 0,
      name: o.name ?? null, notes: o.notes ?? null, callouts: [], look: { phase: 'none' }, origin: 'kept', liftedAt: this.now(), closeUp: false, objectNumber: null,
      ...(o.shape ? { shape: { phase: 'ready' as const, scan: null, kept: o.shape.kept, bytes: o.shape.bytes, gaussians: o.shape.gaussians, scannedAt: o.shape.scannedAt, sourceView: 'at-rest' as const, orientation: { yaw: 0, pitch: 0, roll: 0 } } } : {}) };
    this.set({ stage: rep, shelf: current ? [...this.st.shelf, current] : this.st.shelf, loupe: null, line: null });
    return rep.id;
  }
}

/** A copy's turntable beyond its front, in capture order within each set: what is kept with the object. */
export const turntableViews = (r: Replica): Array<{ png: Uint8Array; over: boolean }> => [...r.sides.map(s => ({ png: s.png, over: false })), ...r.over.map(s => ({ png: s.png, over: true }))];
/** A replica's width as a share of the stage's width: its own size times how far Ty stretched it; enlarged, at least 0.46. */
export function replicaWidth(r: Replica, expanded: boolean) { return expanded ? Math.max(0.46, Math.min(0.8, 0.24 * r.scale)) : 0.24 * r.scale; }
/** Width and height from a PNG's header (0 when it isn't one). */
export function pngSize(png: Uint8Array): { width: number; height: number } {
  if (png.length < 24 || png[0] !== 0x89 || png[1] !== 0x50) return { width: 0, height: 0 };
  const d = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: d.getUint32(16), height: d.getUint32(20) };
}
