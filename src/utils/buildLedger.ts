// ── buildLedger.ts (v6.6.4 §7–§9) — THE BUILD OWNS THE STATE ────────────────
//
// Models temporarily work on a build; they do not own it. Everything a
// replacement worker needs to continue lives here, durably, outside any model
// conversation: worker leases, attempt lineage, tool/check receipts, the
// files a task read and changed, the workspace fingerprint it worked against,
// a short checkpoint summary and exactly one machine-readable next action.
//
// The contained candidate workspace remains EXECUTION TRUTH. This ledger is
// evidence about it, never a second copy of it.

import { idbGet, idbPutStrict, idbDelete } from './idb';

export type LeaseState = 'available' | 'leased' | 'paused' | 'stale' | 'completed' | 'blocked';
export type TaskLedgerState = 'pending' | 'running' | 'interrupted' | 'blocked' | 'complete';
export type FailoverPolicy = 'ask' | 'auto-same-or-cheaper' | 'resume-same' | 'cost-aware';

/** Interruptions that mean "the worker stopped", never "the code is wrong". */
export type InterruptionClass =
  | 'provider-unavailable' | 'usage-limit' | 'context-ceiling' | 'transport'
  | 'reload' | 'owner-pause' | 'stale-lease' | 'tool-ceiling' | 'cost-uncertainty' | 'execution-allowance' | 'role-budget' | 'provider-account-config' | 'credential-required' | 'runtime-terminated' | 'stale-runtime' | 'execution-budget';

const RESUMABLE = new Set<string>(['provider-account-config','credential-required','runtime-terminated','stale-runtime','execution-budget','cost-uncertainty','execution-allowance','role-budget','provider-unavailable', 'usage-limit', 'rate-limit', 'context-ceiling', 'transport', 'timeout', 'truncated', 'reload', 'owner-pause', 'stale-lease', 'tool-ceiling', 'empty-completion']);
/** Code/verification outcomes belong to repair, not to worker failover (§8). */
const NOT_FAILOVER = new Set<string>(['verification', 'invalid-config', 'runtime', 'spend-ceiling', 'cancelled', 'missing-tool']);

/** Is this stop reason a resumable worker interruption? */
export function isResumableInterruption(failureClass: string | undefined): boolean {
  if (!failureClass) return false;
  if (NOT_FAILOVER.has(failureClass)) return false;
  return RESUMABLE.has(failureClass);
}

export function interruptionFor(failureClass: string | undefined): InterruptionClass | undefined {
  switch (failureClass) {
    case 'provider-unavailable': return 'provider-unavailable';
    case 'usage-limit': case 'rate-limit': return 'usage-limit';
    case 'context-ceiling': case 'truncated': return 'context-ceiling';
    case 'timeout': case 'transport': case 'empty-completion': return 'transport';
    case 'reload': return 'reload';
    case 'owner-pause': return 'owner-pause';
    case 'stale-lease': return 'stale-lease';
    case 'cost-uncertainty': return 'cost-uncertainty';
    case 'execution-allowance': return 'execution-allowance';
    case 'role-budget': return 'role-budget';
    case 'provider-account-config': case 'credential-required': case 'runtime-terminated': case 'stale-runtime': case 'execution-budget': return failureClass;
    case 'tool-ceiling': return 'tool-ceiling';
    default: return undefined;
  }
}

export interface Receipt {
  at: number;
  kind: 'tool' | 'check' | 'note';
  name: string;
  ok: boolean;
  detail?: string;
  /** Workspace/file fingerprint this receipt was produced against. */
  fingerprint?: string;
  logicalRoleId?:string; executionRoleId?:string; attemptId?:string; provider?:string; model?:string; environmentId?:string; resumedFromAttemptId?:string; requestId?:string;
}

export interface WorkerAttempt {
  id: string;
  taskId: string;
  roleId: string;
  environmentId?: string;
  provider?: string;
  model?: string;
  startedAt: number;
  endedAt?: number;
  spendUsd: number;
  outcome: 'running' | 'interrupted' | 'completed' | 'failed' | 'superseded';
  stopReason?: string;
  interruption?: InterruptionClass;
  /** Exact typed cause, retained even when it is not a resumable interruption. */
  failureClass?: string;
  toolActions: number;
  filesRead: string[];
  filesChanged: string[];
  /** The checkpoint this attempt resumed from, when it is a replacement. */
  resumedFromAttemptId?: string;
  /** v6.6.6.6 — dependency inputs this attempt worked against. */
  inputFingerprint?: string;
  /** v6.6.6.6 — set when a dependency changed after this attempt; the attempt stays in history. */
  invalidated?: { at: number; reason: string; byInputFingerprint?: string };
}

export interface TaskLease {
  state: LeaseState;
  ownerAttemptId?: string;
  startedAt?: number;
  lastActivityAt?: number;
  /** No activity past this instant means the lease may be reclaimed. */
  staleAt?: number;
}

export interface TaskLedger {
  economicLegacyAttemptUsd?:Record<string,number>;
  taskId: string;
  title: string;
  roleId: string;
  environmentId?: string;
  provider?: string;
  model?: string;
  state: TaskLedgerState;
  lease: TaskLease;
  attempts: WorkerAttempt[];
  filesRead: string[];
  filesChanged: string[];
  workspaceFingerprint?: string;
  /**
   * v6.6.6.6 — CHECKPOINT VALIDITY INCLUDES INPUTS. The fingerprint of the
   * dependency outputs (result hashes, file content hashes, revisions) the
   * current checkpoint was produced against. When the live dependency outputs
   * no longer match, the checkpoint is stale by definition: it is invalidated
   * and the task starts a FRESH attempt instead of resuming.
   */
  inputFingerprint?: string;
  receipts: Receipt[];
  lastCheck?: { at: number; passed: boolean; detail: string };
  blockReason?: string;
  /** v6.6.6.2 Gate A — typed blocker authority, persisted at the boundary. */
  blockerClass?: string;
  checkpointSummary?: string;
  /** Exactly one machine-readable next action. */
  nextAction: string;
  spendUsd: number;
  updatedAt: number;
  /** v6.6.4.1 — one Auto-failover opportunity per recorded interruption. */
  failoverOpportunityId?: string;
  autoFailoverClaim?: {
    opportunityId: string;
    claimedAt: number;
    provider: string;
    model: string;
    outcome?: 'claimed' | 'launched' | 'failed-before-attempt';
  };
}

export interface JobLedger {
  version: 1;
  jobId: string;
  workspaceId?: string;
  baseline?: { kind: string; label?: string; fingerprint?: string };
  workspaceFingerprint?: string;
  state: 'idle' | 'running' | 'paused' | 'blocked' | 'complete';
  failover: FailoverPolicy;
  ceilingUsd: number;
  totalUsd: number;
  lastCheckpointAt: number;
  activeTaskIds: string[];
  attentionReason?: string;
  tasks: Record<string, TaskLedger>;
}

export const LEASE_STALE_MS = 3 * 60_000;
const RECEIPT_KEEP = 200;
const key = (jobId: string) => `hub:ledger:${jobId}`;
const ledgers = new Map<string, JobLedger>();
const listeners = new Set<() => void>();
let writer: (k: string, text: string) => Promise<void> = (k, text) => idbPutStrict(k, text);
/** Test seam. */
export function __setLedgerWriterForTests(fn: ((k: string, text: string) => Promise<void>) | null): void {
  writer = fn ?? ((k, text) => idbPutStrict(k, text));
}
const emit = () => { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } };
export function subscribeLedgers(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

function blank(jobId: string): JobLedger {
  return { version: 1, jobId, state: 'idle', failover: 'ask', ceilingUsd: 0, totalUsd: 0, lastCheckpointAt: Date.now(), activeTaskIds: [], tasks: {} };
}

export function peekLedger(jobId: string): JobLedger | null { return ledgers.get(jobId) ?? null; }
/** v6.6.6.6 Gate I1 — a discarded never-run draft takes its ledger with it (memory and storage). */
export function discardJobLedger(jobId: string): void {
  ledgers.delete(jobId);
  void idbDelete(key(jobId)).catch(() => { /* storage unavailable: the in-memory ledger is already gone */ });
}

export async function loadLedger(jobId: string): Promise<JobLedger> {
  const cached = ledgers.get(jobId);
  if (cached) return cached;
  let found: JobLedger | null = null;
  try {
    const raw = await idbGet(key(jobId));
    if (typeof raw === 'string' && raw) found = JSON.parse(raw) as JobLedger;
  } catch { found = null; }
  const ledger = found?.version === 1 ? found : blank(jobId);
  ledgers.set(jobId, ledger);
  emit();
  return ledger;
}

/** Persist now. Checkpoints are only worth having when they survive a reload. */
export async function saveLedger(jobId: string): Promise<boolean> {
  const ledger = ledgers.get(jobId);
  if (!ledger) return false;
  try { await writer(key(jobId), JSON.stringify(ledger)); return true; }
  catch (e) { console.warn('[ledger] checkpoint write failed', e); return false; }
}

function mutate(jobId: string, fn: (l: JobLedger) => void): JobLedger {
  const ledger = ledgers.get(jobId) ?? blank(jobId);
  fn(ledger);
  ledger.lastCheckpointAt = Date.now();
  ledgers.set(jobId, ledger);
  emit();
  void saveLedger(jobId);
  return ledger;
}

export function ensureTaskLedger(jobId: string, task: { id: string; title: string; roleId: string }): TaskLedger {
  const ledger = mutate(jobId, l => {
    if (!l.tasks[task.id]) {
      l.tasks[task.id] = {
        taskId: task.id, title: task.title, roleId: task.roleId, state: 'pending',
        lease: { state: 'available' }, attempts: [], filesRead: [], filesChanged: [], receipts: [],
        nextAction: 'Start the task.', spendUsd: 0, updatedAt: Date.now(),
      };
    } else if(l.tasks[task.id].roleId!==task.roleId) {
      // Repair legacy overwritten logical identity from the canonical Hub task; history stays verbatim.
      l.tasks[task.id].roleId=task.roleId;
    }
  });
  return ledger.tasks[task.id];
}

export function updateJobLedger(jobId: string, patch: Partial<Omit<JobLedger, 'tasks' | 'jobId' | 'version'>>): void {
  mutate(jobId, l => { Object.assign(l, patch); });
}

/** Projection by immutable economic attempt IDs. Historical known attempt
 * charges without native requests remain as a stable migration subtotal. */
export function projectBuildLedgerEconomics(jobId:string,totalUsd:number,tasks:Array<{taskId:string;knownUsd:number;byAttempt:Record<string,number>}>):void {
 const ledger=ledgers.get(jobId);if(!ledger)return;
 let changed=ledger.totalUsd!==totalUsd;
 for(const scope of tasks){const task=ledger.tasks[scope.taskId];if(!task)continue;
  if(!task.economicLegacyAttemptUsd){task.economicLegacyAttemptUsd=Object.fromEntries(task.attempts.map(a=>[a.id,Math.max(0,a.spendUsd-(scope.byAttempt[a.id]??0))]));changed=true;}
  if(task.spendUsd!==scope.knownUsd){task.spendUsd=scope.knownUsd;changed=true;}
  for(const attempt of task.attempts){const known=(task.economicLegacyAttemptUsd[attempt.id]??0)+(scope.byAttempt[attempt.id]??0);if(attempt.spendUsd!==known){attempt.spendUsd=known;changed=true;}}
 }
 if(changed)mutate(jobId,l=>{l.totalUsd=totalUsd;});
}

export function checkpointTask(jobId: string, taskId: string, patch: Partial<Omit<TaskLedger, 'taskId' | 'attempts' | 'receipts'>> & { receipt?: Receipt; addFilesRead?: string[]; addFilesChanged?: string[]; spendDelta?: number }): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    const { receipt, addFilesRead, addFilesChanged, spendDelta, ...rest } = patch;
    Object.assign(t, rest);
    if (addFilesRead?.length) t.filesRead = [...new Set([...t.filesRead, ...addFilesRead])];
    if (addFilesChanged?.length) t.filesChanged = [...new Set([...t.filesChanged, ...addFilesChanged])];
    if (receipt) t.receipts = [...t.receipts, attributeReceipt(t,receipt)].slice(-RECEIPT_KEEP);
    if (spendDelta && !t.economicLegacyAttemptUsd) {
      // §20 — spend is ADDITIVE across attempts; failover never resets it.
      t.spendUsd += spendDelta;
      l.totalUsd += spendDelta;
      const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
      if (active) active.spendUsd += spendDelta;
    }
    t.lease.lastActivityAt = Date.now();
    if (t.lease.state === 'leased') t.lease.staleAt = Date.now() + LEASE_STALE_MS;
    t.updatedAt = Date.now();
  });
}

/** One active writer lease per logical task (§1). */
export function acquireLease(jobId: string, taskId: string, worker: { roleId: string; provider?: string; model?: string; resumedFromAttemptId?: string; inputFingerprint?: string; environmentId?:string }): WorkerAttempt | null {
  const ledger = ledgers.get(jobId);
  const task = ledger?.tasks[taskId];
  if (!ledger || !task) return null;
  if (task.lease.state === 'leased' && task.lease.staleAt && task.lease.staleAt > Date.now()) return null;
  const attempt: WorkerAttempt = {
    id: `wa_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    taskId, roleId: worker.roleId, provider: worker.provider, model: worker.model, environmentId:worker.environmentId,
    startedAt: Date.now(), spendUsd: 0, outcome: 'running', toolActions: 0, filesRead: [], filesChanged: [],
    ...(worker.resumedFromAttemptId ? { resumedFromAttemptId: worker.resumedFromAttemptId } : {}),
    ...(worker.inputFingerprint ? { inputFingerprint: worker.inputFingerprint } : {}),
  };
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    t.attempts = [...t.attempts, attempt];
    t.provider = worker.provider;
    t.model = worker.model;
    // TaskLedger.roleId is the logical owner. The attempt owns execution identity.
    t.state = 'running';
    t.blockReason = undefined;
    t.lease = { state: 'leased', ownerAttemptId: attempt.id, startedAt: Date.now(), lastActivityAt: Date.now(), staleAt: Date.now() + LEASE_STALE_MS };
    if (worker.inputFingerprint) t.inputFingerprint = worker.inputFingerprint;
    t.nextAction = `${worker.model ?? 'worker'} is working on "${t.title}".`;
    l.activeTaskIds = [...new Set([...l.activeTaskIds, taskId])];
    l.state = 'running';
  });
  return attempt;
}

/**
 * v6.6.6.6 — FRESH-ATTEMPT SEMANTICS when a task's inputs changed.
 *
 * A checkpoint describes work done against specific inputs. When a dependency
 * is repaired (or otherwise changes), that checkpoint is stale: resuming it
 * would continue work built on evidence that no longer exists, and its
 * `filesChanged` would (correctly) trip the workspace-continuity guard.
 *
 * Invalidation is therefore not a resume bypass. It:
 *   · keeps every prior attempt, marked `invalidated` with the reason (history);
 *   · releases the lease and returns the task to `pending`;
 *   · clears the ATTEMPT-LOCAL checkpoint (files read/changed, workspace
 *     fingerprint, last check, block reason, next action) — the durable
 *     workspace itself is untouched, so the next attempt may read or replace
 *     the files the previous attempt wrote;
 *   · records the new input fingerprint the fresh attempt must work against.
 * Spend stays additive across attempts.
 */
export function invalidateTaskCheckpoint(jobId: string, taskId: string, args: { reason: string; inputFingerprint?: string }): boolean {
  const ledger = ledgers.get(jobId);
  if (!ledger?.tasks[taskId]) return false;
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    const at = Date.now();
    t.attempts = t.attempts.map(a => a.invalidated ? a : { ...a, invalidated: { at, reason: args.reason, byInputFingerprint: args.inputFingerprint } });
    t.state = 'pending';
    t.lease = { state: 'available' };
    t.filesRead = [];
    t.filesChanged = [];
    t.workspaceFingerprint = undefined;
    t.lastCheck = undefined;
    t.blockReason = undefined;
    t.blockerClass = undefined;
    t.failoverOpportunityId = undefined;
    t.autoFailoverClaim = undefined;
    t.inputFingerprint = args.inputFingerprint;
    t.checkpointSummary = `Inputs changed: ${args.reason}`;
    t.nextAction = `Start a fresh attempt of "${t.title}" against the new inputs.`;
    t.updatedAt = at;
    l.activeTaskIds = l.activeTaskIds.filter(id => id !== taskId);
  });
  return true;
}

function attributeReceipt(task:TaskLedger,receipt:Receipt):Receipt {
 const attempt=task.attempts.find(a=>a.id===task.lease.ownerAttemptId)??latestAttempt(task);
 return {...receipt,logicalRoleId:task.roleId,executionRoleId:attempt?.roleId,attemptId:attempt?.id,provider:attempt?.provider,model:attempt?.model,environmentId:attempt?.environmentId,resumedFromAttemptId:attempt?.resumedFromAttemptId};
}

export function recordToolAction(jobId: string, taskId: string, receipt: Receipt, files?: { read?: string[]; changed?: string[] }): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    t.receipts = [...t.receipts, attributeReceipt(t,receipt)].slice(-RECEIPT_KEEP);
    if (files?.read?.length) t.filesRead = [...new Set([...t.filesRead, ...files.read])];
    if (files?.changed?.length) t.filesChanged = [...new Set([...t.filesChanged, ...files.changed])];
    const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
    if (active) {
      active.toolActions++;
      if (files?.read?.length) active.filesRead = [...new Set([...active.filesRead, ...files.read])];
      if (files?.changed?.length) active.filesChanged = [...new Set([...active.filesChanged, ...files.changed])];
    }
    t.lease.lastActivityAt = Date.now();
    t.lease.staleAt = Date.now() + LEASE_STALE_MS;
    t.updatedAt = Date.now();
  });
}

export function completeLease(jobId: string, taskId: string, summary: string, nextAction = 'Nothing: this task is complete.'): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
    if (active) { active.outcome = 'completed'; active.endedAt = Date.now(); }
    t.state = 'complete';
    t.lease = { ...t.lease, state: 'completed', staleAt: undefined };
    t.checkpointSummary = summary;
    t.nextAction = nextAction;
    t.updatedAt = Date.now();
    l.activeTaskIds = l.activeTaskIds.filter(id => id !== taskId);
  });
}

/** v6.8.2.1 Lane B §lease_review_transition — the worker DELIVERED and its output is persisted; what remains is an
 *  owner/verification decision, not worker execution. The EXECUTION lease ends here (same settlement as `done`), so a
 *  task waiting in Review can never age into a stale lease or be offered "Resume with…". Review attention lives on the
 *  Hub task status, independent of any worker. */
export function completeLeaseForReview(jobId: string, taskId: string, summary: string): void {
  completeLease(jobId, taskId, summary, 'Owner review: inspect the produced output and accept or direct a fix.');
}

/** A worker stopped for a resumable reason: the TASK stays, the lease pauses. */
export function interruptLease(jobId: string, taskId: string, args: { reason: string; failureClass?: string; summary?: string }): void {
  const interruption = interruptionFor(args.failureClass) ?? 'owner-pause';
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
    if (active) { active.outcome = 'interrupted'; active.endedAt = Date.now(); active.stopReason = args.reason; active.interruption = interruption; active.failureClass=args.failureClass; }
    t.state = 'interrupted';
    t.lease = { ...t.lease, state: 'paused', staleAt: undefined };
    if (args.summary) t.checkpointSummary = args.summary;
    t.nextAction = `Resume "${t.title}" with an eligible worker (stopped: ${interruption}).`;
    const attemptId = active?.id ?? `none_${Date.now().toString(36)}`;
    t.failoverOpportunityId = `fo_${attemptId}_${Date.now().toString(36)}`;
    t.autoFailoverClaim = undefined;
    t.updatedAt = Date.now();
    l.activeTaskIds = l.activeTaskIds.filter(id => id !== taskId);
    l.state = 'paused';
    l.attentionReason = `${t.title}: ${interruption}`;
  });
}

/** A non-resumable stop (code/verification/security): repair owns it, not failover. */
/**
 * v6.6.6.2 Gate A — `blockerClass` is STRUCTURED AUTHORITY, recorded here by
 * the code that knew what happened. It is never re-derived from `reason` prose
 * later: a spend refusal and a dropped connection both read as "failed", and
 * exactly one of them is fixed by trying again.
 */
export function blockTask(jobId: string, taskId: string, reason: string, nextAction: string, blockerClass?: string): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
    if (active) { active.outcome = 'failed'; active.endedAt = Date.now(); active.stopReason = reason; active.failureClass=blockerClass; }
    t.state = 'blocked';
    t.lease = { ...t.lease, state: 'blocked', staleAt: undefined };
    t.blockReason = reason;
    t.blockerClass = blockerClass;
    t.nextAction = nextAction;
    t.updatedAt = Date.now();
    l.activeTaskIds = l.activeTaskIds.filter(id => id !== taskId);
    l.state = 'blocked';
  });
}

/**
 * §18 — on load, a lease nobody is working is stale. No daemon: this runs when
 * the Hub opens and never starts a paid worker by itself.
 */
export function reclaimStaleLeases(jobId: string, now = Date.now(), outputSettled?: (taskId: string) => boolean): string[] {
  const reclaimed: string[] = [];
  mutate(jobId, l => {
    for (const t of Object.values(l.tasks)) {
      /* v6.8.2.1 — a task whose output already reached Review/Done is not a lost worker. Repair leases left `leased` (or
         already marked stale) by builds before 6.8.2.1 by SETTLING them, never by offering a replay of finished work. */
      if (outputSettled?.(t.taskId) && ['leased', 'stale', 'paused'].includes(t.lease.state)) {
        const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
        if (active && ['running', 'interrupted'].includes(active.outcome) ) { active.outcome = 'completed'; active.endedAt ??= now; active.interruption = undefined; }
        t.state = 'complete'; t.lease = { ...t.lease, state: 'completed', staleAt: undefined };
        t.nextAction = 'Owner review: inspect the produced output and accept or direct a fix.'; t.failoverOpportunityId = undefined; t.updatedAt = now;
        l.activeTaskIds = l.activeTaskIds.filter(id => id !== t.taskId);
        continue;
      }
      if (t.lease.state !== 'leased') continue;
      if (t.lease.staleAt && t.lease.staleAt > now) continue;
      const active = t.attempts.find(a => a.id === t.lease.ownerAttemptId);
      if (active && active.outcome === 'running') { active.outcome = 'interrupted'; active.endedAt = now; active.interruption = 'stale-lease'; active.stopReason = 'No continuation: the lease went stale (app reload or lost worker).'; }
      t.state = 'interrupted';
      t.lease = { ...t.lease, state: 'stale', staleAt: undefined };
      t.nextAction = `Resume "${t.title}" with an eligible worker (stale lease).`;
      t.updatedAt = now;
      if (!t.failoverOpportunityId) {
        t.failoverOpportunityId = `fo_${active?.id ?? t.taskId}_${now.toString(36)}`;
        t.autoFailoverClaim = undefined;
      }
      reclaimed.push(t.taskId);
    }
    if (reclaimed.length) {
      l.activeTaskIds = l.activeTaskIds.filter(id => !reclaimed.includes(id));
      l.state = 'paused';
      l.attentionReason = `${reclaimed.length} task(s) need a worker`;
    } else if (l.state === 'paused' && !Object.values(l.tasks).some(t => ['paused', 'stale'].includes(t.lease.state))) {
      /* Nothing is waiting for a worker any more: clear the stale-worker attention instead of leaving a phantom panel. */
      l.attentionReason = undefined;
    }
  });
  return reclaimed;
}

/** Tasks waiting for a replacement worker. */
export function resumableTasks(jobId: string): TaskLedger[] {
  const l = ledgers.get(jobId);
  return l ? Object.values(l.tasks).filter(t => t.lease.state === 'paused' || t.lease.state === 'stale') : [];
}

export function latestAttempt(task: TaskLedger): WorkerAttempt | undefined { return task.attempts[task.attempts.length - 1]; }

export function persistWorkspaceFingerprint(jobId: string, taskId: string, fingerprint: string | undefined): void {
  if (!fingerprint) return;
  checkpointTask(jobId, taskId, { workspaceFingerprint: fingerprint });
}

export function clearWorkspaceFingerprint(jobId: string, taskId: string): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    t.workspaceFingerprint = undefined;
    t.updatedAt = Date.now();
  });
}

export function claimAutoFailover(
  jobId: string,
  taskId: string,
  worker: { provider: string; model: string },
): { ok: true; opportunityId: string } | { ok: false; reason: string } {
  const task = ledgers.get(jobId)?.tasks[taskId];
  if (!task) return { ok: false, reason: 'No durable checkpoint for this task.' };
  if (!task.failoverOpportunityId) return { ok: false, reason: 'This interruption has no Auto-failover opportunity.' };
  if (task.autoFailoverClaim && task.autoFailoverClaim.outcome !== 'failed-before-attempt') {
    return { ok: false, reason: `Auto already claimed this interruption for ${task.autoFailoverClaim.model}.` };
  }
  const opportunityId = task.failoverOpportunityId;
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    t.autoFailoverClaim = {
      opportunityId, claimedAt: Date.now(),
      provider: worker.provider, model: worker.model, outcome: 'claimed',
    };
    t.nextAction = `Auto-failover claimed ${worker.model} (${worker.provider}) for "${t.title}".`;
  });
  return { ok: true, opportunityId };
}

export function markAutoFailoverLaunched(jobId: string, taskId: string): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (t?.autoFailoverClaim) t.autoFailoverClaim = { ...t.autoFailoverClaim, outcome: 'launched' };
  });
}

export function failAutoFailoverBeforeAttempt(jobId: string, taskId: string, reason: string): void {
  mutate(jobId, l => {
    const t = l.tasks[taskId];
    if (!t) return;
    if (t.autoFailoverClaim) t.autoFailoverClaim = { ...t.autoFailoverClaim, outcome: 'failed-before-attempt' };
    t.failoverOpportunityId = `fo_retry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    t.nextAction = `Auto-failover did not start (${reason}). Resume "${t.title}" with an eligible worker.`;
    l.attentionReason = `${t.title}: auto-failover did not start`;
  });
}

/** Clear cached ledgers (tests / project switch). */
export function __resetLedgersForTests(): void { ledgers.clear(); }
