// v6.8.7.3 Desk Lab rework (D1, D3, D4) — the desk's objects and how Ty selects them, off the Mac, with a controlled clock:
// DeskInventory numbers what desk memory outlines (at most twelve, away and back under the same number, three agreement
// signals, dashed with fewer than two); DeskSelector selects by pointing (0.4 s; a second more lifts) or by an open hand
// closing over an object, survives a short dropout, asks what is at an empty spot, and never reads the hand's apparent
// size. Also the marked work area (deskGeometry.ts): which four clicks make one, desk coordinates, "away from you", and
// the corners kept per camera.
import '../support/setup';
import assert from 'node:assert/strict';
import { DeskInventory, DeskSelector, MAX_OBJECTS, type SelectEvent } from '../../src/utils/tai/senses/deskObjects';
import { DeskArea, validCorners, saveCorners, savedCorners } from '../../src/utils/tai/senses/deskGeometry';
import type { DeskCorners, DeskEventInfo, DeskObjectInfo } from '../../src/utils/tai/senses/deskProtocol';
import type { LiftBox } from '../../src/utils/tai/senses/objectLift';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const A = 16 / 9;
type Shape = 'open' | 'pinch' | 'fist' | 'point';
/** A synthetic hand with its palm centre at (x, y), fingers up the picture (as in v6873-replica-gestures.ts). `scale`
 *  makes it look bigger. Pointing, its index tip is at (x − 0.0525, y − 0.25) and the finger points straight up. */
function hand(shape: Shape, x = 0.5, y = 0.5, o: { scale?: number } = {}): TrackedHand {
  const k = o.scale ?? 1;
  const at = (dx: number, dy: number): [number, number, number] => [x + dx * k, y + (dy + 0.12) * k, 0.95];
  const joints: TrackedHand['joints'] = { wrist: at(0, 0) };
  (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => {
    const px = (i - 1.5) * 0.035, up = shape === 'open' || ((shape === 'pinch' || shape === 'point') && f === 'index');
    joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, up ? -0.24 : -0.16); joints[`${f}DIP`] = at(px, up ? -0.31 : -0.11); joints[`${f}Tip`] = at(px, up ? -0.37 : -0.08);
  });
  joints.thumbCMC = at(-0.05, -0.05); joints.thumbMP = at(-0.09, -0.1); joints.thumbIP = at(-0.12, -0.14); joints.thumbTip = shape === 'pinch' ? at(-0.0625, -0.36) : at(-0.15, -0.18);
  return { chirality: 'right', confidence: 0.95, joints };
}
const tipOf = (x: number, y: number) => ({ x: x - 0.0525, y: y - 0.25 });
const square = (b: LiftBox): Array<[number, number]> => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
let ids = 0;
const ev = (kind: DeskEventInfo['kind'], box: LiftBox, id = ++ids): DeskEventInfo => ({ id, kind, box, outline: square(box), share: Math.round(box.w * box.h * 1000) / 1000, cells: 4, live: 1, ref: 1 });
const info = (id: number, o: Partial<DeskObjectInfo> = {}): DeskObjectInfo => ({ id, found: true, fromInstance: true, instances: 2, inside: 0.9, cover: 0.85, score: 0.85, picture: true, ...o });

proves({ ...C, id: 'v6873.desk.inventory_numbers_away_and_back', sourceRef: 'DeskInventory.event: appeared → numbered 1, 2, 3; removed → away; same size elsewhere → returned under its number; changed on its spot → moved' }, () => {
  const inv = new DeskInventory();
  const pen = { x: 0.1, y: 0.5, w: 0.15, h: 0.04 }, box = { x: 0.5, y: 0.3, w: 0.1, h: 0.12 }, card = { x: 0.3, y: 0.2, w: 0.09, h: 0.08 };
  const made = [pen, box, card].map(b => inv.event(ev('appeared', b), 1000));
  assert.deepEqual(made.map(c => [c.what, c.object!.number]), [['appeared', 1], ['appeared', 2], ['appeared', 3]]);
  assert.ok(inv.objects().every(o => o.state === 'resting'));
  const gone = inv.event(ev('removed', { ...box, x: box.x + 0.01 }), 2000);
  assert.equal(gone.what, 'removed'); assert.equal(gone.object!.number, 2); assert.equal(inv.get(2)!.state, 'away'); assert.equal(inv.get(2)!.awayAt, 2000);
  assert.equal(inv.at(0.55, 0.36), null, 'an object that is away is not at its old spot');
  const back = inv.event(ev('appeared', { ...box, x: 0.7, y: 0.6 }), 3000);
  assert.equal(back.what, 'returned'); assert.equal(back.object!.number, 2, 'set down elsewhere, the same number'); assert.equal(inv.get(2)!.state, 'resting'); assert.equal(inv.get(2)!.box.x, 0.7);
  const shifted = inv.event(ev('changed', { ...pen, x: 0.11, w: 0.16 }), 4000);
  assert.equal(shifted.what, 'moved'); assert.equal(shifted.object!.number, 1); assert.equal(inv.get(1)!.box.w, 0.16);
  assert.equal(inv.objects().length, 3, 'nothing new was born');
  const other = inv.event(ev('appeared', { x: 0.8, y: 0.1, w: 0.12, h: 0.12 }), 5000);
  assert.equal(other.what, 'appeared'); assert.equal(other.object!.number, 4, 'a different object gets the next number');
  inv.clear(); assert.equal(inv.objects().length, 0); assert.equal(inv.event(ev('appeared', pen), 6000).object!.number, 1, 'a new run counts from 1');
});

proves({ ...C, id: 'v6873.desk.inventory_agreement_and_dashed_outline', sourceRef: 'DeskInventory.refine / pointed: region, instance and movement; dashed with fewer than two; a pointed object is dashed until it moves' }, () => {
  const inv = new DeskInventory();
  const a = inv.event(ev('appeared', { x: 0.1, y: 0.1, w: 0.1, h: 0.1 }), 0).object!, b = inv.event(ev('appeared', { x: 0.5, y: 0.5, w: 0.1, h: 0.1 }), 0).object!;
  assert.deepEqual([a.agreement, a.dashed, a.picture], [0.33, true, false], 'the changed region alone: dashed');
  const refined = { x: 0.11, y: 0.11, w: 0.08, h: 0.08 };
  assert.equal(inv.refine(info(a.pictureId!, { box: refined, outline: square(refined) })).what, 'refined');
  assert.deepEqual([inv.get(1)!.agreement, inv.get(1)!.dashed, inv.get(1)!.picture, inv.get(1)!.instanceScore], [0.67, false, true, 0.85], 'Apple’s instance agrees: solid');
  assert.deepEqual(inv.get(1)!.box, refined, 'the outline follows the instance');
  inv.refine(info(b.pictureId!, { fromInstance: false, score: 0.2, box: { x: 0, y: 0, w: 1, h: 1 }, outline: square({ x: 0, y: 0, w: 1, h: 1 }) }));
  assert.deepEqual([inv.get(2)!.agreement, inv.get(2)!.dashed, inv.get(2)!.picture], [0.33, true, true], 'the instance disagrees: still dashed, still has its picture');
  assert.deepEqual(inv.get(2)!.box, { x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, 'and the outline stays the changed region');
  assert.equal(inv.refine(info(99999)).what, 'ignored');
  // Pointed at something that never moved: Apple's instance only.
  const spot = { x: 0.3, y: 0.7, w: 0.12, h: 0.1 };
  const p = inv.pointed(info(100001, { box: spot, outline: square(spot) }), 10);
  assert.equal(p.what, 'pointed'); assert.equal(p.object!.number, 3); assert.deepEqual([p.object!.agreement, p.object!.dashed, p.object!.picture], [0.33, true, true]);
  assert.equal(inv.pointed(info(100002, { box: spot, outline: square(spot) }), 20).object!.number, 3, 'pointing again finds the same one');
  assert.equal(inv.pointed(info(100003, { found: false, reason: 'nothing-there' }), 30).what, 'ignored');
  inv.event(ev('changed', { ...spot, x: 0.31 }), 40);
  assert.deepEqual([inv.get(3)!.agreement, inv.get(3)!.dashed], [1, false], 'once it moves, all three agree');
});

proves({ ...C, id: 'v6873.desk.inventory_holds_twelve', sourceRef: `DeskInventory.room: at most MAX_OBJECTS (${MAX_OBJECTS}); the oldest object that is away goes first; twelve at rest → nothing added` }, () => {
  const inv = new DeskInventory();
  const at = (i: number): LiftBox => ({ x: 0.02 + (i % 6) * 0.16, y: 0.1 + Math.floor(i / 6) * 0.3, w: 0.05 + i * 0.004, h: 0.05 });
  for (let i = 0; i < 12; i++) inv.event(ev('appeared', at(i)), i);
  assert.equal(inv.objects().length, MAX_OBJECTS);
  const full = inv.event(ev('appeared', { x: 0.5, y: 0.85, w: 0.3, h: 0.1 }), 100);
  assert.deepEqual([full.what, full.object], ['ignored', null], 'twelve at rest: the thirteenth is not added'); assert.equal(inv.objects().length, 12);
  inv.event(ev('removed', at(4)), 200); inv.event(ev('removed', at(7)), 300);
  const n = inv.event(ev('appeared', { x: 0.5, y: 0.85, w: 0.3, h: 0.1 }), 400);
  assert.equal(n.what, 'appeared'); assert.equal(n.object!.number, 13);
  assert.equal(inv.objects().length, 12); assert.equal(inv.get(5), null, 'the object away longest was dropped'); assert.equal(inv.get(8)!.state, 'away', 'the other stays');
});

proves({ ...C, id: 'v6873.desk.inventory_at_picks_the_smallest', sourceRef: 'DeskInventory.at: inside the outline or within REACH of the box; the smallest wins; away objects are not there' }, () => {
  const inv = new DeskInventory();
  inv.event(ev('appeared', { x: 0.2, y: 0.2, w: 0.4, h: 0.4 }), 0);   // a mat
  inv.event(ev('appeared', { x: 0.58, y: 0.35, w: 0.05, h: 0.05 }), 0);   // a coin at its edge, partly on it
  assert.equal(inv.objects().length, 2);
  assert.equal(inv.at(0.59, 0.37)!.number, 2, 'the coin, not the mat'); assert.equal(inv.at(0.25, 0.25)!.number, 1);
  assert.equal(inv.at(0.645, 0.37)!.number, 2, 'just past its edge still counts'); assert.equal(inv.at(0.9, 0.9), null);
});

/** A selector over an inventory, fed frames by a controlled clock. `selected` follows what it selects, as DeskWatch does. */
function rig(boxes: LiftBox[], onArea: ((x: number, y: number) => boolean) | null = () => true) {
  const inv = new DeskInventory(), sel = new DeskSelector(), all: Array<SelectEvent & { at: number }> = [];
  for (const b of boxes) inv.event(ev('appeared', b), 0);
  let now = 1000, selected: number | null = null, last: ReturnType<DeskSelector['update']> | null = null;
  const feed = (hands: TrackedHand[], dt = 33) => {
    now += dt;
    last = sel.update(hands, inv, { selected, sensitivity: 0.5, aspect: A, onArea }, now);
    for (const e of last.events) { all.push({ ...e, at: now }); if (e.type === 'select') selected = e.number; }
    return last;
  };
  const hold = (make: () => TrackedHand[], ms: number, dt = 33) => { const end = now + ms; while (now + dt <= end) feed(make(), dt); return last!; };
  return { inv, sel, all, feed, hold, now: () => now, last: () => last!, of: (t: SelectEvent['type']) => all.filter(e => e.type === t) };
}
/** An object whose box lies just beyond the fingertip of a hand pointing from palm (x, y): along the finger, not under it. */
const beyondTip = (x: number, y: number): LiftBox => { const t = tipOf(x, y); return { x: t.x - 0.03, y: t.y - 0.14, w: 0.06, h: 0.06 }; };
const underTip = (x: number, y: number): LiftBox => { const t = tipOf(x, y); return { x: t.x - 0.03, y: t.y - 0.03, w: 0.06, h: 0.06 }; };

proves({ ...C, id: 'v6873.desk.pointing_selects_then_lifts', sourceRef: 'DeskSelector.update: pointing at an object POINT_MS (400 ms) → select by point; LIFT_HOLD_MS (1 s) more → lift by point-hold; the ring reports progress' }, () => {
  const r = rig([underTip(0.5, 0.7)]);
  r.hold(() => [hand('point', 0.5, 0.7)], 330);
  assert.equal(r.of('select').length, 0, 'not before 0.4 s'); assert.equal(r.last().ring!.number, 1); assert.equal(r.last().ring!.lift, false);
  assert.ok(r.last().ring!.progress > 0.6 && r.last().ring!.progress < 1);
  r.hold(() => [hand('point', 0.5, 0.7)], 150);
  assert.equal(r.of('select').length, 1); const s = r.of('select')[0] as Extract<SelectEvent, { type: 'select' }>;
  assert.deepEqual([s.number, s.by], [1, 'point']); assert.ok(s.holdMs >= 400 && s.holdMs < 440, `${s.holdMs}`);
  r.hold(() => [hand('point', 0.5, 0.7)], 900);
  assert.equal(r.of('lift').length, 0, 'not before a second more'); assert.equal(r.last().ring!.lift, true, 'the ring now fills to lift');
  r.hold(() => [hand('point', 0.5, 0.7)], 150);
  assert.deepEqual(r.of('lift').map(e => [e.type, (e as { number: number }).number, (e as { by: string }).by]), [['lift', 1, 'point-hold']]);
  r.hold(() => [hand('point', 0.5, 0.7)], 2000);
  assert.equal(r.of('lift').length, 1, 'once'); assert.equal(r.of('select').length, 1);
  // The object lies just beyond the fingertip, along the finger: still selected.
  const far = rig([beyondTip(0.5, 0.7)]);
  assert.equal(far.inv.at(tipOf(0.5, 0.7).x, tipOf(0.5, 0.7).y), null, 'nothing under the fingertip itself');
  far.hold(() => [hand('point', 0.5, 0.7)], 500);
  assert.equal(far.of('select').length, 1); assert.equal((far.of('select')[0] as { number: number }).number, 1);
});

proves({ ...C, id: 'v6873.desk.pointing_survives_a_short_dropout', sourceRef: 'DeskSelector: a pointing hand may drop out GRACE_MS (250 ms) without restarting the hold; longer restarts it (with frames or with none)' }, () => {
  const short = rig([underTip(0.5, 0.7)]);
  short.hold(() => [hand('point', 0.5, 0.7)], 300);
  short.hold(() => [], 200);
  short.feed([hand('point', 0.5, 0.7)]);
  assert.equal(short.of('select').length, 1, 'a 200 ms dropout keeps the hold: it selects as soon as the finger is back');
  const long = rig([underTip(0.5, 0.7)]);
  long.hold(() => [hand('point', 0.5, 0.7)], 300);
  long.hold(() => [], 300);
  long.hold(() => [hand('point', 0.5, 0.7)], 330);
  assert.equal(long.of('select').length, 0, 'a 300 ms dropout starts the hold again');
  long.hold(() => [hand('point', 0.5, 0.7)], 150);
  assert.equal(long.of('select').length, 1);
  // No frames at all for 300 ms (LocAI Senses slows down with no hand in view): the same.
  const gap = rig([underTip(0.5, 0.7)]);
  gap.hold(() => [hand('point', 0.5, 0.7)], 300);
  gap.feed([hand('point', 0.5, 0.7)], 300);
  assert.equal(gap.of('select').length, 0, 'back after 300 ms without a frame: the hold starts again');
  gap.hold(() => [hand('point', 0.5, 0.7)], 450);
  assert.equal(gap.of('select').length, 1);
});

proves({ ...C, id: 'v6873.desk.closing_an_open_hand_on_it_selects', sourceRef: 'DeskSelector: an open hand over an object that then closes over it → select by grab; a hand that arrives closed does not; closedOver reports it' }, () => {
  const box = { x: 0.45, y: 0.45, w: 0.1, h: 0.1 };
  const r = rig([box]);
  r.hold(() => [hand('open', 0.5, 0.5)], 300);
  assert.equal(r.all.length, 0, 'an open hand over it selects nothing');
  r.hold(() => [hand('fist', 0.5, 0.5)], 200);
  assert.deepEqual(r.of('select').map(e => [(e as { number: number }).number, (e as { by: string }).by]), [[1, 'grab']]);
  assert.equal(r.last().closedOver, 1); assert.equal(r.sel.closedRecently(1, r.now()), true);
  r.hold(() => [hand('fist', 0.5, 0.5)], 1000); assert.equal(r.of('select').length, 1, 'once while the hand stays closed');
  const pinch = rig([box]); pinch.hold(() => [hand('open', 0.5, 0.5)], 200); pinch.hold(() => [hand('pinch', 0.5, 0.5)], 200);
  assert.equal(pinch.of('select').length, 1, 'a pinch closing over it counts too');
  const arrives = rig([box]);
  arrives.hold(() => [hand('fist', 0.5, 0.5)], 1500);
  assert.equal(arrives.all.length, 0, 'a hand that arrives closed does not select');
  assert.equal(arrives.last().closedOver, 1, 'but it is over the object (for “it left in a closed hand”)');
  const late = rig([box]); late.hold(() => [hand('open', 0.5, 0.5)], 200); late.hold(() => [], 1700); late.hold(() => [hand('fist', 0.5, 0.5)], 200);
  assert.equal(late.of('select').length, 0, 'closing long after it was open over it is not a grab');
});

proves({ ...C, id: 'v6873.desk.pointing_at_an_empty_spot_asks_once', sourceRef: 'DeskSelector: pointing steadily UNKNOWN_POINT_MS (600 ms) at a spot of the work area with no known object → one point-at; off the area → none' }, () => {
  const r = rig([{ x: 0.85, y: 0.1, w: 0.05, h: 0.05 }]);
  r.hold(() => [hand('point', 0.4, 0.7)], 560);
  assert.equal(r.of('point-at').length, 0, 'not before 0.6 s');
  r.hold(() => [hand('point', 0.4, 0.7)], 150);
  const asks = r.of('point-at') as Array<Extract<SelectEvent, { type: 'point-at' }>>;
  assert.equal(asks.length, 1); const t = tipOf(0.4, 0.7);
  assert.ok(Math.abs(asks[0]!.x - t.x) < 0.01 && asks[0]!.y < t.y && asks[0]!.y > t.y - 0.15, `at or just beyond the fingertip: ${JSON.stringify(asks[0])}`);
  assert.ok(asks[0]!.avoid, 'the wrist is passed, so the hand is not taken for the object');
  r.hold(() => [hand('point', 0.4, 0.7)], 3000);
  assert.equal(r.of('point-at').length, 1, 'asked once for that spot'); assert.equal(r.of('select').length, 0);
  const off = rig([], () => false); off.hold(() => [hand('point', 0.4, 0.7)], 1500);
  assert.equal(off.all.length, 0, 'off the work area nothing is asked');
});

proves({ ...C, id: 'v6873.desk.apparent_size_and_a_resting_fist_select_nothing', sourceRef: 'DeskSelector: no test compares a hand’s size between frames; a fist resting over nothing does nothing' }, () => {
  const box = { x: 0.45, y: 0.45, w: 0.1, h: 0.1 };
  const grow = rig([box]);
  grow.hold(() => [hand('fist', 0.5, 0.5)], 300);
  let k = 1; grow.hold(() => [hand('fist', 0.5, 0.5, { scale: (k = Math.min(1.4, k + 0.03)) })], 600); grow.hold(() => [hand('fist', 0.5, 0.5, { scale: 1.4 })], 800);
  assert.equal(grow.all.length, 0, 'a closed hand over an object growing 40% (raised toward the camera) selects nothing');
  const openGrow = rig([box]); k = 1;
  openGrow.hold(() => [hand('open', 0.2, 0.5, { scale: (k = Math.min(1.4, k + 0.03)) })], 800); openGrow.hold(() => [hand('open', 0.2, 0.5, { scale: 1.4 })], 1500);
  assert.equal(openGrow.all.length, 0, 'an open hand growing 40% beside it');
  const rest = rig([box]);
  rest.hold(() => [hand('fist', 0.15, 0.5)], 3000);
  assert.equal(rest.all.length, 0); assert.equal(rest.last().closedOver, null); assert.equal(rest.last().ring, null);
});

proves({ ...C, id: 'v6873.desk.work_area_corners', sourceRef: 'deskGeometry: validCorners, DeskArea.toDesk/contains/away, saveCorners/savedCorners per camera' }, () => {
  const good: DeskCorners = [[0.1, 0.92], [0.9, 0.92], [0.84, 0.1], [0.16, 0.1]];
  assert.equal(validCorners(good), true);
  assert.equal(validCorners([[0.1, 0.5], [0.3, 0.5], [0.6, 0.5], [0.9, 0.5]]), false, 'four in a line');
  assert.equal(validCorners([[0.1, 0.9], [0.9, 0.1], [0.9, 0.9], [0.1, 0.1]]), false, 'a bow-tie');
  assert.equal(validCorners([[0.5, 0.5], [0.6, 0.5], [0.6, 0.55], [0.5, 0.55]]), false, 'a tiny area');
  assert.equal(validCorners([[0.1, 0.9], [0.9, 0.9], [0.9, 0.1]]), false, 'three corners');
  const area = new DeskArea(good);
  const near = area.toDesk(0.1, 0.92), far = area.toDesk(0.84, 0.1);
  assert.ok(Math.abs(near[0]) < 1e-9 && Math.abs(near[1]) < 1e-9, `near-left is (0, 0): ${near}`);
  assert.ok(Math.abs(far[0] - 1) < 1e-9 && Math.abs(far[1] - 1) < 1e-9, `far-right is (1, 1): ${far}`);
  const nr = area.toDesk(0.9, 0.92); assert.ok(Math.abs(nr[0] - 1) < 1e-9 && Math.abs(nr[1]) < 1e-9, 'near-right is (1, 0)');
  assert.equal(area.contains(0.5, 0.5), true); assert.equal(area.contains(0.02, 0.5), false);
  const up = area.away(); assert.ok(up.y < -0.99 && Math.abs(up.x) < 1e-6, `away from you is up the picture here: ${JSON.stringify(up)}`);
  const skew = new DeskArea([[0.1, 0.9], [0.6, 0.9], [0.9, 0.1], [0.4, 0.1]]);
  const s = skew.away(), m = skew.away(true);
  assert.ok(s.x > 0.1 && s.y < 0, JSON.stringify(s)); assert.ok(Math.abs(m.x + s.x) < 1e-9 && Math.abs(m.y - s.y) < 1e-9, 'the mirror flips it sideways');
  assert.ok(Math.abs(Math.hypot(s.x, s.y) - 1) < 1e-9);
  // Kept per camera.
  assert.equal(saveCorners('cam-a', good), true);
  assert.deepEqual(savedCorners('cam-a'), good); assert.equal(savedCorners('cam-b'), null, 'another camera has its own');
  assert.equal(saveCorners('cam-b', [[0.1, 0.5], [0.3, 0.5], [0.6, 0.5], [0.9, 0.5]] as DeskCorners), false, 'what is not a work area is not saved');
  assert.equal(saveCorners('cam-b', skew.corners), true); assert.deepEqual(savedCorners('cam-a'), good, 'saving one leaves the other');
  assert.equal(saveCorners('cam-a', null), true); assert.equal(savedCorners('cam-a'), null); assert.deepEqual(savedCorners('cam-b'), skew.corners);
  saveCorners('cam-b', null);
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — the desk’s objects, selecting them, and the marked work area');
