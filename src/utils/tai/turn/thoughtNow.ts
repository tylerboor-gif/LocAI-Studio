// ── turn/thoughtNow.ts (v6.8.8.11 session 5, Gate A; Ty 12-22) — her thinking for the reply she is on, for the stage ──
// The Thought neuron, its pill and its inspector (TaiDelivery) and her status word read this one view of the session. It exists
// only when the model or provider really sent thinking for the newest reply (sessionProtocol `response.thought`): Apple on this
// Mac, the private cloud and Grok send none, so nothing is shown for them, and nothing is ever made up. It ends when a new reply
// starts (until that one thinks), and when the conversation ends. Pure; it stores nothing.
import type { TaiAssistantTurnV1, TaiSessionV1 } from '../sessionProtocol';
import { brainOfTurn } from '../conversationBrains';
import { localLabelOf } from '../localModels';

export interface ThoughtNow { /** thinking is arriving now */ active: boolean; /** who thought it, by name */ model?: string; text: string; turnId: string }

/** The model's full name for its thinking ("Qwen 3.5 4B", "Claude Sonnet 5.5"); undefined while the turn does not say. Pure. */
export function thinkerOf(t: TaiAssistantTurnV1): string | undefined {
  const route = t.route as { deepBrain?: unknown; localModel?: string } | undefined;
  return (route?.localModel && (route.deepBrain === undefined || route.deepBrain === 'qwen') ? localLabelOf(route.localModel) : null) ?? brainOfTurn(t) ?? undefined;
}
/** The newest reply's thinking, or null. Active while the reply is being made and no word of it has come since the last piece of
 *  thinking (a model that thinks between two parts of its answer is thinking again). Pure. */
export function thoughtNow(s: Pick<TaiSessionV1, 'state' | 'turns' | 'activeResponseId'>): ThoughtNow | null {
  if (s.state === 'idle' || s.state === 'stopped' || s.state === 'error') return null;
  const t = [...s.turns].reverse().find((x): x is TaiAssistantTurnV1 => x.role === 'assistant');
  const text = t?.thoughtText?.trim();
  if (!t || !text) return null;
  const making = s.activeResponseId === t.responseId && t.textCompletedAt == null && t.delivery !== 'cancelled' && t.delivery !== 'interrupted';
  const model = thinkerOf(t);
  return { active: making && t.generatedText.length === (t.thoughtAtChars ?? 0), ...(model ? { model } : {}), text, turnId: t.responseId };
}
