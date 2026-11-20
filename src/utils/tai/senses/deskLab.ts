// ── senses/deskLab.ts (v6.8.6.6 Gate 6) — the Desk Lab: Ty's hand-tracking workbench in Test Lab ───────────────────────
//
// Not TAI watching. A run starts only from the Desk Lab's Start button: a per-use `desk-lab` grant (purpose set by the
// launcher), then LocAI Senses' `handPose.track` streams, per analysed frame, up to two hands of 21 joints (v6.8.7.3 D6: the
// joints only; the page shows the camera with its own live video, or with Senses' fallback preview, see deskPicture.ts).
// Nothing is saved, nothing leaves the Mac, nothing goes to a model; no standing consent
// is created. The run ends on Stop, when the page is left (unmount), when the tab is hidden, when the screen locks (Senses)
// and when the camera disconnects, which is said and never replaced by another camera (the TAI12 rule).
// The camera list is shared with Native capabilities (senses/cameraList.ts); the Desk Lab's choice is its own setting.
import { launcherGet, launcherPost, nativeConsentGrant, nativeInvoke, NativeCallError } from '../nativeClient';
import type { DeskCorners, DeskObjectInfo, DeskSideInfo, DeskSideMeasureInfo, DeskSnapshot, DeskStatus } from './deskProtocol';

export type JointName = 'wrist' | 'thumbCMC' | 'thumbMP' | 'thumbIP' | 'thumbTip' | 'indexMCP' | 'indexPIP' | 'indexDIP' | 'indexTip' | 'middleMCP' | 'middlePIP' | 'middleDIP' | 'middleTip' | 'ringMCP' | 'ringPIP' | 'ringDIP' | 'ringTip' | 'littleMCP' | 'littlePIP' | 'littleDIP' | 'littleTip';
export const JOINT_NAMES: readonly JointName[] = ['wrist', 'thumbCMC', 'thumbMP', 'thumbIP', 'thumbTip', 'indexMCP', 'indexPIP', 'indexDIP', 'indexTip', 'middleMCP', 'middlePIP', 'middleDIP', 'middleTip', 'ringMCP', 'ringPIP', 'ringDIP', 'ringTip', 'littleMCP', 'littlePIP', 'littleDIP', 'littleTip'];
/** Bones for drawing the hand outline (joint pairs). */
export const HAND_BONES: ReadonlyArray<[JointName, JointName]> = [
  ['wrist', 'thumbCMC'], ['thumbCMC', 'thumbMP'], ['thumbMP', 'thumbIP'], ['thumbIP', 'thumbTip'],
  ...(['index', 'middle', 'ring', 'little'] as const).flatMap(f => [['wrist', `${f}MCP`], [`${f}MCP`, `${f}PIP`], [`${f}PIP`, `${f}DIP`], [`${f}DIP`, `${f}Tip`]] as Array<[JointName, JointName]>),
  ['indexMCP', 'middleMCP'], ['middleMCP', 'ringMCP'], ['ringMCP', 'littleMCP'],
];
/** x, y normalized to the analyzed frame (top-left origin), confidence 0–1. */
export type Joint = [number, number, number];
export interface TrackedHand { chirality: 'left' | 'right' | 'unknown'; confidence: number; joints: Partial<Record<JointName, Joint>> }
/** One analysed frame's joints message. v6.8.7.3 D6: no picture (`frame` is gone from LocAI Senses; kept optional for old
 *  callers); `rateFps` is the analysis rate in force (5 with no hand, 15 with one); `preview` says a fallback preview is on. */
export interface DeskFrame { seq: number; frame?: string; w: number; h: number; sourceWidth: number; sourceHeight: number; hands: TrackedHand[]; analyzeMs: number; captureToSendMs: number; cpuPercent: number; sentAt: number; receivedAt: number; rateFps?: number; preview?: boolean;
  /** v6.8.7.3 Desk Lab rework: a hand moved since the frame before; desk memory's status and events (with a marked work area); what desk memory cost this frame; the frame comes from a replayed clip */
  moving?: boolean; desk?: DeskStatus; deskMs?: number; replay?: boolean;
  /** v6.8.8 D1R: while a capture from the hand is on: its id, whether a hand is followed, how often it was lost, views kept */
  held?: { object: number; following: boolean; lost: number; views: number } }

/* ── the Desk Lab's own camera choice (separate from the desk look's) ── */
const CAMERA_KEY = 'locai.deskLab.camera';
export function deskLabCamera(): { id: string; label: string } | null { try { const v = JSON.parse(globalThis.localStorage?.getItem(CAMERA_KEY) ?? 'null'); return v && typeof v.id === 'string' && typeof v.label === 'string' ? { id: v.id, label: v.label } : null; } catch { return null; } }
export function setDeskLabCamera(c: { id: string; label: string } | null): void { try { if (c) localStorage.setItem(CAMERA_KEY, JSON.stringify(c)); else localStorage.removeItem(CAMERA_KEY); } catch { /* a convenience */ } }

/* ── one run ── */
export interface DeskRun { stop(): void; done: Promise<{ ended: 'stopped' | 'camera-gone' | 'screen-locked' | 'replay-ended' | 'error'; frames: number; message?: string }> }
export interface DeskRunOptions { deviceId: string; fps?: number; /** v6.8.7.3 D6: ask Senses for the fallback preview (default false: joints only). */ preview?: boolean; onFrame: (f: DeskFrame) => void; signal?: AbortSignal;
  /** the marked work area (0–1 of the analysed frame): desk memory runs and frames carry `desk` */ corners?: DeskCorners | null;
  /** Apple's foreground mask has looked at one desk event's part of the picture */ onDeskObject?: (o: DeskObjectInfo) => void;
  /** guided capture (v6.8.8 D1): one try at a view of a picked-up object */ onDeskSide?: (s: DeskSideInfo) => void;
  /** v6.8.8 D0, the measuring switch (deskMeasure.ts): each try is also measured four ways. Off unless true; only sent with a work area */ measureSides?: boolean;
  /** v6.8.8 D0: one try measured (only with `measureSides`) */ onDeskSideMeasure?: (m: DeskSideMeasureInfo) => void;
  /** play this clip from the exchange directory instead of opening the camera */ replayFile?: string }
/** What `track` (or `replay`) is asked for. v6.8.8 D0: `desk.measure` only with the measuring switch on and a work
 *  area; with it off the call is exactly what it was before. */
export function deskTrackArgs(o: Pick<DeskRunOptions, 'deviceId' | 'fps' | 'preview' | 'corners' | 'replayFile' | 'measureSides'>): Record<string, unknown> {
  return o.replayFile ? { file: o.replayFile } : { deviceId: o.deviceId, fps: o.fps ?? 30, preview: o.preview === true, ...(o.corners ? { desk: { corners: o.corners, ...(o.measureSides === true ? { measure: true } : {}) } } : {}) };
}
export function startDeskRun(o: DeskRunOptions): DeskRun {
  const ac = new AbortController();
  const abort = () => ac.abort();
  if (o.signal?.aborted) ac.abort();
  else o.signal?.addEventListener('abort', abort, { once: true });
  let frames = 0;
  const done = (async () => {
    try {
      if (ac.signal.aborted) return { ended: 'stopped' as const, frames };
      const g = await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' });
      if (ac.signal.aborted) return { ended: 'stopped' as const, frames };
      const args = deskTrackArgs(o);
      const out = await nativeInvoke<{ stopped?: string; frames?: number }>('senses', 'handPose', o.replayFile ? 'replay' : 'track', args, {
        consentRef: g.consentRef, deadlineMs: 600_000, signal: ac.signal, trace: false,
        onChunk: chunk => {
          if (ac.signal.aborted) return;
          const c = chunk as { deskObject?: DeskObjectInfo; deskSide?: DeskSideInfo; deskSideMeasure?: DeskSideMeasureInfo; seq?: number };
          if (c.deskObject) { o.onDeskObject?.(c.deskObject); return; }
          if (c.deskSide) { o.onDeskSide?.(c.deskSide); return; }
          if (c.deskSideMeasure) { o.onDeskSideMeasure?.(c.deskSideMeasure); return; }
          if (typeof c.seq !== 'number') return;
          frames++; o.onFrame({ ...(chunk as Omit<DeskFrame, 'receivedAt'>), receivedAt: Date.now() });
        },
      });
      return { ended: out.result.stopped === 'screen-locked' ? 'screen-locked' as const : out.result.stopped === 'replay-ended' ? 'replay-ended' as const : 'stopped' as const, frames };
    } catch (e) {
      if (ac.signal.aborted || (e instanceof NativeCallError && e.code === 'cancelled')) return { ended: 'stopped' as const, frames };
      if (e instanceof NativeCallError && e.code === 'camera-gone') return { ended: 'camera-gone' as const, frames, message: e.message };
      return { ended: 'error' as const, frames, message: (e as Error).message };
    } finally { o.signal?.removeEventListener('abort', abort); }
  })();
  return { stop: () => ac.abort(), done };
}

/* ── asking the running track about the desk (each call takes its own one-use desk-lab grant) ── */
async function deskOp<T>(args: Record<string, unknown>, deadlineMs = 10_000): Promise<T> {
  const g = await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' });
  return (await nativeInvoke<T>('senses', 'handPose', 'desk', args, { consentRef: g.consentRef, deadlineMs, trace: false })).result;
}
/** Mark the work area again on the running track (null: desk memory off). */
export const deskSetCorners = (corners: DeskCorners | null) => deskOp<{ corners: boolean }>({ do: 'corners', corners });
export const deskRelearn = () => deskOp<{ relearning: boolean }>({ do: 'relearn' });
/** What is at this spot of the frame (Ty points at it)? Never throws: a failure is `found: false`. */
export async function deskPointAt(x: number, y: number, avoid: [number, number] | null): Promise<DeskObjectInfo> {
  try { return await deskOp<DeskObjectInfo>({ do: 'point', x, y, ...(avoid ? { avoid } : {}) }, 8000); }
  catch { return { id: -1, found: false, reason: 'vision-failed', fromInstance: false, instances: 0, inside: 0, cover: 0, score: 0, picture: false }; }
}
/** v6.8.7.3 D11: the work area as TAI sees it. LocAI Senses pictures the desk now, crops it to the work area and draws each
 *  tag's number beside its object (`tags`: [number, x, y], 0–1 of the frame). The picture stays in LocAI Senses under the id
 *  returned (fetched like an object's picture, objectLift `lift {object}`); null when there is none. */
export async function deskLookPicture(tags: Array<[number, number, number]>): Promise<number | null> {
  try { const r = await deskOp<{ found?: boolean; picture?: number }>({ do: 'look', tags }, 8000); return r.found === true && typeof r.picture === 'number' ? r.picture : null; }
  catch { return null; }
}
/** D11: ask LocAI Senses to hold hand analysis at the resting rate while TAI's model reads a desk picture (and to let go after). */
export const deskYield = (on: boolean) => deskOp<{ yielding: boolean }>({ do: 'yield', on }, 4000).then(() => undefined, () => undefined);
/** v6.8.8 D1R, a capture from the hand: on, LocAI Senses makes a tracker of what a hand holds (no desk event, no size
 *  at rest) and answers with its own id for it (`object`); off ends it. Never throws (null when LocAI Senses did not answer). */
export const deskCapture = (on: boolean) => deskOp<{ capturing?: boolean; object?: number; hands?: number }>({ do: 'capture', on, ...(on ? { from: 'hand' } : {}) }, 4000)
  .then(r => ({ capturing: r.capturing === true, object: typeof r.object === 'number' ? r.object : 0, hands: typeof r.hands === 'number' ? r.hands : -1 }), () => null);
export const deskSnapshot = () => deskOp<DeskSnapshot>({ do: 'snapshot' });
export const deskRecordClip = (seconds = 10) => deskOp<{ recorded: boolean; file?: string; frames?: number; bytes?: number }>({ do: 'clip', seconds }, (seconds + 8) * 1000);
/* "Seeing what it saw" (D9): the launcher keeps snapshots and clips in .locai/tai/desk-debug/ on this Mac, never in git, never sent anywhere. */
export interface DeskDebugState { snapshots: number; clips: number; newestClip: string | null }
export const deskDebugState = () => launcherGet<DeskDebugState>('/tai/native/desk-debug');
export const deskDebugSave = (body: { kind: 'snapshot'; data: unknown; png?: string } | { kind: 'clip' } | { kind: 'replay' } | { kind: 'clear' }) => launcherPost<{ saved?: boolean; ready?: boolean; cleared?: number; name?: string; bytes?: number; snapshots?: number; clips?: number }>('/tai/native/desk-debug', body);

/* ── measurements ── */
export interface DeskStats { fps: number; delayMs: number | null; analyzeMs: number | null; cpuPercent: number | null; detectionRate: number; meanConfidence: number | null; frames: number }
/** Rolling numbers over the last `windowMs` of frames. Delay = capture → sent (Senses) + sent → received here. */
export class DeskMeter {
  private rows: DeskFrame[] = [];
  private total = 0;
  constructor(private windowMs = 2000) {}
  add(f: DeskFrame) { this.rows.push(f); this.total++; const cut = f.receivedAt - this.windowMs; while (this.rows.length && this.rows[0].receivedAt < cut) this.rows.shift(); }
  stats(): DeskStats {
    const r = this.rows, n = r.length;
    const span = n > 1 ? (r[n - 1].receivedAt - r[0].receivedAt) / 1000 : 0;
    const mean = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null;
    const conf = r.flatMap(f => f.hands.map(h => h.confidence));
    return { fps: span > 0 ? Math.round((n - 1) / span * 10) / 10 : 0, delayMs: mean(r.map(f => f.captureToSendMs + Math.max(0, f.receivedAt - f.sentAt))), analyzeMs: mean(r.map(f => f.analyzeMs)),
      cpuPercent: mean(r.map(f => f.cpuPercent)), detectionRate: n ? Math.round(r.filter(f => f.hands.length > 0).length / n * 100) / 100 : 0, meanConfidence: conf.length ? Math.round(conf.reduce((a, b) => a + b, 0) / conf.length * 100) / 100 : null, frames: this.total };
  }
}

/* ── gestures ── */
export type Gesture = 'pinch' | 'point' | 'open-palm' | 'middle-finger';
const dist = (a?: Joint, b?: Joint) => a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Infinity;
/** Missing, uncertain or invalid joints must never stand in for a folded finger. */
export function confidentHand(h: TrackedHand): boolean {
  return Number.isFinite(h.confidence) && h.confidence >= 0.45 && h.confidence <= 1 &&
    (['wrist', 'middleMCP'] as JointName[]).every(n => reliableJoint(h.joints[n]));
}
export function reliableJoint(p: Joint | undefined, minimum = 0.35): p is Joint {
  return !!p && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1 && p[2] >= minimum && p[2] <= 1;
}
type Finger = 'index' | 'middle' | 'ring' | 'little';
function fingerShape(h: TrackedHand, f: Finger, minimum = 0.35, sensitivity = 0.5) {
  const j = h.joints, known = confidentHand(h) && (['MCP', 'PIP', 'Tip'] as const).every(k => reliableJoint(j[`${f}${k}`], minimum));
  if (!known) return { known: false, extended: false, folded: false };
  const w = j.wrist!, palm = j.middleMCP!, m = j[`${f}MCP`]!, p = j[`${f}PIP`]!, t = j[`${f}Tip`]!;
  const size = dist(w, palm), dot = (p[0] - m[0]) * (t[0] - p[0]) + (p[1] - m[1]) * (t[1] - p[1]);
  const along = ((t[0] - m[0]) * (palm[0] - w[0]) + (t[1] - m[1]) * (palm[1] - w[1])) / size;
  const extended = dot > 0 && dist(w, t) > dist(w, p) * (1.25 - 0.2 * sensitivity);
  // A curled fingertip can lie above its knuckle in the image. Confirm the curl
  // or a tip inside the palm instead of requiring every folded tip below MCP.
  const folded = !extended && along <= size * 0.3 && dist(w, t) < dist(w, m) * 1.45 && (dot <= 0 || along <= size * 0.15);
  return { known: true, extended, folded };
}
export function middleFingerAssessment(h: TrackedHand) {
  const index = fingerShape(h, 'index', 0.5), middle = fingerShape(h, 'middle', 0.5);
  const ring = fingerShape(h, 'ring'), little = fingerShape(h, 'little');
  if (!index.known || !middle.known) return { detected: false, hint: 'Keep the pointer and middle-finger joints visible' };
  if (!index.folded) return { detected: false, hint: 'Fold the pointer fully into your palm' };
  if (!middle.extended) return { detected: false, hint: 'Raise only the middle finger' };
  if (!ring.known || !little.known) return { detected: false, hint: 'Keep the folded ring and little fingers visible' };
  if (!ring.folded || !little.folded) return { detected: false, hint: 'Fold the ring and little fingers into your palm' };
  return { detected: true, hint: 'Middle finger distinct from pointer · hold to stop' };
}
/** Is each gesture showing in this hand? `sensitivity` 0–1 (0.5 default): higher accepts looser shapes. Thresholds are
 *  relative to the hand's own size (wrist → middle knuckle), so distance from the camera doesn't matter. */
export function gestures(h: TrackedHand, sensitivity = 0.5): Record<Gesture, boolean> {
  const j = h.joints, size = dist(j.wrist, j.middleMCP);
  const none = { pinch: false, point: false, 'open-palm': false, 'middle-finger': false };
  if (!confidentHand(h) || !Number.isFinite(size) || size < 0.025) return none;
  const s = Math.max(0, Math.min(1, sensitivity));
  const known = (f: 'index' | 'middle' | 'ring' | 'little', minimum = 0.35) => (['MCP', 'PIP', 'Tip'] as const).every(k => reliableJoint(j[`${f}${k}`], minimum));
  const extended = (f: 'index' | 'middle' | 'ring' | 'little') => fingerShape(h, f, 0.35, s).extended;
  const folded = (f: 'index' | 'middle' | 'ring' | 'little') => known(f) && !extended(f) && dist(j.wrist, j[`${f}Tip`]) < dist(j.wrist, j[`${f}MCP`]) * (1.35 + 0.3 * s);
  // The thumb commonly rests on the folded index during a middle-finger pose.
  // That contact is not a pinch and must not suppress the owner's Stop gesture.
  const middle = middleFingerAssessment(h).detected;
  const pinch = !middle && reliableJoint(j.thumbTip, 0.45) && reliableJoint(j.indexTip, 0.45) && dist(j.wrist, j.indexTip) > size * 1.1 && dist(j.thumbTip, j.indexTip) < size * (0.18 + 0.22 * s);
  const point = extended('index') && folded('middle') && folded('ring') && folded('little') && !pinch;
  const openPalm = extended('index') && extended('middle') && (extended('ring') || extended('little')) && !pinch;
  // The middle finger is landmark 12 (middleTip), never indexTip. Require the
  // index to be folded and the middle to be extended: ambiguous two-finger poses refuse Stop.
  return { pinch, point, 'open-palm': openPalm, 'middle-finger': middle };
}

/* ── compare two sources ── */
export interface CompareRow { deviceId: string; label: string; frames: number; fps: number; delayMs: number | null; detectionRate: number; meanConfidence: number | null; ended: string }
/** The same short test on each source in turn (numbers only). One camera at a time; each run ends before the next starts. */
export async function compareSources(sources: Array<{ id: string; label: string }>, o: { seconds?: number; signal?: AbortSignal; run?: typeof startDeskRun; onProgress?: (label: string) => void } = {}): Promise<CompareRow[]> {
  const out: CompareRow[] = [];
  for (const src of sources) {
    if (o.signal?.aborted) break;
    o.onProgress?.(src.label);
    const meter = new DeskMeter(60_000);
    let measuring = false;
    const run = (o.run ?? startDeskRun)({ deviceId: src.id, onFrame: f => {
      meter.add(f);
      // Measure the same frame window for both sources, excluding camera startup.
      if (!measuring) { measuring = true; clearTimeout(timer); timer = setTimeout(() => run.stop(), (o.seconds ?? 5) * 1000); }
    }, signal: o.signal });
    let timer = setTimeout(() => run.stop(), 15_000); // bounded wait for the first frame
    const end = await run.done; clearTimeout(timer);
    const s = meter.stats();
    out.push({ deviceId: src.id, label: src.label, frames: end.frames, fps: s.fps, delayMs: s.delayMs, detectionRate: s.detectionRate, meanConfidence: s.meanConfidence, ended: end.ended });
  }
  return out;
}
