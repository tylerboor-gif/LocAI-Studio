// ── scripts/tai-native/analysis-rate.mjs (v6.8.7.3 D6) — the Desk Lab's adaptive analysis rate, fixture-twin side ──
//
// Mirror of scripts/tai-native/Senses/AnalysisRate.swift, line for line in behaviour. The camera delivers frames at its
// own rate (often 30 a second); LocAI Senses analyses only some of them: 5 a second while no hand is in view, 15 while
// one is. A hand seen in one analysed frame switches up at once (so a gesture is never missed at the slow rate); no hand
// for DOWN_AFTER_MS switches down (so a hand flickering out for a moment doesn't halve the rate). Frames are dropped by
// timestamp with a small tolerance, so a 30-a-second camera gives a steady 15 rather than 10.
// The Swift simulation test (tests/live-session/v6873-desk-rate-swift.ts) runs both on the same timeline.

export const IDLE_FPS = 5;
export const HAND_FPS = 15;
export const MOVING_FPS = 30;
export const DOWN_AFTER_MS = 1000;
export const STILL_AFTER_MS = 500;
/** A frame is admitted when at least (1 − TOLERANCE) of the current interval has passed since the last admitted one. */
export const TOLERANCE = 0.15;

export class AnalysisRate {
  constructor({ maxFps = HAND_FPS } = {}) {
    this.handFps = Math.max(1, Math.min(HAND_FPS, Number(maxFps) || HAND_FPS));
    this.movingFps = Math.max(this.handFps, Math.min(MOVING_FPS, Number(maxFps) || HAND_FPS));
    this.idleFps = Math.min(IDLE_FPS, this.handFps);
    this.fps = this.idleFps;
    this.lastAdmitMs = -Infinity;
    this.lastHandMs = -Infinity;
    this.lastMovingMs = -Infinity;
  }
  /** Should the frame captured at `nowMs` be analysed? */
  admit(nowMs) {
    if (nowMs - this.lastAdmitMs < (1000 / this.fps) * (1 - TOLERANCE)) return false;
    this.lastAdmitMs = nowMs;
    return true;
  }
  /** After an analysed frame: how many hands it held, and whether one moved since the frame before (D8: 30 a second while
   *  a hand is moving, when maxFps allows; `cool` false holds it at the resting rate). Returns the rate now in force. */
  observe(hands, nowMs, moving = false, cool = true) {
    if (hands > 0) {
      this.lastHandMs = nowMs;
      if (moving) this.lastMovingMs = nowMs;
      this.fps = cool && nowMs - this.lastMovingMs < STILL_AFTER_MS ? this.movingFps : this.handFps;
    } else if (this.fps !== this.idleFps && nowMs - this.lastHandMs >= DOWN_AFTER_MS) this.fps = this.idleFps;
    return this.fps;
  }
}

/** A scripted timeline for the mirror test: camera frames every `frameMs`, `hands(t)` hands in each. Returns the
 *  admitted frame times and the rate reported with each. Same function exists in the Swift simulation's main. */
export function simulate({ frameMs = 1000 / 30, durationMs = 4000, maxFps = HAND_FPS, hands = () => 0, moving = () => false } = {}) {
  const rate = new AnalysisRate({ maxFps }), out = [];
  for (let i = 0; i * frameMs <= durationMs; i++) {
    const t = Math.round(i * frameMs * 1000) / 1000;
    if (!rate.admit(t)) continue;
    out.push({ t, fps: rate.observe(hands(t), t, moving(t)) });
  }
  return out;
}
