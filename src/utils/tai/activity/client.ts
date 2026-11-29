// ── activity/client.ts (v6.8.6.2 Gate F) — the browser's view of TAI's Activity Ledger (launcher-side) ──
// The ledger lives on this Mac in `.locai/tai/activity/` (scripts/tai-store/activity.mjs). This client only calls the
// loopback launcher. Entries are appended by the dispatcher's phase 2 (capabilities/phase2.ts), never edited; later
// facts (verification, undo) are appended events.
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
let revision = 0;
const listeners = new Set<() => void>();
export const subscribeActivity = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const activityRevision = () => revision;
export function setActivityTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/activity/${path}`, body === undefined ? { headers: HEADERS, ...(signal ? { signal } : {}) } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(String(out?.error ?? `TAI activity HTTP ${r.status}`)), { code: out?.code ?? `http-${r.status}` });
  if (body !== undefined && ['append', 'event', 'delete', 'retention'].includes(path)) { revision++; for (const fn of listeners) { try { fn(); } catch { /* UI cannot change a durable write's result. */ } } }
  return out as T;
}

export type ActivityEffect = 'create' | 'send' | 'delete' | 'spend' | 'unknown' | 'read' | 'interact';
/** `interrupted` (v6.8.6.3 A03): LocAI stopped before the action finished; written only by recovery; outcome unknown. */
export type ActivityStatus = 'ran' | 'failed' | 'refused' | 'declined' | 'duplicate' | 'cancelled' | 'interrupted' | 'uncertain';
export type VerificationOutcome = 'checking' | 'verified' | 'unverified' | 'failed' | 'needs-owner-look';
export interface ActivityEntryInput {
  id: string; createdAt?: number; capabilityId: string; title: string; method: string; effect: ActivityEffect; status: ActivityStatus; reason: string;
  why: { turnId: string | null; sessionId: string | null; paraphrase: string; requestedBy: string; /** v6.8.6.3 Gate D: `local` or `remote:<device>` (older entries: absent). */ origin?: string };
  where: { app: string | null; shortcut: string | null; module: string | null };
  approval: { policy: string; by: string; at: number | null; what: string } | null;
  inputs: string;
  verification: { spec: string | null; channel: string | null };
  duplicateKey: string | null;
  undo: { kind: string; capabilityId: string | null; instructions: string | null; args: Record<string, unknown> | null } | null;
  evidence: Record<string, unknown> | null;
  money: null;
  globalLedgerRefs: string[];
}
export interface ActivityEvent { seq: number; at: number; kind: 'verification' | 'undo' | 'note'; outcome?: VerificationOutcome; reason?: string; evidenceRefs?: string[]; basis?: string; text?: string; memoryId?: string }
export interface ActivityEntry extends ActivityEntryInput { createdAt: number; outcome: VerificationOutcome | null; outcomeReason: string | null; evidenceRefs: string[]; events: ActivityEvent[] }
export type ActivityRetention = '90-days' | '1-year' | 'forever';

export const activityAppend = (entry: ActivityEntryInput, signal?: AbortSignal) => call<{ entry: ActivityEntry }>('append', { entry }, signal).then(r => r.entry);
export const activityEvent = (entryId: string, kind: ActivityEvent['kind'], data: Record<string, unknown>) => call<{ entry: ActivityEntry }>('event', { entryId, kind, data }).then(r => r.entry);
export const activityList = (opts: { limit?: number; effect?: ActivityEffect; outcome?: string } = {}) =>
  call<{ entries: ActivityEntry[] }>(`list?limit=${opts.limit ?? 200}${opts.effect ? `&effect=${opts.effect}` : ''}${opts.outcome ? `&outcome=${encodeURIComponent(opts.outcome)}` : ''}`).then(r => r.entries);
export const activityEntry = (id: string, signal?: AbortSignal) => call<{ entry: ActivityEntry }>(`entry?id=${encodeURIComponent(id)}`, undefined, signal).then(r => r.entry);
export const activityDuplicate = (capabilityId: string, key: string, windowMs: number) => call<{ match: { id: string; at: number; title: string; outcome: string } | null }>('duplicate', { capabilityId, key, windowMs }).then(r => r.match);
export const activityStatus = () => call<{ entries: number; byEffect: Record<string, number>; retention: ActivityRetention; path: string; journal: string }>('status');
export const activityExport = (format: 'json' | 'csv') => format === 'csv' ? call<{ csv: string }>('export?format=csv').then(r => r.csv) : call<Record<string, unknown>>('export?format=json').then(r => JSON.stringify(r, null, 2));
export const activitySetRetention = (retention: ActivityRetention) => call<{ retention: ActivityRetention }>('retention', { retention });
export const activityDelete = (ids: string[]) => call<{ deleted: number }>('delete', { ids }).then(r => r.deleted);
