// ── turn/deepHistory.ts (v6.8.8.8 session 4, X1) — earlier turns as a deep brain reads them ──
// Moved here from qwenResponder.ts (historyMessages, qwenHistory) so the private cloud, the paid model, Qwen and the probe
// that measures them (scripts/probe/probes/replay-readers-lib.mjs, list mac-history) render the same history from one pure
// place. qwenResponder.ts re-exports what it exported before.
//
// X1. Cause (Ty's conversation of 12-11, "Cancel the timer." after "Set a timer for 30 seconds." and "How long is left on my
// timer?"): session 3 (C6) gave the next deep turn what LocAI did as a bracketed sentence at the start of his next message,
// "[LocAI, not TIA, did this on that turn and said: "Timer set for 30 seconds."]". The private cloud read the two notes as
// things to do and called set_timer and time_left again; a new 30-second timer was set. Now what LocAI did is given the way a
// brain expects it, in its own history: an earlier tool call of hers (named as the tool this request offers, with the
// command's details), the tool's result (LocAI's line for it), and the line Ty heard, said by her. A request that carries no
// tools (Qwen, Cloud Pro, a second call, a brain whose tools are off) gets one plain past-tense line in that turn's own
// reply instead (`deedLine`): never in his message, never in brackets.
import type { TaiTurnV1 } from '../sessionProtocol';
import { modelTurn, hostDeed, deedCalls, deedLine } from '../hostText';
import { sliceChars } from '../context/budget';

/** A tool call as a request carries it (OpenAI's function format, which the private cloud's service takes). */
export interface DeepToolCallMessage { id: string; type: 'function'; function: { name: string; arguments: string } }
/** One message of a deep brain's request: text, an assistant message that made tool calls, or a tool's result. */
export type DeepMessage =
  | { role: 'system' | 'user' | 'assistant'; content: string; tool_calls?: undefined; tool_call_id?: undefined }
  | { role: 'assistant'; content: string; tool_calls: DeepToolCallMessage[]; tool_call_id?: undefined }
  | { role: 'tool'; content: string; tool_call_id: string; tool_calls?: undefined };

export const QWEN_HISTORY_BUDGET_CHARS = sliceChars('qwen', 'history');
/** When earlier conversation is over its budget, it is cut down to this share of the budget, oldest whole turns first,
 *  and the cut point is kept on later turns: dropping one turn per turn would shift the whole history every turn and
 *  lose the prefix cache each time. */
export const QWEN_HISTORY_TRIM_TO = 0.7;

export const interruptedNote = (heardText: string | undefined) => `[TIA's previous reply was interrupted. Reported spoken text: ${heardText || '(none)'}. The rest may only have been shown.]`;

/** A tool call id as both clouds accept it (letters, digits, _ and -; at most 64). Pure. */
const callId = (turnId: string, i: number) => `deed_${turnId.replace(/[^A-Za-z0-9_-]/g, '_').slice(-48)}_${i}`;

/** Earlier turns as messages. `offered`: the names of the tools this request carries (null: none), which decides how what
 *  LocAI did is written (X1). Pure. */
function historyMessages(turns: readonly TaiTurnV1[], currentTurnId: string | undefined, offered: ReadonlySet<string> | null): { messages: DeepMessage[]; ids: string[]; trailingNote: string | null } {
  const messages: DeepMessage[] = [], ids: string[] = [];
  let note: string | null = null, asked = '';
  for (const raw of turns ?? []) {   // v6.8.8.2 Gate C (C2): LocAI's own host text is never a model's history as hers (modelTurn)
    if (raw.id === currentTurnId) continue;
    const t = modelTurn(raw);
    if (t.role === 'user' && t.status === 'final') { messages.push({ role: 'user', content: note ? `${note}\n\n${t.text}` : t.text }); ids.push(t.id); note = null; asked = t.text; }
    if (t.role === 'assistant') {
      const said = (t.generatedText ?? '').trim() || (t.heardText ?? '').trim() ? (t.generatedText ?? '') : '';
      const interrupted = said && (t.delivery === 'cancelled' || t.delivery === 'interrupted') ? interruptedNote(t.heardText) : null;
      const deed = hostDeed(raw), calls = deed && offered ? deedCalls(raw, offered, asked) : null;
      if (deed && calls) {
        // X1: her earlier call with its result, then the line Ty heard (so the turn ends as a finished exchange).
        const made = calls.map((c, i) => ({ id: callId(raw.id, i), type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.args) } }));
        messages.push({ role: 'assistant', content: said, tool_calls: made }); ids.push(t.id);
        calls.forEach((c, i) => { messages.push({ role: 'tool', tool_call_id: made[i]!.id, content: c.result }); ids.push(t.id); });
        messages.push({ role: 'assistant', content: deed }); ids.push(t.id);
      } else if (deed) {
        // X1: no tools on this request: one plain past-tense line in that turn's own reply.
        messages.push({ role: 'assistant', content: said ? `${said}\n\n${deedLine(deed)}` : deedLine(deed) }); ids.push(t.id);
      } else if (said) { messages.push({ role: 'assistant', content: said }); ids.push(t.id); }
      note = interrupted ?? (said || deed ? null : note);
    }
  }
  return { messages, ids, trailingNote: note };
}

/** v6.8.7.4 D2: earlier turns as a deep brain reads them: rendered by historyMessages, then trimmed. Trimming drops whole
 *  turns, oldest first, keeping Apple's summary (`assist-summary`) first until it is all that is left (v6.8.6.4 TAI07). It
 *  starts where the last trim left them (`floor`, when that turn is still here) and, when over budget, goes down to 70% of
 *  it, so the kept history is the same prefix for the next several turns. v6.8.8.8 s4 (X1): `offered` is the tools this
 *  request carries (null: none). Pure: the turn and the idle-time prime both use it. */
export function qwenHistory(turns: readonly TaiTurnV1[], currentTurnId: string | undefined, floor: string | null, offered: ReadonlySet<string> | null = null, /** v6.8.8.11 s3 (Gate B): this brain's history budget (context/budget.ts historyBudgetCharsFor) */ budgetChars: number = QWEN_HISTORY_BUDGET_CHARS): { messages: DeepMessage[]; ids: string[]; allIds: string[]; dropped: number; floor: string | null; trailingNote: string | null } {
  const { messages, ids, trailingNote } = historyMessages(turns, currentTurnId, offered), allIds = [...ids];
  const chars = () => messages.reduce((n, m) => n + messageChars(m), 0);
  const keepFirst = () => ids[0] === 'assist-summary' && ids.length > 1 ? 1 : 0;
  let dropped = 0;
  // A turn goes whole: his message and everything after it up to his next (her reply, her calls and their results).
  const dropOldest = () => {
    const at = keepFirst(); messages.splice(at, 1); ids.splice(at, 1); dropped++;
    while (ids.length > keepFirst() && messages[at] && messages[at]!.role !== 'user') { messages.splice(at, 1); ids.splice(at, 1); dropped++; }
  };
  if (floor && ids.includes(floor)) while (ids.length > keepFirst() && ids[keepFirst()] !== floor) dropOldest();
  if (chars() > budgetChars) {
    while (ids.length > 0 && chars() > budgetChars * QWEN_HISTORY_TRIM_TO) dropOldest();
    floor = ids[keepFirst()] ?? null;
  }
  return { messages, ids, allIds, dropped, floor, trailingNote };
}

/** v6.8.8.11 s3 (Gate B): the characters of a conversation's own words, as the compaction counts them. Pure. */
export const conversationChars = (turns: readonly TaiTurnV1[]): number => turns.reduce((n, t) => n + ((t.role === 'user' ? t.text : t.generatedText) ?? '').length, 0);
/** A message's size: its text and its calls' names and arguments. Pure. */
export const messageChars = (m: DeepMessage): number => m.content.length + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0);
/** The names of the tools a request carries (OpenAI's function format), each tool's actions beside it (`web.search`; v6.9.1 s1), or null for none. Pure. */
export const offeredNames = (tools: readonly unknown[] | null | undefined): ReadonlySet<string> | null => {
  const names = (tools ?? []).flatMap(t => { const f = (t as { function?: { name?: unknown; parameters?: { properties?: { action?: { enum?: readonly unknown[] } } } } } | null)?.function; return typeof f?.name === 'string' && f.name ? [f.name, ...(f.parameters?.properties?.action?.enum ?? []).map(a => `${String(f.name)}.${String(a)}`)] : []; });
  return names.length ? new Set(names) : null;
};

/** X1: the same history with each earlier call written as the plain past-tense line instead (her words, then the line), for a
 *  brain whose own history cannot carry a call LocAI did not receive from it (Gemini replays only its own signed steps).
 *  Pure. */
export function plainDeeds(messages: readonly DeepMessage[]): DeepMessage[] {
  const out: DeepMessage[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]!;
    if (m.role === 'tool') continue;
    if (m.role === 'assistant' && m.tool_calls) {
      let j = i + 1; while (messages[j]?.role === 'tool') j++;
      const after = messages[j], line = after?.role === 'assistant' && !after.tool_calls ? after.content : messages.slice(i + 1, j).map(x => x.content).join(' ');
      out.push({ role: 'assistant', content: m.content ? `${m.content}\n\n${deedLine(line)}` : deedLine(line) });
      i = after?.role === 'assistant' && !after.tool_calls ? j : j - 1;
      continue;
    }
    out.push({ role: m.role as 'system' | 'user' | 'assistant', content: m.content });
  }
  return out;
}
