// ── conversationBrains.ts (v6.8.8.3 Gate C) — who answered in a conversation, and what it is called ──
// TIA › Activity › Conversations labelled every hybrid conversation by its session mode ("Qwen + Apple Intelligence"),
// whoever answered. The label now follows the turns' own records: each reply's route says which brain answered
// (`answeredBy`, and `deepBrain` for the deep seat, brains/deepBrainNames.ts). Read from fields, never from her words.
import { deepLabelOf, whoReadLabel } from './brains/deepBrainNames';
import { localNameOfKey, seatedName } from './localModels';   // v6.8.8.9 s5 (0.3)

type TurnLike = { role?: string; source?: string; route?: { answeredBy?: string; deepBrain?: unknown; paidModel?: unknown; cloud?: { state?: string } | null; macCommand?: { by?: unknown } | null } | null };
/* v6.8.8.8 s7B (F7): who read a turn LocAI did. The label lives in brains/deepBrainNames.ts (v6.8.8.8 s9 Y1: the session
   protocol reads it, and that chain may import only the pure names module); it is re-exported here for the Turns tab. */
export { whoReadLabel };
const BY_SOURCE: Readonly<Record<string, string>> = { 'gemini-live': 'Gemini Live', 'xai-realtime': 'Grok Realtime', 'openai-live': 'GPT Live', macgpt: 'MacGPT', 'apple-intelligence': 'Apple on device', get 'qwen-local'() { return seatedName(); } };

/** The brain that answered one reply, as a short label; null when the turn does not say (a user turn, a rehearsal line). */
export function brainOfTurn(t: TurnLike): string | null {
  if (t.role !== 'assistant') return null;
  const by = t.route?.answeredBy;
  if (by === 'cloud') return t.route?.cloud?.state === 'answered' ? 'A cloud model' : null;
  if (by === 'apple') return 'Apple on device';
  if (by === 'none') return whoReadLabel(t);
  // v6.8.8.4 B3: the seat's own record, else the turn's source when it can only be Qwen (a Qwen-only session); else none.
  if (by === 'qwen' || by === 'apple-then-qwen') return deepLabelOf(t.route) ?? (t.source === 'qwen-local' ? localNameOfKey((t.route as { localModel?: string } | undefined)?.localModel ?? null) : null);   // s5 (0.3)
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
