// ── telemetry.ts (v6.4.2 §15/§16) — EXECUTION TELEMETRY ──────────────────────
//
// TWO LAYERS, DELIBERATELY SEPARATE.
//
//   ModelExecution  — one settled request that produced a spend receipt. It is
//                     a fact about a CALL: who ran, on what, costing what.
//   ExecutionOutcome — one task's completion. It is a judgement about WORK:
//                     did it succeed, did a verifier pass, was it accepted.
//
// They are not the same event and must not be conflated. An ordinary chat turn
// emits a ModelExecution and no outcome, because receiving a receipt is not
// evidence that a task succeeded — counting it as one would inflate every
// success rate in Lessons Learned with traffic that was never a task.
//
// Emission is CENTRAL: `recordLedger` is the single seam, so telemetry cannot
// drift from spend and Hub does not carry a private copy of the instrumentation.
// Surfaces contribute correlation metadata (project/job/run/task/role/class);
// they do not each re-implement recording.
//
// Storage rule (§15): references and hashes, never payloads. No prompts, no file
// bodies, no conversation history, no artifacts.

import { idbGet, idbPut, idbKeys, idbDelete, idbAtomicUpdate } from './idb';
import type { CloudProviderId } from '../globalNavigation';
import type { PricingBasis, PricingTierName } from './modelProfile';
import type { JobLesson } from './hubLessons';

export type SpendClassification = 'measured' | 'derived' | 'unknown';

/** Correlation supplied by whichever surface issued the call. All optional. */
export interface ExecutionCorrelation {
  /** Optional owner-approved local classification, erasable; never inferred raw prompts. */
  requestSummary?: string;
  jobTypeLabel?: string;
  routing?: {source:'owner'|'deterministic'|'governor-lab'; origin:string; destination:string; candidateId?:string; confidence?:number; override:boolean; at:number};

  projectId?: string;
  jobId?: string;
  runId?: string;
  taskId?: string;
  roleId?: string;
  logicalRoleId?: string;
  executionRoleId?: string;
  attemptId?: string;
  environmentId?: string;
  resumedFromAttemptId?: string;
  /** What kind of work this was, for aggregation. Free-form but stable. */
  taskClass?: string;
  /** The recommendation this call followed, and whether the user overrode it. */
  recommendationId?: string;
  userOverrode?: boolean;
  /** Hash/ref of the assembled context, never the context itself. */
  contextManifestRef?: string;
  /** v6.8 — the concrete operation within a surface (e.g. `planning-repair`), and its parent. */
  operation?: string;
  parentOperation?: string;
  operationReason?: string;
}

export interface ExecutionUsage {
  inputTokens?: number;
  billedOutputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  cacheWrite1hTokens?: number;
  serviceTier?: string;
  cacheSavedUsd?: number;
  /** v6.8.3.2 — additive; see executionEconomics.ReceiptEconomics. */
  cacheHitPercent?: number;
  economics?: import('./executionEconomics').ReceiptEconomics;
  reasoningTokens?: number;
  /** Creative metering, where the charge is not per token. */
  images?: number;
  videoSeconds?: number;
}

export interface ExecutionTiming {
  wallMs?: number;
  ttftMs?: number;
}

export interface ExecutionToolEvent { name: string; ok: boolean; ms?: number }
export interface ExecutionFileEvent { kind: 'read' | 'write' | 'create'; ref: string }

/** §15 — one settled request. Immutable once written. */
export interface ModelExecution extends ExecutionCorrelation {
  id: string;
  at: number;
  surface: string;
  provider: CloudProviderId | string;
  /** The model that ACTUALLY ran, not whatever is selected now. */
  model: string;
  /** Alibaba and anything else where deployment changes price or capability. */
  region?: string;
  usage?: ExecutionUsage;
  timing?: ExecutionTiming;
  usd: number | null;
  spendClassification: SpendClassification;
  pricingBasis?: PricingBasis;
  /** Recorded, not re-derived later, because "now" moves (DeepSeek peak). */
  pricingTier?: PricingTierName;
  /** Ledger row this execution corresponds to. */
  ledgerId?: string;
  tools?: ExecutionToolEvent[];
  files?: ExecutionFileEvent[];
  retries?: number;
  continuations?: number;
  fallbackFrom?: string;
  /** Provider-native usage block, kept opaque and small. */
  providerUsage?: Record<string, number | string>;
  billing?: import('./servicePricing').BillingBreakdown;
}

/** §15 — a task's completion. Emitted by whoever owns the task, not by a call. */
export interface ExecutionOutcome extends ExecutionCorrelation {
  id: string;
  at: number;
  /** The executions that made up this task. References only. */
  executionIds: string[];
  /** Final executor evidence; original interrupted workers do not inherit recovered success. */
  completionExecutionIds?: string[];
  status: 'succeeded' | 'failed' | 'abandoned';
  firstPass?: boolean;
  verifier?: 'passed' | 'failed' | 'skipped';
  reviewer?: 'accepted' | 'rejected' | 'skipped';
  repairRounds?: number;
  /** Artifact ids — references, never payloads. */
  artifactIds?: string[];
  /** Explicit user judgement. Absent means not rated, NOT "unrated = good". */
  userAccepted?: boolean;
  failureClass?: string;
  /** §16 — set when a field was inferred by a model rather than measured. */
  derivedFields?: string[];
  /** Legacy outcomes remain factual history but cannot drive strong rankings. */
  evidenceClass?: 'verified-v646' | 'legacy-unverified';
}

const EXEC_PREFIX = 'telemetry:exec:';
const OUTCOME_PREFIX = 'telemetry:outcome:';
/** v6.8.8.5 session 5 (X3): one Lessons Learned entry per job (hubLessons.ts), keyed by job id. Plain sentences built from
 *  the job's record: task titles, check ids, file paths, run ids and commits (references), never prompts or file bodies. */
const LESSON_PREFIX = 'telemetry:lesson:';
const RING = 4000;

let executions: ModelExecution[] = [];
let outcomes: ExecutionOutcome[] = [];
let lessons: JobLesson[] = [];
let loaded = false;
let revision = 0;
const listeners = new Set<() => void>();
export interface TelemetrySnapshot { schemaVersion: 2; revision: number; executions: ModelExecution[]; outcomes: ExecutionOutcome[]; /** v6.8.8.5 session 5 (X3), newest last */ lessons: JobLesson[] }
let snapshot: TelemetrySnapshot = { schemaVersion: 2, revision: 0, executions, outcomes, lessons };
const emit = () => {
  revision += 1;
  snapshot = { schemaVersion: 2, revision, executions, outcomes, lessons };
  listeners.forEach(f => f());
};
export function getTelemetrySnapshot(): TelemetrySnapshot {
  return snapshot;
}

const PROVIDER_ALIAS: Record<string, string> = { gpt: 'openai', claude: 'anthropic', grok: 'xai', glm: 'zai', qwen: 'alibaba' };
export function canonicalExecutionIdentity(provider: string, model: string): { provider: string; model: string } {
  const raw = provider.trim();
  return { provider: PROVIDER_ALIAS[raw.toLowerCase()] ?? (raw.toLowerCase() || 'unknown-provider'), model: model.trim() || 'unknown-model' };
}

export function subscribeTelemetry(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getExecutions(): ModelExecution[] { return executions; }
export function getOutcomes(): ExecutionOutcome[] { return outcomes; }

export async function ensureTelemetryLoaded(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const ex: ModelExecution[] = [];
    const ou: ExecutionOutcome[] = [];
    for (const k of await idbKeys(EXEC_PREFIX)) {
      const raw = await idbGet(k);
      if (raw) try { ex.push(JSON.parse(String(raw)) as ModelExecution); } catch { /* skip unreadable row */ }
    }
    for (const k of await idbKeys(OUTCOME_PREFIX)) {
      const raw = await idbGet(k);
      if (raw) try { ou.push(JSON.parse(String(raw)) as ExecutionOutcome); } catch { /* skip unreadable row */ }
    }
    const le: JobLesson[] = [];
    for (const k of await idbKeys(LESSON_PREFIX)) {
      const raw = await idbGet(k);
      if (raw) try { le.push(JSON.parse(String(raw)) as JobLesson); } catch { /* skip unreadable row */ }
    }
    /* An entry written this session before the load finished is newer than the stored one for the same job. */
    const fresh = new Set(lessons.map(l => l.jobId));
    lessons = [...le.filter(l => !fresh.has(l.jobId)), ...lessons].sort((a, b) => a.at - b.at).slice(-RING);
    executions = ex.map(e => ({ ...e, ...canonicalExecutionIdentity(String(e.provider), e.model) })).sort((a, b) => a.at - b.at).slice(-RING);
    outcomes = ou.map(o => ({ ...o, evidenceClass: o.evidenceClass ?? 'legacy-unverified' })).sort((a, b) => a.at - b.at).slice(-RING);
    emit();
  } catch (e) {
    console.warn('[telemetry] load failed', e);
  }
}

const mintId = (p: string) => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${p}`;

/**
 * Record one settled request. Called centrally from `recordLedger`; surfaces
 * should not call this directly, so spend and telemetry cannot disagree.
 */
export function recordExecution(row: Omit<ModelExecution, 'id' | 'at'> & { at?: number; economicRequestId?:string }): ModelExecution {
  const existing = row.economicRequestId ? executions.find(e => e.id === `economic-${row.economicRequestId}`) : undefined;
  const at = existing?.at ?? row.at ?? Date.now();
  const full: ModelExecution = { ...row, ...canonicalExecutionIdentity(String(row.provider), row.model), at, id: row.economicRequestId?`economic-${row.economicRequestId}`:mintId('e') };
  const stable = (value: unknown) => JSON.stringify(value, (_k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
  if (existing && stable(existing) === stable(full)) return existing;
  executions = [...executions.filter(e=>e.id!==full.id), full].slice(-RING);
  emit();
  void idbPut(`${EXEC_PREFIX}${full.id}`, JSON.stringify(full)).catch(e => console.warn('[telemetry] exec write failed', e));
  return full;
}

/** Record a task completion. Emitted by task owners (Hub, verifiers), not calls. */
export function recordOutcome(row: Omit<ExecutionOutcome, 'id' | 'at'> & { at?: number }): ExecutionOutcome {
  const at = row.at ?? Date.now();
  const full: ExecutionOutcome = { ...row, evidenceClass: row.evidenceClass ?? 'verified-v646', at, id: mintId('o') };
  outcomes = [...outcomes, full].slice(-RING);
  emit();
  void idbPut(`${OUTCOME_PREFIX}${full.id}`, JSON.stringify(full)).catch(e => console.warn('[telemetry] outcome write failed', e));
  return full;
}

/** v6.8.8.5 session 5 (X3): a job's Lessons Learned entry. One per job: a later ending of the same job replaces it. */
export function recordJobLesson(lesson: JobLesson): JobLesson {
  lessons = [...lessons.filter(l => l.jobId !== lesson.jobId), lesson].slice(-RING);
  emit();
  void idbPut(`${LESSON_PREFIX}${lesson.jobId}`, JSON.stringify(lesson)).catch(e => console.warn('[telemetry] lesson write failed', e));
  return lesson;
}
export function getJobLessons(): JobLesson[] { return lessons; }

export async function clearTelemetry(): Promise<void> {
  await idbDelete(await idbKeys(EXEC_PREFIX));
  await idbDelete(await idbKeys(OUTCOME_PREFIX));
  await idbDelete(await idbKeys(LESSON_PREFIX));
  executions = [];
  outcomes = [];
  lessons = [];
  emit();
}

/** Erases optional classification only, preserving financial and outcome evidence. */
export async function eraseRequestClassification():Promise<void> {
 const keys=await idbKeys(EXEC_PREFIX);
 await idbAtomicUpdate(keys,values=>Object.fromEntries(keys.map(key=>{const raw=values[key];if(typeof raw!=='string')return [key,raw??null];const e=JSON.parse(raw);delete e.requestSummary;delete e.jobTypeLabel;return [key,JSON.stringify(e)];})));
 executions=executions.map(e=>{const copy={...e};delete copy.requestSummary;delete copy.jobTypeLabel;return copy;});emit();
}

/** Idempotent alias/evidence migration used by diagnostics and restore. */
export async function reconcileTelemetry(): Promise<TelemetrySnapshot> {
  executions = executions.map(e => ({ ...e, ...canonicalExecutionIdentity(String(e.provider), e.model) }));
  outcomes = outcomes.map(o => ({ ...o, evidenceClass: o.evidenceClass ?? 'legacy-unverified' }));
  await Promise.all(executions.map(e => idbPut(`${EXEC_PREFIX}${e.id}`, JSON.stringify(e))));
  await Promise.all(outcomes.map(o => idbPut(`${OUTCOME_PREFIX}${o.id}`, JSON.stringify(o))));
  emit();
  return getTelemetrySnapshot();
}

/* ── §35 — AGGREGATION FOR LESSONS LEARNED ──────────────────────────────────── */

export interface LessonAggregate {
  key: string;
  label: string;
  /** Calls. Always shown, because a rate without a denominator is a rumour. */
  executions: number;
  /** Tasks. Zero means "no task outcomes", not "no successes". */
  tasks: number;
  completionRate: number | null;
  firstPassRate: number | null;
  costPerSuccessUsd: number | null;
  timePerSuccessMs: number | null;
  retries: number;
  fallbacks: number;
  verifierPassRate: number | null;
  repairRounds: number;
  artifactSuccessRate: number | null;
  userAcceptanceRate: number | null;
  totalSpendUsd: number;
  /** Spend that could not be priced. Surfaced, never folded into the total as 0. */
  unpricedExecutions: number;
}

export type LessonDimension = 'model' | 'provider' | 'role' | 'taskClass' | 'project';

function dimensionKey(d: LessonDimension, e: ModelExecution): string | undefined {
  switch (d) {
    case 'model': return e.model ? `${e.provider}::${e.model}` : undefined;
    case 'provider': return String(e.provider);
    case 'role': return e.roleId;
    case 'taskClass': return e.taskClass;
    case 'project': return e.projectId;
  }
}

const rate = (n: number, d: number): number | null => (d > 0 ? n / d : null);

/**
 * Aggregate the two layers by one dimension, over an optional window.
 *
 * Outcomes join to executions by `executionIds`, so a task that consumed six
 * calls counts as ONE task and six executions — which is the distinction that
 * keeps "first-pass success" meaningful.
 */
export function aggregateLessons(
  dimension: LessonDimension,
  /* v6.6.6.4 Gate M — optional SCOPE filters (task class, role, provider), so
     evidence can be read "for THIS kind of work" rather than pooled across
     unlike tasks. Absent filters keep the exact v6.6.6.3 behaviour. */
  opts: { since?: number; until?: number; projectId?: string; taskClass?: string; roleId?: string; provider?: string } = {},
): LessonAggregate[] {
  const since = opts.since ?? 0;
  const until = opts.until ?? Number.MAX_SAFE_INTEGER;
  const execs = executions.filter(e => e.at >= since && e.at <= until && (!opts.projectId || e.projectId === opts.projectId)
    && (!opts.taskClass || e.taskClass === opts.taskClass) && (!opts.roleId || e.roleId === opts.roleId) && (!opts.provider || String(e.provider) === opts.provider));
  const byId = new Map(execs.map(e => [e.id, e]));

  const buckets = new Map<string, { execs: ModelExecution[]; outcomes: ExecutionOutcome[] }>();
  for (const e of execs) {
    const k = dimensionKey(dimension, e);
    if (!k) continue;
    if (!buckets.has(k)) buckets.set(k, { execs: [], outcomes: [] });
    buckets.get(k)!.execs.push(e);
  }
  for (const o of outcomes.filter(row => row.evidenceClass !== 'legacy-unverified')) {
    if (o.at < since || o.at > until) continue;
    if (opts.projectId && o.projectId !== opts.projectId) continue;
    // (scope filters apply through the executions an outcome joins to)
    // Attribute an outcome to every bucket its executions touched.
    const seen = new Set<string>();
    const executorDimension=['model','provider','role'].includes(dimension);
    const identities=new Set(o.executionIds.map(id=>byId.get(id)).filter(Boolean).map(e=>`${e!.provider}/${e!.model}/${e!.executionRoleId??e!.roleId??''}`));
    // A recovered legacy outcome has no evidence of which executor completed it.
    const completionIds=o.completionExecutionIds??(identities.size===1?o.executionIds:[]);
    for (const id of (executorDimension?completionIds:o.executionIds)) {
      const e = byId.get(id);
      if (!e) continue;
      const k = dimensionKey(dimension, e);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      buckets.get(k)?.outcomes.push(o);
    }
  }

  const out: LessonAggregate[] = [];
  for (const [key, b] of buckets) {
    const succeeded = b.outcomes.filter(o => o.status === 'succeeded');
    const priced = b.execs.filter(e => typeof e.usd === 'number' && e.spendClassification !== 'unknown' && e.billing?.pricingConfidence !== 'unknown');
    const totalSpend = b.execs.reduce((s,e)=>s+(e.usd??e.billing?.knownSubtotalUsd??0),0);
    const bucketIds=(o:ExecutionOutcome)=>o.executionIds.filter(id=>{const e=byId.get(id);return e&&dimensionKey(dimension,e)===key;});
    const fullyPricedSuccesses = succeeded.every(o => bucketIds(o).length > 0 && bucketIds(o).every(id => { const e = byId.get(id); return !!e && typeof e.usd === 'number' && e.spendClassification !== 'unknown' && e.billing?.pricingConfidence !== 'unknown'; }));
    const succeededSpend = succeeded.reduce((s, o) => s + bucketIds(o).reduce((n, id) => n + (byId.get(id)?.usd ?? 0), 0), 0);
    const succeededTime = succeeded.reduce((s, o) => s + bucketIds(o).reduce((n, id) => n + (byId.get(id)?.timing?.wallMs ?? 0), 0), 0);
    const verified = b.outcomes.filter(o => o.verifier === 'passed' || o.verifier === 'failed');
    const rated = b.outcomes.filter(o => typeof o.userAccepted === 'boolean');
    const withArtifacts = b.outcomes.filter(o => (o.artifactIds ?? []).length > 0);
    out.push({
      key,
      label: key,
      executions: b.execs.length,
      tasks: b.outcomes.length,
      completionRate: rate(succeeded.length, b.outcomes.length),
      firstPassRate: rate(b.outcomes.filter(o => o.status === 'succeeded' && o.firstPass).length, b.outcomes.length),
      costPerSuccessUsd: succeeded.length && fullyPricedSuccesses ? Math.round((succeededSpend / succeeded.length) * 1e6) / 1e6 : null,
      timePerSuccessMs: succeeded.length ? Math.round(succeededTime / succeeded.length) : null,
      retries: b.execs.reduce((s, e) => s + (e.retries ?? 0), 0),
      fallbacks: b.execs.filter(e => !!e.fallbackFrom).length,
      verifierPassRate: rate(b.outcomes.filter(o => o.verifier === 'passed').length, verified.length),
      repairRounds: b.outcomes.reduce((s, o) => s + (o.repairRounds ?? 0), 0),
      artifactSuccessRate: rate(withArtifacts.filter(o => o.status === 'succeeded').length, withArtifacts.length),
      userAcceptanceRate: rate(rated.filter(o => o.userAccepted).length, rated.length),
      totalSpendUsd: Math.round(totalSpend * 1e6) / 1e6,
      unpricedExecutions: b.execs.length - priced.length,
    });
  }
  return out.sort((a, b) => b.executions - a.executions);
}

/** v6.6.6.4 Gate M — the task classes LocAI has actually observed, for filters. */
export function observedTaskClasses(): string[] {
  return [...new Set(executions.map(e => e.taskClass).filter((x): x is string => !!x))].sort();
}
