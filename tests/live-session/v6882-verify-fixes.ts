// v6.8.8.2 verification fixes (Ty, 11-25, on 31d8c065): R1 looks with Qwen stopped, R2 "Ask TIA" about a picture he
// gives her, R4 no narrated look and the "which camera?" reader, R5 an answer to her own offer is never a hold, R6 a late
// continuation joins its turn, R7 the bridge line in her own voice. (R3 is proved at the adapter call site in
// v688-gate-a-turn-taking.ts.) Real modules; models, the launcher and LocAI Senses are stand-ins or the fixture twin.
// $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { createQwenService } from '../../scripts/locai-qwen-service.mjs';
import { createNativeServices, lookReadyFor, lookBrainOf } from '../../scripts/tai-native/services.mjs';
import { capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { directLook, namedInRequest, spokenDeviceName, spokenOptions, parseLookTarget, readLookChoice, lookChoiceOwnsTurn, lookChoiceClarification, __resetDirectLookForTests, type DirectLookDeps, type LookTargetOption } from '../../src/utils/tai/senses/lookDirect';
import { giveLook, resetLookForTests, lookFor, takeLook, lookInstruction, type LookCapture } from '../../src/utils/tai/senses/look';
import { claimsLook, noteLookOnTurn, resetActionStatesForTests, LOOK_NOT_DONE } from '../../src/utils/tai/capabilities/actionState';
import { withActionTruth } from '../../src/utils/tai/capabilities/actionTruth';
import { endsAsking } from '../../src/utils/tai/router/conversation';
import { createHybridBrain, type RouteDecision, type TurnRouter } from '../../src/utils/tai/brains/hybridBrain';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { bridgePrompt, BRIDGE_INSTRUCTIONS } from '../../src/utils/tai/floor/lookupBridge';
import { LATE_JOIN_MS } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6882.verify' as never, evidence: 'production-behavior' as const };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
type Handle = (url: URL, req: import('node:http').IncomingMessage, json: (c: number, b: unknown) => void, res: import('node:http').ServerResponse) => Promise<boolean>;
async function serve(handle: Handle): Promise<{ server: Server; port: number }> {
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  return { server, port: (server.address() as { port: number }).port };
}

/* ── R1: a look is gated on the brain that receives the picture ── */
await provesAsync({ ...C, id: 'v6882.r1.the_gate_follows_the_brain_that_looks', sourceRef: 'tai-native/services.mjs lookReadyFor, lookBrainOf' }, async () => {
  let qwenAsked = 0;
  const qwenReady = async () => { qwenAsked++; return { ready: false, reason: 'Start Qwen first; nothing was captured.' }; };
  assert.deepEqual(await lookReadyFor('apple', { qwenReady }), { ready: true, brain: 'apple' });
  assert.equal(qwenAsked, 0, "Apple on device never waits on Qwen");
  const pcc = (s: unknown) => lookReadyFor('pcc', { qwenReady, pccStatus: () => s as never });
  assert.deepEqual(await pcc({ state: 'ready', image: 'taken' }), { ready: true, brain: 'pcc' });
  assert.match(String((await pcc({ state: 'ready', image: 'ignored' })).reason), /pcc1-image/);
  assert.match(String((await pcc({ state: 'stopped', image: 'taken' })).reason), /not ready/);
  assert.equal(qwenAsked, 0, 'the private cloud never waits on Qwen');
  assert.equal((await lookReadyFor('qwen', { qwenReady })).ready, false); assert.equal(qwenAsked, 1, 'Qwen is checked only when he looks');
  assert.equal(lookBrainOf(undefined), 'qwen', 'a page that names no brain is gated as before'); assert.equal(lookBrainOf('nonsense'), 'qwen');
});

await provesAsync({ ...C, id: 'v6882.r1.a_camera_and_a_screen_look_work_with_qwen_stopped', evidence: 'production-behavior', sourceRef: 'Qwen service (never launched) slot + native look route (Senses twin) with locai-tai-services lookSink → /tai/local/vision/confirm' }, async () => {
  const root = process.cwd();
  const q = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform });
  const lookSink = { ...q.vision, ready: (brain: string) => lookReadyFor(brain, { qwenReady: () => q.vision.ready(), pccStatus: () => ({ state: 'ready', image: 'taken' }) }) };
  const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink });
  const S = await serve(async (u, req, j, r) => (await q.handle(u, req, j, r)) || n.handle(u, req, j, r));
  try {
    const post = (p: string, b: unknown) => fetch(`http://127.0.0.1:${S.port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
    assert.notEqual((await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).state, 'ready', 'Qwen is not running');
    const grant = async (capability: string) => (await (await post('/tai/native/consent/grant', { capability, ...(capability === 'camera-look' ? { purpose: 'owner-look' } : {}) })).json()).consentRef;
    // Qwen's own gate still refuses when Qwen is the brain.
    const refused = await post('/tai/native/look', { app: 'senses', source: 'screen', target: 'display-1', for: 'qwen', consentRef: await grant('screen-look') });
    assert.equal(refused.status, 409); assert.match((await refused.json()).error, /Start Qwen first/);
    for (const [source, brain] of [['screen', 'apple'], ['camera', 'pcc'], ['camera', 'apple']] as const) {
      const r = await post('/tai/native/look', { app: 'senses', source, ...(source === 'screen' ? { target: 'display-1' } : {}), for: brain, consentRef: await grant(`${source}-look`) });
      assert.equal(r.status, 200, `${source} for ${brain}`);
      const shot = await r.json();
      assert.equal(shot.for, brain); assert.match(shot.preview, /^data:image\/jpeg;base64,/);
      const sha = createHash('sha256').update(Buffer.from(shot.preview.split(',')[1], 'base64')).digest('hex');
      assert.equal(sha, shot.sha256, 'the preview is the held picture');
      assert.equal((await post('/tai/local/vision/confirm', { imageRef: shot.imageRef, sha256: sha })).status, 200, 'the hash binding works with Qwen stopped');
      assert.ok(q.vision.take(shot.imageRef, sha).image, 'and the confirmed picture can be handed to the brain that looks');
    }
    // Consent is unchanged: no grant, no capture.
    assert.equal((await post('/tai/native/look', { app: 'senses', source: 'screen', target: 'display-1', for: 'apple' })).status, 403);
  } finally { q.shutdown(); await n.shutdown(); await new Promise<void>(r => S.server.close(() => r())); }
});

await provesAsync({ ...C, id: 'v6882.r1.direct_look_skips_qwens_check_unless_qwen_looks', sourceRef: 'senses/lookDirect.ts directLook brain → deps.ready only for qwen; capture({ for })' }, async () => {
  const run = async (brain?: 'pcc' | 'apple' | 'qwen') => {
    resetLookForTests(); __resetDirectLookForTests();
    const asked: Array<string | undefined> = []; let readied = 0;
    const deps: DirectLookDeps = { cameras: async () => [{ id: 'cam-1', label: 'FaceTime HD Camera', kind: 'built-in' }], displays: async () => [],
      ready: async () => { readied++; throw new Error('Start Qwen first; nothing was captured.'); },
      // (a picture with content: since v6.8.8.2 Gate F (F3.2) a camera frame with mean luminance under 8 or spread under 4 is taken again and then refused)
      capture: async o => { asked.push(o.for); return { imageRef: 'img-000000000000000001', expiresAt: Date.now() + 60_000, sha256: createHash('sha256').update(Buffer.from(PNG, 'base64')).digest('hex'), preview: `data:image/png;base64,${PNG}`, source: 'camera', width: 1, height: 1, bytes: 68, captureMs: 5, meanLuminance: 120, luminanceSpread: 40, kept: false, fixture: true } as LookCapture; },
      bind: async () => ({ ok: true, confirmed: true }) };
    const r = await directLook({ source: 'camera', question: 'What am I holding?', origin: 'typed', heard: 'What am I holding?', deps, ...(brain ? { brain } : {}) });
    return { r, asked, readied };
  };
  for (const brain of ['pcc', 'apple'] as const) {
    const { r, asked, readied } = await run(brain);
    assert.equal(r.kind, 'look', brain); assert.equal(readied, 0, `${brain}: Qwen's check is never asked`); assert.deepEqual(asked, [brain]);
  }
  const q = await run('qwen');
  assert.equal(q.r.kind, 'reply'); assert.match(q.r.kind === 'reply' ? q.r.text : '', /Start Qwen first/); assert.equal(q.asked.length, 0, 'nothing captured for Qwen when he is not ready');
});

/* ── R2: "Ask TIA" about a picture he gives her ── */
await provesAsync({ ...C, id: 'v6882.r2.a_given_picture_takes_the_looks_bound_path', sourceRef: 'consent.mjs given-image; services.mjs /tai/native/give-image → Qwen service slot (source given) → /tai/local/vision/confirm' }, async () => {
  assert.equal(capabilityFor('imageSource', 'give', {}), 'given-image');
  const root = process.cwd();
  const q = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform });
  const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink: { ...q.vision, ready: (b: string) => lookReadyFor(b, { qwenReady: () => q.vision.ready() }) } });
  const S = await serve(async (u, req, j, r) => (await q.handle(u, req, j, r)) || n.handle(u, req, j, r));
  try {
    const post = (p: string, b: unknown) => fetch(`http://127.0.0.1:${S.port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
    const dataUri = `data:image/png;base64,${PNG}`;
    assert.equal((await post('/tai/native/give-image', { app: 'senses', dataUri })).status, 403, 'no grant: nothing held');
    const ref = (await (await post('/tai/native/consent/grant', { capability: 'given-image' })).json()).consentRef;
    const r = await post('/tai/native/give-image', { app: 'senses', dataUri, width: 1, height: 1, consentRef: ref });
    assert.equal(r.status, 200);
    const held = await r.json();
    assert.equal(held.source, 'given'); assert.equal(held.for, undefined, 'no brain gates a given picture until a turn takes it');
    assert.equal((await post('/tai/native/give-image', { app: 'senses', dataUri, consentRef: ref })).status, 403, 'single use');
    assert.equal((await post('/tai/native/give-image', { app: 'senses', dataUri: 'data:image/gif;base64,R0lGOD', consentRef: (await (await post('/tai/native/consent/grant', { capability: 'given-image' })).json()).consentRef })).status, 422);
    const sha = createHash('sha256').update(Buffer.from(PNG, 'base64')).digest('hex');
    assert.equal(held.sha256, sha);
    assert.equal((await post('/tai/local/vision/confirm', { imageRef: held.imageRef, sha256: sha })).status, 200);
    assert.equal((await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).vision.pending.source, 'given');
  } finally { q.shutdown(); await n.shutdown(); await new Promise<void>(r => S.server.close(() => r())); }
});

await provesAsync({ ...C, id: 'v6882.r2.ask_tia_arms_the_picture_for_his_turn_and_apple_answers_it', sourceRef: 'senses/look.ts giveLook → showCapture → confirmLook; qwenResponder (pcc transport) takeLook → answerPictureOnDevice, consent owner-image' }, async () => {
  resetLookForTests();
  const sha = createHash('sha256').update(Buffer.from(PNG, 'base64')).digest('hex');
  const posted: Array<{ path: string; body: Record<string, unknown> }> = [];
  const armed = await giveLook({ dataUri: `data:image/png;base64,${PNG}`, name: 'receipt.png', retain: false,
    fit: async uri => ({ dataUri: uri, width: 1, height: 1 }), grant: async () => ({ consentRef: 'c-1' }),
    post: async <T,>(path: string, body: unknown) => { posted.push({ path, body: body as Record<string, unknown> }); if (path === '/tai/local/vision/confirm') return { ok: true, confirmed: true } as T; return { imageRef: 'img-00000000000000000a', expiresAt: Date.now() + 60_000, sha256: sha, bytes: 68 } as T; } });
  assert.equal(posted[0]!.path, '/tai/native/give-image'); assert.equal(posted[0]!.body.consentRef, 'c-1');
  assert.equal(armed.capture.source, 'given'); assert.equal(armed.question, null, 'his next turn takes it, typed or spoken');
  assert.ok(lookFor('What does this receipt say the total is?'), 'armed for his next turn');
  assert.match(lookInstruction(armed), /picture Ty gave you/);
  const fetchImpl = (async (url: string) => String(url).endsWith('/status') ? new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true }, image: 'ignored' })) : new Response('{}')) as typeof fetch;
  const asked: string[] = [];
  const pcc = createQwenResponder({ fetchImpl, transport: 'pcc', pollMs: 1, pictureToCloud: () => true, lookChoiceReader: null,
    fitPicture: async () => ({ image: { base64: PNG, mime: 'image/png' as const } }),
    applePicture: async prompt => { asked.push(prompt); return { ok: true, text: 'The total is $12.40.', ms: 5, ttftMs: 2, wallMs: 5 }; } });
  await pcc.prepare!(new AbortController().signal);
  const routes: Array<Record<string, unknown>> = [];
  const out = await pcc.respond('What does this receipt say the total is?', { turnIndex: 1, currentTurnId: 'u1', sessionId: 's', origin: 'typed', onRoute: (r: any) => routes.push(r), onText: () => {} } as never);
  assert.equal(out, 'The total is $12.40.'); assert.equal(asked.length, 1);
  assert.equal(Object.assign({}, ...routes).pictureBy, 'apple-on-device');
  assert.equal(lookFor('again?'), null, 'single use: the next turn has no picture');
  void takeLook;
});

/* ── R4: no narrated look; the camera reader; the camera in the same breath; the list said naturally ── */
const CAMS: LookTargetOption[] = [{ id: 'c1', label: 'EMEET SmartCam C960', kind: 'external' }, { id: 'c2', label: 'tyPhone Camera', kind: 'continuity' }, { id: 'c3', label: 'tyPhone Desk View Camera', kind: 'desk-view' }];
proves({ ...C, id: 'v6882.r4.the_camera_list_is_said_naturally', sourceRef: 'senses/lookDirect.ts spokenDeviceName, spokenOptions, lookChoiceClarification' }, () => {
  assert.deepEqual(spokenOptions(CAMS, 'camera'), ['the Emeet webcam', 'your iPhone', 'Desk View']);
  assert.equal(spokenDeviceName({ id: 'x', label: 'HD Webcam C615' }), 'the webcam', 'no model numbers');
  assert.equal(spokenDeviceName({ id: 'x', label: 'FaceTime HD Camera', kind: 'built-in' }), 'the built-in camera');
  const text = lookChoiceClarification({ kind: 'unclear', heard: 'sixty', source: 'camera', options: CAMS, attempt: 1, gaveUp: false });
  assert.doesNotMatch(text, /first:|second:|C960/); assert.match(text, /the Emeet webcam, your iPhone, or Desk View/);
});
proves({ ...C, id: 'v6882.r4.a_camera_named_in_the_same_breath_is_used', sourceRef: 'senses/lookDirect.ts namedInRequest, parseLookTarget (full cover)' }, () => {
  assert.equal(namedInRequest('What am I holding? You can use the tyPhone camera', CAMS), 1, "Ty's r1");
  assert.equal(namedInRequest('What am I holding? Use the eMeet', CAMS), 0);
  assert.equal(namedInRequest('What am I holding? Try Desk View', CAMS), 2);
  assert.equal(namedInRequest("What's the second thing in my hand?", CAMS), null, 'an ordinal in a question names no camera');
  assert.equal(namedInRequest('What am I holding?', CAMS), null);
  assert.equal(parseLookTarget('the tyPhone camera', CAMS), 1, 'the one option whose every name word was said');
  assert.equal(parseLookTarget('your iPhone', CAMS), 1);
});
await provesAsync({ ...C, id: 'v6882.r4.the_reader_reads_an_answer_with_noise_around_it', sourceRef: 'senses/lookDirect.ts lookChoiceOwnsTurn (pending owns the turn), readLookChoice (rules, then the model reader)' }, async () => {
  __resetDirectLookForTests(); resetLookForTests();
  const deps: DirectLookDeps = { cameras: async () => CAMS, displays: async () => [], ready: async () => undefined, capture: async () => { throw new Error('not here'); } };
  const ask = await directLook({ source: 'camera', question: 'What am I holding?', origin: 'active-speech', heard: 'What am I holding?', deps, sessionId: 's', brain: 'apple' });
  assert.equal(ask.kind, 'reply'); assert.match(ask.kind === 'reply' ? ask.text : '', /Which camera: the Emeet webcam, your iPhone, or Desk View\?/);
  const noisy = 'uh yeah okay so I guess just go with the phone one the phone camera thing please';
  assert.equal(lookChoiceOwnsTurn(noisy, 's'), true, 'a long answer with noise goes to the look reader');
  const reads: string[] = [];
  const r = await readLookChoice(noisy, 's', async reply => { reads.push(reply); return 1; });
  assert.equal(r.kind, 'chosen'); assert.equal(r.kind === 'chosen' && r.option.id, 'c2'); assert.equal(r.read, 'model'); assert.equal(reads.length, 1);
  // A genuinely new request: the reader says other and the choice ends.
  await directLook({ source: 'camera', question: 'What am I holding?', origin: 'active-speech', heard: 'What am I holding?', deps, sessionId: 's', brain: 'apple' });
  const other = await readLookChoice("Actually, what's the weather tomorrow in Pittsburgh?", 's', async () => 'other');
  assert.equal(other.kind, 'new-intent');
  // Rules first: an ordinal never asks the model.
  await directLook({ source: 'camera', question: 'What am I holding?', origin: 'active-speech', heard: 'What am I holding?', deps, sessionId: 's', brain: 'apple' });
  const ruled = await readLookChoice('the second one', 's', async () => { throw new Error('must not be asked'); });
  assert.equal(ruled.kind === 'chosen' && ruled.option.id, 'c2');
});
await provesAsync({ ...C, id: 'v6882.r4.a_narrated_look_with_no_look_on_the_turn_is_replaced', sourceRef: 'capabilities/actionTruth.ts guard → actionState.ts claimsLook, lookOnTurn' }, async () => {
  resetActionStatesForTests();
  for (const t of ["I'm switching to the tyPhone Camera now.", "I can't see anything with the tyPhone Camera.", "I'm looking through your webcam now."]) assert.ok(claimsLook(t), t);
  for (const t of ['The Steelers play Friday.', "I couldn't look at your camera: Start Qwen first. Nothing was shown to me.", 'Want me to look through your camera?']) assert.equal(claimsLook(t), null, t);
  const say = (reply: string): TaiResponder => ({ source: 'qwen-local', label: 'x', respond: async (_t: string, c: TaiResponderContext) => { c.onText?.(reply); return reply; } } as TaiResponder);
  const run = async (reply: string, turn: string) => { const routes: TaiTurnRoute[] = []; const out = await withActionTruth(say(reply)).respond('try the tyPhone camera', { turnIndex: 1, currentTurnId: turn, onRoute: r => routes.push(r), onText: () => {} } as never); return { out, route: Object.assign({}, ...routes) as Record<string, unknown> }; };
  const narrated = await run("I'm switching to the tyPhone Camera now. ", 't7');
  assert.equal(narrated.out.trim(), LOOK_NOT_DONE); assert.equal(narrated.route.lookClaim, 'replaced');
  noteLookOnTurn('t8');
  const real = await run("I can't see anything with the tyPhone Camera: the picture came back dark.", 't8');
  assert.match(real.out, /came back dark/, 'a look ran on this turn: her words stand'); assert.equal(real.route.lookClaim, undefined);
});

/* ── R5: an answer to her own question or offer is never a hold ── */
const apple = () => ({ prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {},
  respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Apple answered.'); return 'Apple answered.'; } });
const deep = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answer.'); return 'Deep answer.'; } };
const decision = (extra: Partial<RouteDecision>): RouteDecision => ({ decisionId: 'd1', answer: 'apple', tier: 'apple-model', reason: 'test', intent: 'small-talk', ...extra } as RouteDecision);
proves({ ...C, id: 'v6882.r5.her_offer_is_read_by_its_form', sourceRef: 'router/conversation.ts endsAsking' }, () => {
  assert.equal(endsAsking("I can't see anything with that camera. Want me to try the Desk View instead?"), true);
  assert.equal(endsAsking('Here you go. Anything else?"'), true);
  assert.equal(endsAsking('The Steelers play Friday at 3.'), false); assert.equal(endsAsking(''), false);
});
await provesAsync({ ...C, id: 'v6882.r5.sure_why_not_after_her_offer_is_answered_and_the_decision_saw_her_line', sourceRef: 'hybridBrain.ts exchangeBefore + endsAsking (answersHer) → route(exchange); requestGuard answers-her-question' }, async () => {
  const exchanges: unknown[] = [];
  const route: TurnRouter = async (_t, _c, state) => { exchanges.push(state.exchange ?? null); return decision({ request: 'hold' }); };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple() as never, route, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false });
  await brain.prepare!(new AbortController().signal);
  const OFFER = "I can't see anything with the tyPhone Camera. Want me to try the Desk View instead?";
  const history = [{ id: 'u1', role: 'user', text: 'What am I holding?', status: 'final' }, { id: 'a1', role: 'assistant', text: OFFER, generatedText: OFFER, heardText: OFFER, delivery: 'heard' }] as unknown as TaiTurnV1[];
  const routes: TaiTurnRoute[] = [];
  const out = await brain.respond('Sure, why not?', { turnIndex: 2, history, currentTurnId: 'u2', sessionId: 's', onRoute: r => routes.push(r), onText: () => {} } as never);
  assert.notEqual(out, '', 'answered'); assert.equal(Object.assign({}, ...routes).requestGuard, 'answers-her-question');
  assert.ok(exchanges[0] && String((exchanges[0] as { reply: string }).reply).includes('Desk View instead?'), 'the decision was given her last line');
  // After a statement of hers, a hold is still a hold.
  const plain = [{ id: 'u1', role: 'user', text: 'Hi' }, { id: 'a1', role: 'assistant', text: 'Hi Ty.', generatedText: 'Hi Ty.', heardText: 'Hi Ty.', delivery: 'heard' }] as unknown as TaiTurnV1[];
  const routes2: TaiTurnRoute[] = [];
  assert.equal(await brain.respond('Give me a second.', { turnIndex: 2, history: plain, currentTurnId: 'u3', sessionId: 's', onRoute: r => routes2.push(r), onText: () => {} } as never), '');
  assert.equal(Object.assign({}, ...routes2).requestGuard, undefined);
});

/* ── R6 and R7 ── */
proves({ ...C, id: 'v6882.r6.the_join_window_is_locai_voices_late_final_window', sourceRef: 'appleSpeechAdapter.ts LATE_JOIN_MS (lateFinalWindowMs)' }, () => { assert.equal(LATE_JOIN_MS, 4000); });
proves({ ...C, id: 'v6882.r7.the_bridge_is_asked_for_in_her_own_voice', sourceRef: 'floor/lookupBridge.ts BRIDGE_INSTRUCTIONS, bridgePrompt' }, () => {
  const p = bridgePrompt("When do the Steelers play next?");
  assert.doesNotMatch(p, /LocAI/, 'no third-person LocAI for Apple to copy'); assert.doesNotMatch(BRIDGE_INSTRUCTIONS, /LocAI/);
  assert.match(p, /first person/); assert.match(p, /Checking/);
});

finishEvidenceSuite('v6.8.8.2 verification fixes: looks with Qwen stopped, Ask TIA about a picture, no narrated look, the camera reader, an answer to her offer, the late join, the bridge in her voice');
