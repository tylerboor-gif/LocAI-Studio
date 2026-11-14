// ── senses/liftTriggers.ts (v6.8.7.3 D7, after Owner Checkpoint B) — noticing what Ty holds or frames ──
// Ty can't make the two-hand Expand gesture while he is holding something. So the Desk Lab watches the joints it already
// has (no model, no picture) for two plain things, per hand:
//
//   Hold it still       a hand that grips (not an open palm) and stays put HOLD_STILL_MS → `spot`: the Desk Lab asks LocAI
//                       Senses where the object is and draws a border around it. The border follows the hand (`follow`)
//                       until the hand opens or leaves (`lost`).
//   Raise it            that hand then comes toward the camera (it grows RAISE_GROWTH) and holds there → `raise`: lift it.
//   Frame it            two framing hands held still → `spot` (framed): a border around the thing between them. Widening
//                       them is the Expand gesture, which lifts it (deskGestures.ts; the stage asks `framedAim`).
//
// A hand at rest that opens flat is never a grip. A pinch that starts on the copy on the stage belongs to the copy
// (replicaGestures.ts), not to this watcher. Everything here is positions: 0–1 of the desk camera's picture, NOT mirrored.
import { confidentHand, gestures, reliableJoint, JOINT_NAMES, type TrackedHand } from './deskLab';
import { framing } from './deskGestures';
import type { LiftAim } from './objectLift';

export const HOLD_STILL_MS = 450, HOLD_DRIFT = 0.035, RESPOT_MOVE = 0.1, RESPOT_MS = 2500, RAISE_GROWTH = 1.15, RAISE_HOLD_MS = 180, RAISE_REARM = 1.06, SAME_HAND = 0.16, FRAME_STILL_MS = 450;
export type LiftCue =
  | { type: 'spot'; hand: string; aim: LiftAim }
  | { type: 'follow'; hand: string; dx: number; dy: number }
  | { type: 'raise'; hand: string; aim: LiftAim }
  | { type: 'lost'; hand: string };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
/** The box of a hand's reliable joints (where the hand is; LocAI Senses finds the hand nearest it in its own still). */
export function handBox(h: TrackedHand): { x: number; y: number; w: number; h: number } | null {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0, n = 0;
  for (const name of JOINT_NAMES) { const j = h.joints[name]; if (!reliableJoint(j)) continue; n++; x0 = Math.min(x0, j[0]); x1 = Math.max(x1, j[0]); y0 = Math.min(y0, j[1]); y1 = Math.max(y1, j[1]); }
  return n >= 2 && x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
/** The part of the picture two hands frame: between their palms, about as tall as it is wide. `aspect` = width / height. */
export function framedAim(hands: TrackedHand[], aspect = 16 / 9): LiftAim | null {
  const ok = hands.filter(h => confidentHand(h));
  if (ok.length !== 2) return null;
  const c = ok.map(h => ({ x: (h.joints.wrist![0] + h.joints.middleMCP![0]) / 2, y: (h.joints.wrist![1] + h.joints.middleMCP![1]) / 2 })).sort((a, b) => a.x - b.x);
  const x0 = c[0]!.x, x1 = c[1]!.x, gap = x1 - x0;
  if (gap < 0.06) return null;
  const cy = (c[0]!.y + c[1]!.y) / 2, half = Math.min(0.5, Math.max(gap * aspect * 0.5, Math.abs(c[0]!.y - c[1]!.y) / 2 + 0.08));
  const y0 = clamp01(cy - half), y1 = clamp01(cy + half);
  return { mode: 'framed', focus: { x: clamp01(x0), y: y0, w: clamp01(x1) - clamp01(x0), h: y1 - y0 } };
}

interface Held { id: string; x: number; y: number; size: number; anchor: { x: number; y: number; at: number }; spotted: { x: number; y: number; at: number; size: number } | null; raisedAt: number | null; raised: boolean; seen: number }

export class LiftWatcher {
  private hands: Held[] = [];
  private ids = 0;
  private lastSeq = -1;
  private frame: { since: number; x0: number; x1: number; spotted: boolean } | null = null;
  reset() { this.hands = []; this.frame = null; this.lastSeq = -1; }

  /** `active`: gestures are armed and nothing else has the hands. `onCopy(x, y)`: that point is on the copy on the stage. */
  update(f: { seq: number; hands: TrackedHand[]; sourceWidth?: number; sourceHeight?: number }, o: { active: boolean; sensitivity: number; onCopy?: (x: number, y: number) => boolean }, now = Date.now()): LiftCue[] {
    const cues: LiftCue[] = [];
    const drop = () => { for (const h of this.hands) if (h.spotted) cues.push({ type: 'lost', hand: h.id }); if (this.frame?.spotted) cues.push({ type: 'lost', hand: 'frame' }); this.hands = []; this.frame = null; };
    if (!o.active) { drop(); return cues; }
    if (!Number.isSafeInteger(f.seq) || f.seq <= this.lastSeq) return cues;
    this.lastSeq = f.seq;
    const aspect = f.sourceWidth && f.sourceHeight ? f.sourceWidth / f.sourceHeight : 16 / 9;
    const sure = f.hands.filter(h => confidentHand(h));

    // ── two framing hands held still: a border around what is between them ──
    const pair = sure.length === 2 && sure.every(h => framing({ size: Math.hypot(h.joints.wrist![0] - h.joints.middleMCP![0], h.joints.wrist![1] - h.joints.middleMCP![1]), hand: h }, o.sensitivity)) ? framedAim(sure, aspect) : null;
    if (pair) {
      const x0 = pair.focus.x, x1 = pair.focus.x + pair.focus.w;
      if (!this.frame || Math.abs(x0 - this.frame.x0) > HOLD_DRIFT || Math.abs(x1 - this.frame.x1) > HOLD_DRIFT) {
        if (this.frame?.spotted) cues.push({ type: 'lost', hand: 'frame' });
        this.frame = { since: now, x0, x1, spotted: false };
      } else if (!this.frame.spotted && now - this.frame.since >= FRAME_STILL_MS) { this.frame.spotted = true; cues.push({ type: 'spot', hand: 'frame', aim: pair }); }
    } else if (this.frame) { if (this.frame.spotted) cues.push({ type: 'lost', hand: 'frame' }); this.frame = null; }

    // ── each gripping hand ──
    const next: Held[] = [];
    for (const h of sure) {
      const g = gestures(h, o.sensitivity), box = handBox(h);
      if (!box || g['open-palm'] || g['middle-finger'] || pair) continue;
      const x = box.x + box.w / 2, y = box.y + box.h / 2, size = Math.hypot(h.joints.wrist![0] - h.joints.middleMCP![0], h.joints.wrist![1] - h.joints.middleMCP![1]);
      const t = h.joints.thumbTip, i = h.joints.indexTip;
      if (g.pinch && t && i && o.onCopy?.((t[0] + i[0]) / 2, (t[1] + i[1]) / 2)) continue;   // that pinch is handling the copy
      const aim: LiftAim = { mode: 'held', focus: box };
      let s = this.hands.find(q => !next.includes(q) && Math.hypot(q.x - x, q.y - y) <= SAME_HAND);
      if (!s) { s = { id: `hand-${++this.ids}`, x, y, size, anchor: { x, y, at: now }, spotted: null, raisedAt: null, raised: false, seen: now }; next.push(s); continue; }
      next.push(s);
      const moved = Math.hypot(x - s.anchor.x, y - s.anchor.y);
      if (s.spotted) {
        const dx = x - s.x, dy = y - s.y;
        if (Math.hypot(dx, dy) > 0.002) cues.push({ type: 'follow', hand: s.id, dx, dy });
        // Raised toward the camera and held there: lift it. Once; lower it before another.
        const grown = size / s.spotted.size;
        if (!s.raised && grown >= RAISE_GROWTH) { s.raisedAt ??= now; if (now - s.raisedAt >= RAISE_HOLD_MS) { s.raised = true; s.raisedAt = null; cues.push({ type: 'raise', hand: s.id, aim }); } }
        else { s.raisedAt = null; if (s.raised && grown <= RAISE_REARM) s.raised = false; }
      }
      if (moved > HOLD_DRIFT) s.anchor = { x, y, at: now };
      else if (now - s.anchor.at >= HOLD_STILL_MS && (!s.spotted || (now - s.spotted.at >= RESPOT_MS && Math.hypot(x - s.spotted.x, y - s.spotted.y) > RESPOT_MOVE))) {
        s.spotted = { x, y, at: now, size }; s.raised = false; s.raisedAt = null;
        cues.push({ type: 'spot', hand: s.id, aim });
      }
      s.x = x; s.y = y; s.size = size; s.seen = now;
    }
    for (const gone of this.hands) if (!next.includes(gone) && gone.spotted) cues.push({ type: 'lost', hand: gone.id });
    this.hands = next;
    return cues;
  }
}
