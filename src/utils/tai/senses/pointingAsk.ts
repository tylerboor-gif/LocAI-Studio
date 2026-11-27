// ── senses/pointingAsk.ts (v6.8.7.4 corrective round 2, R2 and R3) — "What is that?" with nothing to point at ──
//
// Ty's spoken part on 0f664d19: he opened a conversation with "What is that?" (Desk Lab off). LocAI sent it to Apple's
// model as a light turn, with the earlier conversation carried in as its history, and Apple answered about that
// conversation's last topic (a guitar solo). Nothing in the turn said what "that" was.
//
// Ty's decisions (2026-11-16): with the Desk Lab off, an unclear pointing question gets ONE short clarifying question
// and nothing turns on. His reply is understood from the conversation by a model, not from a phrase list: it reads the
// pending question, his reply and the senses available, and says what the question was about: what he is holding, his
// screen, what he is pointing at, TAI's own last reply, or nothing. Existing permissions apply to whatever follows.
// Rules stay for the obvious cases and as the guard; no new trigger phrases.
//
// What is a rule here and what is the model's:
//   · "is this a pointing question?" is LocAI's existing rule (floor/finishRule.ts `shortPointingQuestion`), narrowed to
//     the words that point at something outside the conversation (this, that, these, those; "it" refers back to what was
//     said, so it stays an ordinary turn);
//   · "is it unclear?": with nothing said yet in THIS conversation (a carried thread does not count: R3), yes, by rule.
//     After a reply of TAI's, the model says whether the question is about that reply; only if not, TAI asks;
//   · Ty's reply: an existing obvious answer ("screen", "the camera", "never mind": look.ts `lookClarificationAnswer`) is
//     taken by rule; anything else is read by the model. No answer the model gives can do more than name one of the
//     five outcomes; the look itself runs through the same path, grants and refusals as "look at my screen".
// A look that follows uses the camera the answer was about and no other (lookDirect.ts: a desk look is Desk View or
// Ty's chosen desk camera, or a refusal).
import type { TaiResponder, TaiResponderContext } from '../responder';
import { nativeInvoke } from '../nativeClient';
import { shortPointingQuestion } from '../floor/finishRule';
import { completeRequest } from '../router/conversation';
import { noteTurnDoing, noteTurnPath } from '../floor/turnFloor';
import { timedWait } from '../telemetry/turnTimings';
import { lookClarificationAnswer, lookClarifying, lookFor, lookRequest, orderLookFor } from './look';
import { lookChoicePending } from './lookDirect';
import { deskSense, type DeskSense } from './deskSense';
import { deskTurnIsMine } from './withDesk';

export const POINTING_ASK_LINE = 'What are you asking about?';
export const POINTING_ASK_TTL_MS = 60_000;
export const POINTING_READ_MS = 4000;
export type PointingRefersTo = 'holding' | 'screen' | 'pointing' | 'last-reply' | 'nothing';
export const POINTING_REFERS: readonly PointingRefersTo[] = Object.freeze(['holding', 'screen', 'pointing', 'last-reply', 'nothing']);

/** LocAI's rule: a short question that points at something outside the conversation. Pure. */
export function pointsOutside(text: string): boolean {
  if (!shortPointingQuestion(text)) return false;
  const t = text.toLowerCase().replace(/[^a-z' ]+/g, ' ');
  return /\b(this|that|these|those)\b/.test(t);
}

/** Corrective round 3 (K2), the guard: words that point at something a camera or the screen could show (this, that,
 *  here, there) or name a hand, the screen or a window, the desk or a camera. It is a guard, never a trigger: it turns
 *  nothing on by itself. Pure. */
export function pointsAtOne(text: string): boolean {
  const t = ` ${text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z' ]+/g, ' ')} `;
  return /\b(this|that|these|those|here|there|hand|hands|holding|hold|held|screen|window|monitor|display|desk|table|camera|pointing|point|front of)\b/.test(t);
}
/** A reply that is itself a question (a question mark, or it opens with a question word). Pure. */
export function isQuestion(text: string): boolean {
  const t = text.toLowerCase().replace(/[‘’]/g, "'").trim();
  return /\?\s*$/.test(t) || /^(what|what's|who|who's|where|where's|when|why|how|which|is|are|am|can|could|do|does|did|would|should|will|shall)\b/.test(t);
}
/** K2: a camera or the screen turns on from a reply only when the reply points at one. A plain answer ("the little brass
 *  thing I just picked up") is read by the model; a reply that is a question of its own and points at nothing never turns
 *  a sense on, whatever the model read. */
export const replyMayTurnOnASense = (text: string): boolean => !isQuestion(text) || pointsAtOne(text);
/** K2: a reply that is a complete question of its own, about nothing in front of him, is not an answer to the pending
 *  question: the pending question ends and the reply is answered as itself. Ty's session tai-mwjxxavm-p1504q: his answer
 *  was lost (K1), and "What is the capital of France?" was taken as the answer, read as "holding", and the camera came on. */
export const endsPendingQuestion = (text: string): boolean => completeRequest(text) && !pointsAtOne(text);

export const POINTING_REPLY_SCHEMA = Object.freeze({ name: 'TaiPointingReply', fields: [
  { name: 'refers_to', kind: 'enum', choices: [...POINTING_REFERS], description: 'What Ty\'s earlier question was about, judged from his reply. holding: something in his hands or in front of the camera. screen: something on his Mac\'s screen. pointing: something on his desk, or that he is pointing at. last-reply: something TIA said just before. nothing: he dropped it, changed the subject, or it is still not clear.' },
] } as const);
export const POINTING_REPLY_INSTRUCTIONS = 'Ty asked TIA, LocAI\'s assistant, a question that did not say what it was about, and TIA asked what he meant. Read Ty\'s reply and return only what the question was about. Do not answer the question. If the reply is a new question or about something else, choose "nothing". Choose "nothing" when unsure.';
export const POINTING_ABOUT_SCHEMA = Object.freeze({ name: 'TaiPointingAbout', fields: [
  { name: 'about_last_reply', kind: 'boolean', description: 'True only if Ty\'s question is clearly about something in TIA\'s last reply. False if it could be about something he is looking at, holding or pointing at, or if unsure.' },
] } as const);
export const POINTING_ABOUT_INSTRUCTIONS = 'Ty asked TIA, LocAI\'s assistant, a short question right after TIA\'s last reply. Return only whether the question is about that reply. Do not answer the question.';

export interface PointingReader {
  /** After a reply of TAI's: is the pointing question about that reply? */
  about(question: string, lastReply: string, signal?: AbortSignal): Promise<boolean>;
  /** Ty's reply to "What are you asking about?". */
  refersTo(o: { question: string; reply: string; lastReply: string | null; senses: readonly string[] }, signal?: AbortSignal): Promise<PointingRefersTo>;
}
const clip = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n);
/** Apple's on-device model, as a typed read (the same call the routing decision uses). Nothing leaves this Mac. */
export const applePointingReader: PointingReader = {
  async about(question, lastReply, signal) {
    const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide',
      { prompt: `TIA's last reply: "${clip(lastReply, 500)}"\nThe owner's question: "${clip(question, 120)}"`, instructions: POINTING_ABOUT_INSTRUCTIONS, schema: POINTING_ABOUT_SCHEMA, temperature: 0 }, { signal, deadlineMs: POINTING_READ_MS, trace: false });
    return result.values?.about_last_reply === true;
  },
  async refersTo(o, signal) {
    const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide',
      { prompt: `${o.lastReply ? `TIA's last reply before the question: "${clip(o.lastReply, 400)}"\n` : 'Nothing had been said before the question.\n'}Ty's question: "${clip(o.question, 120)}"\nTIA asked: "${POINTING_ASK_LINE}"\nThe owner's reply: "${clip(o.reply, 300)}"\nWhat TAI can look at now: ${o.senses.length ? o.senses.join(', ') : 'nothing'}.`,
        instructions: POINTING_REPLY_INSTRUCTIONS, schema: POINTING_REPLY_SCHEMA, temperature: 0 }, { signal, deadlineMs: POINTING_READ_MS, trace: false });
    const v = result.values?.refers_to;
    return (POINTING_REFERS as readonly unknown[]).includes(v) ? v as PointingRefersTo : 'nothing';
  },
};

interface Pending { question: string; lastReply: string | null; sessionId: string | null; until: number }
let pending: Pending | null = null;
/** The turn after an ask never gets a second one ("one short clarifying question"). */
let justAsked: { sessionId: string | null; until: number } | null = null;
export const pointingAskPending = (sessionId?: string) => !!pending && pending.sessionId === (sessionId ?? null) && Date.now() < pending.until;
export function resetPointingAskForTests() { pending = null; justAsked = null; }

const LOOK_LABEL: Record<Exclude<PointingRefersTo, 'last-reply' | 'nothing'>, string> = { holding: 'what you are holding (the camera)', screen: 'your screen', pointing: 'what you are pointing at (the desk camera)' };
const lastLiveReply = (context: TaiResponderContext): string | null => {
  const h = context.history ?? [];
  for (let i = h.length - 1; i >= 0; i--) { const t = h[i]!; if (t.role === 'assistant' && !String(t.id).startsWith('carried')) return (t.heardText || t.generatedText || '').trim() || null; }
  return null;
};

export interface PointingAskDeps { reader?: PointingReader; desk?: Pick<DeskSense, 'fact'>; senses?: () => readonly string[]; now?: () => number;
  /** v6.8.8.2 F3: the turn's own routing decision (the shared one the hybrid reuses). Absent: the rule alone, as before. */
  decide?: (text: string, context: TaiResponderContext) => Promise<{ intent?: string; tier?: string } | null> }

/** Wraps a local brain. Outermost but for the desk's own first step: no wait (notices, memory) comes before the ask. */
export function withPointingAsk<T extends TaiResponder>(responder: T, deps: PointingAskDeps = {}): T {
  const reader = deps.reader ?? applePointingReader, desk = deps.desk ?? deskSense, now = deps.now ?? (() => Date.now());
  const senses = deps.senses ?? (() => ['the camera (what he is holding)', 'his screen', 'the desk camera (what he is pointing at)']);
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const id = context.currentTurnId, session = context.sessionId ?? null;
    const say = (line: string, reason: string, intent = 'clarify') => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent, reason }); context.onText?.(line); return line; };
    let mine = false;
    try { mine = deskTurnIsMine(context); } catch { mine = false; }
    // ── Ty's reply to the ask ──
    const p = pending;
    if (p) {
      pending = null;
      if (mine && p.sessionId === session && now() < p.until && !lookFor(text) && !lookChoicePending(context.sessionId)) {
        justAsked = { sessionId: session, until: now() + POINTING_ASK_TTL_MS };
        // The guard and the obvious cases: LocAI's existing rules. A look he asks for in so many words is his request as it stands.
        if (lookRequest(text)) return responder.respond(text, context);
        // K2: a question of its own is not an answer. The pending question ends; this one is answered normally.
        if (endsPendingQuestion(text)) {
          context.onRoute?.({ tier: 'rules', reason: `A new question, not an answer to “${POINTING_ASK_LINE}”: the earlier question was dropped and nothing was looked at.` } as import('../sessionProtocol').TaiTurnRoute);
          return responder.respond(text, context);
        }
        const rule = lookClarificationAnswer(text);
        if (rule === 'cancel') return say('Okay.', 'You dropped the question TIA asked about; nothing was looked at.');
        let refers: PointingRefersTo = rule === 'screen' ? 'screen' : rule === 'camera' ? 'holding' : 'nothing', by = rule ? 'rule' : 'model';
        if (!rule) {
          noteTurnPath(id, 'slow');
          try { refers = await timedWait(id, 'pointing-read', reader.refersTo({ question: p.question, reply: text, lastReply: p.lastReply, senses: senses() }, context.signal)); }
          catch (e) { if (context.signal?.aborted) throw e; refers = 'nothing'; by = 'model-unavailable'; }
          // K2, the guard: a camera or the screen turns on only when the reply points at one.
          if ((refers === 'holding' || refers === 'screen' || refers === 'pointing') && !replyMayTurnOnASense(text)) { refers = 'nothing'; by = 'model-guarded'; }
        }
        if (refers === 'holding' || refers === 'screen' || refers === 'pointing') {
          const label = LOOK_LABEL[refers];
          // The look is ordered for these exact words and runs through the ordinary look path (the same grants, the same
          // refusals, the same camera rules). The model that sees answers the ORIGINAL question.
          orderLookFor(refers, text, p.question);
          noteTurnDoing(id, 'looking');
          context.onRoute?.({ answeredBy: 'qwen', tier: 'rules', intent: 'look', reason: `Your answer to “${POINTING_ASK_LINE}” was read as ${label} (${by === 'rule' ? "LocAI's rule" : "Apple's on-device model"}): one look for your question “${clip(p.question, 60)}”.` });
          return responder.respond(text, context);
        }
        // TAI's last reply, or nothing: the conversation carries on as an ordinary turn (the question and the ask are in it).
        context.onRoute?.({ tier: 'rules', reason: refers === 'last-reply' ? `Your answer to “${POINTING_ASK_LINE}” was read as being about TIA's last reply; nothing was looked at.` : `Your answer to “${POINTING_ASK_LINE}” named nothing to look at (${by}); nothing was looked at.` } as import('../sessionProtocol').TaiTurnRoute);
        return responder.respond(text, context);
      }
    }
    // ── a pointing question with nothing to point at ──
    const asked = justAsked; justAsked = null;
    let live = false;
    try { live = !!desk.fact(); } catch { live = false; }
    if (!mine || live || !pointsOutside(text) || lookFor(text) || lookRequest(text) || lookClarifying() || lookChoicePending(context.sessionId)
      || (asked && asked.sessionId === session && now() < asked.until)) return responder.respond(text, context);
    const lastReply = lastLiveReply(context);
    /* v6.8.8.2 F3 (Ty's tai-mwwidp2i-yyrqc2: "What's on my calendar this week?" got "What are you asking about?"). Cause:
       `shortPointingQuestion` matched "this" in "this week", and with nothing said yet the rule asked by itself. The rule
       only names a candidate now. With nothing said yet, the turn's own routing decision must agree that the question
       points at something outside the conversation: when Apple's typed decision gives it an intent (calendar, here), it
       is answered as that; only "unknown" (or no decision) keeps the clarifying question. No word list. */
    if (!lastReply && deps.decide) {
      noteTurnPath(id, 'slow');
      let d: { intent?: string; tier?: string } | null = null;
      try { d = await timedWait(id, 'pointing-decision', deps.decide(text, context)); }
      catch (e) { if (context.signal?.aborted) throw e; d = null; }
      if (d?.tier === 'apple-model' && d.intent && d.intent !== 'unknown') {
        context.onRoute?.({ tier: 'rules', reason: `A short question with “this” or “that” and nothing said yet, but the routing decision read it as ${d.intent}: answered as that, not asked about.` } as import('../sessionProtocol').TaiTurnRoute);
        return responder.respond(text, context);
      }
    }
    if (lastReply) {
      // Something was said in this conversation: the model says whether the question is about it. Unavailable: as before.
      noteTurnPath(id, 'slow');
      let about = true;
      try { about = await timedWait(id, 'pointing-read', reader.about(text, lastReply, context.signal)); }
      catch (e) { if (context.signal?.aborted) throw e; about = true; }
      if (about) return responder.respond(text, context);
    }
    pending = { question: text.trim(), lastReply, sessionId: session, until: now() + POINTING_ASK_TTL_MS };
    return say(POINTING_ASK_LINE, lastReply
      ? 'A pointing question that is not about what TIA just said, with the Desk Lab off: LocAI asked what you meant. Nothing was turned on.'
      : 'A pointing question with nothing said yet in this conversation and the Desk Lab off: LocAI asked what you meant. Nothing was turned on, and the earlier conversation was not used to answer it.');
  };
  return wrapped;
}
