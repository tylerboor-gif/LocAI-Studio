// v6.8.8 D2 — handling a copy (senses/replicaGestures.ts, replicaStage.ts) and what a capture's try reports
// (deskWatch.ts), off the Mac. The causes, from Checkpoint D1R on 0b8d67c7:
//   B. a held copy was let go when the holding hand had not been read CLOSED for 250 ms: an unclear frame counted as an
//      open hand. Now only an open hand lets go; a hand not seen at all lets go after HOLD_LOST_MS;
//   C. "away from you" came from the order the desk's corners were clicked. Now from the hands; every open-hand move off
//      the copy is reported; the shove survives frames not read open up to GRACE_MS;
//   D. after a capture ends the hand that held the real object could grab, move or shove the new copy;
//   item 1f: a try refused because nothing at the hand was new says so, not "I mostly saw your hand".
import '../support/setup';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ReplicaGestureTracker, DROP_SETTLE_MS, GRACE_MS, HOLD_LOST_MS, SHOVE_MOVE_MIN, AWAY_TAU_MS, HOLD_OFF_GONE_MS, type ReplicaEvent, type ReplicaReading, type ShoveTry } from '../../src/utils/tai/senses/replicaGestures';
import { ReplicaStage, SIDE_REASON_LINES, type ReplicaStageDeps } from '../../src/utils/tai/senses/replicaStage';
import { DeskWatch } from '../../src/utils/tai/senses/deskWatch';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { resetLookForTests } from '../../src/utils/tai/senses/look';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

setNativeTransportForTests((async () => Response.json({ ok: true })) as typeof fetch);
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const A = 16 / 9;
type Shape = 'open' | 'pinch' | 'fist' | 'point' | 'other';
/** A synthetic hand, palm centre at (x, y), fingers up the picture; `down` turns it so the fingers point down the picture
 *  (a camera that faces the owner: his body at the top, his hands reaching down). */
function hand(shape: Shape, x = 0.5, y = 0.5, o: { down?: boolean } = {}): TrackedHand {
  const s = o.down ? -1 : 1;
  const at = (dx: number, dy: number): [number, number, number] => [x + s * dx, y + s * (dy + 0.12), 0.95];
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035 / A, up = shape === 'open' || ((shape === 'pinch' || shape === 'point') && f === 'index') || (shape === 'other' && f === 'middle');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16);
    joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05 / A, -0.05); joints.thumbMP = at(-0.09 / A, -0.1); joints.thumbIP = at(-0.12 / A, -0.14); joints.thumbTip = at(-0.15 / A, -0.18);
  if (shape === 'pinch') joints.thumbTip = at(-0.0625 / A, -0.36);
  return { chirality: 'right', confidence: 0.95, joints };
}

function rig(o: { copy?: { x: number; y: number; r: number }; away?: { x: number; y: number } } = {}) {
  const t = new ReplicaGestureTracker(); let now = 1000, seq = 0; const all: ReplicaEvent[] = [], shoves: ShoveTry[] = [];
  const copy = { ...(o.copy ?? { x: 0.5, y: 0.5, r: 0.15 }) };
  let last!: ReplicaReading;
  const feed = (hands: TrackedHand[], dt = 66) => {
    now += dt;
    last = t.update({ seq: ++seq, hands, receivedAt: now }, { active: true, mirror: false, sensitivity: 0.5, copy, away: o.away }, now);
    for (const e of last.events) { all.push(e); if (e.type === 'move') { copy.x += e.dx; copy.y += e.dy; } }
    shoves.push(...last.shoves);
    return last;
  };
  const hold = (make: (i: number, n: number) => TrackedHand[], ms: number) => { const n = Math.max(1, Math.round(ms / 66)); for (let i = 1; i <= n; i++) feed(make(i, n)); return last; };
  const of = <T extends ReplicaEvent['type']>(type: T) => all.filter(e => e.type === type);
  return { t, feed, hold, of, all, shoves, copy, last: () => last };
}
const grabbed = (shape: 'pinch' | 'fist', r = rig()) => { r.hold(() => [hand('open', 0.5, 0.5)], 200); r.hold(() => [hand(shape, 0.5, 0.5)], 200); assert.equal(r.of('grab').length, 1, 'grabbed'); return r; };

proves({ ...C, id: 'v688.d2.unclear_frames_never_let_a_held_copy_go_only_an_open_hand_does', sourceRef: `ReplicaGestureTracker.holding: 'open' for DROP_SETTLE_MS (${DROP_SETTLE_MS} ms) lets go; 'other', 'point' or not tracked never by itself; unseen over HOLD_LOST_MS (${HOLD_LOST_MS} ms) lets go` }, () => {
  assert.equal(HOLD_LOST_MS, 1200, 'the first value');
  const r = grabbed('fist');
  // a second of frames read 'other' (an unreadable shape: here the middle finger alone) and pointing, with the hand moving: still held, and the copy follows the palm
  const x0 = r.copy.x;
  r.hold((i, n) => [hand(i % 2 ? 'other' : 'point', 0.5 + 0.1 * i / n, 0.5)], 1000);
  assert.deepEqual([r.of('drop').length, r.last().mode], [0, 'grabbed'], 'other and point for a second: still held (before: 250 ms not read closed let it go)');
  assert.ok(Math.abs(r.copy.x - x0 - 0.1) < 0.01, `the copy stayed with the hand (${(r.copy.x - x0).toFixed(3)})`);
  // the hand not tracked for 600 ms, then back further on: still held, and no jump
  for (let i = 0; i < 10; i++) r.feed([], 60);
  const x1 = r.copy.x;
  r.feed([hand('fist', 0.75, 0.5)], 60);
  assert.deepEqual([r.of('drop').length, r.copy.x], [0, x1], 'back after 600 ms 0.15 further: still held, no jump');
  r.hold((i, n) => [hand('fist', 0.75 + 0.05 * i / n, 0.5)], 300);
  assert.ok(Math.abs(r.copy.x - x1 - 0.05) < 0.005, 'and it carries on from where the hand is');
  // a single open frame is not a release; open for DROP_SETTLE_MS is
  r.feed([hand('open', 0.8, 0.5)], 60); r.feed([hand('fist', 0.8, 0.5)], 60);
  assert.equal(r.of('drop').length, 0, 'one open frame is not letting go');
  r.hold(() => [hand('open', 0.8, 0.5)], 200);
  assert.deepEqual(r.of('drop'), [{ type: 'drop', by: 'open', closed: false }], 'open for DROP_SETTLE_MS lets go');
  // a hand that arrives already closed still does not grab
  const arrives = rig(); arrives.hold(() => [hand('fist', 0.5, 0.5)], 1500);
  assert.equal(arrives.of('grab').length, 0, 'a hand that arrives closed does not grab');
});

proves({ ...C, id: 'v688.d2.away_from_you_comes_from_the_hands_not_the_corners', sourceRef: `ReplicaGestureTracker.learnAway: wrist → middle knuckle of the hands seen, unit vectors weighted with time constant AWAY_TAU_MS (${AWAY_TAU_MS} ms); corners only until a hand is seen` }, () => {
  // Ty's camera faces him: his hands reach down the picture. Corners clicked as they look on screen say "away" is up.
  const copy = { x: 0.5, y: 0.4, r: 0.15 }, cornersUp = { x: 0, y: -1 };
  const t = new ReplicaGestureTracker();
  assert.deepEqual(t.away(), { x: 0, y: -1, fromHands: false }, 'before any hand: the start value');
  const shove = (dy: number) => {
    const r = rig({ copy, away: cornersUp });
    r.hold(() => [hand('open', 0.5, 0.4, { down: true })], 600);
    const a = r.t.away();
    assert.ok(a.fromHands && a.y > 0.99, `from the hands: down the picture (${a.x.toFixed(2)}, ${a.y.toFixed(2)})`);
    r.hold((i, n) => [hand('open', 0.5, 0.4 + dy * i / n, { down: true })], 200);
    r.hold(() => [hand('open', 0.5, 0.4 + dy, { down: true })], 600);
    return r;
  };
  const push = shove(0.25);
  assert.deepEqual(push.of('dismiss'), [{ type: 'dismiss', how: 'push' }], 'down the picture, the way his hands point, is a push (the corners said it was toward him)');
  assert.deepEqual([push.shoves.length, push.shoves[0]?.fired, push.shoves[0]?.awayFromHands, (push.shoves[0]?.awayVsCornersDeg ?? 0) > 0], [1, 'push', true, true], 'reported: from the hands');
  assert.ok(push.shoves[0]!.awayVsCornersDeg >= 170, `and nearly opposite to the corners' value (${push.shoves[0]!.awayVsCornersDeg}°)`);
  const toward = shove(-0.25);
  assert.deepEqual([toward.of('dismiss').length, toward.shoves[0]?.failed], [0, 'direction'], 'toward the owner: nothing, and the report says it was the direction');
  // the smoothing: one frame of a hand pointing the other way barely moves it
  const r = rig({ copy, away: cornersUp });
  r.hold(() => [hand('open', 0.5, 0.4, { down: true })], 1000);
  r.feed([hand('open', 0.5, 0.4)], 66);
  assert.ok(r.t.away().y > 0.9, `one frame does not turn it round (${r.t.away().y.toFixed(2)})`);
});

proves({ ...C, id: 'v688.d2.every_open_hand_move_off_the_copy_is_reported_and_survives_unclear_frames', sourceRef: `ReplicaGestureTracker step 5: frames not read 'open' carried up to GRACE_MS (${GRACE_MS} ms); ShoveTry for every move of SHOVE_MOVE_MIN (${SHOVE_MOVE_MIN}) or more from rest on the copy` }, () => {
  const copy = { x: 0.5, y: 0.6, r: 0.15 };
  const move = (path: (i: number, n: number) => TrackedHand, ms: number) => { const r = rig({ copy }); r.hold(() => [hand('open', 0.5, 0.6)], 300); r.hold((i, n) => [path(i, n)], ms); r.hold(() => [hand('open', 0.5, 0.2)], 700); return r; };
  // a fast push with two frames misread as pointing in the middle still fires (before: a pointing frame forgot where it rested)
  const misread = move((i, n) => hand(i === 2 || i === 3 ? 'point' : 'open', 0.5, 0.6 - 0.25 * i / n), 260);
  assert.deepEqual(misread.of('dismiss'), [{ type: 'dismiss', how: 'push' }], 'misread frames inside the grace: still a push');
  assert.deepEqual([misread.shoves.length, misread.shoves[0]!.stayedOpen, misread.shoves[0]!.notOpen, misread.shoves[0]!.failed], [1, false, 2, 'none'], 'reported: fired, not read open throughout');
  // too slow: reported with its speed and the test it failed; too short; not open for longer than the grace
  // (0.25 in 400 ms: faster than a hand at rest, 0.4 a second, slower than a shove, 0.9)
  const slow = move((i, n) => hand('open', 0.5, 0.6 - 0.25 * i / n), 400);
  assert.deepEqual([slow.of('dismiss').length, slow.shoves[0]?.failed], [0, 'speed'], 'slow: not a shove, failed speed');
  assert.ok(slow.shoves[0]!.speed < 0.9 && slow.shoves[0]!.distance >= SHOVE_MOVE_MIN, JSON.stringify(slow.shoves[0]));
  const short = rig({ copy }); short.hold(() => [hand('open', 0.5, 0.6)], 300); short.hold((i, n) => [hand('open', 0.5, 0.6 - 0.08 * i / n)], 130); short.hold(() => [hand('open', 0.5, 0.52)], 700);
  assert.deepEqual([short.of('dismiss').length, short.shoves.map(s => s.failed)], [0, ['distance']], 'short: failed distance');
  const closed = move((i, n) => hand(i === 1 ? 'open' : 'other', 0.5, 0.6 - 0.25 * i / n), 460);
  assert.deepEqual([closed.of('dismiss').length, closed.shoves.map(s => s.failed)], [0, ['not-open']], 'not read open for longer than the grace: failed not-open');
  // a hand that only rests on the copy reports nothing
  const still = rig({ copy }); still.hold(() => [hand('open', 0.5, 0.6)], 2000);
  assert.equal(still.shoves.length, 0, 'no move, no report');
});

proves({ ...C, id: 'v688.d2.after_a_capture_the_hand_cannot_handle_the_copy_until_read_open_or_gone', sourceRef: `ReplicaGestureTracker.holdOff: hands in view, and hands that come in until none has been seen for HOLD_OFF_GONE_MS (${HOLD_OFF_GONE_MS} ms), cannot grab, move or shove until read open once` }, () => {
  const r = rig();
  r.hold(() => [hand('open', 0.5, 0.5)], 200);
  r.t.holdOff();
  // the hand that held the real object, closed on the copy: nothing
  r.hold(() => [hand('fist', 0.5, 0.5)], 600);
  r.hold((i, n) => [hand('fist', 0.5 + 0.2 * i / n, 0.5)], 400);
  assert.deepEqual(r.all, [], 'held off: no grab, no move');
  // it comes in closed after the copy was made (a new track while held off): still nothing
  const fresh = rig(); fresh.t.holdOff(); fresh.feed([], 66);
  fresh.hold(() => [hand('point', 0.5, 0.5)], 200); fresh.hold(() => [hand('fist', 0.5, 0.5)], 400);
  assert.equal(fresh.of('grab').length, 0, 'pointing is not "read open": still held off');
  // read open once: it may grab as usual
  r.hold(() => [hand('open', 0.55, 0.5)], 200); r.hold(() => [hand('fist', 0.55, 0.5)], 200);
  assert.equal(r.of('grab').length, 1, 'read open once, then closed on it: a grab');
  // a hand that left the picture and comes back is not held off
  const left = rig(); left.t.holdOff(); left.hold(() => [], HOLD_OFF_GONE_MS + 100);
  left.hold(() => [hand('point', 0.5, 0.5)], 200); left.hold(() => [hand('fist', 0.5, 0.5)], 300);
  assert.equal(left.of('grab').length, 1, 'after the hands left the picture, a new hand handles it as usual');
});

let made = 0;
const found = (): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(48, 32, ++made)); return { found: true, png, dataUri: pngDataUri(png), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length } as LiftResult; };
function stageRig() {
  resetLookForTests();
  const records: Array<{ event: string; metrics: Record<string, number | boolean> }> = [];
  let clock = 10_000, sense = 300000, side = 200000, seq = 0;
  const deps: ReplicaStageDeps = { lift: async () => found(), capture: async on => (on ? { object: ++sense } : { object: 0 }), record: (event, metrics) => { records.push({ event, metrics }); }, now: () => clock, momentMs: 5 };
  const stage = new ReplicaStage(deps);
  stage.setTai({ unavailable: () => null, ask: async () => undefined });
  stage.runStarted('desk', null);
  const frame = (hands: TrackedHand[], ms = 66) => { clock += ms; stage.frame({ seq: ++seq, hands, receivedAt: clock, sourceWidth: 1600, sourceHeight: 900 } as never, { armed: true, mirror: false, sensitivity: 0.5 }, clock); };
  return { stage, records, frame, sense: () => sense, side: () => ++side, of: (e: string) => records.filter(r => r.event === e).map(r => r.metrics) };
}

await provesAsync({ ...C, id: 'v688.d2.capture_end_holds_the_hand_off_the_new_copy_and_rows_say_how_it_was_handled', sourceRef: 'ReplicaStage.endCapture → tracker.holdOff; ReplicaStage.frame → desk-shove rows; onGesture → desk-hold byOpen / byLost / whileClosed' }, async () => {
  const r = stageRig();
  assert.equal(r.stage.startCapture(), true); await new Promise(res => setTimeout(res, 2));
  await r.stage.addView({ object: r.sense(), side: r.side(), found: true, held: true, following: true });
  r.frame([hand('fist', 0.5, 0.55)]);
  r.stage.endCapture('released');
  assert.ok(r.stage.state().stage, 'the copy is on the stage');
  // the same hand, still closed, on the copy: no grab, nothing moves
  for (let i = 0; i < 12; i++) r.frame([hand('fist', 0.5 + 0.01 * i, 0.55)]);
  assert.deepEqual([r.of('replica-gesture').length, r.stage.state().stage!.x], [0, 0.5], 'the hand that held the real object does not handle the copy');
  // read open, then closed on it: a grab; let go by opening: the desk-hold row says how
  for (let i = 0; i < 4; i++) r.frame([hand('open', 0.5, 0.55)]);
  for (let i = 0; i < 4; i++) r.frame([hand('fist', 0.5, 0.55)]);
  assert.equal(r.of('replica-gesture').filter(m => m.grab === true).length, 1, 'read open once, then a grab');
  for (let i = 0; i < 4; i++) r.frame([hand('open', 0.5, 0.55)]);
  const held = r.of('desk-hold').at(-1)!;
  assert.deepEqual([held.byOpen, held.byLost, held.whileClosed, held.dock], [true, false, false, false], 'dropped by an open hand');
  // a shove (the hand first leaves the copy it just let go, as the tracker asks): one desk-shove row with its numbers
  for (let i = 0; i < 12; i++) r.frame([hand('open', 0.95, 0.9)]);
  for (let i = 0; i < 12; i++) r.frame([hand('open', 0.5, 0.55)]);
  for (let i = 1; i <= 3; i++) r.frame([hand('open', 0.5, 0.55 - 0.1 * i)]);
  for (let i = 0; i < 12; i++) r.frame([hand('open', 0.5, 0.25)]);
  const s = r.of('desk-shove');
  assert.equal(s.length, 1, 'one row per move off the copy');
  assert.deepEqual([s[0]!.fired, s[0]!.push, s[0]!.failedSpeed, typeof s[0]!.distance, typeof s[0]!.angle], [true, true, false, 'number', 'number']);
  assert.ok(Object.values(s[0]!).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
});

await provesAsync({ ...C, id: 'v688.d2.a_try_with_nothing_new_says_so_and_the_row_carries_the_numbers', sourceRef: "SIDE_REASON_LINES['nothing-new']; DeskWatch.deskSide desk-side row (nothingNew, newPicture, newTrusted, newGuard, newUsed, newShareMin, newRefused, newFallback)" }, async () => {
  const line = SIDE_REASON_LINES['nothing-new']!;
  assert.ok(line && !/your hand\. Hold it by the edges/.test(line) && /already on the desk/.test(line), `about what happened: ${line}`);
  const r = stageRig();
  const watch = new DeskWatch({ stage: r.stage, record: (event: string, metrics: Record<string, number | boolean>) => { r.records.push({ event, metrics }); } } as never);
  (watch as unknown as { running: boolean }).running = true;
  assert.equal(r.stage.startCapture(), true); await new Promise(res => setTimeout(res, 2));
  await watch.deskSide({ object: r.sense(), side: r.side(), n: 0, found: false, reason: 'nothing-new', held: false, following: false, hands: 1, newPicture: true, newTrusted: true, newGuard: 0.12, newShares: [], newRefused: 2, newFallback: false });
  assert.equal(r.stage.state().capture!.why, 'nothing-new', 'the preview coaches with the nothing-new line');
  await watch.deskSide({ object: r.sense(), side: r.side(), n: 0, found: true, held: true, following: true, hands: 1, newPicture: true, newTrusted: true, newGuard: 0.05, newShares: [0.9, 0.7], newRefused: 1, newFallback: false });
  const rows = r.of('desk-side');
  assert.deepEqual(rows.map(m => [m.nothingNew, m.newPicture, m.newTrusted, m.newGuard, m.newUsed, m.newShareMin, m.newRefused, m.newFallback]),
    [[true, true, true, 0.12, 0, -1, 2, false], [false, true, true, 0.05, 2, 0.7, 1, false]]);
  r.stage.endCapture('discarded');
  assert.equal(r.of('desk-capture').at(-1)!.nothingNew, 1, 'the capture row counts it');
});

finishEvidenceSuite('v6.8.8 D2 — handling a copy: only an open hand lets go, away from you from the hands, every move off the copy reported, the hand that captured is held off; nothing-new tries');
