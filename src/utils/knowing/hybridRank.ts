// ── knowing/hybridRank.ts (v6.8.6.6 Gate 3c) — word search plus meaning search, combined ─────────────────────────────
//
// Pure: no storage, no network. The Shelf (knowing/shelf.ts), the relevance set (knowing/shelfRelevance.ts) and the
// owner's Mac probe (`shelf-relevance`) all rank with this one function.
//
//   · Words (BM25) find names, IDs, dates and exact phrases. Meaning (cosine over Apple's NaturalLanguage sentence
//     vectors, the same embedder as TAI's memory) finds a passage that answers in other words.
//   · The two ranked lists are fused by reciprocal rank. A query with an exact token (a number, a code like ZX-4471,
//     a quoted phrase) puts every passage containing all of them first: word search wins exact matches.
//   · A passage is a candidate only if enough of the question's words are in it, or its meaning is close enough
//     (`minSimilarity`). Nothing close enough → nothing is returned, and TAI says the Shelf doesn't say, instead of
//     citing the nearest passage.
//   · Only vectors from the CURRENT embedder model count; a vector from another model is ignored (re-embedded later).

const STOP = new Set('a an and are as at be but by can could did do does for from had has have how i if in into is it its me my of on or our shelf so than that the their them then there these they this to was we were what when where which who why will with would you your about any documents document doc docs tell say says said please check look find according'.split(' '));
export const words = (text: string): string[] => (text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).map(w => w.replace(/'s$/, '')).filter(w => w.length > 1 && !STOP.has(w));

/** Tokens that must match exactly: anything with a digit, a code with a dash, or a "quoted phrase". */
export function exactTokens(query: string): string[] {
  const quoted = [...query.matchAll(/["“]([^"”]{2,80})["”]/g)].map(m => m[1].toLowerCase());
  const codes = (query.match(/\b[\w]*\d[\w-]*\b|\b[A-Z]{2,}[\w]*-[\w-]+\b/g) ?? []).map(t => t.toLowerCase());
  return [...new Set([...quoted, ...codes])];
}

/** `text` (lower-cased match for exact tokens) is optional: without it an exact token is checked by its words in `tf`. */
export interface RankChunk { id: string; tf: Record<string, number>; len: number; text?: string; vector?: readonly number[] | null }
export interface Ranked { id: string; score: number; word: number; similarity: number | null; exact: boolean; via: 'words' | 'meaning' | 'both' }
export interface RankOptions {
  queryVector?: readonly number[] | null;
  /** Cosine at or above which a passage counts as answering by meaning (model-specific; see SHELF_MIN_SIMILARITY). */
  minSimilarity?: number;
  /** Share of the question's content words a passage must contain to count as a word match (at least one). */
  minWordShare?: number;
  limit?: number;
}
export const cosine = (a: readonly number[], b: readonly number[]): number => { let d = 0, na = 0, nb = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
/** Provisional, per embedder family: Apple's sentence vectors (apple-nl). Apple's real numbers (ready-b, e635473): right
 *  answers had a median similarity of 0.346 and the best no-answer passage 0.226, so 0.55 returned no meaning hit at all.
 *  0.30 sits in the sweep grid (0.26-0.34) above every measured no-answer. The `shelf-relevance` probe sweeps the grid
 *  with the real vectors on Ty's Mac and reports the best value; it fails (never a silent pass) if this one does not meet
 *  the bar. The fixture embedder in tests has its own. */
export const SHELF_MIN_SIMILARITY = 0.30;
/** A model LocAI has not measured gets the strict value: better to return nothing than the nearest passage. */
export const UNMEASURED_MODEL_MIN_SIMILARITY = 0.55;
/** The cutoff for the embedding model that made the vectors (Senses tags Apple's as `apple-nl/sentence/<lang>/r<rev>`). */
export const minSimilarityFor = (model: unknown): number => typeof model === 'string' && model.startsWith('apple-nl/') ? SHELF_MIN_SIMILARITY : UNMEASURED_MODEL_MIN_SIMILARITY;
const RRF_K = 60;

/** BM25 over the given chunks for the query's words; also how many distinct query words each chunk contains. */
export function bm25(q: readonly string[], chunks: readonly RankChunk[]): Map<string, { score: number; matched: number }> {
  const out = new Map<string, { score: number; matched: number }>();
  if (!q.length || !chunks.length) return out;
  const N = chunks.length, avg = chunks.reduce((n, c) => n + c.len, 0) / N || 1;
  const df = new Map(q.map(w => [w, chunks.filter(c => c.tf[w]).length]));
  for (const c of chunks) {
    let score = 0, matched = 0;
    for (const w of q) { const tf = c.tf[w] ?? 0; if (!tf) continue; matched++; const d = df.get(w)!; score += Math.log(1 + (N - d + 0.5) / (d + 0.5)) * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * c.len / avg)); }
    if (score > 0) out.set(c.id, { score, matched });
  }
  return out;
}

/** Rank chunks for a query. With no query vector this is word search only (the caller says so). */
export function rankHybrid(query: string, chunks: readonly RankChunk[], o: RankOptions = {}): Ranked[] {
  const q = [...new Set(words(query))];
  const exact = exactTokens(query);
  const minShare = o.minWordShare ?? 0.5, need = Math.max(1, Math.ceil(q.length * minShare));
  const w = bm25(q, chunks);
  const wordList = [...w.entries()].filter(([, v]) => v.matched >= need).sort((a, b) => b[1].score - a[1].score).map(([id]) => id);
  const sims = new Map<string, number>();
  if (o.queryVector?.length) for (const c of chunks) if (c.vector?.length) sims.set(c.id, cosine(o.queryVector, c.vector));
  const minSim = o.minSimilarity ?? SHELF_MIN_SIMILARITY;
  const meaningList = [...sims.entries()].filter(([, s]) => s >= minSim).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const fused = new Map<string, number>();
  wordList.forEach((id, i) => fused.set(id, (fused.get(id) ?? 0) + 1 / (RRF_K + i + 1)));
  meaningList.forEach((id, i) => fused.set(id, (fused.get(id) ?? 0) + 1 / (RRF_K + i + 1)));
  const byId = new Map(chunks.map(c => [c.id, c]));
  const checkable = exact.filter(t => words(t).length > 0);
  const hasExact = (id: string) => { const c = byId.get(id)!; if (c.text) return exact.length > 0 && exact.every(t => c.text!.toLowerCase().includes(t)); return checkable.length > 0 && checkable.every(t => words(t).every(x => c.tf[x])); };
  const inWords = new Set(wordList), inMeaning = new Set(meaningList);
  return [...fused.entries()].map(([id, score]) => ({ id, score: score + (hasExact(id) ? 1 : 0), word: Math.round((w.get(id)?.score ?? 0) * 1000) / 1000, similarity: sims.has(id) ? Math.round(sims.get(id)! * 1000) / 1000 : null, exact: hasExact(id), via: (inWords.has(id) && inMeaning.has(id) ? 'both' : inWords.has(id) ? 'words' : 'meaning') as Ranked['via'] }))
    .sort((a, b) => b.score - a.score || b.word - a.word)
    .slice(0, o.limit ?? 50);
}
