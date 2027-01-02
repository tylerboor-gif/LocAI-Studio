// ── pocket/firstLight.ts (v6.9 session 4, Gate B2) — First Light on the phone ──
//
// The approved take (design/tia-phone-first-light, takes.js `both`): out of a black hole her 240 points fall together and become her, her states ride the build one by one into
// the last chord, and she sinks to the edge of the screen and says her line. It is her own body (tiaBody.ts `film`) from the first frame to the last, on the canvas she is always
// on, so where it ends she is already the planet on Now: nothing is swapped, and nothing is cut.
//
// What the film waits for is real. At 1.2 seconds it holds until this phone's line to the Mac is there; after six seconds of that, or at once when the Mac's door says that it
// is shut, she comes together in grey and says so in words. She has no recording of that line, and no other voice ever stands in for hers.
import { LOOKS, type FilmFrame, type FilmLook, type TiaBody } from './tiaBody';
import { TAI_CLUSTERS } from '../components/tai/taiModel';
import { midi, silentMouth, type FilmClock, type FilmSound, type Score } from './firstLightSound';
import { builtIn, said, type Welcome } from './welcomeClips';
import { h } from './dom';

type Rgb = readonly [number, number, number];
const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a: number, b: number, x: number) => { const k = cl((x - a) / (b - a)); return k * k * (3 - 2 * k); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const out = (x: number) => 1 - Math.pow(1 - cl(x), 3), io = (x: number) => { const k = cl(x); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }, kick = (T: number, t: number, k: number) => (T < t ? 0 : Math.exp(-(T - t) * k));
const mix3 = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): [number, number, number] => [mix(a[0]!, b[0]!, k), mix(a[1]!, b[1]!, k), mix(a[2]!, b[2]!, k)];
const rnd = (seed: number) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const look = (o: Partial<FilmLook> = {}): FilmLook => ({ ...LOOKS.rest, ...o }), blend = (a: FilmLook, b: FilmLook, k: number): FilmLook => ({ tint: mix3(a.tint, b.tint, k), energy: mix(a.energy, b.energy, k), beam: mix(a.beam, b.beam, k), width: mix(a.width, b.width, k), osc: mix(a.osc, b.osc, k), breath: mix(a.breath, b.breath, k) });

/* ── its moments, in seconds ── */
const YAW = .4, PITCH = -.18, SINK = 1.25, LIS = 3.35, LOO = 4.10, THI = 4.85, DOC = 5.65, MOB = 6.95, DRE = 7.95, CHE = 8.95, SPE = 9.80;
const WORDS: ReadonlyArray<readonly [string, number]> = [['', 0], ['Listening', LIS], ['Looking', LOO], ['Thinking', THI], ['Document work', DOC], ['Answering your phone', MOB], ['Dreaming', DRE], ['Checking', CHE], ['Speaking', SPE]];
/** `HOLD`: here it waits for the Mac. `FORMED`: she is together. `GO`: she sinks. `SAY`: her line. `DOWN`: the same sinking when nobody answers. */
export const HOLD = 1.2, FORMED = 3.30, GO = SPE + .75, SAY = GO + .30, GIVE_UP = 6, DOWN = 2.7, LANDED = GO + SINK, SKIP = .95;
const FALLS = 1.25, FULL = 3.15, SHUT = LOO + .36, HUSH = SPE - .17, UNIT = 130 * 1.22, STARS = 230;
export const NO_SIGNAL: ReadonlyArray<readonly [string, number]> = [['No ', 0], ['signal, ', .14], ['boss. ', .30], ['I’m ', .75], ['slower ', .87], ['on ', .99], ['my ', 1.08], ['own, ', 1.20], ['but ', 1.50], ['I’ve ', 1.62], ['got ', 1.74], ['your ', 1.86], ['day.', 1.98]];

/* ── its music: Rev 8's climbing bass, a bar to each of her states, into Rev 8's last chord ── */
const pan = (m: string) => cl((midi(m) - 69) / 40, -.45, .45);
const run = (t0: number, t1: number, notes: string[], v0: number, v1: number): Score => notes.map((n, i) => { const k = i / notes.length; return [t0 + (t1 - t0) * k, 'note', n, mix(v0, v1, k) * (i % 3 ? .84 : 1), pan(n), 2.2] as const; });
const octave = (n: string) => n.replace(/-?\d$/, d => String(+d + 1));
const bar = (t0: number, t1: number, low: string, ns: string[], v0: number, v1: number): Score => [...[low, octave(low)].map((n, i) => [t0 + i * .01, 'note', n, (v0 + .08) * (i ? .8 : 1), pan(n), 2] as const), ...run(t0, t1, ns, v0, v1)];
export const SCORE: Score = [[.02, 'note', 'D1', .75, 0, 5], [.02, 'note', 'D2', .55, -.1, 5], [HOLD, 'air', LIS - HOLD, 'lowpass', 160, 1300, .15, .92, .5], [.75, 'thump', .5], [1.45, 'thump', .6], [2.1, 'thump', .7], [2.7, 'thump', .8],
  ...run(.4, LIS, ['A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'D5', 'A5'], .34, .50),
  ...bar(LIS, LOO, 'E2', ['G4', 'C5', 'E5', 'G5'], .48, .52), [LIS, 'thump', .5], ...bar(LOO, THI, 'F2', ['A4', 'C5', 'F5', 'A5'], .52, .56), [LOO, 'thump', .5], [SHUT, 'click', .8], ...bar(THI, DOC, 'G2', ['Bb4', 'D5', 'G5', 'Bb5', 'G5', 'D5'], .56, .62), [THI, 'thump', .6],
  ...bar(DOC, MOB, 'A2', ['A4', 'C#5', 'E5', 'A5', 'E5', 'C#5', 'E5', 'A5', 'C#6', 'E6'], .60, .68), [DOC, 'thump', .6], ...bar(MOB, DRE, 'Bb2', ['Bb4', 'D5', 'F5', 'Bb5', 'D6', 'Bb5', 'F5', 'Bb5', 'D6'], .66, .74), [MOB, 'thump', .7],
  ...bar(DRE, CHE, 'C3', ['C5', 'E5', 'G5', 'C6', 'E6', 'C6', 'G5', 'C6', 'E6', 'G6'], .72, .82), [DRE, 'thump', .75], ...bar(CHE, HUSH, 'C#3', ['A4', 'C#5', 'G5', 'A5', 'C#6', 'A5', 'C#6', 'G6', 'A6', 'C#6', 'G6', 'A6'], .80, .98), [CHE, 'thump', .85], [DRE, 'air', HUSH - DRE, 'bandpass', 300, 3600, .16, .97, .7],
  [HUSH, 'hush', SPE - HUSH - .01], ...['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6'].map((n, i) => [SPE + i * .026, 'note', n, 1 - i * .03, (i - 6) * .09, 5] as const), [SPE, 'thump', 1.1], [SPE, 'air', 1.8, 'lowpass', 5200, 220, .22, .02],
  ...['F#6', 'D6', 'A5', 'D6', 'A5', 'F#5', 'A5', 'F#5', 'D5'].map((n, i) => [SPE + .9 + i * .2, 'note', n, .40 - i * .02, (i % 3 - 1) * .3, 3] as const), [SAY, 'voice']];
/** While it waits, the piano keeps its figure going, quietly. */
const WAITING = ['A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'A4', 'E5'];
/** Nobody answers: no fanfare. */
export const HUSHED: Score = [[.05, 'note', 'D3', .50, -.2, 4], [.35, 'note', 'A4', .46, -.1, 3], [.95, 'note', 'F5', .46, .1, 3], [1.55, 'note', 'E5', .44, .1, 3], [2.15, 'note', 'D5', .44, 0, 4], [DOWN, 'note', 'D2', .46, -.2, 5], [DOWN + .04, 'note', 'A3', .40, 0, 4], [DOWN + .08, 'note', 'F4', .38, .1, 4]];
/** Every note that may be played, so that every recording of them is asked for. */
export const SCORES: Score[] = [SCORE, HUSHED, [['D2', .5], ...WAITING.flatMap(n => [[n, .3], [n, .4]] as Array<[string, number]>)].map(([n, v]) => [0, 'note', n, v] as const)];

/* ── the take ── */
const GREEN: Rgb = [.18, .92, .54], BLUE: Rgb = [.42, .62, 1], PAPER: Rgb = [1, .82, .52];
const warm = look({ tint: [1, .80, .52], beam: .3, width: .8, osc: .02, breath: 2600, energy: .12 });
/** How she looks in each part, in the order of WORDS. Looking, document work, a turn from this phone and checking are the desktop's looks; the phone itself has none of them. */
const PARTS: readonly FilmLook[] = [warm, LOOKS.listening, look({ tint: [.25, .88, .62], beam: .80, width: .55, osc: .02, breath: 5600, energy: .10 }), LOOKS.processing, look({ tint: PAPER, beam: .42, width: 1.15, osc: .12, breath: 5400, energy: .30 }), look({ tint: BLUE, beam: .5, width: 1.1, osc: .06, breath: 2600, energy: .45 }), LOOKS.dreaming, look({ tint: GREEN, beam: .85, width: 1.15, osc: .08, breath: 3200, energy: .35 }), LOOKS.speaking];
/** docWork.ts: DRAFT in dots of five by seven, and where each stands. */
const GLYPHS: Record<string, number[]> = { D: [30, 17, 17, 17, 17, 17, 30], R: [30, 17, 17, 30, 20, 18, 17], A: [14, 17, 17, 31, 17, 17, 17], F: [31, 16, 16, 30, 16, 16, 16], T: [31, 4, 4, 4, 4, 4, 4] };
const DOTS: Array<readonly [number, number, number]> = []; [...'DRAFT'].forEach((ch, l) => GLYPHS[ch]!.forEach((m, r) => { for (let c = 0; c < 5; c++) if (m & 1 << (4 - c)) { const k = l * 6 + c; DOTS.push([(k - 14) * 236 / 28, (3 - r) * 236 / 28, k / 28]); } }));
/** dreaming.ts: the colours that run through her, and the shapes she takes. */
const DREAMS: readonly Rgb[] = [[.28, .07, .92], [.10, .16, 1], [.04, .72, .95], [.95, .10, .62], [1, .28, .20], [1, .55, .14]], hue = (u: number) => { const x = (((u % 1) + 1) % 1) * 6, i = x | 0, k = x - i; return mix3(DREAMS[i]!, DREAMS[(i + 1) % 6]!, k * k * (3 - 2 * k)); };

export interface Bars { /** how much they are seen */ on: number; x: number; y: number; width: number; lit: readonly number[] }
export interface Moment { frame: FilmFrame; bars: Bars }
export function createTake(body: Pick<TiaBody, 'graph' | 'size' | 'own'>) {
  const G = body.graph, N = G.n, ALL = N + STARS, R1 = rnd(41), late = Float32Array.from({ length: N }, R1), r2 = rnd(907);
  const DIR = Array.from({ length: N }, (_, i) => { const p = [G.pos[i * 3]!, G.pos[i * 3 + 1]!, G.pos[i * 3 + 2]!], l = Math.hypot(...p); return p.map(v => v / l) as [number, number, number]; });
  const sky = Array.from({ length: ALL }, (_, i) => ({ rho: 1.7 + Math.pow(r2(), 1.25) * (i < N ? 2.2 : 3.4), a: r2() * 6.283, h: (r2() - .5) * .10, on: FALLS + r2() * (FULL - FALLS - .62), c: TAI_CLUSTERS[i < N ? G.cluster[i]! : r2() * 5 | 0]!.color, b: .5 + r2() * .5 }));
  const lobes = TAI_CLUSTERS.map(c => { const l = Math.hypot(...c.seed); return c.seed.map(v => v / l); }), shape = (d: readonly number[], t: number) => { let q = 0; lobes.forEach((l, c) => { const k = Math.max(0, d[0]! * l[0]! + d[1]! * l[1]! + d[2]! * l[2]!); q += k * k * k * Math.sin(t * .46 + c * 2.1); }); return cl(q * .72 + .38 * Math.sin(d[1]! * 2.6 + t * .37) * Math.cos(d[0]! * 2.2 - t * .29), -1, 1); };
  const hero = (): [number, number, number] => { const { W, H } = body.size(); return [W / 2, H * .40, Math.min(W * .37, H * .18)]; }, projected = Math.max(0, G.cluster.indexOf(2));
  /** Down to where she sits on Now (tiaBody.ts ALTITUDE), into the hour he has. */
  const sink = (f: FilmFrame, k: number) => { const [X, Y, R] = body.own().now; f.x = mix(f.x, X, k); f.y = mix(f.y, Y, k); f.r = mix(f.r, R, k); f.floor = R > 200 ? k : 0; f.night = 1 - k; };
  /** A star on the disc, in her own view. Light from behind the hole bends round it, as in the picture under it. */
  const orbit = (i: number, T: number, held: number, v: number[], s: number, c: number, sr: number, cr: number): number => {
    const p = sky[i]!, q = cl((T - p.on) / .62), rho = mix(p.rho, .55, q * q), a = p.a + (T + held) * 6.4 * Math.pow(p.rho, -1.5) + 5.2 * q * q * q, x = Math.cos(a) * rho, z = c * Math.sin(a) * rho, y = -s * Math.sin(a) * rho + p.h * rho; let X = x, Y = y, hid = 0; const R = Math.hypot(x, y);
    if (z < 0) { const n = (R + Math.sqrt(R * R + 4 * Math.min(1.3, -z * .75))) / 2, k = n / Math.max(R, 1e-3); X *= k; Y *= k; if (n < 1.02) hid = 1; }
    v[0] = (X * cr + Y * sr) * UNIT; v[1] = (-X * sr + Y * cr) * UNIT; v[2] = z * 40; v[3] = hid ? 0 : 1; v[4] = 1; return q;
  };
  const near = (z: number) => 420 / (420 - Math.min(z, 250));
  /** The film at `T`; `held`: how long it has waited, for the stars go on circling. */
  function at(T: number, held = 0): Moment {
    const [x, y, r] = hero(); let s = 0; while (s < 8 && T >= WORDS[s + 1]![1]) s++;
    const u = T - WORDS[s]![1], pre = T < LIS, f: FilmFrame = { x, y, r: r * mix(.34, 1, io(T / 3.1)), yaw: YAW, pitch: PITCH, look: blend(PARTS[Math.max(0, s - 1)]!, PARTS[s]!, s === 8 ? 1 : s ? sm(0, .16, u) : 1), level: 0, hot: 0, life: true, mix: .30, floor: 0, net: 1, wide: 1, size: 1, core: 1, rim: 1, body: 1, eye: 0, dust: 1, night: 1, hole: 0, clock: 0, tilt: .2, roll: 0, pull: 0, node: null, edge: null, color: null, extra: null };
    let turn = 0, hit = 0; for (let i = 1; i < 9; i++) { turn += (i === 4 || i === 5 ? .35 : .75) * out((T - WORDS[i]![1]) / .5); if (i < 8) hit += kick(T, WORDS[i]![1], 9); }
    f.yaw = YAW - 5.2 + turn + (T + held) * .10 - 1.0 * (1 - sm(.5, LIS, T));
    const beat = Math.max(kick(T, .75, 4), kick(T, 1.45, 4), kick(T, 2.1, 4), kick(T, 2.7, 4), T <= HOLD && held > .9 ? Math.exp(-(held % .9) * 4) : 0), rise = sm(LIS, SPE, T);
    f.r *= (1 + .04 * hit) * (1 + .06 * rise * (T < HUSH ? 1 : 0)) * (T >= HUSH && T < SPE ? 1.06 - .13 * sm(HUSH, SPE, T) : 1) * (1 + .09 * kick(T, SPE, 5)); f.look.energy += .30 * hit + 1.2 * kick(T, SPE, 2.4) + (pre ? .3 * beat : 0);
    /* the hole */
    const lean = mix(.13, .30, sm(0, 3.1, T)), S1 = Math.sin(lean), C1 = Math.cos(lean), roll = mix(.34, -.10, sm(0, 3.2, T)), sr = Math.sin(roll), cr = Math.cos(roll);
    f.clock = (T + held) * 1.3 + 20 + 1.2 * sm(1.5, 3.2, T); f.tilt = lean; f.roll = roll; f.pull = sm(1.95, LIS - .05, T); f.hole = T < LIS + .15 ? sm(-.1, .3, T) * (1 - sm(LIS - .12, LIS + .15, T)) : 0;
    /* her states */
    const mind = sm(THI, THI + .35, T), eye = sm(LOO, LOO + .16, T) * (1 - sm(THI - .06, THI + .10, T)), doc = out((T - DOC) / .42) * (1 - sm(MOB - .16, MOB + .12, T)), dream = sm(DRE, DRE + .32, T) * (1 - sm(CHE, CHE + .45, T)), voice = T >= SPE, still = T >= HUSH && T < SPE ? 1 - .75 * sm(HUSH, HUSH + .08, T) : 1;
    f.look.width *= pre ? mix(.55, 1.05, sm(2, LIS, T)) : 1; f.body = pre ? .15 : mix(.15, 1, sm(LIS, LIS + .3, T)); f.hot = s === 1 ? 1 : 0; f.level = s === 1 ? .35 + .65 * Math.abs(Math.sin(T * 21) * Math.sin(T * 8.3)) : 0; f.eye = eye; f.r *= 1 - .05 * eye - .05 * eye * Math.max(0, 1 - Math.abs(T - SHUT - .05) / .10);
    f.core = (voice ? 1 + .9 * kick(T, SPE, 3) : pre ? .16 + .75 * beat + .5 * sm(1.4, 3, T) : .45) * (1 - .92 * doc) * still; f.net = mix(mix(.55, .32, sm(LIS, LIS + .2, T)), 1, mind) * (1 - doc) * (1 - doc) * still * (1 + .5 * kick(T, SPE, 3)); f.life = T > THI && doc < .02; f.dust = sm(LIS, THI, T); f.size = 1 + .25 * doc;
    const band = 1.25 - 2.5 * cl((T - CHE) / (HUSH - CHE - .04)), scan = (T - DOC - .18) / .72, typed = (i: number) => out((T - DOC - .20 * DOTS[i % DOTS.length]![2]) / .28);
    f.node = T >= SPE ? null : (i, v) => {
      if (T < LIS) {
        const x0 = v[0]!, y0 = v[1]!, z0 = v[2]!, q = orbit(i, T, held, v, S1, C1, sr, cr), k = sm(.5, 1, q), F = near(z0);
        if (k > 0) { v[4] = mix(1, F, k); v[0] = mix(v[0]!, x0 * F, k) / v[4]; v[1] = mix(v[1]!, y0 * F, k) / v[4]; v[2] = mix(v[2]!, z0, k); v[3] = Math.max(v[3]!, k); }
        v[3]! *= sm(.05, .4, T + late[i]! * .3) * .85; return;
      }
      v[3] = mix(mix(.85, .55, sm(LIS, LIS + .2, T)), 1, sm(THI + late[i]! * .22, THI + .10 + late[i]! * .22, T)) * still;
      if (dream > .001) { const q = 1 + dream * shape(DIR[i]!, (T - DRE) * 6.5 + 3) * .36; v[0]! *= q; v[1]! *= q; v[2]! *= q; }
      if (doc > .001) { const p = DOTS[i % DOTS.length]!, m = doc * typed(i), F = near(v[2]!), g = mix(F, 1, m); v[0] = mix(v[0]! * F, p[0], m) / g; v[1] = mix(v[1]! * F, p[1], m) / g; v[2] = mix(v[2]!, 40 - Math.floor(i / DOTS.length) * 70, m); v[4] = g; }
    };
    f.edge = T >= LIS ? null : (_e, a, b) => { const q = Math.min(T - sky[a]!.on, T - sky[b]!.on) - .60; return q <= 0 ? 0 : cl(q * 4); };
    f.mix = pre ? .10 : s < 3 ? .74 : s === 3 ? .62 : s === 5 ? .45 : s === 8 ? mix(.12, .30, sm(GO, LANDED, T)) : .12;
    f.color = T > SPE + .3 ? null : (i, c0) => {
      const d = DIR[i]!; let c: number[] = c0;
      if (doc > .001) { const q = Math.exp(-Math.pow((DOTS[i % DOTS.length]![2] - scan) / .10, 2)); c = mix3(c, PAPER.map(g => g * (.78 + .5 * q) + .35 * q), Math.min(1, doc * 1.2)); }
      if (dream > .001) { const al = d[0] * .52 + d[1] * .78 + d[2] * .35, w = .55 + .75 * (.5 + .5 * Math.sin(6.283 * (al * .95 - T * .5))); c = mix3(c, hue(al * .42 - T * .34).map(q => (q * .85 + .15) * w), dream); }
      if (s === 7) { const q = Math.exp(-Math.pow((d[1] - band) / .16, 2)), wake = d[1] > band ? Math.exp(-(d[1] - band) * 2.2) : 0; c = mix3(c, GREEN.map(g => g * 1.2 + q * .5), cl(q + wake * .75)); }
      return c;
    };
    const a5 = [0, 0, 0, 0, 1], b5 = [0, 0, 0, 0, 1];
    f.extra = (dot, line, C, big) => {
      const ring = (R: number, a: number, c: ArrayLike<number>, n = 80) => { let p: number[] | null = null; for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, q = [C.x + Math.cos(g) * R, C.y + Math.sin(g) * R]; if (p) line(p, q, c, a); p = q; } };
      if (T < LIS) { const k = C.r / UNIT; for (let i = 0; i < ALL; i++) { const q = orbit(i, T, held, a5, S1, C1, sr, cr); if (q >= (i < N ? .75 : 1)) continue; orbit(i, T - .045 - .04 * q, held, b5, S1, C1, sr, cr); if (!a5[3] || !b5[3]) continue; const o = sky[i]!, lit = sm(.03, .4, T) * o.b * (1 - sm(.7, 1, q)), A = [C.x + b5[0]! * k, C.y - b5[1]! * k], B = [C.x + a5[0]! * k, C.y - a5[1]! * k]; if (Math.hypot(A[0]! - B[0]!, A[1]! - B[1]!) < C.r * .6) line(A, B, mix3(o.c, [1, .9, .75], .25), lit * .7); if (i >= N) dot(B[0]!, B[1]!, 3.6 * big, mix3(o.c, [1, .92, .8], .35), lit * .8); } }
      if (s === 1) for (let i = 0; i < 3; i++) { const p = ((u * 1.5 + i / 3) % 1); ring(C.r * mix(1.75, 1.03, p), .55 * Math.sin(p * 3.14) * sm(0, .12, u) * (1 - sm(.6, .75, u)), [1, .25, .3]); }
      if (s === 7 && T < HUSH) { const Y = C.y - band * C.r * .97, w = Math.sqrt(Math.max(0, 1 - band * band)) * C.r; line([C.x - w, Y], [C.x + w, Y], GREEN, .5); }
      if (T >= SPE && T < SPE + 1.3) { const p = (T - SPE) / 1.3; for (const [m, c] of [[1, [1, .5, .6]], [1.06, [.6, 1, .85]], [1.12, [.5, .65, 1]]] as const) ring(C.r * (1 + 2 * out(p)) * m, .75 * (1 - p), c); }
    };
    /* TaiRemoteGlyph.tsx: four signal bars just outside her ring at twelve o'clock. They light in turn, then hold. */
    const on = sm(MOB, MOB + .1, T) * (1 - sm(DRE - .12, DRE + .05, T)), width = r * .34, bars: Bars = { on, width, x: f.x - width / 2, y: f.y - f.r * 1.045 - width * 22 / 28, lit: [0, 1, 2, 3].map(i => .22 + .78 * sm(MOB + .08 + i * .11, MOB + .16 + i * .11, T)) };
    if (T >= GO) sink(f, io((T - GO) / SINK)); return { frame: f, bars };
  }
  /** Nobody answers, `L` seconds ago, when the film stood at `from`: the hole lets go, she comes together in grey, skips her states and settles. */
  function alone(L: number, from: number, held: number): Moment {
    const m = at(Math.min(FORMED, from + L * (FORMED - from) / 2.47), held + L * .3), f = m.frame, g = sm(.1, 1.6, L), s = sm(1.7, DOWN + .3, L);
    f.look = blend(f.look, LOOKS.alone, g); f.mix = mix(f.mix, .74, g); f.hole *= 1 - sm(.7, 2.3, L); f.body = mix(f.body, 1, s); f.net = mix(f.net, 1, s); f.dust = s; f.core *= mix(1, .45, g); f.life = L > DOWN; if (L > DOWN) { f.node = null; f.edge = null; } if (L >= DOWN) sink(f, io((L - DOWN) / SINK));
    return m;
  }
  /** He skips, `K` seconds ago, from `from`: whatever she was is let go of while she goes to her place on Now, as she is there. The stars that still circle fall in on the way. */
  function skipping(K: number, from: () => Moment, own = body.own()): Moment {
    const m = from(), f = m.frame, k = io(K / SKIP), fast = 1 - sm(0, .5, K), { node, edge, color, extra } = f; sink(f, k);
    f.look = blend(f.look, own.look, k); f.mix = mix(f.mix, own.mix, k); f.level *= 1 - k; f.hot *= 1 - k; f.hole *= fast; f.eye *= fast; f.net = mix(f.net, 1, k); f.size = mix(f.size, 1, k); f.core = mix(f.core, 1, k); f.body = mix(f.body, 1, k); f.dust = mix(f.dust, 1, k); f.life = k > .9; m.bars.on *= fast;
    if (node) f.node = k >= 1 ? null : (i, v) => { const x0 = v[0]!, y0 = v[1]!, z0 = v[2]!, F0 = near(z0); node(i, v); const F1 = v[4] || near(v[2]!), F = mix(F1, F0, k); v[0] = mix(v[0]! * F1, x0 * F0, k) / F; v[1] = mix(v[1]! * F1, y0 * F0, k) / F; v[2] = mix(v[2]!, z0, k); v[3] = mix(v[3]!, 1, k); v[4] = F; };
    if (edge) f.edge = (e, a, b) => mix(edge(e, a, b), 1, k); if (color) f.color = (i, c) => mix3(color(i, c), c, k);
    if (extra) f.extra = fast > 0 ? (dot, line, C, big) => extra((x, y, s, c, a) => dot(x, y, s, c, a * fast), (a, b, c, al) => line(a, b, c, al * fast), C, big) : null;
    return m;
  }
  const events: ReadonlyArray<readonly [number, (b: Pick<TiaBody, 'wave' | 'spark'>) => void]> = [[THI, b => b.wave(projected)], [THI + .3, b => b.wave(N - 9, [.75, .4, 1])], [SPE, b => { for (let i = 0; i < N; i++) b.spark(i, 1.25); b.wave(projected, [1, .85, .5]); }], [SPE + .35, b => b.wave(N - 20, [.35, .62, 1])]];
  return { at, alone, skipping, hero, events };
}

/* ── when it plays by itself: once a day, on his own calendar ── */
const DAY = 'tia-pocket:first-light:day';
export const dayOf = (at: Date): string => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
export function playedToday(now = new Date()): boolean { try { return localStorage.getItem(DAY) === dayOf(now); } catch { return true; } }   // where nothing can be kept it would play every time
export function notePlayed(now = new Date()): void { try { localStorage.setItem(DAY, dayOf(now)); } catch { /* it may play once more */ } }

/* ── playing it ── */
/** What Now shows while it plays: nothing yet (`film`), or itself with her line in place of its own (`landing`). */
export interface FilmView { stage: 'film' | 'landing'; line: { words: readonly string[]; said: number } | null }
/** `away`: the Mac does not answer; `shut`: its door says no, so waiting changes nothing. */
export type HomeLine = 'ready' | 'waiting' | 'away' | 'shut';
export interface PlayOptions { body: TiaBody; /** fills the screen, over Now */ stage: HTMLElement; home: () => HomeLine; sound: FilmSound; welcome: Promise<Welcome>; /** he asked for it, in a tap: it waits a moment for its sound */ asked: boolean; onView: (v: FilmView) => void; onEnd: () => void }
export interface Film { stop(now?: boolean): void; skip(): void; at(): { T: number; held: number; mode: 'run' | 'alone' | 'skip'; L: number; word: string; bars: number } }
/** Tests only: they set this before the page is loaded, and turn the film by hand. */
interface ByHand { step?: (seconds: number) => ReturnType<Film['at']> }
const NS = 'http://www.w3.org/2000/svg';
export function playFirstLight(o: PlayOptions): Film {
  const { body, sound: S } = o, take = createTake(body), hand = (globalThis as { __filmByHand?: ByHand }).__filmByHand;
  const word = h('p', { class: 'fl-word', 'aria-hidden': 'true' }), svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 28 22'); svg.setAttribute('class', 'fl-bars'); svg.setAttribute('aria-hidden', 'true');
  const rects = [[2, 16, 4], [8.6, 11.6, 8.4], [15.2, 7.2, 12.8], [21.8, 2.8, 17.2]].map(([x, y, tall]) => { const e = document.createElementNS(NS, 'rect'); for (const [n, v] of [['x', x], ['y', y], ['width', 4.4], ['height', tall], ['rx', 2.2]] as const) e.setAttribute(n, String(v)); svg.append(e); return e; });
  const skipIt = h('button', { class: 'pill fl-skip', text: 'Skip' }), tapIt = h('button', { class: 'pill fl-tap', text: 'Tap for sound' }); tapIt.hidden = S.wanted(); o.stage.append(word, svg, skipIt, tapIt);
  let mode: 'run' | 'alone' | 'skip' = 'run', T = 0, held = 0, L = 0, K = 0, go = false, clock: FilmClock | null = null, heard = false, tick = 0, raf = 0, last = 0, over = false, from: () => Moment = () => take.at(0), welcome: Welcome = builtIn, told = '', noted = false, /** by hand: only the last of many small steps is drawn */ skim = false, waits = o.asked && S.wanted() ? 2.5 : 0;
  void o.welcome.then(w => { welcome = w; }, () => undefined); if (waits) void S.ready().then(() => { waits = Math.min(waits, 0); });

  const show = (stage: FilmView['stage'], line: FilmView['line']) => { const now = `${stage}${line ? `${line.words[0]}${line.said}` : ''}`; if (now === told) return; told = now; o.stage.classList.toggle('over', stage === 'landing'); o.onView({ stage, line }); };
  const typed = (words: ReadonlyArray<readonly [string, number]> | null, v: number): FilmView['line'] => (words && v >= -.45 ? { words: words.map(w => w[0]), said: words.filter(w => v >= w[1]).length } : null);
  const paint = (m: Moment, w: string, dt: number) => {
    body.film(m.frame, skim ? 0 : dt); if (w && word.textContent !== w) word.textContent = w; word.classList.toggle('on', !!w); if (w) { const { H } = body.size(), [, y, r] = take.hero(); word.style.top = `${Math.min(H - 90, y + r * 1.22 + 14)}px`; }
    svg.style.opacity = String(m.bars.on); if (m.bars.on) { svg.style.width = `${m.bars.width}px`; svg.style.left = `${m.bars.x}px`; svg.style.top = `${m.bars.y}px`; rects.forEach((e, i) => { e.style.opacity = String(m.bars.lit[i]); }); }
  };
  const wordAt = () => (T <= HOLD && held > .8 ? (held > 4 ? 'Still looking for home' : 'Looking for home') : T < GO - .05 ? [...WORDS].reverse().find(w => T >= w[1])![0] : '');
  const length = () => S.spoken() ?? welcome.seconds, line = () => (S.fellBack() ? builtIn : welcome);   // a clip of his that could not be read: what is heard is what is written
  /* The sound begins where the film is, whenever it can. */
  const listen = () => { if (heard || waits > 0 || !S.running() || !loaded) return; heard = true; tapIt.hidden = true; if (mode === 'alone') S.play(HUSHED, L); else if (mode === 'run') { const c = S.play(SCORE, T, go ? 1e9 : HOLD); clock = T >= HOLD && !go ? null : c; } };
  let loaded = false; const load = () => { void S.ready().then(() => { loaded = true; }); }; if (S.wanted()) load();
  const lose = () => { mode = 'alone'; L = 0; clock = null; if (heard) { S.stop(); S.play(HUSHED, 0); } };

  function run(dt: number) {
    const home = o.home() === 'ready';
    if (!go && home && T >= HOLD - .4) { go = true; if (heard) clock = held ? S.add(SCORE, HOLD, 1e9) : clock ? S.add(SCORE, HOLD, 1e9, clock.zero) : null; }
    if (!go && o.home() === 'shut') { lose(); return alone(0); }   // it will not open by itself: she does not pretend to look
    if (!go && T >= HOLD) {
      const was = held; held += dt; T = HOLD; const each = (s: number) => Math.floor(held / s) > Math.floor(was / s);
      if (each(.3)) S.one('note', WAITING[tick++ % 8], tick % 2 ? .30 : .40, tick % 2 ? -.15 : .2, 2); if (each(.9)) S.one('thump', .45); if (each(3.6)) S.one('note', 'D2', .5, -.1, 5);
      if (held > GIVE_UP) { lose(); return alone(0); }
    } else {
      const was = T; let t = T + dt;
      if (clock) { const a = clock(); if (a < t - .5) clock = null; /* a call has stopped the sound: the film goes on */ else if (Math.abs(a - t) > .08) t = Math.max(T, a); else t += (a - t) * .06; }
      T = go ? Math.max(T, t) : Math.min(HOLD, Math.max(T, t)); for (const [at, f] of take.events) if (at > was && at <= T) f(body);
    }
    const m = take.at(Math.min(T, LANDED), held), f = m.frame, v = T - SAY, long = length();
    if (T > LANDED) { f.yaw += (T - LANDED) * .10; }
    if (v > 0) { const own = body.own(), k = sm(long - .37, long + .38, v), mouth = S.running() && heard ? S.mouth(v) : line().id === builtIn.id ? silentMouth(v) : 0; if (!noted) { noted = true; said(welcome.id); } f.level = mouth * (1 - k); f.look = blend(f.look, own.look, k); f.look.energy += .25 * mouth * (1 - k); f.mix = mix(f.mix, own.mix, k); }   // gold until she has said it, then as she is
    paint(m, wordAt(), dt); show(T < GO + .62 ? 'film' : 'landing', T >= GO + .62 && v < long + .45 ? typed(line().words, v) : null);
    if (T >= SAY + long + .5) finish();
  }
  function alone(dt: number) {
    L += dt; paint(take.alone(L, Math.min(T, HOLD), held), '', dt); show(L < DOWN + .62 ? 'film' : 'landing', L >= DOWN + .62 ? typed(NO_SIGNAL, L - DOWN - .9) : null);
    if (L > DOWN + 4.4 || (L > DOWN + SINK && o.home() === 'ready')) finish();   // the Mac is there after all: Now says so itself
  }
  function skipping(dt: number) {
    K += dt; const shut = o.home() !== 'ready' && o.home() !== 'waiting'; paint(take.skipping(K, from), '', dt); show(K < .3 ? 'film' : 'landing', shut && K >= .3 ? typed(NO_SIGNAL, K - SKIP) : null);
    if (K >= SKIP + (shut ? 3.2 : 0)) finish();
  }
  const step = (dt: number) => { if (over) return; if (waits > 0 && mode === 'run') { waits -= dt; body.film(take.at(0).frame, .001); return; } listen(); if (mode === 'run') run(dt); else if (mode === 'alone') alone(dt); else skipping(dt); };
  function stop(now = false) {
    if (over) return; over = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', hidden); for (const t of TAPS) o.stage.removeEventListener(t, tap); for (const e of [word, svg, skipIt, tapIt]) e.remove(); o.stage.classList.remove('over');
    body.film(null); S.close(now); if (hand) delete hand.step; o.onEnd();
  }
  const finish = () => stop(false), hidden = () => { if (document.visibilityState === 'hidden') stop(true); };
  /* ── his finger. iOS counts the end of a tap as asking for sound, and which of these it sends first differs, so any of them will do ── */
  const TAPS = ['pointerup', 'touchend', 'click'] as const, tap = () => { if (over || mode === 'skip' || S.running()) return; const first = !S.wanted(); S.unlock(); if (first && S.wanted()) { load(); tapIt.textContent = 'Sound is coming'; } };
  function skip() { if (over || mode === 'skip') return; if (mode === 'run' && T >= GO || mode === 'alone' && L >= DOWN) { finish(); return; } const t0 = T, l0 = L, h0 = held, lost = mode === 'alone'; from = () => (lost ? take.alone(l0 + K, Math.min(t0, HOLD), h0) : take.at(t0 < LIS ? Math.min(FORMED, t0 + K * 5) : t0, h0)); mode = 'skip'; K = 0; clock = null; S.close(false); }
  for (const t of TAPS) { o.stage.addEventListener(t, tap); skipIt.addEventListener(t, e => { e.stopPropagation(); if (t === 'click') skip(); }); } skipIt.addEventListener('pointerdown', e => e.stopPropagation());
  document.addEventListener('visibilitychange', hidden); body.clear(); body.film(take.at(0).frame, .001); show('film', null);
  const F: Film = { stop, skip, at: () => ({ T, held, mode, L, word: word.classList.contains('on') ? word.textContent ?? '' : '', bars: +svg.style.opacity }) };
  if (hand) hand.step = seconds => { for (let left = seconds; left > 1e-6 && !over; left -= 1 / 30) { skim = left > 1 / 30 + 1e-6; step(Math.min(left, 1 / 30)); } return F.at(); };
  else { last = performance.now(); const loop = (now: number) => { if (over) return; raf = requestAnimationFrame(loop); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; step(dt); }; raf = requestAnimationFrame(loop); }
  return F;
}
