// ── capabilities/actionTruth.ts (v6.8.6.3 Stage 3 F0.3) — a reply never claims an action that did not happen ─────────────
// D.5: TAI "acknowledged" a calendar event that was never drafted, approved or written. Host rules now handle calendar
// requests, but any brain can still phrase a promise ("I've added…", "Done, I sent…"). This outermost wrapper compares
// the finished reply with what the governed dispatcher actually did on THIS turn (actionState.ts). A claim with no
// action behind it gets one plain correction appended (shown and spoken), and the route records it. Nothing is
// re-run, nothing is hidden; the model's words stay visible with the correction after them.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor, claimsAction } from './actionState';

export const NOTHING_DONE = 'Correction: nothing was actually done on this turn. I can only add, send or delete things through an action you approve, and none ran.';
export function withActionTruth<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    let streamed = '';
    const reply = await responder.respond(text, { ...context, onText: context.onText ? (d: string) => { streamed += d; context.onText!(d); } : undefined });
    const said = streamed || reply || '';
    const verb = claimsAction(said);
    if (!verb) return reply;
    const ran = actionStatesFor(context.currentTurnId ?? '').some(a => a.state === 'executing' || a.state === 'unknown' || a.state === 'verified' || a.state === 'failed');
    if (ran) return reply;
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Action claim corrected: the reply said "${verb}" but no action ran on this turn.` });
    context.onText?.(` ${NOTHING_DONE}`);
    return `${reply} ${NOTHING_DONE}`;
  };
  return wrapped;
}
