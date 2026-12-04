// ── costBasis.ts (v6.8.8.5 session 4, Gate P) — one wording for a figure LocAI computed itself ─────────────────────────
//
// Almost every dollar figure LocAI shows is its own arithmetic: the provider's reported token counts times LocAI's dated
// list price. It is not the provider's bill (Ty's 12-02 trace: a five-cent gap between LocAI's figure and a console). The
// figure says so wherever it is shown, in these words. A provider-reported amount says "actual"; a guess before a call
// says "est.".
export const DERIVED_WORDS = 'derived from token counts';
export const DERIVED_TITLE = "LocAI's own figure: the provider's reported token counts times LocAI's dated list price. It is not the provider's bill; the provider's console is.";
/** "$0.0123 · derived from token counts". */
export const derivedUsd = (usd: string): string => `${usd} · ${DERIVED_WORDS}`;
/** The basis of a set of spend figures, in words: all actual, all derived, or both. */
export function basisWords(kinds: ReadonlyArray<string>): string {
  const actual = kinds.some(k => k === 'provider-actual'), derived = kinds.some(k => k === 'derived' || k === 'partial' || k === 'legacy');
  return actual && derived ? `partly actual, partly ${DERIVED_WORDS}` : actual ? 'actual (provider-reported)' : DERIVED_WORDS;
}
