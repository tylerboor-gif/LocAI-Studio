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
export function leftOutTurns<T extends { id: string; role: string }>(turns: readonly T[], text: (t: T) => string): Set<string> {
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
  return out;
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
