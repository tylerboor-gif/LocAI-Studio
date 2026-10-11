// ── utils/toolLoop.ts (v5.3.0) ───────────────────────────────────────────────
//
// THE REPORTING TRANSPORT'S TOOL CONTINUATION, IN ONE PLACE.
//
// Two dialects, two shapes. Anthropic, Kimi and Gemini AWAIT a tool decision
// inside their own round loop: the caller hands them an `onClientTool` and the
// transport carries on by itself. xAI and GPT REPORT — the stream ends, the app
// is told which calls were made, and the app must send a SECOND request that
// quotes the previous response id and carries every result. That second half is
// machinery, and until now it existed only inside ChatPage.
//
// The cost of that was not theoretical. Compare could not offer tools to its
// xAI and GPT panes; Roundtable's xAI and GPT seats have no app tools at all;
// Projects has none on any provider. Each of those was written down as a known
// gap rather than fixed, because the alternative was a second copy of a loop
// that has been the source of three separate stalls (v5.2.7.3 through 5.2.8.2).
//
// So it moves here, once, and the surfaces call it.
//
// ── WHAT THIS DOES NOT DO ───────────────────────────────────────────────────
// It does not render anything, hold React state, or decide whether a tool is
// allowed. `runTool` is the caller's — route it through `runClientTool` and the
// sandbox rule, the approval card, the work log and the provenance stamp all
// apply exactly as they do everywhere else. A surface that cannot host a card
// passes a `runTool` that refuses; that is a policy decision and it does not
// belong in a transport helper.
//
// ChatPage deliberately keeps its own copy. Its loop is interleaved with the
// proposal cards, the parallel-call batch and the per-hop abort controller —
// lifting that would mean lifting the UI with it, and rewriting a working
// surface to share code with three that do not exist yet is the trade that has
// gone wrong here before. When the Hub needs ChatPage's shape too, this is
// where it grows.

import { sendChatMessage } from './api';

export interface ToolLoopCall {
  callId: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolLoopUsage {
  inputTokens: number;
  outputTokens: number;
  cost: number;
  estimated?: boolean;
  missing?: boolean;
}

export interface ToolLoopOptions {
  /** v5.3.1 — writes the "Round N — tool, tool" row. Optional so a caller with
   *  no work-log surface is not forced to invent one. */
  onRound?: (round: number, names: string[]) => void;
  apiKey: string;
  /** The conversation so far. Sent on round 0 only; later rounds continue by id. */
  messages: Array<{ role: string; content: unknown }>;
  model: string;
  apiBase?: string;
  /** Everything else the request needs — temperature, maxTokens, hosted tools. */
  request: Record<string, unknown>;
  /** App tools offered on round 0. Pass the sandboxed set if you have no card. */
  tools: Array<Record<string, unknown>>;
  /**
   * How many times the model may be asked to continue after running tools.
   * Deliberately small by default: a surface with several panes live is the
   * worst place for an unbounded loop, and every round is a paid request.
   */
  maxRounds?: number;
  onDelta: (d: string) => void;
  onUsage: (u: ToolLoopUsage) => void;
  /** Answers one call. Must never throw — a refusal is a valid answer. */
  runTool: (call: ToolLoopCall) => Promise<string>;
  signal?: AbortSignal;
}

/**
 * Runs a turn to completion, continuing through as many tool rounds as the
 * budget allows. Resolves when the model has stopped asking for tools, the
 * round budget is spent, or the signal aborts.
 *
 * Every call from ONE response is answered in ONE continuation. That is not a
 * style choice: OpenAI rejects a continuation that answers a subset of the
 * calls it just made, which is the fault v5.2.7.3 spent a build on.
 */
export async function runToolLoop(opts: ToolLoopOptions): Promise<void> {
  const maxRounds = Math.max(1, opts.maxRounds ?? 2);
  let responseId = '';
  const calls: ToolLoopCall[] = [];

  const runRound = async (
    round: number,
    results?: Array<{ callId: string; output: string; name: string; argsJson: string }>,
  ): Promise<void> => {
    if (opts.signal?.aborted) return;
    // The batch belongs to the response about to be sent, so it is emptied here
    // rather than at the end of the previous round — a batch that outlives its
    // response is how ChatPage streamed forever before 5.3.0.
    calls.length = 0;
    const last = round >= maxRounds;
    await sendChatMessage(
      opts.apiKey,
      /* v5.3.1 — always hand over the transcript, even on a continuation. A
         STATEFUL provider ignores it and chains by id; a STATELESS one (Moonshot)
         needs it, because nothing was stored and a continuation with neither
         history nor a valid reference is the 400 that killed every Kimi tool
         turn in 5.3.0. The transport owns the shape; this owns the facts. */
      opts.messages as never,
      {
        ...opts.request,
        model: opts.model,
        apiBase: opts.apiBase,
        // On the final round the model is given no tools, so it has to answer
        // in words instead of asking for something nobody will run.
        appTools: last ? [] : opts.tools,
        onToolCall: last ? undefined : (
          { callId, name, argsJson }: { callId: string; name: string; argsJson: string },
        ) => {
          let parsed: Record<string, unknown> = {};
          try { parsed = JSON.parse(argsJson || '{}') as Record<string, unknown>; } catch {
            /* malformed arguments are the model's problem to hear about, not a
               reason to lose the turn — the tool will report what went wrong. */
          }
          calls.push({ callId, name, args: parsed });
        },
        onResponseId: (id: string) => { if (id) responseId = id; },
        ...(results ? { previousResponseId: responseId, toolResults: results } : {}),
      } as never,
      opts.onDelta,
      () => {},
      opts.onUsage,
      opts.signal,
    );

    if (!calls.length || last || !responseId || opts.signal?.aborted) return;

    // v5.3.1 — the same row the Anthropic transport has written since 5.1.3.
    opts.onRound?.(round + 1, calls.map(c => c.name));

    /* v5.3.2 — name and arguments travel with the answer. A stateless provider
       replays the turn and needs the `function_call` these outputs respond to. */
    const answered: Array<{ callId: string; output: string; name: string; argsJson: string }> = [];
    for (const c of calls) {
      /* ⚠️ v5.4.1.1 — EVERY CALL GETS AN OUTPUT, INCLUDING A FAILED ONE.
         `runTool` is documented as never throwing, and a documented promise is
         not a guarantee. If it throws here the loop unwinds with the call
         unanswered, and the provider replies "No tool output found for function
         call …" — which is what Ty saw on GPT, on a turn he had already paid
         for. An error is an ANSWER: the model can read it and correct. A missing
         answer is a dead turn. */
      let output: string;
      try {
        output = await opts.runTool(c);
      } catch (e) {
        output = `The tool failed: ${e instanceof Error ? e.message : String(e)}`;
      }
      answered.push({
        callId: c.callId,
        name: c.name,
        argsJson: JSON.stringify(c.args ?? {}),
        output,
      });
    }
    await runRound(round + 1, answered);
  };

  await runRound(0);
}
