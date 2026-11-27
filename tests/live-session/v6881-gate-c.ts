// v6.8.8.1 Gate C (Scan): a 3D copy of a desk object made on this Mac by SHARP, and the Desk Lab around it.
//   C1 the no-conversation look hands a picture over by its size (inline up to 180 KB, the exchange directory above it, never shrunk)
//   C3 "TIA, scan this": the typed decision may say `scan` (only Apple's own decision; never the keyword fallback)
//   C4 the stage's scan (scanning → ready only once the file exists; cancel; failure; a copy with no picture at rest), the
//      scan run and its Activity row, the orb's scan state, and the pointing controls (hold and slide zones)
//   C5 the objects store keeps a scan (moved, not copied, validated), serves it, and removes it with the object; the shape
//      runner's compiled flag and its scratch clean-up
// Real modules; LocAI Senses, the launcher and the models are stand-ins. $0, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { createObjectStore, MAX_SHAPE_BYTES as STORE_MAX_SHAPE, plyHeader } from '../../scripts/tai-store/objects.mjs';
import { createShapeRunner } from '../../scripts/tai-native/shape.mjs';
import { SHARP_MODEL, sharpCacheFor, sharpModelKey, scansDirFor } from '../../scripts/tai-native/sharp-model.mjs';
import { EventEmitter } from 'node:events';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { withCloudLanes, resetCloudLaneReadinessForTests } from '../../src/utils/tai/brains/cloudLane';
import { createTypedRouter } from '../../src/utils/tai/router/router';
import { ROUTER_VERSION, ROUTER_SCHEMA, DESK_ROUTER_SCHEMA, DESK_LOOK_FIELD, deskLookOf } from '../../src/utils/tai/router/intents';
import { CLOUD_PREF_DEFAULTS, type CloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { LANE_SHORTCUTS, type ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { resetPccQuotaForTests, type PccQuota } from '../../src/utils/tai/brains/pccQuota';
import type { LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { DeskSense } from '../../src/utils/tai/senses/deskSense';
import { DeskLooks, type PictureSide } from '../../src/utils/tai/senses/deskLook';
import { confirmLook, finishLook, lookProgress, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { INLINE_MAX_PICTURE_BYTES } from '../../src/utils/tai/bench/applePicture';
import { ReplicaStage, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { PointZones, along, POINT_GRACE_MS, SLIDE_MARGIN } from '../../src/utils/tai/senses/pointZones';
import { POINT_TO_SCAN, SET_IT_DOWN, SCAN_CANCELLED, SCAN_FILE, SCAN_CAPABILITY, SCAN_DECIMATE, runDeskScan, scanActivity, scanVisionOn, setScanVision, subscribeScanVision, MAX_SHAPE_BYTES, type ScanOutcome, type ScanStatus } from '../../src/utils/tai/senses/deskScan';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6881.gate_c' as never, evidence: 'production-behavior' as const };
const tick = (ms = 2) => new Promise(r => setTimeout(r, ms));

/* ══ C1: the no-conversation look hands a picture over by its size ══ */
/** A PNG with a real signature and IHDR, padded to `bytes` (the page reads only the header to size it). */
function paddedPng(bytes: number): Uint8Array {
  const b = new Uint8Array(bytes);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, 800); new DataView(b.buffer).setUint32(20, 600);
  for (let i = 24; i < bytes; i++) b[i] = (i * 31) & 0xff;
  return b;
}
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
const sideOf = (png: Uint8Array): PictureSide => ({ sha256: createHash('sha256').update(png).digest('hex'), dataUri: `data:image/png;base64,${b64(png)}`, width: 800, height: 600, bytes: png.length });
function obj(number: number, o: Partial<DeskObject> = {}): DeskObject {
  const box = o.box ?? { x: 0.15 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: 500 + number, picture: true, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null, ...o };
}

await provesAsync({ ...C, id: 'v6881.c1.a_large_picture_goes_through_the_exchange_and_a_small_one_inline_neither_shrunk', sourceRef: 'deskLook.ts appleLook → fittedFromDataUri + askApplePictureAnySize → nativeExchangeImage | nativeInvoke respondImage' }, async () => {
  const wire: Array<{ path: string; body: Record<string, any> }> = [];
  setNativeTransportForTests((async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url), 'http://x').pathname.replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    wire.push({ path, body });
    if (path === '/tai/native/exchange') return Response.json({ path: '/tmp/exchange/one.png', bytes: 1 });
    if (path === '/tai/native/invoke') return new Response(`${JSON.stringify({ t: 'result', result: { text: 'This is a Sharpie marker.', ms: 5 }, receipt: { resultClass: 'ok', ms: 1 } })}\n`, { headers: { 'Content-Type': 'application/x-ndjson' } });
    return Response.json({ ok: true });
  }) as typeof fetch);
  const bubbles: Array<string | null> = [];
  const mk = () => new DeskLooks({ objects: () => [obj(1)], suggest: () => undefined, highlight: () => true, conversation: () => ({ live: false, cantSee: null }), say: async () => undefined,
    bubble: t => { bubbles.push(t); }, flash: () => undefined, record: () => undefined, allowed: () => true, now: () => 1_000, activity: async e => e as never });   // no `apple`, no `appleImage`: the production defaults
  for (const [label, bytes, via] of [['small (60 KB)', 60 * 1024, 'inline'], ['at the inline limit', INLINE_MAX_PICTURE_BYTES, 'inline'], ['192 KB (the old failure)', 192 * 1024, 'exchange'], ['400 KB', 400 * 1024, 'exchange'], ['3 MB (within Apple’s bound)', 3 * 1024 * 1024, 'exchange']] as const) {
    wire.length = 0; bubbles.length = 0;
    const png = paddedPng(bytes), L = mk();
    await L.handOver({ objectNumber: 1, side: sideOf(png) }, 'hand-over');
    const invokes = wire.filter(w => w.path === '/tai/native/invoke'), exchanges = wire.filter(w => w.path === '/tai/native/exchange');
    assert.equal(invokes.length, 1, `${label}: one ask of the model`);
    const image = invokes[0]!.body.args.image;
    if (via === 'inline') {
      assert.equal(exchanges.length, 0, `${label}: nothing put in the exchange directory`);
      assert.equal(image.base64, b64(png), `${label}: the very bytes, not shrunk`); assert.equal(image.path, undefined);
    } else {
      assert.equal(exchanges.length, 1, `${label}: handed through the exchange directory`);
      assert.equal(exchanges[0]!.body.dataUri, sideOf(png).dataUri, `${label}: the exchanged copy is the whole picture, not shrunk`);
      assert.deepEqual(image, { path: '/tmp/exchange/one.png', mime: 'image/png' }, `${label}: the ask names the exchanged file, carries no picture`);
      assert.ok(JSON.stringify(invokes[0]!.body).length < 4096, `${label}: the request stays far under the launcher's 256 KiB argument cap`);
    }
    assert.ok(bubbles.some(t => /Sharpie marker/.test(t ?? '')), `${label}: the answer reached him`);
  }
  // A picture beyond Apple's own bound cannot be handed over; with no canvas here it says so and asks nothing.
  wire.length = 0; bubbles.length = 0;
  await mk().handOver({ objectNumber: 1, side: sideOf(paddedPng(5 * 1024 * 1024)) }, 'hand-over');
  assert.deepEqual(wire.filter(w => w.path === '/tai/native/invoke'), [], 'a picture over 4 MB asks nothing');
  assert.ok(bubbles.length >= 2 && bubbles[bubbles.length - 1] !== 'Looking…', 'and says why in a line');
  setNativeTransportForTests(null);
});

/* ══ C3: "TIA, scan this": only Apple's own typed decision turns a turn into a scan ══ */
const AUTO27: LocalBrainPolicy = { preference: 'automatic', windowBasis: 'runtime-reported' };
const NONE = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false, needs_desk_look: 'none' };
const SCAN_SAYS = 'Scanning. I’ll tell you when the copy is ready.';
interface RigOpts { decide?: (text: string, deskFact: string | undefined) => Record<string, unknown>; route?: 'throws' | 'keyword-scan'; live?: boolean; allowed?: boolean; indicated?: number | null; scanLine?: string }
function rig(o: RigOpts = {}) {
  resetCloudLaneReadinessForTests(); resetPccQuotaForTests(); resetLookForTests();
  const seen = { decided: [] as Array<{ text: string; deskFact: string | undefined }>, applePrompts: [] as string[], qwen: [] as Array<{ text: string; look: boolean }>, scans: 0, holds: [] as string[], lifts: [] as number[], records: [] as Array<{ event: string; metrics: Record<string, unknown> }>, schemas: [] as unknown[] };
  const appleBrain = createAppleBrain({ sessionPrefix: 'v6881c', refusalAsReply: false, refuseOverWindow: () => false,
    invoke: (async (_app: string, _module: string, op: string, args: any, io: any) => {
      if (op === 'availability') return { result: { state: 'available', osBuild: '27A1', contextTokens: 8192 }, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 1 } };
      if (op === 'respond') {
        seen.applePrompts.push(args.prompt); const text = 'Apple reply.'; io?.onChunk?.({ delta: text });
        return { result: { text, ttftMs: 1, totalMs: 2, chars: text.length, estTokens: 3, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0, contextAccounting: { basis: 'native-components', retainedTranscriptTokens: 4, retainedTurns: 1, retainedBasis: 'session-turns-counted', imageTokens: null } }, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 2 } };
      }
      return { result: {}, receipt: { resultClass: 'ok', osBuild: '27A1', ms: 1 } };
    }) as never });
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen', streaming: true, model: { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' },
    async respond(text, c) {
      const look = takeLook(text); seen.qwen.push({ text, look: !!look });
      const a = look ? 'This is a Sharpie marker.' : `Qwen explains: ${text}`;
      if (look) { lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: a, operationId: look.operationId }); }
      c.onText?.(a); return a;
    } };
  const typed = createTypedRouter({ record: () => undefined, rules: async () => ({ rules: [], thresholds: {}, changes: [] }) as never,
    decide: async (text, _signal, deskFact) => {
      seen.decided.push({ text, deskFact });
      if (o.route === 'throws') throw new Error('Apple’s model did not answer');
      return { values: o.decide ? o.decide(text, deskFact) : NONE, ms: 1 };
    } });
  // A decision whose tier is the keyword fallback but that (impossibly) carries `scan`: the brain must still never scan.
  const route: typeof typed = o.route === 'keyword-scan'
    ? (async (text: string, c: never, st: never) => { seen.decided.push({ text, deskFact: (st as { deskFact?: string }).deskFact }); return { ...(await typed(text, c, st)), tier: 'keyword-fallback', needsDeskLook: 'scan' }; }) as never
    : typed;
  const objects = [obj(1), obj(2), obj(3)];
  const sense = new DeskSense(() => 1_000, () => o.allowed ?? true);
  let made = 0, refs = 0;
  const looks = new DeskLooks({
    objects: () => objects, indicatedHow: () => sense.fact()?.indicated?.how ?? null, suggest: () => undefined, highlight: () => true,
    conversation: () => ({ live: true, cantSee: null }), say: async () => undefined, bubble: () => undefined, flash: () => undefined,
    record: (event, metrics) => { seen.records.push({ event, metrics: metrics as unknown as Record<string, unknown> }); },
    allowed: () => o.allowed ?? true, now: () => 1_000,
    lift: async id => { seen.lifts.push(id); const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0, y: 0, w: 1, h: 1 }, analyzeMs: 1, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: 'desk-memory' }; },
    deskPicture: async () => 800001,
    hold: async side => { seen.holds.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })), activity: async e => e as never,
  });
  if (o.live !== false) {
    sense.setLive(true, looks.looker, () => undefined, () => looks.whyNot);
    sense.setObjects(objects.map(x => ({ number: x.number, name: x.name })));
    sense.setScanner(async () => { seen.scans++; return o.scanLine ?? SCAN_SAYS; });
    if (o.indicated != null) sense.indicate(o.indicated, 'pointing');
  }
  const hybrid = createHybridBrain({ qwen, apple: appleBrain, route, assists: false, localBrain: () => AUTO27, arrangement: () => 'parallel', desk: sense });
  const prefs: CloudPrefs = { ...CLOUD_PREF_DEFAULTS };
  const quota: PccQuota = { basis: 'apple', level: 'plenty', resetAt: null, countToday: 0, at: Date.now() };
  const brain = withCloudLanes(hybrid, { prefs: () => prefs, quota: async () => quota, readinessTtlMs: 0, bridgeDelayMs: 60_000,
    list: (async () => ({ names: [LANE_SHORTCUTS['apple-cloud']], folderMissing: false, ms: 1 })) as never,
    run: (async (name: string) => ({ name, outcome: 'ok', text: 'cloud', exitCode: 0, ms: 30, outputBytes: 5, outputKind: 'text', stderr: '', heartbeats: 1, killed: false, receipt: null }) satisfies ShortcutRunResult) as never });
  let n = 0;
  const ask = async (text: string) => {
    const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
    const out = await brain.respond(text, { turnIndex: ++n, history: [], currentTurnId: `u${n}`, sessionId: 's', onRoute: r => { routes.push(r as never); }, onText: d => shown.push(d) } as TaiResponderContext);
    return { out, shown: shown.join(''), routes };
  };
  return { ask, seen, sense, ready: () => hybrid.prepare!(new AbortController().signal), close: () => { looks.dispose(); return hybrid.close!(); } };
}
const lookRows = (R: ReturnType<typeof rig>) => R.seen.records.filter(r => r.event === 'desk-look').map(r => r.metrics);
const scanDecision = (_t: string, f: string | undefined) => ({ ...NONE, needs_desk_look: f ? 'scan' : 'none' });

proves({ ...C, id: 'v6881.c3.the_router_is_version_4_and_the_desk_field_gained_scan', sourceRef: 'router/intents.ts ROUTER_VERSION, DESK_LOOK_FIELD, deskLookOf' }, () => {
  assert.ok(ROUTER_VERSION >= 4, 'v6.8.8.2 moved it to 5 (the request field)');
  assert.deepEqual([...DESK_LOOK_FIELD.choices], ['none', 'object', 'desk', 'scan']);
  assert.equal(deskLookOf({ needs_desk_look: 'scan' }), 'scan');
  for (const v of ['object', 'desk', 'none']) assert.equal(deskLookOf({ needs_desk_look: v }), v);
  for (const v of ['SCAN', 'scanning', 3, null, undefined]) assert.equal(deskLookOf({ needs_desk_look: v }), 'none', `${String(v)} reads as none`);
  assert.equal(deskLookOf(null), 'none');
  assert.equal(DESK_ROUTER_SCHEMA.fields.filter(f => f.name === 'needs_desk_look').length, 1);
  assert.equal(ROUTER_SCHEMA.fields.some(f => f.name === 'needs_desk_look'), false, 'with the desk off the schema has no desk field');
});

await provesAsync({ ...C, id: 'v6881.c3.a_scan_decision_by_apples_model_while_pointing_scans_and_no_model_answers', sourceRef: 'hybridBrain.respond: needsDeskLook scan && tier apple-model → desk.scan() → its line, route {answeredBy none, tier rules, intent desk-scan}' }, async () => {
  for (const q of ['What is this?', 'Scan this', 'Make a 3D copy of that']) {
    const R = rig({ indicated: 2, decide: scanDecision }); await R.ready();
    const t = await R.ask(q);
    assert.equal(R.seen.scans, 1, `“${q}”: the Desk Lab’s scanner ran once`);
    assert.equal(t.out, SCAN_SAYS, 'her answer is the scanner’s own line'); assert.equal(t.shown, SCAN_SAYS);
    assert.equal(R.seen.decided.length, 1, 'the decision was taken once');
    assert.deepEqual(R.seen.qwen, [], 'Qwen was not asked'); assert.deepEqual(R.seen.applePrompts, [], 'Apple’s model was not asked');
    assert.deepEqual([R.seen.holds, lookRows(R).length], [[], 0], 'no look was taken');
    const r = t.routes.find(x => x.intent === 'desk-scan')!;
    assert.ok(r, 'the route says desk-scan'); assert.equal(r.answeredBy, 'none'); assert.equal(r.tier, 'rules');
    await R.close();
  }
});

await provesAsync({ ...C, id: 'v6881.c3.an_object_decision_while_pointing_looks_as_before_and_never_scans', sourceRef: 'hybridBrain.respond: pre-screen look kept unless the decision says scan' }, async () => {
  for (const said of ['object', 'none']) {
    const R = rig({ indicated: 2, decide: (_t, f) => ({ ...NONE, needs_desk_look: f ? said : 'none' }) }); await R.ready();
    const t = await R.ask('What is this?');
    assert.equal(R.seen.scans, 0, `${said}: no scan`);
    assert.equal(R.seen.decided.length, 1, `${said}: the decision is now asked once`);
    assert.equal(R.seen.qwen.length, 1); assert.equal(R.seen.qwen[0]!.look, true, `${said}: the picture reaches the model that sees`);
    assert.deepEqual(R.seen.lifts, [502], 'that object’s at-rest picture'); assert.equal(lookRows(R)[0]!.byDemonstrative, true);
    assert.ok(!t.routes.some(x => x.intent === 'desk-scan'));
    await R.close();
  }
  // A decision that is not about the desk at all (no pre-screen look): an ordinary turn, no scan.
  const T = rig({ indicated: 1, decide: () => ({ ...NONE, intent: 'quick-fact' }) }); await T.ready();
  await T.ask('What time is it?');
  assert.equal(T.seen.scans, 0); assert.deepEqual(T.seen.holds, []);
  await T.close();
});

await provesAsync({ ...C, id: 'v6881.c3.a_failed_or_keyword_fallback_decision_never_scans', sourceRef: 'hybridBrain.respond: scan needs tier apple-model; keyword-fallback / failed decision → the pre-screen look, or nothing' }, async () => {
  for (const [label, opts] of [['the decision fails', { route: 'throws' }], ['the keyword fallback carries scan', { route: 'keyword-scan' }]] as const) {
    const R = rig({ indicated: 2, decide: scanDecision, route: opts.route }); await R.ready();
    const t = await R.ask('What is this?');
    assert.equal(R.seen.scans, 0, `${label}: never scans`);
    assert.ok(!t.routes.some(x => x.intent === 'desk-scan'), `${label}: no desk-scan route`);
    assert.equal(R.seen.qwen.length, 1, `${label}: the pre-screen's look happened as before`); assert.equal(R.seen.qwen[0]!.look, true);
    await R.close();
    // and with nothing indicated (no pre-screen look): an ordinary turn, still no scan
    const N = rig({ indicated: null, decide: scanDecision, route: opts.route }); await N.ready();
    const u = await N.ask('Scan this');
    assert.equal(N.seen.scans, 0, `${label}, nothing indicated: never scans`); assert.ok(!u.routes.some(x => x.intent === 'desk-scan'));
    await N.close();
  }
});

await provesAsync({ ...C, id: 'v6881.c3.with_nothing_indicated_the_scanners_own_line_is_said_and_with_the_desk_off_no_desk_field_is_asked', sourceRef: 'hybridBrain.respond desk.scan() line; deskSense.scan(); deskSense.fact() null → router without the desk' }, async () => {
  const R = rig({ indicated: null, decide: scanDecision, scanLine: POINT_TO_SCAN }); await R.ready();
  const t = await R.ask('Scan this');
  assert.equal(R.seen.scans, 1); assert.equal(t.out, POINT_TO_SCAN, 'the Desk Lab’s line: point at what to scan');
  assert.equal(t.routes.find(x => x.intent === 'desk-scan')?.answeredBy, 'none'); assert.deepEqual(R.seen.qwen, []);
  assert.match(R.seen.decided[0]!.deskFact!, /not pointing at or holding any of them/);
  await R.close();
  // DeskSense.scan itself: no Desk Lab running, no scanner
  const idle = new DeskSense(() => 1_000, () => true);
  assert.match(await idle.scan(), /only while the Desk Lab is running/);
  idle.setLive(true, null); idle.setScanner(async () => { throw new Error('x'); });
  assert.match(await idle.scan(), /couldn’t start the scan/, 'a scanner that throws never breaks the turn');
  idle.setLive(false); assert.match(await idle.scan(), /only while the Desk Lab is running/, 'stopping forgets the scanner');
  // switch off or Desk Lab off: the router is never given the desk, so a scan decision cannot exist and nothing scans
  for (const off of [{ allowed: false }, { live: false }] as RigOpts[]) {
    const D = rig({ ...off, indicated: 2, decide: scanDecision }); await D.ready();
    const u = await D.ask('Scan this');
    assert.equal(D.seen.scans, 0, JSON.stringify(off)); assert.ok(D.seen.decided.every(d => d.deskFact === undefined), 'the router sees no desk');
    assert.ok(!u.routes.some(x => x.intent === 'desk-scan'));
    await D.close();
  }
});

/* ══ C4: the stage's scan, the scan run, the orb, and the pointing controls ══ */
let made2 = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made2)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 1, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 1, warm: false, camera: 'desk-memory' }; };
const liftable = (number: number, pictureId: number | null = 100 + number) => ({ number, pictureId, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null as string | null });
const okScan = (file = 'scan-0123456789abcdef.ply'): ScanOutcome => ({ ok: true, file, bytes: 123_456, gaussians: 4321, wallMs: 15_000, compiledNow: false, scannedAt: 1_700_000_000_000 });
interface ScanCall { o: { pictureId: number; name: string }; signal: AbortSignal; resolve: (r: ScanOutcome) => void }
function stageRig(o: { status?: ScanStatus } = {}) {
  const calls: ScanCall[] = [], statusAsked = { n: 0 };
  const deps: ReplicaStageDeps = {
    lift: async () => found(), now: () => 10_000, momentMs: 5,
    scan: (x, signal) => new Promise<ScanOutcome>(resolve => {
      calls.push({ o: x, signal, resolve });
      signal.addEventListener('abort', () => resolve({ ok: false, code: 'cancelled', reason: 'It was cancelled.' }), { once: true });
    }),
    scanStatus: async () => { statusAsked.n++; return o.status ?? { installed: true, compiled: true, running: false, message: null }; },
  };
  const stage = new ReplicaStage(deps);
  stage.runStarted('desk', null);
  return { stage, calls, statusAsked };
}

await provesAsync({ ...C, id: 'v6881.c4.a_scan_is_scanning_until_the_launcher_answers_with_a_file_then_ready', sourceRef: 'ReplicaStage.scan: shape scanning → ready only when deps.scan resolved ok with a file; pictureId carried by liftObject' }, async () => {
  const { stage, calls } = stageRig();
  assert.equal(await stage.scan(), 'nothing', 'no copy, no scan'); assert.equal(calls.length, 0);
  assert.equal(await stage.liftObject(liftable(2), 'button', { mirror: false }), 'lifted');
  assert.equal(stage.state().stage!.pictureId, 102, 'the copy knows its at-rest picture');
  assert.equal(stage.state().stage!.shape, undefined);
  const running = stage.scan();
  await tick();
  assert.equal(stage.scanRunning, true); assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]!.o, { pictureId: 102, name: 'object 2' }, 'the object’s picture id and a plain name');
  assert.equal(stage.state().stage!.shape?.phase, 'scanning', 'while the launcher works it is only scanning');
  await tick(20); assert.equal(stage.state().stage!.shape?.phase, 'scanning', 'and nothing says ready before the file exists');
  calls[0]!.resolve(okScan());
  assert.equal(await running, 'ready');
  const sh = stage.state().stage!.shape!;
  assert.equal(sh.phase, 'ready'); if (sh.phase === 'ready') { assert.equal(sh.scan, 'scan-0123456789abcdef.ply'); assert.equal(sh.kept, null); assert.equal(sh.bytes, 123_456); assert.equal(sh.gaussians, 4321); assert.equal(sh.sourceView, 'at-rest'); }
  assert.equal(stage.scanRunning, false);
  // a name a copy carries is used
  stage.setName(stage.state().stage!.id, 'capo');
  const again = stage.scan(); await tick(); assert.equal(calls[1]!.o.name, 'capo'); calls[1]!.resolve(okScan('scan-fedcba9876543210.ply')); await again;
  assert.equal((stage.state().stage!.shape as { scan: string }).scan, 'scan-fedcba9876543210.ply', 'a rescan replaces the scratch file');
  // keeping moves it into the kept object: drawn from there from now on
  stage.shapeKept(stage.state().stage!.id, 'obj-1');
  const kept = stage.state().stage!.shape!; assert.ok(kept.phase === 'ready' && kept.scan === null && kept.kept === 'obj-1');
});

await provesAsync({ ...C, id: 'v6881.c4.the_first_scan_says_so_only_when_the_model_is_installed_and_not_yet_compiled', sourceRef: 'ReplicaStage.scan: scanStatus installed && !compiled → shape.first' }, async () => {
  for (const [status, first] of [[{ installed: true, compiled: false, running: false, message: null }, true], [{ installed: true, compiled: true, running: false, message: null }, false], [{ installed: false, compiled: false, running: false, message: null }, false]] as const) {
    const { stage, calls } = stageRig({ status });
    await stage.liftObject(liftable(1), 'button', { mirror: false });
    const running = stage.scan(); await tick(10);
    const sh = stage.state().stage!.shape!;
    assert.ok(sh.phase === 'scanning' && sh.first === first, JSON.stringify(status));
    calls[0]!.resolve(okScan()); await running;
  }
});

await provesAsync({ ...C, id: 'v6881.c4.discard_cancels_a_running_scan_and_the_copy_stays_a_photo', sourceRef: 'ReplicaStage.discard → cancelScan → abort signal; dismiss and clear cancel too' }, async () => {
  const { stage, calls } = stageRig();
  await stage.liftObject(liftable(1), 'button', { mirror: false });
  const id = stage.state().stage!.id;
  const running = stage.scan(); await tick();
  assert.equal(calls[0]!.signal.aborted, false);
  assert.equal(stage.discard(), true, 'the ✕ or Escape');
  assert.equal(calls[0]!.signal.aborted, true, 'the scan was told to stop');
  assert.equal(await running, 'cancelled');
  assert.equal(stage.state().stage?.id, id, 'the copy stays'); assert.equal(stage.state().stage!.shape, undefined, 'no 3D copy'); assert.equal(stage.state().line, SCAN_CANCELLED);
  assert.equal(stage.scanRunning, false); assert.equal(stage.cancelScan(), false, 'nothing left to cancel');
  // a second ✕ with nothing scanning lets the copy go, as before
  assert.equal(stage.discard(), true); assert.equal(stage.state().stage, null);
  // dismissing the copy cancels its scan
  const b = stageRig(); await b.stage.liftObject(liftable(1), 'button', { mirror: false });
  const r2 = b.stage.scan(); await tick(); b.stage.dismiss(b.stage.state().stage!.id);
  assert.equal(b.calls[0]!.signal.aborted, true); assert.equal(await r2, 'cancelled'); assert.equal(b.stage.state().stage, null);
  // stopping the run cancels it
  const c = stageRig(); await c.stage.liftObject(liftable(1), 'button', { mirror: false });
  const r3 = c.stage.scan(); await tick(); c.stage.clear();
  assert.equal(c.calls[0]!.signal.aborted, true); assert.equal(await r3, 'cancelled'); assert.equal(c.stage.state().stage, null); assert.equal(c.stage.scanRunning, false);
});

await provesAsync({ ...C, id: 'v6881.c4.a_failed_scan_says_why_and_leaves_no_shape', sourceRef: 'ReplicaStage.scan: !ok → “Scan didn’t finish: <reason>”, shape cleared; an earlier 3D copy is kept' }, async () => {
  const { stage, calls } = stageRig();
  await stage.liftObject(liftable(1), 'button', { mirror: false });
  const r1 = stage.scan(); await tick(); calls[0]!.resolve({ ok: false, code: 'timed-out', reason: 'It took too long and was stopped.' });
  assert.equal(await r1, 'failed');
  assert.equal(stage.state().line, 'Scan didn’t finish: It took too long and was stopped.'); assert.equal(stage.state().stage!.shape, undefined);
  // a scanner that throws is the same
  const t = new ReplicaStage({ lift: async () => found(), scan: async () => { throw new Error('boom'); }, scanStatus: async () => ({ installed: true, compiled: true, running: false, message: null }) });
  t.runStarted('desk', null); await t.liftObject(liftable(1), 'button', { mirror: false });
  assert.equal(await t.scan(), 'failed'); assert.match(t.state().line!, /^Scan didn’t finish: /); assert.equal(t.state().stage!.shape, undefined);
  // no picture at rest for the launcher: set it down again
  const n = stageRig(); await n.stage.liftObject(liftable(1), 'button', { mirror: false });
  const r2 = n.stage.scan(); await tick(); n.calls[0]!.resolve({ ok: false, code: 'no-context', reason: SET_IT_DOWN });
  assert.equal(await r2, 'failed'); assert.equal(n.stage.state().line, SET_IT_DOWN);
  // a failed rescan leaves the 3D copy the copy already had
  const k = stageRig(); await k.stage.liftObject(liftable(1), 'button', { mirror: false });
  const a = k.stage.scan(); await tick(); k.calls[0]!.resolve(okScan()); await a;
  const b = k.stage.scan(); await tick(); assert.equal(k.stage.state().stage!.shape?.phase, 'scanning'); k.calls[1]!.resolve({ ok: false, code: 'runner-failed', reason: 'The scanner failed.' }); await b;
  assert.equal(k.stage.state().stage!.shape?.phase, 'ready', 'the earlier 3D copy is still there');
});

await provesAsync({ ...C, id: 'v6881.c4.a_captured_or_kept_copy_is_not_scanned_and_a_second_scan_is_busy', sourceRef: 'ReplicaStage.scan: origin !== lift or no pictureId → SET_IT_DOWN, deps.scan not called; one scan at a time' }, async () => {
  const { stage, calls } = stageRig();
  // a kept copy (put back from keeping)
  const png = new Uint8Array(fixtureCutoutPng(48, 32, 77));
  stage.addReplica({ front: png, name: 'old thing' });
  assert.equal(stage.state().stage!.origin, 'kept');
  assert.equal(await stage.scan(), 'nothing'); assert.equal(stage.state().line, SET_IT_DOWN); assert.equal(calls.length, 0, 'deps.scan was not called');
  // a lifted copy with no picture id behaves the same (no copy of it can exist from lift without one, but the guard holds)
  const s2 = stageRig(); await s2.stage.liftObject(liftable(1), 'button', { mirror: false });
  const first = s2.stage.scan(); await tick();
  assert.equal(await s2.stage.scan(), 'busy', 'a second scan while one runs'); assert.equal(s2.calls.length, 1, 'only one reached the launcher');
  assert.match(s2.stage.state().line!, /scan is running/);
  s2.calls[0]!.resolve(okScan()); assert.equal(await first, 'ready');
  // a captured copy: no scan either (made from hand views, no desk object)
  const cap = new ReplicaStage({ lift: async () => found(), scan: async () => okScan(), scanStatus: async () => ({ installed: true, compiled: true, running: false, message: null }) });
  cap.runStarted('desk', null);
  assert.equal(cap.startCapture(), true);
  assert.ok(await cap.addView({ object: 300_001, side: 1, found: true }), 'a view was kept');
  cap.endCapture('idle');
  assert.equal(cap.state().stage!.origin, 'capture'); assert.equal(await cap.scan(), 'nothing'); assert.equal(cap.state().line, SET_IT_DOWN);
});

/* ── the scan run (deskScan.ts runDeskScan) ── */
await provesAsync({ ...C, id: 'v6881.c4.a_scan_run_posts_the_context_way_and_one_activity_row_says_what_was_made', sourceRef: 'deskScan.ts runDeskScan → POST /tai/native/shape/scan {way context, decimate SCAN_DECIMATE} → scanActivity' }, async () => {
  const posts: Array<{ path: string; body: any }> = [], rows: ActivityEntryInput[] = [];
  const post = async (path: string, body: unknown) => { posts.push({ path, body }); return { ok: true, file: 'scan-00ff00ff00ff00ff.ply', bytes: 2_500_000, gaussiansAfter: 99, wallMs: 14_000, compiledNow: true } as never; };
  const r = await runDeskScan({ pictureId: 77, name: 'capo' }, new AbortController().signal, { grant: async () => 'ref-1', post, activity: async e => { rows.push(e); }, now: () => 5_000 });
  assert.ok(r.ok); if (r.ok) { assert.equal(r.file, 'scan-00ff00ff00ff00ff.ply'); assert.equal(r.bytes, 2_500_000); assert.equal(r.gaussians, 99); assert.equal(r.compiledNow, true); }
  assert.deepEqual(posts.map(p => p.path), ['/tai/native/shape/scan']);
  assert.deepEqual(posts[0]!.body, { object: 77, way: 'context', decimate: SCAN_DECIMATE, consentRef: 'ref-1' });
  assert.equal(rows.length, 1, 'one Activity row'); assert.equal(rows[0]!.title, 'Scanned capo'); assert.equal(rows[0]!.status, 'ran'); assert.equal(rows[0]!.effect, 'create'); assert.equal(rows[0]!.capabilityId, SCAN_CAPABILITY); assert.equal(SCAN_CAPABILITY, 'sense.desk.scan');
  assert.ok(!/base64|data:image|\.ply/.test(JSON.stringify(rows[0])), 'no picture and no file path in the row');
  // a row from scanActivity directly, for a failure
  const f = scanActivity('capo', { ok: false, code: 'no-model', reason: 'SHARP’s model is not installed.' }, 1);
  assert.deepEqual([f.title, f.status], ['Scan didn’t finish', 'failed']);
  // an Activity row that cannot be written never breaks the scan
  const r2 = await runDeskScan({ pictureId: 1, name: 'x' }, new AbortController().signal, { grant: async () => 'r', post, activity: async () => { throw new Error('ledger down'); } });
  assert.ok(r2.ok);
});

await provesAsync({ ...C, id: 'v6881.c4.aborting_a_scan_posts_the_cancel_and_resolves_cancelled_with_a_cancelled_row', sourceRef: 'runDeskScan: signal abort → POST /tai/native/shape/cancel, outcome cancelled, row status cancelled' }, async () => {
  const posts: string[] = [], rows: ActivityEntryInput[] = [], ac = new AbortController();
  const post = (path: string, _b: unknown, signal?: AbortSignal) => { posts.push(path); if (path !== '/tai/native/shape/scan') return Promise.resolve({} as never);
    return new Promise<never>((_res, rej) => signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true })); };
  const running = runDeskScan({ pictureId: 5, name: 'mug' }, ac.signal, { grant: async () => 'r', post: post as never, activity: async e => { rows.push(e); } });
  await tick(); ac.abort();
  const r = await running;
  assert.deepEqual([r.ok, !r.ok && r.code], [false, 'cancelled']);
  assert.deepEqual(posts, ['/tai/native/shape/scan', '/tai/native/shape/cancel'], 'the launcher was told to stop the scanner');
  assert.equal(rows.length, 1); assert.equal(rows[0]!.status, 'cancelled'); assert.equal(rows[0]!.title, 'Scan didn’t finish');
  // aborted before the grant came back: nothing is posted to scan
  const posts2: string[] = [], ac2 = new AbortController();
  const r2 = await runDeskScan({ pictureId: 5, name: 'mug' }, ac2.signal, { grant: async () => { ac2.abort(); return 'r'; }, post: (async (p: string) => { posts2.push(p); return {}; }) as never, activity: async () => undefined });
  assert.equal(!r2.ok && r2.code, 'cancelled'); assert.ok(!posts2.includes('/tai/native/shape/scan'));
});

await provesAsync({ ...C, id: 'v6881.c4.a_reply_without_a_valid_file_name_and_size_is_not_ok', sourceRef: 'runDeskScan: ok only with SCAN_FILE name and bytes > 0; launcher codes become plain reasons' }, async () => {
  const run = async (reply: Record<string, unknown>) => { const rows: ActivityEntryInput[] = [];
    const r = await runDeskScan({ pictureId: 1, name: 'x' }, new AbortController().signal, { grant: async () => 'r', post: (async () => reply) as never, activity: async e => { rows.push(e); } }); return { r, rows }; };
  for (const [label, reply] of [
    ['ok without a file', { ok: true, bytes: 10 }], ['a path, not a name', { ok: true, file: '/tmp/scan-0123456789abcdef.ply', bytes: 10 }],
    ['a traversal', { ok: true, file: '../scan-0123456789abcdef.ply', bytes: 10 }], ['upper-case hex', { ok: true, file: 'scan-0123456789ABCDEF.ply', bytes: 10 }],
    ['wrong extension', { ok: true, file: 'scan-0123456789abcdef.png', bytes: 10 }], ['zero bytes', { ok: true, file: 'scan-0123456789abcdef.ply', bytes: 0 }], ['no size', { ok: true, file: 'scan-0123456789abcdef.ply' }],
    ['ok false', { ok: false, code: 'no-model' }]] as const) {
    const { r, rows } = await run(reply as never);
    assert.equal(r.ok, false, label); assert.equal(rows.length, 1, `${label}: still one row`); assert.equal(rows[0]!.status, 'failed', label);
  }
  const { r } = await run({ ok: false, code: 'too-large' });
  assert.ok(!r.ok && r.code === 'too-large' && /larger than 40 MB/.test(r.reason));
  assert.ok(SCAN_FILE.test('scan-0123456789abcdef.ply') && !SCAN_FILE.test('scan-0123456789abcdef.ply\n..'));
  assert.equal(MAX_SHAPE_BYTES, 40 * 1024 * 1024); assert.equal(MAX_SHAPE_BYTES, STORE_MAX_SHAPE, 'the stage and the store take the same largest scan');
  // the launcher itself failing: a plain reason, never a throw
  const down = await runDeskScan({ pictureId: 1, name: 'x' }, new AbortController().signal, { grant: async () => { throw new Error('offline'); }, post: (async () => ({})) as never, activity: async () => undefined });
  assert.equal(down.ok, false);
});

proves({ ...C, id: 'v6881.c4.the_orbs_scan_state_is_on_only_while_a_scan_runs', sourceRef: 'deskScan.ts setScanVision / scanVisionOn / subscribeScanVision' }, () => {
  let n = 0; const off = subscribeScanVision(() => { n++; });
  assert.equal(scanVisionOn(), false);
  setScanVision(true); assert.equal(scanVisionOn(), true); assert.equal(n, 1);
  setScanVision(true); assert.equal(n, 1, 'no change, no notice');
  setScanVision(false); assert.equal(scanVisionOn(), false); assert.equal(n, 2);
  off(); setScanVision(true); assert.equal(n, 2, 'an unsubscribed listener hears nothing'); setScanVision(false);
});

/* ── the pointing controls ── */
const at = (x: number, y: number) => ({ x, y });
const R = { x: 0.2, y: 0.2, w: 0.2, h: 0.1 };
proves({ ...C, id: 'v6881.c4.a_hold_zone_fires_once_after_the_hold_and_the_finger_must_leave_to_fire_again', sourceRef: 'pointZones.ts PointZones hold: holdMs, once, grace for a short gap' }, () => {
  const z = new PointZones(); let fired = 0, notices = 0;
  z.subscribe(() => { notices++; });
  z.setZone('scan', { rect: R, kind: 'hold', holdMs: 800, onHold: () => { fired++; } });
  assert.deepEqual([...z.frame([at(0.9, 0.9)], 0)], [], 'a tip elsewhere claims nothing'); assert.equal(z.state().active, null);
  assert.deepEqual([...z.frame([at(0.3, 0.25)], 100)], [0], 'a tip on the zone is claimed'); assert.equal(z.state().active?.id, 'scan');
  z.frame([at(0.3, 0.25)], 500); assert.equal(fired, 0, 'not yet');
  z.frame([at(0.3, 0.25)], 899); assert.equal(fired, 0, 'holdMs counts from when the tip arrived (100 + 800)');
  z.frame([at(0.3, 0.25)], 900); assert.equal(fired, 1, 'fires after the hold');
  z.frame([at(0.3, 0.25)], 2_000); z.frame([at(0.31, 0.26)], 4_000); assert.equal(fired, 1, 'and only once while the finger stays');
  // leaving (past the grace) releases; coming back fires again after another hold
  z.frame([], 5_000 + POINT_GRACE_MS + 1); assert.equal(z.state().active, null);
  z.frame([at(0.3, 0.25)], 6_000); z.frame([at(0.3, 0.25)], 6_799); assert.equal(fired, 1); z.frame([at(0.3, 0.25)], 6_800); assert.equal(fired, 2, 'the finger left, so it can fire again');
  assert.ok(notices > 0);
  // a short gap is forgiven: the hold keeps counting
  const g = new PointZones(); let f2 = 0;
  g.setZone('a', { rect: R, kind: 'hold', holdMs: 500, onHold: () => { f2++; } });
  g.frame([at(0.3, 0.25)], 0); g.frame([null], 200); assert.equal(g.state().active?.id, 'a', 'a lost tip for a moment is forgiven'); assert.deepEqual([...g.frame([null], 200)], []);
  g.frame([at(0.3, 0.25)], 300); g.frame([at(0.3, 0.25)], 500); assert.equal(f2, 1, 'the hold did not restart');
  // a gap longer than the grace releases it, and the count restarts
  const h = new PointZones(); let f3 = 0;
  h.setZone('a', { rect: R, kind: 'hold', holdMs: 500, onHold: () => { f3++; } });
  h.frame([at(0.3, 0.25)], 0); h.frame([], POINT_GRACE_MS + 50); assert.equal(h.state().active, null);
  h.frame([at(0.3, 0.25)], 400); h.frame([at(0.3, 0.25)], 800); assert.equal(f3, 0, 'restarted: 500 ms from 400'); h.frame([at(0.3, 0.25)], 900); assert.equal(f3, 1);
  // removing the active zone releases it; clear() drops them all
  const c = new PointZones(); c.setZone('a', { rect: R, kind: 'hold', holdMs: 100 }); c.frame([at(0.3, 0.25)], 0); c.setZone('a', null);
  assert.equal(c.state().active, null); assert.equal(c.has('a'), false);
  c.setZone('b', { rect: R, kind: 'hold', holdMs: 100 }); c.clear(); assert.equal(c.has('b'), false);
});

proves({ ...C, id: 'v6881.c4.a_slide_zone_engages_after_the_hold_follows_the_tip_along_its_axis_and_releases', sourceRef: 'pointZones.ts PointZones slide: onEngage, onSlide(t 0–1 clamped), SLIDE_MARGIN, onRelease' }, () => {
  const z = new PointZones(), log: string[] = [], bar = { x: 0.1, y: 0.8, w: 0.4, h: 0.06 };
  z.setZone('yaw', { rect: bar, kind: 'slide', axis: 'x', holdMs: 300, onEngage: () => log.push('engage'), onRelease: () => log.push('release'), onSlide: t => log.push(`slide ${t.toFixed(2)}`) });
  z.frame([at(0.3, 0.83)], 0); z.frame([at(0.3, 0.83)], 299); assert.deepEqual(log, [], 'resting on it is not enough yet'); assert.equal(z.state().active?.engaged, false);
  z.frame([at(0.3, 0.83)], 300); assert.deepEqual(log, ['engage', 'slide 0.50'], 'engaged after holdMs, with the tip’s place along the bar');
  assert.equal(z.state().active?.engaged, true);
  z.frame([at(0.1, 0.83)], 400); z.frame([at(0.5, 0.83)], 500); assert.deepEqual(log.slice(2), ['slide 0.00', 'slide 1.00'], 'the two ends');
  // just outside the bar but inside the margin: still engaged and clamped
  z.frame([at(0.5 + SLIDE_MARGIN - 0.005, 0.83)], 600); assert.equal(log[log.length - 1], 'slide 1.00'); assert.equal(z.state().active?.engaged, true);
  z.frame([at(0.1 - SLIDE_MARGIN + 0.005, 0.83 + SLIDE_MARGIN)], 650); assert.equal(log[log.length - 1], 'slide 0.00', 'clamped at the start');
  const n = log.length;
  assert.deepEqual([...z.frame([at(0.1, 0.83)], 700)], [0], 'the finger on the bar is claimed');
  // leaving past the margin releases at once (no grace for an engaged slide); the value stays where it was
  z.frame([at(0.3, 0.83 + SLIDE_MARGIN + 0.1)], 800);
  assert.equal(log[log.length - 1], 'release'); assert.equal(z.state().active, null); assert.ok(log.length > n);
  // a hand that stops pointing (no tip) releases an engaged slide at once
  const y = new PointZones(), l2: string[] = [];
  y.setZone('v', { rect: { x: 0.9, y: 0.1, w: 0.05, h: 0.5 }, kind: 'slide', axis: 'y', holdMs: 100, onEngage: () => l2.push('engage'), onRelease: () => l2.push('release'), onSlide: t => l2.push(t.toFixed(2)) });
  y.frame([at(0.92, 0.35)], 0); y.frame([at(0.92, 0.35)], 100); y.frame([null], 120);
  assert.deepEqual(l2, ['engage', '0.50', 'release'], 'axis y runs top to bottom');
  assert.equal(along({ x: 0, y: 0, w: 1, h: 1 }, at(2, -1), 'x'), 1); assert.equal(along({ x: 0, y: 0, w: 1, h: 1 }, at(2, -1), 'y'), 0);
  // with two hands, the one on the zone is the one claimed
  const two = new PointZones(); two.setZone('z', { rect: R, kind: 'hold', holdMs: 10 });
  assert.deepEqual([...two.frame([at(0.9, 0.9), at(0.3, 0.25)], 0)], [1]);
  // a callback that throws never breaks the frame
  const bad = new PointZones(); bad.setZone('b', { rect: R, kind: 'hold', holdMs: 0, onHold: () => { throw new Error('x'); } });
  bad.frame([at(0.3, 0.25)], 0); assert.doesNotThrow(() => bad.frame([at(0.3, 0.25)], 10));
});

/* ══ C5: the objects store keeps a scan, serves it and removes it with the object ══ */
const PLY_HEAD = (vertices: number) => `ply\nformat binary_little_endian 1.0\nelement vertex ${vertices}\nproperty float x\nend_header\n`;
const plyBytes = (vertices = 3, body = 24) => Buffer.concat([Buffer.from(PLY_HEAD(vertices), 'latin1'), Buffer.alloc(body, 7)]);
const smallPng = () => { const b = Buffer.alloc(64); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(4, 16); b.writeUInt32BE(3, 20); return b; };
const frontOf = () => smallPng().toString("base64");
function storeRig() {
  const root = mkdtempSync(join(tmpdir(), 'locai-c5-')), dir = join(root, 'objects'), scansDir = join(root, 'scans');
  mkdirSync(scansDir, { recursive: true, mode: 0o700 });
  let t = 1_700_000_000_000;
  const store = createObjectStore({ dir, scansDir, now: () => (t += 1000) });
  const scan = (name: string, bytes: Buffer = plyBytes()) => { writeFileSync(join(scansDir, name), bytes, { mode: 0o644 }); return name; };
  return { root, dir, scansDir, store, scan, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
const refused = (fn: () => unknown, code: string) => assert.throws(fn, (e: { code?: string }) => e.code === code, `refused with ${code}`);
const GOOD = 'scan-0123456789abcdef.ply';

proves({ ...C, id: 'v6881.c5.keep_moves_a_valid_scan_into_the_object_as_shape_ply', sourceRef: 'objects.mjs keep({shape}) → scratchShape + moveFile; meta.shape {bytes, gaussians from the header, sourceView, scannedAt}' }, () => {
  const R = storeRig();
  try {
    R.scan(GOOD, plyBytes(12345, 100));
    const bystander = R.scan('notes.ply', plyBytes()), other = R.scan('scan-ffffffffffffffff.ply', plyBytes());   // never touched: not the named scan
    writeFileSync(join(R.scansDir, 'readme.txt'), 'keep me');
    const { object } = R.store.keep({ name: 'Capo', front: frontOf(), shape: { file: GOOD, scannedAt: 1_699_999_999_000 } });
    assert.ok(!existsSync(join(R.scansDir, GOOD)), 'the file left the scratch folder: moved, not copied');
    const sp = join(R.dir, object.id, 'shape.ply');
    assert.ok(existsSync(sp)); assert.equal(statSync(sp).mode & 0o777, 0o600, '0600');
    assert.equal(statSync(sp).size, plyBytes(12345, 100).length);
    assert.deepEqual(object.shape, { bytes: plyBytes(12345, 100).length, gaussians: 12345, sourceView: 'at-rest', scannedAt: 1_699_999_999_000 }, 'the vertex count comes from the header');
    assert.deepEqual(R.store.get(object.id)!.object.shape, object.shape, 'and it is the stored meta');
    assert.equal(R.store.shapePath(object.id), sp);
    assert.ok(readdirSync(R.dir).every(e => !e.startsWith('.tmp')), 'no half-written folder');
    assert.deepEqual(readdirSync(R.scansDir).sort(), ['notes.ply', 'readme.txt', 'scan-ffffffffffffffff.ply'], 'nothing else in the scans folder was touched');
    assert.equal(readFileSync(join(R.scansDir, bystander)).length, plyBytes().length); assert.ok(other);
    assert.ok(R.store.status().bytes >= statSync(sp).size, 'the store’s size counts the 3D copy');
    // a keep without a scan has none
    assert.equal(R.store.keep({ name: 'Plain', front: frontOf() }).object.shape, undefined);
    // a missing scannedAt falls back to the store's clock
    R.scan('scan-1111111111111111.ply');
    assert.ok(Number.isFinite(R.store.keep({ name: 'No time', front: frontOf(), shape: { file: 'scan-1111111111111111.ply' } }).object.shape.scannedAt));
  } finally { R.cleanup(); }
});

proves({ ...C, id: 'v6881.c5.a_bad_name_header_size_or_missing_file_is_refused_and_nothing_is_kept', sourceRef: 'objects.mjs scratchShape: bad-shape, too-large, shape-gone' }, () => {
  const R = storeRig();
  try {
    const count = () => R.store.list().length, left = () => readdirSync(R.scansDir).sort();
    const tryKeep = (shape: unknown, code: string) => { refused(() => R.store.keep({ name: 'X', front: frontOf(), shape: shape as never }), code); assert.equal(count(), 0, `${code}: nothing kept`); assert.deepEqual(readdirSync(R.dir), [], `${code}: no folder`); };
    // names that could reach another file
    R.scan('secret.ply'); writeFileSync(join(R.root, 'scan-0123456789abcdef.ply'), plyBytes());
    for (const file of ['secret.ply', '../scan-0123456789abcdef.ply', '/etc/passwd', 'scan-0123456789ABCDEF.ply', 'scan-0123456789abcdef.ply/', 'scan-0123456789abcde.ply', 'scan-0123456789abcdef.png', '', 42, null, undefined]) tryKeep({ file }, 'bad-shape');
    tryKeep({}, 'bad-shape'); tryKeep('scan-0123456789abcdef.ply', 'bad-shape');
    assert.deepEqual(left(), ['secret.ply'], 'the scratch folder is unchanged'); assert.ok(existsSync(join(R.root, 'scan-0123456789abcdef.ply')), 'a file outside the scans folder is never touched');
    // missing file
    tryKeep({ file: 'scan-aaaaaaaaaaaaaaaa.ply' }, 'shape-gone');
    // bad headers
    const heads: Array<[string, Buffer]> = [['not a ply', Buffer.from('hello world, not 3D\n')], ['ascii format', Buffer.from('ply\nformat ascii 1.0\nelement vertex 3\nend_header\n1 2 3\n')],
      ['big endian', Buffer.from('ply\nformat binary_big_endian 1.0\nelement vertex 3\nend_header\n')], ['no vertices', Buffer.from('ply\nformat binary_little_endian 1.0\nend_header\n')],
      ['zero vertices', Buffer.from('ply\nformat binary_little_endian 1.0\nelement vertex 0\nend_header\n')], ['no end_header', Buffer.from('ply\nformat binary_little_endian 1.0\nelement vertex 3\n')], ['empty', Buffer.alloc(0)]];
    heads.forEach(([label, bytes], i) => { const f = `scan-${String(i).repeat(16)}.ply`; R.scan(f, bytes); tryKeep({ file: f }, 'bad-shape'); assert.ok(existsSync(join(R.scansDir, f)), `${label}: left where it was`); });
    // oversize: a sparse file one byte over the cap, with a valid header
    const big = 'scan-bbbbbbbbbbbbbbbb.ply'; R.scan(big, plyBytes(3, 8)); truncateSync(join(R.scansDir, big), STORE_MAX_SHAPE + 1);
    tryKeep({ file: big }, 'too-large'); assert.ok(existsSync(join(R.scansDir, big)), 'an oversize scan is refused, not moved');
    // exactly at the cap is taken
    const edge = 'scan-cccccccccccccccc.ply'; R.scan(edge, plyBytes(3, 8)); truncateSync(join(R.scansDir, edge), STORE_MAX_SHAPE);
    const ok = R.store.keep({ name: 'Edge', front: frontOf(), shape: { file: edge } }); assert.equal(ok.object.shape.bytes, STORE_MAX_SHAPE);
    R.store.remove(ok.object.id);
    // a store made without a scans folder takes no scan at all
    const bare = createObjectStore({ dir: join(R.root, 'bare') });
    refused(() => bare.keep({ name: 'X', front: frontOf(), shape: { file: GOOD } }), 'bad-shape');
    // plyHeader itself
    assert.deepEqual(plyHeader(join(R.scansDir, 'secret.ply')), { vertices: 3, headerBytes: PLY_HEAD(3).length });
    assert.equal(plyHeader(join(R.scansDir, 'nope.ply')), null);
  } finally { R.cleanup(); }
});

proves({ ...C, id: 'v6881.c5.attach_shape_replaces_and_remove_and_clear_delete_the_copy_with_the_object', sourceRef: 'objects.mjs attachShape, remove, clear' }, () => {
  const R = storeRig();
  try {
    const { object } = R.store.keep({ name: 'Mug', front: frontOf() });
    assert.equal(R.store.shapePath(object.id), null, 'no 3D copy yet');
    R.scan(GOOD, plyBytes(5, 40));
    const a = R.store.attachShape(object.id, { file: GOOD, scannedAt: 77 });
    assert.equal(a.object.shape.gaussians, 5); assert.equal(a.object.shape.scannedAt, 77); assert.ok(a.object.updatedAt > object.updatedAt);
    assert.ok(!existsSync(join(R.scansDir, GOOD))); assert.ok(existsSync(join(R.dir, object.id, 'shape.ply')));
    assert.equal(R.store.list()[0]!.shape.gaussians, 5);
    // a second scan replaces it
    R.scan('scan-2222222222222222.ply', plyBytes(9, 40)); R.store.attachShape(object.id, { file: 'scan-2222222222222222.ply' });
    assert.equal(R.store.get(object.id)!.object.shape.gaussians, 9); assert.equal(plyHeader(join(R.dir, object.id, 'shape.ply'))!.vertices, 9);
    // refusals
    refused(() => R.store.attachShape('obj-0000000000000000', { file: GOOD }), 'not-found');
    refused(() => R.store.attachShape('../x', { file: GOOD }), 'bad-id');
    refused(() => R.store.attachShape(object.id, { file: 'scan-3333333333333333.ply' }), 'shape-gone');
    assert.equal(R.store.get(object.id)!.object.shape.gaussians, 9, 'a refused attach changes nothing');
    // remove deletes the folder including the shape
    const sp = join(R.dir, object.id, 'shape.ply'); assert.ok(existsSync(sp));
    R.store.remove(object.id);
    assert.ok(!existsSync(join(R.dir, object.id)) && !existsSync(sp), 'the folder and its 3D copy are gone');
    // clear removes every folder including shapes
    for (let i = 0; i < 2; i++) { const f = `scan-${String(i + 4).repeat(16)}.ply`; R.scan(f); R.store.keep({ name: `K${i}`, front: frontOf(), shape: { file: f } }); }
    assert.equal(R.store.list().length, 2); R.store.clear();
    assert.deepEqual(readdirSync(R.dir), [], 'nothing left, no 3D copy either');
  } finally { R.cleanup(); }
});

await provesAsync({ ...C, id: 'v6881.c5.get_shape_serves_the_bytes_of_a_kept_objects_copy_and_nothing_else', sourceRef: 'objects.mjs handle: GET /tai/objects/shape?id= → sendShape(res); handle(url, req, json, res)' }, async () => {
  const R = storeRig();
  try {
    R.scan(GOOD, plyBytes(3, 64));
    const { object } = R.store.keep({ name: 'Mug', front: frontOf(), shape: { file: GOOD } });
    const plain = R.store.keep({ name: 'Plain', front: frontOf() }).object;
    const get = async (query: string, o: { res?: boolean; headers?: Record<string, string> } = {}) => {
      const req = Object.assign(new EventEmitter(), { method: 'GET', headers: o.headers ?? { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' } });
      let json: { code: number; b: unknown } | null = null; const res = { head: null as null | { code: number; h: Record<string, unknown> }, body: null as null | Buffer, writeHead(code: number, h: Record<string, unknown>) { this.head = { code, h }; }, end(b: Buffer) { this.body = b; } };
      const handled = await R.store.handle(new URL(`http://127.0.0.1:8890/tai/objects/shape${query}`), req, (code: number, b: unknown) => { json = { code, b }; }, o.res === false ? undefined : res);
      return { handled, json, res };
    };
    const ok = await get(`?id=${object.id}`);
    assert.equal(ok.handled, true); assert.equal(ok.json, null, 'answered with raw bytes, not JSON');
    assert.equal(ok.res.head!.code, 200); assert.equal(ok.res.head!.h['Content-Type'], 'application/octet-stream'); assert.equal(ok.res.head!.h['Cache-Control'], 'no-store'); assert.equal(ok.res.head!.h['Content-Length'], plyBytes(3, 64).length);
    assert.deepEqual(ok.res.body, plyBytes(3, 64), 'the kept bytes');
    for (const q of [`?id=${plain.id}`, '?id=obj-0000000000000000', '?id=../../etc/passwd', '', '?id=']) { const r = await get(q); assert.equal((r.json as { code: number } | null)?.code, 404, q); assert.equal(r.res.head, null, `${q}: no bytes served`); }
    const noRes = await get(`?id=${object.id}`, { res: false }); assert.equal((noRes.json as { code: number }).code, 404, 'without a response to stream into, nothing is served');
    // a kept copy whose file was damaged is not served
    writeFileSync(join(R.dir, object.id, 'shape.ply'), 'garbage'); const bad = await get(`?id=${object.id}`); assert.equal((bad.json as { code: number }).code, 404);
    // the loopback client guard still applies
    const guarded = await get(`?id=${object.id}`, { headers: { host: 'evil.example:8890' } });
    assert.equal(guarded.res.head, null, 'a foreign host gets no bytes');
  } finally { R.cleanup(); }
});

/* ── the shape runner: compiled and scratch clean-up ── */
proves({ ...C, id: 'v6881.c5.shape_status_compiled_follows_the_cache_file_and_clear_scratch_removes_only_scans', sourceRef: 'shape.mjs status().compiled (sharp-<key>.mlmodelc), clearScratch(), scratchPath()' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-shape-'));
  try {
    const model = { ...SHARP_MODEL, revision: 'rev0123456789abcdef' };
    const mk = (installed: boolean) => createShapeRunner({ selfRoot: root, exchangeDir: join(root, 'exchange'), exePath: join(root, 'none'), model,
      modelState: () => (installed ? { installed: true } : { installed: false, reason: 'not-installed' }) } as never);
    const cache = sharpCacheFor(root), compiled = join(cache, `sharp-${sharpModelKey(model)}.mlmodelc`);
    assert.equal(mk(true).status().compiled, false, 'installed but the cache file is not there');
    mkdirSync(cache, { recursive: true }); writeFileSync(join(cache, 'sharp-someotherkey.mlmodelc'), 'x');
    assert.equal(mk(true).status().compiled, false, 'a cache of another revision does not count');
    writeFileSync(compiled, 'x');
    assert.equal(mk(true).status().compiled, true, 'the cache file for this model exists');
    assert.equal(mk(false).status().compiled, false, 'a model that is not installed is never compiled');
    // clearScratch removes only scan-<16 hex>.ply (and its .partial), nothing else
    const runner = mk(true), scans = scansDirFor(root);
    mkdirSync(scans, { recursive: true });
    // (macOS's file system ignores case: an upper-case name must not be a lower-case one's twin, or both are one file)
    const scanFiles = ['scan-0123456789abcdef.ply', 'scan-fedcba9876543210.ply', 'scan-0123456789abcdef.ply.partial'], keep = ['notes.txt', 'scan-xyz.ply', 'scan-ABCDEF0123456789.ply', 'scan-0123456789abcdef.png', 'other.ply'];
    for (const f of [...scanFiles, ...keep]) writeFileSync(join(scans, f), 'x');
    mkdirSync(join(scans, 'scan-aaaaaaaaaaaaaaaa.ply.d'));
    assert.deepEqual(runner.clearScratch(), { removed: 3 });
    assert.deepEqual(readdirSync(scans).sort(), [...keep, 'scan-aaaaaaaaaaaaaaaa.ply.d'].sort(), 'only the scans went');
    assert.deepEqual(mk(true).clearScratch(), { removed: 0 }); rmSync(scans, { recursive: true, force: true });
    assert.deepEqual(runner.clearScratch(), { removed: 0 }, 'no scans folder yet is not an error');
    // scratchPath: only a scan's name, only inside the scans folder
    assert.equal(runner.scratchPath('scan-0123456789abcdef.ply'), join(scans, 'scan-0123456789abcdef.ply'));
    for (const bad of ['../scan-0123456789abcdef.ply', 'scan-0123456789abcdef.ply/..', '/etc/passwd', 'other.ply', '', null, undefined, 7]) assert.equal(runner.scratchPath(bad as never), null, String(bad));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

finishEvidenceSuite('v6.8.8.1 Gate C: scan');
