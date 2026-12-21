// ── nativeClient.ts (v6.8.5 M1) — the browser's ONLY entry point to TAI's native apps ──
//
// Browser → /launcher/tai/native/* → launcher supervisor → LocAI Voice.app / LocAI Senses.app → Apple frameworks.
// Nothing here talks to native code directly. Calls are asynchronous and streamed (NDJSON read incrementally, one
// small line at a time, never one large synchronous parse). Aborting the signal closes the request, and the
// launcher cancels the call in the app: the end-to-end abort path.
//
// Every completed call's receipt joins the request-trace spine as a not-metered, local-zero row. Native receipts
// do NOT go into the financial Ledger: they cost nothing, and $0 rows there would distort spend history.
import { noteNativeHop } from './telemetry/pageLoad';
import { holdOpen } from '../launcherPool';
import { beginRequestTrace, finishRequestTrace } from '../requestTrace';

export type NativeApp = 'voice' | 'senses' | 'browser';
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
  /** v6.8.6.3: when this launcher started. */
  startedAt?: number;
  build: Record<NativeApp, { freshness: string; bundle: string; bundleId: string }>;
  lastBuild: { ok: boolean; at?: string; reason: string | null; signing: { identity: string; mode: string; note: string } | null; toolchain?: { swiftVersion: string; sdkVersion: string } | null; warnings?: string[];
    apps: Record<string, { built: boolean; skipped: boolean; error: string | null; ms: number | null; compilerOutput?: string; rebuildReason?: string }> } | null;
  /** v6.8.6 — the commit LocAI runs from. */
  source?: { commit: string; branch: string; dirty: boolean };
  apps: Record<NativeApp, NativeAppStatus>;
}

export class NativeCallError extends Error {
  constructor(public code: string, message: string, public receipt: NativeReceipt | null = null) { super(message); this.name = 'NativeCallError'; }
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Tests substitute the launcher transport. */
export function setNativeTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
/** v6.8.7 R3: open the local practice page in LocAI's separate practice Chrome (launcher route; fixture URL only). */
export async function nativeOpenPracticePage(url: string): Promise<void> {
  const r = await fetchImpl('/launcher/tai/native/practice-page', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
  if (!r.ok) throw new Error(String((await r.json().catch(() => ({})))?.error ?? `The practice Chrome did not open (HTTP ${r.status}).`));
}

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
/** v6.8.5 Gate C: LocAI Voice's barge-in and ambient counters summed since LocAI started (kept by the launcher). */
export interface RetainedVoiceStats { since: number | null; voiceRunning: boolean; bargeIn: Record<string, number>; ambient: Record<string, number>; bargeInByMode?: Record<string, Record<string, number>>; path?: 'legacy'; basis: string }
export const speechRetainedStats = () => getJson<RetainedVoiceStats>('/tai/speech/retained-stats');
/** v6.8.8.4 A1: LocAI Voice's turn event log over a time window, kept by the launcher (times and counts; no words or audio). */
export type VoiceLogEvent = { seq: number; at: number; kind: string } & Record<string, string | number | boolean | null>;
export interface VoiceLogReading { voiceRunning: boolean; events: VoiceLogEvent[]; kept?: number; dropped?: number; keptFrom?: number | null; path?: 'legacy'; basis: string }
export const speechVoiceLog = (from: number, to: number) => getJson<VoiceLogReading>(`/tai/speech/voice-log?from=${Math.floor(from)}&to=${Math.ceil(to)}`);
async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetchImpl(`/launcher${path}`, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new NativeCallError(String(out?.code ?? `http-${r.status}`), String(out?.error ?? `Native request HTTP ${r.status}`));
  return out as T;
}

/* v6.8.5 voice closure — TAI Tuning. Reading never starts LocAI Voice or opens the microphone; a change is validated by
   the launcher and by LocAI Voice, applied at a safe boundary, and never restarts capture. */
export type VoiceTuningValues = Record<string, number>;
export interface VoiceTuningParameterSpec { key: string; min: number; max: number; default: number; integer: boolean }
export interface VoiceTuningNativeState { effective: VoiceTuningValues; pending?: VoiceTuningValues; pendingReason?: string; revision: number; appliedRevision: number; appliedAgoMs?: number; fixture?: boolean }
export interface VoiceTuningState {
  path: 'broker' | 'legacy'; voiceRunning: boolean; parameters: VoiceTuningParameterSpec[]; defaults: VoiceTuningValues; note?: string;
  active?: VoiceTuningValues; activeHash?: string; source?: 'defaults' | 'saved' | 'applied'; changedAt?: number | null;
  previous?: VoiceTuningValues | null; previousSource?: 'defaults' | 'saved' | 'applied' | null;
  saved?: { source: 'defaults' | 'saved' | 'unreadable'; savedAt: number | null; hash: string | null; values: VoiceTuningValues | null; note: string | null };
  activeIsSaved?: boolean; activeIsDefault?: boolean; native?: VoiceTuningNativeState | null; nativeError?: string | null; pushed?: boolean;
}
export interface VoiceLevels {
  path: 'broker' | 'legacy'; voiceRunning: boolean; capturing: boolean; ambient?: boolean; note?: string; error?: string;
  levelMilli?: number; levelPeakMilli?: number; channelsMilli?: number[]; channelPeaksMilli?: number[]; channelDcMilli?: number[];
  noiseFloorMilli?: number; thresholdMilli?: number; ownerLevelMilli?: number; ownerSamples?: number; ownerLevelKnown?: boolean;
  /** v6.8.6 owner-Mac round 3: buffers handed to the recognizer this capture, and device format changes seen. */
  yieldedBuffers?: number; formatChanges?: number;
  holdMs?: number; holdNeededMs?: number; playback?: boolean; ownerSpeaking?: boolean; turnHeld?: boolean; energyQualifiedAgoMs?: number; lastStopLatencyMs?: number;
  device?: { sampleRate: number; channels: number; interleaved: boolean; sampleFormat: string }; analyzer?: { sampleRate: number; channels: number; interleaved: boolean; sampleFormat: string };
  tuningRevision?: number; fixture?: boolean;
}
export const voiceTuning = () => getJson<VoiceTuningState>('/tai/speech/tuning');
export const voiceTuningChange = (action: 'apply' | 'revert' | 'defaults' | 'save', values?: VoiceTuningValues) => postJson<VoiceTuningState>('/tai/speech/tuning', { action, ...(values ? { values } : {}) });
export const voiceLevels = () => getJson<VoiceLevels>('/tai/speech/levels');
/** v6.8.8.6 session 3 (Gate C1): Smart Turn in the close. Ty's switch (on by default), kept by the launcher, and whether
 *  the model is loaded (scripts/smart-turn.mjs). */
export interface SmartTurnState { enabled: boolean; available: boolean; reason: string | null; reasonWords: string | null; loadRssMb: number | null; warmMs: number | null;
  counts: { asked: number; scored: number; errors: number }; completeAt: number; waitMs: number; holdMs: number }
export const smartTurnState = () => getJson<SmartTurnState>('/tai/speech/smart-turn');
export const smartTurnSet = (enabled: boolean) => postJson<SmartTurnState>('/tai/speech/smart-turn', { enabled });

export const nativeStatus = () => getJson<NativeStatus>('/tai/native/status');
export const nativeCapabilities = (ensure = false, fresh = false) => getJson<{ apps: Record<NativeApp, { state: string; lastError: string | null; modules: NativeModuleManifest[] }> }>(`/tai/native/capabilities${ensure || fresh ? `?${[ensure ? 'ensure=1' : '', fresh ? 'fresh=1' : ''].filter(Boolean).join('&')}` : ''}`);
export const nativeReceipts = () => getJson<{ receipts: NativeReceipt[] }>('/tai/native/receipts');
export const nativeEnsure = (app: NativeApp) => postJson<NativeAppStatus>('/tai/native/ensure', { app });
export const nativeBuild = (force = false) => postJson<{ ok: boolean; building: boolean }>('/tai/native/build', { force });
/** v6.8.5 M6 — LocAI's consent ledger for native senses (a macOS permission is not consent). */
export interface NativeConsentCapability {
  id: string; label: string; kind: 'standing' | 'per-use'; how: string; armed: boolean | null; expiresAt: number | null;
  byDefault: boolean; scopes: string[] | null; pendingGrants: number; lastUse: { at: number; action: string; reason: string | null } | null;
  /** v6.8.6.3 Gate B: on until the owner turns it off (read senses only), whether it may be, since when, last used. */
  standing?: boolean; canStand?: boolean; armedAt?: number | null; lastUsedAt?: number | null;
  /** v6.8.6.4 Gate 7: Mail account kinds switched on; Reminders lists left out. */
  accounts?: string[] | null; exclude?: string[] | null;
}
export const nativeConsent = () => getJson<{ capabilities: NativeConsentCapability[]; log: Array<Record<string, unknown>> }>('/tai/native/consent');
/** Gate S R2: a consent change made here drops the dispatcher's cached native facts (set by capabilities/dispatch.ts). */
let onConsentChanged: () => void = () => undefined;
export function setConsentChangeListener(f: () => void): void { onConsentChanged = f; }
/** v6.8.6.3 Gate B: "Keep this on" for a read sense that is on for today (an explicit owner tap; nothing converts by itself). */
export const nativeConsentKeepOn = (capability: string) => postJson<{ ok: true; standing: true; warning?: string }>('/tai/native/consent/keep-on', { capability }).finally(() => onConsentChanged());
export const nativeConsentArm = (capability: string, opts: { minutes?: number; scopes?: string[]; standing?: boolean; /** v6.8.6.4 Gate 7 (mail-read) */ accounts?: string[]; /** v6.8.6.4 Gate 7 (reminders-read): lists left out */ exclude?: string[] } = {}) => postJson<{ ok: true; expiresAt: number | null; standing?: boolean; warning?: string }>('/tai/native/consent/arm', { capability, ...opts }).finally(() => onConsentChanged());
export const nativeConsentDisarm = (capability: string) => postJson<{ ok: true; wasArmed: boolean }>('/tai/native/consent/disarm', { capability }).finally(() => onConsentChanged());
/** One grant for one call, created by an explicit owner action; expires after two minutes. */
export const nativeConsentGrant = (capability: string, opts: { purpose?: string; bind?: Record<string, unknown> } = {}) => postJson<{ ok: true; consentRef: string; expiresAt: number }>('/tai/native/consent/grant', { capability, ...opts });
/** A dropped image into the launcher's 0700 exchange directory; LocAI Senses reads it once and deletes it. */
export const nativeExchangeImage = (dataUri: string) => postJson<{ path: string; bytes: number }>('/tai/native/exchange', { dataUri });
/** v6.8.5.1 — one look (Test Lab → Look): LocAI Senses captures once, the launcher hands the still to the local Qwen
 *  model's single-use slot and returns those exact bytes for the owner's transient preview. */
export const nativeLook = <T>(body: { source: 'camera' | 'screen'; deviceId?: string; target?: string; consentRef: string; /** v6.8.8.2 R1: the brain that will receive the picture (the launcher gates on it) */ for?: 'qwen' | 'pcc' | 'apple' | 'cloud'; /** v6.8.8.2 Gate F (F3.2): a warmed second capture */ warm?: boolean }, signal?: AbortSignal) => postJson<T>('/tai/native/look', { app: 'senses', ...body }, signal);
/** v6.8.7.3 D6 — the Desk Lab's fallback preview: the latest low-quality picture as raw JPEG bytes, or null when there is
 *  no fresh one (204). Only while a Desk Lab run asked for `preview: true`; never stored. */
export async function nativeDeskPreview(signal?: AbortSignal): Promise<Blob | null> {
  const r = await fetchImpl('/launcher/tai/native/desk-preview', { headers: HEADERS, cache: 'no-store', signal });
  if (r.status !== 200) return null;
  return r.blob();
}
/** v6.8.5.1 — the same launcher transport for the local Qwen model's vision routes (status, readiness check, discard). */
export const launcherGet = <T>(path: string) => getJson<T>(path);
export const launcherPost = <T>(path: string, body: unknown, signal?: AbortSignal) => postJson<T>(path, body, signal);
/** One file in LocAI's own visible `locai-spotlight-smoke/` folder for the Spotlight smoke (no owner content). */
export const nativeSmokeFile = () => postJson<{ dir: string; name: string }>('/tai/native/smoke-file', {});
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
  const trace = opts.trace !== false, askedAt = Date.now();
  // R4: what this call holds of the page's connections (the Desk Lab's frames, a model's reply, or one short call)
  const release = holdOpen(module === 'handPose' && (op === 'track' || op === 'replay') ? 'desk' : module === 'appleModel' && op === 'respond' ? 'reply' : 'call');
  try { return await invoke(); } finally { release(); }
  async function invoke(): Promise<{ result: T; receipt: NativeReceipt }> {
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
  noteNativeHop(Date.now() - askedAt, terminal.receipt, Date.now(), `${module}.${op}${typeof args.op === 'string' ? `.${args.op}` : ''}`);   // Checkpoint A: where a slow call spent its time (numbers only)
  return { result: terminal.result as T, receipt: terminal.receipt as NativeReceipt };
  }
}

// ── v6.8.7.1 D4: LocAI Browser's live view and LocAI-captured evidence frames ───────────────────────────────────────
export interface BrowserLiveFrame { frameId: string; at: number; data: string; width: number; height: number; url: string; title: string; format: 'jpeg' }
export interface BrowserEvidence { frameId: string; sha256: string; at: number; purpose: 'before' | 'after' | 'outcome'; step: number; url: string; title: string; origin: string; width: number | null; height: number | null; bytes: number; capturedBy: 'locai' }
/** The newest live frame (memory only on the launcher), or null when no page is open. */
export async function browserLiveFrame(signal?: AbortSignal): Promise<BrowserLiveFrame | null> {
  const r = await fetchImpl('/launcher/tai/native/browser/frame', { headers: HEADERS, signal });
  if (!r.ok) return null;
  return ((await r.json()) as { frame: BrowserLiveFrame | null }).frame ?? null;
}
/** Ask LocAI (never TIA) to capture, hash and keep a full-size frame of the page now. */
export async function captureBrowserEvidence(taskId: string, purpose: BrowserEvidence['purpose'], step: number): Promise<BrowserEvidence> {
  const r = await fetchImpl('/launcher/tai/native/browser/evidence', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId, purpose, step }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new NativeCallError(String(body?.code ?? `http-${r.status}`), String(body?.error ?? 'The evidence frame was not captured.'));
  return body as BrowserEvidence;
}
/** One stored evidence frame's bytes (fetched with the LocAI credential) and the hash the launcher computed now. */
export async function browserEvidenceImage(taskId: string, frameId: string): Promise<{ blob: Blob; sha256: string } | null> {
  const r = await fetchImpl(`/launcher/tai/native/browser/evidence?task=${encodeURIComponent(taskId)}&frame=${encodeURIComponent(frameId)}`, { headers: HEADERS });
  if (!r.ok) return null;
  return { blob: await r.blob(), sha256: r.headers.get('X-LocAI-Sha256') ?? '' };
}
/** The owner clicked the live thumbnail: bring LocAI Browser's window forward. v6.8.7.1.3: says whether it is on screen
 *  (false when LocAI Browser quit after a minute unused, or its window was closed) so the view can say so. */
export async function showBrowserWindow(): Promise<boolean> {
  const r = await fetchImpl('/launcher/tai/native/browser/show', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
  if (!r?.ok) return false;
  const body = await r.json().catch(() => null) as { shown?: unknown } | null;
  return body?.shown !== false;
}

// ── v6.8.7.1 D3: web search and fetch through LocAI Browser (launcher browser-web.mjs; Read tier, consent browser-read) ──
export interface WebResult { title: string; url: string; snippet: string }
export interface WebAttempt { engine: string; code: string; ms: number; count: number; method?: string }
export interface WebSearchOutcome { ok: boolean; code?: string; engine?: string; query?: string; results?: WebResult[]; attempts: WebAttempt[]; ms?: number }
export interface WebDoc { docId: string; url: string; title: string; origin: string; text: string; chars: number; fullChars: number; truncated: boolean; method: string; textSha256: string; fetchedAt: number; loadMs: number; fetchMs: number;
  /** v6.8.8.5 session 3 (Gate C1): the address that was asked for, when the page landed elsewhere (a redirect) */
  requested?: string }
async function webPost<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/native/web/${path}`, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...(signal ? { signal } : {}) });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new NativeCallError(String(b?.code ?? `http-${r.status}`), String(b?.error ?? 'LocAI Browser could not do that.'));
  return b as T;
}
/** Search the web in LocAI Browser, engine by engine (the launcher reads the results off the page). */
export const webSearch = (query: string, taskId: string, signal?: AbortSignal, engines?: readonly string[]) => webPost<WebSearchOutcome>('search', { query, taskId, ...(engines ? { engines } : {}) }, signal);
/** Fetch up to 3 pages in turn (one 20-second budget). Each entry is a document or `{ url, code }`. */
export const webFetchMany = (urls: readonly string[], taskId: string, signal?: AbortSignal) => webPost<{ docs: Array<WebDoc | { url: string; code: string }>; ms: number }>('fetch', { urls, taskId }, signal);
/** Fetch one page. */
export const webFetch = (url: string, taskId: string, signal?: AbortSignal) => webPost<{ doc: WebDoc }>('fetch', { url, taskId }, signal).then(r => r.doc);
/** A document fetched in the last 30 minutes (memory only on the launcher), or null. */
export async function webDoc(docId: string): Promise<WebDoc | null> {
  const r = await fetchImpl('/launcher/tai/native/web/doc', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ docId }) }).catch(() => null);
  if (!r?.ok) return null;
  return ((await r.json()) as { doc: WebDoc }).doc ?? null;
}

// ── v6.8.7.1 Gate 5: the Interact tier's task lifecycle ──────────────────────────────────────────────────────────────
/** A browser task ended (done, stopped, abandoned): its `browser-interact` approval ends now. */
export async function browserEndTask(taskId: string): Promise<number> {
  const r = await fetchImpl('/launcher/tai/native/browser/end-task', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId }) }).catch(() => null);
  if (!r?.ok) return 0;
  return Number(((await r.json()) as { ended?: number }).ended ?? 0);
}
