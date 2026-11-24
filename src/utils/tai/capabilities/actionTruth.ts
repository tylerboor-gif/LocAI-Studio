// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, promisesAction, actionSentence } from './actionState';
import { dispatchLog } from './dispatch';
import { turnMadeSomething } from '../jobs/conversation';

export const NOTHING_DONE = 'Correction: nothing was actually done on this turn. I can only add, send or delete things through an action you approve, and none ran.';
/** v6.8.8.1 B5: said instead of a promise when nothing started on the turn ("Sure thing, I'll be right back!" to "Give me a
 *  second."). True whatever was promised: she is here and nothing of hers is running for it. */
export const NOTHING_STARTED = 'I’m here; I haven’t started anything.';
/** Whether something started on this turn: a capability dispatched (not refused or declined), or what v6.8.7.4 D4's
 *  later-promise rule counts (an action, or a job made for this turn; jobs/conversation.ts turnMadeSomething), so a promise
 *  D4 let through because it was backed is never replaced here. */
const startedOnTurn = (turnId: string | undefined) => !!turnId && (dispatchLog().some(e => e.turnId === turnId && e.status !== 'refused' && e.status !== 'declined') || turnMadeSomething(turnId, Number.POSITIVE_INFINITY));
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const guard = (sentence: string) => {
      const verb = claimsAction(sentence);
      if (!verb) {
        // v6.8.8.1 B5: a promise is spoken as-is only when something really started on this turn.
        const promise = promisesAction(sentence);
        if (!promise || startedOnTurn(context.currentTurnId)) return sentence;
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Promised action replaced: nothing started on this turn (${promise}).` });
        return NOTHING_STARTED + (/\s$/.test(sentence) ? ' ' : '');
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
