// ── floor/holdLine.ts (v6.8.8.6 session 4, S2) — a hold is never silence ─────────────────────────────────────────────────
// Cause (Ty's tai-mxbacz3g-sr88zx r3, r4): when the typed decision read a hold, she said nothing and kept listening, so a
// hold read wrongly ("Yes, please. Keep going, please.") was silence, three times; the turn waited 36.7 s. Now, when the
// decision reads a hold, Apple's on-device model writes a word or two in her own voice saying she is waiting (not an
// answer, not a canned line), said once, marked as LocAI's host text like the lookup line (C2's mark), and she listens:
// his next words still join the held turn. Once: a turn that already resumed a hold gets no second line. Not on a turn
// LocAI Voice did not settle (he may still be mid-sentence). A line not written within HOLD_LINE_WRITE_MS is dropped and
// the hold is silent, as before; the route says why (`holdLine`).
import type { TaiResponderContext } from '../responder';
import { nativeInvoke } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';

export const HOLD_LINE_WRITE_MS = 1500;
export type HoldLineOutcome = 'said' | 'not-written' | 'already-said' | 'unsettled' | 'no-voice';
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
/** A few words, no quotes or markup, at most 60 characters, ending in a stop; null when nothing usable came back. Pure. */
export function holdLineText(raw: string): string | null {
  const t = clip(raw, 200).replace(/^["“'‘]+|["”'’]+$/g, '').replace(/[*_#`[\]]/g, '');
  const first = /^[^.!?…]*[.!?…]/.exec(t)?.[0] ?? t;
  const line = clip(first, 60);
  return line.length >= 2 ? (/[.!?…]$/.test(line) ? line : `${line}.`) : null;
}
export const HOLD_INSTRUCTIONS = `You are ${PERSONA_RECORD.spokenName}, Ty's assistant, talking with him out loud. When he asks you to wait, you say in a word or two, in your own voice, that you are waiting, and then you stay quiet.`;
export const holdPrompt = (said: string) => `Ty just said: "${clip(said, 200)}". He wants you to wait while he finishes. In at most four words, say that you are waiting for him. Do not answer anything and do not ask anything. Say only the words you would speak: no quotes, no stage directions.`;

/** Apple's on-device model writes the line (one session, closed after). */
export async function appleHoldWriter(said: string, signal: AbortSignal): Promise<string | null> {
  const sessionId = `hold-${Date.now().toString(36)}`;
  await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: HOLD_INSTRUCTIONS }, { signal, deadlineMs: HOLD_LINE_WRITE_MS, trace: false });
  try {
    const { result } = await nativeInvoke<{ text?: string }>('senses', 'appleModel', 'respond', { sessionId, prompt: holdPrompt(said), stream: false, maxTokens: 16 }, { signal, deadlineMs: HOLD_LINE_WRITE_MS, trace: false });
    return holdLineText(String(result?.text ?? ''));
  } finally { void nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 3000, trace: false }).catch(() => undefined); }
}

/** The hold's line for this turn, or '' with the reason it is silent. The line, when written, is given to `context.onText`
 *  (host-marked); the caller settles the turn with it. */
export async function sayHold(context: TaiResponderContext, said: string, deps: { write?: typeof appleHoldWriter; writeMs?: number } = {}): Promise<{ line: string; outcome: HoldLineOutcome }> {
  if (!context.onText) return { line: '', outcome: 'no-voice' };
  if (context.resumedHold) return { line: '', outcome: 'already-said' };
  if (context.turnSettled === false) return { line: '', outcome: 'unsettled' };
  const ac = new AbortController();
  const stop = () => { if (!ac.signal.aborted) ac.abort(); };
  context.signal?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const bound = new Promise<null>(resolve => { timer = setTimeout(() => { stop(); resolve(null); }, deps.writeMs ?? HOLD_LINE_WRITE_MS); });
    const written = await Promise.race([(deps.write ?? appleHoldWriter)(said, ac.signal).catch(() => null), bound]);
    if (!written || context.signal?.aborted) return { line: '', outcome: 'not-written' };
    context.onRoute?.({ host: { kind: 'status', leadChars: written.length }, holdLine: 'said' } as import('../sessionProtocol').TaiTurnRoute);
    context.onText(written);
    return { line: written, outcome: 'said' };
  } finally { if (timer) clearTimeout(timer); context.signal?.removeEventListener('abort', stop); }
}
