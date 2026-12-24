// ── hubMissionControl.ts (v6.6.2) — THE HUMAN-MACHINE CONTRACT AROUND THE HUB ─
//
// v6.6.1 proved the factory. This module owns the owner-facing lifecycle that
// surrounds it, without touching the state machine:
//
//   · New Job is an explicit selection state (not "no active job").
//   · Save Plan is local and deterministic; Regenerate with Lead is separate.
//   · Executed jobs are archived, never scratch-deleted; telemetry is untouched.
//   · Create revision / Chain a job make NEW linked executions; history is immutable.
//   · The plan graph (levels, forks, producer, verifiers, repairs) is derived here.

import {
  getJobs, setJobs, patchJob, logJob, emitHubEvent, newJob, planFingerprint, refreshEstimate,
  validateTaskDependencies, designateArtifactProducer, jobHasExecuted, isJobBusy, chainedGoal,
  deriveJobPhase, isJobRunning, isJobPlanning, jobArtifactRecords, isHistoricalJob, classifyPlanDelta, planSemanticBasis,
  type HubJob, type HubTask, type JobSettings,
} from './hub';
import { clearAttention } from './attention';
import { isRepairHelper, isVerifierTask, repairRootOf } from './hubLifecycle';
import { normalizeTaskExecutionIntent } from './executionEnvironment';

// ── Selection: New Job is a state ────────────────────────────────────────────

export interface MissionControlSelection {
  activeId: string;
  draftId: string | null;
  composing: boolean;
  /** Explicit New Job mode: hydration auto-select must not override it. */
  newJobMode: boolean;
  preRunStage: string | null;
  requestedTaskId: string | null;
  openArtifactId: string | null;
}

export const NEW_JOB_SELECTION: MissionControlSelection = {
  activeId: '', draftId: null, composing: true, newJobMode: true,
  preRunStage: null, requestedTaskId: null, openArtifactId: null,
};

/**
 * v6.8.8.12 session 2A (0.1) — what Mission Control shows after the open draft is discarded: the first job of the list that is
 * not itself a draft being set up by hand, or null, which means the "What do you want?" box. Before, all three Discard buttons
 * entered New Job mode, so discarding a draft left an empty "New job, set up by hand" open, and it was still there when Ty
 * came back to the Hub. Another draft is not opened: that would be the same form again.
 */
export function selectionAfterDiscard(jobs: HubJob[], discardedId: string | null, isHandDraft: (job: HubJob) => boolean): MissionControlSelection | null {
  const rail = groupJobsForRail(jobs.filter(j => j.id !== discardedId));
  const next = [...rail.active, ...rail.recent].find(j => !isHandDraft(j));
  return next ? { ...NEW_JOB_SELECTION, activeId: next.id, composing: false, newJobMode: false } : null;
}

/** Initial hydration may select the most recent ACTIVE job, never after an explicit New Job. */
export function hydrationSelection(jobs: HubJob[], sel: MissionControlSelection): string | null {
  if (sel.activeId || sel.newJobMode || sel.composing) return null;
  const visible = jobs.filter(j => !j.archivedAt);
  return visible.length ? visible[visible.length - 1].id : null;
}

// ── Rail grouping + archive ──────────────────────────────────────────────────

export interface RailGroups { active: HubJob[]; recent: HubJob[]; archive: HubJob[] }

export function groupJobsForRail(jobs: HubJob[]): RailGroups {
  const out: RailGroups = { active: [], recent: [], archive: [] };
  for (const j of [...jobs].reverse()) {
    if (j.archivedAt) { out.archive.push(j); continue; }
    const phase = deriveJobPhase(j, { running: isJobRunning(j.id), planning: isJobPlanning(j.id) });
    (phase === 'complete' ? out.recent : out.active).push(j);
  }
  out.archive.sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0));
  return out;
}

/** Re-exported: the authority lives in hub.ts (patchJob enforces it). */
export { isHistoricalJob };

export function canArchiveJob(job: HubJob): boolean {
  return !job.archivedAt && jobHasExecuted(job) && !isJobBusy(job.id);
}

/**
 * Archive an executed job. A navigation flag only: tasks, artifacts, spend,
 * verification, outcomes, events, ledger rows and telemetry are untouched.
 */
export function archiveJob(jobId: string): boolean {
  const job = getJobs().find(j => j.id === jobId);
  if (!job || !canArchiveJob(job)) return false;
  patchJob(jobId, { archivedAt: Date.now() });
  emitHubEvent(jobId, 'job.archived');
  logJob(jobId, { kind: 'info', text: 'Archived. Everything this job produced and recorded is kept.' });
  return true;
}

export function unarchiveJob(jobId: string): boolean {
  const job = getJobs().find(j => j.id === jobId);
  if (!job?.archivedAt) return false;
  patchJob(jobId, { archivedAt: undefined });
  emitHubEvent(jobId, 'job.unarchived');
  return true;
}

// ── Save Plan (local) ────────────────────────────────────────────────────────

export interface PlanProblem { taskIds: string[]; message: string }

/** Everything that makes the edited plan unrunnable, in owner language. */
export function planProblems(job: HubJob): PlanProblem[] {
  const out: PlanProblem[] = [];
  const ids = new Set<string>();
  for (const t of job.tasks) {
    if (!t.id) out.push({ taskIds: [], message: `"${t.title || 'Untitled task'}" has no id.` });
    else if (ids.has(t.id)) out.push({ taskIds: [t.id], message: `Two tasks share the id ${t.id}.` });
    ids.add(t.id);
    if (!t.title.trim()) out.push({ taskIds: [t.id], message: 'A task has no name.' });
    if (!job.roles.some(r => r.id === t.roleId)) out.push({ taskIds: [t.id], message: `"${t.title}" is assigned to a role that is no longer on the team.` });
  }
  for (const f of validateTaskDependencies(job.tasks)) {
    const names = f.taskIds.map(id => `"${job.tasks.find(t => t.id === id)?.title ?? id}"`);
    out.push({
      taskIds: f.taskIds,
      message: f.kind === 'cycle' ? `Dependency cycle: ${names.join(' → ')} → ${names[0]}. Untick one of these dependencies.`
        : f.kind === 'self' ? `${names[0]} waits for itself.`
        : `${names[0]} waits for a task that no longer exists.`,
    });
  }
  return out;
}

/**
 * SAVE PLAN — keep exactly what the owner edited. No provider call, no Lead,
 * no text replaced. Validates the graph, re-attaches producer/checks through
 * the same designation authority planJob uses, recomputes the estimate,
 * invalidates approval and returns the job to Approve.
 */
export function savePlanEdits(jobId: string, options?: { executionCorrectionTaskId: string }): { ok: boolean; problems: PlanProblem[]; needsReconcile?: { reasons: string[] } } {
  const job = getJobs().find(j => j.id === jobId);
  if (!job) return { ok: false, problems: [{ taskIds: [], message: 'Job not found.' }] };
  if (isJobBusy(jobId)) return { ok: false, problems: [{ taskIds: [], message: 'The job is busy. Stop it before saving plan edits.' }] };
  if (isHistoricalJob(job)) return { ok: false, problems: [{ taskIds: [], message: 'This job is completed history and cannot be edited. Create a revision or chain a job instead.' }] };
  if (!job.tasks.length) return { ok: false, problems: [{ taskIds: [], message: 'There is no plan to save yet — Plan with the Lead first.' }] };
  const problems = planProblems(job);
  if (problems.length) return { ok: false, problems };
  /* v6.7.9.2 §3.6 — Save Plan may not mark a semantically stale plan current. Deterministic, free
     execution-intent normalization applies first; a material change (goal / delivery / owner /
     dependency / execution / output) requires Save & reconcile so the Acceptance Contract, its
     source-blind scripts and the plan identity are rebuilt as one bundle. */
  const corrections: string[] = [];
  const tasks: HubTask[] = job.tasks.map(t => {
    const n = (!options || t.id === options.executionCorrectionTaskId) && t.executionRequirements ? normalizeTaskExecutionIntent({ title: t.title, requiredTools: t.requiredTools, executionRequirements: t.executionRequirements }) : undefined;
    if (n?.correction) corrections.push(n.correction);
    const base = { ...t, dependsOn: [...t.dependsOn], ...(t.checks ? { checks: [...t.checks] } : {}) };
    if (!n) return base;
    const { executionRequirements: _drop, ...rest } = base;
    return n.requirements ? { ...rest, executionRequirements: n.requirements } : rest;
  });
  const delta = classifyPlanDelta({ ...job, tasks });
  const currentBasis = planSemanticBasis({ ...job, tasks });
  const changedExecution = currentBasis.tasks.filter(t => job.planSemanticBasis?.tasks.find(b => b.id === t.id)?.execution !== t.execution);
  const correctionTask = tasks.find(t => t.id === options?.executionCorrectionTaskId);
  const acceptanceAffected = correctionTask?.executionRequirements?.packageInstall && job.acceptanceContract?.criteria.some(c => /build|install|dependenc/i.test(c.statement) && /offline|without.*network|no network/i.test(c.statement));
  // Only the deterministic normalization of this one task can bypass paid acceptance reconciliation.
  const safeCorrection = !!options && corrections.length > 0 && !!job.planSemanticBasis && job.acceptanceContract?.goal === job.goal && !acceptanceAffected && delta.kinds.every(k => k === 'execution') && changedExecution.every(t => t.id === options.executionCorrectionTaskId);
  if ((delta.semantic && !safeCorrection || acceptanceAffected) && (job.acceptanceContract || job.planSemanticBasis)) {
    // Keep the previous coherent bundle intact; the intent sheet owns semantic reconciliation.
    const reasons = acceptanceAffected ? [...delta.reasons, 'The package-build correction changes an offline acceptance requirement; reconcile its criteria and checks.'] : delta.reasons;
    return { ok: false, problems: [{ taskIds: [], message: `These edits change what the plan means (${reasons.slice(0, 3).join(' ')}). Save & reconcile updates success criteria and their checks with one planning turn.` }], needsReconcile: { reasons } };
  }
  const planned = tasks.filter(t => !isRepairHelper(t) && t.status !== 'done');
  if (planned.length) designateArtifactProducer(job, planned);
  const before = planFingerprint(job);
  /* Planning spend alone is not execution: a plan whose workers never started
     returns to Approve. A job whose workers ran keeps a resumable status. */
  const workRan = !!job.startedAt || job.tasks.some(t => !!t.startedAt || t.spendUsd > 0);
  patchJob(jobId, {
    tasks,
    ...(corrections.length ? { planWarnings: [...(job.planWarnings ?? []), ...corrections] } : {}),
    planSemanticBasis: planSemanticBasis({ ...job, tasks }),
    ...(options ? { planRevision: (job.planRevision ?? 0) + 1, acceptanceContract: job.acceptanceContract ? { ...job.acceptanceContract, approvedAt: undefined, approvedRevision: undefined } : undefined } : {}),
    status: workRan ? (job.status === 'done' || job.status === 'draft' ? 'stopped' : job.status) : 'planned',
    planStale: false,
    consentAt: undefined,
    approvedPlanFingerprint: undefined,
    approvedRevision: undefined,
  });
  refreshEstimate(jobId);
  const after = planFingerprint(getJobs().find(j => j.id === jobId)!);
  emitHubEvent(jobId, 'plan.saved', { reason: before === after ? 'unchanged' : 'edited' });
  logJob(jobId, { kind: 'info', text: 'Plan saved exactly as you edited it (no Lead call). Approve it to run.' });
  return { ok: true, problems: [] };
}

/**
 * v6.8.8.12 Gate Z.0 — another model on a seat whose work was refused before anything was sent (its spend check, or no eligible
 * worker). The task list is untouched, so nobody is paid to plan again: the seat's refused tasks go back to To do with what they
 * had read, the plan is saved as it stands (free), and the next step is Ty's Go. Go is still asked: his approval named the old
 * model. Cause (job_my0piuiv_dl2p): the swap left the task blocked, so the saved plan read as "Blocked", not as waiting for
 * approval, and the one step offered was "Plan · est $0.50".
 * False when this is not that case (the seat has no such task, the plan already has unsaved edits, the job is busy or history):
 * the caller edits as before.
 */
export function swapBlockedSeatModel(jobId: string, roleId: string, patch: Partial<HubJob['roles'][number]>): boolean {
  const job = getJobs().find(j => j.id === jobId), role = job?.roles.find(r => r.id === roleId);
  if (!job || !role || !patch.model || (patch.model === role.model && (patch.provider ?? role.provider) === role.provider)) return false;
  if (job.planStale || isJobBusy(jobId) || isHistoricalJob(job)) return false;
  const refused = job.tasks.filter(t => t.roleId === roleId && t.status === 'blocked' && (t.blockerClass === 'spend-policy' || t.blockerClass === 'missing-capability'));
  if (!refused.length) return false;
  const ids = new Set(refused.map(t => t.id));
  patchJob(jobId, j => ({
    roles: j.roles.map(r => r.id === roleId ? { ...r, ...patch } : r),
    tasks: j.tasks.map(t => ids.has(t.id) ? { ...t, status: 'todo' as const, blockerClass: undefined, blockedReason: undefined, spendPolicy: undefined, finalOutcome: undefined, finishedAt: undefined, note: `Seat changed to ${patch.model}; it continues from what it kept.` } : t),
    planStale: true, consentAt: undefined, status: 'draft' as const,
  }));
  clearAttention('hub', 'blocked');
  logJob(jobId, { kind: 'info', roleId, text: `${role.name} changed from ${role.model} to ${patch.model}. The plan is kept; ${refused.length} task${refused.length === 1 ? '' : 's'} wait${refused.length === 1 ? 's' : ''} for your Go.` });
  savePlanEdits(jobId);   // free; when it cannot be saved the plan stays "edited" and Save Plan says why
  refreshEstimate(jobId);
  return true;
}

// ── Follow-ups: Create revision / Chain a job ────────────────────────────────

export interface FollowUpRequest {
  kind: 'chain' | 'revision';
  objective: string;
  /** Required for a revision: the (accepted) artifact being revised. */
  artifactId?: string;
  name?: string;
}

/**
 * Create a NEW linked job from an executed one. The source job and its
 * artifacts are never modified. A revision names the source artifact's files
 * as sources (so the crew reads them) and continues its revision number; a
 * chain carries the previous summary/results and names the source's artifact
 * files when it is Project-backed.
 */
export function createFollowUpJob(sourceJobId: string, req: FollowUpRequest): HubJob | null {
  const source = getJobs().find(j => j.id === sourceJobId);
  if (!source || !jobHasExecuted(source) || isJobBusy(sourceJobId)) return null;
  const objective = req.objective.trim();
  if (!objective) return null;
  const records = jobArtifactRecords(source);
  const art = req.artifactId ? records.find(r => r.id === req.artifactId) : undefined;
  if (req.kind === 'revision' && !art) return null;
  const projectBacked = !!source.projectId && source.workspaceKind !== 'standalone';
  const files = art ? [...art.files] : projectBacked ? [...new Set(records.flatMap(r => r.files))] : [];
  const settings: Partial<JobSettings> = {
    ...source.settings,
    ...(files.length ? { sourcePolicy: 'named-sources' as const, namedSources: files, filesInScope: files } : {}),
  };
  const goal = art
    ? `${objective}\n\n--- Revise "${art.title}" r${art.revision} from the job "${source.name}" ---\n`
      + `Start from its current files (read them first): ${files.join(', ')}. Entry: ${art.entry}.\n`
      + `Keep what works; change what the objective asks for.\n\nOriginal goal:\n${source.goal}`
    : chainedGoal(source, objective);
  const job = newJob(req.name?.trim() || `${source.name} · ${req.kind === 'revision' ? `revision r${(art?.revision ?? 0) + 1}` : 'follow-up'}`, source.projectId, goal, settings);
  job.roles = source.roles.map(r => ({ ...r }));
  job.workspaceKind = source.workspaceKind;
  job.afterJobId = source.id;
  job.followUpKind = req.kind;
  if (req.kind === 'revision' && art) {
    job.presetName = source.presetName;
    job.revisionOf = { jobId: source.id, artifactId: art.id, revision: art.revision, title: art.title, files, entry: art.entry };
  }
  setJobs(prev => [...prev, job]);
  refreshEstimate(job.id);
  emitHubEvent(job.id, 'job.follow-up-created', { artifactId: art?.id, reason: `${req.kind} of ${source.id}` });
  logJob(source.id, { kind: 'info', text: `${req.kind === 'revision' ? 'Revision' : 'Follow-up'} job created: "${job.name}". This job is unchanged.` });
  return getJobs().find(j => j.id === job.id) ?? job;
}

/** Jobs that follow from this one (chain or revision). */
export function followUpsOf(jobId: string): HubJob[] {
  return getJobs().filter(j => j.afterJobId === jobId);
}

// ── Plan graph (DAG) ─────────────────────────────────────────────────────────

export type GraphRole = 'producer' | 'verifier' | 'repair' | 'task';
export interface GraphNode { task: HubTask; level: number; role: GraphRole; parallel: boolean; waitsOn: string[] }
export interface PlanGraph { levels: GraphNode[][]; problems: PlanProblem[]; linear: boolean }

/**
 * Longest-path levels. Tasks on the same level have no path between them and
 * may run in parallel. Cycles are reported and their members placed after the
 * valid graph so the board still draws.
 */
export function planGraph(job: HubJob): PlanGraph {
  const problems = planProblems(job);
  const byId = new Map(job.tasks.map(t => [t.id, t]));
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return -1;
    const t = byId.get(id);
    if (!t) return 0;
    visiting.add(id);
    let d = 0;
    const deps = isRepairHelper(t) ? [repairRootOf(t)] : t.dependsOn;
    for (const dep of deps) {
      if (!byId.has(dep)) continue;
      const x = depth(dep);
      if (x < 0) { visiting.delete(id); return -1; }
      d = Math.max(d, x + 1);
    }
    visiting.delete(id);
    memo.set(id, d);
    return d;
  };
  const nodes: GraphNode[] = [];
  let maxLevel = 0;
  for (const t of [...job.tasks].sort((a, b) => a.order - b.order)) {
    const d = depth(t.id);
    const level = d < 0 ? -1 : d;
    maxLevel = Math.max(maxLevel, level);
    nodes.push({
      task: t, level, parallel: false, waitsOn: t.dependsOn,
      role: isRepairHelper(t) ? 'repair' : t.artifactExpectation === 'interactive-web' ? 'producer' : isVerifierTask(job, t) ? 'verifier' : 'task',
    });
  }
  for (const n of nodes) if (n.level < 0) n.level = maxLevel + 1;
  const levels: GraphNode[][] = [];
  for (const n of nodes) (levels[n.level] ??= []).push(n);
  const compact = levels.filter(Boolean);
  for (const lvl of compact) {
    const primary = lvl.filter(n => n.role !== 'repair');
    if (primary.length > 1) for (const n of primary) n.parallel = true;
  }
  return { levels: compact, problems, linear: compact.every(l => l.filter(n => n.role !== 'repair').length <= 1) };
}
