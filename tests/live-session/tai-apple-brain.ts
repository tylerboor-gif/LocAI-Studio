// v6.8.5 M3 — Apple Intelligence as a brain, against the fixture broker through the real launcher routes.
// Streaming, cancel, overflow compaction, guardrail classification and exact unavailability; a full Apple
// Intelligence voice session with the compact persona; the hybrid's routing hook and recorded escalations; the
// selector; old stored modes stay readable; the Qwen control is unchanged. No Apple framework, audio or model runs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleBrain, AppleGuardrailRefusal, AppleUnavailable, APPLE_REFUSAL_REPLY } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain, type HybridEvent, type TurnRouter } from '../../src/utils/tai/brains/hybridBrain';
import { asQwenBrain } from '../../src/utils/tai/brains/qwenBrain';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { personaFor } from '../../src/utils/tai/persona';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { TRANSPORT_ORDER, TRANSPORT_LABEL, DEFAULT_LOCAL_MODE } from '../../src/utils/tai/host';
import { newTaiSession, reduceTaiSession, transcriptLines, type TaiAssistantTurnV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { loadTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { localFetch, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const fakeQwen = (calls: string[]): TaiResponder => ({ source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
  async prepare() { calls.push('qwen.prepare'); }, async close() { calls.push('qwen.close'); },
  async respond(text, ctx) { calls.push(`qwen:${text}`); const out = `Qwen answer to ${text}`; ctx.onText?.(out); return out; } });
const until = async (f: () => boolean, label: string, ms = 6000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };

const L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1' });
try {
  await provesAsync({ claim: ['v685.apple_brain'], id: 'v685.m3.apple_brain_stream_cancel_overflow_guardrail', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'appleBrain → nativeClient → /tai/native/invoke → supervisor → fixture appleModel (twin of AppleModelModule.swift)' }, async () => {
    const brain = createAppleBrain(); const metrics: unknown[] = []; brain.onMetrics = m => metrics.push(m);
    assert.deepEqual(await brain.availability!(), { available: true, state: 'ready' });
    await brain.prepare!(new AbortController().signal);
    const deltas: string[] = [];
    const text = await brain.respond('What time is it in Tokyo', { turnIndex: 1, onText: d => deltas.push(d), behaviorText: 'Be brief.' });
    assert.ok(deltas.length > 3, 'tokens stream'); assert.equal(deltas.join(''), text); assert.match(text, /^Apple fixture reply: What time is it in Tokyo/);
    assert.equal(brain.lastMetrics!.resultClass, 'ok'); assert.ok(brain.lastMetrics!.ttftMs !== null); assert.equal(brain.lastMetrics!.compacted, false);
    assert.equal(brain.lastMetrics!.personaHash, personaFor(BRAIN_MANIFESTS['apple-intelligence'], 'Be brief.').hash, 'the session runs with the compact persona');
    const over = await brain.respond('OVERFLOW keep going', { turnIndex: 2, behaviorText: 'Be brief.' });
    assert.ok(over.length > 0); assert.equal(brain.lastMetrics!.compacted, true); assert.equal(brain.lastMetrics!.overflowEvents, 1, 'overflow compaction is recorded');
    const routes: unknown[] = [];
    assert.equal(await brain.respond('GUARDRAIL please', { turnIndex: 3, behaviorText: 'Be brief.', onRoute: r => routes.push(r) }), APPLE_REFUSAL_REPLY, 'standalone: TAI says plainly that Apple declined, the session continues');
    assert.equal(brain.lastMetrics!.resultClass, 'guardrail-refusal', 'a guardrail refusal is its own class'); assert.equal((routes.at(-1) as any).refusal, true);
    await assert.rejects(() => createAppleBrain({ refusalAsReply: false }).respond('GUARDRAIL again', { turnIndex: 1, behaviorText: 'Be brief.' }), (e: unknown) => e instanceof AppleGuardrailRefusal, 'the hybrid variant raises it so the turn can escalate');
    const ac = new AbortController(); const p = brain.respond('a long answer please '.repeat(20), { turnIndex: 4, behaviorText: 'Be brief.', signal: ac.signal, onText: () => ac.abort() });
    await assert.rejects(() => p, (e: any) => e.code === 'cancelled', 'cancel mid-stream');
    assert.ok(metrics.length >= 3);
    await brain.close!();
  });

  await provesAsync({ claim: ['v685.apple_brain'], id: 'v685.m3.apple_intelligence_voice_session', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiSessionController → Apple speech adapter (fixture speech) → appleBrain → broker fixture; reply spoken through speech helper' }, async () => {
    const commands: Array<Record<string, unknown>> = [];
    const fetchSpy = (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return L.localFetch(input, init); }) as typeof fetch;
    const c = new TaiSessionController({ adapters: { 'apple-intelligence': () => createAppleSpeechAdapter({ mode: 'apple-intelligence', allowFixtureSpeech: true, bridge: launcherSpeechBridge(fetchSpy), responder: createAppleBrain(), speechTimeoutMs: 5000 }) } });
    await c.start('apple-intelligence', { behavior: { version: 1, text: 'Use brief answers.', hash: 'b' } });
    await c.say('Tell me something short.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).delivery === 'heard'), 'reply spoken');
    const reply = c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
    assert.equal(reply.source, 'apple-intelligence'); assert.equal(reply.speechSource, 'apple-native'); assert.match(reply.generatedText, /Apple fixture reply: Tell me something short/);
    assert.ok(commands.some(x => x.cmd === 'speak'), 'the answer was spoken');
    await c.stop();
  });

  await provesAsync({ claim: ['v685.hybrid_routing'], id: 'v685.m3.hybrid_routes_and_records_escalation', evidence: 'production-behavior', sourceRef: 'hybridBrain: route hook, Apple answer, guardrail → Qwen escalation recorded, Apple unavailable → Qwen-only with event' }, async () => {
    const calls: string[] = [], events: HybridEvent[] = [];
    let answer: 'apple' | 'qwen' = 'apple';
    const router: TurnRouter = async (_t, _c, st) => ({ decisionId: `d${events.length}`, answer: st.appleReady ? answer : 'qwen', tier: 'rules', reason: 'test' });
    const hybrid = createHybridBrain({ qwen: asQwenBrain(fakeQwen(calls)), apple: createAppleBrain({ sessionPrefix: 'hy', refusalAsReply: false }), route: router });
    hybrid.onEvent = e => events.push(e);
    await hybrid.prepare!(new AbortController().signal);
    assert.equal(hybrid.appleReady, true); assert.ok(calls.includes('qwen.prepare'), 'Qwen is kept warm');
    assert.match(await hybrid.respond('hello there', { turnIndex: 1 }), /^Apple fixture reply/);
    assert.equal(events.find(e => e.type === 'answered')?.type === 'answered' && (events.find(e => e.type === 'answered') as any).by, 'apple');
    const out = await hybrid.respond('GUARDRAIL topic', { turnIndex: 2 });
    assert.equal(out, 'Qwen answer to GUARDRAIL topic');
    const esc = events.filter(e => e.type === 'answered').at(-1) as Extract<HybridEvent, { type: 'answered' }>;
    assert.equal(esc.by, 'apple-then-qwen'); assert.match(esc.escalationReason!, /guardrail/);
    answer = 'qwen'; assert.equal(await hybrid.respond('plan my week', { turnIndex: 3 }), 'Qwen answer to plan my week');
    await hybrid.close!();
    assert.deepEqual(BRAIN_MANIFESTS['qwen-apple-hybrid'].persona, 'full');
  });

  await L.close();

  await provesAsync({ claim: ['v685.apple_brain'], id: 'v685.m3.apple_unavailable_fails_closed', evidence: 'production-behavior', sourceRef: 'fixture --behave apple-off: availability reports apple-intelligence-off; standalone prepare refuses; hybrid falls back to Qwen with an apple-unavailable event' }, async () => {
    const { createNativeSupervisor } = await import('../../scripts/tai-native/supervisor.mjs');
    const sup = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', fixtureArgs: ['--behave', 'apple-off'] });
    const invoke = (async (app: string, module: string, op: string, args: Record<string, unknown> = {}, o: { signal?: AbortSignal; onChunk?: (c: unknown, s: number) => void; deadlineMs?: number } = {}) => {
      try { return await sup.invoke(app, module, op, args, o); } catch (e: any) { const { NativeCallError } = await import('../../src/utils/tai/nativeClient'); throw new NativeCallError(e.code, e.message, e.receipt); }
    }) as never;
    try {
      const brain = createAppleBrain({ invoke });
      const a = await brain.availability!(); assert.equal(a.available, false); assert.match(a.reason!, /turned off/); assert.equal(brain.readiness, 'apple-intelligence-off');
      await assert.rejects(() => brain.prepare!(new AbortController().signal), (e: unknown) => e instanceof AppleUnavailable && (e as AppleUnavailable).state === 'apple-intelligence-off', 'no silent fallback for the standalone brain');
      const calls: string[] = [], events: HybridEvent[] = [];
      const hybrid = createHybridBrain({ qwen: asQwenBrain(fakeQwen(calls)), apple: createAppleBrain({ invoke, refusalAsReply: false }), route: async (_t, _c, st) => ({ decisionId: 'x', answer: st.appleReady ? 'apple' : 'qwen', tier: 'rules', reason: st.appleReady ? 'fast lane' : 'Apple unavailable' }) });
      hybrid.onEvent = e => events.push(e);
      await hybrid.prepare!(new AbortController().signal);
      assert.equal(hybrid.appleReady, false); assert.ok(events.some(e => e.type === 'apple-unavailable'));
      assert.equal(await hybrid.respond('hi', { turnIndex: 1 }), 'Qwen answer to hi');
    } finally { await sup.shutdown(); }
  });
} finally { globalThis.fetch = realFetch; }

proves({ claim: ['v685.selector'], id: 'v685.m3.selector_order_labels_and_old_modes', evidence: 'production-behavior', sourceRef: 'host.ts TRANSPORT_ORDER/TRANSPORT_LABEL; voicePrefs mapping; sessionProtocol reduces old modes; transcript lines' }, () => {
  assert.deepEqual(TRANSPORT_ORDER, ['text', 'qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'apple-local', 'fixture']);
  assert.equal(TRANSPORT_LABEL['apple-intelligence'], 'Apple Intelligence · on-device'); assert.equal(TRANSPORT_LABEL['qwen-apple'], 'Qwen + Apple Intelligence'); assert.equal(TRANSPORT_LABEL['qwen-local'], 'Qwen + Apple voice (control)');
  assert.equal(TRANSPORT_LABEL.fixture, 'Rehearsal (no audio)'); assert.equal(DEFAULT_LOCAL_MODE, 'qwen-apple');
  assert.equal(TRANSPORT_LABEL['apple-local'], 'Rehearsal · Apple voice, fixture dialogue', 'the fixture dialogue stays reachable, under Rehearsal');
  assert.ok(TRANSPORT_ORDER.indexOf('apple-intelligence') < TRANSPORT_ORDER.indexOf('qwen-local'), 'Apple Intelligence sits among the local options');
  localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-apple'); assert.equal(loadTaiTransportPreference(), 'qwen-apple'); localStorage.removeItem('locai:tai:preferred-transport:v1');
  for (const mode of ['apple-local', 'qwen-local', 'fixture'] as const) {
    let s = newTaiSession({ sessionId: `old-${mode}`, mode, at: 1 });
    for (const e of [{ type: 'session.connected' }, { type: 'response.started', responseId: 'r', source: mode === 'qwen-local' ? 'qwen-local' : 'fixture' }, { type: 'response.generated', responseId: 'r', text: 'stored answer', cumulative: true }, { type: 'response.completed', responseId: 'r', audible: false }])
      s = reduceTaiSession(s, { epoch: s.epoch, at: 2, ...e } as TaiSessionEvent);
    assert.equal(s.mode, mode); assert.ok(transcriptLines(s).some(l => l.text.includes('stored answer') || l.note.length), `${mode} session stays readable`);
  }
});

proves({ claim: ['v685.selector'], id: 'v685.m3.qwen_control_unchanged', evidence: 'source-static', sourceRef: 'host.ts qwen-local factory line equals the qualified v6.8.4.3 baseline (de3a459), apart from M7\'s shared-memory wrapper' }, () => {
  const line = (src: string) => src.split('\n').find(l => l.trim().startsWith("'qwen-local': () => createAppleSpeechAdapter("))?.trim();
  const baseline = execFileSync('git', ['show', 'de3a459fedb370fd32a548bbc31a0e2fc594ea8b:src/utils/tai/host.ts'], { encoding: 'utf8' });
  // v6.8.5 M7 (recorded decision): "all three local options recall the same facts" from TAI's one memory, so the
  // control's responder is wrapped in withMemory(…). Everything else must still equal the baseline exactly.
  const current = line(readFileSync('src/utils/tai/host.ts', 'utf8'))!;
  assert.match(current, /responder: withMemory\(/, 'the control recalls from the one shared memory');
  // v6.8.5.2 (recorded decision): the Qwen model card's sampling reaches the control too (its defaults are the baseline
  // worker values, so an untouched card leaves the control exactly as it was). Nothing else may differ.
  assert.match(current, /getSampling: sampling/, 'the Qwen card applies to the control');
  const withoutCard = current.replace(', getSampling: sampling })', ' })').replace('createQwenResponder({ getSampling: sampling })', 'createQwenResponder()');
  assert.equal(withoutCard.replace(/responder: withMemory\((.*)\) \}\),$/, 'responder: $1 }),'), line(baseline), 'the control keeps its exact pipeline: Qwen (conductor) + Apple voice, no Apple Intelligence routing or assist');
});

finishEvidenceSuite('v6.8.5 M3 Apple Intelligence brain, hybrid and selector (fixture broker)');
