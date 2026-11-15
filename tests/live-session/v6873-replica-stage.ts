// v6.8.7.3 Desk Lab rework (D5–D7, D11) — the replicator's stage (senses/replicaStage.ts), off the Mac: a copy of a desk
// object comes from its at-rest picture and peels off where it lay; without a picture nothing lifts and one line says
// so; the copy on the stage moves to the shelf on the next lift and a full shelf refuses; the hands grab, move, turn and
// resize it (past 1.6× it is enlarged, under 0.8× it returns); dock, undock and dismiss; enlarging makes TAI look at
// NOTHING; only Ty's own ask sends one look with that question, and the answer becomes the notes, the name and the
// callouts; a kept object (no SHA-256) is not shown again; Stop forgets everything; the records carry numbers and flags.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { shelfSlot, SHELF } from '../../src/utils/tai/senses/replicaShelf';
import { ReplicaStage, replicaWidth, readAnswer, sidesStatus, sidesLine, NO_PICTURE_YET, PICK_UP_FOR_SIDES, QUESTIONS, SHELF_MAX, SIDE_REASON_LINES, ENLARGE_AT, RETURN_AT, SCALE_MAX, type ReplicaStageDeps, type ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { confirmLook, finishLook, lookProgress, lookState, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const A = 16 / 9;
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const launcherCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

/** A synthetic hand with its palm centre at (x, y), fingers up the picture (as in v6873-replica-gestures.ts). */
function hand(shape: 'open' | 'pinch' | 'fist', x = 0.5, y = 0.5, o: { deg?: number; /** the wrist rolled: 1 back of the hand to the camera, −1 rolled over */ roll?: number } = {}): TrackedHand {
  const a = (o.deg ?? 0) * Math.PI / 180;
  const at = (dx: number, dy: number): [number, number, number] => { const hx = dx * A * (o.roll ?? 1), hy = dy + 0.12; return [x + (hx * Math.cos(a) - hy * Math.sin(a)) / A, y + hx * Math.sin(a) + hy * Math.cos(a), 0.95]; };
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'open' || (shape === 'pinch' && f === 'index');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16); joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = shape === 'pinch' ? at(-0.0625, -0.36) : at(-0.15, -0.18);
  return { chirality: 'right', confidence: 0.95, joints };
}
let made = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 40, warm: false, camera: 'external' }; };
const noPicture = (): LiftResult => ({ found: false, reason: 'no-picture', stillWidth: 0, stillHeight: 0, hands: 0, stillMs: 0, totalMs: 5, warm: false, camera: '' });
const object = (number: number, o: { pictureId?: number | null; box?: { x: number; y: number; w: number; h: number } } = {}) => ({ number, pictureId: o.pictureId === undefined ? 100 + number : o.pictureId, box: o.box ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null });
type Rec = { event: string; metrics: Record<string, number | boolean> };

/** A stage on fakes for LocAI Senses and the launcher, with the production look state machine in between. */
function rig(o: { lift?: (id: number) => LiftResult; tai?: 'ready' | 'none' | string; answer?: string } = {}) {
  resetLookForTests(); launcherCalls.length = 0;
  const calls = { lift: [] as number[], look: [] as string[], confirm: [] as Array<string | undefined>, asked: [] as string[], cue: 0, read: 0, records: [] as Rec[] };
  let clock = 10_000, seq = 0, refs = 0;
  const deps: ReplicaStageDeps = {
    lift: async id => { calls.lift.push(id); clock += 50; await tick(1); return (o.lift ?? found)(id); },
    look: async side => { calls.look.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => { calls.confirm.push(opts?.question); return confirmLook(opts, async () => ({ ok: true, confirmed: true })); },
    readText: async () => { calls.read++; return ['KYSER']; },
    record: (event, metrics) => { calls.records.push({ event, metrics }); },
    cue: () => { calls.cue++; }, now: () => clock, momentMs: 20,
  };
  const stage = new ReplicaStage(deps);
  const tai: ReplicaTai = {
    unavailable: () => !o.tai || o.tai === 'ready' ? null : o.tai,
    // The conversation's own turn: it takes the armed look exactly as the Qwen responder does, and TAI answers.
    ask: async text => { calls.asked.push(text); const look = takeLook(text); if (!look) return; lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: o.answer ?? 'This is a guitar capo. It clamps across the strings. Parts: a spring, a rubber pad, and a lever.', operationId: look.operationId }); },
  };
  if (o.tai !== 'none') stage.setTai(tai);
  const feed = (hands: TrackedHand[], dt = 50) => { clock += dt; stage.frame({ seq: ++seq, hands, receivedAt: clock }, { armed: true, mirror: false, sensitivity: 0.5 }, clock); };
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 50)); for (let i = 1; i <= n; i++) feed(make(i, n)); };
  const of = (event: string) => calls.records.filter(r => r.event === event);
  const gestures = (flag: string) => of('replica-gesture').filter(r => r.metrics[flag] === true).length;
  return { stage, calls, feed, hold, of, gestures, now: () => clock };
}

await provesAsync({ ...C, id: 'v6873.replica.lift_puts_the_copy_where_the_object_lay', sourceRef: 'ReplicaStage.liftObject → lift(pictureId) → replica at the object’s box (mirrored when the view is) + the moment + record desk-lift' }, async () => {
  const { stage, calls, of, now } = rig();
  assert.equal(await stage.liftObject(object(1), 'button', { mirror: false }), 'busy', 'no run, no lift'); assert.deepEqual(calls.lift, []);
  stage.runStarted('desk', null);
  const since = now() - 300;
  assert.equal(await stage.liftObject(object(1, { box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 } }), 'pickup', { mirror: true, since }), 'lifted');
  const s = stage.state(), rep = s.stage!;
  assert.deepEqual(calls.lift, [101], 'the picture LocAI Senses holds for that object'); assert.equal(calls.cue, 1, 'one quiet cue');
  assert.ok(Math.abs(s.moment!.box.x - 0.7) < 1e-9, 'mirrored, the scan line is where the object appears');
  assert.ok(Math.abs(rep.x - 0.8) < 1e-9 && Math.abs(rep.y - 0.4) < 1e-9, 'the copy peels off where the object lay');
  assert.equal(rep.objectNumber, 1); assert.equal(rep.origin, 'lift'); assert.equal(rep.scale, 1); assert.equal(s.expanded, false); assert.equal(s.line, null);
  assert.deepEqual(of('desk-lift').map(r => r.metrics), [{ number: 1, byPickup: true, byPointHold: false, byButton: false, found: true, ms: 350, cutoutWidth: 48, cutoutHeight: 32, cutoutBytes: rep.front.png.length }], 'the time runs from what started it');
  await tick(40); assert.equal(stage.state().moment, null, 'the moment ends');
  // Unmirrored, by pointing longer, and by the button.
  const b = rig(); b.stage.runStarted('desk', null);
  await b.stage.liftObject(object(2, { box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 } }), 'point-hold', { mirror: false });
  assert.ok(Math.abs(b.stage.state().stage!.x - 0.2) < 1e-9);
  await b.stage.liftObject(object(3), 'button', { mirror: false });
  assert.deepEqual(b.of('desk-lift').map(r => [r.metrics.number, r.metrics.byPickup, r.metrics.byPointHold, r.metrics.byButton]), [[2, false, true, false], [3, false, false, true]]);
  assert.ok(b.calls.records.every(r => Object.values(r.metrics).every(v => typeof v === 'number' || typeof v === 'boolean')), 'records carry numbers and flags only');
});

await provesAsync({ ...C, id: 'v6873.replica.no_picture_yet_lifts_nothing', sourceRef: 'ReplicaStage.liftObject: pictureId null, or LocAI Senses holds no picture → NO_PICTURE_YET, desk-lift found false' }, async () => {
  const a = rig(); a.stage.runStarted('desk', null);
  assert.equal(await a.stage.liftObject(object(4, { pictureId: null }), 'button', { mirror: false }), 'nothing');
  assert.deepEqual(a.calls.lift, [], 'nothing asked of LocAI Senses'); assert.equal(a.stage.state().stage, null); assert.equal(a.stage.state().line, NO_PICTURE_YET); assert.equal(a.calls.cue, 0);
  assert.equal(a.of('desk-lift')[0]!.metrics.found, false); assert.equal(a.of('desk-lift')[0]!.metrics.cutoutBytes, -1);
  const b = rig({ lift: noPicture }); b.stage.runStarted('desk', null);
  assert.equal(await b.stage.liftObject(object(5), 'pickup', { mirror: false }), 'nothing');
  assert.deepEqual(b.calls.lift, [105]); assert.equal(b.stage.state().stage, null); assert.equal(b.stage.state().line, NO_PICTURE_YET);
  assert.equal(b.stage.state().busy, false); assert.equal(b.of('desk-lift')[0]!.metrics.found, false);
});

await provesAsync({ ...C, id: 'v6873.replica.a_second_lift_shelves_the_first_and_a_full_shelf_refuses', sourceRef: 'ReplicaStage.liftObject: the copy on the stage moves to the shelf (up to SHELF_MAX); with it full one line, nothing dropped' }, async () => {
  const { stage, calls, of } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  const first = stage.state().stage!.id;
  await stage.liftObject(object(2), 'button', { mirror: false });
  assert.deepEqual(stage.state().shelf.map(r => r.id), [first]); assert.equal(stage.state().stage!.objectNumber, 2);
  await stage.liftObject(object(3), 'button', { mirror: false }); await stage.liftObject(object(4), 'button', { mirror: false });
  assert.equal(stage.state().shelf.length, SHELF_MAX);
  const before = calls.lift.length, onStage = stage.state().stage!.id;
  assert.equal(await stage.liftObject(object(5), 'button', { mirror: false }), 'nothing');
  assert.equal(calls.lift.length, before, 'refused before asking LocAI Senses'); assert.match(stage.state().line ?? '', /shelf is full/i);
  assert.equal(stage.state().stage!.id, onStage); assert.equal(stage.state().shelf.length, SHELF_MAX);
  assert.equal(of('desk-lift').at(-1)!.metrics.found, false);
});

await provesAsync({ ...C, id: 'v6873.replica.hands_grab_move_turn_and_drop_with_one_record_per_kind', sourceRef: 'ReplicaStage.frame → ReplicaGestureTracker → onGesture: grab, move, rotate applied; replica-gesture once per kind per grab; desk-hold on drop' }, async () => {
  const { stage, hold, of, gestures } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  const start = { ...stage.state().stage! };
  assert.ok(Math.abs(start.x - 0.5) < 1e-9 && Math.abs(start.y - 0.5) < 1e-9);
  hold(() => [hand('fist', 0.5, 0.5)], 600);
  assert.equal(stage.state().stage!.x, start.x, 'a fist that arrives closed moves nothing'); assert.equal(of('replica-gesture').length, 0);
  // Open over it, close: grabbed. Then carry it, and twist the wrist.
  hold(() => [hand('open', 0.5, 0.5)], 200); hold(() => [hand('fist', 0.5, 0.5)], 200);
  assert.equal(stage.state().mode, 'grabbed'); assert.equal(gestures('grab'), 1); assert.equal(gestures('grabFist'), 1);
  hold((i, n) => [hand('fist', 0.5 + 0.2 * i / n, 0.5 - 0.1 * i / n)], 600);
  const moved = stage.state().stage!;
  assert.ok(Math.abs(moved.x - 0.7) < 0.005 && Math.abs(moved.y - 0.4) < 0.005, `moved one to one (${moved.x}, ${moved.y})`);
  hold((i, n) => [hand('fist', 0.7, 0.4, { deg: 30 * i / n })], 600);
  assert.ok(Math.abs(stage.state().stage!.rotation - 30) <= 1.5, `turned about 30° (${stage.state().stage!.rotation})`);
  assert.equal(gestures('move'), 1, 'one record for the whole carry, not one per frame'); assert.equal(gestures('turn'), 1);
  assert.equal(of('desk-hold').length, 0);
  hold(() => [hand('open', 0.7, 0.4, { deg: 30 })], 300);
  assert.equal(stage.state().mode !== 'grabbed', true, 'opening drops it'); assert.equal(gestures('drop'), 1);
  const held = of('desk-hold');
  assert.equal(held.length, 1, 'desk-hold on the drop'); assert.deepEqual([held[0]!.metrics.fist, held[0]!.metrics.pinch], [true, false]);
  assert.ok((held[0]!.metrics.held as number) >= 8 && (held[0]!.metrics.ms as number) > 1000, JSON.stringify(held[0]!.metrics));
  assert.ok(Math.abs(stage.state().stage!.x - 0.7) < 0.005, 'it stays where it was put');
  // A second grab is recorded afresh: once per kind per grab.
  hold(() => [hand('open', 0.7, 0.4)], 200); hold(() => [hand('fist', 0.7, 0.4)], 200); hold((i, n) => [hand('fist', 0.7 - 0.1 * i / n, 0.4)], 400); hold(() => [hand('open', 0.6, 0.4)], 300);
  assert.equal(gestures('grab'), 2); assert.equal(gestures('move'), 2); assert.equal(of('desk-hold').length, 2);
});

await provesAsync({ ...C, id: 'v6873.replica.resize_enlarges_past_1_6_stops_at_the_cap_and_returns', sourceRef: `ReplicaStage.apply(scale) → resize: ≥ ENLARGE_AT (${ENLARGE_AT}) expands, < RETURN_AT (${RETURN_AT}) back to 1 and collapses; both hands closed on it scale it` }, async () => {
  const { stage, calls, hold, gestures } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  stage.apply({ type: 'scale', factor: 1.3 }); assert.equal(stage.state().stage!.scale, 1.3); assert.equal(stage.state().expanded, false);
  stage.apply({ type: 'scale', factor: 1.25 }); assert.ok(Math.abs(stage.state().stage!.scale - 1.625) < 1e-9); assert.equal(stage.state().expanded, true, 'past 1.6 it is enlarged');
  assert.equal(gestures('enlarged'), 1);
  stage.apply({ type: 'scale', factor: 0.9 }); assert.equal(stage.state().expanded, true, 'still enlarged above SHRINK_AT');
  // Ty, desk-1: a stretch that ran away. It stops at SCALE_MAX, and one squeeze under SHRINK_AT brings it back.
  stage.apply({ type: 'scale', factor: 40 }); assert.equal(stage.state().stage!.scale, SCALE_MAX);
  stage.apply({ type: 'scale', factor: 0.5 });
  assert.equal(stage.state().expanded, false, 'squeezed under SHRINK_AT it returns'); assert.equal(stage.state().stage!.scale, 1);
  stage.apply({ type: 'scale', factor: 0.7 }); assert.equal(stage.state().stage!.scale, 1, 'not enlarged, under RETURN_AT it snaps back to 1');
  stage.apply({ type: 'scale', factor: 1.4 }); stage.apply({ type: 'rotate', degrees: 30 }); stage.resetSize();
  assert.deepEqual([stage.state().stage!.scale, stage.state().stage!.rotation], [1, 0], 'Normal size');
  stage.apply({ type: 'rotate', degrees: 12 }); assert.equal(stage.state().stage!.rotation, 12);
  stage.apply({ type: 'move', dx: 0.05, dy: -0.05 }); assert.ok(Math.abs(stage.state().stage!.x - 0.55) < 1e-9 && Math.abs(stage.state().stage!.y - 0.45) < 1e-9);
  // With the hands: both close on it and spread apart.
  const pair = (shape: 'open' | 'fist', half: number) => [hand(shape, stage.state().stage!.x - half / A, 0.5), hand(shape, stage.state().stage!.x + half / A, 0.5)];
  hold(() => pair('open', 0.15), 200); hold(() => pair('fist', 0.15), 200);
  assert.equal(stage.state().mode, 'turning');
  hold((i, n) => pair('fist', 0.15 + 0.12 * i / n), 800);
  assert.equal(stage.state().expanded, true, `stretched by hand it is enlarged (${stage.state().stage!.scale})`);
  assert.equal(gestures('twoHand'), 1); assert.equal(gestures('resize'), 1);
  assert.deepEqual(calls.look, [], 'enlarging by hand makes TAI look at nothing');
});

await provesAsync({ ...C, id: 'v6873.replica.dock_undock_and_dismiss', sourceRef: 'ReplicaStage.dock / undock / dismiss; apply({type: dock|dismiss}); a full shelf keeps the copy' }, async () => {
  const { stage } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  const a = stage.state().stage!.id;
  stage.apply({ type: 'dock', side: 'right' });
  assert.equal(stage.state().stage, null); assert.deepEqual(stage.state().shelf.map(r => r.id), [a]);
  await stage.liftObject(object(2), 'button', { mirror: false });
  const b = stage.state().stage!.id;
  stage.undock(a); assert.equal(stage.state().stage!.id, a); assert.deepEqual(stage.state().shelf.map(r => r.id), [b], 'the one on the stage takes its place');
  stage.expand(); stage.dock(); assert.equal(stage.state().expanded, false, 'docking an enlarged copy shrinks it'); assert.deepEqual(stage.state().shelf.map(r => r.id), [b, a]);
  stage.dismiss(b); assert.deepEqual(stage.state().shelf.map(r => r.id), [a], 'a shelved copy can be let go');
  stage.undock(a); stage.apply({ type: 'dismiss', how: 'push' }); assert.equal(stage.state().stage, null); assert.equal(stage.state().shelf.length, 0);
  // Full shelf: docking keeps the copy on the stage and says so.
  for (let i = 3; i <= 6; i++) await stage.liftObject(object(i), 'button', { mirror: false });
  assert.equal(stage.state().shelf.length, SHELF_MAX);
  stage.dock(); assert.ok(stage.state().stage); assert.match(stage.state().line ?? '', /shelf is full/i);
});

await provesAsync({ ...C, id: 'v6873.replica.enlarging_shows_tai_nothing', sourceRef: 'ReplicaStage.expand / Enlarge: no liftLook, no confirmLook, no tai.ask, no launcher call; collapse returns it to 1' }, async () => {
  const { stage, calls } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  stage.expand(); await tick(20);
  assert.equal(stage.state().expanded, true); assert.equal(stage.state().stage!.scale, ENLARGE_AT);
  assert.deepEqual(calls.look, []); assert.deepEqual(calls.confirm, []); assert.deepEqual(calls.asked, []); assert.equal(calls.read, 0);
  assert.equal(lookState().phase, 'idle'); assert.deepEqual(launcherCalls, []); assert.deepEqual(stage.state().stage!.look, { phase: 'none' });
  assert.equal(calls.records.some(r => r.event === 'replica-look'), false);
  stage.collapse(); assert.equal(stage.state().expanded, false); assert.equal(stage.state().stage!.scale, 1);
  assert.deepEqual(calls.look, []);
});

await provesAsync({ ...C, id: 'v6873.replica.ask_sends_one_look_with_that_question', sourceRef: 'ReplicaStage.ask(text) → liftLook → showCapture → confirmLook({question}) → tai.ask(text) takes it → notes, name, callouts; sayMore asks again' }, async () => {
  const { stage, calls } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  await stage.ask(QUESTIONS.what);
  assert.deepEqual(calls.look, [], 'not enlarged: nothing is asked');
  stage.expand();
  const sha = stage.state().stage!.front.sha256!;
  await stage.ask(QUESTIONS.what); await tick(20);
  assert.deepEqual(calls.look, [sha], 'one look, at the side showing'); assert.deepEqual(calls.confirm, [QUESTIONS.what], 'armed for exactly that question');
  assert.deepEqual(calls.asked, [QUESTIONS.what]);
  const rep = stage.state().stage!;
  assert.deepEqual(rep.look, { phase: 'answered' }); assert.equal(rep.name, 'guitar capo'); assert.match(rep.notes ?? '', /clamps across the strings/);
  assert.deepEqual(rep.callouts.filter(c => c.kind === 'part').map(c => c.label), ['spring', 'rubber pad', 'lever']);
  assert.deepEqual(rep.callouts.filter(c => c.kind === 'text').map(c => c.label), ['KYSER'], 'the text Apple Vision read, with the first question');
  assert.deepEqual(calls.records.filter(r => r.event === 'replica-look').map(r => r.metrics), [{ sent: true, unavailable: false, expanded: true, first: true, asked: true }]);
  assert.notEqual(lookState().phase, 'armed', 'nothing is left waiting for a later turn');
  // A callout: TAI says more about that part; the answer joins the notes; the name stays.
  stage.sayMore(stage.state().stage!.callouts.find(c => c.kind === 'part')!.id); await tick(20);
  assert.equal(calls.asked.at(-1), 'Tell me more about the spring on this object.'); assert.equal(calls.look.length, 2);
  assert.equal((stage.state().stage!.notes ?? '').split('\n\n').length, 2); assert.equal(stage.state().stage!.name, 'guitar capo');
  // No conversation, or one that can't see: nothing is sent, and the panel says why.
  for (const tai of ['none', 'This option has no model that can see images. Choose a Qwen option.']) {
    const n = rig({ tai }); n.stage.runStarted('desk', null);
    await n.stage.liftObject(object(1), 'button', { mirror: false }); n.stage.expand(); await n.stage.ask(QUESTIONS.label);
    assert.deepEqual(n.calls.look, []); const look = n.stage.state().stage!.look;
    assert.equal(look.phase, 'unavailable'); assert.match(look.phase === 'unavailable' ? look.detail : '', tai === 'none' ? /Start a conversation with TAI/ : /Choose a Qwen option/);
  }
});

await provesAsync({ ...C, id: 'v6873.replica.kept_object_is_not_shown_again_and_clear_forgets', sourceRef: 'ReplicaStage.addReplica (sha256 null) → ask says so; expandedReplica; clear → empty, no lift until the next run' }, async () => {
  const { stage, calls } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false }); stage.expand(); await stage.ask(QUESTIONS.what); await tick(20);
  const kept = stage.expandedReplica()!;
  assert.deepEqual([...kept.front.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]); assert.equal(kept.name, 'guitar capo'); assert.match(kept.notes ?? '', /clamps/);
  const looks = calls.look.length;
  const id = stage.addReplica({ front: kept.front, name: kept.name, notes: kept.notes });
  const rep = stage.state().stage!;
  assert.equal(rep.id, id); assert.equal(rep.origin, 'kept'); assert.equal(rep.front.sha256, null); assert.equal(rep.front.width, 48); assert.equal(rep.objectNumber, null);
  assert.equal(stage.state().expanded, false, 'the enlarged copy shrank and moved to the shelf'); assert.equal(stage.state().shelf.length, 1);
  stage.expand(); await stage.ask(QUESTIONS.what);
  const look = stage.state().stage!.look;
  assert.equal(look.phase, 'unavailable'); assert.match(look.phase === 'unavailable' ? look.detail : '', /kept objects/);
  assert.equal(calls.look.length, looks, 'TAI is not shown it again');
  // Stop: everything goes, and nothing lifts until the next run.
  stage.clear();
  assert.deepEqual({ ...stage.state() }, { stage: null, shelf: [], expanded: false, loupe: null, mode: 'free', moment: null, busy: false, line: null, inset: null, closeUp: null, shelfHover: null });
  assert.equal(stage.expandedReplica(), null);
  assert.equal(await stage.liftObject(object(2), 'button', { mirror: false }), 'busy');
});

await provesAsync({ ...C, id: 'v6873.replica.sides_line_says_how_many_why_not_and_when_none_can_come', sourceRef: 'replicaStage.sidesStatus: open (sidesLine N of 5 + SIDE_REASON_LINES[sidesWhy]) / not picked up (PICK_UP_FOR_SIDES) / closed or kept (null); sideMissed, addSide clears, closeSides, openSides' }, async () => {
  const { stage } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'pickup', { mirror: false });
  const now = () => sidesStatus(stage.state().stage!);
  assert.equal(sidesLine(1), 'Hold it still and turn it to add sides · 1 of 5');
  assert.deepEqual(now(), { open: true, line: sidesLine(1), why: null }, 'right after a pick-up: how many, no reason yet');
  const lines: Record<string, string | null> = {};
  for (const why of ['only-hand', 'too-small', 'sliver', 'crop-too-small', 'too-big', 'no-foreground', 'no-mask', 'no-picture'] as const) { stage.sideMissed(1, why); const st = now(); lines[why] = st && st.open ? st.why : 'closed'; }
  assert.deepEqual(lines, { 'only-hand': 'I mostly saw your hand. Hold it by the edges.', 'too-small': 'Too small in the picture. Bring it closer to the camera.', sliver: 'Too small in the picture. Bring it closer to the camera.',
    'crop-too-small': 'Too small in the picture. Bring it closer to the camera.', 'too-big': 'That looked bigger than the object. Hold only the object.', 'no-foreground': 'I couldn’t pick it out. Hold it over a clear part of the desk.',
    'no-mask': 'I couldn’t pick it out. Hold it over a clear part of the desk.', 'no-picture': null }, 'one short line Ty can act on, per reason');
  assert.equal(SIDE_REASON_LINES['too-big'], lines['too-big']);
  stage.sideMissed(1, 'only-hand');
  assert.equal(await stage.addSide(1, 200001), 2);
  assert.deepEqual(now(), { open: true, line: sidesLine(2), why: null }, 'a view added: the count goes up and the reason goes');
  stage.sideMissed(1, 'too-big'); stage.closeSides(1);
  assert.equal(now(), null, 'set down again: the line goes away'); assert.equal(stage.state().stage!.sidesWhy, null);
  stage.sideMissed(1, 'too-big'); assert.equal(stage.state().stage!.sidesWhy, null, 'a late try after the window closed says nothing');
  // Lifted with the button: no sides until the object itself is picked up; then the window opens.
  await stage.liftObject(object(2), 'button', { mirror: false });
  assert.deepEqual(now(), { open: false, line: PICK_UP_FOR_SIDES });
  stage.openSides(2);
  assert.deepEqual(now(), { open: true, line: sidesLine(1), why: null });
  stage.closeSides(2); assert.deepEqual(now(), { open: false, line: PICK_UP_FOR_SIDES }, 'the window closed with no view: back to how to get one');
  stage.openSides(2); assert.equal(await stage.addSide(2, 200002), 2); stage.closeSides(2);
  assert.equal(now(), null, 'it has a side now: nothing more to say');
  // A copy put back from keeping says nothing about sides.
  const kept = stage.addReplica({ front: stage.state().stage!.front.png, name: null, notes: null });
  assert.equal(stage.state().stage!.id, kept); assert.equal(now(), null);
  stage.clear();
});

proves({ ...C, id: 'v6873.replica.name_and_parts_from_tais_answer', sourceRef: 'replicaStage.readAnswer' }, () => {
  assert.deepEqual(readAnswer('This is a guitar capo. It clamps the strings. Parts: a spring, a rubber pad and a lever.'), { name: 'guitar capo', parts: ['spring', 'rubber pad', 'lever'] });
  assert.deepEqual(readAnswer("It's a blue ceramic mug with a chipped handle."), { name: 'blue ceramic mug', parts: [] });
  assert.equal(readAnswer("I'm not sure what this is; the picture is too dark to tell what the object could possibly be.").name, null, 'no name is better than a wrong one');
  assert.equal(readAnswer('Not sure. It may be a tool.').name, null);
  assert.deepEqual(readAnswer(''), { name: null, parts: [] });
});

await provesAsync({ ...C, id: 'v6873.replica.a_wrist_roll_flips_the_held_copy', sourceRef: 'ReplicaStage.frame → tracker flip → apply(flip): one view → mirrored toggles; several views → the next side; replica-gesture {flip}; the Flip button does the same' }, async () => {
  const { stage, hold, gestures } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'pickup', { mirror: false });
  const rollOver = (from: number, to: number) => { hold((i, n) => [hand('fist', 0.5, 0.5, { roll: from + (to - from) * i / n })], 300); hold(() => [hand('fist', 0.5, 0.5, { roll: to })], 400); };
  hold(() => [hand('open')], 200); hold(() => [hand('fist')], 300);
  assert.equal(stage.state().mode, 'grabbed'); assert.equal(stage.state().stage!.mirrored, false);
  rollOver(1, -1);
  assert.equal(stage.state().stage!.mirrored, true, 'one view: the other side is its mirror image'); assert.equal(gestures('flip'), 1);
  assert.equal(stage.state().stage!.rotation, 0, 'the roll did not turn it');
  rollOver(-1, 1);
  assert.equal(stage.state().stage!.mirrored, false, 'and back'); assert.equal(gestures('flip'), 2, 'each flip is recorded');
  // Several views: the roll steps to the next side, like "Next side".
  assert.equal(await stage.addSide(1, 900), 2);
  rollOver(1, -1);
  assert.deepEqual([stage.state().stage!.sideIndex, stage.state().stage!.mirrored], [1, false], 'the closer view');
  stage.apply({ type: 'flip' }); assert.equal(stage.state().stage!.sideIndex, 0, 'the button: round to the front');
  // Two hands holding it: no flip.
  hold(() => [hand('open', 0.5, 0.5, { roll: -1 })], 300);
  const pair = (shape: 'open' | 'fist', r = 1) => [hand(shape, 0.5 - 0.15 / A, 0.5, { roll: r }), hand(shape, 0.5 + 0.15 / A, 0.5)];
  hold(() => pair('open'), 300); hold(() => pair('fist'), 300);
  assert.equal(stage.state().mode, 'turning');
  hold((i, n) => pair('fist', 1 - 2 * i / n), 300); hold(() => pair('fist', -1), 500);
  assert.equal(stage.state().stage!.sideIndex, 0); assert.equal(gestures('flip'), 3);
});

await provesAsync({ ...C, id: 'v6873.replica.a_hand_closed_over_a_shelf_item_brings_it_back_held', sourceRef: 'ReplicaStage.frame (active with a shelf) → tracker unshelve → undock(id, at the hand) → grabbed; shelfHover after an open hand rests; the copy there swaps to the shelf; record grab {fromShelf}' }, async () => {
  const { stage, hold, of, gestures } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false }); const a = stage.state().stage!.id; stage.dock();
  await stage.liftObject(object(2), 'button', { mirror: false }); const b = stage.state().stage!.id; stage.dock();
  await stage.liftObject(object(3), 'button', { mirror: false }); const c = stage.state().stage!.id;
  assert.deepEqual(stage.state().shelf.map(r => r.id), [a, b]);
  const s1 = shelfSlot(1), x = s1.x + s1.w / 2, y = s1.y + s1.h / 2;
  hold(() => [hand('open', x, y)], 200);
  assert.equal(stage.state().shelfHover, b, 'an open hand resting on it highlights it');
  hold(() => [hand('fist', x, y)], 200);
  const s = stage.state();
  assert.equal(s.stage!.id, b, 'closing the hand brings it back'); assert.deepEqual(s.shelf.map(r => r.id), [a, c], 'the copy that was out swaps to the shelf');
  assert.equal(s.mode, 'grabbed', 'already held'); assert.equal(s.shelfHover, null);
  assert.ok(Math.abs(s.stage!.x - x) < 0.01 && Math.abs(s.stage!.y - y) < 0.01, 'under the hand');
  assert.equal(of('replica-gesture').filter(r => r.metrics.fromShelf === true && r.metrics.grab === true).length, 1);
  hold((i, n) => [hand('fist', x - 0.4 * i / n, y)], 600); hold(() => [hand('open', x - 0.4, y)], 300);
  assert.ok(Math.abs(stage.state().stage!.x - (x - 0.4)) < 0.01, `carried onto the stage (${stage.state().stage!.x})`); assert.equal(gestures('drop'), 1);
  // With no copy out the hands still reach the shelf.
  stage.dismiss(b); assert.equal(stage.state().stage, null);
  const s0 = shelfSlot(0);
  hold(() => [hand('open', s0.x + s0.w / 2, 0.45)], 300); hold(() => [hand('pinch', s0.x + s0.w / 2, 0.45)], 200);
  assert.equal(stage.state().stage!.id, a, 'a pinch over the top slot'); assert.deepEqual(stage.state().shelf.map(r => r.id), [c]);
});

await provesAsync({ ...C, id: 'v6873.replica.a_clicked_shelf_copy_comes_back_clear_of_the_shelf', sourceRef: 'ReplicaStage.undock(id): a copy docked at the right edge comes back left of the shelf (it used to come back under it)' }, async () => {
  const { stage, hold } = rig(); stage.runStarted('desk', null);
  await stage.liftObject(object(1), 'button', { mirror: false });
  hold(() => [hand('open')], 200); hold(() => [hand('fist')], 200);
  hold((i, n) => [hand('fist', 0.5 + 0.43 * i / n)], 700); hold(() => [hand('open', 0.93)], 300);
  const rep = stage.state().shelf[0]!;
  assert.equal(stage.state().stage, null); assert.ok(rep.x > SHELF.left, `docked at the right edge, under where the shelf is drawn (${rep.x})`);
  stage.undock(rep.id);
  const back = stage.state().stage!;
  assert.ok(back.x + replicaWidth(back, false) / 2 < SHELF.left, `back on the stage clear of the shelf (${back.x})`);
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — the replicator’s stage: lift from the at-rest picture, handle, enlarge without a look, ask, keep, clear');
