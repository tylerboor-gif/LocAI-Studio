// v6.8.7.3 Desk Lab rework (D1–D3) — desk memory on generated desk scenes (no camera, no owner content):
//   a hand over a keyboard with nothing moved → no object; an object set down → that object only; something taken away →
//   removed; a colour shift → no object; a bumped camera → the desk is relearned; a quiet desk → nothing and no noise.
// The JavaScript twin (scripts/tai-native/desk-memory.mjs) always runs. With a Swift toolchain the same clips go through
// Senses/DeskMemory.swift and every event line must match (NOT RUN without one; the sandbox Mac has it).
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { applyHomography, convexHull, decodeClip, deskAgreement, deskHomography, deskInstanceAt, deskInstanceShape, encodeClip, invert3, replayClip } from '../../scripts/tai-native/desk-memory.mjs';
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

const S = id('swift_matches_the_twin');
const tool = findSwiftc();
if (!tool) notRun(S, swiftcMissingReason());
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-desk-memory-'));
  const names = Object.keys(clips);
  for (const name of names) writeFileSync(join(dir, `${name}.deskclip`), encodeClip(clips[name]));
  const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-o', join(dir, 'dm'), join(process.cwd(), 'tests/support/desk-memory/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/DeskMemory.swift')], { encoding: 'utf8', timeout: 600000 });
  proves({ ...S, sourceRef: `${S.sourceRef} compiled with ${tool.version}` }, () => {
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
    const out = spawnSync(join(dir, 'dm'), names.map(n => join(dir, `${n}.deskclip`)), { encoding: 'utf8', maxBuffer: 1 << 24 });
    const want = [...names.flatMap(n => [`CLIP ${n}.deskclip`, ...runs[n].lines]), ...small].join('\n');
    assert.equal(out.stdout.trim(), want, out.stderr);
  });
}
finishEvidenceSuite('v6.8.7.3 Desk Lab — desk memory on generated scenes (JavaScript twin; Swift when a toolchain is present)');
