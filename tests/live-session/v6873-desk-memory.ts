// v6.8.7.3 Desk Lab rework (D1–D3) — desk memory on generated desk scenes (no camera, no owner content):
//   a hand over a keyboard with nothing moved → no object; an object set down → that object only; something taken away →
//   removed; a colour shift → no object; a bumped camera → the desk is relearned; a quiet desk → nothing and no noise.
// D5 "more sides": a steady held hand → views (at most four; a try that finds nothing adds nothing); a moving hand → none;
//   none after 30 s; the cut of what is in the hand: only the hand → no view, hand + object → the object's box.
// The JavaScript twin (scripts/tai-native/desk-memory.mjs) always runs. With a Swift toolchain the same clips go through
// Senses/DeskMemory.swift and every event line must match (NOT RUN without one; the sandbox Mac has it).
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { applyHomography, convexHull, decodeClip, deskAgreement, deskHomography, deskInstanceAt, deskInstanceShape, deskLift, deskRestPalm, deskSharpness, deskSideCut, deskSideMeasure, DeskHeld, deskHeldPick, deskViewDifference, CAPTURE_MAX, HELD_ID_MIN, CAPTURE_DIFF_MIN, CAPTURE_SHARP_MIN, HELD_BEHIND_PALMS, HELD_MAX_PALM2, HELD_MIN_PALM2, HELD_SLIVER_PALMS, SIDES_CROP_PALMS, SIDES_SURFACE, EDGE_QUIET_MS, SETTLE_MS, QUIET_ABSORB_MS, NEW_TOL, NEW_MOST, NEW_GUARD, NEW_GUARD_MIN, deskHeldLines, encodeClip, invert3, replayClip } from '../../scripts/tai-native/desk-memory.mjs';
import { fixtureClip, OBJECTS, SCENES } from '../../scripts/tai-native/desk-fixtures.mjs';
import { DeskInventory } from '../../src/utils/tai/senses/deskObjects';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const id = (name: string) => ({ claim: undefined as never, id: `v6873.desk.${name}`, evidence: 'artifact' as const, sourceRef: 'scripts/tai-native/desk-memory.mjs ↔ Senses/DeskMemory.swift' });
const clips = Object.fromEntries(Object.entries(SCENES).map(([name, script]) => [name, fixtureClip(script, { seconds: name === 'threeObjects' ? 10 : name === 'armReachesIn' || name === 'edgeWhileHandStays' ? 8 : 6 })]));
const runs = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, replayClip(clip)]));
type Ev = { kind: string; box: number[]; share: number; t: number };
const near = (e: Ev, o: { x: number; y: number; w: number; h: number }, slack = 4) => Math.abs(e.box[0] - o.x) <= slack && Math.abs(e.box[1] - o.y) <= slack && Math.abs(e.box[2] - (o.x + o.w)) <= slack && Math.abs(e.box[3] - (o.y + o.h)) <= slack;

proves(id('hand_over_keyboard_is_no_object'), () => {
  assert.deepEqual(runs.handOverKeyboard.events, [], 'a hand resting on the keyboard and leaving makes no event');
  assert.equal(runs.handOverKeyboard.relearns, 0);
});
proves(id('object_set_down_is_that_object_only'), () => {
  const ev = runs.objectSetDown.events as Ev[];
  assert.equal(ev.length, 1, JSON.stringify(ev));
  assert.equal(ev[0].kind, 'appeared');
  assert.ok(near(ev[0], OBJECTS.pen), `the outline is the pen's: ${ev[0].box}`);
  assert.ok(ev[0].t >= 3000 && ev[0].t <= 4200, `after the hand left and the pen lay still: ${ev[0].t}`);
  assert.ok(ev[0].share > 0.001 && ev[0].share < 0.05, `a small share of the work area: ${ev[0].share}`);
});
proves(id('object_taken_away_is_removed'), () => {
  const ev = runs.objectTaken.events as Ev[];
  assert.equal(ev.length, 1, JSON.stringify(ev));
  assert.equal(ev[0].kind, 'removed');
  assert.ok(near(ev[0], OBJECTS.box), `where the box lay: ${ev[0].box}`);
});
proves(id('three_objects_each_once'), () => {
  const ev = runs.threeObjects.events as Ev[];
  assert.deepEqual(ev.map(e => e.kind), ['appeared', 'appeared', 'appeared']);
  assert.ok(near(ev[0], OBJECTS.pen) && near(ev[1], OBJECTS.box) && near(ev[2], OBJECTS.card));
});
proves(id('colour_shift_is_no_object'), () => {
  assert.deepEqual(runs.colourShift.events, [], 'lamps changing colour make no object');
});
proves(id('whole_scene_change_relearns'), () => {
  assert.deepEqual(runs.cameraBumped.events, [], 'a bumped camera makes no object');
  assert.equal(runs.cameraBumped.relearns, 1, 'the desk is learned again, once');
});
// v6.8.8 D2 (cause G): an object across the edge of the work area gets an outline once no hand is in view; an arm reaching in never does
proves(id('object_across_the_edge_gets_a_dashed_outline_once_no_hand_is_in_view_an_arm_never'), () => {
  assert.deepEqual([EDGE_QUIET_MS, SETTLE_MS], [1000, 500], 'twice the settle time, a first value');
  assert.ok(QUIET_ABSORB_MS > EDGE_QUIET_MS + SETTLE_MS, 'leftovers are learned only after the chance to be an object has passed');
  const e = runs.objectAcrossEdge.events;
  assert.deepEqual(e.map(x => [x.kind, x.edge]), [['appeared', true]], 'the ruler across the edge: one object, marked as across the edge');
  const r = OBJECTS.ruler;
  assert.ok(e[0]!.box[0] > r.x && e[0]!.box[2] >= r.x + r.w - 2, `its outline is the part inside the work area (box ${e[0]!.box.join(' ')}; the ruler runs from x ${r.x})`);
  const lastHand = (n: string) => Math.max(...clips[n]!.frames.filter(f => f.hands.length).map(f => f.t));
  assert.ok(e[0]!.t >= lastHand('objectAcrossEdge') + EDGE_QUIET_MS, `only once no hand had been in view for ${EDGE_QUIET_MS} ms (last hand ${Math.round(lastHand('objectAcrossEdge'))} ms; ${Math.round(e[0]!.t)} ms)`);
  assert.deepEqual(runs.armReachesIn.events, [], 'an arm reaching in across the edge and resting there for six seconds, then leaving: never an object');
  const w = runs.edgeWhileHandStays.events;
  assert.deepEqual(w.map(x => [x.kind, x.edge]), [['appeared', true]]);
  assert.ok(lastHand('edgeWhileHandStays') > 4800 && w[0]!.t >= lastHand('edgeWhileHandStays') + EDGE_QUIET_MS, `while the other hand rested in view there was no outline; it came after the hands left (${Math.round(w[0]!.t)} ms)`);
  // the page: drawn dashed, and Apple's instance outline (which may run past the edge) does not replace it
  const inv = new DeskInventory(), info = { id: 7, kind: 'appeared' as const, box: { x: 0.12, y: 0.5, w: 0.1, h: 0.06 }, outline: [[0.12, 0.5], [0.22, 0.5], [0.22, 0.56], [0.12, 0.56]] as Array<[number, number]>, share: 0.01, cells: 14, live: 265, ref: 0, edge: true };
  const o = inv.event(info, 1).object!;
  assert.deepEqual([o.edge, o.dashed], [true, true]);
  inv.refine({ id: 7, found: true, fromInstance: true, instances: 1, inside: 1, cover: 1, score: 1, picture: true, box: { x: 0.02, y: 0.5, w: 0.2, h: 0.06 }, outline: [[0.02, 0.5], [0.22, 0.5], [0.22, 0.56], [0.02, 0.56]] });
  assert.deepEqual([o.box.x, o.dashed], [0.12, true], 'still the part inside, still dashed, though all three signals now agree');
});
proves(id('quiet_desk_has_no_noise'), () => {
  assert.deepEqual(runs.quiet.events, []);
  assert.ok(runs.quiet.noise < 0.005, `referenceNoise on a still desk: ${runs.quiet.noise}`);
  assert.equal(runs.quiet.maskCells, 784);
});
proves(id('clip_round_trip'), () => {
  const back = decodeClip(encodeClip(clips.objectSetDown));
  assert.equal(back.frames.length, clips.objectSetDown.frames.length);
  assert.deepEqual(replayClip(back).lines, runs.objectSetDown.lines, 'a saved clip replays to the same events');
});

// The small checks the Swift side prints too (same grid, same region, same four corners).
const labels = new Uint8Array(40 * 30);
for (let y = 0; y < 30; y++) for (let x = 0; x < 40; x++) labels[y * 40 + x] = x === 0 || y === 0 || x === 39 || y === 29 ? 2 : x >= 10 && x < 26 && y >= 8 && y < 20 ? 1 : 0;
const hull = convexHull([[8, 6], [28, 6], [28, 22], [8, 22], [18, 14]]);
const a = deskAgreement(labels, 40, 30, hull), shape = deskInstanceShape(labels, 40, 30, 1);
const hp = applyHomography(invert3(deskHomography([[10, 90], [90, 92], [80, 12], [20, 10]])!)!, 50, 50);
const small = [`A ${a.instance} ${Math.round(a.inside * 1000)} ${Math.round(a.cover * 1000)} ${a.box.join(' ')} P ${deskInstanceAt(labels, 40, 30, 28, 14, 4)} S ${shape.count} ${shape.hull.length} ${shape.box.join(' ')}`, `H ${Math.round(hp[0] * 10000)} ${Math.round(hp[1] * 10000)}`];
proves(id('instance_agrees_with_region'), () => {
  assert.equal(a.instance, 1, 'the block, not the instance that fills the crop (the desk)');
  assert.equal(a.inside, 1); assert.ok(a.cover > 0.55 && a.cover < 0.65, String(a.cover));
  assert.equal(deskInstanceAt(labels, 40, 30, 28, 14, 4), 1, 'pointing just beside it still finds it');
  assert.equal(deskInstanceAt(labels, 40, 30, 33, 25, 2), 0);
  assert.ok(hp[0] > 0.4 && hp[0] < 0.6 && hp[1] > 0.4 && hp[1] < 0.6, 'the middle of the picture is the middle of the desk');
  assert.equal(deskHomography([[0, 0], [1, 1], [2, 2], [3, 3]]), null, 'four points in a line are no work area');
});

// ── more sides (D5, Checkpoint 2): the tracker on generated hands, and the cut of what is in the hand ──
// A 64 x 64 grid at 10 frames a second; the object lay in the middle (40 grid pixels at rest). The hand's palm is 9.6 grid
// pixels long (wrist 0.1 below its centre, middle knuckle 0.05 above, of the frame), so "steady" is under 1.44 pixels.
const sideHand = (x: number, y: number) => {
  const joints: Record<string, [number, number, number]> = { wrist: [x, y + 0.075, 0.9], middleMCP: [x, y - 0.075, 0.9] };
  for (const [n, dx, dy] of [['indexMCP', -0.03, -0.07], ['indexTip', -0.03, -0.17], ['middleTip', 0, -0.18], ['ringMCP', 0.03, -0.07], ['ringTip', 0.03, -0.16], ['thumbTip', -0.08, -0.03]] as const) joints[n] = [+(x + dx).toFixed(4), +(y + dy).toFixed(4), 0.9];
  return { chirality: 'right', confidence: 0.95, joints };
};
const sideClip = (seconds: number, at: (t: number) => Array<[number, number]>) => {
  const frames = [];
  for (let k = 0; k < seconds * 10; k++) { const t = k * 100; frames.push({ t, hands: at(t).map(p => sideHand(+p[0].toFixed(4), +p[1].toFixed(4))), luma: new Uint8Array(64 * 64) }); }
  return decodeClip(encodeClip({ w: 64, h: 64, corners: [[0, 1], [1, 1], [1, 0], [0, 0]], frames }));
};
const jitter = (t: number) => Math.sin(t / 37) * 0.002;
// v6.8.8 D1R, capture from the hand: the tracker is on from its first frame and needs no desk event. In these clips a
// hand "holds something" while its palm centre is in the upper 0.6 of the grid (deskHeldLines): RAISED holds, LOW (a hand
// resting low, as on a mouse) holds nothing.
const RAISED = (t: number): [number, number] => [0.4 + jitter(t), 0.45 + jitter(t + 11)], LOW: [number, number] = [0.8, 0.8];
const sideClips: Record<string, ReturnType<typeof sideClip>> = {
  'held-steady': sideClip(17, t => [RAISED(t)]),
  'held-two': sideClip(4, t => [LOW, RAISED(t)]),
  'held-empty': sideClip(4, () => [LOW]),
  'held-moving': sideClip(6, t => [[0.4 + 0.15 * Math.sin(t / 400), 0.4 + 0.15 * Math.cos(t / 400)]]),
  'held-blink': sideClip(5, t => (t < 1500 || t >= 2000 ? [RAISED(t)] : [])),
  'held-away': sideClip(8, t => (t < 1500 || t >= 4000 ? [RAISED(t)] : [])),
  'held-other': sideClip(6, t => (t < 1500 ? [RAISED(t), LOW] : [LOW])),
  'held-opens': sideClip(9, t => [RAISED(t)]),
};
const holdsUntil = (n: string) => n === 'held-opens' ? 3000 : Infinity;
const sides = Object.fromEntries(Object.entries(sideClips).map(([n, c]) => [n, deskHeldLines(c, holdsUntil(n)) as string[]]));
// each try's line: its time, the views kept after it, whether a hand is followed after it, how often the followed hand was lost
proves(id('capture_from_the_hand_needs_no_desk_event_and_keeps_up_to_twelve_views'), () => {
  // no "removed" event, no size at rest: the first try is at once (no hand is followed yet); the hand held something, so
  // it is followed, and from then on a try needs it steady, 1200 ms after the last; the second keeps nothing; at twelve
  // views (the front, eight round, three turned over) the capture stops itself
  assert.equal(CAPTURE_MAX, 12);
  assert.deepEqual(sides['held-steady'], ['T 0 1 true 0', 'T 1200 1 true 0', ...Array.from({ length: 11 }, (_, k) => `T ${2400 + k * 1200} ${k + 2} true 0`), 'Z 12 13 false true 0']);
  assert.ok(new DeskHeld(HELD_ID_MIN + 1, 0).object > 300000, 'a capture has an id from its own range');
});
proves(id('capture_follows_the_hand_that_holds_something_never_an_empty_one'), () => {
  // two hands in view from the start: the one that holds something is followed, whichever is listed first
  assert.deepEqual(sides['held-two'], ['T 0 1 true 0', 'T 1200 1 true 0', 'T 2400 2 true 0', 'T 3600 3 true 0', 'Z 3 4 true true 0']);
  // one hand that holds nothing: tried, never followed, nothing kept
  assert.deepEqual(sides['held-empty'], ['T 0 0 false 0', 'T 1200 0 false 0', 'T 2400 0 false 0', 'T 3600 0 false 0', 'Z 0 4 true false 0']);
  // with two hands that both hold something, the longer palm (the one raised to a camera that looks down)
  assert.deepEqual([deskHeldPick([true, true], [9, 12]), deskHeldPick([false, true], [12, 9]), deskHeldPick([true, false], [9, 12]), deskHeldPick([false, false], [9, 12]), deskHeldPick([], [])], [1, 1, 0, 1, -1]);
});
proves(id('capture_followed_hand_must_be_steady_for_a_view'), () => assert.deepEqual(sides['held-moving'], ['T 0 1 true 0', 'Z 1 1 true true 0'], 'followed after the first try; then it never holds still, so no further view is tried'));
proves(id('capture_followed_hand_that_leaves_is_lost_and_followed_again_only_when_it_holds_something'), () => {
  // out of view for half a second: not lost; steady again 400 ms after it is back
  assert.deepEqual(sides['held-blink'], ['T 0 1 true 0', 'T 1200 1 true 0', 'T 2400 2 true 0', 'T 3600 3 true 0', 'T 4800 4 true 0', 'Z 4 5 true true 0']);
  // out of view for 2.5 s: lost once (after a second); back at 4 s it is tried at once and, holding something, followed again
  assert.deepEqual(sides['held-away'], ['T 0 1 true 0', 'T 1200 1 true 0', 'T 4000 2 true 1', 'T 5200 3 true 1', 'T 6400 4 true 1', 'T 7600 5 true 1', 'Z 5 6 true true 1']);
  // the followed hand leaves and another, holding nothing, stays in view: it is tried, and never followed in its place
  assert.deepEqual(sides['held-other'], ['T 0 1 true 0', 'T 1200 1 true 0', 'T 2500 1 false 1', 'T 3700 1 false 1', 'T 4900 1 false 1', 'Z 1 5 true false 1']);
});
proves(id('capture_hand_that_holds_nothing_three_tries_in_a_row_is_no_longer_followed'), () => {
  // it holds something until 3 s; the tries at 3.6, 4.8 and 6.0 s find nothing held: after the third it is not followed
  assert.deepEqual(sides['held-opens'], ['T 0 1 true 0', 'T 1200 1 true 0', 'T 2400 2 true 0', 'T 3600 2 true 0', 'T 4800 2 true 0', 'T 6000 2 false 0', 'T 7200 2 false 0', 'T 8400 2 false 0', 'Z 2 8 true false 0']);
});
// The gates a kept view passes beyond the cut (the Swift side prints the same "G" lines).
const flatGray = new Uint8Array(400).fill(120), stripes = Uint8Array.from({ length: 400 }, (_, i) => (i % 20) % 2 ? 140 : 100), allKept = new Uint8Array(400).fill(1);
const halfKept = Uint8Array.from({ length: 400 }, (_, i) => i % 20 < 10 ? 1 : 0), fewKept = Uint8Array.from({ length: 400 }, (_, i) => i < 60 ? 1 : 0);
const sharp = [deskSharpness(flatGray, allKept, 20, 20), deskSharpness(stripes, allKept, 20, 20), deskSharpness(stripes, halfKept, 20, 20), deskSharpness(stripes, fewKept, 20, 20), deskSharpness(stripes, allKept, 20, 19)];
const signA = Uint8Array.from({ length: 256 }, (_, i) => i), signB = Uint8Array.from({ length: 256 }, (_, i) => Math.min(255, i + 10)), signC = Uint8Array.from({ length: 256 }, (_, i) => 255 - i);
const diffs = [deskViewDifference(signA, signA, 1, 1), deskViewDifference(signA, signB, 1, 1), deskViewDifference(signA, signC, 1, 1), deskViewDifference(signA, signA, 1, 1.3), deskViewDifference(signA, signA, 1, 1.2), deskViewDifference(signA, new Uint8Array(0), 1, 1)];
// (v6.8.8 D1 correction: pushed onto `small` after the M, R, Q and L lines, where tests/support/desk-memory/main.swift prints it)
const gLine = `G ${sharp.map(x => Math.round(x * 100)).join(' ')} D ${diffs.map(x => Math.round(x * 1000)).join(' ')}`;
proves(id('view_gates_sharpness_and_difference'), () => {
  assert.deepEqual(sharp, [0, 80, 80, 0, 0], 'flat is 0; stripes 40 apart are 80; only pixels kept with their neighbours count; under 50 such pixels, or a wrong size, is 0');
  assert.ok(sharp[0] < CAPTURE_SHARP_MIN && sharp[1] >= CAPTURE_SHARP_MIN);
  assert.deepEqual(diffs.slice(0, 2), [0, 0.038], 'the same view is 0; ten gray levels apart is 0.038, under the 0.08 a new view needs');
  assert.ok(diffs[1] < CAPTURE_DIFF_MIN && diffs[2] >= CAPTURE_DIFF_MIN, `the reverse picture differs enough (${diffs[2]})`);
  assert.deepEqual(diffs.slice(3), [1, 0, 1], 'an outline 1.3 times wider is a new view whatever the picture; 1.2 times is not; no last view: 1');
});
proves(id('capture_remembers_the_last_kept_view_until_it_is_ended'), () => {
  const s = new DeskHeld(HELD_ID_MIN + 1, 0);
  s.tried(0); s.done(true, true, 32, 32, signA, 1.5);
  assert.deepEqual([s.views, s.lastSign, s.lastAspect, s.following], [1, signA, 1.5, true]);
  s.tried(1200); s.done(false, true);
  assert.deepEqual([s.views, s.lastSign], [1, signA], 'a try that kept nothing changes neither the count nor the last view');
  s.stop();
  assert.deepEqual([s.capturing, s.feed([sideHand(0.5, 0.45)], 64, 64, 5000)], [false, false], 'ended by the Desk Lab: nothing more is tried');
});
// The cut of what is in the hand (the Swift side prints the same "M" lines from the same grids).
const inSideZone = (x: number, y: number) => { const px = x + 0.5, py = y + 0.5, t = Math.max(0, Math.min(1, (px - 10) / 20)), ex = px - (10 + t * 20), ey = py - 30; return ex * ex + ey * ey <= 36; };
// The last number of each case is the hand's own label (0: Apple's mask did not see the hand as a thing).
const sideCases: Array<[string, [number, number, number, number, number]]> = [['only-hand', [0, 0, 0, 0, 1]], ['hand-and-object', [28, 22, 48, 40, 1]], ['sliver', [26, 35, 58, 45, 1]], ['too-big', [20, 2, 59, 58, 1]], ['too-small', [34, 26, 40, 34, 1]],
  ['nothing-in-the-grip', [45, 5, 55, 15, 0]], ['small-alone', [30, 26, 36, 34, 0]]];
const cuts = Object.fromEntries(sideCases.map(([name, [x0, y0, x1, y1, hand]]) => {
  const g = new Uint8Array(60 * 60);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) g[y * 60 + x] = inSideZone(x, y) ? hand : x >= x0 && x < x1 && y >= y0 && y < y1 ? 2 : 0;
  return [name, deskSideCut(g, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5)];
}));
small.push(...sideCases.map(([n]) => { const c = cuts[n]; return `M ${c.found} ${c.count} ${c.instances} ${c.box.join(' ')} ${c.reason || '-'} ${Math.round(c.ratio * 100)}`; }), `K ${[deskHeldPick([true, true], [9, 12]), deskHeldPick([false, true], [12, 9]), deskHeldPick([true, false], [9, 12]), deskHeldPick([false, false], [9, 12]), deskHeldPick([], [])].join(' ')}`);
// v6.8.8 D0: the same grids measured (deskSideMeasure), the hand taken away by its capsules and by a person mask that is the
// hand's own area; and one grid where hand, arm and object are one instance reaching all four edges.
const sideGrid = ([x0, y0, x1, y1, hand]: [number, number, number, number, number]) => { const g = new Uint8Array(60 * 60); for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) g[y * 60 + x] = inSideZone(x, y) ? hand : x >= x0 && x < x1 && y >= y0 && y < y1 ? 2 : 0; return g; };
const personHand = Uint8Array.from({ length: 3600 }, (_, i) => inSideZone(i % 60, Math.floor(i / 60)) ? 1 : 0);
const spans = Uint8Array.from({ length: 3600 }, (_, i) => { const x = i % 60, y = Math.floor(i / 60); return inSideZone(x, y) || (x < 10 && y >= 27 && y < 34) || x >= 30 ? 1 : 0; });
type Q = ReturnType<typeof deskSideMeasure>;
const qLine = (q: Q) => `Q ${q.instances} ${q.grip} ${q.spanning} ${Math.round(q.largestHandShare * 100)} ${Math.round(q.spanShare * 100)} ${q.kept} ${q.reason || '-'} ${Math.round(q.ratio * 100)}`;
const measured = Object.fromEntries(sideCases.map(([n, c]) => [n, [deskSideMeasure(sideGrid(c), 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5), deskSideMeasure(sideGrid(c), 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, personHand)] as [Q, Q]]));
const spanned: [Q, Q] = [deskSideMeasure(spans, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5), deskSideMeasure(spans, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, personHand)];
small.push(...sideCases.flatMap(([n]) => measured[n].map(qLine)), ...spanned.map(qLine));
// v6.8.8 D1 (the planner's correction): the cut judged against the holding hand in the same picture. The grids are 60 x 60
// at half a grid pixel per label pixel; `palm` 10 grid pixels, so a square palm is 100 grid pixels² = 400 label pixels.
// The Swift side prints the same "L" lines.
const palmsSeen: Array<[number, number, number, number]> = [[0, 30, 30, 10], [100, 31, 30, 10.5], [200, 30, 29, 11], [300, 30, 28, 12], [400, 30, 26, 14], [500, 30, 24, 16], [600, 29, 22, 18], [700, 30, 20, 20], [800, 200, 200, 5], [900, 210, 200, 5]];
const restPalm = deskRestPalm(palmsSeen, 20, 20, 40, 40), fewPalm = deskRestPalm(palmsSeen.slice(0, 2), 20, 20, 40, 40), farPalm = deskRestPalm(palmsSeen.slice(8), 20, 20, 40, 40);
const lifts = [deskLift(21, restPalm), deskLift(8, restPalm), deskLift(100, restPalm), deskLift(20, 0)];
const Z1: Array<[number, number, number, number, number]> = [[10, 30, 30, 30, 6]];
const palmCut = (g: Uint8Array, palm: number, rest = 80) => deskSideCut(g, 60, 60, Z1, rest, 0.5, palm);
// hand, arm and object as one instance touching all four edges (`spans`, above): the old rule's "desk"
// a real surface: one instance over the whole crop, the hand lying on it
const surface = new Uint8Array(3600).fill(1);
// an object so large it fills the crop but for a strip: 2 = the object, the hand its own instance
const filling = Uint8Array.from({ length: 3600 }, (_, i) => inSideZone(i % 60, Math.floor(i / 60)) ? 1 : i % 60 >= 4 ? 2 : 0);
const palmCuts = { spans: palmCut(spans, 10), spansOld: palmCut(spans, 0), surface: palmCut(surface, 10), filling: palmCut(filling, 10), object: palmCut(sideGrid(sideCases[1][1]), 10), objectNear: palmCut(sideGrid(sideCases[1][1]), 10, 1),
  tooBig: palmCut(sideGrid(sideCases[3][1]), 10), tooBigHuge: palmCut(sideGrid(sideCases[3][1]), 5), tooSmall: palmCut(sideGrid(sideCases[6][1]), 2), tooSmallTiny: palmCut(sideGrid(sideCases[6][1]), 20), sliver: palmCut(sideGrid([22, 37, 58, 41, 1]), 12), onlyHand: palmCut(sideGrid(sideCases[0][1]), 10) };
const palmMeasure = deskSideMeasure(spans, 60, 60, Z1, 80, 0.5, null, 10), palmMeasureOld = deskSideMeasure(spans, 60, 60, Z1, 80, 0.5, null, 0), surfaceMeasure = deskSideMeasure(surface, 60, 60, Z1, 80, 0.5, null, 10);
small.push(`L ${Math.round(restPalm * 100)} ${Math.round(fewPalm * 100)} ${Math.round(farPalm * 100)} ${lifts.map(l => Math.round(l * 100)).join(' ')}`,
  ...Object.values(palmCuts).map(c => `L ${c.found} ${c.instances} ${c.reason || '-'} ${Math.round(c.ratio * 100)} ${Math.round(c.palms * 100)}`),
  ...[palmMeasure, palmMeasureOld, surfaceMeasure].map(q => `L ${q.kept} ${q.grip} ${q.spanning} ${q.surface} ${q.reason || '-'} ${Math.round(q.palms * 100)}`));
small.push(gLine);
// v6.8.8 D1 correction: the forearm is trimmed and holds nothing. A 60 x 60 crop, half a grid pixel per label pixel, palm
// 10 grid pixels (20 label pixels): the hand's bones (30,30)–(44,30) r 6, the forearm from the wrist (30,30) back 160
// label pixels (8 palms) r 5. Instance 1: hand and arm as one, the arm a strip wider than its capsule (a sleeve);
// instance 2: the object at the fingers; instance 3: something lying beside the forearm, away from the hand.
const armZones = (flag: boolean): number[][] => [[30, 30, 44, 30, 6], flag ? [30, 30, -130, 30, 5, 1] : [30, 30, -130, 30, 5]];
const inArmHand = (x: number, y: number) => { const px = x + 0.5, py = y + 0.5, t = Math.max(0, Math.min(1, (px - 30) / 14)), ex = px - (30 + t * 14), ey = py - 30; return ex * ex + ey * ey <= 36; };
const armGrid = Uint8Array.from({ length: 3600 }, (_, i) => { const x = i % 60, y = Math.floor(i / 60); return inArmHand(x, y) || (x < 30 && y >= 22 && y < 36) ? 1 : x >= 46 && x < 56 && y >= 24 && y < 36 ? 2 : x >= 2 && x < 14 && y >= 36 && y < 44 ? 3 : 0; });
// v6.8.8 D2: the cut now keeps only what is new at the hand, so these cuts are given the picture with no hand in it: in
// it nothing lay where the instances are (everything at the hand is new), and the background is the same. That keeps
// this proof about the forearm; the cut without a picture, and with old things at the hand, is proved below ("N").
const armNow = Uint8Array.from(armGrid, l => l ? 200 : 100), armEmpty = new Uint8Array(3600).fill(100);
const armCuts = { fixed: deskSideCut(armGrid, 60, 60, armZones(true), 80, 0.5, 10, armNow, armEmpty), unflagged: deskSideCut(armGrid, 60, 60, armZones(false), 80, 0.5, 10, armNow, armEmpty), old: deskSideCut(armGrid, 60, 60, armZones(true), 80, 0.5, 0, armNow, armEmpty) };
const armMeasure = deskSideMeasure(armGrid, 60, 60, armZones(true), 80, 0.5, null, 10);
small.push(...Object.values(armCuts).map(c => `F ${c.found} ${c.instances} ${c.count} ${c.reason || '-'} ${Math.round(c.palms * 100)} ${Math.round(c.behindShare * 100)} ${Math.round(c.handShare * 100)}`),
  `F ${armMeasure.kept} ${armMeasure.grip} ${armMeasure.reason || '-'} ${Math.round(armMeasure.palms * 100)}`);
proves(id('forearm_is_trimmed_and_holds_nothing'), () => {
  assert.equal(HELD_BEHIND_PALMS, 1);
  const { fixed, unflagged, old } = armCuts, at = (c: typeof fixed, x: number, y: number) => c.keep[y * 60 + x];
  assert.deepEqual([unflagged.instances, old.instances], [3, 3], 'before: what lay beside the forearm was "in the grip" and kept whole');
  assert.equal(fixed.instances, 2, 'now: only the hand’s own bones make a grip');
  assert.deepEqual([at(unflagged, 6, 42), at(fixed, 6, 42)], [1, 0], 'the thing beside the arm is no longer in the kept shape');
  assert.deepEqual([at(unflagged, 4, 23), at(fixed, 4, 23)], [1, 0], 'the sleeve more than a palm behind the wrist is trimmed');
  assert.equal(at(fixed, 24, 23), 1, 'within a palm of the wrist it is still kept (an object can reach back past the heel of the hand)');
  assert.equal(at(fixed, 54, 30), 1, 'the object at the fingers is kept');
  assert.ok(fixed.found && fixed.palms < unflagged.palms, `fewer square palms: ${fixed.palms} against ${unflagged.palms}`);
  assert.ok(fixed.behindShare > 0 && fixed.behindShare < 1, `the share trimmed behind the wrist is reported: ${fixed.behindShare}`);
  assert.deepEqual([unflagged.behindShare, old.behindShare], [0, -1], 'nothing is trimmed without a forearm capsule; the old cut reports none');
  assert.ok(fixed.handShare <= unflagged.handShare + 0.25, 'what was trimmed does not count as hand');
  assert.deepEqual([armMeasure.kept, armMeasure.reason, armMeasure.palms, armMeasure.grip], [fixed.found, fixed.reason, fixed.palms, 2], 'the measure says what the cut says');
});
// v6.8.8 D2: the cut keeps what is new at the hand, not what is near it (Checkpoint D1R: a USB stick held a few
// centimetres above the keyboard came out as a piece of the keyboard). A 60 x 60 crop, half a grid pixel per label
// pixel, palm 10: the hand its own instance (1); a keyboard band under the fingers (2), as dark in the picture with no
// hand as now; a stick at the fingers (3), not there before. The Swift side prints the same "N" lines.
const nGrid = (stick: boolean) => Uint8Array.from({ length: 3600 }, (_, i) => { const x = i % 60, y = Math.floor(i / 60); return inSideZone(x, y) ? 1 : stick && x >= 30 && x < 42 && y >= 26 && y < 34 ? 3 : y >= 38 && y < 50 ? 2 : 0; });
const nShade = (stick: boolean, now: boolean) => Uint8Array.from({ length: 3600 }, (_, i) => { const x = i % 60, y = Math.floor(i / 60); return inSideZone(x, y) ? 180 : stick && now && x >= 30 && x < 42 && y >= 26 && y < 34 ? 200 : y >= 38 && y < 50 ? 60 : 100; });
// the exposure moved: the whole picture is 30 levels brighter than the one with no hand
const nBright = Uint8Array.from(nShade(true, true), v => Math.min(255, v + 30));
const newCuts = {
  trusted: deskSideCut(nGrid(true), 60, 60, Z1, 80, 0.5, 10, nShade(true, true), nShade(true, false)),
  nothingNew: deskSideCut(nGrid(false), 60, 60, Z1, 80, 0.5, 10, nShade(false, true), nShade(false, false)),
  noPicture: deskSideCut(nGrid(true), 60, 60, Z1, 80, 0.5, 10),
  untrusted: deskSideCut(nGrid(true), 60, 60, Z1, 80, 0.5, 10, nBright, nShade(true, false)),
  noise: deskSideCut(nGrid(true), 60, 60, Z1, 80, 0.5, 10, Uint8Array.from(nShade(true, true), (v, i) => v + (i % 2 ? NEW_TOL : -NEW_TOL)), nShade(true, false)),
  old: deskSideCut(nGrid(true), 60, 60, Z1, 80, 0.5, 0, nShade(true, true), nShade(true, false)) };
small.push(...Object.values(newCuts).map(c => `N ${c.found} ${c.instances} ${c.count} ${c.reason || '-'} ${c.newPicture} ${c.newTrusted} ${Math.round(c.newGuard * 100)} ${c.newShares.map(v => Math.round(v * 100)).join(',') || '-'} ${c.newRefused} ${c.newFallback}`));
proves(id('capture_cut_keeps_what_is_new_at_the_hand_not_what_is_near'), () => {
  assert.deepEqual([NEW_TOL, NEW_MOST, NEW_GUARD, NEW_GUARD_MIN], [20, 0.5, 0.5, 0.05], 'the first values');
  const { trusted, nothingNew, noPicture, untrusted, noise, old } = newCuts, at = (c: typeof trusted, x: number, y: number) => c.keep[y * 60 + x];
  assert.deepEqual([trusted.found, trusted.newPicture, trusted.newTrusted, trusted.newGuard, trusted.newShares, trusted.newRefused, trusted.newFallback], [true, true, true, 0, [1], 1, false], 'the stick is new; the keyboard was there before the hand came');
  assert.deepEqual([at(trusted, 38, 30), at(trusted, 20, 45)], [1, 0], 'the copy is the stick, not a piece of the keyboard');
  assert.deepEqual([nothingNew.found, nothingNew.reason, nothingNew.newRefused], [false, 'nothing-new', 1], 'only the keyboard at the hand: refused because nothing there was new (not "mostly your hand")');
  assert.deepEqual([noPicture.newPicture, noPicture.newFallback, noPicture.found, at(noPicture, 38, 30), at(noPicture, 20, 45)], [false, true, true, 1, 0], 'no picture with no hand: only the instance most inside the grip, never every instance that touches it');
  assert.deepEqual([untrusted.newPicture, untrusted.newTrusted, untrusted.newGuard, untrusted.newFallback, at(untrusted, 20, 45)], [true, false, 1, true, 0], 'the exposure moved: the comparison is not trusted for that try, and the same one instance is used');
  assert.deepEqual([noise.newTrusted, noise.newRefused, noise.found], [true, 1, true], 'differences of the tolerance itself are noise, not new');
  assert.deepEqual([old.newPicture, old.newFallback, at(old, 20, 45)], [false, false, 1], 'the old cut (no palm, the measuring switch only) is unchanged: every instance in the grip');
  // the hand's own instance gives nothing: it is never judged, so "only your hand" stays what it was
  assert.equal(deskSideCut(sideGrid(sideCases[0][1]), 60, 60, Z1, 80, 0.5, 10, new Uint8Array(3600), new Uint8Array(3600)).reason, 'only-hand');
});
proves(id('palm_at_the_desk_is_the_lower_quartile_of_palms_seen_near_the_object'), () => {
  // measured only (it decides nothing): eight palms near the box, 10 to 20 pixels long as the hand rises; two far away (5) never count
  assert.equal(restPalm, 10.5, 'the lower quartile: the hand at the desk, not one bad frame');
  assert.equal(fewPalm, 0, 'fewer than three palms near the object: not known');
  assert.equal(farPalm, 0, 'palms away from the object say nothing');
  assert.deepEqual(lifts, [2, 1, 4, 1], 'lift: twice as near; never under 1; at most 4; 1 when the palm at the desk is not known');
});
proves(id('held_object_is_sized_in_palm_lengths_of_the_holding_hand_not_against_its_outline_at_rest'), () => {
  assert.deepEqual([HELD_MIN_PALM2, HELD_MAX_PALM2, HELD_SLIVER_PALMS], [0.1, 12, 0.2]);
  const o = palmCuts.object, near = palmCuts.objectNear;
  assert.deepEqual([o.found, o.reason], [true, '']); assert.ok(o.palms >= HELD_MIN_PALM2 && o.palms <= HELD_MAX_PALM2, `kept at ${o.palms} square palms`);
  assert.deepEqual([near.found, near.palms, near.ratio > 6], [true, o.palms, true], 'the same picture with a tiny outline at rest: over 6 times it, and still kept. The area at rest decides nothing');
  assert.equal(deskSideCut(sideGrid(sideCases[1][1]), 60, 60, Z1, 1, 0.5).reason, 'too-big', 'the old cut (no palm) judged that against the outline at rest');
  // distance: the same grid seen twice as near is the same number of square palms (every length doubles, the palm too)
  assert.equal(deskSideCut(sideGrid(sideCases[1][1]), 60, 60, Z1, 80, 1, 20).palms, o.palms);
  // the limits, from what a hand can hold
  assert.deepEqual([palmCuts.tooBig.found, palmCuts.tooBig.reason], [true, ''], `a big object is in the band at ${palmCuts.tooBig.palms} square palms`);
  assert.deepEqual([palmCuts.tooBigHuge.reason, palmCuts.tooBigHuge.palms > HELD_MAX_PALM2], ['too-big', true], 'over 12 square palms is not something in the hand');
  assert.deepEqual([palmCuts.tooSmall.found, palmCuts.tooSmallTiny.reason, palmCuts.tooSmallTiny.palms < HELD_MIN_PALM2], [true, 'too-small', true], 'the same small thing: kept beside a small hand, a scrap (under a tenth of a square palm) beside a large one');
  assert.equal(palmCuts.sliver.reason, 'sliver', 'a strip under a fifth of a palm wide');
  assert.equal(palmCuts.onlyHand.reason, 'only-hand', 'nothing but the hand is still nothing');
});
proves(id('desk_rule_takes_the_hand_away_first_and_judges_what_is_left'), () => {
  assert.equal(SIDES_SURFACE, 0.85); assert.equal(SIDES_CROP_PALMS, 2.5, 'the crop grew from 1.5 palms');
  // hand, arm and object as one instance touching all four edges: the old rule called it the desk (the receipt's cause)
  assert.deepEqual([palmCuts.spansOld.instances, palmCuts.spansOld.reason], [0, 'no-foreground'], 'old: skipped because its box touches four edges');
  assert.deepEqual([palmCuts.spans.instances, palmCuts.spans.reason], [1, ''], 'new: what is left once the hand is taken away does not fill the crop, so it is the object');
  assert.equal(palmCuts.spans.found, true);
  // a real desk surface is still rejected: with the hand taken away it fills everything that is not hand
  assert.deepEqual([palmCuts.surface.instances, palmCuts.surface.reason], [0, 'no-foreground'], 'the desk under the hand');
  assert.deepEqual([palmCuts.filling.instances, palmCuts.filling.reason], [1, 'only-hand'], 'an instance filling 85% or more of the crop that is not hand is a surface: skipped, so only the hand’s own instance is left');
  assert.deepEqual([palmMeasure.kept, palmMeasure.reason, palmMeasure.palms, palmMeasure.spanning, palmMeasure.surface], [palmCuts.spans.found, palmCuts.spans.reason, palmCuts.spans.palms, 1, 0], 'the measure says what the cut says');
  assert.deepEqual([palmMeasureOld.kept, palmMeasureOld.reason, palmMeasureOld.spanning], [false, 'no-foreground', 1], 'and the old cut beside it, on the same grid');
  assert.deepEqual([surfaceMeasure.surface, surfaceMeasure.reason], [1, 'no-foreground']);
});
proves(id('measured_cut_says_how_much_of_the_crop_a_skipped_instance_fills'), () => {
  assert.equal(spanned[0].spanShare, Math.round(spans.reduce((a, b) => a + b, 0) / 3600 * 100) / 100, 'the one instance skipped as the desk');
  assert.equal(measured['hand-and-object'][0].spanShare, -1, 'nothing skipped: -1');
});
proves(id('measured_cut_is_the_side_cut_counted_step_by_step'), () => {
  for (const [n] of sideCases) {
    const [q, c] = [measured[n][0], cuts[n]];
    assert.deepEqual([q.kept, q.reason, q.ratio, q.grip - q.spanning], [c.found, c.reason, c.ratio, c.instances], `${n}: with the capsules the measure says what deskSideCut says`);
  }
  assert.deepEqual([measured['hand-and-object'][0].instances, measured['hand-and-object'][0].grip, measured['nothing-in-the-grip'][0].grip], [2, 2, 0], 'instances in the grid, and those reaching the grip');
  assert.equal(measured['only-hand'][0].largestHandShare, 1, 'the largest instance is all hand');
  assert.equal(measured['nothing-in-the-grip'][0].largestHandShare, 0, 'the largest instance is no hand at all');
  assert.deepEqual([measured['hand-and-object'][1].kept, measured['hand-and-object'][1].reason], [true, ''], 'a person mask that is the hand keeps the object too');
});
proves(id('measured_cut_names_an_instance_skipped_as_the_desk'), () => {
  // hand, arm and object as one instance reaching all four edges of the crop: today's cut calls that "no-foreground"
  assert.deepEqual([spanned[0].instances, spanned[0].grip, spanned[0].spanning, spanned[0].reason], [1, 1, 1, 'no-foreground']);
  assert.equal(deskSideCut(spans, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5).reason, 'no-foreground', 'the same grid through deskSideCut');
  assert.equal(deskSideMeasure(new Uint8Array(4), 2, 2, [], 80, 1, new Uint8Array(3)).reason, 'no-mask', 'a mask of the wrong size measures nothing');
});
proves(id('side_cut_keeps_what_is_in_the_hand_not_the_hand'), () => {
  assert.deepEqual([cuts['only-hand'].found, cuts['only-hand'].count], [false, 0], 'a mask that is only the hand is no view');
  assert.equal(cuts['hand-and-object'].found, true);
  assert.deepEqual(cuts['hand-and-object'].box, [28, 22, 48, 40], 'the object\'s box, the hand cut away');
  assert.ok(cuts['hand-and-object'].count < 20 * 18 && cuts['hand-and-object'].keep[30 * 60 + 29] === 0, 'without the hand\'s own pixels');
  assert.deepEqual([cuts.sliver.found, cuts['too-big'].found, cuts['too-small'].found], [false, false, false], 'a sliver, a much bigger and a much smaller thing are no view');
  assert.ok(cuts.sliver.count * 0.25 >= 20, 'the sliver is refused for its shape, not its area');
});
proves(id('side_cut_says_why_it_found_no_view'), () => {
  const why = Object.fromEntries(sideCases.map(([n]) => [n, cuts[n].reason]));
  assert.deepEqual(why, { 'only-hand': 'only-hand', 'hand-and-object': '', sliver: 'sliver', 'too-big': 'too-big', 'too-small': 'only-hand', 'nothing-in-the-grip': 'no-foreground', 'small-alone': 'too-small' },
    'a big hand with a speck in it is "mostly your hand"; the same speck with no hand seen is too small; nothing reaching into the grip is no foreground');
  assert.equal(cuts['only-hand'].ratio, 0); assert.equal(cuts['nothing-in-the-grip'].ratio, 0);
  for (const n of ['too-big', 'sliver', 'small-alone', 'hand-and-object']) assert.equal(cuts[n].ratio, Math.round(cuts[n].count * 0.25 / 80 * 100) / 100, `${n}: kept area against the area at rest`);
  assert.ok(cuts['too-big'].ratio > 6 && cuts['small-alone'].ratio < 0.25 && cuts.sliver.ratio >= 0.25, JSON.stringify(why));
  assert.equal(deskSideCut(new Uint8Array(4), 2, 2, [], 0, 1).ratio, -1, 'no size at rest: no ratio');
});

const S = id('swift_matches_the_twin');
const tool = findSwiftc();
if (!tool) notRun(S, swiftcMissingReason());
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-desk-memory-'));
  const names = Object.keys(clips);
  for (const name of names) writeFileSync(join(dir, `${name}.deskclip`), encodeClip(clips[name]));
  for (const name of Object.keys(sideClips)) writeFileSync(join(dir, `${name}.deskclip`), encodeClip(sideClips[name]));
  const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-o', join(dir, 'dm'), join(process.cwd(), 'tests/support/desk-memory/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/DeskMemory.swift')], { encoding: 'utf8', timeout: 600000 });
  proves({ ...S, sourceRef: `${S.sourceRef} compiled with ${tool.version}` }, () => {
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
    const all = [...names, ...Object.keys(sideClips)];
    const out = spawnSync(join(dir, 'dm'), all.map(n => join(dir, `${n}.deskclip`)), { encoding: 'utf8', maxBuffer: 1 << 24 });
    const want = [...names.flatMap(n => [`CLIP ${n}.deskclip`, ...runs[n].lines]), ...Object.keys(sideClips).flatMap(n => [`CLIP ${n}.deskclip`, ...sides[n]]), ...small].join('\n');
    // v6.8.8 D1 correction: a receipt keeps only an assertion's first line, so that line names the first line that
    // differs, with both sides (they are numbers and codes).
    const got = out.stdout.trim().split('\n'), exp = want.split('\n');
    const k = exp.findIndex((l, i) => got[i] !== l), first = k >= 0 ? k : got.length > exp.length ? exp.length : -1;
    assert.equal(first, -1, `line ${first + 1} differs: Swift printed ${JSON.stringify(got[first] ?? '(no line)')}, the twin ${JSON.stringify(exp[first] ?? '(no line)')}; Swift ${got.length} lines, the twin ${exp.length}. ${out.stderr.slice(0, 200)}`);
    assert.equal(out.stdout.trim(), want, out.stderr);
  });
}
finishEvidenceSuite('v6.8.7.3 Desk Lab — desk memory on generated scenes (JavaScript twin; Swift when a toolchain is present)');
