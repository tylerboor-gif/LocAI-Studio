// v6.8.8.1 Gate A — LocAI Shape's arithmetic against Apple's ml-sharp conventions (unprojection with the covariance
// decomposed again, the mask test, decimation, save_ply's layout and values, the camera numbers). Compiles
// Shape/ShapeMath.swift (Foundation only) with tests/support/shape-math/main.swift, runs it, and compares its printed
// numbers with ones this file computes itself. NOT RUN without a Swift toolchain (the sandbox Mac has one).
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const id = (name: string) => ({ claim: undefined as never, id: `v6881.shape.${name}`, evidence: 'artifact' as const, sourceRef: 'tests/support/shape-math/main.swift ↔ scripts/tai-native/Shape/ShapeMath.swift (Apple ml-sharp conventions)' });
const ALL = ['unproject_scales_means_and_keeps_the_covariance_dsd', 'mask_keeps_pixels_inside_the_picture_in_front', 'decimate_keeps_the_largest_in_index_order', 'ply_layout_header_and_sizes', 'ply_values_follow_save_ply', 'quantile_and_camera_numbers', 'front_surface_drops_what_is_behind_the_nearest_in_its_cell_and_neighbours'];

const tool = findSwiftc();
if (!tool) { for (const n of ALL) notRun(id(n), swiftcMissingReason()); }
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-shape-math-'));
  const plyPath = join(dir, 'out.ply');
  const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-o', join(dir, 'sm'), join(process.cwd(), 'tests/support/shape-math/main.swift'), join(process.cwd(), 'scripts/tai-native/Shape/ShapeMath.swift')], { encoding: 'utf8', timeout: 600000 });
  const compiled = c.status === 0, out = compiled ? spawnSync(join(dir, 'sm'), [plyPath], { encoding: 'utf8', maxBuffer: 1 << 24 }) : null;
  const lines = (out?.stdout ?? '').split('\n').filter(Boolean);
  const nums = (l: string) => l.split(' ').slice(1).map(Number);
  const ints = (tag: string) => { const l = lines.find(x => x === tag || x.startsWith(`${tag} `)); assert.ok(l !== undefined, `Swift printed no ${tag} line: ${c.stderr.slice(0, 300)}${out?.stderr.slice(0, 200)}`); return l!.split(' ').slice(1).filter(Boolean).map(Number); };
  const close = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= tol * Math.max(1, Math.abs(want)), `${what}: ${got} against ${want} (tolerance ${tol})`);
  const ready = () => assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
  const F = Math.fround;

  // ── the same inputs main.swift holds ──
  const means = [0.2, -0.1, 2, -0.4, 0.3, 3, 0.5, 0.25, 1.5, 0.1, 0.2, 2.5].map(F);
  const scales = [0.1, 0.1, 0.1, 0.3, 0.1, 0.05, 0.2, 0.2, 0.04, 0.25, 0.125, 0.0625].map(F);
  const quats = [1, 0, 0, 0, 0.907673, 0.243210, -0.088521, 0.330366, 0.830578, -0.146453, 0.529137, 0.093301, -0.907673, -0.243210, 0.088521, -0.330366].map(F);
  const colors = [0.1, 0.5, 0.9, 0.9, 0.2, 0.4, 0.3, 0.3, 0.3, 0.6, 0.7, 0.05].map(F);
  const opacities = [0.3, 0.8, 0.55, 0.9].map(F);
  const calls: Array<[number[], number, number]> = [[[0], 1.3, 1.3], [[1], 0.8, 0.6], [[2, 3], 1.5, 0.7], [[3, 1], 1, 1]];

  /** R from a quaternion w x y z (normalised first), row-major. */
  const rot = (q: number[]) => { const n = Math.hypot(...q), [a, b, cc, d] = q.map(v => v / n); return [1 - 2 * (cc * cc + d * d), 2 * (b * cc - a * d), 2 * (b * d + a * cc), 2 * (b * cc + a * d), 1 - 2 * (b * b + d * d), 2 * (cc * d - a * b), 2 * (b * d - a * cc), 2 * (cc * d + a * b), 1 - 2 * (b * b + cc * cc)]; };
  /** R diag(s²) Rᵀ, row-major. */
  const cov = (q: number[], s: number[]) => { const r = rot(q), m = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) m[i * 3 + j] += r[i * 3 + k] * s[k] * s[k] * r[j * 3 + k]; return m; };

  proves(id('unproject_scales_means_and_keeps_the_covariance_dsd'), () => {
    ready();
    const rows = lines.filter(l => l.startsWith('U '));
    assert.equal(rows.length, 1 + 1 + 2 + 2, 'one line per Gaussian returned');
    const TOL = 1e-6;   // relative to the largest entry of the expected covariance (the outputs are 32-bit floats; the maths is in 64-bit)
    for (const row of rows) {
      const v = nums(row), [call, k] = v, o = v.slice(2), [idx, sx, sy] = calls[call], i = idx[k];
      const D = [sx, sy, 1];
      // means scaled by (sx, sy, 1)
      for (let a = 0; a < 3; a++) close(o[a], means[i * 3 + a] * D[a], 1e-6, `call ${call} Gaussian ${i}: mean ${a}`);
      // R S² Rᵀ of the output equals D Σ Dᵀ of the input
      const want = cov(quats.slice(i * 4, i * 4 + 4), scales.slice(i * 3, i * 3 + 3)).map((x, e) => x * D[Math.floor(e / 3)] * D[e % 3]);
      const got = cov(o.slice(6, 10), o.slice(3, 6)), scale = Math.max(...want.map(Math.abs));
      for (let e = 0; e < 9; e++) assert.ok(Math.abs(got[e] - want[e]) <= TOL * scale, `call ${call} Gaussian ${i}: covariance entry ${e}: ${got[e]} against ${want[e]} (relative tolerance ${TOL})`);
      // unit quaternion, w >= 0; scales positive
      close(Math.hypot(...o.slice(6, 10)), 1, 1e-6, `call ${call} Gaussian ${i}: quaternion length`);
      assert.ok(o[6] >= 0, `call ${call} Gaussian ${i}: w ${o[6]} is not negative`);
      assert.ok(o.slice(3, 6).every(s => s > 0));
      // colours and opacity unchanged (exactly: they are copied)
      assert.deepEqual(o.slice(10, 13).map(F), colors.slice(i * 3, i * 3 + 3), 'colours unchanged');
      assert.equal(F(o[13]), opacities[i], 'opacity unchanged');
    }
    // the order is the order of `indices`
    assert.deepEqual([nums(rows[4])[2], nums(rows[5])[2]].map(x => Math.round(x * 1000)), [100, -400], 'indices [3, 1] come out in that order');
    // the isotropic case: x and y scales are 0.1 · 1.3 (sx = sy), z stays 0.1
    assert.deepEqual(nums(rows[0]).slice(5, 8).map(s => Math.round(s * 1e6)).sort((x, y) => x - y), [100000, 130000, 130000], 'identity, isotropic');
  });

  proves(id('mask_keeps_pixels_inside_the_picture_in_front'), () => {
    ready();
    const pts: Array<[number, number, number]> = [[1.5, -0.5, 2], [-1.5, -1.5, 2], [0, 0, 2], [-0.5, 0, 2], [1.5, 0, 0], [1.5, 0, -1], [3, 0, 2], [-3, 0, 2], [1.5, 2, 2], [1.5, -2.5, 2], [1.5, 1.5, 2], [0.5, 1.75, 2], [1.5, -1.9, 2], [0.25, 0.25, 1], [-0.25, 0.25, 1], [0.5, 0.5, 0.5], [1, 1, 1], [2, 0, 2], [-0.5, -0.5, 2], [0.5, -0.5, 2]];
    const keep = (mask: number[], W = 4, H = 4) => pts.map(([x, y, z], i) => { if (!(z > 0)) return -1; const u = (x / z + 1) * W / 2, v = (y / z + 1) * H / 2; return u >= 0 && v >= 0 && u < W && v < H && mask[Math.floor(v) * W + Math.floor(u)] >= 128 ? i : -1; }).filter(i => i >= 0);
    const right = Array.from({ length: 16 }, (_, i) => i % 4 >= 2 ? 255 : 0);
    const want = keep(right);
    assert.deepEqual(ints('K'), want);
    assert.ok(want.length >= 5 && !want.includes(4) && !want.includes(5), 'the expectation keeps some, and none behind or at the camera');
    for (const i of [6, 7, 8, 9, 15, 16, 17]) assert.ok(!want.includes(i), `point ${i} is outside the picture`);
    // a byte of 128 keeps, 127 does not
    const tweaked = right.slice(); tweaked[5] = 128; tweaked[6] = 127;
    assert.deepEqual(ints('K2'), keep(tweaked));
    assert.notDeepEqual(keep(tweaked), want);
    assert.deepEqual(ints('K3'), [0], 'a mask whose size does not match keeps nothing');
  });

  proves(id('decimate_keeps_the_largest_in_index_order'), () => {
    ready();
    const table: Array<[number, number]> = [[1, 0.5], [2, 0.25], [0.5, 1], [4, 1], [1, 1], [2, 0.5], [0.25, 0.75], [8, 0.125], [1, 0.25], [2, 2]];
    const score = (i: number) => table[i][0] * table[i][1];   // s0·s1·s2·opacity (s1 = s2 = 1), exact in 32-bit floats
    const dec = (among: number[], ratio: number) => {
      if (ratio >= 1 || among.length === 0) return among;
      const k = Math.max(1, Math.round(among.length * Math.max(0, ratio)));
      return among.slice().sort((a, b) => score(b) - score(a) || a - b).slice(0, k).sort((a, b) => a - b);
    };
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const cases: Array<[number[], number]> = [[all, 0.3], [all, 0.04], [all, 1], [all, 1.5], [all, 0.5], [[1, 3, 4, 6, 7, 8, 9], 0.5], [[], 0.5], [all, 0]];
    const printed = lines.filter(l => l === 'D' || l.startsWith('D ')).map(l => l.split(' ').slice(1).filter(Boolean).map(Number));
    assert.equal(printed.length, cases.length);
    cases.forEach(([among, ratio], n) => assert.deepEqual(printed[n], dec(among, ratio), `among ${among.length}, ratio ${ratio}`));
    assert.equal(dec(all, 0.3).length, 3, 'round(10 · 0.3)');
    assert.equal(dec(all, 0.04).length, 1, 'at least one');
    assert.deepEqual(dec(all, 1.5), all, 'a ratio of 1 or more keeps all');
    assert.equal(dec([1, 3, 4, 6, 7, 8, 9], 0.5).length, 4, 'round(3.5) = 4 of 7');
  });

  proves(id('front_surface_drops_what_is_behind_the_nearest_in_its_cell_and_neighbours'), () => {
    ready();
    const G = 4;
    const pts: Array<[number, number, number]> = [[-0.75, -0.75, 1], [-0.765, -0.765, 1.02], [-0.7875, -0.7875, 1.05], [0.5, 0.5, 2], [0.75, 0.25, 1], [-3.75, 3.75, 5], [0, 0, 0], [0, 0, -1], [3, 0, 1], [1, 0, 1]];
    /** the rule, written again here: nearest z per cell; kept when z <= (nearest over its cell and the eight around it) · (1 + tolerance) */
    const front = (among: number[], tol: number) => {
      const cell = new Map<number, number>(), own = new Map<number, number>();
      for (const i of among) {
        const [x, y, zz] = pts[i].map(F), z = zz;
        if (!(z > 1e-6)) continue;
        const u = F(F(F(x / z) + 1) * G / 2), v = F(F(F(y / z) + 1) * G / 2);
        if (!(u >= 0 && v >= 0 && u < G && v < G)) continue;
        const c = Math.floor(v) * G + Math.floor(u); own.set(i, c);
        if (!(cell.get(c)! <= z)) cell.set(c, z);
      }
      return among.filter(i => {
        const c = own.get(i); if (c === undefined) return false;
        const cx = c % G, cy = Math.floor(c / G); let near = Infinity;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < G && y < G) near = Math.min(near, cell.get(y * G + x) ?? Infinity); }
        return F(pts[i][2]) <= F(near * F(1 + F(tol)));
      });
    };
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    assert.deepEqual(ints('T'), front(all, 0.03)); assert.deepEqual(ints('T'), [0, 1, 4, 5], 'within 3% kept; 1.05 and the far one beside a nearer cell trimmed; behind and outside dropped');
    assert.deepEqual(ints('T2'), front(all, 0.1)); assert.deepEqual(ints('T2'), [0, 1, 2, 4, 5], 'a wider tolerance keeps 1.05');
    assert.deepEqual(ints('T3'), front(all, 0)); assert.deepEqual(ints('T3'), [0, 4, 5], 'no tolerance keeps only the nearest');
    assert.deepEqual(ints('T4'), front(all, 1.5)); assert.deepEqual(ints('T4'), [0, 1, 2, 3, 4, 5], 'a very wide tolerance keeps the neighbour-trimmed one too');
    const subset = [4, 2, 5, 3, 1, 8];
    assert.deepEqual(ints('T5'), front(subset, 0.03)); assert.deepEqual(ints('T5'), [4, 2, 5, 1], 'among\'s order is kept, and the surface is of the subset only');
    assert.deepEqual(ints('T6'), [], 'nothing in, nothing out');
  });

  // ── the PLY ──
  const ply = compiled ? readFileSync(plyPath) : Buffer.alloc(0);
  const N = 3, endAt = ply.indexOf('end_header\n') + 'end_header\n'.length, header = ply.subarray(0, endAt).toString('latin1');
  const WIDTH = 640, HEIGHT = 480, FOCAL = 1000.5;
  proves(id('ply_layout_header_and_sizes'), () => {
    ready();
    assert.ok(header.startsWith(`ply\nformat binary_little_endian 1.0\nelement vertex ${N}\n`));
    const props = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
    const rest = [['extrinsic', 16, 'float'], ['intrinsic', 9, 'float'], ['image_size', 2, 'uint'], ['frame', 2, 'int'], ['disparity', 2, 'float'], ['color_space', 1, 'uchar'], ['version', 3, 'uchar']] as const;
    const want = `ply\nformat binary_little_endian 1.0\nelement vertex ${N}\n${props.map(p => `property float ${p}\n`).join('')}${rest.map(([n, k, t]) => `element ${n} ${k}\nproperty ${t} ${n}\n`).join('')}end_header\n`;
    assert.equal(header, want, 'ml-sharp save_ply order: 14 vertex floats, then the seven small elements');
    assert.equal(ply.length, header.length + 56 * N + 64 + 36 + 8 + 8 + 8 + 1 + 3);
  });

  proves(id('ply_values_follow_save_ply'), () => {
    ready();
    const TOL = 1e-5;   // relative (and absolute below 1): 32-bit floats through logf and powf
    const body = ply.subarray(endAt), f = (o: number) => body.readFloatLE(o);
    const P = { means: [0.25, -0.5, 2, -1, 0.75, 4, 0.5, 0.5, 0], scales: [0.1, 0.2, 0.05, 0.3, 0.3, 0.3, 0.01, 0.02, 0.04], quats: [1, 0, 0, 0, 0.907673, 0.243210, -0.088521, 0.330366, 1, 0, 0, 0], colors: [0.2, 0.5, 0.9, 0, 1, 0.001, 0.4, 0.4, 0.4], opacities: [0.7, 0.2, 0.5] };
    const srgb = (v: number) => { const x = Math.min(Math.max(v, 0), 1); return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
    const SH = Math.sqrt(1 / (4 * Math.PI));
    for (let i = 0; i < N; i++) {
      const row = Array.from({ length: 14 }, (_, k) => f(i * 56 + k * 4));
      const want = [...P.means.slice(i * 3, i * 3 + 3), ...[0, 1, 2].map(k => (srgb(F(P.colors[i * 3 + k])) - 0.5) / SH), Math.log(F(P.opacities[i]) / (1 - F(P.opacities[i]))), ...P.scales.slice(i * 3, i * 3 + 3).map(s => Math.log(s)), ...P.quats.slice(i * 4, i * 4 + 4)];
      want.forEach((w, k) => close(row[k], w, TOL, `vertex ${i} value ${k}`));
    }
    close(f(0), 0.25, TOL, 'position as given');
    close(SH, 0.28209479, 1e-8, 'the degree-0 constant');
    let o = N * 56;
    assert.deepEqual(Array.from({ length: 16 }, (_, k) => f(o + k * 4)), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 'extrinsic is the identity'); o += 64;
    assert.deepEqual(Array.from({ length: 9 }, (_, k) => f(o + k * 4)), [FOCAL, 0, WIDTH / 2, 0, FOCAL, HEIGHT / 2, 0, 0, 1], 'intrinsic'); o += 36;
    assert.deepEqual([body.readUInt32LE(o), body.readUInt32LE(o + 4)], [WIDTH, HEIGHT], 'image_size'); o += 8;
    assert.deepEqual([body.readInt32LE(o), body.readInt32LE(o + 4)], [1, N], 'frame'); o += 8;
    // disparity: the 10th and 90th percentile of 1/z over the Gaussians in front (z 2 and 4: 0.5 and 0.25; the one at z = 0 is left out)
    close(f(o), 0.25 + 0.25 * 0.1, TOL, 'disparity 10th percentile'); close(f(o + 4), 0.25 + 0.25 * 0.9, TOL, 'disparity 90th percentile'); o += 8;
    assert.equal(body[o], 0, 'color_space sRGB'); assert.deepEqual([...body.subarray(o + 1, o + 4)], [1, 5, 0], 'version 1.5.0');
    assert.equal(body.length, o + 4);
    // opacity and scale clamps keep every number finite
    assert.ok(Array.from({ length: N * 14 }, (_, k) => f(k * 4)).every(Number.isFinite));
  });

  proves(id('quantile_and_camera_numbers'), () => {
    ready();
    // [1, 2, 4, 8]: position q · 3
    const lerp = (q: number) => { const p = q * 3, lo = Math.floor(p), a = [1, 2, 4, 8]; return a[lo] + ((a[Math.min(lo + 1, 3)] - a[lo]) * (p - lo)); };
    const q = ints('Q');
    [0, 0.1, 0.25, 0.5, 0.9, 1].forEach((p, k) => close(q[k], lerp(p), 1e-6, `quantile ${p}`));
    assert.deepEqual(q.slice(6), [5, 0], 'one value is itself; no values is 0');
    const F2 = ints('F');
    close(F2[0], 30, 1e-9, '30 mm of 36 × 24 is 30 px'); close(F2[1], 30 * Math.hypot(4032, 3024) / Math.hypot(36, 24), 1e-9, 'default 30 mm over a 4032 × 3024 picture');
    close(F2[2], 960, 1e-9, '90° over 1920 px'); close(F2[3], 500 / Math.tan(Math.PI / 6), 1e-9, '60° over 1000 px');
    assert.deepEqual(ints('B'), [0.5, 1.5625], 'focal px over width');
  });
  rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.1 LocAI Shape — ShapeMath against Apple ml-sharp (Swift; NOT RUN without a toolchain)');
