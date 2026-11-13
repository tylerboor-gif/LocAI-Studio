// ── batchLifecycle.ts (v6.8.3.2 Gate C2) — ONE DURABLE PROVIDER-BATCH LIFECYCLE ──────────────
//
// Submit → poll → collect → settle for documented provider Batch lanes, with adapters per provider (OpenAI Batch API,
// Anthropic Message Batches). Not a scheduler: it never queues work by itself, never decides to batch, and never runs
// interactive, tool-dependent or realtime work. A caller must hold an explicit owner authorization.
//
// Evidence states are kept separate everywhere:
//   documented eligibility   — the lane row + exact-model Batch rate (executionEconomics / exact contracts)
//   offline-tested dispatch  — this module's request shapes and lifecycle (IMPLEMENTED_DETERMINISTIC)
//   provider-live qualified  — only after an owner-authorized live batch (OBSERVED_PROVIDER_LIVE); never set here
//
// Money rules:
//   • Admission reserves the SUM OF THE CHILDREN'S STANDARD hard bounds through the broker (no Batch discount).
//   • A submission attempt is persisted BEFORE anything is sent. Any outcome after a possible send that is not a
//     definite provider answer becomes `ack-unknown`: reconciled by provider ids, NEVER blindly resubmitted.
//   • Failure before anything could reach the provider is `failed-before-submit` (standard path may be used).
//   • Children are settled once each, keyed by custom_id, in any order. The wrapper is not a billable child.
//     A child with no reported usage is UNKNOWN (never $0). Partial completion stays partially billable.
import { idbGet, idbKeys, idbPut } from './idb';
import { inferenceFetch, detachInferenceResponse, settleDetachedRequest, budgetSnapshot, type BudgetRef, type DetachedRequestHandle } from './inferenceBroker';
import { hydrateBudgets } from './durableBudget';
import { textAdmissionEnvelope } from './billingEnvelope';
import { canonicalTextRates, exactCostUsd, exactRates, type ResolvedRates } from './exactPricing';
import { combineReceiptEconomics, laneFor, settlementEconomics, strategyFor, type ReceiptEconomics } from './executionEconomics';
import { ensureRequestTraceLoaded, type UsageReceipt } from './requestTrace';
import { recordLedger } from './ledger';
import { billingReceiptFields } from './billingReceipt';
import { ANTHROPIC_API_BASE, ANTHROPIC_VERSION } from './anthropic';

export type BatchProvider = 'openai' | 'anthropic';
export type BatchState = 'submitting' | 'ack-unknown' | 'failed-before-submit' | 'accepted' | 'running' | 'cancelling' | 'ended' | 'settled';
export type BatchChildState = 'pending' | 'succeeded' | 'errored' | 'cancelled' | 'expired' | 'missing';

export interface BatchAuthorization {
  /** Explicit owner consent for THIS batch: delivery up to 24 h, this provider/account, this data egress. */
  ownerAuthorizedAt: number;
  deliveryWindow: '24h';
  egress: string;
  /** No automatic standard re-send after a possible submission (rule 5). */
  fallback: 'none-after-submission';
}
export interface BatchLineage { actionId: string; parentId?: string; jobId?: string; roleId?: string; taskId?: string; attemptId?: string; revision?: string }
export interface BatchChild {
  customId: string; lineage: BatchLineage; body: Record<string, unknown>;
  standardBoundUsd: number | null;
  outputText?: string;
  state: BatchChildState; usage?: UsageReceipt; error?: string; settledAt?: number;
}
export interface BatchRecord {
  schema: 1; id: string; provider: BatchProvider; model: string; endpoint: '/v1/responses' | '/v1/chat/completions' | '/v1/messages';
  surface: string; createdAt: number; updatedAt: number; state: BatchState;
  authorization: BatchAuthorization; children: BatchChild[];
  standardBoundUsd: number | null;
  submitAttempts: Array<{ at: number; outcome: 'pending' | 'accepted' | 'rejected' | 'refused-before-send' | 'unknown'; detail?: string }>;
  providerBatchId?: string; inputFileId?: string; outputFileId?: string; errorFileId?: string; resultsUrl?: string;
  providerStatus?: string; counts?: Record<string, number>;
  handle?: DetachedRequestHandle;
  settlement?: { at: number; knownUsd: number; confidence: 'derived' | 'unknown'; unknownChildren: string[]; economics?: ReceiptEconomics };
  events: Array<{ at: number; state: BatchState; note: string }>;
  ownerAction?: string;
}
export interface BatchDeps { apiKey: string; budget?: BatchBudget; now?: () => number }
type BatchBudget = BudgetRef | BudgetRef[];

const KEY = (id: string) => `batch:${id}`;
const nowOf = (d?: BatchDeps) => (d?.now ?? Date.now)();
const listeners = new Set<() => void>();
export function subscribeBatches(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
async function save(r: BatchRecord, d?: BatchDeps): Promise<BatchRecord> { r.updatedAt = nowOf(d); await idbPut(KEY(r.id), JSON.stringify(r)); listeners.forEach(fn => fn()); return r; }
export async function loadBatch(id: string): Promise<BatchRecord | null> { const v = await idbGet(KEY(id)); return typeof v === 'string' && v ? JSON.parse(v) as BatchRecord : null; }
export async function listBatches(): Promise<BatchRecord[]> { const keys = await idbKeys('batch:'); const out: BatchRecord[] = []; for (const k of keys) { const v = await idbGet(k); if (typeof v === 'string' && v) out.push(JSON.parse(v)); } return out.sort((a, b) => a.createdAt - b.createdAt); }
const event = (r: BatchRecord, state: BatchState, note: string, d?: BatchDeps) => { r.state = state; r.events.push({ at: nowOf(d), state, note }); };

function stableId(s: string): string { let h1 = 0x811c9dc5, h2 = 0x01000193; for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519); } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); }

// ── eligibility (documented + implemented; never provider-live here) ─────────
export interface BatchEligibility { eligible: boolean; reason: string; laneStatus: string; standardBoundUsd: number | null; batchRates?: ResolvedRates }
export function batchEligibility(input: { provider: BatchProvider; model: string; endpoint: BatchRecord['endpoint']; children: Array<{ body: Record<string, unknown> }>; interactive: boolean; toolDependent?: boolean }): BatchEligibility {
  const lane = laneFor(input.provider, `/${input.provider}${input.endpoint}`);
  const s = strategyFor(lane, 'batch', input.model);
  const bounds = input.children.map(c => { const a = textAdmissionEnvelope(input.provider, input.model, c.body); return a.kind === 'unknown-base' ? null : a.potentialHostedTools.length ? null : a.baseUsd; });
  const standardBoundUsd = bounds.some(b => b == null) ? null : bounds.reduce((n, b) => n! + b!, 0)!;
  const base = { laneStatus: s.status, standardBoundUsd };
  /* Published Batch discounts recorded as pricing evidence only; their Batch execution contract is not qualified in LocAI. */
  const recordedOnly: Record<string, string> = { 'claude-haiku-5-5': 'Haiku 5.5', 'claude-fable-5-2': 'Fable 5.2' };
  if (recordedOnly[input.model]) return { ...base, eligible: false, reason: `${recordedOnly[input.model]} published Batch discount is recorded, but its exact Batch execution contract is not qualified in LocAI.` };
  if ((input.provider === 'anthropic') !== (input.endpoint === '/v1/messages')) return { ...base, eligible: false, reason: 'Provider and endpoint do not match.' };
  if (input.children.some(c => c.body.stream === true)) return { ...base, eligible: false, reason: 'Streaming requests cannot be batched.' };
  if (input.interactive) return { ...base, eligible: false, reason: 'Interactive work is never queued to Batch.' };
  if (input.toolDependent) return { ...base, eligible: false, reason: 'Tool-dependent continuations need their results now; Batch cannot run them honestly.' };
  if (!input.children.length) return { ...base, eligible: false, reason: 'No requests.' };
  if (!['IMPLEMENTED_DETERMINISTIC', 'OBSERVED_PROVIDER_LIVE', 'SUPPORTED'].includes(s.status)) return { ...base, eligible: false, reason: `Batch on ${lane.apiFamily} is ${s.status}: ${s.reason}` };
  const r = exactRates(input.provider, input.model, 0, { batch: true });
  if (!r || !r.ok) return { ...base, eligible: false, reason: r && !r.ok ? r.reason : `No exact Batch rate for ${input.model}; LocAI does not infer one.` };
  if (input.children.some(c => Array.isArray(c.body.tools) && (c.body.tools as unknown[]).length)) return { ...base, eligible: false, reason: 'Requests with tools are not batched by LocAI (server/client tool loops need separate accounting).' };
  return { ...base, eligible: true, reason: `Documented Batch rate for ${input.model}; LocAI lifecycle implemented offline (provider-live pending).`, batchRates: r.rates };
}

// ── submission ───────────────────────────────────────────────────────────────
const openaiHeaders = (key: string, json = true): Record<string, string> => ({ ...(json ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${key}` });
const anthropicHeaders = (key: string): Record<string, string> => ({ 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION });

export async function createBatch(input: { provider: BatchProvider; model: string; endpoint: BatchRecord['endpoint']; surface: string; authorization: BatchAuthorization; children: Array<{ lineage: BatchLineage; body: Record<string, unknown> }>; interactive?: boolean; toolDependent?: boolean }, deps: BatchDeps): Promise<BatchRecord> {
  const at = nowOf(deps);
  const elig = batchEligibility({ ...input, interactive: !!input.interactive });
  if (!input.authorization?.ownerAuthorizedAt || input.authorization.deliveryWindow !== '24h' || input.authorization.fallback !== 'none-after-submission' || !input.authorization.egress.trim()) throw new Error('A provider Batch needs an explicit owner authorization (delivery window, provider, egress).');
  const children: BatchChild[] = [];
  const seen = new Set<string>();
  for (const c of input.children) {
    const customId = `lc_${stableId(JSON.stringify([c.lineage, c.body]))}`;
    if (seen.has(customId)) continue; // identical request in the same batch is sent once
    seen.add(customId);
    const a = textAdmissionEnvelope(input.provider, input.model, c.body);
    children.push({ customId, lineage: c.lineage, body: { ...c.body, model: input.model }, standardBoundUsd: a.kind === 'unknown-base' ? null : a.baseUsd, state: 'pending' });
  }
  const r: BatchRecord = { schema: 1, id: `b_${stableId(`${at}:${JSON.stringify(children.map(c => c.customId))}`)}`, provider: input.provider, model: input.model, endpoint: input.endpoint, surface: input.surface,
    createdAt: at, updatedAt: at, state: 'submitting', authorization: input.authorization, children, standardBoundUsd: elig.standardBoundUsd, submitAttempts: [], events: [] };
  if (!elig.eligible) { event(r, 'failed-before-submit', `Not submitted: ${elig.reason}`, deps); r.submitAttempts.push({ at, outcome: 'refused-before-send', detail: elig.reason }); return save(r, deps); }
  r.submitAttempts.push({ at, outcome: 'pending' });
  event(r, 'submitting', 'Submission attempt persisted before any provider request.', deps);
  await save(r, deps);
  return submit(r, deps);
}

async function submit(r: BatchRecord, deps: BatchDeps): Promise<BatchRecord> {
  const attempt = r.submitAttempts[r.submitAttempts.length - 1];
  const actionId = `batch:${r.id}`;
  const bound = r.standardBoundUsd;
  try {
    let res: Response;
    if (r.provider === 'openai') {
      /* 0) strict-ceiling preflight BEFORE uploading anything (the broker re-checks atomically at submission). */
      const strict = (Array.isArray(deps.budget) ? deps.budget : deps.budget ? [deps.budget] : []).filter(b => b.mode !== 'advisory' && b.ceilingUsd > 0);
      if (strict.length) {
        await hydrateBudgets(strict);
        const blocked = strict.find(b => bound == null ? !b.allowUnknownPricing : bound > budgetSnapshot(b).remainingUsd);
        if (blocked) { attempt.outcome = 'refused-before-send'; attempt.detail = bound == null ? 'unbounded child under a strict ceiling' : `standard bound $${bound.toFixed(4)} exceeds remaining $${budgetSnapshot(blocked).remainingUsd.toFixed(4)}`; event(r, 'failed-before-submit', `Not sent (Hard Stop): ${attempt.detail}. Nothing was uploaded.`, deps); return save(r, deps); }
      }
      /* 1) input file (not billable). A failure here means no batch can exist yet → safe pre-submit failure. */
      const jsonl = r.children.map(c => JSON.stringify({ custom_id: c.customId, method: 'POST', url: r.endpoint, body: c.body })).join('\n') + '\n';
      const form = new FormData();
      form.append('purpose', 'batch');
      form.append('file', new Blob([jsonl], { type: 'application/jsonl' }), `${r.id}.jsonl`);
      let up: Response;
      try { up = await inferenceFetch({ actionId, surface: r.surface, provider: 'openai', model: r.model, endpoint: '/openai/v1/files', kind: 'other', stage: 'batch-input-upload', note: `Batch ${r.id} input (${r.children.length} requests)` }, '/openai/v1/files', { method: 'POST', headers: openaiHeaders(deps.apiKey, false), body: form }); }
      catch (e) { attempt.outcome = 'refused-before-send'; attempt.detail = `input upload failed: ${String((e as Error)?.message ?? e)}`; event(r, 'failed-before-submit', 'Input upload failed; no batch was created. The standard path may be used.', deps); return save(r, deps); }
      if (!up.ok) { attempt.outcome = 'refused-before-send'; attempt.detail = `input upload HTTP ${up.status}`; event(r, 'failed-before-submit', `Input upload HTTP ${up.status}; no batch was created.`, deps); return save(r, deps); }
      r.inputFileId = String((await up.json() as { id?: string }).id ?? '');
      await save(r, deps);
      /* 2) the billable submission, admitted on the children's STANDARD bounds. */
      res = await inferenceFetch({ actionId, surface: r.surface, provider: 'openai', model: r.model, endpoint: '/openai/v1/batches', kind: 'other', stage: 'batch-submit', budget: deps.budget, estimatedCostUsd: bound, batchSubmission: { children: r.children.length, unbounded: bound == null }, processingMode: 'batch', note: `Batch ${r.id}: ${r.children.length} requests, 24h window` },
        '/openai/v1/batches', { method: 'POST', headers: openaiHeaders(deps.apiKey), body: JSON.stringify({ input_file_id: r.inputFileId, endpoint: r.endpoint, completion_window: '24h', metadata: { locai_batch_id: r.id } }) });
    } else {
      const requests = r.children.map(c => { const { model: _m, stream: _s, ...rest } = c.body; return { custom_id: c.customId, params: { ...rest, model: r.model } }; });
      res = await inferenceFetch({ actionId, surface: r.surface, provider: 'anthropic', model: r.model, endpoint: `${ANTHROPIC_API_BASE}/v1/messages/batches`, kind: 'other', stage: 'batch-submit', budget: deps.budget, estimatedCostUsd: bound, batchSubmission: { children: r.children.length, unbounded: bound == null }, processingMode: 'batch', note: `Batch ${r.id}: ${r.children.length} requests` },
        `${ANTHROPIC_API_BASE}/v1/messages/batches`, { method: 'POST', headers: anthropicHeaders(deps.apiKey), body: JSON.stringify({ requests }) });
    }
    r.handle = detachInferenceResponse(res) ?? undefined;
    if (res.ok) {
      const j = await res.json() as { id?: string; status?: string; processing_status?: string };
      if (!j.id) { attempt.outcome = 'unknown'; event(r, 'ack-unknown', 'Provider answered without a batch id; reconciling by listing, never resubmitting.', deps); return save(r, deps); }
      r.providerBatchId = j.id; r.providerStatus = j.status ?? j.processing_status; attempt.outcome = 'accepted';
      event(r, 'accepted', `Provider accepted batch ${j.id}.`, deps); return save(r, deps);
    }
    /* A definite 4xx validation rejection created nothing; anything else may have created a batch. */
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 409 && res.status !== 429) {
      attempt.outcome = 'rejected'; attempt.detail = `HTTP ${res.status}`;
      event(r, 'failed-before-submit', `Provider rejected the submission (HTTP ${res.status}); no batch exists.`, deps);
      if (r.handle) settleDetachedRequest(r.handle, { usd: 0, confidence: 'derived', source: `Batch rejected at validation (HTTP ${res.status}); no request was processed, so no usage exists to bill` }, { status: 'failed' });
      return save(r, deps);
    }
    attempt.outcome = 'unknown'; attempt.detail = `HTTP ${res.status}`;
    event(r, 'ack-unknown', `HTTP ${res.status} after submission: the batch may exist. Reconciling by provider ids; no resubmission.`, deps);
    return save(r, deps);
  } catch (e) {
    const err = e as { requestSent?: boolean; message?: string; name?: string };
    if (err?.requestSent === false || err?.name === 'BudgetExceededError' || err?.name === 'UnknownPricingBudgetError') {
      attempt.outcome = 'refused-before-send'; attempt.detail = String(err?.message ?? e);
      event(r, 'failed-before-submit', `Not sent: ${err?.message ?? 'refused before dispatch'}`, deps); return save(r, deps);
    }
    attempt.outcome = 'unknown'; attempt.detail = String(err?.message ?? e);
    /* The broker attaches the economic identity to a post-dispatch network error: keep it so a later reconciliation
       settles THAT durable request instead of leaving it unresolved forever. */
    const eid = (e as { inferenceUsage?: { economicRequestId?: string } })?.inferenceUsage?.economicRequestId;
    const refs = (Array.isArray(deps.budget) ? deps.budget : deps.budget ? [deps.budget] : []).filter(b => b.ceilingUsd > 0 || b.id.startsWith('hub:') || b.mode === 'advisory');
    if (eid) r.handle = { traceId: '', economicRequestId: eid, provider: r.provider, model: r.model, endpoint: r.provider === 'openai' ? '/openai/v1/batches' : `${ANTHROPIC_API_BASE}/v1/messages/batches`, stage: 'batch-submit', kind: 'other',
      refs: refs.map(b => ({ ...b })), reservedUsd: bound ?? 0, wireBounded: bound != null, wireBoundUsd: bound ?? undefined, aggregateBounded: bound != null, processingMode: 'batch' };
    event(r, 'ack-unknown', 'Network outcome unknown after submission; reconciling by provider ids, never resubmitting.', deps);
    return save(r, deps);
  }
}

/** Reload rule: a record left `submitting` (crash/reload mid-send) is ack-unknown — never re-sent. */
export async function recoverBatchesAfterReload(deps?: BatchDeps): Promise<BatchRecord[]> {
  const out: BatchRecord[] = [];
  for (const r of await listBatches()) if (r.state === 'submitting') { r.submitAttempts.at(-1)!.outcome = 'unknown'; event(r, 'ack-unknown', 'Reloaded during submission: the batch may exist. Reconciling; no resubmission.', deps); out.push(await save(r, deps)); }
  return out;
}

/** Find an ack-unknown batch by its LocAI id (OpenAI metadata). Anthropic batches carry no metadata: owner action. */
export async function reconcileAckUnknown(id: string, deps: BatchDeps): Promise<BatchRecord | null> {
  const r = await loadBatch(id); if (!r || r.state !== 'ack-unknown') return r;
  if (r.provider === 'openai') {
    const res = await fetch('/openai/v1/batches?limit=100', { headers: openaiHeaders(deps.apiKey) });
    if (res.ok) {
      const list = (await res.json() as { data?: Array<{ id: string; status?: string; metadata?: Record<string, string> }> }).data ?? [];
      const hit = list.find(b => b.metadata?.locai_batch_id === r.id);
      if (hit) { r.providerBatchId = hit.id; r.providerStatus = hit.status; event(r, 'accepted', `Reconciled: provider batch ${hit.id} found by LocAI id.`, deps); return save(r, deps); }
      r.ownerAction = 'No provider batch carries this LocAI id in the most recent 100. It was probably never created; LocAI still does not resubmit. Check the provider console, then dismiss or retry explicitly.';
    }
  } else r.ownerAction = 'Anthropic batches carry no LocAI metadata. Check the console for a batch created at the recorded time before any explicit retry; LocAI does not resubmit.';
  return save(r, deps);
}

// ── polling, cancel, results ─────────────────────────────────────────────────
const OPENAI_ENDED = new Set(['completed', 'expired', 'cancelled', 'failed']);
export async function refreshBatch(id: string, deps: BatchDeps): Promise<BatchRecord | null> {
  const r = await loadBatch(id);
  if (!r || !r.providerBatchId || r.state === 'settled' || r.state === 'failed-before-submit') return r;
  if (r.provider === 'openai') {
    const res = await fetch(`/openai/v1/batches/${r.providerBatchId}`, { headers: openaiHeaders(deps.apiKey) });
    if (!res.ok) { r.events.push({ at: nowOf(deps), state: r.state, note: `Status HTTP ${res.status}; will retry polling.` }); return save(r, deps); }
    const j = await res.json() as { status: string; output_file_id?: string; error_file_id?: string; request_counts?: Record<string, number> };
    r.providerStatus = j.status; r.counts = j.request_counts; r.outputFileId = j.output_file_id ?? r.outputFileId; r.errorFileId = j.error_file_id ?? r.errorFileId;
    if (!OPENAI_ENDED.has(j.status)) { if (r.state !== 'cancelling') event(r, j.status === 'cancelling' ? 'cancelling' : 'running', `Provider status ${j.status}.`, deps); return save(r, deps); }
    for (const fid of [r.outputFileId, r.errorFileId]) if (fid) {
      const f = await fetch(`/openai/v1/files/${fid}/content`, { headers: openaiHeaders(deps.apiKey) });
      if (!f.ok) { r.events.push({ at: nowOf(deps), state: r.state, note: `Results HTTP ${f.status}; refresh to retry collection.` }); return save(r, deps); }
      ingestOpenAI(r, await f.text(), deps);
    }
    markUnreturned(r, j.status === 'expired' ? 'expired' : j.status === 'cancelled' ? 'cancelled' : 'missing', deps);
    event(r, 'ended', `Provider status ${j.status}; results collected.`, deps);
  } else {
    const res = await fetch(`${ANTHROPIC_API_BASE}/v1/messages/batches/${r.providerBatchId}`, { headers: anthropicHeaders(deps.apiKey) });
    if (!res.ok) { r.events.push({ at: nowOf(deps), state: r.state, note: `Status HTTP ${res.status}; will retry polling.` }); return save(r, deps); }
    const j = await res.json() as { processing_status: string; results_url?: string | null; request_counts?: Record<string, number> };
    r.providerStatus = j.processing_status; r.counts = j.request_counts; r.resultsUrl = j.results_url ?? r.resultsUrl;
    if (j.processing_status !== 'ended') { if (r.state !== 'cancelling') event(r, j.processing_status === 'canceling' ? 'cancelling' : 'running', `Provider status ${j.processing_status}.`, deps); return save(r, deps); }
    if (r.resultsUrl) { const f = await fetch(`${ANTHROPIC_API_BASE}${new URL(r.resultsUrl, 'https://api.anthropic.com').pathname}`, { headers: anthropicHeaders(deps.apiKey) }); if (!f.ok) { r.events.push({ at: nowOf(deps), state: r.state, note: `Results HTTP ${f.status}; refresh to retry collection.` }); return save(r, deps); } ingestAnthropic(r, await f.text(), deps); }
    markUnreturned(r, 'missing', deps);
    event(r, 'ended', 'Provider status ended; results collected.', deps);
  }
  await save(r, deps);
  return settleBatch(r.id, deps);
}

export async function cancelBatch(id: string, deps: BatchDeps): Promise<BatchRecord | null> {
  const r = await loadBatch(id);
  if (!r || !r.providerBatchId || ['ended', 'settled', 'failed-before-submit'].includes(r.state)) return r;
  const url = r.provider === 'openai' ? `/openai/v1/batches/${r.providerBatchId}/cancel` : `${ANTHROPIC_API_BASE}/v1/messages/batches/${r.providerBatchId}/cancel`;
  const res = await fetch(url, { method: 'POST', headers: r.provider === 'openai' ? openaiHeaders(deps.apiKey) : anthropicHeaders(deps.apiKey) });
  event(r, 'cancelling', res.ok ? 'Cancel requested. Requests already processed remain billable; results are still collected.' : `Cancel HTTP ${res.status}; batch continues.`, deps);
  if (!res.ok) r.state = 'running';
  return save(r, deps);
}

type OpenAILine = { custom_id?: string; response?: { status_code?: number; body?: { output_text?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }>; choices?: Array<{ message?: { content?: string } }>; usage?: Record<string, unknown>; service_tier?: string } } | null; error?: { message?: string; code?: string } | null };
function ingestOpenAI(r: BatchRecord, text: string, d?: BatchDeps) {
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let o: OpenAILine; try { o = JSON.parse(line); } catch { continue; }
    const c = r.children.find(x => x.customId === o.custom_id);
    if (!c || c.state !== 'pending') continue; // unknown id ignored; duplicates idempotent
    const u = o.response?.body?.usage as { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number; input_tokens_details?: { cached_tokens?: number }; prompt_tokens_details?: { cached_tokens?: number } } | undefined;
    const ok = !o.error && (o.response?.status_code ?? 0) >= 200 && (o.response?.status_code ?? 0) < 300;
    c.state = ok ? 'succeeded' : 'errored'; c.settledAt = nowOf(d);
    if (ok) { const b = o.response?.body; c.outputText = b?.output_text ?? b?.output?.flatMap(x => x.content ?? []).filter(x => x.type === 'output_text').map(x => x.text ?? '').join('\n') ?? b?.choices?.map(x => x.message?.content ?? '').join('\n') ?? ''; }
    if (!ok) c.error = o.error?.message ?? `HTTP ${o.response?.status_code}`;
    if (u) c.usage = { inputTokens: u.input_tokens ?? u.prompt_tokens, outputTokens: u.output_tokens ?? u.completion_tokens, cachedInputTokens: u.input_tokens_details?.cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0, serviceTier: 'batch', confidence: 'derived' };
  }
}
type AnthropicLine = { custom_id?: string; result?: { type?: string; message?: { content?: Array<{ type?: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } }; error?: { message?: string } } };
function ingestAnthropic(r: BatchRecord, text: string, d?: BatchDeps) {
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let o: AnthropicLine; try { o = JSON.parse(line); } catch { continue; }
    const c = r.children.find(x => x.customId === o.custom_id);
    if (!c || c.state !== 'pending') continue;
    const t = o.result?.type;
    c.state = t === 'succeeded' ? 'succeeded' : t === 'canceled' ? 'cancelled' : t === 'expired' ? 'expired' : 'errored'; c.settledAt = nowOf(d);
    if (t !== 'succeeded') c.error = o.result?.error?.message ?? t;
    if (t === 'succeeded') c.outputText = (o.result?.message?.content ?? []).filter(x => x.type === 'text').map(x => x.text ?? '').join('\n');
    const u = o.result?.message?.usage;
    /* Anthropic input_tokens excludes cache reads/writes; LocAI's input dimension includes them (same as the live sender). */
    if (u) c.usage = { inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), outputTokens: u.output_tokens, cachedInputTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0, serviceTier: 'batch', confidence: 'derived' };
  }
}
function markUnreturned(r: BatchRecord, state: BatchChildState, d?: BatchDeps) { for (const c of r.children) if (c.state === 'pending') { c.state = state; c.settledAt = nowOf(d); c.error = `no result line returned (${state})`; } }

// ── settlement (once) ────────────────────────────────────────────────────────
export function childBatchCostUsd(provider: BatchProvider, model: string, u: UsageReceipt): number | null {
  if (u.inputTokens == null || u.outputTokens == null) return null;
  const rr = exactRates(provider, model, u.inputTokens, { batch: true });
  if (!rr || !rr.ok) return null;
  const r = rr.rates;
  if ((u.cachedInputTokens && r.cachedInput === undefined && !canonicalTextRates(provider, model)) || (u.cacheWriteTokens && r.cacheWrite === undefined)) return null;
  const v = exactCostUsd(r, { inputTokens: u.inputTokens, outputTokens: u.outputTokens, cachedInputTokens: u.cachedInputTokens, cacheWriteTokens: u.cacheWriteTokens });
  return Number.isFinite(v) ? v : null;
}

export async function settleBatch(id: string, deps?: BatchDeps): Promise<BatchRecord | null> {
  const r = await loadBatch(id);
  if (!r || r.state !== 'ended' || r.settlement) return r; // once only
  await ensureRequestTraceLoaded();
  let known = 0; const unknownChildren: string[] = []; const econ: ReceiptEconomics[] = [];
  let inT = 0, outT = 0, cachedT = 0, writeT = 0;
  for (const c of r.children) {
    if (!c.usage) { unknownChildren.push(`${c.customId} (${c.state}: no usage reported)`); continue; }
    const usd = childBatchCostUsd(r.provider, r.model, c.usage);
    if (usd == null) { unknownChildren.push(`${c.customId} (no exact Batch price for the reported usage)`); continue; }
    c.usage = { ...c.usage, usd, source: `Provider ${r.provider} Batch usage × exact Batch rate (derived)` };
    c.usage.economics = settlementEconomics(r.provider, r.model, c.usage, { endpoint: `/${r.provider}${r.endpoint}`, requestedMode: 'batch' });
    econ.push(c.usage.economics);
    known += usd; inT += c.usage.inputTokens ?? 0; outT += c.usage.outputTokens ?? 0; cachedT += c.usage.cachedInputTokens ?? 0; writeT += c.usage.cacheWriteTokens ?? 0;
  }
  const complete = unknownChildren.length === 0;
  const economics = combineReceiptEconomics([...econ, ...unknownChildren.map(() => undefined)]);
  const receipt: UsageReceipt = { inputTokens: inT, outputTokens: outT, cachedInputTokens: cachedT, cacheWriteTokens: writeT, serviceTier: 'batch', confidence: complete ? 'derived' : 'unknown', usd: complete ? known : undefined,
    estimatedUsd: complete ? undefined : known, source: complete ? `Batch ${r.providerBatchId}: ${r.children.length} child receipts × exact Batch rate (derived)` : `Batch ${r.providerBatchId}: ${unknownChildren.length} child result(s) without usage — known subtotal only`,
    billing: { knownSubtotalUsd: known, modelUsd: known, pricingConfidence: complete ? 'derived' : 'unknown', reconciliationStatus: complete ? 'derived' : 'partial', providerActualPending: true }, economics };
  if (r.handle) settleDetachedRequest(r.handle, receipt, { note: `Batch ${r.providerBatchId} settled · ${r.children.filter(c => c.state === 'succeeded').length}/${r.children.length} succeeded` });
  /* One ledger row per CHILD (the wrapper is not billable); keyed by economic identity so a repeat cannot duplicate. */
  for (const c of r.children) {
    const priced = c.usage?.usd != null;
    recordLedger({ economicRequestId: `${r.handle?.economicRequestId ?? r.id}#${c.customId}`, space: r.surface, provider: r.provider, model: r.model, usd: priced ? c.usage!.usd! : 0,
      ...(c.usage ? billingReceiptFields(c.usage) : {}), spendClassification: priced ? 'derived' : 'unknown', jobId: c.lineage.jobId, taskId: c.lineage.taskId, roleId: c.lineage.roleId, attemptId: c.lineage.attemptId,
      operation: 'batch-child', parentOperation: r.providerBatchId, operationReason: c.state } as never);
  }
  r.settlement = { at: nowOf(deps), knownUsd: known, confidence: complete ? 'derived' : 'unknown', unknownChildren, economics };
  event(r, 'settled', complete ? `Settled ${r.children.length} children (derived).` : `Settled known subtotal; ${unknownChildren.length} child result(s) remain unknown.`, deps);
  return save(r, deps);
}
