// v6.8.7.3 Desk Lab rework (D11, D12) — the plan's router tests: the production hybrid brain, Apple brain, typed router
// and cloud-lane wrapper over a fake LocAI Senses invoke, a scripted Qwen that takes the armed look the way the Qwen
// responder does, a real DeskSense and a real DeskLooks whose LocAI Senses and launcher are stand-ins. A demonstrative
// about what Ty indicates attaches a look; with nothing indicated it doesn't, and the typed decision is taken once; with
// the switch off nothing looks and the router never sees the desk; the decision's `needs_desk_look` drives an object or
// a desk look; "call this the capo" is LocAI's; a model answering by number drives a highlight; and a desk picture is
// never in a cloud request: a look turn is never sent up for a non-answer, and no cloud lane receives image data.
// $0, no model, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { withCloudLanes, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { createTypedRouter, appleDecide } from '../../src/utils/tai/router/router';
import { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, DESK_ROUTER_SCHEMA, deskLookOf } from '../../src/utils/tai/router/intents';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { resetPccQuotaForTests, type PccQuota } from '../../src/utils/tai/brains/pccQuota';
import type { LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { withDesk } from '../../src/utils/tai/senses/withDesk';
import { DeskSense } from '../../src/utils/tai/senses/deskSense';
import { DeskLooks } from '../../src/utils/tai/senses/deskLook';
import { confirmLook, finishLook, lookInstruction, lookProgress, lookState, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { pngDataUri } from '../../src/utils/tai/senses/objectLift';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO27: LocalBrainPolicy = { preference: 'automatic', windowBasis: 'runtime-reported' };
const NONE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false, needs_desk_look: 'none' };
const MUSIC = { intent: 'music-studio', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
/** What a picture looks like if it ever leaked into text: a data URI, PNG bytes in base64, or the picture's hash. */
const IMAGE_IN_TEXT = /data:image|iVBORw0KGgo|base64,/;
const launcherCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

function obj(number: number, o: Partial<DeskObject> = {}): DeskObject {
  const box = o.box ?? { x: 0.15 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: 500 + number, picture: true, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null, ...o };
}

interface RigOpts {
  /** the typed decision for a turn; `deskFact` is what the router was given */
  decide?: (text: string, deskFact: string | undefined) => Record<string, unknown>;
  qwen?: (text: string, look: boolean) => string;
  apple?: string; appleReady?: boolean;
  /** the Desk Lab: live, Ty's switch, what he is indicating */
  live?: boolean; allowed?: boolean; indicated?: number | null;
  prefs?: Partial<CloudPrefs>;
  /** the on-device model that sees fails its vision readiness check, so no look can be taken */
  visionFails?: boolean;
}
function rig(o: RigOpts = {}) {
  resetCloudLaneReadinessForTests(); resetPccQuotaForTests(); resetLookForTests(); launcherCalls.length = 0;
  const seen = { decided: [] as Array<{ text: string; deskFact: string | undefined }>, applePrompts: [] as string[], appleInvokes: [] as string[], qwen: [] as Array<{ text: string; look: boolean; instruction: string | null }>,
    cloudRuns: [] as string[], holds: [] as string[], lifts: [] as number[], deskTags: [] as number[][], suggest: [] as Array<[number, string]>, highlight: [] as number[], named: [] as Array<[number, string]>, records: [] as Array<{ event: string; metrics: Record<string, unknown> }> };
  const appleBrain = createAppleBrain({ sessionPrefix: 'v6873desk', refusalAsReply: false, refuseOverWindow: () => false,
    invoke: (async (_app: string, _module: string, op: string, args: any, io: any) => {
      seen.appleInvokes.push(JSON.stringify(args ?? {}));
      if (op === 'availability') {
        if (o.appleReady === false) return { result: { state: 'unavailable', reason: 'apple-intelligence-off', osBuild: '27A1' }, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 1 } };
        return { result: { state: 'available', osBuild: '27A1', contextTokens: 8192 }, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 1 } };
      }
      if (op === 'respond') {
        seen.applePrompts.push(args.prompt); const text = o.apple ?? 'Apple reply.'; io?.onChunk?.({ delta: text });
        return { result: { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 3, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0, contextAccounting: { basis: 'native-components', retainedTranscriptTokens: 4, retainedTurns: 1, retainedBasis: 'session-turns-counted', imageTokens: null } }, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 2 } };
      }
      return { result: {}, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 1 } };
    }) as never });
  // The Qwen responder's look path: it takes the look armed for this exact turn, reads it, and finishes it with its answer.
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen', streaming: true, model: { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' },
    async respond(text, c) {
      const look = takeLook(text);
      seen.qwen.push({ text, look: !!look, instruction: look ? lookInstruction(look) : null });
      const a = o.qwen ? o.qwen(text, !!look) : look ? 'This is a Sharpie marker. It is uncapped.' : `Qwen explains: ${text}`;
      if (look) { lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: a, operationId: look.operationId }); }
      c.onText?.(a); return a;
    } };
  const route = createTypedRouter({ record: () => undefined, rules: async () => ({ rules: [], thresholds: {}, changes: [] }) as never,
    decide: async (text, _signal, deskFact) => { seen.decided.push({ text, deskFact }); return { values: o.decide ? o.decide(text, deskFact) : NONE, ms: 1 }; } });
  // The Desk Lab's side: a real DeskSense and DeskLooks, with three numbered objects at rest.
  const objects = [obj(1), obj(2), obj(3)];
  const sense = new DeskSense(() => 1_000, () => o.allowed ?? true);
  let made = 0, refs = 0;
  const looks = new DeskLooks({
    objects: () => objects, indicatedHow: () => sense.fact()?.indicated?.how ?? null,
    suggest: (n, name) => { seen.suggest.push([n, name]); }, highlight: (n) => { seen.highlight.push(n); return objects.some(x => x.number === n); },
    conversation: () => ({ live: true, cantSee: null }), say: async () => undefined, bubble: () => undefined, flash: () => undefined,
    record: (event, metrics) => { seen.records.push({ event, metrics: metrics as unknown as Record<string, unknown> }); },
    allowed: () => o.allowed ?? true, now: () => 1_000,
    lift: async id => { seen.lifts.push(id); const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0, y: 0, w: 1, h: 1 }, analyzeMs: 1, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: 'desk-memory' }; },
    deskPicture: async tags => { seen.deskTags.push(tags.map(t => t[0])); return 800001; },
    ...(o.visionFails ? { ready: async () => { throw new Error('Run the vision readiness check first; nothing was captured.'); } } : {}),
    hold: async side => { seen.holds.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })),
    activity: async e => e as never,
  });
  if (o.live !== false) {
    sense.setLive(true, looks.looker, (n, name) => { seen.named.push([n, name]); }, () => looks.whyNot);
    sense.setObjects(objects.map(x => ({ number: x.number, name: x.name })));
    if (o.indicated != null) sense.indicate(o.indicated, 'pointing');
  }
  const hybrid = createHybridBrain({ qwen, apple: appleBrain, route, assists: false, localBrain: () => AUTO27, arrangement: () => 'parallel', desk: sense });
  const prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS, ...o.prefs };
  const quota: PccQuota = { basis: 'apple', level: 'plenty', resetAt: null, countToday: 0, at: Date.now() };
  const brain = withCloudLanes(hybrid, { prefs: () => prefs, quota: async () => quota, readinessTtlMs: 0, bridgeDelayMs: 60_000,
    list: (async () => ({ names: [LANE_SHORTCUTS['apple-cloud']], folderMissing: false, ms: 1 })) as never,
    run: (async (name: string, input: string | null) => {
      seen.cloudRuns.push(String(input));
      const text = 'A fuller answer from the private cloud.';
      return { name, outcome: 'ok', text, exitCode: 0, ms: 30, outputBytes: text.length, outputKind: 'text', stderr: '', heartbeats: 1, killed: false, receipt: null } satisfies ShortcutRunResult;
    }) as never });
  let n = 0;
  const ask = async (text: string, extra: Partial<TaiResponderContext> = {}) => {
    const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
    const out = await brain.respond(text, { turnIndex: ++n, history: [], currentTurnId: `u${n}`, sessionId: 's', onRoute: r => { routes.push(r as never); }, onText: d => shown.push(d), ...extra });
    return { out, shown: shown.join(''), routes };
  };
  return { ask, seen, sense, hybrid, looks, ready: () => hybrid.prepare!(new AbortController().signal), close: () => { looks.dispose(); return hybrid.close!(); } };
}
const lookRows = (R: ReturnType<typeof rig>) => R.seen.records.filter(r => r.event === 'desk-look').map(r => r.metrics);

/* ── the plan's router tests ── */
await provesAsync({ ...C, id: 'v6873.desk_routing.demonstrative_with_something_indicated_attaches_a_look', sourceRef: 'hybridBrain.respond (D11) → deskPreScreen → deskSense.look(object) → DeskLooks.take → lookFor(text) → Qwen takes the look' }, async () => {
  for (const q of ['What is this?', "What's this object?", 'Read that']) {
    const R = rig({ indicated: 2 }); await R.ready();
    const t = await R.ask(q);
    assert.equal(R.seen.qwen.length, 1); assert.equal(R.seen.qwen[0]!.look, true, `“${q}”: the picture reaches the model that sees`);
    assert.match(R.seen.qwen[0]!.instruction!, /object number 2/, 'about the object Ty indicated');
    assert.deepEqual(R.seen.lifts, [502], 'that object’s at-rest picture');
    // v6.8.8.1 C3: the typed decision is now asked once (it could say scan); the look still follows LocAI's pre-screen, and no router model changes which object is looked at.
    assert.equal(R.seen.decided.length, 1, 'the typed decision is asked once (v6.8.8.1 C3: it could say scan)'); assert.match(R.seen.decided[0]!.deskFact!, /pointing at object 2/);
    assert.equal(R.seen.applePrompts.length, 0, 'Apple’s model, which cannot see, was not asked');
    assert.equal(lookRows(R)[0]!.byDemonstrative, true);
    assert.ok(t.routes.some(r => r.intent === 'look' || /only Qwen can see/.test(String(r.reason ?? ''))) || R.seen.qwen[0]!.look);
    if (q === 'What is this?') assert.deepEqual(R.seen.suggest, [[2, 'Sharpie marker']], 'his answer suggests a name');
    await R.close();
  }
});

await provesAsync({ ...C, id: 'v6873.desk_routing.nothing_indicated_no_look_and_one_decision', sourceRef: 'hybridBrain.respond (D11): deskPreScreen none → route(deskFact) once (deskRouted reused by routeOnce) → no look' }, async () => {
  const R = rig({ indicated: null, decide: () => MUSIC }); await R.ready();
  await R.ask('What is this?');
  assert.equal(R.seen.decided.length, 1, 'the typed decision is taken once, not twice');
  assert.match(R.seen.decided[0]!.deskFact!, /not pointing at or holding any of them/, 'with the desk’s fact');
  assert.deepEqual([R.seen.holds, R.seen.lifts], [[], []], 'no picture'); assert.equal(R.seen.qwen.every(x => !x.look), true);
  assert.equal(lookRows(R).length, 0);
  // "it" is the router's business, not the pre-screen's: "what time is it" while pointing does not look.
  const T = rig({ indicated: 1 }); await T.ready();
  await T.ask('What time is it?');
  assert.equal(T.seen.decided.length, 1); assert.deepEqual(T.seen.holds, []); assert.equal(lookRows(T).length, 0);
  await R.close(); await T.close();
});

await provesAsync({ ...C, id: 'v6873.desk_routing.switch_off_never_looks_and_router_sees_no_desk', sourceRef: 'deskSense.fact() null (switch off / Desk Lab off) → hybridBrain skips the desk; router decide(deskFact undefined)' }, async () => {
  for (const o of [{ allowed: false }, { live: false }] as RigOpts[]) {
    const R = rig({ ...o, indicated: 2, decide: (_t, f) => ({ ...MUSIC, ...(f ? { needs_desk_look: 'object' } : {}) }) }); await R.ready();
    await R.ask('What is this?');
    await R.ask('Where do I start?');
    assert.deepEqual([R.seen.holds, R.seen.lifts, R.seen.deskTags], [[], [], []], `${JSON.stringify(o)}: nothing fetched or held`);
    assert.ok(R.seen.decided.length >= 1 && R.seen.decided.every(d => d.deskFact === undefined), 'the router never sees the desk');
    assert.equal(R.seen.qwen.every(x => !x.look), true); assert.equal(lookRows(R).length, 0);
    assert.deepEqual(R.seen.named, []);
    await R.close();
  }
});

await provesAsync({ ...C, id: 'v6873.desk_routing.decision_desk_takes_a_desk_look_and_answer_by_number_highlights', sourceRef: 'router needs_desk_look desk → deskSense.look(desk, router) → deskLookPicture(tags) → Qwen sees the numbered desk → "number 3" → DeskLooks.highlight(3)' }, async () => {
  const R = rig({ indicated: null, decide: (_t, f) => ({ ...NONE, needs_desk_look: f ? 'desk' : 'none' }), qwen: (_t, look) => look ? 'Start with number 3, the base. Then add number 1.' : 'no look' }); await R.ready();
  const t = await R.ask('Where do I start?');
  assert.equal(R.seen.decided.length, 1, 'one decision');
  assert.deepEqual(R.seen.deskTags, [[1, 2, 3]], 'the work area with every resting object’s number');
  assert.equal(R.seen.qwen[0]!.look, true); assert.match(R.seen.qwen[0]!.instruction!, /For a desk:/); assert.match(R.seen.qwen[0]!.instruction!, /Numbers on the desk now: 1, 2, 3\./);
  assert.equal(lookRows(R)[0]!.byRouter, true); assert.equal(lookRows(R)[0]!.desk, true);
  assert.deepEqual(R.seen.highlight, [3], 'the first number in his answer is outlined');
  assert.match(t.out, /number 3/);
  await R.close();
  // "object" with nothing indicated becomes the whole desk.
  const O = rig({ indicated: null, decide: (_t, f) => ({ ...NONE, needs_desk_look: f ? 'object' : 'none' }) }); await O.ready();
  await O.ask('Which one is the stapler?');
  assert.deepEqual(O.seen.deskTags, [[1, 2, 3]]); assert.deepEqual(O.seen.lifts, [800001]); assert.equal(lookRows(O)[0]!.desk, true);
  await O.close();
  // "object" with something indicated: that object.
  const P = rig({ indicated: 3, decide: (_t, f) => ({ ...NONE, needs_desk_look: f ? 'object' : 'none' }) }); await P.ready();
  await P.ask('Is it broken?');
  assert.deepEqual(P.seen.lifts, [503], 'the indicated object, by the router'); assert.deepEqual(P.seen.deskTags, []); assert.equal(lookRows(P)[0]!.byRouter, true);
  await P.close();
});

await provesAsync({ ...C, id: 'v6873.desk_routing.naming_is_answered_without_any_model', sourceRef: 'hybridBrain.respond (D12) → DeskSense.nameRequest → namer; no router, Apple or Qwen' }, async () => {
  const R = rig({ indicated: 2 }); await R.ready();
  const before = R.seen.appleInvokes.length;
  const t = await R.ask('Call this the capo');
  assert.equal(t.out, 'Okay. Number 2 is “capo”.'); assert.equal(t.shown, t.out);
  assert.deepEqual(R.seen.named, [[2, 'capo']]);
  assert.deepEqual([R.seen.decided.length, R.seen.qwen.length, R.seen.appleInvokes.length - before, R.seen.holds.length], [0, 0, 0, 0]);
  assert.ok(t.routes.some(r => r.intent === 'desk-name' && r.answeredBy === 'none'));
  // Nothing indicated: an ordinary turn.
  const N = rig({ indicated: null }); await N.ready();
  await N.ask('Call this the capo'); assert.deepEqual(N.seen.named, []); assert.ok(N.seen.qwen.length + N.seen.applePrompts.length >= 1, 'a model answers it'); assert.equal(N.seen.decided.length, 1);
  await R.close(); await N.close();
});

await provesAsync({ ...C, id: 'v6873.desk_routing.apple_not_ready_pre_screen_still_looks', sourceRef: 'hybridBrain.respond: Apple unavailable → no router call for the desk; the demonstrative pre-screen still looks' }, async () => {
  const R = rig({ indicated: 1, appleReady: false }); await R.ready();
  await R.ask('What is that?');
  assert.equal(R.seen.qwen[0]!.look, true); assert.deepEqual(R.seen.decided, []);
  await R.ask('Where do I start?');
  assert.equal(R.seen.qwen[1]!.look, false, 'no router: no desk look'); assert.deepEqual(R.seen.decided, []);
  await R.close();
});

await provesAsync({ ...C, id: 'v6873.desk_routing.refused_look_is_answered_with_the_reason_and_no_model', sourceRef: 'hybridBrain.respond (D11) / withDesk: desk.look false + desk.refusal() sentence → onRoute {none, rules, look} + onText(why); no Apple, Qwen, router decide or cloudAuto' }, async () => {
  // The hybrid brain: something indicated, the vision check fails.
  const R = rig({ indicated: 2, visionFails: true }); await R.ready();
  const appleBefore = R.seen.applePrompts.length;
  const cloudAuto: string[] = [];
  const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
  const out = await R.hybrid.respond('What is this?', { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: r => { routes.push(r as never); }, onText: d => shown.push(d), cloudAuto: async (_d: unknown, why?: string) => { cloudAuto.push(why ?? 'route'); return null; } } as never);
  assert.ok(out.startsWith('I couldn’t look:')); assert.match(out, /Run the vision readiness check first/); assert.doesNotMatch(out, /nothing was captured/i);
  assert.equal(shown.join(''), out, 'said as the turn’s text');
  assert.ok(routes.some(r => r.answeredBy === 'none' && r.tier === 'rules' && r.intent === 'look'), JSON.stringify(routes));
  // v6.8.8.1 C3: the pre-screen's look turn now takes the typed decision once (it could say scan); no model answers and no cloud is asked.
  assert.deepEqual([R.seen.qwen.length, R.seen.applePrompts.length - appleBefore, R.seen.decided.length, cloudAuto.length, R.seen.cloudRuns.length], [0, 0, 1, 0, 0], 'no model answers, one router decision, no cloud');
  assert.deepEqual(R.seen.holds, [], 'nothing held'); assert.equal(lookRows(R)[0]!.refused, true); assert.equal(lookRows(R)[0]!.noVision, true);
  // The same through the wrapped brain (the cloud lane around it).
  const W = await R.ask('What is that?');
  assert.match(W.out, /^I couldn’t look:/); assert.equal(R.seen.qwen.length, 0); assert.equal(R.seen.cloudRuns.length, 0);
  assert.ok(W.routes.some(r => r.answeredBy === 'none' && r.intent === 'look'));
  await R.close();
  // withDesk (the Qwen-only options): the responder must not be called.
  const Q = rig({ indicated: 2, visionFails: true });
  let called = 0;
  const responder: TaiResponder = { source: 'qwen-local', label: 'Qwen', streaming: true, model: { requested: 'q', resolved: 'q' }, async respond() { called++; return 'blind answer'; } };
  const wr: Array<Record<string, unknown>> = [], wt: string[] = [];
  const wrapped = withDesk(responder, Q.sense);
  const wo = await wrapped.respond('What is this?', { turnIndex: 1, history: [], currentTurnId: 'w1', sessionId: 's', onRoute: r => { wr.push(r as never); }, onText: d => wt.push(d) } as never);
  assert.equal(called, 0, 'the responder was not asked'); assert.match(wo, /^I couldn’t look:.*Run the vision readiness check first/); assert.equal(wt.join(''), wo);
  assert.ok(wr.some(r => r.answeredBy === 'none' && r.tier === 'rules' && r.intent === 'look'));
  await Q.close();
  // When the look succeeds the model IS called, as before (hybrid and withDesk).
  const G = rig({ indicated: 2 }); await G.ready();
  const g = await G.ask('What is this?');
  assert.equal(G.seen.qwen.length, 1); assert.equal(G.seen.qwen[0]!.look, true); assert.match(g.out, /Sharpie/);
  await G.close();
  const H = rig({ indicated: 2 }); let hc = 0;
  const hr: TaiResponder = { ...responder, async respond() { hc++; return 'model answer'; } };
  assert.equal(await withDesk(hr, H.sense).respond('What is this?', { turnIndex: 1, history: [], currentTurnId: 'h1', sessionId: 's' } as never), 'model answer'); assert.equal(hc, 1);
  assert.equal(H.seen.holds.length, 1, 'the look was taken'); await H.close();
});

/* ── the typed router with and without the desk ── */
await provesAsync({ ...C, id: 'v6873.desk_routing.typed_router_desk_field_only_with_a_desk_fact', sourceRef: 'router.createTypedRouter(state.deskFact) → decide(prompt, signal, deskFact); fast path skipped; needsDeskLook = deskLookOf' }, async () => {
  const calls: Array<string | undefined> = [];
  let values: Record<string, unknown> = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
  const route = createTypedRouter({ record: () => undefined, rules: async () => ({ rules: [], thresholds: {}, changes: [] }) as never, decide: async (_p, _s, f) => { calls.push(f); return { values, ms: 1 }; } });
  const ctx = { turnIndex: 1 } as TaiResponderContext;
  const plain = await route('12 times 7', ctx, { appleReady: true });
  assert.deepEqual(calls, [], 'without the desk a light turn LocAI recognises skips the router model, as before'); assert.equal('needsDeskLook' in plain, false);
  const desk = await route('12 times 7', ctx, { appleReady: true, deskFact: 'FACT' });
  assert.deepEqual(calls, ['FACT'], 'with the desk the decision is taken, with the fact'); assert.equal(desk.needsDeskLook, 'none');
  values = { ...values, needs_desk_look: 'desk' };
  assert.equal((await route('Where do I start?', ctx, { appleReady: true, deskFact: 'FACT' })).needsDeskLook, 'desk');
  const without = await route('Where do I start?', ctx, { appleReady: true });
  assert.equal('needsDeskLook' in without, false, 'no desk fact: the field is ignored even if a model returned it'); assert.equal(calls.at(-1), undefined);
  values = { ...values, needs_desk_look: 'maybe' };
  assert.equal((await route('Where do I start?', ctx, { appleReady: true, deskFact: 'FACT' })).needsDeskLook, 'none', 'an invalid value is none');
  for (const [v, want] of [[{ needs_desk_look: 'object' }, 'object'], [{}, 'none'], [null, 'none'], [{ needs_desk_look: 3 }, 'none']] as const) assert.equal(deskLookOf(v), want);
});

await provesAsync({ ...C, id: 'v6873.desk_routing.apple_decide_sends_the_old_schema_without_the_desk', sourceRef: 'router.appleDecide → nativeInvoke senses.appleModel.decide {instructions, schema}: ROUTER_* exactly without deskFact; DESK_ROUTER_SCHEMA + fact with it' }, async () => {
  const bodies: Array<Record<string, any>> = [];
  setNativeTransportForTests((async (_url: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? '{}')));
    return new Response(JSON.stringify({ t: 'result', result: { values: NONE, ms: 1 }, receipt: {} }) + '\n');
  }) as typeof fetch);
  try {
    await appleDecide('What is this?');
    await appleDecide('What is this?', undefined, 'The owner’s desk camera is on (the Desk Lab). Numbered objects on the desk: 1, 2.');
    assert.deepEqual([bodies[0]!.module, bodies[0]!.op], ['appleModel', 'decide']);
    assert.deepEqual(bodies[0]!.args, JSON.parse(JSON.stringify({ prompt: 'What is this?', instructions: ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA, temperature: 0 })), 'exactly the old request');
    assert.deepEqual(bodies[1]!.args.schema, JSON.parse(JSON.stringify(DESK_ROUTER_SCHEMA)));
    assert.deepEqual(bodies[1]!.args.schema.fields.slice(0, -1), JSON.parse(JSON.stringify(ROUTER_SCHEMA.fields)), 'the same fields plus one');
    assert.equal(bodies[1]!.args.schema.fields.at(-1).name, 'needs_desk_look'); assert.deepEqual(bodies[1]!.args.schema.fields.at(-1).choices, ['none', 'object', 'desk', 'scan']);   // v6.8.8.1 C3: the desk field gained scan
    assert.ok(bodies[1]!.args.instructions.startsWith(ROUTER_INSTRUCTIONS)); assert.match(bodies[1]!.args.instructions, /Numbered objects on the desk: 1, 2\./);
  } finally {
    setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);
  }
});

/* ── the request-shape test: a desk picture never reaches a cloud ── */
await provesAsync({ ...C, id: 'v6873.desk_routing.look_turn_never_goes_up_and_no_cloud_request_carries_a_picture', sourceRef: 'hybridBrain non-answer gate (decision.intent look) → context.cloudAuto never called for qwen-non-answer; withCloudLanes run(input) has no image data' }, async () => {
  // A look turn whose answer is a non-answer, with automatic escalation on: it is never sent up.
  const nonAnswer = () => 'Could you clarify what you mean?';
  const R = rig({ indicated: 2, qwen: nonAnswer }); await R.ready();
  const t = await R.ask('What is this?');
  assert.equal(R.seen.qwen[0]!.look, true); assert.deepEqual(R.seen.cloudRuns, [], 'not sent to Apple’s private cloud'); assert.match(t.out, /clarify/, 'Qwen’s answer stands');
  await R.close();
  // The same with a spy for the automatic hook itself: never asked about a non-answer on a look turn (a plain turn is).
  const S = rig({ indicated: 2, qwen: nonAnswer, decide: () => MUSIC }); await S.ready();
  const whys: string[] = [];
  const cloudAuto = async (_d: unknown, why?: string) => { whys.push(why ?? 'route'); return null; };
  await S.hybrid.respond('What is this?', { turnIndex: 1, history: [], cloudAuto } as never);
  assert.equal(S.seen.qwen.at(-1)!.look, true); assert.equal(whys.includes('qwen-non-answer'), false, 'a look turn is never offered up for a non-answer');
  S.sense.setLive(false);
  await S.hybrid.respond('What about a minor chord progression makes us the listener feel sad', { turnIndex: 2, history: [], cloudAuto } as never);
  assert.equal(whys.includes('qwen-non-answer'), true, 'control: an ordinary complete question is');
  await S.close();
  // A deep question about the desk: the look decides the turn (on this Mac), so the automatic deep route never runs.
  const D = rig({ indicated: null, decide: (_t, f) => ({ ...NONE, reasoning_depth: 'deep', needs_frontier: true, needs_desk_look: f ? 'desk' : 'none' }) }); await D.ready();
  await D.ask('Explain in depth how to assemble everything on my desk into a working machine');
  assert.equal(D.seen.qwen[0]!.look, true); assert.deepEqual(D.seen.cloudRuns, [], 'a turn carrying a desk picture is not escalated automatically');
  await D.close();
  // An explicit "think harder" while something is indicated: the private cloud gets words only, and no picture was even taken.
  const E = rig({ indicated: 2 }); await E.ready();
  const e = await E.ask('Think harder: what is this?');
  assert.equal(E.seen.cloudRuns.length, 1, 'the owner asked for the private cloud');
  assert.doesNotMatch(E.seen.cloudRuns[0]!, IMAGE_IN_TEXT, 'no image data in the request'); assert.deepEqual(E.seen.holds, [], 'no desk picture was taken for it');
  assert.equal(lookState().armed, null); assert.match(e.out, /private cloud/);
  // And after a look turn, a following explicit cloud turn carries no picture or its hash either.
  await E.ask('What is that?');
  assert.equal(E.seen.holds.length, 1);
  await E.ask('Think harder about it.');
  assert.equal(E.seen.cloudRuns.length, 2);
  for (const input of E.seen.cloudRuns) { assert.doesNotMatch(input, IMAGE_IN_TEXT); for (const sha of E.seen.holds) assert.equal(input.includes(sha), false, 'not even the picture’s hash'); }
  // Nothing sent to Apple's on-device model carries the picture either (it cannot see; the look went to Qwen).
  for (const a of E.seen.appleInvokes) assert.doesNotMatch(a, IMAGE_IN_TEXT);
  await E.close();
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — routing with the desk as a sense: looks attach only when they should, names, highlights, and no picture in a cloud request');
