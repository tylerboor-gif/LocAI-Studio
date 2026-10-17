// ── nativeClient.ts (v6.8.5 M1) — the browser's ONLY entry point to TAI's native apps ──
//
// Browser → /launcher/tai/native/* → launcher supervisor → LocAI Voice.app / LocAI Senses.app → Apple frameworks.
// Nothing here talks to native code directly. Calls are asynchronous and streamed (NDJSON read incrementally, one
// small line at a time, never one large synchronous parse). Aborting the signal closes the request, and the
// launcher cancels the call in the app: the end-to-end abort path.
//
// Every completed call's receipt joins the request-trace spine as a not-metered, local-zero row. Native receipts
// do NOT go into the financial Ledger: they cost nothing, and $0 rows there would distort spend history.
import { beginRequestTrace, finishRequestTrace } from '../requestTrace';

export type NativeApp = 'voice' | 'senses';
export type NativeResultClass = 'ok' | 'cancelled' | 'deadline' | 'refused' | 'unavailable' | 'denied' | 'invalid' | 'error' | 'guardrail-refusal';

export interface NativeReceipt {
  callId: string; module: string; op: string; app: string;
  startedAt: number; endedAt: number; ms: number; roundTripMs?: number;
  osBuild: string; resultClass: NativeResultClass; consentRef: string | null;
  metering: 'not-metered'; build?: string; fixture?: boolean; writtenBy?: 'launcher';
}
export interface NativeModuleManifest {
  id: string; version: string; operations: string[]; readiness: string; readinessReason?: string;
  permission?: unknown; osGating?: { minimum?: string; available?: boolean }; fixture?: boolean;
}
export interface NativeAppStatus {
  app: NativeApp; state: 'stopped' | 'launching' | 'ready' | 'restarting' | 'failed'; pid: number | null;
  lastError: string | null; restarts: number; heartbeatAgeMs: number | null; rttMs: number | null;
  hello: { build?: { id?: string; bundle?: string } | null; os?: { version?: string; build?: string } | null } | null;
  manifest: NativeModuleManifest[] | null; inFlight: number;
}
export interface NativeStatus {
  mode: 'native' | 'fixture'; platform: string; building: boolean; protocol: string; receipts: number; hint: string | null;
  build: Record<NativeApp, { freshness: string; bundle: string; bundleId: string }>;
  lastBuild: { ok: boolean; at?: string; reason: string | null; signing: { identity: string; mode: string; note: string } | null; apps: Record<string, { built: boolean; skipped: boolean; error: string | null; ms: number | null }> } | null;
  apps: Record<NativeApp, NativeAppStatus>;
}

export class NativeCallError extends Error {
  constructor(public code: string, message: string, public receipt: NativeReceipt | null = null) { super(message); this.name = 'NativeCallError'; }
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Tests substitute the launcher transport. */
export function setNativeTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }

const HEADERS = { 'X-LocAI-Client': 'locai-app' };
async function getJson<T>(path: string): Promise<T> {
  const r = await fetchImpl(`/launcher${path}`, { headers: HEADERS });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new NativeCallError(String(body?.code ?? `http-${r.status}`), String(body?.error ?? `Native status HTTP ${r.status}`));
  return body as T;
}
/** Which speech path the launcher serves (`broker` = LocAI Voice, `legacy` = the v6.8.3 helper kept for comparison). */
export async function speechPath(): Promise<'broker' | 'legacy' | 'Unknown'> {
  const s = await getJson<{ path?: string }>('/tai/speech/status').catch(() => ({} as { path?: string }));
  return s.path === 'broker' || s.path === 'legacy' ? s.path : 'Unknown';
}
async function postJson<T>(path: string, body: unknown): Promise<T> {
  const r = await fetchImpl(`/launcher${path}`, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new NativeCallError(String(out?.code ?? `http-${r.status}`), String(out?.error ?? `Native request HTTP ${r.status}`));
  return out as T;
}

export const nativeStatus = () => getJson<NativeStatus>('/tai/native/status');
export const nativeCapabilities = (ensure = false) => getJson<{ apps: Record<NativeApp, { state: string; lastError: string | null; modules: NativeModuleManifest[] }> }>(`/tai/native/capabilities${ensure ? '?ensure=1' : ''}`);
export const nativeReceipts = () => getJson<{ receipts: NativeReceipt[] }>('/tai/native/receipts');
export const nativeEnsure = (app: NativeApp) => postJson<NativeAppStatus>('/tai/native/ensure', { app });
export const nativeBuild = (force = false) => postJson<{ ok: boolean; building: boolean }>('/tai/native/build', { force });
export const nativeSmokeRestart = (app: NativeApp) => postJson<{ ok: boolean; restartedInMs: number; oldPid: number; newPid: number; restarts: number }>('/tai/native/smoke-restart', { app });

/** Join the evidence spine: one request-trace row per completed browser-initiated call. */
function traceReceipt(app: NativeApp, module: string, op: string, receipt: NativeReceipt | null, status: 'ok' | 'failed' | 'aborted', error?: string): void {
  try {
    const row = beginRequestTrace({ actionId: `native-${receipt?.callId ?? Date.now()}`, surface: 'tai-native', provider: 'local-native', model: `${app}.${module}`, endpoint: `${module}.${op}`, kind: 'other', attempt: 1, note: receipt ? `${receipt.resultClass} · ${receipt.ms} ms · macOS ${receipt.osBuild}${receipt.consentRef ? ` · consent ${receipt.consentRef}` : ''}` : 'No receipt (launcher unreachable).' });
    finishRequestTrace(row.id, status, { usd: 0, confidence: 'local-zero', source: 'Not metered: on-device native call on this Mac' }, error ? { error } : {});
  } catch { /* the trace must never break a native call */ }
}

export interface InvokeOptions { deadlineMs?: number; consentRef?: string; signal?: AbortSignal; onChunk?: (chunk: unknown, seq: number) => void; trace?: boolean }

/** One native call: streams chunks, resolves { result, receipt }, rejects NativeCallError with the receipt. */
export async function nativeInvoke<T = Record<string, unknown>>(app: NativeApp, module: string, op: string, args: Record<string, unknown> = {}, opts: InvokeOptions = {}): Promise<{ result: T; receipt: NativeReceipt }> {
  const trace = opts.trace !== false;
  let r: Response;
  try {
    r = await fetchImpl('/launcher/tai/native/invoke', { method: 'POST', signal: opts.signal, headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ app, module, op, args, deadlineMs: opts.deadlineMs, consentRef: opts.consentRef }) });
  } catch (e) {
    const aborted = (e as Error)?.name === 'AbortError';
    if (trace) traceReceipt(app, module, op, null, aborted ? 'aborted' : 'failed', String((e as Error)?.message ?? e));
    throw new NativeCallError(aborted ? 'cancelled' : 'launcher-offline', aborted ? 'Cancelled.' : 'The LocAI launcher is not reachable.');
  }
  if (!r.ok || !r.body) {
    const body = await r.json().catch(() => ({}));
    if (trace) traceReceipt(app, module, op, null, 'failed', String(body?.error ?? r.status));
    throw new NativeCallError(String(body?.code ?? `http-${r.status}`), String(body?.error ?? `Native call HTTP ${r.status}`));
  }
  const reader = r.body.getReader(), decoder = new TextDecoder();
  let pending = '', terminal: { t: string; result?: T; receipt?: NativeReceipt; code?: string; message?: string } | null = null;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = pending.indexOf('\n')) !== -1) {
        const line = pending.slice(0, nl); pending = pending.slice(nl + 1);
        if (!line) continue;
        const frame = JSON.parse(line);
        if (frame.t === 'stream') opts.onChunk?.(frame.chunk, frame.seq);
        else if (frame.t === 'result' || frame.t === 'error') terminal = frame;
      }
    }
  } catch (e) {
    const aborted = opts.signal?.aborted || (e as Error)?.name === 'AbortError';
    if (trace) traceReceipt(app, module, op, null, aborted ? 'aborted' : 'failed', String((e as Error)?.message ?? e));
    throw new NativeCallError(aborted ? 'cancelled' : 'stream-lost', aborted ? 'Cancelled.' : 'The native stream was lost.');
  }
  if (!terminal) { if (trace) traceReceipt(app, module, op, null, 'failed', 'no terminal frame'); throw new NativeCallError('stream-lost', 'The native call ended without a result.'); }
  if (terminal.t === 'error') {
    if (trace) traceReceipt(app, module, op, terminal.receipt ?? null, terminal.code === 'cancelled' ? 'aborted' : 'failed', terminal.message);
    throw new NativeCallError(String(terminal.code ?? 'error'), String(terminal.message ?? 'Native call failed.'), terminal.receipt ?? null);
  }
  if (trace) traceReceipt(app, module, op, terminal.receipt ?? null, 'ok');
  return { result: terminal.result as T, receipt: terminal.receipt as NativeReceipt };
}
