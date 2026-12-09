// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, promisesAction, actionSentence, claimsLook, lookOnTurn, LOOK_NOT_DONE } from './actionState';
import { dispatchLog } from './dispatch';
import { turnMadeSomething } from '../jobs/conversation';
import { NOTHING_DONE_WORDS } from '../../../../scripts/tai-native/turn-done.mjs';

/** v6.8.8.8 s1 (B3): its words are the shared ones the replay's judge reads (scripts/tai-native/turn-done.mjs). */
export const NOTHING_DONE = `Correction: ${NOTHING_DONE_WORDS}. I can only add, send or delete things through an action you approve, and none ran.`;
/** v6.8.8.1 B5: whether something started on this turn: a capability dispatched (not refused or declined), or what v6.8.7.4
 *  D4's later-promise rule counts (an action, or a job made for this turn; jobs/conversation.ts turnMadeSomething). */
const startedOnTurn = (turnId: string | undefined) => !!turnId && (dispatchLog().some(e => e.turnId === turnId && e.status !== 'refused' && e.status !== 'declined') || turnMadeSomething(turnId, Number.POSITIVE_INFINITY));
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const guard = (sentence: string) => {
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
        const promise = promisesAction(sentence);
        if (promise && !startedOnTurn(context.currentTurnId)) context.onRoute?.({ promiseNotStarted: `Promised '${promise}'; nothing started on this turn.` } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
        return sentence;
      }
      const actions = actionStatesFor(context.currentTurnId ?? '');
      // Even a verified unrelated action cannot lend authority to the model's invented arguments. The canonical facts
      // describe the actual action and its actual state (including failure/unknown); the model's claim is never repeated.
      context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Action claim replaced with dispatcher evidence (${verb}).` });
      const fact = actions.length ? `Correction: ${actions.map(actionSentence).join(' ')}` : NOTHING_DONE;
      return fact + (/\s$/.test(sentence) ? ' ' : '');
    };
    let pending = '', output = '', streamed = false;
    const flush = (final: boolean) => {
      for (;;) {
        const boundary = /[.!?](?:\s|$)|\n/.exec(pending);
        if (!boundary && !final) return;
        const end = boundary ? boundary.index + boundary[0].length : pending.length;
        if (!end) return;
        const sentence = pending.slice(0, end); pending = pending.slice(end);
        const safe = guard(sentence); output += safe; context.onText?.(safe);
        if (!pending) return;
      }
    };
    const reply = await responder.respond(text, { ...context, onText: context.onText ? delta => { streamed = true; pending += delta; flush(false); } : undefined });
    if (streamed) { flush(true); return output; }
    const safe = guard(reply || '');
    if (safe !== reply) context.onText?.(safe);
    return safe;
  };
  return wrapped;
}
