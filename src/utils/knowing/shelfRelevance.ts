// ── knowing/shelfRelevance.ts (v6.8.6.6 Gate 3c) — a small synthetic relevance set for Shelf search ───────────────────
//
// Not "a match was found": each question has the document that answers it, or none. Four kinds:
//   meaning      the answer uses none of the question's words (word search alone can't find it);
//   exact        a name, ID, date or exact phrase, where word search must win;
//   similar      a passage that looks related but doesn't answer must rank below the one that does;
//   no-answer    nothing here answers it: the right result is NOTHING, not the nearest passage.
// The fixtures run it with a test embedder; the owner's Mac probe (`shelf-relevance`) runs it with Apple's vectors and
// posts the hit rates for words only and hybrid side by side. Synthetic text only.
import { rankHybrid, words, type RankChunk } from './hybridRank';
export { SHELF_MIN_SIMILARITY } from './hybridRank';

export const RELEVANCE_DOCS: ReadonlyArray<{ id: string; text: string }> = [
  { id: 'parking', text: 'Monthly garage passes on Wabash are 210 dollars. Vehicles may stay overnight; the gate locks at midnight.' },
  { id: 'garage-paint', text: 'The Wabash garage was repainted last spring and the elevator was replaced.' },
  { id: 'warranty', text: "The dishwasher's coverage lasts two years from March 2026 and includes parts and labour." },
  { id: 'ferry', text: 'Boats to the island leave pier 3 at 7:40 each morning.' },
  { id: 'invoice', text: 'Invoice INV-20931 for the studio mix was paid on 14 October 2026.' },
  { id: 'bread', text: 'Bread: 500 g flour, 350 g water, 10 g salt and a pinch of yeast.' },
  { id: 'dentist', text: "Dr. Alvarez moved the cleaning to Thursday afternoon." },
  { id: 'roof', text: 'The contractor quoted 4,800 for replacing the shingles above the garage.' },
];
export type RelevanceKind = 'meaning' | 'exact' | 'similar' | 'no-answer';
export const RELEVANCE_QUESTIONS: ReadonlyArray<{ q: string; expect: string | null; kind: RelevanceKind; below?: string }> = [
  { q: 'What does it cost to leave my car there for a month?', expect: 'parking', kind: 'meaning' },
  { q: 'How long is the appliance guaranteed?', expect: 'warranty', kind: 'meaning' },
  { q: 'What time does the ship sail?', expect: 'ferry', kind: 'meaning' },
  { q: 'When is my teeth appointment?', expect: 'dentist', kind: 'meaning' },
  { q: 'INV-20931', expect: 'invoice', kind: 'exact' },
  { q: 'pier 3 at 7:40', expect: 'ferry', kind: 'exact' },
  { q: 'Alvarez', expect: 'dentist', kind: 'exact' },
  { q: 'what was paid on 14 October 2026', expect: 'invoice', kind: 'exact' },
  { q: 'How much is the monthly garage pass on Wabash?', expect: 'parking', kind: 'similar', below: 'garage-paint' },
  { q: 'What did the contractor quote for the garage?', expect: 'roof', kind: 'similar', below: 'parking' },
  { q: "When is my dog's vaccination due?", expect: null, kind: 'no-answer' },
  { q: 'What is the wifi password at the studio?', expect: null, kind: 'no-answer' },
  { q: 'Who won the game last night?', expect: null, kind: 'no-answer' },
];

export type Embed = (texts: string[]) => Promise<{ vectors: number[][]; model: string }>;
export interface RelevanceScore { hits: number; total: number; byKind: Record<RelevanceKind, { hits: number; total: number }> }
export interface RelevanceReport { words: RelevanceScore; hybrid: RelevanceScore | null; model: string | null; similarity: { answeredP50: number | null; noAnswerMax: number | null } }

const empty = (): RelevanceScore => ({ hits: 0, total: 0, byKind: { meaning: { hits: 0, total: 0 }, exact: { hits: 0, total: 0 }, similar: { hits: 0, total: 0 }, 'no-answer': { hits: 0, total: 0 } } });
const chunkOf = (d: { id: string; text: string }, vector?: number[] | null): RankChunk => { const ws = words(d.text), tf: Record<string, number> = {}; for (const w of ws) tf[w] = (tf[w] ?? 0) + 1; return { id: d.id, tf, len: ws.length, text: d.text, vector: vector ?? null }; };

/** A question is a hit when the top result is the expected document (and `below` ranks lower or not at all), or, for a
 *  no-answer question, when nothing is returned. */
export function isHit(question: (typeof RELEVANCE_QUESTIONS)[number], ranked: ReadonlyArray<{ id: string }>): boolean {
  if (question.expect === null) return ranked.length === 0;
  if (ranked[0]?.id !== question.expect) return false;
  if (question.below) { const i = ranked.findIndex(r => r.id === question.below); return i === -1 || i > 0; }
  return true;
}

export async function evaluateRelevance(embed: Embed | null, minSimilarity?: number): Promise<RelevanceReport> {
  const plain = RELEVANCE_DOCS.map(d => chunkOf(d));
  let vecDocs: RankChunk[] | null = null, qVecs: number[][] | null = null, model: string | null = null;
  if (embed) {
    const d = await embed(RELEVANCE_DOCS.map(x => x.text)); const q = await embed(RELEVANCE_QUESTIONS.map(x => x.q));
    if (d.model === q.model) { model = d.model; vecDocs = RELEVANCE_DOCS.map((x, i) => chunkOf(x, d.vectors[i])); qVecs = q.vectors; }
  }
  const w = empty(), h = vecDocs ? empty() : null;
  const answered: number[] = []; let noAnswerMax: number | null = null;
  RELEVANCE_QUESTIONS.forEach((question, i) => {
    const score = (s: RelevanceScore, hit: boolean) => { s.total++; s.byKind[question.kind].total++; if (hit) { s.hits++; s.byKind[question.kind].hits++; } };
    score(w, isHit(question, rankHybrid(question.q, plain)));
    if (h && vecDocs && qVecs) {
      const ranked = rankHybrid(question.q, vecDocs, { queryVector: qVecs[i], minSimilarity });
      score(h, isHit(question, ranked));
      const all = rankHybrid(question.q, vecDocs, { queryVector: qVecs[i], minSimilarity: -1 });
      const sim = (id: string) => all.find(r => r.id === id)?.similarity ?? null;
      if (question.expect) { const s = sim(question.expect); if (s !== null) answered.push(s); }
      else { const top = Math.max(...all.map(r => r.similarity ?? -1)); noAnswerMax = Math.max(noAnswerMax ?? -1, top); }
    }
  });
  const sorted = answered.sort((a, b) => a - b);
  return { words: w, hybrid: h, model, similarity: { answeredP50: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, noAnswerMax } };
}

/** v6.8.6.6 corrective: the threshold sweep. One embedding pass, then the same set ranked at each threshold. A threshold
 *  "meets the bar" when no no-answer question returns a passage and every similar-but-wrong passage ranks below the right
 *  one; the best of those has the most correct hits (ties go to the higher, stricter value). None meets it → `best: null`
 *  and words-only stays primary. */
export const SWEEP_GRID: readonly number[] = [0.26, 0.28, 0.30, 0.32, 0.34];
export interface SweepRow { threshold: number; hits: number; meaning: number; exact: number; similar: number; noAnswer: number; falsePositives: number; meetsBar: boolean }
export async function sweepThresholds(embed: Embed, grid: readonly number[] = SWEEP_GRID): Promise<{ rows: SweepRow[]; best: number | null; wordsHits: number; total: number }> {
  const cache = new Map<string, Promise<{ vectors: number[][]; model: string }>>();
  const once: Embed = texts => { const k = JSON.stringify(texts); if (!cache.has(k)) cache.set(k, embed(texts)); return cache.get(k)!; };
  const rows: SweepRow[] = []; let wordsHits = 0, total = 0;
  for (const threshold of grid) {
    const rep = await evaluateRelevance(once, threshold), h = rep.hybrid;
    wordsHits = rep.words.hits; total = rep.words.total;
    if (!h) continue;
    const falsePositives = h.byKind['no-answer'].total - h.byKind['no-answer'].hits;
    rows.push({ threshold, hits: h.hits, meaning: h.byKind.meaning.hits, exact: h.byKind.exact.hits, similar: h.byKind.similar.hits, noAnswer: h.byKind['no-answer'].hits, falsePositives,
      meetsBar: falsePositives === 0 && h.byKind.similar.hits === h.byKind.similar.total && h.byKind.exact.hits === h.byKind.exact.total && h.hits > rep.words.hits });
  }
  const ok = rows.filter(r => r.meetsBar).sort((a, b) => b.hits - a.hits || b.threshold - a.threshold);
  return { rows, best: ok[0]?.threshold ?? null, wordsHits, total };
}
