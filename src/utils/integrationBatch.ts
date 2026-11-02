// ── integrationBatch.ts (v6.8.6.2 Gate I) — BATCH MODEL INTEGRATION ─────────
//
// Several discovered models → one owner approval → one Model Integration job
// per model, run concurrently → one deterministic combined plan.
//
// What this module does NOT change:
//   · packets: each model keeps its OWN Qualification Packet (learnAndIntegrate);
//     packets never merge.
//   · the preset: every job is the built-in `model-integration` preset as-is
//     ($1 per-job ceiling, maxParallel 1 inside the job, its crew and goal).
//   · finance: no side path. Each job admits every paid request against its own
//     wallet AND the batch wallet (`hub:integration-batch:<id>`, hard, total
//     ceiling) through the existing durable budget (hub.ts runHubWorkerTurn).
//   · the single-model flow: Learn & Integrate on one card is untouched.
//
// The one approval covers, for each listed model: planning with the preset's
// Lead, approving that plan WHEN it stays inside the approved scope, and
// running it. A plan outside that scope (different ceiling, crew, output,
// unknown-price or Full Send) is not approved here; the job waits for the
// owner in Hub, and the rest of the batch continues. A job is driven at most
// once by the runner; anything it cannot finish becomes the owner's to look
// at, never an automatic paid retry.
import {
  learnAndIntegrate, packetBrief, packets, isHubCandidate, PACKET_FIELDS,
  type DiscoveredModel, type QualificationPacket,
} from './modelDiscovery';
import {
  BUILT_IN_JOB_PRESETS, newJob, roleFromPreset, deriveJobPhase, type HubJob, type JobPreset, type RolePreset,
} from './hub';
import { selectedPosture } from './spendPosture';
import { defaultTextModel } from './modelDefaults';
import { combineIntegrationBatchPlan, type BatchJobSettlement, type BatchPlan, type BatchPlanInputFile } from './integrationBatchPlan';

export const INTEGRATION_BATCH_KEY = 'hub:integration-batches';
export const BATCH_CONCURRENCY_DEFAULT = 3;
export const BATCH_CONCURRENCY_MIN = 1;
export const BATCH_CONCURRENCY_MAX = 4;

export interface IntegrationBatchModel { packetId: string; provider: string; model: string; jobId?: string }
export interface IntegrationBatchApproval {
  approvedAt: number;
  /** What was approved: the models and money. Concurrency is pacing, not scope. */
  fingerprint: string;
  perJobCeilingUsd: number;
  totalCeilingUsd: number;
}
export interface IntegrationBatch {
  schema: 1;
  id: string;
  createdAt: number;
  models: IntegrationBatchModel[];
  /** From the model-integration preset; never edited per batch. */
  perJobCeilingUsd: number;
  concurrency: number;
  approval?: IntegrationBatchApproval;
  plan?: { name: string; markdown: string; combinedAt: number; qualified: number; excluded: number };
  dismissedAt?: number;
}

export function modelIntegrationPreset(): JobPreset {
  const p = BUILT_IN_JOB_PRESETS.find(x => x.id === 'model-integration');
  if (!p) throw new Error('The Model Integration preset is missing.');
  return p;
}

// ── store ─────────────────────────────────────────────────────────────────
const listeners = new Set<() => void>();
function load(): IntegrationBatch[] {
  try { const raw = JSON.parse(localStorage.getItem(INTEGRATION_BATCH_KEY) ?? '[]'); return Array.isArray(raw) ? raw.filter(b => b?.schema === 1) : []; } catch { return []; }
}
function save(list: IntegrationBatch[]): void {
  const raw = JSON.stringify(list.slice(-50));
  localStorage.setItem(INTEGRATION_BATCH_KEY, raw);
  if (localStorage.getItem(INTEGRATION_BATCH_KEY) !== raw) throw new Error('The integration batch could not be saved.');
  for (const fn of [...listeners]) { try { fn(); } catch { /* observers never own the batch */ } }
}
function update(id: string, change: (b: IntegrationBatch) => IntegrationBatch): IntegrationBatch {
  let out: IntegrationBatch | undefined;
  const list = load().map(b => (b.id === id ? (out = change(b)) : b));
  if (!out) throw new Error('That integration batch no longer exists.');
  save(list);
  return out;
}
export function integrationBatches(): IntegrationBatch[] { return load(); }
export function integrationBatch(id: string): IntegrationBatch | undefined { return load().find(b => b.id === id); }
export function subscribeIntegrationBatches(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function __resetIntegrationBatchesForTests(): void { try { localStorage.removeItem(INTEGRATION_BATCH_KEY); } catch { /* */ } }

// ── creating and approving ────────────────────────────────────────────────
export const batchTotalCeilingUsd = (b: Pick<IntegrationBatch, 'perJobCeilingUsd' | 'models'>): number =>
  Math.round(b.perJobCeilingUsd * b.models.length * 100) / 100;
export const clampConcurrency = (n: number): number =>
  Math.min(BATCH_CONCURRENCY_MAX, Math.max(BATCH_CONCURRENCY_MIN, Number.isFinite(n) ? Math.round(n) : BATCH_CONCURRENCY_DEFAULT));
function scopeFingerprint(b: Pick<IntegrationBatch, 'models' | 'perJobCeilingUsd'>): string {
  return JSON.stringify({ models: b.models.map(m => [m.packetId, m.provider, m.model]), perJobCeilingUsd: b.perJobCeilingUsd, totalCeilingUsd: batchTotalCeilingUsd(b) });
}

/**
 * Learn & Integrate selected: ONE packet per model (reused if it exists) and an
 * UNAPPROVED batch. Nothing is paid and no job exists until the owner approves.
 * Non-chat models are not Hub candidates and are refused here, as on one card.
 */
export function prepareIntegrationBatch(selected: ReadonlyArray<Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account' | 'modelClass'>>, now = Date.now()): IntegrationBatch {
  const refused = selected.filter(d => !isHubCandidate(d));
  if (refused.length) throw new Error(`Not a Hub candidate: ${refused.map(d => d.model).join(', ')}. Qualify non-chat models on their own surface.`);
  const seen = new Set<string>();
  const models: IntegrationBatchModel[] = [];
  for (const d of selected) {
    const p = learnAndIntegrate(d, now);
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    models.push({ packetId: p.id, provider: p.provider, model: p.model });
  }
  if (!models.length) throw new Error('Select at least one model.');
  const batch: IntegrationBatch = {
    schema: 1, id: `ib_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`, createdAt: now, models,
    perJobCeilingUsd: modelIntegrationPreset().settings?.jobCeilingUsd ?? 1, concurrency: BATCH_CONCURRENCY_DEFAULT,
  };
  save([...load(), batch]);
  return batch;
}
export function setBatchConcurrency(id: string, n: number): IntegrationBatch { return update(id, b => ({ ...b, concurrency: clampConcurrency(n) })); }
export function approveIntegrationBatch(id: string, now = Date.now()): IntegrationBatch {
  return update(id, b => {
    if (b.approval) return b;
    if (!b.models.length) throw new Error('This batch has no models.');
    return { ...b, approval: { approvedAt: now, fingerprint: scopeFingerprint(b), perJobCeilingUsd: b.perJobCeilingUsd, totalCeilingUsd: batchTotalCeilingUsd(b) } };
  });
}
/** Before approval a batch is only a proposal: discarding deletes it. After, it can only be hidden once settled. */
export function discardIntegrationBatch(id: string): void {
  const b = integrationBatch(id);
  if (!b) return;
  if (b.approval) throw new Error('An approved batch cannot be discarded; hide it once its jobs have settled.');
  save(load().filter(x => x.id !== id));
}
export function dismissIntegrationBatch(id: string, now = Date.now()): void { update(id, b => ({ ...b, dismissedAt: now })); }
function attachJob(id: string, packetId: string, jobId: string): void {
  update(id, b => ({ ...b, models: b.models.map(m => (m.packetId === packetId ? { ...m, jobId } : m)) }));
}

/** Plain lines for the one approval card. */
export function batchApprovalSummary(b: IntegrationBatch): { lines: string[]; perJobCeilingUsd: number; totalCeilingUsd: number; concurrency: number } {
  return {
    lines: b.models.map(m => `${m.provider} / ${m.model} — one Model Integration job, hard stop at $${b.perJobCeilingUsd.toFixed(2)}`),
    perJobCeilingUsd: b.perJobCeilingUsd, totalCeilingUsd: batchTotalCeilingUsd(b), concurrency: b.concurrency,
  };
}

// ── jobs ──────────────────────────────────────────────────────────────────
/**
 * The batch job: exactly what the Hub composer creates from the
 * `model-integration` preset (settings, crew, default models), standalone,
 * with a HARD posture at the approved per-job ceiling and the batch tag.
 */
export function buildBatchJob(b: IntegrationBatch, m: IntegrationBatchModel, packet: QualificationPacket,
  rolePresets: RolePreset[], catalogs: Record<string, Array<{ id: string }>>): HubJob {
  if (!b.approval) throw new Error('The batch is not approved.');
  const preset = modelIntegrationPreset();
  const ceiling = b.approval.perJobCeilingUsd;
  const job = newJob(`Model Integration · ${m.model}`, '', `${preset.goal ?? ''}\n\n${packetBrief(packet)}`, {
    ...preset.settings, jobCeilingUsd: ceiling, output: 'job', sourcePolicy: 'none', filesInScope: [], namedSources: [],
    allowUnknownSpend: false, spendPosture: selectedPosture('hard', ceiling, b.approval.approvedAt),
  });
  job.workspaceKind = 'standalone';
  job.presetName = preset.name;
  job.roles = (preset.crew ?? []).map(name => rolePresets.find(r => r.name === name)).filter((r): r is RolePreset => !!r)
    .map(p => roleFromPreset(p, defaultTextModel(p.provider, catalogs[p.provider])));
  job.integrationBatch = { batchId: b.id, packetId: m.packetId, batchCeilingUsd: b.approval.totalCeilingUsd };
  return job;
}

/** Crew seats the preset cannot fill from the connected catalogs (shown on the approval card). */
export function batchCrewProblems(rolePresets: RolePreset[], catalogs: Record<string, Array<{ id: string }>>): string[] {
  return (modelIntegrationPreset().crew ?? []).flatMap(name => {
    const p = rolePresets.find(r => r.name === name);
    if (!p) return [`${name}: role preset missing`];
    return p.model || defaultTextModel(p.provider, catalogs[p.provider]) ? [] : [`${name}: no ${p.provider} model available`];
  });
}

/** Why the runner may NOT approve this job's plan under the batch approval (undefined = inside scope). */
export function batchScopeProblem(b: IntegrationBatch, job: HubJob): string | undefined {
  const a = b.approval;
  if (!a) return 'The batch is not approved.';
  if (a.fingerprint !== scopeFingerprint(b)) return 'The batch changed after approval.';
  if (job.integrationBatch?.batchId !== b.id) return 'This job is not part of the batch.';
  if (job.integrationBatch.batchCeilingUsd !== a.totalCeilingUsd) return 'The batch ceiling on this job differs from the approved total.';
  if (job.settings.jobCeilingUsd !== a.perJobCeilingUsd) return `The job ceiling is $${job.settings.jobCeilingUsd.toFixed(2)}, not the approved $${a.perJobCeilingUsd.toFixed(2)}.`;
  if (job.settings.spendPosture?.mode !== 'hard') return 'The job is no longer a hard stop.';
  if (job.settings.allowUnknownSpend) return 'Unknown-price spend was enabled on this job.';
  if (job.settings.fullSend && !job.settings.fullSend.disarmedAt) return 'Full Send was armed on this job.';
  if (job.settings.output !== 'job' || job.projectId || job.codeJob) return 'The job now writes outside its own workspace.';
  const crew = (modelIntegrationPreset().crew ?? []).slice().sort().join('|');
  if (job.roles.map(r => r.name).sort().join('|') !== crew) return 'The crew differs from the Model Integration preset.';
  const empty = job.roles.filter(r => !r.model).map(r => r.name);
  if (empty.length) return `No model is selected for ${empty.join(', ')}; choose one in Team.`;
  return undefined;
}

/** How one model of the batch stands, for pacing and for Combine. */
export type BatchModelState = 'queued' | 'ready' | 'active' | BatchJobSettlement;
export function batchModelState(m: IntegrationBatchModel, job: HubJob | undefined, runtime: { busy?: boolean; driving?: boolean } = {}): { state: BatchModelState; reason?: string } {
  if (!m.jobId) return { state: 'queued' };
  if (!job) return { state: 'blocked', reason: 'The Hub job is missing.' };
  if (runtime.driving || runtime.busy) return { state: 'active' };
  const phase = deriveJobPhase(job);
  if (job.archivedAt) return { state: 'stopped', reason: 'Job was archived.' };
  if (phase === 'complete') return job.objectiveDisposition === 'rejected' ? { state: 'failed', reason: 'You rejected the job\'s result.' } : { state: 'complete' };
  if (phase === 'stopped') return { state: 'stopped', reason: 'Job was stopped.' };
  if (phase === 'needs-review') return { state: 'awaiting-review' };
  if (phase === 'review-required') return { state: 'failed', reason: 'The closing review found the goal was not met.' };
  /* Never driven yet: the runner may plan/approve/run it. Driven before and left
     here means it needs the owner (never an automatic paid retry). */
  if (!job.integrationBatch?.drivenAt && (phase === 'draft' || phase === 'team' || phase === 'awaiting-approval')) return { state: 'ready' };
  return { state: 'blocked', reason: `Job is ${phase.replace(/-/g, ' ')} and needs your look in Hub.` };
}

/** Pure pacing: which models to start now, honouring the concurrency limit. */
export function batchSchedule(b: IntegrationBatch, states: BatchModelState[]): number[] {
  if (!b.approval) return [];
  const active = states.filter(s => s === 'active').length;
  const slots = Math.max(0, clampConcurrency(b.concurrency) - active);
  const out: number[] = [];
  states.forEach((s, i) => { if (out.length < slots && (s === 'queued' || s === 'ready')) out.push(i); });
  return out;
}
/** Settled = nothing left for the runner; Combine can run. Awaiting review is not settled. */
export const batchSettled = (states: BatchModelState[]): boolean =>
  states.length > 0 && states.every(s => s === 'complete' || s === 'failed' || s === 'blocked' || s === 'stopped');
/** Nothing running or startable: Combine may run now (models awaiting review are excluded with that reason). */
export const batchIdle = (states: BatchModelState[]): boolean =>
  states.length > 0 && states.every(s => s !== 'active' && s !== 'queued' && s !== 'ready');

// ── the runner ────────────────────────────────────────────────────────────
export interface BatchRunnerOps {
  getJob(id: string): HubJob | undefined;
  addJob(job: HubJob): void;
  markDriven(jobId: string, at: number): void;
  isBusy(jobId: string): boolean;
  plan(jobId: string): Promise<void>;
  approve(jobId: string): boolean;
  run(jobId: string): Promise<void>;
  log(jobId: string, text: string): void;
  rolePresets: RolePreset[];
  catalogs: Record<string, Array<{ id: string }>>;
  now?: () => number;
}
const driving = new Set<string>();
export const isBatchDriving = (jobId: string): boolean => driving.has(jobId);

/** Plan → approve inside scope → run, once. Errors stay with this job. */
export async function driveBatchJob(b: IntegrationBatch, jobId: string, ops: BatchRunnerOps): Promise<void> {
  if (driving.has(jobId)) return;
  driving.add(jobId);
  try {
    ops.markDriven(jobId, ops.now?.() ?? Date.now());
    let job = ops.getJob(jobId);
    if (!job) return;
    const pre = batchScopeProblem(b, job);
    if (pre) { ops.log(jobId, `Batch ${b.id}: not started — ${pre} Open the job to decide.`); return; }
    if (!job.tasks.length || job.status === 'draft') { await ops.plan(jobId); job = ops.getJob(jobId); }
    if (!job || job.status !== 'planned' || !job.tasks.length) { if (job) ops.log(jobId, `Batch ${b.id}: planning did not produce an approvable plan. The job waits for you; the rest of the batch continues.`); return; }
    const scope = batchScopeProblem(b, job);
    if (scope) { ops.log(jobId, `Batch ${b.id}: plan not approved under the batch approval — ${scope} The job waits for you.`); return; }
    if ((!job.consentAt || job.planStale) && !ops.approve(jobId)) { ops.log(jobId, `Batch ${b.id}: the plan has approval blockers. The job waits for you; the rest of the batch continues.`); return; }
    ops.log(jobId, `Batch ${b.id}: plan approved under the batch approval (hard stop $${b.approval!.perJobCeilingUsd.toFixed(2)} for this job, $${b.approval!.totalCeilingUsd.toFixed(2)} for the batch).`);
    await ops.run(jobId);
  } catch (error) {
    ops.log(jobId, `Batch ${b.id}: ${error instanceof Error ? error.message : String(error)} The rest of the batch continues.`);
  } finally {
    driving.delete(jobId);
  }
}

/**
 * One pass over every approved, unsettled batch: create due jobs and start up
 * to `concurrency` of them. Idempotent; call it whenever jobs or batches change.
 * Returns the drives it started (tests await them).
 */
export function tickIntegrationBatches(ops: BatchRunnerOps): Promise<void>[] {
  const started: Promise<void>[] = [];
  const all = packets();
  for (const b0 of integrationBatches()) {
    if (!b0.approval || b0.dismissedAt) continue;
    let b = b0;
    const states = b.models.map(m => batchModelState(m, m.jobId ? ops.getJob(m.jobId) : undefined, { busy: !!m.jobId && ops.isBusy(m.jobId), driving: !!m.jobId && driving.has(m.jobId) }).state);
    for (const i of batchSchedule(b, states)) {
      let m = b.models[i];
      if (!m.jobId) {
        const packet = all.find(p => p.id === m.packetId);
        if (!packet) continue;
        const job = buildBatchJob(b, m, packet, ops.rolePresets, ops.catalogs);
        ops.addJob(job);
        attachJob(b.id, m.packetId, job.id);
        b = integrationBatch(b.id) ?? b;
        m = b.models[i];
      }
      started.push(driveBatchJob(b, m.jobId!, ops));
    }
  }
  return started;
}

// ── Combine ───────────────────────────────────────────────────────────────
export function packetUnknowns(p: QualificationPacket | undefined): string[] {
  return p ? PACKET_FIELDS.filter(f => p.facts[f].status === 'unknown').map(f => `${f} (Unknown in the packet)`) : [];
}
/** Gather each job's settled state and files, combine deterministically, and keep the plan on the batch. */
export async function combineIntegrationBatch(id: string, deps: {
  getJob(id: string): HubJob | undefined;
  listFiles(jobId: string): Promise<BatchPlanInputFile[]>;
  isBusy?(jobId: string): boolean;
  now?: () => number;
}): Promise<BatchPlan> {
  const b = integrationBatch(id);
  if (!b) throw new Error('That integration batch no longer exists.');
  const all = packets();
  const models = await Promise.all(b.models.map(async m => {
    const job = m.jobId ? deps.getJob(m.jobId) : undefined;
    const { state, reason } = batchModelState(m, job, { busy: !!m.jobId && !!deps.isBusy?.(m.jobId), driving: !!m.jobId && driving.has(m.jobId) });
    if (state === 'active' || state === 'queued' || state === 'ready') throw new Error('The batch still has jobs to run. Combine runs when nothing is running.');
    const files = state === 'complete' && m.jobId ? await deps.listFiles(m.jobId) : [];
    return { provider: m.provider, model: m.model, packetId: m.packetId, jobId: m.jobId, settlement: state, settlementReason: reason, packetUnknowns: packetUnknowns(all.find(p => p.id === m.packetId)), files };
  }));
  const plan = combineIntegrationBatchPlan({ batchId: b.id, createdAt: b.createdAt, perJobCeilingUsd: b.perJobCeilingUsd, models });
  update(id, x => ({ ...x, plan: { name: plan.name, markdown: plan.markdown, combinedAt: deps.now?.() ?? Date.now(), qualified: plan.qualified.length, excluded: plan.excluded.length } }));
  return plan;
}
