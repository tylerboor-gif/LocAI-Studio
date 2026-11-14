// v6.8.7.3 D7 — the replica's hand gestures: pinch and drag, two-hand twist, pinch and hold (loupe), flick to the edge
// (dock), open-palm push (dismiss) and flip. The production tracker over synthetic hand joints with a controlled clock,
// in the same deterministic style as the five desk gestures. No gesture triggers on a hand at rest.
import '../support/setup';
import assert from 'node:assert/strict';
import { ReplicaGestureTracker, PINCH_HOLD_MS, type ReplicaEvent, type HandsFrame } from '../../src/utils/tai/senses/replicaGestures';
import { gestures, type TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Shape = 'pinch' | 'palm' | 'fist' | 'rest';
/** A synthetic hand: wrist at (x, y), fingers up the image. `scale` grows it (toward the camera); `turned` turns it over. */
function hand(shape: Shape, x = 0.5, y = 0.8, o: { scale?: number; turned?: boolean } = {}): TrackedHand {
  const k = o.scale ?? 1, side = o.turned ? -1 : 1, at = (dx: number, dy: number): [number, number, number] => [x + dx * k * side, y + dy * k, 0.95];
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'palm' || (shape === 'pinch' && f === 'index') || (shape === 'rest' && f !== 'little');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16);
    joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? (shape === 'rest' ? -0.3 : -0.37) : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = at(-0.15, -0.18);
  if (shape === 'pinch') joints.thumbTip = at(-0.0525 - 0.01, -0.36);   // thumb tip meets the index tip
  return { chirality: 'right', confidence: 0.95, joints };
}
function rig() {
  const t = new ReplicaGestureTracker(); let now = 1000, seq = 0; const all: ReplicaEvent[] = [];
  const feed = (hands: TrackedHand[], dt = 66, active = true) => { now += dt; const f: HandsFrame = { seq: ++seq, hands, receivedAt: now }; const r = t.update(f, { active, mirror: false, sensitivity: 0.5 }, now); all.push(...r.events); return r; };
  /** Hold a pose for `ms`, optionally travelling. */
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 66)); let last = feed(make(0, n)); for (let i = 1; i <= n; i++) last = feed(make(i, n)); return last; };
  return { feed, hold, all, of: (type: ReplicaEvent['type']) => all.filter(e => e.type === type) };
}

proves({ ...C, id: 'v6873.d7.synthetic_hands_are_what_they_claim', sourceRef: 'deskLab.gestures on the test hands' }, () => {
  assert.equal(gestures(hand('pinch')).pinch, true); assert.equal(gestures(hand('pinch'))['open-palm'], false);
  assert.equal(gestures(hand('palm'))['open-palm'], true); assert.equal(gestures(hand('palm')).pinch, false);
  assert.equal(gestures(hand('palm', 0.5, 0.8, { scale: 1.4 }))['open-palm'], true); assert.equal(gestures(hand('palm', 0.5, 0.8, { turned: true }))['open-palm'], true);
  assert.deepEqual(gestures(hand('fist')), { pinch: false, point: false, 'open-palm': false, 'middle-finger': false });
});

proves({ ...C, id: 'v6873.d7.pinch_and_drag_moves_it', sourceRef: 'ReplicaGestureTracker: one pinched hand that travels → move deltas' }, () => {
  const r = rig();
  r.hold(() => [hand('pinch', 0.4)], 200);
  assert.equal(r.all.length, 0, 'a pinch alone moves nothing');
  r.hold((i, n) => [hand('pinch', 0.4 + 0.2 * i / n, 0.8 - 0.1 * i / n)], 600);
  const moves = r.of('move') as Array<{ dx: number; dy: number }>;
  assert.ok(moves.length >= 3);
  assert.ok(Math.abs(moves.reduce((s, m) => s + m.dx, 0) - 0.2) < 0.02, 'the replica follows the hand sideways'); assert.ok(Math.abs(moves.reduce((s, m) => s + m.dy, 0) + 0.1) < 0.02, 'and up');
  r.hold(() => [hand('palm', 0.6, 0.7)], 150);
  assert.equal(r.of('dock').length, 0, 'released in the middle of the view: it stays where it was put'); assert.equal(r.of('loupe').length, 0);
});

proves({ ...C, id: 'v6873.d7.pinch_and_hold_is_the_loupe', sourceRef: 'ReplicaGestureTracker: a pinch held still PINCH_HOLD_MS → loupe on; follows; release → loupe off' }, () => {
  const r = rig();
  r.hold(() => [hand('pinch', 0.5)], PINCH_HOLD_MS - 150);
  assert.equal(r.of('loupe').length, 0, 'not before the hold');
  r.hold(() => [hand('pinch', 0.5)], 300);
  const on = r.of('loupe') as Array<{ on: boolean; x: number; y: number }>;
  assert.equal(on.length, 1); assert.equal(on[0]!.on, true);
  r.hold((i, n) => [hand('pinch', 0.5 + 0.05 * i / n)], 300);
  assert.ok(r.of('loupe').length >= 2, 'the loupe follows the pinch'); assert.equal(r.of('move').length, 0, 'and the replica does not move');
  r.feed([hand('palm', 0.55)]);
  assert.deepEqual((r.of('loupe').at(-1) as { on: boolean }).on, false, 'letting go closes it');
});

proves({ ...C, id: 'v6873.d7.two_hand_twist_rotates_it', sourceRef: 'ReplicaGestureTracker: two pinched hands; the line between them turns → rotate degrees' }, () => {
  const r = rig(), R = 0.15;
  const pair = (deg: number, gap = R) => { const a = deg * Math.PI / 180; return [hand('pinch', 0.5 - gap * Math.cos(a), 0.75 - gap * Math.sin(a)), hand('pinch', 0.5 + gap * Math.cos(a), 0.75 + gap * Math.sin(a))]; };
  r.hold(() => pair(0), 200);
  assert.equal(r.of('rotate').length, 0, 'two still pinches rotate nothing');
  r.hold((i, n) => pair(30 * i / n), 600);
  const turned = (r.of('rotate') as Array<{ degrees: number }>).reduce((s, e) => s + e.degrees, 0);
  assert.ok(Math.abs(turned - 30) <= 4, `about 30 degrees (${turned})`);
  // Pulling the pinches apart is not a twist.
  const before = r.of('rotate').length;
  r.hold((i, n) => pair(30, R + 0.12 * i / n), 400);
  assert.equal(r.of('rotate').length, before); assert.equal(r.of('move').length, 0);
});

proves({ ...C, id: 'v6873.d7.flick_to_the_edge_docks_it', sourceRef: 'ReplicaGestureTracker.endPinch: a drag released near a side edge, or released moving fast outward → dock' }, () => {
  const edge = rig();
  edge.hold(() => [hand('pinch', 0.7)], 200); edge.hold((i, n) => [hand('pinch', 0.7 + 0.29 * i / n)], 700); edge.feed([hand('palm', 0.94)]);
  assert.deepEqual(edge.of('dock'), [{ type: 'dock', side: 'right' }]);
  const flick = rig();
  flick.hold(() => [hand('pinch', 0.6)], 200); flick.hold((i, n) => [hand('pinch', 0.6 - 0.3 * i / n)], 200); flick.feed([]);
  assert.deepEqual(flick.of('dock'), [{ type: 'dock', side: 'left' }], 'a fast flick outward docks it from mid-view');
  // Tracking lost mid-drag is not a release.
  const lost = rig();
  lost.hold(() => [hand('pinch', 0.7)], 200); lost.hold((i, n) => [hand('pinch', 0.7 + 0.24 * i / n)], 500); lost.feed([{ ...hand('pinch', 0.95), confidence: 0.1 }]);
  assert.equal(lost.of('dock').length, 0, 'an unclear hand docks nothing');
});

proves({ ...C, id: 'v6873.d7.open_palm_push_dismisses_and_flip_turns_it', sourceRef: 'ReplicaGestureTracker: palm growing toward the camera → dismiss; knuckle line reversing in place → flip' }, () => {
  const push = rig();
  push.hold(() => [hand('palm', 0.5)], 130); push.hold((i, n) => [hand('palm', 0.5, 0.8, { scale: 1 + 0.4 * i / n })], 400);
  assert.deepEqual(push.of('dismiss'), [{ type: 'dismiss' }]);
  push.hold(() => [hand('palm', 0.5, 0.8, { scale: 1.4 })], 1500);
  assert.equal(push.of('dismiss').length, 1, 'held there, it does not fire again');
  // A sideways swipe is the desk gesture, not a push.
  const swipe = rig();
  swipe.hold((i, n) => [hand('palm', 0.3 + 0.4 * i / n, 0.8, { scale: 1 + 0.3 * i / n })], 500);
  assert.equal(swipe.of('dismiss').length, 0);
  const flip = rig();
  flip.hold(() => [hand('palm', 0.5)], 200); flip.hold(() => [hand('palm', 0.5, 0.8, { turned: true })], 300);
  assert.deepEqual(flip.of('flip'), [{ type: 'flip' }]);
  flip.hold(() => [hand('palm', 0.5, 0.8, { turned: true })], 1500);
  assert.equal(flip.of('flip').length, 1);
});

proves({ ...C, id: 'v6873.d7.the_other_hand_may_rest_in_view', sourceRef: 'ReplicaGestureTracker: the acting hand is the one that pinches, pushes or turns (Owner Checkpoint B: one-hand gestures counted 0 with both hands on the desk)' }, () => {
  const resting = (shape: Shape = 'rest') => hand(shape, 0.85, 0.85);
  const move = rig();
  move.hold(() => [hand('pinch', 0.4), resting()], 200);
  move.hold((i, n) => [hand('pinch', 0.4 + 0.2 * i / n), resting()], 600);
  assert.ok(move.of('move').length >= 3, 'pinch and drag with the other hand at rest in view');
  assert.ok(Math.abs((move.of('move') as Array<{ dx: number }>).reduce((s, m) => s + m.dx, 0) - 0.2) < 0.02);
  const loupe = rig();
  loupe.hold(() => [resting('palm'), hand('pinch', 0.4)], PINCH_HOLD_MS + 300);
  assert.equal(loupe.of('loupe').length >= 1, true, 'pinch and hold with a flat hand resting beside it');
  // Two open palms: the one that comes toward the camera lets the copy go; the resting one does nothing.
  const push = rig();
  push.hold(() => [hand('palm', 0.3), resting('palm')], 200);
  push.hold((i, n) => [hand('palm', 0.3, 0.8, { scale: 1 + 0.4 * i / n }), resting('palm')], 450);
  assert.deepEqual(push.of('dismiss'), [{ type: 'dismiss' }]);
  const flip = rig();
  flip.hold(() => [hand('palm', 0.3), resting('palm')], 200); flip.hold(() => [hand('palm', 0.3, 0.8, { turned: true }), resting('palm')], 300);
  assert.deepEqual(flip.of('flip'), [{ type: 'flip' }]);
  const still = rig(); still.hold(() => [hand('palm', 0.3), resting('palm')], 5000); assert.deepEqual(still.all, [], 'two palms at rest');
});

proves({ ...C, id: 'v6873.d7.a_pinch_has_to_start_on_the_copy', sourceRef: 'ReplicaGestureTracker.update `copy`: a pinch away from the copy (a hand holding something small) does not drag it; one that starts on it does, and keeps it when it travels off' }, () => {
  const t = new ReplicaGestureTracker(); let now = 1000, seq = 0; const all: ReplicaEvent[] = [];
  const copy = { x: 0.2, y: 0.4, r: 0.2 };
  const feed = (hands: TrackedHand[]) => { now += 66; all.push(...t.update({ seq: ++seq, hands, receivedAt: now }, { active: true, mirror: false, sensitivity: 0.5, copy }, now).events); };
  // The pinch point of hand('pinch', x, 0.8) is about (x - 0.06, 0.44).
  for (let i = 0; i <= 12; i++) feed([hand('pinch', 0.7 + 0.015 * i)]);
  assert.deepEqual(all, [], 'a pinch that starts away from the copy moves nothing');
  feed([hand('fist', 0.7)]); feed([hand('fist', 0.7)]);
  for (let i = 0; i <= 3; i++) feed([hand('pinch', 0.26)]);
  for (let i = 0; i <= 12; i++) feed([hand('pinch', 0.26 + 0.04 * i)]);
  assert.ok(all.filter(e => e.type === 'move').length >= 5, 'a pinch that starts on the copy drags it, also once it has left where the copy was');
});

proves({ ...C, id: 'v6873.d7.nothing_triggers_on_a_hand_at_rest', sourceRef: 'ReplicaGestureTracker: rest, fists, still palms, stale or replayed frames, inactive' }, () => {
  for (const shape of ['rest', 'fist', 'palm'] as const) {
    const r = rig();
    r.hold(() => [hand(shape, 0.5)], 4000);
    r.hold((i) => [hand(shape, 0.5 + (i % 2) * 0.004, 0.8 + (i % 3) * 0.003)], 3000);   // the small tremor of a resting hand
    assert.deepEqual(r.all, [], `a ${shape} hand at rest`);
  }
  const two = rig(); two.hold(() => [hand('palm', 0.3), hand('palm', 0.7)], 3000); assert.deepEqual(two.all, [], 'two resting palms');
  // Not active (no replica on the stage, or gestures off): nothing.
  const off = rig(); for (let i = 0; i < 20; i++) off.feed([hand('pinch', 0.4 + i * 0.02)], 66, false); assert.deepEqual(off.all, []);
  // Stale and replayed frames are refused, as for the desk gestures.
  const t = new ReplicaGestureTracker(); const out: ReplicaEvent[] = [];
  for (let i = 0; i < 20; i++) out.push(...t.update({ seq: i + 1, hands: [hand('pinch', 0.3 + i * 0.02)], receivedAt: 1000 + i * 66 }, { active: true, mirror: false, sensitivity: 0.5 }, 1000 + i * 66 + 900).events);
  assert.deepEqual(out, [], 'frames older than 450 ms move nothing');
  for (let i = 0; i < 20; i++) out.push(...t.update({ seq: 5, hands: [hand('pinch', 0.3 + i * 0.02)], receivedAt: 9000 + i * 66 }, { active: true, mirror: false, sensitivity: 0.5 }, 9000 + i * 66).events);
  assert.deepEqual(out, [], 'a replayed sequence number moves nothing');
});

finishEvidenceSuite('v6.8.7.3 D7 — replica gestures: move, rotate, loupe, dock, dismiss, flip; nothing on a hand at rest');
