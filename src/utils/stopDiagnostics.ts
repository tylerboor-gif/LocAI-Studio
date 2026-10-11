// ── utils/stopDiagnostics.ts (v5.3.1) ────────────────────────────────────────
//
// WHAT HAPPENED AFTER YOU PRESSED STOP.
//
// v5.3.0 gave the tool-continuation hop an AbortController and passed its signal
// as `sendChatMessage`'s seventh argument, which it had never received. Stop
// still did not stop. There are only three ways that can be true and they need
// three different fixes:
//
//   1. The button never reached a live controller — an ordering fault in the
//      page. Observable: no controller, or `signal.aborted` still false.
//   2. The controller aborted but the transport never handed the signal to its
//      fetch. Observable: deltas keep arriving after the abort.
//   3. The fetch aborted but the page carried on — the read loop swallowed the
//      AbortError and called `onDone` anyway. Observable: no further deltas, but
//      the request settles as a normal completion.
//
// Guessing between three is how the Ref→Video bug took six attempts. So the app
// records the evidence at the moment of the press and writes a report only if
// something actually continued afterwards. A press that works costs one timer
// and produces nothing.
//
// The report goes to the work log, which is a surface Ty already reads, already
// filters by provider, and can already expand and copy. No new panel, no new
// UI risk.

export interface StopContext {
  surface: string;
  provider?: string;
  model?: string;
  apiBase?: string;
  /** Which hop was in flight. 0 = the first request, 1+ = a tool continuation. */
  hop: number;
  /** Was there a controller to abort at all? */
  hadController: boolean;
  /** Did `signal.aborted` flip to true immediately after `.abort()`? */
  abortedFlag: boolean;
  /** Was this send given a signal by the page? */
  signalPassed: boolean;
}

interface Live extends StopContext {
  at: number;
  deltasAfter: number;
  charsAfter: number;
  toolsAfter: string[];
  settled?: { kind: 'resolved' | 'aborted' | 'error'; at: number; detail?: string };
}

let live: Live | null = null;

/** Called from the Stop handler, with everything the page knows at that instant. */
export function beginStop(ctx: StopContext): void {
  live = { ...ctx, at: Date.now(), deltasAfter: 0, charsAfter: 0, toolsAfter: [] };
}

/** Every streamed chunk, from every send path. No-op unless a stop is pending. */
export function noteDelta(chars: number): void {
  if (!live) return;
  live.deltasAfter += 1;
  live.charsAfter += chars;
}

/** A tool call that arrived after the press — the loudest possible symptom. */
export function noteToolCall(name: string): void {
  if (!live) return;
  live.toolsAfter.push(name);
}

/** How the in-flight request ended. `aborted` is the outcome we want. */
export function noteSettled(kind: 'resolved' | 'aborted' | 'error', detail?: string): void {
  if (!live || live.settled) return;
  live.settled = { kind, at: Date.now(), detail };
}

/**
 * Closes the window and returns a report, or null when the press worked.
 *
 * "Worked" means: the controller existed, the flag flipped, nothing streamed
 * afterwards, and the request settled as an abort. Anything else is worth
 * writing down, including the near-misses — a request that settles `resolved`
 * with zero deltas after the press is case 3, and it looks fine from the outside.
 */
export function finishStop(): string | null {
  const s = live;
  live = null;
  if (!s) return null;

  const quiet = s.deltasAfter === 0 && s.toolsAfter.length === 0;
  const clean = s.hadController && s.abortedFlag && s.signalPassed
    && quiet && s.settled?.kind === 'aborted';
  if (clean) return null;

  const verdict = !s.hadController
    ? 'CASE 1 — there was no controller to abort. The page lost track of the '
      + 'in-flight request; this is an ordering fault in the page, not the transport.'
    : !s.abortedFlag
      ? 'CASE 1 — abort() was called but the signal did not flip. The controller '
        + 'reached here is not the one the request is holding.'
      : !s.signalPassed
        ? 'CASE 2 — this send was never given a signal, so nothing downstream '
          + 'could act on the abort. Thread it into the sender\u2019s fetch init.'
        : !quiet
          ? 'CASE 2 — the signal aborted and the stream kept arriving, so the '
            + 'transport is not handing the signal to its fetch.'
          : s.settled?.kind === 'resolved'
            ? 'CASE 3 — the stream stopped but the request reported normal '
              + 'completion. The read loop is swallowing the AbortError and '
              + 'calling onDone anyway.'
            : 'INCONCLUSIVE — the press looks correct and nothing continued, but '
              + 'the request did not settle as an abort within the window.';

  const ms = s.settled ? s.settled.at - s.at : null;
  return [
    `Stop pressed on ${s.surface} · ${s.provider ?? 'unknown'} · ${s.model ?? 'unknown model'}`,
    `hop=${s.hop}${s.hop > 0 ? ' (tool continuation)' : ' (first request)'} · apiBase=${s.apiBase ?? 'default'}`,
    `controller=${s.hadController} · signal.aborted=${s.abortedFlag} · signal passed to send=${s.signalPassed}`,
    `after the press: ${s.deltasAfter} chunks, ${s.charsAfter} chars`
      + (s.toolsAfter.length ? `, tool calls: ${s.toolsAfter.join(', ')}` : ', no tool calls'),
    `settled: ${s.settled ? `${s.settled.kind}${ms !== null ? ` after ${ms}ms` : ''}` : 'still open when the window closed'}`
      + (s.settled?.detail ? ` — ${s.settled.detail}` : ''),
    '',
    verdict,
  ].join('\n');
}

/** True while a press is being observed. Lets a caller skip work it would undo. */
export function stopPending(): boolean {
  return live !== null;
}
