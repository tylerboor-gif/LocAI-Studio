// Local owner controls only. No model, desktop dispatcher, task approval or stored imagery.
import { confidentHand, gestures, reliableJoint, type DeskFrame, type TrackedHand } from './deskLab';

export type DeskGestureAction = 'swipe-right' | 'swipe-left' | 'expand' | 'collapse' | 'stop-camera';
export interface DeskGestureReading { action: DeskGestureAction | null; hint: string; progress: number; candidate?: DeskGestureAction }
type Pose = { x: number; y: number; size: number; hand: TrackedHand };
type Sample = { at: number; poses: Pose[] };
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pose = (hand: TrackedHand, mirror: boolean): Pose => {
  const w = hand.joints.wrist!, m = hand.joints.middleMCP!;
  return { x: mirror ? 1 - (w[0] + m[0]) / 2 : (w[0] + m[0]) / 2, y: (w[1] + m[1]) / 2, size: distance(w, m), hand };
};
/** Palms, cupped C-shapes and two thumb/index L-corners can frame a square/sphere.
 * Plain pointers, fists and middle fingers cannot arm widening. */
export function framing(p: { size: number; hand: TrackedHand }, sensitivity: number) {
  const g = gestures(p.hand, sensitivity), j = p.hand.joints;
  if (!(['thumbMP', 'thumbTip', 'indexMCP', 'indexTip', 'middleTip'] as const).every(n => reliableJoint(j[n]))) return false;
  const thumb = [j.thumbTip![0] - j.thumbMP![0], j.thumbTip![1] - j.thumbMP![1]];
  const index = [j.indexTip![0] - j.indexMCP![0], j.indexTip![1] - j.indexMCP![1]];
  const thumbLength = Math.hypot(...thumb), indexLength = Math.hypot(...index);
  const corner = g.point && thumbLength > p.size * 0.4 && indexLength > p.size * 0.6 &&
    Math.abs(thumb[0] * index[0] + thumb[1] * index[1]) < thumbLength * indexLength * 0.5;
  const cup = distance(j.wrist!, j.indexTip!) > p.size * 1.3 && distance(j.wrist!, j.middleTip!) > p.size * 1.3;
  return !g['middle-finger'] && !g.pinch && distance(j.thumbTip!, j.indexTip!) > p.size * 0.55 && (corner || cup);
}
const idle = (hint: string, progress = 0, candidate?: DeskGestureAction): DeskGestureReading => ({ action: null, hint, progress, candidate });

export class DeskGestureTracker {
  private samples: Sample[] = [];
  private mode: 'swipe' | 'pair' | 'stop' | null = null;
  private lastAt = -Infinity;
  private lastSeq = -1;
  private lastSent = -Infinity;
  private config = '';
  private locked = false;
  private releaseAt: number | null = null;
  private cooldownUntil = 0;
  private neutralPose: Sample | null = null;
  private lastPair: { action: 'expand' | 'collapse'; at: number; poses: Pose[] } | null = null;
  private lastFired: DeskGestureAction | null = null;
  private uncertainAt: number | null = null;
  reset() {
    this.samples = []; this.mode = null; this.lastAt = -Infinity; this.lastSeq = -1;
    this.lastSent = -Infinity; this.config = ''; this.locked = false; this.releaseAt = null; this.cooldownUntil = 0; this.neutralPose = null; this.uncertainAt = null; this.lastPair = null; this.lastFired = null;
  }
  private clear() { this.samples = []; this.mode = null; }
  /** `now` is the local receive clock. Reject stale, replayed, future or discontinuous frames. */
  update(f: DeskFrame, options: { armed: boolean; mirror: boolean; sensitivity: number; expanded?: boolean }, now = Date.now()): DeskGestureReading {
    const config = `${options.armed}:${options.mirror}:${options.sensitivity}`;
    if (this.config !== config) { this.reset(); this.config = config; }
    if (!options.armed) { this.clear(); return idle('Gesture actions off'); }
    const fresh = [f.receivedAt, f.sentAt, f.captureToSendMs, now].every(Number.isFinite) &&
      f.receivedAt <= now + 50 && now - f.receivedAt <= 350 && f.sentAt <= f.receivedAt + 50 &&
      f.captureToSendMs >= 0 && f.captureToSendMs + Math.max(0, now - f.sentAt) <= 450;
    if (!fresh || !Number.isSafeInteger(f.seq) || f.seq <= this.lastSeq || f.sentAt <= this.lastSent || now <= this.lastAt) {
      this.clear(); return idle('Waiting for fresh camera frames');
    }
    if (now - this.lastAt > 650) this.clear();
    this.lastSeq = f.seq; this.lastSent = f.sentAt; this.lastAt = now;
    if (f.hands.length > 2 || f.hands.some(h => !confidentHand(h))) {
      this.uncertainAt ??= now;
      if (this.mode === 'stop' || now - this.uncertainAt > 180) this.clear();
      this.releaseAt = null; return idle('Hand landmarks unclear · no action sent');
    }
    const poses = f.hands.map(h => pose(h, options.mirror)).sort((a, b) => a.x - b.x);
    const g = poses.length === 1 ? gestures(poses[0].hand, options.sensitivity) : null;
    const nextMode = g?.['middle-finger'] ? 'stop' : g?.['open-palm'] ? 'swipe' :
      poses.length === 2 && poses.every(p => framing(p, options.sensitivity)) ? 'pair' : null;
    if (this.locked && nextMode === 'stop' && this.lastFired !== 'stop-camera') { this.locked = false; this.clear(); }
    if (this.locked && nextMode === 'pair' && this.lastPair && now - this.lastPair.at >= 250) {
      const direction = this.lastPair.action === 'expand' ? 1 : -1;
      const oldGap = this.lastPair.poses[1].x - this.lastPair.poses[0].x, newGap = poses[1].x - poses[0].x;
      if ((newGap - oldGap) * direction > 0) this.lastPair.poses = poses;
      const opposite = (poses[0].x - this.lastPair.poses[0].x) * direction >= 0.015 && (this.lastPair.poses[1].x - poses[1].x) * direction >= 0.015;
      if (opposite) { this.locked = false; this.clear(); }
    }
    if (this.locked) {
      const still = this.neutralPose && poses.length === this.neutralPose.poses.length && poses.every((p, i) => Math.hypot(p.x - this.neutralPose!.poses[i].x, p.y - this.neutralPose!.poses[i].y) < 0.04);
      if (!still) { this.neutralPose = { at: now, poses }; this.releaseAt = null; }
      if (!nextMode || still) this.releaseAt ??= now; else this.releaseAt = null;
      if (this.releaseAt !== null && now - this.releaseAt >= 300 && now >= this.cooldownUntil) this.locked = false;
      this.clear(); return idle(this.locked ? 'Accepted · briefly rest or lower your hands to repeat' : 'Ready for the next gesture');
    }
    if (!nextMode) {
      this.uncertainAt ??= now; if (this.mode === 'stop' || now - this.uncertainAt > 180 || !poses.length) this.clear();
      return idle('Show an open hand, a two-hand frame, or only the middle finger');
    }
    this.uncertainAt = null;
    if (nextMode !== this.mode) { this.clear(); this.mode = nextMode; }
    const previous = this.samples.at(-1);
    if (previous && poses.some((p, i) => {
      const old = previous.poses[i];
      return !old || p.hand.chirality !== old.hand.chirality || Math.hypot(p.x - old.x, p.y - old.y) > 0.16 || p.size / old.size > 1.3 || old.size / p.size > 1.3;
    })) { this.clear(); this.mode = nextMode; }
    this.samples.push({ at: now, poses });
    const first = this.samples[0], elapsed = now - first.at;
    const fire = (action: DeskGestureAction): DeskGestureReading => {
      this.lastFired = action;
      this.lastPair = action === 'expand' || action === 'collapse' ? { action, at: now, poses } : null;
      this.locked = true; this.releaseAt = null; this.cooldownUntil = now + 800; this.neutralPose = null; this.clear();
      return { action, hint: action === 'stop-camera' ? 'Middle finger held · stopping camera' : action === 'expand' ? 'Two hands widened · camera view doubled' : action === 'collapse' ? 'Two hands brought together · returned to lab' : `${action === 'swipe-right' ? 'Right' : 'Left'} swipe detected`, progress: 1, candidate: action };
    };
    if (nextMode === 'stop') {
      if (Math.hypot(poses[0].x - first.poses[0].x, poses[0].y - first.poses[0].y) > 0.08) { this.clear(); return idle('Hold the middle finger still to stop'); }
      if (elapsed >= 700 && this.samples.length >= 3) return fire('stop-camera');
      return idle('Middle finger · hold to stop camera', Math.min(1, elapsed / 700), 'stop-camera');
    }
    if (nextMode === 'swipe') {
      // A visible open palm arms the stroke. Do not require an unnaturally still
      // prelude: normal swipes begin moving as the hand enters the camera view.
      const anchor = first;
      const dx = poses[0].x - anchor.poses[0].x, dy = Math.abs(poses[0].y - anchor.poses[0].y);
      const threshold = Math.max(0.12, Math.min(0.20, anchor.poses[0].size * 1.1));
      const direction = Math.sign(dx);
      const reversals = this.samples.slice(1).some((s, i) => (s.poses[0].x - this.samples[i].poses[0].x) * direction < -0.04);
      const path = this.samples.slice(1).reduce((sum, sample, i) => sum + Math.abs(sample.poses[0].x - this.samples[i].poses[0].x), 0);
      const scaleChange = Math.abs(poses[0].size / anchor.poses[0].size - 1);
      if (elapsed > 1800 || dy > anchor.poses[0].size * 0.55 || reversals || scaleChange > 0.18) { this.clear(); return idle('Move your open hand sideways across the view'); }
      if (Math.abs(dx) >= threshold && Math.abs(dx) >= dy * 3 && Math.abs(dx) / Math.max(1, elapsed) >= 0.00012 && Math.abs(dx) >= path * 0.9 && elapsed >= 140 && this.samples.length >= 3) return fire(dx > 0 ? 'swipe-right' : 'swipe-left');
      const hint = Math.abs(dx) >= threshold && Math.abs(dx) / Math.max(1, elapsed) < 0.00012 ? 'Move a little faster for a deliberate swipe' : Math.abs(dx) < dy * 3 ? 'Keep the stroke straight and sideways' : Math.abs(dx) < path * 0.9 ? 'Use one steady direction for the swipe' : 'Open hand detected · move sideways';
      return idle(hint, Math.min(0.95, Math.abs(dx) / threshold), dx > 0 ? 'swipe-right' : dx < 0 ? 'swipe-left' : undefined);
    }
    const startGap = first.poses[1].x - first.poses[0].x, gap = poses[1].x - poses[0].x;
    const left = first.poses[0].x - poses[0].x, right = poses[1].x - first.poses[1].x;
    if (elapsed > 2500 || startGap < 0.10 || poses.some((p, i) => Math.abs(p.y - first.poses[i].y) > 0.15 || Math.abs(p.size / first.poses[i].size - 1) > 0.5)) {
      this.clear(); return idle('Frame a shape with two hands, then widen both sides');
    }
    const change = gap - startGap, inward = change < -0.005;
    if (inward) {
      if (!options.expanded) return idle('Expand the camera view before bringing your hands inward', 0, 'collapse');
      const moving = this.samples.filter((sample, i) => i > 0 && this.samples[i - 1].poses[1].x - this.samples[i - 1].poses[0].x - (sample.poses[1].x - sample.poses[0].x) > 0.003);
      const slowMotion = moving.length >= 3 && moving.at(-1)!.at - moving[0].at >= 350;
      if (slowMotion && -change >= Math.max(0.10, startGap * 0.25) && -left >= 0.035 && -right >= 0.035) return fire('collapse');
      return idle(slowMotion ? 'Bring both framed hands inward slowly to return to the lab' : 'Use a slow inward motion, rather than a fast clap', Math.min(0.95, -change / Math.max(0.10, startGap * 0.25)), 'collapse');
    }
    if (options.expanded) return idle('View expanded · slowly bring both hands inward to return', 0, 'collapse');
    if (elapsed >= 220 && this.samples.length >= 3 && change >= Math.max(0.10, startGap * 0.25) && left >= 0.035 && right >= 0.035) return fire('expand');
    return idle('Two hands · widen the square or sphere', Math.min(1, Math.max(0, change) / Math.max(0.10, startGap * 0.25)), 'expand');
  }
}
