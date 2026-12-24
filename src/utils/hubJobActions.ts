// ── hubJobActions.ts (v6.6.6.2 Gate A) — WHAT CAN THIS JOB ACTUALLY DO? ─────
//
// ⚠️ THE MISTAKE THIS FILE EXISTS TO END.
// Mission Control's controls each re-derived their own enabled condition, and
// they disagreed with the scheduler. The header offered `Run · est $0.21` for
// tasks that were `todo` but sat behind a blocked prerequisite; `Retry blocked`
// reset EVERY blocked task regardless of why it blocked; `Return to Plan` set a
// status the phase function then ignored, so the button did nothing visible.
//
// The predicates were already written — in the scheduler, in `deriveJobPhase`,
// in the blocker text. They were just fragmented, so each surface was free to
// be wrong on its own. This module is where they live now. It creates no new
// state machine: it reads the same job and answers the questions the UI was
// answering badly.
//
// Pure. No store access, no side effects, no React.

import type { HubJob, HubTask } from './hub';
import { draftClearBlockers, planApprovalBlockers } from './hub';
import type { SayMode } from './hubThread';
import { ciFailureText } from './hubCiLane';

// ── §4.5 — typed blockers ──────────────────────────────────────────────────

/**
 * Why a task is blocked, as a fact rather than a sentence.
 *
 * ⚠️ UI MUST NOT PARSE PROSE TO DECIDE WHETHER RETRY IS VALID. A spend refusal
 * and a dropped connection both "failed", and exactly one of them is fixed by
 * trying again.
 */
export type BlockerClass =
  | 'spend-policy'        // the owner's ceiling refused it. NO request was sent.
  | 'source-staging'      // the contained copy is missing or drifted
  | 'worker-interrupted'  // transport/provider interruption — retryable
  | 'missing-capability'  // no eligible worker/model/config for this work
  | 'provider-file-limit' // provider rejected its runtime tree; repeating cannot resolve it
  | 'verification'        // a deterministic check failed; needs a scoped repair
  | 'plan-stale'          // the plan changed or was never approved
  | 'owner-stopped'       // the owner stopped this job
  | 'unknown';

export interface BlockerInfo {
  taskId: string;
  taskTitle: string;
  blockerClass: BlockerClass;
  reason: string;
  /** Whether plain "try it again" is a legitimate response. */
  retryable: boolean;
  /** The action that actually resolves this class, for the UI to offer. */
  resolution: 'retry' | 'budget' | 'team' | 'plan' | 'source' | 'repair' | 'reopen' | 'inspect';
  /** v6.8.8.5 session 2 (Gate R, R1): a verification blocker on the CI lane carries what failed on the CI Mac, in CI's words
   *  (the same text the repair turn and the thread are given). */
  ciSaid?: string;
  /** v6.8.8.12 Gate Z.0: a spend refusal because what the request could cost is not known. Raising the limit cannot resolve it. */
  unknownCost?: true;
}

/** v6.8.8.12 Gate Z.0: what a blocker is called where Ty reads it. Cause (job_my0piuiv_dl2p): a request refused because its cost
 *  was not known was called "Spend ceiling", with $4.84 left, and the button beside it raised the limit. */
const BLOCKER_LABEL: Record<BlockerClass, string> = {
  'spend-policy': 'Spend ceiling', 'source-staging': 'Source not staged', 'missing-capability': 'No eligible worker', verification: 'Verification failed',
  'plan-stale': 'Plan not approved', 'owner-stopped': 'Stopped by you', 'worker-interrupted': 'Worker interrupted', 'provider-file-limit': 'Provider file limit', unknown: 'Blocked',
};
export const UNKNOWN_COST_LABEL = 'Unpriced model / unknown cost';
export const blockerLabel = (b: Pick<BlockerInfo, 'blockerClass' | 'unknownCost'>): string => (b.unknownCost ? UNKNOWN_COST_LABEL : BLOCKER_LABEL[b.blockerClass]);

/** Classification order matters: the most specific evidence wins. */
export function classifyBlocker(task: HubTask, job: HubJob): BlockerInfo {
  const reason = task.blockedReason ?? task.note ?? 'This task is blocked.';
  const persisted = task.blockerClass;
  const base = { taskId: task.id, taskTitle: task.title, reason };

  /* A class persisted at the production boundary is authoritative — it was
     recorded by the code that knew what happened, not inferred from text. */
  const known: BlockerClass | undefined = persisted && persisted !== 'unknown' ? persisted : undefined;
  /* v6.8.3.3 #2 — records saved before the repair ceiling persisted its class still carry failureClass
     'verification' (spend halts use spend/role-budget classes), which outranks text inference. */
  const cls: BlockerClass = known ?? (task.failureClass === 'verification' ? 'verification' : inferBlockerClass(reason, job));

  switch (cls) {
    case 'provider-file-limit':
      return { ...base, blockerClass: cls, retryable: false, resolution: 'inspect' };
    case 'spend-policy':
      /* The record of the refusal decides; its sentence only for a task saved without one. */
      return (task.spendPolicy ? task.spendPolicy.kind === 'unknown-pricing' : /pric(?:e|ing) is unknown|unknown pric|cost is not known/i.test(reason))
        ? { ...base, blockerClass: cls, unknownCost: true, retryable: false, resolution: 'team' }
        : { ...base, blockerClass: cls, retryable: false, resolution: 'budget' };
    case 'source-staging':
      return { ...base, blockerClass: cls, retryable: false, resolution: 'source' };
    case 'missing-capability':
      return { ...base, blockerClass: cls, retryable: false, resolution: 'team' };
    case 'plan-stale':
      return { ...base, blockerClass: cls, retryable: false, resolution: 'plan' };
    case 'verification': {
      const f = job.codeJob?.change?.ciFailures;
      return { ...base, blockerClass: cls, retryable: false, resolution: 'repair', ...(f?.failed.length ? { ciSaid: ciFailureText(f) } : {}) };
    }
    case 'owner-stopped':
      return { ...base, blockerClass: cls, retryable: false, resolution: 'reopen' };
    case 'worker-interrupted':
      return { ...base, blockerClass: cls, retryable: true, resolution: 'retry' };
    default:
      /* Unknown is NOT retryable. Offering Retry for something nobody
         classified is how a blind global retry got written in the first place. */
      return { ...base, blockerClass: 'unknown', retryable: false, resolution: 'inspect' };
  }
}

/** Last-resort inference for blockers recorded before classes existed. */
function inferBlockerClass(reason: string, job: HubJob): BlockerClass {
  const r = reason.toLowerCase();
  if (/ceiling|budget|spend|would cost/.test(r)) return 'spend-policy';
  if (/stage|staging|contained copy|workspace|fingerprint/.test(r)) return 'source-staging';
  if (/not on the exact proven|no eligible|capability|no worker|model/.test(r)) return 'missing-capability';
  if (/verification|check failed|typecheck|npm run/.test(r)) return 'verification';
  if (/plan (is )?stale|approve/.test(r)) return 'plan-stale';
  if (job.ownerStoppedAt) return 'owner-stopped';
  if (/abort|interrupt|timeout|network|transport|429|5\d\d/.test(r)) return 'worker-interrupted';
  return 'unknown';
}

export function jobBlockers(job: HubJob): BlockerInfo[] {
  return job.tasks.filter(t => t.status === 'blocked').map(t => classifyBlocker(t, job));
}

// ── §4.4 — runnable tasks, by the scheduler's own rules ────────────────────

/**
 * ⚠️ `todo` IS NOT `runnable`.
 *
 * The header used to sum every `todo` task's estimate and offer to run them.
 * In the owner's tablature smoke, task 1 blocked and tasks 2–3 stayed `todo`
 * behind it — so the UI advertised `Run · est $0.21` for work that could not
 * start. A task is runnable only when every dependency has SETTLED.
 */
export function runnableTasks(job: HubJob): HubTask[] {
  const byId = new Map(job.tasks.map(t => [t.id, t]));
  const settled = (t: HubTask) => t.status === 'done';
  return job.tasks.filter(t => {
    if (t.status !== 'todo' || t.holdpoint) return false;
    return (t.dependsOn ?? []).every(depId => {
      const dep = byId.get(depId) ?? job.tasks.find(x => x.title === depId);
      /* A dependency that does not exist cannot block: the plan named
         something that is not on the board, which the plan gate catches. */
      return !dep || settled(dep);
    });
  });
}

/** Tasks that are `todo` but unreachable, and what stands in front of them. */
export function unreachableTasks(job: HubJob): HubTask[] {
  const runnable = new Set(runnableTasks(job).map(t => t.id));
  return job.tasks.filter(t => t.status === 'todo' && !runnable.has(t.id));
}

// ── §4.1/§4.8 — the available job actions ──────────────────────────────────

export type JobActionId =
  | 'plan' | 'retry-planning' | 'approve-run' | 'run'
  | 'stop' | 'reopen' | 'return-to-plan' | 'save-plan';

export interface JobActionState {
  /** May the control be offered at all? */
  available: boolean;
  /** May it be pressed? */
  enabled: boolean;
  /** Why not, when not. Shown as a title; never left blank on a dead control. */
  reason?: string;
}

export interface JobActions {
  run: JobActionState & { runnableCount: number };
  stop: JobActionState;
  reopen: JobActionState;
  returnToPlan: JobActionState;
  /** v6.6.6.4 Gate C — only for never-run drafts. */
  clearDraft: JobActionState;
  /** v6.8.7.5 Gate 1 — the conversation commands (hubCommands.ts) read their availability here too. */
  go: JobActionState;
  revise: JobActionState;
  accept: JobActionState;
  sendBack: JobActionState;
  blockers: BlockerInfo[];
}

/** What is live right now. The screen and TAI pass the same facts; neither decides availability. */
export interface JobRuntime {
  running?: boolean; planning?: boolean; liveRequests?: number;
  /** Members inside a turn right now (hubThread.midTurnRoleIds). */
  midTurnRoleIds?: string[];
  /** Members answering an "Ask now" side turn right now. */
  sideAskRoleIds?: string[];
}

/**
 * §4.8 — every primary lifecycle control's real condition, in one place.
 *
 * A control that is `available` but not `enabled` must carry a `reason`. An
 * enabled control must correspond to a transition that actually happens —
 * "never leave an enabled button that silently does nothing".
 */
/**
 * v6.6.6.6 Gate H1 — does this job still have an OPEN execution lifecycle?
 * True when any task is unsettled (todo/doing/review/blocked) or a final review
 * is pending. A job whose every task is settled (done, with or without a
 * failed final outcome) has no open execution, whatever its status string.
 */
export function openExecution(job: Pick<HubJob, 'tasks' | 'finalReview' | 'status'>): boolean {
  if (job.status === 'running' || job.status === 'planning') return true;
  if (job.finalReview?.artifactIds.length) return true;
  return job.tasks.some(t => t.status === 'todo' || t.status === 'doing' || t.status === 'review' || t.status === 'blocked');
}

export function jobActions(job: HubJob | null, runtime: JobRuntime = {}): JobActions {
  const none: JobActionState = { available: false, enabled: false };
  if (!job) return { run: { ...none, runnableCount: 0 }, stop: none, reopen: none, returnToPlan: none, clearDraft: none, go: none, revise: none, accept: none, sendBack: none, blockers: [] };

  const busy = !!runtime.running || !!runtime.planning || job.status === 'running' || job.status === 'planning';
  const blockers = jobBlockers(job);
  const runnable = runnableTasks(job);
  const ownerStopped = !!job.ownerStoppedAt && job.status !== 'done';
  const schedulerPaused = job.status === 'stopped' && !ownerStopped;
  const hasPlan = job.tasks.length > 0;

  /* ── Run ────────────────────────────────────────────────────────────────
     Only when there is approved, unstale, reachable work. A stopped job never
     advertises Run until it is explicitly reopened. */
  const runBlocked = ownerStopped
    ? 'This job was stopped by you. Reopen it to make it runnable again.'
    : schedulerPaused && blockers.length
      ? 'Execution is paused behind a blocker. Resolve the blocker to continue.'
    : !job.consentAt
      ? 'This plan has not been approved yet.'
      : job.planStale
        ? 'The plan changed after approval. Save and approve it again.'
        : !runnable.length
          ? (blockers.length
            ? `No task can start: ${blockers.length} blocked task${blockers.length === 1 ? '' : 's'} stand${blockers.length === 1 ? 's' : ''} in front of the rest.`
            : 'There is no task left to run.')
          : undefined;
  const run = {
    available: !busy && hasPlan && job.status !== 'done' && !runBlocked,
    enabled: !busy && hasPlan && job.status !== 'done' && !runBlocked,
    reason: runBlocked,
    runnableCount: runnable.length,
  };

  /* ── Stop ───────────────────────────────────────────────────────────────
     §2.3 — available wherever stopping has meaning, not only while running. */
  /* v6.6.6.6 Gate H1 (owner correction) — Stop is driven ONLY by stoppable
     EXECUTION: a live controller/request (planning, running — including an
     in-flight closing-review turn) or approved, unstale, runnable work the
     scheduler will actually start. A Blocked job, a passive Review Required /
     Needs review job, a Paused job and a settled job have nothing executing,
     so no Stop is rendered for them. (The engine's owner-stop mechanism stays
     available to callers; this is what the UI may OFFER.) */
  const live = busy || (runtime.liveRequests ?? 0) > 0;
  const scheduledWork = !!job.consentAt && !job.planStale && !schedulerPaused && runnable.length > 0;
  const stoppable = !ownerStopped && job.status !== 'done' && (live || scheduledWork);
  const stop: JobActionState = {
    available: stoppable,
    enabled: stoppable,
    reason: stoppable ? undefined
      : ownerStopped ? 'You already stopped this job.'
      : 'Nothing is executing and no approved work is scheduled to run: there is nothing to stop.',
  };

  const reopen: JobActionState = {
    available: ownerStopped,
    enabled: ownerStopped,
    reason: ownerStopped ? undefined : 'This job was not stopped by you.',
  };

  /* ── Return to Plan ─────────────────────────────────────────────────────
     §2.2 — a real revision transition, so it is offered only where one is
     legal: there is a plan, nothing is in flight, and the job is not settled. */
  const canReturn = hasPlan && !busy && !job.ownerStoppedAt && job.status !== 'done';
  const returnToPlan: JobActionState = {
    available: hasPlan && job.status !== 'done',
    enabled: canReturn,
    reason: canReturn ? undefined : job.ownerStoppedAt ? 'Reopen the owner-stopped job before revising its plan.' : busy ? 'Stop the job before revising its plan.' : 'This job has no plan to return to.',
  };

  const clearReasons = draftClearBlockers(job);
  const clearDraft: JobActionState = clearReasons.length
    ? { available: false, enabled: false, reason: `Not a never-run draft: ${clearReasons.join('; ')}.` }
    : { available: true, enabled: !busy };

  /* ── Go ─────────────────────────────────────────────────────────────────
     Approve the plan shown and start it, or continue approved work. A stale
     plan is never approved from here: the approval would not be bound to what
     the owner saw (house rule 2). */
  const approved = !!job.consentAt && !job.planStale;
  const reviewOwed = hasPlan && job.tasks.every(t => t.status === 'done') && !job.finalReview;
  const approvalBlock = !approved && hasPlan && !job.planStale ? planApprovalBlockers(job)[0]?.message : undefined;
  const goBlocked = busy ? 'The job is already working.'
    : job.status === 'done' ? 'This job is complete.'
    : ownerStopped ? 'This job was stopped by you. Reopen it first.'
    : !hasPlan ? 'There is no plan to approve yet.'
    : job.planStale ? 'The plan changed. Save it or plan again before you approve.'
    : approvalBlock ? approvalBlock
    : approved && !runnable.length && !reviewOwed ? (run.reason ?? 'There is no task left to run.')
    : undefined;
  const go: JobActionState = { available: hasPlan && job.status !== 'done', enabled: !goBlocked, reason: goBlocked };

  const reviseBlocked = busy ? 'Stop the job before revising its plan.'
    : job.status === 'done' ? 'This job is complete; chain a new job instead.'
    : job.ownerStoppedAt ? 'Reopen the owner-stopped job before revising its plan.'
    : undefined;
  const revise: JobActionState = { available: job.status !== 'done', enabled: !reviseBlocked, reason: reviseBlocked };

  const awaiting = (job.finalReview?.artifactIds.length ?? 0) > 0;
  const decideBlocked = !awaiting ? 'Nothing is waiting for your decision.' : busy ? 'The job is still working.' : undefined;
  const accept: JobActionState = { available: awaiting, enabled: !decideBlocked, reason: decideBlocked };
  const sendBack: JobActionState = { available: awaiting, enabled: !decideBlocked, reason: decideBlocked };
  return { run, stop, reopen, returnToPlan, clearDraft, go, revise, accept, sendBack, blockers };
}

/**
 * v6.8.7.5 Gate 1 — may the owner say this to this member, this way, right now?
 *
 * Steer needs a turn to ride. Ask needs the member NOT to be in one (a side turn
 * beside a live turn would be a second voice from the same seat). Send after
 * turn is always legal on a job that can still have a next turn.
 */
export function sayAction(job: HubJob | null, roleId: string, mode: SayMode, runtime: JobRuntime = {}): JobActionState {
  if (!job) return { available: false, enabled: false, reason: 'That job no longer exists.' };
  const role = job.roles.find(r => r.id === roleId);
  if (!role) return { available: false, enabled: false, reason: 'That member is not on this crew.' };
  const midTurn = !!runtime.midTurnRoleIds?.includes(roleId);
  const off = (reason: string): JobActionState => ({ available: true, enabled: false, reason });
  if (mode === 'steer') return midTurn ? { available: true, enabled: true } : off(`${role.name} is not working right now. Use Send after turn, or Ask now.`);
  if (mode === 'ask') {
    if (midTurn) return off(`${role.name} is mid-turn. Steer now, or send after the turn.`);
    if (runtime.sideAskRoleIds?.includes(roleId)) return off(`${role.name} is already answering a question.`);
    if (role.ceilingUsd > 0 && (job.spendByRole[roleId] ?? 0) >= role.ceilingUsd) return off(`${role.name} is at its spending limit.`);
    return { available: true, enabled: true };
  }
  if (job.status === 'done') return off('This job is complete: there is no next turn. Use Ask now.');
  return { available: true, enabled: true };
}

/** §4.4 — the honest label for the primary continuation control. */
export function runActionLabel(actions: JobActions, estimate: (tasks: number) => string): string {
  if (!actions.run.available) {
    const first = actions.blockers[0];
    return first ? `Resolve ${actions.blockers.length} blocked task${actions.blockers.length === 1 ? '' : 's'}` : 'Run';
  }
  return `▶ Run ${actions.run.runnableCount} task${actions.run.runnableCount === 1 ? '' : 's'} · est ${estimate(actions.run.runnableCount)}`;
}
