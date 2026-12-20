// Real shared controller/Apple adapter/helper IPC, with explicit Qwen wire and audio fixtures.
// No MLX inference, microphone, Apple framework or provider-live acceptance is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resetLookForTests, lookState, showCapture, confirmLook, discardLook } from '../../src/utils/tai/senses/look';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { testLabFactFor } from '../../src/utils/tai/testLabBridge';
import { type TaiAssistantTurnV1, transcriptLines } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { DEFAULT_LOCAL_MODEL } from '../../src/utils/tai/localModels';

const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_TAI_SPEECH_FIXTURE' ? '1' : undefined });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const port = (server.address() as { port: number }).port;
const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
const commands: Array<Record<string, unknown>> = [];
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
let release: () => void = () => {};
let first = 'Hello. ', second = 'Another sentence.', block = true, fixture = false;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const localFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  assert.ok(path.startsWith('/launcher/tai/'), `Unexpected network ${path}`);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (!path.startsWith('/launcher/tai/local/')) {
    if (path.endsWith('/speech/command')) commands.push(body);
    return realFetch(`http://127.0.0.1:${port}${path.slice('/launcher'.length)}`, init);
  }
  requests.push({ path, body });
  if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity: { ...identity, fixture } } });
  if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
  if (!path.endsWith('/generate')) throw new Error('Unknown mocked local route');
  const id = body.requestId;
  const held = block, prefix = first, suffix = second;
  return new Response(new ReadableStream({ start(controller) {
    const emit = (p: Record<string, unknown>) => controller.enqueue(new TextEncoder().encode(JSON.stringify({ ...p, requestId: id }) + '\n'));
    emit({ type: 'started', identity }); emit({ type: 'context', promptTokens: 40, droppedMessages: 0, ...(body.image ? { modality: 'image', image: { tokens: 80, width: 320, height: 240 } } : {}) }); emit({ type: 'text', text: prefix });
    const finish = () => { emit({ type: 'text', text: suffix }); emit({ type: 'metrics', outputTokens: 7, promptTokens: 40, firstGeneratedTokenMs: 4, mlxPeakMemoryGb: 3.1, ...(body.image ? { imageDiscarded: true } : {}) }); emit({ type: 'completed', metrics: { completionMs: 10, firstVisibleTextMs: 5 } }); controller.close(); };
    release = finish;
    if (!held) finish();
  } }), { headers: { 'Content-Type': 'application/x-ndjson' } });
}) as typeof fetch;
const until = async (condition: () => boolean, label: string) => { const end = Date.now() + 6000; while (!condition()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const bridge = launcherSpeechBridge(localFetch);
const facts: ReturnType<typeof testLabFactFor> = [];
const create = () => new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: createQwenResponder({ fetchImpl: localFetch }), speechTimeoutMs: 5000 }) }, observe: (e, s) => { facts.push(...testLabFactFor(e, s, {})); } });
const controllers: TaiSessionController[] = [];
try {
  await provesAsync({ claim: ['v684.b01', 'v684.b02', 'v684.b03', 'v684.b05', 'v684.b06', 'v684.b07'], id: 'v684.conversation.stream_speech_context_provenance', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'SessionController → Apple responder seam → Qwen request/stream parser → existing helper IPC/reducer' }, async () => {
    const c = create(); controllers.push(c);
    await c.start('qwen-local', { behavior: { version: 1, text: 'Use brief answers.', hash: 'test-style' } });
    const work = c.say('Say hello.');
    await until(() => c.getSnapshot().state === 'speaking', 'first safe segment speaks before generation finishes');
    let a = c.getSnapshot().turns[1] as TaiAssistantTurnV1;
    assert.equal(a.generatedText, first); assert.equal(a.source, 'qwen-local'); assert.equal(a.model?.resolved, identity.id);
    assert.notEqual(a.delivery, 'heard', 'generation alone is never heard delivery');
    assert.equal(commands.filter(x => x.cmd === 'speak').length, 1);
    assert.ok(facts.some(x => x.type === 'voice.playback-started' && x.via === 'qwen-local' && !x.rehearsal), 'same factual visual bus, no new renderer');
    release(); await work;
    a = c.getSnapshot().turns[1] as TaiAssistantTurnV1;
    assert.equal(a.delivery, 'heard'); assert.equal(a.heardText, 'Hello. Another sentence.');
    assert.equal(a.heardBasis, 'synthesizer-reported-range'); assert.equal(a.generationReceipt?.outputTokens, 7);
    assert.equal(a.generationReceipt?.modelId, identity.id); assert.equal(a.generationReceipt?.contextTokens, 16384);
    assert.equal(transcriptLines(c.getSnapshot())[1].note.includes(`${DEFAULT_LOCAL_MODEL.label} on this Mac`), true, 'the note names the seated local model (v6.8.8.9 s5 0.3: its label from scripts/local-models.json)'); assert.match(transcriptLines(c.getSnapshot())[1].note, /on this Mac.*Apple speech/);
    block = false; first = 'The previous greeting '; second = 'is in this session.';
    await c.say('What did you just say?');
    const bodies = requests.filter(x => x.path.endsWith('/generate')).map(x => x.body);
    const history = bodies[1].messages as Array<{ role: string; content: string }>;
    assert.equal(history.filter(x => x.role === 'user').length, 2);
    assert.ok(history.some(x => x.role === 'assistant' && x.content === 'Hello. Another sentence.'));
    assert.match(history[0].content, /Use brief answers/); assert.match(history[0].content, /Only LocAI acts/);   // v6.8.7.4 D2: one authority line
    assert.equal(c.getSnapshot().privacy.egress, 'none'); assert.equal(c.getSnapshot().spend.estimateUsd, 0);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'a distinct spoken request' });
    await until(() => c.getSnapshot().turns.filter(t => t.role === 'assistant').length === 3, 'spoken turn');
    assert.ok(c.getSnapshot().turns.some(t => t.role === 'user' && t.source === 'apple-transcribed' && t.text === 'a distinct spoken request'));
    await c.stop();
  });
  await provesAsync({ claim: ['v6851.look_routing', 'v6851.owner_preview', 'v6851.look_provenance'], id: 'v6851.r1.voice_look_without_text_priming_uses_shared_speech_and_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'Real controller → Apple speech fixture → spoken final → Qwen responder host Look request → approved image → same adapter speaks answer' }, async () => {
    resetLookForTests(); block = false; first = 'You appear to be holding a red mug. '; second = 'I am fairly sure.';
    // v6.8.5.3 Gate B: the owner's spoken request (mic the owner started) IS the authorization — one capture, the
    // automatic SHA binding, and one local analysis on that same turn. No pane, no "Show TAI this image" card.
    const image = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(image).digest('hex');
    const captures: string[] = [], bound: string[] = [];
    const lookDeps = { cameras: async () => [{ id: 'cam', label: 'FaceTime HD Camera', kind: 'builtIn' }], displays: async () => [], ready: async () => ({}),
      capture: async () => { captures.push('camera'); return { imageRef: 'img-0123456789abcdef01', expiresAt: Date.now()+120000, sha256: sha, preview: `data:image/jpeg;base64,${image.toString('base64')}`, source: 'camera' as const, width: 320, height: 240, bytes: image.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false as const, fixture: true }; },
      bind: async (ref: string, h: string) => { bound.push(`${ref}:${h}`); return { ok: true as const, confirmed: true as const }; } };
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: createQwenResponder({ fetchImpl: localFetch, lookDeps }), speechTimeoutMs: 5000 }) } });
    controllers.push(c); await c.start('qwen-local');
    const question = 'TAI, what am I holding?';
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: question });
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.generationReceipt?.image && t.delivery === 'heard'), 'spoken request → one look → spoken answer');
    assert.deepEqual(captures, ['camera'], 'exactly one capture'); assert.deepEqual(bound, [`img-0123456789abcdef01:${sha}`], 'the exact bytes were hash-bound automatically');
    assert.ok(c.getSnapshot().turns.some(t => t.role === 'user' && t.source === 'apple-transcribed' && t.text === question));
    const answer = c.getSnapshot().turns.find(t => t.role === 'assistant' && t.generationReceipt?.image) as TaiAssistantTurnV1;
    assert.ok(answer, 'same live conversation owns image response'); assert.equal(answer.delivery, 'heard');
    assert.match(answer.heardText, /red mug/); assert.equal(answer.generationReceipt?.modelId, identity.id);
    assert.equal(answer.generationReceipt?.image?.outcome, 'answered'); assert.equal(answer.generationReceipt?.image?.discarded, true);
    assert.equal(answer.generationReceipt?.image?.origin, 'active-speech', 'origin set by the transport, not the text');
    assert.equal(c.getSnapshot().mode, 'qwen-local'); assert.equal(c.getSnapshot().privacy.egress, 'none');
    const latest = requests.filter(x => x.path.endsWith('/generate')).at(-1)!.body;
    assert.deepEqual(latest.image, { ref: 'img-0123456789abcdef01', sha256: sha });
    assert.ok(commands.some(x => x.cmd === 'speak' && String(x.text).includes('red mug')), 'existing speech pipeline, not a separate vision voice');
    discardLook('session-ended'); await c.stop(); resetLookForTests();
  });
  await provesAsync({ claim: ['v684.b03', 'v684.b04', 'v684.b05'], id: 'v684.conversation.cancel_and_switch_reject_stale', evidence: 'production-behavior', sourceRef: 'Responder abort → local cancel; queued segments and controller epoch reject late output' }, async () => {
    block = true; first = 'An incomplete generated thought'; second = ' should never be spoken.';
    const before = commands.filter(x => x.cmd === 'speak').length;
    const c = create(); controllers.push(c); await c.start('qwen-local');
    const pending = c.say('Start a long answer.');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.generatedText.length > 0), 'generated partial');
    const old = c.getSnapshot();
    assert.equal(commands.filter(x => x.cmd === 'speak').length, before, 'no incomplete sentence was queued');
    await c.start('text'); release(); await pending;
    assert.notEqual(c.getSnapshot().epoch, old.epoch); assert.equal(c.getSnapshot().mode, 'text');
    assert.equal(c.getSnapshot().turns.length, 0); assert.equal(commands.filter(x => x.cmd === 'speak').length, before);
    assert.ok(requests.some(x => x.path.endsWith('/cancel'))); assert.ok(requests.some(x => x.path.endsWith('/stop')));
    assert.equal(c.audio.holder('microphone'), undefined);
  });
  await provesAsync({ claim: ['v6851.owner_preview', 'v6851.text_compat'], id: 'v6851.reissue.discarded_text_look_is_cancelled_not_session_error', evidence: 'production-behavior', sourceRef: 'Real localTextAdapter/controller/Qwen responder: Look AbortError stays a cancelled response; next turn still works' }, async () => {
    resetLookForTests(); fixture = false; block = true; first = 'Partial image observation'; second = ' must not arrive after Discard.';
    const c = new TaiSessionController({ adapters: { 'qwen-text': () => createLocalTextAdapter(createQwenResponder({ fetchImpl: localFetch })) } });
    controllers.push(c); await c.start('qwen-text');
    const image = readFileSync('scripts/tai-native/fixture-look/camera.jpg');
    showCapture({ imageRef: 'img-0123456789abcdef01', expiresAt: Date.now()+120000, sha256: createHash('sha256').update(image).digest('hex'), preview: `data:image/jpeg;base64,${image.toString('base64')}`, source: 'camera', width: 320, height: 240, bytes: image.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true });
    await confirmLook({ question: 'Describe this still' }, async () => ({ ok: true, confirmed: true }));
    const pending = c.say('Describe this still');
    await until(() => lookState().phase === 'responding', 'partial Look response');
    discardLook('owner'); release(); await pending;
    const cancelled = c.getSnapshot().turns.find(t => t.role === 'assistant') as TaiAssistantTurnV1;
    assert.equal(cancelled.delivery, 'cancelled'); assert.equal(c.getSnapshot().error, undefined);
    assert.ok(!cancelled.generatedText.includes('must not arrive')); assert.equal(lookState().evidence, null);
    block = false; first = 'Still here. '; second = 'The next turn works.';
    await c.say('Continue our conversation');
    const next = c.getSnapshot().turns.filter(t => t.role === 'assistant').at(-1) as TaiAssistantTurnV1;
    assert.match(next.generatedText, /next turn works/); assert.equal(next.generationReceipt?.image, undefined);
    assert.equal(c.getSnapshot().error, undefined); await c.stop(); resetLookForTests();
  });
  await provesAsync({ claim: ['v684.a01', 'v684.a06', 'v684.a07', 'v684.b07'], id: 'v684.conversation.fixture_runtime_is_not_qwen', evidence: 'production-behavior', sourceRef: 'Qwen readiness identity guard; incompatible/fixture runtime refuses before speech capture' }, async () => {
    fixture = true;
    const responder = createQwenResponder({ fetchImpl: localFetch });
    assert.equal((await responder.availability!()).available, false);
    await assert.rejects(() => responder.prepare!(new AbortController().signal), /incompatible or a fixture/);
    await responder.close!();
    assert.ok(requests.every(x => x.path.startsWith('/launcher/tai/local/')), 'no cloud endpoint or fallback was used');
  });
  await provesAsync({ claim: ['v684.b03', 'v684.b04', 'v684.b07'], id: 'v684.conversation.interrupt_streaming_speech_and_native_guard', evidence: 'production-behavior', sourceRef: 'Shared Apple segment queue retains real partial delivery and drops unsent speech; production native-helper guard' }, async () => {
    fixture = false; block = false; first = 'First longer sentence about local inference. '; second = 'Second sentence must stay queued.';
    const c = create(); controllers.push(c); await c.start('qwen-local');
    const before = commands.filter(x => x.cmd === 'speak').length;
    const pending = c.say('Explain local inference.');
    await until(() => c.getSnapshot().state === 'speaking', 'streaming native playback');
    await until(() => (c.getSnapshot().turns[1] as TaiAssistantTurnV1).heardText.length > 0, 'real reported speech prefix');
    await c.interrupt('stop-control'); await pending;
    const a = c.getSnapshot().turns[1] as TaiAssistantTurnV1;
    assert.equal(a.delivery, 'interrupted'); assert.ok(a.heardText.length < a.generatedText.length);
    assert.equal(commands.filter(x => x.cmd === 'speak').length, before + 1, 'second queued segment was cancelled');
    await c.stop();
    const starts = commands.filter(x => x.cmd === 'start').length;
    const guarded = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', bridge, responder: createQwenResponder({ fetchImpl: localFetch }) }) } });
    controllers.push(guarded); await guarded.start('qwen-local');
    assert.match(guarded.getSnapshot().error!.reason, /native Apple speech helper/);
    assert.equal(commands.filter(x => x.cmd === 'start').length, starts, 'no simulated capture in production Qwen mode');
  });
  await provesAsync({ claim: ['v684.a04', 'v684.b04'], id: 'v684.conversation.stop_during_loading_never_activates_capture', evidence: 'production-behavior', sourceRef: 'Controller immediate setup abort → Apple responder prepare → serialized cleanup' }, async () => {
    let loading = false, closed = false;
    const starts = commands.filter(x => x.cmd === 'start').length;
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', bridge, responder: {
      source: 'qwen-local', label: 'Explicit blocked-loading fixture',
      async prepare(signal) { loading = true; await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true })); },
      async close() { closed = true; }, async respond() { throw new Error('Must not generate before readiness'); },
    } }) } });
    controllers.push(c);
    const starting = c.start('qwen-local'); await until(() => loading, 'local loading');
    const stopping = c.stop(); await starting; await stopping;
    assert.equal(closed, true); assert.equal(c.getSnapshot().state, 'stopped');
    assert.equal(commands.filter(x => x.cmd === 'start').length, starts, 'stop did not wait out loading and then activate the microphone');
  });
} finally {
  for (const c of controllers) await c.stop();
  services.shutdown();
  await new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); });
}
finishEvidenceSuite('v6.8.4 — local conversational integration (explicit MLX wire and speech fixtures; owner hardware pending)');
