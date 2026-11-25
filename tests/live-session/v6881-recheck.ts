// v6.8.8.1 re-check (Ty, 11-24): a 3D copy lands on its photo copy, the Mini ring's box morph, pinned tickers, the pin setting,
// a missing optional package failing where it is used, and the scan's new numbers.
//   R1 shapeFit: the file's camera facts, the photo's opaque box, the frame that makes the 3D copy cover the photo, the canvas box
//   R2 ring morph (ringDistance, lookMorph, morphToward) and pinnedLayout and the pin-controls setting
//   R3 the dev-only optional-packages plugin and the words for a package that is not installed
//   R4 the scan posts decimate SCAN_DECIMATE and carries how many Gaussians were in the outline and how many were trimmed
// Real modules, $0, no network. WebGL is not exercised.
import '../support/setup';
import assert from 'node:assert/strict';
import { optionalPackagesPlugin, missingPackageModule, OPTIONAL_PACKAGES } from '../../scripts/optional-packages-plugin.mjs';
import { plyFacts, alphaBox, shapeFrame, canvasBox, marginFor, MARGIN_MIN, MARGIN_MAX, type PlyFacts } from '../../src/utils/tai/senses/shapeFit';
import { syntheticPly } from '../../src/utils/tai/senses/shapeView';
import { ringDistance, morphToward, MORPH_STEP } from '../../src/components/tai/horizon/dockRing';
import { lookMorph } from '../../src/components/tai/horizon/horizonBus';
import { pinnedLayout } from '../../src/components/desklab/ShapeTickers';
import { deskPinControls, setDeskPinControls } from '../../src/utils/tai/senses/shapeOrientation';
import { shapeFailedLine, SHAPE_PACKAGE_MISSING, SHAPE_DRAW_FAILED } from '../../src/components/desklab/shapeReadout';
import { runDeskScan, SCAN_DECIMATE, type ScanOutcome } from '../../src/utils/tai/senses/deskScan';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6881.recheck' as never, evidence: 'production-behavior' as const };
const near = (a: number, b: number, tol: number, why: string) => assert.ok(Math.abs(a - b) <= tol, `${why}: ${a} vs ${b}`);

/** A SHARP-layout PLY of the given centres (x, y, z), laid out as syntheticPly lays it out. */
function sharpPly(points: Array<[number, number, number]>, cam = { focal: 1000, cx: 500, cy: 400, width: 1000, height: 800 }, o: { format?: string; skip?: string } = {}): ArrayBuffer {
  const props = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
  const small = [['extrinsic', 16, 'float'], ['intrinsic', 9, 'float'], ['image_size', 2, 'uint'], ['frame', 2, 'int'], ['disparity', 2, 'float'], ['color_space', 1, 'uchar'], ['version', 3, 'uchar']] as const;
  const header = `ply\nformat ${o.format ?? 'binary_little_endian'} 1.0\nelement vertex ${points.length}\n${props.map(p => `property float ${p}\n`).join('')}`
    + small.filter(([n]) => n !== o.skip).map(([n, k, t]) => `element ${n} ${k}\nproperty ${t} ${n}\n`).join('') + 'end_header\n';
  const head = new TextEncoder().encode(header), tail = 64 + 36 + 8 + 8 + 8 + 1 + 3;
  const buf = new ArrayBuffer(head.length + points.length * 56 + tail), bytes = new Uint8Array(buf), v = new DataView(buf);
  bytes.set(head, 0);
  let at = head.length;
  const f = (x: number) => { v.setFloat32(at, x, true); at += 4; };
  for (const [x, y, z] of points) { f(x); f(y); f(z); for (let k = 0; k < 11; k++) f(0); }
  for (let i = 0; i < 16; i++) f(i % 5 === 0 ? 1 : 0);
  if (o.skip !== 'intrinsic') for (const x of [cam.focal, 0, cam.cx, 0, cam.focal, cam.cy, 0, 0, 1]) f(x);
  v.setUint32(at, cam.width, true); at += 4; v.setUint32(at, cam.height, true); at += 4; v.setInt32(at, 1, true); at += 4; v.setInt32(at, 1, true); at += 4;
  f(0.1); f(10); v.setUint8(at++, 1); v.setUint8(at++, 1); v.setUint8(at++, 5); v.setUint8(at++, 0);
  return buf;
}

/* ══ R1: shapeFit ══ */
proves({ ...C, id: 'v6881.recheck.ply_facts_read_the_cameras_numbers_and_the_gaussians_box_from_a_measuring_file', sourceRef: 'shapeFit.ts plyFacts over syntheticPly(5000)' }, () => {
  const f = plyFacts(syntheticPly(5000))!;
  assert.ok(f, 'a measuring file reads');
  assert.deepEqual([f.count, f.focal, f.cx, f.cy, f.width, f.height], [5000, 815, 376, 451, 753, 903]);
  for (const n of [f.box.u0, f.box.u1, f.box.v0, f.box.v1, f.depth]) assert.ok(Number.isFinite(n));
  assert.ok(f.box.u0 < f.box.u1 && f.box.v0 < f.box.v1, 'a box with an inside');
  assert.ok(f.depth > 0.4 - 0.11 * 0.9 && f.depth < 0.4 + 0.11 * 0.9, `depth ${f.depth} lies in the blob's range`); near(f.depth, 0.4, 0.03, 'the median depth is the blob centre');
  // the box is where each centre lands through that camera: it spans the blob's width, 0.22 m at 0.4 m
  near((f.box.u1 - f.box.u0), 815 * 0.22 / 0.4, 815 * 0.22 / 0.4 * 0.5, 'about the blob width on screen');
});

proves({ ...C, id: 'v6881.recheck.ply_facts_of_known_points_are_exact_and_ignore_what_is_behind_the_camera', sourceRef: 'shapeFit.ts plyFacts over a hand-built SHARP-layout file' }, () => {
  const cam = { focal: 1000, cx: 500, cy: 400, width: 1000, height: 800 };
  const pts: Array<[number, number, number]> = [[0, 0, 2], [0.5, -0.25, 2], [-0.25, 0.5, 4], [1, 1, 5]];
  const f = plyFacts(sharpPly(pts, cam))!;
  assert.deepEqual([f.count, f.focal, f.cx, f.cy, f.width, f.height], [4, 1000, 500, 400, 1000, 800]);
  const u = pts.map(([x, , z]) => Math.fround(x) * 1000 / z + 500), v = pts.map(([, y, z]) => Math.fround(y) * 1000 / z + 400);
  near(f.box.u0, Math.min(...u), 1e-9, 'u0'); near(f.box.u1, Math.max(...u), 1e-9, 'u1'); near(f.box.v0, Math.min(...v), 1e-9, 'v0'); near(f.box.v1, Math.max(...v), 1e-9, 'v1');
  assert.deepEqual(f.box, { u0: 437.5, u1: 750, v0: 275, v1: 600 }, 'exact box, by hand: u = x·f/z + cx, v = y·f/z + cy');
  assert.equal(f.depth, 4, 'median of the sorted depths 2, 2, 4, 5 is the element at index 2');
  // a point at or behind the camera is ignored: it neither widens the box nor changes the depth
  const g = plyFacts(sharpPly([...pts, [50, 50, 0], [-50, -50, -1]], cam))!;
  assert.equal(g.count, 6, 'the file still says six'); assert.deepEqual(g.box, f.box); assert.equal(g.depth, f.depth);
});

proves({ ...C, id: 'v6881.recheck.ply_facts_is_null_for_what_is_not_a_scan_it_can_read', sourceRef: 'shapeFit.ts plyFacts: not a PLY, ascii, no intrinsic, truncated' }, () => {
  const pts: Array<[number, number, number]> = [[0, 0, 2], [0.5, 0.25, 3]];
  assert.ok(plyFacts(sharpPly(pts)), 'the control reads');
  assert.equal(plyFacts(new TextEncoder().encode('not a ply file at all\nend_header\n').buffer as ArrayBuffer), null);
  assert.equal(plyFacts(new ArrayBuffer(0)), null);
  assert.equal(plyFacts(sharpPly(pts, undefined, { format: 'ascii' })), null, 'ascii');
  assert.equal(plyFacts(sharpPly(pts, undefined, { skip: 'intrinsic' })), null, 'no intrinsic element');
  const whole = sharpPly(pts); assert.equal(plyFacts(whole.slice(0, whole.byteLength - 10)), null, 'truncated');
  // all points behind the camera: no box
  assert.equal(plyFacts(sharpPly([[0, 0, -1], [1, 1, 0]])), null);
});

proves({ ...C, id: 'v6881.recheck.alpha_box_counts_alpha_128_not_127_and_says_fractions_of_the_picture', sourceRef: 'shapeFit.ts alphaBox(rgba, w, h, threshold 128)' }, () => {
  const W = 4, H = 2, px = (opaque: Array<[number, number, number]>) => { const a = new Uint8Array(W * H * 4); for (const [x, y, al] of opaque) a[(y * W + x) * 4 + 3] = al; return a; };
  assert.deepEqual(alphaBox(px([[1, 0, 128], [2, 1, 255]]), W, H), { x0: 1 / 4, x1: 3 / 4, y0: 0, y1: 1 }, 'x1 and y1 use (last + 1) / size');
  assert.equal(alphaBox(px([[1, 0, 127]]), W, H), null, '127 is not opaque');
  assert.deepEqual(alphaBox(px([[1, 0, 127], [3, 1, 128]]), W, H), { x0: 3 / 4, x1: 1, y0: 1 / 2, y1: 1 }, '127 beside 128: only the 128 counts');
  assert.equal(alphaBox(px([]), W, H), null, 'all transparent');
  assert.deepEqual(alphaBox(px([[1, 0, 100]]), W, H, 100), { x0: 1 / 4, x1: 2 / 4, y0: 0, y1: 1 / 2 }, 'the threshold is a parameter');
});

const facts = (box: PlyFacts['box'], over: Partial<PlyFacts> = {}): PlyFacts => ({ count: 10, focal: 800, cx: 400, cy: 300, width: 800, height: 600, box, depth: 0.5, ...over });
proves({ ...C, id: 'v6881.recheck.shape_frame_puts_the_gaussians_box_over_the_photos_opaque_box', sourceRef: 'shapeFit.ts shapeFrame(facts, photoAlphaBox, photoAspect)' }, () => {
  const box = { u0: 300, u1: 500, v0: 200, v1: 400 };   // 200 x 200, centre (400, 300)
  // (a) no photo box: the window is the Gaussians' box grown by the margin about its centre
  const a = shapeFrame(facts(box), null), ma = marginFor(200, 200);
  near(ma, 1.1 * Math.SQRT2, 1e-12, 'margin of a square'); assert.equal(a.margin, ma);
  near(a.window.w, 200 * ma, 1e-9, 'window width'); near(a.window.h, 200 * ma, 1e-9, 'window height');
  near(a.window.x + a.window.w / 2, 400, 1e-9, 'centred on the box (u)'); near(a.window.y + a.window.h / 2, 300, 1e-9, 'centred on the box (v)');
  assert.deepEqual(a.full, { width: 800, height: 600, focal: 800 });
  // a photo box too small to be real is the same as none
  assert.deepEqual(shapeFrame(facts(box), { x0: 0.5, x1: 0.51, y0: 0.5, y1: 0.9 }), a);
  // (b) the photo's opaque box at 0.125..0.875: the window, before the margin, is the Gaussians' box extended so it sits at those fractions
  const b = shapeFrame(facts(box), { x0: 0.125, x1: 0.875, y0: 0.125, y1: 0.875 });
  const pw = 200 / 0.75; near(b.margin, marginFor(pw, pw), 1e-12, 'margin of the window');
  near(b.window.w / b.margin, pw, 1e-9, 'window size before the margin (u)'); near(b.window.h / b.margin, pw, 1e-9, 'window size before the margin (v)');
  near(b.window.x + b.window.w / 2, 400, 1e-9, 'window centre (u)'); near(b.window.y + b.window.h / 2, 300, 1e-9, 'window centre (v)');
  // and an uneven one, read back: where the box sits inside the pre-margin window is exactly the photo's fractions
  const c = shapeFrame(facts(box), { x0: 0.1, x1: 0.5, y0: 0.25, y1: 0.75 }), cw = c.window.w / c.margin, ch = c.window.h / c.margin;
  near(cw, 500, 1e-9, '200 / 0.4'); near(ch, 400, 1e-9, '200 / 0.5');
  const wx = c.window.x + c.window.w / 2 - cw / 2, wy = c.window.y + c.window.h / 2 - ch / 2;
  near((box.u0 - wx) / cw, 0.1, 1e-9, 'x0 fraction'); near((box.u1 - wx) / cw, 0.5, 1e-9, 'x1 fraction'); near((box.v0 - wy) / ch, 0.25, 1e-9, 'y0 fraction'); near((box.v1 - wy) / ch, 0.75, 1e-9, 'y1 fraction');
  // (c) a photo aspect forces the window's shape, about its centre
  const flat = { u0: 300, u1: 500, v0: 250, v1: 350 };   // 200 x 100, centre (400, 300)
  for (const aspect of [4, 0.5, 2]) {
    const w = shapeFrame(facts(flat), null, aspect);
    near(w.window.w / w.window.h, aspect, 1e-9, `aspect ${aspect}`);
    near(w.window.x + w.window.w / 2, 400, 1e-9, `aspect ${aspect}: centre u`); near(w.window.y + w.window.h / 2, 300, 1e-9, `aspect ${aspect}: centre v`);
  }
  const grown = shapeFrame(facts(flat), null, 4); near(grown.window.w / grown.margin, 400, 1e-9, 'a wider aspect widens (200 x 100 → 400 x 100)'); near(grown.window.h / grown.margin, 100, 1e-9, 'and keeps the height');
  const taller = shapeFrame(facts(flat), null, 0.5); near(taller.window.w / taller.margin, 200, 1e-9, 'a narrower aspect heightens (200 x 100 → 200 x 400)'); near(taller.window.h / taller.margin, 400, 1e-9, 'and keeps the width');
  assert.deepEqual(shapeFrame(facts(flat), null, 2).window, shapeFrame(facts(flat), null).window, 'the box already has that aspect: nothing changes');
  // (d) the pivot is on the box's middle ray at the median depth
  const off = shapeFrame(facts({ u0: 500, u1: 700, v0: 100, v1: 300 }, { depth: 0.5 }), null);
  near(off.pivot[0], (600 - 400) / 800 * 0.5, 1e-12, 'pivot x'); near(off.pivot[1], (200 - 300) / 800 * 0.5, 1e-12, 'pivot y'); assert.equal(off.pivot[2], 0.5);
  assert.deepEqual(a.pivot, [0, 0, 0.5], 'a box centred on the camera centre turns about the axis');
});

proves({ ...C, id: 'v6881.recheck.margin_is_the_photos_diagonal_over_its_short_side_within_limits', sourceRef: 'shapeFit.ts marginFor, MARGIN_MIN 1.4, MARGIN_MAX 2.6' }, () => {
  assert.deepEqual([MARGIN_MIN, MARGIN_MAX], [1.4, 2.6]);
  near(marginFor(300, 400), 1.1 * 500 / 300, 1e-12, 'in range: 1.1 · diagonal / short side');
  assert.equal(marginFor(1000, 100), 2.6, 'a long thin copy is held at the top'); assert.equal(shapeFrame(facts({ u0: 0, u1: 1000, v0: 0, v1: 100 }), null).margin, 2.6);
  for (const [w, h] of [[1, 1], [200, 200], [4, 3], [100, 1000], [1000, 1], [0, 0]]) { const m = marginFor(w, h); assert.ok(m >= MARGIN_MIN && m <= MARGIN_MAX, `${w} x ${h}: ${m}`); }
  assert.ok(marginFor(1, 1) >= 1.4);
});

proves({ ...C, id: 'v6881.recheck.canvas_box_is_margin_times_the_copy_about_its_centre', sourceRef: 'shapeFit.ts canvasBox(margin)' }, () => {
  assert.deepEqual(canvasBox(2), { left: '-50%', top: '-50%', width: '200%', height: '200%' });
  assert.deepEqual(canvasBox(1.5), { left: '-25%', top: '-25%', width: '150%', height: '150%' });
  assert.deepEqual(canvasBox(1), { left: '0%', top: '0%', width: '100%', height: '100%' });
});

/* ══ R2: the ring's morph, pinned tickers, the pin setting ══ */
proves({ ...C, id: 'v6881.recheck.ring_distance_is_the_circles_at_morph_0_and_the_box_at_1', sourceRef: 'dockRing.ts ringDistance(dx, dy, rh, morph)' }, () => {
  const rh = 40;
  for (const [dx, dy] of [[30, 0], [0, -12], [17, 23], [-5, 5]]) near(ringDistance(dx, dy, rh, 0), Math.hypot(dx, dy) / rh, 1e-12, `circle at ${dx},${dy}`);
  for (const [dx, dy] of [[1.09 * rh, 0], [-1.09 * rh, 0], [0, 0.70 * rh], [0, -0.70 * rh]]) near(ringDistance(dx, dy, rh, 1), 1, 1e-9, `on the box's edge at ${dx},${dy}`);
  assert.ok(ringDistance(0.5 * rh, 0, rh, 1) < 1 && ringDistance(1.5 * rh, 0, rh, 1) > 1, 'inside is under 1, outside over 1');
  for (const [dx, dy] of [[30, 12], [60, 5], [3, 40]]) near(ringDistance(dx, dy, rh, 0.5), (ringDistance(dx, dy, rh, 0) + ringDistance(dx, dy, rh, 1)) / 2, 1e-12, `halfway at ${dx},${dy}`);
  assert.ok(Math.abs(ringDistance(1.09 * rh, 0, rh, 0) - 1.09) < 1e-12 && ringDistance(1.09 * rh, 0, rh, 0) !== ringDistance(1.09 * rh, 0, rh, 1), 'the two shapes differ');
});

proves({ ...C, id: 'v6881.recheck.the_ring_takes_the_box_only_in_a_screen_look_and_steps_toward_it', sourceRef: 'horizonBus.ts lookMorph; dockRing.ts morphToward, MORPH_STEP' }, () => {
  assert.equal(lookMorph('screen', 'examining'), 1); assert.equal(lookMorph('screen', 'none'), 0);
  assert.equal(lookMorph('camera', 'examining'), 0); assert.equal(lookMorph('desk', 'examining'), 0); assert.equal(lookMorph(null, 'examining'), 0);
  assert.equal(MORPH_STEP, 0.25);
  assert.equal(morphToward(0, 1), 0.25); assert.equal(morphToward(0.9, 1), 1); assert.equal(morphToward(1, 0), 0.75); assert.equal(morphToward(0.5, 0.5), 0.5);
  let m = 0, steps = 0; while (m !== 1 && steps < 10) { m = morphToward(m, 1); steps++; } assert.deepEqual([m, steps], [1, 4], 'four redraws to the box');
});

proves({ ...C, id: 'v6881.recheck.pinned_layout_holds_a_copys_place_until_the_copy_or_its_size_changes_or_it_is_unpinned', sourceRef: 'ShapeTickers.tsx pinnedLayout(held, key, pinned, place)' }, () => {
  let n = 0; const place = () => ({ n: ++n });
  const first = pinnedLayout(null, 'a:stage', true, place);
  assert.deepEqual(first.layout, { n: 1 }); assert.deepEqual(first.held, { key: 'a:stage', at: { n: 1 } }, 'nothing held yet: placed, and held');
  const again = pinnedLayout(first.held, 'a:stage', true, place);
  assert.equal(again.layout, first.layout, 'pinned, same key: the held layout, though place() would give another'); assert.equal(n, 1, 'place() was not called'); assert.equal(again.held, first.held);
  const fresh = pinnedLayout(first.held, 'a:stage', false, place);
  assert.deepEqual(fresh.layout, { n: 2 }, 'unpinned: always placed afresh'); assert.deepEqual(fresh.held, { key: 'a:stage', at: { n: 2 } }, 'and what is held is the new one');
  assert.equal(pinnedLayout(fresh.held, 'a:stage', true, place).layout, fresh.layout, 'the next pinned call holds that one, not the first');
  const other = pinnedLayout(fresh.held, 'a:enlarged', true, place);
  assert.deepEqual(other.layout, { n: 3 }, 'a new key re-places even when pinned'); assert.equal(other.held.key, 'a:enlarged');
  assert.deepEqual(pinnedLayout(other.held, 'b:enlarged', true, place).layout, { n: 4 }, 'another copy re-places');
});

proves({ ...C, id: 'v6881.recheck.pin_controls_setting_round_trips_and_defaults_off', sourceRef: 'shapeOrientation.ts deskPinControls / setDeskPinControls (locai.deskLab.pinControls)' }, () => {
  const KEY = 'locai.deskLab.pinControls';
  try {
    localStorage.removeItem(KEY);
    assert.equal(deskPinControls(), false, 'off by default');
    setDeskPinControls(true); assert.equal(deskPinControls(), true); assert.equal(localStorage.getItem(KEY), 'on');
    setDeskPinControls(false); assert.equal(deskPinControls(), false); assert.equal(localStorage.getItem(KEY), null, 'off removes the key');
    localStorage.setItem(KEY, 'yes'); assert.equal(deskPinControls(), false, 'only "on" is on');
  } finally { localStorage.removeItem(KEY); }
});

/* ══ R3: the optional-packages plugin ══ */
await provesAsync({ ...C, id: 'v6881.recheck.a_missing_listed_package_resolves_to_a_module_that_throws_and_an_installed_one_is_untouched', sourceRef: 'scripts/optional-packages-plugin.mjs resolveId, load; dev server only' }, async () => {
  const plugin = optionalPackagesPlugin(), name = '@sparkjsdev/spark', MISSING = `\0locai-missing-package:${name}`;
  assert.deepEqual([...OPTIONAL_PACKAGES], [name]); assert.equal(plugin.apply, 'serve', 'a build is never changed'); assert.equal(plugin.enforce, 'pre');
  const resolveId = plugin.resolveId as (this: unknown, id: string, importer?: string, options?: object) => Promise<unknown>;
  {
    const calls: Array<{ id: string; importer: unknown; options: any }> = [];
    const none = { resolve: async (id: string, importer: unknown, options: any) => { calls.push({ id, importer, options }); return null; } };
    assert.equal(await resolveId.call(none, name, '/src/x.ts', { custom: 1 }), MISSING, 'not installed');
    assert.deepEqual([calls[0]!.id, calls[0]!.importer, calls[0]!.options.skipSelf, calls[0]!.options.custom], [name, '/src/x.ts', true, 1], 'asked Vite to resolve it, skipping this plugin');
    const hit = { id: '/x/spark.js' };
    assert.equal(await resolveId.call({ resolve: async () => hit }, name, '/src/x.ts', {}), hit, 'installed: Vite’s own answer, untouched');
    let asked = 0; const never = { resolve: async () => { asked++; return null; } };
    assert.equal(await resolveId.call(never, 'react', '/src/x.ts', {}), null, 'another id'); assert.equal(asked, 0, 'resolve was never called for it');
    const scoped = optionalPackagesPlugin(['other-pkg']); assert.equal(await (scoped.resolveId as typeof resolveId).call(never, name, '/x', {}), null, 'a package not on the list');
    const load = plugin.load as (id: string) => string | null;
    const src = load(MISSING)!; assert.ok(src.includes('throw new Error('), 'loading it throws'); assert.ok(src.includes('npm install'), 'and says what to do');
    assert.equal(load('/src/other.ts'), null); assert.equal(load(name), null, 'the bare package id is not ours to load');
  }
});

proves({ ...C, id: 'v6881.recheck.the_missing_package_error_says_not_installed_and_the_readout_names_the_fix', sourceRef: 'optional-packages-plugin.mjs missingPackageModule → shapeReadout.ts shapeFailedLine' }, () => {
  const src = missingPackageModule('@sparkjsdev/spark'), body = src.replace(/export \{\};\s*$/, '');
  assert.ok(!/export/.test(body), 'only the trailing export was removed');
  let caught: unknown = null; try { new Function(body)(); } catch (e) { caught = e; }
  assert.ok(caught instanceof Error, 'running it throws an Error'); assert.match((caught as Error).message, /is not installed/); assert.match((caught as Error).message, /@sparkjsdev\/spark/);
  assert.equal(shapeFailedLine(caught), SHAPE_PACKAGE_MISSING);
  assert.equal(shapeFailedLine(new Error('Failed to fetch dynamically imported module: /x.js')), SHAPE_PACKAGE_MISSING);
  assert.equal(shapeFailedLine(new Error('Failed to resolve import "x" from "y"')), SHAPE_PACKAGE_MISSING);
  assert.equal(shapeFailedLine(new Error('WebGL context lost')), SHAPE_DRAW_FAILED); assert.equal(shapeFailedLine(undefined), SHAPE_DRAW_FAILED);
  assert.notEqual(SHAPE_PACKAGE_MISSING, SHAPE_DRAW_FAILED); assert.match(SHAPE_PACKAGE_MISSING, /npm install/);
});

/* ══ R4: the scan run ══ */
await provesAsync({ ...C, id: 'v6881.recheck.scan_posts_decimate_scan_decimate_and_carries_in_mask_and_trimmed_into_the_row', sourceRef: 'deskScan.ts runDeskScan: decimate SCAN_DECIMATE; gaussiansInMask, gaussiansTrimmed → outcome and scanActivity evidence (-1 when absent)' }, async () => {
  assert.equal(SCAN_DECIMATE, 1, 'every Gaussian in the outline is kept');
  const run = async (extra: Record<string, unknown>) => {
    const posts: Array<{ path: string; body: any }> = [], rows: ActivityEntryInput[] = [];
    const post = async (path: string, body: unknown) => { posts.push({ path, body }); return { ok: true, file: 'scan-00ff00ff00ff00ff.ply', bytes: 2_500_000, gaussiansAfter: 173_616, wallMs: 14_000, compiledNow: false, ...extra } as never; };
    const r = await runDeskScan({ pictureId: 77, name: 'capo' }, new AbortController().signal, { grant: async () => 'ref-1', post, activity: async e => { rows.push(e); }, now: () => 5_000 });
    return { posts, rows, r: r as Extract<ScanOutcome, { ok: true }> };
  };
  const a = await run({ gaussiansInMask: 343_616, gaussiansTrimmed: 170_000 });
  assert.equal(a.posts[0]!.body.decimate, SCAN_DECIMATE); assert.equal(a.posts[0]!.body.decimate, 1);
  assert.ok(a.r.ok); assert.equal(a.r.gaussians, 173_616); assert.equal(a.r.inMask, 343_616); assert.equal(a.r.trimmed, 170_000);
  assert.equal(a.rows.length, 1); assert.equal((a.rows[0]!.evidence as any).inMask, 343_616); assert.equal((a.rows[0]!.evidence as any).trimmed, 170_000); assert.equal((a.rows[0]!.evidence as any).gaussians, 173_616);
  const b = await run({});
  assert.ok(b.r.ok); assert.equal(b.r.inMask, -1); assert.equal(b.r.trimmed, -1);
  assert.equal((b.rows[0]!.evidence as any).inMask, -1); assert.equal((b.rows[0]!.evidence as any).trimmed, -1, 'not said reads as -1, never as 0');
});

finishEvidenceSuite('v6.8.8.1 re-check: shape fit, ring morph, pinned tickers, optional package, scan numbers');
