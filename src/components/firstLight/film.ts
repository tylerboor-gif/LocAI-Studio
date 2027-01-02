// ── firstLight/film.ts (v6.9 session 4, Gate A2) — First Light Rev 8, the picture ───────────────────────────────────────
// Forty-eight seconds drawn live in WebGL2, in five passes: the scene in HDR (sky, six worlds, two moons, the black hole, her
// passage, her page), her network over it, a time-smear with feedback, bloom and streak, and the lens. Ported from Ty's
// approved Rev 8. Her model is LocAI's own (tai/taiModel.ts), and so is what is said on screen about the spaces.
// What Rev 8 mocked up and LocAI has is gone from here: the composer, the greeting, the readout and dragging her. The film
// comes to rest on the live stage's own orb and composer (`setLanding`), so the page can dissolve one into the other.
// The film keeps no clock: firstLight/player.ts steps it, on the display's frames and leaned towards the music's time.
import { buildTaiGraph, hopDistances, TAI_CLUSTERS } from '../tai/taiModel';
import { EYEBROW_LINES } from '../../utils/welcomeLines';
import { APP_VERSION } from '../../types';
import { beatTime, timeBeat, TICKS, B_GEN, B_INT, B_PRO, B_COL, B_HUB, B_GAL, B_ACC, B_FREEZE, B_HORIZON, B_COLLAPSE, B_END, T_FREEZE, T_COLLAPSE, T_SILENCE, T_IGNITE, T_LASTTICK, T_CALVE, T_COMP, type MusicEvent } from '../../utils/firstLightScore';
import { FS_VS, COSMOS_FS, LINE_VS, LINE_FS, PT_VS, PT_FS, SMEAR_FS, BLOOM_DOWN_FS, BLOOM_UP_FS, STREAK_FS, COMPOSITE_FS } from './shaders';

type V3 = [number, number, number];
type V4 = [number, number, number, number];
/** Where the film ends, in the page's own pixels: the centre and radius of her horizon, the radius her network rests at, and the composer's box. */
export interface FilmLanding { x: number; y: number; r: number; net: number; composer: { x: number; y: number; w: number; h: number; radius: number } | null }
export interface FirstLightFilm {
  /** The film's time in seconds. */ time(): number;
  step(dt: number): void;
  /** To a moment, by playing up to it unseen (what she does at a moment follows from what came before). */ seek(sec: number): void;
  /** One frame: the picture and the words over it. */ draw(): void;
  resize(maxDpr?: number): void;
  /** The notes the picture hears; none, and it plays silent. */ setMusic(events: readonly MusicEvent[]): void;
  setLanding(l: FilmLanding | null): void; setDark(dark: boolean): void;
  destroy(): void;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t: number) => { const x = clamp(t, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const damp = (a: number, b: number, lam: number, dt: number) => a + (b - a) * (1 - Math.exp(-lam * dt));
const hexRgb = (h: string): V3 => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vscale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const vlen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const vnorm = (a: V3): V3 => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const vdot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlerp = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rotY = (p: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
const qAxis = (ax: V3, ang: number): V4 => { const h = ang * 0.5, s = Math.sin(h); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(h)]; };
const qMul = (a: V4, b: V4): V4 => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qNorm = (q: V4): V4 => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const qEuler = (x: number, y: number, z: number): V4 => { const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2); return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; };
function vrot(v: V3, q: V4): V3 {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
}
function mulberry32(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function blackbodyRgb(t: number): V3 { const st = [[0.50, 0.08, 0.02], [0.98, 0.36, 0.08], [1.00, 0.72, 0.32], [1.00, 0.94, 0.84], [0.84, 0.91, 1.00]], x = clamp(t, 0, 0.9999) * 4, i = Math.floor(x), f = x - i; return [lerp(st[i][0], st[i + 1][0], f), lerp(st[i][1], st[i + 1][1], f), lerp(st[i][2], st[i + 1][2], f)]; }

// ── her model (taiModel.ts) ──────────────────────────────────────────────────────────────────────────────────────
const CL = TAI_CLUSTERS.map(c => ({ color: [...c.color] as V3, roles: c.roles.map(r => r.toUpperCase()) }));
const BASE: V3 = [0.42, 0.62, 1.0];
const STATE_RC: Record<string, V3> = { rest: BASE, deliberating: [0.28, 0.66, 1], speaking: [1, 0.72, 0.2], processing: [0.75, 0.4, 1], transcribing: [0.2, 1, 0.85], listening: [1, 0.04, 0.09] };
const RING_TINT: Record<string, V3> = { rest: [1, 1, 1], deliberating: [0.72, 0.90, 1.2], speaking: [1.2, 0.98, 0.74], processing: [1.05, 0.86, 1.2], transcribing: [0.74, 1.15, 1.08], listening: [1.2, 0.6, 0.6] };
const PROV: Array<[string, string]> = [['xAI', '#9ca3af'], ['GPT', '#5eead4'], ['Gemini', '#93c5fd'], ['Claude', '#d99a7a'], ['Kimi', '#ff7fa8'], ['DeepSeek', '#9db4ff'], ['Z.ai', '#b3a8ff'], ['Alibaba', '#ffb37a']];
const RADIUS = 130, RW = 143, CAM_Z = 420, N_NODES = 240, MAX_PULSES = 120, MAX_ARCS = 36, ARC_SEG = 10, ENERGY_MAX = 2.2, VOL = 0.55;
const G = buildTaiGraph(N_NODES, RADIUS), hops = hopDistances;
const N_EDGES = G.edges.length / 2;

// Icosahedra as edge lists (detail 0 and detail 1, as three's IcosahedronGeometry + WireframeGeometry give).
function icoEdges(detail: number): Array<[V3, V3]> {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(vnorm);
  const F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const out: Array<[V3, V3]> = [], seen = new Set<string>(), key = (p: V3) => p.map(v => Math.round(v * 1e4)).join(',');
  const add = (a: V3, b: V3) => { const ka = key(a), kb = key(b), k = ka < kb ? ka + '|' + kb : kb + '|' + ka; if (!seen.has(k)) { seen.add(k); out.push([a, b]); } };
  for (let f = 0; f < 20; f++) {
    const a = V[F[f * 3]], b = V[F[f * 3 + 1]], c = V[F[f * 3 + 2]];
    if (!detail) { add(a, b); add(b, c); add(c, a); continue; }
    const ab = vnorm(vadd(a, b)), bc = vnorm(vadd(b, c)), ca = vnorm(vadd(c, a));
    add(a, ab); add(ab, b); add(b, bc); add(bc, c); add(c, ca); add(ca, a); add(ab, bc); add(bc, ca); add(ca, ab);
  }
  return out;
}
const ICO0 = icoEdges(0), ICO1 = icoEdges(1);

/** Builds the film on a canvas, with its words in `hudRoot`. Throws when this browser cannot draw it. */
export function createFirstLightFilm(canvas: HTMLCanvasElement, hudRoot: HTMLElement): FirstLightFilm {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })!;
  if (!gl) throw new Error('First Light needs WebGL2.');
  const RINGS = [
    { r: 176, seg: 240, dash: null, ticks: 4, tilt: [1.25, 0, 0], spin: 0.22 },
    { r: 194, seg: 120, dash: [20, 13], ticks: 0, tilt: [0.55, 0.75, 0], spin: -0.38 },
    { r: 160, seg: 180, dash: [6, 4], ticks: 0, tilt: [-0.85, 0.3, 0.4], spin: 0.6 },
  ].map(d => {
    const segs = [];
    for (let k = 0; k < d.seg; k++) {
      const t0 = k / d.seg * Math.PI * 2, t1 = (k + 1) / d.seg * Math.PI * 2;
      if (!d.dash || (k % d.dash[0]) < d.dash[1]) segs.push([Math.cos(t0) * d.r, Math.sin(t0) * d.r, Math.cos(t1) * d.r, Math.sin(t1) * d.r]);
      if (d.ticks && k % d.ticks === 0) { const r2 = d.r + (k % (d.ticks * 4) === 0 ? 11 : 5); segs.push([Math.cos(t0) * d.r, Math.sin(t0) * d.r, Math.cos(t0) * r2, Math.sin(t0) * r2]); }
    }
    return { segs, q: qEuler(d.tilt[0], d.tilt[1], d.tilt[2]), spin: d.spin, rot: 0 };
  });
  const DUST = (() => { const r = mulberry32(900), a: Array<{ p: V3; s: number; a: number }> = []; for (let i = 0; i < 900; i++) { const u = r() * 2 - 1, t = r() * 6.283, rr = 180 + r() * 170, sq = Math.sqrt(1 - u * u); a.push({ p: [Math.cos(t) * sq * rr, u * rr * 0.8, Math.sin(t) * sq * rr], s: 1 + r() * 1.8, a: 0.12 + r() * 0.2 }); } return a; })();

  // ── the places ───────────────────────────────────────────────────────────────────────────────────────────────────
  const RC: V3 = [900, -420, 900];
  /** A world: where it is, how big, whose colour, and (moving) its spin, how far she has laid her lattice over it, how near it is to her. */
  interface Body { name: string; cl: number; kind: number; P: V3; R: number; bin: number; col: V3; pos: V3; axis: V3; q: V4; k: number; cry: number; gate: number; melt: number; seed: number; stop: number }
  const BODY: Body[] = ([
    { name: 'Generate', cl: 1, kind: 0, P: [-900, 380, -1300], R: 62 },
    { name: 'Interact', cl: 0, kind: 1, P: [700, -150, -2100], R: 62 },
    { name: 'Projects', cl: 2, kind: 2, P: [1500, 300, -600], R: 58 },
    // The two that are driven into each other are one place, the Roundtable (Ty, 12-29), so they carry one name between them.
    { name: 'Roundtable', cl: 3, kind: 3, P: [0, 0, 0], R: 42, bin: 1 },
    { name: 'Roundtable', cl: 3, kind: 3, P: [0, 0, 0], R: 42, bin: -1 },
    { name: 'Hub', cl: 4, kind: 4, P: [-1100, -260, 1100], R: 60 },
  ] as Array<Pick<Body, 'name' | 'cl' | 'kind' | 'P' | 'R'> & { bin?: number }>).map((u, i) => ({ bin: 0, ...u, col: CL[u.cl].color, pos: [...u.P], axis: [0, 1, 0], q: [0, 0, 0, 1], k: 0, cry: 0, gate: 0, melt: 0, seed: 4 + i * 11.7, stop: 0 }));
  const MOON: Array<{ name: string; sub: string; P: V3; R: number }> = [
    { name: 'Gallery', sub: 'EVERY ASSET · ANY PROVIDER', P: [-300, 500, 1700], R: 30 },
    { name: 'Accounts', sub: 'CONNECTIONS · SPEND', P: [-95, 395, 1905], R: 30 },
  ];
  interface Stop { kind: 'open' | 'body' | 'moon' | 'freeze' | 'collapse'; b0: number; b1: number; bodies: number[]; moon: number; hold: number; sub: number; side: number; title: string; roles: string; dir: V3 }
  const STOPS: Stop[] = ([
    { kind: 'open', b0: 0, b1: B_GEN },
    { kind: 'body', bodies: [0], b0: B_GEN, b1: B_INT, hold: 3, sub: 2, side: 1, title: 'Generate', roles: 'IMAGE · VIDEO · EDIT' },
    { kind: 'body', bodies: [1], b0: B_INT, b1: B_PRO, hold: 3, sub: 2, side: -1, title: 'Interact', roles: 'CHAT · TOOLS · SEARCH' },
    { kind: 'body', bodies: [2], b0: B_PRO, b1: B_COL, hold: 1.5, sub: 4, side: 1, title: 'Projects', roles: 'SOURCES · MEMORY · FILES' },
    { kind: 'body', bodies: [3, 4], b0: B_COL, b1: B_HUB, hold: 1.5, sub: 4, side: -1, title: 'Roundtable', roles: 'PANELIST · JUDGE · RECONCILER' },
    { kind: 'body', bodies: [5], b0: B_HUB, b1: B_GAL, hold: 1.5, sub: 4, side: 1, title: 'Hub', roles: 'LEAD · IMPLEMENTER · REVIEWER' },
    { kind: 'moon', moon: 0, b0: B_GAL, b1: B_ACC, side: -1, title: 'Gallery', roles: 'EVERY ASSET · ANY PROVIDER' },
    { kind: 'moon', moon: 1, b0: B_ACC, b1: B_FREEZE, side: 1, title: 'Accounts', roles: 'CONNECTIONS · SPEND' },
    { kind: 'freeze', b0: B_FREEZE, b1: B_COLLAPSE },
    { kind: 'collapse', b0: B_COLLAPSE, b1: B_END },
  ] as Array<Pick<Stop, 'kind' | 'b0' | 'b1'> & Partial<Stop>>).map(s => ({ bodies: [], moon: 0, hold: 0, sub: 0, side: 0, title: '', roles: '', dir: [0, 0, 1], ...s }));
  const CUT_BEATS = [B_GEN, B_INT, B_PRO, B_COL, B_HUB, B_GAL, B_ACC, B_FREEZE];
  const SUN = vnorm([-0.62, 0.44, 0.64]);
  const BHN = vnorm([0.10, 1, 0.045]);
  const rndScene = mulberry32(20903);

  BODY.forEach((u, i) => { u.axis = vnorm([rndScene() - 0.5, 1, rndScene() - 0.5]); u.stop = STOPS.findIndex(s => s.kind === 'body' && s.bodies.includes(i)); });
  let binSep = 1;   // the twins: 1 is their orbit, less is the two of them driven into each other
  const bodyPos = (i: number, tt: number): V3 => { const u = BODY[i]; if (!u.bin) return [...u.P]; const a = 0.9 + tt * 0.22; return [RC[0] + Math.cos(a) * 78 * binSep * u.bin, RC[1] + Math.sin(a * 0.7) * 16 * binSep * u.bin, RC[2] + Math.sin(a) * 78 * binSep * u.bin]; };
  const TWIN = 4;   // the stop where they are met
  const stopCentre = (s: Stop): V3 => s.kind === 'moon' ? [...MOON[s.moon].P] : s.kind === 'body' ? (s.bodies.length > 1 ? [...RC] : [...BODY[s.bodies[0]].P]) : [0, 0, 0];
  {
    const side0 = vnorm(vcross([0, 1, 0], SUN));
    for (const s of STOPS) if (s.kind === 'body' || s.kind === 'moon') s.dir = vnorm(vadd(vadd(vscale(SUN, 0.30), vscale(side0, 0.9 * s.side)), [0, 0.2, 0]));
    const d12 = vnorm(vsub(MOON[1].P, MOON[0].P)), perp = vnorm(vcross(d12, [0, 1, 0]));
    const perp2 = vcross(d12, perp);
    for (const s of STOPS) if (s.kind === 'moon') {
      // looking across the line between the two moons (so the other is out of frame), from where the sun rakes the surface
      let best: V3 = s.dir, bd = 9;
      for (let k = 0; k < 48; k++) { const an = k / 48 * Math.PI * 2 + s.moon, d = vadd(vscale(perp, Math.cos(an)), vscale(perp2, Math.sin(an))), e = Math.abs(vdot(d, SUN) - 0.28) + (d[1] < -0.2 ? 1 : 0); if (e < bd) { bd = e; best = d; } }
      s.dir = best;
    }
  }

  // Which node belongs to which world, and where on it (each cluster's cap is opened out over its own sphere).
  const nodeBody = new Uint8Array(N_NODES), nodeLocal = new Float32Array(N_NODES * 3), nodeLat = new Float32Array(N_NODES), nodeDelay = new Float32Array(N_NODES), edgeSame = new Uint8Array(N_EDGES);
  {
    for (let c = 0; c < CL.length; c++) {
      const cent = G.centroid[c], uA = vnorm(vcross([0.31, 0.77, 0.55], cent)), vA = vcross(cent, uA), mem = [];
      for (let i = 0; i < N_NODES; i++) if (G.cluster[i] === c) { const d: V3 = [G.dir[i * 3], G.dir[i * 3 + 1], G.dir[i * 3 + 2]]; mem.push({ i, th: Math.acos(clamp(vdot(d, cent), -1, 1)), ph: Math.atan2(vdot(d, vA), vdot(d, uA)) }); }
      const maxTh = Math.max(...mem.map(m => m.th), 0.001);
      for (const m of mem) {
        let b = BODY.findIndex(u => u.cl === c), ph = m.ph;
        if (c === 3) { b = m.ph >= 0 ? 3 : 4; ph = (m.ph >= 0 ? m.ph : m.ph + Math.PI) * 2; }
        nodeBody[m.i] = b;
        const p = Math.PI * Math.pow(m.th / maxTh, 0.85) * 0.96, rad = BODY[b].R * 1.035;
        nodeLat[m.i] = p / Math.PI;
        nodeLocal.set([rad * Math.sin(p) * Math.cos(ph), rad * Math.cos(p), rad * Math.sin(p) * Math.sin(ph)], m.i * 3);
      }
    }
    for (let e = 0; e < N_EDGES; e++) edgeSame[e] = nodeBody[G.edges[e * 2]] === nodeBody[G.edges[e * 2 + 1]] ? 1 : 0;
    const order = [0, 1, 2, 4, 4, 3];
    for (let i = 0; i < N_NODES; i++) nodeDelay[i] = 0.06 + order[nodeBody[i]] * 0.065 + rndScene() * 0.26;
  }
  const providers = PROV.map(([name, hex], i) => ({ name, hex, col: hexRgb(hex), home: [0, 0, 0] as V3, pos: [0, 0, 0] as V3, a: 0, onBeat: 5 + i, merged: false }));
  {
    const pairs = [[1, 0], [1, 2], [2, 1], [2, 3], [3, 4], [3, 5], [4, 6], [5, 7]], cnt: Record<number, number> = {};
    for (const [si, pi] of pairs) {
      const s = STOPS[si], c = stopCentre(s), fwd = vscale(s.dir, -1), right = vnorm(vcross(fwd, [0, 1, 0])), up = vcross(right, fwd), k = (cnt[si] = (cnt[si] || 0) + 1);
      providers[pi].home = vadd(vadd(vadd(c, vscale(fwd, 200 + 90 * k)), vscale(right, s.side * (150 + 50 * k))), vscale(up, k === 1 ? 95 : -120));
    }
  }
  const EMBERS = (() => { const r = mulberry32(5150), a = []; for (let i = 0; i < 150; i++) { const big = r() < 0.16; a.push({ x: r() * 2.8, y: r() * 2.4, d: 30 + Math.pow(r(), 1.5) * 170, vx: (r() - 0.3) * 0.5, vy: 0.15 + r() * 0.5, sp: 0.5 + r(), ph: r() * 6.283, s: big ? 3 + r() * 4 : 0.7 + r() * 1.6, a: big ? 0.10 + r() * 0.10 : 0.45 + r() * 0.55, w: r() }); } return a; })();
  const SPARKS = (() => { const r = mulberry32(4411), a = []; for (let i = 0; i < 520; i++) a.push({ r0: 260 + Math.pow(r(), 0.7) * 3600, a0: r() * 6.283, h: (r() - 0.5) * 0.16, d: r() * 0.35, sp: 0.7 + r() * 0.8, s: 1.6 + r() * 2.4 }); return a; })();

  const HDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  gl.getExtension('OES_texture_float_linear');
  function compile(type: number, src: string): WebGLShader { const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`First Light's picture could not be compiled: ${(gl.getShaderInfoLog(sh) ?? '').slice(0, 300)}`); return sh; }
  type Uniforms = Record<string, WebGLUniformLocation | null>;
  function program(vs: string, fs: string): { p: WebGLProgram; u: Uniforms } {
    const p = gl.createProgram()!; gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`First Light's picture could not be linked: ${(gl.getProgramInfoLog(p) ?? '').slice(0, 300)}`);
    return { p, u: new Proxy({} as Uniforms, { get: (c, n: string) => (n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n))) }) };
  }
  const P = { cosmos: program(FS_VS, COSMOS_FS), line: program(LINE_VS, LINE_FS), pt: program(PT_VS, PT_FS), smear: program(FS_VS, SMEAR_FS), down: program(FS_VS, BLOOM_DOWN_FS), up: program(FS_VS, BLOOM_UP_FS), streak: program(FS_VS, STREAK_FS), comp: program(FS_VS, COMPOSITE_FS) };
  const fsVao = gl.createVertexArray()!;
  interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
  function makeFbo(w: number, h: number): Target {
    const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, HDR ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }
  interface Targets { scene: Target; accA: Target; accB: Target; bloom: Target[]; sA: Target; sB: Target; flip: boolean }
  let F: Targets | null = null;
  const N_BLOOM = 6;
  function rebuildFbos(w: number, h: number): void {
    if (F) for (const f of [F.scene, F.accA, F.accB, F.sA, F.sB, ...F.bloom]) { gl.deleteTexture(f.tex); gl.deleteFramebuffer(f.fbo); }
    const bloom: Target[] = []; let bw = w, bh = h;
    for (let i = 0; i < N_BLOOM; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); bloom.push(makeFbo(bw, bh)); }
    F = { scene: makeFbo(w, h), accA: makeFbo(w, h), accB: makeFbo(w, h), bloom, sA: makeFbo(bloom[2].w, bloom[2].h), sB: makeFbo(bloom[2].w, bloom[2].h), flip: false };
  }
  const MAX_LINES = 9000, LSTR = 11, lineData = new Float32Array(MAX_LINES * LSTR);
  const lineVao = gl.createVertexArray()!, lineBuf = gl.createBuffer()!, cornerBuf = gl.createBuffer()!;
  gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 1, 1, 0, -1, 1, 1, 0, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, lineData.byteLength, gl.DYNAMIC_DRAW);
  [[1, 3, 0], [2, 3, 12], [3, 4, 24], [4, 1, 40]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, LSTR * 4, off); gl.vertexAttribDivisor(loc, 1); });
  const MAX_PTS = 3200, PSTR = 8, ptData = new Float32Array(MAX_PTS * PSTR);
  const ptVao = gl.createVertexArray()!, ptBuf = gl.createBuffer()!;
  gl.bindVertexArray(ptVao); gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf); gl.bufferData(gl.ARRAY_BUFFER, ptData.byteLength, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 1, 28]].forEach(([loc, n, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, PSTR * 4, off); });
  gl.bindVertexArray(null);

  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  let W = 1, H = 1, dpr = 1, dprCap = 1.5, landing: FilmLanding | null = null;
  let dark = true;
  const NET_Q0 = qEuler(0.35, -0.6, 0);
  const nodeW = new Float32Array(N_NODES * 3), nodeDepth = new Float32Array(N_NODES), nodeTint = new Float32Array(N_NODES * 4), nodeFl = new Float32Array(N_NODES), nodeHl = new Float32Array(N_NODES), nodeVis = new Float32Array(N_NODES), nodeQk = new Float32Array(N_NODES), nodeCol = new Float32Array(N_NODES * 3), nodeBorn = new Float32Array(N_NODES);
  const edgeBorn = new Float32Array(N_EDGES);
  interface Pulse { a: number; b: number; t: number; sp: number; hops: number; c?: V3 }
  let pulses: Pulse[] = [], arcs: Array<{ a: number; b: number; t: number; life: number }> = [], ripples: Array<{ d: Int16Array; t: number }> = [], shocks: Array<{ t: number; r0: number; r1: number; col: V3; dur: number }> = [];
  let splashes: Array<{ i: number; c: V3; sz: number; life: number; t: number }> = [], debris: Array<{ p: V3; v: V3; t: number; life: number; s: number; h: number }> = [], rnd = mulberry32(1);
  let camPos: V3 = [0, 1250, 6100], camTgt: V3 = [0, 0, 0], camRight: V3 = [1, 0, 0], camUp: V3 = [0, 1, 0], camFwd: V3 = [0, 0, -1], tanFov = Math.tan(22.5 * Math.PI / 180);
  const TAN0 = Math.tan(22.5 * Math.PI / 180);
  const viewM = new Float32Array(16), projM = new Float32Array(16), vpM = new Float32Array(16);
  const freshState = () => ({
    t: 0, beat: 0, simT: 0, si: 0, energy: 0.1, rotQ: [...NET_Q0] as V4, flash: 0, light: 0, home: 0, state: 'rest', rc: [...BASE] as V3, tint: [1, 1, 1] as V3, pre: 0, impact: 0, heat: 0,
    bh: 0, rs: 0, disk: 0, pinch: 0, p: 0, scale: 0.8, breath: 0.5, osc: 0, beam: 0, core: 0, ringsOn: 0, tunTravel: 0, star: 0, tickIdx: 0, tickPulse: 0, evIdx: 0, leak: 0, shud: 0, roll: 0, twU: -1, torn: false,
    nodesLive: 0, clock: 1, comp: 0, calve: 0, coreFlash: 0, coreFlashCol: [1, 1, 1] as V3, icoA: [0, 0, 0], icoB: [0, 0, 0], dustRot: [0, 0], misAcc: 0, arcAcc: 0, pulseAcc: 0, booted: false,
    lensNow: 1, dragNow: 0.45, ringNow: 1.12, ringWNow: 1, cleanHist: false,
  });
  let S = freshState();
  function resetSim(): void {
    S = freshState();
    nodeFl.fill(0); nodeHl.fill(1); nodeQk.fill(0); nodeVis.fill(0); nodeBorn.fill(-1); edgeBorn.fill(-1);
    pulses = []; arcs = []; ripples = []; shocks = []; splashes = []; debris = []; binSep = 1; nodeTint.fill(0); rnd = mulberry32(77003);
    BODY.forEach(u => { u.q = [0, 0, 0, 1]; u.k = 0; u.cry = 0; u.gate = 0; });
    providers.forEach(p => { p.merged = false; });
    RINGS.forEach(r => { r.rot = 0; });
  }
  /* Where she comes to rest: her place on the live stage, measured by the page, so the film dissolves onto the same orb and the
     same composer. With no stage to measure, Rev 8's own place, a little above the middle. */
  const perPx = () => CAM_Z * TAN0 / (H * 0.5);
  const her = (): FilmLanding => { if (landing) return landing; const r = RW * clamp(0.30 * Math.min(W, H) * perPx() / RW, 0.34, 1.05) / perPx(); return { x: W / 2, y: H * 0.5 - 14 / perPx(), r, net: r, composer: null }; };
  const homeScale = () => her().net * perPx() / RW;
  const homeCam = (): [number, number] => { const h = her(); return [-(h.x - W / 2) * perPx(), (h.y - H * 0.5) * perPx()]; };
  const stopIdx = (beat: number) => { let i = 0; for (let k = 1; k < STOPS.length; k++) if (beat >= STOPS[k].b0) i = k; return i; };

  function camAt(t: number, beat: number, si: number): { pos: V3; tgt: V3; skim?: number } {
    const s = STOPS[si], elB = beat - s.b0, elS = t - beatTime(s.b0);
    const [ox, oy] = homeCam();
    if (t >= T_SILENCE) return { pos: [ox, oy, CAM_Z], tgt: [ox, oy, 0] };
    if (s.kind === 'open') return { pos: [260 * Math.sin(t * 0.16), 1050 - 52 * t, 5100 - 200 * t], tgt: [0, 0, 0] };
    if (s.kind === 'body') {
      const c: V3 = s.bodies.length > 1 ? [...RC] : bodyPos(s.bodies[0], S.simT), single = s.bodies.length === 1, R = single ? BODY[s.bodies[0]].R : 96;
      const pullB = s.hold >= 3 ? 3.4 : 2.7, k = easeInOut((elB - s.hold) / pullB), creep = clamp(elB / Math.max(s.hold, 0.01), 0, 1);
      const dist = lerp(single ? R * 1.50 : R * 1.75, single ? R * 3.75 : R * 3.3, k) * (1 - 0.03 * creep * (1 - k));
      const d = rotY(s.dir, s.side * (0.02 * creep + 0.045 * Math.max(0, elS - (beatTime(s.b0 + s.hold) - beatTime(s.b0)))));
      const pos = vadd(c, vscale(d, dist)), right = vnorm(vcross(vscale(d, -1), [0, 1, 0])), asp = Math.min(W / H, 1.7);
      const tgt = vadd(vadd(c, vscale(right, s.side * lerp(single ? R * 0.66 : R * 0.2, R * 0.62 * asp, k))), [0, R * 0.10 * (1 - k), 0]);
      return { pos, tgt, skim: 1 - k };
    }
    if (s.kind === 'moon') {
      const m = MOON[s.moon], u = clamp(elB / 3, 0, 1), d = rotY(s.dir, s.side * 0.05 * u), dist = m.R * lerp(3.5, 4.1, easeOutCubic(u));
      const right = vnorm(vcross(vscale(d, -1), [0, 1, 0]));
      return { pos: vadd(m.P, vscale(d, dist)), tgt: vadd(m.P, vscale(right, s.side * m.R * 1.05)) };
    }
    const A0 = Math.atan2(1400, 5200), R0 = Math.hypot(1400, 5200) * 0.8;
    if (s.kind === 'freeze') { const u = clamp(elB / 6, 0, 1), az = A0 + 0.06 * u, r = R0 * (1 - 0.03 * u); return { pos: [Math.sin(az) * r, 1200, Math.cos(az) * r], tgt: [0, 0, 0] }; }
    const p = clamp(elB / (B_END - B_COLLAPSE), 0, 1), e = 1 - Math.pow(1 - p, 2.3), az = (A0 + 0.06) + (Math.PI * 2 - (A0 + 0.06)) * e, r = Math.exp(lerp(Math.log(R0 * 0.97), Math.log(CAM_Z), e));
    return { pos: [Math.sin(az) * r + ox * e, lerp(1200, oy, e), Math.cos(az) * r], tgt: [ox * e, lerp(0, oy, e), 0] };
  }
  function updateCam(): void {
    camFwd = vnorm(vsub(camTgt, camPos)); camRight = vnorm(vcross(camFwd, [0, 1, 0])); camUp = vcross(camRight, camFwd);
    if (S.roll) { const c = Math.cos(S.roll), sn = Math.sin(S.roll), r0 = camRight, u0 = camUp; camRight = vadd(vscale(r0, c), vscale(u0, sn)); camUp = vadd(vscale(u0, c), vscale(r0, -sn)); }
    const r = camRight, u = camUp, f = camFwd, p = camPos;
    viewM[0] = r[0]; viewM[4] = r[1]; viewM[8] = r[2]; viewM[12] = -vdot(r, p);
    viewM[1] = u[0]; viewM[5] = u[1]; viewM[9] = u[2]; viewM[13] = -vdot(u, p);
    viewM[2] = -f[0]; viewM[6] = -f[1]; viewM[10] = -f[2]; viewM[14] = vdot(f, p);
    viewM[3] = 0; viewM[7] = 0; viewM[11] = 0; viewM[15] = 1;
    const aspect = W / Math.max(1, H), near = 4, far = 20000, fl = 1 / tanFov;
    projM.fill(0); projM[0] = fl / aspect; projM[5] = fl; projM[10] = (far + near) / (near - far); projM[11] = -1; projM[14] = 2 * far * near / (near - far);
    for (let c = 0; c < 4; c++) for (let rr = 0; rr < 4; rr++) { let sum = 0; for (let k = 0; k < 4; k++) sum += projM[k * 4 + rr] * viewM[c * 4 + k]; vpM[c * 4 + rr] = sum; }
  }
  function project(p: V3): V3 | null {
    const x = vpM[0] * p[0] + vpM[4] * p[1] + vpM[8] * p[2] + vpM[12], y = vpM[1] * p[0] + vpM[5] * p[1] + vpM[9] * p[2] + vpM[13], w = vpM[3] * p[0] + vpM[7] * p[1] + vpM[11] * p[2] + vpM[15];
    if (w <= 0.001) return null;
    return [(x / w * 0.5 + 0.5) * W, (-y / w * 0.5 + 0.5) * H, w];
  }

  // Her effects (taiScene.ts): ripples run hop by hop, pulses hop edge to edge, arcs crackle, shocks ring out.
  const kick = (n: number) => { S.energy = Math.min(ENERGY_MAX, S.energy + n); };
  const ripple = (src: number) => { ripples.push({ d: hops(G, src), t: 0 }); if (ripples.length > 4) ripples.shift(); };
  const addArc = (a: number, b: number, life?: number) => { if (arcs.length >= MAX_ARCS) arcs.shift(); arcs.push({ a, b, t: 0, life: life ?? 0.1 + rnd() * 0.25 }); };
  const walk = (a: number, n: number) => { for (let k = 0; k < n; k++) { const nb = G.adj[a]; a = nb[Math.floor(rnd() * nb.length)]; } return a; };
  const randNode = (ok: ((i: number) => boolean) | null) => { for (let k = 0; k < 24; k++) { const i = Math.floor(rnd() * N_NODES); if (!ok || ok(i)) return i; } return -1; };
  function spawnPulse(burst: boolean, ok: ((i: number) => boolean) | null, unified: boolean): void {
    if (pulses.length >= MAX_PULSES) return;
    const a = randNode(ok); if (a < 0) return;
    const nb = unified ? G.adj[a] : G.adj[a].filter(j => nodeBody[j] === nodeBody[a] && nodeVis[j] > 0.5);
    if (!nb.length) return;
    pulses.push({ a, b: nb[Math.floor(rnd() * nb.length)], t: 0, sp: (burst ? 1.9 : 1) + rnd() * 0.9, hops: burst ? 10 : 6 });
  }
  // The music plays her: a note fires a node (low notes low on the sphere, high notes high), sung notes send a ripple,
  // the big hits light everything there is. Passing notes mostly go by.
  let MUSIC: MusicEvent[] = [];
  // Twelve colours, one to a pitch class, taken from her own five clusters and her state colours.
  const NOTE_COL: V3[] = [[1.00, 0.34, 0.72], [0.30, 0.52, 1.00], [1.00, 0.74, 0.22], [0.62, 0.40, 1.00], [0.22, 0.95, 0.84], [1.00, 0.46, 0.18], [0.36, 0.78, 1.00], [1.00, 0.88, 0.40], [0.84, 0.34, 1.00], [0.28, 1.00, 0.52], [1.00, 0.26, 0.38], [0.50, 0.86, 1.00]];
  const tint = (i: number, c: V3, w: number) => { if (w > nodeTint[i * 4 + 3]) { nodeTint[i * 4] = c[0]; nodeTint[i * 4 + 1] = c[1]; nodeTint[i * 4 + 2] = c[2]; nodeTint[i * 4 + 3] = w; } };
  const splash = (i: number, c: V3, sz: number, life: number) => { if (splashes.length > 40) splashes.shift(); splashes.push({ i, c, sz, life, t: 0 }); };
  function fire(e: MusicEvent, idx: number, unified: boolean, bodies: number[] | null): void {
    const cand: number[] = [];
    for (let i = 0; i < N_NODES; i++) if (unified ? nodeQk[i] > 0.98 : (nodeVis[i] > 0.5 && (!bodies || bodies.includes(nodeBody[i])))) cand.push(i);
    if (cand.length < 3) return;
    const h = (idx * 2654435761) >>> 0;
    if (e.a === 3) {      // a hit: everything she has lights, and a handful of nodes burst in colour
      for (const i of cand) nodeFl[i] = Math.max(nodeFl[i], 0.6 + 0.5 * rnd());
      for (let k = 0; k < 6; k++) { const i = cand[Math.floor(rnd() * cand.length)], c = NOTE_COL[(h + k * 5) % 12]; nodeFl[i] = 1.8; tint(i, c, 1); splash(i, c, 30, 0.8); if (k < 3) ripple(i); }
      kick(0.4); return;
    }
    if (e.a === 0 && h % 3) return;
    if (e.a === 1 && h % 7 === 0) return;
    if (unified) cand.sort((p, q) => nodeW[p * 3 + 1] - nodeW[q * 3 + 1]); else cand.sort((p, q) => nodeLat[q] - nodeLat[p]);
    const pos = clamp((e.m - 50) / 46, 0, 1) * (cand.length - 1), i = cand[clamp(Math.round(pos) + (h >>> 8) % 3 - 1, 0, cand.length - 1)];
    const c = NOTE_COL[((e.m % 12) + 12) % 12], str = e.a === 2 ? 1 : e.a === 1 ? 0.7 : 0.4;
    nodeFl[i] = Math.max(nodeFl[i], 0.8 + 1.0 * str); tint(i, c, 0.5 + 0.5 * str);
    splash(i, c, 10 + 22 * str, 0.35 + 0.5 * str);
    const nb = unified ? G.adj[i] : G.adj[i].filter(j => nodeBody[j] === nodeBody[i] && nodeVis[j] > 0.5);
    if (!nb.length) return;
    for (let k = 0; k < (e.a === 2 ? 3 : 1); k++) if (pulses.length < MAX_PULSES) pulses.push({ a: i, b: nb[(h + k) % nb.length], t: 0, sp: 1.8 + e.v, hops: e.a === 2 ? 8 : 4, c });
    if (e.a >= 1) addArc(i, nb[(h >>> 6) % nb.length], 0.22);
    if (e.a >= 1) for (const j of nb) { nodeFl[j] = Math.max(nodeFl[j], 0.35 + 0.5 * str); tint(j, c, 0.3 + 0.4 * str); }
    if (e.a === 2) { ripple(i); kick(0.16); }
  }
  const shock = (r0: number, r1: number, col: V3, dur: number) => { shocks.push({ t: 0, r0, r1, col, dur }); if (shocks.length > 3) shocks.shift(); };

  function step(dt: number): void {
    S.t += dt;
    const t = S.t, beat = timeBeat(t), si = t >= T_SILENCE ? STOPS.length - 1 : stopIdx(beat), st = STOPS[si];
    const inHome = t >= T_IGNITE, inSilence = t >= T_SILENCE && !inHome, inCollapse = beat >= B_COLLAPSE && t < T_SILENCE, inFreeze = st.kind === 'freeze' && !inSilence && !inHome;
    const inFlight = beat < B_FREEZE;
    S.beat = beat; S.si = si;
    S.p = inHome || inSilence ? 1 : inCollapse ? (beat - B_COLLAPSE) / (B_END - B_COLLAPSE) : 0;
    S.star = smooth(t / 2.6);

    // The cut: a beat of wind-up, then the hit.
    let next = -1, last = -1;
    for (const c of CUT_BEATS) { if (c > beat && next < 0) next = c; if (c <= beat) last = c; }
    S.pre = next > 0 && beat < B_FREEZE ? Math.pow(clamp(beat - (next - 1), 0, 1), 2.2) : 0;
    let imp = last > 0 ? Math.exp(-(t - beatTime(last)) * 6.0) * (last === B_FREEZE ? 0.45 : 1) : 0;
    if (beat >= B_COLLAPSE && !inHome) imp = Math.max(imp, Math.exp(-(t - T_COLLAPSE) * 5.0));
    S.impact = imp;
    const hold = (st.kind === 'body') && beat < st.b0 + st.hold;
    const tScale = inFreeze ? 0 : hold ? 0.10 : inCollapse ? 1 + 1.6 * S.p : st.kind === 'body' ? lerp(0.10, 1, smooth((beat - st.b0 - st.hold) / 1.5)) : 1;
    S.simT += dt * tScale;
    {
      const tw = STOPS[TWIN], was = S.twU;
      if (si === TWIN && !inSilence && !inHome) {
        const u = (beat - tw.b0 - tw.hold) / (tw.b1 - tw.b0 - tw.hold);
        S.twU = Math.max(0, u);
        binSep = u < 0 ? 0.36 + 0.05 * (1 + u * (tw.b1 - tw.b0 - tw.hold) / tw.hold) : lerp(0.41, 1, 1 - Math.pow(1 - clamp(u, 0, 1), 2.2));
        if (was < 0) S.shud = 1;                                   // the impact, as the cut lands
        if (u >= 0 && !S.torn) {                                    // the tear
          S.torn = true; S.shud = 1; S.flash = Math.max(S.flash, 0.16); kick(0.6);
          const ax = vnorm(vsub(bodyPos(3, S.simT), bodyPos(4, S.simT))), p1 = vnorm(vcross(ax, [0.3, 1, 0.2])), p2 = vcross(ax, p1);
          for (let k = 0; k < 260; k++) {
            const a = rnd() * 6.283, along = (rnd() - 0.5) * (rnd() < 0.25 ? 1.6 : 0.5), sp = 30 + Math.pow(rnd(), 1.8) * 300;
            const dir = vnorm(vadd(vadd(vscale(p1, Math.cos(a)), vscale(p2, Math.sin(a))), vscale(ax, along)));
            debris.push({ p: vadd([...RC], vscale(dir, 6 + rnd() * 16)), v: vscale(dir, sp), t: 0, life: 0.7 + rnd() * 1.5, s: 0.7 + rnd() * 2.2, h: 0.55 + rnd() * 0.45 });
          }
        }
      } else { S.twU = -1; S.torn = false; binSep = 1; if (debris.length && si !== TWIN) debris = []; }
      for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i], q = dt * Math.max(tScale, 0.3); d.t += q; if (d.t >= d.life) { debris.splice(i, 1); continue; } const dr = Math.exp(-q * 1.5); d.v = vscale(d.v, dr); d.p = vadd(d.p, vscale(d.v, q)); }
      if (imp > 0.9 && inFlight && si !== TWIN) S.shud = Math.max(S.shud, 0.34);       // every arrival rattles the lens a little; the collision shakes it hard
      S.shud *= Math.exp(-dt * 2.4); if (S.shud < 0.003) S.shud = 0;
    }
    S.clock = inHome || inSilence ? 0 : inFreeze ? (beat >= B_HORIZON ? 1 : 0) : inCollapse ? 6 : st.kind === 'open' ? 1 : hold ? 1 : (st.sub || 4);
    S.tunTravel += dt * (4 + 60 * S.pre + 14 * S.impact);
    S.tickPulse *= Math.exp(-dt * 9);
    while (S.tickIdx < TICKS.length && TICKS[S.tickIdx].b <= beat) { S.tickIdx++; if (beat < B_FREEZE) S.tickPulse = 1; }

    // Camera.
    const cam = camAt(t, beat, si);
    camPos = cam.pos; camTgt = cam.tgt;
    S.heat = (st.kind === 'body' && !inSilence && !inHome) ? (cam.skim || 0) : 0;
    const trauma = Math.max(S.impact * 0.9, S.pre * 0.35, inCollapse ? 0.22 + 0.5 * S.p : 0, S.heat * 0.16);
    if (trauma > 0.01 && !inHome) {
      const a = trauma * trauma * vlen(vsub(camPos, camTgt)) * 0.0045, tt = t * 6.283;
      const sx = Math.sin(tt * 5.3) + Math.sin(tt * 8.9 + 1.3) * 0.6 + Math.sin(tt * 13.7 + 4.1) * 0.35, sy = Math.sin(tt * 6.1 + 2.2) + Math.sin(tt * 9.7 + 0.4) * 0.6 + Math.sin(tt * 15.1 + 3.3) * 0.35;
      const r0 = vnorm(vcross(vsub(camTgt, camPos), [0, 1, 0]));
      camPos = vadd(camPos, vadd(vscale(r0, sx * a), [0, sy * a, 0])); camTgt = vadd(camTgt, vadd(vscale(r0, sx * a * 0.6), [0, sy * a * 0.6, 0]));
    }
    if (S.pre > 0.001) camPos = vlerp(camPos, camTgt, 0.2 * S.pre);
    if (S.shud > 0 && !inHome) {
      const a = S.shud * S.shud, dC = vlen(vsub(camTgt, camPos)), n = (f: number, ph: number) => Math.sin(t * f + ph) * 0.6 + Math.sin(t * f * 2.31 + ph * 1.7) * 0.4;
      const r0 = vnorm(vcross(vsub(camTgt, camPos), [0, 1, 0])), ox = n(71, 0.3) * a * dC * 0.016, oy = n(83, 1.9) * a * dC * 0.012;
      camPos = vadd(camPos, vadd(vscale(r0, ox), [0, oy, 0])); camTgt = vadd(camTgt, vadd(vscale(r0, -ox * 0.6), [0, -oy * 0.5, 0])); S.roll = n(59, 4.2) * a * 0.04;
    } else S.roll = 0;
    tanFov = TAN0 * (1 + 0.5 * S.pre - 0.05 * S.impact) * (beat < B_GEN ? 1.15 : 1);   // the opening is framed wider, so her tesseract sits whole inside the full frame
    updateCam();

    // The hole she opens.
    S.scale = homeScale();
    const RSF = her().r * perPx() / 2.598;
    if (inHome) { S.bh = 0; S.rs = 0; S.disk = 0; S.pinch = 0; }
    else if (beat >= B_HORIZON) {
      const open = smooth((beat - B_HORIZON) / 3), grow = easeInOut(clamp(S.p / 0.72, 0, 1));
      S.pinch = inSilence ? smooth((t - T_SILENCE) / 0.2) : 0;
      S.bh = 1; S.rs = RSF * lerp(0.34 * open, 1, grow) * (1 - 0.93 * S.pinch) * (1 + 0.03 * Math.sin(beat * Math.PI * 2) * S.p);
      S.disk = (0.8 * open + 0.6 * S.p) * (1 - S.pinch);
    } else { S.bh = 0; S.rs = 0; S.disk = 0; S.pinch = 0; }

    // Energy, state, her resting motion.
    let eT = inHome ? 0.08 : inCollapse || inSilence ? 0.6 + 1.6 * S.p : hold ? 0.12 : inFreeze ? 0.1 : 0.3 + 0.3 * S.pre;
    const hEl = t - T_IGNITE;
    if (inHome) {
      if (!S.booted) { S.booted = true; S.energy = ENERGY_MAX; S.flash = 1; const rr = RW * S.scale; shock(rr * 0.3, rr * 3.4, [0.62, 0.78, 1.0], 0.9); shock(rr * 0.2, rr * 2.2, [1, 1, 1], 0.6); for (let k = 0; k < 14; k++) addArc(-1, Math.floor(rnd() * N_NODES), 0.5); ripple(Math.floor(rnd() * N_NODES)); }
      const seq = ['deliberating', 'processing', 'transcribing', 'speaking'];   // she tries her states as she wakes
      S.state = hEl >= 0.25 && hEl < 1.45 ? seq[Math.floor((hEl - 0.25) / 0.3) % 4] : 'rest';
      if (S.state === 'deliberating') eT += 0.6;
      S.light = damp(S.light, dark ? 0 : 1, 2.8, dt);
      S.home = smooth(hEl / 0.6);
      S.ringsOn = smooth((hEl - 0.3) / 0.9);
    } else { S.state = inCollapse ? ['listening', 'transcribing', 'processing', 'deliberating', 'speaking'][Math.floor(beat) % 5] : 'rest'; S.light = 0; S.home = 0; S.ringsOn = 0; S.booted = false; }
    S.energy += (eT - S.energy) * Math.min(1, dt * (S.energy > eT ? 1.1 : 3));
    const e = S.energy;
    const rcT = inCollapse ? vlerp(STATE_RC[S.state], [1, 0.9, 0.8], 0.35) : STATE_RC[S.state] || BASE, tintT = RING_TINT[S.state] || RING_TINT.rest;
    for (let c = 0; c < 3; c++) { S.rc[c] = damp(S.rc[c], rcT[c], inCollapse ? 14 : 5, dt); S.tint[c] = damp(S.tint[c], tintT[c], 4, dt); }
    S.flash = Math.max(0, S.flash - dt * (S.flash > 0.5 ? 5.5 : 1.6)); if (S.flash < 0.002) S.flash = 0;
    S.coreFlash = Math.max(0, S.coreFlash - dt * 2.4);
    const breathMs = S.state === 'speaking' ? 2600 : S.state === 'deliberating' ? 4800 : 5600;
    S.breath = 0.5 + 0.5 * Math.cos(t * Math.PI * 2 / (breathMs / 1000));
    S.osc += dt * 0.9; S.beam += dt * (S.state === 'speaking' ? 0.5 : S.state === 'processing' ? 1.2 : 0.12) * 2.2;
    if (inCollapse || inSilence) S.rotQ = qNorm(qMul(qAxis(vnorm([0.2, 1, 0.1]), dt * (0.3 + 2.4 * S.p * S.p)), S.rotQ));
    else if (inHome) S.rotQ = qNorm(qMul(qAxis([0, 1, 0], dt * (0.12 + e * 0.1)), S.rotQ));
    const spin = S.state === 'deliberating' ? 0.4 : 1;
    S.icoA[0] += dt * (0.3 + e * 2.2) * spin; S.icoA[1] += dt * (0.2 + e * 1.5) * spin; S.icoB[0] -= dt * (0.5 + e * 3) * spin; S.icoB[2] += dt * (0.4 + e * 2) * spin;
    for (const rg of RINGS) rg.rot += dt * rg.spin * (1 + e * 3) * spin;
    S.dustRot[0] += dt * (0.02 + e * 0.05) * spin; S.dustRot[1] += dt * 0.008 * spin;
    S.core = inHome ? 1 : inCollapse || inSilence ? smooth((S.p - 0.3) / 0.3) : 0;
    for (let i = splashes.length - 1; i >= 0; i--) { splashes[i].t += dt; if (splashes[i].t >= splashes[i].life) splashes.splice(i, 1); }
    for (let i = shocks.length - 1; i >= 0; i--) { shocks[i].t += dt; if (shocks[i].t >= shocks[i].dur) shocks.splice(i, 1); }

    // The worlds: raw until her clock has laid the lattice across them, tick by tick.
    const order = [0, 1, 2, 4, 4, 3], swirl = 5.2;
    BODY.forEach((u, i) => {
      const s = STOPS[u.stop], base = bodyPos(i, S.simT);
      u.q = qNorm(qMul(qAxis(u.axis, dt * 0.14 * tScale), u.q));
      u.gate = smooth((beat - 1.5 - i * 1.3) / 3);
      if (beat < s.b0 + s.hold) u.cry = 0;
      else if (beat >= s.b1 - 1) u.cry = 1;
      else { const x = clamp((beat - s.b0 - s.hold) / (s.b1 - 1 - s.b0 - s.hold), 0, 1); u.cry = 0.55 * x + 0.45 * smooth(x); }   // one continuous pass, pole to pole; her ticks are felt in its light, not in its position
      u.k = inHome || inSilence ? 1 : inCollapse ? Math.pow(clamp((S.p - 0.03 - order[i] * 0.065) / 0.42, 0, 1), 1.6) : 0;
      u.melt = inCollapse ? smooth(u.k * 2.2) : 0;
      let p = vscale(base, 1 - u.k);
      if (u.k > 0 && u.k < 1) p = rotY(p, swirl * Math.pow(u.k, 1.3));
      u.pos = p;
    });
    providers.forEach((pr, idx) => {
      const merge = smooth((beat - 14.5) / 3.5), oa = idx * (Math.PI * 2 / 8) + 0.4 + t * 0.075 * (idx % 2 ? 0.85 : 1.12), or = 2350 * (1 + 0.06 * Math.sin(idx * 3.1));
      let p = vlerp([Math.cos(oa) * or, Math.sin(oa) * or * 0.4, Math.sin(oa) * or * 0.6], pr.home, merge), a = smooth((beat - pr.onBeat) / 0.5);
      if (inCollapse || inSilence || inHome) {
        const ck = inCollapse ? clamp((S.p - 0.05 - idx * 0.085) / 0.3, 0, 1) : 1, ek = Math.pow(ck, 1.5);
        p = rotY(vscale(pr.home, 1 - ek), swirl * ek); a = 1 - smooth((ck - 0.9) / 0.1);
        if (ck >= 1 && !pr.merged && inCollapse) { pr.merged = true; S.coreFlash = 1; S.coreFlashCol = pr.col; kick(0.3); const src = Math.floor(rnd() * N_NODES); ripple(src); for (let k = 0; k < 5; k++) addArc(-1, Math.floor(rnd() * N_NODES), 0.4); }
      }
      pr.pos = p; pr.a = a;
    });

    // Her nodes.
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].t += dt; if (ripples[i].t > 1.8) ripples.splice(i, 1); }
    const sc = S.scale, amp = 1 + (2 + 14 * Math.min(1.6, e)) * VOL, pinchK = 1 - S.pinch * 0.96;
    const delib = inHome && hEl >= 0.25 && hEl < 1.55;
    let live = 0;
    for (let i = 0; i < N_NODES; i++) {
      const b = BODY[nodeBody[i]];
      const qk = inHome || inSilence ? 1 : inCollapse ? smooth((S.p - nodeDelay[i]) / 0.34) : 0;
      nodeQk[i] = qk;
      const w = Math.sin(S.t * 2.3 + G.phase[i]) * 0.6 + Math.sin(S.t * 5.7 + G.phase[i] * 1.9) * 0.4, off = w * amp + nodeFl[i] * 9 * VOL;
      const uni = vrot([(G.pos[i * 3] + G.dir[i * 3] * off) * sc, (G.pos[i * 3 + 1] + G.dir[i * 3 + 1] * off) * sc, (G.pos[i * 3 + 2] + G.dir[i * 3 + 2] * off) * sc], S.rotQ);
      let p = uni;
      if (qk < 1) {
        const loc = vadd(vrot([nodeLocal[i * 3], nodeLocal[i * 3 + 1], nodeLocal[i * 3 + 2]], b.q), b.pos);
        p = vlerp(loc, uni, qk);
        if (qk > 0) p = rotY(p, 4.2 * qk * (1 - qk));
      }
      if (S.pinch > 0) p = vscale(p, pinchK);
      nodeW[i * 3] = p[0]; nodeW[i * 3 + 1] = p[1]; nodeW[i * 3 + 2] = p[2];
      const cref = vscale(b.pos, 1 - qk), rref = lerp(b.R, RW * sc, qk);
      nodeDepth[i] = clamp(0.5 - vdot(vsub(p, cref), camFwd) / (2 * Math.max(rref, 1)), 0, 1);
      let rf = 0;
      for (const rp of ripples) { const dd = rp.d[i], front = rp.t * 11; if (dd >= 0) { const df = Math.abs(dd - front); if (df < 1.4) rf = Math.max(rf, 1 - df / 1.4); } }
      nodeFl[i] = Math.max(nodeFl[i] * Math.exp(-dt * 3.2), rf); nodeTint[i * 4 + 3] *= Math.exp(-dt * 2.6);
      const front = b.cry * 1.18 - 0.09, vis = inHome || inSilence || inCollapse || inFreeze ? 1 : b.gate * smooth((front - nodeLat[i]) / 0.10 + 0.5) * (b.cry > 0 ? 1 : 0);
      if (vis > 0.5 && nodeVis[i] <= 0.5 && inFlight) { nodeFl[i] = 1; nodeBorn[i] = t; }
      nodeVis[i] = vis; if (vis > 0.5) live++;
      // highlight: cluster colour in flight, flickering clusters while she tries her states, then her resting blue
      const c3 = G.cluster[i];
      let tgt = inHome ? (delib ? Math.max(0, Math.sin(S.t * 11 + c3 * 2.1)) * 0.9 : hEl < 1.55 ? 1 : 0) : 1;
      nodeHl[i] += (tgt - nodeHl[i]) * Math.min(1, dt * 9);
    }
    S.nodesLive = live;
    // Pathways: an edge between two arrived nodes is made once, with a flash.
    if (inCollapse || inSilence || inHome) for (let k = 0; k < N_EDGES; k++) if (edgeBorn[k] < 0 && nodeQk[G.edges[k * 2]] > 0.985 && nodeQk[G.edges[k * 2 + 1]] > 0.985) edgeBorn[k] = t;

    // Misfires, arcs, pulses, at her own rates.
    const unified = inCollapse || inSilence || inHome, volNow = unified ? VOL * (inCollapse ? 1.5 : 1) : 0.07;
    if (!inFreeze && !inSilence) {
      S.misAcc += dt * (0.4 + e * 9) * volNow;
      while (S.misAcc > 1) { S.misAcc -= 1; const mf = randNode(i => nodeVis[i] > 0.5); if (mf >= 0) { nodeFl[mf] = Math.max(nodeFl[mf], 0.6 + rnd() * 0.4); if (unified && rnd() < 0.5) addArc(mf, walk(mf, 3)); } }
      if (unified) { S.arcAcc += dt * (0.4 + e * 7) * (0.25 + volNow); while (S.arcAcc > 1) { S.arcAcc -= 1; const a0 = Math.floor(rnd() * N_NODES); if (nodeQk[a0] > 0.9) addArc(rnd() < 0.3 ? -1 : a0, walk(a0, 3 + Math.floor(rnd() * 3))); } }
      else if (st.kind === 'body' && !hold) {
        // sparks at the scan front as the lattice is laid
        S.arcAcc += dt * 16; while (S.arcAcc > 1) { S.arcAcc -= 1; const a0 = randNode(i => nodeBorn[i] > 0 && t - nodeBorn[i] < 0.5 && st.bodies.includes(nodeBody[i])); if (a0 >= 0) { const nb = G.adj[a0].filter(j => nodeBody[j] === nodeBody[a0] && nodeVis[j] > 0.5); if (nb.length) addArc(a0, nb[Math.floor(rnd() * nb.length)], 0.16); } }
      }
      S.pulseAcc += dt; const rate = inCollapse ? 0.035 : unified ? 0.22 : 0.16;
      while (S.pulseAcc > rate) { S.pulseAcc -= rate; spawnPulse(inCollapse, unified ? (i => nodeQk[i] > 0.98) : (i => nodeVis[i] > 0.5 && (st.kind !== 'body' || st.bodies.includes(nodeBody[i]))), unified); }
    }
    const tp = inFreeze ? 0 : 1;
    for (let i = pulses.length - 1; i >= 0; i--) {
      const u = pulses[i]; u.t += dt * u.sp * tp;
      if (u.t >= 1) { u.a = u.b; const nb = unified ? G.adj[u.a] : G.adj[u.a].filter(j => nodeBody[j] === nodeBody[u.a] && nodeVis[j] > 0.5); if (!nb.length || --u.hops <= 0) { pulses.splice(i, 1); continue; } u.b = nb[Math.floor(rnd() * nb.length)]; u.t = 0; }
    }
    for (let i = arcs.length - 1; i >= 0; i--) { arcs[i].t += dt * tp; if (arcs[i].t > arcs[i].life) arcs.splice(i, 1); }

    // The composer: a drop of the horizon falls and opens.
    {
      const body = st.kind === 'body' && !inHome && !inSilence && !inCollapse ? st.bodies : null, can = unified || inFreeze || (body && !hold);
      while (S.evIdx < MUSIC.length && MUSIC[S.evIdx].t <= t) { const e = MUSIC[S.evIdx], k = S.evIdx++; if (can && t - e.t < 0.25) fire(e, k, unified, inFreeze ? null : body); }
    }
    S.leak = Math.max(S.leak * Math.exp(-dt * 3.2), S.impact > 0.9 && st.kind === 'body' ? 1 : 0);
    S.calve = t >= T_CALVE && t < T_COMP ? clamp((t - T_CALVE) / (T_COMP - T_CALVE), 0, 1) : 0;
    S.comp = t >= T_COMP ? easeOutCubic((t - T_COMP) / 0.42) : 0;
  }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const plA = new Float32Array(24), plC = new Float32Array(24), plM = new Float32Array(24), moonA = new Float32Array(8), shockA = new Float32Array(12), shockC = new Float32Array(9);
  const TV = Array.from({ length: 16 }, (): V3 => [0, 0, 0]);
  let nL = 0, nP = 0;
  function L(a: V3, b: V3, r: number, g: number, bl: number, al: number, w = 1): void {
    if (nL >= MAX_LINES || al < 0.004) return;
    const o = nL * LSTR; lineData[o] = a[0]; lineData[o + 1] = a[1]; lineData[o + 2] = a[2]; lineData[o + 3] = b[0]; lineData[o + 4] = b[1]; lineData[o + 5] = b[2]; lineData[o + 6] = r; lineData[o + 7] = g; lineData[o + 8] = bl; lineData[o + 9] = al; lineData[o + 10] = w; nL++;
  }
  function Pt(p: V3, c: V3, sz: number, al: number): void {
    if (nP >= MAX_PTS || al < 0.004) return;
    const o = nP * PSTR; ptData[o] = p[0]; ptData[o + 1] = p[1]; ptData[o + 2] = p[2]; ptData[o + 3] = c[0]; ptData[o + 4] = c[1]; ptData[o + 5] = c[2]; ptData[o + 6] = sz; ptData[o + 7] = al; nP++;
  }
  /** The composer's opening: a drop of the horizon that opens to the live composer's own box. */
  function compGeom() {
    const c = her().composer ?? { x: W / 2, y: H - clamp(H * 0.034, 22, 34) - 43, w: Math.min(660, W * 0.86), h: 86, radius: 26 }, k = Math.min(1, S.comp * 1.6);
    return { cx: c.x, cy: c.y, hw: lerp(12, c.w / 2, S.comp), hh: lerp(12, c.h / 2, k), rad: lerp(12, Math.min(c.radius, c.h / 2), k) };
  }
  const fsPass = (target: WebGLFramebuffer|null, w: number, h: number) => { gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  function render(): void {
    if (!F) return;
    const t = S.t, beat = S.beat, st = STOPS[S.si], inHome = t >= T_IGNITE, inSilence = t >= T_SILENCE && !inHome, inCollapse = beat >= B_COLLAPSE && t < T_SILENCE, inFreeze = st.kind === 'freeze' && !inSilence && !inHome;
    const bw = canvas.width, bh = canvas.height, aspect = W / Math.max(1, H), sc = S.scale, e = S.energy, hEl = Math.max(0, t - T_IGNITE);
    const { x: hcx, y: hcY, r: rhPx } = her();

    // ── pass 1: the scene, in HDR ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene.fbo); gl.viewport(0, 0, bw, bh); gl.disable(gl.BLEND);
    gl.useProgram(P.cosmos.p); let u = P.cosmos.u;
    for (let i = 0; i < 6; i++) {
      const b = BODY[i], rs = (1 - b.k) * b.gate * (inHome ? 0 : 1), active = st.kind === 'body' && st.bodies.includes(i) && !inSilence && !inHome;
      plA.set([b.pos[0], b.pos[1], b.pos[2], b.R * rs], i * 4);
      plC.set([b.col[0], b.col[1], b.col[2], b.cry * (1 - (b.melt || 0))], i * 4);
      plM.set([rs > 0.01 ? b.gate : 0, b.seed, b.kind, active ? S.heat : (b.melt || 0)], i * 4);
    }
    const moonGate = inHome || inSilence ? 0 : inCollapse ? Math.max(0, 1 - S.p / 0.25) : smooth((beat - 8) / 3);
    for (let m = 0; m < 2; m++) moonA.set([MOON[m].P[0] * (inCollapse ? 1 - smooth(S.p / 0.3) : 1), MOON[m].P[1] * (inCollapse ? 1 - smooth(S.p / 0.3) : 1), MOON[m].P[2] * (inCollapse ? 1 - smooth(S.p / 0.3) : 1), MOON[m].R * (inCollapse ? 1 - smooth(S.p / 0.25) : 1)], m * 4);
    gl.uniform2f(u.uRes, bw, bh); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uTime, S.simT); gl.uniform1f(u.uReal, inFreeze ? beatTime(B_FREEZE) : t); gl.uniform1f(u.uStar, S.star);
    gl.uniform3fv(u.uCamPos, camPos); gl.uniform3fv(u.uCamRight, camRight); gl.uniform3fv(u.uCamUp, camUp); gl.uniform3fv(u.uCamFwd, camFwd); gl.uniform1f(u.uTanFov, tanFov); gl.uniform1f(u.uAspect, aspect);
    gl.uniform4fv(u['uPl[0]'], plA); gl.uniform4fv(u['uPlCol[0]'], plC); gl.uniform4fv(u['uPlMeta[0]'], plM); gl.uniform4fv(u['uMoon[0]'], moonA); gl.uniform1f(u.uMoonGate, moonGate);
    gl.uniform1f(u.uTick, S.tickPulse);
    { const m = vscale(vadd(BODY[3].pos, BODY[4].pos), 0.5); gl.uniform4f(u.uRip, m[0], m[1], m[2], S.twU >= 0 && st.kind === 'body' ? (S.torn ? Math.pow(1 - clamp(S.twU, 0, 1), 0.7) * 0.9 + 0.1 : 1) : 0); }
    gl.uniform1f(u.uBH, S.bh); gl.uniform1f(u.uBHrs, S.rs); gl.uniform1f(u.uDisk, S.disk); gl.uniform1f(u.uPinch, inSilence ? smooth((t - T_SILENCE) / 0.24) : 0); gl.uniform2f(u.uPC, (hcx / W * 2 - 1) * aspect, 1 - hcY / H * 2); gl.uniform3fv(u.uBHN, BHN);
    const nextStop = STOPS[Math.min(S.si + 1, STOPS.length - 1)], tunCol = nextStop.kind === 'body' ? BODY[nextStop.bodies[0]].col : [0.72, 0.8, 1];
    gl.uniform1f(u.uTun, smooth((S.pre - 0.1) / 0.7) * 0.42); gl.uniform1f(u.uTunTravel, S.tunTravel); gl.uniform1f(u.uTunTwist, 0.5 + 0.8 * S.pre); gl.uniform3fv(u.uTunCol, tunCol);
    const lensP = { rest: [1.0, 1.0, 1.12, 1.0], deliberating: [1.16, 2.3, 1.18, 1.3], speaking: [1.06, 1.0, 1.12, 1.0], processing: [1.12, 1.7, 1.10, 1.1], transcribing: [1.05, 0.7, 1.15, 0.85], listening: [1.05, 0.7, 1.15, 0.85] }[S.state] || [1, 1, 1.12, 1];
    S.lensNow = damp(S.lensNow ?? 1, lensP[0], 0.1, 1); S.dragNow = damp(S.dragNow ?? 0.45, lensP[1] * 0.45, 0.1, 1); S.ringNow = damp(S.ringNow ?? 1.12, lensP[2], 0.1, 1); S.ringWNow = damp(S.ringWNow ?? 1, lensP[3], 0.1, 1);
    gl.uniform1f(u.uHome, S.home); gl.uniform2f(u.uHC, hcx, hcY); gl.uniform1f(u.uRh, rhPx * (1 + (S.breath - 0.5) * 0.012)); gl.uniform1f(u.uLens, S.lensNow * (1 + 0.5 * Math.exp(-hEl * 2.2))); gl.uniform1f(u.uDrag, S.dragNow * (1 + 3 * Math.exp(-hEl * 1.6)));
    gl.uniform1f(u.uOsc, S.osc); gl.uniform1f(u.uBeam, S.beam); gl.uniform1f(u.uBreathV, S.breath); gl.uniform1f(u.uRing, S.ringNow); gl.uniform1f(u.uRingW, S.ringWNow); gl.uniform1f(u.uDark, 1 - S.light); gl.uniform1f(u.uEnergy, Math.min(1, e / ENERGY_MAX)); gl.uniform1f(u.uCell, 34);
    gl.uniform3fv(u.uRingTint, S.tint);
    const cg = compGeom();
    gl.uniform4f(u.uVoid, cg.cx, cg.cy, cg.hw, cg.hh); gl.uniform4f(u.uVoidShape, cg.rad, Math.min(85, 20 + 65 * S.comp), 13.6 * S.comp, S.comp > 0.001 ? 1 : 0);
    const dy0 = hcY + rhPx * 0.99, dy = lerp(dy0, cg.cy, S.calve * S.calve), dr = 7 + 5 * Math.sin(S.calve * Math.PI);
    gl.uniform4f(u.uVoid2, hcx, dy, dr, dr); gl.uniform4f(u.uVoidShape2, dr, 30, 7, S.calve > 0.001 && S.calve < 0.999 ? 1 : 0);
    shockA.fill(0);
    shocks.forEach((s, i) => { const k = s.t / s.dur, r = lerp(s.r0, s.r1, 1 - Math.pow(1 - k, 3)) / (CAM_Z * TAN0) * H * 0.5; shockA.set([r, Math.max(2, r * 0.03), (1 - k) * 0.85 * (0.5 + 2.5 * (1 - S.light)), 0], i * 4); shockC.set(s.col, i * 3); });
    gl.uniform4fv(u['uShock[0]'], shockA); gl.uniform3fv(u['uShockCol[0]'], shockC);
    gl.bindVertexArray(fsVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ── pass 2: her network, additive ──
    nL = 0; nP = 0;
    const heat = inCollapse ? smooth(S.p / 0.5) * (1 - smooth((S.p - 0.7) / 0.3)) : 0, hot = blackbodyRgb(clamp(0.25 + S.p * 0.9, 0.1, 0.98));
    const dim = 1 - S.pinch * 0.9;

    // The constellation: sixteen stars, lit one to a tick, inked into a tesseract that turns in four dimensions.
    const tessA = inHome || inSilence ? 0 : inCollapse ? 0.22 * (1 - smooth(S.p / 0.3)) : beat < B_GEN ? 1 : 0;
    if (tessA > 0.004) {
      const tt = inFreeze ? T_FREEZE : t, r = 0.55 + tt * 0.085, ca = Math.cos(r * 0.74), sa = Math.sin(r * 0.74), c2 = Math.cos(r * 0.61), s2 = Math.sin(r * 0.61), cu = Math.cos(r * 0.5), su = Math.sin(r * 0.5);
      const hs = 1220 * (inCollapse ? 1 - 0.95 * smooth(S.p / 0.3) : 1), ice: V3 = [0.78, 0.88, 1], gold: V3 = [1, 0.84, 0.58];
      for (let f = 0; f < 16; f++) {
        const d = f & 1 ? 1 : -1, b = f & 2 ? 1 : -1, C = f & 4 ? 1 : -1, M = f & 8 ? 1 : -1, T = d * ca - M * sa, w = d * sa + M * ca, Lx = b * c2 - C * s2, x = b * s2 + C * c2, A = 1.85 / (3.4 - w) * hs;
        TV[f][0] = (T * cu + x * su) * A; TV[f][1] = Lx * A; TV[f][2] = (-T * su + x * cu) * A;
        const on = beat - ((f * 7) % 16), lit = smooth(on / 0.35), pop = 1 + 2.2 * Math.exp(-Math.max(0, on) * 3.5) * (on > 0 ? 1 : 0);
        Pt(TV[f], f & 8 ? gold : ice, 4.2 * pop, lit * tessA * 1.6 * (0.8 + 0.2 * Math.sin(t * 3.1 + f * 1.78)));
      }
      for (let f = 0; f < 16; f++) for (let d = 0; d < 4; d++) {
        const b = f ^ (1 << d); if (b <= f) continue;
        const at = Math.max((f * 7) % 16, (b * 7) % 16) + 0.5 + ((f * 3 + d * 2) % 5) * 0.25, m = smooth((beat - at) / 1.6);
        if (m <= 0.004) continue;
        const pB = vlerp(TV[f], TV[b], m), col = d === 3 ? gold : ice;
        L(TV[f], pB, col[0], col[1], col[2], 0.34 * tessA, 0.9);
        if (m < 1) Pt(pB, [1, 0.96, 0.88], 5, tessA * 1.4);
      }
    }

    // A world hides what is behind it.
    const spheres: Array<[V3, number, number]> = [];
    if (!inHome && !inSilence && beat < B_COLLAPSE) { BODY.forEach((b, i) => { if (b.gate > 0.5) spheres.push([b.pos, b.R, i]); }); if (moonGate > 0.5) MOON.forEach(m => spheres.push([m.P, m.R, -1])); }
    const hidden = (p: V3, own: number) => {
      const d = vsub(p, camPos), Ld = vlen(d) || 1, dir = vscale(d, 1 / Ld);
      for (const [c, r, id] of spheres) { if (id === own) continue; const oc = vsub(camPos, c), b = vdot(oc, dir), h = b * b - (vdot(oc, oc) - r * r); if (h > 0) { const th = -b - Math.sqrt(h); if (th > 0 && th < Ld - r * 0.3) return true; } }
      return false;
    };
    if (spheres.length) for (let i = 0; i < N_NODES; i++) if (nodeVis[i] > 0.01 && hidden([nodeW[i * 3], nodeW[i * 3 + 1], nodeW[i * 3 + 2]], nodeBody[i])) nodeVis[i] = 0;
    // Node colours first (the edges take theirs from the nodes, as hers do).
    for (let i = 0; i < N_NODES; i++) {
      const c3 = G.cluster[i], cc = CL[c3].color, h = nodeHl[i], f2 = nodeFl[i];
      let rr = BASE[0] * (1 - h) + cc[0] * h, gg = BASE[1] * (1 - h) + cc[1] * h, bb = BASE[2] * (1 - h) + cc[2] * h;
      if (heat > 0) { const hq = heat * (0.35 + 0.65 * nodeQk[i]) * 0.45; rr = lerp(rr, hot[0], hq); gg = lerp(gg, hot[1], hq); bb = lerp(bb, hot[2], hq); }
      if (inCollapse && nodeQk[i] > 0.9) { const sw = 0.5 * S.p; rr = lerp(rr, S.rc[0], sw); gg = lerp(gg, S.rc[1], sw); bb = lerp(bb, S.rc[2], sw); }
      const tw = Math.min(0.95, nodeTint[i * 4 + 3] * Math.min(1, f2 * 1.6));
      if (tw > 0.01) { rr = lerp(rr, nodeTint[i * 4], tw); gg = lerp(gg, nodeTint[i * 4 + 1], tw); bb = lerp(bb, nodeTint[i * 4 + 2], tw); }
      const wh = Math.min(0.75, f2 * (0.6 - 0.5 * tw));
      nodeCol[i * 3] = rr + (1 - rr) * wh; nodeCol[i * 3 + 1] = gg + (1 - gg) * wh; nodeCol[i * 3 + 2] = bb + (1 - bb) * wh;
    }
    // Edges.
    for (let k = 0; k < N_EDGES; k++) {
      const i = G.edges[k * 2], j = G.edges[k * 2 + 1], vis = Math.min(nodeVis[i], nodeVis[j]);
      if (vis < 0.01) continue;
      const unified = edgeBorn[k] >= 0;
      if (!edgeSame[k] && !unified) continue;
      let fadeQ = 1;
      if (!unified && (inCollapse || inSilence)) fadeQ = 1 - smooth(Math.max(nodeQk[i], nodeQk[j]) / 0.03);
      if (fadeQ <= 0.01) continue;
      const de = (nodeDepth[i] + nodeDepth[j]) / 2, he = (nodeHl[i] + nodeHl[j]) / 2, fe = nodeFl[i] + nodeFl[j], born = unified ? Math.exp(-(t - edgeBorn[k]) * 4.5) : 0;
      const near = unified ? 1 : smooth((de - 0.40) / 0.2);
      const inten = (Math.min(1.2, (0.05 + 0.15 * de) * (1 + he * 2.6 + fe * 2)) * (inHome ? 1.15 : unified ? 0.6 : 0.85) + born * 0.4 + Math.min(1.3, fe * 0.36)) * near;
      const o = i * 3, q = j * 3;
      lineColPair(o, q, born);
      L([nodeW[o], nodeW[o + 1], nodeW[o + 2]], [nodeW[q], nodeW[q + 1], nodeW[q + 2]], LC[0], LC[1], LC[2], inten * vis * fadeQ * dim, 0.9 + born * 0.6);
    }
    // Nodes (her sizes and alphas).
    for (let i = 0; i < N_NODES; i++) {
      const vis = nodeVis[i]; if (vis < 0.01) continue;
      const h = nodeHl[i], f2 = nodeFl[i], dp = nodeDepth[i];
      const nearN = nodeQk[i] > 0.5 || inHome ? 1 : smooth((dp - 0.40) / 0.2);
      const size = 2 + 2.6 * dp + h * 2.4 + Math.min(f2, 2) * 6.5, al = Math.min(1, 0.3 + 0.45 * dp + h * 0.4 + f2) * nearN, br = 1.8 * (1 + 0.9 * Math.min(f2, 2));
      Pt([nodeW[i * 3], nodeW[i * 3 + 1], nodeW[i * 3 + 2]], [nodeCol[i * 3] * br, nodeCol[i * 3 + 1] * br, nodeCol[i * 3 + 2] * br], size * 1.15, al * vis * dim);
    }
    // Colour let go where a note lands: a bloom that opens and is gone.
    for (const sp of splashes) {
      const vis = nodeVis[sp.i]; if (vis < 0.05) continue;
      const u = sp.t / sp.life, k = (1 - u) * (1 - u), o = sp.i * 3, w: V3 = [nodeW[o], nodeW[o + 1], nodeW[o + 2]], g = (inHome ? 0.55 : 1) * (1 - 0.6 * S.light);
      const sat = [sp.c[0] * sp.c[0], sp.c[1] * sp.c[1], sp.c[2] * sp.c[2]];      // deeper than the node's own colour, so it reads as colour and not as glare
      Pt(w, [sat[0] * 3.4, sat[1] * 3.4, sat[2] * 3.4], sp.sz * (0.9 + 3.2 * Math.sqrt(u)), 0.62 * k * vis * dim * g);
      Pt(w, [sp.c[0] * 2.2 + 0.4, sp.c[1] * 2.2 + 0.4, sp.c[2] * 2.2 + 0.4], sp.sz * 0.34 * (1 - u * 0.6), 0.8 * k * vis * dim * g);
    }
    // Pulses.
    const hc = inHome ? BASE : null;
    for (const pu of pulses) {
      const a = pu.a * 3, b = pu.b * 3, vis = Math.min(nodeVis[pu.a], nodeVis[pu.b]); if (vis < 0.05) continue;
      const c = pu.c || hc || CL[G.cluster[pu.a]].color;
      Pt([lerp(nodeW[a], nodeW[b], pu.t), lerp(nodeW[a + 1], nodeW[b + 1], pu.t), lerp(nodeW[a + 2], nodeW[b + 2], pu.t)], [c[0] * 0.55 + 0.45, c[1] * 0.55 + 0.45, c[2] * 0.55 + 0.45], 5.5, vis * dim * 1.3);
    }
    // Arcs: jagged, re-rolled every frame so they crackle.
    const jam = (5 + 20 * VOL) * (1 + Math.min(1, e) * 0.6) * (inHome || inCollapse || inSilence ? sc : 0.35);
    for (const ar of arcs) {
      const A: V3 = ar.a < 0 ? [0, 0, 0] : [nodeW[ar.a * 3], nodeW[ar.a * 3 + 1], nodeW[ar.a * 3 + 2]], B: V3 = [nodeW[ar.b * 3], nodeW[ar.b * 3 + 1], nodeW[ar.b * 3 + 2]];
      const c = hc || CL[G.cluster[ar.b]].color, inten = (1 - ar.t / ar.life) * (0.6 + 0.6 * Math.random()) * 1.4 * dim, len = vlen(vsub(B, A)), jj = Math.min(jam, len * 0.18);
      let p = A;
      for (let s = 1; s <= ARC_SEG; s++) {
        const ft = s / ARC_SEG, env = Math.sin(Math.PI * ft), q: V3 = [lerp(A[0], B[0], ft) + (Math.random() - 0.5) * jj * env, lerp(A[1], B[1], ft) + (Math.random() - 0.5) * jj * env, lerp(A[2], B[2], ft) + (Math.random() - 0.5) * jj * env];
        L(p, q, c[0] * 0.5 + 0.5, c[1] * 0.5 + 0.5, c[2] * 0.5 + 0.5, inten, 1.2); p = q;
      }
    }
    // Core: two counter-rotating icosahedra and a glow. Rings. Dust.
    if (S.core > 0.004) {
      const st2 = S.state, speech = st2 === 'deliberating' ? 0.07 * Math.sin(t * 1.3) : st2 === 'speaking' ? 0.12 * Math.sin(t * 8) : 0;
      const cs = (1 + speech + 0.06 * Math.sin(t * 4) + Math.min(1.6, e) * 0.22) * sc * S.core * dim, rc = S.coreFlash > 0.01 ? vlerp(S.rc, S.coreFlashCol, S.coreFlash) : S.rc;
      const qa = qMul(S.rotQ, qEuler(S.icoA[0], S.icoA[1], 0)), qb = qMul(S.rotQ, qEuler(S.icoB[0], 0, S.icoB[2])), oa = (0.35 + Math.min(0.5, e * 0.3)) * 1.3;
      for (const [a, b] of ICO1) L(vscale(vrot(a, qa), 40 * cs), vscale(vrot(b, qa), 40 * cs), rc[0] * 0.7, rc[1] * 0.7, rc[2] * 0.7, oa * S.core * (inHome ? 1 : 0.6), 0.9);
      for (const [a, b] of ICO0) L(vscale(vrot(a, qb), 22 * cs), vscale(vrot(b, qb), 22 * cs), rc[0], rc[1], rc[2], 0.75 * S.core * (inHome ? 1 : 0.7), 1.0);
      Pt([0, 0, 0], [rc[0] * 0.7 + 0.3, rc[1] * 0.7 + 0.3, rc[2] * 0.7 + 0.3], (40 + Math.min(1.6, e) * 45 + Math.sin(t * 6) * 4) * sc, (0.55 + Math.min(0.45, e * 0.3)) * S.core * dim * 1.2);
    }
    if (S.ringsOn > 0.004) {
      const br = 0.35 + Math.min(0.6, e * 0.35);
      for (const rg of RINGS) { const q = qMul(S.rotQ, qMul(rg.q, qAxis([0, 0, 1], rg.rot))); for (const s of rg.segs) L(vscale(vrot([s[0], s[1], 0], q), sc), vscale(vrot([s[2], s[3], 0], q), sc), BASE[0] * br, BASE[1] * br, BASE[2] * br, 0.5 * S.ringsOn, 1); }
      const qd = qMul(S.rotQ, qEuler(S.dustRot[1], S.dustRot[0], 0));
      for (const d of DUST) Pt(vscale(vrot(d.p, qd), sc), [BASE[0] * 0.7, BASE[1] * 0.7, BASE[2] * 0.8], d.s, d.a * S.ringsOn);
    }
    // Close to a world: embers between the lens and the surface, nearly hanging while time is held.
    if (st.kind === 'body' && !inSilence && !inHome && !inCollapse && S.heat > 0.02) {
      const b0 = BODY[st.bodies[0]], warm: V3 = [1, 0.86, 0.72];
      for (const em of EMBERS) {
        const tt = S.simT * em.sp + em.ph, sx = ((em.x + tt * em.vx) % 2.8 + 2.8) % 2.8 - 1.4, sy = ((em.y + tt * em.vy) % 2.4 + 2.4) % 2.4 - 1.2, d = em.d;
        const p = vadd(vadd(vadd(camPos, vscale(camFwd, d)), vscale(camRight, sx * d * tanFov * aspect)), vscale(camUp, sy * d * tanFov));
        const c = S.twU >= 0 ? vlerp([1, 0.42, 0.10], [1, 0.85, 0.55], em.w) : vlerp(b0.col, warm, em.w);
        Pt(p, [c[0] * 1.9, c[1] * 1.9, c[2] * 1.9], em.s, Math.min(1, S.heat * 1.6) * em.a * (0.6 + 0.4 * Math.sin(tt * 2.3 + em.ph * 5)));
      }
    }
    // The twins: a wound of molten rock where they met, strands of it drawn out between them as they part, and the
    // spray thrown off sideways.
    if (S.twU >= 0 && st.kind === 'body') {
      const u = S.twU, pa = BODY[3].pos, pb = BODY[4].pos, ax = vnorm(vsub(pa, pb)), mid = vscale(vadd(pa, pb), 0.5), R = BODY[3].R, gap = vlen(vsub(pa, pb));
      const p1 = vnorm(vcross(ax, [0.3, 1, 0.2])), p2 = vcross(ax, p1), fl = 0.8 + 0.2 * Math.sin(t * 47) * Math.sin(t * 31), hold = S.torn ? 0 : 1;
      const core = hold ? 1 : Math.pow(1 - clamp(u, 0, 1), 1.6);
      // nothing here shows through rock: whatever lies behind either world is not drawn
      const behind = (q: V3) => { const d = vsub(q, camPos), Ld = vlen(d) || 1, dir = vscale(d, 1 / Ld); for (const c of [pa, pb]) { const oc = vsub(camPos, c), b = vdot(oc, dir), h = b * b - (vdot(oc, oc) - R * R); if (h > 0) { const th = -b - Math.sqrt(h); if (th > 0 && th < Ld - 0.5) return true; } } return false; };
      if (!behind(mid)) { Pt(mid, [3.2, 2.5, 1.7], 34 * (0.55 + 0.45 * core) * fl, 0.95 * core); Pt(mid, [2.4, 0.9, 0.25], 70 * (0.5 + 0.5 * core), 0.5 * core * fl); }
      for (let k = 0; k < 9; k++) {
        const a = k * 2.399, rr0 = R * (0.12 + 0.34 * ((k * 0.618) % 1)), off = vadd(vscale(p1, Math.cos(a) * rr0), vscale(p2, Math.sin(a) * rr0)), brk = 0.30 + 0.6 * ((k * 0.381) % 1);
        const al = (hold ? 0.9 : 1 - smooth((u - brk) / 0.12)) * (0.6 + 0.4 * fl); if (al < 0.01) continue;
        const reach = Math.max(0, gap * 0.5 - R * 0.82), hb = blackbodyRgb(clamp(0.9 - u * 0.7 - k * 0.03, 0.12, 0.95)); let prev: V3 | null = null;
        for (let q = 0; q <= 10; q++) {
          const x = q / 10 * 2 - 1, sag = (1 - x * x) * (4 + 10 * u) * Math.sin(a * 3 + t * 2.1), thin = 1 - 0.75 * (1 - x * x) * clamp(u * 1.6, 0, 1);
          const pt = vadd(vadd(mid, vscale(ax, x * (reach + R * 0.2))), vadd(vscale(off, thin), vscale(p2, sag)));
          if (prev && !behind(pt) && !behind(prev)) L(prev, pt, hb[0] * 2.6, hb[1] * 2.6, hb[2] * 2.6, al * (0.5 + 0.5 * Math.abs(x)), 2.4 - 1.4 * clamp(u, 0, 1));
          prev = pt;
        }
      }
      if (S.torn) {
        const e = 1 - Math.pow(1 - clamp(u * 1.6, 0, 1), 3), rr1 = R * (0.5 + 3.0 * e), al = Math.pow(1 - clamp(u * 1.6, 0, 1), 3) * 0.5;
        if (al > 0.01) for (let q = 0; q < 72; q++) {
          if ((q * 7) % 5 > 1) continue;
          const a0 = q / 72 * 6.283, a1 = (q + 1) / 72 * 6.283, w0 = 1 + 0.07 * Math.sin(a0 * 7 + 1.3) + 0.05 * Math.sin(a0 * 13), w1 = 1 + 0.07 * Math.sin(a1 * 7 + 1.3) + 0.05 * Math.sin(a1 * 13);
          L(vadd(mid, vadd(vscale(p1, Math.cos(a0) * rr1 * w0), vscale(p2, Math.sin(a0) * rr1 * w0))), vadd(mid, vadd(vscale(p1, Math.cos(a1) * rr1 * w1), vscale(p2, Math.sin(a1) * rr1 * w1))), 2.6, 1.5, 0.7, al * (0.6 + 0.4 * Math.sin(a0 * 5 + t * 9)), 1.8);
        }
      }
      for (const d of debris) {
        if (behind(d.p)) continue;
        const k = 1 - d.t / d.life, hb = blackbodyRgb(clamp(d.h * (0.25 + 0.75 * k), 0.08, 0.95));
        L(d.p, vsub(d.p, vscale(d.v, 0.035 + 0.02 * d.s)), hb[0] * 2.4, hb[1] * 2.4, hb[2] * 2.4, Math.min(1, k * 1.6) * 0.9, 0.8 + d.s * 0.5);
        if (d.s > 1.6) Pt(d.p, [hb[0] * 2.6, hb[1] * 2.6, hb[2] * 2.6], d.s * 1.4, k * 0.8);
      }
    }
    // The engines.
    for (const pr of providers) { if (pr.a < 0.01 || (spheres.length && hidden(pr.pos, -2))) continue; const on = beat - pr.onBeat, pop = 1 + 2.5 * Math.exp(-Math.max(0, on) * 3) * (on > 0 ? 1 : 0); Pt(pr.pos, [lerp(pr.col[0], 1, 0.35) * 1.5, lerp(pr.col[1], 1, 0.35) * 1.5, lerp(pr.col[2], 1, 0.35) * 1.5], 11 * pop, pr.a * dim); }
    // At the freeze, the worlds are six lights in one figure, joined.
    if (inFreeze || (inCollapse && S.p < 0.25)) {
      const a = inFreeze ? smooth((beat - B_FREEZE) / 0.6) : 1 - smooth(S.p / 0.25);
      const pts = BODY.map(b => b.pos).concat(MOON.map(m => m.P));
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = vlen(vsub(pts[i], pts[j])); if (d < 2900) L(pts[i], pts[j], 0.6, 0.72, 1.0, 0.11 * a * (inCollapse ? 1 : 0.6 + 0.4 * smooth((beat - B_FREEZE - 0.3 - (i + j) * 0.12) / 0.5)), 1); }
      BODY.forEach(b => Pt(b.pos, [b.col[0] * 1.6, b.col[1] * 1.6, b.col[2] * 1.6], 34, 0.6 * a));
      MOON.forEach(m => Pt(m.P, [0.8, 0.84, 0.95], 16, 0.4 * a));
    }
    // Collapse: matter on the disc, streaming past and in.
    if (inCollapse || (inFreeze && beat >= B_HORIZON)) {
      const a = inFreeze ? smooth((beat - B_HORIZON) / 3) * 0.5 : 1, e1 = vnorm(vcross(BHN, [0, 0, 1])), e2 = vcross(BHN, e1), rin = Math.max(S.rs * 2.7, 6);
      for (const sp of SPARKS) {
        const ek = Math.pow(clamp((S.p * 1.15 - sp.d) / 0.6, 0, 1), 1.5), r = Math.max(rin, sp.r0 * (1 - ek)), ang = sp.a0 + (0.25 + 5.5 * ek) * sp.sp + S.simT * 0.2 * Math.sqrt(900 / Math.max(r, 60)) * 0.4;
        if (r <= rin * 1.02) continue;
        const pos = (an: number, rr: number) => vadd(vadd(vscale(e1, Math.cos(an) * rr), vscale(e2, Math.sin(an) * rr)), vscale(BHN, sp.h * rr * 0.5));
        const p0 = pos(ang, r), col = blackbodyRgb(clamp(0.25 + 0.75 * (1 - r / 2400), 0.05, 0.98)), al = a * smooth((r - rin) / (rin * 0.6)) * (0.3 + 0.7 * ek);
        Pt(p0, col, sp.s * 0.7, al * 0.7);
      }
    }
    // The last tick: one point in the dark, as it began.
    if (inSilence && t >= T_LASTTICK) Pt([0, 0, 0], [1, 0.97, 0.92], 12, Math.exp(-(t - T_LASTTICK) * 9) * 1.4);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const clipOn = S.light * S.home;
    if (nL) {
      gl.useProgram(P.line.p); u = P.line.u; gl.uniformMatrix4fv(u.uVP, false, vpM); gl.uniform2f(u.uRes, bw, bh); gl.uniform1f(u.uDpr, dpr); gl.uniform3f(u.uClip, hcx * dpr, (H - hcY) * dpr, rhPx * dpr); gl.uniform1f(u.uClipOn, clipOn);
      gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData.subarray(0, nL * LSTR)); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nL);
    }
    if (nP) {
      gl.useProgram(P.pt.p); u = P.pt.u; gl.uniformMatrix4fv(u.uVP, false, vpM); gl.uniformMatrix4fv(u.uView, false, viewM); gl.uniform1f(u.uPx, dpr); gl.uniform1f(u.uMin, inHome ? 0.2 : 0.34); gl.uniform3f(u.uClip, hcx * dpr, (H - hcY) * dpr, rhPx * dpr); gl.uniform1f(u.uClipOn, clipOn);
      gl.bindVertexArray(ptVao); gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ptData.subarray(0, nP * PSTR)); gl.drawArrays(gl.POINTS, 0, nP);
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(fsVao);

    // ── pass 3: time-smear (the wind-up into a cut leaves trails; the hit is clean) ──
    const acc = F.flip ? F.accA : F.accB, hist = F.flip ? F.accB : F.accA; F.flip = !F.flip;
    gl.useProgram(P.smear.p); u = P.smear.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.scene.tex); gl.uniform1i(u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hist.tex); gl.uniform1i(u.uHist, 1);
    const kS = inCollapse ? 0.5 + 0.3 * S.p : inSilence ? 0.6 : 0.42 * S.pre;
    gl.uniform2f(u.uCenter, inCollapse || inSilence ? lerp(0.5, hcx / W, S.p) : 0.5, inCollapse || inSilence ? 1 - hcY / H : 0.5); gl.uniform2f(u.uDir, 0, 0);
    gl.uniform1f(u.uK, S.cleanHist ? 0 : clamp(kS, 0, 0.92)); S.cleanHist = false; gl.uniform1f(u.uZoom, inCollapse ? -0.006 - 0.012 * S.p : 0.008 + 0.022 * S.pre); gl.uniform1f(u.uBlur, 0.07 * S.pre + 0.04 * S.impact); gl.uniform1f(u.uDecay, inCollapse ? 0.90 : 0.965);
    fsPass(acc.fbo, bw, bh);

    // ── pass 4: bloom, streak ──
    gl.useProgram(P.down.p); u = P.down.u; gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uTex, 0);
    let src = acc;
    for (let i = 0; i < N_BLOOM; i++) { const d = F.bloom[i]; gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform2f(u.uTexel, 1 / src.w, 1 / src.h); gl.uniform1f(u.uFirst, i === 0 ? 1 : 0); gl.uniform1f(u.uThresh, lerp(0.78, 1.02, S.light * S.home)); fsPass(d.fbo, d.w, d.h); src = d; }
    gl.useProgram(P.streak.p); u = P.streak.u; gl.uniform1i(u.uTex, 0);
    gl.bindTexture(gl.TEXTURE_2D, F.bloom[2].tex); gl.uniform1f(u.uStep, 1.5 / F.sA.w); fsPass(F.sA.fbo, F.sA.w, F.sA.h);
    gl.bindTexture(gl.TEXTURE_2D, F.sA.tex); gl.uniform1f(u.uStep, 4.5 / F.sA.w); fsPass(F.sB.fbo, F.sB.w, F.sB.h);
    gl.bindTexture(gl.TEXTURE_2D, F.sB.tex); gl.uniform1f(u.uStep, 12 / F.sA.w); fsPass(F.sA.fbo, F.sA.w, F.sA.h);
    gl.useProgram(P.up.p); u = P.up.u; gl.uniform1i(u.uTex, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = N_BLOOM - 1; i > 0; i--) { const s = F.bloom[i], d = F.bloom[i - 1]; gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.uniform2f(u.uTexel, 1 / s.w, 1 / s.h); fsPass(d.fbo, d.w, d.h); }
    gl.disable(gl.BLEND);

    // ── pass 5: lens, grade, grain ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, bw, bh);
    gl.useProgram(P.comp.p); u = P.comp.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, acc.tex); gl.uniform1i(u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.bloom[0].tex); gl.uniform1i(u.uBloom, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, F.sA.tex); gl.uniform1i(u.uStreak, 2);
    const L8 = S.light * S.home;
    gl.uniform1f(u.uTime, t); gl.uniform1f(u.uFlash, S.flash * S.flash); gl.uniform1f(u.uLight, L8); gl.uniform1f(u.uAspect, aspect);
    gl.uniform1f(u.uBloomGain, lerp(0.13, 0.08, L8) * (1 - 0.4 * S.home) * (1 + 0.6 * S.impact)); gl.uniform1f(u.uStreakGain, lerp(0.20, 0.0, L8) * (1 + 1.2 * S.impact + 0.8 * S.pre));
    gl.uniform1f(u.uExposure, (1 + 1.1 * S.impact * S.impact) * (1 + 0.45 * S.shud * S.shud * Math.sin(t * 61) * Math.sin(t * 37)) * (inSilence ? 1 - 0.6 * smooth((t - T_SILENCE) / 0.25) : 1));
    gl.uniform1f(u.uChroma, clamp(0.8 * S.pre + 0.7 * S.impact + 0.5 * S.heat + 1.1 * S.shud * S.shud + (inCollapse ? 0.2 + 0.3 * S.p : 0), 0, 1.8));
    gl.uniform1f(u.uHeat, S.heat * 0.9 + 0.7 * S.shud * S.shud + (S.twU >= 0 ? 0.35 : 0) + (inCollapse ? 0.25 * S.p : 0)); gl.uniform2f(u.uHeatC, 0.5, 0.5);
    gl.uniform1f(u.uFade, smooth(t / 0.5)); gl.uniform1f(u.uGrain, 0.05 + 0.10 * S.shud);
    { const lb = st.kind === 'body' ? BODY[st.bodies[0]].col : [1, 1, 1]; const hotL = S.twU >= 0 ? 1 : 0; gl.uniform1f(u.uLeak, inHome || inSilence ? 0 : Math.max(S.leak * S.leak * 0.55, hotL * S.shud * S.shud * 0.5)); gl.uniform3f(u.uLeakCol, lerp(lerp(lb[0], 1, 0.35), 1.0, hotL), lerp(lerp(lb[1], 0.8, 0.35), 0.48, hotL), lerp(lerp(lb[2], 0.7, 0.35), 0.16, hotL)); gl.uniform1f(u.uLeakSide, st.side > 0 ? 0 : 1); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const LC: V3 = [0, 0, 0];
  function lineColPair(o: number, q: number, born: number): void { LC[0] = (nodeCol[o] + nodeCol[q]) * 0.5; LC[1] = (nodeCol[o + 1] + nodeCol[q + 1]) * 0.5; LC[2] = (nodeCol[o + 2] + nodeCol[q + 2]) * 0.5; if (born > 0) { LC[0] += (1 - LC[0]) * born; LC[1] += (1 - LC[1]) * born; LC[2] += (1 - LC[2]) * born; } }

  // ── the words over the picture: they cut in and out on the beat ──
  const css = (c: readonly number[]) => `rgb(${c.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`;
  const put = (cls: string, parent: HTMLElement = hudRoot, tag = 'div') => { const el = document.createElement(tag); el.className = cls; parent.append(el); return el; };
  interface Label { el: HTMLElement; on: boolean }
  const labelsEl = put('fl-labels');
  const mkLab = (cls: string, name: string, sub: string | null, color: string): Label => { const el = put(`fl-lab ${cls}`, labelsEl); el.style.setProperty('--c', color); if (sub == null) put('', el, 'i'); put('', el, 'b').textContent = name; if (sub != null) put('', el, 'span').textContent = sub; return { el, on: false }; };
  const bodyLabs = BODY.map(u => mkLab('is-space', u.name, CL[u.cl].roles.join(' · '), css(u.col))), moonLabs = MOON.map(m => mkLab('is-space is-mini is-mid', m.name, m.sub, '#c9cedb')), provLabs = providers.map(p => mkLab('is-star', p.name, null, p.hex));
  const place = (l: Label, x: number, y: number, on: boolean, tx = '0') => { if (l.on !== on) { l.on = on; l.el.style.opacity = on ? '1' : '0'; } if (on) l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${tx}, 0)`; };
  const titleEl = put('fl-title'), tIdx = put('', titleEl, 'small'), tName = put('', titleEl, 'b'), tRoles = put('', titleEl, 'span');
  const brandEl = put('fl-brand'); brandEl.textContent = 'LocAI'; put('', brandEl, 'small').textContent = `v${APP_VERSION}`;
  const slateEl = put('fl-slate'), slateRow = put('fl-slate-row', slateEl), sBar = put('', slateRow, 'span'), sNodes = put('', slateRow, 'span'), sClock = put('', slateRow, 'span'), sFill = put('', put('fl-slate-meter', slateEl), 'i');
  const eyebrowEl = put('fl-eyebrow'); let lastTitle = '', eyebrow = -1;
  function words(): void {
    const t = S.t, beat = S.beat, st = STOPS[S.si], inHome = t >= T_IGNITE, inSilence = t >= T_SILENCE && !inHome, inFreeze = st.kind === 'freeze' && !inSilence && !inHome, film = !inHome;
    // The big title: cut in on the downbeat, held while time is held, cut out.
    const title = film && !inSilence && (st.kind === 'moon' || (st.kind === 'body' && beat < st.b0 + st.hold)) ? st.title : '';
    if (title !== lastTitle) {
      lastTitle = title;
      if (title) { tName.textContent = st.title; tRoles.textContent = st.roles; tIdx.textContent = `${String(S.si).padStart(2, '0')} / 07`; titleEl.dataset.side = st.side > 0 ? 'r' : 'l'; titleEl.dataset.size = st.title.length > 12 ? 's' : st.kind === 'moon' ? 'm' : 'l'; titleEl.style.setProperty('--c', st.kind === 'body' ? css(BODY[st.bodies[0]].col) : '#c9cedb'); titleEl.classList.remove('is-hit'); void titleEl.offsetWidth; titleEl.classList.add('is-hit'); }
      titleEl.style.opacity = title ? '1' : '0';
    }
    // World labels after the pull-back; all of them at the freeze.
    BODY.forEach((u, i) => {
      let on = false, x = 0, y = 0, tx = '0';
      if (film && !inSilence && u.bin !== 1) {   // one name for the pair, over the middle of it
        if (st.kind === 'body' && st.bodies.includes(i) && beat >= st.b0 + st.hold + 0.75 && beat < st.b1 - 0.9) {
          if (u.bin) { const sc = project(vadd(RC, vscale(camUp, -u.R * 1.5))); if (sc) { on = true; x = sc[0]; y = sc[1]; tx = '-50%'; } }
          else { const sc = project(vadd(u.pos, vscale(camRight, st.side * u.R * 1.42))); if (sc) { on = true; x = sc[0]; y = sc[1] - 22; tx = st.side > 0 ? '0' : '-100%'; } }
        } else if (inFreeze && beat >= B_FREEZE + 0.4 + i * 0.3) { const sc = project(u.bin ? RC : u.pos); if (sc) { on = true; x = sc[0]; y = sc[1] + 16; tx = '-50%'; } }
      }
      const c = bodyLabs[i].el.classList; c.toggle('is-mini', inFreeze); c.toggle('is-flip', tx === '-100%'); c.toggle('is-mid', tx === '-50%');
      place(bodyLabs[i], x, y, on, tx);
    });
    MOON.forEach((m, i) => { const sc = film && inFreeze && beat >= B_FREEZE + 2.2 + i * 0.3 ? project(m.P) : null; place(moonLabs[i], sc?.[0] ?? 0, (sc?.[1] ?? 0) + 12 + i * 22, !!sc, '-50%'); });
    providers.forEach((p, i) => {
      let on = false, x = 0, y = 0, tx = '0'; const l = provLabs[i], sc = film ? project(p.pos) : null;
      if (sc && beat < 16.6) { on = beat >= p.onBeat; const left = sc[0] > W * 0.66; x = sc[0] + (left ? -16 : 16); y = sc[1] - 6; tx = left ? '-100%' : '0'; l.el.classList.add('is-credit'); }
      else if (sc && beat >= B_GEN && beat < B_FREEZE && S.pre < 0.05 && S.heat < 0.2) { l.el.classList.remove('is-credit'); if (sc[0] > 24 && sc[0] < W - 110 && sc[1] > 16 && sc[1] < H - 20 && vlen(vsub(p.pos, camPos)) < 900) { on = true; x = sc[0] + 13; y = sc[1] - 6; } }
      place(l, x, y, on, tx);
    });
    // Slate: bar and beat, her node count, her clock.
    const slOn = film && t > 0.4 && !inSilence; slateEl.style.opacity = slOn ? '1' : '0';
    if (slOn) {
      const n = beat >= B_COLLAPSE ? nodeQk.reduce((a, q) => a + (q > 0.98 ? 1 : 0), 0) : S.nodesLive;
      sBar.textContent = `BAR ${String(Math.floor(beat / 3) + 1).padStart(2, '0')}.${Math.floor(beat % 3) + 1}`; sNodes.textContent = `${beat >= B_COLLAPSE ? 'LINKED' : 'NODES'} ${String(n).padStart(3, '0')} / 240`;
      sClock.textContent = S.clock ? `CLOCK ×${S.clock}` : 'CLOCK HELD'; sFill.style.width = `${(n / 240 * 100).toFixed(1)}%`;
    }
    brandEl.style.opacity = t > 0.5 && film ? '0.9' : '0';
    const ei = beat < 9 ? 0 : 1; if (eyebrow !== ei) { eyebrow = ei; eyebrowEl.textContent = EYEBROW_LINES[ei]; }
    eyebrowEl.style.opacity = film && ((beat > 2.6 && beat < 8.4) || (beat > 9.4 && beat < 16.5)) ? '1' : '0';
  }

  function resize(maxDpr = dprCap): void {
    dprCap = maxDpr; W = Math.max(1, canvas.clientWidth || innerWidth); H = Math.max(1, canvas.clientHeight || innerHeight); dpr = Math.min(devicePixelRatio || 1, dprCap);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); rebuildFbos(canvas.width, canvas.height);
  }
  function seek(sec: number): void { resetSim(); const h = 1 / 30; while (S.t + h <= sec) step(h); if (sec > S.t) step(sec - S.t); if (sec <= 0) step(1e-4); S.cleanHist = true; }
  resize(); resetSim(); step(1e-4);
  return {
    time: () => S.t, step, seek, draw() { render(); words(); }, resize,
    setMusic(events) { MUSIC = [...events]; let i = 0; while (i < MUSIC.length && MUSIC[i].t <= S.t) i++; S.evIdx = i; },
    setLanding(l) { landing = l; }, setDark(d) { dark = d; },
    destroy() { hudRoot.replaceChildren(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },   // the graphics memory goes back with the context
  };
}
