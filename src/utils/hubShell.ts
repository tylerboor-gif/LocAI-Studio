// ── hubShell.ts (v6.8.7.5 Gate 3) — THE SHELL'S WORDS AND ITS ONE NEXT STEP ───
//
// Pure functions the Hub's shell renders from:
//   jobStatusSentence  — the header's status sentence (what the old Outcome card said, for every phase)
//   jobSettingsSummary — the one-line summary of the "Job settings" sheet ("Advisory · target $2 · one at a time · review at the end")
//   primaryAction      — the single next step in the header (Go, Stop, Review, Accept, …); everything else is in "More"
//   moreActions        — what the "More" sheet offers, each with its reason when it cannot be pressed
//   needsYou           — the "Needs you" strip across all jobs, from holds and phases (no store of its own)
//   hostLines          — the artifact viewer's "Host" line: the last runtime receipts in plain words
//
// Availability always comes from `jobActions` (hubJobActions.ts); nothing here decides what is allowed.

import type { HubJob, JobPhase } from './hub';
import type { JobActions } from './hubJobActions';
import { runnableTasks } from './hubJobActions';
import { waitingOnOwner } from './hubThread';
import { ownerStops } from './hubStops';
import { spendLine } from './hubJobLimits';
import { noChangeTask, isCiLaneJob, publishingEnded } from './hubCiLane';
import { reviewPolicyOf } from './hubLifecycle';
import { fmtUsd } from './hubCost';
import type { RuntimeReceipt } from './artifactRuntimeHost';
import {
  planApprovalBlockers, preflightHubJob, canPlanDirectly, planRange, reviewNextAction, jobArtifactRecords, jobReviewRecords,
  isHistoricalJob, jobHasExecuted,
} from './hub';
import { effectiveChecks } from './hubLifecycle';
import { canArchiveJob } from './hubMissionControl';
import { jobSpendTruth, spendTruthLabel } from './hubSpendTruth';
import type { ChatProject } from './projectChat';
import { decisionTask, verificationDecision, repairingNow, type VerificationDecision } from './hubNextStep';

// ── The header's status sentence ─────────────────────────────────────────────
export interface StatusFacts {
  /** Results recorded for this job, how many passed verification and how many you accepted. */
  results?: { total: number; verified: number; accepted: number };
  /** The spend label the scoreboard shows ("$0.12", "≥ $0.10 known"), when anything was spent. */
  spend?: string;
  /** Members waiting on an answer from you. */
  questions?: number;
  blocked?: number;
}

const PHASE_WORDS: Record<JobPhase, string> = {
  draft: 'Draft · not planned yet',
  team: 'Crew ready · not planned yet',
  planning: 'The Lead is planning',
  'awaiting-approval': 'Plan ready · waiting for your Go',
  running: 'Working',
  'needs-review': 'Waiting for your decision',
  'review-required': 'The Lead says it is not done · your call',
  blocked: 'Blocked',
  complete: 'Complete',
  stopped: 'Stopped',
  recovering: 'Recovering',
  'waiting-authority': 'Waiting for your permission',
  'waiting-owner': 'Waiting on you',
  'waiting-provider-setup': 'Waiting for a provider to be set up',
  'waiting-spend': 'Waiting for spending room',
  'paused-safely': 'Paused safely',
  'blocked-product-defect': 'Blocked by a LocAI defect',
};

export function jobStatusSentence(job: Pick<HubJob, 'tasks' | 'objectiveDisposition' | 'ownerStoppedAt'> & { settings?: HubJob['settings'] }, phase: JobPhase, facts: StatusFacts = {}): string {
  const parts: string[] = [];
  let head = job.objectiveDisposition === 'rejected' ? 'Rejected' : PHASE_WORDS[phase] ?? phase;
  if (phase === 'stopped' && job.ownerStoppedAt) head = 'Stopped by you';
  if (phase === 'running') {
    const planned = job.tasks.filter(t => !t.repairOfTaskId);
    head = `Working · ${planned.filter(t => t.status === 'done').length} of ${planned.length} task${planned.length === 1 ? '' : 's'} done`;
    /* v6.8.8.5 session 2 (Gate R, R3): while the Hub repairs on its own it says so, with the count. */
    const r = repairingNow({ tasks: job.tasks, settings: job.settings ?? {} as HubJob['settings'] });
    if (r) head = `Repairing on its own · repair ${r.generation} of ${r.of} of “${r.title}”`;
  }
  if (phase === 'blocked' && facts.blocked) head = `Blocked · ${facts.blocked} task${facts.blocked === 1 ? '' : 's'}`;
  parts.push(head);
  if (facts.questions) parts.push(`${facts.questions} question${facts.questions === 1 ? '' : 's'} for you`);
  if (facts.results?.total) parts.push(`${facts.results.verified}/${facts.results.total} verified · ${facts.results.accepted} accepted`);
  if (facts.spend) parts.push(facts.spend);
  return parts.join(' · ');
}

// ── The Job settings summary ─────────────────────────────────────────────────
const REVIEW_WORDS = { 'final-output': 'review at the end', 'every-task': 'review every task', off: 'no review' } as const;

/** The settings summary. Advisory or Hard stop is what the broker enforces (spendingAuthority), not a guess. */
export function jobSettingsSummary(job: Pick<HubJob, 'settings'>): string {
  const settings = job.settings;
  const parallel = Math.max(1, settings.maxParallel || 1);
  /* v6.8.8.5 Gate L (L1): the same true sentence as the sheet and the Settings row (hubJobLimits.spendLine). */
  return [
    spendLine(job),
    parallel === 1 ? 'one at a time' : `${parallel} at once`,
    REVIEW_WORDS[reviewPolicyOf(settings)],
  ].join(' · ');
}

// ── The one next step ────────────────────────────────────────────────────────
export type PrimaryKind =
  | 'stop' | 'cancel-planning' | 'reopen' | 'save-plan' | 'plan-again'
  | 'go' | 'run' | 'run-blocked' | 'renew-grant' | 'resolve-stop' | 'decide' | 'review-task' | 'accept-task' | 'review-result' | 'accept-result' | 'open-result' | 'plan';

export interface PrimaryAction { kind: PrimaryKind; enabled: boolean; reason?: string; taskId?: string }

export interface PrimaryContext {
  running: boolean; planning: boolean; phase: JobPhase;
  /** reviewNextAction(job) — the task waiting for your review, if any. */
  review: { kind: string; taskId: string } | null;
  /** An approval blocker message, if Go is blocked. */
  approvalBlocked?: string;
  /** A result record exists for this job, and whether it is open on screen. */
  hasResult: boolean; resultOpen: boolean;
  /** Planning is possible (a Lead, or a single role) and nothing in preflight blocks it. */
  planBlocked?: string;
}

/**
 * The single next step for the header. The order follows what the owner must do first: a live job can only be stopped;
 * a stopped one reopened; an edited plan saved; a plan approved; approved work run; a result judged.
 */
export function primaryAction(job: HubJob, actions: JobActions, c: PrimaryContext): PrimaryAction | null {
  if (c.planning) return { kind: 'cancel-planning', enabled: true };
  if (c.running) return { kind: 'stop', enabled: actions.stop.enabled, reason: actions.stop.reason };
  if (actions.reopen.available) return { kind: 'reopen', enabled: actions.reopen.enabled, reason: actions.reopen.reason };
  if (job.planStale && job.tasks.length) return { kind: 'save-plan', enabled: true };
  if (job.planStale) return { kind: 'plan-again', enabled: !c.planBlocked, reason: c.planBlocked };
  if (c.phase === 'awaiting-approval') return { kind: 'go', enabled: actions.go.enabled && !c.approvalBlocked, reason: c.approvalBlocked ?? actions.go.reason };
  /* v6.8.8.5 Gate L (L4) — a job stopped for the owner says why and offers its choices; it never reads "Nothing to run". */
  const stop = ownerStops(job)[0];
  if (stop && job.consentAt && job.status !== 'done') return { kind: 'resolve-stop', enabled: true, taskId: stop.taskId, reason: stop.text };
  /* v6.8.8.5 session 3 (Gate 0.5): an open job whose publishing grant ended renews it before anything else can run. */
  const ended = job.consentAt && job.status !== 'done' && isCiLaneJob(job) ? publishingEnded(job) : null;
  if (ended) return { kind: 'renew-grant', enabled: true, reason: ended };
  if (job.consentAt && job.status !== 'done' && job.tasks.some(t => t.status === 'todo')) {
    return actions.run.available
      ? { kind: 'run', enabled: actions.go.enabled, reason: actions.go.reason }
      : { kind: 'run-blocked', enabled: false, reason: actions.run.reason };
  }
  /* Gate 3b — checks failed and the job is paused on your call: the step is "Decide" (the thread's decision card). */
  if (job.status !== 'done' && c.review?.kind === 'review-verification') return { kind: 'decide', enabled: true, taskId: c.review.taskId };
  if (job.status !== 'done' && c.review) return { kind: c.review.kind === 'accept' ? 'accept-task' : 'review-task', enabled: true, taskId: c.review.taskId };
  if (actions.accept.available) return c.resultOpen || !c.hasResult
    ? { kind: 'accept-result', enabled: actions.accept.enabled, reason: actions.accept.reason }
    : { kind: 'review-result', enabled: true };
  if (c.hasResult) return c.resultOpen ? null : { kind: 'open-result', enabled: true };
  if (job.status === 'done') return null;
  /* v6.8.8.5 session 3 (Gate 0.3): a job with an approved plan never offers "Plan" (a new paid plan); if nothing above
     applies, the step says why it cannot continue. */
  if (job.consentAt && job.tasks.length) return { kind: 'run-blocked', enabled: false, reason: actions.run.reason ?? 'Nothing is waiting to run.' };
  /* v6.8.8.12 Gate Z.0: a job that has a plan waits for Go on that plan, whatever else its phase says (blocked, stopped). It used
     to fall through to "Plan", a new paid plan in place of the one it has; planning again is in "More". */
  if (job.tasks.length) return { kind: 'go', enabled: actions.go.enabled && !c.approvalBlocked, reason: c.approvalBlocked ?? actions.go.reason };
  return { kind: 'plan', enabled: !c.planBlocked, reason: c.planBlocked };
}

/** How many tasks the Run step would start (the label quotes the same dependency rules the scheduler uses). */
export function runnableEstimate(job: HubJob): { count: number; label: string } {
  const runnable = runnableTasks(job);
  const total = runnable.reduce((sum, t) => sum + (t.estimateUsd ?? Number.NaN), 0);
  return { count: runnable.length, label: Number.isFinite(total) && total > 0 ? fmtUsd(total) : 'Estimate pending' };
}

// ── The "More" sheet ─────────────────────────────────────────────────────────
export type MoreId =
  | 'stop-scheduled' | 'regenerate' | 'verify-saved' | 'send-back' | 'revise-setup' | 'revise-plan' | 'start-over'
  | 'discard-draft' | 'chain' | 'diagnostics' | 'archive' | 'unarchive' | 'lead-review' | 'team';

export interface MoreItem { id: MoreId; enabled: boolean; reason?: string }

export interface MoreContext {
  running: boolean; planning: boolean; neverRun: boolean; historical: boolean; canArchive: boolean;
  primary: PrimaryKind | null;
  /** The task a "Verify saved output" would re-check, when the review step is a verification. */
  verifyTaskId?: string;
  anyAccepted: boolean;
}

export function moreActions(job: HubJob, actions: JobActions, c: MoreContext): MoreItem[] {
  const out: MoreItem[] = [];
  const settled = !c.running && !c.planning;
  if (settled && actions.stop.available) out.push({ id: 'stop-scheduled', enabled: true });
  if (c.primary === 'save-plan') out.push({ id: 'regenerate', enabled: true });
  if (c.verifyTaskId) out.push({ id: 'verify-saved', enabled: true });
  if (actions.sendBack.available) out.push({ id: 'send-back', enabled: actions.sendBack.enabled, reason: actions.sendBack.reason });
  if (settled && job.status !== 'done' && job.tasks.length > 0) {
    const reason = job.ownerStoppedAt ? 'Reopen before revising this job' : undefined;
    out.push({ id: 'revise-setup', enabled: !reason, reason }, { id: 'revise-plan', enabled: !reason, reason });
  }
  if (c.neverRun && job.tasks.length > 0) out.push({ id: 'start-over', enabled: true });
  if (actions.clearDraft.available) out.push({ id: 'discard-draft', enabled: actions.clearDraft.enabled, reason: actions.clearDraft.reason });
  if (settled && (job.status === 'done' || c.historical || c.anyAccepted)) out.push({ id: 'chain', enabled: true });
  if (job.summary) out.push({ id: 'lead-review', enabled: true });
  /* Gate 4 — Team is a sheet (the tab is gone); it is always reachable from here. */
  if (job.roles.length) out.push({ id: 'team', enabled: true });
  out.push({ id: 'diagnostics', enabled: true });
  if (job.archivedAt) out.push({ id: 'unarchive', enabled: true });
  else if (c.canArchive && job.status !== 'running') out.push({ id: 'archive', enabled: true });
  return out;
}

// ── "Needs you" across all jobs ──────────────────────────────────────────────
export type NeedKind = 'question' | 'stop' | 'grant' | 'blocked' | 'plan' | 'decision' | 'no-change' | 'result';
export interface NeedItem { jobId: string; jobName: string; kind: NeedKind; count: number; /** v6.8.8.5 session 4 (Gate 0.5): the task "Show me" opens, where there is one. */ taskId?: string }

const RESULT_PHASES: ReadonlySet<JobPhase> = new Set(['needs-review', 'review-required']);

/** Questions waiting, plans waiting for Go, results waiting for judgement. Derived from holds and phases only. */
export function needsYou(jobs: readonly HubJob[], phaseOf: (job: HubJob) => JobPhase): NeedItem[] {
  const out: NeedItem[] = [];
  for (const job of jobs) {
    if (job.archivedAt) continue;
    /* v6.8.8.5 Gate L (L4) — a question is a question; a task held for the owner is a stop (hubStops), said as one. */
    const questions = waitingOnOwner(job).questions.length;
    if (questions) out.push({ jobId: job.id, jobName: job.name, kind: 'question', count: questions });
    const stops = job.consentAt ? ownerStops(job).length : 0;
    if (stops) out.push({ jobId: job.id, jobName: job.name, kind: 'stop', count: stops, taskId: ownerStops(job)[0]?.taskId });
    const phase = phaseOf(job);
    /* v6.8.8.5 session 3 (Gate U). Cause (the Gate U tests): a job whose publishing grant ended, and a job whose tasks are
       blocked, wait on Ty as a stop does, but neither had a "Needs you" pill, so the sentence saying why (rowSentences)
       had no popover to sit in and lived only in the button's hover text. Each is now one. */
    if (!stops && job.consentAt && job.status !== 'done' && isCiLaneJob(job) && publishingEnded(job)) out.push({ jobId: job.id, jobName: job.name, kind: 'grant', count: 1 });
    else if (!stops && phase === 'blocked' && job.consentAt && job.status !== 'done') out.push({ jobId: job.id, jobName: job.name, kind: 'blocked', count: Math.max(1, job.tasks.filter(t => t.status === 'blocked').length) });
    if (phase === 'awaiting-approval' && !job.planStale && !job.consentAt && job.tasks.length) out.push({ jobId: job.id, jobName: job.name, kind: 'plan', count: 1 });
    /* v6.8.8.5 Gate L (L5): a writer that made no change is said as that, not as failed checks. */
    if (decisionTask(job, phase === 'running')) { out.push({ jobId: job.id, jobName: job.name, kind: noChangeTask(job) ? 'no-change' : 'decision', count: 1 }); continue; }
    if (RESULT_PHASES.has(phase) && (job.finalReview?.artifactIds.length || job.tasks.some(t => t.status === 'review') || phase === 'review-required')) {
      out.push({ jobId: job.id, jobName: job.name, kind: 'result', count: Math.max(1, job.finalReview?.artifactIds.length ?? 0, job.tasks.filter(t => t.status === 'review').length), taskId: job.tasks.find(t => t.status === 'review')?.id });
    }
  }
  const order: Record<NeedKind, number> = { question: 0, stop: 1, grant: 1, blocked: 1, plan: 2, decision: 3, 'no-change': 3, result: 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

// ── The Host line ────────────────────────────────────────────────────────────
const ASKED: Record<string, string> = {
  'state.read': 'read its saved state', 'state.write': 'save its state', 'model.invoke': 'call a model',
  'tool.invoke': 'use a tool', 'file.read': 'read a file',
};
const CODE_WORDS: Record<string, string> = {
  undeclared: 'not declared in the artifact’s runtime file',
  'permission-denied': 'you said no',
  'model-not-allowed': 'that model is not allowed',
  'model-unavailable': 'that model is not available',
  'spend-policy': 'over the spending limit',
  'call-limit': 'over the call limit',
  'grant-revoked': 'permission was revoked',
  'tool-unavailable': 'that tool is not available',
  'file-outside-scope': 'that file is outside the job',
  'unknown-capability': 'LocAI does not offer that',
  'malformed-request': 'the request was malformed',
  'revision-not-authorized': 'this revision is not authorised',
  'runtime-session-invalid': 'the page’s session had ended',
  timeout: 'it took too long',
  cancelled: 'it was cancelled',
  'provider-failed': 'the provider failed',
};

export interface HostLine {
  capability: string; target?: string;
  /** The receipt's last state (completed, denied, failed, …). */
  state: string;
  /** The host's outcome code, when it refused or failed. */
  code?: string;
  words: string;
}

/** The last runtime receipts, newest first, in plain words. */
export function hostLines(receipts: readonly RuntimeReceipt[], limit = 3): HostLine[] {
  return [...receipts].sort((a, b) => b.startedAt - a.startedAt).slice(0, limit).map(r => {
    const state = r.states.at(-1)?.state ?? 'requested';
    const code = r.error?.code ?? (r.permission?.decision === 'denied' ? 'permission-denied' : undefined);
    const asked = ASKED[r.capability] ?? r.capability;
    const outcome = state === 'completed' ? 'done'
      : code ? `${state === 'denied' ? 'refused' : state}: ${CODE_WORDS[code] ?? code}`
      : state;
    return { capability: r.capability, target: r.target, state, code, words: `The page asked to ${asked}${r.target ? ` (${r.target})` : ''} · ${outcome}` };
  });
}

// ── Everything the header needs, in one call (HubWorkspace calls this; it decides nothing itself) ──

export interface JobShell {
  primary: PrimaryAction | null;
  more: MoreItem[];
  sentence: string;
  summary: string;
  /** The result the Review / Accept step is about. */
  resultArtifactId?: string;
  labels: {
    fullSend: string; approvalBlockers: number; runnable: { count: number; label: string }; planRange: { low: number; high: number };
    noLead: boolean; direct: boolean; blockers: number; reviewLabel?: string; reviewTitle?: string; resumed: boolean;
  };
  verifyTaskId?: string;
  /** Gate 3b — the job is paused on a verification decision. */
  decision: VerificationDecision | null;
}

export function jobShell(job: HubJob, project: ChatProject | null, actions: JobActions, rt: { running: boolean; planning: boolean; phase: JobPhase; openArtifactId: string | null; contextArtifactId?: string | null }): JobShell {
  const records = jobArtifactRecords(job);
  const review = reviewNextAction(job);
  const reviewTask = review ? job.tasks.find(t => t.id === review.taskId) : undefined;
  const verifyTaskId = review?.kind === 'review-verification' && reviewTask && effectiveChecks(job, reviewTask).length > 0 ? review.taskId : undefined;
  const blockers = rt.phase === 'awaiting-approval' ? planApprovalBlockers(job) : [];
  const direct = canPlanDirectly(job);
  const noLead = !direct && !job.roles.some(r => r.kind === 'lead');
  const preflight = preflightHubJob(job, project);
  const planBlocked = noLead ? 'More than one role and no Lead: press ◆ Lead on the role that should assign the work.'
    : preflight.length ? `Local preflight: ${preflight[0].message}` : undefined;
  const resultArtifactId = rt.openArtifactId ?? (rt.contextArtifactId && records.some(r => r.id === rt.contextArtifactId) ? rt.contextArtifactId : undefined) ?? job.finalReview?.artifactIds[0] ?? records[0]?.id;
  const primary = primaryAction(job, actions, {
    running: rt.running, planning: rt.planning, phase: rt.phase, review,
    approvalBlocked: blockers.length ? blockers.map(b => b.message).join(' ') : undefined,
    hasResult: records.length > 0, resultOpen: !!rt.openArtifactId, planBlocked,
  });
  const more = moreActions(job, actions, {
    running: rt.running, planning: rt.planning, historical: isHistoricalJob(job), canArchive: canArchiveJob(job),
    neverRun: !rt.running && !rt.planning && !jobHasExecuted(job), primary: primary?.kind ?? null, verifyTaskId,
    anyAccepted: records.some(r => r.acceptance === 'accepted'),
  });
  const reviewRecords = jobReviewRecords(job);
  const truth = jobSpendTruth(job);
  const fs = job.settings.fullSend && !job.settings.fullSend.disarmedAt ? job.settings.fullSend : undefined;
  const decision = verificationDecision(job, { busy: rt.running || rt.planning });
  const sentence = jobStatusSentence(job, rt.phase, {
      results: reviewRecords.length ? { total: reviewRecords.length, verified: reviewRecords.filter(r => r.verification === 'pass').length, accepted: reviewRecords.filter(r => r.acceptance === 'accepted').length } : undefined,
      spend: job.totalUsd || truth.unresolved ? spendTruthLabel(truth) : undefined,
      questions: waitingOnOwner(job).questions.length,
      blocked: job.tasks.filter(t => t.status === 'blocked').length,
    });
  return {
    primary, more, verifyTaskId, resultArtifactId, decision,
    sentence: decision && !rt.running && !rt.planning ? `Waiting for your decision · ${decision.sentence}` : sentence,
    summary: jobSettingsSummary(job),
    labels: {
      fullSend: fs ? (fs.uncapped ? ' · 🤘 Full Send (no hard stop)' : ' · 🤘 Full Send') : '',
      approvalBlockers: blockers.length, runnable: runnableEstimate(job), planRange: planRange(job), noLead, direct,
      blockers: actions.blockers.length, reviewLabel: review?.label, reviewTitle: review?.title,
      resumed: job.status === 'stopped' && !job.ownerStoppedAt,
    },
  };
}
