// ── utils/toolBridge.ts (v5.2.3) ─────────────────────────────────────────────
//
// ONE PATH from "the model asked" to "the app did it".
//
// v5.2.2 built this inline in App.tsx for the Claude transport. v5.2.3 gives
// the same capability to Kimi and Gemini, and a second copy of a rule this
// project treats as structural — nothing runs without approval — is exactly the
// kind of duplication that drifts. Every transport that awaits a decision calls
// this, so the memory dispatch, the approval card and the work-log entries are
// written once and cannot disagree per provider.
//
// The two halves of the policy live here together, which is the point:
//   · memory is sandboxed local state and runs without a card (rule 8b), and
//   · everything else raises a card and waits.

import { logWork, settleWork, summarise, trimResult, type TurnCursor } from './workLog';
import { requestToolApproval } from './toolApproval';
import { runMemoryCommand, resolveScope, peekMemoryBody, memoryBodyDigest, type MemorySurface } from './memoryTool';

/** v5.5.1 — a cheap line diff for the compact card: removed lines as "-",
 *  added as "+", unchanged as context. Not minimal, but honest and readable. */
function lineDiff(before: string, after: string): string {
  const a = before.split('\n'), b = after.split('\n');
  const inB = new Set(b), inA = new Set(a);
  const out: string[] = ['@@ compact @@'];
  for (const l of a) out.push(inB.has(l) ? ` ${l}` : `-${l}`);
  for (const l of b) if (!inA.has(l)) out.push(`+${l}`);
  return out.join('\n');
}
import { providerName } from './providerNames';

export interface ClientToolContext {
  name: string;
  args: Record<string, unknown>;
  /** Space key — 'xai' | 'openai' | 'gemini' | 'kimi' | 'anthropic'. */
  provider: string;
  /**
   * v5.4.0 — WHICH MEMORY TIER THIS CALLER WRITES INTO. Omitted means Core,
   * which is what the chat surfaces want and why no existing call site changed.
   * A project passes its id; a roundtable passes its session; a Hub sub-agent
   * will pass a run. See `resolveScope`.
   */
  surface?: MemorySurface;
  /** Who is billed, shown on the card. */
  providerLabel: string;
  model?: string;
  /**
   * Executes an approved app tool. Absent = this build cannot run it.
   *
   * ⚠️ v5.2.7.1 — THE THIRD ARGUMENT IS WHY ONLY GROK SHOWED PICTURES IN CHAT.
   * `runAppTool` has always taken an `onImage` callback and hands each generated
   * image to it, which is how the picture reaches the transcript rather than
   * only the Gallery. The REPORTING route (xAI, GPT) passed one; this bridge —
   * the route Claude, Kimi and Gemini take — called `run(name, args)` with two
   * arguments and dropped it. Their images were generated, filed and never
   * seen. Ty asked for the other providers to render in chat "like how we
   * changed for Grok"; Grok was not changed, it was simply the only one wired.
   */
  run?: (
    name: string,
    args: Record<string, unknown>,
    onImage?: (uri: string) => void,
    /** Display name of the asking model — "Grok", "Claude" — for provenance. */
    by?: string,
    /** v5.3.2.1 — the asking model's provider KEY. `by` is a label and cannot
     *  be routed on; image generation needs to know who actually asked. */
    askedBy?: string,
  ) => Promise<string>;
  /** Receives each generated image so the caller can attach it to its turn. */
  onImage?: (uri: string) => void;
  /**
   * v5.3.0 — which STREAM this call belongs to. Single-stream surfaces omit it
   * and keep using the work log's module cursor. Compare has four panes in
   * flight at once and the Hub will have more; without a handle per stream the
   * rows all claim the position of whichever reply happened to be longest.
   */
  cursor?: TurnCursor;
}

/**
 * Returns the string the MODEL should see. Never throws: a refusal, a failure
 * and an unknown tool are all answers the model can act on, and throwing here
 * would lose the turn along with the tokens already spent on it.
 */
export async function runClientTool(ctx: ClientToolContext): Promise<string> {
  const { name, args, provider, providerLabel, model } = ctx;

  /* ⚠️ v5.4.1.1 — VERIFIED AUTONOMOUS, AND SAID SO IN ONE PLACE.
     Ty asked whether every model can read and write core, shared and scoped
     memory without an approval popup. It can, and always could: this branch
     intercepts BEFORE `requestToolApproval` and covers the whole tool by NAME,
     so every command — manifest, view, search, create, str_replace, insert,
     digest, promote, delete, rename — runs card-free on every provider and every
     surface. Adding a command cannot accidentally opt into a card.
     What Ty actually saw was an `add_note` card, which is a different tool and
     correctly raises one: it writes to a surface he looks at, not to memory.
     That confusion is why `add_note`'s description now says plainly that it is
     not memory and cannot be read back.
     The exemption is earned, not granted: memory cannot spend, cannot reach the
     archive or the network, and is fully visible and erasable in the Memory
     pane. Provenance is the control — every write records who, when and which
     tier. See rule 8b. */
  /* v5.5.1 — `memory compact` is the one memory command that earns a card: it
     rewrites a whole entry. The proposal is renamed `memory_compact` so the card
     can show a diff; on Run it executes as the memory tool, same scope, same
     provenance. Everything else about memory stays card-free (A10). */
  if (name === 'memory' && String(args.command ?? '') === 'compact') {
    const path = String(args.path ?? '');
    const proposed = String(args.file_text ?? '').trim();
    /* v6.0 — refuse BEFORE the card. Claude called compact with no file_text and
       the user was shown a card with an empty diff (Ty, image 3). */
    if (!proposed) return 'compact needs file_text: the whole compacted body you propose. Nothing was shown to the user; call again with the body.';
    const current = await peekMemoryBody(path);
    /* v6.8.6.5 Gate 3 (M01): the approval is bound to the exact body this card shows. */
    const shownDigest = await memoryBodyDigest(current);
    const diff = lineDiff(current ?? '', proposed);
    const { approved } = await requestToolApproval({
      name: 'memory_compact', args: { path, diff, summary: String(args.summary ?? '') },
      provider, providerLabel,
    });
    if (!approved) return `The user declined to compact ${path}. Nothing was changed.`;
    const outcome = await runMemoryCommand(
      { command: 'compact', path, file_text: proposed, summary: args.summary } as never,
      resolveScope(ctx.surface ?? { kind: 'chat' },
        providerName(provider) !== 'A model' ? providerName(provider) : providerLabel),
      { approvedDigest: shownDigest },
    );
    logWork({ cursor: ctx.cursor, kind: 'memory', provider, model, tool: 'memory', title: outcome.title,
      detail: `compact ${path}`, result: trimResult(outcome.text), ms: 0, ok: !outcome.isError });
    return outcome.text;
  }

  if (name === 'memory') {
    const started = performance.now();
    // v5.2.4.1 — provenance. One Core store, five writers; the record of who
    // wrote what is the only thing that makes that safe to trust.
    // v5.2.8 — `providerLabel` is a prop each mount passes by hand, and Kimi's
    // never did, so her writes were stamped "this provider". Resolved through
    // the registry, which knows every vocabulary this app uses.
    /* ⚠️ v5.4.0 — THE SURFACE DECIDES WHICH TIER THIS WRITE LANDS IN.
       A caller that passes no surface behaves exactly as before: root is Core,
       which is what Chat, Code and Compare want. Projects and the Roundtable
       pass their own, and `resolveScope` turns it into a read order and one
       write target. Nothing here constructs a path. */
    const outcome = await runMemoryCommand(
      args as never,
      resolveScope(
        ctx.surface ?? { kind: 'chat' },
        providerName(provider) !== 'A model' ? providerName(provider) : providerLabel,
      ),
    );
    logWork({
      cursor: ctx.cursor,
      kind: 'memory', provider, model, tool: 'memory',
      title: outcome.title,
      detail: summarise(args),
      result: trimResult(outcome.text),
      ms: performance.now() - started,
      ok: !outcome.isError,
    });
    return outcome.text;
  }

  const id = logWork({
    cursor: ctx.cursor,
    kind: 'proposal', provider, model, tool: name,
    title: `${providerLabel} asked to run ${name}`,
    detail: summarise(args),
  });

  const { approved, args: finalArgs } = await requestToolApproval({
    name, args, provider, providerLabel,
  });
  if (!approved) {
    settleWork(id, { kind: 'declined', title: `Declined ${name}`, ok: false });
    return 'The user declined to run this tool. Continue without it, and say so.';
  }
  if (!ctx.run) {
    settleWork(id, { kind: 'failed', title: `${name} is unavailable`, ok: false });
    return 'That tool is not available in this build.';
  }

  const started = performance.now();
  try {
    /* v5.3.2.1 — the raw provider KEY travels alongside the display name.
       `providerName(provider)` is "Grok", "GPT", "Claude" — a label, and the app
       tool was routing image generation on the SPACE the user was in instead,
       which in Compare and the Roundtable is `compare` for every pane. So all
       five borrowed xAI's engine, including xAI's own pane and GPT's, both of
       which have engines of their own. A label is not a key; this is the key. */
    const out = await ctx.run(name, finalArgs, ctx.onImage, providerName(provider), provider);
    settleWork(id, {
      kind: 'run', title: `Ran ${name}`, detail: summarise(finalArgs),
      result: trimResult(out), ms: performance.now() - started, ok: true,
    });
    return out;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    settleWork(id, {
      kind: 'failed', title: `${name} failed`, result: trimResult(msg),
      ms: performance.now() - started, ok: false,
    });
    return `That tool failed: ${msg}`;
  }
}
