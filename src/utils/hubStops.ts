// ── hubStops.ts (v6.8.8.5 Gate L, L4) — when a job is stopped for the owner, what it needs, in words, with its choices ──
//
// Cause (Ty's Mac, 12-02, job_mx6e5hh4_xgr2): a task held "waiting for owner" at a limit was counted as "1 question
// waiting"; the pill opened the job's conversation, which showed no question; Next step read "Nothing to run"; the only
// sign was a red line on the Crew tab. A stop is not a question. Here a held task is a STOP: one sentence saying why and
// what was kept, and the choices as buttons. needsYou counts it as a stop (hubShell), the Next step offers its choices
// (hubShell primaryAction 'resolve-stop', HubShell StopInPlace), and hubCommands.resolveStop carries out a choice.
// Questions stay questions (hubThread waitingOnOwner).

import type { HubJob, HubTask } from './hub';
import { LIMIT_CHOICES, jobLimits } from './hubJobLimits';
import { repairsIn, nextRepairLimit, priorRepairCostUsd } from './hubRepairLimit';
import { isCiLaneJob, publishingEnded } from './hubCiLane';

export type StopChoiceId = 'continue' | 'more-turns' | 'raise-spend' | 'more-repairs' | 'stop-job';
export interface StopChoice { id: StopChoiceId; label: string; hint: string; value?: number }
export interface OwnerStop { taskId: string; title: string; text: string; choices: StopChoice[] }

const HELD: ReadonlySet<string> = new Set(['waiting-owner', 'waiting-spend', 'paused-safely']);
const next = (choices: readonly number[], above: number) => choices.find(c => c > above);

/** A held task's stop. A task waiting on an ask_owner question is not a stop (it is `doing`, and its question shows). */
export function stopOf(job: Pick<HubJob, 'settings'> & { roles?: HubJob['roles']; tasks?: HubJob['tasks']; build?: HubJob['build']; codeJob?: HubJob['codeJob'] }, t: HubTask): OwnerStop | null {
  const stopJob: StopChoice = { id: 'stop-job', label: 'Stop the job', hint: 'Nothing more runs. What was done and spent stays on the record.' };
  /* A spend limit refused the next request (the job's or a seat's wallet): the owner's limit, so a stop with a raise. */
  if (t.status === 'blocked' && t.blockerClass === 'spend-policy' && t.spendPolicy?.kind === 'ceiling-exceeded') {
    const lim = jobLimits(job);
    const seat = /:role:/.test(t.spendPolicy.budgetId ?? '');
    const more = next(LIMIT_CHOICES.jobCeilingUsd, Math.max(lim.spendUsd, seat ? lim.seatUsd : 0));
    const what = seat ? "its seat's wallet" : "the job's spend limit";
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" would pass ${what} ($${(seat ? lim.seatUsd : lim.spendUsd).toFixed(2)}). Nothing was sent; what it read is kept and it continues from there.`,
      choices: [...(more ? [{ id: 'raise-spend' as const, label: `Raise the limit to $${more}`, hint: `Sets the job's spend limit${seat ? " and every seat's wallet" : ''} to $${more} and continues.`, value: more }] : []), stopJob],
    };
  }
  /* v6.8.8.5 session 2 (Gate R, R2): a task stopped at the repair limit. Before, the only way on was Settings, then "Repair
     again" on another card. The stop offers one more repair in place (the change and its checks are kept). */
  if (t.status === 'blocked' && t.blockerClass === 'verification' && /Repair ceiling reached/.test(t.note ?? '')) {
    const { used, queued } = repairsIn(job.tasks ?? [], t);
    /* Gate R (R5): a job saved before this session can hold a queued repair beside this stop, or have no live grant. */
    const ended = isCiLaneJob(job) ? publishingEnded(job) : null;
    const more = queued || ended ? undefined : nextRepairLimit(used, LIMIT_CHOICES.maxRepairs);
    const prior = priorRepairCostUsd(job.tasks ?? []);
    const why = ended ? ` ${queued ? `Repair ${used + 1} is queued and cannot run. ` : ''}${ended}` : queued ? ` Repair ${used + 1} is queued and has not run yet; it runs when the job continues.` : '';
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" still fails its checks after ${used} repair${used === 1 ? '' : 's'}, the job's limit. The change and its checks are kept.${why}`,
      choices: [...(more != null ? [{ id: 'more-repairs' as const, label: `Allow one more repair${prior != null ? ` · est $${prior.toFixed(2)}` : ''}`, hint: `Raises Repairs to ${more} for this job and repairs "${t.title}" again from what CI said.`, value: more }] : []), stopJob],
    };
  }
  if (t.status !== 'todo' || !t.holdpoint || !HELD.has(t.holdpoint.kind)) return null;
  const reason = `${t.holdpoint.reason} ${t.note ?? ''}`;
  const l = jobLimits(job);
  if (/turns per task/i.test(reason)) {
    const more = next(LIMIT_CHOICES.turnsPerTask, Math.max(l.turnsPerTask, t.turnCarry?.turns ?? 0));
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" used its ${t.turnCarry?.turns ?? l.turnsPerTask} turns (${t.turnCarry?.calls.length ?? 0} tool calls) and is not finished. Its notes and what it read are kept; it continues from them.`,
      choices: [...(more ? [{ id: 'more-turns' as const, label: `Give it ${more} turns`, hint: `Raises Turns per task to ${more} for this job and continues "${t.title}" from its notes.`, value: more }] : []), stopJob],
    };
  }
  if (t.holdpoint.kind === 'waiting-spend' || /spend|ceiling|budget/i.test(t.holdpoint.reason)) {
    const more = next(LIMIT_CHOICES.jobCeilingUsd, l.spendUsd);
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" would pass the job's spend limit of $${l.spendUsd.toFixed(2)}. Nothing was sent; the work so far is kept.`,
      choices: [...(more ? [{ id: 'raise-spend' as const, label: `Raise the limit to $${more}`, hint: `Sets the job's spend limit to $${more} and continues.`, value: more }] : []), stopJob],
    };
  }
  const why = t.holdpoint.reason.replace(/;\s*checkpoint retained\.?$/i, '').trim();
  return {
    taskId: t.id, title: t.title,
    text: `"${t.title}" stopped (${why}). What it did is kept. Continue runs it again from there.`,
    choices: [{ id: 'continue', label: 'Continue', hint: `Runs "${t.title}" again from what was kept.` }, stopJob],
  };
}

export function ownerStops(job: Pick<HubJob, 'settings' | 'tasks'> & { roles?: HubJob['roles'] }): OwnerStop[] {
  return job.tasks.map(t => stopOf(job, t)).filter((s): s is OwnerStop => !!s);
}
