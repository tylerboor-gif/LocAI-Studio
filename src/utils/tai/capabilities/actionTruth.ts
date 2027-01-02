// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, claimsDocumentEdit, claimsKeep, asksToKeep, agreesToKeep, asksForReminder, claimsReminder, claimsErrandOrBooking, promisesErrandOrBooking, asksForBooking, asksHowThingsAre, talksOfBooking, promisesAction, actionSentence, claimsLook, lookOnTurn, LOOK_NOT_DONE } from './actionState';
import { dispatchLog } from './dispatch';
import { jobOfTurn, turnMadeSomething } from '../jobs/conversation';
import { learnFromOwnerText, savedOnTurn, savingOnTurn, type Saved } from '../memory/learner';   // v6.9 s6 (C1.3)
import { bookingMadeKnown, madeSite } from '../standing/needs';
import { siteNamed } from '../errands/sites';
import { daysSaid, dayOf } from '../errands/days';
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
/** v6.9 s6 (C1.3): said instead of it when the store has not answered: neither is known (LocAI's own words). */
export const KEEP_NOT_KNOWN = 'Correction: I do not know yet whether that was kept. Your Memory shows it in a moment if it was.';
/** v6.9 s6 (C1): said instead of her claim of something done, on a turn that kept a memory and did nothing else. */
export const ONLY_KEPT = 'Correction: I kept that in your Memory, and nothing else was done on this turn.';
/** v6.9 s6 (C1): said once instead of her claim that an errand or a booking is begun or made, on a turn that has none (LocAI's own words, never hers). */
export const ERRAND_NOT_STARTED = 'Correction: no errand or booking was started on this turn. Ask me again and I will open it.';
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
/* v6.9 session 6 (C1): what backs a claim is of its own kind. Cause (Ty's l1 and the conversations of 12-30 and 12-31): anything done on the turn stood for anything said, so a kept memory, or a look at
   the web, made "I've booked it" true. A keep backs what is said of keeping, an errand what is said of errands, and only something that was done to the world backs what is said
   to have been done to it. */
const OUTWARD: ReadonlySet<string> = new Set(['booked', 'sent', 'emailed', 'texted', 'messaged', 'scheduled', 'deleted', 'removed', 'canceled', 'cancelled']);
const ONLY_READ = /^(?:hold|tool:(?:look_up|read_calendar|calculate|recall_past|look_camera|look_screen|read_window|private_cloud_reads_window|desktop_context|locai_code|time_left|model_advice|wait))$/;
/** Something of his was looked at on this turn (his calendar, his mail, a page), so a trip that "is booked" is what was read there. */
const LOOKED_AT = /^tool:(?:look_up|read_calendar|recall_past|look_camera|look_screen|read_window|private_cloud_reads_window|desktop_context)$/;
const READS_ID = /(?:\.|^)(?:read|search|recall|look|classify)(?:\.|$)/;
/** Is this what one says of a memory ("I've saved that", "I've added it to your notes")? */
const ofKeeping = (verb: string, sentence: string) => ['saved', 'added', 'put', 'created'].includes(verb) && !/\b(?:calendars?|reminders?|events?|timers?|alarms?|e-?mails?|messages?|texts?|bookings?|reservations?|errands?|appointments?|files?|documents?|playlists?)\b/i.test(sentence);
/** His words as an answer to what waited: a yes, or no words at all ("."). */
const ANSWERS = /^\s*(?:(?:hey|ok(?:ay)?|so|and|tia|tai|boss)\b[\s,]+)*(?:yes|yeah|yep|yup|sure|ok(?:ay)?|correct|right|do it|go ahead|go on|proceed|please do|that(?:'|’)?s right)\b|^[^\p{L}\p{N}]*$/iu;
/** What this turn's words about a booking are judged by, from his message and the turns before it.
 *  `now`: he asks for one on this turn, or answers what one that is not made yet waited for; then only this turn's own work backs her. `talk`: one is being talked about. `begun`, `made`: what this
 *  conversation's record holds, by site. Pure but for the bookings known to be made. */
function bookingTalk(text: string, history: TaiResponderContext['history']): { now: boolean; answer: boolean; talk: boolean; begun: boolean; made: (site: ReturnType<typeof siteNamed>) => boolean } {
  type R = { errand?: { id?: unknown }; booking?: { id?: unknown; state?: unknown }; webErrand?: unknown } | undefined;
  const said = (history ?? []).filter(t => t.role === 'assistant') as Array<{ heardText?: string; generatedText?: string; route?: unknown }>, last = said.at(-1), of = (t: { route?: unknown } | undefined) => t?.route as R;
  const on = (r: R) => !!(r?.errand?.id || r?.booking?.id || r?.webErrand), open = on(of(last)) && of(last)?.booking?.state !== 'reserved', needs = of(last)?.booking?.state === 'needs', asksHow = asksHowThingsAre(text) || /\?\s*$|^\s*(?:tell|show|remind) me\b/i.test(text);
  const now = asksForBooking(text) || (open && !asksHow && (needs || ANSWERS.test(text) || daysSaid(text, dayOf(new Date())).all.length > 0));   // v6.9 s7 (0.4): `needs`, she had asked him for a detail of it: whatever he says next answers that
  // One made in this conversation, by its record; its site when LocAI knows it (one it does not know the site of is not held against her).
  const here = said.map(of).filter(r => r?.booking?.state === 'reserved').map(r => madeSite(String(r!.booking!.id ?? '')));
  return { now, answer: ANSWERS.test(text), talk: now || talksOfBooking(text, last?.generatedText || last?.heardText || '', on(of(last))), begun: said.some(t => on(of(t))),
    made: site => here.some(s => !site || !s || s === site) || (asksHow && bookingMadeKnown(site)) };
}
/** A sentence that speaks of a booking in so many words; a room, a table or a car can be anything's. */
const OF_A_BOOKING = /\b(?:book(?:s|ed|ing|ings)?|reserv\w+|parking|errands?|practice site|park\s?rdu|plate)\b/i;
/** "Done!" on its own: what it is said of comes in the next sentence. */
const BARE_DONE = /^\s*(?:all )?(?:done|set|booked|reserved|finished|sorted)[\s!.]*$|^\s*(?:it(?:'|’)s|that(?:'|’)s|you(?:'|’)re) (?:all )?(?:done|set|sorted)[\s!.]*$/i;
/** "You're all set for January 12th", to a man who asked for a booking. */
const SET_FOR = /^\s*(?:(?:done|great|perfect|okay|ok|sure|got it)[\s,!.:;—–-]+)?(?:it(?:'|’)s|that(?:'|’)s|you(?:'|’)re|everything(?:'|’)s) (?:all )?(?:set|sorted|done) (?:for|on|from|at)\b/i;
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
    /* v6.9 session 6 (C1): `errand`, an errand or a booking moved on this turn; `reserved`, one was made; `tail`, what comes now is LocAI's line at the end of her reply (route.host.tailChars). Whose a
       sentence is, is known as it is said: her words before LocAI's line are judged as hers, also when they are judged after it. */
    let errand = false, reserved = false, readFirst = false, saidNotStarted = false, tail = 0, saver: Saved | null = null;
    const onRoute = (r: RoutePatch) => {
      const k = doneOnRoute(r); if (k) done.add(k); if ((r as { documentInPlay?: unknown }).documentInPlay === true) docInPlay = true; if (documentChangedOn(r)) docChanged = true; if (ringsOn(r)) rings = true;
      { const kept = (r as { kept?: { outcome?: unknown; by?: unknown } }).kept; if (kept && kept.by !== 'backup') toldKeep = true; }
      if ((r as { read?: unknown }).read === 'host-first') readFirst = true;
      if (k === 'errand' || k === 'booking' || k === 'web-errand') errand = true;
      if ((r as { booking?: { state?: unknown } }).booking?.state === 'reserved') reserved = true;
      const o = saysItself(r), host = (r as { host?: { tailChars?: unknown } }).host;
      if (o !== null || host) { if ((o === true) !== own || host?.tailChars) flush(true); if (o !== null) own = o; tail = typeof host?.tailChars === 'number' ? host.tailChars : 0; }
      context.onRoute?.(r);
    };
    const startedOther = (outward: boolean) => !!context.currentTurnId && (dispatchLog().some(e => e.turnId === context.currentTurnId && e.id !== 'memory.remember' && e.status !== 'refused' && e.status !== 'declined' && !(outward && READS_ID.test(e.id))) || jobOfTurn(context.currentTurnId));
    const lookedAt = () => readFirst || [...done].some(k => LOOKED_AT.test(k)) || (!!context.currentTurnId && dispatchLog().some(e => e.turnId === context.currentTurnId && e.status !== 'refused' && e.status !== 'declined' && READS_ID.test(e.id)));
    const didSomething = () => done.size > 0 || startedOnTurn(context.currentTurnId);
    /** C1: does the record back this claim of hers, by its own kind? */
    const backs = (verb: string, sentence: string) => { const outward = OUTWARD.has(verb); return [...done].some(k => k !== 'kept' && !(outward && ONLY_READ.test(k))) || startedOther(outward) || ((done.has('kept') || keptNow()) && ofKeeping(verb, sentence)); };
    const keepsOf = () => actionStatesFor(context.currentTurnId ?? '').filter(a => a.capabilityId === 'memory.remember'), keptNow = () => keepsOf().some(a => a.state === 'verified');
    /** C1.3: what LocAI knows of a keep she claims and the record does not show. Nothing kept is said only when nothing was. */
    const keepFact = () => {
      const keeps = keepsOf().filter(a => !(a.state === 'refused' && a.by === 'policy' && saver?.outcome === 'not-kept'));
      if (saver?.outcome === 'not-kept' && !keeps.some(a => a.state === 'awaiting-approval')) return KEEP_NOT_DONE;
      const said = keeps.filter(a => !UNSETTLED.has(a.state));
      return said.length ? `Correction: ${said.map(actionSentence).join(' ')}` : keeps.length || saver?.outcome === 'late' ? KEEP_NOT_KNOWN : KEEP_NOT_DONE;
    };
    const promises: string[] = [];
    const deeds = deedSentencesOf(context.history), about = reminderTalk(text, context.history), books = bookingTalk(text, context.history), keepAsked = asksToKeep(text);
    /** Her remember tool said what came of it (the turn's record holds it). */
    let saidNotKept = false, toldKeep = false;
    const guard = (sentence: string, mine = own): string | null => {
      const end = /\s$/.test(sentence) ? ' ' : '';
      // T1: one of LocAI's own deed lines from an earlier turn, said again on a turn where nothing ran, is not said as done.
      if (deeds.size && deeds.has(sameLine(sentence))) {
        if (didSomething()) return sentence;
        if (!finished) return null;
        context.onRoute?.({ repeatedDeed: sentence.trim().slice(0, 300), reason: 'An earlier deed line of LocAI\'s was said again on a turn where nothing ran; replaced (T1).' } as RoutePatch);
        return DEED_NOT_REPEATED + end;
      }
      // v6.8.8.2 R4: a camera switch or a look's result she narrates with no look on this turn's record is replaced by the
      // record's fact, as an action claim is. The host's own look lines come with a look noted, so they stand.
      const look = claimsLook(sentence);
      if (look && !lookOnTurn(context.currentTurnId)) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', lookClaim: 'replaced', reason: `Look claim replaced: no look ran on this turn (${look}).` } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
        return LOOK_NOT_DONE + end;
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
        return DOCUMENT_NOT_CHANGED + end;
      }
      /* v6.8.8.9 s2 (C1): a keep claim stands only when the turn's record shows a keep (the keeper's outcome, or the backup saver's: v6.9 s6 C1.3); until the turn's work has ended that
         cannot be known, so the sentence waits; with none, LocAI says nothing was kept, for every seat. */
      if (claimsKeep(sentence)) {
        if (done.has('kept') || keptNow()) return sentence;
        if (!finished) return null;
        const fact = keepFact();
        context.onRoute?.({ keepClaim: 'replaced', reason: 'She said she kept something and the turn records no keep done: LocAI said what it knows (C1).' } as unknown as RoutePatch);
        if (saidNotKept) return '';
        saidNotKept = true;
        return fact + end;
      }
      /* v6.9 session 6 (C1): an errand or a booking she speaks of as begun stands when one moved on this turn, and as made only when one was reserved on it: an errand that has only asked him
         something is not a booking. What this conversation did before backs her too, but never when he asks for one now, or answers what one waited for; one made elsewhere, only when he asks how it
         stands, and on the site she names. "Your flight is confirmed", with his calendar or mail read on the turn and no booking asked for, is what was read. Until the turn's work has ended that
         cannot be known, so the sentence waits. LocAI's own lines are not judged. */
      const booking = mine ? null : claimsErrandOrBooking(sentence, books.talk && (books.now || books.answer || !lookedAt())) ?? (books.now && !done.size && (BARE_DONE.test(sentence) || SET_FOR.test(sentence)) ? 'done' as const : null);
      if (booking) {
        if (booking === 'started' ? errand || (books.begun && !books.now) : reserved || (!books.now && books.made(siteNamed(sentence) ?? siteNamed(text)))) return sentence;
        if (!finished) return null;
        context.onRoute?.({ errandClaim: 'replaced', ...(errand ? {} : { actRan: false }), reason: `She spoke of an errand or a booking as ${booking === 'done' ? 'made' : 'begun'} and the turn ${errand ? 'made none: LocAI\'s own line says how it stands' : 'has none: LocAI said so'} (C1).` } as unknown as RoutePatch);
        if (errand || saidNotStarted) return '';
        saidNotStarted = true;
        return ERRAND_NOT_STARTED + end;
      }
      /* v6.9 session 7 (0.4): on a turn that asks for a booking, or answers what one waited for, her promise of it is judged as her claim is: it stands when an errand or a booking moved. Anywhere
         else a promise of hers stands, as before. */
      const promised = !mine && books.now && !errand ? promisesErrandOrBooking(sentence) : null;
      if (promised) {
        if (!finished) return null;
        if ((promised !== 'does' || !OF_A_BOOKING.test(sentence)) && didSomething()) return sentence;   // she looked; or "I'll take care of that" and "I'll get the lights on in the living room", said of what she did
        context.onRoute?.({ errandClaim: 'replaced', actRan: false, reason: 'She promised an errand or a booking on a turn that asked for one, and none moved: LocAI said so (0.4).' } as unknown as RoutePatch);
        if (saidNotStarted) return '';
        saidNotStarted = true;
        return ERRAND_NOT_STARTED + end;
      }
      /* v6.9 s5 (B5): a reminder or a timer she speaks of as made stands only when this turn made one (or put its card to him); until
         the turn's work has ended that cannot be known, so the sentence waits. With none, LocAI says so, once a reply. LocAI's own lines
         are not judged, nor is what she says of one that an earlier turn made, when he asks for no new one. */
      if (!mine && (about.asked || !about.earlier) && claimsReminder(sentence, about.asked)) {
        const made = actionStatesFor(context.currentTurnId ?? '').filter(a => RINGS.has(a.capabilityId));
        if (!rings && !made.some(a => a.state !== 'refused' && a.state !== 'failed')) {
          if (!finished) return null;
          context.onRoute?.({ reminderClaim: 'replaced', actRan: false, reason: 'She spoke of a reminder or a timer as set and the turn made none: LocAI said so (B5).' } as unknown as RoutePatch);
          if (saidNotSet) return '';
          saidNotSet = true;
          return (made.length ? `Correction: ${made.map(actionSentence).join(' ')}` : REMINDER_NOT_SET) + end;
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
      const actions = actionStatesFor(context.currentTurnId ?? ''), others = actions.filter(a => !RESULT_ON_RECORD[a.capabilityId] || !UNSETTLED.has(a.state) && a.state !== 'refused');
      // A2: every action on the turn is one whose result its record carries (a keep): the record says, so her claim stands
      // when it shows that done; until the turn's work has ended that cannot be known, so the sentence waits (null).
      // D2: no dispatched action to state: her claim stands when the turn's record shows something done of its kind (v6.9 s6 C1).
      if (!others.length) {
        if (backs(verb, sentence)) return sentence;
        if (!finished) return null;
      }
      // Even a verified unrelated action cannot lend authority to the model's invented arguments. The canonical facts
      // describe the actual action and its actual state (including failure/unknown); the model's claim is never repeated.
      context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Action claim replaced with dispatcher evidence (${verb}).` });
      const kept = done.has('kept') || keptNow();
      const fact = others.length ? `Correction: ${others.map(actionSentence).join(' ')}` : kept ? ONLY_KEPT : actions.length && ofKeeping(verb, sentence) ? keepFact() : NOTHING_DONE;
      return fact + end;
    };
    let pending = '', output = '', streamed = false, corrected = false;
    // D2: sentences held behind a claim that waits for the turn's record (said in order once it is known).
    const held: Array<{ s: string; mine: boolean }> = [];
    /** C1: "Done!" waits for the sentence it is about, and goes with it. */
    let opener = '';
    const say = (safe: string) => { if (!safe) return; output += safe; context.onText?.(safe); };
    const judged = (s: string, mine: boolean, last = false): string | null => {
      if (!mine && !last && !opener && books.talk && !errand && BARE_DONE.test(s)) { opener = s; return ''; }
      const lead = opener, safe = guard(s, mine);
      if (safe === null) return null;
      opener = '';
      if (safe !== s) corrected = true;
      return safe === s ? lead + safe : safe;
    };
    const emit = (sentence: string) => {
      const mine = own || tail > 0;
      if (held.length) { held.push({ s: sentence, mine }); return; }
      const safe = judged(sentence, mine);
      if (safe === null) { held.push({ s: sentence, mine }); return; }
      say(safe);
    };
    function flush(final: boolean) {
      for (;;) {
        const boundary = /[.!?](?:\s|$)|\n/.exec(pending);
        if (!boundary && !final) return;
        const end = boundary ? boundary.index + boundary[0].length : pending.length;
        if (!end) return;
        const sentence = pending.slice(0, end); pending = pending.slice(end);
        emit(sentence);
        if (!pending) return;
      }
    }
    // The turn's work has ended: a promise with nothing done on the turn is recorded on its route (her words unchanged).
    const settle = () => {
      for (const p of promises.splice(0)) if (!didSomething()) context.onRoute?.({ promiseNotStarted: `Promised '${p}'; nothing started on this turn.` } as RoutePatch);
    };
    /* v6.9 session 6 (C1.3): the backup saver's result goes on the turn's record before anything she says about it is judged. When she speaks of a keep it is waited for, a moment; when she
       does not, it is written down as it comes. */
    /* C1.3: he asked her to keep something, nothing was kept, and all she said was "Got it, boss.": he would take it for kept. LocAI says so after her words. Never on top of a line of LocAI's
       own, or where she said anything else than yes; nor while the store has not answered. */
    const unkept = (said: string): string => (!keepAsked || saidNotKept || toldKeep || own || tail > 0 || done.size > 0 || keptNow() || saver?.outcome === 'late' || startedOther(false) || corrected || !agreesToKeep(said, text)
      ? '' : `${/\s$/.test(said) ? '' : ' '}${keepFact()}`);
    const recordSaver = async (words: string[]) => {
      const id = context.currentTurnId;
      if (!id || done.has('kept') || !(savingOnTurn(id) || learnFromOwnerText(text))) return;
      const write = (s: Saved | null) => { if (s && !done.has('kept')) onRoute({ kept: { outcome: s.outcome, ...(s.memory?.id ? { memoryId: s.memory.id } : {}), ...(s.refused ? { refused: s.refused.slice(0, 60) } : {}), by: 'backup' } } as unknown as RoutePatch); };
      if (keepAsked || words.some(w => claimsKeep(w) || claimsAction(w))) { saver = await savedOnTurn(id); write(saver); }
      else void savingOnTurn(id)?.then(write);
    };
    const reply = await responder.respond(text, { ...context, onRoute, onText: context.onText ? delta => { streamed = true; pending += delta; flush(false); } : undefined });
    if (streamed) {
      await recordSaver([...held.map(h => h.s), pending]);
      finished = true;
      flush(true);
      for (const h of held.splice(0)) { const safe = judged(h.s, h.mine); say(safe ?? h.s); }
      if (opener) { const last = opener; opener = ''; say(judged(last, false, true) ?? last); }
      { const line = unkept(output); if (line) { context.onRoute?.({ keepClaim: 'replaced', reason: 'He asked her to keep something, nothing was kept and she did not say so: LocAI did (C1.3).' } as unknown as RoutePatch); say(line); } }
      settle();
      return output;
    }
    const sentences = sentencesOf(reply || '');
    await recordSaver(sentences);
    finished = true;
    /* v6.9 s5 (B5): a reply that came whole is judged sentence by sentence, as a streamed one is. Cause: it was judged as one sentence,
       so a question at its end hid a claim before it, and one claim took the true sentences beside it away. */
    let at = 0; const mineFrom = tail > 0 ? (reply || '').length - tail : Infinity;
    let safe = sentences.map(s => { const mine = own || at >= mineFrom - 1; at += s.length; return judged(s, mine) ?? s; }).join('');
    if (opener) { const last = opener; opener = ''; safe += judged(last, false, true) ?? last; }
    { const line = unkept(safe); if (line) { context.onRoute?.({ keepClaim: 'replaced', reason: 'He asked her to keep something, nothing was kept and she did not say so: LocAI did (C1.3).' } as unknown as RoutePatch); safe += line; } }
    settle();
    if (safe !== reply) context.onText?.(safe);
    return safe;
  };
  return wrapped;
}
