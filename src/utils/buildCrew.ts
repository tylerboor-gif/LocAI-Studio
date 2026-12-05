import { taskNeedsExecution } from './executionEnvironment';
import { failoverReservation,executionFailoverProjection } from './failoverCost';
// ── buildCrew.ts (v6.6.4 §11–§20) — RESUMABLE WORKERS ───────────────────────
//
// A replacement worker gets durable evidence, not a replay of someone else's
// conversation. Eligibility and cost come from LocAI's existing authorities
// (provider connections, model catalogs, pricing, the job ceiling): there is
// no second model registry and no new planner.

import { rateFor } from './hubCost';
import { latestAttempt, type JobLedger, type TaskLedger, type WorkerAttempt } from './buildLedger';
import type { HubJob, HubRole, HubTask } from './hub';
import { resolveModelContract } from './modelContract';
import { registryKeyFor } from './providerNames';
import { providerSelectable } from './rosters';
import type { ProviderConnection } from './providerConnections';

export interface ReplacementCandidate { reservationUsd?: number | null;
  knownReserveUsd?:number; aggregateBounded?:boolean; environmentId?:string;
  requirements?:import('./executionEnvironment').TaskExecutionRequirements;
  missingCapabilities?:string[]; unknownDimensions?:string[]; unknownApproved?:boolean;
  diagnostics?:import('./executionReservation').ExecutionReservationDiagnostics;
  executionRoleId?: string; seat?: HubRole;
  provider: string;
  model: string;
  /** Known price, or assumed (unknown) — an assumed price never auto-fails over. */
  costKnown: boolean;
  costPer1kOut: number;
  connected: boolean;
  /** Why this candidate cannot be used, when it cannot. */
  blocked?: string;
}

export interface ResumeContext {
  jobId: string;
  taskId: string;
  packet: string;
  /** Workspace identity the packet was built against (drift check on resume). */
  workspaceFingerprint?: string;
  attempts: WorkerAttempt[];
}

const bullets = (list: string[], empty = '(none)') => (list.length ? list.map(x => `- ${x}`).join('\n') : `- ${empty}`);

/**
 * §12 — the resume packet: objective, permissions, workspace identity, what is
 * already done (receipts), the last deterministic result, the unresolved
 * failure and exactly one next action. No transcript, no repo dump, no
 * completed planning chatter.
 */
export function buildResumePacket(job: HubJob, task: HubTask, ledger: TaskLedger, opts: { repoLabel?: string; diffText?: string } = {}): string {
  const attempt = latestAttempt(ledger);
  const receipts = ledger.receipts.slice(-14).map(r => `${r.kind} ${r.name}${r.detail ? ` (${r.detail})` : ''} → ${r.ok ? 'ok' : 'failed'}`);
  const acceptance = task.checks?.length ? task.checks.map(c => (c.kind === 'code-profile' ? `approved verification profile: ${(job.codeJob?.profile?.required ?? []).join(' → ')}` : c.kind)) : [];
  return [
    `RESUMING AN INTERRUPTED TASK. You are the replacement worker; earlier work is already done and must not be repeated.`,
    `TASK: ${task.title}\n${task.detail}`,
    acceptance.length ? `ACCEPTANCE: ${acceptance.join('; ')}` : '',
    job.codeJob ? `WORKSPACE: the job's contained copy${opts.repoLabel ? ` of ${opts.repoLabel}` : ''} (execution truth). Identity ${ledger.workspaceFingerprint ?? 'unchanged since staging'}. Read a file with workspace_read before changing it — that re-read is required, not rediscovery.` : '',
    `ALREADY DONE (durable receipts):\n${bullets(receipts, 'nothing recorded yet')}`,
    `FILES READ: ${ledger.filesRead.join(', ') || '(none)'}\nFILES CHANGED: ${ledger.filesChanged.join(', ') || '(none)'}`,
    ledger.lastCheck ? `LAST DETERMINISTIC RESULT (${new Date(ledger.lastCheck.at).toISOString()}): ${ledger.lastCheck.passed ? 'passed' : 'FAILED'}\n${ledger.lastCheck.detail}` : 'LAST DETERMINISTIC RESULT: none yet.',
    opts.diffText ? `CURRENT CHANGE AGAINST THE BASE SNAPSHOT:\n\`\`\`diff\n${opts.diffText.slice(0, 12_000)}\n\`\`\`` : '',
    attempt?.stopReason ? `PREVIOUS WORKER STOPPED: ${attempt.model ?? 'worker'} — ${attempt.interruption ?? 'interrupted'} (${attempt.stopReason.slice(0, 300)})` : '',
    ledger.checkpointSummary ? `CHECKPOINT SUMMARY: ${ledger.checkpointSummary}` : '',
    `NEXT ACTION: ${ledger.nextAction}`,
    `Do not re-run completed prerequisite tasks, re-read the whole repository, or redo accepted edits.`,
  ].filter(Boolean).join('\n\n');
}

/**
 * §13/§15 — candidates come from existing eligibility truth: a connected
 * provider, a model in that provider's catalog, and the job's ceiling.
 */
function authorityBlock(args: {
  job: HubJob;
  role: HubRole;
  provider: string;
  model: string;
  task?: HubTask;
  connections: Array<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
}): string | undefined {
  const rich = args.connections.filter(c => 'credentialPresent' in c) as ProviderConnection[];
  if (!rich.length) return undefined;
  const provider = registryKeyFor(args.provider);
  const connection = rich.find(c => c.id === args.provider || c.id === provider);
  const selectable = providerSelectable(connection);
  if (!selectable.ok) return selectable.detail ?? 'provider not connected';
  try {
    const contract = resolveModelContract({ provider, model: args.model, connection, surface: 'hub' });
    if (!contract.eligibility.eligible) return contract.eligibility.reason ?? 'exact model unavailable';
    const required = (args.task?.requiredTools??[]).map(key=>key==='googleSearch'?'webSearch':key);
    for (const key of required) {
      if(taskNeedsExecution(args.job,args.task)&&args.role.canWrite&&['hostedShell','codeInterpreter'].includes(key))continue;
      if (!contract.intrinsic.tools.some(t => t.id === key)) return `${key} is not supported by ${args.model}`;
    }
    if (args.role.canWrite && args.job.settings.output === 'project' && !args.job.projectId) {
      return 'write-capable replacement needs a Project';
    }
  } catch { return undefined; }
  return undefined;
}

export function eligibleReplacements(args: {
  job: HubJob;
  role: HubRole;
  current?: { executionRoleId?:string; provider?: string; model?: string };
  connections: Array<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
  catalogs: Record<string, Array<{ id: string }>>;
  remainingUsd: number; includeCurrent?: boolean; task?: HubTask;
}): ReplacementCandidate[] {
  const out: ReplacementCandidate[] = [];
  const connectedOf = (p: string) => {
    const c = args.connections.find(x => x.id === p || (p === 'gpt' && x.id === 'openai') || (p === 'anthropic' && x.id === 'anthropic'));
    return !!c && (c.connected ?? (!!c.credentialPresent && c.configComplete !== false));
  };
  // Catalog availability validates a seat; it never grants a new execution seat.
  for (const seat of args.job.roles) {
    const provider:string=seat.provider;
    const models=(args.catalogs[provider]??args.catalogs[registryKeyFor(provider)]??[]).filter(m=>m.id===seat.model);
    for (const m of models) {
      if (!m?.id) continue;
      if (!args.includeCurrent && (args.current?.executionRoleId ? seat.id === args.current.executionRoleId : provider === args.current?.provider && m.id === args.current?.model)) continue;
      let rate: [number, number] | undefined; let assumed: boolean;
      try { const r = rateFor(provider as never, m.id) as unknown as { rate: [number, number]; assumed: boolean }; rate = r.rate; assumed = r.assumed; } catch { rate = undefined; assumed = true; }
      if (seat.resource === 'ollama') continue; // retired local seat from an old job: never offered
      const connected = connectedOf(provider);
      const authority = authorityBlock({ job: args.job, role: seat, provider, model: m.id, connections: args.connections, task:args.task });
      const blocked = !connected ? 'provider not connected'
        : args.job.settings.jobCeilingUsd > 0 && args.remainingUsd <= 0 ? 'job ceiling reached'
        : authority;
      const remaining=Math.min(args.remainingUsd,seat.ceilingUsd>0?Math.max(0,seat.ceilingUsd-(args.job.spendByRole[seat.id]??0)):Infinity);
      const projection=taskNeedsExecution(args.job,args.task)&&seat.canWrite?executionFailoverProjection(args.job,seat,provider,m.id,args.task,remaining):{reservationUsd:failoverReservation(args.job,seat,provider,m.id,args.task),unknownApproved:args.job.settings.allowUnknownSpend,aggregateBounded:false,knownReserveUsd:0,blocked:undefined};
      out.push({ ...projection, executionRoleId:seat.id, seat, provider, model: m.id, connected, costKnown: !assumed, costPer1kOut: rate?.[1] ?? 0, blocked:blocked??projection.blocked });
    }
  }
  return out.sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked) || Number(!a.costKnown)-Number(!b.costKnown) || (a.costKnown&&b.costKnown?a.costPer1kOut-b.costPer1kOut:0));
}

/** Candidate evidence drives both Plan coverage and recovery copy. */
export function replacementBlockSummary(candidates:ReplacementCandidate[],remainingUsd:number,policy:string):string {
 const reasons=candidates.map(c=>`${c.seat?.name??c.executionRoleId??c.model} (${c.model}): ${c.blocked??(!c.connected?'provider not connected':c.reservationUsd==null&&!c.unknownApproved?'Unknown spend not approved':(c.reservationUsd??c.knownReserveUsd??Infinity)>remainingUsd?'known reservation exceeds remaining headroom':policy==='resume-same'?'same-seat policy excludes this replacement':'not eligible under the approved recovery policy')}`);
 return reasons.length?`No compatible approved replacement. ${reasons.join('; ')}. Checkpoint retained; owner decision required.`:'No other approved execution seat is available; single-seat recovery is exhausted. Checkpoint retained; owner decision required.';
}

/**
 * §14 — conservative automatic failover. Only for a resumable interruption,
 * only an eligible replacement, only at the same cost class or cheaper, only
 * inside the remaining ceiling, and never when cost or eligibility is unknown.
 */
export function autoReplacement(args: {
  policy: JobLedger['failover'];
  interrupted: { provider?: string; model?: string };
  candidates: ReplacementCandidate[];
  remainingUsd: number;
  resumable: boolean;
  /** Cost/1k out of the interrupted worker; omitted = look it up. */
  interruptedCostPer1kOut?: number;
  interruptedCostKnown?: boolean;
}): { candidate?: ReplacementCandidate; reason: string } {
  if (args.policy === 'cost-aware' || args.policy === 'resume-same') {
    if (!args.resumable) return {reason:'No resumable checkpoint; owner decision required.'};
    const safe = args.candidates.filter(c => !c.blocked && c.connected && (c.reservationUsd != null ? c.reservationUsd <= args.remainingUsd : c.unknownApproved===true && c.aggregateBounded===false && c.knownReserveUsd!=null && c.knownReserveUsd<=args.remainingUsd));
    const pick = args.policy === 'resume-same' ? safe.find(c => c.provider === args.interrupted.provider && c.model === args.interrupted.model) : safe.sort((a,b)=>Number(a.reservationUsd==null)-Number(b.reservationUsd==null)||(a.reservationUsd??a.knownReserveUsd!)-(b.reservationUsd??b.knownReserveUsd!)||a.model.localeCompare(b.model))[0];
    return pick ? {candidate:pick,reason:`${args.policy}: ${pick.model}; ${pick.reservationUsd==null?'owner-approved Unknown total; known subtotal':'bounded reservation'} $${(pick.reservationUsd??pick.knownReserveUsd!).toFixed(4)} fits the existing remaining wallet.`} : {reason:replacementBlockSummary(args.candidates,args.remainingUsd,args.policy)};
  }
  if (args.policy !== 'auto-same-or-cheaper') return { reason: 'Failover policy is “Ask me”: the task waits for your choice.' };
  if (!args.resumable) return { reason: 'The worker did not stop for a resumable reason; this is a repair or owner decision.' };
  let looked: { rate: [number, number]; assumed: boolean } | null;
  try {
    looked = args.interrupted.model
      ? (rateFor(args.interrupted.provider as never, args.interrupted.model) as unknown as { rate: [number, number]; assumed: boolean })
      : null;
  } catch { looked = null; }
  const currentCost = args.interruptedCostPer1kOut ?? looked?.rate?.[1];
  const currentKnown = args.interruptedCostKnown ?? (!!looked && !looked.assumed);
  if (!currentKnown || currentCost === undefined) return { reason: 'The interrupted worker’s cost class is unknown, so LocAI will not choose for you.' };
  if (args.remainingUsd <= 0) return { reason: 'No ceiling headroom remains; raise the ceiling or choose a worker yourself.' };
  const pick = args.candidates.find(c => !c.blocked && c.connected && c.costKnown && c.costPer1kOut <= currentCost);
  if (!pick) return { reason: 'No connected replacement with a known cost at or below the interrupted worker’s class.' };
  return { candidate: pick, reason: `Auto-failover to ${pick.model} (${pick.provider}); same cost class or cheaper, inside the ceiling.` };
}

/**
 * §16 — the replacement continues the SAME candidate workspace. Drift between
 * the checkpoint and workspace truth pauses instead of fabricating continuity.
 */
export function workspaceDriftReason(ledger: TaskLedger, liveFingerprint: string | undefined): string | null {
  const mutated = (ledger.filesChanged?.length ?? 0) > 0;
  if (mutated && !ledger.workspaceFingerprint) {
    return 'The contained workspace changed but no durable checkpoint fingerprint was stored. Resume is blocked until the workspace is reconciled.';
  }
  if (!ledger.workspaceFingerprint || !liveFingerprint) return null;
  return ledger.workspaceFingerprint === liveFingerprint
    ? null
    : `The contained workspace changed since this checkpoint (${ledger.workspaceFingerprint} → ${liveFingerprint}). Review the diff before resuming.`;
}

/**
 * §16 / v6.6.4.2 — THE ONE continuity authority. Resume, Auto-failover and the
 * scheduler's own pre-flight all ask this; none of them may reach its own
 * verdict.
 *
 * `workspaceDriftReason` alone judges the task ledger held in MEMORY. After a
 * reload the in-memory ledger is gone and what remains is the last copy that
 * reached storage — which, when a post-mutation checkpoint failed, is the copy
 * written BEFORE the mutation was recorded. Such a ledger shows no changed
 * files and no fingerprint, so the task-level check finds nothing to object to
 * while the contained workspace still holds the edit. That is the "missing
 * fingerprint read as no drift" hole.
 *
 * So the live workspace must be ACCOUNTED FOR by durable evidence: it is the
 * untouched baseline, or it matches this task's own durable checkpoint, or it
 * matches the job ledger's durable workspace fingerprint. Anything else is
 * unproven continuity and blocks.
 */
export function resumeContinuityReason(args: {
  task: TaskLedger;
  jobLedger?: JobLedger | null;
  liveFingerprint?: string;
  /** True when the contained workspace is identical to the staged baseline. */
  workspaceClean?: boolean;
  /** v6.6.6.9 reissue A5 — which file authority this job has. v6.8.8.5 session 3: required. Cause (Ty, 12-03,
   *  job_mx7mlc44_6mv6): tryAutoFailover asked without it, so it judged a job by the contained-workspace rule whatever it
   *  was, and its verdict differed from Resume's and the scheduler's. Every caller now says which authority the job has. */
  authority: 'contained-workspace' | 'standalone-job-files';
}): string | null {
  /* A Standalone job has NO contained repository workspace: its continuity is
     the Build Ledger checkpoint + its Job Files. Contained-workspace fingerprint
     reconciliation does not apply and must never block (or be offered). */
  if (args.authority === 'standalone-job-files') return null;
  /* v6.8.8.5 session 3: the rule above, as written: a task that changed files but holds no fingerprint of its own (a
     checkpoint written before session 3 erased it: hub.ts copyFingerprint) is accounted for when the live copy matches
     the job ledger's durable fingerprint, which every write stores. Before, the task-level verdict refused first and the
     job-level evidence was never read. */
  if ((args.task.filesChanged?.length ?? 0) > 0 && !args.task.workspaceFingerprint && args.liveFingerprint
    && args.jobLedger?.workspaceFingerprint === args.liveFingerprint) return null;
  const drift = workspaceDriftReason(args.task, args.liveFingerprint);
  if (drift) return drift;
  /* A task with its own durable fingerprint was already judged above. */
  if (args.task.workspaceFingerprint) return null;
  /* Nothing has been changed, so there is no continuity to prove. */
  if (args.workspaceClean) return null;
  /* Nothing observed about the workspace: do not invent a verdict either way. */
  if (!args.liveFingerprint) return null;
  if (args.jobLedger?.workspaceFingerprint === args.liveFingerprint) return null;
  return `The contained workspace has changed (${args.liveFingerprint}) but no durable Build Ledger checkpoint accounts for it. `
    + 'The last checkpoint that reached storage predates the change, so continuity is unproven. '
    + 'Resume is blocked until the workspace is reconciled and checkpointed.';
}

export function attemptSummary(a: WorkerAttempt): string {
  const end = a.outcome === 'running' ? 'running' : a.outcome;
  return `${a.model ?? 'worker'} (${a.provider ?? '?'}) · ${end}${a.interruption ? ` · ${a.interruption}` : ''} · ${a.toolActions} tool actions · ${a.filesChanged.length} files changed`;
}
