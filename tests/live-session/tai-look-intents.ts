// v6.8.5.2 Gate B1 (#59/#69) — conversational vision. "TAI, visual analysis" asks "Screen or camera?" and captures
// nothing; "screen analysis" / "camera analysis" and the natural forms go straight to that source's selection; the
// answer to the question opens the selection; "never mind" ends it. Production look.ts, Qwen responder, hybrid brain and
// standalone Apple brain, with a scripted launcher (no camera, screen, MLX or Mac claim).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { lookRequest, lookQuestionFor, lookClarificationAnswer, lookState, resetLookForTests, lookClarifying, LOOK_CLARIFY_TTL_MS, subscribeLook } from '../../src/utils/tai/senses/look';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';

// v6.8.5.3 Gate B — the native look seam (one fixture still; the launcher's slot binding answers yes).
const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg');
const captured: Array<{ source: string }> = [];
let refN = 0;
const lookDeps: DirectLookDeps = {
  cameras: async () => [{ id: 'cam-1', label: 'FaceTime HD Camera', kind: 'builtIn' }],
  displays: async () => [{ id: 'display-1', label: 'Built-in Retina Display' }],
  ready: async () => ({ passed: true }),
  capture: async o => { captured.push({ source: o.source }); return { imageRef: `img-${String(++refN).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: createHash('sha256').update(still).digest('hex'), preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true }; },
  bind: async () => ({ ok: true, confirmed: true }),
};

proves({ claim: ['v6852.look_intents'], id: 'v6852.b1.owner_phrases_map_to_the_right_look', evidence: 'production-behavior', sourceRef: 'look.ts lookRequest / lookQuestionFor' }, () => {
  const cases: Array<[string, ReturnType<typeof lookRequest>]> = [
    ['TAI, visual analysis', 'ask'], ['Tai visual analysis.', 'ask'], ['hey TAI, vision analysis', 'ask'], ['visual analysis', 'ask'], ['can you run a visual check', 'ask'],
    ['TAI, screen analysis', 'screen'], ['screen check please', 'screen'], ['analyze my screen', 'screen'], ["TAI, what's wrong with my screen?", 'screen'], ['what is on the screen', 'screen'], ['look at this window', 'screen'],
    ['TAI, camera analysis', 'camera'], ['webcam check', 'camera'], ['TAI, what am I holding?', 'camera'], ["what's in my hand", 'camera'], ['look at me', 'camera'], ['can you see me on the camera', 'camera'],
    // Ordinary conversation is not a look request.
    ['what is visual analysis in statistics, explain the method in detail', null], ['tell me about cameras', null], ['I analyzed my data', null], ['hello TAI', null], ['what am I doing tomorrow', null],
  ];
  for (const [text, want] of cases) assert.equal(lookRequest(text), want, text);
  assert.equal(lookQuestionFor('TAI, camera analysis', 'camera'), 'Describe what you can see in this camera still.', 'a source-only alias carries a neutral question');
  assert.equal(lookQuestionFor('TAI, screen analysis', 'screen'), 'Describe this screen and point out anything that looks wrong.');
  assert.equal(lookQuestionFor("TAI, what's wrong with my screen?", 'screen'), "TAI, what's wrong with my screen?", 'a natural question keeps the owner\'s words');
  for (const [text, want] of [['screen', 'screen'], ['the camera', 'camera'], ['Camera, please', 'camera'], ['my display', 'screen'], ['use the webcam', 'camera'], ['never mind', 'cancel'], ['neither', 'cancel'], ['no thanks', 'cancel'],
    ['screen or camera', null], ['what time is it in Tokyo right now please tell me', null], ['tell me a joke', null]] as const)
    assert.equal(lookClarificationAnswer(text), want, text);
});

// Scripted launcher: Qwen is ready; nothing may capture or generate during a clarification.
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const calls: string[] = [];
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); calls.push(url.replace(/^\/launcher/, '')); const requestId = init?.body ? JSON.parse(String(init.body)).requestId : 'x';
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text: 'Hi.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId })).join('\n'), { status: 200 });
  return Response.json({ ok: true });
}) as typeof fetch;

await provesAsync({ claim: ['v6852.look_clarification', 'v6852.look_intents'], id: 'v6852.b1.visual_analysis_asks_screen_or_camera_and_captures_nothing', evidence: ['production-behavior'], sourceRef: 'qwenResponder.respond → lookRequest ask → askLookSource (clarifying, host sentence) → next turn lookClarificationAnswer → requestLook(source, question)' }, async () => {
  resetLookForTests(); calls.length = 0;
  const qwen = createQwenResponder({ fetchImpl: scripted, pollMs: 1, lookDeps });
  await qwen.prepare!(new AbortController().signal);
  const before = calls.length, phases: string[] = []; subscribeLook(s => { if (phases.at(-1) !== s.phase) phases.push(s.phase); });
  const routes: TaiTurnRoute[] = [];
  assert.equal(await qwen.respond('TAI, visual analysis', { turnIndex: 1, onRoute: r => routes.push(r) }), 'Screen or camera?');
  assert.equal(routes.at(-1)!.answeredBy, 'none'); assert.match(routes.at(-1)!.reason ?? '', /Nothing selected or captured/);
  assert.equal(lookState().phase, 'clarifying'); assert.equal(lookState().source, null); assert.equal(lookClarifying(), true);
  assert.deepEqual(calls.slice(before), [], 'the question made no launcher call: no capture, consent or generation');
  // v6.8.5.3 Gate B: the answer IS the authorization (typed owner turn): one capture and one local analysis, no pane.
  const said = await qwen.respond('camera', { turnIndex: 2, origin: 'typed' });
  assert.equal(said, 'Hi.'); assert.equal(captured.length, 1); assert.equal(captured[0].source, 'camera');
  assert.equal(lookState().evidence?.question, 'Describe what you can see in this camera still.');
  const gen = calls.filter(c => c.endsWith('/generate')).length;
  assert.equal(gen, 1, 'one local analysis with the image');
  assert.deepEqual(phases.slice(0, 2), ['clarifying', 'idle']);
  assert.ok(!phases.includes('confirming') || phases.indexOf('confirming') < phases.indexOf('sending'), 'the integrity check ran automatically; no card waited');
  // A direct request skips the question (and still captures exactly once).
  resetLookForTests(); captured.length = 0;
  await qwen.respond("TAI, what's wrong with my screen?", { turnIndex: 3, origin: 'typed' });
  assert.equal(captured.length, 1); assert.equal(captured[0].source, 'screen'); assert.equal(lookState().evidence?.question, "TAI, what's wrong with my screen?");
  // "Never mind" ends it with nothing captured; an unrelated reply ends the question and is answered normally.
  resetLookForTests();
  await qwen.respond('TAI, vision analysis', { turnIndex: 4 });
  assert.match(await qwen.respond('never mind', { turnIndex: 5 }), /won't look\. Nothing was captured/);
  assert.equal(lookState().phase, 'idle');
  await qwen.respond('visual analysis', { turnIndex: 6 });
  const generated = calls.filter(c => c.endsWith('/generate')).length, capturedBefore = captured.length;
  assert.equal(await qwen.respond('what time is it in Tokyo right now please tell me', { turnIndex: 7 }), 'Hi.', 'an unrelated turn is an ordinary model turn');
  assert.equal(calls.filter(c => c.endsWith('/generate')).length, generated + 1); assert.equal(lookState().phase, 'idle');
  assert.equal(captured.length, capturedBefore, 'an unrelated reply to the question captures nothing');
});

await provesAsync({ claim: ['v6852.look_clarification'], id: 'v6852.b1.the_question_expires_unanswered', evidence: ['production-behavior'], sourceRef: 'look.ts askLookSource expiry (LOOK_CLARIFY_TTL_MS)' }, async () => {
  let t = 1_000_000; resetLookForTests(() => t);
  const qwen = createQwenResponder({ fetchImpl: scripted, pollMs: 1 });
  await qwen.prepare!(new AbortController().signal);
  await qwen.respond('TAI, visual analysis', { turnIndex: 1 });
  assert.equal(lookClarifying(), true);
  t += LOOK_CLARIFY_TTL_MS + 1;
  assert.equal(lookClarifying(), false, 'a stale question is not answered a minute later');
  const generated = calls.filter(c => c.endsWith('/generate')).length;
  await qwen.respond('camera', { turnIndex: 2 });
  assert.equal(calls.filter(c => c.endsWith('/generate')).length, generated + 1, '"camera" after expiry is an ordinary turn');
  assert.notEqual(lookState().phase, 'requested');
  resetLookForTests();
});

await provesAsync({ claim: ['v6852.look_clarification', 'v6852.look_intents'], id: 'v6852.b1.hybrid_routes_the_question_and_its_answer_to_qwen_apple_alone_says_it_cannot_see', evidence: ['production-behavior'], sourceRef: 'hybridBrain.respond (lookRequest | lookClarifying → Qwen); appleBrain.respond standalone → lookUnsupportedReason' }, async () => {
  resetLookForTests();
  const seen: string[] = [];
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(t) { seen.push(t); return 'ok'; } };
  const routes: TaiTurnRoute[] = [];
  const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'look', invoke: (async () => { throw new Error('Apple must not be asked'); }) as never }), route: async () => ({ decisionId: 'd', answer: 'apple', tier: 'rules', reason: 'fast lane' }) });
  await hybrid.respond('TAI, visual analysis', { turnIndex: 1, onRoute: r => routes.push(r) });
  // The test Qwen stands in for the responder; put the look module in the state the real responder would.
  const { askLookSource } = await import('../../src/utils/tai/senses/look'); askLookSource();
  await hybrid.respond('screen', { turnIndex: 2, onRoute: r => routes.push(r) });
  assert.deepEqual(seen, ['TAI, visual analysis', 'screen'], 'both the request and its answer went to Qwen');
  assert.ok(routes.filter(r => r.intent === 'look').length >= 2);
  // Apple Intelligence standing alone cannot see: the host says so and nothing is invoked.
  resetLookForTests();
  let invoked = 0;
  const apple = createAppleBrain({ invoke: (async () => { invoked++; return { result: {}, receipt: {} }; }) as never });
  const r: TaiTurnRoute[] = [];
  const said = await apple.respond('TAI, camera analysis', { turnIndex: 1, onRoute: x => r.push(x) });
  assert.match(said, /Apple conversation route does not receive images/); assert.equal(invoked, 0); assert.equal(r[0].answeredBy, 'none');
  assert.equal(lookState().phase, 'idle', 'nothing was requested');
});

finishEvidenceSuite('v6.8.5.2 Gate B1 — conversational look intents (production modules, scripted launcher; no camera, MLX or Mac claim)');
