// ── mac/herWords.ts (v6.8.8.9 session 7, Gate N) — she says what she did in her own words ──
//
// Ty, 12-18: her lack of natural language after a task "is what's currently making her feel like an Alexa device, rather than
// an intuitive personal assistant." Until now a command's result was LocAI's line, said whole ("TextEdit is open. Pressed New
// in TextEdit. A new window is in front: Untitled. Typed it in TextEdit.").
//
// N1: when every step of a turn's commands is `done`, a brain is asked once for one short sentence, handed what LocAI is doing
//     (`didThis`, a slot of the turn's note), with no tools.
// N2: her sentence is held, never streamed, and checked against LocAI's receipt (the steps' own lines) before any of it is
//     said: every number, clock time, day and date she says is in the receipt (numbers in words by the one table,
//     senses/reminderDraft.ts COUNT_WORDS, read through draftFields.ts numbersOf); every quoted or capitalised name she says is
//     in the receipt or his own sentence; at most two sentences. Otherwise, or if she says nothing, or her sentence is not
//     whole within the bound, LocAI's own line is said, and the record says which (`said`, `saidWhy`).
// N3: she is asked as soon as the exact command is known, beside the act; her sentence is said only after the receipt is in
//     and N2 passes against it, and she never delays the first sound by more than HER_WORDS_BOUND_MS past the receipt.
// N5: a refusal, a failure or "not verified" stays LocAI's plain line: her request is stopped and her words are not used.
// No word or phrase list reads what he means here: the checks compare her words with the receipt and his sentence only.
import { fieldWords, numbersOf } from '../senses/draftFields';
import { PERSONA_RECORD } from '../personaRecord';

/** N3: the most her sentence may delay the first sound past the receipt. */
export const HER_WORDS_BOUND_MS = 1500;
/** N2: at most this many sentences, and this many characters. */
export const HER_WORDS_MAX_SENTENCES = 2, HER_WORDS_MAX_CHARS = 280;

/** N1: the slot of the turn's note: what LocAI is doing for him, for her one sentence. */
export const didThisLine = (what: string) => `LocAI is doing what ${PERSONA_RECORD.boss.name} asked, and checks it: ${what} Tell him it is done in one short sentence of your own, as yourself, in your own words. Say only what this says; no number, time, day, date or name it does not say. No question and no offer.`;

/** Days and dates are checked as numbers are: each must be in the receipt. Calendar words, not his meaning ("may" and "am" are left out: they are also ordinary words). */
const DAY_WORDS = new Set(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'today', 'tomorrow', 'tonight', 'yesterday',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'noon', 'midnight', 'pm']);

export type HerCheck = { ok: true; text: string } | { ok: false; why: string };
/** N2: her sentence against the receipt and his sentence. Pure. */
export function checkHerSentence(her: string, receipt: string, asked: string): HerCheck {
  const text = String(her ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, why: 'empty' };
  if (text.length > HER_WORDS_MAX_CHARS) return { ok: false, why: 'too-long' };
  const sentences = text.split(/(?<=[.!?])\s+/).filter(s => /[a-z0-9]/i.test(s));
  if (sentences.length > HER_WORDS_MAX_SENTENCES) return { ok: false, why: 'too-many-sentences' };
  // Digits glued to a word ("3pm", "10am") are read as their number (the Gate N tests found "3pm" passed unread).
  const apart = (x: string) => x.replace(/(\d)([a-z])/gi, '$1 $2');
  const theirs = numbersOf(apart(receipt));
  for (const n of numbersOf(apart(text))) if (!theirs.has(n)) return { ok: false, why: `number-not-in-receipt:${n}` };
  const receiptWords = new Set(fieldWords(receipt)), hisWords = new Set(fieldWords(asked));
  for (const w of fieldWords(text)) if (DAY_WORDS.has(w) && !receiptWords.has(w)) return { ok: false, why: `day-not-in-receipt:${w}` };
  const known = (name: string) => { const ws = fieldWords(name); return ws.length > 0 && ws.every(w => receiptWords.has(w) || hisWords.has(w)); };
  for (const m of text.matchAll(/["“”']([^"“”']{2,80})["“”']/g)) if (!known(m[1])) return { ok: false, why: 'name-not-in-receipt' };
  const boss = fieldWords(PERSONA_RECORD.boss.name);
  for (const s of sentences) {
    const words = s.split(/\s+/).slice(1);   // a sentence's first word is capitalised as any first word is
    for (const raw of words) {
      const w = raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9'’]+$/g, '');
      if (!/^[A-Z]/.test(w) || /^I(['’].*)?$/.test(w)) continue;
      const lw = fieldWords(w);
      if (lw.every(x => boss.includes(x) || DAY_WORDS.has(x))) continue;   // his name; days are checked above
      if (!known(w)) return { ok: false, why: 'name-not-in-receipt' };
    }
  }
  return { ok: true, text };
}

/** A brain that phrases what was done: handed `didThisLine(what)`, its words held (never streamed). v6.8.8.9 s8 (0.2): it may
 *  say why its words are not usable (`tool-call`: it called a tool, which is dropped) and how many leading tokens its request
 *  shared with her pinned stable start (`shared`, the local worker's measure). */
export type PhraseResult = { text: string; why?: 'tool-call'; shared?: number };
export type DonePhraser = (what: string, signal: AbortSignal) => Promise<string | PhraseResult>;
/** N3: her sentence, asked beside the act. */
export interface HerAsk { readonly at: number; readonly settled: Promise<void>; text: string | null; failed: boolean; doneAt: number | null; stop(): void; /** s8 (0.2) */ why?: 'tool-call'; shared?: number }
/** N3: ask her now, beside the act. Null when no brain phrases this turn. */
export function askHer(phrase: DonePhraser | null | undefined, what: string, signal?: AbortSignal, now: () => number = Date.now): HerAsk | null {
  if (!phrase) return null;
  const ac = new AbortController(), onAbort = () => ac.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  const ask: HerAsk = { at: now(), text: null, failed: false, doneAt: null, settled: Promise.resolve(), stop: () => ac.abort() };
  (ask as { settled: Promise<void> }).settled = (async () => {
    try { const r = await phrase(what, ac.signal); if (r && typeof r === 'object') { ask.text = String(r.text ?? ''); if (r.why) ask.why = r.why; if (typeof r.shared === 'number') ask.shared = r.shared; } else ask.text = String(r ?? ''); }
    catch { ask.failed = true; }
    finally { ask.doneAt = now(); signal?.removeEventListener('abort', onAbort); }
  })();
  return ask;
}
/** What is said for a turn's commands, and the record of which. */
export type HerOutcome = { line: string; said: 'hers' | 'locai'; why?: string; herMs?: number; waitedMs?: number; /** s8 (0.2) */ herShared?: number };
/** N2, N3, N5: her sentence when every step is done, it is whole within the bound past the receipt, and it passes the check;
 *  else LocAI's own line. `locai` is LocAI's line (the receipt). */
export async function herOrLocai(ask: HerAsk | null, outcomes: readonly string[], locai: string, asked: string, o: { boundMs?: number; now?: () => number } = {}): Promise<HerOutcome> {
  if (!ask) return { line: locai, said: 'locai', why: 'not-asked' };
  if (!outcomes.length || outcomes.some(x => x !== 'done')) { ask.stop(); return { line: locai, said: 'locai', why: 'not-done' }; }
  const now = o.now ?? Date.now, receiptAt = now(), bound = o.boundMs ?? HER_WORDS_BOUND_MS;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = await Promise.race([ask.settled.then(() => false), new Promise<boolean>(r => { timer = setTimeout(() => r(true), bound); })]);
  if (timer) clearTimeout(timer);
  const waitedMs = Math.max(0, Math.round(now() - receiptAt));
  if (late) { ask.stop(); return { line: locai, said: 'locai', why: 'late', waitedMs }; }
  const herMs = Math.max(0, Math.round((ask.doneAt ?? now()) - ask.at)), shared = ask.shared != null ? { herShared: ask.shared } : {};
  if (ask.failed) return { line: locai, said: 'locai', why: 'failed', herMs, waitedMs, ...shared };
  if (ask.why === 'tool-call') return { line: locai, said: 'locai', why: 'tool-call', herMs, waitedMs, ...shared };   // s8 (0.2): her call is dropped
  const c = checkHerSentence(ask.text ?? '', locai, asked);
  return c.ok ? { line: c.text, said: 'hers', herMs, waitedMs, ...shared } : { line: locai, said: 'locai', why: c.why, herMs, waitedMs, ...shared };
}

/** N1, N6: a brain's respond, as a phraser: his sentence, the `didThis` slot, nothing streamed or routed (her words are held
 *  until the check). `light` (Apple's on-device model, as the light seat): a short answer with no tools.
 *  v6.8.8.9 s8 (0.2). Cause (Ty's 12-18 conversation tai-mxtnhkst-yg6gjc: all four command turns `said: "locai"`, `saidWhy:
 *  "late"`, `herWaitMs` about 1,500): she was asked with no tools; for a local model with her tools on, a request without them
 *  shares only 766 tokens with her pinned stable start (`pinnedStart.firstDiffAt` 766), so about 1,600 tokens were read from
 *  nothing, longer than HER_WORDS_BOUND_MS. `tools`: the seat's own tools and rule, as a turn carries them, so her pinned start
 *  is reused and only the turn's note with `didThis` is read. A call she makes in answer is dropped (`tool-call`) and LocAI's
 *  line is said. Her request's receipt is read for `shared` and never handed on as the turn's. */
export function seatPhraser(seat: { respond(text: string, context: import('../responder').TaiResponderContext): Promise<string> }, text: string, context: import('../responder').TaiResponderContext, o: { light?: boolean; tools?: import('../responder').TaiResponderContext['turnTools'] } = {}): DonePhraser {
  return async (what, signal) => {
    let called = false, shared: number | undefined;
    const turnTools = !o.light && o.tools ? { ...o.tools, onCall: () => { called = true; } } : undefined;
    const out = await seat.respond(text, { ...context, turnTools, afterTool: true, cloudAuto: undefined, hold: undefined, phraseDone: undefined, tried: undefined,
      didThis: didThisLine(what), onText: () => {}, /* v6.8.8.10 s1 (A3): her held sentence's thinking is not the reply's */ onThought: undefined, onRoute: undefined, onReceipt: (r: { pinnedStart?: { shared?: unknown } }) => { if (typeof r?.pinnedStart?.shared === 'number') shared = r.pinnedStart.shared; },
      signal, ...(o.light ? { light: true, toolScope: 'none' as const } : {}) } as import('../responder').TaiResponderContext);
    return { text: called ? '' : String(out ?? ''), ...(called ? { why: 'tool-call' as const } : {}), ...(shared != null ? { shared } : {}) };
  };
}
