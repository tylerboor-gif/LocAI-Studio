// v6.8.7.3 Desk Lab rework (D1–D3, D5, D9) — desk memory through the real launcher routes and the fixture LocAI Senses
// twin: a track with a marked work area carries `desk` on every frame and reports what appeared, each followed by a
// `deskObject`; the picture desk memory took is what a lift returns; the desk actions need a running Desk Lab and their
// own grant; a recorded clip is moved into the debug folder gzipped, put back and replayed with the same events; the
// debug folder keeps 20 snapshots and refuses what is not a PNG; a lamp changing colour is no event. $0, no camera.
import '../support/setup';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { decodeClip, replayClip } from '../../scripts/tai-native/desk-memory.mjs';
import { FIX_CORNERS } from '../../scripts/tai-native/desk-fixtures.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant } from '../../src/utils/tai/nativeClient';
import type { DeskStatus, DeskObjectInfo, DeskSideInfo, DeskSnapshot } from '../../src/utils/tai/senses/deskProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realFetch = globalThis.fetch;
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 8000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 15)); } };
type Frame = { seq: number; w: number; h: number; hands: unknown[]; moving?: boolean; replay?: boolean; desk?: DeskStatus };
type Lift = { found: boolean; reason?: string; cutout?: string; width?: number; height?: number; camera?: string; sha256?: string; box?: unknown };

/** A launcher with the Senses twin (scenes ten times faster) and its own debug folder. */
async function launcher(behave = 'desk-fast') {
  const debugDir = mkdtempSync(join(tmpdir(), 'locai-desk-debug-test-'));
  const services = createNativeServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : k === 'LOCAI_DESK_DEBUG_DIR' ? debugDir : ''), platform: 'linux', supervisorOptions: { fixtureArgs: ['--behave', behave] } });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch);
  const uses = () => services.consent.log().filter((r: { action: string; capability?: string }) => r.action === 'use' && r.capability === 'desk-lab').length;
  /** The debug route, as the page calls it. */
  const debug = async (body?: Record<string, unknown>, headers: Record<string, string> = { 'X-LocAI-Client': 'locai-app' }) => {
    const r = await realFetch(`${base}/tai/native/desk-debug`, body ? { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers });
    return { status: r.status, body: await r.json() as Record<string, any> };
  };
  const exchange = async (): Promise<string> => services.supervisor.exchangeDir();
  return { services, uses, debug, debugDir, exchange, async close() { setNativeTransportForTests(null); await services.shutdown(); await new Promise<void>(r => server.close(() => r())); rmSync(debugDir, { recursive: true, force: true }); } };
}
const grant = async () => (await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' })).consentRef;
const desk = async <T = Record<string, any>>(args: Record<string, unknown>) => (await nativeInvoke<T>('senses', 'handPose', 'desk', args, { consentRef: await grant() })).result;
const lift = async (object: number) => (await nativeInvoke<Lift>('senses', 'objectLift', 'lift', { object }, { consentRef: await grant() })).result;
/** A Desk Lab run on the fixture webcam (with the fixture work area unless told otherwise): its frames, objects and order. */
function track(args: Record<string, unknown> = { desk: { corners: FIX_CORNERS } }) {
  const ac = new AbortController(), frames: Frame[] = [], objects: DeskObjectInfo[] = [], sides: DeskSideInfo[] = [], order: string[] = [];
  const done = (async () => {
    const consentRef = await grant();
    return nativeInvoke('senses', 'handPose', 'track', { deviceId: 'fixture-camera-1', fps: 30, ...args }, { consentRef, deadlineMs: 120_000, signal: ac.signal, trace: false,
      onChunk: (c: any) => {
        if (c.deskObject) { objects.push(c.deskObject); order.push(`object:${c.deskObject.id}`); return; }
        if (c.deskSide) { sides.push(c.deskSide); order.push(`side:${c.deskSide.side}`); return; }
        frames.push(c); for (const e of c.desk?.events ?? []) order.push(`event:${e.id}`);
      } }).catch((e: unknown) => e);
  })();
  const events = () => frames.flatMap(f => f.desk?.events ?? []);
  return { frames, objects, sides, order, events, async stop() { ac.abort(); await done; }, ready: () => until(() => frames.length > 0, 'the Desk Lab run streams') };
}

await provesAsync({ ...C, id: 'v6873.desk.track_reports_events_then_objects_and_lifts_their_pictures', sourceRef: 'handPose.track {desk.corners} → twin plays SCENES.threeObjects through desk-memory.mjs DeskMemory → desk on every frame, deskObject after each event → objectLift.lift {object} → launcher joins the pieces' }, async () => {
  const L = await launcher();
  try {
    const run = track();
    await until(() => run.objects.length >= 3, 'three objects outlined');
    assert.ok(run.frames.every(f => f.desk && typeof f.desk.noise === 'number' && Array.isArray(f.desk.events)), 'desk memory reports on every frame');
    assert.ok(run.frames.every(f => typeof f.moving === 'boolean' && f.w === 1920 && f.h === 1080));
    assert.ok(run.frames.some(f => f.hands.length > 0) && run.frames.some(f => f.hands.length === 0), 'the joints are the scene\'s hands, which come and go');
    const events = run.events();
    assert.deepEqual(events.map(e => e.kind), ['appeared', 'appeared', 'appeared']);
    assert.deepEqual(run.objects.map(o => o.id), events.map(e => e.id));
    for (const e of events) {
      assert.ok(run.order.indexOf(`event:${e.id}`) < run.order.indexOf(`object:${e.id}`), 'each deskObject follows its event');
      assert.ok(e.box.x > 0 && e.box.y > 0 && e.box.x + e.box.w < 1 && e.box.y + e.box.h < 1 && e.outline.length >= 3, `0–1 of the frame: ${JSON.stringify(e.box)}`);
      const o = run.objects.find(x => x.id === e.id)!;
      assert.deepEqual([o.found, o.fromInstance, o.picture], [true, true, true]); assert.deepEqual(o.box, e.box); assert.deepEqual(o.outline, e.outline);
    }
    // The pen (set down first) lies across the middle of the fixture frame (grid x 150–210 of 384, y 120–129 of 216).
    assert.ok(Math.abs(events[0]!.box.x - 150 / 384) < 0.03 && Math.abs(events[0]!.box.y - 120 / 216) < 0.03, JSON.stringify(events[0]!.box));
    // The lift hands back the picture desk memory took, whole, and named by its hash.
    const a = await lift(events[1]!.id);
    assert.equal(a.found, true); assert.equal(a.camera, 'desk-memory'); assert.equal(a.width, 48);
    const png = Buffer.from(a.cutout!, 'base64');
    assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); assert.match(a.sha256!, /^[0-9a-f]{64}$/);
    assert.deepEqual(a.box, events[1]!.box);
    const none = await lift(99999);
    assert.deepEqual([none.found, none.reason, 'cutout' in none], [false, 'no-picture', false]);
    await run.stop();
    await assert.rejects(() => lift(events[0]!.id), (e: { code?: string }) => e.code === 'desk-lab-off', 'no lift after the run');
    // A run without a work area is the joints stream it always was; the last run's pictures are gone.
    const plain = track({});
    await plain.ready();
    assert.ok(plain.frames.every(f => !('desk' in f) && f.moving === false && f.hands.length === 1));
    assert.equal((await lift(events[0]!.id)).reason, 'no-picture', 'pictures are forgotten when the run ends');
    await plain.stop();
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.actions_need_a_run_and_a_grant_and_answer_in_shape', sourceRef: 'handPose.desk → services.mjs (desk-lab-off without a run) → consent ledger (per-use desk-lab) → twin deskOp: corners, relearn, point, snapshot' }, async () => {
  const L = await launcher();
  try {
    const before = L.uses();
    await assert.rejects(() => desk({ do: 'relearn' }), (e: { code?: string }) => e.code === 'desk-lab-off', 'no run, no desk action');
    assert.equal(L.uses(), before, 'and its grant is not used up');
    const run = track();
    await run.ready();
    await assert.rejects(() => nativeInvoke('senses', 'handPose', 'desk', { do: 'relearn' }, {}), (e: { code?: string }) => e.code === 'consent', 'no grant, no desk action');
    const n = L.uses();
    assert.deepEqual(await desk({ do: 'relearn' }), { relearning: true });
    assert.equal(L.uses(), n + 1, 'each action used a grant of its own');
    // Pointing: an object with a new number, around the spot, whose picture can be lifted.
    const p = await desk<DeskObjectInfo>({ do: 'point', x: 0.5, y: 0.4 });
    assert.equal(p.found, true); assert.ok(p.id >= 100001); assert.equal(p.picture, true);
    assert.ok(p.box!.x <= 0.5 && p.box!.x + p.box!.w >= 0.5 && p.box!.y <= 0.4 && p.box!.y + p.box!.h >= 0.4 && p.outline!.length === 4);
    assert.equal((await lift(p.id)).found, true);
    assert.ok((await desk<DeskObjectInfo>({ do: 'point', x: 0.1, y: 0.1 })).id > p.id);
    await assert.rejects(() => desk({ do: 'point', x: 2, y: 0.4 }), (e: { code?: string }) => e.code === 'invalid');
    await assert.rejects(() => desk({ do: 'paint' }), (e: { code?: string }) => e.code === 'unsupported');
    // What desk memory sees now: the grids at analysis size.
    await until(() => run.frames.length > 3, 'a few frames');
    const s = await desk<DeskSnapshot>({ do: 'snapshot' });
    assert.equal(s.desk, true); assert.deepEqual([s.w, s.h, s.cols, s.rows], [384, 216, 48, 27]);
    assert.equal(Buffer.from(s.brightness!, 'base64').length, 384 * 216);
    const cells = Buffer.from(s.cells!, 'base64');
    assert.equal(cells.length, 48 * 27); assert.ok([...cells].every(c => c <= 4) && cells.includes(0) && cells.filter(c => c > 0).length === s.maskCells, 'a state for every cell, outside the area 0');
    assert.deepEqual(s.corners, FIX_CORNERS);
    // The work area cleared: desk memory off, frames without `desk`; marked again: back on.
    assert.deepEqual(await desk({ do: 'corners', corners: null }), { corners: false });
    const off = run.frames.length; await until(() => run.frames.length > off + 2, 'frames after clearing');
    assert.ok(run.frames.slice(off + 1).every(f => !f.desk)); assert.equal((await desk<DeskSnapshot>({ do: 'snapshot' })).desk, false);
    await assert.rejects(() => desk({ do: 'corners', corners: [[0, 0], [1, 0]] }), (e: { code?: string }) => e.code === 'invalid');
    assert.deepEqual(await desk({ do: 'corners', corners: FIX_CORNERS }), { corners: true });
    const on = run.frames.length; await until(() => run.frames.length > on + 2, 'frames after marking');
    assert.ok(run.frames.slice(on + 1).every(f => f.desk));
    await run.stop();
  } finally { await L.close(); }
  const N = await launcher('desk-fast,desk-point-nothing');
  try {
    const run = track(); await run.ready();
    const miss = await desk<DeskObjectInfo>({ do: 'point', x: 0.5, y: 0.5 });
    assert.deepEqual([miss.found, miss.reason, miss.picture], [false, 'nothing-there', false]);
    await run.stop();
  } finally { await N.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.clip_moves_to_debug_folder_gzipped_and_replays_the_same_events', sourceRef: 'handPose.desk {do: clip} → exchange desk-clip.ldc → POST /tai/native/desk-debug {kind: clip} (gzip, exchange copy deleted) → {kind: replay} → handPose.replay (a Desk Lab run; its exchange copy deleted after)' }, async () => {
  const L = await launcher();
  try {
    const run = track(); await run.ready();
    const rec = await desk<{ recorded: boolean; file: string; frames: number; bytes: number }>({ do: 'clip', seconds: 11 });
    assert.equal(rec.recorded, true); assert.equal(rec.file, 'desk-clip.ldc'); assert.ok(rec.frames > 20);
    const exchanged = join(await L.exchange(), 'desk-clip.ldc');
    assert.ok(existsSync(exchanged));
    assert.equal(run.events().length, 3, 'the scene had its three events while the clip was recorded');
    const moved = await L.debug({ kind: 'clip' });
    assert.equal(moved.status, 200); assert.match(moved.body.name, /^clip-[0-9TZ-]+\.ldc\.gz$/); assert.equal(moved.body.bytes, rec.bytes); assert.equal(moved.body.clips, 1);
    assert.equal(existsSync(exchanged), false, 'the exchange copy is gone');
    const saved = gunzipSync(readFileSync(join(L.debugDir, moved.body.name)));
    assert.equal(saved.length, rec.bytes); assert.equal(saved.toString('latin1', 0, 4), 'LDC1');
    const clip = decodeClip(saved);
    assert.equal(clip.frames.length, rec.frames); assert.equal(replayClip(clip).events.length, 3);
    assert.equal((await L.debug({ kind: 'clip' })).body.code, 'no-clip');
    await run.stop();
    assert.deepEqual((await L.debug()).body, { snapshots: 0, clips: 1, newestClip: moved.body.name, dir: L.debugDir });
    // Put back and replayed through a fresh desk memory: the same events, then the run ends and its copy goes.
    const ready = await L.debug({ kind: 'replay' });
    assert.deepEqual([ready.status, ready.body.ready, ready.body.name], [200, true, moved.body.name]);
    assert.ok(existsSync(exchanged));
    const frames: Frame[] = [];
    const out = await nativeInvoke<{ stopped: string; frames: number }>('senses', 'handPose', 'replay', { file: 'desk-clip.ldc' }, { consentRef: await grant(), onChunk: (c: any) => { frames.push(c); } });
    assert.deepEqual(out.result, { stopped: 'replay-ended', frames: rec.frames });
    assert.ok(frames.length === rec.frames && frames.every(f => f.replay === true && f.desk));
    assert.deepEqual(frames.flatMap(f => f.desk!.events.map(e => e.kind)), ['appeared', 'appeared', 'appeared']);
    await until(() => !existsSync(exchanged), 'the replay copy deleted when the replay ended', 2000);
    await assert.rejects(async () => nativeInvoke('senses', 'handPose', 'replay', { file: 'desk-clip.ldc' }, { consentRef: await grant() }), (e: { code?: string }) => e.code === 'invalid', 'nothing left to replay');
    await assert.rejects(async () => nativeInvoke('senses', 'handPose', 'replay', { file: '../desk-clip.ldc' }, { consentRef: await grant() }), (e: { code?: string }) => e.code === 'invalid');
    await assert.rejects(() => nativeInvoke('senses', 'handPose', 'replay', {}, {}), (e: { code?: string }) => e.code === 'consent');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.debug_snapshots_capped_png_checked_and_cleared', sourceRef: 'POST /tai/native/desk-debug {kind: snapshot|clear} → files in the debug folder (LOCAI_DESK_DEBUG_DIR), 20 snapshots at most, PNG signature checked' }, async () => {
  const L = await launcher();
  try {
    assert.equal((await L.debug({ kind: 'snapshot', data: { a: 1 } }, {})).status, 403, 'only LocAI\'s own page');
    const png = fixtureCutoutPng(48, 32, 1).toString('base64');
    const names: string[] = [];
    for (let i = 0; i < 22; i++) { const r = await L.debug({ kind: 'snapshot', data: { i, state: 'watching' }, png }); assert.equal(r.status, 200); names.push(r.body.name); assert.equal(r.body.snapshots, Math.min(20, i + 1)); }
    const files = readdirSync(L.debugDir);
    assert.equal(files.filter(f => f.endsWith('.json')).length, 20); assert.equal(files.filter(f => f.endsWith('.png')).length, 20);
    assert.ok(!files.includes(names[0]!) && !files.includes(names[1]!.replace('.json', '.png')) && files.includes(names[21]!), 'the oldest go first, picture and all');
    assert.deepEqual(JSON.parse(readFileSync(join(L.debugDir, names[21]!), 'utf8')), { i: 21, state: 'watching' });
    // Not a PNG, or no data: refused, nothing written.
    assert.deepEqual([(await L.debug({ kind: 'snapshot', data: { x: 1 }, png: Buffer.from('GIF89a not a png').toString('base64') })).status], [422]);
    assert.equal((await L.debug({ kind: 'snapshot', png })).status, 422);
    assert.equal((await L.debug({ kind: 'snapshot', data: [1, 2] })).status, 422);
    assert.equal(readdirSync(L.debugDir).length, 40);
    // A large picture (about 2.9 MB) fits the body limit.
    const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2_900_000, 7)]);
    assert.equal((await L.debug({ kind: 'snapshot', data: { big: true }, png: big.toString('base64') })).status, 200);
    assert.equal((await L.debug({ kind: 'replay' })).body.code, 'no-clip');
    assert.equal((await L.debug({ kind: 'nonsense' })).status, 422);
    assert.deepEqual((await L.debug({ kind: 'clear' })).body, { cleared: 40 });
    assert.deepEqual(readdirSync(L.debugDir), []);
    assert.deepEqual((await L.debug()).body, { snapshots: 0, clips: 0, newestClip: null, dir: L.debugDir });
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.lamp_colour_change_is_no_event', sourceRef: 'twin --behave desk-colour-shift → SCENES.colourShift through desk memory: relearned, no events, no deskObject' }, async () => {
  const L = await launcher('desk-fast,desk-colour-shift');
  try {
    const run = track(); await run.ready();
    await until(() => run.frames.some(f => f.desk?.relearned), 'desk memory relearned after the lamp changed');
    await new Promise(r => setTimeout(r, 500));   // five more seconds of scene
    await run.stop();
    assert.ok(run.frames.length > 20 && run.frames.every(f => f.desk));
    assert.deepEqual([run.events().length, run.objects.length], [0, 0]);
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk.capture_from_the_hand_has_its_own_id_and_its_views_lift_until_stop', sourceRef: 'twin --behave desk-sides → desk {do: capture, on, from: hand} → {capturing, object ≥ 300001} → deskSide (found, picture held) + deskSide (found:false, held:false, reason) under that id, no desk event needed → objectLift.lift {object: side} → gone after the run' }, async () => {
  const L = await launcher('desk-fast,desk-sides');
  try {
    const run = track();
    await run.ready();
    assert.deepEqual(await desk({ do: 'capture', on: true }), { capturing: false, object: 0, hands: (await desk({ do: 'capture', on: false })).hands }, 'the old form (no `from: hand`) starts nothing');
    const began = await desk<{ capturing: boolean; object: number; hands: number }>({ do: 'capture', on: true, from: 'hand' });
    assert.ok(began.capturing && began.object > 300000, 'a capture from the hand has an id from its own range');
    await until(() => run.sides.length >= 2, 'two tries at views of what the hand holds');
    const [a, b] = run.sides;
    assert.deepEqual([a!.object, b!.object], [began.object, began.object], 'both tries belong to the capture, not to a desk object');
    assert.ok(!run.events().some(e => e.id === began.object), 'no desk event has that id');
    assert.ok(run.frames.some(f => (f as { held?: { object: number } }).held?.object === began.object), 'frames say a capture is on');
    assert.deepEqual([a!.found, a!.held, a!.n, a!.width, a!.height], [true, true, 1, 40, 40]); assert.ok(a!.side > 200000 && a!.bytes! > 0);
    assert.deepEqual([b!.found, b!.held, b!.n, b!.bytes], [false, false, 1, 0], 'a try that found nothing adds nothing');
    assert.deepEqual([b!.reason, b!.ratio], ['only-hand', -1], 'and says why; there is no size at rest to compare with');
    assert.deepEqual(['reason' in a!, 'ratio' in a!], [false, false], 'a found view carries no reason');
    assert.ok(b!.side > a!.side);
    const again = await desk<{ object: number }>({ do: 'capture', on: true, from: 'hand' });
    assert.equal(again.object, began.object + 1, 'the next capture is another object');
    assert.deepEqual([(await desk<{ capturing: boolean; object: number }>({ do: 'capture', on: false })).capturing], [false]);
    const got = await lift(a!.side);
    assert.equal(got.found, true); assert.deepEqual([got.width, got.height, got.camera], [40, 40, 'desk-memory']);
    assert.deepEqual([...Buffer.from(got.cutout!, 'base64').subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    assert.equal((await lift(b!.side)).reason, 'no-picture', 'nothing is held for the failed try');
    await run.stop();
    const plain = track({}); await plain.ready();
    assert.equal((await lift(a!.side)).reason, 'no-picture', 'the closer views are forgotten when the run ends');
    await plain.stop();
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — desk memory through the launcher and the Senses twin: events then objects, lifts from desk memory, desk actions gated, clips saved and replayed, debug folder bounded');
