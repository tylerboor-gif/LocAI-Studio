// v6.8.7.3 Desk Lab rework (D11) — TAI's desk look through the real launcher routes and the fixture LocAI Senses twin:
// during a Desk Lab run `handPose desk {do: 'look', tags}` makes one picture of the work area with the numbers drawn and
// names it by an id; `objectLift lift {object: id}` hands back its PNG, named by its hash; `/tai/native/lift-look` puts
// exactly those bytes in the local vision model's single-use slot (and nothing else); DeskLooks does all three itself
// and arms the look. Without a run the look is refused; after Stop the picture is gone; when LocAI Senses cannot make
// the picture nothing is held. $0, no camera, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant } from '../../src/utils/tai/nativeClient';
import { deskLookPicture, startDeskRun } from '../../src/utils/tai/senses/deskLab';
import { liftKnownObject, liftLook } from '../../src/utils/tai/senses/objectLift';
import { DeskLooks } from '../../src/utils/tai/senses/deskLook';
import { confirmLook, lookState, resetLookForTests } from '../../src/utils/tai/senses/look';
import { pngSize } from '../../src/utils/tai/senses/replicaStage';
import type { DeskObject } from '../../src/utils/tai/senses/deskObjects';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realFetch = globalThis.fetch;
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 6000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 15)); } };

/** A launcher with the Senses twin and a stand-in for the local model's image slot that records what it is handed. */
async function launcher(behave = 'desk-fast') {
  const held: Array<{ bytes: Buffer; format: string; source: string }> = [];
  const lookSink = { ready: async () => ({ ready: true, fixture: true }), holdImage: (o: { bytes: Buffer; format: string; source: string }) => { held.push(o); return { imageRef: `img-${String(held.length).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: createHash('sha256').update(o.bytes).digest('hex') }; } };
  const services = createNativeServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink, supervisorOptions: { fixtureArgs: ['--behave', behave] } });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch);
  return { services, held, async close() { setNativeTransportForTests(null); await services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
async function run() { let frames = 0; const r = startDeskRun({ deviceId: 'fixture-camera-1', onFrame: () => { frames++; } }); await until(() => frames > 0, 'the Desk Lab run streams'); return r; }
const grant = async () => (await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' })).consentRef;
const TAGS: Array<[number, number, number]> = [[1, 0.3, 0.4], [2, 0.6, 0.5], [3, 0.45, 0.7]];
function obj(number: number): DeskObject {
  const box = { x: 0.15 * number, y: 0.5, w: 0.08, h: 0.06 };
  return { number, pictureId: null, picture: false, outline: [[box.x, box.y], [box.x + box.w, box.y], [box.x + box.w, box.y + box.h], [box.x, box.y + box.h]], box, state: 'resting',
    signals: { region: true, instance: true, movement: true }, agreement: 1, instanceScore: 0.9, share: 0.01, dashed: false, name: null, bornAt: 1, awayAt: null };
}
/** DeskLooks with its production defaults for LocAI Senses and the launcher; only the page's hash confirmation (the
 *  local model service's route) and TAI Activity are stand-ins. */
function looks() {
  const records: Array<Record<string, unknown>> = [];
  const L = new DeskLooks({ ready: async () => undefined, objects: () => [obj(1), obj(2)], suggest: () => undefined, highlight: () => true, conversation: () => ({ live: true, cantSee: null }), say: async () => undefined,
    oneShot: async () => '', bubble: () => undefined, flash: () => undefined, record: (event, m) => { if (event === 'desk-look') records.push(m as unknown as Record<string, unknown>); }, allowed: () => true,
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })), activity: async e => e as never });
  return { L, records };
}

await provesAsync({ ...C, id: 'v6873.desk_look_senses.refused_without_a_run', sourceRef: 'deskLab.deskLookPicture → handPose.desk {do: look} → services.mjs desk-lab-off (no run); DeskLooks.take refused, nothing held' }, async () => {
  resetLookForTests();
  const L = await launcher();
  try {
    assert.equal(await deskLookPicture(TAGS), null, 'no Desk Lab run: no picture');
    await assert.rejects(async () => nativeInvoke('senses', 'handPose', 'desk', { do: 'look', tags: TAGS }, { consentRef: await grant() }), (e: { code?: string }) => e.code === 'desk-lab-off', 'LocAI Senses is not even asked');
    const D = looks();
    assert.equal(await D.L.take('desk', 'Where do I start?', 'router'), false);
    assert.equal(L.held.length, 0, 'nothing reached the model’s slot'); assert.equal(D.records[0]!.refused, true); assert.notEqual(lookState().phase, 'armed');
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_look_senses.numbered_desk_picture_is_held_for_the_local_model_only', sourceRef: 'handPose.desk {do: look, tags} (twin) → picture id → objectLift.lift {object: id} → PNG by sha256 → /tai/native/lift-look → lookSink.holdImage (exact bytes); DeskLooks.take(desk) end to end' }, async () => {
  resetLookForTests();
  const L = await launcher();
  try {
    const desk = await run();
    const id = await deskLookPicture(TAGS);
    assert.equal(typeof id, 'number', 'during a run the look makes one picture and names it'); assert.ok(id! >= 800001);
    const raw = (await nativeInvoke<Record<string, unknown>>('senses', 'handPose', 'desk', { do: 'look', tags: TAGS }, { consentRef: await grant() })).result;
    assert.equal(raw.found, true); assert.equal(raw.objects, 3, 'every number given is drawn'); assert.notEqual(raw.picture, id, 'each look is its own picture');
    const lifted = await liftKnownObject(id!);
    assert.ok(lifted.found, 'the picture is lifted like an object’s'); if (!lifted.found) return;
    assert.deepEqual([...lifted.png.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'a PNG');
    assert.equal(lifted.sha256, createHash('sha256').update(lifted.png).digest('hex'), 'named by the hash of its own bytes');
    assert.deepEqual(pngSize(lifted.png), { width: lifted.width, height: lifted.height }); assert.equal(lifted.width, 64);
    assert.equal(L.held.length, 0, 'making and lifting the picture shows the model nothing');
    const capture = await liftLook(lifted);
    assert.equal(L.held.length, 1); assert.ok(L.held[0]!.bytes.equals(Buffer.from(lifted.png)), 'the slot holds exactly the picture LocAI Senses made');
    assert.deepEqual([L.held[0]!.format, L.held[0]!.source], ['png', 'camera']); assert.equal(capture.sha256, lifted.sha256);
    // DeskLooks does the whole path itself, with its production defaults, and arms the look for that turn.
    const D = looks();
    assert.equal(await D.L.take('desk', 'Where do I start?', 'router'), true);
    assert.equal(L.held.length, 2); assert.equal(lookState().phase, 'armed'); assert.equal(lookState().armed!.subject, 'desk'); assert.equal(lookState().armed!.question, 'Where do I start?');
    assert.equal(lookState().armed!.capture.sha256, createHash('sha256').update(L.held[1]!.bytes).digest('hex'), 'the armed look is the held picture');
    await D.L.settled();   // v6.8.7.4 D1.1: the row is written once the Activity write (behind the look) has answered
    assert.deepEqual([D.records[0]!.attached, D.records[0]!.objects], [true, 2]);
    // Stop: the pictures go with the run.
    desk.stop(); await desk.done;
    await assert.rejects(() => liftLook(lifted), (e: { code?: string }) => e.code === 'lift-gone', 'a desk picture from an ended run cannot be shown to TAI');
    assert.equal(await deskLookPicture(TAGS), null, 'and no new one is made');
    assert.equal(L.held.length, 2);
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_look_senses.failed_picture_holds_nothing', sourceRef: 'twin --behave desk-look-fails → handPose.desk {do: look} found:false → deskLookPicture null → DeskLooks.take refused, lookSink untouched' }, async () => {
  resetLookForTests();
  const L = await launcher('desk-fast,desk-look-fails');
  try {
    const desk = await run();
    assert.equal(await deskLookPicture(TAGS), null);
    const D = looks();
    assert.equal(await D.L.take('desk', 'Where do I start?', 'router'), false);
    assert.equal(L.held.length, 0, 'nothing held for the model'); assert.equal(D.records[0]!.refused, true); assert.notEqual(lookState().phase, 'armed');
    desk.stop(); await desk.done;
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — the desk look through the launcher and the Senses twin: one numbered picture during a run, held for the local model only, gone after Stop');
