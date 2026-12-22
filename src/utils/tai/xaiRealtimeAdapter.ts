import {personaFor} from './persona';
import {BRAIN_MANIFESTS} from './brains/manifests';
/**
 * v6.8.3 Gate B — xAI GROK VOICE ADAPTER (experimental transport; paid; owner consent required).
 *
 *   Controller ⇄ this adapter ⇄ wss://api.x.ai/v1/realtime (subprotocol xai-client-secret.<ephemeral>)
 *                     ↑ secret minted by /launcher/tai/xai/client-secret only inside connect()
 *
 * The controller refuses to call connect() without consent matching the disclosed $/min base rate, a finite
 * duration cap and zero tools. This adapter never opens a socket speculatively, never reconnects on its own
 * (a reconnect is a new billed session the owner starts), never sends output_audio_buffer.clear, and never
 * claims server-side truncation: it clears local playback and cancels the in-flight response.
 */
import { servicePrice } from '../servicePricing';
import type { TaiAdapterConnectContext, TaiVoice, TaiVoiceAdapter } from './voiceAdapter';
import {
  XAI_REALTIME_URL, XAI_SAMPLE_RATE, XAI_SERVER_EVENTS, XAI_VOICE_MODEL,
  base64ToPcm16, pcm16DurationMs, pcm16ToBase64, proportionalHeard, sessionUpdate,
} from './xaiRealtimeProtocol';

export interface ClientSecret { value: string; expiresAt: number }
export interface MinimalSocket {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}
export type SocketFactory = (url: string, protocols: string[]) => MinimalSocket;

/** Audio I/O owned by this adapter for the session (browser implementation: browserAudio.ts). */
export interface RealtimeAudioIO {
  startCapture(onChunk: (pcm16: Int16Array) => void, options?: { signal?: AbortSignal; onPermission?: () => void }): Promise<'granted' | 'denied' | 'unavailable'>;
  stopCapture(): void;
  /** Queue provider audio for a response. Callbacks report REAL playback, not receipt. */
  enqueue(responseId: string, pcm16: Int16Array): void;
  /** No more audio will arrive for this response; ended() fires once the queue drains. */
  markComplete(responseId: string): void;
  /** Stop audible output now; returns milliseconds actually played for that response. */
  clear(responseId: string | null): number;
  onPlayback(cb: (e: { type: 'started' | 'progress' | 'ended'; responseId: string; playedMs: number; completed?: boolean }) => void): void;
  dispose(): void;
}

export interface XaiCompatCounters { handled: number; ignoredKnown: number; notEmitted: string[]; unexpected: string[] }

/** v6.8.3.1 A-02 — a classified secret-mint failure. `launcher`: LocAI's launcher did not answer (proxy error, no
 *  broker class); `broker`: LocAI refused (purpose, missing key, rate limit); `transport`: LocAI could not reach xAI;
 *  `upstream`: xAI answered with an error; `malformed`: xAI answered with an unrecognized shape. Never the key. */
export type TaiBrokerFailure = 'launcher' | 'broker' | 'transport' | 'upstream' | 'malformed';
export class TaiBrokerError extends Error {
  constructor(readonly kind: TaiBrokerFailure, message: string, readonly httpStatus?: number) { super(message); this.name = 'TaiBrokerError'; }
  /** Authorization/entitlement refusals and missing keys need owner action; transient classes may be retried by the owner. */
  get retryable(): boolean { return !(this.kind === 'upstream' && (this.httpStatus === 401 || this.httpStatus === 403)) && !(this.kind === 'broker' && this.httpStatus === 412); }
}
const BROKER_KINDS: TaiBrokerFailure[] = ['broker', 'transport', 'upstream', 'malformed'];

export function launcherSecretMinter(getApiKey?: () => string | undefined, fetchImpl: typeof fetch = (...a) => fetch(...a)) {
  return async (): Promise<ClientSecret> => {
    let r: Response;
    try {
      r = await fetchImpl('/launcher/tai/xai/client-secret', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' },
        body: JSON.stringify({ purpose: 'tai-live-session', expiresSeconds: 300, ...(getApiKey?.() ? { apiKey: getApiKey() } : {}) }),
      });
    } catch { throw new TaiBrokerError('launcher', 'The LocAI launcher is not reachable. Restart LocAI (npm run dev); nothing was sent to xAI.'); }
    const b = await r.json().catch(() => null) as { kind?: string; value?: string; expiresAt?: number; error?: string } | null;
    if (r.ok && b && typeof b.value === 'string') return { value: b.value, expiresAt: Number(b.expiresAt) };
    const kind = BROKER_KINDS.find((k) => k === b?.kind);
    /* A proxy error page (no broker class) is the launcher being down — never evidence that xAI failed. */
    if (!kind) throw new TaiBrokerError('launcher', `The LocAI launcher did not answer (HTTP ${r.status}). Restart LocAI; nothing was sent to xAI.`, r.status);
    throw new TaiBrokerError(kind, b?.error ?? `Client secret unavailable (HTTP ${r.status})`, r.status);
  };
}

/** Read-only broker preflight: launcher reachability and credential source. Never contacts xAI. */
export function launcherBrokerStatus(hasBrowserKey: () => boolean, fetchImpl: typeof fetch = (...a) => fetch(...a)) {
  return async (): Promise<{ state: 'ready' | 'launcher-offline' | 'credential-missing'; reason?: string }> => {
    let r: Response;
    try { r = await fetchImpl(`/launcher/tai/xai/broker-status?browserKey=${hasBrowserKey() ? 1 : 0}`, { headers: { 'X-LocAI-Client': 'locai-app' } }); }
    catch { return { state: 'launcher-offline', reason: 'The LocAI launcher is not reachable. Restart LocAI (npm run dev).' }; }
    const b = await r.json().catch(() => null) as { kind?: string; keySource?: string } | null;
    if (!r.ok || b?.kind !== 'broker') return { state: 'launcher-offline', reason: `The LocAI launcher did not answer (HTTP ${r.status}).` };
    if (b.keySource === 'none') return { state: 'credential-missing', reason: 'Connect xAI in LocAI or set XAI_API_KEY in .env. Nothing was sent.' };
    return { state: 'ready' };
  };
}

/** xAI Realtime cookbook/voice reference, read 2026-10-13. Entitlement is confirmed only by an authorized connection. */
/* v6.8.8.11 s2 (Gate B): the list itself is shared with the launcher's voice previews (one roster). */
export { XAI_REALTIME_VOICES } from '../../../scripts/tai-voice-preview-rules.mjs';
import { XAI_REALTIME_VOICES } from '../../../scripts/tai-voice-preview-rules.mjs';
export const XAI_REALTIME_VOICE_SOURCE = 'https://docs.x.ai/cookbook/examples/voice-agent-phone';

const RATE = servicePrice('xai.voice.speech_to_speech');

export function createXaiRealtimeAdapter(opts: {
  mintSecret: () => Promise<ClientSecret>;
  /** v6.8.3.1 — read-only readiness preflight (launcher + credential source). Absent → rate-only readiness. */
  brokerStatus?: () => Promise<{ state: 'ready' | 'launcher-offline' | 'credential-missing'; reason?: string }>;
  socket: SocketFactory;
  audio: RealtimeAudioIO;
  model?: string;
  voice?: string;
  transcribeInput?: boolean;
  now?: () => number;
  connectTimeoutMs?: number;
  /** v6.8.8.10 s3 (Gate B3): her tools for this session (brains/realtimeTools.ts; none with his switch off) and how a call runs.
   *  Only names the session's consent carries are declared. */
  toolList?: () => ReadonlyArray<import('../../../scripts/tai-native/realtime-tools.d.mts').RealtimeToolDeclaration>;
  runTool?: (call: { id: string; name: string; args: unknown }, o: { offered: readonly string[]; text: string; sessionId?: string; turnId?: string; signal?: AbortSignal }) => Promise<{ ok: boolean; output: string; outcome: string; route: Record<string, unknown> }>;
}): TaiVoiceAdapter & { readonly compat: XaiCompatCounters; readonly conversationId: string | null } {
  const now = opts.now ?? (() => Date.now());
  const model = opts.model ?? XAI_VOICE_MODEL;
  let ctx: TaiAdapterConnectContext | null = null, ws: MinimalSocket | null = null, closingByOwner = false;
  let voice = opts.voice ?? 'eve', conversationId: string | null = null;
  const compat: XaiCompatCounters = { handled: 0, ignoredKnown: 0, notEmitted: [], unexpected: [] };
  /** Per response: transcript so far, audio received, done/cancelled flags. */
  const responses = new Map<string, { transcript: string; receivedMs: number; done: boolean; cancelled: boolean; playing: boolean }>();
  let active: string | null = null;
  /* v6.8.8.10 s1 (0.5). Cause (12-19/12-20 exports): the first transcription `.completed` snapshot was locked as user.final, so his turns (and the Sleep Teacher examples) were chopped to 3-5 words. xAI sends several growing/corrected snapshots per item_id. Now each item is buffered (latest wins) and ONE user.final goes out when the turn closes: response.created, a newer user item, or session close. A completed snapshot that arrives after the turn closed (xAI may answer before its transcription ends) revises that same turn (the reducer's `revision`: one turn, updated text), never a second turn; a late partial changes nothing. */
  const pendingUser = new Map<string, { text: string; completed: boolean }>();
  // B3: the functions declared this session, calls running (by call_id), what he last said, each reply's tool records
  let offered: ReadonlyArray<{ name: string }> = [], lastUserText = '', lastUserTurn: string | null = null;
  const pendingTools = new Map<string, AbortController>(), toolRecords = new Map<string, Array<Record<string, unknown>>>();
  const finalizedUser = new Map<string, string>();   // item_id -> the text last sent as his final
  const flushUser = (at: number, except?: string) => {
    for (const [id, p] of [...pendingUser]) {
      if (id === except) continue;
      pendingUser.delete(id);
      if (p.text.trim()) { finalizedUser.set(id, p.text); lastUserText = p.text; lastUserTurn = id; emit({ type: 'user.final', at, turnId: id, text: p.text, source: 'xai-transcribed' }); }
    }
  };

  const emit: TaiAdapterConnectContext['sink']['emit'] = (e) => { if (ctx && !ctx.signal.aborted) ctx.sink.emit(e); };
  const send = (event: Record<string, unknown>) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(event)); };

  opts.audio.onPlayback((p) => {
    const r = responses.get(p.responseId);
    if (!r || r.cancelled) return;
    const heardText = proportionalHeard(r.transcript, p.playedMs, r.receivedMs);
    if (p.type === 'started') { r.playing = true; emit({ type: 'playback.started', at: now(), responseId: p.responseId }); }
    else if (p.type === 'progress') emit({ type: 'playback.progress', at: now(), responseId: p.responseId, heardText, heardMs: p.playedMs, basis: 'proportional-estimate' });
    else { r.playing = false; if (active === p.responseId) active = null; emit({ type: 'playback.ended', at: now(), responseId: p.responseId, heardText: p.completed ? r.transcript : heardText, heardMs: p.playedMs, completed: !!p.completed, basis: p.completed ? 'played-to-completion' : 'proportional-estimate' }); }
  });

  function onServerEvent(ev: Record<string, unknown>) {
    const type = String(ev.type ?? '');
    const handling = XAI_SERVER_EVENTS[type];
    if (!handling) { compat.unexpected.push(type); return; }
    if (handling === 'ignored-known') { compat.ignoredKnown++; return; }
    if (handling === 'not-emitted-by-xai') { compat.notEmitted.push(type); return; }
    compat.handled++;
    const at = now();
    switch (type) {
      case 'session.created': case 'session.updated': {
        const s = ev.session as { model?: string } | undefined;
        if (type === 'session.updated') emit({ type: 'session.connected', at, inputFormat: { channels: 1, sampleRateHz: XAI_SAMPLE_RATE, encoding: 'pcm16' }, outputFormat: { channels: 1, sampleRateHz: XAI_SAMPLE_RATE, encoding: 'pcm16' }, model: { requested: model, resolved: s?.model ?? null } });
        break;
      }
      case 'conversation.created': conversationId = String((ev.conversation as { id?: string })?.id ?? '') || null; break;
      case 'input_audio_buffer.speech_started': emit({ type: 'user.speech-started', at }); break; // controller decides barge-in
      case 'conversation.item.input_audio_transcription.updated': {
        const id = String(ev.item_id), text = String(ev.transcript ?? '');
        if (finalizedUser.has(id)) break;
        flushUser(at, id);
        const p = pendingUser.get(id) ?? { text: '', completed: false };
        if (!p.completed) p.text = text;                              // a completed snapshot is not overwritten by a stale partial
        pendingUser.set(id, p);
        emit({ type: 'user.partial', at, turnId: id, text, source: 'xai-transcribed', cumulative: true }); break;
      }
      case 'conversation.item.input_audio_transcription.completed': {
        const id = String(ev.item_id), text = String(ev.transcript ?? '');
        if (finalizedUser.has(id)) {
          if (text.trim() && text !== finalizedUser.get(id)) { finalizedUser.set(id, text); emit({ type: 'user.final', at, turnId: id, text, source: 'xai-transcribed', revision: true }); }
          break;
        }
        flushUser(at, id);
        pendingUser.set(id, { text, completed: true });               // latest completed snapshot wins; emitted when the turn closes
        break;
      }
      case 'response.created': {
        flushUser(at);                                                // his full sentence precedes her turn
        const id = String((ev.response as { id?: string })?.id ?? '');
        if (!id) break;
        responses.set(id, { transcript: '', receivedMs: 0, done: false, cancelled: false, playing: false });
        active = id;
        emit({ type: 'response.started', at, responseId: id, source: 'xai-realtime' });
        break;
      }
      case 'response.output_audio.delta': case 'response.audio.delta': {
        const id = String(ev.response_id ?? ''), r = responses.get(id);
        if (!r || r.cancelled || typeof ev.delta !== 'string') break; // stale or cancelled: never played
        const pcm = base64ToPcm16(ev.delta);
        r.receivedMs += pcm16DurationMs(pcm.length);
        opts.audio.enqueue(id, pcm);
        break;
      }
      case 'response.output_audio_transcript.delta': case 'response.audio_transcript.delta': {
        const id = String(ev.response_id ?? ''), r = responses.get(id);
        if (!r || r.cancelled) break;
        r.transcript += String(ev.delta ?? '');
        emit({ type: 'response.generated', at, responseId: id, text: r.transcript, cumulative: true });
        break;
      }
      case 'response.output_audio_transcript.done': case 'response.audio_transcript.done': {
        const id = String(ev.response_id ?? ''), r = responses.get(id);
        if (!r || r.cancelled || typeof ev.transcript !== 'string') break;
        r.transcript = ev.transcript;
        emit({ type: 'response.generated', at, responseId: id, text: r.transcript, cumulative: true });
        break;
      }
      case 'response.function_call_arguments.done': {
        // B3: one call, whole: run through LocAI, its result sent back, then a response asked for; never a name not declared
        const callId = String(ev.call_id ?? '').slice(0, 128), name = String(ev.name ?? '').slice(0, 64), rid = String(ev.response_id ?? '') || active;
        if (!callId || pendingTools.has(callId)) break;
        let args: unknown = {};
        try { args = JSON.parse(String(ev.arguments ?? '{}')); } catch { args = {}; }
        const c = ctx; if (!c) break;
        const ac = new AbortController(), onAbort = () => ac.abort(); c.signal.addEventListener('abort', onAbort, { once: true }); pendingTools.set(callId, ac);
        const run = opts.runTool && offered.length ? opts.runTool({ id: callId, name, args }, { offered: offered.map(t => t.name), text: lastUserText, sessionId: c.sessionId, ...(lastUserTurn ? { turnId: lastUserTurn } : {}), signal: ac.signal })
          : Promise.resolve({ ok: false, output: 'LocAI did not run that: no tools are offered in this conversation.', outcome: 'not-offered', route: { realtimeTools: [{ name, ok: false, outcome: 'not-offered', ms: 0 }] } });
        void run.catch(() => ({ ok: false, output: 'LocAI could not run that just now.', outcome: 'error', route: { realtimeTools: [{ name, ok: false, outcome: 'error', ms: 0 }] } })).then(r => {
          c.signal.removeEventListener('abort', onAbort);
          if (closingByOwner || ac.signal.aborted || pendingTools.get(callId) !== ac) return;
          pendingTools.delete(callId);
          send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: callId, output: r.output } });
          send({ type: 'response.create' });
          if (rid) { const list = [...(toolRecords.get(rid) ?? []), ...((r.route as { realtimeTools?: Array<Record<string, unknown>> }).realtimeTools ?? [])].slice(-12); toolRecords.set(rid, list);
            emit({ type: 'response.route', at: now(), responseId: rid, route: { ...r.route, realtimeTools: list } as never }); }
        });
        break;
      }
      case 'response.done': {
        const resp = ev.response as { id?: string; status?: string; usage?: Record<string, unknown> } | undefined;
        const id = String(resp?.id ?? ''), r = responses.get(id);
        /* B3: xAI's own count of billable audio seconds, when it sends one, is kept with the session's usage observations
           (beside LocAI's elapsed-time meter, never in its place). */
        const billable = Number(resp?.usage?.billable_audio_seconds);
        if (resp?.usage?.billable_audio_seconds !== undefined && Number.isFinite(billable) && billable >= 0) emit({ type: 'provider.usage', at, responseId: id || null, raw: { billable_audio_seconds: billable }, estimatedUsd: null, provenance: 'xAI response.done usage.billable_audio_seconds, as reported; the session meter is the elapsed time at the published rate.' });
        if (!r) break;
        r.done = true;
        if (resp?.status === 'cancelled') emit({ type: 'response.cancelled', at, responseId: id, remote: true });
        else if (!r.cancelled) { emit({ type: 'response.completed', at, responseId: id, audible: r.receivedMs > 0 }); opts.audio.markComplete(id); }
        break;
      }
      case 'error': {
        const err = ev.error as { message?: string; code?: string; type?: string } | undefined;
        const fatal = /auth|invalid_api_key|permission|expired/i.test(`${err?.code} ${err?.type}`);
        emit({ type: 'error', at, reason: `xAI: ${err?.message ?? err?.code ?? 'error'}`, retryable: !fatal });
        break;
      }
    }
  }

  return {
    mode: 'xai-realtime',
    label: 'Grok voice (xAI · paid · audio leaves this Mac)',
    capabilities: { capture: true, playback: true, responder: 'xai-realtime', remoteCancel: true, serverTruncate: 'unverified', voiceSelection: true, onDevice: false, bargeIn: 'natural' },
    disclosure: {
      egress: 'xai-realtime',
      billing: `${RATE?.usd != null ? `$${RATE.usd.toFixed(2)} per session minute` : 'Rate Unknown'} while connected (silence included) plus any enabled tools — her tools only with Tools in cloud voice sessions on in Controls (LocAI runs them; no xAI server tools). Typed messages sent to Grok may carry a separately billed text-input charge (Unknown here). Your duration cap is enforced by LocAI stopping the session, not by xAI.`,
      privacy: 'Your microphone audio and typed text are sent to xAI while the session is connected. xAI retention follows its own policy. LocAI stores no raw audio.',
      ratePerMinuteUsd: RATE?.usd ?? null, rateSource: RATE ? `${RATE.source}` : null, rateAsOf: RATE?.effectiveDate ?? null,
      takes: { tools: true, pictures: false },   // s4 (0.2): client functions, no pictures
    },
    get compat() { return compat; },
    get conversationId() { return conversationId; },
    async availability() {
      if (RATE?.usd == null) return { available: false, state: 'unavailable' as const, reason: 'Grok voice price Unknown; paid sessions are refused.' };
      if (!opts.brokerStatus) return { available: true, state: 'ready' as const };
      const b = await opts.brokerStatus();
      return b.state === 'ready' ? { available: true, state: 'ready' as const } : { available: false, state: b.state, reason: b.reason };
    },
    async voices(): Promise<TaiVoice[]> { return XAI_REALTIME_VOICES.map(id=>({id,label:`${id[0].toUpperCase()+id.slice(1)} (xAI Realtime)`,locale:'multi'})); },
    async connect(c) {
      const requestedVoice=c.voiceId??voice;
      if(!XAI_REALTIME_VOICES.includes(requestedVoice.toLowerCase() as typeof XAI_REALTIME_VOICES[number]))throw new Error('Unqualified xAI Realtime voice; select a published standard voice before starting.');
      ctx = c; voice = requestedVoice.toLowerCase(); closingByOwner = false;
      const secret = await opts.mintSecret();                     // the billable path starts only here
      if (c.signal.aborted) return;
      const socket = opts.socket(`${XAI_REALTIME_URL}?model=${encodeURIComponent(model)}`, [`xai-client-secret.${secret.value}`]);
      ws = socket;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Grok voice did not acknowledge the session in time')), opts.connectTimeoutMs ?? 10_000);
        let acknowledged = false;
        // B3: no more than the session's consent names
        offered = (opts.toolList?.() ?? []).filter(t => (c.consent?.tools ?? []).includes(t.name));
        socket.onopen = () => send(sessionUpdate({ voice, instructions: personaFor(BRAIN_MANIFESTS['grok-realtime'], c.behavior?.text).text, transcribeInput: opts.transcribeInput ?? true, tools: offered as never }));
        socket.onmessage = (m) => {
          let ev: Record<string, unknown>;
          try { ev = JSON.parse(String(m.data)); } catch { compat.unexpected.push('non-json-frame'); return; }
          onServerEvent(ev);
          if (!acknowledged && ev.type === 'session.updated') { acknowledged = true; clearTimeout(timer); resolve(); }
          if (!acknowledged && ev.type === 'error') { clearTimeout(timer); reject(new Error(`xAI refused the session: ${(ev.error as { message?: string })?.message ?? 'error'}`)); }
        };
        socket.onerror = () => { if (!acknowledged) { clearTimeout(timer); reject(new Error('Grok voice connection failed')); } };
        socket.onclose = (e) => {
          clearTimeout(timer);
          if (!acknowledged) { reject(new Error(`Grok voice closed before the session started (${e.code})`)); return; }
          flushUser(now());
          if (!closingByOwner) {
            opts.audio.stopCapture(); opts.audio.clear(null);
            emit({ type: 'mic.stopped', at: now(), reason: 'error' });
            emit({ type: 'error', at: now(), reason: `Grok voice disconnected (${e.code}${e.reason ? `: ${e.reason}` : ''})`, retryable: true, hint: 'Reconnecting starts a new billed session; press Start again. Provider history is not resumed.' });
          }
        };
      });
    },
    async startCapture() {
      const permission = await opts.audio.startCapture((pcm) => send({ type: 'input_audio_buffer.append', audio: pcm16ToBase64(pcm) }));
      emit({ type: 'permission.result', at: now(), microphone: permission });
      if (permission === 'granted') emit({ type: 'mic.started', at: now() });
    },
    async stopCapture() { opts.audio.stopCapture(); emit({ type: 'mic.stopped', at: now(), reason: 'stop' }); },
    async sendText(turnId, text) { lastUserText = text; lastUserTurn = turnId ?? null;   // s3 (B3): a typed turn is what a tool call answers
      send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
      send({ type: 'response.create' });
    },
    async interrupt(responseId) {
      const id = responseId ?? active;
      if (!id) return;
      const r = responses.get(id);
      if (!r || r.cancelled) return;                                // idempotent
      r.cancelled = true;
      const playedMs = opts.audio.clear(id);                        // audible output stops first
      emit({ type: 'playback.ended', at: now(), responseId: id, heardText: proportionalHeard(r.transcript, playedMs, r.receivedMs), heardMs: playedMs, completed: false, basis: 'proportional-estimate' });
      if (!r.done) send({ type: 'response.cancel' });               // remote cancel; xAI confirms via response.done(cancelled)
      if (active === id) active = null;
    },
    async stop() {
      flushUser(now());
      closingByOwner = true; for (const a of pendingTools.values()) a.abort(); pendingTools.clear();   // s3 (B3): a call still running is never answered after Stop
      opts.audio.stopCapture(); opts.audio.clear(null);
      if (ws && ws.readyState <= 1) ws.close(1000, 'owner stopped the session');
      ws = null;
    },
    dispose() { flushUser(now()); pendingUser.clear(); finalizedUser.clear(); closingByOwner = true; try { ws?.close(1000, 'disposed'); } catch { /* closed */ } ws = null; opts.audio.dispose(); ctx = null; responses.clear(); },
  };
}
