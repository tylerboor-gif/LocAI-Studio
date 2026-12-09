// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, promisesAction, actionSentence, claimsLook, lookOnTurn, LOOK_NOT_DONE } from './actionState';
import { dispatchLog } from './dispatch';
import { turnMadeSomething } from '../jobs/conversation';
import { NOTHING_DONE_WORDS, doneOnRoute } from '../../../../scripts/tai-native/turn-done.mjs';

/** v6.8.8.8 s1 (B3): its words are the shared ones the replay's judge reads (scripts/tai-native/turn-done.mjs). */
export const NOTHING_DONE = `Correction: ${NOTHING_DONE_WORDS}. I can only add, send or delete things through an action you approve, and none ran.`;
/** v6.8.8.1 B5: whether something started on this turn: a capability dispatched (not refused or declined), or what v6.8.7.4
 *  D4's later-promise rule counts (an action, or a job made for this turn; jobs/conversation.ts turnMadeSomething). */
const startedOnTurn = (turnId: string | undefined) => !!turnId && (dispatchLog().some(e => e.turnId === turnId && e.status !== 'refused' && e.status !== 'declined') || turnMadeSomething(turnId, Number.POSITIVE_INFINITY));
/* v6.8.8.8 s1 (D2). Cause (the private cloud's replay of 12-09, c1: "Remember that my sister's name is Marigold." was kept,
   then "Correction: nothing was actually done on this turn"): startedOnTurn counted a dispatched capability or a job, not a
   kept memory or a deep-brain tool LocAI ran, and her sentence was judged as it streamed, before her remember call had
   run at all (the deep seat runs it after her words). Now something LocAI did on the turn by any of its paths counts,
   read from the turn's own record (its route patches, scripts/tai-native/turn-done.mjs doneOnRoute), and a claim with no
   dispatched action waits, with what follows it, until the turn's work has ended: the correction is said only when
   nothing was done. */
type RoutePatch = Parameters<NonNullable<TaiResponderContext['onRoute']>>[0];
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    // D2: what the turn's own record says LocAI did, read from every route patch the layers below write.
    let done: string | null = null, finished = false;
    const onRoute = (r: RoutePatch) => { done ??= doneOnRoute(r); context.onRoute?.(r); };
    const didSomething = () => !!done || startedOnTurn(context.currentTurnId);
    const promises: string[] = [];
    const guard = (sentence: string): string | null => {
      // v6.8.8.2 R4: a camera switch or a look's result she narrates with no look on this turn's record is replaced by the
      // record's fact, as an action claim is. The host's own look lines come with a look noted, so they stand.
      const look = claimsLook(sentence);
      if (look && !lookOnTurn(context.currentTurnId)) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', lookClaim: 'replaced', reason: `Look claim replaced: no look ran on this turn (${look}).` } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
        return LOOK_NOT_DONE + (/\s$/.test(sentence) ? ' ' : '');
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
    const safe = guard(reply || '') ?? reply ?? '';
    settle();
    if (safe !== reply) context.onText?.(safe);
    return safe;
  };
  return wrapped;
}
