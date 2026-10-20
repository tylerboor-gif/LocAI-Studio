/* ── Renderer contract (v5.0) ─────────────────────────────────────────────────
 *
 * Both renderers implement exactly this, so `SurfaceField` never branches on
 * which one it got. Tier changes swap the implementation behind the same five
 * methods; nothing above this line knows whether it is talking to WebGL or to a
 * 2D context.
 */

export interface FieldRenderer {
  /** v6.8.5.2 — which implementation this is (only 'webgl' can deform the field around the composer void). */
  readonly kind?: 'webgl' | 'canvas';
  /** Size in CSS px and the device-pixel ratio actually being used. */
  resize(cssW: number, cssH: number, dpr: number): void;
  /**
   * Draw one frame.
   * Returns the CPU cost in ms, which the watchdog uses. A renderer that drew
   * nothing this frame (nothing changed) returns 0.
   */
  frame(nowMs: number): number;
  /** Re-read colours after a space or theme change. */
  repalette(): void;
  /** Release every GPU resource. Must be safe to call twice. */
  destroy(): void;
}

/**
 * Device-pixel-ratio cap.
 *
 * A Retina display is 2×, which is FOUR TIMES the fragments — and the field is
 * deliberately low-frequency, so those extra fragments buy nothing anybody can
 * see. 1.5 keeps the lattice edges crisp (they are antialiased analytically via
 * `fwidth`, not by supersampling) at 56% of the cost of full 2×.
 *
 * This matters more here than in a normal web app: the same GPU may be holding
 * twelve gigabytes of model weights while Forge or unComfy generates.
 */
export const MAX_DPR = 1.5;

export function effectiveDpr(): number {
  return Math.min(window.devicePixelRatio || 1, MAX_DPR);
}

/** Pointer speed in px/s → 0..1. 2200px/s is a brisk flick across a laptop screen. */
export function normaliseSpeed(pxPerSec: number): number {
  return Math.min(1, pxPerSec / 2200);
}

/**
 * Dwell seconds → 0..1, with a deadband.
 *
 * The first ~180ms of stillness is just the gap between two movements, not an
 * intention. Without the deadband the lattice starts breathing during every
 * pause in a normal mouse gesture, which reads as instability rather than as
 * attention.
 */
export function normaliseDwell(seconds: number): number {
  return Math.min(1, Math.max(0, (seconds - 0.18) / 1.1));
}
