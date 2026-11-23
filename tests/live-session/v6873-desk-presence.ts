// v6.8.7.3 Desk Lab rework (D10) — deskPresence, where Mini TAI sits on the Desk Lab's preview: by default just outside
// the work area's far corner (the picture's top corner without one), never on a control; he moves aside to the other far
// corner when a hand comes near and goes back only once his spot has stayed clear (no flicker); turn rows at most once a
// second; one text answer beside him that clears itself; `contains` for a copy dropped on him; Stop resets everything.
// The rows are the `desk-tai` records the desk-2 probes read. $0, no camera, a fake stage 1000 × 600 px.
import '../support/setup';
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { deskPresence, deskPresenceStage, __setDeskPresenceClockForTests, DESK_TAI_ORB, DESK_TAI_RECEIVE } from '../../src/utils/tai/senses/deskPresence';
import type { DeskRecords } from '../../src/utils/tai/senses/deskProtocol';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Box = { left: number; top: number; right: number; bottom: number };
const rect = (b: Box) => ({ ...b, x: b.left, y: b.top, width: b.right - b.left, height: b.bottom - b.top, toJSON() { return this; } }) as DOMRect;
/** A stage 1000 × 600 at the viewport's origin, with these controls on it (viewport px). */
function fakeStage(controls: Box[] = []) {
  // Read live, so a test can add a control (an object's tag) while he is on.
  return { getBoundingClientRect: () => rect({ left: 0, top: 0, right: 1000, bottom: 600 }), querySelectorAll: () => controls.map(b => ({ getBoundingClientRect: () => rect(b), closest: () => null })), closest: () => null } as unknown as HTMLElement;
}
const CORNERS = [{ x: 0.1, y: 0.9 }, { x: 0.9, y: 0.9 }, { x: 0.8, y: 0.2 }, { x: 0.2, y: 0.2 }];   // near-left, near-right, far-right, far-left
const R = DESK_TAI_ORB / 2 * 1.1;   // his ring radius, px
let now = 0;
__setDeskPresenceClockForTests(() => now);
function run(controls: Box[] = []) {
  const rows: Array<DeskRecords['desk-tai']> = [], stage = fakeStage(controls);
  now = 1000;
  deskPresence.start({ stage: () => stage, record: (e, m) => { assert.equal(e, 'desk-tai'); rows.push(m); } });
  return rows;
}
const px = (p: { x: number; y: number } | null) => (p ? { x: p.x * 1000, y: p.y * 600 } : null);
const step = (ms: number, hands: Array<{ x: number; y: number }>, corners: typeof CORNERS | null = CORNERS, carrying?: boolean) => { now += ms; deskPresence.frame({ hands, corners, carrying }); };
const share = (p: { x: number; y: number }) => ({ x: p.x / 1000, y: p.y / 600 });

proves({ ...C, id: 'v6873.desk_presence.default_far_corner_or_top_corner', sourceRef: 'deskPresence.start / frame → spots (far-right corner pushed outward, top-right without a work area)' }, () => {
  const rows = run();
  const s0 = deskPresence.state();
  assert.equal(s0.on, true);
  assert.deepEqual(rows, [{ arrived: true, left: false, movedAside: false, turned: false, underHand: false, overControl: false }], 'one arrival row');
  // No work area: the picture's top (right) corner, his whole ring on the stage.
  const top = px(s0.place)!;
  assert.ok(Math.abs(top.x - (1000 - R)) < 1 && Math.abs(top.y - R) < 1, `top-right corner, inside the stage (${JSON.stringify(top)})`);
  // A marked work area: just outside its far-right corner (800, 120), away from the area's middle.
  step(33, [], CORNERS);
  const far = px(deskPresence.state().place)!;
  assert.ok(far.x > 800 && far.y < 120 && Math.hypot(far.x - 800, far.y - 120) < R * 1.2, `beside the far-right corner (${JSON.stringify(far)})`);
  assert.equal(deskPresenceStage() !== null, true, 'the dock can find the stage while he is on');
  deskPresence.stop();
});

proves({ ...C, id: 'v6873.desk_presence.never_on_a_control', sourceRef: 'deskPresence spots skip a spot over a preview control; overControl is measured, not assumed' }, () => {
  // A button where the far-right corner spot would be: he takes the next free spot (the other far corner).
  let rows = run([{ left: 780, top: 0, right: 1000, bottom: 200 }]);
  step(33, [], CORNERS);
  const p = px(deskPresence.state().place)!;
  assert.ok(p.x < 500, `not on the button: the far-left corner instead (${JSON.stringify(p)})`);
  assert.equal(rows[0]!.overControl, false);
  deskPresence.stop();
  assert.equal(rows.at(-1)!.left, true); assert.equal(rows.at(-1)!.overControl, false);
  // Controls everywhere: there is no free spot, and the rows say so honestly.
  rows = run([{ left: 0, top: 0, right: 1000, bottom: 600 }]);
  assert.equal(rows[0]!.overControl, true, 'the arrival row says he is over a control');
  deskPresence.stop();
});

// v6.8.8 D2 (cause H): the D1R preview has controls at its top centre and bottom centre, and with controls on every one of
// the eight old candidates he rested on the first anyway; the other spot could fall to the stage's centre.
proves({ ...C, id: 'v688.d2.desk_presence_finds_a_free_spot_along_the_edges_least_control_otherwise_never_the_centre', sourceRef: 'deskPresence spots: EDGE_STEPS candidates along the stage edges; least control under him when none is free; alt never the centre' }, () => {
  const fp = { w: 2 * R, top: R, bottom: Math.max(R, DESK_TAI_ORB / 2 + 44) };
  // controls over all four corners and both centres of the top and bottom edges (the eight old candidates)
  const blocked: Box[] = [{ left: 0, top: 0, right: 200, bottom: 160 }, { left: 800, top: 0, right: 1000, bottom: 160 }, { left: 0, top: 440, right: 200, bottom: 600 }, { left: 800, top: 440, right: 1000, bottom: 600 },
    { left: 420, top: 0, right: 580, bottom: 160 }, { left: 420, top: 440, right: 580, bottom: 600 }];
  // (the old candidates: every one is under a control)
  assert.ok([[1000 - R, R], [R, R], [500, R], [500, 600 - fp.bottom]].every(([x, y]) => blocked.some(r => !(x! + R <= r.left || x! - R >= r.right || y! + fp.bottom <= r.top || y! - fp.top >= r.bottom))));
  let rows = run(blocked);
  const clear = (p: { x: number; y: number }) => !blocked.some(r => !(p.x + R <= r.left || p.x - R >= r.right || p.y + fp.bottom <= r.top || p.y - fp.top >= r.bottom));
  const home = px(deskPresence.state().place)!;
  assert.equal(rows[0]!.overControl, false, `a free spot along the edges (${JSON.stringify(home)})`); assert.ok(clear(home));
  step(33, [], null); step(33, [share(home)], null);
  const alt = px(deskPresence.state().place)!;
  assert.ok(Math.hypot(alt.x - home.x, alt.y - home.y) > 2 * R, 'a hand near him: he moves aside');
  assert.ok(clear(alt), `and his other spot is free too (${JSON.stringify(alt)})`);
  assert.ok(!(Math.abs(alt.x - 500) < 1 && Math.abs(alt.y - 300) < 1), 'never the centre of the stage');
  deskPresence.stop();
  // every candidate covered, but less in one place: the least control under him; the other spot is not the centre either
  rows = run([{ left: 0, top: 0, right: 1000, bottom: 600 }, { left: 0, top: 0, right: 1000, bottom: 300 }]);
  const least = px(deskPresence.state().place)!;
  assert.ok(least.y > 300, `the half with less control under him (${JSON.stringify(least)})`);
  assert.equal(rows[0]!.overControl, true, 'and the row still says honestly that a control is under him');
  step(33, [], null); step(33, [share(least)], null);
  const other = px(deskPresence.state().place)!;
  assert.ok(!(Math.abs(other.x - 500) < 1 && Math.abs(other.y - 300) < 1) && other.y > 300, `the other spot: also the less covered half, not the centre (${JSON.stringify(other)})`);
  deskPresence.stop();
});

proves({ ...C, id: 'v6873.desk_presence.moves_aside_with_hysteresis', sourceRef: 'deskPresence.frame: NEAR moves him to the other far corner; back only after CLEAR for 800 ms; a movedAside row each time' }, () => {
  const rows = run();
  step(33, [], CORNERS);
  const home = px(deskPresence.state().place)!;
  // A hand comes near him: he goes to the far-left corner and records it (the hand was over him).
  step(33, [{ x: home.x / 1000, y: home.y / 600 }]);
  const aside = px(deskPresence.state().place)!;
  assert.ok(aside.x < 300, `moved aside to the other far corner (${JSON.stringify(aside)})`);
  assert.deepEqual(rows.filter(r => r.movedAside), [{ arrived: false, left: false, movedAside: true, turned: false, underHand: false, overControl: false }], 'one movedAside row; the hand is no longer under him where he went');
  // The hand lingers a little way from his old spot (nearer than CLEAR): he does not go back, however long it stays.
  const lingering = { x: (home.x - 2 * R) / 1000, y: home.y / 600 };
  for (let i = 0; i < 60; i++) step(50, [lingering]);
  assert.ok(px(deskPresence.state().place)!.x < 300, 'stays aside while the hand is still around his spot');
  // The hand leaves: not back at once, but after his spot has been clear for a moment.
  step(50, [{ x: 0.5, y: 0.95 }]);
  assert.ok(px(deskPresence.state().place)!.x < 300, 'not back on the first clear frame');
  for (let i = 0; i < 20; i++) step(50, [{ x: 0.5, y: 0.95 }]);
  const back = px(deskPresence.state().place)!;
  assert.ok(Math.abs(back.x - home.x) < 1 && Math.abs(back.y - home.y) < 1, 'back home once clear');
  assert.equal(rows.filter(r => r.movedAside).length, 1, 'going home is not a move-aside');
  // A hand flickering at his edge moves him once, not back and forth every frame.
  const edge = { x: (home.x - 1.5 * R) / 1000, y: home.y / 600 };
  let places = 0, last = deskPresence.state().place;
  for (let i = 0; i < 40; i++) { step(33, i % 2 ? [edge] : [{ x: 0.5, y: 0.95 }]); if (deskPresence.state().place !== last) { places++; last = deskPresence.state().place; } }
  assert.ok(places <= 1, `no flicker: ${places} moves in 40 frames`);
  deskPresence.stop();
});

proves({ ...C, id: 'v6873.desk_presence.turns_and_rows_at_most_once_a_second', sourceRef: 'deskPresence.turnToward → facing; turned rows throttled to 1 s' }, () => {
  const rows = run();
  deskPresence.turnToward({ x: 0.4, y: 0.5 });
  assert.deepEqual(deskPresence.state().facing, { x: 0.4, y: 0.5 });
  now += 200; deskPresence.turnToward({ x: 0.6, y: 0.5 });
  assert.deepEqual(deskPresence.state().facing, { x: 0.6, y: 0.5 }, 'he still turns');
  assert.equal(rows.filter(r => r.turned).length, 1, 'but no second row within a second');
  now += 1000; deskPresence.turnToward({ x: 0.3, y: 0.7 });
  assert.equal(rows.filter(r => r.turned).length, 2, 'a turn a second later is recorded');
  const before = deskPresence.state();
  deskPresence.turnToward({ x: 0.3, y: 0.7 });
  assert.equal(deskPresence.state(), before, 'the same target changes nothing');
  deskPresence.turnToward(null);
  assert.equal(deskPresence.state().facing, null);
  assert.equal(rows.filter(r => r.turned).length, 2, 'looking ahead again is not a turn row');
  deskPresence.stop();
});

proves({ ...C, id: 'v6873.desk_presence.say_contains_flash_stop', sourceRef: 'deskPresence.say (auto-clear 12 s, null, stop) / contains / flash / stop' }, () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const rows = run();
    deskPresence.say('That is a 10 kΩ resistor.');
    assert.equal(deskPresence.state().bubble?.text, 'That is a 10 kΩ resistor.');
    mock.timers.tick(11_000); assert.ok(deskPresence.state().bubble, 'still shown after 11 s');
    mock.timers.tick(1_500); assert.equal(deskPresence.state().bubble, null, 'cleared by itself after about 12 s');
    deskPresence.say('Second answer'); deskPresence.say(null);
    assert.equal(deskPresence.state().bubble, null, 'null clears it');
    // contains: generous — his own centre yes, his orb plus 40 % yes, beyond that and the far side of the picture no.
    const p = deskPresence.state().place!, RECEIVE = DESK_TAI_ORB / 2 * DESK_TAI_RECEIVE;
    assert.ok(RECEIVE >= DESK_TAI_ORB / 2 * 1.4 && RECEIVE > R, 'at least his orb plus 40 %, more than his ring');
    assert.equal(deskPresence.contains(p.x, p.y), true);
    assert.equal(deskPresence.contains(p.x - (RECEIVE - 4) / 1000, p.y), true);
    assert.equal(deskPresence.contains(p.x - (RECEIVE + 4) / 1000, p.y), false);
    assert.equal(deskPresence.contains(0.1, 0.9), false);
    const f0 = deskPresence.state().flashAt;
    deskPresence.flash();
    assert.ok(deskPresence.state().flashAt > 0 && deskPresence.state().flashAt >= f0, 'a flash is stamped');
    deskPresence.say('Shown at Stop');
    deskPresence.stop();
    const s = deskPresence.state();
    assert.deepEqual({ on: s.on, place: s.place, facing: s.facing, bubble: s.bubble }, { on: false, place: null, facing: null, bubble: null }, 'Stop resets him');
    assert.equal(rows.at(-1)!.left, true, 'one row on leaving');
    assert.equal(rows.filter(r => r.left).length, 1);
    assert.equal(deskPresence.contains(p.x, p.y), false, 'nothing is on him once he has gone');
    assert.equal(deskPresenceStage(), null);
    deskPresence.stop(); assert.equal(rows.filter(r => r.left).length, 1, 'a second Stop records nothing');
    deskPresence.say('after'); assert.equal(deskPresence.state().bubble, null, 'no answer beside him when he is not there');
  } finally { mock.timers.reset(); }
});

proves({ ...C, id: 'v6873.desk_presence.holds_still_while_a_copy_is_carried', sourceRef: 'deskPresence.frame({ carrying }) → no move, receiving; after the hand opens, aside again only once no hand is near; contains generous' }, () => {
  const rows = run();
  step(33, [], CORNERS);
  const home = px(deskPresence.state().place)!;
  assert.equal(deskPresence.state().receiving, false);
  // A copy is carried right onto him: he does not move, and shows he is ready to take it.
  for (const d of [3, 2, 1, 0.5, 0]) step(33, [share({ x: home.x - d * R, y: home.y })], CORNERS, true);
  const held = px(deskPresence.state().place)!;
  assert.ok(Math.abs(held.x - home.x) < 1 && Math.abs(held.y - home.y) < 1, `he stays put under the carried copy (${JSON.stringify(held)})`);
  assert.equal(deskPresence.state().receiving, true, 'ready to receive');
  assert.equal(rows.filter(r => r.movedAside).length, 0, 'no move-aside while carrying');
  assert.equal(rows.filter(r => r.underHand).length, 0, 'carrying a copy onto him is not "a hand over him"');
  // The hand opens over him (the drop): the copy's centre a little off his orb still lands on him.
  assert.equal(deskPresence.contains((home.x + DESK_TAI_ORB / 2 * 1.3) / 1000, home.y / 600), true, 'generous: his orb plus ~40 %');
  step(33, [share(home)], CORNERS, false);
  assert.equal(deskPresence.state().receiving, false, 'no longer receiving once the hand opened');
  for (let i = 0; i < 20; i++) step(50, [share({ x: home.x - 0.5 * R, y: home.y })]);
  assert.ok(Math.abs(px(deskPresence.state().place)!.x - home.x) < 1, 'the open hand is still on him: he stays');
  // The hand leaves him; when it comes back it moves him aside as usual.
  step(50, [{ x: 0.5, y: 0.95 }]);
  step(600, [share(home)]);
  assert.ok(px(deskPresence.state().place)!.x < 300, 'a hand that comes back moves him aside again');
  assert.equal(rows.filter(r => r.movedAside).length, 1);
  // Stop clears the receiving state.
  step(33, [share(px(deskPresence.state().place)!)], CORNERS, true);
  assert.equal(deskPresence.state().receiving, true);
  deskPresence.stop();
  assert.equal(deskPresence.state().receiving, false);
});

proves({ ...C, id: 'v6873.desk_presence.rows_for_every_hand_over_him', sourceRef: 'deskPresence.frame: movedAside whenever his place changes while a hand is near where he was; one underHand row per covering he does not move from (owner Mac: NO_HAND_OVER_TAI with movedAside 0 although he moved)' }, () => {
  const controls: Box[] = [];
  const rows: Array<DeskRecords['desk-tai']> = [], stage = fakeStage(controls);
  now = 1000;
  deskPresence.start({ stage: () => stage, record: (_e, m) => { rows.push(m); } });
  step(33, [], CORNERS);
  const home = px(deskPresence.state().place)!;
  step(33, [], CORNERS);
  const alt = (() => { step(600, [share(home)]); const a = px(deskPresence.state().place)!; for (let i = 0; i < 30; i++) step(50, [{ x: 0.5, y: 0.95 }]); return a; })();
  rows.length = 0;
  // Hands over both of his spots: he cannot move aside. The hand over him is recorded once (not every frame).
  for (let i = 0; i < 10; i++) step(50, [share(home), share(alt)]);
  assert.ok(Math.abs(px(deskPresence.state().place)!.x - home.x) < 1, 'nowhere free to go: he stays');
  assert.deepEqual(rows, [{ arrived: false, left: false, movedAside: false, turned: false, underHand: true, overControl: false }], 'one underHand row for this covering');
  // An object's tag (a control) appears on his spot while the hand is on him: his spot itself moves. That is a move
  // aside too and is recorded as one (before, only switching spots recorded a row).
  controls.push({ left: home.x - 10, top: home.y - 10, right: home.x + 10, bottom: home.y + 10 });
  step(300, [share(home), share(alt)]);
  const moved = px(deskPresence.state().place)!;
  assert.ok(Math.hypot(moved.x - home.x, moved.y - home.y) > R, `he moved (${JSON.stringify(moved)})`);
  assert.equal(rows.filter(r => r.movedAside).length, 1, 'recorded as a move aside');
  deskPresence.stop();
});

__setDeskPresenceClockForTests(null);
finishEvidenceSuite('v6.8.7.3 Desk Lab rework — Mini TAI on the Desk Lab preview (deskPresence)');
