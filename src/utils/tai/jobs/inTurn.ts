// ── jobs/inTurn.ts (v6.8.7.4 D4) — the turn's own slow work, run as a job ──
// Wrap, don't rewrite: a look, a web lookup or the private-cloud escalation is called exactly as before, through the
// queue. It is part of the turn (`inTurn`), so it takes the heavy slot at once and anything else heavy is put back;
// its title and progress are on the board while it runs. Stop and "never mind" cancel it. C1 (the close): when the turn
// ends otherwise (a newer sentence, Ty talking over the reply), the job is released from the turn: it goes on, is held
// while Ty talks, and is delivered. So `work` must use only the job's own signal (the one it is given), never the turn's.
// If a heavy job Ty asked for is already running, the work is refused (JobBusy) and the caller says so.
import type { TaiResponderContext } from '../responder';
import { resolveOrigin } from '../origin/turnOrigin';
import { taiJobs } from './client';
import { JobBusy, type JobOrigin, type JobQueue } from './queue';

export interface TurnJobSpec { kind: string; title: string; heavy?: boolean; input?: string; restricted?: boolean;
  /** C1: its result means something only to this turn (a look): released, it is a card, never said */
  turnOnly?: boolean }
const originOf = (context: Pick<TaiResponderContext, 'currentTurnId' | 'signal'>): JobOrigin => {
  try { return resolveOrigin({ turnId: context.currentTurnId, signal: context.signal }).origin.kind === 'trigger' ? 'automation' : 'conversation'; } catch { return 'conversation'; }
};
/** Run `work` as this turn's job. Resolves and rejects exactly as `work` does, except JobBusy, JobCancelled and
 *  JobReleased (an AbortError: the turn ended first; the job goes on). */
export function asTurnJob<T>(context: Pick<TaiResponderContext, 'currentTurnId' | 'sessionId' | 'signal'>, spec: TurnJobSpec, work: (signal: AbortSignal, progress: (line: string) => void) => Promise<T>,
  opts: { queue?: JobQueue; result?: (v: T) => string | null } = {}): Promise<T> {
  const queue = opts.queue ?? taiJobs;
  return queue.submit<T>({ kind: spec.kind, title: spec.title, origin: originOf(context), heavy: spec.heavy !== false, inTurn: true, sessionId: context.sessionId ?? null, turnId: context.currentTurnId ?? null,
    signal: context.signal, ...(spec.input ? { input: spec.input } : {}), ...(spec.restricted ? { restricted: true } : {}), ...(spec.turnOnly ? { turnOnly: true } : {}) }, ctl => work(ctl.signal, ctl.progress), { result: opts.result }).done;
}
/** The true line for work that could not start because a job Ty asked for is running. */
export const busyLine = (e: JobBusy) => `I’m still ${e.title ? e.title[0]!.toLowerCase() + e.title.slice(1) : 'working on something'}. Ask me again when that’s done, or say “never mind” to stop it.`;
export { JobBusy };
