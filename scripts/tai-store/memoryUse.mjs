// ── scripts/tai-store/memoryUse.mjs (v6.8.8.6 session 4, D1) — one measure of "the reply used this memory" ─────────────────
// Before: two measures of the same thing. Live (src/utils/tai/memory/usage.ts usedMemories): content words longer than two
// letters, a stop list, then "two shared words, or 40% of the memory's". Sleep (sleepLearn.mjs recallFit): words longer
// than three letters, no stop list, the same thresholds; its comment said it was the page's measure, and it was not. And
// sleep's demote step blamed every memory a corrected turn was given, whether or not the reply used it. Now this one pure
// module is the measure; the page imports it (memoryUse.d.mts) and sleep imports it. Deterministic; no model.
const STOP = new Set(['the', 'owner', 'owners', 'and', 'that', 'this', 'with', 'for', 'are', 'was', 'has', 'have', 'had', 'you', 'your', 'said', 'says', 'likes', 'prefers', 'uses', 'use', 'like', 'prefer', 'not', 'but', 'they', 'them', 'his', 'her', 'its', 'our', 'from', 'about', 'when', 'what', 'which', 'will', 'would', 'can', 'could', 'tai', 'tia', 'corrected']);
/** A text's content words, each once: lower case, longer than two letters, not a stop word, a plain ending taken off. */
export function memoryWords(s) {
  return [...new Set((String(s ?? '').toLowerCase().match(/[a-z0-9']+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')))];
}
export const USE_MIN_SHARED = 2, USE_MIN_SHARE = 0.4;
/** Did a reply use a memory? At least two of the memory's content words in the reply, or 40% of them. */
export function replyUsed(reply, memoryText) {
  const w = memoryWords(memoryText);
  if (!w.length) return false;
  const r = reply instanceof Set ? reply : new Set(memoryWords(reply));
  const hit = w.filter((x) => r.has(x)).length;
  return hit >= USE_MIN_SHARED || hit / w.length >= USE_MIN_SHARE;
}
/** The items a reply used, in their order. */
export function usedItems(reply, items) {
  const r = new Set(memoryWords(reply));
  return (items ?? []).filter((m) => replyUsed(r, m?.text));
}
/* D3. Which used memory his correction is about: the one sharing the most content words with his words, when exactly one
   does best and it shares at least one. One memory used: that one. Otherwise null: the caller changes none of them and
   says so (never all of them, never the first). */
export function correctionTarget(words, items) {
  const list = (items ?? []).filter(Boolean);
  if (list.length === 1) return list[0];
  const said = new Set(memoryWords(words));
  const scored = list.map((m) => ({ m, n: memoryWords(m.text).filter((w) => said.has(w)).length })).sort((a, b) => b.n - a.n);
  if (!scored.length || scored[0].n === 0 || (scored[1] && scored[1].n === scored[0].n)) return null;
  return scored[0].m;
}
