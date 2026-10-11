// ── streamWatchdog.ts (v6.1.1) — A TURN THAT CANNOT HANG ────────────────────
// Ty's GPT project turn on 7 Sep: eight tool calls, a file written at 14:03:06,
// and then nothing. No text, no error, no row — the composer stayed locked
// until he pressed Stop. The send path's `finally` was correct and never ran,
// because the promise it was attached to never settled: the stream opened and
// no further bytes arrived.
//
// A5 says an error is an answer and a missing output is a dead turn. A HANG is
// worse than either: it costs a turn AND the user's attention, and it teaches
// people to press Stop on a working app. So every stream read now races an
// idle timer. Any byte resets it — including reasoning deltas and keepalives,
// which is why the timeout can be generous.
//
// Why 3 minutes: Ty's own log shows a legitimate 2m42s gap between tool rounds
// on GPT-6 Astra at high effort. A shorter fuse would abort real work. This
// only fires where nothing at all has arrived for longer than the slowest
// legitimate silence on record, and it says so in the message.

export const STREAM_IDLE_MS = 180_000;

export class StreamStallError extends Error {
  constructor(seconds: number) {
    super(
      `The provider sent nothing for ${seconds} seconds, so the turn was closed. `
      + 'Anything already streamed is kept and what was spent is on the ledger; '
      + 'nothing further is billed. This is the app giving up on a silent connection, '
      + 'not the model refusing — send again if the answer looks unfinished.',
    );
    this.name = 'StreamStallError';
  }
}

/**
 * Read one chunk, or throw once the stream has been silent too long.
 * The reader is cancelled on the way out so the socket does not leak.
 */
export async function readWithWatchdog<T>(
  reader: ReadableStreamDefaultReader<T>,
  idleMs: number = STREAM_IDLE_MS,
): Promise<ReadableStreamReadResult<T>> {
  let timer: number | undefined;
  const stall = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new StreamStallError(Math.round(idleMs / 1000))), idleMs);
  });
  try {
    return await Promise.race([reader.read(), stall]);
  } catch (e) {
    if (e instanceof StreamStallError) {
      // Free the connection; the caller keeps whatever it had accumulated.
      try { await reader.cancel(); } catch { /* already gone */ }
    }
    throw e;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

/* ── v6.1.2 — THE FOURTH TRANSPORT ───────────────────────────────────────────
   The reader watchdog above covers xAI, GPT, Kimi (api.ts) and Claude
   (anthropic.ts). Gemini does not stream: it is one `await fetch` of
   `generateContent`, so there is no reader to race and a connection that opens
   and never answers hangs exactly the way the others used to. Same bound, same
   sentence, applied to the request instead of the chunk.

   The caller's own signal still wins — an abort is the user's doing and must
   propagate untouched (`AbortError`), while this raises StreamStallError so the
   surface can tell "the app gave up" from "you pressed Stop". */
export function withDeadline(
  signal: AbortSignal | undefined,
  idleMs: number = STREAM_IDLE_MS,
): { signal: AbortSignal; done: () => void; stalled: () => boolean } {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => { timedOut = true; ctrl.abort(); }, idleMs);
  const onOuter = () => ctrl.abort();
  signal?.addEventListener('abort', onOuter);
  return {
    signal: ctrl.signal,
    done: () => { window.clearTimeout(timer); signal?.removeEventListener('abort', onOuter); },
    stalled: () => timedOut,
  };
}
