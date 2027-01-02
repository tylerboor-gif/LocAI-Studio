// ── link/mindEvents.ts (v6.8.8.13 session 4, Gate A2) — a conversation, said as TIA Link's events ──
//
// The session controller holds a conversation as a list of turns that change as she works (sessionProtocol.ts). Whoever looks from elsewhere
// is told what changed: a turn he finished, her reply as it grows, how it ended. This compares the list now with what was already
// said, so it says each thing once however often the controller tells. Pure but for that memory; it imports types and names only.
//
// A line that broke may have taken the last of it along, and nobody knows how much. So when it is back, the last few turns are said again,
// whole (`again`), and Home passes on only what it did not have (tia-link.mjs).
import { turnModeName, type TaiAssistantTurnV1, type TaiSessionV1 } from '../sessionProtocol';
import { spentOfReply } from '../remote/remoteRelay';
import { SpeechSegments } from '../speechSegments';
import { speechText } from '../speakable';
import type { Publish, Where } from './protocol';

/** `text` null: how much of it arrived is not known. */
type Said = { started: boolean; text: string | null; thought: string; label: string; ended: boolean; /** v6.8.8.14 s1: a phone asked, so her reply is said there, sentence by sentence */ aloud?: { cut: SpeechSegments; from: string; next: number } };
/** v6.8.8.14 s1: how her reply is cut for a voice: a Pocket sentence is at most 400 characters, and the first piece may end at a comma
 *  (appleSpeechAdapter.ts cuts the same way for the Mac). */
const ALOUD_MAX = 400, FIRST_BREAK_MIN = 24;
export interface TurnSpeakerOptions { /** The phone's message a turn is, when it is one (origin/turnOrigin.ts). */ askedOf?: (turnId: string) => string | undefined; /** Her voice now. */ voice?: () => string | null;
  /** v6.9 s7 (B2): what she is doing for this turn of his (floor/turnFloor.ts), and a line of hers to say if it takes long. */ working?: (turnId: string) => { doing: string; label: string; cue?: () => string } }
/** A reply is whole when its text is, heard or not; a voice reply that was cut short ended as it is. */
const wholeText = (t: TaiAssistantTurnV1) => t.textCompletedAt != null || ['heard', 'text-only'].includes(t.delivery);
const CUT: ReadonlySet<string> = new Set(['interrupted', 'cancelled']);
const REMEMBERED = 200;
/** How many of the last turns are said again after a broken line. */
export const SAID_AGAIN = 6;

export function createTurnSpeaker(publish: Publish, where: Where, o: TurnSpeakerOptions = {}) {
  /** His turns as they were said; one that has grown since (he went on speaking), or has another message of his phone's behind it, is said again. */
  const users = new Map<string, { text: string; asked?: string }>(), replies = new Map<string, Said>();
  let visual = '', busy = '';
  const forget = () => { while (users.size > REMEMBERED) users.delete(users.keys().next().value!); while (replies.size > REMEMBERED) replies.delete(replies.keys().next().value!); };
  const grown = (was: string | null, now: string) => (was !== null && now.startsWith(was) ? { text: now.slice(was.length) } : { text: now, replace: true });
  function aloud(id: string, said: Said, text: string, whole: boolean): void {
    const a = said.aloud; if (!a) return;
    // Text that was replaced, not grown, was said in part already: what is new of it cannot be told, so nothing more is said aloud.
    if (!text.startsWith(a.from)) { said.aloud = undefined; return; }
    const parts = [...a.cut.push(text.slice(a.from.length)), ...(whole ? a.cut.finish() : [])]; a.from = text;
    const v = parts.length ? o.voice?.() ?? null : null;
    for (const p of parts) { const words = speechText(p); if (words.trim()) publish('response.sentence', { responseId: id, index: a.next++, text: words, ...(v ? { voice: v } : {}) }); }
  }
  /* v6.9 session 7 (B2). Cause (Ty's iPhone, 1 January): her browser opened, a tool ran, the deep brain read for ten seconds, and the phone showed a planet at rest. Her reply is begun and has no
     word in it: until it has, what she is doing is said as it changes, and the moment her words begin, or the reply is over, that is said too. */
  function working(s: Pick<TaiSessionV1, 'turns' | 'activeResponseId' | 'state'>): void {
    const i = s.activeResponseId ? s.turns.findIndex(t => t.role === 'assistant' && t.responseId === s.activeResponseId) : -1, t = i < 0 ? undefined : s.turns[i] as TaiAssistantTurnV1, his = t && s.turns.slice(0, i).filter(x => x.role === 'user').at(-1);
    const on = !!t && !!his && !t.generatedText.trim() && !CUT.has(t.delivery) && !wholeText(t) && !['idle', 'stopped', 'error'].includes(s.state), w = on ? o.working?.(his.id) : undefined, asked = his ? o.askedOf?.(his.id) : undefined;
    const now = w ? `${t!.responseId}|${asked ?? ''}|${w.doing}|${w.label}` : '';
    if (now === busy) return;
    busy = now;
    if (!w) { publish('mind.working', { label: null, ...(asked ? { asked } : {}) }); return; }
    const voice = asked ? o.voice?.() ?? null : null, cue = voice ? w.cue?.() : undefined;
    publish('mind.working', { label: w.label.slice(0, 120), doing: w.doing, turnId: his!.id, responseId: t!.responseId, ...(asked ? { asked } : {}), ...(voice && cue ? { voice, cue } : {}) });
  }
  return {
    /** The last turns count as not said: the next look says them whole. */
    again(s: Pick<TaiSessionV1, 'turns'>): void {
      visual = ''; busy = '?';   // that nothing is under way is said again too
      for (const t of s.turns.slice(-SAID_AGAIN)) {
        if (t.role === 'user') { users.delete(t.id); continue; }
        const was = replies.get(t.responseId); if (was) replies.set(t.responseId, { started: false, text: null, thought: was.thought, label: '', ended: false, ...(was.aloud ? { aloud: was.aloud } : {}) });
      }
    },
    /** Tells what changed since the last look. */
    look(s: Pick<TaiSessionV1, 'turns' | 'sessionId' | 'state' | 'activeResponseId' | 'mode'>): void {
      if (s.state !== visual) { visual = s.state; publish('visual', { state: s.state }); }
      let lastUser: string | null = null;
      for (const t of s.turns) {
        if (t.role === 'user') {
          lastUser = t.id;
          const asked = o.askedOf?.(t.id), was = users.get(t.id);
          if (t.status !== 'final' || !t.text.trim() || (was && was.text === t.text && (!asked || asked === was.asked))) continue;
          users.set(t.id, { text: t.text, ...(asked ? { asked } : {}) }); publish('turn.user', { turnId: t.id, sessionId: s.sessionId ?? null, text: t.text, source: t.source, where, startedAt: t.startedAt, ...(t.from ? { from: t.from } : {}), ...(asked ? { asked } : {}) });
          continue;
        }
        const id = t.responseId;
        let said = replies.get(id);
        if (said?.ended) continue;
        if (!said) replies.set(id, said = { started: false, text: '', thought: '', label: '', ended: false, ...(lastUser && o.askedOf?.(lastUser) ? { aloud: { cut: new SpeechSegments(ALOUD_MAX, { firstBreakMinChars: FIRST_BREAK_MIN }), from: '', next: 0 } } : {}) });
        if (!said.started) { said.started = true; publish('response.started', { responseId: id, sessionId: s.sessionId ?? null, where, startedAt: t.startedAt, ...(lastUser ? { turnId: lastUser } : {}) }); }
        const thought = t.thoughtText ?? '';
        if (thought !== said.thought) { publish('response.thought', { responseId: id, ...grown(said.thought, thought) }); said.thought = thought; }
        if (t.route) { const n = turnModeName(t, s), label = n.name; if (label && label !== said.label) { said.label = label; const r = t.route as { deepBrain?: string; paidModel?: string; localModel?: string }; publish('response.route', { responseId: id, label, onThisMac: n.onThisMac, ...(r.deepBrain ? { brain: r.deepBrain } : {}), ...(r.paidModel ?? r.localModel ? { model: r.paidModel ?? r.localModel } : {}) }); } }
        if (t.generatedText !== said.text) { publish('response.delta', { responseId: id, ...grown(said.text, t.generatedText) }); said.text = t.generatedText; aloud(id, said, t.generatedText, false); }
        const over = s.activeResponseId !== id;
        if (CUT.has(t.delivery) && !wholeText(t)) { said.ended = true; publish('response.cancelled', { responseId: id, text: t.generatedText, ...(t.endedBy ? { reason: t.endedBy } : {}) }); }
        else if (wholeText(t) || (over && (CUT.has(t.delivery) || ['idle', 'stopped', 'error'].includes(s.state)))) { said.ended = true; aloud(id, said, t.generatedText, true); const usd = spentOfReply(t, s.mode); publish('response.completed', { responseId: id, text: t.generatedText, ...(usd === undefined ? {} : { spentUsd: usd }) }); }
      }
      forget();
      working(s);
    },
  };
}
