// ── floor/lookupBridge.ts (v6.8.8.2 F5) — one line while a lookup runs, written by Apple ─────────────────────────────────
// Cause (Ty's tai-mwwi9i49-i8zmd0, Steelers: 15.7 s to her first words; tai-mwwhxzon-sfv0w7: 10–16 s): the only thing that
// covered a lookup was the acknowledgment (floor/acknowledgment.ts): ONE line from a fixed table, at 1.2 s after his turn,
// and only when that line's audio was already prepared in her voice (never a synthesis on the turn). Pocket prepares the
// lines in the background at session start, so early turns can get none; a reply's own first sound (a reminder said
// before her answer, tai-mwwhxzon r1–r2) counts as the answer and cancels it; and once said, nothing more covers the
// 10+ s that follow (search about 4.4 s, the three pages read at once about 3.3 s, then the answer). The pages were
// already read in parallel (LocAI Browser `fetchPages`, three hidden readers); the two consent rows 4.4 s apart were the
// search and then that one read.
// Now: once a lookup has run LOOKUP_BRIDGE_MS with no words of hers yet, Apple's on-device model writes one short line
// saying what she is checking (not an answer, not a canned line) and it is said before the answer, marked as LocAI's own
// text (C2's host mark), so no model is given it back as hers or his. Spoken turns only. Bounded: a line that is not
// written within LOOKUP_BRIDGE_WRITE_MS is dropped.
import type { TaiResponderContext } from '../responder';
import { nativeInvoke } from '../nativeClient';
import { PERSONA_RECORD } from '../personaRecord';

export const LOOKUP_BRIDGE_MS = 2000;
export const LOOKUP_BRIDGE_WRITE_MS = 2500;
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
/** One sentence, no quotes or markup, at most 120 characters; null when nothing usable came back. Pure. */
export function bridgeLine(raw: string): string | null {
  const t = clip(raw, 400).replace(/^["“'‘]+|["”'’]+$/g, '').replace(/[*_#`[\]]/g, '');
  const first = /^[^.!?…]*[.!?…]/.exec(t)?.[0] ?? t;
  const line = clip(first, 120);
  return line.length >= 4 ? (/[.!?…]$/.test(line) ? line : `${line}.`) : null;
}
/* v6.8.8.2 R7 (Ty, tai-mwwohvkt-1govzg r1: "Typing—LocAI is finding the Steelers' next game date."). Cause: the prompt
   told Apple "LocAI is reading web pages", so it wrote about LocAI in the third person (and added a stage-direction
   word). Now the lookup is hers: she says, in the first person and in her own voice, what she is checking. The words
   are still Apple's; nothing is rewritten after. */
export const BRIDGE_INSTRUCTIONS = `You are ${PERSONA_RECORD.spokenName}, Ty's assistant, talking with him out loud. While you look something up for him, you say one short line in your own voice about what you are checking.`;
export const bridgePrompt = (question: string) => `Ty asked: "${clip(question, 300)}". You are checking the web for it now; the answer takes a few more seconds. In one short spoken sentence of at most ten words, in the first person, say what you are checking, starting with what you are doing (like "Checking …" or "Looking up …"). Do not answer the question and do not guess. Say only the words you would speak: no app names, no stage directions, no quotes.`;

/** Apple's on-device model writes the line (one session, closed after). */
export async function appleBridgeWriter(question: string, signal: AbortSignal): Promise<string | null> {
  const sessionId = `bridge-${Date.now().toString(36)}`;
  await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: BRIDGE_INSTRUCTIONS }, { signal, deadlineMs: LOOKUP_BRIDGE_WRITE_MS, trace: false });
  try {
    const { result } = await nativeInvoke<{ text?: string }>('senses', 'appleModel', 'respond', { sessionId, prompt: bridgePrompt(question), stream: false, maxTokens: 40 }, { signal, deadlineMs: LOOKUP_BRIDGE_WRITE_MS, trace: false });
    return bridgeLine(String(result?.text ?? ''));
  } finally { void nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 3000, trace: false }).catch(() => undefined); }
}

export interface LookupBridge { /** The answer's first words are coming: no line from here on. Returns the line said, or ''. */ settle(): string }
/** Starts the bridge for one lookup. `context.onText` gets the line (with a trailing space) when it is said. */
export function startLookupBridge(context: TaiResponderContext, question: string, deps: { write?: typeof appleBridgeWriter; afterMs?: number; setTimer?: (fn: () => void, ms: number) => unknown; clearTimer?: (t: unknown) => void } = {}): LookupBridge {
  const spoken = !!context.spokenReply || (!!context.origin && context.origin !== 'typed');
  let said = '', open = spoken && !!context.onText;
  const ac = new AbortController();
  const stop = () => { if (!ac.signal.aborted) ac.abort(); };
  context.signal?.addEventListener('abort', stop, { once: true });
  const set = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms)), clear = deps.clearTimer ?? (t => clearTimeout(t as ReturnType<typeof setTimeout>));
  const timer = open ? set(() => {
    if (!open) return;
    void (deps.write ?? appleBridgeWriter)(question, ac.signal).then(line => {
      if (!open || !line || ac.signal.aborted) return;
      said = `${line} `;
      context.onRoute?.({ host: { kind: 'status', leadChars: said.length }, lookupBridge: true } as import('../sessionProtocol').TaiTurnRoute);
      context.onText?.(said);
    }, () => undefined);
  }, deps.afterMs ?? LOOKUP_BRIDGE_MS) : null;
  return { settle() { open = false; if (timer != null) clear(timer); stop(); context.signal?.removeEventListener('abort', stop); return said; } };
}
