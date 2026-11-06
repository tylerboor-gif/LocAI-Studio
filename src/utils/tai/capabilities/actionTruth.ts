// Model action claims are evidence-gated before they reach speech/text. The deterministic calendar host rule keeps
// its exact reviewed result. Model sentences claiming a protected action are replaced with canonical dispatcher facts.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction, actionSentence } from './actionState';

export const NOTHING_DONE = 'Correction: nothing was actually done on this turn. I can only add, send or delete things through an action you approve, and none ran.';
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const guard = (sentence: string) => {
      const verb = claimsAction(sentence); if (!verb) return sentence;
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
