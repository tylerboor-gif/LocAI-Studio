// ── memory/echo.ts (v6.8.7.5 Gate A, item 5) — a turn that is her own reply heard back is not Ty's ──
// Cause (Ty's check, echo cancellation off): TIA's spoken reply came back through the microphone as Ty's turn 1.6 s after
// it finished playing; the noticer read it as his commitment and her note's "In progress" carried it. A user turn whose
// words are her last reply's words, in her order, is an echo: never learned, noticed, used to reinforce or correct a
// memory, or made an open loop.
//
// The measure (no word list): both texts are normalised to words (lower case, accents and apostrophes dropped, split on
// anything that is not a letter or digit). The similarity is the longest common subsequence of the two word sequences,
// divided by the user turn's word count: how much of what was "heard" is her reply's words in her reply's order. It
// tolerates what a recognizer does to an echo (dropped or misheard words, a clipped start or end), because the words
// that remain still run in her order. A turn is an echo when it has at least ECHO_MIN_WORDS words, the similarity is at
// least ECHO_SIMILARITY, and the shared words are also a real part of her reply: at least ECHO_REPLY_SHARE of its words,
// or at least ECHO_LONG_RUN of them (a long reply whose echo was clipped). The minimum length keeps a genuine short
// answer ("yes", "thanks") from ever counting; the reply share keeps an answer that reuses one phrase of a long reply
// ("yes, add that to the build notes") from counting; a longer new question that repeats one phrase of hers scores the
// phrase over the whole question and stays under the threshold.
// Exported for the voice side (turn-taking) and standing/board: one function decides it everywhere.

/** Fewest words a user turn must have to be judged an echo at all. */
export const ECHO_MIN_WORDS = 6;
/** Share of the user turn's words that must be her reply's words, in her order (longest common subsequence). */
export const ECHO_SIMILARITY = 0.75;
/** Share of her reply's words the shared words must be, unless they are at least ECHO_LONG_RUN words. */
export const ECHO_REPLY_SHARE = 0.5;
/** Shared words that count as an echo of a long reply on their own (a clipped echo still carries this many). */
export const ECHO_LONG_RUN = 12;
/** Words compared at most, per text (the newest of the reply: an echo trails the end of what was played). */
const MAX_WORDS = 400;

/** The words a text is compared by. */
export function echoWords(text: string): string[] {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
}

/* v6.8.8 Gate A2 item 6 — numbers written in digits. Cause (Ty's conversation tai-mws71spg-aqgq49): she said "Octopuses
   have three hearts!" and the recognizer wrote her echo as "Octopuses have 3 hearts.": "3" and "three" were two different
   words, so her own words did not read as hers. A spoken number can come back either way, and her written reply can hold
   digits she speaks as words. No number-word list: a word that starts with a digit ("3", "1990", "3rd", "10am") is a
   number token, and
   - in the HEARD turn it is set aside: neither a shared nor an unshared word (it is not counted in `userWords`; the measure
     says how many were set aside, `numbers`), so "3" for "three" never counts against an echo, and a turn of digits alone
     has no words to judge (never an echo);
   - in HER reply it may stand for any one heard word at its place in her order (her "3" heard as "three"; "twenty five"
     for "25" matches one of its two words). It can lift a genuine turn by at most one word per number she said, which
     the 75% similarity, the minimum length and the reply share still bound. */
const isNumberToken = (w: string) => { const c = w.charCodeAt(0); return c >= 48 && c <= 57; };

/** For each prefix of `a` (the heard words), the longest common subsequence with `b` (her words, whose number tokens match
 *  any one heard word): out[k] = LCS(a[0..k), b). Two rows, O(n·m) time. */
function lcsPrefixes(a: readonly string[], b: readonly string[]): number[] {
  const out = new Array<number>(a.length + 1).fill(0);
  if (!a.length || !b.length) return out;
  const wild = b.map(isNumberToken);
  let prev = new Array<number>(b.length + 1).fill(0), cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] || wild[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    [prev, cur] = [cur, prev];
    out[i] = prev[b.length]!;
  }
  return out;
}
const lcs = (a: readonly string[], b: readonly string[]): number => lcsPrefixes(a, b)[a.length]!;
/** The heard turn's words as compared (number tokens set aside), and how many number tokens were set aside. */
function heardWords(text: string): { words: string[]; numbers: number } {
  const all = echoWords(text), words = all.filter(w => !isNumberToken(w));
  return { words: words.slice(0, MAX_WORDS), numbers: all.length - words.length };
}

export interface EchoMeasure { userWords: number; replyWords: number; shared: number; /** shared / userWords */ similarity: number;
  /** A2-6: number tokens of the heard turn set aside (neither shared nor unshared). */ numbers: number }
/** The measure: the user turn's and the reply's word counts and their longest common subsequence. */
export function echoMeasure(userText: string, replyText: string | null | undefined): EchoMeasure {
  const { words: u, numbers } = heardWords(userText), r = echoWords(replyText ?? '').slice(-MAX_WORDS);
  const shared = lcs(u, r);
  return { userWords: u.length, replyWords: r.length, shared, similarity: u.length ? shared / u.length : 0, numbers };
}
/** v6.8.8 Gate A2 item 6: every word of the heard turn is her reply's, in her order (number tokens set aside). Words alone
 *  never make a short turn an echo: the voice side adds when its sound happened (appleSpeechAdapter.ts). */
export function allWordsHers(userText: string, replyText: string | null | undefined): boolean {
  if (!replyText) return false;
  const m = echoMeasure(userText, replyText);
  return m.userWords > 0 && m.shared === m.userWords;
}
/** How much of the user turn is her reply heard back (0–1): LCS of the word sequences over the user turn's word count. */
export const echoSimilarity = (userText: string, replyText: string | null | undefined): number => echoMeasure(userText, replyText).similarity;

/** Whether a user turn is an echo of TIA's reply (her last reply in that conversation). */
export function isEchoOfReply(userText: string, replyText: string | null | undefined): boolean {
  if (!replyText) return false;
  const m = echoMeasure(userText, replyText);
  return m.userWords >= ECHO_MIN_WORDS && m.similarity >= ECHO_SIMILARITY && (m.shared >= ECHO_LONG_RUN || m.shared / m.replyWords >= ECHO_REPLY_SHARE);
}

/* v6.8.8 Gate A2 item 6 — her words in front of his. Cause (tai-mws71spg-aqgq49, u9): one recognizer final ran from her
   playback ("It's a fascinating adaptation for their aquatic lifestyle.") into Ty's real question ("Why is the sky blue?
   Keep it short."). The whole turn was only half hers (similarity 0.5), so it was kept whole, her words in front.
   The boundary: for each k, the heard turn's first k words score (her words among them, in her order) − ECHO_SIMILARITY · k;
   the lead is the k with the best positive score (the smallest k on a tie, so his words are kept). A misheard word inside
   her echo is bridged once enough of her words follow it; a common word of his that also occurs later in her reply ("the")
   does not pull the boundary into his sentence, because the unshared words before it cost more than it adds. The lead is
   hers when it is long (at least ECHO_MIN_WORDS words, ECHO_SIMILARITY of them hers in her order) or short with every
   word hers (`short`). Words alone never decide it: the caller trims only a turn whose SOUND began inside her playback,
   and a short lead also needs its overlap (appleSpeechAdapter.ts judgeHerTurn). So the reply share that keeps Ty's reuse
   of one phrase of a long reply from counting as a whole echo is not asked of a lead: the sound already says the lead
   was her playing (a lead of 8 words from a 20-word reply, clipped by the recognizer, is still hers). What follows the
   lead must not itself be hers.
   The cut is made in the text at a word boundary of the original (a chunk holding both her last word and his first word
   is kept whole: his words are never removed). Pure; numbers only reach any record. */
export interface HerLead { /** his part, as said (outer spaces and the punctuation that ended her part removed) */ kept: string;
  removedWords: number; keptWords: number; /** her words in the removed part, in her order */ shared: number; short: boolean }
export function herLead(userText: string, replyText: string | null | undefined): HerLead | null {
  if (!replyText) return null;
  const text = String(userText ?? '');
  const chunks = [...text.matchAll(/\S+/g)].map(m => ({ at: m.index!, end: m.index! + m[0].length, words: echoWords(m[0]).filter(w => !isNumberToken(w)).length }));
  const u = heardWords(text).words, r = echoWords(replyText).slice(-MAX_WORDS);
  if (u.length < 2 || !r.length) return null;
  const L = lcsPrefixes(u, r);
  let best = 0, k = 0;
  for (let i = 1; i < u.length; i++) { const score = L[i]! - ECHO_SIMILARITY * i; if (score > best + 1e-9) { best = score; k = i; } }
  if (!k) return null;
  // The cut in the text: after the chunk where her k-th word ends; inside a chunk, before it (his words are kept).
  let n = 0, cut = -1;
  for (const c of chunks) {
    if (n + c.words >= k) { if (n + c.words === k) cut = c.end; else { k = n; cut = c.at; } break; }
    n += c.words;
  }
  if (k < 1 || cut < 0) return null;
  const shared = L[k]!;
  const long = k >= ECHO_MIN_WORDS && shared / k >= ECHO_SIMILARITY;
  const short = k < ECHO_MIN_WORDS && shared === k;
  if (!long && !short) return null;
  const rest = u.slice(k);
  if (!rest.length || lcs(rest, r) / rest.length >= ECHO_SIMILARITY) return null;
  const kept = text.slice(cut).replace(/^[\s.,!?;:…\-–—]+/u, '').replace(/\s+/g, ' ').trim();
  if (!kept) return null;
  return { kept, removedWords: echoWords(text.slice(0, cut)).length, keptWords: echoWords(kept).length, shared, short };
}

/** Her last reply before the user turn `turnId` (or the newest, when that turn is not in the list yet), as `text` gives it. */
export function lastReplyBefore<T extends { id: string; role: string }>(turns: readonly T[] | null | undefined, turnId: string, text: (t: T) => string): string | null {
  if (!Array.isArray(turns)) return null;
  const at = turns.findIndex(t => t.id === turnId);
  for (let i = (at < 0 ? turns.length : at) - 1; i >= 0; i--) if (turns[i]!.role === 'assistant') return text(turns[i]!) || null;
  return null;
}

/** Counts only, never text: user turns the memory side skipped as echoes (live: learning and memory use; ended: noticing). */
export const echoStats = { live: 0, ended: 0 };
