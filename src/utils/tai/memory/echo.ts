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

/** Longest common subsequence length of two word sequences (two rows, O(n·m) time). */
function lcs(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  let prev = new Array<number>(b.length + 1).fill(0), cur = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]!;
}

export interface EchoMeasure { userWords: number; replyWords: number; shared: number; /** shared / userWords */ similarity: number }
/** The measure: the user turn's and the reply's word counts and their longest common subsequence. */
export function echoMeasure(userText: string, replyText: string | null | undefined): EchoMeasure {
  const u = echoWords(userText).slice(0, MAX_WORDS), r = echoWords(replyText ?? '').slice(-MAX_WORDS);
  const shared = lcs(u, r);
  return { userWords: u.length, replyWords: r.length, shared, similarity: u.length ? shared / u.length : 0 };
}
/** How much of the user turn is her reply heard back (0–1): LCS of the word sequences over the user turn's word count. */
export const echoSimilarity = (userText: string, replyText: string | null | undefined): number => echoMeasure(userText, replyText).similarity;

/** Whether a user turn is an echo of TIA's reply (her last reply in that conversation). */
export function isEchoOfReply(userText: string, replyText: string | null | undefined): boolean {
  if (!replyText) return false;
  const m = echoMeasure(userText, replyText);
  return m.userWords >= ECHO_MIN_WORDS && m.similarity >= ECHO_SIMILARITY && (m.shared >= ECHO_LONG_RUN || m.shared / m.replyWords >= ECHO_REPLY_SHARE);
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
