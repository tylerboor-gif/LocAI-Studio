// ── memory/rollingSummary.ts (v6.8.7.4 Checkpoint A, decision J) — the in-conversation summary, kept for the end ──
// While a long conversation runs, Apple's on-device model keeps a rolling summary of its older turns for Qwen
// (brains/hybridBrain.ts). It used to vanish when the conversation ended, and the saved summary a later conversation
// carries was written afresh. Now the latest rolling summary is noted here, and when the conversation ends it is what
// gets saved (memory/observer.ts), followed by the turns it does not cover yet.
// It is used only when every turn it covers belongs to that conversation and none of them was made from a private
// source; otherwise nothing is passed and the Mac-side noticer writes the summary as before (leaving restricted turns out).
import { isEchoOfReply, isTornEchoOfReply } from './echo';

export interface RollingSummary { ids: string[]; summary: string }

/* v6.8.8 close (F16, F13). Cause (Ty's run c, tai-mwtcq341-9oqqji): a new conversation carried the last exchange of the one
   before blindly (thread.ts took its last two delivered turns), and those were an echo of her reply ("ingating cre wonder
   if curious about those faces the window", u9) and the reply before it; a wordless turn (".") could be carried, summarized
   or noticed the same way. The rule, in one place for the carry (thread.ts), the summary and the noticer's input
   (observer.ts, summaryToSave below): a user turn with no letter or digit, or one the shared echo measure (echo.ts
   isEchoOfReply) judges her reply just before it heard back (its word measure, or its letter measure for a reply torn by the recognizer), is not Ty's turn; it and every reply that answered it (her
   replies up to his next own turn) are left out. Her reply is the one played, whether or not it was itself left out. */
/** A turn with no letter or digit in any script ("." or "…"): there are no words to carry, summarize or notice. */
export const wordless = (text: string | null | undefined): boolean => !/[\p{L}\p{N}]/u.test(String(text ?? ''));
/** The turns left out of a carry, a summary and the noticer's input (ids), from the turns in order and each one's delivered words. */
export function leftOutTurns<T extends { id: string; role: string }>(turns: readonly T[], text: (t: T) => string, /** v6.8.8.9 s2 (C4) */ notDone: (t: T) => boolean = () => false): Set<string> {
  const out = new Set<string>();
  let reply: string | null = null, answering = false;
  for (const t of turns) {
    if (t.role === 'assistant') { if (answering) out.add(t.id); reply = text(t) || reply; continue; }
    if (t.role !== 'user') continue;
    const said = text(t);
    /* The text measures only (no sound clock here): the word measure, and the letter measure for her reply torn by the
       recognizer ("fascinating creatureaptations.", echo.ts isTornEchoOfReply). Text-only, a turn of Ty's made of her words
       plus one torn-looking piece can be left out of a carry or a summary; it is still answered and kept in the transcript. */
    answering = wordless(said) || isEchoOfReply(said, reply) || (!!reply && isTornEchoOfReply(said, reply));
    if (answering) out.add(t.id);
  }
  /* v6.8.8.9 s2 (C4). Cause (Ty's conversations of 12-14: "Type milk and eggs in notes." refused by her hands; in a new
     conversation she said "I can't type for you", because that exchange was carried in as a standing fact): an exchange
     whose action was not done is left out as an echo is: the reply that says so, the ask it answered and her replies
     between. In its own conversation it stays, so she can try again when he asks again. */
  for (const id of notDoneExchanges(turns, notDone)) out.add(id);
  return out;
}
/** C4: the ids of each exchange whose reply was not done: the reply, the ask it answered and her replies between. Give it
 *  every turn of the conversation, those with no words of hers included: a command LocAI could not do is answered by
 *  LocAI's line alone (`host.whole`), which a list of her delivered words leaves out. Pure. */
export function notDoneExchanges<T extends { id: string; role: string }>(turns: readonly T[], notDone: (t: T) => boolean): Set<string> {
  const out = new Set<string>();
  turns.forEach((t, i) => {
    if (t.role !== 'assistant' || !notDone(t)) return;
    out.add(t.id);
    for (let j = i - 1; j >= 0; j--) { const u = turns[j]!; out.add(u.id); if (u.role === 'user') break; }
  });
  return out;
}
/** v6.8.8.9 s2 (C4): a reply's own record says its action was not done: a Mac command (or a step of one) LocAI could not do,
 *  or a tool of hers that failed. From the record, never from words. Pure. */
export function actionNotDone(route: unknown): boolean {
  const r = (route ?? {}) as { macCommand?: { outcome?: unknown; then?: { outcome?: unknown }; steps?: Array<{ outcome?: unknown }> } | null; deepTool?: { outcome?: unknown } | null; actRan?: unknown };
  const mc = r.macCommand;
  // v6.8.8.9 s8 (0.1): a turn read as an act where nothing ran (LocAI said so in its own line) is not carried as done.
  return (!!mc && [mc.outcome, mc.then?.outcome, ...(mc.steps ?? []).map(s => s?.outcome)].includes('not-done')) || r.deepTool?.outcome === 'failed' || r.actRan === false;
}
/* v6.8.8.9 s9 (0.5). Cause (Ty's 12-19 record: 616 tokens of Gemma's cut-off reasoning went into the next conversation,
   carried:a-apple-r1-zzudfi): a reply stopped at its output limit, mid-sentence, with no call, was carried as something she
   said. Such a reply is left out of the carry and the summary as an exchange not done is (with the ask it answered). From
   its own record (the generation's finish reason, the route's tool) and its last mark; never from its words' meaning. */
export const LIMIT_FINISH_REASONS = Object.freeze(['length', 'max_tokens', 'MAX_TOKENS', 'max_output_tokens']);
/** A reply cut at its limit with no finished sentence and no call. Pure. */
export function cutOffReply(t: { role: string; generationReceipt?: { finishReason?: string; pccCall?: { finishReason?: string | null } } | null; route?: unknown; generatedText?: string; heardText?: string }): boolean {
  if (t.role !== 'assistant') return false;
  const why = t.generationReceipt?.finishReason ?? t.generationReceipt?.pccCall?.finishReason ?? null;
  if (!why || !LIMIT_FINISH_REASONS.includes(why)) return false;
  const r = (t.route ?? {}) as { deepTool?: unknown; macCommand?: unknown };
  if (r.deepTool || r.macCommand) return false;
  const text = String(t.generatedText ?? t.heardText ?? '').replace(/[\s"'’”»)\]]+$/u, '');
  return !/[.!?…]$/u.test(text);
}
let latest: RollingSummary | null = null;
export function noteRollingSummary(s: RollingSummary | null): void { latest = s && s.summary.trim() ? { ids: [...s.ids], summary: s.summary.trim() } : null; }
/** The latest rolling summary, removed. */
export function takeRollingSummary(): RollingSummary | null { const s = latest; latest = null; return s; }

/** The summary to save for an ended conversation, or undefined. `turns`: its turns in order, with what was delivered.
 *  `leaveOut`: turns that are not added after the summary (v6.8.7.5 Gate A: a user turn that was her own reply heard back). */
export function summaryToSave(rolling: RollingSummary | null, turns: ReadonlyArray<{ id: string; role: string; text: string; restricted?: boolean }>, max = 2000, leaveOut: ReadonlySet<string> = new Set()): string | undefined {
  if (!rolling || !rolling.ids.length) return undefined;
  const byId = new Map(turns.map(t => [t.id, t]));
  if (!rolling.ids.every(id => byId.has(id) && !byId.get(id)!.restricted)) return undefined;
  // v6.8.8 close (F16): a rolling summary made over a turn that is left out (an echo, a wordless turn, a reply to one) is
  // not saved; the Mac-side noticer writes the summary afresh from the turns it is given, which leave them out.
  if (rolling.ids.some(id => leaveOut.has(id))) return undefined;
  const covered = new Set(rolling.ids);
  const after = turns.filter(t => !covered.has(t.id) && !leaveOut.has(t.id) && !t.restricted && t.text.trim()).map(t => `${t.role === 'user' ? 'Ty' : 'TIA'}: ${t.text.replace(/\s+/g, ' ').trim().slice(0, 240)}`);
  const text = after.length ? `${rolling.summary} After that: ${after.join(' ')}` : rolling.summary;
  return text.slice(0, max);
}
