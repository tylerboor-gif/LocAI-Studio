/* ── The pointer bus (v5.0) ───────────────────────────────────────────────────
 *
 * ONE pointer owner for the whole application. C11a.1 has said "exactly one
 * pointer listener" since v4.10.2, and this file is now where that one lives —
 * it replaces the inline `useEffect` that sat in App.tsx from v4.5, rather than
 * joining it. If you are reading this because you want the cursor position
 * somewhere new: import `pointer` and read it. Do not add a listener.
 *
 * WHAT IT KEPT. The v4.5 contract is preserved exactly: `--wl-mx` / `--wl-my`
 * are still written on `:root`, still rAF-coalesced so a fast mouse cannot
 * queue more than one write per frame, and still not written at all under
 * reduced motion — which deliberately leaves the CSS `var()` fallbacks in
 * charge, because the consuming rules in 07-welcome-comb.css and 09-backdrop.css
 * do NOT declare their own defaults. Every existing consumer keeps working
 * untouched.
 *
 * WHAT IT ADDS, and why it is free. The Surface field wants to know how you are
 * moving, not just where. Velocity and dwell are derived inside the rAF callback
 * that was already scheduled, from numbers that were already being read, so the
 * cost of both is a handful of subtractions per frame.
 *
 * DWELL IS NOT A TIMER. It is `now - lastMoveAt`, computed by whoever asks.
 * A stationary pointer therefore fires no events, schedules no frames and
 * costs nothing at all — the field simply notices that the timestamp is old.
 * An interval would have burned a wakeup per tick to observe nothing happening.
 *
 * `pointerdown` lives here too. That is a second event *type*, not a second
 * tracker: one module owns the pointer, and clicks are how the surface learns
 * it was touched. Splitting it out would recreate exactly the duplicate-owner
 * problem this file exists to prevent.
 */

import { emitImpulse, IMPULSE_CLICK } from './impulses';

export interface PointerState {
  /** Viewport coordinates, rAF-coalesced. -9999 until the pointer is first seen. */
  x: number;
  y: number;
  /** Smoothed velocity in px/sec. */
  vx: number;
  vy: number;
  /** |v|, px/sec, smoothed. */
  speed: number;
  /** `performance.now()` of the last real movement. Dwell = now - lastMoveAt. */
  lastMoveAt: number;
  /** False while the pointer is outside the window; the field relaxes. */
  inside: boolean;
  /** Set once at attach. Consumers should honour it rather than re-querying. */
  reduced: boolean;
}

/**
 * The live state object. Never reallocated, so a render loop can hold this
 * reference forever and read it every frame without touching the allocator.
 * Treat it as read-only; nothing outside this module writes to it.
 */
export const pointer: PointerState = {
  x: -9999, y: -9999,
  vx: 0, vy: 0, speed: 0,
  lastMoveAt: 0,
  inside: false,
  reduced: false,
};

/** Seconds of stillness. Cheap, allocation-free, computed on demand. */
export function dwellSeconds(now: number): number {
  if (!pointer.inside || pointer.lastMoveAt === 0) return 0;
  return (now - pointer.lastMoveAt) / 1000;
}

let attached = false;

/**
 * Attach the single listener. Idempotent: a second call is a no-op, so a
 * double-mount under StrictMode cannot produce two writers.
 * Returns a detach function.
 */
export function attachPointerBus(): () => void {
  if (attached) return () => {};
  attached = true;

  const reduced = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  pointer.reduced = reduced;

  // Raw target values, written by the event and read by the frame.
  let tx = 0, ty = 0;
  let lastX = 0, lastY = 0, lastT = 0;
  let seen = false;
  let queued = false;

  const flush = () => {
    queued = false;
    const now = performance.now();

    if (seen) {
      const dt = Math.max(1, now - lastT) / 1000;   // seconds, floored at 1ms
      const nvx = (tx - lastX) / dt;
      const nvy = (ty - lastY) / dt;
      // One-pole smoothing. Raw frame-to-frame velocity is far too jittery to
      // drive a visual — a single dropped frame doubles it.
      pointer.vx += (nvx - pointer.vx) * 0.25;
      pointer.vy += (nvy - pointer.vy) * 0.25;
      pointer.speed = Math.hypot(pointer.vx, pointer.vy);
    }

    lastX = tx; lastY = ty; lastT = now; seen = true;
    pointer.x = tx; pointer.y = ty;
    pointer.lastMoveAt = now;
    pointer.inside = true;

    // The v4.5 write, unchanged. Under reduced motion we never get here.
    const r = document.documentElement.style;
    r.setProperty('--wl-mx', `${tx}px`);
    r.setProperty('--wl-my', `${ty}px`);
  };

  const onMove = (e: PointerEvent) => {
    tx = e.clientX; ty = e.clientY;
    if (queued) return;
    queued = true;
    requestAnimationFrame(flush);
  };

  const onLeave = () => {
    pointer.inside = false;
    pointer.vx = 0; pointer.vy = 0; pointer.speed = 0;
  };
  const onEnter = () => { pointer.inside = true; };

  /**
   * Every click the surface is allowed to feel. `pointerdown`, not `click`, so
   * the ripple leaves at the moment of contact rather than on release — a
   * ~120ms difference that is the whole distinction between a control that
   * responds and one that acknowledges.
   *
   * Capture phase, because a `stopPropagation` anywhere in the app (the filter
   * bar does exactly this, deliberately — see C6b.6) must not silently make
   * that region of the UI feel dead.
   *
   * Passive: this never calls preventDefault and must never delay a real
   * interaction to draw a decoration.
   */
  const onDown = (e: PointerEvent) => {
    if (pointer.reduced) return;
    // A drag on the Gallery wall or a chip is a sustained gesture, not a tap.
    // Rippling on it competes with the drag's own feedback.
    const t = e.target as HTMLElement | null;
    const strength = t?.closest?.('[draggable="true"], .gal-card, input, textarea') ? 0.45 : 1;
    emitImpulse(e.clientX, e.clientY, strength, IMPULSE_CLICK);
  };

  if (!reduced) {
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    document.addEventListener('pointerleave', onLeave);
    document.addEventListener('pointerenter', onEnter);
  }

  return () => {
    attached = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown, { capture: true } as EventListenerOptions);
    document.removeEventListener('pointerleave', onLeave);
    document.removeEventListener('pointerenter', onEnter);
  };
}
