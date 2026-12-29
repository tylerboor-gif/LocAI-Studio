// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, claimsDocumentEdit, claimsKeep, asksForReminder, claimsReminder, promisesAction, actionSentence, claimsLook, lookOnTurn, LOOK_NOT_DONE } from './actionState';
import { dispatchLog } from './dispatch';
import { turnMadeSomething } from '../jobs/conversation';
import { NOTHING_DONE_WORDS, doneOnRoute } from '../../../../scripts/tai-native/turn-done.mjs';

/** v6.8.8.8 s1 (B3): its words are the shared ones the replay's judge reads (scripts/tai-native/turn-done.mjs). */
export const NOTHING_DONE = `Correction: ${NOTHING_DONE_WORDS}. I can only add, send or delete things through an action you approve, and none ran.`;
/** v6.8.8.1 B5: whether something started on this turn: a capability dispatched (not refused or declined), or what v6.8.7.4
 *  D4's later-promise rule counts (an action, or a job made for this turn; jobs/conversation.ts turnMadeSomething). */
export const startedOnTurn = (turnId: string | undefined) => !!turnId && (dispatchLog().some(e => e.turnId === turnId && e.status !== 'refused' && e.status !== 'declined') || turnMadeSomething(turnId, Number.POSITIVE_INFINITY));
/* v6.8.8.8 s1 (D2). Cause (the private cloud's replay of 12-09, c1: "Remember that my sister's name is Marigold." was kept,
   then "Correction: nothing was actually done on this turn"): startedOnTurn counted a dispatched capability or a job, not a
   kept memory or a deep-brain tool LocAI ran, and her sentence was judged as it streamed, before her remember call had
   run at all (the deep seat runs it after her words). Now something LocAI did on the turn by any of its paths counts,
   read from the turn's own record (its route patches, scripts/tai-native/turn-done.mjs doneOnRoute), and a claim with no
   dispatched action waits, with what follows it, until the turn's work has ended: the correction is said only when
   nothing was done. */
type RoutePatch = Parameters<NonNullable<TaiResponderContext['onRoute']>>[0];
/* v6.8.8.8 s3 (A2). Cause (the private cloud's replay of 12-10, l1: "Got it, boss—Oswin is your brother. Correction:
   Remember something: it ran, but LocAI hasn't confirmed the result (not checked automatically)", and the fact was kept):
   his "remember …" also ran the learner's `memory.remember` (memory/learner.ts), an action with no automatic check, so its
   state is "unknown"; with a dispatched action on the turn the guard stated it, without reading the turn's record, which
   held the keeper's own outcome (kept). A keep's result is the keeper's, and it is known: an action whose result the
   turn's record carries is read from the record (turn-done.mjs doneOnRoute), and nothing is said when it was done. */
/* v6.8.8.8 s6 (T1). Cause (Ty's conversation of 12-11 on the private cloud: the same named play asked twice; the second time
   no tool was called and she said the first turn's "Playing … in Music." word for word, and nothing ran): CLAIM above reads
   set forms of words ("I've added …"), and LocAI's own deed lines are not in that form, so a deep brain repeating one was
   never seen. LocAI knows its own lines from the turns' records (route.macCommand.steps[].line), never from her words: a
   sentence of hers that is one of those lines, on a turn where nothing ran, is not said as done. The request is fixed at
   its cause too (hostText.ts deedCalls, turn/tools.ts TURN_TOOLS_RULE); this holds whatever a model does. */
/** T1: what LocAI said for the Mac commands it ran earlier in this conversation, sentence by sentence, from the turns'
 *  records (normalized: case, spaces and quote marks aside). Pure. */
export function deedSentencesOf(history: TaiResponderContext['history']): Set<string> {
  const out = new Set<string>();
  for (const t of history ?? []) {
    if (t.role !== 'assistant') continue;
    const steps = ((t.route ?? {}) as { macCommand?: { steps?: Array<{ line?: unknown }> } }).macCommand?.steps ?? [];
    for (const s of steps) if (typeof s?.line === 'string') for (const x of s.line.split(/(?<=[.!?])\s+/)) { const n = sameLine(x); if (n.length >= 6) out.add(n); }
  }
  return out;
}
/** A line as T1 compares it (case, spaces and quote marks aside). Pure. */
export const sameLine = (s: string) => s.toLowerCase().replace(/[“”"‘’']/g, '').replace(/\s+/g, ' ').trim();
/** v6.8.8.9 s2 (C1): said instead of a keep claim on a turn where nothing was kept (LocAI's own words, never hers). */
export const KEEP_NOT_DONE = 'Correction: nothing was kept in your Memory on this turn. Ask me to remember it and I will.';
/** v6.9 s5 (B5): said once instead of her claim of a reminder or a timer on a turn that made none (LocAI's own words, never hers). */
export const REMINDER_NOT_SET = 'Correction: no reminder or timer was set on this turn. Give me one time and I will set it.';
/** What makes something ring for him later, as the dispatcher names it: a reminder, a timer, and an event (her ten-minute mark). */
const RINGS: ReadonlySet<string> = new Set(['sense.reminders.create', 'timer.set', 'sense.calendar.create']);
/** Whether a turn's route records a Mac command that made one of them. Pure. */
export const ringsOn = (r: unknown): boolean => ((r as { macCommand?: { steps?: Array<{ cmd?: { kind?: unknown }; outcome?: unknown }> } } | null)?.macCommand?.steps ?? []).some(s => s?.outcome === 'done' && ['set_timer', 'add_reminder', 'add_event'].includes(String(s.cmd?.kind)));
/** What this turn's words about a reminder are judged by: did he ask for one now, and did an earlier turn of this conversation make one? Pure. */
function reminderTalk(text: string, history: TaiResponderContext['history']): { asked: boolean; earlier: boolean } {
  const said = (history ?? []).filter(t => t.role === 'assistant'), last = said.at(-1) as { heardText?: string; generatedText?: string } | undefined;
  return { asked: asksForReminder(text, last?.heardText || last?.generatedText || ''), earlier: said.some(t => ringsOn(t.route)) };
}
/** The route says that what follows is LocAI's own line (its own commands, its own read of Mail or his reminders), never a brain's. Pure. */
const saysItself = (r: unknown): boolean | null => { const x = r as { host?: { whole?: unknown }; read?: unknown; answeredBy?: unknown }; return x.host?.whole === true ? true : x.answeredBy === undefined ? null : x.answeredBy === 'none' && x.read === 'host-first'; };
/** v6.8.8.10 s3 (0.2): said instead of her claim to have changed the file in play when the turn records no change made
 *  (LocAI's own words, never hers). */
export const DOCUMENT_NOT_CHANGED = 'Correction: nothing was changed in the file on this turn. Ask me again and I will make the change.';
/** Whether a route patch records the document tool changing a file (an edit, a new file or an export that succeeded). Pure. */
export const documentChangedOn = (r: unknown): boolean => { const d = (r as { document?: { op?: unknown; ok?: unknown } } | null)?.document; return !!d && d.ok === true && d.op !== 'read'; };
/** T1: said instead of an earlier deed line repeated on a turn where nothing ran (LocAI's own words, never hers). */
export const DEED_NOT_REPEATED = 'Correction: nothing ran on this turn, so that was not done again just now.';
/** The actions whose result the turn's own record carries, and the record's word for it done. */
const RESULT_ON_RECORD: Readonly<Record<string, string>> = Object.freeze({ 'memory.remember': 'kept' });
const UNSETTLED: ReadonlySet<string> = new Set(['authorized', 'executing', 'unknown', 'verified']);
/** A reply's sentences, each with the space after it, cut where a streamed one is. Joined they are the reply. Pure. */
const sentencesOf = (text: string): string[] => { const out: string[] = []; for (let rest = text; rest;) { const b = /[.!?](?:\s|$)|\n/.exec(rest), end = b ? b.index + b[0].length : rest.length; out.push(rest.slice(0, end)); rest = rest.slice(end); } return out; };
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    // D2: what the turn's own record says LocAI did, read from every route patch the layers below write (A2: each kind).
    const done = new Set<string>();
    let finished = false;
    // s3 (0.2): a document in play on this turn (documents/withDocuments.ts says so on the route, below this layer), and
    // whether the document tool changed the file on it (its own record).
    let docInPlay = !!context.document, docChanged = false, rings = false, saidNotSet = false, own = false;   // v6.9 s5 (B5): `rings`; `own`, LocAI says this one itself
    const onRoute = (r: RoutePatch) => { const k = doneOnRoute(r); if (k) done.add(k); if ((r as { documentInPlay?: unknown }).documentInPlay === true) docInPlay = true; if (documentChangedOn(r)) docChanged = true; if (ringsOn(r)) rings = true; { const o = saysItself(r); if (o !== null) own = o; } context.onRoute?.(r); };
    const didSomething = () => done.size > 0 || startedOnTurn(context.currentTurnId);
    const promises: string[] = [];
    const deeds = deedSentencesOf(context.history), about = reminderTalk(text, context.history);
    const guard = (sentence: string): string | null => {
      // T1: one of LocAI's own deed lines from an earlier turn, said again on a turn where nothing ran, is not said as done.
      if (deeds.size && deeds.has(sameLine(sentence))) {
        if (didSomething()) return sentence;
        if (!finished) return null;
        context.onRoute?.({ repeatedDeed: sentence.trim().slice(0, 300), reason: 'An earlier deed line of LocAI\'s was said again on a turn where nothing ran; replaced (T1).' } as RoutePatch);
        return DEED_NOT_REPEATED + (/\s$/.test(sentence) ? ' ' : '');
      }
      // v6.8.8.2 R4: a camera switch or a look's result she narrates with no look on this turn's record is replaced by the
      // record's fact, as an action claim is. The host's own look lines come with a look noted, so they stand.
      const look = claimsLook(sentence);
      if (look && !lookOnTurn(context.currentTurnId)) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', lookClaim: 'replaced', reason: `Look claim replaced: no look ran on this turn (${look}).` } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
        return LOOK_NOT_DONE + (/\s$/.test(sentence) ? ' ' : '');
      }
      /* v6.8.8.10 s3 (0.2): with a document in play, her claim to have changed it stands only when the turn's record shows
         the document tool changing it (or, for a sentence naming no part of a file, something else done on the turn); until
         the turn's work has ended that cannot be known, so the sentence waits. With none, LocAI says nothing was changed,
         and the turn is marked not done (actRan false) so the noticer and the carried summary leave the exchange out. */
      const docClaim = docInPlay ? claimsDocumentEdit(sentence) : null;
      if (docClaim) {
        if (docChanged || (!docClaim.noun && didSomething())) return sentence;
        if (!finished) return null;
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', actRan: false, documentClaim: 'replaced', reason: `She said she ${docClaim.verb} the file in play and the turn records no change made: LocAI said nothing was changed (0.2).` } as RoutePatch);
        return DOCUMENT_NOT_CHANGED + (/\s$/.test(sentence) ? ' ' : '');
      }
      /* v6.8.8.9 s2 (C1): a keep claim stands only when the turn's record shows a keep (the keeper's outcome, or the
         learner's memory.remember dispatched on the turn and not refused or failed); until the turn's work has ended that
         cannot be known, so the sentence waits; with none, LocAI says nothing was kept, for every seat. */
      if (claimsKeep(sentence)) {
        const keeps = actionStatesFor(context.currentTurnId ?? '').filter(a => a.capabilityId === 'memory.remember');
        if (done.has('kept') || keeps.some(a => a.state === 'verified')) return sentence;
        if (!finished) return null;
        // A keep that ran and whose result is not known is said as it is (v6.8.8.8 s3 A2's correction); none at all: not kept.
        const fact = keeps.length ? `Correction: ${keeps.map(actionSentence).join(' ')}` : KEEP_NOT_DONE;
        context.onRoute?.({ keepClaim: 'replaced', reason: 'She said she kept something and the turn records no keep done: LocAI said what it knows (C1).' } as unknown as RoutePatch);
        return fact + (/\s$/.test(sentence) ? ' ' : '');
      }
      /* v6.9 s5 (B5): a reminder or a timer she speaks of as made stands only when this turn made one (or put its card to him); until
         the turn's work has ended that cannot be known, so the sentence waits. With none, LocAI says so, once a reply. LocAI's own lines
         are not judged, nor is what she says of one that an earlier turn made, when he asks for no new one. */
      if (!own && (about.asked || !about.earlier) && claimsReminder(sentence, about.asked)) {
        const made = actionStatesFor(context.currentTurnId ?? '').filter(a => RINGS.has(a.capabilityId));
        if (!rings && !made.some(a => a.state !== 'refused' && a.state !== 'failed')) {
          if (!finished) return null;
          context.onRoute?.({ reminderClaim: 'replaced', actRan: false, reason: 'She spoke of a reminder or a timer as set and the turn made none: LocAI said so (B5).' } as unknown as RoutePatch);
          if (saidNotSet) return '';
          saidNotSet = true;
          return (made.length ? `Correction: ${made.map(actionSentence).join(' ')}` : REMINDER_NOT_SET) + (/\s$/.test(sentence) ? ' ' : '');
        }
        if (rings) return sentence;
      }
      const verb = claimsAction(sentence);
      if (!verb) {
        // v6.8.8.1 B5 (redone, Ty 11-24): her words are never rewritten for a promise. A promise with nothing started on
        // the turn is only recorded on the turn's route; the reply goes out unchanged. answeredBy is not touched.
        // D2: read when the turn's work has ended, so something done after her words counts.
        const promise = promisesAction(sentence);
        if (promise) promises.push(promise);
        return sentence;
      }
      const actions = actionStatesFor(context.currentTurnId ?? '');
      // A2: every action on the turn is one whose result its record carries (a keep): the record says, so her claim stands
      // when it shows that done; until the turn's work has ended that cannot be known, so the sentence waits (null).
      if (actions.length && actions.every(a => RESULT_ON_RECORD[a.capabilityId] && UNSETTLED.has(a.state))) {
        if (actions.every(a => done.has(RESULT_ON_RECORD[a.capabilityId]!))) return sentence;
        if (!finished) return null;
      }
      // D2: no dispatched action to state: her claim stands when the turn's record shows something done; until its work
      // has ended that cannot be known, so the sentence waits (null).
      if (!actions.length && didSomething()) return sentence;
      if (!actions.length && !finished) return null;
      // Even a verified unrelated action cannot lend authority to the model's invented arguments. The canonical facts
      // describe the actual action and its actual state (including failure/unknown); the model's claim is never repeated.
      context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Action claim replaced with dispatcher evidence (${verb}).` });
      const fact = actions.length ? `Correction: ${actions.map(actionSentence).join(' ')}` : NOTHING_DONE;
      return fact + (/\s$/.test(sentence) ? ' ' : '');
    };
    let pending = '', output = '', streamed = false;
    // D2: sentences held behind a claim that waits for the turn's record (said in order once it is known).
    const held: string[] = [];
    const emit = (sentence: string) => {
      if (held.length) { held.push(sentence); return; }
      const safe = guard(sentence);
      if (safe === null) { held.push(sentence); return; }
      output += safe; context.onText?.(safe);
    };
    const flush = (final: boolean) => {
      for (;;) {
        const boundary = /[.!?](?:\s|$)|\n/.exec(pending);
        if (!boundary && !final) return;
        const end = boundary ? boundary.index + boundary[0].length : pending.length;
        if (!end) return;
        const sentence = pending.slice(0, end); pending = pending.slice(end);
        emit(sentence);
        if (!pending) return;
      }
    };
    // The turn's work has ended: a promise with nothing done on the turn is recorded on its route (her words unchanged).
    const settle = () => {
      for (const p of promises.splice(0)) if (!didSomething()) context.onRoute?.({ promiseNotStarted: `Promised '${p}'; nothing started on this turn.` } as RoutePatch);
    };
    const reply = await responder.respond(text, { ...context, onRoute, onText: context.onText ? delta => { streamed = true; pending += delta; flush(false); } : undefined });
    if (streamed) {
      finished = true;
      flush(true);
      for (const sentence of held.splice(0)) { const safe = guard(sentence) ?? sentence; output += safe; context.onText?.(safe); }
      settle();
      return output;
    }
    finished = true;
    /* v6.9 s5 (B5): a reply that came whole is judged sentence by sentence, as a streamed one is. Cause: it was judged as one sentence,
       so a question at its end hid a claim before it, and one claim took the true sentences beside it away. */
    const safe = sentencesOf(reply || '').map(s => guard(s) ?? s).join('');
    settle();
    if (safe !== reply) context.onText?.(safe);
    return safe;
  };
  return wrapped;
}
