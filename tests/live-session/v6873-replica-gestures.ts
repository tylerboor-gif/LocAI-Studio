// v6.8.7.3 D6 — the replica handled like a real object: close a hand over it to grab it (pinch or fist), open to drop,
// twist to turn, both hands to turn and resize, release at a side edge to shelve, a fast open-hand shove to let it go.
// The production tracker over synthetic hand joints with a controlled clock. The fixes under test are the owner's desk
// failures: lost or unclear frames no longer end a gesture, nothing reads the hand's apparent size, a resting second
// hand changes nothing, and a hand that arrives already closed does not drag the copy.
import '../support/setup';
import assert from 'node:assert/strict';
import { ReplicaGestureTracker, GRACE_MS, HOVER_MS, ROLL_FLOOR, ROLL_SETTLE_MS, FLIP_GAP_MS, type ReplicaEvent, type ReplicaReading, type HandsFrame } from '../../src/utils/tai/senses/replicaGestures';
import { handShape } from '../../src/utils/tai/senses/handShape';
import { shelfSlot } from '../../src/utils/tai/senses/replicaShelf';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const A = 16 / 9;
type Shape = 'open' | 'pinch' | 'fist' | 'point' | 'rest';
/** A synthetic hand with its palm centre at (x, y), fingers up the picture. `deg` turns it about the palm (true angle
 *  on a 16:9 frame); `scale` makes it look bigger (nearer the camera, or a tilted wrist). `roll` is the wrist rolled
 *  about the palm's long axis, as the camera sees it: the across-the-palm offsets times `roll` (1 = the back of the hand
 *  square to the camera, 0 = edge-on, −1 = rolled over, palm up). */
function hand(shape: Shape, x = 0.5, y = 0.5, o: { deg?: number; scale?: number; confidence?: number; roll?: number } = {}): TrackedHand {
  const k = o.scale ?? 1, a = (o.deg ?? 0) * Math.PI / 180, q = o.roll ?? 1;
  const at = (dx: number, dy: number): [number, number, number] => {
    const hx = dx * A * k * q, hy = (dy + 0.12) * k;   // offsets from the wrist → from the palm centre, in frame-height units
    return [x + (hx * Math.cos(a) - hy * Math.sin(a)) / A, y + hx * Math.sin(a) + hy * Math.cos(a), 0.95];
  };
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'open' || ((shape === 'pinch' || shape === 'point') && f === 'index') || (shape === 'rest' && f !== 'little');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16);
    joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? (shape === 'rest' ? -0.3 : -0.37) : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = at(-0.15, -0.18);
  if (shape === 'pinch') joints.thumbTip = at(-0.0625, -0.36);   // the thumb tip meets the index tip
  return { chirality: 'right', confidence: o.confidence ?? 0.95, joints };
}
const unclear = (h: TrackedHand): TrackedHand => ({ ...h, confidence: 0.1 });

type Copy = { x: number; y: number; r: number };
function rig(o: { copy?: Copy | null; mirror?: boolean; away?: { x: number; y: number }; shelf?: number } = {}) {
  const t = new ReplicaGestureTracker(); let now = 1000, seq = 0; const all: ReplicaEvent[] = [];
  const copy = { ...(o.copy ?? { x: 0.5, y: 0.5, r: 0.15 }) }; let onStage = o.copy !== null, shelf = o.shelf ?? 0;
  let last: ReplicaReading = { events: [], mode: 'free', cursor: null, hold: { pinch: { held: 0, missed: 0 }, fist: { held: 0, missed: 0 } } };
  /** One frame. The stage is simulated: the copy follows the moves. `stale` delivers a frame received long ago. */
  const feed = (hands: TrackedHand[], dt = 66, x: { active?: boolean; stale?: boolean } = {}) => {
    now += dt;
    const f: HandsFrame = { seq: ++seq, hands, receivedAt: x.stale ? now - 900 : now };
    last = t.update(f, { active: x.active ?? true, mirror: o.mirror ?? false, sensitivity: 0.5, copy: onStage ? copy : null, away: o.away, shelf }, now);
    for (const e of last.events) {
      all.push(e);
      if (e.type === 'move') { copy.x += e.dx; copy.y += e.dy; }
      // as the stage does: the shelf copy comes back under the hand (the one on the stage, if any, swaps to the shelf)
      if (e.type === 'unshelve') { if (!onStage) shelf--; onStage = true; copy.x = e.x; copy.y = e.y; }
    }
    return last;
  };
  /** Hold a pose for about `ms`, optionally travelling (i goes 0 → n). */
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 66)); for (let i = 1; i <= n; i++) feed(make(i, n)); return last; };
  const sum = (type: 'move' | 'rotate') => all.filter(e => e.type === type)
    .reduce((s, e) => ({ dx: s.dx + (e.type === 'move' ? e.dx : 0), dy: s.dy + (e.type === 'move' ? e.dy : 0), degrees: s.degrees + (e.type === 'rotate' ? e.degrees : 0) }), { dx: 0, dy: 0, degrees: 0 });
  const scaled = () => (all.filter(e => e.type === 'scale') as Array<{ factor: number }>).reduce((p, e) => p * e.factor, 1);
  return { feed, hold, all, copy, sum, scaled, last: () => last, of: (type: ReplicaEvent['type']) => all.filter(e => e.type === type), shelf: () => shelf, onStage: () => onStage };
}
/** Open over the copy, then close: a pinch closes with the fingertips on it (palm below), a fist with the palm on it. */
function grabbed(shape: 'pinch' | 'fist', r = rig(), x = 0.5) {
  const py = shape === 'pinch' ? 0.75 : 0.5;
  r.hold(() => [hand('open', x, py)], 200);
  r.hold(() => [hand(shape, x, py)], 200);
  return r;
}

proves({ ...C, id: 'v6873.d6.hand_shape_reads_one_frame', sourceRef: 'handShape: open, pinch, fist, point; grip; wrist angle; null when unclear' }, () => {
  assert.equal(handShape(hand('open'))!.kind, 'open'); assert.equal(handShape(hand('pinch'))!.kind, 'pinch');
  assert.equal(handShape(hand('fist'))!.kind, 'fist'); assert.equal(handShape(hand('point'))!.kind, 'point');
  assert.equal(handShape(hand('rest'))!.closed, false);
  assert.equal(handShape(unclear(hand('fist'))), null);
  const fist = handShape(hand('fist', 0.4, 0.6))!; assert.ok(Math.abs(fist.palm.x - 0.4) < 1e-6 && Math.abs(fist.palm.y - 0.6) < 1e-6); assert.deepEqual(fist.grip, fist.palm);
  const pinch = handShape(hand('pinch', 0.5, 0.75))!; assert.ok(Math.hypot(pinch.grip.x - 0.4425, pinch.grip.y - 0.505) < 0.01, 'a pinch holds at the fingertips');
  for (const shape of ['open', 'pinch', 'fist'] as const) for (const deg of [-35, 35]) for (const scale of [0.7, 1.4]) {
    const s = handShape(hand(shape, 0.5, 0.5, { deg, scale }))!;
    assert.equal(s.kind, shape, `${shape} turned ${deg}° at ${scale}×`);
    assert.ok(Math.abs(s.angle - handShape(hand(shape))!.angle - deg) < 0.5, 'the angle follows the wrist');
  }
});

proves({ ...C, id: 'v6873.d6.a_hand_at_rest_does_nothing', sourceRef: 'ReplicaGestureTracker: still hands (open, fist, pinch, rest, two hands), with tremor, emit nothing' }, () => {
  for (const shape of ['open', 'fist', 'pinch', 'rest', 'point'] as const) {
    const r = rig();
    r.hold(() => [hand(shape, 0.5, 0.5)], 3000);
    r.hold(i => [hand(shape, 0.5 + (i % 2) * 0.004, 0.5 + (i % 3) * 0.003)], 3000);
    assert.deepEqual(r.all, [], `a ${shape} hand at rest`);
  }
  const two = rig(); two.hold(() => [hand('open', 0.3), hand('open', 0.7)], 3000); assert.deepEqual(two.all, []);
});

proves({ ...C, id: 'v6873.d6.open_hand_over_the_copy_hovers', sourceRef: 'ReplicaGestureTracker: open palm within copy.r for HOVER_MS → mode hover; cursor shows the hand' }, () => {
  const r = rig();
  assert.equal(r.feed([hand('open', 0.9, 0.5)]).mode, 'free', 'an open hand away from the copy');
  assert.equal(r.feed([hand('open', 0.52, 0.5)]).mode, 'free', 'not at once');
  assert.equal(r.feed([hand('open', 0.52, 0.5)], 66).mode, 'free');
  assert.equal(r.feed([hand('open', 0.52, 0.5)], HOVER_MS - 66).mode, 'hover', `after ${HOVER_MS} ms`);
  assert.deepEqual(r.last().cursor && { ...r.last().cursor!, x: Math.round(r.last().cursor!.x * 100) / 100 }, { x: 0.52, y: 0.5, shape: 'open' });
  assert.equal(r.feed([]).cursor, null, 'no hand, no cursor');
  assert.deepEqual(r.all, []);
});

proves({ ...C, id: 'v6873.d6.closing_over_it_grabs_and_moves_one_to_one', sourceRef: 'ReplicaGestureTracker: pinch or fist closed over the copy → grab, then move deltas one to one; opening → drop' }, () => {
  for (const shape of ['pinch', 'fist'] as const) {
    const r = grabbed(shape), py = shape === 'pinch' ? 0.75 : 0.5;
    assert.deepEqual(r.all, [{ type: 'grab', shape }], `${shape}: one grab`); assert.equal(r.last().mode, 'grabbed');
    assert.equal(r.last().cursor?.shape, 'closed');
    r.hold((i, n) => [hand(shape, 0.5 + 0.2 * i / n, py - 0.1 * i / n)], 600);
    const m = r.sum('move');
    assert.ok(Math.abs(m.dx - 0.2) < 0.003 && Math.abs(m.dy + 0.1) < 0.003, `${shape}: one to one (${m.dx}, ${m.dy})`);
    r.hold(() => [hand('open', 0.7, py - 0.1)], 200);
    // v6.8.8 D2: the drop says how it let go (read open) and that its last definite reading was not closed
    assert.deepEqual(r.of('drop'), [{ type: 'drop', by: 'open', closed: false }], `${shape}: opening drops it`); assert.equal(r.of('dock').length, 0);
    assert.equal(r.last().mode, 'free');
    const before = r.all.length; r.hold(() => [hand('open', 0.7, py - 0.1)], 1000); assert.equal(r.all.length, before, 'it stays where it was put');
  }
});

proves({ ...C, id: 'v6873.d6.a_hand_that_arrives_closed_does_not_grab', sourceRef: 'ReplicaGestureTracker: a grab needs the hand seen not closed near the copy within CLOSE_WINDOW_MS' }, () => {
  const appears = rig(); appears.hold(() => [hand('fist', 0.5, 0.5)], 1500); appears.hold((i, n) => [hand('fist', 0.5 + 0.2 * i / n)], 600);
  assert.deepEqual(appears.all, [], 'a fist that appears on the copy');
  const carried = rig(); carried.hold((i, n) => [hand('fist', 0.1 + 0.4 * i / n)], 800); carried.hold((i, n) => [hand('fist', 0.5 - 0.2 * i / n)], 600);
  assert.deepEqual(carried.all, [], 'a closed hand carried in from the side');
  const far = rig(); far.hold(() => [hand('open', 0.9, 0.5)], 300); far.hold((i, n) => [hand('fist', 0.9 - 0.4 * i / n)], 400); far.hold(() => [hand('fist', 0.5)], 400);
  assert.deepEqual(far.all, [], 'a hand that closed far from the copy');
});

proves({ ...C, id: 'v6873.d6.twisting_the_wrist_turns_it', sourceRef: 'ReplicaGestureTracker: a held copy turns with handShape.angle, continuously; mirrored view flips the sign' }, () => {
  for (const mirror of [false, true]) {
    const r = grabbed('fist', rig({ mirror }));
    r.hold((i, n) => [hand('fist', 0.5, 0.5, { deg: 30 * i / n })], 600);
    const turns = r.of('rotate');
    assert.ok(turns.length >= 5, `continuous (${turns.length} steps)`);
    assert.ok(Math.abs(r.sum('rotate').degrees - (mirror ? -30 : 30)) <= 1.5, `about ${mirror ? -30 : 30}° (${r.sum('rotate').degrees})`);
    assert.equal(r.of('move').length, 0, 'turning in place does not move it'); assert.equal(r.of('drop').length, 0);
  }
});

proves({ ...C, id: 'v6873.d6.both_hands_turn_and_resize_it', sourceRef: 'ReplicaGestureTracker: both hands closed on it → turning: the line between the grips rotates and scales it; one hand opening falls back to a grab' }, () => {
  const pair = (shape: Shape | [Shape, Shape], deg: number, half = 0.15) => {
    const a = deg * Math.PI / 180, [s1, s2] = Array.isArray(shape) ? shape : [shape, shape];
    return [hand(s1, 0.5 - half * Math.cos(a) / A, 0.5 - half * Math.sin(a)), hand(s2, 0.5 + half * Math.cos(a) / A, 0.5 + half * Math.sin(a))];
  };
  const r = rig();
  r.hold(() => pair('open', 0), 200);
  r.hold(() => pair('fist', 0), 200);
  assert.equal(r.of('grab').length, 1); assert.equal(r.last().mode, 'turning', 'both closing together on it');
  r.hold((i, n) => pair('fist', 30 * i / n, 0.15 + 0.045 * i / n), 600);
  assert.ok(Math.abs(r.sum('rotate').degrees - 30) <= 1.5, `turned about 30° (${r.sum('rotate').degrees})`);
  assert.ok(Math.abs(r.scaled() - 1.3) <= 0.02, `resized about 1.3× (${r.scaled()})`);
  assert.ok(r.of('rotate').length >= 4 && r.of('scale').length >= 4, 'continuously');
  r.hold(() => pair(['fist', 'open'], 30, 0.195), 200);
  assert.equal(r.last().mode, 'grabbed', 'one hand opens: still held by the other'); assert.equal(r.of('drop').length, 0);
  r.hold(() => pair('open', 30, 0.195), 200);
  assert.equal(r.of('drop').length, 1, 'both open: dropped');
  // The second hand can join a grab already under way by closing near the copy.
  const join = grabbed('fist', rig(), 0.45);
  join.hold(() => [hand('fist', 0.45), hand('open', 0.68)], 200);
  assert.equal(join.last().mode, 'grabbed');
  join.hold(() => [hand('fist', 0.45), hand('fist', 0.68)], 200);
  assert.equal(join.last().mode, 'turning');
});

proves({ ...C, id: 'v6873.d6.released_at_a_side_edge_it_docks', sourceRef: 'ReplicaGestureTracker: drop with the grip within EDGE of a side → dock instead of drop' }, () => {
  for (const [to, side] of [[0.93, 'right'], [0.07, 'left']] as const) {
    const r = grabbed('fist');
    r.hold((i, n) => [hand('fist', 0.5 + (to - 0.5) * i / n)], 700);
    r.hold(() => [hand('open', to)], 200);
    assert.deepEqual(r.of('dock'), [{ type: 'dock', side }]); assert.equal(r.of('drop').length, 0);
  }
});

proves({ ...C, id: 'v6873.d6.a_fast_open_hand_shove_lets_it_go', sourceRef: 'ReplicaGestureTracker: open palm rests on the copy, then travels SHOVE_DISTANCE fast → dismiss push (along away) or swipe (sideways); toward the owner or off the copy: nothing' }, () => {
  const copy = { x: 0.5, y: 0.6, r: 0.15 };
  const shove = (dx: number, dy: number, from = { x: 0.5, y: 0.6 }, away?: { x: number; y: number }) => {
    const r = rig({ copy, away });
    r.hold(() => [hand('open', from.x, from.y)], 300);
    r.hold((i, n) => [hand('open', from.x + dx * i / n, from.y + dy * i / n)], 200);
    r.hold(() => [hand('open', from.x + dx, from.y + dy)], 800);
    return r.of('dismiss');
  };
  assert.deepEqual(shove(0, -0.25), [{ type: 'dismiss', how: 'push' }], 'away from you');
  assert.deepEqual(shove(0.25, 0), [{ type: 'dismiss', how: 'swipe' }], 'sideways');
  assert.deepEqual(shove(-0.25, 0), [{ type: 'dismiss', how: 'swipe' }]);
  assert.deepEqual(shove(0, 0.25), [], 'toward you: nothing');
  assert.deepEqual(shove(0, -0.25, { x: 0.85, y: 0.6 }), [], 'starting off the copy: nothing');
  // v6.8.8 D2: "away" comes from the hands seen (these point up the picture), not from the order the corners were
  // clicked: the corners' value is only the start, before any hand is seen
  assert.deepEqual(shove(0, -0.25, undefined, { x: 1, y: 0 }), [{ type: 'dismiss', how: 'push' }], 'the hands decide, not the corners');
  assert.deepEqual(shove(0.25, 0, undefined, { x: 1, y: 0 }), [{ type: 'dismiss', how: 'swipe' }], 'sideways to the hands is a swipe whatever the corners say');
  // Slowly is not a shove.
  const slow = rig({ copy }); slow.hold(() => [hand('open', 0.5, 0.6)], 300); slow.hold((i, n) => [hand('open', 0.5, 0.6 - 0.25 * i / n)], 1500);
  assert.equal(slow.of('dismiss').length, 0);
  // Never while held: a fast pull of a closed hand is a move.
  const held = grabbed('fist', rig({ copy: { x: 0.5, y: 0.5, r: 0.15 } }));
  held.hold((i, n) => [hand('fist', 0.5, 0.5 - 0.2 * i / n)], 200);
  assert.equal(held.of('dismiss').length, 0); assert.ok(held.of('move').length >= 2);
});

proves({ ...C, id: 'v6873.d6.lost_frames_do_not_end_a_grab', sourceRef: `ReplicaGestureTracker: up to GRACE_MS (${GRACE_MS} ms) of missing, unclear or stale hands keeps the grab, without a jump; longer drops it` }, () => {
  const r = grabbed('pinch');
  r.hold((i, n) => [hand('pinch', 0.5 + 0.1 * i / n, 0.75)], 300);
  const before = r.sum('move').dx;
  r.feed([], 50); r.feed([], 50); r.feed([], 50);
  assert.equal(r.last().mode, 'grabbed', 'no hand for a moment: still held');
  r.feed([hand('pinch', 0.7, 0.75)], 50);   // 200 ms later the hand is back, 0.1 further on
  assert.equal(r.of('drop').length, 0); assert.ok(Math.abs(r.sum('move').dx - before) < 1e-9, 'no jump when it comes back');
  r.hold((i, n) => [hand('pinch', 0.7 + 0.05 * i / n, 0.75)], 200);
  assert.ok(Math.abs(r.sum('move').dx - before - 0.05) < 0.003, 'and it carries on from where the hand is');
  r.feed([unclear(hand('pinch', 0.75, 0.75))], 50); r.feed([unclear(hand('pinch', 0.75, 0.75))], 50); r.feed([unclear(hand('pinch', 0.75, 0.75))], 50);
  r.feed([hand('pinch', 0.75, 0.75)], 50);
  r.feed([hand('pinch', 0.75, 0.75)], 50, { stale: true }); r.feed([hand('rest', 0.75, 0.75)], 50);
  r.feed([hand('pinch', 0.75, 0.75)], 50);
  assert.equal(r.of('drop').length, 0, 'unclear hands, a stale frame and an unreadable shape for 200 ms: still held'); assert.equal(r.last().mode, 'grabbed');
  // v6.8.8 D2: a holding hand not seen at all lets go only after HOLD_LOST_MS (1,200 ms; it was 300 ms)
  for (let i = 0; i < 6; i++) r.feed([], 50);
  assert.equal(r.of('drop').length, 0, '300 ms without the hand: still held');
  for (let i = 0; i < 18; i++) r.feed([], 50);
  assert.equal(r.of('drop').length, 0, '1,200 ms exactly: still held');
  r.feed([], 50);
  assert.deepEqual(r.of('drop'), [{ type: 'drop', by: 'lost', closed: true }], 'more than 1,200 ms without the hand lets it go (its last reading was closed)');
});

proves({ ...C, id: 'v6873.d6.apparent_size_triggers_nothing', sourceRef: 'ReplicaGestureTracker: no gesture compares a hand size across frames (the old push guessed depth from growth)' }, () => {
  const open = rig(); open.hold(() => [hand('open')], 300); open.hold((i, n) => [hand('open', 0.5, 0.5, { scale: 1 + 0.4 * i / n })], 400); open.hold(() => [hand('open', 0.5, 0.5, { scale: 1.4 })], 1000);
  assert.deepEqual(open.all, [], 'an open hand on the copy growing 40%');
  const held = grabbed('fist'); held.hold((i, n) => [hand('fist', 0.5, 0.5, { scale: 1 + 0.4 * i / n })], 400); held.hold((i, n) => [hand('fist', 0.5, 0.5, { scale: 1.4 - 0.4 * i / n })], 400);
  assert.deepEqual(held.all, [{ type: 'grab', shape: 'fist' }], 'a held fist growing and shrinking');
});

proves({ ...C, id: 'v6873.d6.hold_counters_compare_pinch_and_fist', sourceRef: 'ReplicaReading.hold: per shape, frames held while moving and frames bridged by the grace' }, () => {
  const p = grabbed('pinch');
  p.hold((i, n) => [hand('pinch', 0.5 + 0.2 * i / n, 0.75)], 600);
  const held = p.last().hold.pinch.held;
  assert.ok(held >= 8, `held while moving (${held})`);
  p.feed([], 60); p.feed([unclear(hand('pinch', 0.7, 0.75))], 60); p.feed([hand('rest', 0.7, 0.75)], 60); p.feed([hand('pinch', 0.7, 0.75)], 60);
  assert.deepEqual(p.last().hold, { pinch: { held, missed: 3 }, fist: { held: 0, missed: 0 } });
  const f = grabbed('fist');
  f.hold((i, n) => [hand('fist', 0.5 + 0.2 * i / n)], 400); f.feed([], 60); f.feed([], 60); f.feed([hand('fist', 0.7)], 60);
  assert.equal(f.last().hold.fist.missed, 2); assert.ok(f.last().hold.fist.held >= 5); assert.deepEqual(f.last().hold.pinch, { held: 0, missed: 0 });
});

proves({ ...C, id: 'v6873.d6.a_resting_second_hand_changes_nothing', sourceRef: 'ReplicaGestureTracker: the other hand may rest in view (Owner Checkpoint B: one-hand gestures counted 0 with both hands on the desk)' }, () => {
  for (const resting of ['open', 'fist', 'rest'] as const) {
    const still = rig({ copy: { x: 0.4, y: 0.5, r: 0.15 } }); still.hold(() => [hand(resting, 0.85, 0.5)], 3000);
    assert.deepEqual(still.all, [], `a ${resting} hand resting alone`);
    const r = rig({ copy: { x: 0.4, y: 0.5, r: 0.15 } });
    r.hold(() => [hand('open', 0.4), hand(resting, 0.85)], 200); r.hold(() => [hand('fist', 0.4), hand(resting, 0.85)], 200);
    r.hold((i, n) => [hand('fist', 0.4 - 0.15 * i / n), hand(resting, 0.85)], 600);
    assert.equal(r.of('grab').length, 1, `grab beside a resting ${resting} hand`); assert.equal(r.last().mode, 'grabbed');
    assert.ok(Math.abs(r.sum('move').dx + 0.15) < 0.003, 'moved one to one');
    assert.equal(r.of('rotate').length + r.of('scale').length + r.of('drop').length, 0);
  }
  // A fist resting right beside the copy, never opened, does not join in.
  const beside = rig(); beside.hold(() => [hand('fist', 0.75), hand('open', 0.45)], 300); beside.hold(() => [hand('fist', 0.75), hand('fist', 0.45)], 300);
  assert.equal(beside.last().mode, 'grabbed');
});

proves({ ...C, id: 'v6873.d6.inactive_and_bad_frames', sourceRef: 'ReplicaGestureTracker: active false clears and emits nothing; stale or replayed frames are not used' }, () => {
  const off = rig();
  for (let i = 0; i < 20; i++) off.feed([hand(i < 5 ? 'open' : 'fist', 0.5 + i * 0.01)], 66, { active: false });
  assert.deepEqual(off.all, []); assert.equal(off.last().mode, 'free'); assert.equal(off.last().cursor?.shape, 'closed');
  const t = new ReplicaGestureTracker(), out: ReplicaEvent[] = [], o = { active: true, mirror: false, sensitivity: 0.5, copy: { x: 0.5, y: 0.5, r: 0.15 } };
  for (let i = 0; i < 20; i++) out.push(...t.update({ seq: i + 1, hands: [hand(i < 5 ? 'open' : 'fist', 0.5 + i * 0.01)], receivedAt: 1000 + i * 66 }, o, 1000 + i * 66 + 900).events);
  assert.deepEqual(out, [], 'frames older than 450 ms are not used');
  for (let i = 0; i < 20; i++) out.push(...t.update({ seq: 5, hands: [hand(i < 5 ? 'open' : 'fist', 0.5 + i * 0.01)], receivedAt: 9000 + i * 66 }, o, 9000 + i * 66).events);
  assert.deepEqual(out, [], 'a replayed sequence number is not used');
});

proves({ ...C, id: 'v6873.d6.roll_reads_which_face_the_camera_sees', sourceRef: 'handShape.roll: cross(indexMCP − wrist, littleMCP − wrist) / palm², aspect-corrected; sign flips when the wrist rolls over; never the hand size' }, () => {
  const back = handShape(hand('fist'))!.roll!, up = handShape(hand('fist', 0.5, 0.5, { roll: -1 }))!.roll!;
  assert.ok(back > 0.5 && up < -0.5 && Math.abs(back + up) < 1e-9, `the two faces read opposite (${back}, ${up})`);
  assert.ok(Math.abs(handShape(hand('fist', 0.5, 0.5, { roll: 0.1 }))!.roll!) < ROLL_FLOOR, 'edge-on is under the floor');
  for (const scale of [0.6, 1.5]) for (const deg of [-40, 40]) assert.ok(Math.abs(handShape(hand('fist', 0.5, 0.5, { scale, deg }))!.roll! - back) < 1e-6, 'neither size nor an in-plane turn changes it');
  assert.equal(handShape(hand('fist', 0.5, 0.5, { roll: -1 }))!.kind, 'fist', 'a fist rolled over is still a fist');
});

/** A held fist that rolls: `from` → `to` over `ms`, the in-plane angle swinging `swing`° on the way (as it does on a real
 *  wrist), then holds `to` for `after` ms. */
const roll = (r: ReturnType<typeof rig>, from: number, to: number, ms = 330, after = 400, swing = 25) => {
  r.hold((i, n) => [hand('fist', 0.5, 0.5, { roll: from + (to - from) * i / n, deg: swing * Math.sin(Math.PI * i / n) })], ms);
  r.hold(() => [hand('fist', 0.5, 0.5, { roll: to })], after);
};

proves({ ...C, id: 'v6873.d6.rolling_the_holding_wrist_over_flips_it_once', sourceRef: `ReplicaGestureTracker: one holding hand whose face (handShape.roll sign) changes and holds ${ROLL_SETTLE_MS} ms → one flip; no rotate during the roll; at most one per ${FLIP_GAP_MS} ms` }, () => {
  const r = grabbed('fist');
  r.hold(() => [hand('fist')], 300);
  roll(r, 1, -1);
  assert.deepEqual(r.of('flip'), [{ type: 'flip' }], 'palm-down → palm-up: one flip');
  assert.equal(r.of('rotate').length, 0, 'the swing of the wrist during the roll turned nothing');
  assert.equal(r.of('drop').length, 0); assert.equal(r.last().mode, 'grabbed');
  roll(r, -1, 1);
  assert.equal(r.of('flip').length, 2, 'and back again: another flip'); assert.equal(r.of('rotate').length, 0);
  // A twist after the roll has settled still turns it.
  r.hold((i, n) => [hand('fist', 0.5, 0.5, { deg: 30 * i / n })], 600);
  assert.ok(Math.abs(r.sum('rotate').degrees - 30) <= 1.5, `turning works again afterwards (${r.sum('rotate').degrees})`);
  // A part roll that comes back without going edge-on: the twist made meanwhile was held back, not lost.
  const half = grabbed('fist'); half.hold(() => [hand('fist')], 300);
  half.hold((i, n) => [hand('fist', 0.5, 0.5, { roll: 1 - 0.5 * i / n, deg: 20 * i / n })], 300);
  half.hold((i, n) => [hand('fist', 0.5, 0.5, { roll: 0.5 + 0.5 * i / n, deg: 20 })], 300); half.hold(() => [hand('fist', 0.5, 0.5, { deg: 20 })], 300);
  assert.equal(half.of('flip').length, 0); assert.ok(Math.abs(half.sum('rotate').degrees - 20) <= 1.5, `the twist is kept (${half.sum('rotate').degrees})`);
  // Over and straight back: the second face change comes inside the gap, so it is one flip, not two.
  const quick = grabbed('fist'); quick.hold(() => [hand('fist')], 300);
  roll(quick, 1, -1, 130, 200, 0); roll(quick, -1, 1, 130, 200, 0);
  assert.equal(quick.of('flip').length, 1, `at most one flip per ${FLIP_GAP_MS} ms`);
  // The chirality label changing on the way does nothing: the hand is followed by where it is, not by its label.
  const label = grabbed('fist'); label.hold(() => [hand('fist')], 300);
  label.hold(i => [{ ...hand('fist', 0.5, 0.5, { roll: i < 3 ? 1 : -1 }), chirality: i % 2 ? 'left' : 'right' }], 600);
  assert.equal(label.of('flip').length, 1);
});

proves({ ...C, id: 'v6873.d6.wobble_edge_on_or_a_short_roll_does_not_flip', sourceRef: `ReplicaGestureTracker: |roll| < ROLL_FLOOR (${ROLL_FLOOR}) has no sign; a face held under ${ROLL_SETTLE_MS} ms does not count` }, () => {
  const wobble = grabbed('fist'); wobble.hold(() => [hand('fist')], 300);
  // (this test hand reads about 1.2 square to the camera, a real one about 0.7: ±0.1 here is within a few degrees of edge-on)
  wobble.hold(i => [hand('fist', 0.5, 0.5, { roll: i % 2 ? 0.1 : -0.1, deg: i % 2 ? 8 : -8 })], 1500);
  wobble.hold(() => [hand('fist', 0.5, 0.5, { roll: -0.1 })], 400);
  assert.equal(wobble.of('flip').length, 0, 'an edge-on hand wobbling'); assert.equal(wobble.of('rotate').length, 0, 'and it turns nothing either');
  wobble.hold(() => [hand('fist')], 400);
  assert.equal(wobble.of('flip').length, 0, 'back to the face it started on');
  const short = grabbed('fist'); short.hold(() => [hand('fist')], 300);
  short.feed([hand('fist', 0.5, 0.5, { roll: -1 })], 50); short.feed([hand('fist', 0.5, 0.5, { roll: -1 })], 50); short.feed([hand('fist', 0.5, 0.5, { roll: -1 })], 50);
  short.hold(() => [hand('fist')], 600);
  assert.equal(short.of('flip').length, 0, `rolled over for ${ROLL_SETTLE_MS - 50} ms and back`);
  // Never without a grab: an open or closed hand rolling over the copy, not holding it.
  for (const shape of ['open', 'fist'] as const) {
    const free = rig(); free.hold(() => [hand(shape)], 300); free.hold((i, n) => [hand(shape, 0.5, 0.5, { roll: 1 - 2 * i / n })], 400); free.hold(() => [hand(shape, 0.5, 0.5, { roll: -1 })], 400);
    assert.equal(free.of('flip').length, 0, `a ${shape} hand not holding it`);
  }
});

proves({ ...C, id: 'v6873.d6.no_flip_with_two_hands_and_lost_frames_still_flip_once', sourceRef: 'ReplicaGestureTracker: mode turning → no flip (and a roll then is not replayed later); a roll carried through the 250 ms grace flips once' }, () => {
  const pair = (rollA: number) => [hand('fist', 0.5 - 0.15 / A, 0.5, { roll: rollA }), hand('fist', 0.5 + 0.15 / A, 0.5)];
  const two = rig();
  two.hold(() => [hand('open', 0.5 - 0.15 / A), hand('open', 0.5 + 0.15 / A)], 200); two.hold(() => pair(1), 300);
  assert.equal(two.last().mode, 'turning');
  two.hold((i, n) => pair(1 - 2 * i / n), 330); two.hold(() => pair(-1), 600);
  assert.equal(two.of('flip').length, 0, 'two hands holding it: no flip');
  two.hold(() => [hand('fist', 0.5 - 0.15 / A, 0.5, { roll: -1 }), hand('open', 0.5 + 0.15 / A)], 400);
  assert.equal(two.last().mode, 'grabbed'); assert.equal(two.of('flip').length, 0, 'the roll made while turning is not played back when one hand lets go');
  // Lost frames in the middle of a roll: the grab and the roll both carry through.
  const lost = grabbed('fist'); lost.hold(() => [hand('fist')], 300);
  lost.feed([hand('fist', 0.5, 0.5, { roll: 0.6 })]);
  lost.feed([], 60); lost.feed([], 60); lost.feed([unclear(hand('fist', 0.5, 0.5, { roll: 0 }))], 60);   // back 246 ms later: inside the grace
  lost.hold(() => [hand('fist', 0.5, 0.5, { roll: -1 })], 400);
  assert.deepEqual([lost.of('flip').length, lost.of('drop').length, lost.last().mode], [1, 0, 'grabbed'], 'one flip, still held');
  lost.hold(() => [hand('fist', 0.5, 0.5, { roll: -1 })], 1000);
  assert.equal(lost.of('flip').length, 1, 'once');
});

proves({ ...C, id: 'v6873.d6.closing_a_hand_over_a_shelf_item_takes_it_back', sourceRef: 'ReplicaGestureTracker + replicaShelf: an open hand over a slot for HOVER_MS → shelfHover; closing there → unshelve {index, x, y}, already grabbed; a hand that arrives closed does not' }, () => {
  const s1 = shelfSlot(1), x = s1.x + s1.w / 2, y = s1.y + s1.h / 2;
  const r = rig({ copy: null, shelf: 2 });
  assert.equal(r.feed([hand('open', x, y)]).shelfHover, null, 'not at once');
  r.hold(() => [hand('open', x, y)], HOVER_MS + 50);
  assert.equal(r.last().shelfHover, 1, `an open hand over slot 1 for ${HOVER_MS} ms highlights it`);
  r.hold(() => [hand('fist', x, y)], 200);
  assert.equal(r.of('unshelve').length, 1); const e = r.of('unshelve')[0] as Extract<ReplicaEvent, { type: 'unshelve' }>;
  assert.deepEqual([e.index, e.shape, Math.round(e.x * 100) / 100, Math.round(e.y * 100) / 100], [1, 'fist', Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  assert.equal(r.last().mode, 'grabbed', 'it comes back held'); assert.equal(r.last().shelfHover, null);
  r.hold((i, n) => [hand('fist', x - 0.35 * i / n, y)], 600);
  assert.ok(Math.abs(r.copy.x - (x - 0.35)) < 0.005, `and moves with the hand (${r.copy.x})`);
  r.hold(() => [hand('open', x - 0.35, y)], 200);
  assert.equal(r.of('drop').length, 1, 'opening drops it on the stage'); assert.equal(r.of('dock').length, 0);
  // The swap case: a copy is already on the stage.
  const swap = rig({ shelf: 1 }), s0 = shelfSlot(0);
  swap.hold(() => [hand('open', s0.x + s0.w / 2, 0.49)], 200); swap.hold(() => [hand('pinch', s0.x + s0.w / 2, 0.49)], 200);
  assert.equal(swap.of('unshelve').length, 1, 'a pinch closed over slot 0 (its fingertips on it)'); assert.equal(swap.of('grab').length, 0);
  // A fist carried in already closed, or one closed beside the shelf, takes nothing.
  const carried = rig({ copy: null, shelf: 2 }); carried.hold((i, n) => [hand('fist', 0.5 + (x - 0.5) * i / n, y)], 600); carried.hold(() => [hand('fist', x, y)], 600);
  assert.equal(carried.of('unshelve').length, 0);
  const empty = rig({ copy: null, shelf: 1 }); empty.hold(() => [hand('open', x, y)], 300); empty.hold(() => [hand('fist', x, y)], 300);
  assert.deepEqual([empty.of('unshelve').length, empty.last().shelfHover], [0, null], 'slot 1 is empty with one copy on the shelf');
});

finishEvidenceSuite('v6.8.7.3 D6 — replica handling: grab, move, turn, resize, drop, dock, shove, flip by a wrist roll, take back from the shelf; lost frames survive; nothing reads hand size');
