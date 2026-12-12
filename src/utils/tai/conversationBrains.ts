// ── conversationBrains.ts (v6.8.8.3 Gate C) — who answered in a conversation, and what it is called ──
// TIA › Activity › Conversations labelled every hybrid conversation by its session mode ("Qwen + Apple Intelligence"),
// whoever answered. The label now follows the turns' own records: each reply's route says which brain answered
// (`answeredBy`, and `deepBrain` for the deep seat, brains/deepBrainNames.ts). Read from fields, never from her words.
import { deepLabelOf } from './brains/deepBrainNames';

type TurnLike = { role?: string; source?: string; route?: { answeredBy?: string; deepBrain?: unknown; paidModel?: unknown; cloud?: { state?: string } | null; macCommand?: { by?: unknown } | null } | null };
/* v6.8.8.8 s7B (F7): a turn LocAI ran a Mac command on says who read it and who did it. TIA › Activity said "Rules only"
   for a turn a deep brain read and LocAI ran (answeredBy "none", with a deepBrain): her deep brain read his sentence and
   called the tool; LocAI ran it and said what happened. One label, read by the Turns tab, Conversations and the session's
   evidence, for the private cloud, Cloud Pro, the paid brain and the on-device read. */
/** F7: who read a turn and who did it, when LocAI did it ("Private cloud read it; LocAI did it"; the on-device read: "Apple
 *  on device read it; LocAI did it"); null for any other turn. Pure. */
export function whoReadLabel(t: { answeredBy?: string | null; route?: TurnLike['route'] }): string | null {
  if ((t.answeredBy ?? t.route?.answeredBy) !== 'none') return null;
  const by = t.route?.macCommand?.by, deep = deepLabelOf(t.route);
  if (by === 'command-read') return 'Apple on device read it; LocAI did it';
  if (deep) return `${deep} read it; LocAI did it`;
  if (by === 'deep-brain') return 'The deep brain read it; LocAI did it';
  return null;
}
const BY_SOURCE: Readonly<Record<string, string>> = { 'gemini-live': 'Gemini Live', 'xai-realtime': 'Grok Realtime', macgpt: 'MacGPT', 'apple-intelligence': 'Apple on device', 'qwen-local': 'Qwen' };

/** The brain that answered one reply, as a short label; null when the turn does not say (a user turn, a rehearsal line). */
export function brainOfTurn(t: TurnLike): string | null {
  if (t.role !== 'assistant') return null;
  const by = t.route?.answeredBy;
  if (by === 'cloud') return t.route?.cloud?.state === 'answered' ? 'A cloud model' : null;
  if (by === 'apple') return 'Apple on device';
  if (by === 'none') return whoReadLabel(t);
  // v6.8.8.4 B3: the seat's own record, else the turn's source when it can only be Qwen (a Qwen-only session); else none.
  if (by === 'qwen' || by === 'apple-then-qwen') return deepLabelOf(t.route) ?? (t.source === 'qwen-local' ? 'Qwen' : null);
  return t.source ? BY_SOURCE[t.source] ?? null : null;
}
/** The brains that answered in a conversation, most replies first. Empty when no reply says. */
export function conversationBrains(turns: ReadonlyArray<TurnLike>): string[] {
  const n = new Map<string, number>();
  for (const t of turns) { const b = brainOfTurn(t); if (b) n.set(b, (n.get(b) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([b]) => b);
}
/** An episode summary's first sentence, as a title for a conversation saved before titles were made. */
export function titleFromSummary(summary: string, max = 72): string {
  const s = summary.replace(/\s+/g, ' ').trim(), end = s.search(/[.!?](\s|$)/);
  const first = end > 0 ? s.slice(0, end) : s;
  return first.length <= max ? first : `${first.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}
