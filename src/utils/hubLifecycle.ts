// ── hubLifecycle.ts (v6.6.1) — ONE AUTHORITY PER HUMAN/MACHINE DECISION ─────
//
// The Behold smoke proved that LocAI conflated four separate authorities:
//
//   plan approval        → standing consent to run the approved DAG
//   task review          → "this intermediate result may feed its dependants"
//   artifact verification→ LocAI-owned deterministic checks (+ model V&V report)
//   artifact acceptance  → an explicit human decision about the final product
//
// This module is PURE: it reads a job (and optionally its Project) and answers
// questions. It never mutates the store, so the engine, the UI, the diagnostic
// checker and the tests all ask the same function the same question.

/** hubCiLane CI_NO_CHANGE (said here without importing the lane). */
const NO_CHANGE = 'ci:no-change';
import type { HubJob, HubTask, HubRole, JobSettings, TaskCheck } from './hub';
import { benchmarkForJob } from '../data/benchmarks';
import { benchmarkAdapterById } from './benchmarkAdapters';
import type { InteractiveArtifactRecord } from './interactiveArtifact';

// ── Review policy ────────────────────────────────────────────────────────────

export type ReviewPolicy = 'final-output' | 'every-task' | 'off';

export const REVIEW_POLICY_LABEL: Record<ReviewPolicy, string> = {
  'final-output': 'Final artifact',
  'every-task': 'Every task',
  off: 'Off',
};

export const REVIEW_POLICY_HINT: Record<ReviewPolicy, string> = {
  'final-output': 'The approved plan runs under standing consent. The finished, verified artifact waits for your acceptance.',
  'every-task': 'Every worker result waits for you. Accept & continue resumes the approved plan.',
  off: 'Nothing pauses for you. A verified artifact finishes as “verified · not owner-accepted”.',
};

/** Legacy `reviewGate: true` → every-task, `false` → off. New jobs carry reviewPolicy. */
export function reviewPolicyOf(settings: Partial<Pick<JobSettings, 'reviewPolicy' | 'reviewGate'>> | undefined): ReviewPolicy {
  const p = settings?.reviewPolicy;
  if (p === 'final-output' || p === 'every-task' || p === 'off') return p;
  return settings?.reviewGate ? 'every-task' : 'off';
}

/** The policy a settings object STATES, or undefined when it states none. */
export function explicitReviewPolicy(settings: Partial<Pick<JobSettings, 'reviewPolicy' | 'reviewGate'>> | undefined): ReviewPolicy | undefined {
  if (!settings) return undefined;
  if (settings.reviewPolicy === 'final-output' || settings.reviewPolicy === 'every-task' || settings.reviewPolicy === 'off') return settings.reviewPolicy;
  if (typeof settings.reviewGate === 'boolean') return settings.reviewGate ? 'every-task' : 'off';
  return undefined;
}

/** Settings patch that keeps the legacy boolean mirrored for older readers. */
export function withReviewPolicy(policy: ReviewPolicy): Pick<JobSettings, 'reviewPolicy' | 'reviewGate'> {
  return { reviewPolicy: policy, reviewGate: policy === 'every-task' };
}

// ── Task identity ────────────────────────────────────────────────────────────

export function isRepairHelper(task: Pick<HubTask, 'repairOfTaskId'>): boolean {
  return !!task.repairOfTaskId;
}

export function repairRootOf(task: Pick<HubTask, 'id' | 'repairOfTaskId' | 'repairRootTaskId'>): string {
  return task.repairRootTaskId ?? task.repairOfTaskId ?? task.id;
}

/** Tasks the Lead/preset DESIGNATED as interactive-web producers (never helpers). */
export function declaredProducers(job: Pick<HubJob, 'tasks'>): HubTask[] {
  return job.tasks.filter(t => !!t.artifactExpectation && !isRepairHelper(t));
}

/**
 * May this task mint / finalize an interactive-web artifact?
 *
 * Authority belongs to the DESIGNATED task, never to the job preset name. A
 * job that designates a producer allows only that producer (and its repair
 * helpers). The "it wrote HTML" heuristic exists only for legacy/generic jobs
 * that designated nothing.
 */
export function mayProduceInteractiveArtifact(job: Pick<HubJob, 'tasks'>, task: HubTask, files: string[]): boolean {
  if (task.artifactExpectation === 'interactive-web') return true;
  if (isRepairHelper(task)) {
    const root = job.tasks.find(t => t.id === repairRootOf(task));
    return root?.artifactExpectation === 'interactive-web';
  }
  if (declaredProducers(job).length) return false;
  return files.some(n => /\.html?$/i.test(n));
}

/** Transitive dependency ancestors (not including the task itself). */
export function ancestorIds(job: Pick<HubJob, 'tasks'>, taskId: string): string[] {
  const byId = new Map(job.tasks.map(t => [t.id, t]));
  const out: string[] = [];
  const seen = new Set<string>([taskId]);
  const stack = [...(byId.get(taskId)?.dependsOn ?? [])];
  while (stack.length) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    const t = byId.get(id);
    if (!t) continue;
    out.push(id);
    stack.push(...t.dependsOn);
  }
  return out;
}

export function descendantIds(job: Pick<HubJob, 'tasks'>, taskId: string): string[] {
  const out = new Set<string>();
  let frontier = [taskId];
  while (frontier.length) {
    const next: string[] = [];
    for (const t of job.tasks) {
      if (out.has(t.id) || t.id === taskId) continue;
      if (t.dependsOn.some(d => frontier.includes(d))) { out.add(t.id); next.push(t.id); }
    }
    frontier = next;
  }
  return [...out];
}

/** Repair helpers belonging to a lineage root. */
export function repairHelpersOf(job: Pick<HubJob, 'tasks'>, rootId: string): HubTask[] {
  return job.tasks.filter(t => isRepairHelper(t) && repairRootOf(t) === rootId);
}

/**
 * File names the given task's lineage has produced: its own output, its repair
 * root and helpers, and every dependency ancestor of the root. Order: ancestors
 * first (in plan order), then the lineage itself. Deduped. Not filtered for
 * existence — callers that need live bytes filter against the Project.
 */
export function lineageFileNames(job: Pick<HubJob, 'tasks'>, taskId: string): string[] {
  const task = job.tasks.find(t => t.id === taskId);
  if (!task) return [];
  const rootId = repairRootOf(task);
  const ancestors = ancestorIds(job, rootId)
    .map(id => job.tasks.find(t => t.id === id))
    .filter((t): t is HubTask => !!t)
    .sort((a, b) => a.order - b.order);
  const lineage = [job.tasks.find(t => t.id === rootId), ...repairHelpersOf(job, rootId)]
    .filter((t): t is HubTask => !!t);
  const names: string[] = [];
  for (const t of [...ancestors, ...lineage, task]) {
    for (const n of t.producedFiles ?? []) if (!names.includes(n)) names.push(n);
    for (const n of t.repairFileNames ?? []) if (!names.includes(n)) names.push(n);
  }
  return names;
}

/** Files a worker may READ beyond the job's source policy: its lineage. */
export function upstreamFileNames(job: Pick<HubJob, 'tasks'>, taskId: string): string[] {
  return lineageFileNames(job, taskId);
}

/** Every file any task in this job wrote (for entry/asset resolution). */
export function jobProducedFileNames(job: Pick<HubJob, 'tasks'>): string[] {
  return [...new Set(job.tasks.flatMap(t => t.producedFiles ?? []))];
}

/** Does this task sit downstream of a designated producer? */
export function producerAncestorOf(job: Pick<HubJob, 'tasks'>, taskId: string): HubTask | undefined {
  const anc = new Set(ancestorIds(job, taskId));
  return declaredProducers(job).find(p => anc.has(p.id));
}

/** A read-only / QA-shaped task downstream of the producer reviews the artifact. */
export function isVerifierTask(job: Pick<HubJob, 'tasks' | 'roles'>, task: HubTask): boolean {
  if (isRepairHelper(task) || task.artifactExpectation) return false;
  if (!producerAncestorOf(job, task.id)) return false;
  const role = job.roles.find(r => r.id === task.roleId);
  if (!role || role.kind === 'lead') return false;
  return !role.canWrite || /v\s*&\s*v|\bqa\b|verif|valid|review|test/i.test(`${role.name} ${task.title}`);
}

/** Does this worker result pause for the owner before dependants run? */
export function taskIsGated(job: Pick<HubJob, 'settings'>, task: HubTask, role: HubRole | undefined): boolean {
  if (!role || role.kind === 'lead' || isRepairHelper(task)) return false;
  if (role.resource === 'ollama') return true;
  return reviewPolicyOf(job.settings) === 'every-task';
}

/** A dependency is settled when its dependants may run. */
export function taskIsSettled(job: Pick<HubJob, 'settings' | 'roles'>, task: HubTask): boolean {
  if (task.status === 'done') return true;
  /* Legacy tolerance: a pre-6.6.1 non-gated worker parked in `review` with no
     failure still counts as settled. v6.6.1 settles those tasks to `done`. */
  if (task.status !== 'review') return false;
  if (task.verification === 'failed' || task.verification === 'skipped') return false;
  if (task.checks?.length && task.verification !== 'passed') return false;
  const role = job.roles.find(r => r.id === task.roleId);
  return !taskIsGated(job, task, role);
}

// ── Model V&V verdict ────────────────────────────────────────────────────────

export type ModelVerdict = 'pass' | 'concerns' | 'fail';

/** Reads the LAST `VERDICT:` line. Anything else is no verdict, not a pass. */
export function parseModelVerdict(text: string | undefined): ModelVerdict | undefined {
  if (!text) return undefined;
  const all = [...text.matchAll(/^\W*verdict\W*[:\-–]\s*\**\s*(pass(?:ed)?|concerns?|fail(?:ed)?)\b/gim)];
  const last = all.at(-1)?.[1]?.toLowerCase();
  if (!last) return undefined;
  if (last.startsWith('pass')) return 'pass';
  if (last.startsWith('concern')) return 'concerns';
  return 'fail';
}

// ── Effective checks ─────────────────────────────────────────────────────────

/** Every interactive-web producer gets LocAI's contract even if none was declared. */
export function effectiveChecks(job: Pick<HubJob, 'tasks'>, task: HubTask): TaskCheck[] {
  const declared = task.checks ?? [];
  const rootExpectation = isRepairHelper(task) ? job.tasks.find(t => t.id === repairRootOf(task))?.artifactExpectation : task.artifactExpectation;
  if (rootExpectation === 'code-change') {
    return declared.some(c => c.kind === 'code-profile') ? declared : [{ kind: 'code-profile' }, ...declared];
  }
  const producer = task.artifactExpectation === 'interactive-web'
    || (isRepairHelper(task) && job.tasks.find(t => t.id === repairRootOf(task))?.artifactExpectation === 'interactive-web');
  /* v6.6.6.4 Gate H — a declared file deliverable is ALWAYS verified: its
     existence/shape check is implied even when the plan attached none, so a
     task can never owe a file that no check reads. (Legacy `artifactFile`
     is honoured the same way.) */
  const owed = task.expectedArtifact ?? (task.artifactFile ? { kind: 'file' as const, path: task.artifactFile.path } : undefined);
  const withOwed = owed?.kind === 'file' && owed.path && !declared.some(c => (c.kind === 'artifact' || c.kind === 'project-file') && c.path === owed.path)
    ? [...declared, { kind: 'artifact' as const, path: owed.path }]
    : declared;
  /* v6.6.6.6 Gate A2 — a listen-only audio specialist (or its repair helper)
     is always held to substantive evidence: a provider reply alone never
     settles it. */
  const specialistRoot = isRepairHelper(task) ? job.tasks.find(t => t.id === repairRootOf(task)) : task;
  /* v6.6.6.9 WS-A — the guitar-evidence check (tuning, frets, bars…) is the
     TABLATURE benchmark's, not every audio task's: a generic listen-only task
     (e.g. a podcast transcript) must never be judged by guitar semantics. */
  if (benchmarkAdapterById(benchmarkForJob(job as never)?.id)?.specialistEvidence && ((task.requiresAudio && task.listenOnly) || (specialistRoot?.requiresAudio && specialistRoot.listenOnly))) {
    if (!withOwed.some(c => c.kind === 'specialist-evidence')) return [...withOwed, { kind: 'specialist-evidence', specialist: 'audio-transcription' }];
  }
  if (!producer || withOwed.some(c => c.kind === 'interactive-web')) return withOwed;
  return [{ kind: 'interactive-web', entry: 'index.html' }, ...withOwed];
}

// ── Artifact review readiness ────────────────────────────────────────────────

export type ArtifactStage =
  | 'building' | 'checking' | 'failed' | 'repairing' | 'awaiting-task-review'
  | 'awaiting-downstream' | 'awaiting-vv' | 'vv-failed' | 'blocked'
  | 'ready' | 'accepted' | 'revision-requested';

export interface ArtifactReadiness {
  ready: boolean;
  stage: ArtifactStage;
  reasons: string[];
  /** Owner may accept with an explicit, labelled warning path. */
  canAcceptDespiteWarning: boolean;
  canAcceptWithExceptions?: boolean;
  producer?: HubTask;
  verifiers: HubTask[];
}

type ArtifactView = Pick<InteractiveArtifactRecord, 'id' | 'taskId' | 'verification' | 'acceptance' | 'title'> & Partial<Pick<InteractiveArtifactRecord,'revision'|'contentHash'>>;


/**
 * THE authority on whether final artifact acceptance is legal. The Accept
 * button, acceptArtifact(), diagnoseHubState() and the tests all call this.
 */
export function artifactReviewReadiness(job: HubJob, artifact: ArtifactView, opts: { running?: boolean } = {}): ArtifactReadiness {
  const reasons: string[] = [];
  const producer = job.tasks.find(t => t.id === artifact.taskId)
    ?? job.tasks.find(t => (t.producedArtifactIds ?? []).includes(artifact.id) && !isRepairHelper(t));
  const verifiers = producer ? job.tasks.filter(t => isVerifierTask(job, t) && ancestorIds(job, t.id).includes(producer.id)) : [];
  const base = { producer, verifiers };
  if (artifact.acceptance === 'accepted') return { ...base, ready: false, stage: 'accepted', reasons: [], canAcceptDespiteWarning: false };
  if (!producer) {
    return { ...base, ready: false, stage: 'blocked', reasons: ['The task that produced this artifact is no longer in the plan.'], canAcceptDespiteWarning: false };
  }
  const helpers = repairHelpersOf(job, producer.id);
  const liveHelper = helpers.find(h => h.status === 'todo' || h.status === 'doing');
  const others = job.tasks.filter(t => t.id !== producer.id && !isRepairHelper(t));
  let stage: ArtifactStage = 'ready';
  const set = (s: ArtifactStage, why: string) => { if (stage === 'ready') stage = s; reasons.push(why); };
  let warningOnly = true;

  if (artifact.acceptance === 'rejected' && (producer.status === 'todo' || producer.status === 'doing')) {
    return { ...base, ready: false, stage: 'revision-requested', reasons: [`Revision requested — waiting for ${producer.title}.`], canAcceptDespiteWarning: false };
  }
  if (producer.status === 'todo' || producer.status === 'doing') { set('building', `Waiting for ${producer.title}.`); warningOnly = false; }
  if (producer.status === 'blocked') { set('blocked', `${producer.title} is blocked${producer.note ? `: ${producer.note}` : '.'}`); warningOnly = false; }
  if (liveHelper) {
    stage = 'repairing';
    set('repairing', liveHelper.status === 'doing' ? `${liveHelper.title} is running.` : `${liveHelper.title} is queued.`);
    warningOnly = false;
  }
  const v = artifact.verification;
  if (v === 'repair-requested' || v === 'repairing' || v === 'rechecking') {
    if (!liveHelper) set('repairing', v === 'rechecking' ? 'The repaired revision is being checked.' : 'A repair is in progress.');
    warningOnly = false;
  } else if (v === 'fail') {
    set('failed', 'Deterministic verification failed.');
  } else if (v === 'pending' || v === 'checking') {
    if (producer.status !== 'todo' && producer.status !== 'doing') set('checking', v === 'checking' ? 'Deterministic checks are running.' : 'Deterministic verification has not run.');
    warningOnly = false;
  } else if (v === 'blocked') {
    set('blocked', 'Verification is blocked.');
    warningOnly = false;
  }
  else if (v === 'inconclusive') set('failed', 'Verification ran but could not reach a verdict on every required criterion.');
  if (producer.status === 'review' && producer.verification !== 'failed' && producer.verification !== 'skipped') {
    set('awaiting-task-review', `${producer.title} is waiting for task review.`);
    warningOnly = false;
  }
  if (producer.status === 'review' && producer.verification === 'skipped') {
    set('failed', 'Verification could not complete.');
  }
  for (const t of others) {
    if (t.status === 'done') continue;
    const isV = verifiers.includes(t);
    if (t.status === 'blocked') set('blocked', `${t.title} is blocked.`);
    else if (isV) set('awaiting-vv', t.status === 'doing' ? `V&V is running (${t.title}).` : t.status === 'review' ? `${t.title} is waiting for task review.` : `Waiting for V&V / QA (${t.title}).`);
    else set('awaiting-downstream', `Waiting for ${t.title}.`);
    warningOnly = false;
  }
  if (opts.running && stage === 'ready') { set('awaiting-downstream', 'The job is still running.'); warningOnly = false; }
  for (const t of verifiers) {
    if (t.status !== 'done') continue;
    if (t.modelVerdict === 'fail') set('vv-failed', `V&V reported FAIL (${t.title}).`);
  }
  if(job.acceptanceContract)for(const c of job.acceptanceContract.criteria.filter(c=>c.required)){
    const r=[...(job.acceptanceEvidence??[])].reverse().find(r=>r.criterionId===c.id&&r.artifactRevisions?.some(a=>a.id===artifact.id&&a.revision===artifact.revision&&a.contentHash===artifact.contentHash));
    if(r?.status==='PASS')continue;
    set(r?.status==='FAIL'?'failed':r?'failed':'checking',`${c.id}: ${r?.status??'NOT EXERCISED'}${r?.ownerJudgment?' · owner accepted unverified':''} — ${r?.detail??'No independent evidence for this artifact revision.'}`);
    /* v6.8.2.1 — an inconclusive criterion with the owner's explicit judgment is a recorded warning, not a hard block. */
    if(!r||((r.status==='BLOCKED'||r.status==='NOT EXERCISED')&&c.mechanism!=='owner'&&!r.ownerJudgment))warningOnly=false;
  }
  const ready = reasons.length === 0 && v === 'pass';
  /* v6.6.3.1 Gate B — a code change whose REQUIRED deterministic profile has
     not passed can never be owner-accepted (no despite-warning path). Model
     V&V concerns remain overridable once the profile has passed. */
  if (producer && isCodeChangeProducer(job, producer) && v !== 'pass') warningOnly = false;
  if (!ready && !reasons.length) { stage = 'checking'; reasons.push('Deterministic verification has not passed.'); warningOnly = false; }
  // This eligibility is only an offer. The write path rechecks pinned bytes and native safety.
  const terms = exceptionEligibilityTerms(job, artifact, producer, helpers, opts);
  return { ...base, ready, stage: ready ? 'ready' : stage, reasons, canAcceptDespiteWarning: !ready && warningOnly && reasons.length > 0, canAcceptWithExceptions: !ready && terms.every(t => t.ok) };
}

/** Explicit owner finalization may retire only idle repairs and downstream verification.
 * Unrelated work, active execution and privileged approvals remain hard blockers. */
export function ownerExceptionFinalization(job: HubJob, artifact: ArtifactView, running = false) {
  const producer = job.tasks.find(t => t.id === artifact.taskId)
    ?? job.tasks.find(t => t.producedArtifactIds?.includes(artifact.id) && !isRepairHelper(t));
  if (!producer || artifact.acceptance === 'accepted') return { eligible: false, tasks: [] as HubTask[] };
  const helpers = repairHelpersOf(job, producer.id);
  const tasks = job.tasks.filter(t => t.status !== 'done' && t.id !== producer.id &&
    (helpers.includes(t) || (isVerifierTask(job, t) && /v\s*&\s*v|\bqa\b|verif|valid|review|test|quality/i.test(`${t.title} ${job.roles.find(r=>r.id===t.roleId)?.name??''}`) && ancestorIds(job, t.id).includes(producer.id))) &&
    t.status !== 'doing' && !t.holdpoint && (helpers.includes(t) || (!t.producedArtifactIds?.length && !t.producedFiles?.length)) && (!t.failureClass || t.failureClass === 'verification') &&
    !(t.checks ?? []).some(c => c.kind === 'script') &&
    (t.checkResults ?? []).every(c => c.passed || (c.kind === 'acceptance' && !UNSAFE_EXCEPTION.test(c.detail))));
  const retired = new Set(tasks.map(t => t.id));
  const projected = { ...job, tasks: job.tasks.map(t => retired.has(t.id) ? { ...t, status: 'done' as const } : t) };
  const root = projected.tasks.find(t => t.id === producer.id)!;
  const terms = exceptionEligibilityTerms(projected, artifact, root, repairHelpersOf(projected, root.id), { running });
  const pending = job.tasks.some(t => t.pendingWrites?.some(w => w.status === 'pending') || t.pendingMemory?.some(m => m.status === 'pending'));
  return { eligible: !pending && terms.every(t => t.ok), tasks };
}

/** v6.8.3.3 #2 C-01 — one named guard of the owner verification-exception offer. */
export interface ExceptionEligibilityTerm { id: string; ok: boolean; label: string }
const UNSAFE_EXCEPTION = /security|authority|containment|credential|permission|egress|sandbox/i;

/**
 * v6.8.3.3 #2 C-01 — the owner-exception guards, each NAMED, in one place. artifactReviewReadiness() offers the
 * exception path only when every term holds, exactly as the former single `safeHalt && hasRevisionEvidence`
 * conjunction did. Naming the terms lets a read-only diagnostic say WHICH guard keeps a retained job locked.
 * Nothing here relaxes a guard or mutates anything.
 */
function exceptionEligibilityTerms(job: HubJob, artifact: ArtifactView, producer: HubTask, helpers: HubTask[], opts: { running?: boolean }): ExceptionEligibilityTerm[] {
  const v = artifact.verification;
  const lineage = new Set([producer.id, ...helpers.map(h => h.id)]);
  const liveHelper = helpers.find(h => h.status === 'todo' || h.status === 'doing');
  const chain = [...helpers, producer];
  const unsettled = job.tasks.filter(t => !lineage.has(t.id) && t.status !== 'done');
  const unsafeChecks = (producer.checkResults ?? []).filter(c => !(c.passed || (c.kind === 'acceptance' && !UNSAFE_EXCEPTION.test(c.detail))));
  const evidenceGaps = !job.acceptanceContract ? [] : job.acceptanceContract.criteria.filter(c => c.required).filter(c => {
    const r = [...(job.acceptanceEvidence ?? [])].reverse().find(r => r.criterionId === c.id && r.artifactRevisions?.some(a => a.id === artifact.id && a.revision === artifact.revision && a.contentHash === artifact.contentHash));
    return !(!!r && (r.status === 'PASS' || ['FAIL', 'INVALID', 'UNVERIFIED', 'INCONCLUSIVE'].includes(r.status))
      && !UNSAFE_EXCEPTION.test(c.statement + ' ' + c.verification));
  });
  return [
    { id: 'no-pending-approvals', ok: !job.tasks.some(t => t.pendingWrites?.some(w=>w.status==='pending') || t.pendingMemory?.some(m=>m.status==='pending')), label: 'No privileged write or memory approval is pending' },
    { id: 'not-archived', ok: !job.archivedAt, label: 'Job is not archived' },
    { id: 'job-stopped', ok: job.status === 'stopped', label: `Job is stopped (now: ${job.status})` },
    { id: 'not-running', ok: !opts.running, label: 'No scheduler turn is in flight' },
    { id: 'no-live-repair', ok: !liveHelper, label: liveHelper ? `No repair is queued or running (${liveHelper.title} is ${liveHelper.status})` : 'No repair is queued or running' },
    { id: 'not-code-job', ok: !job.codeJob, label: 'Not a contained code-change job' },
    { id: 'no-contained-source', ok: !job.settings.containedSource, label: 'No contained repository source' },
    { id: 'no-task-doing', ok: !job.tasks.some(t => t.status === 'doing'), label: 'No task is marked doing' },
    { id: 'other-work-settled', ok: !unsettled.length, label: unsettled.length ? `All work outside this artifact's lineage is done (open: ${unsettled.map(t => `${t.title} · ${t.status}`).join('; ')})` : "All work outside this artifact's lineage is done" },
    { id: 'lineage-halted', ok: chain.every(t => t.status === 'done' || t.status === 'review' || (t.status === 'blocked' && t.failureClass === 'verification')), label: `Producer and repairs are done, in review, or blocked by verification (${chain.map(t => `${t.title} · ${t.status}${t.failureClass ? `/${t.failureClass}` : ''}`).join('; ')})` },
    { id: 'verification-only-failures', ok: chain.every(t => !t.failureClass || t.failureClass === 'verification'), label: 'Every failure in the lineage is a verification failure' },
    { id: 'interactive-web-producer', ok: producer.artifactExpectation === 'interactive-web', label: `Producer is a designated interactive-web artifact producer (now: ${producer.artifactExpectation ?? 'none'})` },
    { id: 'pinned-revision', ok: !!artifact.contentHash && !!artifact.revision, label: 'Artifact revision and content hash are pinned' },
    { id: 'verification-not-passing', ok: v === 'fail' || v === 'inconclusive' || v === 'blocked', label: `Recorded verification is fail, inconclusive or blocked (now: ${v})` },
    { id: 'native-checks-clean', ok: !!producer.checkResults?.length && !unsafeChecks.length, label: !producer.checkResults?.length ? 'Producer has recorded check results (none recorded)' : unsafeChecks.length ? `Only success-criteria checks failed, none touching security or authority (other: ${unsafeChecks.map(c => `${c.kind}${c.target ? ` ${c.target}` : ''}`).join(', ')})` : 'Only success-criteria checks failed, none touching security or authority' },
    { id: 'no-script-checks', ok: !job.tasks.some(t => (t.checks ?? []).some(c => c.kind === 'script')), label: 'No task declares a workspace script check' },
    { id: 'revision-evidence', ok: !evidenceGaps.length, label: evidenceGaps.length ? `Every required criterion has evidence for this exact revision (missing or unsafe: ${evidenceGaps.map(c => c.id).join(', ')})` : 'Every required criterion has evidence for this exact revision' },
  ];
}

/**
 * v6.8.3.3 #2 C-01 — READ-ONLY owner diagnostic: which named guard keeps the verification-exception offer closed.
 * Never mutates, never relaxes a guard, never reports a fixture as the owner's record. `null` when it does not apply.
 */
export function exceptionEligibilityDiagnostic(job: HubJob, artifact: ArtifactView, opts: { running?: boolean } = {}): { eligible: boolean; terms: ExceptionEligibilityTerm[]; failing: ExceptionEligibilityTerm[] } | null {
  const r = artifactReviewReadiness(job, artifact, opts);
  if (!r.producer || r.ready || r.stage === 'accepted' || artifact.acceptance === 'accepted') return null;
  const terms = exceptionEligibilityTerms(job, artifact, r.producer, repairHelpersOf(job, r.producer.id), opts);
  return { eligible: !!r.canAcceptWithExceptions, terms, failing: terms.filter(t => !t.ok) };
}

export function artifactStageLabel(r: ArtifactReadiness, policy: ReviewPolicy): string {
  switch (r.stage) {
    case 'accepted': return 'Accepted';
    case 'ready': return policy === 'off' ? 'Verified · not owner-accepted' : 'Verified · ready for owner review';
    case 'building': return 'Building';
    case 'checking': return 'Checking';
    case 'failed': return 'Verification failed';
    case 'repairing': return 'Self-repairing';
    case 'awaiting-task-review': return 'Awaiting task review';
    case 'awaiting-vv': return 'Deterministic checks passed · waiting for V&V';
    case 'awaiting-downstream': return 'Waiting for remaining tasks';
    case 'vv-failed': return 'V&V reported failure';
    case 'blocked': return 'Blocked';
    case 'revision-requested': return 'Revision requested';
  }
}

/** The task (or its lineage root) produces a contained code change. */
export function isCodeChangeProducer(job: Pick<HubJob, 'tasks'>, task: HubTask): boolean {
  const root = isRepairHelper(task) ? job.tasks.find(t => t.id === repairRootOf(task)) : task;
  return root?.artifactExpectation === 'code-change';
}

/** Inspector wording: no acceptance vocabulary before a result exists. */
export function taskOutcomeLabel(_job: HubJob, task: HubTask): string {
  if (task.finalOutcome === 'accepted') return 'Accepted';
  if (task.finalOutcome === 'rejected' && task.status === 'todo') return 'Returned for revision';
  /* v6.8.8.5 Gate L (L5): a writer that changed nothing is said as that, and a job closed on it says so. */
  if (task.finalOutcome === 'abandoned' && /nothing to change/.test(task.note ?? '')) return /^Closed by you/.test(task.note ?? '') ? 'Closed: nothing to change' : 'Not run: nothing to change';
  if (task.finalOutcome === 'abandoned') return 'Abandoned by cancellation';
  if (task.status === 'todo') return 'Not run yet';
  if (task.status === 'doing') return 'In progress';
  if (task.status === 'blocked') return 'Blocked';
  if (task.status === 'review') {
    if (task.checkResults?.some(c => c.target === NO_CHANGE)) return 'The writer made no change';
    if (task.verification === 'failed') return 'Verification failed';
    if (task.verification === 'skipped') return 'Verification inconclusive';
    return 'Awaiting task review';
  }
  if (task.verification === 'passed' || task.finalOutcome === 'verified') return 'Verified';
  if (task.finalOutcome === 'failed') return isRepairHelper(task) ? 'Superseded repair' : 'Failed';
  return 'Completed';
}
