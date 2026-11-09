// ── requestTrace.ts (v6.2) — REQUEST OBSERVABILITY ───────────────────────────
// One visible user action may fan out into retries, tool continuations, Hub
// workers, Roundtable seats, recovery prompts, hosted-tool turns, etc.  The old
// spend floats could not answer "why did this charge happen?".  This append-only
// trace does.  It deliberately records $0 local work and UNKNOWN cloud cost too:
// absence is not evidence that a request was free.

import { idbDelete, idbGet, idbKeys, idbPut } from './idb';

export type TraceProvider = 'xai' | 'openai' | 'gemini' | 'kimi' | 'anthropic' | 'ollama' | 'local' | string;
export type TraceStatus = 'pending' | 'ok' | 'failed' | 'aborted' | 'unknown';
export type CostConfidence = 'actual' | 'derived' | 'estimated' | 'unknown' | 'local-zero';
export type RequestKind =
  | 'initial' | 'tool-continuation' | 'retry' | 'fallback' | 'recovery'
  | 'planning' | 'review' | 'worker' | 'summarization' | 'image' | 'video'
  | 'audio' | 'embedding' | 'catalog' | 'other';

export interface ContextManifestItem {
  source: string;
  chars?: number;
  messages?: number;
  items?: number;
  note?: string;
}

export interface UsageReceipt {
  economicRequestId?:string;
  /** v6.8.6.5 follow-up — an aggregated receipt (several provider requests behind one answer) keeps the identities it was
   *  built from, so the answer's "what the model saw" records can be found by reference. Identity only; no billing. */
  economicRequestIds?:string[];
  provenance?:import('./durableBudget').EconomicProvenance;
  billing?: import('./servicePricing').BillingBreakdown;
  /** Provider aggregate totals, retained for compatibility and audit. */
  inputTokens?: number;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  cacheWrite1hTokens?: number;
  freshInputTokens?: number;
  serviceTier?: string;
  cacheHitPercent?: number;
  /** Can be negative when a cache write costs more than fresh input. Derived comparable savings, never provider-confirmed. */
  cacheSavedUsd?: number;
  /** v6.8.3.2 Gate B — derived economics waterfall (mode / cache read / cache write premium) for THIS request.
   *  Additive: historical receipts without it stay unknown; nothing is backfilled. */
  economics?: import('./executionEconomics').ReceiptEconomics;
  /** Billed output may include thoughts; outputTokens remains the raw provider dimension. */
  billedOutputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  /** v6.6.6.2 Gate C — modality split used for settlement. Aggregate totals
   *  often include these audio tokens, so consumers must not sum both. */
  textInputTokens?: number;
  cachedTextInputTokens?: number;
  audioInputTokens?: number;
  textOutputTokens?: number;
  audioOutputTokens?: number;
  audioInputSeconds?: number;
  serviceUnits?: Record<string, number>;
  usd?: number;
  confidence: CostConfidence;
  /** Human-readable source of the dollar figure. */
  source?: string;
  /** Dated pricing snapshot used for a derived/estimated figure. */
  pricingAsOf?: string;
  estimatedUsd?: number;
  /** Potential provider-side fee LocAI cannot prove because account quota/allowance state is unavailable. */
  possibleAdditionalUsd?: number;
}

export interface RequestTraceRow {
  economicRequestId?:string;
  provenance?:import('./durableBudget').EconomicProvenance;
  id: string;
  actionId: string;
  parentId?: string;
  at: number;
  finishedAt?: number;
  surface: string;
  provider: TraceProvider;
  model: string;
  endpoint?: string;
  kind: RequestKind;
  attempt: number;
  status: TraceStatus;
  context?: ContextManifestItem[];
  requestedTranscriptMode?: string;
  finalMessageCount?: number;
  note?: string;
  error?: string;
  usage?: UsageReceipt;
  budgetId?: string;
  budgetCeilingUsd?: number;
  reservedUsd?: number;
  /** Overlapping ceilings for one request (for example Hub job + role). */
  budgets?: Array<{ id: string; ceilingUsd: number; reservedUsd: number }>;
  /** v6.7 — which Gemini wire actually ran (family · API version · state · tools). Non-secret. */
  transport?: import('./geminiTransport').GeminiTransportReceipt;
  /** v6.7 — set when the model that ANSWERED (`model`) is an overload fallback for the one that was ASKED FOR. Pricing settles against `model`. */
  requestedModel?: string;
}

const PREFIX = 'request-trace:';
const RING = 1800;
let rows: RequestTraceRow[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of [...listeners]) {
    try { fn(); } catch { /* trace UI must never break a request */ }
  }
}

function persist(row: RequestTraceRow): void {
  void idbPut(`${PREFIX}${row.id}`, JSON.stringify(row)).catch(e => console.warn('[request-trace] write failed', e));
}

export function subscribeRequestTrace(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function getRequestTrace(): RequestTraceRow[] { return rows; }

/** Clear only request observability rows. Never touches archive/media/memory data. */
export async function clearRequestTrace(): Promise<void> {
  const keys = await idbKeys(PREFIX);
  if (keys.length) await idbDelete(keys);
  rows = [];
  loaded = true;
  loading = null;
  emit();
}

export async function ensureRequestTraceLoaded(): Promise<void> {
  if (loaded) return;
  if (loading) return loading;
  loading = (async () => {
    try {
      const keys = (await idbKeys(PREFIX)).sort();
      const tail = keys.slice(-RING);
      const found: RequestTraceRow[] = [];
      for (let i = 0; i < tail.length; i += 200) {
        const vals = await Promise.all(tail.slice(i, i + 200).map(k => idbGet(k)));
        for (const v of vals) {
          if (typeof v !== 'string' || !v) continue;
          try { found.push(JSON.parse(v) as RequestTraceRow); } catch { /* ignore corrupt row */ }
        }
      }
      rows = found.sort((a, b) => a.at - b.at);
    } catch (e) {
      console.warn('[request-trace] load failed', e);
    }
    loaded = true;
    emit();
  })();
  return loading;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function newActionId(surface: string): string {
  return makeId(surface.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'action');
}

export function beginRequestTrace(input: Omit<RequestTraceRow, 'id' | 'at' | 'status'>): RequestTraceRow {
  const row: RequestTraceRow = {
    ...input,
    id: makeId('req'),
    at: Date.now(),
    status: 'pending',
  };
  rows = [...rows, row].slice(-RING);
  emit();
  persist(row);
  return row;
}

export function patchRequestTrace(id: string, patch: Partial<RequestTraceRow>): void {
  const idx = rows.findIndex(r => r.id === id);
  if (idx < 0) return;
  const next = { ...rows[idx], ...patch };
  rows = [...rows.slice(0, idx), next, ...rows.slice(idx + 1)];
  emit();
  persist(next);
}

export function finishRequestTrace(
  id: string,
  status: Exclude<TraceStatus, 'pending'>,
  usage?: UsageReceipt,
  extra: Partial<RequestTraceRow> = {},
): void {
  patchRequestTrace(id, { ...extra, status, finishedAt: Date.now(), ...(usage ? { usage } : {}) });
}

export function charCount(value: unknown): number {
  if (value == null) return 0;
  if (typeof value === 'string') return value.length;
  try { return JSON.stringify(value).length; } catch { return String(value).length; }
}

/** Build a cheap, provider-neutral manifest from the final payload ingredients. */
export function chatContextManifest(input: {
  systemPrompt?: string;
  messages?: Array<{ role?: string; content?: unknown }>;
  tools?: unknown[];
  mcpServers?: unknown[];
  extra?: ContextManifestItem[];
}): ContextManifestItem[] {
  const out: ContextManifestItem[] = [];
  if (input.systemPrompt) out.push({ source: 'System prompt', chars: input.systemPrompt.length });
  if (input.messages?.length) {
    out.push({
      source: 'Conversation',
      messages: input.messages.length,
      chars: input.messages.reduce((n, m) => n + charCount(m.content), 0),
    });
  }
  if (input.tools?.length) out.push({ source: 'Tool definitions', items: input.tools.length, chars: charCount(input.tools) });
  if (input.mcpServers?.length) out.push({ source: 'MCP servers', items: input.mcpServers.length, chars: charCount(input.mcpServers) });
  if (input.extra?.length) out.push(...input.extra);
  return out;
}
