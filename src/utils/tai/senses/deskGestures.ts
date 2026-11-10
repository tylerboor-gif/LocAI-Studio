// Local owner controls only. No model, desktop dispatcher, task approval or stored imagery.
import { confidentHand, gestures, type DeskFrame, type TrackedHand } from './deskLab';

export type DeskGestureAction = 'swipe-right' | 'swipe-left' | 'expand' | 'stop-camera';
export interface DeskGestureReading { action: DeskGestureAction | null; hint: string; progress: number }
type Pose = { x: number; y: number; size: number; hand: TrackedHand };
type Sample = { at: number; poses: Pose[] };
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const pose = (hand: TrackedHand, mirror: boolean): Pose => {
  const w = hand.joints.wrist!, m = hand.joints.middleMCP!;
  return { x: mirror ? 1 - (w[0] + m[0]) / 2 : (w[0] + m[0]) / 2, y: (w[1] + m[1]) / 2, size: distance(w, m), hand };
};
/** Palms, cupped C-shapes and two thumb/index L-corners can frame a square/sphere.
 * Plain pointers, fists and middle fingers cannot arm widening. */
function framing(p: Pose, sensitivity: number) {
  const g = gestures(p.hand, sensitivity), j = p.hand.joints;
  const thumb = [j.thumbTip![0] - j.thumbMP![0], j.thumbTip![1] - j.thumbMP![1]];
  const index = [j.indexTip![0] - j.indexMCP![0], j.indexTip![1] - j.indexMCP![1]];
  const thumbLength = Math.hypot(...thumb), indexLength = Math.hypot(...index);
  const corner = g.point && thumbLength > p.size * 0.4 && indexLength > p.size * 0.6 &&
    Math.abs(thumb[0] * index[0] + thumb[1] * index[1]) < thumbLength * indexLength * 0.5;
  const cup = distance(j.wrist!, j.indexTip!) > p.size * 1.3 && distance(j.wrist!, j.middleTip!) > p.size * 1.3;
  return !g['middle-finger'] && !g.pinch && distance(j.thumbTip!, j.indexTip!) > p.size * 0.55 && (corner || cup);
}
const idle = (hint: string, progress = 0): DeskGestureReading => ({ action: null, hint, progress });

export class DeskGestureTracker {
  private samples: Sample[] = [];
  private mode: 'swipe' | 'expand' | 'stop' | null = null;
  private lastAt = -Infinity;
  private lastSeq = -1;
  private lastSent = -Infinity;
  private config = '';
  private locked = false;
  private releaseAt: number | null = null;
  private cooldownUntil = 0;
  reset() {
    this.samples = []; this.mode = null; this.lastAt = -Infinity; this.lastSeq = -1;
    this.lastSent = -Infinity; this.config = ''; this.locked = false; this.releaseAt = null; this.cooldownUntil = 0;
  }
  private clear() { this.samples = []; this.mode = null; }
  /** `now` is the local receive clock. Reject stale, replayed, future or discontinuous frames. */
  update(f: DeskFrame, options: { armed: boolean; mirror: boolean; sensitivity: number }, now = Date.now()): DeskGestureReading {
    const config = `${options.armed}:${options.mirror}:${options.sensitivity}`;
    if (this.config !== config) { this.reset(); this.config = config; }
    if (!options.armed) { this.clear(); return idle('Gesture actions off'); }
    const fresh = [f.receivedAt, f.sentAt, f.captureToSendMs, now].every(Number.isFinite) &&
      f.receivedAt <= now + 50 && now - f.receivedAt <= 350 && f.sentAt <= f.receivedAt + 50 &&
      f.captureToSendMs >= 0 && f.captureToSendMs + Math.max(0, now - f.sentAt) <= 450;
    if (!fresh || !Number.isSafeInteger(f.seq) || f.seq <= this.lastSeq || f.sentAt <= this.lastSent || now <= this.lastAt) {
      this.clear(); return idle('Waiting for fresh camera frames');
    }
    if (now - this.lastAt > 250) this.clear();
    this.lastSeq = f.seq; this.lastSent = f.sentAt; this.lastAt = now;
    if (f.hands.length > 2 || f.hands.some(h => !confidentHand(h))) { this.clear(); this.releaseAt = null; return idle('Keep every hand clearly in view'); }
    const poses = f.hands.map(h => pose(h, options.mirror)).sort((a, b) => a.x - b.x);
    const g = poses.length === 1 ? gestures(poses[0].hand, options.sensitivity) : null;
    const nextMode = g?.['middle-finger'] ? 'stop' : g?.['open-palm'] ? 'swipe' :
      poses.length === 2 && poses.every(p => framing(p, options.sensitivity)) ? 'expand' : null;
    if (this.locked) {
      if (!nextMode) this.releaseAt ??= now; else this.releaseAt = null;
      if (this.releaseAt !== null && now - this.releaseAt >= 300 && now >= this.cooldownUntil) this.locked = false;
      this.clear(); return idle('Lower your hands briefly before the next gesture');
    }
    if (!nextMode) { this.clear(); return idle('Hold one open palm, frame with two hands, or hold only the middle finger'); }
    if (nextMode !== this.mode) { this.clear(); this.mode = nextMode; }
    const previous = this.samples.at(-1);
    if (previous && poses.some((p, i) => {
      const old = previous.poses[i];
      return !old || p.hand.chirality !== old.hand.chirality || Math.hypot(p.x - old.x, p.y - old.y) > 0.16 || p.size / old.size > 1.3 || old.size / p.size > 1.3;
    })) { this.clear(); this.mode = nextMode; }
    this.samples.push({ at: now, poses });
    const first = this.samples[0], elapsed = now - first.at;
    const fire = (action: DeskGestureAction): DeskGestureReading => {
      this.locked = true; this.releaseAt = null; this.cooldownUntil = now + 1000; this.clear();
      return { action, hint: action === 'stop-camera' ? 'Middle finger held · stopping camera' : action === 'expand' ? 'Two hands widened · camera view doubled' : `${action === 'swipe-right' ? 'Right' : 'Left'} swipe detected`, progress: 1 };
    };
    if (nextMode === 'stop') {
      if (Math.hypot(poses[0].x - first.poses[0].x, poses[0].y - first.poses[0].y) > 0.08) { this.clear(); return idle('Hold the middle finger still to stop'); }
      if (elapsed >= 700 && this.samples.length >= 5) return fire('stop-camera');
      return idle('Middle finger · hold to stop camera', Math.min(1, elapsed / 700));
    }
    if (nextMode === 'swipe') {
      // First establish a stationary open palm, then one deliberate horizontal stroke.
      const anchor = this.samples.find(s => s.at - first.at >= 300);
      if (!anchor) return idle('Hold an open palm briefly, then swipe left or right', Math.min(1, elapsed / 300));
      const before = this.samples.filter(s => s.at <= anchor.at);
      if (before.some(s => Math.hypot(s.poses[0].x - first.poses[0].x, s.poses[0].y - first.poses[0].y) > 0.045)) {
        this.clear(); return idle('Start with a still open palm');
      }
      const dx = poses[0].x - anchor.poses[0].x, dy = Math.abs(poses[0].y - anchor.poses[0].y);
      const stroke = this.samples.filter(s => s.at >= anchor.at);
      const direction = Math.sign(dx);
      const reversals = stroke.slice(1).some((s, i) => (s.poses[0].x - stroke[i].poses[0].x) * direction < -0.025);
      if (now - anchor.at > 900 || dy > 0.09 || reversals) { this.clear(); return idle('Swipe horizontally in one direction'); }
      if (Math.abs(dx) >= 0.20 && Math.abs(dx) >= dy * 3 && now - anchor.at >= 150 && stroke.length >= 3) return fire(dx > 0 ? 'swipe-right' : 'swipe-left');
      return idle('Open palm ready · swipe across the view', Math.min(1, Math.abs(dx) / 0.2));
    }
    const startGap = first.poses[1].x - first.poses[0].x, gap = poses[1].x - poses[0].x;
    const left = first.poses[0].x - poses[0].x, right = poses[1].x - first.poses[1].x;
    if (elapsed > 1600 || startGap < 0.12 || poses.some((p, i) => Math.abs(p.y - first.poses[i].y) > 0.10 || Math.abs(p.size / first.poses[i].size - 1) > 0.3)) {
      this.clear(); return idle('Frame a shape with two hands, then widen both sides');
    }
    if (elapsed >= 350 && this.samples.length >= 4 && gap >= startGap * 1.55 && gap - startGap >= 0.18 && left >= 0.07 && right >= 0.07) return fire('expand');
    return idle('Two hands · widen the square or sphere', Math.min(1, Math.max(0, gap - startGap) / 0.18));
  }
}
