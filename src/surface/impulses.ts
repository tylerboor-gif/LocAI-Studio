/* ── Impulses (v5.0) ──────────────────────────────────────────────────────────
 *
 * A click is felt across the whole app because there is exactly one surface and
 * it knows where you touched it.
 *
 * THE SHAPE OF THIS FILE IS THE CONTRACT (C15). A fixed-size ring buffer of
 * plain numbers, packed into a `Float32Array` the renderer already owns. No
 * component holds animation state, nothing subscribes, nothing re-renders, and
 * the ninth impulse overwrites the first. It is bounded by construction rather
 * than by anybody remembering to clean up — which matters, because the failure
 * mode of the alternative is an unbounded array of decorations growing behind a
 * user who is just clicking around.
 *
 * WHY NOT REACT STATE. ARCHITECTURE's performance budget is explicit:
 * "Reveal-on-hover is CSS, never React state. Re-rendering a panel of live
 * controls on mouse movement is what stuttered." A ripple is that same problem
 * with a shorter fuse. Nothing in this path touches the React tree, so a click
 * cannot stutter a page — the worst it can do is write eight floats.
 *
 * COORDINATES ARE VIEWPORT PIXELS, and the field is `position: fixed`, so there
 * is no scroll offset to reconcile and no container to clip against. That is
 * the same trick `.app-backdrop-cursor` has used since v4.10.2.
 */

/** Kinds. The shader reads these to shape the wave — see field.glsl.ts. */
export const IMPULSE_CLICK = 0;    // a tap anywhere: quick, tight, local
export const IMPULSE_NAV = 1;      // a route change: slower, wider, travels
export const IMPULSE_EVENT = 2;    // something completed: a soft bloom

/**
 * Eight. Enough that a fast double-click and a nav change coexist; small enough
 * that the uniform block stays trivial. Raising this is a shader change too —
 * the loop bound is compiled in.
 */
export const MAX_IMPULSES = 8;

/** Floats per impulse in the packed array: x, y, age(seconds), strength+kind. */
export const IMPULSE_STRIDE = 4;

/** Seconds until an impulse has decayed to nothing and stops being packed. */
export const IMPULSE_LIFE = 1.15;

interface Impulse {
  x: number; y: number; t0: number; strength: number; kind: number;
}

const ring: Impulse[] = Array.from({ length: MAX_IMPULSES }, () => ({
  x: 0, y: 0, t0: -1e9, strength: 0, kind: 0,
}));
let head = 0;

/**
 * Record a touch. Called from the pointer bus for raw clicks and from
 * `useImpulse` for components that want to ripple from their own geometry.
 *
 * Deliberately not throttled: it is four number writes, and throttling it would
 * swallow the second half of a double-click, which is precisely the interaction
 * most worth feeling.
 */
export function emitImpulse(x: number, y: number, strength = 1, kind = IMPULSE_CLICK): void {
  const slot = ring[head];
  slot.x = x;
  slot.y = y;
  slot.t0 = performance.now();
  slot.strength = strength;
  slot.kind = kind;
  head = (head + 1) % MAX_IMPULSES;
}

/**
 * Pack live impulses into `out` for upload as a uniform.
 * Returns the count actually written; the renderer uploads only that many, so a
 * quiet app costs one `uniform1i` and nothing else.
 *
 * `out` must be at least MAX_IMPULSES * IMPULSE_STRIDE long and is reused every
 * frame by the caller — this function allocates nothing.
 */
export function packImpulses(now: number, out: Float32Array): number {
  let n = 0;
  for (let i = 0; i < MAX_IMPULSES; i++) {
    const s = ring[i];
    const age = (now - s.t0) / 1000;
    if (age < 0 || age > IMPULSE_LIFE) continue;
    const o = n * IMPULSE_STRIDE;
    out[o] = s.x;
    out[o + 1] = s.y;
    out[o + 2] = age;
    // Strength and kind share a float: kind is a small integer, strength is
    // 0..1. `kind + strength` is unambiguous to `floor`/`fract` in GLSL and
    // saves a uniform slot. Strength is clamped below 1 so it can never carry
    // into the integer part and be read as the next kind up.
    out[o + 3] = s.kind + Math.min(0.999, Math.max(0, s.strength));
    n++;
  }
  return n;
}

/** True if anything is still decaying. Lets the render loop idle when still. */
export function hasLiveImpulses(now: number): boolean {
  for (let i = 0; i < MAX_IMPULSES; i++) {
    const age = (now - ring[i].t0) / 1000;
    if (age >= 0 && age <= IMPULSE_LIFE) return true;
  }
  return false;
}

/** Drop everything in flight. Used when the field demotes tier mid-animation. */
export function clearImpulses(): void {
  for (const s of ring) s.t0 = -1e9;
}
