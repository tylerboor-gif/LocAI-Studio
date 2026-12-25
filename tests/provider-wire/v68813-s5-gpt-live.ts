// v6.8.8.13 session 5, Gate B2: GPT Live 1.2 ('gpt-live-1.2'), a paid cloud voice.
// REAL: scripts/openai-live-wire.mjs, openaiLiveAdapter.ts, openaiLiveTurns.ts, TaiSessionController, brains/realtimeTools.ts,
// host.ts createTaiController, the spend, receipt, card and settings code. STAND-IN: the WebRTC end (a LivePeer; in the host cases
// the browser's RTCPeerConnection and AudioContext), the launcher and fetch, the turns' timers and the clock. Made-up words and keys.
// The launcher's broker has its own test: scripts/locai-openai-live-broker.test.mjs. No network, no Mac. $0.
// Section i is the session's review findings, fixed: the real peer, reaction log, receipt note, spend line and favorites too.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  openaiLiveSession, openaiLiveSeconds, openaiLiveTimeUsd, openaiLiveActionLine, openaiLivePieces, OPENAI_LIVE_APPEND_BYTES, OPENAI_LIVE_HELPER_LINES,
} from '../../scripts/openai-live-wire.mjs';
import {
  createOpenaiLiveAdapter, launcherLiveSession, launcherLiveStatus, helperUsd, openaiLiveRates, ZERO_EGRESS_STOP, type OpenaiLiveOptions, type OpenLiveSession,
} from '../../src/utils/tai/openaiLiveAdapter';
import { createLivePeer, type LivePeer } from '../../src/utils/tai/openaiLivePeer';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
import { reactionForEvent } from '../../src/components/tai/TaiCompanion';
import { testLabFactFor } from '../../src/utils/tai/testLabBridge';
import { saidByOf } from '../../src/utils/tai/teacher/favorites';
import { TaiBrokerError } from '../../src/utils/tai/xaiRealtimeAdapter';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import { egressWords, newTaiSession, type TaiSessionV1, type TaiUserTurnV1, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { runRealtimeTool } from '../../src/utils/tai/brains/realtimeTools';
import type { DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import {
  liveSpendOf, realtimeChipOf, noteRealtimeSession, recoverRealtimeReceipt, resetRealtimeSpendForTests, addRealtimeToday, realtimeToday, closeRealtimeSession,
} from '../../src/utils/tai/brains/realtimeSpend';
import { voiceReceipt } from '../../src/utils/tai/voiceReceipt';
import { endCloudVoiceOnZeroEgress, createTaiController } from '../../src/utils/tai/host';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { saveRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import { composerContract, composerPayload } from '../../src/utils/tai/link/composerContract';
import { MODEL_CARDS, liveCardFor, saveModelSection, restoreSectionDefaults, DEFAULT_VALUES } from '../../src/utils/tai/modelConfig';
import { realtimeVoiceFor } from '../../src/utils/tai/realtimeVoices';
import { lookUnsupportedReason } from '../../src/utils/tai/senses/look';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Ev = Record<string, unknown>;
const tick = () => new Promise<void>(r => setImmediate(r));
const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };
const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const SDP = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
const decl = (name: string) => ({ name, description: `Stand-in ${name}.`, parameters: { type: 'object' as const, properties: {} } });

/* ── stand-ins ── */
function fakeTimers() {
  let now = 0, seq = 0; const due = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn: () => void, ms: number) => { due.set(++seq, { at: now + ms, fn }); return seq; },
    clear: (id: unknown) => { due.delete(id as number); },
    advance(ms: number) {
      const to = now + ms;
      for (;;) { const next = [...due].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; due.delete(next[0]); now = next[1].at; next[1].fn(); }
      now = to;
    },
  };
}
function fakePeer(o: { started?: boolean; max?: number; answerClose?: boolean; mic?: 'granted' | 'denied' } = {}) {
  let onEvent: (e: Ev) => void = () => {}, onLost: (w: 'connection' | 'microphone') => void = () => {};
  const p = {
    sent: [] as Ev[], log: [] as string[], muted: false, micOn: false, closed: false,
    emit: (e: Ev) => onEvent(e), lose: (w: 'connection' | 'microphone') => onLost(w),
    types: () => p.sent.map(e => String(e.type)),
    offer: async () => { p.log.push('offer'); return SDP; },
    accept: async (answer: string) => { p.log.push(`accept:${answer}`); if (o.started !== false) { p.log.push('session.started'); onEvent({ type: 'session.started', session: { model: 'gpt-live-1.2' } }); } },
    send: (e: Ev) => { if (p.closed) return false; p.sent.push(e); if (e.type === 'session.close' && o.answerClose !== false) queueMicrotask(() => onEvent({ type: 'session.closed', reason: 'client_requested' })); return true; },
    messageMax: () => o.max ?? 64 * 1024,
    microphoneOn: async () => { p.micOn = (o.mic ?? 'granted') === 'granted'; return o.mic ?? 'granted'; },
    microphoneOff: () => { p.micOn = false; },
    mute: (on: boolean) => { p.muted = on; },
    onEvent: (f: (e: Ev) => void) => { onEvent = f; }, onLost: (f: (w: 'connection' | 'microphone') => void) => { onLost = f; },
    close: () => { p.closed = true; },
  } satisfies LivePeer & Record<string, unknown>;
  return p;
}
const consent = (tools: string[] = [], rate = 0.05): TaiPaidConsent => ({ acknowledgedRatePerMinuteUsd: rate, capMs: 120_000, tools });

function rig(o: Partial<OpenaiLiveOptions> & { peerOpts?: Parameters<typeof fakePeer>[0]; store?: ReturnType<typeof memStore> } = {}) {
  const { peerOpts, store, ...opts } = o;
  const clock = { t: 1_000_000 }, timers = fakeTimers(), peer = fakePeer(peerOpts), asks: Parameters<OpenLiveSession>[0][] = [];
  const closed: Array<{ session: TaiSessionV1; connectedAt: number; consent: TaiPaidConsent | null }> = [];
  let peers = 0, adapters: Array<ReturnType<typeof createOpenaiLiveAdapter>> = [];
  const make = () => { const a = createOpenaiLiveAdapter({ open: async ask => { asks.push(ask); return { sessionId: 'live_1', sdp: 'v=0 answer' }; }, peer: () => { peers++; return peer; }, timers, now: () => clock.t, closeWaitMs: 20, connectTimeoutMs: 20, ...opts }); adapters.push(a); return a; };
  const c: TaiSessionController = new TaiSessionController({ adapters: { 'openai-live': make }, now: () => clock.t, timers: { setInterval: () => 0, clearInterval: () => {} },
    onClosed: (session, connectedAt, k) => { closed.push({ session, connectedAt, consent: k }); }, ...(store ? { observe: (_e, s) => noteRealtimeSession(s, { store, now: clock.t }) } : {}) });
  const s = () => c.getSnapshot();
  const users = () => s().turns.filter((t): t is TaiUserTurnV1 => t.role === 'user');
  const hers = () => s().turns.filter((t): t is TaiAssistantTurnV1 => t.role === 'assistant');
  const he = (delta: string, start: number, end: number) => peer.emit({ type: 'session.input_transcript.delta', delta, start_ms: start, end_ms: end });
  const she = (delta: string, start: number, end: number) => peer.emit({ type: 'session.output_transcript.delta', delta, start_ms: start, end_ms: end });
  const start = async (tools: string[] = []) => { await c.start('openai-live', { consent: consent(tools) }); };
  return { c, s, users, hers, he, she, start, peer, timers, clock, asks, closed, peers: () => peers, adapter: () => adapters.at(-1)! };
}

/* ───────────── a. the wire ───────────── */
proves({ ...C, id: 'v68813.s5.live.the_session_asked_for_is_exact_for_each_eagerness_with_tools_off_and_on', sourceRef: 'scripts/openai-live-wire.mjs openaiLiveSession' }, () => {
  const off = (eagerness: string) => ({ model: 'gpt-live-1.2', instructions: `P\n${openaiLiveActionLine(false)}`, audio: { output: { voice: 'cedar' } }, speech_eagerness: eagerness, store: false, delegation: { type: 'client' } });
  for (const e of ['low', 'medium', 'high']) assert.deepEqual(openaiLiveSession({ persona: 'P', voice: 'cedar', eagerness: e }), off(e));
  assert.deepEqual(openaiLiveSession({ persona: 'P', voice: 'cedar' }), off('medium'));
  assert.equal((openaiLiveSession({ persona: 'P' }) as any).audio.output.voice, 'marin');
  const tools = [{ name: 'look_up', description: 'd', parameters: { type: 'object' as const, properties: { q: { type: 'string' } } } }, decl('remember')];
  const on = openaiLiveSession({ persona: 'P', voice: 'cedar', tools }) as any;
  assert.deepEqual(on, { model: 'gpt-live-1.2', instructions: `P\n${openaiLiveActionLine(true)}`, audio: { output: { voice: 'cedar' } }, speech_eagerness: 'medium', store: false,
    delegation: { type: 'responses', responses: { model: 'gpt-6-luna', instructions: OPENAI_LIVE_HELPER_LINES, parallel_tool_calls: false,
      tools: tools.map(t => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false })) } } });
  assert.notEqual(openaiLiveActionLine(true), openaiLiveActionLine(false));
  for (const s of [on, off('low')]) { const text = JSON.stringify(s); assert.ok(!/reasoning|service_tier/.test(text), text); }
});
proves({ ...C, id: 'v68813.s5.live.a_bad_voice_eagerness_tool_or_persona_throws', sourceRef: 'scripts/openai-live-wire.mjs openaiLiveSession' }, () => {
  assert.throws(() => openaiLiveSession({ persona: 'P', voice: 'nova' }), /voice/);
  assert.throws(() => openaiLiveSession({ persona: 'P', eagerness: 'auto' }), /eagerness/);
  assert.throws(() => openaiLiveSession({ persona: 'P', tools: [decl('run_shell')] }), /tools/);
  for (const persona of ['', '   ', 'x'.repeat(40_001)]) assert.throws(() => openaiLiveSession({ persona }), /instructions/);
});

/* ───────────── b. consent, the ask, the order ───────────── */
await provesAsync({ ...C, id: 'v68813.s5.live.the_wrong_rate_is_refused_before_anything_is_made_and_the_right_consent_connects_in_order', sourceRef: 'sessionController.ts start; openaiLiveAdapter.ts connect' }, async () => {
  assert.deepEqual(openaiLiveRates(), { audio: 0.05, video: 0.07, standby: 0.02 });
  for (const bad of [consent([], 0.07), consent([], 0.04), { capMs: 60_000, tools: [] }, { ...consent(), capMs: 0 }, consent(['run_shell'])]) {
    const r = rig();
    await assert.rejects(() => r.c.start('openai-live', { consent: bad as TaiPaidConsent }));
    assert.deepEqual([r.asks.length, r.peers(), r.peer.log.length], [0, 0, 0]);
  }
  const none = rig(); await assert.rejects(() => none.c.start('openai-live'), /billed/); assert.equal(none.peers(), 0);
  const order: string[] = [], r = rig({ open: async ask => { order.push('open'); assert.equal(ask.sdp, SDP); return { sessionId: 'live_1', sdp: 'v=0 answer' }; } });
  await r.start();
  assert.deepEqual([...r.peer.log.slice(0, 1), ...order, ...r.peer.log.slice(1)], ['offer', 'open', 'accept:v=0 answer', 'session.started']);
  assert.equal(r.s().state, 'listening'); assert.equal(r.s().privacy.egress, 'openai-live'); assert.ok(r.peer.micOn);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_ask_carries_the_voice_eagerness_limit_persona_and_only_consented_tools', sourceRef: 'openaiLiveAdapter.ts connect' }, async () => {
  const r = rig({ eagerness: 'low', toolList: () => [decl('look_up'), decl('remember')] });
  await r.c.start('openai-live', { voiceId: 'Coral', consent: consent(['look_up']) });
  const a = r.asks[0]!;
  assert.deepEqual([a.voice, a.eagerness, a.capMs, a.tools.map(t => t.name)], ['coral', 'low', 120_000, ['look_up']]);
  assert.ok(a.persona.trim().length > 0);
  await r.c.stop();
  const bad = rig(); await bad.c.start('openai-live', { voiceId: 'nova', consent: consent() });
  assert.equal(bad.asks.length, 0); assert.match(bad.s().error?.reason ?? '', /voice/); assert.equal(bad.closed.length, 0);
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_launcher_ask_sends_the_key_as_given_and_every_failure_is_a_broker_error', sourceRef: 'openaiLiveAdapter.ts launcherLiveSession, launcherLiveStatus' }, async () => {
  const ask = { sdp: SDP, persona: 'P', voice: 'marin', eagerness: 'medium' as const, tools: [], capMs: 60_000 };
  for (const key of ['sk-made-up-real', 'locai-vault-key.openai', undefined]) {
    let url = '', init: RequestInit = {};
    const open = launcherLiveSession(() => key, (async (u: string, i: RequestInit) => { url = u; init = i; return Response.json({ kind: 'ok', sessionId: 's1', sdp: 'v=0 a' }); }) as typeof fetch);
    assert.deepEqual(await open(ask, new AbortController().signal), { sessionId: 's1', sdp: 'v=0 a' });
    assert.equal(url, '/launcher/tai/openai/live-session'); assert.equal(init.method, 'POST');
    assert.equal((init.headers as Record<string, string>)['X-LocAI-Client'], 'locai-app');
    assert.deepEqual(JSON.parse(init.body as string), { purpose: 'tai-live-session', audioEgressConsent: true, ...ask, ...(key ? { apiKey: key } : {}) });
  }
  const fail = async (answer: () => Response | Promise<Response>) => { try { await launcherLiveSession(() => 'k', (async () => answer()) as typeof fetch)(ask, new AbortController().signal); } catch (e) { return e as TaiBrokerError; } return assert.fail('did not throw'); };
  for (const [status, kind] of [[422, 'broker'], [502, 'transport'], [429, 'upstream'], [502, 'malformed']] as const) {
    const e = await fail(() => Response.json({ kind, error: 'why' }, { status }));
    assert.ok(e instanceof TaiBrokerError); assert.deepEqual([(e as any).kind, e.message], [kind, 'why']);
    assert.equal((e as any).maybeMade, undefined, 'a refusal says nothing was made');
  }
  for (const [said, want] of [[true, true], [false, undefined], ['true', undefined]] as const) {
    const e = await fail(() => Response.json({ kind: 'transport', error: 'why', maybeMade: said }, { status: 502 }));
    assert.equal((e as any).maybeMade, want, String(said));
  }
  for (const answer of [() => { throw new TypeError('down'); }, () => new Response('<html>', { status: 502 }), () => Response.json({ kind: 'mystery' }, { status: 500 }), () => Response.json({ kind: 'ok' })]) {
    const e = await fail(answer); assert.ok(e instanceof TaiBrokerError); assert.equal((e as any).kind, 'launcher');
    assert.ok(!/nothing was sent/i.test(e.message), `the page cannot know that: ${e.message}`);
  }
  assert.match((await fail(() => { throw new TypeError('down'); })).message, /If it had already asked OpenAI for a session, that session is billed for 15 seconds\.$/);
  const gone = new AbortController(); gone.abort();
  await assert.rejects(() => launcherLiveSession(() => 'k', (async () => { throw new DOMException('a', 'AbortError'); }) as typeof fetch)(ask, gone.signal), { name: 'AbortError' });
  const status = (b: unknown, hasKey = true) => launcherLiveStatus(() => hasKey, (async (u: string) => { assert.equal(u, `/launcher/tai/openai/live-status?browserKey=${hasKey ? 1 : 0}`); return Response.json(b); }) as typeof fetch)();
  assert.equal((await status({ kind: 'broker', keySource: 'loopback-request' })).state, 'ready');
  assert.equal((await status({ kind: 'broker', keySource: 'none' }, false)).state, 'credential-missing');
  assert.equal((await status({})).state, 'launcher-offline');
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_session_made_but_never_started_is_an_error_that_still_leaves_a_receipt', sourceRef: 'openaiLiveAdapter.ts connect; sessionController.ts teardown' }, async () => {
  const r = rig({ peerOpts: { started: false }, connectTimeoutMs: 10 });
  await r.start();
  assert.match(r.s().error?.reason ?? '', /did not start/); assert.ok(r.peer.closed); assert.equal(r.peer.micOn, false);
  assert.equal(r.closed.length, 1);
  const row = voiceReceipt(r.closed[0]!.session, r.closed[0]!.connectedAt, r.closed[0]!.consent)!;
  assert.equal(row.usd, 0.0125, '15 seconds at $0.05 a minute');
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_session_that_was_never_made_costs_nothing_and_leaves_nothing_to_write_later', sourceRef: 'openaiLiveAdapter.ts meter; brains/realtimeSpend.ts noteRealtimeSession, recoverRealtimeReceipt' }, async () => {
  resetRealtimeSpendForTests();
  const store = memStore(), r = rig({ store, open: async () => { throw new TaiBrokerError('broker', 'No OpenAI key available. Nothing was sent.', 412); } });
  await r.start();
  assert.match(r.s().error?.reason ?? '', /No OpenAI key/); assert.equal(r.closed.length, 0, 'no receipt: no session');
  assert.equal(r.s().spend.estimateUsd ?? 0, 0, 'no session was made, so nothing is estimated');
  const rows: Array<{ usd?: number }> = [];
  recoverRealtimeReceipt(row => { rows.push(row as { usd?: number }); }, { store });
  assert.deepEqual(rows.map(x => x.usd).filter(u => (u ?? 0) > 0), [], 'the next start writes no charge for it');
});

/* ───────────── c. turns ───────────── */
const talk = async (o: Parameters<typeof rig>[0] = {}) => { const r = rig(o); await r.start(); return r; };
await provesAsync({ ...C, id: 'v68813.s5.live.his_words_then_hers_two_pieces_join_and_two_quiet_seconds_end_her_reply', sourceRef: 'openaiLiveTurns.ts' }, async () => {
  const r = await talk();
  r.he('What time', 0, 400); r.he(' is it?', 400, 800);
  assert.deepEqual(r.users().map(u => [u.text, u.status]), [['What time is it?', 'partial']]);
  r.she('It is', 1400, 1600);
  assert.deepEqual(r.users().map(u => [u.text, u.status, u.source]), [['What time is it?', 'final', 'openai-transcribed']]);
  r.she(' nine.', 1600, 1800);
  assert.deepEqual(r.hers().map(a => [a.generatedText, a.delivery, a.source]), [['It is nine.', 'playing', 'openai-live']]);
  r.timers.advance(2199); assert.equal(r.hers()[0]!.delivery, 'playing');
  r.timers.advance(1);
  assert.deepEqual([r.hers()[0]!.delivery, r.hers()[0]!.heardText], ['heard', 'It is nine.']);
  assert.ok(r.s().turns[0]!.role === 'user' && r.s().turns[1]!.role === 'assistant', 'his, then hers');
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_late_piece_of_his_revises_the_turn_she_is_answering', sourceRef: 'openaiLiveTurns.ts heard' }, async () => {
  const r = await talk();
  r.he('Remind me', 0, 400); r.she('Sure', 1000, 1200); r.he(' on Friday', 450, 900);
  assert.deepEqual(r.users().map(u => [u.text, u.status]), [['Remind me on Friday', 'final']]);
  assert.ok(r.users()[0]!.revisions >= 1);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.he_speaks_over_her_and_she_stops_so_her_turn_is_interrupted_and_his_follows', sourceRef: 'openaiLiveTurns.ts giveHim' }, async () => {
  const r = await talk();
  r.he('Tell me a story', 0, 400); r.she('Once upon a time', 1000, 2000);
  r.he('No, the weather', 1800, 2600);
  r.timers.advance(1299); assert.equal(r.users().length, 1, 'held until it is known whether she stopped');
  r.timers.advance(2);
  assert.deepEqual([r.hers()[0]!.delivery, r.hers()[0]!.heardText], ['interrupted', 'Once upon a time']);
  assert.deepEqual(r.users().map(u => u.text), ['Tell me a story', 'No, the weather']);
  r.she('Sunny.', 3200, 3600);
  assert.equal(r.users()[1]!.status, 'final'); assert.equal(r.hers().length, 2);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.he_says_mhm_while_she_goes_on_and_it_is_no_turn', sourceRef: 'openaiLiveTurns.ts isNod' }, async () => {
  const r = await talk();
  r.he('Explain it', 0, 400); r.she('First you', 1000, 2000); r.he('mhm', 1800, 1950); r.she(' heat the water.', 2000, 3200);
  r.timers.advance(20_000);
  assert.deepEqual(r.users().map(u => u.text), ['Explain it']);
  assert.deepEqual([r.hers().length, r.hers()[0]!.delivery, r.hers()[0]!.heardText], [1, 'heard', 'First you heat the water.']);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.he_talks_over_her_and_she_goes_on_so_she_is_heard_whole_and_his_words_are_next', sourceRef: 'openaiLiveTurns.ts giveHim' }, async () => {
  const r = await talk();
  r.he('Explain it', 0, 400); r.she('First you', 1000, 2000); r.he('wait, which pan', 1800, 2400);
  r.she(' heat the water', 2000, 3000); r.she(' and add the salt.', 3000, 4200);
  r.timers.advance(10_000);
  assert.deepEqual([r.hers()[0]!.delivery, r.hers()[0]!.heardText], ['heard', 'First you heat the water and add the salt.']);
  assert.deepEqual(r.users().map(u => u.text), ['Explain it', 'wait, which pan']);
  r.she('The big one.', 6000, 6500);
  assert.equal(r.users()[1]!.status, 'final'); assert.equal(r.hers().length, 2);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.stop_mutes_at_once_tells_her_to_stop_and_takes_nothing_more_until_he_speaks_or_types', sourceRef: 'openaiLiveAdapter.ts interrupt, sendText; openaiLiveTurns.ts hush' }, async () => {
  const r = await talk();
  r.he('Read it all', 0, 400); r.she('Chapter one', 1000, 2000);
  let mutedWhenSent: boolean | null = null; const send = r.peer.send;
  r.peer.send = (e: Ev) => { if (e.type === 'session.instructions.append') mutedWhenSent = r.peer.muted; return send(e); };
  const stopping = r.c.interrupt('stop-control');
  assert.equal(r.peer.muted, true, 'muted before anything is awaited');
  await stopping;
  assert.equal(mutedWhenSent, true);
  assert.match(String(r.peer.sent.find(e => e.type === 'session.instructions.append')?.content), /^Stop speaking now/);
  assert.equal(r.hers()[0]!.delivery, 'interrupted');
  r.she(' and then', 2000, 2600);
  assert.equal(r.peer.muted, true); assert.equal(r.hers().length, 1); assert.equal(r.hers()[0]!.generatedText, 'Chapter one');
  r.he('Just the end', 4000, 4600); assert.equal(r.peer.muted, false, 'heard again after he speaks');
  r.she('It ends well.', 5200, 5800); assert.equal(r.hers().length, 2);
  await r.c.interrupt('stop-control'); assert.equal(r.peer.muted, true);
  r.she('more', 5900, 6000); assert.equal(r.hers().length, 2);
  const long = 'x'.repeat(3200), before = r.peer.sent.length;
  const typed = await r.c.submitTyped(long); assert.equal(typed.outcome, 'accepted');
  if (typed.outcome === 'accepted') await typed.done;
  assert.equal(r.peer.muted, false, 'and after he types');
  const out = r.peer.sent.slice(before);
  assert.deepEqual(out.map(e => e.type), [...Array(8).fill('session.thinking.append'), 'session.instructions.append']);   // 3200 bytes in pieces of 450
  assert.equal(out.slice(0, 8).map(e => String(e.content).replace(/^He typed[^:]*: /, '')).join(''), long);
  const turnId = typed.outcome === 'accepted' ? typed.turnId : '';
  assert.deepEqual(out.slice(0, 8).map(e => e.event_id), Array.from({ length: 8 }, (_, i) => `typed-${turnId}-${i}`), 'each piece can be named in a refusal');
  r.she('Yes.', 7000, 7300); assert.equal(r.hers().length, 3);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.stop_keeps_his_open_words', sourceRef: 'openaiLiveAdapter.ts connect (abort), stop' }, async () => {
  const r = await talk();
  r.he('And one more thing', 0, 700);
  await r.c.stop();
  assert.deepEqual(r.users().map(u => [u.text, u.status]), [['And one more thing', 'final']]);
});

/* ───────────── d. tools ───────────── */
const call = (r: ReturnType<typeof rig>, id: string, name: string, args: unknown = {}, d = 'd1') => r.peer.emit({ type: 'response.event', delegation_id: d, event: { type: 'response.output_item.done', item: { type: 'function_call', call_id: id, name, arguments: JSON.stringify(args) } } });
const completed = (r: ReturnType<typeof rig>, d = 'd1', usage?: Record<string, unknown>) => r.peer.emit({ type: 'response.event', delegation_id: d, event: { type: 'response.completed', response: { model: 'gpt-6-luna', ...(usage ? { usage } : {}) } } });
const outputs = (r: ReturnType<typeof rig>) => r.peer.sent.filter(e => e.type === 'response.item.create').map(e => e.item as { type: string; call_id: string; output: unknown });
const goOns = (r: ReturnType<typeof rig>) => r.peer.types().filter(t => t === 'response.create').length;
const done = { ok: true, output: 'RESULT', outcome: 'ran', route: { realtimeTools: [{ name: 'look_up', ok: true, outcome: 'ran', ms: 1 }] } };
const heldTools = () => {
  const calls: Array<{ call: { id: string; name: string; args: unknown }; o: any; finish: () => void }> = [];
  const runTool: OpenaiLiveOptions['runTool'] = (c, o) => new Promise(resolve => { calls.push({ call: c, o, finish: () => resolve(done) }); });
  return { calls, runTool, toolList: () => [decl('look_up'), decl('remember')] };
};
const toolTalk = async (o: Parameters<typeof rig>[0], tools: string[]) => { const r = rig(o); await r.start(tools); return r; };

await provesAsync({ ...C, id: 'v68813.s5.live.a_call_runs_with_the_offered_names_and_his_last_words_and_she_is_asked_to_go_on_once', sourceRef: 'openaiLiveAdapter.ts runCall, goOn' }, async () => {
  for (const order of ['completed-first', 'answered-first']) {
    const h = heldTools(), r = await toolTalk(h, ['look_up', 'remember']);
    r.he('When is high tide', 0, 800);
    r.peer.emit({ type: 'session.delegation.created', delegation: { id: 'del1', target: 'responses' } });
    assert.equal(r.users()[0]!.status, 'final', 'a task handed on settles his sentence');
    call(r, 'c1', 'look_up', { query: 'tides' });
    const c = h.calls[0]!;
    assert.deepEqual([c.call.id, c.call.name, c.call.args, c.o.offered, c.o.text, c.o.turnId], ['c1', 'look_up', { query: 'tides' }, ['look_up', 'remember'], 'When is high tide', r.users()[0]!.id]);
    if (order === 'completed-first') { completed(r); await settle(); assert.equal(goOns(r), 0, 'not while the call runs'); c.finish(); }
    else { c.finish(); await settle(); assert.equal(goOns(r), 0, 'not before the step is complete'); completed(r); }
    await settle();
    assert.deepEqual(outputs(r), [{ type: 'function_call_output', call_id: 'c1', output: 'RESULT' }], order);
    assert.equal(goOns(r), 1, order);
    assert.ok(r.peer.types().indexOf('response.item.create') < r.peer.types().indexOf('response.create'));
    completed(r); await settle(); assert.equal(goOns(r), 1, 'a second completion asks nothing more');
    r.she('High tide is at nine.', 2000, 2600);
    assert.equal((r.hers()[0]!.route as any).realtimeTools[0].name, 'look_up', 'kept on the reply it belongs to');
    await r.c.stop();
  }
});
await provesAsync({ ...C, id: 'v68813.s5.live.two_calls_in_one_step_are_both_answered_before_she_goes_on_once', sourceRef: 'openaiLiveAdapter.ts goOn' }, async () => {
  for (const order of ['completed-between', 'completed-last']) {
    const h = heldTools(), r = await toolTalk(h, ['look_up', 'remember']);
    call(r, 'c1', 'look_up'); call(r, 'c2', 'remember');
    h.calls[1]!.finish(); await settle();
    if (order === 'completed-between') completed(r);
    await settle(); assert.equal(goOns(r), 0, order);
    h.calls[0]!.finish(); await settle();
    if (order === 'completed-last') { assert.equal(goOns(r), 0); completed(r); }
    await settle();
    assert.deepEqual(outputs(r).map(o => o.call_id).sort(), ['c1', 'c2']); assert.equal(goOns(r), 1, order);
    await r.c.stop();
  }
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_real_tool_bridge_runs_a_look_up_and_refuses_a_name_not_offered', sourceRef: 'openaiLiveAdapter.ts runCall; brains/realtimeTools.ts runRealtimeTool' }, async () => {
  const ran: string[] = [];
  const deps = { replay: () => false, desktopOn: () => [], lookUp: async (seat: any, text: string, query: string, again: Record<string, unknown>) => { ran.push(`${query}|${text}`); return { text: await seat.respond(text, { ...again, hostRead: 'High tide is at nine.' }), outcome: 'answered', answered: true }; } } as unknown as DeepToolDeps;
  const r = await toolTalk({ toolList: () => [decl('look_up'), decl('remember')], runTool: (c, o) => runRealtimeTool(c, { ...o, deps }) as never }, ['look_up']);
  r.he('When is high tide', 0, 800);
  r.peer.emit({ type: 'session.delegation.created', delegation: { id: 'del1', target: 'responses' } });
  call(r, 'c1', 'look_up', { query: 'tide times' }); completed(r); await settle();
  assert.deepEqual(ran, ['tide times|When is high tide']);
  assert.match(String(outputs(r)[0]!.output), /High tide is at nine\./);
  call(r, 'c2', 'remember', { fact: 'x' }, 'd2'); completed(r, 'd2'); await settle();
  assert.match(String(outputs(r)[1]!.output), /not one of the tools offered/);
  assert.equal(ran.length, 1); assert.equal(goOns(r), 2);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.with_tools_off_a_handed_on_task_gets_one_answer_and_no_tool_runs', sourceRef: 'openaiLiveAdapter.ts onEvent session.delegation.created' }, async () => {
  let ran = 0;
  const r = await talk({ toolList: () => [], runTool: async () => { ran++; return done; } });
  r.he('Check my calendar', 0, 800);
  r.peer.emit({ type: 'session.delegation.created', delegation: { id: 'del1', target: 'client' } });
  const said = r.peer.sent.filter(e => e.type === 'session.commentary.append');
  assert.equal(said.length, 1); assert.equal(said[0]!.delegation_id, 'del1'); assert.match(String(said[0]!.content), /tools are off/);
  assert.equal(r.users()[0]!.status, 'final'); assert.equal(ran, 0); assert.equal(outputs(r).length, 0);
  call(r, 'c1', 'look_up'); completed(r); await settle();
  assert.equal(ran, 0, 'and a call that came anyway does not run'); assert.match(String(outputs(r)[0]!.output), /no tools are offered/);
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_thirteenth_call_without_a_word_from_him_is_refused', sourceRef: 'openaiLiveAdapter.ts LIVE_CALLS_A_TURN' }, async () => {
  let ran = 0;
  const r = await toolTalk({ toolList: () => [decl('look_up')], runTool: async () => { ran++; return done; } }, ['look_up']);
  r.he('Dig', 0, 300);
  for (let i = 1; i <= 13; i++) { call(r, `c${i}`, 'look_up', {}, `d${i}`); completed(r, `d${i}`); await settle(); }
  assert.equal(ran, 12); assert.match(String(outputs(r)[12]!.output), /too many steps/);
  r.she('Here.', 1000, 1200); r.timers.advance(5000); r.he('Again', 9000, 9300); r.she('Ok.', 9900, 10_000);
  call(r, 'c14', 'look_up', {}, 'd14'); await settle();
  assert.equal(ran, 13, 'his words start the count again');
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_call_still_running_at_stop_is_aborted_and_never_answered', sourceRef: 'openaiLiveAdapter.ts quiet, runCall' }, async () => {
  const h = heldTools(), r = await toolTalk(h, ['look_up']);
  call(r, 'c1', 'look_up');
  await r.c.stop();
  assert.equal(h.calls[0]!.o.signal.aborted, true);
  h.calls[0]!.finish(); completed(r); await settle();
  assert.equal(outputs(r).length, 0); assert.equal(goOns(r), 0);
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_look_sends_the_photo_inside_the_result_within_one_message_and_discards_it_once', sourceRef: 'openaiLiveAdapter.ts runCall (look)' }, async () => {
  for (const max of [64 * 1024, 16 * 1024, 'none'] as const) {
    let discarded = 0, room = 0;
    const r = await toolTalk({ peerOpts: { max: max === 'none' ? 64 * 1024 : max }, toolList: () => [decl('look_camera')], runTool: (c, o) => runRealtimeTool(c, o) as never,
      look: async () => ({ ok: true, picture: { mimeType: 'image/jpeg', data: 'A'.repeat(200_000), bytes: 150_000 }, discard: async () => { discarded++; } }),
      fit: async (uri, bytes) => { assert.ok(uri.startsWith('data:image/jpeg;base64,AAAA')); room = bytes; return max === 'none' ? null : { base64: 'B'.repeat(Math.floor(bytes / 3) * 4), mime: 'image/jpeg' }; } }, ['look_camera']);
    call(r, 'c1', 'look_camera', { what: 'the mug' }); completed(r); await settle();
    const out = outputs(r); assert.equal(out.length, 1); assert.equal(discarded, 1, String(max)); assert.equal(goOns(r), 1);
    if (max === 'none') { assert.equal(typeof out[0]!.output, 'string'); assert.match(String(out[0]!.output), /could not send it/); }
    else {
      const parts = out[0]!.output as Array<{ type: string; image_url?: string }>;
      assert.deepEqual(parts.map(p => p.type), ['input_text', 'input_image']);
      assert.ok(parts[1]!.image_url!.startsWith('data:image/jpeg;base64,BBBB'));
      assert.ok(room > 0 && room < max);
      assert.ok(JSON.stringify(r.peer.sent.find(e => e.type === 'response.item.create')).length <= max, 'the whole message fits');
    }
    await r.c.stop();
  }
});

/* ───────────── e. money ───────────── */
proves({ ...C, id: 'v68813.s5.live.session_time_is_billed_by_the_second_at_three_rates_with_15_seconds_at_least', sourceRef: 'openai-live-wire.mjs openaiLiveSeconds, openaiLiveTimeUsd' }, () => {
  const rates = openaiLiveRates()!;
  assert.deepEqual(openaiLiveSeconds({}), { seconds: 15, standby: 0 });
  assert.equal(openaiLiveSeconds({ elapsedMs: 1000 }).seconds, 15);
  assert.equal(openaiLiveSeconds({ elapsedMs: 15_001 }).seconds, 16);
  assert.equal(openaiLiveSeconds({ elapsedMs: 20_000, reported: { seconds: 40 } }).seconds, 40);
  assert.equal(openaiLiveSeconds({ elapsedMs: 50_000, reported: { seconds: 40 } }).seconds, 50);
  assert.equal(openaiLiveSeconds({ elapsedMs: 60_000, pausedMs: 20_500 }).standby, 20);
  assert.equal(openaiLiveSeconds({ elapsedMs: 60_000, pausedMs: 20_500, reported: { paused_seconds: 30 } }).standby, 30);
  assert.equal(openaiLiveTimeUsd({ seconds: 60 }, rates), 0.05);
  assert.equal(openaiLiveTimeUsd({ seconds: 60, video: 60 }, rates), 0.07);
  assert.equal(openaiLiveTimeUsd({ seconds: 60, standby: 60 }, rates), 0.02);
  assert.equal(openaiLiveTimeUsd({ seconds: 120, standby: 60, video: 30 }, rates), 0.08);
  assert.equal(openaiLiveTimeUsd({ seconds: 15 }, rates), 0.0125);
});
proves({ ...C, id: 'v68813.s5.live.the_tool_models_tokens_are_priced_with_cached_and_long_context_and_an_unknown_model_is_null', sourceRef: 'openaiLiveAdapter.ts helperUsd' }, () => {
  const near = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-12, `${a} != ${b}`);
  near(helperUsd('gpt-6-luna', { input_tokens: 1000, output_tokens: 200 }), (1000 * 0.10 + 200 * 0.50) / 1e6);
  near(helperUsd('gpt-6-luna', { input_tokens: 1000, output_tokens: 200, input_tokens_details: { cached_tokens: 400 } }), (600 * 0.10 + 400 * 0.01 + 200 * 0.50) / 1e6);
  near(helperUsd('gpt-6-luna', { input_tokens: 300_000, output_tokens: 1000, input_tokens_details: { cached_tokens: 100_000 } }), (200_000 * 0.20 + 100_000 * 0.02 + 1000 * 0.75) / 1e6);
  assert.equal(helperUsd('gpt-made-up', { input_tokens: 1, output_tokens: 1 }), null);
  assert.equal(helperUsd('gpt-6-luna', { input_tokens: 1 }), null);
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_running_spend_and_the_receipt_count_seconds_and_tool_tokens_and_say_gpt_live', sourceRef: 'sessionController.ts spendBasis; openaiLiveAdapter.ts meter; voiceReceipt.ts; brains/realtimeSpend.ts' }, async () => {
  resetRealtimeSpendForTests();
  const h = heldTools(), r = await toolTalk(h, ['look_up']);
  r.clock.t += 30_000; r.c.tickMeter();
  assert.deepEqual([r.s().spend.kind, r.s().spend.estimateUsd, r.s().spend.toolChargesUsd, r.s().spend.confidence], ['openai-live-minute', 0.025, 0, 'derived']);
  completed(r, 'd1', { input_tokens: 100_000, output_tokens: 10_000 });
  r.c.tickMeter();
  assert.deepEqual([r.s().spend.estimateUsd, r.s().spend.toolChargesUsd], [0.04, 0.015]);
  const l = liveSpendOf(r.s(), r.clock.t)!;
  assert.deepEqual([l.label, l.provider, l.usd, l.model], ['GPT Live', 'gpt', 0.04, 'gpt-live-1.2']);
  const chip = realtimeChipOf(l, null, () => 0)!;
  assert.deepEqual([chip.provider, chip.label], ['gpt', 'GPT Live']); assert.match(chip.words, /^GPT Live ≈ \$0\.04/);
  assert.deepEqual([realtimeChipOf(null, 'openai-live', () => 1)!.provider, realtimeChipOf(null, 'openai-live', () => 1)!.words], ['gpt', 'GPT Live ≈ $1.00 today']);
  // a pause is standby, at its own rate
  r.peer.emit({ type: 'session.paused' }); r.clock.t += 60_000; r.peer.emit({ type: 'session.resumed' }); r.c.tickMeter();
  assert.equal(r.s().spend.estimateUsd, 0.06);
  // the provider's higher count wins
  r.peer.emit({ type: 'session.usage.updated', usage: { seconds: 150, paused_seconds: 60 } }); r.c.tickMeter();
  assert.equal(r.s().spend.estimateUsd, 0.11);
  await r.c.stop();
  const x = r.closed[0]!, row = voiceReceipt(x.session, x.connectedAt, x.consent)!;
  assert.deepEqual([row.provider, row.model, row.operation, row.usd], ['gpt', 'gpt-live-1.2', 'voice-session', x.session.spend.estimateUsd]);
  assert.match(String(row.note), /look_up/);
  const store = memStore(), now = 5_000_000;
  addRealtimeToday('openai-live', row.usd, { now, store }); addRealtimeToday('openai-live', row.usd, { now, store });
  assert.equal(realtimeToday('openai-live', { now, store }), 0.22);
  closeRealtimeSession({ store });
});
proves({ ...C, id: 'v68813.s5.live.grok_and_gemini_still_say_their_own_name_and_provider', sourceRef: 'brains/realtimeSpend.ts' }, () => {
  const s = (mode: string) => ({ sessionId: 's', mode, state: 'listening', startedAt: 1, providerUsage: [], spend: { estimateUsd: 0.5, elapsedMs: 1 } }) as unknown as TaiSessionV1;
  for (const [mode, label, provider] of [['xai-realtime', 'Grok Realtime', 'xai'], ['gemini-live-paid', 'Gemini Live', 'gemini'], ['gemini-live-free', 'Gemini Live', 'gemini'], ['openai-live', 'GPT Live', 'gpt']] as const) {
    const l = liveSpendOf(s(mode), 2)!; assert.deepEqual([l.label, l.provider], [label, provider]);
    const chip = realtimeChipOf(null, mode, () => 0)!; assert.deepEqual([chip.label, chip.provider], [label, provider]);
  }
});

/* ───────────── i. the review's findings ───────────── */
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r; }); return { wait, open }; };
/** A rig whose connection opens only when let: nothing can be sent before that, as with the real channel. */
const connecting = () => {
  const r = rig({ connectTimeoutMs: 1000 }), g = gate(), accept = r.peer.accept, send = r.peer.send;
  let up = false;
  r.peer.accept = async (a: string) => { await g.wait; up = true; return accept(a); };
  r.peer.send = (e: Ev) => (up ? send(e) : false);
  return { r, open: g.open };
};

await provesAsync({ ...C, id: 'v68813.s5.live.words_typed_while_the_connection_opens_wait_for_it_and_arrive', sourceRef: 'openaiLiveAdapter.ts sendText, connect (opening)' }, async () => {
  const { r, open } = connecting();
  const starting = r.c.start('openai-live', { consent: consent() });
  await settle();
  const typed = await r.c.submitTyped('Hello there'); assert.equal(typed.outcome, 'accepted');
  await settle();
  assert.equal(r.s().error?.reason, undefined, 'no error while it waits');
  open(); await starting; if (typed.outcome === 'accepted') await typed.done;
  assert.equal(r.s().state, 'listening'); assert.ok(r.peer.micOn);
  assert.deepEqual(r.peer.sent.filter(e => e.type === 'session.thinking.append').map(e => e.content), ['He typed: Hello there']);
  assert.equal(r.peer.types().at(-1), 'session.instructions.append');
  await r.c.stop();
});
await provesAsync({ ...C, id: 'v68813.s5.live.typed_words_that_cannot_be_sent_end_the_session_and_leave_no_microphone_open', sourceRef: 'openaiLiveAdapter.ts sendText, fail' }, async () => {
  const r = await talk(), send = r.peer.send;
  r.peer.send = (e: Ev) => (e.type === 'session.thinking.append' ? false : send(e));
  const typed = await r.c.submitTyped('Lost words'); if (typed.outcome === 'accepted') await typed.done;
  await settle();
  assert.equal(r.s().state, 'stopped'); assert.match(r.s().error!.reason, /could not be given your typed words/);
  assert.ok(r.peer.closed); assert.equal(r.peer.micOn, false); assert.equal(r.closed.length, 1);
});

const question = async () => {
  const r = await talk();
  r.he('Find it', 0, 400); r.she('Should I look up the tides too?', 1000, 5000); r.he('Yes.', 5200, 5500);
  return r;
};
await provesAsync({ ...C, id: 'v68813.s5.live.a_yes_said_just_after_her_question_is_his_turn_when_she_answers_stops_or_ends', sourceRef: 'openaiLiveTurns.ts spoke, hush, end' }, async () => {
  const r = await question();
  r.she('High tide is at nine.', 6200, 7000);
  assert.deepEqual(r.users().map(u => u.text), ['Find it', 'Yes.']);
  assert.deepEqual(r.hers().map(a => a.generatedText), ['Should I look up the tides too?', 'High tide is at nine.']);
  await r.c.stop();
  for (const how of ['interrupt', 'stop'] as const) {
    const q = await question();
    if (how === 'interrupt') await q.c.interrupt('stop-control'); else await q.c.stop();
    assert.deepEqual(q.users().map(u => u.text), ['Find it', 'Yes.'], how);
    await q.c.stop();
  }
  // a nod said while she was still talking is still no turn when the session ends
  const n = await talk();
  n.he('Explain it', 0, 400); n.she('First you', 1000, 2000); n.he('mhm', 1800, 1950);
  await n.c.stop();
  assert.deepEqual(n.users().map(u => u.text), ['Explain it']);
});

const answered = async () => {
  const r = await talk();
  r.he('What time is it?', 0, 400); r.she('Nine.', 1000, 2000); r.timers.advance(10_000);
  return r;
};
await provesAsync({ ...C, id: 'v68813.s5.live.a_new_question_arriving_after_her_first_words_is_its_own_turn', sourceRef: 'openaiLiveTurns.ts heard (answering)' }, async () => {
  const r = await answered();
  r.she('Rain all', 10_600, 11_000);
  r.he('And the weather', 9000, 9800); r.he(' tomorrow?', 9800, 10_400);
  assert.deepEqual(r.users().map(u => u.text), ['What time is it?', 'And the weather tomorrow?']);
  assert.equal(r.users()[1]!.status, 'final');
  await r.c.stop();
  // they started together: his words run past her start
  const t = await answered();
  t.she('Rain all', 10_600, 11_000); t.he('Call Sam tomorrow', 10_500, 11_500);
  assert.equal(t.users()[0]!.text, 'What time is it?');
  t.timers.advance(10_000);
  assert.deepEqual(t.users().map(u => u.text), ['What time is it?', 'Call Sam tomorrow']);
  await t.c.stop();
});

await provesAsync({ ...C, id: 'v68813.s5.live.a_tool_asked_while_her_reply_settles_gets_his_new_sentence', sourceRef: 'openaiLiveTurns.ts settle' }, async () => {
  for (const [words, start, end, want] of [['Look up the tides for today', 3300, 6300, 'Look up the tides for today'], ['mhm', 2000, 2200, 'Good morning']] as const) {
    const h = heldTools(), r = await toolTalk(h, ['look_up']);
    r.he('Good morning', 0, 400); r.she('Morning to you.', 1000, 3000); r.he(words, start, end);
    r.peer.emit({ type: 'session.delegation.created', delegation: { id: 'del1', target: 'responses' } });
    call(r, 'c1', 'look_up');
    const said = r.users().find(u => u.text === want)!;
    assert.deepEqual([h.calls[0]!.o.text, h.calls[0]!.o.turnId], [want, said.id]);
    h.calls[0]!.finish(); await r.c.stop();
  }
});

await provesAsync({ ...C, id: 'v68813.s5.live.stop_while_the_launcher_is_still_asking_leaves_one_receipt_for_15_seconds', sourceRef: 'openaiLiveAdapter.ts connect (abort, made)' }, async () => {
  const asked = gate();
  const r = rig({ open: (_ask, signal) => new Promise((_, reject) => { asked.open(); signal.addEventListener('abort', () => reject(new DOMException('a', 'AbortError'))); }) });
  const starting = r.c.start('openai-live', { consent: consent() }).catch(() => undefined);
  await asked.wait;
  await r.c.stop(); await starting; await settle();
  assert.equal(r.s().state, 'stopped'); assert.equal(r.closed.length, 1);
  assert.equal(voiceReceipt(r.closed[0]!.session, r.closed[0]!.connectedAt, r.closed[0]!.consent)!.usd, 0.0125);
  // Stop before anything was asked: nothing is owed
  const early = rig(), offering = gate(), offer = gate(), real = early.peer.offer;
  early.peer.offer = async () => { offering.open(); await offer.wait; return real(); };
  const second = early.c.start('openai-live', { consent: consent() }).catch(() => undefined);
  await offering.wait;
  const stopping = early.c.stop(); offer.open(); await stopping; await second; await settle();
  assert.deepEqual([early.asks.length, early.closed.length], [0, 0]);
});
await provesAsync({ ...C, id: 'v68813.s5.live.an_answer_that_says_a_session_may_exist_leaves_a_receipt', sourceRef: 'openaiLiveAdapter.ts launcherLiveSession, connect (maybeMade)' }, async () => {
  for (const [kind, maybeMade, receipts] of [['transport', true, 1], ['malformed', true, 1], ['transport', false, 0]] as const) {
    const r = rig({ open: launcherLiveSession(() => 'k', (async () => Response.json({ kind, error: 'why', ...(maybeMade ? { maybeMade } : {}) }, { status: 502 })) as typeof fetch) });
    await r.start(); await settle();
    assert.equal(r.s().error?.reason, 'why'); assert.equal(r.closed.length, receipts, `${kind} ${maybeMade}`);
    if (receipts) assert.equal(voiceReceipt(r.closed[0]!.session, r.closed[0]!.connectedAt, r.closed[0]!.consent)!.usd, 0.0125);
  }
});

await provesAsync({ ...C, id: 'v68813.s5.live.a_granted_microphone_that_cannot_be_joined_is_stopped', sourceRef: 'openaiLivePeer.ts microphoneOn' }, async () => {
  const g = globalThis as any, before = { AudioContext: g.AudioContext, RTCPeerConnection: g.RTCPeerConnection };
  const resumes: Array<{ reject: (e: Error) => void }> = [];
  g.AudioContext = class { state = 'suspended'; createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}], getTracks: () => [] } }; } resume() { return new Promise<void>((_, reject) => { resumes.push({ reject }); }); } close() { return Promise.resolve(); } };
  g.RTCPeerConnection = class { localDescription = { sdp: SDP }; addTrack() {} createDataChannel() { return { readyState: 'connecting', close() {} }; } async createOffer() { return {}; } async setLocalDescription() {} close() {} };
  try {
    for (const how of ['resume-rejects', 'stopped'] as const) {
      let stopped = 0; resumes.length = 0;
      const track = { onended: null, stop: () => { stopped++; } }, stream = { getTracks: () => [track], getAudioTracks: () => [track] };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => stream } });
      const peer = createLivePeer('oai-events'), stop = new AbortController();
      await peer.offer();
      const answer = peer.microphoneOn({ signal: stop.signal });
      await settle(); assert.equal(resumes.length, 2, 'granted, and waiting for the sound device'); assert.equal(stopped, 0);
      if (how === 'stopped') stop.abort(); else resumes[1]!.reject(new Error('no sound device'));
      assert.equal(await answer, 'unavailable', how);
      assert.equal(stopped, 1, how);
      peer.close();
    }
  } finally { Object.assign(g, before); delete (navigator as any).mediaDevices; }
});

proves({ ...C, id: 'v68813.s5.live.typed_text_is_cut_into_pieces_of_450_bytes_at_most_and_nothing_is_lost', sourceRef: 'openai-live-wire.mjs openaiLivePieces' }, () => {
  assert.equal(OPENAI_LIVE_APPEND_BYTES, 450);
  const bytes = (x: string) => new TextEncoder().encode(x).length;
  const texts = ['The quick brown fox jumps over the lazy dog. '.repeat(60), 'id,name,value\n1042,made-up,0.5531\n'.repeat(80), '今日は潮の時間を調べてください。'.repeat(60), '🌊🐚👩‍👩‍👧 '.repeat(90), `${'a'.repeat(449)}🌊`];
  for (const text of texts) {
    const parts = openaiLivePieces(text);
    assert.equal(parts.join(''), text);
    for (const part of parts) assert.ok(bytes(part) <= 450 && part.length > 0 && !/^[\udc00-\udfff]|[\ud800-\udbff]$/.test(part), `${bytes(part)} bytes of ${text.slice(0, 12)}`);
    assert.ok(parts.length <= Math.ceil(bytes(text) / 420), 'pieces are filled');
  }
  assert.deepEqual(openaiLivePieces(''), []);
});
await provesAsync({ ...C, id: 'v68813.s5.live.what_a_refused_command_lost_is_said', sourceRef: 'openaiLiveAdapter.ts onEvent error' }, async () => {
  const r = await talk(), before = r.peer.sent.length;
  r.peer.emit({ type: 'error', error: { type: 'invalid_request_error', client_event_id: 'typed-t1-0', message: 'too long' } });
  const told = r.peer.sent.slice(before);
  assert.deepEqual(told.map(e => e.type), ['session.instructions.append']); assert.match(String(told[0]!.content), /typed did not reach you/);
  r.peer.emit({ type: 'error', error: { type: 'invalid_request_error', client_event_id: 'answer-c7', message: 'too big' } });
  const words = r.peer.sent.slice(before + 1);
  assert.deepEqual(words.map(e => e.type), ['response.item.create', 'response.create']);
  assert.deepEqual(words[0]!.item, { type: 'function_call_output', call_id: 'c7', output: 'LocAI has the result but could not hand it to you. Say so.' });
  r.peer.emit({ type: 'error', error: { type: 'invalid_request_error', client_event_id: String(words[0]!.event_id) } });
  assert.equal(r.peer.sent.length, before + 3, 'a refusal of those words asks nothing again');
  assert.equal(r.s().state, 'listening'); assert.equal(r.adapter().unexpected.length, 3);
  await r.c.stop();
});

proves({ ...C, id: 'v68813.s5.live.the_reaction_log_names_the_company_that_got_his_voice', sourceRef: 'TaiCompanion.tsx reactionForEvent, voiceLabel; testLabBridge.ts testLabFactFor' }, () => {
  for (const [mode, source, want] of [['openai-live', 'openai-transcribed', 'GPT Live: transcribed by OpenAI'], ['gemini-live-paid', 'gemini-transcribed', 'Gemini Live: transcribed by Google'],
    ['gemini-live-free', 'gemini-transcribed', 'Gemini Live: transcribed by Google'], ['xai-realtime', 'xai-transcribed', 'Grok voice: transcribed by xAI']] as const) {
    const facts = testLabFactFor({ type: 'user.final', epoch: 1, at: 1, turnId: 'u1', text: 'hello there', source } as never, { sessionId: 's', mode, state: 'listening' } as never, { state: 'listening' });
    assert.equal(facts.length, 1);
    assert.equal(reactionForEvent(facts[0]!)!.cause, `${want} “hello there”`);
  }
});
proves({ ...C, id: 'v68813.s5.live.the_spend_line_and_the_receipt_note_say_what_the_total_holds', sourceRef: 'TaiConversation.tsx [data-tai-spend]; voiceReceipt.ts' }, () => {
  const session = (mode: 'openai-live' | 'xai-realtime', kind: string) => { const s = newTaiSession({ sessionId: 's1', mode, at: 1 });
    return { ...s, state: 'listening' as const, spend: { ...s.spend, kind: kind as never, estimateUsd: 0.04, elapsedMs: 40_000, capMs: 120_000, ratePerMinuteUsd: 0.05, toolsEnabled: [] } }; };
  const line = (s: TaiSessionV1) => /<p class="tai-spend"[^>]*>(.*?)<\/p>/.exec(renderToStaticMarkup(createElement(TaiConversation, { session: s, transports: [], preferredMode: s.mode, voices: {}, voiceIds: {}, composer: null,
    onSelectMode: () => {}, onVoice: () => {}, onLoadVoices: () => {}, onStart: () => {}, onStop: () => {}, onInterrupt: () => {} })))?.[1] ?? '';
  const gpt = line(session('openai-live', 'openai-live-minute')), grok = line(session('xai-realtime', 'xai-realtime-minute'));
  assert.match(gpt, /so far \(session time, 15 seconds at least, and its tool model’s tokens; an estimate, not an invoice\)/); assert.ok(!/base/.test(gpt), gpt);
  assert.match(grok, /base \(derived from elapsed time, not an invoice\)/);
  const note = (s: TaiSessionV1) => String(voiceReceipt(s, 1, consent())!.note);
  assert.ok(note(session('openai-live', 'openai-live-minute')).startsWith('Derived charge: session time, 15 seconds at least, and its tool model\'s tokens; not settled provider usage or invoice. '));
  assert.ok(note(session('xai-realtime', 'xai-realtime-minute')).startsWith('Derived base charge; not settled provider usage or invoice. '));
});
proves({ ...C, id: 'v68813.s5.live.a_starred_gpt_live_reply_is_kept_as_realtime', sourceRef: 'teacher/favorites.ts saidByOf' }, () => {
  for (const mode of ['openai-live', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid']) assert.equal(saidByOf(undefined, mode), 'realtime', mode);
  assert.equal(saidByOf(undefined, 'qwen-text'), 'other');
});

await provesAsync({ ...C, id: 'v68813.s5.live.a_nod_wholly_under_her_words_is_no_turn_when_she_pauses_and_goes_on', sourceRef: 'openaiLiveTurns.ts spoke (nod by where it lay)' }, async () => {
  for (const nod of ['mhm', 'Okay']) {
    const h = heldTools(), r = await toolTalk(h, ['look_up']);
    r.he('Look up the tides for tomorrow', 0, 400); r.she('Sure, let me look that up for you.', 1000, 3000); r.he(nod, 2300, 2500);
    r.she(' It takes a moment.', 3650, 4500);   // 650 ms after her last words
    assert.deepEqual(r.users().map(u => u.text), ['Look up the tides for tomorrow'], nod);
    assert.deepEqual(r.hers().map(a => [a.generatedText, a.delivery]), [['Sure, let me look that up for you. It takes a moment.', 'playing']], nod);
    r.peer.emit({ type: 'session.delegation.created', delegation: { id: 'del1', target: 'responses' } });
    call(r, 'c1', 'look_up');
    assert.deepEqual([h.calls[0]!.o.text, h.calls[0]!.o.turnId], ['Look up the tides for tomorrow', r.users()[0]!.id], nod);
    h.calls[0]!.finish(); r.timers.advance(20_000);
    assert.equal(r.users().length, 1, nod);
    await r.c.stop();
  }
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_yes_said_after_all_her_words_is_kept_though_her_last_piece_arrives_after_it', sourceRef: 'openaiLiveTurns.ts spoke (end > over.start)' }, async () => {
  const r = await talk();
  r.he('Find it', 0, 400); r.she('Should I look up', 1000, 2000);
  r.he('Yes', 2400, 2450);
  r.she(' the tides too?', 2000, 2300);   // said before his Yes, and arrives after it
  assert.equal(r.users().length, 1, 'held while her reply is open');
  r.timers.advance(10_000);
  assert.deepEqual(r.users().map(u => u.text), ['Find it', 'Yes']);
  assert.deepEqual(r.hers().map(a => [a.generatedText, a.delivery]), [['Should I look up the tides too?', 'heard']]);
  await r.c.stop();
});

/* ───────────── f. Zero-egress and the switches ───────────── */
const asked: Array<{ url: string; body: string }> = [];
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url; asked.push({ url, body: String(init?.body ?? '') });
  if (url === '/launcher/tai/openai/live-session') return Response.json({ kind: 'ok', sessionId: 'live_h', sdp: 'v=0 answer' });
  return Response.json({});
}) as typeof fetch;
const webrtc = { made: 0, closed: 0, sent: [] as Ev[] };
(globalThis as any).AudioContext = class { state = 'running'; createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}], getTracks: () => [] } }; } resume() { return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); } };
(globalThis as any).RTCPeerConnection = class {
  connectionState = 'new'; localDescription = { sdp: SDP }; sctp = null; channel: any; onconnectionstatechange: (() => void) | null = null;
  constructor() { webrtc.made++; }
  addTrack() {}
  createDataChannel(name: string) { assert.equal(name, 'oai-events'); this.channel = { readyState: 'connecting', send: (s: string) => { webrtc.sent.push(JSON.parse(s)); }, close: () => {} }; return this.channel; }
  async createOffer() { return {}; } async setLocalDescription() {}
  async setRemoteDescription() { setImmediate(() => { this.connectionState = 'connected'; this.channel.readyState = 'open'; this.channel.onopen?.(); this.onconnectionstatechange?.(); this.channel.onmessage?.({ data: JSON.stringify({ type: 'session.started', session: {} }) }); }); }
  close() { webrtc.closed++; }
};
localStorage.setItem('grok-studio-openai-key', 'sk-made-up-host');
const routes = () => asked.filter(a => /tai\/openai|api\.openai\.com/.test(a.url));

await provesAsync({ ...C, id: 'v68813.s5.live.a_start_is_refused_under_zero_egress_or_with_cloud_voices_off_and_nothing_is_asked', sourceRef: 'host.ts createTaiController (egressBlocked, isCloudVoice)' }, async () => {
  for (const [zeroEgress, voices, why] of [[true, true, /Zero-egress/], [false, false, /[Cc]loud voice/]] as const) {
    saveCloudPrefs({ zeroEgress }); saveRealtimePrefs({ voices });
    const c = createTaiController({}); asked.length = 0;
    await assert.rejects(() => c.start('openai-live', { consent: consent(), capture: false }), why);
    assert.equal(routes().length, 0); assert.equal(webrtc.made, 0);
  }
  saveCloudPrefs({ zeroEgress: false });
});
await provesAsync({ ...C, id: 'v68813.s5.live.the_saved_eagerness_reaches_the_ask_and_turning_zero_egress_on_ends_it_without_a_goodbye', sourceRef: 'host.ts openai-live factory, endCloudVoiceOnZeroEgress; openaiLiveAdapter.ts stop' }, async () => {
  saveCloudPrefs({ zeroEgress: false }); saveRealtimePrefs({ voices: true }); saveModelSection('openaiLive', { speechEagerness: 'low' });
  const c = createTaiController({}); asked.length = 0; webrtc.sent.length = 0;
  await c.start('openai-live', { consent: consent(), capture: false });
  assert.equal(c.getSnapshot().error?.reason, undefined);
  assert.equal(c.getSnapshot().state, 'listening');
  const body = JSON.parse(routes().find(a => a.url.endsWith('live-session'))!.body);
  assert.deepEqual([body.eagerness, body.voice, body.apiKey], ['low', 'marin', 'sk-made-up-host']);
  const closedBefore = webrtc.closed;
  saveCloudPrefs({ zeroEgress: true }); await settle(); await c.stop();
  assert.equal(c.getSnapshot().state, 'stopped');
  assert.equal(webrtc.closed, closedBefore + 1, 'the connection is closed');
  assert.ok(!webrtc.sent.some(e => e.type === 'session.close'), 'nothing more is sent');
  saveCloudPrefs({ zeroEgress: false }); restoreSectionDefaults('openaiLive');
  assert.equal(DEFAULT_VALUES.openaiLive.speechEagerness, 'medium');
});
await provesAsync({ ...C, id: 'v68813.s5.live.zero_egress_while_the_microphone_prompt_is_open_cuts_with_no_goodbye', sourceRef: 'host.ts openai-live factory (cloudBlocked); openaiLiveAdapter.ts stop' }, async () => {
  saveCloudPrefs({ zeroEgress: false }); saveRealtimePrefs({ voices: true });
  const prompt = gate();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => { prompt.open(); return new Promise(() => {}); } } });
  try {
    const c = createTaiController({}); webrtc.sent.length = 0;
    const starting = c.start('openai-live', { consent: consent() }).catch(() => undefined);
    await prompt.wait;
    const closedBefore = webrtc.closed;
    saveCloudPrefs({ zeroEgress: true }); await settle(); await c.stop(); await starting;
    assert.equal(webrtc.closed, closedBefore + 1);
    assert.deepEqual(webrtc.sent.filter(e => e.type === 'session.close'), []);
  } finally { delete (navigator as any).mediaDevices; saveCloudPrefs({ zeroEgress: false }); }
});
await provesAsync({ ...C, id: 'v68813.s5.live.end_cloud_voice_on_zero_egress_ends_this_voice_with_its_reason', sourceRef: 'host.ts endCloudVoiceOnZeroEgress' }, async () => {
  saveCloudPrefs({ zeroEgress: false });
  const r = await talk(); const reasons: string[] = [];
  const off = endCloudVoiceOnZeroEgress({ getSnapshot: r.c.getSnapshot, stop: (why?: string) => { reasons.push(why!); return r.c.stop(why); } });
  saveCloudPrefs({ zeroEgress: true }); await settle(); off(); saveCloudPrefs({ zeroEgress: false });
  assert.deepEqual(reasons, [ZERO_EGRESS_STOP]); assert.equal(r.s().state, 'stopped'); assert.ok(r.peer.closed);
  assert.ok(!r.peer.types().includes('session.close'));
});
await provesAsync({ ...C, id: 'v68813.s5.live.an_ordinary_stop_says_session_close_and_waits_for_the_answer_at_most_the_wait', sourceRef: 'openaiLiveAdapter.ts stop' }, async () => {
  for (const answerClose of [true, false]) {
    const r = rig({ peerOpts: { answerClose }, closeWaitMs: answerClose ? 2000 : 30 });
    await r.start();
    let closedAtSend: boolean | null = null; const send = r.peer.send;
    r.peer.send = (e: Ev) => { if (e.type === 'session.close') closedAtSend = r.peer.closed; return send(e); };
    const before = performance.now(); await r.c.stop(); const took = performance.now() - before;
    assert.equal(closedAtSend, false, 'sent while the connection is open'); assert.ok(r.peer.closed);
    assert.ok(answerClose ? took < 1000 : took >= 25 && took < 1000, `answered=${answerClose} took ${took} ms`);
  }
});

/* ───────────── g. settings and words ───────────── */
await provesAsync({ ...C, id: 'v68813.s5.live.the_composer_record_carries_the_card_and_its_eagerness_and_the_card_follows_the_switches', sourceRef: 'link/composerContract.ts; modelConfig.ts liveCardFor; realtimeVoices.ts; senses/look.ts; sessionProtocol.ts egressWords' }, async () => {
  const card = (composerPayload({ date: '2026-12-25' }) as any).brains.cards.find((c: any) => c.id === 'openai-live');
  assert.ok(card); assert.equal(card.title, 'GPT Live'); assert.match(card.egress, /OpenAI/);
  const [setting] = card.settings.openaiLive;
  assert.deepEqual([setting.key, setting.kind, setting.start, setting.options.map((o: any) => o.value)], ['speechEagerness', 'choice', 'medium', ['low', 'medium', 'high']]);
  assert.ok((await composerContract({ date: '2026-12-25' })).contract.length > 0);
  const base = MODEL_CARDS.find(c => c.id === 'openai-live')!;
  assert.equal(base.model, 'gpt-live-1.2');
  const view = (tools: boolean, look: boolean) => { const c = liveCardFor(base, DEFAULT_VALUES, { tools, look }); return [c.tools[0]!.value, c.facts.find(f => f.label === 'Images and video')!.value]; };
  assert.deepEqual(view(true, true), ['On: Tools in cloud voice sessions', 'One camera snapshot when you ask']);
  assert.match(view(false, false)[0]!, /^Off until/); assert.match(view(false, false)[1]!, /^Off until/);
  assert.equal(realtimeVoiceFor('openai-live', 'CEDAR'), 'cedar');
  assert.equal(realtimeVoiceFor('openai-live', 'Despina'), 'marin');
  assert.equal(realtimeVoiceFor('openai-live', null), 'marin');
  assert.match(lookUnsupportedReason('openai-live') ?? '', /GPT Live/);
  assert.equal(egressWords('openai-live'), 'audio goes to OpenAI');
});

/* ───────────── h. errors ───────────── */
await provesAsync({ ...C, id: 'v68813.s5.live.a_refused_command_does_not_end_the_session_and_a_fatal_error_does', sourceRef: 'openaiLiveAdapter.ts onEvent error' }, async () => {
  const r = await talk();
  r.peer.emit({ type: 'error', error: { message: 'bad', client_event_id: 'answer-c1' } });
  r.peer.emit({ type: 'error', client_event_id: 'x', error: { message: 'bad' } });
  r.peer.emit({ type: 'error', error: { type: 'invalid_request_error', code: 'nope' } });
  await settle();
  assert.equal(r.s().state, 'listening'); assert.equal(r.peer.closed, false); assert.equal(r.adapter().unexpected.length, 3);
  r.peer.emit({ type: 'error', error: { type: 'server_error', message: 'boom' } }); await settle();
  assert.equal(r.s().state, 'stopped'); assert.match(r.s().error!.reason, /OpenAI: boom/); assert.equal(r.s().error!.retryable, true);
  assert.ok(r.peer.closed); assert.equal(r.closed.length, 1);
  const auth = await talk(); auth.peer.emit({ type: 'error', error: { code: 'invalid_api_key', message: 'key' } }); await settle();
  assert.equal(auth.s().error!.retryable, false);
});
const endsIt = async (end: (r: ReturnType<typeof rig>) => void, why: RegExp) => {
  const r = await talk(); r.he('Half a', 0, 300); end(r); await settle();
  assert.equal(r.s().state, 'stopped', String(why));
  assert.ok(r.peer.closed); assert.equal(r.peer.micOn, false); assert.equal(r.closed.length, 1);
  assert.deepEqual(r.users().map(u => u.text), ['Half a']);
  assert.match(r.s().error?.reason ?? '(no reason shown)', why);
};
await provesAsync({ ...C, id: 'v68813.s5.live.session_closed_by_openai_ends_it_with_a_plain_reason', sourceRef: 'openaiLiveAdapter.ts onEvent session.closed, fail' }, async () => {
  await endsIt(r => r.peer.emit({ type: 'session.closed', reason: 'expired' }), /longest length/);
  await endsIt(r => r.peer.emit({ type: 'session.closed', reason: 'something-new' }), /^OpenAI ended the session\.$/);
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_lost_connection_ends_it_with_a_plain_reason', sourceRef: 'openaiLiveAdapter.ts onLost, fail' }, async () => {
  await endsIt(r => r.peer.lose('connection'), /GPT Live disconnected/);
});
await provesAsync({ ...C, id: 'v68813.s5.live.a_lost_microphone_ends_it', sourceRef: 'openaiLiveAdapter.ts onLost; sessionProtocol.ts mic.stopped' }, async () => {
  await endsIt(r => r.peer.lose('microphone'), /Microphone disconnected/);
});

finishEvidenceSuite('v68813 s5 GPT Live');
