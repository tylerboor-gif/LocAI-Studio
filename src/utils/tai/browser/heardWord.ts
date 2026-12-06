// ── browser/heardWord.ts (v6.8.8.6 session 4B, Gate W) — a misheard word reaches the lookup ─────────────────────────────
// Cause (Ty, 12-06, "I want to bake bread this weekend. So which flower should I buy?"): session 4 told the answering brain
// to take the fitting word, but the lookup's query stayed as heard (freshQuery has no model), so LocAI Browser fetched pages
// about edible flowers and she answered from them. Now, when a lookup starts on a spoken turn, Apple on device is asked
// once whether a word in his sentence does not fit and a word that sounds the same does. It runs beside the lookup line
// and the search: the search starts at once with his words as heard, and only when the check names a fitting word in time
// is that search stopped and run again with it (webLookup.ts lookUpTaskInner). A sentence where every word fits waits for
// nothing. Bounded (HEARD_WORD_MS): a late, failed or unusable answer means the query as heard. The route records both
// words. No word list: the model reads the sentence; the host checks only that its answer is a word of the sentence and a
// near spelling of it.
import { nativeInvoke } from '../nativeClient';

export const HEARD_WORD_MS = 2500;
export interface HeardFix { heard: string; meant: string }

/* v6.8.8.6 session 5A (K4b): "…bake bread this weekend. So which flowers should I buy?" still got no fix on Ty's Mac
   (tai-mxc402og-ylqwq6 r7). flowers to flours passes the host's spelling check (heardFix), so either Apple answered
   misheard false, or it answered too late, or the check was not asked on that path; the route did not say which (K4a: it
   now does, HeardCheck below). Which one is measured on the Mac, not guessed: route-1's heard part asks this check's own
   prompt with each wording below on 14 made-up sentences (7 with one misheard word, 7 with none, the bread sentence
   first) and prints, per wording, the cases right, the bread sentence's answer and the ms. h0 is 4B's wording; h1 and h2
   ask the model to read every sentence of the message together (the misfit in the bread sentence is only against the
   sentence before it). LIVE_HEARD_WORDING names the one in use; the winner goes there by a one-line change. No word list. */
export const HEARD_WORDINGS = Object.freeze({
  h0: 'You read one sentence that a speech recognizer heard. Decide whether one word in it does not fit the sentence while a word that sounds the same, or nearly the same, would fit. When every word fits, misheard is false. Do not answer the sentence.',
  h1: 'You read a message that a speech recognizer wrote down from speech, and it may have more than one sentence. Read the sentences together. Decide whether one word does not fit what the message is about while a word that sounds the same, or nearly the same, would fit it. When every word fits, misheard is false. Do not answer the message.',
  h2: 'A speech recognizer can write a word that sounds like the one that was said but means something else. Read the whole message, every sentence together, and find such a word: one that makes no sense with the rest of the message while a word that sounds alike would. If there is none, misheard is false. Do not answer the message.',
} as const);
export type HeardWording = keyof typeof HEARD_WORDINGS;
/** The wording in use. After Ty's route-1, the winner goes here (one line). */
export const LIVE_HEARD_WORDING: HeardWording = 'h0';
export const HEARD_WORD_INSTRUCTIONS: string = HEARD_WORDINGS[LIVE_HEARD_WORDING];
export const HEARD_WORD_SCHEMA = Object.freeze({ name: 'HeardWord', fields: Object.freeze([
  { name: 'misheard', kind: 'boolean', description: 'True only when one word does not fit and a word that sounds like it would.' },
  { name: 'heard_word', kind: 'string', description: 'That word exactly as it appears in the sentence, or empty.' },
  { name: 'fitting_word', kind: 'string', description: 'The word that sounds like it and fits, or empty.' },
]) });

const WORD = /^[A-Za-z][A-Za-z'’-]{0,23}$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Edit distance (Levenshtein), for "a near spelling". Pure. */
export function editDistance(a: string, b: string): number {
  const x = a.toLowerCase(), y = b.toLowerCase(), row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= y.length; j++) { const keep = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (x[i - 1] === y[j - 1] ? 0 : 1)); prev = keep; }
  }
  return row[y.length];
}
/** The model's answer as a fix, or null. The heard word must be a whole word of the sentence; the fitting word one word,
 *  different from it, and a near spelling of it (sounding alike is the model's call; this only keeps it from swapping in
 *  an unrelated word). Pure. */
export function heardFix(sentence: string, values: unknown): HeardFix | null {
  const v = values && typeof values === 'object' ? values as Record<string, unknown> : null;
  if (!v || v.misheard !== true) return null;
  const heard = String(v.heard_word ?? '').trim(), meant = String(v.fitting_word ?? '').trim();
  if (!WORD.test(heard) || !WORD.test(meant) || heard.toLowerCase() === meant.toLowerCase()) return null;
  if (!new RegExp(`(^|[^A-Za-z'’-])${esc(heard)}(?=$|[^A-Za-z'’-])`, 'i').test(sentence)) return null;
  const longer = Math.max(heard.length, meant.length);
  if (editDistance(heard, meant) > Math.max(2, Math.ceil(longer / 2))) return null;
  return { heard, meant };
}
/** The text with the heard word (whole word, every place) replaced by the fitting one, its first letter's case kept. Pure. */
export function applyFix(text: string, fix: HeardFix): string {
  return text.replace(new RegExp(`(^|[^A-Za-z'’-])(${esc(fix.heard)})(?=$|[^A-Za-z'’-])`, 'gi'), (_m, pre: string, w: string) =>
    `${pre}${w[0] === w[0].toUpperCase() ? fix.meant[0].toUpperCase() + fix.meant.slice(1) : fix.meant[0].toLowerCase() + fix.meant.slice(1)}`);
}

/** Apple on device's one typed answer. */
export async function appleHeardCheck(sentence: string, signal: AbortSignal): Promise<unknown> {
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', {
    prompt: sentence.slice(0, 600), instructions: HEARD_WORD_INSTRUCTIONS, temperature: 0,
    schema: { name: HEARD_WORD_SCHEMA.name, fields: HEARD_WORD_SCHEMA.fields.map(f => ({ ...f })) },
  }, { signal, deadlineMs: HEARD_WORD_MS, trace: false });
  return result?.values ?? null;
}

/* K4a: what the check came to, and how long it took, for the route of every lookup. `fixed`: a fitting word (whether the
   search used it is the route's `used`); `nothing-misheard`: Apple said every word fits; `unusable`: Apple named a word the
   host refused (not a whole word of the sentence, or not a near spelling); `late`: no answer within HEARD_WORD_MS;
   `failed`: the call failed; `stopped`: the turn was stopped first. */
export type HeardOutcome = 'fixed' | 'nothing-misheard' | 'unusable' | 'late' | 'failed' | 'stopped';
export interface HeardCheck { fix: HeardFix | null; outcome: HeardOutcome; ms: number }
/** The outcome of one answer. Pure. */
export function heardOutcomeOf(sentence: string, values: unknown): { fix: HeardFix | null; outcome: 'fixed' | 'nothing-misheard' | 'unusable' } {
  const v = values && typeof values === 'object' ? values as Record<string, unknown> : null;
  if (!v || v.misheard !== true) return { fix: null, outcome: 'nothing-misheard' };
  const fix = heardFix(sentence, v);
  return fix ? { fix, outcome: 'fixed' } : { fix: null, outcome: 'unusable' };
}
/** Runs the check for one lookup; resolves to what it came to and its ms. Never rejects. */
export function runHeardCheck(sentence: string, signal?: AbortSignal, deps: { check?: typeof appleHeardCheck; ms?: number; now?: () => number } = {}): Promise<HeardCheck> {
  const now = deps.now ?? Date.now, t0 = now(), took = () => Math.max(0, Math.round(now() - t0));
  if (signal?.aborted) return Promise.resolve({ fix: null, outcome: 'stopped', ms: 0 });   // a turn already stopped asks nothing
  const ac = new AbortController();
  const stop = () => { if (!ac.signal.aborted) ac.abort(); };
  signal?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bound = new Promise<HeardCheck>(resolve => { timer = setTimeout(() => { stop(); resolve({ fix: null, outcome: 'late', ms: took() }); }, deps.ms ?? HEARD_WORD_MS); });
  const asked = (deps.check ?? appleHeardCheck)(sentence, ac.signal).then(
    (v): HeardCheck => (ac.signal.aborted ? { fix: null, outcome: signal?.aborted ? 'stopped' : 'late', ms: took() } : { ...heardOutcomeOf(sentence, v), ms: took() }),
    (): HeardCheck => ({ fix: null, outcome: signal?.aborted ? 'stopped' : 'failed', ms: took() }));
  return Promise.race([asked, bound]).finally(() => { if (timer) clearTimeout(timer); signal?.removeEventListener('abort', stop); });
}
/** Starts the check for one lookup; resolves to the fix, or null (nothing misheard, late, failed, unusable). Never rejects. */
export function startHeardCheck(sentence: string, signal?: AbortSignal, deps: { check?: typeof appleHeardCheck; ms?: number } = {}): Promise<HeardFix | null> {
  return runHeardCheck(sentence, signal, deps).then(c => c.fix);
}
