// ── tai/docWork.ts (v6.8.8.10 session 5, Gate C; Ty 12-21, locked) — the Document work look, its words and its clock ──
// [Ty, 12-21: "Measured pacing and a Pronounced synaptic cascade, looping until the document work completes".] While a
// document tool runs, TIA's web alternates two phases: a short editorial word (DRAFT, EDIT, ALIGN, PARSE, FORMAT, SAVE,
// REVISE, WRITE: a fresh one each cycle) that her nodes spring into, in warm glyphs with a scan from left to right (2.6 s,
// Measured), then her sphere again with bright wave-fronts running through several regions of the web (2.8 s, Pronounced).
// The scene (taiScene.ts) draws it; this module is the pure part: the words as dots, and which phase a moment is in.

export const DOC_WORDS: readonly string[] = Object.freeze(['DRAFT', 'EDIT', 'ALIGN', 'PARSE', 'FORMAT', 'SAVE', 'REVISE', 'WRITE']);
/** Measured: the word holds for 2.6 s; Pronounced: the cascade runs 2.8 s. One cycle is 5.4 s. */
export const DOC_WORD_S = 2.6, DOC_CASCADE_S = 2.8, DOC_CYCLE_S = DOC_WORD_S + DOC_CASCADE_S;
/** The cascade's wave-fronts: how many regions light, and how far apart they start (s). */
export const DOC_CASCADE_FRONTS = 3, DOC_CASCADE_STAGGER_S = 0.55;

/* A 5×7 dot font for the letters the words use: each row a 5-bit mask, the high bit on the left. Crisp at any size and the
   same on every Mac (no font, no canvas). */
const GLYPHS: Readonly<Record<string, readonly number[]>> = Object.freeze({
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
});
export const docGlyphKnown = (ch: string): boolean => !!GLYPHS[ch];

/** A word as dots, centred on (0, 0), x to the right and y up, its width `width` (local units); each dot's `u` is its place
 *  from the left edge (0) to the right (1), for the scan. Unknown letters are a gap. Pure. */
export function wordDots(word: string, width = 236): Array<{ x: number; y: number; u: number }> {
  const letters = [...word.toUpperCase()], cols = letters.length * 6 - 1;
  if (cols <= 0) return [];
  const step = width / Math.max(1, cols - 1), out: Array<{ x: number; y: number; u: number }> = [];
  letters.forEach((ch, li) => {
    const rows = GLYPHS[ch]; if (!rows) return;
    rows.forEach((mask, r) => { for (let c = 0; c < 5; c++) if (mask & (1 << (4 - c))) { const col = li * 6 + c; out.push({ x: (col - (cols - 1) / 2) * step, y: (3 - r) * step, u: cols > 1 ? col / (cols - 1) : 0.5 }); } });
  });
  return out;
}

/** Where a moment of the loop is (seconds since the document work began): the phase, its cycle and the time inside the
 *  phase, and how far the word's scan has gone (0..1, the word phase only). Pure. */
export function docPhaseAt(t: number): { phase: 'word' | 'cascade'; cycle: number; inPhase: number; scan: number } {
  const s = Math.max(0, t), cycle = Math.floor(s / DOC_CYCLE_S), r = s - cycle * DOC_CYCLE_S;
  return r < DOC_WORD_S ? { phase: 'word', cycle, inPhase: r, scan: Math.min(1, r / DOC_WORD_S) } : { phase: 'cascade', cycle, inPhase: r - DOC_WORD_S, scan: 1 };
}
/** The word of a cycle: a fresh one each cycle (never the same twice in a row), in an order that starts from `seed`. Pure. */
export function docWordFor(cycle: number, seed = 0): string {
  const n = DOC_WORDS.length, stride = 3;   // 3 and 8 share no factor: every word comes round before any repeats
  return DOC_WORDS[(((seed + cycle * stride) % n) + n) % n]!;
}
/** Which of a word's dots node `i` of `n` takes: the dots are shared out in order, so every dot has a node while there are
 *  enough, and with more nodes than dots the extra ones double up (slightly behind). Pure. */
export const dotOfNode = (i: number, dots: number): number => (dots > 0 ? i % dots : -1);
