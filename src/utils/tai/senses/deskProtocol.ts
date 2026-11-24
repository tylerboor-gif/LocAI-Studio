// ── senses/deskProtocol.ts (v6.8.7.3 Desk Lab rework) — what LocAI Senses tells the page about the desk, and what the page records ──
//
// LocAI Senses (Senses/HandPoseModule.swift, DeskMemory.swift, DeskVision.swift; twin: scripts/tai-native/fixture-senses.mjs)
// keeps desk memory and sends, through `handPose`:
//   track  {deviceId, fps, preview, desk?: {corners}}   the joints stream. With `desk.corners` (the marked work area: four
//          [x, y] pairs, 0–1 of the analysed frame, in the order near-left, near-right, far-right, far-left) every frame
//          message carries `desk: DeskStatus`, and after each event a separate message `{ deskObject: DeskObjectInfo }`
//          follows (same `id` as the event) once Apple's foreground mask has looked at that part of the picture.
//          Capture from the hand (v6.8.8 D1R; it replaces the D1 capture a "removed" event started): while the Desk Lab
//          has one on (`desk {do: 'capture', on: true, from: 'hand'}`), with or without a work area, LocAI Senses follows
//          the hand that holds something and tries views of what it holds while that hand is in view and steady (at
//          least 1.2 s apart, up to 12 kept); every frame message then carries `held` (the capture's id, whether a hand
//          is followed, how often it was lost), and each try sends `{ deskSide: DeskSideInfo }` (`object` = the
//          capture's own id, 300001 on; never a desk object's). A kept view's picture is held under `side` for the
//          lift; a try that kept nothing adds nothing and says why (`reason`). No desk event starts or ends it. No
//          model decides.
//   desk   {do: 'corners', corners | null}   mark the work area again (null: desk memory off)        → { corners: boolean }
//          {do: 'relearn'}                   learn the desk again                                     → { relearning: boolean }
//          {do: 'point', x, y, avoid?}       what is at this spot of the frame (Ty points at it)      → DeskObjectInfo (id ≥ 100000)
//          {do: 'capture', on, from: 'hand'} v6.8.8 D1R: start a capture from the hand (on false: end) → { capturing, object, hands }
//          {do: 'snapshot'}                  what desk memory sees now, grids at analysis size        → DeskSnapshot
//          {do: 'clip', seconds}             record brightness grids and joints to the exchange dir   → { recorded, file, frames, bytes }
//   replay {file}                            play a saved clip through desk memory instead of the camera (same messages, `replay: true`)
//   v6.8.8 D0 (measurement only): with `desk.measure: true` on track (the Desk Lab's measuring switch, off by default)
//          each try is also measured four ways after its own message: `{ deskSideMeasure: DeskSideMeasureInfo }`.
// and through `objectLift`:
//   lift   {object: id}                      the picture desk memory took of that object at rest (or a closer view: id = `side`) → the usual lift result
//   lift   {deviceId, boxOnly, measure, restPalm2}   v6.8.8 D0: one close-up still measured the same four ways (no picture) → { measure }
// All coordinates are 0–1 of the analysed frame, top-left origin, not mirrored.
import type { LiftBox } from './objectLift';

export type DeskCorners = [[number, number], [number, number], [number, number], [number, number]];
export type DeskMemoryState = 'learning' | 'watching' | 'relearning' | 'no-area';
export interface DeskEventInfo { id: number; kind: 'appeared' | 'removed' | 'changed'; box: LiftBox; outline: Array<[number, number]>; /** the outline's share of the work area */ share: number; cells: number; live: number; ref: number;
  /** v6.8.8 D2: it lies across the edge of the work area (DeskMemory.swift DESK_EDGE_QUIET_MS); `outline` is the part inside */ edge?: boolean }
export interface DeskStatus { state: DeskMemoryState; /** referenceNoise: share of the area that "changed" on its own over 10 s with no hand in view */ noise: number; changed: number; recalibrate: boolean; relearned: boolean; events: DeskEventInfo[] }
export interface DeskObjectInfo {
  id: number; found: boolean; reason?: 'nothing-there' | 'too-big' | 'your-hand' | 'vision-failed' | 'stopped';
  /** the outline and the picture follow Apple's instance (it agreed with the region, or it was pointed at) */ fromInstance: boolean;
  instances: number; inside: number; cover: number; /** how well the best instance and the changed region overlap, 0–1 */ score: number;
  /** a picture of it at rest is held in LocAI Senses for the lift */ picture: boolean; box?: LiftBox; outline?: Array<[number, number]>; width?: number; height?: number; bytes?: number;
}
/** Why a try at a closer view found nothing (deskSideCut in DeskMemory.swift, deskFindSide in DeskVision.swift):
 *  nothing reached into the hand's grip / most of what was there was the hand / too small / much bigger than the object
 *  at rest / a thin sliver / Vision returned no mask / the part of the picture around the hand was too small / no
 *  picture could be made of what was found. */
export type DeskSideReason = 'no-foreground' | 'only-hand' | 'too-small' | 'too-big' | 'sliver' | 'no-mask' | 'crop-too-small' | 'no-picture'
  /** v6.8.8 D1, guided capture's own gates: over 0.85 of what was in the grip was hand / not sharp enough /
   *  too like the last kept view ('too-small' also: the kept box's short side under 48 picture pixels) */
  | 'mostly-hand' | 'blurry' | 'same-view'
  /** v6.8.8 D2: compared with the last picture with no hand in it (trusted), nothing at the hand was new: only what was
   *  already on the desk was there */
  | 'nothing-new';
/** One try at a view of a picked-up object (guided capture). */
export interface DeskSideInfo { /** v6.8.8 D1R: the capture's own id in LocAI Senses (never a desk object's) */ object: number; /** the id the view is held under for `lift {object}` */ side: number;
  /** views kept so far in this capture */ n: number; found: boolean; width?: number; height?: number; bytes?: number;
  /** when found is false: why */ reason?: DeskSideReason; /** always -1 since v6.8.8 D1R (a capture from the hand has no size at rest) */ ratio?: number;
  /** v6.8.8 D1R: the hand tried holds something that is not hand; a hand is followed after this try; hands in view at the try */ held?: boolean; following?: boolean; hands?: number;
  /** v6.8.8 D1, the numbers the gates read (-1 when the try ended before that gate): sharpness in gray levels, the share
   *  of what was in the grip that was hand, the difference from the last kept view (0–1) */ sharp?: number; handShare?: number; difference?: number;
  /** v6.8.8 D1 correction (-1 when the cut was not reached): the kept area in square palm lengths of the holding hand;
   *  the share of what was outside the hand that was trimmed as behind the wrist */ palms?: number; behind?: number;
  /** v6.8.8 D2 (DeskMemory.swift DESK_NEW_TOL): a picture with no hand in it was there to compare with; the comparison
   *  was trusted; the share of the crop's background that differed (the guard, -1 without a picture); each used
   *  instance's share of new pixels (when trusted); instances refused as not new; the largest-share-in-the-grip rule chose */
  newPicture?: boolean; newTrusted?: boolean; newGuard?: number; newShares?: number[]; newRefused?: number; newFallback?: boolean }
/** v6.8.8 D0: how one way of cutting a try would have ended. 'kept', a DeskSideReason, 'no-person' (Apple gave no person
 *  mask), and for the close-up camera 'no-hand', 'no-size', 'no-still' (the still could not be taken or measured). */
export type DeskMeasureWhy = 'kept' | 'no-foreground' | 'only-hand' | 'too-small' | 'too-big' | 'sliver' | 'no-mask' | 'crop-too-small' | 'no-person' | 'no-hand' | 'no-size' | 'no-still' | 'other';
/** The four ways (DeskVision.swift deskMeasureSide): today's (crop + hand capsules), the crop with Apple's person mask
 *  taking the hand away, the whole frame with the capsules, the whole frame with the person mask. */
export const DESK_MEASURE_WAYS = ['cropCaps', 'cropPalm', 'cropPerson', 'frameCaps', 'framePerson'] as const;
/** v6.8.8 D1: where a try that ended 'no-foreground' was decided: the crop's mask held no instance at all / it held
 *  instances but none reached the grip / every instance in the grip was skipped as "the desk" because its box reaches
 *  all four edges of the crop. '' when today's way did not end 'no-foreground'. */
export type DeskNoForeground = '' | 'no-instance' | 'not-in-grip' | 'spanning';
export type DeskMeasureWay = typeof DESK_MEASURE_WAYS[number];
/** v6.8.8 D0: one try measured (numbers and reason codes only). Counts are -1 when that mask was not made. */
export interface DeskSideMeasureInfo { object?: number; side?: number; /** the real try found a view */ found?: boolean; /** the real try's reason */ reason?: string;
  hands?: number; /** the area at rest in square palm lengths of the holding hand */ restPalm2?: number; cropShare?: number;
  cropInstances?: number; frameInstances?: number; cropGrip?: number; frameGrip?: number; cropSpanning?: number; frameSpanning?: number;
  largestHandShare?: number; personOnHand?: number; ms?: number;
  /** v6.8.8 D1: how much nearer the camera the holding hand is than at the desk (1…4; -1: the palm at the desk was not known). Measured only: it decides nothing. */ lift?: number;
  /** instances in the grip the new desk rule skips (what is left once the hand is taken away fills 0.85 of the crop that is not hand) */ cropSurface?: number;
  /** the share of the crop the largest instance skipped as "the desk" fills (-1 none skipped) */ cropSpanShare?: number;
  /** the cut the Desk Lab uses from D1: size in square palm lengths of the holding hand in the same picture (0.1…12), the desk rule after the hand is taken away. Its ratio is the kept area in square palm lengths. `cropCaps` stays the old cut. */ cropPalmWhy?: string; cropPalmRatio?: number;
  cropCapsWhy?: string; cropCapsRatio?: number; cropPersonWhy?: string; cropPersonRatio?: number; frameCapsWhy?: string; frameCapsRatio?: number; framePersonWhy?: string; framePersonRatio?: number }

export interface DeskSnapshot { desk: boolean; state: DeskMemoryState; noise: number; changed: number; corners: Array<[number, number]>; w?: number; h?: number; cols?: number; rows?: number; maskCells?: number; frames?: number;
  /** base64 of w*h brightness bytes */ brightness?: string; /** base64 of cols*rows cell states: 0 outside, 1 calm, 2 changed, 3 hand near, 4 not learned */ cells?: string;
  /** base64 of the last foreground-instance label grid Vision made (labelsWidth × labelsHeight) */ labels?: string; labelsWidth?: number; labelsHeight?: number }

/* ── what the page records in LocAI's local telemetry store (suite hands-workspace; numbers and flags only, never a
 *    picture or a name). The probe stage `desk-1` reads these back. ── */
export interface DeskRecords {
  /** the work area was marked and saved */
  'desk-calibrated': { saved: boolean; areaShare: number; recalibrated: boolean };
  /** once a second while desk memory is on */
  'desk-sample': { watching: boolean; learning: boolean; relearning: boolean; noise: number; changed: number; objects: number; deskMs: number; rateFps: number; hands: number; replay: boolean };
  /** the desk was learned again */
  'desk-relearn': { suggestedRecalibrate: boolean; byButton: boolean };
  /** an object was outlined and numbered, or its outline was refined, or it came back */
  'desk-object': { number: number; appeared: boolean; removed: boolean; pointed: boolean; returned: boolean; moved: boolean; refined: boolean; agreement: number; instanceScore: number; outlineShare: number; fromInstance: boolean; dashed: boolean; picture: boolean;
    /** v6.8.8 D2: it lies across the edge of the work area (its outline is the part inside, drawn dashed) */ edge: boolean };
  /** an object was selected */
  'desk-select': { number: number; byPoint: boolean; byGrab: boolean; byTag: boolean; holdMs: number; agreement: number; pictureId: number };
  /** a copy was asked for: by picking the object up, by pointing longer, or with the Lift button */
  'desk-lift': { number: number; byPickup: boolean; byPointHold: boolean; byButton: boolean; found: boolean; /** from the object leaving (or the ring filling, or the press) to the copy on the stage */ ms: number; cutoutWidth: number; cutoutHeight: number; cutoutBytes: number };
  /** the first frame of each way of handling a copy (one flag true) */
  'replica-gesture': { grab: boolean; grabPinch: boolean; grabFist: boolean; move: boolean; turn: boolean; twoHand: boolean; resize: boolean; enlarged: boolean; drop: boolean; dock: boolean; shovePush: boolean; shoveSwipe: boolean; hover: boolean; /** the holding wrist rolled over: the copy flipped */ flip: boolean; /** a grab that took a copy back off the shelf */ fromShelf: boolean; twoHandsInView: boolean };
  /** when a grab ends: frames held while moving and frames the closed shape was not read, for the shape that grabbed */
  'desk-hold': { pinch: boolean; fist: boolean; held: number; missed: number; ms: number;
    /** v6.8.8 D2: how the grab ended: released at a side edge; dropped because the hand was read open; dropped because
     *  the hand was not seen for HOLD_LOST_MS (`whileClosed`: and its last definite reading was closed) */
    dock: boolean; byOpen: boolean; byLost: boolean; whileClosed: boolean };
  /** v6.8.8 D2: one open-hand move that started on the copy (replicaGestures ShoveTry), fired or not: where it went
   *  farthest within SHOVE_WITHIN_MS, its distance (0–1 of the picture), speed (picture a second, from rest) and angle
   *  from "away from you" (degrees); whether every frame was read open and how many were not; the first test it failed;
   *  whether "away" came from the hands, and the angle between that and the corners' value (-1 unknown) */
  'desk-shove': { fired: boolean; push: boolean; swipe: boolean; distance: number; speed: number; angle: number; stayedOpen: boolean; notOpen: number;
    failedDistance: boolean; failedSpeed: boolean; failedDirection: boolean; failedNotOpen: boolean; awayFromHands: boolean; awayVsCornersDeg: number };
  /** "Save what the Desk Lab saw" / "Record a test clip" */
  'desk-debug': { snapshot: boolean; clip: boolean; saved: boolean; frames: number; bytes: number };
  /** a replayed clip ended */
  'desk-replay': { frames: number; events: number; objects: number; selections: number; noise: number; relearns: number };
  /* ── Desk Checkpoint 2 (D10–D12) and guided capture; the probe stages `desk-2` and `desk-3` read these ── */
  /** Mini TAI on the preview: one row when she arrives, one when she leaves, one each time she moves aside or turns */
  'desk-tai': { arrived: boolean; left: boolean; movedAside: boolean; turned: boolean; /** a hand was over her when this was recorded */ underHand: boolean; /** she was over one of the preview's controls */ overControl: boolean };
  /** TIA looked at the desk (one object's picture, or the work area with the numbers drawn on it) */
  'desk-look': { object: boolean; desk: boolean; /** the object's number, -1 for the whole desk */ number: number; /** objects numbered on the picture */ objects: number;
    byDemonstrative: boolean; byRouter: boolean; byHandOver: boolean; byButton: boolean; /** the picture reached the on-device model's turn */ attached: boolean;
    flashed: boolean; /** written to TAI Activity */ activity: boolean; /** a conversation was on (she answered aloud) */ conversation: boolean; /** refused: the switch is off, no picture, or no on-device model that sees */ refused: boolean;
    /** why it was refused: the model that sees isn't started or hasn't passed its vision check / there is no picture of that object yet */ noVision: boolean; noPicture: boolean; ms: number;
    /** v6.8.8 D2: which model looked (Apple's on-device model with no conversation open; Qwen otherwise), and the time from
     *  handing Apple the picture to its answer (-1 when not measured: Qwen's answer comes in the conversation) */
    apple: boolean; qwen: boolean; answerMs: number };
  /** the routing decision was asked whether a turn needs the desk (one flag true); `failed`: Apple's model gave no decision */
  'desk-decision': { none: boolean; object: boolean; desk: boolean; /** v6.8.8.1 C3 */ scan?: boolean; failed: boolean; ms: number };
  /** TIA outlined an object by its number */
  'desk-highlight': { number: number; /** the number exists on the desk */ known: boolean; labelled: boolean };
  /** v6.8.8 D1: a guided capture ended. Views the copy has now (the at-rest picture included; `round` and `over`: the
   *  two sets beyond it), this capture's tries and how many kept a view, how long it took, how the copy was lifted, why
   *  it ended (one flag), and a count of tries for each reason nothing was kept. The probe stage `desk-3` reads these.
   *  D1 correction: `idle` (no new view for CAPTURE_IDLE_MS on the last step) replaces `done` (there is no Done button);
   *  how it started: `startedByPickup` (the object was picked up with its copy enlarged) or `startedByButton`. */
  'desk-capture': { number: number; views: number; round: number; over: number; tried: number; kept: number; ms: number; /** a copy was made from its views */ copy: boolean; byButton: boolean; byKey: boolean;
    idle: boolean; full: boolean; released: boolean; handGone: boolean; discarded: boolean; stopped: boolean;
    /** hands in view when it started; a hand was ever followed; how often the followed hand was lost; tries in which no hand held anything */
    handsAtStart: number; followed: boolean; lost: number; notHeld: number;
    noForeground: number; onlyHand: number; mostlyHand: number; tooSmall: number; tooBig: number; blurry: number; sameView: number; noMask: number;
    /** v6.8.8 D2: tries refused because nothing at the hand was new */ nothingNew: number };
  /** v6.8.8 D1: the turntable moved one step, or turned over (`flip`). Where it is now: view `index` (from 1) of `of` in
   *  the set showing (`over`: the turned-over set), `views` in all; by the hands or by a button; `kept`: the copy was put
   *  back from a kept object. `number` -1 for a kept copy. */
  'desk-turntable': { number: number; index: number; of: number; views: number; over: boolean; flip: boolean; byGesture: boolean; byButton: boolean; kept: boolean; /** v6.8.8 D1R: the copy was made by a capture from the hand (`number` is that capture's) */ captured: boolean };
  /** a view of a picked-up object was kept (or tried) during a guided capture */
  'desk-side': { number: number; added: boolean; /** views the copy has now, the at-rest picture included */ sides: number;
    /** LocAI Senses found a view (added false with found true: no copy of that object took it) */ found: boolean;
    /** why a try found nothing (DeskSideReason; crop-too-small counts as tooSmall; no-picture sets none); all false when found */
    noForeground: boolean; onlyHand: boolean; tooSmall: boolean; tooBig: boolean; sliver: boolean; noMask: boolean;
    /** v6.8.8 D1 */ mostlyHand: boolean; blurry: boolean; sameView: boolean; /** the view went to the turned-over set */ over: boolean; sharp: number; handShare: number; difference: number;
    /** v6.8.8 D1 correction: the kept area in square palm lengths, and the share trimmed as behind the wrist (-1: not reached) */ palms: number; behind: number;
    /** the area kept against the object's area at rest, -1 when unknown */ ratio: number;
    /** v6.8.8 D1R: the hand tried held something; a hand was followed after the try; hands in view at the try (-1 unknown) */ held: boolean; following: boolean; hands: number;
    /** v6.8.8 D2, what was new at the hand: refused because nothing was; a picture with no hand was there; the comparison
     *  was trusted; the guard (share of the background that differed, -1 without a picture); instances used as new, their
     *  lowest share of new pixels (-1 with none), instances refused as not new; the largest-share-in-the-grip rule chose */
    nothingNew: boolean; newPicture: boolean; newTrusted: boolean; newGuard: number; newUsed: number; newShareMin: number; newRefused: number; newFallback: boolean };
  /** v6.8.8 D0, only with the measuring switch on: one try measured four ways (deskMeasure.ts deskMeasureRow) on the desk
   *  camera, or on a close-up still taken for that try. The probe stage `desk-3-capture-measure` reads these. */
  'desk-side-measure': { closeUp: boolean; /** desk camera: the real try found a view (close-up: false) */ found: boolean; hands: number; cropShare: number;
    cropInstances: number; frameInstances: number; cropGrip: number; frameGrip: number; cropSpanning: number; frameSpanning: number;
    largestHandShare: number; personOnHand: number; ms: number;
    /** v6.8.8 D1 */ lift: number; cropSpanShare: number; cropSurface: number; noForeground: DeskNoForeground; cropPalmWhy: DeskMeasureWhy; cropPalmRatio: number;
    cropCapsWhy: DeskMeasureWhy; cropCapsRatio: number; cropPersonWhy: DeskMeasureWhy; cropPersonRatio: number;
    frameCapsWhy: DeskMeasureWhy; frameCapsRatio: number; framePersonWhy: DeskMeasureWhy; framePersonRatio: number };
  /** an object got a name */
  'desk-name': { number: number; /** TIA's look suggested it */ suggested: boolean; /** Ty accepted the suggestion */ accepted: boolean; /** Ty said or typed it */ byOwner: boolean };
}
export type DeskRecordName = keyof DeskRecords;
