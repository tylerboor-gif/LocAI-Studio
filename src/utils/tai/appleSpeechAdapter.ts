/**
 * v6.8.3 Gate B — APPLE LOCAL SPEECH ADAPTER.
 *
 *   TAI Session Controller ⇄ this adapter ⇄ /launcher/tai/speech/* ⇄ TaiSpeechHelper (SpeechAnalyzer + AVSpeechSynthesizer)
 *
 * Media stays on this Mac: recognition and speech are macOS frameworks in a supervised helper; no audio
 * leaves the machine and nothing is stored. Replies come from an injected TaiResponder (a disclosed fixture
 * by default) — never from Laya and never from a paid service unless the owner explicitly selects one.
 * A failure here never falls back to Grok.
 */
import type { TaiAudioFormat } from './sessionProtocol';
import type { TaiAdapterConnectContext, TaiVoice, TaiVoiceAdapter } from './voiceAdapter';
import { createFixtureResponder, type TaiResponder } from './responder';

export interface HelperEvent { type: string; [k: string]: unknown }
export interface SpeechBridge {
  get(path: string): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;
  post(path: string, body?: unknown): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;
  /** Streams helper events until the stream ends or the signal aborts. */
  events(onEvent: (e: HelperEvent) => void, signal: AbortSignal): Promise<void>;
}

/** Production bridge: loopback launcher with the LocAI client header (required by the launcher guard). */
export function launcherSpeechBridge(fetchImpl: typeof fetch = (...a) => fetch(...a)): SpeechBridge {
  const headers = { 'X-LocAI-Client': 'locai-app' };
  const call = async (path: string, init: RequestInit) => {
    const r = await fetchImpl(`/launcher${path}`, { ...init, headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    return { ok: r.ok, status: r.status, body: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  };
  return {
    get: (path) => call(path, {}),
    post: (path, body) => call(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    async events(onEvent, signal) {
      const r = await fetchImpl('/launcher/tai/speech/events', { headers, signal });
      if (!r.ok || !r.body) throw new Error(`Speech event stream unavailable (HTTP ${r.status})`);
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line.trim()) { try { onEvent(JSON.parse(line)); } catch { /* malformed line ignored */ } } }
      }
    },
  };
}

const READY_TIMEOUT_MS = 8000;
const BUILD_TIMEOUT_MS = 240_000;

export function createAppleSpeechAdapter(opts: { bridge?: SpeechBridge; responder?: TaiResponder; locale?: string; maxCaptureSeconds?: number; now?: () => number; buildPollMs?: number } = {}): TaiVoiceAdapter & { readonly helperRuntime: string | null } {
  const bridge = opts.bridge ?? launcherSpeechBridge();
  const responder = opts.responder ?? createFixtureResponder();
  const now = opts.now ?? (() => Date.now());
  const buildPollMs = opts.buildPollMs ?? 1500;
  let ctx: TaiAdapterConnectContext | null = null, stream: AbortController | null = null, voiceId: string | null = null;
  let replies = 0, activeUtterance: string | null = null, runtime: string | null = null;
  const waiters = new Map<string, Array<(e: HelperEvent) => void>>();
  const waitFor = (type: string, ms: number) => new Promise<HelperEvent>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Speech helper did not answer (${type}) within ${ms / 1000} s`)), ms);
    waiters.set(type, [...(waiters.get(type) ?? []), (e) => { clearTimeout(t); resolve(e); }]);
  });
  const emit: TaiAdapterConnectContext['sink']['emit'] = (e) => { if (ctx && !ctx.signal.aborted) ctx.sink.emit(e); };
  const command = async (body: Record<string, unknown>) => {
    const r = await bridge.post('/tai/speech/command', body);
    if (!r.ok) throw new Error(String(r.body.error ?? `Speech helper refused ${String(body.cmd)} (HTTP ${r.status})`));
  };

  async function speakReply(userText: string) {
    const text = await responder.respond(userText, { turnIndex: ++replies });
    const responseId = `apple-r${replies}`;
    emit({ type: 'response.started', at: now(), responseId, source: responder.source });
    emit({ type: 'response.generated', at: now(), responseId, text, cumulative: true });
    emit({ type: 'response.completed', at: now(), responseId, audible: true });
    activeUtterance = responseId;
    await command({ cmd: 'speak', utteranceId: responseId, text, ...(voiceId ? { voiceId } : {}) });
  }

  function onHelper(e: HelperEvent) {
    for (const w of waiters.get(e.type) ?? []) w(e);
    waiters.delete(e.type);
    const at = now();
    switch (e.type) {
      case 'ready': runtime = e.fixture ? 'fixture' : 'apple-speech'; break;
      case 'permission': emit({ type: 'permission.result', at, microphone: e.microphone === 'granted' ? 'granted' : e.microphone === 'requested' ? 'requested' : 'denied' }); break;
      case 'micStarted': emit({ type: 'mic.started', at }); break;
      case 'micStopped': emit({ type: 'mic.stopped', at, reason: e.reason === 'device-lost' ? 'device-lost' : e.reason === 'timeout' ? 'timeout' : e.reason === 'error' ? 'error' : 'stop' }); break;
      case 'speechStarted': emit({ type: 'user.speech-started', at }); break;
      case 'bargeIn': emit({ type: 'user.speech-started', at }); break; // the controller decides interruption
      case 'partial': emit({ type: 'user.partial', at, turnId: String(e.turnId), text: String(e.text), source: 'apple-transcribed', cumulative: true }); break;
      case 'final':
        emit({ type: 'user.final', at, turnId: String(e.turnId), text: String(e.text), source: 'apple-transcribed' });
        void speakReply(String(e.text)).catch((err) => emit({ type: 'error', at: now(), reason: String(err?.message ?? err), retryable: true }));
        break;
      case 'ttsStarted': emit({ type: 'playback.started', at, responseId: String(e.utteranceId) }); break;
      case 'ttsProgress': emit({ type: 'playback.progress', at, responseId: String(e.utteranceId), heardText: String(e.heardText ?? ''), heardMs: Number(e.heardMs ?? 0), basis: 'synthesizer-reported-range' }); break;
      case 'ttsEnded':
        if (activeUtterance === e.utteranceId) activeUtterance = null;
        emit({ type: 'playback.ended', at, responseId: String(e.utteranceId), heardText: String(e.heardText ?? ''), heardMs: Number(e.heardMs ?? 0), completed: e.completed === true, basis: 'synthesizer-reported-range', ...(typeof e.stopLatencyMs === 'number' ? { stopLatencyMs: e.stopLatencyMs } : {}) });
        break;
      case 'deviceChanged': break; // followed by micStopped(device-lost)
      case 'error': emit({ type: 'error', at, reason: `Speech helper: ${String(e.message ?? e.code)}`, retryable: e.code !== 'transcriber-unavailable' && e.code !== 'locale-not-installed' }); break;
      case 'helperExited': emit({ type: 'error', at, reason: 'The speech helper exited', retryable: true, hint: 'Typed conversation still works.' }); break;
      default: break; // echoSuppressed, interruptAck, voices: informational
    }
  }

  async function ensureHelper() {
    if (stream) return;
    let launched = await bridge.post('/tai/speech/launch');
    /* First run after install or a source change: the launcher builds and caches the helper once (~1 min). */
    for (let waited = 0; launched.ok && launched.body.building === true; waited += 1500) {
      if (waited > BUILD_TIMEOUT_MS) throw new Error('Building the speech helper took longer than 4 minutes.');
      await new Promise((r) => setTimeout(r, buildPollMs));
      const st = await bridge.get('/tai/speech/status');
      if (st.body.building) continue;
      if (!st.body.built) throw new Error(`${String(st.body.lastError ?? 'Speech helper build failed')}${Array.isArray(st.body.buildLog) && st.body.buildLog.length ? ` — ${String(st.body.buildLog.slice(-3).join(' | '))}` : ''}`);
      launched = await bridge.post('/tai/speech/launch');
    }
    if (!launched.ok) throw new Error(String(launched.body.error ?? `Speech helper could not start (HTTP ${launched.status})`));
    stream = new AbortController();
    const s = stream;
    void bridge.events(onHelper, s.signal).catch((err) => { if (!s.signal.aborted) emit({ type: 'error', at: now(), reason: `Speech events lost: ${String(err?.message ?? err)}`, retryable: true }); });
    const ready = waitFor('ready', READY_TIMEOUT_MS);
    await command({ cmd: 'hello' });
    const r = await ready;
    if (r.transcriberAvailable !== true) throw new Error('SpeechTranscriber is not available on this Mac');
  }

  return {
    mode: 'apple-local',
    label: 'Local Apple voice (on this Mac)',
    capabilities: { capture: true, playback: true, responder: responder.source, remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: true, bargeIn: 'natural' },
    disclosure: {
      egress: 'none', billing: 'No provider request. $0.',
      privacy: 'macOS recognizes and speaks on this Mac; audio never leaves it and is not stored. Headphones make talking over TAI reliable; without them TAI rejects obvious echo and Stop always works.',
      ratePerMinuteUsd: null, rateSource: null, rateAsOf: null,
    },
    get helperRuntime() { return runtime; },
    async availability() {
      /* v6.8.3.1 A-03 — readiness from the real launcher + helper; a network failure is never "unsupported". */
      const r = await bridge.get('/tai/speech/status').catch(() => null);
      if (!r || r.status === 502 || r.status === 503 || r.status === 504 || r.status === 0)
        return { available: false, state: 'launcher-offline' as const, reason: 'The LocAI launcher is not reachable. Restart LocAI (npm run dev); nothing else was changed.' };
      if (!r.ok) return { available: false, state: 'unavailable' as const, reason: String(r.body.error ?? `Speech status HTTP ${r.status}`) };
      const b = r.body;
      if (b.state === 'running' || b.built) return { available: true, state: 'ready' as const };
      if (b.building) return { available: true, state: 'building' as const, reason: 'Building the speech helper once (about a minute).' };
      if (String(b.buildHint ?? '').includes('only on macOS')) return { available: false, state: 'unavailable' as const, reason: String(b.buildHint) };
      if (b.freshness === 'missing' || b.freshness === 'stale' || b.freshness === 'unstamped') return { available: true, state: 'build-required' as const, reason: String(b.buildHint ?? 'Starting builds the helper once.') };
      return { available: false, state: 'helper-unavailable' as const, reason: String(b.lastError ?? b.buildHint ?? 'Speech helper unavailable') };
    },
    async voices() {
      await ensureHelper();
      const got = waitFor('voices', READY_TIMEOUT_MS);
      await command({ cmd: 'voices' });
      return ((await got).voices as TaiVoice[]) ?? [];
    },
    async connect(c) {
      ctx = c; voiceId = c.voiceId;
      await ensureHelper();
      const fmt: TaiAudioFormat = { channels: 1, sampleRateHz: 16000, encoding: 'system' };
      emit({ type: 'session.connected', at: now(), inputFormat: fmt, outputFormat: { channels: 1, sampleRateHz: 0, encoding: 'system' } });
    },
    async startCapture() { await command({ cmd: 'start', locale: opts.locale ?? 'en-US', maxSeconds: opts.maxCaptureSeconds ?? 300 }); },
    async stopCapture() { await command({ cmd: 'stop' }); },
    async sendText(_turnId, text) { await speakReply(text); },
    async interrupt(responseId) {
      const id = responseId ?? activeUtterance;
      await command({ cmd: 'interrupt', cause: 'stop-control' }).catch(() => undefined);
      if (id) emit({ type: 'response.cancelled', at: now(), responseId: id, remote: false });
    },
    async stop() {
      await command({ cmd: 'stop' }).catch(() => undefined);
      await bridge.post('/tai/speech/stop').catch(() => undefined);
      stream?.abort(); stream = null;
    },
    dispose() { stream?.abort(); stream = null; ctx = null; waiters.clear(); },
  };
}
