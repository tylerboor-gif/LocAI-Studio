// v6.8.8.11 session 3, Gate A1 (Ty 12-22): look_camera and look_screen as tools every deep brain may call. Real: turn/tools.ts; host.ts's own tool lists
// (createTaiController's teacher seat hands out the very list the deep seat is given); turn/deepTools.ts runDeepTool over the one direct look's seam;
// the real qwenResponder on each transport (on this Mac, the private cloud with and without pictures, the paid brain) given the armed still;
// teacher/realtime.ts. Stand-ins: the launcher, Apple's on-device model, the paid engine, the direct look, the seat. Made-up bytes; no camera, model,
// provider or network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
// v6.9.1 s1 (rule 19): look_camera and look_screen are the two actions of the one list's `vision` tool; the rule beside the tools has no
// line per tool (what the look is for stands in the tool, and the Capability Card's vision line says whether she can).
import { spineTools, spineRule, TOOL_ACT, SPINE_RULE, type SpineInputs } from '../../src/utils/tai/turn/tools';
import { offeredActions, offersOperation } from '../../src/utils/tai/turn/spine';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { createTaiController } from '../../src/utils/tai/host';
import { teacherSeat, type TeacherSeat } from '../../src/utils/tai/teacher/seat';
import { setCapabilitySwitch, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { setPaidMaySee } from '../../src/utils/tai/brains/paidSight';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { runDeepTool, REPLAY_LOOK_LINE, LOOKED_NO_ANSWER_LINE } from '../../src/utils/tai/turn/deepTools';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidReadiness, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { takePicture, resetCloudPicturesForTests } from '../../src/utils/tai/senses/cloudPicture';
import { requestLook, setLookPhase, showCapture, confirmLook, takeArmedLook, resetLookForTests, lookRequest, type ArmedLook, type LookBrain, type LookCapture } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { keepRealtimeTurn, starReply, stopRealtimeExamplesForTests } from '../../src/utils/tai/teacher/realtime';
import { CLOUD_PRO_BRIDGE_LINE } from '../../src/utils/tai/brains/deepSeat';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { offersOperation } from '../../src/utils/tai/turn/spine';
const offersLook = (tools?: readonly unknown[]) => offersOperation(tools, 'look_camera') || offersOperation(tools, 'look_screen');   // v6.9.1 s1: read from the list itself

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async (u: unknown) => { throw new Error(`no network in this proof: ${String(u)}`); }) as typeof fetch;
const names = (tools: unknown) => ((tools ?? []) as Array<{ function: { name: string } }>).map(t => t.function.name);
const looksIn = (tools: unknown) => [...offeredActions(tools as unknown[], 'vision')];
const visionOf = (o: SpineInputs) => spineTools(o).find(t => t.function.name === 'vision') as unknown as { type: string; function: { name: string; description: string; parameters: { properties: Record<string, unknown>; required: readonly string[] } } } | undefined;
const BOTH = ['look_camera', 'look_screen'];

/* ───────── the two tools ───────── */
proves({ ...C, id: 'v68811.s3.a1.the_two_look_tools_have_an_optional_what_and_answer_him', sourceRef: 'turn/tools.ts spineTools (vision), TOOL_ACT' }, () => {
  const t = visionOf({ vision: true })!;
  assert.equal(t.type, 'function'); assert.ok(t.function.description.length > 20); assert.deepEqual(looksIn([t]), BOTH);
  assert.deepEqual(Object.keys(t.function.parameters.properties), ['action', 'what']); assert.deepEqual([...t.function.parameters.required], ['action'], 'what is optional');
  for (const n of BOTH) assert.equal(TOOL_ACT[n], 'answer');
});

proves({ ...C, id: 'v68811.s3.a1.the_rule_carries_the_look_line_only_while_a_look_tool_is_offered_and_is_unchanged_otherwise', sourceRef: 'turn/tools.ts spineTools (vision), spineRule, SPINE_RULE' }, () => {
  assert.equal(spineRule(), SPINE_RULE); assert.doesNotMatch(SPINE_RULE, /look|camera|picture/i, 'the one rule says nothing of looks');
  assert.equal(visionOf({}), undefined, 'no look, no words'); assert.ok(!offersLook(spineTools())); assert.doesNotMatch(JSON.stringify(spineTools()), /camera|look_screen/);
  assert.ok(offersLook(spineTools({ vision: true }))); assert.match(visionOf({ vision: true })!.function.description, /instead of saying you cannot see; never on your own/);
});

const twenty = Array.from({ length: 20 }, (_, i) => ({ name: `Made-up scene number ${i}`, approval: 'ask' as const }));
// v6.9 s6 (A1): a waiting errand adds no tool (the errand tool takes the answer). v6.9.1 s1 (rule 19): there is one list; its longest
// forms are with his screen readable and with the private cloud reading it for the brain.
const longest = () => [true, false].map(screen => spineTools({ screen, shortcuts: twenty, vision: true, desktop: ['finder', 'browser_tab', 'clipboard'], document: true, code: true, webErrands: true, extra: governorAdviceTools(true) as never }));
proves({ ...C, id: 'v68811.s3.a1.the_longest_short_and_full_lists_with_both_looks_fit_the_private_clouds_bound', sourceRef: 'turn/tools.ts spineTools; scripts/locai-pcc-service.mjs MAX_TOOLS, MAX_TOOLS_CHARS' }, () => {
  for (const tools of longest()) {
    assert.deepEqual(looksIn(tools), BOTH); for (const n of ['document', 'desktop_context', 'start_errand', 'run_shortcut', 'locai_code']) assert.ok(offersOperation(tools, n), n); assert.ok(names(tools).includes('model_advice'));
    assert.ok(tools.length <= MAX_TOOLS, `${tools.length} tools of at most ${MAX_TOOLS}`);
    assert.ok(JSON.stringify(tools).length <= MAX_TOOLS_CHARS, `${JSON.stringify(tools).length} of ${MAX_TOOLS_CHARS}`);
  }
});
provesStatic({ claim: undefined as never, id: 'v68811.s3.a1.the_longest_list_fits_the_local_workers_tool_count', sourceRef: 'scripts/locai-qwen-worker.py TOOLS_MAX' }, () => {
  const max = Number(/^TOOLS_MAX = (\d+)/m.exec(readFileSync('scripts/locai-qwen-worker.py', 'utf8'))?.[1]);
  assert.equal(max, 26, 'rule 19, v6.8.8.11 s4: was 24'); for (const tools of longest()) assert.ok(tools.length <= max, `${tools.length}`);
});

/* ───────── which brain the real host offers them to ───────── */
await provesAsync({ ...C, id: 'v68811.s3.a1.the_host_offers_them_to_this_mac_and_the_private_cloud_with_camera_and_screen_on_and_to_the_paid_brain_only_with_pictures_and_looks_on', sourceRef: 'host.ts toolsFor (handed out through teacher/seat.ts toolsFor, the deep seat\'s own list)' }, async () => {
  resetShortcutPrefsForTests(); localStorage.clear(); setQwenTools(true);
  createTaiController({});
  const seat = teacherSeat()!; assert.ok(seat);
  const offered = () => Object.fromEntries((['local', 'pcc', 'paid'] as const).map(b => [b, looksIn(seat.toolsFor(undefined, b))])) as Record<'local' | 'pcc' | 'paid', string[]>;
  for (const b of ['local', 'pcc', 'paid'] as const) assert.ok(offersOperation(seat.toolsFor(undefined, b), 'look_up'), `${b}: she has tools`);
  assert.deepEqual(offered(), { local: BOTH, pcc: BOTH, paid: [] });
  const localRule = () => seat.ruleFor!(seat.toolsFor(undefined, 'local'), 'local');
  assert.match(localRule(), /^- vision: camera, screen \| limit: one picture/m, 'and the local seat\'s rule says so');
  setPaidMaySee('look', true);
  assert.deepEqual(offered(), { local: BOTH, pcc: BOTH, paid: BOTH });
  saveCloudPrefs({ zeroEgress: true });
  assert.deepEqual(offered().paid, [], 'Zero-egress: never the paid brain');
  assert.deepEqual(offered().local, BOTH, 'looking on this Mac stays');
  saveCloudPrefs({ zeroEgress: false });
  setCapabilitySwitch('sense.look', false);
  assert.deepEqual(offered(), { local: [], pcc: [], paid: [] });
  assert.match(localRule(), /^- vision: OFF$/m);
  resetShortcutPrefsForTests(); localStorage.clear();
});

/* ───────── the call ───────── */
const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const capture = (ref: string, source: 'camera' | 'screen' = 'camera'): LookCapture => ({ imageRef: ref, expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source, width: 320, height: 240, bytes: still.length, captureMs: 1, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true } as LookCapture);
async function armed(brain: LookBrain): Promise<ArmedLook> {
  resetLookForTests(); __resetDirectLookForTests();
  const op = requestLook('camera', null); setLookPhase('capturing', { source: 'camera' }, op); showCapture(capture('img-000000000000000001'), { operationId: op });
  await confirmLook({}, async () => ({ ok: true, confirmed: true }) as never);
  return { ...takeArmedLook(op)!, brain };
}
interface Run { out: string; spoken: string; routes: Array<Record<string, any>>; asked: Array<TaiResponderContext>; looked: Array<Record<string, any>>; discarded: string[] }
async function call(o: { tool?: string; args?: Record<string, unknown>; words?: string; brain?: LookBrain; replay?: boolean; result?: (abort: () => void) => unknown; say?: (ctx: TaiResponderContext) => string; seat?: TaiResponder; context?: Partial<TaiResponderContext> }): Promise<Run> {
  const r: Run = { out: '', spoken: '', routes: [], asked: [], looked: [], discarded: [] }, ctl = new AbortController();
  const seat = o.seat ?? { pictureBrain: () => o.brain ?? 'qwen', respond: async (_t: string, ctx: TaiResponderContext) => { r.asked.push(ctx); return (o.say ?? (() => 'A red mug.'))(ctx); } } as unknown as TaiResponder;
  const run = runDeepTool({ text: 'Fit check.', words: o.words ?? '', calls: [{ id: 'call_1', name: o.tool ?? 'look_camera', arguments: JSON.stringify(o.args ?? {}) }], seat,
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'look-1', sessionId: 's-look', history: [], signal: ctl.signal, onText: (t: string) => { r.spoken += t; }, onRoute: (x: Record<string, any>) => { r.routes.push(x); }, ...o.context } as unknown as TaiResponderContext,
    deps: { replay: () => !!o.replay, directLook: (async (a: Record<string, any>) => { r.looked.push(a); return o.result ? o.result(() => ctl.abort()) : { kind: 'look', look: { ...(await armed(o.brain ?? 'qwen')), brain: a.brain } }; }) as never,
      discardLook: (async (ref: string) => { r.discarded.push(ref); }) as never } });
  r.out = await run; return r;
}
const deepTool = (r: Run) => r.routes.filter(x => x.deepTool).at(-1)!.deepTool;

await provesAsync({ ...C, id: 'v68811.s3.a1.a_replay_never_opens_the_camera', sourceRef: 'turn/deepTools.ts runDeepTool (look, replay guard)' }, async () => {
  const r = await call({ replay: true });
  assert.equal(r.looked.length, 0); assert.equal(r.asked.length, 0); assert.equal(r.out, REPLAY_LOOK_LINE); assert.equal(r.spoken, REPLAY_LOOK_LINE);
  assert.equal(deepTool(r).outcome, 'replay-not-run'); assert.equal(deepTool(r).ran, 'look_camera');
});
await provesAsync({ ...C, id: 'v68811.s3.a1.a_call_takes_one_direct_look_and_asks_the_same_brain_once_with_it', sourceRef: 'turn/deepTools.ts runDeepTool (look)' }, async () => {
  for (const [tool, source, args, question] of [['look_camera', 'camera', { what: 'the jacket' }, 'the jacket'], ['look_screen', 'screen', {}, 'Fit check.']] as const) {
    const r = await call({ tool, args, brain: 'pcc' });
    assert.equal(r.looked.length, 1); const a = r.looked[0]!;
    assert.deepEqual([a.source, a.question, a.heard, a.origin, a.sessionId, a.brain], [source, question, 'Fit check.', 'typed', 's-look', 'pcc']);
    assert.equal(r.asked.length, 1); assert.equal(r.asked[0]!.toolLook!.brain, 'pcc'); assert.equal(r.asked[0]!.afterTool, true);
    assert.equal(r.asked[0]!.readFrom?.includes('look') ?? false, false, 'only the paid receiver reads a look as a source');
    assert.equal(r.out, 'A red mug.'); assert.equal(deepTool(r).outcome, 'looked'); assert.equal(deepTool(r).ran, tool);
    assert.deepEqual(r.discarded, ['img-000000000000000001'], 'single use');
  }
  const paid = await call({ brain: 'cloud' });
  assert.ok(paid.asked[0]!.readFrom!.includes('look'), 'the paid brain\'s turn reads a look');
});
await provesAsync({ ...C, id: 'v68811.s3.a1.a_seat_that_fails_or_says_nothing_gets_locais_line_and_is_never_asked_again_without_the_picture', sourceRef: 'turn/deepTools.ts runDeepTool (look, orLine, finally)' }, async () => {
  for (const say of [() => '', () => { throw new Error('model fell over'); }]) {
    const r = await call({ say });
    assert.equal(r.out, LOOKED_NO_ANSWER_LINE); assert.equal(r.spoken, LOOKED_NO_ANSWER_LINE); assert.equal(r.asked.length, 1); assert.ok(r.asked[0]!.toolLook);
    assert.equal(r.discarded.length, 1, 'the slot is let go either way');
  }
});
await provesAsync({ ...C, id: 'v68811.s3.a1.when_no_picture_was_taken_locais_line_is_the_reply_and_the_brain_is_not_asked', sourceRef: 'turn/deepTools.ts runDeepTool (look, directLook reply)' }, async () => {
  for (const text of ['Which camera: the webcam or your iPhone?', "Okay, I didn't look. Nothing was captured."]) {
    const r = await call({ result: () => ({ kind: 'reply', text, reason: 'made up' }) });
    assert.equal(r.out, text); assert.equal(r.spoken, text); assert.equal(r.asked.length, 0); assert.equal(deepTool(r).outcome, 'not-looked');
    assert.ok(r.routes.some(x => x.answeredBy === 'none' && x.host?.kind === 'status' && x.host.whole === true), 'marked as LocAI\'s'); assert.equal(r.discarded.length, 0);
  }
});
await provesAsync({ ...C, id: 'v68811.s3.a1.words_said_before_the_call_are_kept_once_and_a_stop_during_the_look_discards_it', sourceRef: 'turn/deepTools.ts runDeepTool (look, said, abort)' }, async () => {
  const r = await call({ words: 'Let me see.', say: () => 'Let me see. A red mug.' });
  assert.equal(r.out, 'Let me see. A red mug.'); assert.equal(r.asked[0]!.saidThisTurn, 'Let me see.');
  const discarded: string[] = [];
  const ctl = new AbortController(), look = await armed('qwen');
  await assert.rejects(() => runDeepTool({ text: 'Fit check.', words: '', calls: [{ id: 'c', name: 'look_camera', arguments: '{}' }],
    seat: { respond: async () => assert.fail('not asked') } as unknown as TaiResponder,
    context: { turnIndex: 1, signal: ctl.signal, onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext,
    deps: { replay: () => false, discardLook: (async (ref: string) => { discarded.push(ref); }) as never, directLook: (async () => { ctl.abort(); return { kind: 'look', look }; }) as never } }), { name: 'AbortError' });
  assert.deepEqual(discarded, [look.capture.imageRef]);
});

/* ───────── each transport shows the still it was taken for ───────── */
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const frames = (id: string, who: Record<string, unknown>) => new Response([{ type: 'started', identity: who }, { type: 'text', text: 'Looks good.' }, { type: 'metrics', outputTokens: 3 }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: id })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } });
function launcher(image: 'taken' | 'ignored' = 'taken') {
  const gens: Array<{ path: string; body: Record<string, any> }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity }, pccCheck: { available: true }, image });
    if (url.endsWith('/generate')) { gens.push({ path: url, body }); return frames(body.requestId, url.includes('/pcc/') ? PCC_IDENTITY as never : identity); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  return { fetchImpl, gens };
}
const noCapture: DirectLookDeps = { cameras: async () => assert.fail('no second look'), displays: async () => assert.fail('no second look'), ready: async () => assert.fail('no second look'), capture: async () => assert.fail('no second capture') };
const responder = (o: Record<string, unknown>) => createQwenResponder({ pollMs: 1, lookDeps: noCapture, lookChoiceReader: (async () => assert.fail('no "Which camera?" read')) as never, ...o } as never) as unknown as TaiResponder;
const SAID = 'look at my screen';   // words that would start a look of their own if the tool's still were not the answer's picture
const turnCtx = (look: ArmedLook, routes: Array<Record<string, any>> = [], o: Record<string, unknown> = {}) => ({ turnIndex: 1, origin: 'typed', currentTurnId: 'u-look', sessionId: 's-look', history: [], signal: new AbortController().signal, afterTool: true, toolLook: look,
  turnTools: { tools: spineTools({ vision: true }), rule: 'Use a tool only when it helps.', onCall: () => {} }, onText: () => {}, onReceipt: () => {}, onRoute: (r: Record<string, any>) => routes.push(r), ...o }) as unknown as TaiResponderContext;

await provesAsync({ ...C, id: 'v68811.s3.a1.the_model_on_this_mac_is_given_the_still_by_reference_with_his_words_and_no_tools', sourceRef: 'qwenResponder.ts context.toolLook (qwen-local)' }, async () => {
  const L = launcher(), q = responder({ fetchImpl: L.fetchImpl }); await q.prepare!(new AbortController().signal);
  assert.equal(q.pictureBrain!(), 'qwen');
  const look = await armed('qwen');
  assert.equal(await q.respond(SAID, turnCtx(look)), 'Looks good.');
  assert.equal(L.gens.length, 1); const b = L.gens[0]!.body;
  assert.deepEqual(b.image, { ref: look.capture.imageRef, sha256: sha }); assert.equal('tools' in b, false);
  assert.ok(String(b.messages.at(-1).content).endsWith(SAID));
});
await provesAsync({ ...C, id: 'v68811.s3.a1.the_private_cloud_takes_the_still_when_it_takes_pictures_else_apple_on_this_mac_looks', sourceRef: 'qwenResponder.ts context.toolLook (pcc, apple)' }, async () => {
  const L = launcher('taken'), q = responder({ fetchImpl: L.fetchImpl, transport: 'pcc', pictureToCloud: () => true }); await q.prepare!(new AbortController().signal);
  assert.equal(q.pictureBrain!(), 'pcc');
  const routes: Array<Record<string, any>> = [], look = await armed('pcc');
  assert.equal(await q.respond(SAID, turnCtx(look, routes)), 'Looks good.');
  assert.ok(L.gens[0]!.path.endsWith('/tai/pcc/generate')); assert.deepEqual(L.gens[0]!.body.image, { ref: look.capture.imageRef, sha256: sha });
  assert.equal(Object.assign({}, ...routes).pictureBy, 'pcc');

  const N = launcher('ignored'), asked: string[] = [];
  const a = responder({ fetchImpl: N.fetchImpl, transport: 'pcc', pictureToCloud: () => true, fitPicture: async () => ({ image: { base64: 'AAAA', mime: 'image/jpeg' } }), applePicture: async (prompt: string) => { asked.push(prompt); return { ok: true, text: 'A blue jacket.', ms: 5 }; } });
  await a.prepare!(new AbortController().signal);
  assert.equal(a.pictureBrain!(), 'apple');
  const r2: Array<Record<string, any>> = [];
  assert.equal(await a.respond(SAID, turnCtx(await armed('apple'), r2)), 'A blue jacket.');
  assert.equal(N.gens.length, 0, 'nothing of it goes to the private cloud'); assert.equal(asked.length, 1); assert.ok(asked[0]!.includes(SAID));
  assert.equal(Object.assign({}, ...r2).pictureBy, 'apple-on-device');
});

function paidRig() {
  resetPaidBrainForTests(); resetCloudPicturesForTests(); localStorage.clear(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true);
  const m = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 });
  const sent: Array<{ body: Record<string, any>; picture: ReturnType<typeof takePicture> }> = [];
  const q = responder({ fetchImpl: (async () => assert.fail('the paid brain asks no launcher')) as never, transport: 'paid', paid: { readiness: paidReadiness, generate: async (body: Record<string, any>) => {
    sent.push({ body, picture: takePicture(String(body.requestId)) }); return frames(String(body.requestId), { id: `paid-${m.id}`, fixture: false }); } } });
  return { q, sent };
}
await provesAsync({ ...C, id: 'v68811.s3.a1.the_paid_brain_is_handed_the_still_with_the_switch_on_and_nothing_is_sent_once_it_is_off', sourceRef: 'qwenResponder.ts context.toolLook (paid, cloudPictureOf, handPicture); brains/paidSight.ts' }, async () => {
  const on = paidRig(); setPaidMaySee('look', true); await on.q.prepare!(new AbortController().signal);
  assert.equal(on.q.pictureBrain!(), 'cloud');
  const look = await armed('cloud');
  assert.equal(await on.q.respond(SAID, turnCtx(look, [], { readFrom: ['look'] })), 'Looks good.');
  assert.equal(on.sent.length, 1); assert.equal(on.sent[0]!.picture!.picture.sha256, sha, 'handed for this request');
  assert.ok(!JSON.stringify(on.sent[0]!.body).includes(still.toString('base64')), 'never in the body');

  // switched off between the capture and the answer, through the real tool path
  const off = paidRig(); setPaidMaySee('look', true); await off.q.prepare!(new AbortController().signal);
  const taken = await armed('cloud');
  const r = await call({ seat: off.q, result: () => { setPaidMaySee('look', false); return { kind: 'look', look: taken }; }, context: { turnTools: turnCtx(taken).turnTools } });
  assert.equal(off.sent.length, 0, 'nothing sent'); assert.equal(r.out, LOOKED_NO_ANSWER_LINE);
  assert.equal(off.q.pictureBrain!(), 'apple', 'and the next look would not be taken for it');
  localStorage.clear(); resetPaidBrainForTests(); setPaidKeysForTests(null);
});

proves({ ...C, id: 'v68811.s3.a1.plain_sentences_reach_the_brain_and_the_explicit_analysis_words_still_look_at_once', sourceRef: 'senses/look.ts lookRequest' }, () => {
  resetLookForTests();
  for (const said of ['fit check', 'does this match?', 'how does this page layout look?']) assert.equal(lookRequest(said), null, said);
  assert.equal(lookRequest('camera analysis'), 'camera'); assert.equal(lookRequest('screen analysis'), 'screen'); assert.equal(lookRequest('visual analysis'), 'ask');
});

/* ───────── the teacher keeps the tool a reply used ───────── */
function teacher(offered: readonly string[]) {
  const rows: Array<Record<string, any>> = [];
  const fake = { prepare: async () => {}, respond: async (text: string, ctx: TaiResponderContext) => { ctx.requestOnly!({ messages: [{ role: 'user', content: text }] } as never); return ''; } } as unknown as TaiResponder;
  const seat = { pcc: fake, paid: fake, toolsFor: () => offered.map(name => ({ type: 'function', function: { name } })), localSeated: () => false } as unknown as TeacherSeat;
  return { rows, seat, deps: { keep: (async (row: Record<string, any>) => { rows.push(row); }) as never, replay: () => false, seat } };
}
const route = (name: string, ok = true) => ({ realtimeTools: [{ name, ok }] });
await provesAsync({ ...C, id: 'v68811.s3.a1.a_realtime_or_starred_reply_keeps_the_look_it_took_as_its_reference_tool', sourceRef: 'teacher/realtime.ts toolOfReply, teachable, keepRealtimeTurn, starReply' }, async () => {
  let n = 0;
  const realtime = async (offered: string[], r: Record<string, unknown>) => {
    stopRealtimeExamplesForTests(); const k = teacher(offered); n++;
    assert.equal(await keepRealtimeTurn({ turnId: `t${n}`, askedTurnId: `a${n}`, sessionId: `rt-${n}`, at: 1, mode: 'gemini-live-paid', text: { prompt: 'fit check', response: 'Sharp jacket.' }, outcome: { delivery: 'heard' }, route: r } as never, k.deps), true);
    return k.rows[0]!.reference.tool as string | null;
  };
  assert.equal(await realtime(['vision'], route('look_camera')), 'vision', 'the tool as the student calls it');
  assert.equal(await realtime([], route('look_camera')), null, 'the student is not offered it');
  assert.equal(await realtime(['vision'], route('look_camera', false)), null, 'it failed');
  assert.equal(await realtime(['on_this_mac'], route('on_this_mac')), null, 'never a Mac command\'s');
  const turns = (r: unknown) => [{ id: 'u1', role: 'user', text: 'fit check', status: 'final', startedAt: 1, updatedAt: 1 }, { id: 'a1', role: 'assistant', generatedText: 'Sharp jacket.', status: 'final', startedAt: 1, updatedAt: 1, route: r }] as unknown as TaiTurnV1[];
  const star = async (offered: string[], r: unknown) => { const k = teacher(offered); assert.equal(await starReply({ sessionId: 's', turns: turns(r), replyId: 'a1', seat: k.seat, keep: k.deps.keep, replay: k.deps.replay }), true); return k.rows[0]!.reference.tool as string | null; };
  assert.equal(await star(['vision'], { deepTool: { ran: 'look_screen' } }), 'vision');
  assert.equal(await star([], { deepTool: { ran: 'look_screen' } }), null);
  assert.equal(await star(['on_this_mac'], { deepTool: { ran: 'on_this_mac' } }), null);
  stopRealtimeExamplesForTests();
});

proves({ ...C, id: 'v68811.s3.a1.cloud_pros_bridge_line_names_the_camera_and_the_screen', sourceRef: 'brains/deepSeat.ts CLOUD_PRO_BRIDGE_LINE' }, () => {
  assert.match(CLOUD_PRO_BRIDGE_LINE, /camera/); assert.match(CLOUD_PRO_BRIDGE_LINE, /screen/);
});

finishEvidenceSuite('v68811-s3-gate-a-look');
