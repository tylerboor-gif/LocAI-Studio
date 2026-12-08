// ── knowing/modelSaw.ts (v6.8.6.5 Gate 4b) — "what the model saw", one record per model call ──────────────────────────
//
// Captured at the final packing step (the provider broker for Chat/Projects/Hub/Roundtable; the TAI responders for
// Qwen, Apple and TAI's cloud lanes). Metadata only by default: source ids, revisions, spans, counts, reasons and a
// digest of the final request. Storing the full payload is a separate, local, owner-chosen setting (off by default).
//
//   · Unknown stays unknown: a field nobody measured is `null`/'unknown', never a guess.
//   · "Supplied" means supplied, not "relied on": a citation can point only at supplied text; whether the text supports
//     a claim is a different question this record does not answer.
//   · Coverage is phased: TAI (local and cloud), Chat and Projects itemize what they supplied; Hub steps and Roundtable
//     seats get the broker-level record (sources by kind and size, not itemized). Legacy Compare is unsupported.
import { idbGetAll, idbPut, idbDelete, idbKeys } from '../idb';
import { sha256Hex } from './sourceIdentity';

export type SawSurface = 'tai' | 'chat' | 'projects' | 'hub' | 'roundtable' | 'other';
export interface SuppliedItem {
  /** A stable id when the source has one (turn id, file name, memory id); otherwise a kind label. */
  id: string;
  kind: string;
  /** Exact content revision (sha256 or the source's own hash), or 'unknown'. */
  revision: string;
  /** Exact span when the source is supplied in part. */
  span?: { unit: 'chars' | 'lines' | 'page' | 'messages'; start: number; end: number };
  chars: number | null;
  /** full = the whole revision was supplied; partial = a span; listed = name/metadata only (body not supplied). */
  extent: 'full' | 'partial' | 'listed';
}
export interface OmittedItem { id: string; kind: string; reason: string }
export interface SummaryItem { id: string; parents: string[]; covered: string[] }
/** v6.8.6.5 follow-up: a shared reference to the broker's existing request trace and economic request, so the record can
 *  sit beside its usage receipt and Ledger row without a second copy of either. Identity only: whether the provider
 *  answered (trace status) and whether billing settled (receipt confidence) stay with those records. */
export interface SawTraceRef {
  /** The request-trace row id (`beginRequestTrace`). */
  traceId: string;
  /** The user action the call belongs to (one action can fan out into several calls). */
  actionId: string;
  parentId?: string;
  /** The durable economic request id that receipts and Ledger rows carry. */
  economicRequestId?: string;
  kind?: string;
  attempt?: number;
}
export interface ModelSawRecord {
  id: string;
  at: number;
  surface: SawSurface;
  /** The surface's own label (for example "Projects", "Apple Cloud"). */
  label: string;
  provider: string;
  model: string;
  conversationId?: string;
  turnId?: string;
  supplied: SuppliedItem[];
  summaries: SummaryItem[];
  omitted: OmittedItem[];
  budget: { basis: 'measured' | 'estimated' | 'unknown'; inputTokens: number | null; chars: number | null };
  destination: { offDevice: boolean; decision: 'allowed' | 'local-only' | 'blocked'; reason: string };
  /** sha256 of the final request body as sent; '' when the body is not a string (unknown). */
  requestDigest: string;
  /** itemized = this surface lists each supplied source; kinds = broker-level kinds and sizes only. */
  coverage: 'itemized' | 'kinds' | 'unknown';
  /** Present for calls that went through the provider broker (Chat, Projects, Hub, Roundtable). Absent for TAI's own
   *  transports (Qwen, Apple, Shortcuts lanes), which have no broker trace; their turn id is the link. */
  trace?: SawTraceRef;
  payload?: string;
}

export const MODEL_SAW_COVERAGE: Readonly<Record<string, string>> = Object.freeze({
  'TAI (Qwen, local)': 'itemized: history turns sent and kept by the worker, summary lineage, memory, host reads',
  'TAI (Apple, on-device)': 'itemized: catch-up turns supplied, partial and omitted',
  'TAI (cloud lanes)': 'itemized: the cloud prompt sections',
  Chat: 'itemized by message count and attachments (broker)',
  Projects: 'itemized: every Project source, full / truncated / omitted / listed, with hashes',
  'Hub steps': 'kinds: sources by kind and size (not itemized yet)',
  'Roundtable seats': 'kinds: sources by kind and size (not itemized yet)',
  'Legacy Compare': 'not supported',
});

const PREFIX = 'model-saw:';
const MAX_KEPT = 500;
const FULL_PAYLOADS = 'locai.knowing.modelSaw.fullPayloads';
export const fullPayloadsEnabled = (): boolean => { try { return localStorage.getItem(FULL_PAYLOADS) === '1'; } catch { return false; } };
export function setFullPayloads(on: boolean): void { try { if (on) localStorage.setItem(FULL_PAYLOADS, '1'); else localStorage.removeItem(FULL_PAYLOADS); } catch { /* local preference */ } }

/* Packers that know more than the broker register their itemized detail for a request's action id; the broker's record
   for that action picks it up (also for tool-continuation calls of the same action). Bounded; the newest wins. */
const pending = new Map<string, Pick<ModelSawRecord, 'supplied' | 'omitted' | 'summaries'> & { turnId?: string; conversationId?: string }>();
export function noteSupplied(actionId: string, detail: Pick<ModelSawRecord, 'supplied' | 'omitted'> & { summaries?: SummaryItem[]; turnId?: string; conversationId?: string }): void {
  pending.set(actionId, { summaries: [], ...detail });
  while (pending.size > 64) pending.delete(pending.keys().next().value as string);
}
export const suppliedFor = (actionId: string) => pending.get(actionId);

let memoryOnly: ModelSawRecord[] | null = null;   // tests and storage-unavailable
/** Lookup cache by request identity; dropped whenever a record is written or the store is cleared. */
let byRequestCache: Promise<Map<string, ModelSawRecord[]>> | null = null;
/** v6.8.6.5 Gate 4d: a record started before a clear is never written after it. */
let clearEpoch = 0;
const listeners = new Set<() => void>();
export function onModelSaw(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }

export async function requestDigest(body: unknown): Promise<string> {
  if (typeof body !== 'string') return '';
  return sha256Hex(new TextEncoder().encode(body));
}

/** Store one record (never throws; a record that cannot be stored is dropped, and the call is not affected). */
export async function recordModelSaw(r: Omit<ModelSawRecord, 'id' | 'at' | 'payload'> & { body?: unknown }): Promise<ModelSawRecord> {
  const epoch = clearEpoch;
  const { body, ...rest } = r;
  const rec: ModelSawRecord = { ...rest, id: `saw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(),
    ...(fullPayloadsEnabled() && typeof body === 'string' ? { payload: body.slice(0, 2_000_000) } : {}) };
  try {
    if (epoch !== clearEpoch) return rec;   // cleared while this record was being made
    if (memoryOnly) memoryOnly.push(rec);
    else await idbPut(`${PREFIX}${String(rec.at).padStart(15, '0')}:${rec.id}`, JSON.stringify(rec));
    void prune();
  } catch { /* diagnostics only */ }
  byRequestCache = null;
  for (const fn of listeners) { try { fn(); } catch { /* one listener */ } }
  return rec;
}

async function prune(): Promise<void> {
  if (memoryOnly) { if (memoryOnly.length > MAX_KEPT) memoryOnly.splice(0, memoryOnly.length - MAX_KEPT); return; }
  const keys = (await idbKeys(PREFIX)).sort();
  if (keys.length > MAX_KEPT) await idbDelete(keys.slice(0, keys.length - MAX_KEPT));
}

export async function listModelSaw(o: { surface?: SawSurface; limit?: number } = {}): Promise<ModelSawRecord[]> {
  const all = memoryOnly ? [...memoryOnly] : (await idbGetAll(PREFIX)).map(r => { try { return JSON.parse(String(r.value)) as ModelSawRecord; } catch { return null; } }).filter((x): x is ModelSawRecord => !!x);
  return all.filter(r => !o.surface || r.surface === o.surface).sort((a, b) => b.at - a.at).slice(0, o.limit ?? 100);
}
export async function clearModelSaw(): Promise<number> {
  clearEpoch++;
  byRequestCache = null;
  let n: number;
  if (memoryOnly) { n = memoryOnly.length; memoryOnly.length = 0; }
  else { const keys = await idbKeys(PREFIX); if (keys.length) await idbDelete(keys); n = keys.length; }
  byRequestCache = null;
  for (const fn of listeners) { try { fn(); } catch { /* one listener */ } }
  return n;
}
/** Test seam: keep records in memory. */
export function useMemoryModelSawForTests(on: boolean): void { memoryOnly = on ? [] : null; pending.clear(); byRequestCache = null; }

/** Every request identity a usage receipt names: its own economic request, or each one an aggregated receipt was built from. */
export function receiptRequestIds(r: { economicRequestId?: string; economicRequestIds?: string[] } | undefined): string[] {
  if (!r) return [];
  return [...new Set([r.economicRequestId, ...(r.economicRequestIds ?? [])].filter((x): x is string => typeof x === 'string' && !!x))];
}

/** The records for these request identities (economic request id or trace id), oldest first, through the shared
 *  reference only. An id with no retained record simply contributes nothing: "not recorded" is never filled in. */
export async function modelSawForRequests(ids: readonly string[]): Promise<ModelSawRecord[]> {
  if (!ids.length) return [];
  byRequestCache ??= listModelSaw({ limit: MAX_KEPT }).then(rows => {
    const m = new Map<string, ModelSawRecord[]>();
    for (const r of rows) for (const k of [r.trace?.economicRequestId, r.trace?.traceId]) if (k) m.set(k, [...(m.get(k) ?? []), r]);
    return m;
  }).catch(() => new Map());
  const index = await byRequestCache;
  const seen = new Set<string>(), out: ModelSawRecord[] = [];
  for (const id of ids) for (const r of index.get(id) ?? []) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); }
  return out.sort((a, b) => a.at - b.at);
}

/** The broker's surface label → record surface. */
export function surfaceOf(label: string): SawSurface {
  const l = label.toLowerCase();
  if (/^projects?\b/.test(l) || l === 'projects') return 'projects';
  if (/roundtable/.test(l)) return 'roundtable';
  if (/\bhub\b/.test(l)) return 'hub';
  if (/\bt(?:ai|ia)\b|apple cloud|macgpt/.test(l)) return 'tai';   // v6.8.8.6 session 2 (A9): labels now read TIA
  if (/compare/.test(l)) return 'other';
  return 'chat';
}
/** Local transports never leave this Mac. */
export const offDeviceProvider = (provider: string): boolean => !/^(ollama|local|qwen-local|apple-intelligence|lmstudio)$/i.test(provider);
