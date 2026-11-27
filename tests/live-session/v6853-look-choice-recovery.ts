// v6.8.5.3 Gate E corrective — owner-Mac smoke regression: "What am I holding?" → "Which camera?" → Apple Speech heard
// "60" → TAI drifted into a model reply and the original question was lost. The pending choice now keeps the original
// question bound to its request, session, workspace, origin and expiry; an unclear answer is asked about again by the
// host; a valid one runs exactly one look for the ORIGINAL question. Plus the owner's explicit preferred camera, hardened
// target parsing, lifecycle cleanup and an independent Qwen + Apple voice continuity check. Production modules; scripted
// launcher, speech fixture and native seam (no camera, MLX or Mac claim).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createQwenResponder, qwenOwnerWords } from '../../src/utils/tai/qwenResponder';   // v6.8.7.4 D2: the owner's words follow LocAI's turn note
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { resetLookForTests, discardLook, noteLookSurface, lookState } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, forgetConversationPicksForTests, answerLookConsent, lookConsentRequest, lookChoicePending, lookChoiceOwnsTurn, parseLookTarget, setLookPreferredTarget, lookPreferredTarget, LOOK_CHOICE_TTL_MS, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const EMEET = { id: 'emeet-uid', label: 'eMeet C960', kind: 'external' }, IPHONE = { id: 'iphone-uid', label: 'iPhone Camera', kind: 'continuity' }, FACETIME = { id: 'ft-uid', label: 'FaceTime HD Camera', kind: 'built-in' };
let cams = [EMEET, IPHONE];
const calls: Array<{ path: string; body?: Record<string, any> }> = [];
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/tai/local/'), `local-only routing: ${url}`);
  const body = init?.body ? JSON.parse(String(init.body)) : undefined; calls.push({ path: url.replace(/^\/launcher/, ''), body });
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text: body.image ? 'You are holding a red mug.' : 'Sure.' }, { type: 'metrics', outputTokens: 3, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } });
  return Response.json({ ok: true });
}) as typeof fetch;
const captures: Array<{ source: string; deviceId?: string }> = [];
let n = 0;
const deps: DirectLookDeps = {
  cameras: async () => cams, displays: async () => [{ id: 'display-1', label: 'Studio Display' }], ready: async () => ({ passed: true }),
  capture: async o => { captures.push({ source: o.source, deviceId: o.deviceId });
    return { imageRef: `img-${String(++n).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true }; },
  bind: async () => ({ ok: true, confirmed: true }),
};
const gens = () => calls.filter(c => c.path.endsWith('/generate'));
const fresh = async () => {
  resetLookForTests(); __resetDirectLookForTests(); forgetConversationPicksForTests(); setLookPreferredTarget('camera', null); setLookPreferredTarget('screen', null);
  calls.length = 0; captures.length = 0; cams = [EMEET, IPHONE];
  const q = createQwenResponder({ fetchImpl: scripted, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal); return q;
};
const ctx = (origin: TaiResponderContext['origin'] = 'active-speech', sessionId = 'tai-s1'): TaiResponderContext => ({ turnIndex: 1, origin, sessionId });
const ASK = /Which camera: the eMeet camera or your iPhone\?/;   // v6.8.8.2 R4 (Ty): said naturally, no ordinals or model numbers

proves({ claim: undefined as never, id: 'v6853.e.target_parsing_is_recognizable_and_fail_closed', evidence: 'production-behavior', sourceRef: 'lookDirect.parseLookTarget' }, () => {
  const two = [EMEET, IPHONE];
  for (const [said, want] of [['first', 0], ['the first one', 0], ['second', 1], ['the second one', 1], ['number two', 1], ['2', 1], ['two', 1], ['option 1', 0], ['camera two', 1],
    ['the eMeet', 0], ['emeet', 0], ['e meet', 0], ['C960', 0], ['c 960', 0], ['the eMeet C960 please', 0], ['iPhone', 1], ['the iPhone camera', 1], ['TAI, the iPhone', 1]] as const)
    assert.equal(parseLookTarget(said, two), want, `"${said}"`);
  for (const said of ['60', '960', 'camera', 'the camera', 'camera feed', 'the camera feed', 'screen', 'feed', 'phone', 'the phone screen', 'third', 'number five', 'first, no, the iPhone', 'emeet or iphone', 'hmm', ''])
    assert.equal(parseLookTarget(said, two), null, `"${said}" identifies nothing`);
  assert.equal(parseLookTarget('yes', [IPHONE]), 0, 'one offered option: yes');
  assert.equal(parseLookTarget('yes', two), null, 'yes never picks among several');
  // Shared label words are not distinctive: "camera" in both labels, "Display" in both displays.
  assert.equal(parseLookTarget('display', [{ id: 'a', label: 'Studio Display' }, { id: 'b', label: 'Built-in Retina Display' }]), null);
  assert.equal(parseLookTarget('studio', [{ id: 'a', label: 'Studio Display' }, { id: 'b', label: 'Built-in Retina Display' }]), null, 'generic product words never select');
});

await provesAsync({ claim: undefined as never, id: 'v6853.e.owner_repro_unclear_answer_stays_pending_then_one_look_for_original_question', evidence: ['production-behavior'], sourceRef: 'qwenResponder → resolveLookChoice → lookChoiceClarification / directLook(original question)' }, async () => {
  for (const origin of ['active-speech', 'typed'] as const) {
    const q = await fresh();
    assert.match(await q.respond('What am I holding?', ctx(origin)), ASK, `${origin}: two cameras, no preference → asks`);
    assert.equal(captures.length, 0); assert.equal(gens().length, 0);
    const again = await q.respond('60', ctx(origin));
    assert.equal(again, 'I heard “60.” Did you mean the eMeet camera or your iPhone? Or say cancel.', `${origin}: deterministic host clarification`);
    assert.equal(captures.length, 0, '"60" is not proof of C960'); assert.equal(gens().length, 0, 'an unclear answer never becomes a general Qwen request');
    assert.ok(lookChoicePending('tai-s1'), 'the original task stays pending');
    assert.match(await q.respond('camera feed', ctx(origin)), /^I heard “camera feed\.” Did you mean/, 'generic words never guess');
    assert.equal(captures.length, 0);
    assert.equal(await q.respond('the eMeet', ctx(origin)), 'You are holding a red mug.');
    assert.deepEqual(captures, [{ source: 'camera', deviceId: 'emeet-uid' }], 'exactly one capture of the chosen camera');
    assert.equal(gens().length, 1, 'exactly one local inference');
    const g = gens()[0].body!;
    assert.equal(qwenOwnerWords(g.messages.at(-1).content), 'What am I holding?', 'the model answers the original question, not the selection text');
    assert.deepEqual(g.image, { ref: `img-${String(n).padStart(18, '0')}`, sha256: sha }, 'SHA-256 bound, by reference');
    assert.equal(lookState().phase, 'answered'); assert.equal(lookChoicePending('tai-s1'), false);
    assert.equal(await q.respond('first', ctx(origin)), 'Sure.', 'the answered choice is gone: a later "first" never captures');
    assert.equal(captures.length, 1); assert.equal(gens()[1].body!.image, undefined, 'the next turn carries no stale image');
  }
  // Three unclear answers end it, fail-closed.
  const q = await fresh();
  await q.respond('What am I holding?', ctx());
  await q.respond('60', ctx()); await q.respond('hmm', ctx());
  assert.match(await q.respond('the thing', ctx()), /still couldn't tell which camera you meant, so I didn't look\. Nothing was captured/);
  assert.equal(lookChoicePending('tai-s1'), false); assert.equal(captures.length, 0); assert.equal(gens().length, 0);
  // Ordinals and the second device.
  const q2 = await fresh();
  await q2.respond('What am I holding?', ctx()); await q2.respond('number two', ctx());
  assert.deepEqual(captures.map(c => c.deviceId), ['iphone-uid']);
});

await provesAsync({ claim: undefined as never, id: 'v6853.e.preferred_camera_is_explicit_and_never_substituted', evidence: ['production-behavior'], sourceRef: 'lookDirect.lookPreferredTarget → directLook (no implicit default)' }, async () => {
  let q = await fresh();
  assert.equal(lookPreferredTarget('camera'), null, 'no preference unless the owner sets one');
  setLookPreferredTarget('camera', { id: EMEET.id, label: EMEET.label });
  assert.equal(await q.respond('What am I holding?', ctx()), 'You are holding a red mug.', 'preferred eMeet: no app-level choice prompt');
  assert.deepEqual(captures.map(c => c.deviceId), ['emeet-uid']); assert.equal(lookChoicePending('tai-s1'), false);
  // Preferred camera missing: no silent switch (not even to a built-in camera); TAI asks, the question kept.
  q = await fresh(); setLookPreferredTarget('camera', { id: EMEET.id, label: EMEET.label }); cams = [IPHONE, FACETIME];
  assert.match(await q.respond('What am I holding?', ctx()), /^Your preferred camera, eMeet C960, isn't available right now, so I didn't switch to another one\. Which camera: your iPhone or the built-in camera\?/);
  assert.equal(captures.length, 0);
  assert.equal(await q.respond('the FaceTime one', ctx()), 'You are holding a red mug.');
  assert.deepEqual(captures.map(c => c.deviceId), ['ft-uid']); assert.equal(qwenOwnerWords(gens()[0].body!.messages.at(-1).content), 'What am I holding?');
  assert.deepEqual(lookPreferredTarget('camera'), { id: EMEET.id, label: EMEET.label }, 'answering once never rewrites the preference');
  // Only one other camera: asks yes/cancel rather than using it.
  q = await fresh(); setLookPreferredTarget('camera', { id: EMEET.id, label: EMEET.label }); cams = [IPHONE];
  assert.match(await q.respond('What am I holding?', ctx()), /didn't switch to another one\. Should I use your iPhone\?$/);
  assert.equal(captures.length, 0);
  assert.equal(await q.respond('yes', ctx()), 'You are holding a red mug.'); assert.deepEqual(captures.map(c => c.deviceId), ['iphone-uid']);
  // Without a preference, array order never decides: two non-built-in cameras always ask.
  q = await fresh(); cams = [IPHONE, EMEET];
  assert.match(await q.respond('look at me', ctx()), /Which camera: /); assert.equal(captures.length, 0);
  // A preferred display works the same way for screen looks.
  q = await fresh(); setLookPreferredTarget('screen', { id: 'display-9', label: 'Old Display' });
  assert.match(await q.respond('look at my screen', ctx()), /Your preferred screen, Old Display, isn't available right now/); assert.equal(captures.length, 0);
});

await provesAsync({ claim: undefined as never, id: 'v6853.e.cancel_new_intent_stop_expiry_session_navigation_and_disappearance_clean_up', evidence: ['production-behavior'], sourceRef: 'resolveLookChoice lapse/cancel/new-intent; choice bound to look operation, session and surface; directLook revalidation' }, async () => {
  const pend = async (sessionId = 'tai-s1') => { const q = await fresh(); assert.match(await q.respond('What am I holding?', ctx('active-speech', sessionId)), ASK); return q; };
  // Explicit cancel.
  let q = await pend();
  assert.equal(await q.respond('never mind', ctx()), "Okay, I won't look. Nothing was captured.");
  assert.equal(await q.respond('first', ctx()), 'Sure.'); assert.equal(captures.length, 0, 'no later capture');
  // New unrelated request: ends the choice, answered normally, without an image.
  q = await pend();
  assert.equal(await q.respond("what's the weather like tomorrow?", ctx()), 'Sure.');
  assert.equal(gens().length, 1); assert.equal(gens()[0].body!.image, undefined); assert.equal(lookChoicePending('tai-s1'), false);
  assert.equal(await q.respond('the eMeet', ctx()), 'Sure.'); assert.equal(captures.length, 0, 'a stale pick never resurfaces');
  // Routing predicate (hybrid brain / conductor) agrees and ends the choice on a new intent.
  q = await pend(); assert.equal(lookChoiceOwnsTurn('60', 'tai-s1'), true); assert.equal(lookChoiceOwnsTurn('second', 'tai-s1'), true);
  // v6.8.8.2 R4 (Ty): while the choice is pending his turn goes to the look reader, which decides whether it is an answer
  // (rules, then Apple's model); a new look request still ends it here, and the reader's "other" ends it in the responder.
  assert.equal(lookChoiceOwnsTurn('tell me a joke about penguins', 'tai-s1'), true); assert.equal(lookChoicePending('tai-s1'), true);
  assert.equal(await q.respond('tell me a joke about penguins', ctx()), 'Sure.'); assert.equal(lookChoicePending('tai-s1'), false);
  q = await pend(); assert.equal(lookChoiceOwnsTurn('look at my screen', 'tai-s1'), false); assert.equal(lookChoicePending('tai-s1'), false);
  // Session stop (the host discards the look operation): a later pick says it lapsed; nothing captured.
  q = await pend(); discardLook('session-ended');
  assert.match(await q.respond('the eMeet', ctx()), /question about which camera to use was cancelled, so I didn't look\. Nothing was captured/);
  assert.equal(captures.length, 0);
  // A different session never inherits it.
  q = await pend('tai-old');
  assert.equal(await q.respond('first', ctx('active-speech', 'tai-new')), 'Sure.'); assert.equal(captures.length, 0);
  // Expiry.
  q = await pend(); const realNow = Date.now; Date.now = () => realNow() + LOOK_CHOICE_TTL_MS + 1;
  try { assert.match(await q.respond('second', ctx()), /timed out, so I didn't look/); } finally { Date.now = realNow; }
  assert.equal(captures.length, 0);
  // Invalidating navigation.
  q = await fresh(); noteLookSurface('hub'); await q.respond('What am I holding?', ctx()); noteLookSurface('projects');
  assert.match(await q.respond('the iPhone', ctx()), /ended when the workspace changed/); assert.equal(captures.length, 0);
  noteLookSurface(null);
  // The chosen camera disappears before capture: revalidated, asked again with the original question kept.
  q = await pend(); cams = [IPHONE];
  assert.match(await q.respond('the eMeet', ctx()), /^The eMeet C960 isn't available any more, so I didn't look\. Should I use your iPhone\?/);
  assert.equal(captures.length, 0);
  assert.equal(await q.respond('yes', ctx()), 'You are holding a red mug.'); assert.equal(qwenOwnerWords(gens()[0].body!.messages.at(-1).content), 'What am I holding?');
  // Ambient-originated answer still needs the 8-second confirmation; Cancel captures nothing.
  q = await pend();
  const p = q.respond('the eMeet', ctx('ambient-wake'));
  await new Promise(r => setTimeout(r, 5)); const req = lookConsentRequest();
  assert.ok(req && req.source === 'camera', 'ambient pick → visible confirmation');
  answerLookConsent(req!.id, false);
  assert.match(await p, /didn't look at your camera\. Nothing was captured/); assert.equal(captures.length, 0);
});

// ── a real controller + Apple speech fixture: the owner's reproduction, and conversation continuity ────────────────
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_TAI_SPEECH_FIXTURE' ? '1' : undefined });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const port = (server.address() as { port: number }).port;
let reply = (body: Record<string, any>) => body.image ? 'You are holding a red mug.' : 'Okay.';
const localFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  assert.ok(path.startsWith('/launcher/tai/'), `Unexpected network ${path}`);
  if (!path.startsWith('/launcher/tai/local/')) return realFetch(`http://127.0.0.1:${port}${path.slice('/launcher'.length)}`, init);
  if (path.endsWith('/generate')) { const body = JSON.parse(String(init!.body)); calls.push({ path: '/tai/local/generate', body });
    return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 20 }, { type: 'text', text: reply(body) }, { type: 'metrics', outputTokens: 4, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } }); }
  return scripted(input, init);
}) as typeof fetch;
const bridge = launcherSpeechBridge(localFetch);
const until = async (cond: () => boolean, label: string) => { const end = Date.now() + 6000; while (!cond()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const assistants = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
const speak = async (c: TaiSessionController, text: string) => {
  const before = assistants(c).filter(t => t.delivery === 'heard').length;
  await bridge.post('/tai/speech/command', { cmd: 'simulate', text });
  await until(() => assistants(c).filter(t => t.delivery === 'heard').length > before, `spoken turn "${text}"`);
  return assistants(c).at(-1)!;
};
try {
  await provesAsync({ claim: undefined as never, id: 'v6853.e.live_controller_apple_voice_reproduction_recovers', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'TaiSessionController → Apple speech (spoken finals) → Qwen responder → resolveLookChoice → directLook → /generate' }, async () => {
    await fresh();
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: createQwenResponder({ fetchImpl: localFetch, lookDeps: deps }), speechTimeoutMs: 5000 }) } });
    await c.start('qwen-local');
    assert.match((await speak(c, 'What am I holding?')).generatedText, ASK);
    const clarify = await speak(c, '60');
    assert.match(clarify.generatedText, /^I heard “60\.” Did you mean the eMeet camera or your iPhone\?/);
    assert.equal(clarify.route?.answeredBy, 'none', 'the host answered, not the model'); assert.match(clarify.route?.reason ?? '', /unclear answer \(1\/3\); original question kept/);
    assert.equal(captures.length, 0); assert.equal(gens().length, 0);
    const answer = await speak(c, 'the eMeet');
    assert.match(answer.generatedText, /red mug/); assert.equal(answer.generationReceipt?.image?.outcome, 'answered');
    assert.equal(answer.generationReceipt?.image?.origin, 'active-speech'); assert.equal(answer.generationReceipt?.image?.target, 'eMeet C960');
    assert.deepEqual(captures.map(x => x.deviceId), ['emeet-uid']); assert.equal(gens().length, 1);
    assert.equal(qwenOwnerWords(gens()[0].body!.messages.at(-1).content), 'What am I holding?');
    const next = await speak(c, 'Thanks. What colour was it?');
    assert.equal(gens()[1].body!.image, undefined, 'the next normal turn gets no stale image');
    const hist = gens()[1].body!.messages as Array<{ role: string; content: string }>;
    assert.ok(hist.some(m => m.role === 'user' && m.content === 'What am I holding?') && hist.some(m => m.role === 'assistant' && /red mug/.test(m.content)), 'but it keeps the conversation');
    assert.ok((next.generationReceipt?.history?.messages ?? 0) >= 6);
    discardLook('session-ended'); await c.stop();
  });

  await provesAsync({ claim: undefined as never, id: 'v6853.e.qwen_apple_voice_multi_turn_continuity', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'TaiSessionController.getConversation → Apple speech / local text → qwenResponder historyMessages → receipt.history (counts + turn ids)' }, async () => {
    await fresh();
    reply = body => { const users = (body.messages as Array<{ role: string }>).filter(m => m.role === 'user').length; return `Reply ${users}.`; };
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: createQwenResponder({ fetchImpl: localFetch, lookDeps: deps }), speechTimeoutMs: 5000 }) } });
    await c.start('qwen-local');
    const lines = ['My sister is called Priya.', 'She lives in Lisbon.', 'Where does my sister live?'];
    await speak(c, lines[0]); await c.say(lines[1]); await speak(c, lines[2]);   // spoken, typed, spoken
    const bodies = gens().map(g => g.body!);
    assert.equal(bodies.length, 3);
    bodies.forEach((b, i) => {
      const msgs = b.messages as Array<{ role: string; content: string }>;
      assert.equal(qwenOwnerWords(msgs.at(-1)!.content), lines[i], 'the current turn is last, once');
      assert.deepEqual(msgs.slice(1, -1).filter(m => m.role === 'user').map(m => m.content), lines.slice(0, i), `turn ${i + 1}: every prior owner turn reached the model`);
      assert.deepEqual(msgs.slice(1, -1).filter(m => m.role === 'assistant').map(m => m.content), Array.from({ length: i }, (_, k) => `Reply ${k + 1}.`), `turn ${i + 1}: every prior TAI turn reached the model`);
      assert.equal(b.image, undefined);
    });
    const snap = c.getSnapshot(), a = assistants(c);
    const ids = snap.turns.map(t => t.id);
    a.forEach((t, i) => {
      const h = t.generationReceipt?.history;
      assert.ok(h, 'structured history evidence on every receipt');
      assert.deepEqual({ messages: h!.messages, userTurns: h!.userTurns, assistantTurns: h!.assistantTurns }, { messages: 2 * i, userTurns: i, assistantTurns: i });
      assert.deepEqual(h!.turnIds, ids.slice(0, 2 * i), 'turn ids, in order, of exactly the prior turns');
      assert.ok(!JSON.stringify(h).includes('Priya') && !JSON.stringify(h).includes('Lisbon'), 'no raw private content in the evidence');
    });
    await c.stop();
    // The typed-only local text transport carries the same history.
    calls.length = 0;
    const t = new TaiSessionController({ adapters: { 'qwen-text': () => createLocalTextAdapter(createQwenResponder({ fetchImpl: localFetch, lookDeps: deps })) } });
    await t.start('qwen-text'); await t.say('one'); await t.say('two');
    assert.deepEqual((gens()[1].body!.messages as Array<{ role: string; content: string }>).slice(1).map((m, i, all) => `${m.role}:${i === all.length - 1 ? qwenOwnerWords(m.content) : m.content}`), ['user:one', 'assistant:Reply 1.', 'user:two']);
    await t.stop();
  });
} finally { server.close(); }

proves({ claim: undefined as never, id: 'v6853.e.local_only', evidence: 'production-behavior', sourceRef: 'lookDirect deps + qwenResponder local routes' }, () => {
  assert.ok(calls.every(c => c.path.startsWith('/tai/local/')), 'launcher-local only');
});

finishEvidenceSuite('v6.8.5.3 Gate E corrective — conversational vision: pending camera choice survives an unclear answer, explicit preferred camera, fail-closed parsing, lifecycle cleanup, Qwen + Apple voice continuity (scripted; no camera, MLX or Mac claim)');
