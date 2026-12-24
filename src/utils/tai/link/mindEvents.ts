// ── link/mindEvents.ts (v6.8.8.13 session 4, Gate A2) — a conversation, said as TIA Link's events ──
//
// The session controller holds a conversation as a list of turns that change as she works (sessionProtocol.ts). Whoever looks from elsewhere
// is told what changed: a turn he finished, her reply as it grows, how it ended. This compares the list now with what was already
// said, so it says each thing once however often the controller tells. Pure but for that memory; it imports types and names only.
import { turnModeName, type TaiAssistantTurnV1, type TaiSessionV1 } from '../sessionProtocol';
import { spentOfReply } from '../remote/remoteRelay';
import type { Publish, Where } from './protocol';

type Said = { text: string; thought: string; label: string; ended: boolean };
/** A reply is whole when its text is, heard or not; a voice reply that was cut short ended as it is. */
const wholeText = (t: TaiAssistantTurnV1) => t.textCompletedAt != null || ['heard', 'text-only'].includes(t.delivery);
const CUT: ReadonlySet<string> = new Set(['interrupted', 'cancelled']);
const REMEMBERED = 200;

export function createTurnSpeaker(publish: Publish, where: Where) {
  const users = new Set<string>(), replies = new Map<string, Said>();
  let visual = '';
  const forget = () => { while (users.size > REMEMBERED) users.delete(users.values().next().value!); while (replies.size > REMEMBERED) replies.delete(replies.keys().next().value!); };
  const grown = (was: string, now: string) => (now.startsWith(was) ? { text: now.slice(was.length) } : { text: now, replace: true });
  return {
    /** Tells what changed since the last look. */
    look(s: Pick<TaiSessionV1, 'turns' | 'sessionId' | 'state' | 'activeResponseId' | 'mode'>): void {
      if (s.state !== visual) { visual = s.state; publish('visual', { state: s.state }); }
      let lastUser: string | null = null;
      for (const t of s.turns) {
        if (t.role === 'user') {
          lastUser = t.id;
          if (t.status !== 'final' || users.has(t.id) || !t.text.trim()) continue;
          users.add(t.id); publish('turn.user', { turnId: t.id, sessionId: s.sessionId ?? null, text: t.text, source: t.source, where, startedAt: t.startedAt, ...(t.from ? { from: t.from } : {}) });
          continue;
        }
        const id = t.responseId;
        let said = replies.get(id);
        if (said?.ended) continue;
        if (!said) { said = { text: '', thought: '', label: '', ended: false }; replies.set(id, said); publish('response.started', { responseId: id, sessionId: s.sessionId ?? null, where, startedAt: t.startedAt, ...(lastUser ? { turnId: lastUser } : {}) }); }
        const thought = t.thoughtText ?? '';
        if (thought !== said.thought) { publish('response.thought', { responseId: id, ...grown(said.thought, thought) }); said.thought = thought; }
        if (t.route) { const n = turnModeName(t, s), label = n.name; if (label && label !== said.label) { said.label = label; const r = t.route as { deepBrain?: string; paidModel?: string; localModel?: string }; publish('response.route', { responseId: id, label, onThisMac: n.onThisMac, ...(r.deepBrain ? { brain: r.deepBrain } : {}), ...(r.paidModel ?? r.localModel ? { model: r.paidModel ?? r.localModel } : {}) }); } }
        if (t.generatedText !== said.text) { publish('response.delta', { responseId: id, ...grown(said.text, t.generatedText) }); said.text = t.generatedText; }
        const over = s.activeResponseId !== id;
        if (CUT.has(t.delivery) && !wholeText(t)) { said.ended = true; publish('response.cancelled', { responseId: id, text: t.generatedText, ...(t.endedBy ? { reason: t.endedBy } : {}) }); }
        else if (wholeText(t) || (over && (CUT.has(t.delivery) || ['idle', 'stopped', 'error'].includes(s.state)))) { said.ended = true; const usd = spentOfReply(t); publish('response.completed', { responseId: id, text: t.generatedText, ...(usd === undefined ? {} : { spentUsd: usd }) }); }
      }
      forget();
    },
  };
}
