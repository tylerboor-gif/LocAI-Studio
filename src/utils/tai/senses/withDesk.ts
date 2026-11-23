// ── senses/withDesk.ts (v6.8.7.3 Desk Lab rework, D11) — the desk sense for the options with no routing decision ──
// The Qwen-only options have no typed decision, so they get LocAI's own rule alone: a demonstrative about what Ty is
// indicating takes a look at that object, and "call this the capo" names it. (The option with a routing decision does
// this itself, and also asks that decision about the whole desk: brains/hybridBrain.ts.) Qwen sees, so the look is his.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { nonLocalInFlight, resolveOrigin } from '../origin/turnOrigin';
import { lookClarifying, lookFor, lookRequest } from './look';
import { deskPreScreen, deskSense, type DeskSense } from './deskSense';
import { asTurnJob, busyLine, JobBusy } from '../jobs/inTurn';

/** Is this a turn Ty made here (typed, or spoken in the conversation)? Never a remote device's turn, a trigger's, or one
 *  the wake word started; and when it can't be told which turn this is while one of those is running, no. */
export function deskTurnIsMine(context: Pick<TaiResponderContext, 'origin' | 'currentTurnId' | 'signal'>): boolean {
  if (context.origin === 'ambient-wake' || context.origin === 'ambient-follow-up') return false;
  const r = resolveOrigin({ turnId: context.currentTurnId, signal: context.signal });
  return r.origin.kind === 'local' && (r.bound || nonLocalInFlight() === 0);
}
export function withDesk<T extends TaiResponder>(responder: T, desk: Pick<DeskSense, 'fact' | 'look' | 'nameRequest' | 'refusal'> = deskSense): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const fact = !deskTurnIsMine(context) || lookFor(text) || lookRequest(text) || lookClarifying() ? null : desk.fact();
    if (fact) {
      const named = desk.nameRequest(text);
      if (named) {
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'desk-name', reason: 'Naming the object you are indicating on the desk: LocAI did it; no model.' });
        context.onText?.(named);
        return named;
      }
      // v6.8.7.4 D4: the look is the turn's job; its insides are unchanged.
      let busy: JobBusy | null = null;
      const looked = deskPreScreen(text, fact) !== 'object' ? true : await asTurnJob(context, { kind: 'desk-look', title: 'Looking at what you’re showing me', input: text, turnOnly: true },
        signal => desk.look('object', text, 'demonstrative', undefined, signal), { result: ok => (ok ? 'Looked.' : 'Could not look.') }).catch(e => { if (e instanceof JobBusy) { busy = e; return false; } throw e; });
      if (busy) { const line = busyLine(busy); context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'job', reason: 'A look while a job you asked for is running: LocAI said so; one heavy job at a time.' }); context.onText?.(line); return line; }
      if (!looked) {
        const why = desk.refusal();   // she was asked about what Ty is showing her and couldn't look: say so, don't answer blind
        if (why) { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'look', reason: 'A question about what you are indicating on the desk, and the look could not be taken: LocAI said why; no model.' }); context.onText?.(why); return why; }
      }
    }
    return responder.respond(text, context);
  };
  return wrapped;
}
