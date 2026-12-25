// ── ledger.ts (v6.0) — APPEND-ONLY SPEND LEDGER ──────────────────────────────
// Five floats in localStorage (one per provider) were the whole spend record.
// They can say "how much"; they cannot say who, where, on what, or when — and
// the Hub's scoreboard is exactly those questions. Every charge now also
// appends a row here. The floats stay (they are what the account chips read);
// the ledger is the record behind them.
//
// Rows are small, keyed `ledger:<at>-<rand>` in IndexedDB, never edited, and
// never deleted by the app (Gallery wipe leaves them; a factory reset is the
// user's call). The archive exporter's app-state sweep picks them up.

import { idbPut, idbAtomicUpdate } from './idb';
import { readLedgerHotTail } from './ledgerHistory';

/** A row's surface as it is shown. Roundtable charges are stored as `compare`, and stay so, so its totals keep adding up. */
export const ledgerSurfaceName = (space: string): string => (space === 'compare' ? 'roundtable' : space);

export interface LedgerRow {
  economicRequestId?:string;
  walletId?: string;
  /** Projection-only correction chain; original persisted bytes remain at this reference. */
  receiptRevision?: number;
  previousReceiptRef?: string;
  id: string;
  at: number;
  /** Space or surface: 'xai' | 'gpt' | 'gemini' | 'kimi' | 'claude' | 'compare' (the Roundtable) | 'hub' | 'quickask'. */
  space: string;
  provider: string;
  model?: string;
  usd: number;
  inputTokens?: number;
  billedOutputTokens?: number;
  outputTokens?: number;
  /** Hub fields. */
  jobId?: string;
  roleId?: string;
  logicalRoleId?: string;
  executionRoleId?: string;
  attemptId?: string;
  environmentId?: string;
  resumedFromAttemptId?: string;
  taskId?: string;
  projectId?: string;
  note?: string;
  /** v6.8 — concrete operation provenance (e.g. `planning`, `planning-repair`, `verifier-repair`,
   *  `governor-audition`). Owner views may group a child under `parentOperation`; the row itself
   *  always remains its own canonical spend record. */
  operation?: string;
  parentOperation?: string;
  /** v6.8.8.5 session 2 (Gate R, R4): the tools the turn that made this request offered the seat, by name. */
  toolsOffered?: string[];
  operationReason?: string;
  /* ── v6.4.2 (§15) — telemetry correlation, all additive ──────────────────
     Old rows without these load unchanged. They exist so `recordLedger` can be
     the ONE place a ModelExecution is emitted: a surface that pays for a call
     already calls this, so telemetry cannot drift from spend and the Hub does
     not need a private copy of the instrumentation. */
  region?: string;
  /** Explicit account/profile correlation; old unscoped rows remain unscoped. */
  accountScope?: string;
  runId?: string;
  taskClass?: string;
  requestSummary?: string;
  jobTypeLabel?: string;
  routing?: import('./telemetry').ExecutionCorrelation['routing'];
  recommendationId?: string;
  userOverrode?: boolean;
  contextManifestRef?: string;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  cacheWrite1hTokens?: number;
  serviceTier?: string;
  /** Derived comparable cache savings (may be negative). Absent on historical rows = unknown, never $0. */
  cacheSavedUsd?: number;
  /** v6.8.3.2 — observed cached ÷ observed input for this row's request(s); absent = not reported. */
  cacheHitPercent?: number;
  /** v6.8.3.2 — the same receipt economics as the trace (one economic identity). */
  economics?: import('./executionEconomics').ReceiptEconomics;
  reasoningTokens?: number;
  images?: number;
  videoSeconds?: number;
  wallMs?: number;
  ttftMs?: number;
  retries?: number;
  continuations?: number;
  fallbackFrom?: string;
  spendClassification?: SpendClassification;
  pricingBasis?: PricingBasis;
  pricingTier?: PricingTierName;
  providerUsage?: Record<string, number | string>;
  billing?: import('./servicePricing').BillingBreakdown;
}

import { recordExecution, type SpendClassification } from './telemetry';
import type { PricingBasis, PricingTierName } from './modelProfile';

const PREFIX = 'ledger:';
const RING = 4000;

let rows: LedgerRow[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* keep going */ } } }

export function subscribeLedger(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getLedger(): LedgerRow[] { return rows; }

export function ensureLedgerLoaded(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    try {
      rows = await readLedgerHotTail();
    } catch (e) {
      console.warn('[ledger] load failed', e);
    }
    loaded = true;
    emit();
  })();
  return loading;
}

/** Append one row. Never throws; a ledger write must never cost a turn. */
type LedgerInput = Omit<LedgerRow, 'id' | 'at'> & { at?: number };
export function recordLedger(row: LedgerInput): import('./telemetry').ModelExecution { return publishLedger(row, true); }
function publishLedger(row: LedgerInput, persistRow: boolean): import('./telemetry').ModelExecution {
  /* ⚠️ A zero-cost call is still an EXECUTION. The ledger has always ignored
     `usd <= 0` because a $0 row is noise in a spend view — but a local-model
     turn, a cached hit or an unpriced provider is real work that Lessons
     Learned must count, or every rate it reports is computed against a
     denominator that silently excludes free execution. So telemetry is emitted
     FIRST, and only the money is filtered. */
  const existing = row.economicRequestId ? rows.find(r => r.economicRequestId === row.economicRequestId) : undefined;
  const at = existing?.at ?? row.at ?? Date.now();
  const id = row.economicRequestId?`economic-${row.economicRequestId}`:`${at}-${Math.random().toString(36).slice(2, 7)}`;
  const priced = row.usd > 0 || row.spendClassification === 'unknown';
  const full: LedgerRow = { ...row, at, id };

  const execution = recordExecution({
    economicRequestId:row.economicRequestId,
    at,
    surface: row.space,
    provider: row.provider,
    model: row.model ?? '',
    region: row.region,
    projectId: row.projectId,
    jobId: row.jobId,
    runId: row.runId,
    taskId: row.taskId,
    roleId: row.executionRoleId ?? row.roleId,
    logicalRoleId: row.logicalRoleId, executionRoleId: row.executionRoleId, attemptId:row.attemptId, environmentId:row.environmentId, resumedFromAttemptId:row.resumedFromAttemptId,
    taskClass: row.taskClass,
    requestSummary: row.requestSummary, jobTypeLabel:row.jobTypeLabel, routing:row.routing,
    recommendationId: row.recommendationId,
    userOverrode: row.userOverrode,
    contextManifestRef: row.contextManifestRef,
    operation: row.operation, parentOperation: row.parentOperation, operationReason: row.operationReason,
    usage: {
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      billedOutputTokens: row.billedOutputTokens,
      cachedInputTokens: row.cachedInputTokens,
      cacheWriteTokens: row.cacheWriteTokens,
      cacheWrite1hTokens:row.cacheWrite1hTokens,
      serviceTier: row.serviceTier,
      cacheSavedUsd: row.cacheSavedUsd,
      cacheHitPercent: row.cacheHitPercent,
      economics: row.economics,
      reasoningTokens: row.reasoningTokens,
      images: row.images,
      videoSeconds: row.videoSeconds,
    },
    timing: { wallMs: row.wallMs, ttftMs: row.ttftMs },
    /* `usd: null` means "could not be priced", which is NOT the same as $0 and
       must never be rendered as free. A genuinely free call reports 0. */
    usd: row.spendClassification === 'unknown' ? null : row.usd,
    spendClassification: row.spendClassification ?? (priced ? 'measured' : 'measured'),
    pricingBasis: row.pricingBasis,
    pricingTier: row.pricingTier,
    ledgerId: priced ? id : undefined,
    retries: row.retries,
    continuations: row.continuations,
    fallbackFrom: row.fallbackFrom,
    providerUsage: row.providerUsage,
    billing: row.billing,
  });

  if (!priced) return execution;
  if (existing && stableLedgerValue(existing) === stableLedgerValue(full)) return execution;
  rows = [...rows.filter(r=>r.id!==full.id), full].sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id)).slice(-RING);
  emit();
  if (persistRow) void idbPut(`${PREFIX}${full.id}`, JSON.stringify(full)).catch(e => console.warn('[ledger] write failed', e));
  return execution;
}

/** Sum helper for scoreboards. */
export function sumLedger(filter: (r: LedgerRow) => boolean): number {
  let s = 0;
  for (const r of rows) if (filter(r)) s += r.usd;
  return s;
}


/** Order-insensitive record equality, excluding serialization-only undefined fields. */
export function stableLedgerValue(value: unknown): string {
  return JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);
}
const projectionCache = new Map<string, string>();
let projections: Promise<void> = Promise.resolve();
let projectionError: unknown = null;
export function getLedgerProjectionError(): unknown { return projectionError; }
export async function flushLedgerProjections(): Promise<void> { await projections; if (projectionError) throw projectionError; }
function confidenceRank(row: Pick<LedgerRow, 'billing' | 'spendClassification'>) {
  return row.billing?.pricingConfidence === 'actual' || row.billing?.reconciliationStatus === 'provider-actual' ? 3
    : row.spendClassification === 'unknown' || row.billing?.pricingConfidence === 'unknown' ? 0 : row.spendClassification === 'derived' ? 1 : 2;
}
/** Projection of an existing durable request, NOT financial authorization. One strict atomic compare
 * protects evicted rows and cross-tab replays. A real correction preserves prior bytes before publish.
 * Unchanged requests emit neither Ledger nor execution telemetry and never rewrite a stored key. */
export function projectLedgerReceipt(row: LedgerInput & { economicRequestId: string }): Promise<void> {
  const key = `${PREFIX}economic-${row.economicRequestId}`, signature = stableLedgerValue(row);
  const task = projections.then(async () => {
    if (projectionCache.get(key) === signature) return;
    let changed: LedgerRow | null = null;
    await idbAtomicUpdate([key], values => {
      let previous: LedgerRow | undefined;
      if (values[key]) { try { previous = JSON.parse(String(values[key])) as LedgerRow; } catch { throw new Error('Unreadable original Ledger receipt; projection refused.'); } }
      const defined = Object.fromEntries(Object.entries(row).filter(([,value])=>value!==undefined));
      const next: LedgerRow = { ...previous, ...defined, space: row.space, provider: row.provider, usd: row.usd, note: previous?.note ?? row.note, billing: previous?.billing || row.billing ? {...previous?.billing,...row.billing} : undefined, id: `economic-${row.economicRequestId}`, at: previous?.at ?? row.at ?? Date.now() };
      if (previous && confidenceRank(row) < confidenceRank(previous)) return {};
      if (previous) {
        // Causality metadata describes the projection revision, not a second charge.
        next.receiptRevision = previous.receiptRevision;
        next.previousReceiptRef = previous.previousReceiptRef;
        if (stableLedgerValue(previous) === stableLedgerValue(next)) return {};
        next.receiptRevision = (previous.receiptRevision ?? 0) + 1;
        next.previousReceiptRef = `ledger-revision:${next.id}:${next.receiptRevision}`;
      }
      changed = next;
      return { [key]: JSON.stringify(next), ...(previous ? { [next.previousReceiptRef!]: JSON.stringify(previous) } : {}) };
    });
    if (changed) publishLedger(changed, false);
    projectionCache.delete(key); projectionCache.set(key, signature);
    if (projectionCache.size > 8192) projectionCache.delete(projectionCache.keys().next().value!);
    projectionError = null;
  });
  projections = task.catch(error => { projectionError = error; emit(); console.warn('[ledger] historical projection failed', error); });
  return task;
}
