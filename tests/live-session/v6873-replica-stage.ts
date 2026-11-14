// v6.8.7.3 D7 — the replicator's stage (senses/replicaStage.ts), off the Mac: Expand lifts what is held or says nothing
// is; a second lift is the other side; the hands move, magnify, flip, dock and dismiss the copy; the iPhone is the
// close-up camera with the desk webcam as its fallback; and TAI is shown a cut-out ONLY when a copy is enlarged, through
// the production look path (look.ts), never by a lift or by handling it. Also the seam for keeping objects.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { ReplicaStage, readAnswer, asksAboutTheObject, FIRST_QUESTION, GETTING_CLOSE_UP, LOST_SIGHT, NOTHING_FRAMED, NOTHING_IN_HAND, SHELF_MAX, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { pngDataUri, type LiftAim, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { confirmLook, finishLook, lookProgress, lookState, resetLookForTests, takeLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
const launcherCalls: string[] = [];
setNativeTransportForTests((async (url: RequestInfo | URL) => { launcherCalls.push(new URL(String(url), 'http://x').pathname); return Response.json({ ok: true }); }) as typeof fetch);

/** A synthetic hand (as in v6873-replica-gestures.ts): wrist at (x, y), fingers up the image. */
function hand(shape: 'pinch' | 'fist', x = 0.5, y = 0.8, k = 1): TrackedHand {
  const at = (dx: number, dy: number): [number, number, number] => [x + dx * k, y + dy * k, 0.95];
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'pinch' && f === 'index';
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16); joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = shape === 'pinch' ? at(-0.0625, -0.36) : at(-0.15, -0.18);
  return { chirality: 'right', confidence: 0.95, joints };
}
let made = 0;
const found = (camera = 'built-in', warm = false): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 }, analyzeMs: 30, stillWidth: 1920, stillHeight: 1080, hands: 1, stillMs: warm ? 40 : 120, totalMs: 150, warm, camera }; };
const miss = (camera = 'built-in'): LiftResult => ({ found: false, reason: 'no-object-near-hand', stillWidth: 1920, stillHeight: 1080, hands: 1, stillMs: 40, totalMs: 60, warm: false, camera });

/** A stage on fakes for LocAI Senses and the launcher, with the production look state machine in between. */
function rig(o: { spot?: (aim: LiftAim) => { found: true; box: { x: number; y: number; w: number; h: number }; ms: number } | { found: false; ms: number }; lifts?: Record<string, () => LiftResult>; tai?: 'ready' | 'none' | string; answer?: (text: string) => string } = {}) {
  resetLookForTests(); launcherCalls.length = 0;
  const calls = { aims: [] as Array<LiftAim | null>, spots: [] as LiftAim[], lift: [] as string[], standby: [] as string[], release: 0, look: [] as string[], cue: 0, asked: [] as string[], lines: [] as string[], records: [] as Array<{ event: string; metrics: Record<string, number | boolean> }> };
  let clock = 10_000, seq = 0, refs = 0;
  const deps: ReplicaStageDeps = {
    spot: async (_id, aim) => { calls.spots.push(aim); return (o.spot ?? (() => ({ found: false as const, ms: 1 })))(aim); },
    lift: async (id, opts) => { calls.lift.push(id); calls.aims.push(opts?.aim ?? null); await tick(1); return (o.lifts?.[id] ?? (() => found()))(); },
    standby: async id => { calls.standby.push(id); return id === 'gone' ? { ok: false as const, message: 'not connected' } : { ok: true as const, ms: 300 }; },
    release: async () => { calls.release++; },
    look: async side => { calls.look.push(side.sha256); return { imageRef: `img-${++refs}`, expiresAt: Date.now() + 120_000, sha256: side.sha256, preview: side.dataUri, source: 'camera', width: side.width, height: side.height, bytes: side.bytes, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true } satisfies LookCapture; },
    confirm: opts => confirmLook(opts, async () => ({ ok: true, confirmed: true })),
    record: (event, metrics) => { calls.records.push({ event, metrics }); },
    cue: () => { calls.cue++; }, now: () => clock, momentMs: 20, rearmMs: 0, aspect: () => 16 / 9,
  };
  const stage = new ReplicaStage(deps);
  stage.subscribe(() => { const l = stage.state().line; if (l && calls.lines.at(-1) !== l) calls.lines.push(l); });
  if (o.tai !== 'none') stage.setTai({
    unavailable: () => !o.tai || o.tai === 'ready' ? null : o.tai,
    // The conversation's own turn: it takes the armed look exactly as the Qwen responder does, and TAI answers.
    ask: async text => { calls.asked.push(text); const look = takeLook(text); if (!look) return; lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: (o.answer ?? (() => 'This is a guitar capo. It clamps across the strings. Parts: a spring, a rubber pad, and a lever.'))(text), operationId: look.operationId }); },
  });
  const feed = (hands: TrackedHand[], dt = 66, mirror = false) => { clock += dt; stage.frame({ seq: ++seq, hands, receivedAt: clock }, { armed: true, mirror, sensitivity: 0.5 }, clock); };
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 66)); for (let i = 0; i <= n; i++) feed(make(i, n)); };
  return { stage, calls, feed, hold };
}

await provesAsync({ ...C, id: 'v6873.replica.expand_lifts_what_is_held', sourceRef: 'ReplicaStage.expandGesture → lift → replica + the moment (scan box, cue); nothing in hand is said and Expand is left to the Desk Lab' }, async () => {
  const { stage, calls } = rig();
  assert.equal(await stage.expandGesture({ mirror: false }), 'busy', 'no run, no lift'); assert.equal(calls.lift.length, 0);
  await stage.runStarted('desk', null);
  assert.equal(await stage.expandGesture({ mirror: true }), 'lifted');
  const s = stage.state(), rep = s.stage!;
  assert.deepEqual(calls.lift, ['desk']); assert.equal(calls.cue, 1, 'one quiet cue');
  assert.match(rep.front.dataUri, /^data:image\/png;base64,/); assert.equal(rep.back, null); assert.equal(s.expanded, false); assert.equal(s.shelf.length, 0);
  assert.ok(Math.abs(s.moment!.box.x - 0.7) < 1e-9, 'with the picture mirrored the scan line is where the object appears');
  assert.ok(Math.abs(rep.x - 0.8) < 1e-9 && Math.abs(rep.y - 0.4) < 1e-9, 'the copy peels off from where the object was');
  assert.equal(stage.lastLift!.found, true); assert.equal(stage.lastLift!.outcome, 'lifted'); assert.equal(JSON.stringify(stage.lastLift).includes('base64'), false, 'the lift numbers carry no picture');
  await tick(40); assert.equal(stage.state().moment, null, 'the moment ends');
  // Nothing in hand and nothing on the stage.
  const empty = rig({ lifts: { desk: () => miss() } });
  await empty.stage.runStarted('desk', null);
  assert.equal(await empty.stage.expandGesture({ mirror: false }), 'nothing');
  assert.equal(empty.stage.state().line, `${NOTHING_IN_HAND}.`); assert.equal(empty.stage.state().stage, null); assert.equal(empty.calls.cue, 0);
  // Stop: every copy goes.
  stage.clear(); assert.equal(stage.state().stage, null); assert.equal(stage.state().shelf.length, 0);
});

await provesAsync({ ...C, id: 'v6873.replica.hands_move_magnify_dock_and_dismiss', sourceRef: 'ReplicaStage.frame → ReplicaGestureTracker → position, loupe, shelf (up to three), dismiss; undock' }, async () => {
  const { stage, feed, hold } = rig();
  await stage.runStarted('desk', null);
  await stage.expandGesture({ mirror: false });
  const start = { ...stage.state().stage! };
  hold(() => [hand('fist')], 200);
  assert.equal(stage.state().stage!.x, start.x, 'a hand at rest moves nothing');
  hold((i, n) => [hand('pinch', 0.3 + 0.2 * i / n, 0.8)], 600);
  assert.ok(stage.state().stage!.x > start.x + 0.15, `pinch and drag moves the copy (${start.x} → ${stage.state().stage!.x})`);
  assert.equal(stage.state().mode, 'drag');
  hold(() => [hand('fist')], 300);
  hold(() => [hand('pinch', 0.5, 0.7)], 900);
  const loupe = stage.state().loupe;
  assert.ok(loupe && loupe.u >= 0 && loupe.u <= 1 && loupe.v >= 0 && loupe.v <= 1, 'pinch and hold opens the loupe over a point of the copy');
  hold(() => [hand('fist')], 300); assert.equal(stage.state().loupe, null, 'letting go closes it');
  stage.apply({ type: 'rotate', degrees: 12 }); assert.equal(stage.state().stage!.rotation, 12);
  stage.apply({ type: 'dock', side: 'right' });
  assert.equal(stage.state().stage, null); assert.equal(stage.state().shelf.length, 1);
  stage.undock(stage.state().shelf[0]!.id); assert.equal(stage.state().shelf.length, 0); assert.ok(stage.state().stage);
  stage.apply({ type: 'dismiss' }); assert.equal(stage.state().stage, null); assert.equal(stage.state().shelf.length, 0);
});

await provesAsync({ ...C, id: 'v6873.replica.second_lift_is_the_other_side', sourceRef: 'ReplicaStage.expandGesture pairing; flip; shelf limit' }, async () => {
  const { stage, calls } = rig();
  await stage.runStarted('desk', null);
  await stage.liftHeld({ mirror: false });
  stage.apply({ type: 'flip' });
  assert.match(stage.state().line ?? '', /lift again/, 'with one side only, flip says how to get the other');
  assert.equal(await stage.liftHeld({ mirror: false }), 'paired');
  const rep = stage.state().stage!;
  assert.ok(rep.back && rep.back.sha256 !== rep.front.sha256); assert.equal(rep.showing, 'back'); assert.equal(stage.state().shelf.length, 0, 'still one copy');
  stage.apply({ type: 'flip' }); assert.equal(stage.state().stage!.showing, 'front');
  stage.apply({ type: 'flip' }); assert.equal(stage.state().stage!.showing, 'back');
  // A copy with both sides stays whole: the next lift is a new copy and this one moves to the shelf.
  assert.equal(await stage.liftHeld({ mirror: false }), 'lifted');
  assert.equal(stage.state().shelf.length, 1); assert.equal(stage.state().shelf[0]!.id, rep.id); assert.equal(stage.state().stage!.back, null);
  // The shelf holds three. With it full and a whole copy on the stage, another lift is refused in one line; nothing is dropped.
  for (let i = 0; i < 2; i++) { await stage.liftHeld({ mirror: false }); await stage.liftHeld({ mirror: false }); }
  assert.equal(stage.state().shelf.length, SHELF_MAX);
  const before = calls.cue;
  assert.equal(await stage.liftHeld({ mirror: false }), 'paired'); assert.equal(calls.cue, before + 1);
  assert.equal(await stage.liftHeld({ mirror: false }), 'nothing');
  assert.match(stage.state().line ?? '', /shelf is full/i); assert.equal(stage.state().shelf.length, SHELF_MAX); assert.equal(calls.cue, before + 1);
});

await provesAsync({ ...C, id: 'v6873.replica.iphone_close_up_with_webcam_fallback', sourceRef: 'ReplicaStage.runStarted (warm standby or on demand) → expandGesture (iPhone still, else the desk webcam with one line) → inset only during a lift and while enlarged → clear releases' }, async () => {
  const a = rig();
  a.stage.runStarted('desk', { id: 'phone', label: 'Ty’s iPhone Camera' });
  assert.deepEqual(a.calls.standby, [], 'not before the run is tracking');
  a.feed([hand('fist')]); a.feed([hand('fist')]); await tick();
  assert.deepEqual(a.calls.standby, ['phone'], 'held ready from the first joints, once'); assert.equal(a.stage.state().closeUp!.standby, 'warm'); assert.equal(a.stage.state().inset, null, 'standby shows no picture');
  await a.stage.expandGesture({ mirror: true });
  assert.deepEqual(a.calls.lift, ['phone'], 'the still comes from the iPhone alone');
  assert.equal(a.stage.state().stage!.closeUp, true);
  assert.equal(a.stage.state().inset!.label, 'Ty’s iPhone Camera'); assert.match(a.stage.state().inset!.dataUri!, /^data:image\/png/);
  assert.equal(a.calls.lines.includes(GETTING_CLOSE_UP), false, 'a warm iPhone needs no waiting line');
  await tick(40); assert.equal(a.stage.state().inset, null, 'the inset goes when the lift is over');
  a.stage.clear(); assert.equal(a.calls.release, 1, 'Stop releases the close-up camera');
  // The iPhone finds nothing in hand: the desk webcam's own still, said in one line.
  const b = rig({ lifts: { phone: () => miss('continuity') } });
  await b.stage.runStarted('desk', { id: 'phone', label: 'iPhone' });
  assert.equal(await b.stage.expandGesture({ mirror: false }), 'lifted');
  assert.deepEqual(b.calls.lift, ['phone', 'desk']); assert.match(b.stage.state().line ?? '', /iPhone didn’t find anything in your hand, so this close-up is from the desk webcam\./);
  assert.equal(b.stage.state().inset, null); assert.equal(b.stage.lastLift!.fellBack, true);
  // Not connected: the same fallback, with its own line. And on demand: the waiting line while the iPhone starts.
  const c = rig({ lifts: { gone: () => ({ found: false, reason: 'camera-gone', message: 'That camera isn’t connected.' }) } });
  c.stage.runStarted('desk', { id: 'gone', label: 'iPhone' }); c.feed([hand('fist')]); await tick();
  assert.equal(c.stage.state().closeUp!.standby, 'on-demand'); assert.match(c.calls.lines.at(-1) ?? '', /isn’t connected, so close-ups come from the desk webcam/);
  assert.equal(await c.stage.expandGesture({ mirror: false }), 'lifted');
  assert.ok(c.calls.lines.includes(GETTING_CLOSE_UP)); assert.match(c.stage.state().line ?? '', /isn’t connected, so this close-up is from the desk webcam\./);
  const d = rig();
  await d.stage.runStarted('desk', { id: 'phone', label: 'iPhone' }, 'on-demand');
  assert.deepEqual(d.calls.standby, [], 'on demand holds nothing open');
  await d.stage.expandGesture({ mirror: false }); assert.ok(d.calls.lines.includes(GETTING_CLOSE_UP));
});

await provesAsync({ ...C, id: 'v6873.replica.tai_looks_only_when_it_is_enlarged', sourceRef: 'ReplicaStage: lift, move, rotate, loupe, flip, dock, undock → no look; expand → liftLook → look.ts showCapture/confirmLook (armed for exactly the question) → the turn takes it → answer beside the copy; collapse withdraws an armed look' }, async () => {
  const { stage, calls, hold } = rig();
  await stage.runStarted('desk', null);
  await stage.liftHeld({ mirror: false }); await stage.liftHeld({ mirror: false });   // front and back
  hold((i, n) => [hand('pinch', 0.3 + 0.2 * i / n)], 600); hold(() => [hand('fist')], 300); hold(() => [hand('pinch', 0.5, 0.7)], 900); hold(() => [hand('fist')], 300);
  stage.apply({ type: 'rotate', degrees: 30 }); stage.apply({ type: 'flip' }); stage.dock(); stage.undock(stage.state().shelf[0]!.id);
  assert.deepEqual(calls.look, [], 'lifting and handling a copy shows TAI nothing');
  assert.deepEqual(calls.asked, []); assert.equal(lookState().phase, 'idle'); assert.deepEqual(launcherCalls, []);
  // What the probes read: one numbers-and-flags record per lift and per gesture, and none for a look yet.
  const events = () => calls.records.map(r => r.event);
  assert.equal(events().filter(e => e === 'replica-lift').length, 2); assert.ok(events().includes('replica-gesture')); assert.equal(events().includes('replica-look'), false);
  assert.ok(calls.records.find(r => r.event === 'replica-gesture' && r.metrics.move === true) && calls.records.find(r => r.event === 'replica-gesture' && r.metrics.loupe === true));
  assert.equal(calls.records.filter(r => r.metrics.move === true).length, 1, 'one record for the whole drag, not one per frame');
  // Enlarge: with nothing in hand, Expand enlarges the copy on the stage, and that is when TAI looks. Once.
  const front = stage.state().stage!.front.sha256!;
  await stage.expand();
  assert.deepEqual(calls.look.slice(0, 1), [front], 'the side showing is the one he sees');
  assert.deepEqual(calls.asked, [FIRST_QUESTION]);
  assert.deepEqual(calls.records.find(r => r.event === 'replica-look')!.metrics, { sent: true, unavailable: false, expanded: true, first: true, asked: true });
  assert.ok(calls.records.every(r => Object.values(r.metrics).every(v => typeof v === 'number' || typeof v === 'boolean')), 'records carry numbers and flags only');
  let rep = stage.state().stage!;
  assert.equal(stage.state().expanded, true); assert.equal(rep.name, 'guitar capo'); assert.match(rep.notes ?? '', /clamps across the strings/);
  assert.deepEqual(rep.callouts.map(c => [c.kind, c.label]), [['part', 'spring'], ['part', 'rubber pad'], ['part', 'lever']]);
  // While it stays enlarged one more look waits for what Ty says next; it reaches TAI only with that turn.
  await tick(20); rep = stage.state().stage!;
  assert.deepEqual(rep.look, { phase: 'answered', listening: true }); assert.equal(calls.look.length, 2); assert.equal(lookState().phase, 'armed'); assert.equal(calls.asked.length, 1);
  const spoken = takeLook('read the label'); assert.ok(spoken, 'a spoken question takes it');
  finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: 'The label says KYSER.', operationId: spoken!.operationId });
  assert.match(stage.state().stage!.notes ?? '', /clamps across the strings[\s\S]*The label says KYSER\./, 'his next answer joins the notes');
  assert.equal(stage.state().stage!.name, 'guitar capo', 'the name stays');
  // A callout: TAI says more about that part.
  await tick(20);
  stage.sayMore(stage.state().stage!.callouts[0]!.id); await tick(20);
  assert.equal(calls.asked.at(-1), 'Tell me more about the spring on this object.');
  // Shrink: the look that was waiting is withdrawn, and nothing further is shown.
  await tick(20); assert.equal(lookState().phase, 'armed');
  const looks = calls.look.length;
  stage.collapse();
  assert.equal(lookState().phase, 'discarded'); assert.equal(takeLook('what is this'), null, 'a later turn carries no picture');
  assert.equal(stage.state().expanded, false); await tick(20); assert.equal(calls.look.length, looks);
  // Through the gesture: nothing in hand, a copy on the stage.
  const g = rig({ lifts: { desk: () => (g.calls.lift.length > 1 ? miss() : found()) } });
  await g.stage.runStarted('desk', null);
  assert.equal(await g.stage.expandGesture({ mirror: false }), 'lifted'); assert.equal(g.calls.look.length, 0);
  assert.equal(await g.stage.expandGesture({ mirror: false }), 'enlarged'); await tick(20);
  assert.equal(g.stage.state().expanded, true); assert.deepEqual(g.calls.asked, [FIRST_QUESTION]);
  g.stage.apply({ type: 'dismiss' }); assert.equal(g.stage.state().stage, null); assert.notEqual(lookState().phase, 'armed', 'pushing it away withdraws the look too');
  // No conversation, or one that can't see: nothing is sent, and the panel says why.
  for (const tai of ['none', 'This option has no model that can see images. Choose a Qwen option.']) {
    const n = rig({ tai });
    await n.stage.runStarted('desk', null); await n.stage.expandGesture({ mirror: false }); await n.stage.expand();
    assert.deepEqual(n.calls.look, []); const look = n.stage.state().stage!.look;
    assert.equal(look.phase, 'unavailable'); assert.match(look.phase === 'unavailable' ? look.detail : '', tai === 'none' ? /Start a conversation with TAI/ : /Choose a Qwen option/);
  }
});

await provesAsync({ ...C, id: 'v6873.replica.seam_for_keeping_objects', sourceRef: 'ReplicaStage.expandedReplica (bytes, name, notes) and addReplica (a kept object back on the stage, with its notes, no new look)' }, async () => {
  const { stage, calls } = rig();
  await stage.runStarted('desk', null);
  assert.equal(stage.expandedReplica(), null);
  await stage.liftHeld({ mirror: false }); await stage.liftHeld({ mirror: false });
  assert.equal(stage.expandedReplica(), null, 'only an enlarged copy can be kept');
  await stage.expand();
  const kept = stage.expandedReplica()!;
  assert.deepEqual([...kept.front.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]); assert.ok(kept.back && kept.back.length > 0); assert.equal(kept.name, 'guitar capo'); assert.match(kept.notes ?? '', /clamps/);
  stage.clear(); await stage.runStarted('desk', null);
  const looks = calls.look.length;
  const id = stage.addReplica({ front: kept.front, back: kept.back, name: kept.name, notes: kept.notes });
  const rep = stage.state().stage!;
  assert.equal(rep.id, id); assert.equal(rep.origin, 'kept'); assert.equal(rep.front.width, 48); assert.equal(rep.front.height, 32); assert.ok(rep.back);
  await stage.expand();
  assert.equal(calls.look.length, looks, 'a kept object comes back with its notes; TAI is not shown it again');
  assert.equal(stage.expandedReplica()!.notes, kept.notes);
});

await provesAsync({ ...C, id: 'v6873.replica.held_object_gets_a_border_and_a_raise_lifts_it', sourceRef: 'ReplicaStage.frame → LiftWatcher (grip held still → spot; hand grows → raise) → spotObject (box only) → state.spot (the border, following the hand) → liftHeld with the hand as aim' }, async () => {
  const { stage, calls, hold, feed } = rig({ spot: aim => aim.mode === 'held' ? { found: true, box: { x: 0.42, y: 0.3, w: 0.1, h: 0.12 }, ms: 300 } : { found: false, ms: 300 } });
  await stage.runStarted('desk', null);
  // A fist that only passes through is not looked at; held still for half a second it is, once.
  hold((i, n) => [hand('fist', 0.2 + 0.3 * i / n)], 400); assert.equal(calls.spots.length, 0, 'a moving hand is not looked at');
  hold(() => [hand('fist', 0.5)], 700); await tick();
  assert.equal(calls.spots.length, 1); assert.equal(calls.spots[0]!.mode, 'held');
  const box = calls.spots[0]!.focus; assert.ok(box.x < 0.5 && box.x + box.w > 0.5 - 0.06 && box.y < 0.8 && box.h > 0.1, 'the aim is where that hand is');
  assert.deepEqual(stage.state().spot && { mode: stage.state().spot!.mode, box: stage.state().spot!.box }, { mode: 'held', box: { x: 0.42, y: 0.3, w: 0.1, h: 0.12 } });
  assert.deepEqual(calls.lift, [], 'the border makes no picture and lifts nothing');
  assert.deepEqual(calls.records.find(r => r.event === 'replica-spot')!.metrics, { found: true, framed: false, ms: 300, boxWidth: 0.1, boxHeight: 0.12 });
  // The border follows the hand.
  hold((i, n) => [hand('fist', 0.5 + 0.06 * i / n)], 300);
  assert.ok(Math.abs(stage.state().spot!.box.x - 0.48) < 0.005, `the border moved with the hand: ${stage.state().spot!.box.x}`);
  // Raised toward the camera (the hand grows) and held: one lift, aimed at that hand.
  hold(() => [hand('fist', 0.56, 0.8, 1.25)], 400); await tick(20);
  assert.deepEqual(calls.lift, ['desk']); assert.equal(calls.aims[0]!.mode, 'held');
  assert.ok(stage.state().stage, 'the copy is on the stage'); assert.equal(stage.state().spot, null, 'the border goes when the copy lifts');
  assert.equal(calls.records.find(r => r.event === 'replica-lift')!.metrics.raised, true);
  hold(() => [hand('fist', 0.56, 0.8, 1.25)], 1500); await tick(20);
  assert.equal(calls.lift.length, 1, 'holding it up does not lift it again');
  // An empty grip: no border, and raising it lifts nothing.
  const empty = rig();
  await empty.stage.runStarted('desk', null);
  empty.hold(() => [hand('fist', 0.5)], 700); await tick(); empty.hold(() => [hand('fist', 0.5, 0.8, 1.3)], 500); await tick(20);
  assert.equal(empty.calls.spots.length, 1); assert.equal(empty.stage.state().spot, null); assert.deepEqual(empty.calls.lift, []);
  // The hand opens: the border goes. Mirrored, the border is drawn where the object appears.
  const m = rig({ spot: () => ({ found: true, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 }, ms: 200 }) });
  await m.stage.runStarted('desk', null);
  for (let i = 0; i < 12; i++) m.feed([hand('fist', 0.5)], 66, true);
  await tick();
  assert.equal(m.stage.state().spot!.box.x, 0.7);
  m.feed([], 66, true);
  assert.equal(m.stage.state().spot, null);
  // Raised but LocAI Senses no longer finds it: said, and nothing lifts.
  const lost = rig({ spot: () => ({ found: true, box: { x: 0.4, y: 0.3, w: 0.1, h: 0.1 }, ms: 200 }), lifts: { desk: () => miss() } });
  await lost.stage.runStarted('desk', null);
  lost.hold(() => [hand('fist', 0.5)], 700); await tick(); lost.hold(() => [hand('fist', 0.5, 0.8, 1.25)], 400); await tick(20);
  assert.equal(lost.stage.state().stage, null); assert.equal(lost.stage.state().line, LOST_SIGHT);
});

await provesAsync({ ...C, id: 'v6873.replica.expand_lifts_what_is_framed_or_enlarges_the_copy', sourceRef: 'ReplicaStage.expandGesture: hands at the gesture → framedAim → lift(mode framed, desk webcam); a copy on the stage is enlarged instead; no single object → nothing' }, async () => {
  const { stage, calls } = rig();
  await stage.runStarted('desk', { id: 'phone', label: 'iPhone' }, 'on-demand');
  const two = [hand('fist', 0.3, 0.6), hand('fist', 0.7, 0.6)];
  assert.equal(await stage.expandGesture({ mirror: false, hands: two, aspect: 16 / 9 }), 'lifted');
  assert.deepEqual(calls.lift, ['desk'], 'what is framed on the desk is taken by the desk webcam, not the iPhone');
  const aim = calls.aims[0]!; assert.equal(aim.mode, 'framed');
  assert.ok(aim.focus.x > 0.2 && aim.focus.x + aim.focus.w < 0.8 && aim.focus.w > 0.3 && aim.focus.h > 0.3, `between the two hands: ${JSON.stringify(aim.focus)}`);
  assert.equal(calls.records.find(r => r.event === 'replica-lift')!.metrics.framed, true);
  // A copy is on the stage: Expand enlarges it and asks for no still.
  assert.equal(await stage.expandGesture({ mirror: false, hands: two }), 'enlarged');
  assert.equal(calls.lift.length, 1); assert.equal(stage.state().expanded, true);
  // No single object between the hands: one line, and the Desk Lab enlarges the view as before.
  const none = rig({ lifts: { desk: () => ({ ...miss(), reason: 'no-clear-object' }) } });
  await none.stage.runStarted('desk', null);
  assert.equal(await none.stage.expandGesture({ mirror: false, hands: two }), 'nothing');
  assert.equal(none.stage.state().line, `${NOTHING_FRAMED}.`); assert.equal(none.calls.records.at(-1)!.metrics.noClearObject, true);
  assert.equal(await none.stage.expandGesture({ mirror: false, hands: [hand('fist')] }), 'nothing', 'one hand frames nothing');
  assert.equal(none.calls.lift.length, 1);
});

await provesAsync({ ...C, id: 'v6873.replica.a_waiting_look_goes_only_with_words_about_the_object', sourceRef: 'ReplicaStage.ask(null) → confirmLook({ accept: asksAboutTheObject }) → look.lookFor/takeLook' }, async () => {
  for (const yes of ['What is this?', 'what am I holding', 'Read the label', 'can you read the text on it?', "what's that", 'What does the label say?']) assert.equal(asksAboutTheObject(yes), true, yes);
  for (const no of ['What time is it?', 'Remind me to call Sam at five', 'Play some music', 'How is the weather today?']) assert.equal(asksAboutTheObject(no), false, no);
  const { stage } = rig();
  await stage.runStarted('desk', null);
  await stage.liftHeld({ mirror: false }); await stage.expand(); await tick(20);
  const look = stage.state().stage!.look;
  assert.deepEqual(look, { phase: 'answered', listening: true }); assert.equal(lookState().phase, 'armed');
  assert.equal(takeLook('What time is it?'), null, 'an unrelated question carries no picture'); assert.equal(lookState().phase, 'armed', 'and the look still waits');
  assert.ok(takeLook('what am I holding?'), 'a question about the object takes it');
});

proves({ ...C, id: 'v6873.replica.name_and_parts_from_tais_answer', sourceRef: 'replicaStage.readAnswer' }, () => {
  assert.deepEqual(readAnswer('This is a guitar capo. It clamps the strings. Parts: a spring, a rubber pad and a lever.'), { name: 'guitar capo', parts: ['spring', 'rubber pad', 'lever'] });
  assert.deepEqual(readAnswer("It's a blue ceramic mug with a chipped handle."), { name: 'blue ceramic mug', parts: [] });
  assert.equal(readAnswer("I'm not sure what this is; the picture is too dark to tell what the object could possibly be.").name, null, 'no name is better than a wrong one');
  assert.equal(readAnswer('Not sure. It may be a tool.').name, null);
  assert.deepEqual(readAnswer(''), { name: null, parts: [] });
});

finishEvidenceSuite('v6.8.7.3 D7 — the replicator: lift, handle, two cameras, and TAI looking only at an enlarged copy');
