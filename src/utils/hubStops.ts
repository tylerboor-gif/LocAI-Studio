// ── hubStops.ts (v6.8.8.5 Gate L, L4) — when a job is stopped for the owner, what it needs, in words, with its choices ──
//
// Cause (Ty's Mac, 12-02, job_mx6e5hh4_xgr2): a task held "waiting for owner" at a limit was counted as "1 question
// waiting"; the pill opened the job's conversation, which showed no question; Next step read "Nothing to run"; the only
// sign was a red line on the Crew tab. A stop is not a question. Here a held task is a STOP: one sentence saying why and
// what was kept, and the choices as buttons. needsYou counts it as a stop (hubShell), the Next step offers its choices
// (hubShell primaryAction 'resolve-stop', HubShell StopInPlace), and hubCommands.resolveStop carries out a choice.
// Questions stay questions (hubThread waitingOnOwner).

import type { HubJob, HubTask } from './hub';
import { LIMIT_CHOICES, jobLimits, REMAINING, remainingItems } from './hubJobLimits';
import { repairsIn, nextRepairLimit, priorRepairCostUsd } from './hubRepairLimit';
import { isCiLaneJob, publishingEnded } from './hubCiLane';

export type StopChoiceId = 'continue' | 'more-turns' | 'raise-spend' | 'more-repairs' | 'renew-grant' | 'accept-written' | 'hand-over' | 'resplit' | 'stop-job';
export interface StopChoice { id: StopChoiceId; label: string; hint: string; value?: number; /** hand-over: the seat that takes the task */ roleId?: string }
export interface OwnerStop { taskId: string; title: string; text: string; choices: StopChoice[] }

const HELD: ReadonlySet<string> = new Set(['waiting-owner', 'waiting-spend', 'paused-safely']);
const next = (choices: readonly number[], above: number) => choices.find(c => c > above);
/** A seat's report from its "REMAINING:" line on, held to 600 characters. */
export function remainingOf(report: string): string {
  const at = report.search(REMAINING);
  if (at < 0) return '';
  const tail = report.slice(at).trim().replace(/\s+/g, ' ');
  return tail.length > 600 ? `${tail.slice(0, 599)}…` : tail;
}

/** v6.8.8.5 session 3 (Gate 0.5): the choice that renews a job's publishing grant (hubBuild renewGrant). */
export const RENEW_GRANT_CHOICE: StopChoice = { id: 'renew-grant', label: 'Renew the publishing grant', hint: 'Asks you in the macOS dialog to renew this job\'s grant: the same job, branch and terms, a new end. Then the job continues.' };
type StopJob = Parameters<typeof stopOfTask>[0];
/** A held task's stop. A task waiting on an ask_owner question is not a stop (it is `doing`, and its question shows). A
 *  stop on a job whose publishing grant ended (Gate 0.5) offers to renew it first: nothing else can continue it. */
export function stopOf(job: StopJob, t: HubTask): OwnerStop | null {
  const stop = stopOfTask(job, t);
  const ended = stop && isCiLaneJob(job) ? publishingEnded(job) : null;
  if (!stop || !ended) return stop;
  return { ...stop, text: stop.text.includes(ended) ? stop.text : `${stop.text} ${ended}`, choices: [RENEW_GRANT_CHOICE, ...stop.choices.filter(c => c.id === 'stop-job')] };
}
type SpendJob = Pick<HubJob, 'settings'> & { totalUsd?: number; spendByRole?: HubJob['spendByRole'] };
/** The raise a spend stop offers: the first of his choices above the limit that also has room for the request it refused, over what is spent and held.
 *  v6.9 s7. Cause (CI run 53218887551, the first days of Gemini 3.8 Flash's 2027 price): only the limit was looked at, so with $4.89 spent "Raise the
 *  limit to $5" was offered for a request of $0.11; it was pressed and the job stopped again at once. With no such choice, `needs` says what it takes. */
function raiseFor(job: SpendJob, t: HubTask, limit: number): { to?: number; needs: number } {
  const p = t.spendPolicy, seat = /:role:(.+)$/.exec(p?.budgetId ?? '')?.[1];
  const taken = Math.max(job.totalUsd ?? 0, seat ? job.spendByRole?.[seat] ?? 0 : 0, p ? p.ceilingUsd - p.remainingUsd : 0), needs = taken + (p?.estimatedUsd ?? 0);
  return { to: LIMIT_CHOICES.jobCeilingUsd.find(c => c > limit && c + 1e-9 >= needs), needs };
}
/** Said when none of the listed limits is enough; "Review spend ceiling" takes any amount. */
const noRoom = (limit: number, needs: number) => (needs > limit ? ` It needs a limit of $${(Math.ceil(needs * 100 - 1e-6) / 100).toFixed(2)}, more than the choices here: set it in Review spend ceiling.` : '');
function stopOfTask(job: SpendJob & { roles?: HubJob['roles']; tasks?: HubJob['tasks']; build?: HubJob['build']; codeJob?: HubJob['codeJob'] }, t: HubTask): OwnerStop | null {
  const stopJob: StopChoice = { id: 'stop-job', label: 'Stop the job', hint: 'Nothing more runs. What was done and spent stays on the record.' };
  /* A spend limit refused the next request (the job's or a seat's wallet): the owner's limit, so a stop with a raise. */
  if (t.status === 'blocked' && t.blockerClass === 'spend-policy' && t.spendPolicy?.kind === 'ceiling-exceeded') {
    const lim = jobLimits(job);
    const seat = /:role:/.test(t.spendPolicy.budgetId ?? '');
    const from = Math.max(lim.spendUsd, seat ? lim.seatUsd : 0), { to: more, needs } = raiseFor(job, t, from);
    const what = seat ? "its seat's wallet" : "the job's spend limit";
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" would pass ${what} ($${(seat ? lim.seatUsd : lim.spendUsd).toFixed(2)}). Nothing was sent; what it read is kept and it continues from there.${more ? '' : noRoom(from, needs)}`,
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
  if (/turns per task|no progress/i.test(reason)) return turnStop(job, t, reason, stopJob);
  if (t.holdpoint.kind === 'waiting-spend' || /spend|ceiling|budget/i.test(t.holdpoint.reason)) {
    const { to: more, needs } = raiseFor(job, t, l.spendUsd);
    return {
      taskId: t.id, title: t.title,
      text: `"${t.title}" would pass the job's spend limit of $${l.spendUsd.toFixed(2)}. Nothing was sent; the work so far is kept.${more ? '' : noRoom(l.spendUsd, needs)}`,
      choices: [...(more ? [{ id: 'raise-spend' as const, label: `Raise the limit to $${more}`, hint: `Sets the job's spend limit to $${more} and continues.`, value: more }] : []), stopJob],
    };
  }
  const why = t.holdpoint.reason.replace(/;\s*checkpoint retained\.?$/i, '').trim();
  /* Session 3 (Gate 0.3): what Continue does, said for the case at hand. A task whose writing finished and was kept is
     checked again without a model turn; on the CI lane the run for the commit already pushed is read (nothing is pushed
     twice). A task that continues from its notes says so. */
  const ended = isCiLaneJob(job) ? publishingEnded(job) : null;
  const written = !!t.outputCheckpoint && !!String(t.result ?? '').trim() && !t.turnCarry;
  const does = t.turnCarry ? `Continue gives "${t.title}" turn ${t.turnCarry.turns + 1} of ${Math.max(l.turnsPerTask, t.turnCarry.turns + 1)}, from its notes.`
    : written && isCiLaneJob(job) ? `Its writing was finished and kept. Continue checks it again with no model turn: the CI run for the commit already pushed is read, and nothing is pushed twice.`
    : written ? 'Its writing was finished and kept. Continue checks it again with no model turn.'
    : 'What it did is kept. Continue runs it again from there.';
  return {
    taskId: t.id, title: t.title,
    text: `"${t.title}" stopped (${why}). ${ended ?? does}`,
    choices: [...(ended ? [] : [{ id: 'continue' as const, label: 'Continue', hint: does }]), stopJob],
  };
}

/** A task's own measured cost a turn: what it has spent over the turns it took (Gate 0.4). Undefined before a turn ran. */
export function costPerTurn(t: Pick<HubTask, 'spendUsd' | 'turnCarry' | 'turnsUsed'>): number | undefined {
  const turns = Math.max(t.turnCarry?.turns ?? 0, t.turnsUsed ?? 0);
  return turns > 0 && t.spendUsd > 0 ? t.spendUsd / turns : undefined;
}

/**
 * v6.8.8.5 session 4 (Gate 0.2): a task stopped at its turns, or going round, is never a dead end. Cause
 * (job_mx7mlc44_6mv6, 12-03): at 8 turns, the highest choice, the stop offered only "Stop the job". The owner's choices:
 *   - Accept what is written: its latest report is its result and the job goes on to its checks; no model turn.
 *   - Hand the rest to another seat of the crew, with the notes (the owner's failover; Cost-aware failover does this
 *     itself, hub.ts tryAutoFailover).
 *   - Send the rest to the Lead to re-split (a planning turn; the owner approves the new plan).
 *   - Give it more turns, while a higher choice exists.
 *   - Stop the job.
 * The first is the default: accept when nothing of its own is left, or when it is going round after writing; more turns
 * while it is making progress and a higher limit exists; else another seat, else accept, else the Lead.
 */
function turnStop(job: StopJob, t: HubTask, reason: string, stopJob: StopChoice): OwnerStop {
  const l = jobLimits(job);
  const carry = t.turnCarry;
  const idle = /no progress/i.test(reason);
  const used = Math.max(l.turnsPerTask, carry?.turns ?? 0);
  const more = idle ? undefined : next(LIMIT_CHOICES.turnsPerTask, used);
  const last = carry?.notes.at(-1) ?? String(t.result ?? '');
  const { mine, later } = remainingItems(last);
  const left = remainingOf(last);
  const wrote = !!carry?.edited || !!t.producedFiles?.length;
  const per = costPerTurn(t);
  const est = per != null ? ` About $${per.toFixed(2)} a turn, from this task's own turns.` : '';
  const current = t.workerOverride?.executionRoleId ?? t.roleId;
  const seat = (job.roles ?? []).find(r => r.id !== current && r.kind === 'worker' && r.canWrite && !(t.handedFrom ?? []).includes(r.id));
  const lead = (job.roles ?? []).find(r => r.kind === 'lead');
  const accept: StopChoice | null = wrote || !mine.length ? { id: 'accept-written', label: 'Accept what is written', hint: `Its latest report becomes its result and the job goes on to its checks, with no model turn.${later.length || mine.length ? ' What the report leaves goes to the later tasks and the Lead.' : ''}` } : null;
  const hand: StopChoice | null = seat ? { id: 'hand-over', label: `Hand the rest to ${seat.name}`, roleId: seat.id, hint: `${seat.name} (${seat.model}) continues "${t.title}" from its notes and what it wrote, with up to ${l.turnsPerTask} turns.${est}` } : null;
  const resplit: StopChoice | null = lead ? { id: 'resplit', label: 'Send the rest to the Lead', hint: `${lead.name} re-plans what is left of "${t.title}"${later.length ? ' and what it left for later' : ''}, keeping what is written. One planning turn; you approve the new plan before it runs.` } : null;
  const turns: StopChoice | null = more ? { id: 'more-turns', label: `Give it ${more - used} more turn${more - used === 1 ? '' : 's'}`, hint: `Raises Turns per task to ${more} for this job and continues "${t.title}" from its notes.${est}`, value: more } : null;
  const order = !mine.length || (idle && wrote) ? [accept, turns, hand, resplit]
    : turns ? [turns, hand, accept, resplit]
    : [hand, accept, resplit];
  const head = idle
    ? `"${t.title}" changed no file in its last two turns, after earlier changes, and its report still names work left (${carry?.turns ?? 0} turns, ${carry?.calls.length ?? 0} tool calls).`
    : `"${t.title}" used its ${carry?.turns ?? l.turnsPerTask} turns (${carry?.calls.length ?? 0} tool calls) and is not finished.`;
  return {
    taskId: t.id, title: t.title,
    text: `${head} Its notes and what it wrote are kept.${left ? ` Its last report says what is left: ${left}` : ''}`,
    choices: [...order.filter((c): c is StopChoice => !!c), stopJob],
  };
}

export function ownerStops(job: SpendJob & Pick<HubJob, 'tasks'> & { roles?: HubJob['roles'] }): OwnerStop[] {
  return job.tasks.map(t => stopOf(job, t)).filter((s): s is OwnerStop => !!s);
}
