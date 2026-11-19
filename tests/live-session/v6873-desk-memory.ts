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
import { applyHomography, convexHull, decodeClip, deskAgreement, deskHomography, deskInstanceAt, deskInstanceShape, deskLift, deskRestPalm, deskSideCut, deskSideMeasure, DeskSides, deskSidesLines, encodeClip, invert3, replayClip } from '../../scripts/tai-native/desk-memory.mjs';
import { fixtureClip, OBJECTS, SCENES } from '../../scripts/tai-native/desk-fixtures.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const id = (name: string) => ({ claim: undefined as never, id: `v6873.desk.${name}`, evidence: 'artifact' as const, sourceRef: 'scripts/tai-native/desk-memory.mjs ↔ Senses/DeskMemory.swift' });
const clips = Object.fromEntries(Object.entries(SCENES).map(([name, script]) => [name, fixtureClip(script, { seconds: name === 'threeObjects' ? 10 : 6 })]));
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
const sideClip = (seconds: number, at: (t: number) => [number, number] | null) => {
  const frames = [];
  for (let k = 0; k < seconds * 10; k++) { const t = k * 100, p = at(t); frames.push({ t, hands: p ? [sideHand(+p[0].toFixed(4), +p[1].toFixed(4))] : [], luma: new Uint8Array(64 * 64) }); }
  return decodeClip(encodeClip({ w: 64, h: 64, corners: [[0, 1], [1, 1], [1, 0], [0, 0]], frames }));
};
const jitter = (t: number) => Math.sin(t / 37) * 0.002;
const sideClips: Record<string, ReturnType<typeof sideClip>> = {
  'sides-steady': sideClip(12, t => [0.5 + jitter(t), 0.45 + jitter(t + 11)]),
  'sides-moving': sideClip(8, t => [0.5 + 0.2 * Math.sin(t / 400), 0.45 + 0.2 * Math.cos(t / 400)]),
  'sides-late': sideClip(33, t => (t >= 30100 ? [0.5, 0.45] : null)),
  'sides-away': sideClip(6, t => (t < 1500 || t >= 2500 ? [0.5, 0.45] : null)),
};
const sides = Object.fromEntries(Object.entries(sideClips).map(([n, c]) => [n, deskSidesLines(c, 40) as string[]]));
proves(id('sides_steady_hand_adds_views_up_to_four'), () => {
  // first try after 400 ms steady; then every 1200 ms; the second finds nothing and adds nothing; the fifth view is refused
  assert.deepEqual(sides['sides-steady'], ['T 400 1', 'T 1600 1', 'T 2800 2', 'T 4000 3', 'T 5200 4', 'Z 4 5 true']);
});
proves(id('sides_moving_hand_takes_no_view'), () => assert.deepEqual(sides['sides-moving'], ['Z 0 0 false']));
proves(id('sides_end_thirty_seconds_after_the_pickup'), () => assert.deepEqual(sides['sides-late'], ['Z 0 0 true']));
proves(id('sides_hand_must_be_in_view_and_steady_again_after_leaving'), () => {
  // in view 0–1.5 s (tries at 400), out 1.5–2.5 s, back: steady again only 400 ms after it returned (2900), and 1200 ms after the last try
  assert.deepEqual(sides['sides-away'], ['T 400 1', 'T 2900 1', 'T 4100 2', 'T 5300 3', 'Z 3 4 false']);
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
const back = new DeskSides(1, 40, 32, 32, 0);
back.setDown(300); const farBefore = back.ended; back.setDown(50);
small.push(...sideCases.map(([n]) => { const c = cuts[n]; return `M ${c.found} ${c.count} ${c.instances} ${c.box.join(' ')} ${c.reason || '-'} ${Math.round(c.ratio * 100)}`; }), `R ${farBefore} ${back.ended}`);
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
// v6.8.8 D1: the band follows the lift. The palm at the desk from palms seen near the object's box (20..40 square);
// then the "too-big" grid cut with the upper limit widened by lift² (the Swift side prints the same "L" lines).
const palmsSeen: Array<[number, number, number, number]> = [[0, 30, 30, 10], [100, 31, 30, 10.5], [200, 30, 29, 11], [300, 30, 28, 12], [400, 30, 26, 14], [500, 30, 24, 16], [600, 29, 22, 18], [700, 30, 20, 20], [800, 200, 200, 5], [900, 210, 200, 5]];
const restPalm = deskRestPalm(palmsSeen, 20, 20, 40, 40), fewPalm = deskRestPalm(palmsSeen.slice(0, 2), 20, 20, 40, 40), farPalm = deskRestPalm(palmsSeen.slice(8), 20, 20, 40, 40);
const lifts = [deskLift(21, restPalm), deskLift(8, restPalm), deskLift(100, restPalm), deskLift(20, 0)];
const tooBigGrid = sideGrid(sideCases[3][1]);
const raisedCuts = [1, 2, 4].map(r => deskSideCut(tooBigGrid, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, r));
const raisedMeasure = deskSideMeasure(tooBigGrid, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, null, 4);
small.push(`L ${Math.round(restPalm * 100)} ${Math.round(fewPalm * 100)} ${Math.round(farPalm * 100)} ${lifts.map(l => Math.round(l * 100)).join(' ')}`,
  ...raisedCuts.map(c => `L ${c.found} ${c.reason || '-'} ${Math.round(c.ratio * 100)}`), `L ${raisedMeasure.kept} ${raisedMeasure.reason || '-'} ${Math.round(raisedMeasure.ratio * 100)}`);
proves(id('palm_at_the_desk_is_the_lower_quartile_of_palms_seen_near_the_object'), () => {
  // eight palms near the box, 10 to 20 pixels long as the hand rises; two far away (5) never count
  assert.equal(restPalm, 10.5, 'the lower quartile: the hand at the desk, not one bad frame');
  assert.equal(fewPalm, 0, 'fewer than three palms near the object: not known');
  assert.equal(farPalm, 0, 'palms away from the object say nothing');
  assert.deepEqual(lifts, [2, 1, 4, 1], 'lift: twice as near; never under 1; at most 4; 1 when the palm at the desk is not known');
});
proves(id('area_band_follows_the_lift_on_its_upper_limit_only'), () => {
  const [flat, twice, four] = raisedCuts;
  assert.ok(flat.ratio > 6, `the grid's kept area is over 6 times the area at rest (${flat.ratio})`);
  assert.deepEqual([flat.found, flat.reason], [false, 'too-big'], 'lift 1: the band as it was');
  assert.deepEqual([four.found, four.reason, four.ratio], [true, '', flat.ratio], 'raised 4 (lift 2): the same cut is kept; the ratio is still against the area at rest');
  assert.equal(twice.reason, flat.ratio > 12 ? 'too-big' : '', 'raised 2 keeps it only up to 12 times');
  assert.deepEqual([raisedMeasure.kept, raisedMeasure.reason, raisedMeasure.ratio], [four.found, four.reason, four.ratio], 'the measure says what the cut says');
  // the lower limit does not move: what was too small or only hand stays so however high it is held
  for (const n of ['too-small', 'only-hand', 'sliver', 'nothing-in-the-grip']) {
    const c = sideCases.find(([name]) => name === n)![1];
    assert.equal(deskSideCut(sideGrid(c), 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, 16).reason, cuts[n].reason, n);
  }
  assert.equal(deskSideCut(tooBigGrid, 60, 60, [[10, 30, 30, 30, 6]], 80, 0.5, 0.2).reason, 'too-big', 'a lift under 1 never narrows the band');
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
  assert.deepEqual([farBefore, back.ended], [false, true], 'only something of about its size set down ends the views');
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
    assert.equal(out.stdout.trim(), want, out.stderr);
  });
}
finishEvidenceSuite('v6.8.7.3 Desk Lab — desk memory on generated scenes (JavaScript twin; Swift when a toolchain is present)');
