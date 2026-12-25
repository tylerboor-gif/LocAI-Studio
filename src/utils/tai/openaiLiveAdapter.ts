/**
 * v6.8.8.13 session 5 (Gate B2): GPT LIVE (`gpt-live-1.2`), a paid cloud voice beside Gemini Live and Grok Realtime.
 *
 *   Controller ⇄ this adapter ⇄ one WebRTC connection to OpenAI (openaiLivePeer.ts)
 *                     ↑ made by /launcher/tai/openai/live-session, only inside connect(); the key never comes here
 *
 * The controller refuses connect() without consent to the disclosed rate, a finite limit and named tools; Zero-egress and his
 * Cloud voice sessions switch are asked before that (host.ts). Nothing connects on its own and nothing reconnects.
 *
 * How GPT Live differs from the other two, and what is done about it:
 *  · it has no turns: openaiLiveTurns.ts makes them;
 *  · it listens while it talks and stops by itself when he speaks: LocAI reports who spoke, and never cancels for him;
 *  · it has no cancel: Stop mutes her here at once, tells her to stop, and she is heard again when he next speaks or types;
 *  · it calls no functions: a second model does (openai-live-wire.mjs OPENAI_LIVE_HELPER_MODEL), and its calls run through
 *    LocAI exactly as the other voices' do (brains/realtimeTools.ts). Its tokens are priced on their own.
 * No video is ever shared: a look is one photo, in a tool's result.
 */
import { servicePrice } from '../servicePricing';
import { exactContractFor } from '../../data/exactModelContracts';
import type { TaiAdapterConnectContext, TaiVoice, TaiVoiceAdapter } from './voiceAdapter';
import type { TaiSessionEvent } from './sessionProtocol';
import { TaiBrokerError, type TaiBrokerFailure } from './xaiRealtimeAdapter';
import { personaFor } from './persona';
import { BRAIN_MANIFESTS } from './brains/manifests';
import { createLiveTurns, type LiveTimers } from './openaiLiveTurns';
import type { LivePeer } from './openaiLivePeer';
import type { RealtimeToolDeclaration } from '../../../scripts/tai-native/realtime-tools.d.mts';
import { openaiLivePieces, OPENAI_LIVE_HELPER_MODEL, OPENAI_LIVE_MODEL, OPENAI_LIVE_VOICES, OPENAI_LIVE_VOICE_DEFAULT, openaiLiveSeconds, openaiLiveTimeUsd, type OpenaiLiveEagerness, type OpenaiLiveUsage } from '../../../scripts/openai-live-wire.mjs';

/** What the launcher is asked for (scripts/locai-openai-live-broker.mjs), without the key. */
export interface LiveSessionAsk { sdp: string; persona: string; voice: string; eagerness: OpenaiLiveEagerness; tools: ReadonlyArray<RealtimeToolDeclaration>; capMs: number }
export type OpenLiveSession = (ask: LiveSessionAsk, signal: AbortSignal) => Promise<{ sessionId: string; sdp: string }>;
const KINDS: readonly TaiBrokerFailure[] = ['broker', 'transport', 'upstream', 'malformed'];
/** The page's side of the launcher's route. `getKey`: his OpenAI key, or LocAI Vault's mark for it. */
export const launcherLiveSession = (getKey: () => string | undefined, fetchImpl: typeof fetch = (...a) => fetch(...a)): OpenLiveSession => async (ask, signal) => {
  let r: Response;
  try {
    r = await fetchImpl('/launcher/tai/openai/live-session', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-LocAI-Client': 'locai-app' }, signal,
      body: JSON.stringify({ purpose: 'tai-live-session', audioEgressConsent: true, ...ask, ...(getKey() ? { apiKey: getKey() } : {}) }) });
  } catch (e) { if (signal.aborted) throw e; throw new TaiBrokerError('launcher', 'The LocAI launcher did not answer. Restart LocAI (npm run dev). If it had already asked OpenAI for a session, that session is billed for 15 seconds.'); }
  const b = await r.json().catch(() => null) as { kind?: string; sessionId?: string; sdp?: string; error?: string; maybeMade?: boolean } | null;
  if (r.ok && typeof b?.sessionId === 'string' && typeof b.sdp === 'string') return { sessionId: b.sessionId, sdp: b.sdp };
  const kind = KINDS.find(k => k === b?.kind);
  if (!kind) throw new TaiBrokerError('launcher', `The LocAI launcher did not answer (HTTP ${r.status}). Restart LocAI.`, r.status);
  throw Object.assign(new TaiBrokerError(kind, b?.error ?? `GPT Live is not available (HTTP ${r.status}).`, r.status), b?.maybeMade === true ? { maybeMade: true } : {});
};
export type LiveReadiness = { state: 'ready' | 'launcher-offline' | 'credential-missing'; reason?: string };
/** Is the launcher there, and is there a key? Asks nothing of OpenAI. */
export const launcherLiveStatus = (hasKey: () => boolean, fetchImpl: typeof fetch = (...a) => fetch(...a)) => async (): Promise<LiveReadiness> => {
  let r: Response;
  try { r = await fetchImpl(`/launcher/tai/openai/live-status?browserKey=${hasKey() ? 1 : 0}`, { headers: { 'X-LocAI-Client': 'locai-app' } }); }
  catch { return { state: 'launcher-offline', reason: 'The LocAI launcher is not reachable. Restart LocAI (npm run dev).' }; }
  const b = await r.json().catch(() => null) as { kind?: string; keySource?: string } | null;
  if (!r.ok || b?.kind !== 'broker') return { state: 'launcher-offline', reason: `The LocAI launcher did not answer (HTTP ${r.status}).` };
  return b.keySource === 'none' ? { state: 'credential-missing', reason: 'Connect OpenAI in LocAI. Nothing was sent.' } : { state: 'ready' };
};

/** The three published rates (USD a minute, billed by the second). Null when one is not known: no session is offered then. */
export function openaiLiveRates(): { audio: number; video: number; standby: number } | null {
  const [audio, video, standby] = ['openai.live.audio', 'openai.live.video', 'openai.live.standby'].map(id => servicePrice(id)?.usd ?? null);
  return audio != null && video != null && standby != null ? { audio, video, standby } : null;
}
/** What the second model's tokens cost at LocAI's verified rates; null when its price is not known. Pure. */
export function helperUsd(model: string, u: { input_tokens?: unknown; output_tokens?: unknown; input_tokens_details?: { cached_tokens?: unknown } | null }): number | null {
  const p = exactContractFor('openai', model)?.pricing, n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null);
  const input = n(u.input_tokens), output = n(u.output_tokens);
  if (!p || p.input == null || p.output == null || input == null || output == null) return null;
  const cached = Math.min(input, n(u.input_tokens_details?.cached_tokens) ?? 0), long = p.longContext && input > p.longContext.aboveInputTokens ? p.longContext : p;
  return ((input - cached) * (long.input ?? p.input) + cached * (long.cachedInput ?? p.cachedInput ?? p.input) + output * (long.output ?? p.output)) / 1e6;
}

export interface LiveToolRun { ok: boolean; output: string; outcome: string; route: Record<string, unknown> }
export type LiveLook = (o: { what: string; signal: AbortSignal; sessionId?: string }) => Promise<{ ok: true; picture: { mimeType: string; data: string; bytes: number }; discard: () => Promise<unknown> } | { ok: false; said: string; code: string }>;
export interface OpenaiLiveOptions {
  open: OpenLiveSession;
  status?: () => Promise<LiveReadiness>;
  /** Made only inside connect(). */
  peer: () => LivePeer;
  eagerness?: OpenaiLiveEagerness;
  config?: import('./sessionProtocol').TaiConfigReceiptV1;
  toolList?: () => ReadonlyArray<RealtimeToolDeclaration>;
  runTool?: (call: { id: string; name: string; args: unknown }, o: { offered: readonly string[]; text: string; sessionId?: string; turnId?: string; signal?: AbortSignal; look?: (what: string) => Promise<{ ok: boolean; output: string; outcome: string }> }) => Promise<LiveToolRun>;
  look?: LiveLook;
  /** Nothing may leave this Mac now (Zero-egress): the connection is cut with no goodbye. */
  cloudBlocked?: () => boolean;
  /** The photo made small enough for one message, as base64; null when it cannot be. */
  fit?: (dataUri: string, maxBytes: number) => Promise<{ base64: string; mime: string } | null>;
  now?: () => number; timers?: LiveTimers; connectTimeoutMs?: number; closeWaitMs?: number;
}
/** More calls than this without a word from him and the rest are refused: a second model cannot run on by itself. */
export const LIVE_CALLS_A_TURN = 12;
/** Said to stop() when Zero-egress was switched on: the connection is cut there and then, with no goodbye. */
export const ZERO_EGRESS_STOP = 'Zero-egress was turned on';
const CLOSED_WHY: Readonly<Record<string, string>> = { expired: 'OpenAI ended the session at its longest length.', content: 'OpenAI ended the session: its safety filter stopped it.', remote_hangup: 'OpenAI ended the session.', connection_lost: 'The connection to OpenAI was lost.' };
const RATE = servicePrice('openai.live.audio');

export function createOpenaiLiveAdapter(opts: OpenaiLiveOptions): TaiVoiceAdapter & { readonly unexpected: readonly string[] } {
  const now = opts.now ?? (() => Date.now()), rates = openaiLiveRates();
  let ctx: TaiAdapterConnectContext | null = null, peer: LivePeer | null = null, closing = false, voice: string = OPENAI_LIVE_VOICE_DEFAULT, resolvedModel: string | null = null;
  let madeAt: number | null = null, reported: OpenaiLiveUsage | null = null, pausedMs = 0, pausedAt: number | null = null, helper = 0, helperUnknown = false;
  /** The launcher has been asked for a session: from here one may exist, and be billed, whatever comes back. */
  let asked = false, opening: Promise<void> | null = null;
  let started: (() => void) | null = null, refused: ((e: Error) => void) | null = null, closed: (() => void) | null = null;
  let offered: readonly string[] = [], typed: { id: string; text: string } | null = null, calls = 0;
  const unexpected: string[] = [], running = new Map<string, AbortController>(), work = new Map<string, { open: number; done: boolean; any: boolean }>();
  let waitingRecords: Array<{ route: Record<string, unknown> }> = [];
  const records = new Map<string, Array<Record<string, unknown>>>();

  type Fact = TaiSessionEvent extends infer E ? E extends { epoch: number } ? Omit<E, 'epoch'> : never : never;
  const emit = (e: Fact) => { if (ctx && !ctx.signal.aborted) ctx.sink.emit(e); };
  const tell = (e: Fact) => { ctx?.sink.emit(e); };   // his last words and her last reply are kept when Stop has already been pressed
  const send = (event: Record<string, unknown>) => peer?.send(event) ?? false;

  const model = () => ({ requested: OPENAI_LIVE_MODEL, resolved: resolvedModel, ...(opts.config ? { config: opts.config } : {}) });
  /** What a tool did is kept on the reply it belongs to: the one she is speaking, else her next. */
  const keep = (rid: string, route: Record<string, unknown>) => {
    const list = [...(records.get(rid) ?? []), ...((route.realtimeTools as Array<Record<string, unknown>> | undefined) ?? [])].slice(-12); records.set(rid, list);
    emit({ type: 'response.route', at: now(), responseId: rid, route: { ...route, ...(list.length ? { realtimeTools: list } : {}) } as never });
  };
  const record = (route: Record<string, unknown>) => { if (turns.reply) keep(turns.reply, route); else waitingRecords.push({ route }); };
  const turns = createLiveTurns({
    userPartial: (id, text) => emit({ type: 'user.partial', at: now(), turnId: id, text, source: 'openai-transcribed', cumulative: true }),
    userFinal: (id, text, revision) => { typed = null; calls = 0; tell({ type: 'user.final', at: now(), turnId: id, text, source: 'openai-transcribed', ...(revision ? { revision: true } : {}) }); },
    replyStarted: id => {
      emit({ type: 'response.started', at: now(), responseId: id, source: 'openai-live', model: model() });
      emit({ type: 'playback.started', at: now(), responseId: id });
      const held = waitingRecords; waitingRecords = []; for (const r of held) keep(id, r.route);
    },
    // Her words and her voice come together, in time with each other: what has arrived is what has been said, to within a moment.
    replyText: (id, text, ms) => {
      emit({ type: 'response.generated', at: now(), responseId: id, text, cumulative: true });
      emit({ type: 'playback.progress', at: now(), responseId: id, heardText: text, heardMs: ms, basis: 'proportional-estimate' });
    },
    replyEnded: (id, text, ms, how) => {
      if (how === 'spoken-over') emit({ type: 'interruption.detected', at: now(), cause: 'user-speech' });
      if (how === 'finished') emit({ type: 'response.completed', at: now(), responseId: id, audible: true });
      tell({ type: 'playback.ended', at: now(), responseId: id, heardText: text, heardMs: ms, completed: how === 'finished', basis: how === 'finished' ? 'played-to-completion' : 'proportional-estimate' });
    },
  }, opts.timers);

  /** A session exists, or may (Stop, or no answer, while the launcher was asking): it is billed from now, whatever happens next,
   *  so the meter and the receipt start here. Once. */
  const made = () => { if (madeAt != null) return; madeAt = now(); tell({ type: 'session.connected', at: madeAt, model: { requested: OPENAI_LIVE_MODEL, resolved: null } }); };
  const fail = (reason: string, retryable = true) => {
    if (closing) return;
    turns.end();
    // one fact, with its reason: it ends the listening too, and the controller stops the session on the first error it is told of
    emit({ type: 'error', at: now(), reason, retryable, hint: 'Starting again makes a new billed session; nothing reconnects or changes provider on its own.' });
    shut();
  };
  /** Everything local, at once: his microphone, her voice, what LocAI was doing for her. */
  const quiet = () => { peer?.microphoneOff(); peer?.mute(true); for (const a of running.values()) a.abort(); running.clear(); work.clear(); };
  const shut = () => { closing = true; quiet(); peer?.close(); peer = null; };

  /* Where the session's own clock stands: the least any piece has lagged behind its place on it. */
  let lag: number | null = null, stoppedAt: number | null = null;
  const clock = (endMs: number) => { const l = now() - endMs; if (lag == null || l < lag) lag = l; };
  /** She may be heard again. */
  const listen = () => { stoppedAt = null; peer?.mute(false); turns.unhush(); };

  /* ── a task handed to the second model, and the calls it makes ── */
  const task = (id: string) => { let t = work.get(id); if (!t) { t = { open: 0, done: false, any: false }; work.set(id, t); } return t; };
  /** Every call of a step is answered, and only then is it asked to go on: once. */
  const goOn = (id: string) => { const t = work.get(id); if (!t || !t.done || t.open) return; work.delete(id); if (t.any && !closing) send({ type: 'response.create' }); };
  const answer = (callId: string, output: unknown, mark = 'answer-') => send({ type: 'response.item.create', event_id: `${mark}${callId}`, item: { type: 'function_call_output', call_id: callId, output } });
  function runCall(taskId: string, item: { call_id?: unknown; name?: unknown; arguments?: unknown }) {
    const c = ctx, callId = String(item.call_id ?? '').slice(0, 128), name = String(item.name ?? '').slice(0, 64);
    if (!c || !callId || running.has(callId)) return;
    let args: unknown = {}; try { args = JSON.parse(String(item.arguments || '{}')); } catch { args = {}; }
    const t = task(taskId), stop = new AbortController(), onAbort = () => stop.abort(); t.open++; t.any = true;
    c.signal.addEventListener('abort', onAbort, { once: true }); running.set(callId, stop);
    let photo: { mimeType: string; data: string; bytes: number; discard: () => Promise<unknown> } | null = null;
    const drop = () => { const p = photo; photo = null; if (p) void p.discard().catch(() => undefined); };
    const look = async (what: string) => {
      if (!opts.look) return { ok: false, output: 'LocAI cannot take a photo in this session.', outcome: 'no-camera' };
      const r = await opts.look({ what, signal: stop.signal, ...(c.sessionId ? { sessionId: c.sessionId } : {}) });
      if (!r.ok) { record({ liveLook: { ok: false, code: r.code.slice(0, 40) } }); return { ok: false, output: r.said, outcome: r.code }; }
      if (closing || stop.signal.aborted) { void r.discard().catch(() => undefined); return { ok: false, output: '', outcome: 'cancelled' }; }
      photo = { ...r.picture, discard: r.discard };
      return { ok: true, output: 'LocAI took one photo with his camera; it is in this result. Answer from what it shows; say so if it is unclear.', outcome: 'sent' };
    };
    const no = (output: string, outcome: string): Promise<LiveToolRun> => Promise.resolve({ ok: false, output, outcome, route: { realtimeTools: [{ name, ok: false, outcome, ms: 0 }] } });
    const last = typed ?? turns.lastWords;
    const run = !opts.runTool || !offered.length ? no('LocAI did not run that: no tools are offered in this conversation.', 'not-offered')
      : ++calls > LIVE_CALLS_A_TURN ? no('LocAI stopped here: too many steps for one request. Answer from what you have.', 'too-many')
      : opts.runTool({ id: callId, name, args }, { offered, text: last?.text ?? '', ...(c.sessionId ? { sessionId: c.sessionId } : {}), ...(last ? { turnId: last.id } : {}), signal: stop.signal, look });
    void run.catch(() => no('LocAI could not run that just now.', 'error')).then(async r => {
      c.signal.removeEventListener('abort', onAbort);
      const live = () => !closing && !stop.signal.aborted && running.get(callId) === stop;
      if (!live()) { drop(); return; }
      let sentPhoto = 0;
      const p = photo;
      if (r.ok && p) {
        // One message carries it: LocAI scales the photo down until it fits, or says it could not send it.
        const room = Math.floor((peer!.messageMax() - 8 * 1024 - r.output.length * 2) * 3 / 4);
        const small = await opts.fit?.(`data:${p.mimeType};base64,${p.data}`, room).catch(() => null);
        if (!live()) { drop(); return; }
        if (small && answer(callId, [{ type: 'input_text', text: r.output }, { type: 'input_image', image_url: `data:${small.mime};base64,${small.base64}`, detail: 'auto' }])) sentPhoto = Math.floor(small.base64.length * 3 / 4);
        else answer(callId, 'LocAI took the photo but could not send it. Say so.');
      } else answer(callId, r.output);
      running.delete(callId); drop();
      record({ ...r.route, ...(p && r.ok ? { liveLook: sentPhoto ? { ok: true, bytes: sentPhoto } : { ok: false, code: 'not-sent' } } : {}) });
      t.open--; goOn(taskId);
    });
  }
  function onTask(taskId: string, e: Record<string, unknown>) {
    const type = String(e.type ?? '');
    if (type === 'response.output_item.done') { const item = e.item as { type?: string; call_id?: unknown; name?: unknown; arguments?: unknown } | undefined; if (item?.type === 'function_call') runCall(taskId, item); return; }
    if (!['response.completed', 'response.incomplete', 'response.failed', 'response.cancelled'].includes(type)) return;
    const resp = e.response as { model?: unknown; usage?: Record<string, unknown> | null } | undefined;
    if (resp?.usage) {
      const m = typeof resp.model === 'string' && exactContractFor('openai', resp.model) ? resp.model : OPENAI_LIVE_HELPER_MODEL, usd = helperUsd(m, resp.usage);
      if (usd == null) helperUnknown = true; else helper += usd;
      emit({ type: 'provider.usage', at: now(), responseId: turns.reply, raw: { helper_input_tokens: Number(resp.usage.input_tokens) || 0, helper_output_tokens: Number(resp.usage.output_tokens) || 0 }, estimatedUsd: usd, provenance: `${m} tokens for a tool task, as OpenAI reported them, at LocAI's verified rates. Beside the session's time, never in its place.` });
    }
    if (type === 'response.failed') send({ type: 'session.commentary.append', delegation_id: null, content: 'LocAI could not finish that task: OpenAI\'s tool model failed. Tell him so in one short sentence.' });
    const t = work.get(taskId); if (t) { t.done = true; goOn(taskId); }
  }

  function onEvent(e: Record<string, unknown>) {
    if (closing && e.type !== 'session.closed') return;
    const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
    switch (e.type) {
      case 'session.started': { const m = (e.session as { model?: unknown } | undefined)?.model; if (typeof m === 'string') resolvedModel = m; started?.(); break; }
      case 'session.input_transcript.delta':
        clock(num(e.end_ms));
        if (stoppedAt == null || num(e.start_ms) >= stoppedAt) listen();   // words he said before he pressed Stop, arriving late, do not bring her back
        turns.heard(String(e.delta ?? ''), num(e.start_ms), num(e.end_ms)); break;
      case 'session.output_transcript.delta': clock(num(e.end_ms)); turns.spoke(String(e.delta ?? ''), num(e.start_ms), num(e.end_ms)); break;
      case 'session.delegation.created': {
        turns.settle();   // what a tool is asked is his whole sentence
        const d = e.delegation as { id?: unknown; target?: unknown } | undefined;
        if (d?.target === 'client' && typeof d.id === 'string') send({ type: 'session.commentary.append', delegation_id: d.id, content: 'LocAI did nothing: tools are off in this conversation. Tell him so in one short sentence.' });
        break;
      }
      case 'response.event': if (e.event && typeof e.event === 'object') onTask(String(e.delegation_id ?? ''), e.event as Record<string, unknown>); break;
      case 'session.usage.updated': {
        reported = (e.usage as OpenaiLiveUsage | undefined) ?? reported;
        if (reported) emit({ type: 'provider.usage', at: now(), responseId: null, raw: { ...reported }, estimatedUsd: null, provenance: 'OpenAI session.usage.updated: billable seconds so far, cumulative. The session meter uses them when they are higher than the time LocAI counted.' });
        break;
      }
      case 'session.paused': pausedAt ??= now(); break;
      case 'session.resumed': if (pausedAt != null) { pausedMs += now() - pausedAt; pausedAt = null; } break;
      case 'session.closed': {
        reported = (e.usage as OpenaiLiveUsage | undefined) ?? reported; closed?.();
        const why = String(e.reason ?? ''), said = CLOSED_WHY[why] ?? 'OpenAI ended the session.';
        refused?.(new Error(said)); if (!closing) fail(said, why !== 'content');
        break;
      }
      case 'error': {
        const x = e.error as { message?: string; code?: string; type?: string; client_event_id?: string } | undefined, words = `OpenAI: ${x?.message ?? x?.code ?? 'error'}`.slice(0, 300);
        if (refused) { refused(new Error(words)); break; }
        // A refused command does not end a Live session: it is counted. What was lost by it is said, or she would wait for a
        // result for ever, or answer words she never got.
        const command = x?.client_event_id ?? (typeof e.client_event_id === 'string' ? e.client_event_id : null);
        if (command?.startsWith('answer-')) { answer(command.slice(7), 'LocAI has the result but could not hand it to you. Say so.', 'words-'); send({ type: 'response.create' }); }
        else if (command?.startsWith('typed-')) send({ type: 'session.instructions.append', delegation_id: null, content: 'Part of what he typed did not reach you. Tell him so, and ask him to send it again in smaller pieces.' });
        if (command || x?.type === 'invalid_request_error') { unexpected.push(`refused:${String(x?.code ?? x?.type ?? 'command').slice(0, 60)}`); if (unexpected.length > 50) unexpected.shift(); break; }
        fail(words, !/auth|api_key|permission|quota|billing/i.test(`${x?.code} ${x?.type}`));
        break;
      }
      case 'info': case 'session.updated': case 'session.input_audio.muted': case 'session.input_audio.unmuted': case 'session.instructions.appended': case 'session.thinking.appended': case 'session.commentary.appended': break;
      default: unexpected.push(String(e.type ?? 'no type').slice(0, 80)); if (unexpected.length > 50) unexpected.shift();
    }
  }

  return {
    mode: 'openai-live',
    label: 'GPT Live (OpenAI · paid · audio leaves this Mac)',
    capabilities: { capture: true, playback: true, responder: 'openai-live', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: false, bargeIn: 'natural' },
    disclosure: {
      egress: 'openai-live', costClass: 'paid', provider: 'openai', billingModality: 'minute',
      billing: rates ? `$${rates.audio.toFixed(2)} per session minute, by the second, from the moment it connects (silence included, 15 seconds at least). No video is shared, so the $${rates.video.toFixed(2)} video rate never applies. With her tools on, ${exactContractFor('openai', OPENAI_LIVE_HELPER_MODEL)?.label ?? OPENAI_LIVE_HELPER_MODEL} works them and its tokens are added. Your limit is kept by LocAI ending the session, not by OpenAI.` : 'Rate Unknown; no session is offered.',
      privacy: 'Your microphone audio and what you type are sent to OpenAI while the session is connected, and so is what a tool reads for her when tools are on. LocAI asks OpenAI not to store the session; OpenAI\'s own retention follows its policy. LocAI stores no raw audio.',
      ratePerMinuteUsd: rates?.audio ?? null, rateSource: RATE?.source ?? null, rateAsOf: RATE?.effectiveDate ?? null,
      takes: { tools: true, pictures: true },
    },
    get unexpected() { return unexpected; },
    async availability() {
      if (!rates) return { available: false, state: 'unavailable' as const, reason: 'GPT Live price Unknown; paid sessions are refused.' };
      const s = await opts.status?.() ?? { state: 'ready' as const };
      return s.state === 'ready' ? { available: true, state: 'ready' as const } : { available: false, state: s.state, reason: s.reason };
    },
    async voices(): Promise<TaiVoice[]> { return OPENAI_LIVE_VOICES.map(v => ({ ...v, locale: 'multi' })); },
    /** Session time at its rates, plus the second model's tokens. */
    meter(elapsedMs) {
      if (!rates) return null;
      if (madeAt == null) return { estimateUsd: 0, toolChargesUsd: 0 };   // no session was made, so nothing is owed, not even the first 15 seconds
      const at = now(), t = openaiLiveSeconds({ elapsedMs: Math.max(elapsedMs, at - madeAt), pausedMs: pausedMs + (pausedAt == null ? 0 : at - pausedAt), reported });
      return { estimateUsd: Math.round((openaiLiveTimeUsd(t, rates) + helper) * 1e6) / 1e6, toolChargesUsd: helperUnknown ? null : Math.round(helper * 1e6) / 1e6 };
    },
    async connect(c) {
      if (ctx) throw new Error('A GPT Live session is used once; press Start again for a new one.');
      const chosen = (c.voiceId ?? OPENAI_LIVE_VOICE_DEFAULT).toLowerCase();
      if (!OPENAI_LIVE_VOICES.some(v => v.id === chosen)) throw new Error('Not a GPT Live voice; choose one from its list before starting.');
      ctx = c; voice = chosen;
      // Stop aborts first: what was being said is kept, and nothing more is heard here or there.
      c.signal.addEventListener('abort', () => { if (asked) made(); turns.end(); quiet(); }, { once: true });
      const tools = (opts.toolList?.() ?? []).filter(t => (c.consent?.tools ?? []).includes(t.name));
      offered = tools.map(t => t.name);
      const p = opts.peer(); peer = p; p.onEvent(onEvent);
      p.onLost(what => { if (what === 'microphone') emit({ type: 'mic.stopped', at: now(), reason: 'device-lost' }); else { refused?.(new Error('The connection to OpenAI was lost.')); fail('GPT Live disconnected.'); } });
      const timer = { id: undefined as ReturnType<typeof setTimeout> | undefined };
      try {
        const sdp = await p.offer();
        if (c.signal.aborted) return;
        asked = true;
        const session = await opts.open({ sdp, persona: personaFor(BRAIN_MANIFESTS['openai-live'], c.behavior?.text).text, voice, eagerness: opts.eagerness ?? 'medium', tools, capMs: c.consent?.capMs ?? 0 }, c.signal);
        if (c.signal.aborted) return;
        made();
        const ready = new Promise<void>((resolve, reject) => { started = resolve; refused = reject; timer.id = setTimeout(() => reject(new Error('GPT Live did not start in time. The session was billed for at least 15 seconds.')), opts.connectTimeoutMs ?? 20_000); });
        opening = Promise.all([p.accept(session.sdp, c.signal), ready]).then(() => undefined);
        await opening;
      } catch (e) { if ((e as { maybeMade?: boolean })?.maybeMade) made(); asked = false; shut(); throw e; }   // refused outright: nothing was made, nothing is owed
      finally { clearTimeout(timer.id); started = refused = null; opening = null; }
    },
    async startCapture() {
      const c = ctx, p = peer; if (!c || !p || closing) return;
      const permission = await p.microphoneOn({ signal: c.signal });
      if (closing || c.signal.aborted) return;
      emit({ type: 'permission.result', at: now(), microphone: permission });
      if (permission === 'granted') emit({ type: 'mic.started', at: now() });
    },
    async stopCapture() { peer?.microphoneOff(); emit({ type: 'mic.stopped', at: now(), reason: 'stop' }); },
    async sendText(turnId, text) {
      if (closing || !peer) throw new Error('Start this GPT Live session first.');
      if (opening) await opening;   // typed while the connection opens: it waits for it
      if (closing || !peer) throw new Error('GPT Live ended before your typed words reached it.');
      turns.settle(); listen(); typed = { id: turnId, text }; calls = 0;
      // Typed words reach Live as text context, in pieces of the size it takes; then she is asked to answer them.
      const parts = openaiLivePieces(text);
      const sent = parts.every((part, i) => send({ type: 'session.thinking.append', event_id: `typed-${turnId}-${i}`, delegation_id: null, content: `${parts.length > 1 ? `He typed (part ${i + 1} of ${parts.length}): ` : 'He typed: '}${part}` }))
        && send({ type: 'session.instructions.append', delegation_id: null, content: 'Answer what he just typed, aloud, now.' });
      if (!sent) { fail('GPT Live could not be given your typed words.'); throw new Error('GPT Live could not be given your typed words.'); }
    },
    async interrupt(id) {
      if (closing || (id && turns.reply && id !== turns.reply)) return;
      peer?.mute(true); stoppedAt = lag == null ? 0 : now() - lag; turns.hush();   // audible output stops first
      send({ type: 'session.instructions.append', delegation_id: null, content: 'Stop speaking now. Say nothing more until he speaks or types again.' });
    },
    async stop(reason) {
      if (closing) { shut(); return; }
      turns.end(); quiet(); closing = true;
      const p = peer;
      if (p && reason !== ZERO_EGRESS_STOP && !opts.cloudBlocked?.()) {   // told to close, OpenAI ends the bill there; without it, it ends when the connection is seen to be gone
        const done = new Promise<void>(resolve => { closed = resolve; });
        if (p.send({ type: 'session.close' })) await Promise.race([done, new Promise<void>(resolve => { setTimeout(resolve, opts.closeWaitMs ?? 800); })]);
      }
      shut();
    },
    dispose() { turns.end(); shut(); ctx = null; records.clear(); waitingRecords = []; },
  };
}
