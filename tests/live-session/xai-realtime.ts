// v6.8.3 Gate B — Grok voice wire contract with a scripted socket and fake audio. $0: no xAI connection is opened.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { TaiSessionController, type TaiTimers } from '../../src/utils/tai/sessionController';
import { createXaiRealtimeAdapter, XAI_REALTIME_VOICES, type MinimalSocket, type RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { XAI_SERVER_EVENTS, base64ToPcm16, pcm16ToBase64, proportionalHeard, XAI_VOICE_MODEL } from '../../src/utils/tai/xaiRealtimeProtocol';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { servicePrice } from '../../src/utils/servicePricing';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';

let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network'); }) as typeof fetch;

class FakeSocket implements MinimalSocket {
  readyState = 0; sent: Array<Record<string, unknown>> = []; closed: { code?: number } | null = null;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(public url: string, public protocols: string[]) {}
  open() { this.readyState = 1; this.onopen?.({}); }
  server(ev: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(ev) }); }
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close(code?: number) { this.readyState = 3; this.closed = { code }; }
  drop(code = 1006) { this.readyState = 3; this.onclose?.({ code, reason: 'network' }); }
  types() { return this.sent.map((e) => e.type); }
}
function fakeAudio() {
  let cb: Parameters<RealtimeAudioIO['onPlayback']>[0] = () => {};
  const played = new Map<string, number>(), queued = new Map<string, number>();
  let chunkSink: ((p: Int16Array) => void) | null = null;
  const io: RealtimeAudioIO & { cleared: Array<string | null>; play(id: string, ms: number): void; mic(p: Int16Array): void } = {
    cleared: [],
    async startCapture(onChunk) { chunkSink = onChunk; return 'granted'; },
    stopCapture() { chunkSink = null; },
    enqueue(id, pcm) { const first = !queued.has(id); queued.set(id, (queued.get(id) ?? 0) + pcm.length); if (first) { played.set(id, 0); cb({ type: 'started', responseId: id, playedMs: 0 }); } },
    markComplete(id) { const total = ((queued.get(id) ?? 0) / 24000) * 1000; played.set(id, total); cb({ type: 'ended', responseId: id, playedMs: total, completed: true }); },
    clear(id) { io.cleared.push(id); return id ? played.get(id) ?? 0 : 0; },
    onPlayback(c) { cb = c; },
    dispose() {},
    play(id, ms) { played.set(id, ms); cb({ type: 'progress', responseId: id, playedMs: ms }); },
    mic(p) { chunkSink?.(p); },
  };
  return io;
}
const audioDelta = (id: string, ms: number) => ({ type: 'response.output_audio.delta', response_id: id, delta: pcm16ToBase64(new Int16Array((24000 * ms) / 1000)) });

proves({ claim: 'v683.xai.event_matrix', id: 'v683.b.xai_event_matrix', evidence: 'production-behavior', sourceRef: 'xaiRealtimeProtocol.XAI_SERVER_EVENTS / codecs / proportionalHeard' }, () => {
  assert.equal(XAI_SERVER_EVENTS['conversation.item.input_audio_transcription.updated'], 'handled', 'xAI cumulative transcription is handled');
  for (const t of ['conversation.item.done', 'conversation.item.input_audio_transcription.delta', 'rate_limits.updated', 'output_audio_buffer.cleared']) assert.equal(XAI_SERVER_EVENTS[t], 'not-emitted-by-xai');
  const pcm = new Int16Array([0, 1, -1, 32767, -32768, 1234]);
  assert.deepEqual(Array.from(base64ToPcm16(pcm16ToBase64(pcm))), Array.from(pcm), 'PCM16 survives the JSON transport');
  assert.equal(proportionalHeard('one two three four', 500, 1000), 'one two', 'heard estimate is cut to a word boundary');
});

await provesAsync({claim:'v683.xai.event_matrix',id:'v6834.corrective.published_realtime_voices',evidence:['wire-request','production-behavior'],sourceRef:'xaiRealtimeAdapter standard voice roster → explicit sessionUpdate'},async()=>{
  let mints=0;const sockets:FakeSocket[]=[];
  const adapter=createXaiRealtimeAdapter({mintSecret:async()=>{mints++;return{value:'fixture',expiresAt:Date.now()+60000};},socket:(u,p)=>{const s=new FakeSocket(u,p);sockets.push(s);setTimeout(()=>s.open(),0);return s;},audio:fakeAudio()});
  assert.deepEqual((await adapter.voices()).map(v=>v.id),[...XAI_REALTIME_VOICES]);assert.equal(mints,0,'listing/preference cannot connect');
  await assert.rejects(()=>adapter.connect({voiceId:'unqualified-tts-voice',signal:new AbortController().signal} as any),/Unqualified/);assert.equal(mints,0,'invalid voice rejected before secret mint or connection');
});
await provesAsync({ claim: ['v684.d11', 'v683.xai.no_connect_without_consent', 'v683.xai.ephemeral_subprotocol', 'v683.xai.session_update_no_tools', 'v683.xai.cumulative_transcript', 'v683.xai.barge_in_cancel', 'v683.xai.no_output_buffer_clear', 'v683.xai.stale_audio_dropped', 'v683.xai.same_session_redirect', 'v683.xai.spend_derived_minute', 'v683.xai.no_auto_reconnect'], id: 'v683.b.xai_session', evidence: ['production-behavior', 'provider-request-shape'], sourceRef: 'TaiSessionController ⇄ createXaiRealtimeAdapter ⇄ scripted socket' }, async () => {
  let t = 5_000_000; const now = () => t;
  const timers: TaiTimers = { setInterval: () => 0, clearInterval: () => {} };
  const sockets: FakeSocket[] = []; let mints = 0;
  const audio = fakeAudio();
  const adapter = () => createXaiRealtimeAdapter({ mintSecret: async () => { mints++; return { value: 'ephemeral-abc', expiresAt: 999 }; }, socket: (u, p) => { const s = new FakeSocket(u, p); sockets.push(s); queueMicrotask(() => { s.open(); s.server({ type: 'session.created', session: { model: XAI_VOICE_MODEL } }); s.server({ type: 'conversation.created', conversation: { id: 'conv_1' } }); s.server({ type: 'session.updated', session: { model: XAI_VOICE_MODEL } }); }); return s; }, audio, now });
  const c = new TaiSessionController({ adapters: { 'xai-realtime': adapter }, now, timers });
  await assert.rejects(() => c.start('xai-realtime'), /consent/);
  assert.equal(mints, 0, 'no secret is minted and no socket opened without consent');
  assert.equal(adapter().disclosure.ratePerMinuteUsd, servicePrice('xai.voice.speech_to_speech')!.usd, 'disclosed rate comes from the canonical price registry');
  await c.start('xai-realtime', { voiceId: 'ara', consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: [] } });
  const ws = sockets[0];
  assert.equal(mints, 1);assert.equal(ws.sent.find((e:any)=>e.type==='session.update').session.voice,'ara');
  assert.equal(ws.url, `wss://api.x.ai/v1/realtime?model=${XAI_VOICE_MODEL}`, 'no secret in the URL');
  assert.deepEqual(ws.protocols, ['xai-client-secret.ephemeral-abc']);
  const update = ws.sent[0] as { type: string; session: { tools: unknown[]; turn_detection: { type: string }; audio: { input: { format: { rate: number }; transport: string }; output: { format: { rate: number } } } } };
  assert.equal(update.type, 'session.update'); assert.deepEqual(update.session.tools, []); assert.equal(update.session.turn_detection.type, 'server_vad');
  assert.equal(update.session.audio.input.format.rate, 24000); assert.equal(update.session.audio.input.transport, 'json');
  assert.equal(c.getSnapshot().model?.resolved, XAI_VOICE_MODEL);
  audio.mic(new Int16Array([1, 2, 3]));
  const append = ws.sent.find((e) => e.type === 'input_audio_buffer.append') as { audio: string };
  assert.deepEqual(Array.from(base64ToPcm16(append.audio)), [1, 2, 3], 'mic audio is PCM16 base64, not float');
  // owner speaks; xAI transcribes cumulatively
  ws.server({ type: 'input_audio_buffer.speech_started' });
  for (const tr of ['tell me', 'tell me about', 'tell me about the hub']) ws.server({ type: 'conversation.item.input_audio_transcription.updated', item_id: 'item_1', transcript: tr });
  ws.server({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'item_1', transcript: 'Tell me about the Hub.' });
  // Grok answers
  ws.server({ type: 'response.created', response: { id: 'resp_1' } });
  ws.server({ type: 'response.output_audio_transcript.delta', response_id: 'resp_1', delta: 'The Hub has three jobs running and one waiting for you right now.' });
  ws.server(audioDelta('resp_1', 2000));
  audio.play('resp_1', 600);
  assert.equal(c.getSnapshot().state, 'speaking');
  // owner talks over Grok → server VAD → controller barge-in → local clear + response.cancel
  ws.server({ type: 'input_audio_buffer.speech_started' });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(audio.cleared, ['resp_1'], 'local playback stopped');
  assert.equal(ws.types().filter((x) => x === 'response.cancel').length, 1, 'in-flight response cancelled exactly once');
  assert.ok(!ws.types().includes('output_audio_buffer.clear'), 'WebRTC-only clear is never sent over WebSocket');
  ws.server(audioDelta('resp_1', 500));                               // late audio for the cancelled response
  ws.server({ type: 'response.done', response: { id: 'resp_1', status: 'cancelled' } });
  const r1 = c.getSnapshot().turns.find((x) => x.role === 'assistant') as TaiAssistantTurnV1;
  assert.equal(r1.delivery, 'interrupted'); assert.equal(r1.cancelledRemotely, true); assert.equal(r1.heardBasis, 'proportional-estimate');
  assert.ok(r1.heardText.length > 0 && r1.heardText.length < r1.generatedText.length, 'history keeps only (estimated) heard words');
  // redirected topic answered in the same session
  for (const tr of ['actually', 'actually what about projects']) ws.server({ type: 'conversation.item.input_audio_transcription.updated', item_id: 'item_2', transcript: tr });
  ws.server({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'item_2', transcript: 'Actually, what about Projects?' });
  ws.server({ type: 'response.created', response: { id: 'resp_2' } });
  ws.server({ type: 'response.output_audio_transcript.done', response_id: 'resp_2', transcript: 'Projects has two active conversations.' });
  ws.server(audioDelta('resp_2', 1200));
  ws.server({ type: 'response.done', response: { id: 'resp_2', status: 'completed' } });
  const s = c.getSnapshot();
  assert.equal(s.turns.filter((x) => x.role === 'user').length, 2, 'cumulative updates replaced, never appended');
  assert.equal((s.turns[0] as { recognizedOn: string }).recognizedOn, 'remote-provider');
  const r2 = s.turns.filter((x) => x.role === 'assistant')[1] as TaiAssistantTurnV1;
  assert.equal(r2.delivery, 'heard'); assert.equal(r2.heardText, 'Projects has two active conversations.');
  // compatibility accounting
  ws.server({ type: 'rate_limits.updated' }); ws.server({ type: 'something.new' });
  const a = c.currentAdapter as ReturnType<typeof createXaiRealtimeAdapter>;
  assert.deepEqual(a.compat.notEmitted, ['rate_limits.updated']); assert.deepEqual(a.compat.unexpected, ['something.new']);
  // spend: derived per-minute estimate, tools zero
  t += 60_000; c.tickMeter();
  const spend = c.getSnapshot().spend;
  assert.equal(spend.estimateUsd, 0.08); assert.equal(spend.confidence, 'derived'); assert.deepEqual(spend.toolsEnabled, []);
  // network drop: truthful error, no automatic paid reconnect
  ws.drop();
  assert.equal(c.getSnapshot().state, 'error'); assert.match(c.getSnapshot().error!.hint!, /new billed session/);
  assert.equal(sockets.length, 1); assert.equal(mints, 1, 'no hidden reconnect / second billed session');
  await c.stop();
  assert.equal(network, 0);
});

await provesAsync({ claim: ['v683.xai.secret_broker', 'v683.xai.key_never_returned'], id: 'v683.b.xai_secret_broker', evidence: ['production-behavior', 'provider-request-shape'], sourceRef: 'locai-tai-services.mintSecret' }, async () => {
  const calls: Array<{ url: string; init: RequestInit }> = []; const logs: string[] = [];
  let reply: { status: number; body: unknown } = { status: 200, body: { value: 'xai-ephemeral-1', expires_at: 1791650000 } };
  let clock = 1_000_000;
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: () => undefined, log: (m: string) => logs.push(m), now: () => clock, fetchImpl: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(reply.body), { status: reply.status }); }) as typeof fetch });
  assert.equal((await tai.mintSecret({ apiKey: 'xai-LONGLIVED' })).code, 422, 'purpose required');
  assert.equal((await tai.mintSecret({ purpose: 'tai-live-session' })).code, 412, 'no key → nothing sent');
  assert.equal(calls.length, 0);
  const ok = await tai.mintSecret({ purpose: 'tai-live-session', apiKey: 'xai-LONGLIVED', expiresSeconds: 9999 });
  assert.equal(ok.code, 200);
  assert.equal(calls[0].url, 'https://api.x.ai/v1/realtime/client_secrets');
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, 'Bearer xai-LONGLIVED');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { expires_after: { seconds: 300 } }, 'expiry clamped to 300 s');
  /* v6.8.3.1 A-02: every broker answer now names its class. */ assert.deepEqual(Object.keys(ok.body).sort(), ['expiresAt', 'keySource', 'kind', 'requestedSeconds', 'value']);
  assert.doesNotMatch(JSON.stringify(ok.body) + logs.join('\n'), /LONGLIVED/, 'the long-lived key is never returned or logged');
  assert.equal((await tai.mintSecret({ purpose: 'tai-live-session', apiKey: 'k' })).code, 429, 'rate limited');
  clock += 5000; reply = { status: 200, body: { unexpected: true } };
  assert.equal((await tai.mintSecret({ purpose: 'tai-live-session', apiKey: 'k' })).code, 502, 'unrecognized shape returns nothing');
  clock += 5000; reply = { status: 401, body: { code: 'invalid_api_key' } };
  assert.equal((await tai.mintSecret({ purpose: 'tai-live-session', apiKey: 'k' })).code, 401);
});

await provesAsync({claim:undefined as never,id:'v6835.r11.xai_shorter_final_reaches_reducer_intact',evidence:['production-behavior','provider-request-shape'],sourceRef:'actual xaiRealtimeAdapter → TaiSessionController reducer with scripted cumulative/final events'},async()=>{
 let socket!:FakeSocket;const audio=fakeAudio(),now=()=>5000000;
 const adapter=()=>createXaiRealtimeAdapter({mintSecret:async()=>({value:'fixture-only',expiresAt:999}),socket:(u,p)=>{socket=new FakeSocket(u,p);queueMicrotask(()=>{socket.open();socket.server({type:'session.updated',session:{model:XAI_VOICE_MODEL}});});return socket;},audio,now});
 const c=new TaiSessionController({adapters:{'xai-realtime':adapter},now,timers:{setInterval:()=>0,clearInterval(){}}});
 try{await c.start('xai-realtime',{consent:{acknowledgedRatePerMinuteUsd:.08,capMs:120000,tools:[]}});
  const partial='synthetic deterministic long recognition '.repeat(500),final='Authoritative final fixture.';
  socket.server({type:'conversation.item.input_audio_transcription.updated',item_id:'short-final',transcript:partial});
  socket.server({type:'conversation.item.input_audio_transcription.completed',item_id:'short-final',transcript:final});
  socket.server({type:'response.created',response:{id:'resp_sf'}}); // v6.8.8.10 s1: the user turn closes at response.created, not at the first completed snapshot
  const turn=c.getSnapshot().turns.find(t=>t.id==='short-final');assert.ok(turn?.role==='user');assert.equal(turn.text,final,'adapter never clips or combines final');assert.equal(turn.transcriptionReceipt?.partialChars,partial.length);assert.equal(turn.transcriptionReceipt?.finalChars,final.length);assert.equal(turn.transcriptionReceipt?.shorterFinal,true);
 }finally{await c.stop('fixture complete');}
});
finishEvidenceSuite('v6.8.3 Gate B — xAI Grok voice wire (scripted socket; live paid session owner-gated)');
