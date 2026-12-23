// ── tai/dreaming.ts (v6.8.8.11 session 2, Gate A; Ty 12-22, locked) — the Dreaming look: an octopus's sleep, in one loop ──
// While the sleep pass runs, TIA dreams. One state, three phases that turn by themselves:
//   camouflage     her light sinks towards the dark, her colours go quiet, she breathes slowly;
//   surge          chromatophores: slow bands of violet, indigo, cyan, magenta, coral and amber cross her network while it
//                  changes shape along its own normals and lobes;
//   consolidation  the bands draw back into deep indigo and violet, and the loop closes where it began.
// Both strengths are continuous over the whole loop, so no phase ever snaps. The scene (taiScene.ts) draws it; this module is
// the pure part (it imports nothing). His three sliders scale it: shapeshift depth, chromatophore richness, camouflage fade.

export type DreamPhase = 'camouflage' | 'surge' | 'consolidation';
export const DREAM_CAMOUFLAGE_S = 7, DREAM_SURGE_S = 13, DREAM_SETTLE_S = 8, DREAM_CYCLE_S = DREAM_CAMOUFLAGE_S + DREAM_SURGE_S + DREAM_SETTLE_S;
/** How long the colours take to rise out of the camouflage and to draw back again (s). */
export const DREAM_RISE_S = 4.5, DREAM_FALL_S = 6;
/** Camouflage never leaves entirely: this much of it stays under the surge. */
const CAMO_UNDER = 0.18;
export type Rgb = readonly [number, number, number];
export interface DreamSettings { /** shapeshift depth, 0..1 */ shape: number; /** chromatophore richness, 0..1 */ chroma: number; /** camouflage fade, 0..1 */ fade: number }
export const DREAM_DEFAULTS: Readonly<DreamSettings> = Object.freeze({ shape: 1, chroma: 1, fade: 1 });
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

/** Where a moment of the loop is (seconds since she fell asleep): its phase, and how strong the camouflage and the surge are
 *  (0..1). Continuous, the loop's end meeting its beginning. Pure. */
export function dreamAt(t: number): { phase: DreamPhase; cycle: number; inPhase: number; camo: number; surge: number } {
  const s = Math.max(0, t), cycle = Math.floor(s / DREAM_CYCLE_S), r = s - cycle * DREAM_CYCLE_S;
  const at = (surge: number, phase: DreamPhase, inPhase: number) => ({ phase, cycle, inPhase, surge, camo: 1 - (1 - CAMO_UNDER) * surge });
  if (r < DREAM_CAMOUFLAGE_S) return at(0, 'camouflage', r);
  if (r < DREAM_CAMOUFLAGE_S + DREAM_SURGE_S) return at(smooth((r - DREAM_CAMOUFLAGE_S) / DREAM_RISE_S), 'surge', r - DREAM_CAMOUFLAGE_S);
  const q = r - DREAM_CAMOUFLAGE_S - DREAM_SURGE_S;
  return at(1 - smooth(q / DREAM_FALL_S), 'consolidation', q);
}

/** The chromatophores' colours, in order; the ring closes from amber back to violet. Linear RGB, as her clusters' (taiModel.ts):
 *  deeper here than they look on screen. */
export const DREAM_PALETTE: readonly Rgb[] = Object.freeze([
  [0.28, 0.07, 0.92],   // deep violet
  [0.10, 0.16, 1.00],   // indigo
  [0.04, 0.72, 0.95],   // cyan
  [0.95, 0.10, 0.62],   // magenta
  [1.00, 0.28, 0.20],   // warm coral
  [1.00, 0.55, 0.14],   // amber
] as const);
/** Her camouflage: near the dark of the stage. */
export const DREAM_CAMO: Rgb = [0.20, 0.23, 0.38];
/** What the waves draw back to: calm indigo-violet. */
export const DREAM_SETTLED: Rgb = [0.24, 0.18, 0.80];
/** The colour at place `u` on the palette's ring (any number; whole turns are the same). Pure. */
export function dreamHue(u: number): [number, number, number] {
  const n = DREAM_PALETTE.length, x = (((u % 1) + 1) % 1) * n, i = Math.floor(x) % n, f = smooth(x - Math.floor(x)), a = DREAM_PALETTE[i]!, b = DREAM_PALETTE[(i + 1) % n]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
/** The band crossing a node: its place on the palette and how lit its patch is (0..1). `d` is the node's unit direction, `phase`
 *  its own small offset (0..2π), `clock` the waves' own clock in seconds (it runs slower under reduced motion). Pure. */
export function dreamWave(d: Rgb, phase: number, clock: number): { hue: number; lit: number } {
  const along = d[0] * 0.52 + d[1] * 0.78 + d[2] * 0.35, across = d[0] * -0.66 + d[1] * 0.18 + d[2] * 0.73;
  const swirl = 0.16 * Math.sin(across * 3.1 + clock * 0.21);
  const hue = along * 0.36 + swirl - clock * 0.045 + 0.02 * Math.sin(phase);
  const band = 0.5 + 0.5 * Math.sin(TAU * (along * 0.95 + swirl * 1.4 - clock * 0.11) + 0.5 * Math.sin(phase));
  const patch = 0.5 + 0.5 * Math.sin(across * 4.3 - clock * 0.33 + 0.8 * Math.sin(phase * 1.7));
  return { hue, lit: 0.25 + 0.75 * band * (0.45 + 0.55 * patch) };
}
/** How far a node moves along its own normal, about -1..1: a slow swell of the whole body and each cluster's lobe taking its
 *  turn. Pure. */
export function dreamShape(d: Rgb, lobes: readonly Rgb[], clock: number): number {
  let lobe = 0;
  for (let c = 0; c < lobes.length; c++) { const l = lobes[c]!, dot = Math.max(0, d[0] * l[0] + d[1] * l[1] + d[2] * l[2]); lobe += dot * dot * dot * Math.sin(clock * 0.46 + c * 2.1); }
  const swell = Math.sin(d[1] * 2.6 + clock * 0.37) * Math.cos(d[0] * 2.2 - clock * 0.29);
  return Math.max(-1, Math.min(1, lobe * 0.72 + swell * 0.38));
}
/** How far the largest swell moves a node (the network's radius is 130), at 100% shapeshift depth. */
export const DREAM_SHAPE_UNITS = 34;
/** What camouflage takes from her light at 100% fade; Mini TIA's small orb keeps more, so she never disappears. */
export const DREAM_FADE = 0.74, DREAM_FADE_MINI = 0.32;
/** What dreaming takes from the bloom even while the colours surge, so they stay deep; camouflage takes most of the rest. */
export const DREAM_BLOOM_LESS = 0.55;
/** Reduced motion or Calm: her shape holds still and the waves cross at this share of their speed. */
export const DREAM_STILL_WAVE = 0.3;
/** Reduced motion or Calm: how often the slow colours are drawn (ms); nothing moves, so this is enough. */
export const DREAM_STILL_FRAME_MS = 125;
