// v6.8.7.3 D7 — the replicator's lift through the real launcher routes and the fixture LocAI Senses twin, driven by the
// page client (senses/objectLift.ts): a cut-out with transparency comes back; nothing in hand and a missing camera are
// said, not thrown; every lift, standby and look takes its own one-use grant; a lift is refused unless a Desk Lab run is
// on; when the run ends the close-up camera is released and the cut-outs are forgotten; and a look hands the local
// model's slot exactly the bytes LocAI Senses made (the page cannot supply its own). $0, no camera, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant } from '../../src/utils/tai/nativeClient';
import { spotObject, liftLook, liftObject, liftRelease, liftStandby, liftNumbers } from '../../src/utils/tai/senses/objectLift';
import { startDeskRun } from '../../src/utils/tai/senses/deskLab';
import { pngSize } from '../../src/utils/tai/senses/replicaStage';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realFetch = globalThis.fetch;
const until = async (f: () => boolean | Promise<boolean>, label: string, ms = 6000) => { const end = Date.now() + ms; while (!(await f())) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 15)); } };

/** A launcher with the Senses twin and a stand-in for the local model's image slot that records what it is handed. */
async function launcher(behave = 'iphone-continuity') {
  const held: Array<{ bytes: Buffer; format: string; source: string }> = [];
  const lookSink = { ready: async () => ({ ready: true, fixture: true }), holdImage: (o: { bytes: Buffer; format: string; source: string }) => { held.push(o); return { imageRef: `img-${String(held.length).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: createHash('sha256').update(o.bytes).digest('hex') }; } };
  const services = createNativeServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink, supervisorOptions: { fixtureArgs: ['--behave', behave] } });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, base), init)) as typeof fetch);
  const uses = () => services.consent.log().filter((r: { action: string; capability?: string }) => r.action === 'use' && r.capability === 'desk-lab').length;
  return { services, held, uses, async close() { setNativeTransportForTests(null); await services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
/** A Desk Lab run on the fixture webcam, with its first joints in. */
async function run() { let frames = 0; const r = startDeskRun({ deviceId: 'fixture-camera-1', onFrame: () => { frames++; } }); await until(() => frames > 0, 'the Desk Lab run streams'); return r; }

await provesAsync({ ...C, id: 'v6873.lift.only_during_a_desk_lab_run_and_one_grant_each', sourceRef: 'objectLift.liftObject → /tai/native/invoke (services.mjs: desk run required) → consent ledger (per-use desk-lab) → objectLift twin' }, async () => {
  const L = await launcher();
  try {
    // No Desk Lab run: refused before LocAI Senses is asked, and the grant it brought is not used up.
    const off = await liftObject('fixture-camera-1');
    assert.equal(off.found, false); assert.equal('reason' in off && off.reason, 'desk-lab-off'); assert.equal(L.uses(), 0);
    assert.equal((await liftStandby('fixture-continuity')).ok, false);
    const desk = await run(); const before = L.uses();   // the run's own grant
    const a = await liftObject('fixture-camera-1');
    assert.ok(a.found, 'an object in hand is lifted');
    if (!a.found) return;
    assert.deepEqual([...a.png.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'a PNG');
    assert.equal(a.png[25], 6, 'with transparency (RGBA)');
    assert.deepEqual(pngSize(a.png), { width: a.width, height: a.height });
    assert.equal(a.sha256, createHash('sha256').update(a.png).digest('hex'), 'named by the hash of its own bytes');
    assert.ok(a.box.w > 0 && a.box.h > 0 && a.box.x >= 0 && a.box.x + a.box.w <= 1, 'where the object was in the still');
    assert.equal(a.warm, false); assert.equal(a.camera, 'built-in');
    const b = await liftObject('fixture-camera-1');
    assert.ok(b.found && b.sha256 !== a.sha256, 'a second lift is its own cut-out');
    assert.equal(L.uses(), before + 2, 'each lift used one grant of its own');
    // A grant is one use: replaying it is refused.
    const g = await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' });
    await nativeInvoke('senses', 'objectLift', 'lift', { deviceId: 'fixture-camera-1' }, { consentRef: g.consentRef });
    await assert.rejects(() => nativeInvoke('senses', 'objectLift', 'lift', { deviceId: 'fixture-camera-1' }, { consentRef: g.consentRef }), (e: { code?: string }) => e.code === 'consent');
    await assert.rejects(() => nativeInvoke('senses', 'objectLift', 'lift', { deviceId: 'fixture-camera-1' }, {}), (e: { code?: string }) => e.code === 'consent', 'no grant, no lift');
    // A camera that isn't there is said, never replaced.
    const gone = await liftObject('not-a-camera');
    assert.equal(gone.found, false); assert.equal('reason' in gone && gone.reason, 'camera-gone'); assert.equal(liftNumbers(gone), null);
    desk.stop(); await desk.done;
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.lift.aimed_at_the_hand_and_a_border_without_a_picture', sourceRef: 'objectLift.liftObject({ aim }) and spotObject → /tai/native/invoke (focus, mode, boxOnly pass through; a box-only answer is not a broken cut-out and is not remembered) → objectLift twin' }, async () => {
  const L = await launcher();
  try {
    const desk = await run();
    const focus = { x: 0.6, y: 0.2, w: 0.2, h: 0.4 };
    // The border: where the object is, and no picture at all.
    const spot = await spotObject('fixture-camera-1', { mode: 'held', focus });
    assert.equal(spot.found, true);
    if (!spot.found) throw new Error('expected a box');
    assert.ok(spot.box.x >= 0.6 && spot.box.x + spot.box.w <= 0.8 && spot.box.y >= 0.2 && spot.box.y + spot.box.h <= 0.6, `the box lies in the part the page pointed at: ${JSON.stringify(spot.box)}`);
    assert.equal(JSON.stringify(spot).includes('base64'), false);
    // The lift itself, aimed: the object's box is inside that part of the picture too.
    const lifted = await liftObject('fixture-camera-1', { aim: { mode: 'held', focus } });
    if (!lifted.found) throw new Error('expected a lift');
    assert.ok(lifted.box.x >= 0.6 && lifted.box.x + lifted.box.w <= 0.8);
    // Framed with both hands, but no part of the picture named: nothing to look in.
    const { result } = await nativeInvoke<{ found: boolean; reason: string }>('senses', 'objectLift', 'lift', { deviceId: 'fixture-camera-1', mode: 'framed' }, { consentRef: (await nativeConsentGrant('desk-lab', { purpose: 'desk-lab' })).consentRef });
    assert.deepEqual([result.found, result.reason], [false, 'no-clear-object']);
    desk.stop(); await desk.done;
  } finally { await L.close(); }
  // The part of the picture is all one thing (the desk): no object, said as a miss.
  const W = await launcher('lift-whole-desk');
  try {
    const desk = await run();
    const r = await liftObject('fixture-camera-1', { aim: { mode: 'framed', focus: { x: 0.2, y: 0.2, w: 0.6, h: 0.6 } } });
    assert.equal(r.found, false); assert.equal('reason' in r && r.reason, 'no-clear-object');
    assert.deepEqual(await spotObject('fixture-camera-1', { mode: 'held', focus: { x: 0.2, y: 0.2, w: 0.2, h: 0.2 } }).then(s => s.found), false);
    desk.stop(); await desk.done;
  } finally { await W.close(); }
});

await provesAsync({ ...C, id: 'v6873.lift.nothing_in_hand_is_an_answer', sourceRef: 'objectLift twin --behave lift-nothing / lift-iphone-nothing → liftObject found:false with numbers only' }, async () => {
  const L = await launcher('lift-nothing');
  try {
    const desk = await run();
    const r = await liftObject('fixture-camera-1');
    assert.equal(r.found, false);
    if (r.found || !('stillMs' in r)) throw new Error('expected a miss with numbers');
    assert.equal(r.reason, 'no-object-near-hand'); assert.equal(r.hands, 1); assert.ok(r.stillWidth > 0);
    assert.equal(JSON.stringify(r).includes('base64'), false, 'no picture comes back with a miss');
    desk.stop(); await desk.done;
  } finally { await L.close(); }
  const P = await launcher('iphone-continuity,lift-iphone-nothing');
  try {
    const desk = await run();
    assert.equal((await liftObject('fixture-continuity')).found, false, 'the iPhone sees nothing in hand');
    assert.equal((await liftObject('fixture-camera-1')).found, true, 'the desk webcam does');
    desk.stop(); await desk.done;
  } finally { await P.close(); }
});

await provesAsync({ ...C, id: 'v6873.lift.standby_is_warm_and_released_with_the_run', sourceRef: 'objectLift.liftStandby/liftRelease → twin standby state; services.mjs releases the close-up camera and forgets the cut-outs when the last Desk Lab run ends' }, async () => {
  const L = await launcher();
  const standbyOf = async () => { await L.services.supervisor.refreshCapabilities('senses'); return (L.services.supervisor.status().apps.senses.manifest.find((m: { id: string }) => m.id === 'objectLift') as { standby: string }).standby; };
  try {
    const desk = await run();
    assert.deepEqual((await liftStandby('fixture-continuity')).ok, true);
    assert.equal(await standbyOf(), 'fixture-continuity');
    const warm = await liftObject('fixture-continuity');
    assert.ok(warm.found && warm.warm && warm.camera === 'continuity' && warm.stillWidth === 4032, 'the still comes from the warm iPhone at its own resolution');
    const cold = await liftObject('fixture-camera-1');
    assert.ok(cold.found && !cold.warm && cold.stillMs > (warm.found ? warm.stillMs : 0), 'a cold camera takes longer for its still');
    await liftRelease(); assert.equal(await standbyOf(), '');
    assert.equal((await liftStandby('fixture-continuity')).ok, true);
    // Stop: the launcher itself releases the close-up camera and forgets the cut-outs.
    desk.stop(); await desk.done;
    await until(async () => (await standbyOf()) === '', 'standby released when the run ends');
    if (warm.found) await assert.rejects(() => liftLook(warm), (e: { code?: string }) => e.code === 'lift-gone', 'a cut-out from an ended run cannot be shown to TAI');
    assert.equal(L.held.length, 0);
  } finally { await L.close(); }
});

await provesAsync({ ...C, id: 'v6873.lift.look_hands_the_model_only_what_senses_made', sourceRef: 'objectLift.liftLook → /tai/native/lift-look (launcher-held cut-out by SHA-256, own grant) → lookSink.holdImage' }, async () => {
  const L = await launcher();
  try {
    const desk = await run();
    const a = await liftObject('fixture-camera-1');
    if (!a.found) throw new Error('lift failed');
    assert.equal(L.held.length, 0, 'a lift alone shows the model nothing');
    const before = L.uses();
    const capture = await liftLook(a);
    assert.equal(L.held.length, 1); assert.equal(L.uses(), before + 1, 'the look used a grant of its own');
    assert.ok(L.held[0]!.bytes.equals(Buffer.from(a.png)), 'the slot holds exactly the cut-out LocAI Senses returned');
    assert.equal(L.held[0]!.format, 'png'); assert.equal(L.held[0]!.source, 'camera');
    assert.equal(capture.sha256, a.sha256); assert.equal(capture.preview, a.dataUri); assert.equal(capture.kept, false); assert.match(capture.imageRef, /^img-/);
    // A hash the launcher never saw from Senses (bytes of the page's own) is refused, and so is a call with no grant.
    await assert.rejects(() => liftLook({ ...a, sha256: createHash('sha256').update('page bytes').digest('hex') }), (e: { code?: string }) => e.code === 'lift-gone');
    assert.equal(L.held.length, 1);
    desk.stop(); await desk.done;
  } finally { await L.close(); }
});

finishEvidenceSuite('v6.8.7.3 D7 — the lift: one grant each, only during a Desk Lab run, released with it; a look hands the model only what LocAI Senses made');
