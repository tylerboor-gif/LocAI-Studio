// ── scripts/tai-native/desk-fixtures.mjs (v6.8.7.3 Desk Lab rework) — generated desk scenes for desk memory ──
//
// No camera and no owner content: a dark mat with sensor noise, a "keyboard" (a block of keys), objects (bright blocks
// with a stripe), a hand (a textured blob with joints, on a forearm that reaches in from the near edge), lamps that dim
// or change colour, and a bumped camera. Each scene is a clip (desk-memory.mjs encodeClip): brightness grids and joints.
// The tests run desk memory on them in JavaScript and in Swift (tests/live-session/v6873-desk-memory.ts); the fixture
// twin of LocAI Senses plays them as a Desk Lab run (fixture-senses.mjs).
import { DESK_W } from './desk-memory.mjs';

export const FIX_W = DESK_W, FIX_H = 216;
/** The work area of every fixture scene: near-left, near-right, far-right, far-left (the near edge is at the bottom). */
export const FIX_CORNERS = [[0.1, 0.92], [0.9, 0.92], [0.84, 0.1], [0.16, 0.1]];
const JOINTS = ['wrist', 'thumbCMC', 'thumbMP', 'thumbIP', 'thumbTip', 'indexMCP', 'indexPIP', 'indexDIP', 'indexTip', 'middleMCP', 'middlePIP', 'middleDIP', 'middleTip', 'ringMCP', 'ringPIP', 'ringDIP', 'ringTip', 'littleMCP', 'littlePIP', 'littleDIP', 'littleTip'];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Surfaces are painted as [brightness, colour] so a lamp can change each colour's brightness differently. */
const MAT = 0, GREY = 1, RED = 2, BLUE = 3, SKIN = 4;
const BASE = [26, 150, 120, 110, 170];
export const OBJECTS = {
  pen: { x: 150, y: 120, w: 60, h: 9, colour: RED },
  box: { x: 250, y: 70, w: 44, h: 34, colour: BLUE },
  card: { x: 120, y: 60, w: 36, h: 24, colour: GREY },
  /** v6.8.8 D2: a ruler lying across the left edge of the work area (the edge is at about x 49 there) */
  ruler: { x: 20, y: 112, w: 64, h: 12, colour: RED },
};

function paint(scene, gains, shift, random) {
  const g = new Uint8Array(FIX_W * FIX_H), put = (x, y, v) => { const X = x + shift; if (X >= 0 && X < FIX_W && y >= 0 && y < FIX_H) g[y * FIX_W + X] = v; };
  const level = c => BASE[c] * gains[c];
  for (let y = 0; y < FIX_H; y++) for (let x = 0; x < FIX_W; x++) put(x, y, level(MAT));
  // the keyboard: keys with dark gaps (never moves)
  for (let y = 150; y < 186; y++) for (let x = 120; x < 264; x++) put(x, y, ((x - 120) % 9 < 7 && (y - 150) % 9 < 7) ? level(GREY) * 0.55 : level(MAT) * 0.6);
  for (const name of scene.objects ?? []) {
    const o = OBJECTS[name];
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) put(x, y, (x - o.x) % 12 < 3 ? level(o.colour) * 0.5 : level(o.colour));
  }
  for (const hand of scene.hands ?? []) {
    // forearm from the near edge up to the wrist, then the palm and fingers
    const { x, y } = hand;
    for (let yy = y + 14; yy < FIX_H; yy++) for (let xx = x - 9; xx <= x + 9; xx++) put(xx, yy, level(SKIN) * ((xx + yy) % 7 < 2 ? 0.8 : 1));
    for (let yy = y - 30; yy <= y + 14; yy++) for (let xx = x - 16; xx <= x + 16; xx++) if (yy > y - 8 || (xx - x + 16) % 8 < 6) put(xx, yy, level(SKIN) * ((xx * 3 + yy) % 5 < 1 ? 0.7 : 1));
  }
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, Math.round(g[i] + (random() - 0.5) * 3)));
  return g;
}
/** The joints message's hand for a fixture hand at grid (x, y) (the middle of the palm). */
export function fixtureHand(x, y, shape = 'open') {
  const joints = {}, nx = v => +(v / FIX_W).toFixed(4), ny = v => +(v / FIX_H).toFixed(4);
  JOINTS.forEach((n, i) => {
    if (i === 0) { joints[n] = [nx(x), ny(y + 14), 0.9]; return; }
    const finger = Math.floor((i - 1) / 4), k = (i - 1) % 4, curl = shape === 'fist' || (shape === 'point' && finger > 1);
    const reach = curl ? [6, 9, 5, 2][k] : 6 + k * 8;
    joints[n] = [nx(x + (finger - 2) * 7), ny(y - reach), 0.9];
  });
  if (shape === 'pinch') joints.thumbTip = [joints.indexTip[0], joints.indexTip[1], 0.9];
  return { chirality: 'right', confidence: 0.95, joints };
}

/** A scene script → a clip. `script(t)` returns { objects: [names], hands: [{ x, y, shape? }], gains?: [5 numbers], shift? }. */
export function fixtureClip(script, { seconds = 6, fps = 15, seed = 7 } = {}) {
  const random = rng(seed), frames = [];
  for (let k = 0; k < seconds * fps; k++) {
    const t = k * 1000 / fps, s = script(t);
    frames.push({ t, hands: (s.hands ?? []).map(h => fixtureHand(h.x, h.y, h.shape)), luma: paint(s, s.gains ?? [1, 1, 1, 1, 1], s.shift ?? 0, random) });
  }
  return { w: FIX_W, h: FIX_H, corners: FIX_CORNERS, frames };
}

const between = (t, a, b) => t >= a && t < b;
/** A hand that comes in from the near edge to (x, y), stays, and leaves: its place at time t, or null. */
function visit(t, from, to, x, y) {
  if (!between(t, from, to)) return null;
  const inMs = 500, k = t - from < inMs ? (t - from) / inMs : to - t < inMs ? (to - t) / inMs : 1;
  return { x, y: Math.round(y + (1 - k) * (FIX_H - y)) };
}
export const SCENES = {
  /** A hand rests on the keyboard and leaves; nothing was moved. */
  handOverKeyboard: t => ({ objects: ['card'], hands: [visit(t, 1500, 4500, 190, 168)].filter(Boolean) }),
  /** A pen is set down by a hand at 2 s. */
  objectSetDown: t => ({ objects: t >= 2200 ? ['card', 'pen'] : ['card'], hands: [visit(t, 1700, 3000, 180, 150)].filter(Boolean) }),
  /** The box, there from the start, is taken away at 2.5 s. */
  objectTaken: t => ({ objects: t >= 2500 ? ['card'] : ['card', 'box'], hands: [visit(t, 2000, 3200, 272, 110)].filter(Boolean) }),
  /** Three things set down one after another. */
  threeObjects: t => ({ objects: [t >= 2000 && 'pen', t >= 4500 && 'box', t >= 7000 && 'card'].filter(Boolean), hands: [visit(t, 1500, 2800, 180, 150), visit(t, 4000, 5300, 272, 110), visit(t, 6500, 7800, 138, 96)].filter(Boolean) }),
  /** The lamps change colour over half a second at 2 s: every colour's brightness moves by a different factor. */
  colourShift: t => { const k = Math.max(0, Math.min(1, (t - 2000) / 500)); return { objects: ['card', 'pen', 'box'], hands: [], gains: [1 - 0.35 * k, 1 - 0.2 * k, 1 - 0.55 * k, 1 + 0.3 * k, 1] }; },
  /** The camera is bumped at 2 s: the whole picture shifts. */
  cameraBumped: t => ({ objects: ['card', 'pen', 'box'], hands: [], shift: t >= 2000 ? 22 : 0 }),
  /** Nothing happens. */
  quiet: () => ({ objects: ['card', 'pen'], hands: [] }),
  /** v6.8.8 D2: a ruler set down across the left edge of the work area by a hand that then leaves. */
  objectAcrossEdge: t => ({ objects: t >= 2200 ? ['card', 'ruler'] : ['card'], hands: [visit(t, 1700, 3000, 64, 104)].filter(Boolean) }),
  /** v6.8.8 D2: an arm reaches in across the near edge and rests there, still, for five seconds, then leaves. */
  armReachesIn: t => ({ objects: ['card'], hands: [visit(t, 1200, 7000, 300, 140)].filter(Boolean) }),
  /** v6.8.8 D2: the ruler set down across the edge while the other hand rests on the keyboard until 5 s: no outline while
   *  a hand is in view; it comes once the hands have gone. */
  edgeWhileHandStays: t => ({ objects: t >= 2200 ? ['card', 'ruler'] : ['card'], hands: [visit(t, 1700, 3000, 64, 104), visit(t, 1000, 5000, 200, 160)].filter(Boolean) }),
};
