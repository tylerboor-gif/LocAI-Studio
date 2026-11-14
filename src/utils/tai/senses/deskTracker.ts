// ── senses/deskTracker.ts (v6.8.7.3 D6) — the Desk Lab's pure pieces: smoothing, picture mapping, the per-second summary ──
//
// No React, no DOM, no clock of its own: every function takes the time it should use, so tests drive it exactly.
//  • HandSmoother: joints arrive 5–15 times a second; the picture is drawn 60 times a second. Each drawn joint follows its
//    latest analysed position with a frame-rate-independent exponential ease (time constant SMOOTH_MS), so the skeleton
//    glides between analysis frames instead of jumping, without waiting a whole interval to start moving. A hand that
//    stops being reported fades out over FADE_MS; a hand that appears is drawn at once where it is.
//  • pictureMap: joints are normalised to the frame Senses analysed; the page's video can have another shape (16:9 vs 4:3
//    of the same camera). Both are centre crops of the sensor, so the narrower one is taller; map between them.
//  • DeskSummary: one numbers-only summary a second (and nothing per frame) for the local telemetry store; the probe reads
//    it to learn whether the page's video and Senses shared the camera, and how fast each ran.
import type { DeskFrame, Joint, JointName, TrackedHand } from './deskLab';

export const SMOOTH_MS = 45;
export const FADE_MS = 200;
/** The furthest a joint is drawn ahead of where it was last seen (share of the picture). */
export const PREDICT_MAX = 0.04;

export interface DrawnHand { chirality: TrackedHand['chirality']; alpha: number; joints: Partial<Record<JointName, Joint>> }
interface Track { chirality: TrackedHand['chirality']; target: Partial<Record<JointName, Joint>>; /** the newest analysed joints, unpredicted */ last: Partial<Record<JointName, Joint>>; shown: Partial<Record<JointName, Joint>>; seenAt: number; goneAt: number | null }

const wristOf = (j: Partial<Record<JointName, Joint>>) => j.wrist ?? j.middleMCP ?? null;

export class HandSmoother {
  private tracks: Track[] = [];
  private lastStep: number | null = null;
  /** `predict` (v6.8.7.3 Desk Lab rework D8): draw the joints one analysed frame ahead by their velocity. */
  constructor(private predict = false) {}
  reset() { this.tracks = []; this.lastStep = null; }
  /** A new analysed frame (its hands, at local time `now`). Hands are matched to tracks by side, then by nearest wrist. */
  push(hands: readonly TrackedHand[], now: number) {
    const free = new Set(this.tracks.filter(t => t.goneAt === null));
    for (const h of hands) {
      const w = wristOf(h.joints);
      let best: Track | null = null, bestD = Infinity;
      for (const t of free) {
        if (t.chirality !== 'unknown' && h.chirality !== 'unknown' && t.chirality !== h.chirality) continue;
        const tw = wristOf(t.target), d = w && tw ? Math.hypot(w[0] - tw[0], w[1] - tw[1]) : 0.5;
        if (d < bestD && d < 0.35) { best = t; bestD = d; }
      }
      if (best) {
        free.delete(best);
        // D8: aim one analysed frame ahead along each joint's own movement, so the drawn hand doesn't trail the real one.
        const prev = best.last, dt = now - best.seenAt, next: Partial<Record<JointName, Joint>> = {};
        for (const [name, p] of Object.entries(h.joints) as Array<[JointName, Joint]>) {
          const q = this.predict && dt > 0 && dt < 250 ? prev[name] : undefined, lead = (c: number, d: number) => c + Math.max(-PREDICT_MAX, Math.min(PREDICT_MAX, c - d));
          next[name] = q ? [lead(p[0], q[0]), lead(p[1], q[1]), p[2]] : [...p];
        }
        best.last = { ...h.joints }; best.target = next; best.chirality = h.chirality; best.seenAt = now;
      }
      else this.tracks.push({ chirality: h.chirality, target: { ...h.joints }, last: { ...h.joints }, shown: structuredCloneJoints(h.joints), seenAt: now, goneAt: null });
    }
    for (const t of free) t.goneAt = now;
  }
  /** Everything stops being drawn (frames paused, run stopped). */
  clear(now: number) { for (const t of this.tracks) t.goneAt ??= now; }
  /** Advance to `now` and return what to draw. */
  step(now: number): DrawnHand[] {
    const dt = this.lastStep === null ? 0 : Math.max(0, Math.min(250, now - this.lastStep));
    this.lastStep = now;
    const k = 1 - Math.exp(-dt / SMOOTH_MS);
    this.tracks = this.tracks.filter(t => t.goneAt === null || now - t.goneAt < FADE_MS);
    return this.tracks.map(t => {
      for (const name of Object.keys(t.target) as JointName[]) {
        const to = t.target[name]!, from = t.shown[name];
        t.shown[name] = from ? [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, to[2]] : [...to];
      }
      for (const name of Object.keys(t.shown) as JointName[]) if (!t.target[name]) delete t.shown[name];
      return { chirality: t.chirality, alpha: t.goneAt === null ? 1 : Math.max(0, 1 - (now - t.goneAt) / FADE_MS), joints: t.shown };
    });
  }
  get size() { return this.tracks.length; }
}
function structuredCloneJoints(j: Partial<Record<JointName, Joint>>) {
  const out: Partial<Record<JointName, Joint>> = {};
  for (const [k, v] of Object.entries(j) as Array<[JointName, Joint]>) out[k] = [...v];
  return out;
}

/** Map a joint normalised to the analysed frame (aspect `src` = w/h) onto a picture of aspect `dst`, both centre crops of
 *  one sensor. Returns normalised picture coordinates (may fall outside 0–1 when the picture crops that part away). */
export function pictureMap(src: number, dst: number): (x: number, y: number) => [number, number] {
  if (!(src > 0) || !(dst > 0) || Math.abs(src - dst) < 0.01) return (x, y) => [x, y];
  // The wider frame covers the full width and a vertical band of the taller one.
  if (src > dst) { const f = dst / src; return (x, y) => [x, 0.5 + (y - 0.5) * f]; }
  const f = src / dst; return (x, y) => [0.5 + (x - 0.5) * f, y];
}

/* ── one summary a second ── */
export interface DeskPictureStatus { pageVideoLive: boolean; previewFallback: boolean; videoFps: number | null; reason: DeskPictureReason | null }
export type DeskPictureReason = 'no-browser-camera' | 'denied' | 'not-found' | 'busy' | 'unmatched' | 'ended' | 'black' | 'stalled' | 'error';
export interface DeskSummaryMetrics extends Record<string, number | boolean> {
  summary: true; frames: number; fps: number; delayMs: number; visionMs: number; cpuPercent: number; confidence: number; hands: number;
  analysisRate: number; videoFps: number; pageVideoLive: boolean; sensesTracking: boolean; previewFallback: boolean; accepted: boolean; rejected: boolean; noAction: boolean;
}
const REASON_FLAGS: Record<DeskPictureReason, string> = { 'no-browser-camera': 'reasonNoBrowserCamera', denied: 'reasonDenied', 'not-found': 'reasonNotFound', busy: 'reasonBusy', unmatched: 'reasonUnmatched', ended: 'reasonEnded', black: 'reasonBlack', stalled: 'reasonStalled', error: 'reasonError' };
/** Counts frames as they come and hands out one summary per second of local time; `null` until a second has passed. */
export class DeskSummary {
  private frames = 0; private hands = 0; private rate = 0; private last: number;
  constructor(now: number) { this.last = now; }
  frame(f: Pick<DeskFrame, 'hands' | 'rateFps'>) { this.frames++; this.hands = f.hands.length; this.rate = f.rateFps ?? this.rate; }
  /** Called often (each frame and on a timer); returns at most one summary per elapsed second. */
  tick(now: number, live: { fps: number; delayMs: number | null; analyzeMs: number | null; cpuPercent: number | null; meanConfidence: number | null }, picture: DeskPictureStatus): DeskSummaryMetrics | null {
    if (now - this.last < 1000) return null;
    const seconds = (now - this.last) / 1000, frames = this.frames;
    this.last = now; this.frames = 0;
    const out: DeskSummaryMetrics = {
      summary: true, frames, fps: frames ? Math.round(frames / seconds * 10) / 10 : 0, delayMs: live.delayMs ?? -1, visionMs: live.analyzeMs ?? -1, cpuPercent: live.cpuPercent ?? -1,
      confidence: live.meanConfidence ?? -1, hands: frames ? this.hands : 0, analysisRate: frames ? this.rate : 0, videoFps: picture.videoFps ?? -1,
      pageVideoLive: picture.pageVideoLive, sensesTracking: frames > 0, previewFallback: picture.previewFallback, accepted: false, rejected: true, noAction: true,
    };
    if (picture.reason) out[REASON_FLAGS[picture.reason]] = true;
    return out;
  }
}
