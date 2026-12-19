// ── telemetry/client.ts (v6.8.5 M4) — batched, off the render path ──
// queue() only stores the record in memory and schedules a flush for an idle moment; it never calls fetch itself.
// Flushes send up to 100 records per request; a failed flush keeps them and retries with backoff.
import type { EnvironmentFingerprint, TaiTurnRecord } from './types';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setTelemetryTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

const pending = new Map<string, TaiTurnRecord>();
/* v6.8.6.5 Gate 4d (R64-05): the clear epoch. A clear advances it; a batch that was in flight across a clear is never put
   back in the queue when it fails, and the launcher refuses records made before its last clear if they arrive later. */
let clearEpoch = 0;
let scheduled: ReturnType<typeof setTimeout> | null = null, backoffMs = 1000, flushing: Promise<void> | null = null;
let lastError: string | null = null;
const idle = (fn: () => void, timeout: number) => {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(fn, { timeout }); else setTimeout(fn, 0);
};

/** Add or replace a record (an outcome update re-queues the same turnId). Never touches the network synchronously. */
export function queueTurnRecord(record: TaiTurnRecord): void {
  pending.set(record.turnId, record);
  if (!scheduled) scheduled = setTimeout(() => { scheduled = null; idle(() => void flushTelemetry(), 2000); }, 250);
}
export const pendingTelemetry = () => pending.size;
export const telemetryLastError = () => lastError;

export function flushTelemetry(): Promise<void> {
  if (flushing) return flushing;
  if (!pending.size) return Promise.resolve();
  const batch = [...pending.values()].slice(0, 100);
  const epoch = clearEpoch;
  flushing = (async () => {
    try {
      const r = await fetchImpl('/launcher/tai/telemetry/turns', { method: 'POST', headers: HEADERS, body: JSON.stringify({ records: batch }), keepalive: true });
      if (!r.ok) throw new Error(String((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`));
      for (const rec of batch) if (pending.get(rec.turnId) === rec) pending.delete(rec.turnId);
      backoffMs = 1000; lastError = null;
    } catch (e) {
      lastError = String((e as Error).message ?? e);
      if (epoch !== clearEpoch) for (const rec of batch) if (pending.get(rec.turnId) === rec) pending.delete(rec.turnId);   // cleared meanwhile
      backoffMs = Math.min(60000, backoffMs * 2);
      if (!scheduled) scheduled = setTimeout(() => { scheduled = null; void flushTelemetry(); }, backoffMs);
    } finally { flushing = null; }
    if (pending.size && !scheduled) scheduled = setTimeout(() => { scheduled = null; void flushTelemetry(); }, 50);
  })();
  return flushing;
}
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { void flushTelemetry(); });

async function getJson<T>(path: string): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/telemetry/${path}`, { headers: { 'X-LocAI-Client': 'locai-app' } });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(b.error ?? `HTTP ${r.status}`));
  return b as T;
}
async function postJson<T>(path: string, body: unknown): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/telemetry/${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String(b.error ?? `HTTP ${r.status}`));
  return b as T;
}
export interface IntelligenceSummary {
  window: number; generatedAt: number; shareAnsweredByApple: number | null; shareAssisted: number | null; medianRouteMs: number | null;
  medianFirstWordMsByMode: Record<string, { medianMs: number | null; n: number }>;
  reaskRateByAnswerer: Record<string, { rate: number | null; n: number }>;
  estimatedQwenTimeSaved: { label: 'estimate'; value?: null; reason?: string; perTurnMs?: number; totalMs?: number; controlMedianMs?: number; appleMedianMs?: number; controlN: number; appleN: number; basis?: string };
}
export const telemetrySummary = () => getJson<IntelligenceSummary>('summary');
export const telemetryTurns = (limit = 50) => getJson<{ turns: TaiTurnRecord[] }>(`turns?limit=${limit}`);
export const telemetryEnvironment = () => getJson<{ locaiCommit: string; node: string; cpu: string; totalMemBytes: number }>('environment');
export const putFingerprint = (fingerprint: EnvironmentFingerprint) => postJson<{ id: string }>('fingerprint', { fingerprint });
export const putBenchRun = (run: Record<string, unknown>) => postJson<{ stored: string }>('bench', { run });
export const benchRuns = (suite?: string) => getJson<{ runs: Array<Record<string, unknown>>; fingerprints: Array<EnvironmentFingerprint & { id: string }> }>(`bench${suite ? `?suite=${encodeURIComponent(suite)}` : ''}`);
/** v6.8.6.4 Gate 4 (D03): clearing everything (or decisions) also drops decision records still queued in this window, so a
 *  later flush cannot put raw turn text back after the owner cleared it. */
export const clearTelemetry = (kind: 'bench' | 'turns' | 'decisions' | 'all') => {
  if (kind !== 'bench') clearEpoch++;
  if (kind === 'all' || kind === 'decisions') pendingDecisions.length = 0;
  if (kind === 'all' || kind === 'turns') pending.clear();
  return postJson<{ cleared: string }>('clear', { kind });
};
export const telemetryRetention = () => getJson<{ days: number }>('retention');
export const setTelemetryRetention = (days: number) => postJson<{ days: number }>('retention', { days });
/** v6.8.8.3 corrective G2: `runId` exports one check-up run (Check-up › Skills › "Export this run"). */
export const telemetryExportUrl = (kind: 'turns' | 'bench' | 'checkup', format: 'json' | 'csv', runId?: string | null) => `/launcher/tai/telemetry/export?kind=${kind}&format=${format}${runId ? `&run=${encodeURIComponent(runId)}` : ''}`;
export async function fetchTelemetryExport(kind: 'turns' | 'bench' | 'checkup', format: 'json' | 'csv', runId?: string | null): Promise<string> {
  const r = await fetchImpl(telemetryExportUrl(kind, format, runId), { headers: { 'X-LocAI-Client': 'locai-app' } });
  if (!r.ok) throw new Error(`Export failed (HTTP ${r.status})`);
  return r.text();
}
export async function downloadTelemetryExport(kind: 'turns' | 'bench' | 'checkup', format: 'json' | 'csv', fileName: string, runId?: string | null): Promise<void> {
  const blob = new Blob([await fetchTelemetryExport(kind, format, runId)], { type: format === 'csv' ? 'text/csv' : 'application/json' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── decision records and routing rules (M5) ──────────────────────────────────────────────────────
export interface RoutingRules {
  thresholds: { minSamples: number; demoteRate: number; windowTurns: number };
  rules: Array<{ intent: string; pin: 'apple' | 'qwen' | 'deep' | null; demoted: boolean; updatedAt: number; reason: string | null }>;
  changes: Array<{ id: string; at: number; intent: string; change: string; by: 'owner' | 'adaptation' | 'sleep'; reason: string; evidence: Record<string, unknown> | null }>;
  /** v6.8.8.2 D7: the sleep pass's learned-lessons slice for the routing decision, and its revision. */
  lessons?: { rev: number; text: string };
  /** v6.8.8.2 D4: the recall score below which a memory is not supplied (learned from Ty's own records; null: none yet). */
  fit?: { minScore: number | null };
  /** v6.8.8.3 Gate E6: working habits the sleep pass learned and proved: the deep seat's lines and, only where the
   *  evidence came from Apple-answered turns, Apple's light answers' lines. Never used by the routing decision. */
  habits?: { rev: number; deep: string; apple: string; /** v6.8.8.8 s8 (M5): the private cloud's lines: `deep` and the habits learned from a paid model's answers */ pcc?: string; /** v6.8.8.9 s8 (T2): the local seat's lines: `deep` and the habits proven on the local seat */ local?: string };
}
export const routingRules = () => getJson<RoutingRules>('rules');
/** v6.8.6.4 Gate 4 (TAI11): the router's light read (no change log). */
let lastLearned: { lessons: RoutingRules['lessons'] | null; fit: RoutingRules['fit'] | null; habits?: RoutingRules['habits'] | null } = { lessons: null, fit: null, habits: null };
/* v6.8.8.6 session 5A (K5, Ty's tai-mxc402og-ylqwq6 r1): the first turn of a conversation ran its decision with 186
   instruction characters where later turns had 375, and Apple's light session opened without its learned habits. Cause:
   learnedNow() is a copy filled by the rules read, and nothing waited for the first read: the decision read the empty copy
   while the read it started beside it was still in flight, and Apple's session opened (prepare) before any read. Now the
   first read is awaited, bounded, before the first decision and before Apple's sessions open (readLearned). */
let learnedReadOnce = false;
export const routingRulesForRouter = () => getJson<RoutingRules>('rules?changes=0').then(r => { lastLearned = { lessons: r?.lessons ?? null, fit: r?.fit ?? null, habits: r?.habits ?? null }; learnedReadOnce = true; return r; });
/** v6.8.8.2 D4/D7: what the sleep pass learned, as of the router's last rules read (recall reads the fit from it). */
export const learnedNow = () => lastLearned;
/** K5: whether the learned copy has been read from the launcher at least once in this page. */
export const learnedRead = () => learnedReadOnce;
/** K5: the first read of what the sleep pass learned, awaited at most `boundMs`; at once when it was read before. Never
 *  throws: a slow or failed read leaves the copy as it is. */
export async function readLearned(boundMs: number, read: () => Promise<unknown> = routingRulesForRouter): Promise<boolean> {
  if (learnedReadOnce) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([read().catch(() => undefined), new Promise(r => { timer = setTimeout(r, boundMs); })]);
  clearTimeout(timer);
  return learnedReadOnce;
}
export function setLearnedForTests(v: typeof lastLearned, read = true): void { lastLearned = v; learnedReadOnce = read; }
/** v6.8.6.3 Gate A (§3.5): the router's fast path keeps a copy of the routing rules; a change made here drops it at once. */
const rulesListeners = new Set<() => void>();
export const onRoutingRulesChanged = (f: () => void) => { rulesListeners.add(f); return () => { rulesListeners.delete(f); }; };
const rulesChanged = <T>(p: Promise<T>) => p.finally(() => { for (const f of [...rulesListeners]) { try { f(); } catch { /* never breaks a pin */ } } });
export const pinIntent = (intent: string, pin: 'apple' | 'qwen' | 'auto', reason?: string) => rulesChanged(postJson<RoutingRules>('rules', { intent, pin, reason }));
export const setAdaptationThresholds = (t: Partial<RoutingRules['thresholds']>) => rulesChanged(postJson<RoutingRules>('thresholds', t));
export const decisionRecords = (limit = 100, kind?: string) => getJson<{ decisions: Array<Record<string, unknown>> }>(`decisions?limit=${limit}${kind ? `&kind=${kind}` : ''}`);

const pendingDecisions: Array<Record<string, unknown>> = [];
let decisionTimer: ReturnType<typeof setTimeout> | null = null;
/** Queue a decision record; sent in batches off the render path, like turn records. */
export function queueDecisionRecord(d: Record<string, unknown>): void {
  pendingDecisions.push(d);
  if (pendingDecisions.length > 500) pendingDecisions.splice(0, pendingDecisions.length - 500);
  if (!decisionTimer) decisionTimer = setTimeout(() => { decisionTimer = null; idle(() => void flushDecisions(), 2000); }, 250);
}
/** v6.8.6.4 Gate 4 (D04): drains every queued batch, not just the first 100 (up to 500 can be queued); a failure keeps the
 *  rest and retries. A page close flushes decisions too, not only turn records. */
export async function flushDecisions(): Promise<void> {
  while (pendingDecisions.length) {
    const batch = pendingDecisions.splice(0, 100), epoch = clearEpoch;
    try { await postJson('decisions', { records: batch }); }
    // v6.8.6.5 R64-05: a batch that failed across a clear is never restored.
    catch { if (epoch !== clearEpoch) return; pendingDecisions.unshift(...batch); if (!decisionTimer) decisionTimer = setTimeout(() => { decisionTimer = null; void flushDecisions(); }, 5000); return; }
  }
}
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { void flushDecisions(); });
export const pendingDecisionRecords = () => pendingDecisions.length;
export const telemetryClearEpoch = () => clearEpoch;

// ── "Feels fast" (v6.8.7.4 D0) ──
export interface FeelsFastStat { n: number; medianMs: number | null; worstTenthMs: number | null }
export interface FeelsFastReplaced { count: number; costMedianMs: number | null; costTotalMs: number | null; costKnown: number; delayKnown: number; delayMedianMs: number | null; delayedOver1s: number }
export interface FeelsFast {
  generatedAt: number; days: number; since: number; turns: number;
  /** End of speech (or a typed send) to the first sound of the reply, by who answered; `all` is every reply. */
  toSound: Record<string, FeelsFastStat>;
  /** v6.8.7.4 D1: `n` and `share` leave out replies replaced before any sound (counted in `replacedBeforeSound`);
   *  `of` is the total the share is taken over. Optional fields: a launcher from before Gate 1 omits them. */
  unheard: { n: number; share: number | null; interrupted: number; cancelled: number; reasons: Record<string, number>; of?: number; replacedBeforeSound?: number;
    /** Replies replaced before any sound: cost (start to drop) and the delay to the eventual answer, in ms; null = not known. */
    replaced?: FeelsFastReplaced };
  waits: Record<string, FeelsFastStat>; beforeRouting: FeelsFastStat; splits: Record<string, FeelsFastStat>;
  qwen: { turns: number; promptRead: FeelsFastStat; medianCachedTokens: number | null; turnsReported: number; turnsWithCache: number };
  /** v6.8.7.4 D1: each measure with a target (scripts/tai-store/turn-measures.mjs). */
  targets?: { measures: FeelsFastMeasures };
  floor?: { acknowledged: number; cutOffs: number; headStartAdopted: number; headStartDropped: number; earlyRoute: number; escalated: number };
}
export interface FeelsFastMeasures {
  lightFirstSound: FeelsFastStat; thinkingAck: FeelsFastStat; thinkingAnswer: FeelsFastStat; followUpFirstSound: FeelsFastStat;
  lightRoutingWaits: { n: number; waited: number }; qwenPromptRead: FeelsFastStat;
  finishComplete: FeelsFastStat & { completeRequest: number; byDefault: number }; deskAck: FeelsFastStat; deskAnswer: FeelsFastStat;
}
export const feelsFast = (days = 7) => getJson<FeelsFast>(`feels-fast?days=${days}`);
