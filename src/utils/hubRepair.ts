// ── hubRepair.ts (v6.5) — SCOPED REPAIR AFTER VERIFICATION FAILURE ───────────
// Limits apply to the repair ROOT, so repair-of-repair cannot reset the count.

import { getJobs, patchJob, invalidateDependents, updateArtifactState, artifactInputFiles, emitHubEvent, updateCodeChange, routeTasksForTurnPayload, assignmentCapabilityProblems, outputAuthorityFor, logJob, admitRepairUnderConsent, expectationOf, type HubTask, type TaskStatus } from './hub';
import { codeRepairEvidence, ciRepairEvidence } from './hubCodeJob';
import { ciFailureText, jobModelOutcomes } from './hubCiLane';
import { getTickets } from './tickets';
import { requestAttention } from './attention';
import { jobAttentionActive } from './hub';
/* v6.8.3.1 C-04 — attention means "execution stopped and you are needed to resume". A repair that cannot be queued
   while autonomous work continues is logged and left to the scheduler, which stops the job and asks the owner only
   when nothing else can proceed. */
export function attentionIfHalted(jobId: string, kind: Parameters<typeof requestAttention>[1], text: string): void {
  const job = getJobs().find(j => j.id === jobId);
  if (job && jobAttentionActive(job)) requestAttention('hub', kind, text);
}
import { classifyHubFailure } from './hubFailure';
import { getProjects } from './projectStore';
import { benchmarkForJob } from '../data/benchmarks';
import { benchmarkAdapterById } from './benchmarkAdapters';
import { causalUpstreamFor, isSpecialistEvidenceTask, type CausalUpstream } from './specialistEvidence';
export { classifyHubFailure };

export { DEFAULT_MAX_REPAIRS } from './hubRepairLimit';
import { DEFAULT_MAX_REPAIRS, repairsIn } from './hubRepairLimit';

export function repairRootId(task: HubTask): string {
  return task.repairRootTaskId ?? task.repairOfTaskId ?? task.id;
}

export function repairCount(jobId: string, taskId: string): number {
  const job = getJobs().find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return 0;
  const root = repairRootId(task);
  return job.tasks.filter(t => t.id !== root && repairRootId(t) === root).length;
}

/* v6.8.8.5 session 2 (Gate R, R2): a repair task carried the limit in force when it was queued (`maxRepairs: max`), and
   that copy outranked the job's limit, so raising Repairs never reached a lineage that had a repair. The owner's limit
   governs; only a planned (root) task's own limit is kept. */
export function repairCeiling(task: HubTask, jobMax?: number): number {
  return (task.repairOfTaskId ? undefined : task.maxRepairs) ?? jobMax ?? DEFAULT_MAX_REPAIRS;
}

export function requestScopedRepair(jobId: string, taskId: string): HubTask | null {
  const job = getJobs().find(j => j.id === jobId);
  const task = job?.tasks.find(t => t.id === taskId);
  if (!job || !task) return null;
  if (task.verification !== 'failed' && task.verification !== 'skipped') return null;
  const root = repairRootId(task);
  const used = repairCount(jobId, taskId);
  const max = repairCeiling(task, job.settings.maxRepairs);
  /* v6.8.8.5 session 2 (Gate R, R2): a repair already queued in this lineage is the repair; another is not queued. */
  const pending = repairsIn(job.tasks, task).queuedTask;
  if (pending) return job.tasks.find(t => t.id === pending.id) ?? null;
  if (used >= max) {
    patchJob(jobId, j => ({
      tasks: j.tasks.map(t => t.id === taskId ? {
        ...t,
        status: 'blocked' as TaskStatus,
        finalOutcome: 'blocked' as const,
        failureClass: 'verification',
        /* v6.8.3.3 #2 — persist the class at the boundary that knows it. Without it the text fallback matched
           "ceiling" and the Blocked pill called a verification halt a "Spend ceiling" and offered spend review. */
        blockerClass: 'verification' as const,
        note: `Repair ceiling reached (${used}/${max}) for lineage ${root}.`,
      } : t),
    }));
    if (job.status === 'stopped') requestAttention('hub', 'blocked', 'Repair ceiling reached');
    return null;
  }
  const failures = (task.checkResults ?? []).filter(r => !r.passed && !r.inconclusive);
  const project = getProjects().find(p => p.id === job.projectId);
  /* v6.6.1 — the repair sees the ASSEMBLED artifact (upstream ingredients
     included), not only the files the failing task happened to touch. */
  const names = [...new Set([
    ...(task.producedFiles ?? []), ...(task.repairFileNames ?? []),
    ...(task.artifactExpectation === 'interactive-web' || task.repairOfTaskId ? artifactInputFiles(job, taskId) : []),
  ])];
  const fileBlocks = names.map(name => {
    const file = project?.files.find(f => f.name === name);
    if (file) return `### ${name}\n${(file.text ?? '').slice(0, 8000)}`;
    return outputAuthorityFor(job) === 'job'
      ? `### ${name}\n(read the current file from the job workspace with read_file)`
      : `### ${name}\n(missing from Project)`;
  });
  const proposedRepair: HubTask = {
    id: `t_repair_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: `Verifier repair: ${(job.tasks.find(t => t.id === root)?.title ?? task.title).replace(/^(Verifier repair: )+/, "")} (attempt ${used + 1}/${max})`,
    /* v6.6.6.9 reissue B1 — specialist repair wording comes from the ACTIVE adapter. */
    detail: (isSpecialistEvidenceTask(task) ? benchmarkAdapterById(benchmarkForJob(job)?.id)?.repairDetail?.(task, failures) : null) ?? (job.codeJob ? [
      `Fix the failed verification of "${task.title}" in the contained copy without rewriting unrelated files.`,
      /* v6.8.8.5 session 2 (Gate R, R1): on the CI lane, the checks that failed on the CI Mac in CI's words. */
      (job.codeJob.change?.ciFailures?.failed.length
        ? ciRepairEvidence(job.codeJob.change, job.codeJob.change.ciFailures, getTickets().filter(t => (job.ticketIds ?? []).includes(t.id)).flatMap(t => t.acceptance), ciFailureText, jobModelOutcomes(job))
        : codeRepairEvidence(job.codeJob.change, getTickets().filter(t => (job.ticketIds ?? []).includes(t.id)).flatMap(t => t.acceptance))),
      /* v6.7.9.1 §0B.2 — a contained code repair receives the exact failed
         approved criteria too, not only script/ticket evidence. */
      ...(failures.some(f => f.kind === 'acceptance') ? [`Failed approved success criteria:\n${failures.filter(f => f.kind === 'acceptance').map(f => `- ${f.detail}`).join('\n')}`] : []),
    ].join('\n\n') : [
      `Fix the failed verification of "${task.title}" without rewriting unrelated files.`,
      `Artifact revision context: ${task.producedArtifactIds?.join(', ') || 'none yet'}.`,
      failures.length ? `Failing checks:\n${failures.map(f => `- ${f.detail}`).join('\n')}` : 'Verifier requested a repair.',
      fileBlocks.length ? `Authorized repair files:\n\n${fileBlocks.join('\n\n')}` : 'No artifact files were recorded on the parent task.',
    ].filter(Boolean).join('\n\n')),
    roleId: task.roleId,
    status: 'todo',
    dependsOn: [],
    createdBy: 'you',
    order: task.order + 0.01 * (used + 1),
    spendUsd: 0,
    checks: task.checks,
    inputArtifactIds: [...new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? []), ...(task.inputArtifactIds ?? [])])],
    /* v6.6.6.4 reissue — a repair starts having produced NOTHING. `repairFileNames`
       (read) and `writeScope` (write) say what it MAY touch; only a real
       write_file / edit_file call puts a name in `producedFiles`. Seeding it
       with the parent's files let a no-op repair look like it had delivered. */
    producedFiles: [],
    repairFileNames: [...names],
    artifactExpectation: task.artifactExpectation,
    /* v6.6.6.4 Gate H — the repair inherits the WHOLE obligation, not just the
       filename: same path, same shape, same output authority (stamped from the
       root if the root predates stamping), and a write scope limited to the
       files it was authorized to repair. It cannot satisfy the contract by
       writing the right name somewhere else, or by writing something else. */
    ...(expectationOf(task) ? { expectedArtifact: { ...expectationOf(task)!, authority: expectationOf(task)!.authority ?? outputAuthorityFor(job) } } : {}),
    /* Contained code jobs (Self-Heal/Self-Build) are NOT filename-scoped: a real
       code fix often touches files the failing task never wrote. They are
       contained by the staged copy, the canonical diff and owner review. */
    /* A task that owes a specific FILE is repaired on that file only — never on
       whatever it happened to write (a stray side-file must not enter scope).
       Multi-file deliverables (interactive web) keep the authorized file set. */
    ...(job.codeJob ? {} : { writeScope: expectationOf(task)?.kind === 'file' && expectationOf(task)!.path ? [expectationOf(task)!.path!] : [...names] }),
    /* v6.6.6.6 Gate A — a specialist repair is still a listen-only audio turn. */
    ...(task.requiresAudio ? { requiresAudio: true } : {}),
    ...(task.listenOnly ? { listenOnly: true } : {}),
    repairOrigin: 'verifier-repair',
    ...(task.ownerRevisionRequest ? { ownerRevisionRequest: task.ownerRevisionRequest } : {}),
    ...(task.repairsArtifactId ? { repairsArtifactId: task.repairsArtifactId } : {}),
    repairOfTaskId: taskId,
    repairRootTaskId: root,
    repairGeneration: used + 1,
    maxRepairs: max,
    attempts: 0,
    failureClass: 'verification',
  };
  if (task.ownerRevisionRequest) proposedRepair.detail = `Governing owner revision request: ${task.ownerRevisionRequest.note}\n\n${proposedRepair.detail}`;
  /* A repair is a new turn with a new payload. It never inherits a parent's
     model eligibility merely because it inherited that task's role. */
  const routed = routeTasksForTurnPayload(job, [proposedRepair]);
  const repair = routed.tasks[0];
  if (!repair) return null;
  const capabilityProblems = assignmentCapabilityProblems({ roles: job.roles, tasks: [repair] });
  if (capabilityProblems.length) {
    logJob(jobId, { kind: 'error', taskId, text: `Repair was not queued: ${capabilityProblems.join(' ')}` });
    attentionIfHalted(jobId, 'blocked', capabilityProblems[0]);
    return null;
  }
  /* v6.6.6.4 Gate G — a bounded repair under standing consent keeps the
     approval; the next Run must not report a plan the owner never edited as stale. */
  admitRepairUnderConsent(jobId, () => patchJob(jobId, j => ({
    tasks: [
      ...j.tasks.map(t => {
        /* v6.8.8.5 session 2 (Gate R, R2): an earlier repair of this lineage stopped at the old limit is superseded too
           (before, it stayed blocked at "Repair ceiling reached (2/2)" beside the new repair). */
        if (t.id !== taskId && t.status === 'blocked' && t.repairOfTaskId && repairRootId(t) === root && /Repair ceiling reached/.test(t.note ?? '')) return { ...t, status: 'done' as TaskStatus, finalOutcome: 'failed' as const, note: `Superseded by repair ${used + 1}/${max}.` };
        if (t.id !== taskId) return t;
        /* A failed repair helper is superseded by the next one; it must not sit
           in Review forever and hold the artifact out of owner review. */
        if (t.repairOfTaskId) return { ...t, status: 'done' as TaskStatus, finalOutcome: 'failed' as const, note: `Superseded by repair ${used + 1}/${max}.` };
        return { ...t, status: 'review' as TaskStatus, note: `Repair ${used + 1}/${max} queued.` };
      }),
      repair,
    ],
  })));
  if (job.codeJob?.change) updateCodeChange(jobId, c => ({ repairs: Math.max(c.repairs, used + 1) }));
  for (const warning of routed.warnings) logJob(jobId, { kind: 'info', taskId: repair.id, text: warning });
  for (const id of [...new Set([...(task.producedArtifactIds ?? []), ...(task.verifiedArtifactIds ?? [])])]) {
    updateArtifactState(job.projectId, id, { verification: 'repair-requested' });
    emitHubEvent(jobId, 'artifact.repair-requested', { taskId, artifactId: id, reason: `repair ${used + 1}/${max}` });
  }
  return repair;
}

/**
 * v6.6.6.6 Gate A1 — repair the CAUSE, not the symptom.
 *
 * A failed downstream task is inspected with its dependency results. When a
 * dependency is empty or non-substantive (the v6.6.6.5 Tablature smoke: an
 * audio preamble), that dependency is marked failed and repaired first, and the
 * downstream work it invalidated is reset to rerun on the new evidence. The
 * downstream task is NOT repaired and its repair count does not grow — it never
 * had what it needed. When the upstream lineage is out of repairs, the
 * downstream task stops honestly as blocked; there is no fallback to retrying
 * the writer.
 */
export function requestCausalRepair(jobId: string, taskId: string): { repair: HubTask | null; upstream?: CausalUpstream } {
  const job = getJobs().find(j => j.id === jobId);
  const failed = job?.tasks.find(t => t.id === taskId);
  if (!job || !failed) return { repair: null };
  const upstream = causalUpstreamFor(job, taskId);
  if (!upstream) return { repair: requestScopedRepair(jobId, taskId) };

  const up = job.tasks.find(t => t.id === upstream.taskId)!;
  patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === up.id ? {
    ...t, status: 'review' as TaskStatus, verification: 'failed' as const, finalOutcome: undefined,
    checkResults: [{ kind: isSpecialistEvidenceTask(t) ? 'specialist-evidence' as const : 'artifact' as const, passed: false, target: 'dependency evidence', detail: upstream.detail }],
    note: `Causal repair: "${failed.title}" failed because this task gave no usable evidence.`,
  } : t) }));
  const repair = requestScopedRepair(jobId, up.id);
  const rootId = repairRootId(failed);
  if (!repair) {
    patchJob(jobId, j => ({ tasks: j.tasks.map(t => t.id === failed.id ? {
      ...t, status: 'blocked' as TaskStatus, finalOutcome: 'blocked' as const, failureClass: 'upstream-evidence',
      note: `Blocked: its input "${upstream.title}" has no usable evidence and that task is out of repairs. "${failed.title}" is not retried without evidence.`,
    } : t) }));
    logJob(jobId, { kind: 'error', taskId: failed.id, text: `"${failed.title}" failed for lack of evidence from "${upstream.title}", which is out of repairs. Stopping honestly.` });
    attentionIfHalted(jobId, 'blocked', `Upstream evidence missing: ${upstream.title}`);
    return { repair: null, upstream };
  }
  /* The general dependency-invalidation authority: the failed task (its root)
     and whatever already ran below the upstream get FRESH attempts once the
     repaired evidence lands. Nothing here special-cases resume. */
  const reset = invalidateDependents(jobId, up.id, {
    reason: `"${upstream.title}" gave no usable evidence and is being repaired`, by: repair.id,
    include: [rootId, ...(failed.id !== rootId ? [failed.id] : [])],
  });
  logJob(jobId, { kind: 'info', taskId: failed.id, text: `Causal repair: "${failed.title}" lacked evidence from "${upstream.title}". Repairing the upstream task (${repair.title}); ${reset.length} downstream task${reset.length === 1 ? '' : 's'} will get a fresh attempt on the new evidence. "${failed.title}" is not retried as-is.` });
  emitHubEvent(jobId, 'task.causal-repair', { taskId: failed.id, reason: `upstream ${up.id}` });
  return { repair, upstream };
}
