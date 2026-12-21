// v6.8.8.10 session 3, Gate B: her tools through the two realtime adapters, over stand-in sockets and audio. Real here:
// geminiLiveAdapter.ts and xaiRealtimeAdapter.ts (the actual adapters) under sessionController.ts, with stand-in `toolList` and `runTool`
// (the tool bridge itself is proved in v68810-s3-gate-b-realtime-tools.ts). Made-up call ids and outputs. No network. $0.
// Proves: 4 Gemini Live 1 declares only what the consent names, runs a toolCall off the message chain, sends the result with no `scheduling`,
// honours toolCallCancellation and stop(), records the use on the reply, and fails a toolCall when nothing is offered; 3.8 Live declares nothing.
// 5 Grok declares only what the consent names, answers a function call with function_call_output then response.create, and keeps
// billable_audio_seconds as a usage observation.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { geminiLiveSetup } from '../../src/utils/tai/geminiLiveProtocol';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { GEMINI_KEY_STORAGE } from '../../src/utils/gemini';
import { createGeminiLiveAdapter } from '../../src/utils/tai/geminiLiveAdapter';
import { createXaiRealtimeAdapter, type MinimalSocket, type RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { XAI_VOICE_MODEL } from '../../src/utils/tai/xaiRealtimeProtocol';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import type { RealtimeToolDeclaration } from '../../scripts/tai-native/realtime-tools.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

void proves;
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async () => { throw new Error('Unmocked provider request forbidden'); }) as typeof fetch;
localStorage.setItem(GEMINI_KEY_STORAGE, 'existing-paid-fixture-key'); saveGeminiLiveFreeCredential('dedicated-free-fixture-key', 'Dedicated Free');
const profile = readGeminiLiveProfiles().find(p => p.tier === 'free')!;
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
const decl = (name: string): RealtimeToolDeclaration => ({ name, description: `Stand-in ${name}.`, parameters: { type: 'object', properties: {} } });
const LOOK = decl('look_up'), REMEMBER = decl('remember');

class Socket implements MinimalSocket {
  readyState = 0; sent: any[] = []; closed = false;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(readonly url: string, readonly protocols?: string[]) {}
  send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.setup) queueMicrotask(() => this.server({ setupComplete: {} })); }
  close() { this.closed = true; this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({}); }
  server(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
function audioFixture() {
  const io: RealtimeAudioIO = { async startCapture() { return 'granted'; }, stopCapture() {}, enqueue() {}, markComplete() {}, clear() { return 0; }, onPlayback() {}, dispose() {} };
  return io;
}
const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(f(), 'bounded fixture condition'); };
const settle = () => new Promise(r => setTimeout(r, 40));
const controllers: TaiSessionController[] = [];

/* ───────────── 4. Gemini Live ───────────── */
type RunCall = { call: { id: string; name: string; args: unknown }; o: { offered: readonly string[]; text: string; sessionId?: string; turnId?: string; signal?: AbortSignal } };
async function gemini(o: { model: string; tools: string[]; toolList?: RealtimeToolDeclaration[]; thinkingLevel?: string; run?: (c: RunCall) => Promise<{ ok: boolean; output: string; outcome: string; route: Record<string, unknown> }> }) {
  const sockets: Socket[] = [], minted: Array<readonly RealtimeToolDeclaration[] | undefined> = [], ran: RunCall[] = [];
  const factory = () => createGeminiLiveAdapter({ profile, hasCredential: () => true, readiness: async () => ({ available: true, state: 'ready' }) as never, audio: audioFixture(), model: o.model, thinkingLevel: o.thinkingLevel ?? '',
    ...(o.toolList ? { toolList: () => o.toolList! } : {}),
    runTool: (async (call: RunCall['call'], opt: RunCall['o']) => { ran.push({ call, o: opt }); return o.run ? o.run({ call, o: opt }) : { ok: true, output: `result of ${call.name}`, outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 3 }] } }; }) as never,
    mint: async (ctx, handle, tools) => { minted.push(tools); return { value: 'auth-tokens/short-only', expiresAt: Date.now() + 240000, newSessionExpiresAt: Date.now() + 60000,
      setup: geminiLiveSetup({ persona: personaFor(BRAIN_MANIFESTS['gemini-live'], ctx.behavior?.text).text, resumeHandle: handle, model: o.model, thinkingLevel: o.thinkingLevel ?? '', tools: [...(tools ?? [])] as never }) }; },
    socket: url => { const s = new Socket(url); sockets.push(s); queueMicrotask(() => s.open()); return s; } });
  const d = factory().disclosure as any;
  const c = new TaiSessionController({ adapters: { 'gemini-live-free': factory }, timers: { setInterval: () => 0, clearInterval: () => {} } }); controllers.push(c);
  const consent: TaiPaidConsent = { profileId: profile.id, profileRevision: profile.revision, tier: 'free', audioEgressConsent: true, acknowledgedPrivacy: d.privacy, pricingAsOf: d.rateAsOf, capMs: 120000, tools: o.tools, allowUnknownExposure: true, budgetUsd: .25, budgetMode: 'advisory' };
  await c.start('gemini-live-free', { consent });
  return { c, ws: sockets[0]!, sockets, minted, ran };
}
const sent = (ws: Socket) => ws.sent.filter(m => m.toolResponse);
const speak = (ws: Socket) => { ws.server({ serverContent: { inputTranscription: { text: 'what is the tide', finished: true } } }); ws.server({ serverContent: { outputTranscription: { text: 'One moment.' } } }); };

await provesAsync({ ...C, id: 'v68810.s3.b.live_1_declares_only_what_the_consent_names_and_gives_the_mint_the_same_list', sourceRef: 'geminiLiveAdapter.ts connect (offered), geminiLiveSetup' }, async () => {
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK, REMEMBER] });
  assert.notEqual(g.c.getSnapshot().state, 'stopped');
  assert.deepEqual(g.minted[0]!.map(t => t.name), ['look_up'], 'the mint is given only the consented tool');
  assert.deepEqual(g.ws.sent[0].setup.tools[0].functionDeclarations.map((d: any) => d.name), ['look_up']);
  assert.ok(!JSON.stringify(g.ws.sent[0]).includes('remember'));
  assert.deepEqual((g.c.getSnapshot().spend as any).toolsEnabled, ['look_up'], 'the spend basis names the consent\'s tools');
  await g.c.stop();
  // thinking above minimal: declared NON_BLOCKING on the real setup the adapter checked against the broker's
  const h = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK], thinkingLevel: 'high' });
  assert.equal(h.ws.sent[0].setup.tools[0].functionDeclarations[0].behavior, 'NON_BLOCKING'); await h.c.stop();
  // a model with no tools declares none, whatever the consent and the list say
  const m = await gemini({ model: L38, tools: ['look_up'], toolList: [LOOK] });
  assert.deepEqual([...m.minted[0]!], []); assert.ok(!('tools' in m.ws.sent[0].setup)); await m.c.stop();
  // no list at all (his switch off): none
  const n = await gemini({ model: L1, tools: [] }); assert.deepEqual((n.c.getSnapshot().spend as any).toolsEnabled, []); assert.deepEqual([...n.minted[0]!], []); assert.ok(!('tools' in n.ws.sent[0].setup)); await n.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.a_tool_call_runs_once_and_its_result_is_sent_with_no_scheduling_and_recorded_on_the_reply', sourceRef: 'geminiLiveAdapter.ts runCall' }, async () => {
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK, REMEMBER], thinkingLevel: 'low' });
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'call-A', name: 'look_up', args: { query: 'tides' } }] } });
  await until(() => sent(g.ws).length === 1);
  assert.equal(g.ran.length, 1); assert.deepEqual(g.ran[0]!.call, { id: 'call-A', name: 'look_up', args: { query: 'tides' } });
  assert.deepEqual(g.ran[0]!.o.offered, ['look_up'], 'the runner is told what was offered: only the consented tool');
  assert.equal(g.ran[0]!.o.text, 'what is the tide'); assert.ok(g.ran[0]!.o.signal && !g.ran[0]!.o.signal.aborted);
  assert.deepEqual(sent(g.ws)[0], { toolResponse: { functionResponses: [{ id: 'call-A', name: 'look_up', response: { output: 'result of look_up' } }] } });
  assert.ok(!JSON.stringify(sent(g.ws)[0]).includes('scheduling'), 'no scheduling');
  await until(() => g.c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as any).route?.realtimeTools));
  const a = g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any;
  assert.deepEqual(a.route.realtimeTools.map((t: any) => [t.name, t.ok, t.outcome]), [['look_up', true, 'ran']]);
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.two_calls_on_one_reply_keep_both_records_on_it', sourceRef: 'geminiLiveAdapter.ts runCall (toolRecords accumulate per reply)' }, async () => {
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK, REMEMBER], thinkingLevel: 'low' });
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'call-A', name: 'look_up', args: {} }] } }); await until(() => sent(g.ws).length === 1);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'call-B', name: 'look_up', args: {} }] } }); await until(() => sent(g.ws).length === 2);
  await settle();
  const a = g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any;
  assert.equal(a.route.realtimeTools.length, 2, 'both calls are recorded on the reply they came in');
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.a_call_for_a_tool_not_declared_is_given_to_the_runner_as_not_offered', sourceRef: 'geminiLiveAdapter.ts runCall (offered = the declared names)' }, async () => {
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK, REMEMBER], run: async ({ call, o }) => {
    const refused = !o.offered.includes(call.name);
    return { ok: !refused, output: refused ? 'LocAI did not run that: it is not one of the tools offered in this conversation. Say so plainly.' : 'fine', outcome: refused ? 'not-offered' : 'ran', route: { realtimeTools: [{ name: call.name, ok: !refused, outcome: refused ? 'not-offered' : 'ran', ms: 0 }] } };
  } });
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'call-R', name: 'remember', args: { fact: 'x' } }] } });
  await until(() => sent(g.ws).length === 1);
  assert.deepEqual(g.ran[0]!.o.offered, ['look_up'], 'remember was not declared, so not in offered');
  assert.match(sent(g.ws)[0].toolResponse.functionResponses[0].response.output, /not one of the tools offered/);
  assert.notEqual(g.c.getSnapshot().state, 'stopped', 'a refused call does not end the session');
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.a_cancelled_call_is_never_answered_and_stop_aborts_a_pending_one', sourceRef: 'geminiLiveAdapter.ts toolCallCancellation, stop' }, async () => {
  let release!: () => void; const gate = new Promise<void>(r => { release = r; }); const signals: AbortSignal[] = [];
  const slow = async ({ call, o }: RunCall) => { signals.push(o.signal!); await gate; return { ok: true, output: 'late', outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 9 }] } }; };
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK], run: slow });
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'cx', name: 'look_up', args: {} }] } }); await until(() => g.ran.length === 1);
  g.ws.server({ toolCallCancellation: { ids: ['cx'] } }); await until(() => signals[0]!.aborted);
  release(); await settle(); assert.deepEqual(sent(g.ws), [], 'a cancelled call is never answered');
  assert.notEqual(g.c.getSnapshot().state, 'stopped');
  await g.c.stop();
  // stop() with a call pending: aborted, nothing sent afterwards
  let release2!: () => void; const gate2 = new Promise<void>(r => { release2 = r; }); const sig2: AbortSignal[] = [];
  const g2 = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK], run: async ({ call, o }) => { sig2.push(o.signal!); await gate2; return { ok: true, output: 'late', outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 1 }] } }; } });
  speak(g2.ws); g2.ws.server({ toolCall: { functionCalls: [{ id: 'cy', name: 'look_up', args: {} }] } }); await until(() => sig2.length === 1);
  await g2.c.stop(); assert.ok(sig2[0]!.aborted, 'stop aborts the pending call'); release2(); await settle();
  assert.deepEqual(sent(g2.ws), [], 'nothing sent after stop');
});

await provesAsync({ ...C, id: 'v68810.s3.b.with_no_tools_offered_a_tool_call_still_fails_the_session', sourceRef: 'geminiLiveAdapter.ts message handler (toolCall)' }, async () => {
  for (const cfg of [{ model: L1, tools: [] as string[] }, { model: L1, tools: ['look_up'] as string[] }, { model: L38, tools: [] as string[] }]) {
    const g = await gemini({ ...cfg, ...(cfg.tools.length ? {} : {}) });   // no toolList: nothing is ever declared
    g.ws.server({ toolCall: { functionCalls: [{ id: 'bad', name: 'look_up', args: {} }] } });
    await until(() => g.c.getSnapshot().state === 'stopped');
    assert.match(g.c.getSnapshot().error!.reason, /Nothing executed/); assert.equal(g.ran.length, 0); assert.deepEqual(sent(g.ws), []);
  }
});

await provesAsync({ ...C, id: 'v68810.s3.b.too_many_calls_in_one_frame_fail_the_session', sourceRef: 'geminiLiveAdapter.ts message handler (calls.length > 4)' }, async () => {
  const g = await gemini({ model: L1, tools: ['look_up'], toolList: [LOOK] });
  g.ws.server({ toolCall: { functionCalls: Array.from({ length: 5 }, (_, i) => ({ id: `m${i}`, name: 'look_up', args: {} })) } });
  await until(() => g.c.getSnapshot().state === 'stopped'); assert.equal(g.ran.length, 0);
});

/* ───────────── 5. Grok ───────────── */
class XSocket implements MinimalSocket {
  readyState = 0; sent: Array<Record<string, any>> = []; closed: { code?: number } | null = null;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(public url: string, public protocols: string[]) {}
  open() { this.readyState = 1; this.onopen?.({}); }
  server(ev: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(ev) }); }
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close(code?: number) { this.readyState = 3; this.closed = { code }; }
  types() { return this.sent.map(e => e.type); }
}
async function grok(o: { tools: string[]; toolList?: RealtimeToolDeclaration[]; run?: (c: RunCall) => Promise<{ ok: boolean; output: string; outcome: string; route: Record<string, unknown> }> }) {
  let ws!: XSocket; const ran: RunCall[] = [];
  const adapter = () => createXaiRealtimeAdapter({ mintSecret: async () => ({ value: 'fixture-only', expiresAt: 999 }), audio: audioFixture(), now: () => 5_000_000,
    ...(o.toolList ? { toolList: () => o.toolList! } : {}),
    runTool: (async (call: RunCall['call'], opt: RunCall['o']) => { ran.push({ call, o: opt }); return o.run ? o.run({ call, o: opt }) : { ok: true, output: `result of ${call.name}`, outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 4 }] } }; }) as never,
    socket: (u, p) => { ws = new XSocket(u, p); queueMicrotask(() => { ws.open(); ws.server({ type: 'session.updated', session: { model: XAI_VOICE_MODEL } }); }); return ws; } });
  const c = new TaiSessionController({ adapters: { 'xai-realtime': adapter }, now: () => 5_000_000, timers: { setInterval: () => 0, clearInterval() {} } }); controllers.push(c);
  await c.start('xai-realtime', { consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: o.tools } });
  return { c, ws, ran };
}
const fnDone = (id: string, name: string, args: unknown, rid = 'resp_1') => ({ type: 'response.function_call_arguments.done', call_id: id, name, arguments: JSON.stringify(args), response_id: rid, item_id: `item-${id}` });

await provesAsync({ ...C, id: 'v68810.s3.b.grok_declares_only_what_the_consent_names', sourceRef: 'xaiRealtimeAdapter.ts connect (offered), sessionUpdate' }, async () => {
  const a = await grok({ tools: ['look_up'], toolList: [LOOK, REMEMBER] });
  const upd = a.ws.sent.find(e => e.type === 'session.update')!; assert.deepEqual(upd.session.tools.map((t: any) => [t.type, t.name]), [['function', 'look_up']]); await a.c.stop();
  const b = await grok({ tools: [], toolList: [LOOK, REMEMBER] }); assert.deepEqual(b.ws.sent.find(e => e.type === 'session.update')!.session.tools, [], 'consent names none: none declared'); await b.c.stop();
  const n = await grok({ tools: ['look_up'] }); assert.deepEqual(n.ws.sent.find(e => e.type === 'session.update')!.session.tools, [], 'no list (his switch off): none'); await n.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.grok_function_call_is_run_once_and_answered_with_output_then_response_create', sourceRef: 'xaiRealtimeAdapter.ts response.function_call_arguments.done' }, async () => {
  const g = await grok({ tools: ['look_up'], toolList: [LOOK, REMEMBER] });
  g.ws.server({ type: 'response.created', response: { id: 'resp_1' } });
  g.ws.server(fnDone('call_1', 'look_up', { query: 'tides' }));
  await until(() => g.ws.sent.some(e => e.type === 'conversation.item.create' && e.item.type === 'function_call_output'));
  assert.equal(g.ran.length, 1); assert.deepEqual(g.ran[0]!.call, { id: 'call_1', name: 'look_up', args: { query: 'tides' } }); assert.deepEqual(g.ran[0]!.o.offered, ['look_up']);
  const i = g.ws.sent.findIndex(e => e.type === 'conversation.item.create' && e.item.type === 'function_call_output');
  assert.deepEqual(g.ws.sent[i], { type: 'conversation.item.create', item: { type: 'function_call_output', call_id: 'call_1', output: 'result of look_up' } });
  assert.deepEqual(g.ws.sent[i + 1], { type: 'response.create' }, 'a response is asked for right after the output');
  // the same call id again: not run twice while or after... (id reuse after answering is a new call: one at a time is by id in flight)
  await until(() => (g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any)?.route?.realtimeTools?.length === 1);
  assert.deepEqual((g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any).route.realtimeTools.map((t: any) => [t.name, t.ok]), [['look_up', true]]);
  // arguments that are not JSON are an empty object, never a throw
  g.ws.server(fnDone('call_2', 'look_up', {})); g.ws.server({ ...fnDone('call_3', 'look_up', {}), arguments: '{not json' });
  await until(() => g.ran.length === 3); assert.deepEqual(g.ran[2]!.call.args, {});
  // a name not declared goes to the runner as not offered (it refuses); the session stays up
  const before = g.ran.length; g.ws.server(fnDone('call_4', 'remember', { fact: 'x' })); await until(() => g.ran.length === before + 1);
  assert.deepEqual(g.ran.at(-1)!.o.offered, ['look_up']); assert.notEqual(g.c.getSnapshot().state, 'stopped');
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.b.grok_with_nothing_offered_says_not_offered_and_a_stopped_call_is_not_answered', sourceRef: 'xaiRealtimeAdapter.ts function call without offered tools; stop()' }, async () => {
  const g = await grok({ tools: [] , toolList: [LOOK] });
  g.ws.server(fnDone('call_x', 'look_up', {}));
  await until(() => g.ws.sent.some(e => e.item?.type === 'function_call_output'));
  assert.equal(g.ran.length, 0, 'the runner is never called'); assert.match(g.ws.sent.find(e => e.item?.type === 'function_call_output')!.item.output, /no tools are offered/); assert.ok(g.ws.types().includes('response.create'));
  await g.c.stop();
  let release!: () => void; const gate = new Promise<void>(r => { release = r; }); const sigs: AbortSignal[] = [];
  const h = await grok({ tools: ['look_up'], toolList: [LOOK], run: async ({ call, o }) => { sigs.push(o.signal!); await gate; return { ok: true, output: 'late', outcome: 'ran', route: { realtimeTools: [{ name: call.name, ok: true, outcome: 'ran', ms: 1 }] } }; } });
  h.ws.server(fnDone('call_y', 'look_up', {})); await until(() => sigs.length === 1);
  await h.c.stop(); assert.ok(sigs[0]!.aborted); release(); await settle();
  assert.ok(!h.ws.sent.some(e => e.item?.type === 'function_call_output'), 'nothing sent after Stop');
});

await provesAsync({ ...C, id: 'v68810.s3.b.billable_audio_seconds_is_kept_as_a_usage_observation', sourceRef: 'xaiRealtimeAdapter.ts response.done (usage.billable_audio_seconds)' }, async () => {
  const g = await grok({ tools: [] });
  g.ws.server({ type: 'response.created', response: { id: 'resp_u' } });
  g.ws.server({ type: 'response.done', response: { id: 'resp_u', status: 'completed', usage: { billable_audio_seconds: 12.5 } } });
  await until(() => (g.c.getSnapshot().providerUsage?.length ?? 0) === 1);
  const u = g.c.getSnapshot().providerUsage![0] as any;
  assert.deepEqual(u.raw, { billable_audio_seconds: 12.5 }); assert.equal(u.estimatedUsd, null); assert.equal(u.responseId, 'resp_u');
  // a response with no usage, or a bad one, adds nothing
  g.ws.server({ type: 'response.created', response: { id: 'resp_v' } });
  g.ws.server({ type: 'response.done', response: { id: 'resp_v', status: 'completed' } });
  g.ws.server({ type: 'response.created', response: { id: 'resp_w' } });
  g.ws.server({ type: 'response.done', response: { id: 'resp_w', status: 'completed', usage: { billable_audio_seconds: -3 } } });
  g.ws.server({ type: 'response.created', response: { id: 'resp_z' } });
  g.ws.server({ type: 'response.done', response: { id: 'resp_z', status: 'completed', usage: { billable_audio_seconds: 'lots' } } });
  await settle(); assert.equal(g.c.getSnapshot().providerUsage!.length, 1);
  await g.c.stop();
});

for (const c of controllers) await c.stop().catch(() => {});
finishEvidenceSuite('v6.8.8.10 s3 Gate B: realtime tools through the Gemini Live 1 and Grok adapters');
