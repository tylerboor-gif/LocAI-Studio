// ── tai/mobileWork.ts (v6.8.8.14 session 2, Gate 0.4) — "Answering iPhone": her web as four cellular signal bars ──
// [Ty, 12-25: while she answers his iPhone, her web at the Mac glides into 4 ascending signal bars inside the horizon ring, pulsing left to right
// like a beam in cool cyan and blue-violet, and dissolves back into her sphere when the phone's reply is done.] The same choreography as Document
// work (docWork.ts): the scene (taiScene.ts) springs each node to a place given here. This module is the pure part: the four bars as places for her nodes,
// and how lit a place is at a moment.

export const SIGNAL_BARS = 4;
/** The mark, in her own units (the photon ring is about 190 out): its width and its tallest bar. It stays inside the ring at every size. */
export const BARS_WIDTH = 196, BARS_HEIGHT = 178;
/** How tall each bar is, of the tallest. */
export const BAR_SHARE: readonly number[] = Object.freeze([0.34, 0.56, 0.78, 1]);
const BAR_GAP = 0.46;   // of a bar's width
/** One beam crosses from the first bar to the last in this long, then she rests for a breath (s). */
export const BEAM_S = 1.25, BEAM_REST_S = 0.55, BEAM_CYCLE_S = BEAM_S + BEAM_REST_S;
/** Reduced motion and Calm: no beam; the whole mark breathes, this slowly (s), drawn this often (ms). */
export const STILL_BREATH_S = 5.2, STILL_FRAME_MS = 125;
/** Cyan at the first bar, blue-violet at the last. */
export const BAR_NEAR: readonly [number, number, number] = Object.freeze([0.18, 0.86, 1]) as never, BAR_FAR: readonly [number, number, number] = Object.freeze([0.5, 0.46, 1]) as never;

/** One node's place: x to the right and y up from the middle, which bar (0 the shortest), how far up it (0..1). */
export interface BarPlace { x: number; y: number; bar: number; up: number }
export const barWidth = (width = BARS_WIDTH): number => width / (SIGNAL_BARS + BAR_GAP * (SIGNAL_BARS - 1));
/** A place for each of `n` nodes: the bars share them by their size, each bar filled in even rows from its foot, its ends rounded. Every bar has nodes
 *  as long as there are four of them. Pure: the same `n` gives the same places. */
export function barPlaces(n: number, width = BARS_WIDTH, height = BARS_HEIGHT): BarPlace[] {
  if (n <= 0) return [];
  const w = barWidth(width), step = w * (1 + BAR_GAP), total = BAR_SHARE.reduce((a, b) => a + b, 0), counts = BAR_SHARE.map(s => Math.max(1, Math.floor(n * s / total)));
  for (let i = 0; counts.reduce((a, b) => a + b, 0) < n; i++) counts[SIGNAL_BARS - 1 - (i % SIGNAL_BARS)]!++;
  const out: BarPlace[] = [];
  counts.forEach((count, bar) => {
    const h = height * BAR_SHARE[bar]!, foot = -height / 2, left = -width / 2 + bar * step, cols = Math.max(1, Math.round(Math.sqrt(count * w / h))), rows = Math.ceil(count / cols), r = Math.min(w, h) * 0.2;
    for (let k = 0; k < count && out.length < n; k++) {
      const row = Math.floor(k / cols), inRow = Math.min(cols, count - row * cols), col = k % cols, up = rows > 1 ? row / (rows - 1) : 0.5;
      // The outer nodes of the first and last rows step in, so a bar's ends read round.
      const edge = Math.min(row, rows - 1 - row) * (h / Math.max(1, rows - 1)), pull = edge < r ? r - Math.sqrt(Math.max(0, r * r - (r - edge) * (r - edge))) : 0, half = Math.max(0, w / 2 - pull);
      out.push({ x: left + w / 2 + (inRow > 1 ? (col / (inRow - 1)) * 2 - 1 : 0) * half, y: foot + up * h, bar, up });
    }
  });
  return out;
}
/** How lit a place is, 0..1, `t` seconds in: a beam that climbs each bar as it passes from left to right, over bars that never go dark. Still: every bar
 *  the same, breathing. Pure. */
export function barLight(t: number, bar: number, up: number, still = false): number {
  if (still) return 0.62 + 0.14 * Math.sin((t / STILL_BREATH_S) * 2 * Math.PI);
  const at = (Math.max(0, t) % BEAM_CYCLE_S) / BEAM_S, mine = (bar + 0.35 * up) / (SIGNAL_BARS - 0.65), since = at - mine;
  const crest = since < 0 ? Math.max(0, 1 + since / 0.12) : Math.max(0, 1 - since / 0.55);
  return 0.42 + 0.58 * crest * crest;
}
/** A bar's own colour. Pure. */
export const barColor = (bar: number): [number, number, number] => { const k = SIGNAL_BARS > 1 ? bar / (SIGNAL_BARS - 1) : 0; return [0, 1, 2].map(a => BAR_NEAR[a]! + (BAR_FAR[a]! - BAR_NEAR[a]!) * k) as [number, number, number]; };

/** Which figure her web should make now, given the one it is in and how far in it is: a figure is left for her sphere before another begins, so nothing
 *  jumps from one to the other. Pure. */
export function nextFigure<T extends string>(now: T | null, want: T | null, mix: number): { figure: T | null; target: 0 | 1 } {
  if (want === now) return { figure: now, target: now ? 1 : 0 };
  return mix > 0.02 ? { figure: now, target: 0 } : { figure: want, target: want ? 1 : 0 };
}
