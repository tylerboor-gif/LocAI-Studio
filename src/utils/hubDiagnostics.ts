import {economicSnapshot} from './durableBudget';
// ── hubDiagnostics.ts (v6.6.1) — READ-ONLY STATE-MACHINE SELF-DIAGNOSIS ─────
//
// `diagnoseHubState()` never mutates anything. It names contradictions the
// canonical state machine should make impossible, so the next unexpected Hub
// state is a structured finding instead of a screenshot. `recordHubDiagnostics`
// is the only writer, and it only appends evidence (events + recovery log);
// it never "heals" ambiguous state.

import { checkedStatement } from './hubCandidate';
import { getJobs, patchJob, emitHubEvent, jobReviewRecords as jobArtifactRecords, isJobBusy, planApprovalBlockers, effectiveFailover, type HubJob } from './hub';
import { hubExecutionContract, taskNeedsExecution, resolveExecutionEnvironment } from './executionEnvironment';
import { registryKeyFor } from './providerNames';
import { peekJobFiles } from './jobFiles';
import { peekLedger } from './buildLedger';
import { peekArtifactSnapshot } from './artifactSnapshots';
import {
  artifactReviewReadiness, declaredProducers, isRepairHelper, repairRootOf, reviewPolicyOf, taskIsSettled,
} from './hubLifecycle';
import { getProjects } from './projectStore';
import { APP_VERSION } from '../types';
import { redactDeep } from './redact';

export type HubFindingArea = 'artifact' | 'scheduler' | 'review' | 'approval';
export interface HubFinding {
  code: string;
  area: HubFindingArea;
  severity: 'error' | 'warning';
  message: string;
  taskId?: string;
  artifactId?: string;
}

export function diagnoseHubState(job: HubJob, opts: { running?: boolean } = {}): HubFinding[] {
  /* v6.7.9.2 §3.11 — State check reports state-machine contradictions ONLY. Routine pre-approval
     requirements belong to the single approval/readiness authority (planApprovalBlockers) and are never
     re-reported here as contradictions. */
  const out: HubFinding[] = [];
  const running = opts.running ?? false;
  const records = jobArtifactRecords(job);
  const producers = declaredProducers(job);
  const events = job.events ?? [];

  // ── Artifact invariants ────────────────────────────────────────────────────
  for (const r of records) {
    const readiness = artifactReviewReadiness(job, { ...r, acceptance: r.acceptance === 'accepted' ? 'candidate' : r.acceptance });
    if (r.acceptance === 'accepted') {
      if (r.verification !== 'pass' && !r.acceptedDespiteWarning) {
        out.push({ code: 'accepted-unverified', area: 'artifact', severity: 'error', artifactId: r.id, message: `${r.title} is accepted but verification is ${r.verification}.` });
      }
      const producer = readiness.producer;
      if (producer && producer.status !== 'done' && producer.status !== 'review') {
        out.push({ code: 'accepted-before-producer', area: 'artifact', severity: 'error', artifactId: r.id, taskId: producer.id, message: `${r.title} is accepted while ${producer.title} is ${producer.status}.` });
      }
      if (!r.acceptedDespiteWarning && readiness.reasons.some(x => /^Waiting for|V&V is running|is blocked/.test(x))) {
        out.push({ code: 'accepted-before-downstream', area: 'artifact', severity: 'error', artifactId: r.id, message: `${r.title} is accepted while required work is unfinished: ${readiness.reasons.join(' ')}` });
      }
      if (!events.some(e => e.type === 'artifact.accepted' && e.artifactId === r.id) && !r.acceptedAt) {
        out.push({ code: 'acceptance-without-owner-event', area: 'review', severity: 'error', artifactId: r.id, message: `${r.title} is accepted but no owner acceptance was recorded.` });
      }
    }
    if (producers.length) {
      const owner = job.tasks.find(t => t.id === r.taskId);
      const ownerRoot = owner ? repairRootOf(owner) : undefined;
      if (!owner || !producers.some(p => p.id === ownerRoot)) {
        out.push({ code: 'wrong-producer-lineage', area: 'artifact', severity: 'error', artifactId: r.id, taskId: r.taskId, message: `${r.title} belongs to ${owner ? `"${owner.title}"` : 'an unknown task'}, but the designated producer is "${producers.map(p => p.title).join('", "')}".` });
      }
    }
    if (r.revision > 1 && !events.some(e => e.artifactId === r.id && e.type === 'artifact.revision-created') && events.some(e => e.artifactId === r.id)) {
      out.push({ code: 'revision-without-change', area: 'artifact', severity: 'warning', artifactId: r.id, message: `${r.title} is revision ${r.revision} but no file-changing revision event was recorded.` });
    }
  }
  const byRoot = new Map<string, string[]>();
  for (const r of records) {
    const owner = job.tasks.find(t => t.id === r.taskId);
    const key = owner ? repairRootOf(owner) : r.taskId ?? r.id;
    byRoot.set(key, [...(byRoot.get(key) ?? []), r.id]);
  }
  for (const [root, ids] of byRoot) {
    if (ids.length > 1) out.push({ code: 'sibling-artifacts', area: 'artifact', severity: 'error', taskId: root, message: `${ids.length} artifacts exist for one producer lineage (${ids.join(', ')}).` });
  }

  // ── Scheduler invariants ───────────────────────────────────────────────────
  const reviewTargets = job.tasks.filter(t => t.status === 'review').length + (job.finalReview?.artifactIds.length ?? 0);
  const phaseNeedsReview = job.tasks.some(t => t.status === 'review') || !!job.finalReview?.artifactIds.length;
  if (phaseNeedsReview && !reviewTargets) {
    out.push({ code: 'review-without-target', area: 'scheduler', severity: 'error', message: 'The job says it needs review but nothing is actionable.' });
  }
  if (job.finalReview) {
    for (const id of job.finalReview.artifactIds) {
      if (!records.some(r => r.id === id)) out.push({ code: 'review-target-missing', area: 'review', severity: 'error', artifactId: id, message: `Final review points at artifact ${id}, which no longer exists.` });
    }
  }
  if (!running && job.consentAt && (job.status === 'stopped' || job.status === 'done')) {
    const runnable = job.tasks.filter(t => t.status === 'todo' && t.dependsOn.every(d => {
      const dep = job.tasks.find(x => x.id === d);
      return dep ? taskIsSettled(job, dep) : true;
    }));
    const explained = job.tasks.some(t=>t.holdpoint && t.status==='todo' && !!t.holdpoint.reason && !!t.holdpoint.at)
      || job.tasks.some(t => t.status === 'review' || t.status === 'blocked')
      || (job.settings.jobCeilingUsd > 0 && job.totalUsd >= job.settings.jobCeilingUsd)
      || job.log.slice(-3).some(l => l.kind === 'stop')
      || job.tasks.some(t => t.finalOutcome === 'rejected' && t.status === 'todo');
    if (runnable.length && !explained) {
      out.push({ code: 'stopped-with-runnable', area: 'scheduler', severity: 'error', taskId: runnable[0].id, message: `The job stopped while "${runnable[0].title}" could run, with no review, block, ceiling or cancel reason.` });
    }
  }
  if (job.status === 'running' && !running) {
    out.push({ code: 'running-without-scheduler', area: 'scheduler', severity: 'warning', message: 'The job is marked running but no scheduler owns it.' });
  }
  if (job.status === 'done' && job.tasks.some(t => t.status !== 'done')) {
    out.push({ code: 'done-with-open-tasks', area: 'scheduler', severity: 'error', message: 'The job is marked done while tasks are still open.' });
  }
  for (const t of job.tasks) {
    if (t.status === 'done' && t.checks?.length && !t.verification && t.startedAt && !isRepairHelper(t) && t.finalOutcome !== 'accepted') {
      out.push({ code: 'settled-unverified', area: 'scheduler', severity: 'warning', taskId: t.id, message: `"${t.title}" declared checks but settled without a verification result.` });
    }
    if (t.status === 'doing' && !running) {
      out.push({ code: 'doing-without-scheduler', area: 'scheduler', severity: 'warning', taskId: t.id, message: `"${t.title}" is in Doing but nothing is running.` });
    }
  }

  // ── Review invariants ──────────────────────────────────────────────────────
  if (reviewPolicyOf(job.settings) === 'off' && job.finalReview) {
    out.push({ code: 'review-off-but-paused', area: 'review', severity: 'warning', message: 'Review policy is off but the job is paused for final review.' });
  }
  for (const e of events) {
    if (e.type === 'task.accepted' && e.taskId) {
      const later = events.find(x => x.at >= e.at && x.at - e.at < 5 && x.type === 'artifact.accepted');
      if (later) out.push({ code: 'task-accept-mutated-artifact', area: 'review', severity: 'error', taskId: e.taskId, artifactId: later.artifactId, message: 'A task acceptance was immediately followed by an artifact acceptance.' });
    }
  }
  return out;
}

const findingKey = (f: HubFinding) => `${f.code}:${f.taskId ?? ''}:${f.artifactId ?? ''}`;

/** Append NEW findings as structured evidence. Never mutates task/artifact state. */
export function recordHubDiagnostics(jobId: string): HubFinding[] {
  const job = getJobs().find(j => j.id === jobId);
  if (!job) return [];
  const findings = diagnoseHubState(job, { running: isJobBusy(jobId) });
  const seen = new Set((job.recoveryLog ?? []).filter(e => e.kind === 'invariant').map(e => e.failureClass ?? ''));
  const fresh = findings.filter(f => !seen.has(findingKey(f)));
  if (!fresh.length) return findings;
  patchJob(jobId, j => ({
    recoveryLog: [...(j.recoveryLog ?? []), ...fresh.map(f => ({ at: Date.now(), kind: 'invariant', text: `[${f.severity}] ${f.message}`, taskId: f.taskId, failureClass: findingKey(f) }))].slice(-200),
  }));
  for (const f of fresh) emitHubEvent(jobId, 'diagnostic.invariant', { taskId: f.taskId, artifactId: f.artifactId, reason: `${f.code}: ${f.message}`.slice(0, 300) });
  return findings;
}

/**
 * Local diagnostics bundle for a bug report. File NAMES only unless the owner
 * opts in; prompts only on opt-in; never credentials (none live on a job).
 */
export function exportHubDiagnostics(jobId: string, opts: { includeContent?: boolean } = {}): string {
  const job = getJobs().find(j => j.id === jobId);
  if (!job) return JSON.stringify({ error: 'job not found' });
  const project = getProjects().find(p => p.id === job.projectId);
  const records = jobArtifactRecords(job);
  const produced = [...new Set(job.tasks.flatMap(t => t.producedFiles ?? []))];
  const bundle = {
    kind: 'locai-hub-diagnostics',
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    includesContent: !!opts.includeContent,
    job: {
      id: job.id, name: job.name, preset: job.presetName, status: job.status, workspaceKind: job.workspaceKind,
      reviewPolicy: reviewPolicyOf(job.settings),
      /* v6.8.8.5 session 4 (Gate T): who checked the change, the same statement as the Job tab, header and draft. */
      ...(job.codeJob ? { checkedBy: checkedStatement(job) } : {}),
      settings: { ...job.settings, failover:effectiveFailover(job.settings), namedSources: job.settings.namedSources?.length, filesInScope: job.settings.filesInScope?.length },
      consentAt: job.consentAt, planRevision: job.planRevision, approvedRevision: job.approvedRevision, planStale: job.planStale,
      approvalBlockers: planApprovalBlockers(job),
      authorityEnvelope:job.authorityEnvelope,
      recoveryPolicy:effectiveFailover(job.settings),
      startedAt: job.startedAt, finishedAt: job.finishedAt, finalReview: job.finalReview,
      spend: { ...economicSnapshot({id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd}), byRole: job.spendByRole, estimate: job.estimate },
      /* v6.8.8.5 session 5 (X3): the estimate at Go, and the job's build record (CI runs and their checks, the draft pull
         request, a moved target), so an export can rebuild the job's Lessons Learned entry. A check's detail (scrubbed test
         lines) only with content. */
      goEstimate: job.goEstimate,
      ...(job.carriedFrom ? { carriedFrom: job.carriedFrom } : {}), ...(job.carriedTo ? { carriedTo: job.carriedTo } : {}),
      build: job.build ? {
        ticket: job.build.ticket ? { number: job.build.ticket.number } : undefined, integrates: job.build.integrates,
        base: job.build.base ? { branch: job.build.base.branch, head: job.build.base.head } : undefined,
        receipts: job.build.receipts.map(r => ({ gate: r.gate, at: r.at, passed: r.passed, sha: r.sha, checksPassed: r.checksPassed, checksFailed: r.checksFailed, changed: r.changed,
          ci: r.ci ? { state: r.ci.state, runId: r.ci.runId, url: r.ci.url, notRun: r.ci.notRun, failed: r.ci.failed, evidence: r.ci.evidence, evidenceCode: r.ci.evidenceCode, required: r.ci.required,
            checks: r.ci.checks?.map(c => ({ id: c.id, result: c.result, code: c.code, files: c.files, passed: c.passed, deferred: c.deferred, ...(opts.includeContent && c.detail ? { detail: c.detail } : {}) })) } : undefined })),
        pr: job.build.pr ? { at: job.build.pr.at, number: job.build.pr.number, url: job.build.pr.url, draft: job.build.pr.draft, target: job.build.pr.target, branch: job.build.pr.branch, sha: job.build.pr.sha, targetMoved: job.build.pr.targetMoved, mergeable: job.build.pr.mergeable, state: job.build.pr.state } : undefined,
      } : undefined,
      acceptance:job.acceptanceContract?{
        approvedAt:job.acceptanceContract.approvedAt,approvedRevision:job.acceptanceContract.approvedRevision,generatedBy:job.acceptanceContract.generatedBy,scriptProvenance:job.acceptanceContract.scriptProvenance,
        criteria:job.acceptanceContract.criteria.map(c=>opts.includeContent?c:{id:c.id,evidenceKind:c.evidenceKind,mechanism:c.mechanism,required:c.required,requiresOwnerJudgment:!!c.machineUnavailable||c.mechanism==='owner',ownerAcknowledged:c.ownerAcknowledged}),
        evidence:job.acceptanceEvidence?.map(r=>opts.includeContent?r:{criterionId:r.criterionId,status:r.status,at:r.at,artifactFingerprint:r.artifactFingerprint,boundary:r.boundary,artifactRevisions:r.artifactRevisions,sourceEvidence:r.sourceEvidence?{authority:r.sourceEvidence.authority,fingerprint:r.sourceEvidence.fingerprint,fileCount:r.sourceEvidence.files.length,changeCount:r.sourceEvidence.changes.length}:undefined}),
        exceptions:job.acceptanceExceptions,
      }:undefined,
      designatedProducers: declaredProducers(job).map(t => t.id),
      /* v6.8 §4.7 — the planning protocol turns, including the one that actually failed.
         Metadata always; reply bodies only on content opt-in (same redactDeep boundary). */
      planning: {
        attempts: job.planAttempts,
        failure: job.planFailure ? {
          stage: job.planFailure.stage, at: job.planFailure.at, problems: job.planFailure.problems,
          provider: job.planFailure.provider, model: job.planFailure.model, usd: job.planFailure.usd,
          strategy: job.planFailure.strategy, recoveryMethod: job.planFailure.recoveryMethod, repair: job.planFailure.repair,
          retryable: job.planFailure.retryable !== false, nonRetryableReason: job.planFailure.nonRetryableReason,
          revision: !!job.planFailure.revisionInstruction, rawChars: job.planFailure.rawChars,
          ...(opts.includeContent ? { rawResponse: job.planFailure.rawResponse, verifierResponse: job.planFailure.verifierResponse, revisionInstruction: job.planFailure.revisionInstruction } : {}),
        } : undefined,
        protocolTurns: (job.protocolAttempts ?? []).map(a => {
          const economic = economicSnapshot({id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd}).requests.filter(r => a.economicRequestIds?.includes(r.id));
          return {
            id: a.id, at: a.at, stage: a.stage, attempt: a.attempt, outcome: a.outcome, phase: a.phase, normalization: a.normalization,
            error: a.error, repairAttempted: a.repairAttempted, repairResult: a.repairResult,
            provider: a.provider, model: a.model, roleId: a.roleId, usd: a.usd, rawChars: a.rawChars,
            providerRequestIds: a.providerRequestIds,
            economics: economic.map(r => ({ id: r.id, operation: r.operation, parentOperation: r.parentOperation, stage: r.stage, state: r.state, knownUsd: r.knownUsd, confidence: r.confidence, providerRequestId: r.providerRequestId, usage: r.usage })),
            ...(opts.includeContent ? { rawResponse: a.rawResponse } : {}),
          };
        }),
      },
    },
    roles: job.roles.map(r => ({ id: r.id, name: r.name, kind: r.kind, provider: r.provider, model: r.model, canWrite: r.canWrite, ceilingUsd: r.ceilingUsd, resource: r.resource })),
    tasks: job.tasks.map(t => ({
      id: t.id, title: t.title, roleId: t.roleId, status: t.status, dependsOn: t.dependsOn, order: t.order,
      attempts: t.attempts, spendUsd: t.spendUsd, estimateUsd: t.estimateUsd, startedAt: t.startedAt, finishedAt: t.finishedAt,
      artifactExpectation: t.artifactExpectation, checks: t.checks, verification: t.verification,
      checkResults: t.checkResults, finalOutcome: t.finalOutcome, modelVerdict: t.modelVerdict, note: t.note,
      executionProvenance: t.executionProvenance,
      producedFiles: t.producedFiles, producedArtifactIds: t.producedArtifactIds, verifiedArtifactIds: t.verifiedArtifactIds,
      inputArtifactIds: t.inputArtifactIds, reviewedArtifactIds: t.reviewedArtifactIds,
      repairOrigin: t.repairOrigin, ownerRevisionRequest: t.ownerRevisionRequest, repairOfTaskId: t.repairOfTaskId, repairRootTaskId: t.repairRootTaskId, repairGeneration: t.repairGeneration,
      toolLog: t.toolLog?.map(x => ({ at: x.at, name: x.name, ok: x.ok })), observedWork: t.observedWork,
      /* v6.8.8.5 session 2 (Gate R, R4): per turn, the tools offered and used; Gate A's writer turns (tools, grant, staged
         commit, changed files), which were recorded and never exported. Names and counts only. */
      turnTools: t.turnTools, writerTurns: t.writerTurns,
      /* v6.8.8.5 session 4 (Gate 0): where a continuing task stands. Cause: job_mx7mlc44_6mv6's export held turns 4 to 8's
         reports nowhere (only a prompt cut at 24,000 characters), so why it never finished could only be inferred. The safe
         export says counts and sizes; the full one adds each turn's report. */
      turns: t.turnCarry ? { taken: t.turnCarry.turns, why: t.turnCarry.why, calls: t.turnCarry.calls.length, edited: t.turnCarry.edited, idle: t.turnCarry.idle, reportChars: t.turnCarry.notes.map(n => n.length), ...(opts.includeContent ? { reports: t.turnCarry.notes } : {}) } : undefined,
      holdpoint: t.holdpoint ? { kind: t.holdpoint.kind, at: t.holdpoint.at, ...(opts.includeContent ? { reason: t.holdpoint.reason } : {}) } : undefined,
      handedFrom: t.handedFrom, acceptedAsWritten: t.acceptedAsWritten, laterNotes: opts.includeContent ? t.laterNotes : t.laterNotes?.length,
      revisionRequest: t.revisionRequest,
      executionAuthority: (()=>{const role=job.roles.find(r=>r.id===t.roleId);if(!role||!taskNeedsExecution(job,t))return undefined;const c=hubExecutionContract(job,role,t);return {...c.authority,requirements:c.requirements,environment:resolveExecutionEnvironment(registryKeyFor(role.provider),role.model,'hub',c.requirements,c.config?.environmentId,c.config?.allowance?.network).environment?.id};})(),
      // v6.7 §15.5 — the scrubbed hidden-verification outcome: runner boundary, self-test outcome, and each capability's host-receipt truth. Safe by construction.
      ...(t.runtimeEvidence ? { runtimeEvidence: t.runtimeEvidence } : {}),
      ...(opts.includeContent ? { detail: t.detail, result: t.result, prompt: t.prompt } : {}),
    })),
    /* v6.6.2 — readiness is exported as IDs and reasons only. It used to embed
       whole task objects (reports, live transcripts) even in a safe export. */
    artifacts: records.map(r => {
      const rd = artifactReviewReadiness(job, r);
      return {
        ...r,
        readiness: {
          ready: rd.ready, stage: rd.stage, reasons: rd.reasons, canAcceptDespiteWarning: rd.canAcceptDespiteWarning,
          producerTaskId: rd.producer?.id, verifierTaskIds: rd.verifiers.map(v => v.id),
          verifierVerdicts: rd.verifiers.map(v => v.modelVerdict ?? null),
        },
      };
    }),
    /* v6.6.6.9 reissue A6 — existence is resolved against the job's REAL file
       authority: Project store for project-output jobs, Standalone Job Files
       for Standalone jobs, plus immutable artifact snapshots. Bodies only in a
       full export. */
    /* v6.8.8.5 session 3. Cause (Ty, 12-03, job_mx7mlc44_6mv6): a job whose writers edit a contained copy of a
       repository was exported as "standalone-job-files", so its export said nothing true about where its files were or
       why a resume was refused. A contained job says so, lists its changed files from the copy's change record, and
       carries the continuity evidence the resume check reads (each task's changed files and fingerprint, the job's). */
    fileAuthority: job.codeJob ? 'contained-workspace' : project && job.settings.output === 'project' ? 'project-file-store' : 'standalone-job-files',
    ...(job.codeJob ? { continuity: (() => {
      const l = peekLedger(job.id);
      return {
        changeFingerprint: job.codeJob.change?.diffHash ?? null, changedFiles: job.codeJob.change?.files ?? [],
        stagedBaseFingerprint: job.codeJob.staged?.baseFingerprint ?? null, ledgerLoaded: !!l, jobLedgerFingerprint: l?.workspaceFingerprint ?? null,
        tasks: l ? Object.values(l.tasks).map(t => ({ taskId: t.taskId, state: t.state, lease: t.lease.state, filesChanged: t.filesChanged, workspaceFingerprint: t.workspaceFingerprint ?? null })) : [],
      };
    })() } : {}),
    files: produced.map(name => {
      const pf = project?.files.find(x => x.name === name);
      const jf = peekJobFiles(job.id)?.find(x => x.name === name && x.role !== 'input');
      const snap = records.some(r => r.files.includes(name) && peekArtifactSnapshot(r.id, r.revision)?.some(x => x.name === name));
      if (job.codeJob) return { name, exists: !!job.codeJob.change?.files.includes(name), authority: 'contained-workspace' };
      const standalone = !(project && job.settings.output === 'project');
      const authority = standalone ? (jf ? 'standalone-job-files' : peekJobFiles(job.id) ? 'missing' : 'unknown-job-files-not-loaded') : (pf ? 'project-file-store' : 'missing');
      return { name, exists: standalone ? !!jf : !!pf, authority, bytes: standalone ? jf?.bytes : pf?.bytes, immutableSnapshot: snap, ...(opts.includeContent && !standalone && pf ? { text: pf.text } : {}) };
    }),
    events: job.events ?? [],
    recoveryLog: job.recoveryLog ?? [],
    log: job.log.map(l => ({ at: l.at, kind: l.kind, taskId: l.taskId, text: opts.includeContent ? l.text : l.text.slice(0, 300) })),
    findings: diagnoseHubState(job, { running: isJobBusy(jobId) }),
  };
  /* v6.6.3 §2.2 — ONE recursive boundary for every field of every mode. */
  return JSON.stringify(redactDeep(bundle), null, 2);
}
