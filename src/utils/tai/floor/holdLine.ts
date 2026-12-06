// ── floor/holdLine.ts (v6.8.8.6 session 4, S2) — a hold is never silence ─────────────────────────────────────────────────
// Cause (Ty's tai-mxbacz3g-sr88zx r3, r4): when the typed decision read a hold, she said nothing and kept listening, so a
// hold read wrongly ("Yes, please. Keep going, please.") was silence, three times; the turn waited 36.7 s. Now, when the
// decision reads a hold, Apple's on-device model writes a word or two in her own voice saying she is waiting (not an
// answer, not a canned line), said once, marked as LocAI's host text like the lookup line (C2's mark), and she listens:
// his next words still join the held turn. Once: a turn that already resumed a hold gets no second line. Not on a turn
// LocAI Voice did not settle (he may still be mid-sentence). A line not written within HOLD_LINE_WRITE_MS is dropped and
// the hold is silent, as before; the route says why (`holdLine`).
// v6.8.8.6 session 4B (Gate L). Cause of "I am waiting for him." (Ty, 12-06): holdPrompt spoke to her about Ty in the third
// person ("say that you are waiting for him"), and she spoke the same way. Now the prompt has her speak to him, and a rule on
// the output drops any line that refers to him in the third person (he, him, his, himself, or his name): the hold is then
// silent ('third-person'), never said wrong. And a line is said only when LocAI Voice settled the turn AND Smart Turn did
// not score its close as unfinished ('close-unfinished'): Smart Turn already held that close for more speech and gave up,
// so he may well go on; the line would talk over him. A turn Smart Turn did not score (off, timed out) keeps the line.
import type { TaiResponderContext } from '../responder';
import { nativeInvoke } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';

export const HOLD_LINE_WRITE_MS = 1500;
export type HoldLineOutcome = 'said' | 'not-written' | 'third-person' | 'already-said' | 'unsettled' | 'close-unfinished' | 'no-voice';
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
/** A few words, no quotes or markup, at most 60 characters, ending in a stop; null when nothing usable came back. Pure. */
export function holdLineText(raw: string): string | null {
  const t = clip(raw, 200).replace(/^["“'‘]+|["”'’]+$/g, '').replace(/[*_#`[\]]/g, '');
  const first = /^[^.!?…]*[.!?…]/.exec(t)?.[0] ?? t;
  const line = clip(first, 60);
  return line.length >= 2 ? (/[.!?…]$/.test(line) ? line : `${line}.`) : null;
}
/** Whether a line refers to Ty in the third person: a third-person masculine pronoun, or his name. She speaks TO him, so
 *  her line may say "you", never "him". A rule on the output (pronoun forms and his name), not a list of lines. Pure. */
export function refersToHimInThirdPerson(line: string): boolean {
  const name = PERSONA_RECORD.boss.name.replace(/[^A-Za-z]/g, '');
  return new RegExp(`\\b(he|him|his|himself|he's|he'll|he'd${name ? `|${name}` : ''})\\b`, 'i').test(line.replace(/[’]/g, "'"));
}
export const HOLD_INSTRUCTIONS = `You are ${PERSONA_RECORD.spokenName}, talking out loud with the person who just spoke to you. You speak to them directly, as you. When they ask you to wait, you tell them in a word or two, in your own voice, that you are waiting, and then you stay quiet.`;
export const holdPrompt = (said: string) => `They just said to you: "${clip(said, 200)}". They want you to wait while they finish. In at most four words, tell them you are waiting, speaking to them as you. Do not answer anything and do not ask anything. Say only the words you would speak to them: no quotes, no stage directions.`;

/** Apple's on-device model writes the line (one session, closed after). */
export async function appleHoldWriter(said: string, signal: AbortSignal): Promise<string | null> {
  const sessionId = `hold-${Date.now().toString(36)}`;
  await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: HOLD_INSTRUCTIONS }, { signal, deadlineMs: HOLD_LINE_WRITE_MS, trace: false });
  try {
    const { result } = await nativeInvoke<{ text?: string }>('senses', 'appleModel', 'respond', { sessionId, prompt: holdPrompt(said), stream: false, maxTokens: 16 }, { signal, deadlineMs: HOLD_LINE_WRITE_MS, trace: false });
    return holdLineText(String(result?.text ?? ''));   // the third-person rule is applied by sayHold, so the route can say why
  } finally { void nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 3000, trace: false }).catch(() => undefined); }
}

/** The hold's line for this turn, or '' with the reason it is silent. The line, when written, is given to `context.onText`
 *  (host-marked); the caller settles the turn with it. */
export async function sayHold(context: TaiResponderContext, said: string, deps: { write?: typeof appleHoldWriter; writeMs?: number } = {}): Promise<{ line: string; outcome: HoldLineOutcome }> {
  if (!context.onText) return { line: '', outcome: 'no-voice' };
  if (context.resumedHold) return { line: '', outcome: 'already-said' };
  if (context.turnSettled === false) return { line: '', outcome: 'unsettled' };
  if (context.closeUnfinished) return { line: '', outcome: 'close-unfinished' };
  const ac = new AbortController();
  const stop = () => { if (!ac.signal.aborted) ac.abort(); };
  context.signal?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const bound = new Promise<null>(resolve => { timer = setTimeout(() => { stop(); resolve(null); }, deps.writeMs ?? HOLD_LINE_WRITE_MS); });
    const written = await Promise.race([(deps.write ?? appleHoldWriter)(said, ac.signal).catch(() => null), bound]);
    if (!written || context.signal?.aborted) return { line: '', outcome: 'not-written' };
    if (refersToHimInThirdPerson(written)) return { line: '', outcome: 'third-person' };
    context.onRoute?.({ host: { kind: 'status', leadChars: written.length }, holdLine: 'said' } as import('../sessionProtocol').TaiTurnRoute);
    context.onText(written);
    return { line: written, outcome: 'said' };
  } finally { if (timer) clearTimeout(timer); context.signal?.removeEventListener('abort', stop); }
}
