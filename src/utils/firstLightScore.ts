// ── firstLightScore.ts (v6.9 session 4, Gate A2) — First Light Rev 8's bar grid and its two pieces ─────────────────────
// One grid drives the picture and the sound: 3/4 at 144 bpm (a bar is 1.25 s), every cut a downbeat, the collapse rising to
// 192 bpm. A piece is written here as notes and rendered once into a buffer; the film then runs on the audio clock.
//   flutter  solo piano (the default)          organ  pipe organ and piano, with drums and her clock
// Nothing here loads or runs until First Light asks for it, and `Score.release()` lets all of it go afterwards.

export type Soundtrack = 'flutter' | 'organ';
/** Where the recordings are served from (public/audio/first-light, with their credit beside them). */
export const FIRST_LIGHT_AUDIO = '/audio/first-light';
/** What the picture hears: a note (`a`: 0 passing, 1 pulse, 2 sung) or a hit (`a` 3, no pitch). */
export interface MusicEvent { t: number; m: number; v: number; a: number }
export interface RenderedScore { name: Soundtrack; buffer: AudioBuffer; gain: number; events: MusicEvent[]; piano: 'recorded' | 'built' }
/** The recordings there are: MIDI key, dynamic. */
const PIANO_FILES: readonly string[] = '21_8 24_8 27_4 27_8 27_12 30_4 30_8 30_12 33_4 33_8 33_12 36_4 36_8 36_12 39_4 39_8 39_12 42_4 42_8 42_12 45_4 45_8 45_12 48_4 48_8 48_12 51_4 51_8 51_12 54_4 54_8 54_12 57_4 57_8 57_12 60_4 60_8 60_12 63_4 63_8 63_12 66_4 66_8 66_12 69_4 69_8 69_12 72_4 72_8 72_12 75_4 75_8 75_12 78_4 78_8 78_12 81_4 81_8 81_12 84_4 84_8 84_12 87_4 87_8 87_12 90_4 90_8 90_12 93_4 93_8 93_12 96_4 96_8 96_12 99_4 99_8 99_12 102_4 102_8 102_12 105_8 108_8'.split(' ');

const BPM0 = 144, BPM1 = 192;
export const BEAT = 60 / BPM0;
export const B_GEN = 18, B_INT = 30, B_PRO = 42, B_COL = 48, B_HUB = 54, B_GAL = 60, B_ACC = 63;
export const B_FREEZE = 66, B_HORIZON = 69, B_COLLAPSE = 72, B_END = 96;
const ACCEL = (BPM1 - BPM0) / (B_END - B_COLLAPSE);
export function beatTime(b: number): number {
  if (b <= B_COLLAPSE) return b * BEAT;
  const x = Math.min(b, B_END) - B_COLLAPSE;
  return B_COLLAPSE * BEAT + 60 / ACCEL * Math.log((BPM0 + ACCEL * x) / BPM0) + Math.max(0, b - B_END) * 60 / BPM1;
}
export function timeBeat(t: number): number {
  const tc = B_COLLAPSE * BEAT;
  if (t <= tc) return t / BEAT;
  const b = B_COLLAPSE + BPM0 * (Math.exp((t - tc) * ACCEL / 60) - 1) / ACCEL;
  return b <= B_END ? b : B_END + (t - beatTime(B_END)) * BPM1 / 60;
}
export const T_FREEZE = beatTime(B_FREEZE), T_HORIZON = beatTime(B_HORIZON), T_COLLAPSE = beatTime(B_COLLAPSE);
export const T_SILENCE = beatTime(B_END), T_IGNITE = T_SILENCE + 0.52;
export const T_LASTTICK = T_SILENCE + 0.27;
// The last chord is given room to ring before anything else happens [T 12-21]: the drop, then her line.
export const T_CALVE = T_IGNITE + 2.55, T_COMP = T_IGNITE + 2.97, T_SWEEP = T_IGNITE + 3.30, T_VOICE = T_IGNITE + 3.85, T_END = T_IGNITE + 8.5;

// Each stop: the downbeat it cuts in on, the downbeat it cuts out on, how many beats time is held at the surface, and how
// fast her clock runs while the lattice is laid (ticks per beat).
export const CUTS = [
  { b0: B_GEN, b1: B_INT, hold: 3, sub: 2 },
  { b0: B_INT, b1: B_PRO, hold: 3, sub: 2 },
  { b0: B_PRO, b1: B_COL, hold: 1.5, sub: 4 },
  { b0: B_COL, b1: B_HUB, hold: 1.5, sub: 4 },
  { b0: B_HUB, b1: B_GAL, hold: 1.5, sub: 4 },
  { b0: B_GAL, b1: B_ACC, hold: 0, sub: 4 },
  { b0: B_ACC, b1: B_FREEZE, hold: 0, sub: 4 },
];
const inHold = (b: number) => CUTS.some(c => b >= c.b0 - 1e-6 && b < c.b0 + c.hold - 1e-6);

// Her clock. One tick is one step of her assembly: a star in the opening, a row of lattice on a world.
export const TICKS: Array<{ b: number; v: number; k: number }> = [];
{
  const add = (b0: number, b1: number, sub: number, v: number) => { for (let i = 0; b0 + i / sub < b1 - 1e-6; i++) TICKS.push({ b: b0 + i / sub, v: v * (i % sub === 0 ? 1 : 0.6), k: i & 1 }); };
  add(0, B_GEN, 1, 0.8);
  for (const c of CUTS) { if (c.hold) add(c.b0, c.b0 + c.hold, 1, 0.95); add(c.b0 + c.hold, c.b1, c.sub, 0.62); }
  TICKS.push({ b: 69, v: 0.6, k: 0 }, { b: 70, v: 0.8, k: 1 }, { b: 71, v: 1.0, k: 0 });
  for (let i = 0; i < (B_END - B_COLLAPSE) * 6; i++) { const b = B_COLLAPSE + i / 6, p = i / ((B_END - B_COLLAPSE) * 6); TICKS.push({ b, v: (0.22 + 0.5 * p) * (i % 6 === 0 ? 1 : 0.55), k: i & 1 }); }
}

type Pitch = string | number;
interface Chord { ped: string; up: string[]; bass: string; org: string[] }
interface OrganChord { t0: number; t1: number; tones: Pitch[]; bass: string | null; lvl: number; hit?: boolean; fluteOnly?: boolean; swellIn?: number; cut?: boolean; settle?: boolean }
interface Boom { t: number; g: number; crash?: number; short?: boolean; long?: boolean }
interface Sweep { t0: number; t1: number; g: number }
/** A piece as notes and hits, before it is rendered. */
interface Piece {
  piano: Array<{ t: number; m: number; v: number; pan: number; a: number }>; organ: OrganChord[]; boom: Boom[]; tom: Array<{ t: number; f: number; g: number }>; shaker: Array<{ t: number; g: number }>;
  riser: Sweep[]; tick: Array<{ t: number; v: number; k: number }>; sub: Array<{ t0: number; t1: number; g: number; f: number; drop?: boolean }>; bloop: Array<{ t: number; g: number }>; pedal: number[]; mark: Array<{ t: number; g: number }>;
  mix: { piano: number; pianoWet: number; organ: number; organWet: number; tick: number; room: number; pre: number };
}
type Stereo = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
/** What is heard directly, what the room answers, and the organ before its swell box. */
interface Room { dry: Stereo; wet: Stereo; org: Stereo }
/** An organ stop: its waveform at eight brightnesses, and how its pipes speak. */
interface Rank { tab: Float32Array[]; speak: number; chiff: number; chH: number; puff: number; breath: number; det: number }
export const Score = (() => {
  const clampS = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const lerpS = (a: number, b: number, t: number) => a + (b - a) * t;
  function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (n: Pitch): number => { if (typeof n === 'number') return n; const m = /^([A-G])([#b]?)(-?\d)$/.exec(n)!; return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const hz = (m: Pitch): number => 440 * Math.pow(2, (midi(m) - 69) / 12);

  // ── the piece ─────────────────────────────────────────────────────────────────────────────────────────────────
  // An original ostinato in D minor: a pedal on the beats, a voice that climbs between them, six eighths to the bar.
  const H: Record<string, Chord> = {
    Dm:  { ped: 'A4',  up: ['D5', 'E5', 'F5'],   bass: 'D2',  org: ['D3', 'A3', 'D4', 'F4', 'A4'] },
    Bb:  { ped: 'A4',  up: ['D5', 'F5', 'G5'],   bass: 'Bb1', org: ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'A4'] },
    F:   { ped: 'A4',  up: ['C5', 'F5', 'A5'],   bass: 'A1',  org: ['A2', 'F3', 'A3', 'C4', 'F4', 'A4'] },
    C:   { ped: 'G4',  up: ['C5', 'E5', 'G5'],   bass: 'C2',  org: ['C3', 'G3', 'C4', 'E4', 'G4'] },
    Gm:  { ped: 'Bb4', up: ['D5', 'G5', 'Bb5'],  bass: 'G1',  org: ['G2', 'D3', 'G3', 'Bb3', 'D4', 'G4'] },
    A:   { ped: 'A4',  up: ['C#5', 'E5', 'G5'],  bass: 'A1',  org: ['A2', 'E3', 'A3', 'C#4', 'E4', 'G4'] },
    As:  { ped: 'A4',  up: ['D5', 'E5', 'A5'],   bass: 'A1',  org: ['A2', 'E3', 'A3', 'D4', 'E4'] },
    // the collapse: the same harmony over a bass that climbs a step a bar, D to C sharp, and lands on D
    CE:  { ped: 'G4',  up: ['C5', 'E5', 'G5'],   bass: 'E2',  org: ['E3', 'G3', 'C4', 'E4', 'G4'] },
    Fr:  { ped: 'A4',  up: ['C5', 'F5', 'A5'],   bass: 'F2',  org: ['F3', 'A3', 'C4', 'F4', 'A4'] },
    Gm2: { ped: 'Bb4', up: ['D5', 'G5', 'Bb5'],  bass: 'G2',  org: ['G3', 'Bb3', 'D4', 'G4', 'Bb4'] },
    A2:  { ped: 'A4',  up: ['C#5', 'E5', 'A5'],  bass: 'A2',  org: ['A3', 'C#4', 'E4', 'A4'] },
    Bb2: { ped: 'Bb4', up: ['D5', 'F5', 'Bb5'],  bass: 'Bb2', org: ['Bb3', 'D4', 'F4', 'Bb4', 'D5'] },
    C3:  { ped: 'C5',  up: ['E5', 'G5', 'C6'],   bass: 'C3',  org: ['C4', 'E4', 'G4', 'C5', 'E5'] },
    AC:  { ped: 'A4',  up: ['C#5', 'G5', 'A5'],  bass: 'C#3', org: ['A3', 'C#4', 'E4', 'G4', 'A4', 'C#5'] },
  };
  // i VI III VII, twice whole; then the same four across Projects and Compare; iv V VI V; V held; then the climb.
  const BARS = ['', 'Dm', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Gm', 'A', 'Bb', 'A', 'As', 'As', 'Dm', 'CE', 'Fr', 'Gm2', 'A2', 'Bb2', 'C3', 'AC'];
  const DYN = [0, .50, .52, .55, .58, .61, .64, .60, .62, .64, .68, .68, .70, .72, .76, .78, .81, .83, .88, .91, .94, .97];
  const MEL: Record<number, string> = { 2: 'F5', 3: 'G5', 4: 'A5', 5: 'G5', 6: 'F5', 7: 'G5', 8: 'A5', 9: 'G5', 10: 'A5', 11: 'Bb5', 12: 'C6', 13: 'E6', 14: 'F6', 15: 'D6', 16: 'C6', 17: 'E6', 18: 'D6', 19: 'E6', 20: 'F6', 21: 'E6' };
  const ORG_LVL = [0, .14, .16, .26, .28, .32, .52, .52, .54, .56, .66, .66, .68, .70, .78, .80, .82, .85, .92, .96, 1.0, 1.04];
  const SWELL = [300, 320, 340, 520, 560, 640, 1100, 1100, 1200, 1300, 1700, 1700, 1850, 2000, 2500, 2700, 2900, 3200, 3700, 4100, 4500, 4900];

  function compose(variant: Soundtrack): Piece {
    const ev: Piece = { piano: [], organ: [], boom: [], tom: [], shaker: [], riser: [], tick: [], sub: [], bloop: [], pedal: [], mark: [], mix: { piano: 0.50, pianoWet: 0.30, organ: 0.46, organWet: 0.33, tick: 1, room: 4.8, pre: 0.034 } };
    const r = rng(69501), flutter = variant === 'flutter';
    const Pt = (t: number, n: Pitch, v: number, pan = 0, a = 0) => ev.piano.push({ t: Math.max(0, t + (r() - 0.5) * (flutter ? 0.012 : 0.007)), m: midi(n), v: v * (0.94 + r() * 0.12), pan, a });
    const P = (b: number, n: Pitch, v: number, pan?: number, a?: number) => Pt(beatTime(b), n, v, pan, a);
    const cutAt = (b: number) => CUTS.some(c => c.b0 === b);

    if (!flutter) {
      // The ostinato, the tune over it, the left hand.
      for (let bar = 1; bar <= 21; bar++) {
        const h = H[BARS[bar]], b0 = bar * 3, d = DYN[bar], bm = midi(h.bass);
        for (let e = 0; e < 6; e++) {
          const b = b0 + e / 2; if (inHold(b)) continue;
          const ped = e % 2 === 0, k = (e - 1) >> 1, n = ped ? h.ped : h.up[k];
          const v = d * (e === 0 ? 1.12 : ped ? 0.70 : 0.94 + 0.07 * k);
          P(b, n, v, ped ? -0.14 : 0.08 + 0.1 * k, e === 0 ? 1 : ped ? 0 : 1);
          if (bar >= 11 && !ped) P(b, midi(n) + 12, v * 0.48, 0.34);
          if (bar >= 18 && ped) P(b, midi(n) - 12, v * 0.62, -0.34);
        }
        if (MEL[bar]) { P(b0, MEL[bar], Math.min(1, d * 1.32), 0.04, 2); if (bar >= 6) P(b0, midi(MEL[bar]) - 12, d * 0.7, -0.04); }
        if (bar >= 7 && bar <= 13) [12, 19, 24].forEach((iv, q) => { if (!inHold(b0 + q)) P(b0 + q, bm + iv, d * 0.6, -0.26); });
        if (bar >= 14) for (let e = 0; e < 6; e++) { const b = b0 + e / 2; if (!inHold(b)) P(b, bm + (e % 2 ? 24 : 12), d * (e === 0 ? 0.74 : 0.56), -0.3); }
      }
      // Every cut lands on a low octave and the chord.
      for (const c of CUTS) {
        const bar = c.b0 / 3, h = H[BARS[bar]], d = DYN[bar], bm = midi(h.bass);
        P(c.b0, bm, Math.min(1, d * 1.3), -0.18, 2); P(c.b0, bm + 12, d * 1.15, -0.1);
        h.org.slice(1, 4).forEach((n, i) => P(c.b0 + 0.004 * i, n, d * 0.9, -0.1 + 0.1 * i));
      }
      // The eight engines: a step up the scale each, on the beat.
      ['D6', 'E6', 'F6', 'G6', 'A6', 'Bb6', 'C7', 'D7'].forEach((n, i) => P(5 + i, n, 0.2 + i * 0.012, i % 2 ? 0.55 : -0.55, 1));
      // Time held: one note left hanging, then three as the clock restarts.
      P(B_FREEZE, 'E6', 0.52, 0.1, 2); P(B_FREEZE, 'A5', 0.34, -0.1);
      P(69, 'D6', 0.36, -0.2, 2); P(70, 'E6', 0.44, 0.2, 2); P(71, 'A6', 0.52, 0, 2);
      // The collapse: the ostinato breaks into sixteenth triplets over the climbing bass.
      for (let bar = 24; bar <= 31; bar++) {
        const h = H[BARS[bar]], bm = midi(h.bass);
        for (let q = 0; q < 3; q++) for (let i = 0; i < 6; i++) {
          const b = bar * 3 + q + i / 6, p = (b - B_COLLAPSE) / (B_END - B_COLLAPSE);
          const cell = [h.ped, h.up[q % 3], h.up[(q + 1) % 3]], n = cell[i % 3];
          const v = lerpS(0.40, 1.0, p) * (i === 0 ? 1.15 : i === 3 ? 1.0 : 0.78);
          P(b, n, v, (i % 3 - 1) * 0.28, i === 0 ? 1 : 0);
          if (bar >= 27) P(b, midi(n) + 12, v * 0.5, (1 - i % 3) * 0.4);
        }
        const pv = lerpS(0.7, 1.0, (bar - 24) / 7);
        P(bar * 3, bm, pv, -0.2, 2); P(bar * 3, bm - 12, pv * 0.9, -0.1);
        if (bar >= 28) for (let e = 1; e < 6; e++) P(bar * 3 + e / 2, bm + (e % 2 ? 0 : -12), pv * 0.72, -0.25);
      }
      // First light: D major, the whole keyboard, then three notes of afterglow.
      ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6'].forEach((n, i) => Pt(T_IGNITE + i * 0.011, n, 1.12 - i * 0.02, (i - 5.5) * 0.11, i === 0 ? 2 : 0));
      ['D1', 'D3', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'].forEach((n, i) => Pt(T_IGNITE + 0.004 + i * 0.009, n, 1.0, (4 - i) * 0.12));
      Pt(T_IGNITE + 0.84, 'A5', 0.28, -0.3, 2); Pt(T_IGNITE + 1.26, 'D6', 0.3, 0.3, 2); Pt(T_IGNITE + 1.68, 'F#6', 0.32, 0, 2);

      // Organ: one chord a bar, more ranks as she grows; the pedal is there from the second bar.
      for (let bar = 1; bar <= 21; bar++) { const h = H[BARS[bar]]; ev.organ.push({ t0: beatTime(bar * 3), t1: beatTime(bar * 3 + 3), tones: bar < 3 ? ['D3', 'A3'] : h.org, bass: h.bass, lvl: ORG_LVL[bar], hit: cutAt(bar * 3) }); }
      ev.organ.push({ t0: T_FREEZE, t1: T_COLLAPSE, tones: ['E6'], bass: null, lvl: 0.2, hit: true, fluteOnly: true });
      ev.organ.push({ t0: T_HORIZON, t1: T_COLLAPSE, tones: ['A2', 'E3'], bass: 'A1', lvl: 0.9, swellIn: T_COLLAPSE - T_HORIZON });
      for (let bar = 24; bar <= 31; bar++) { const h = H[BARS[bar]], p = (bar - 24) / 7; ev.organ.push({ t0: beatTime(bar * 3), t1: beatTime(bar * 3 + 3), tones: bar >= 28 ? [...h.org, midi(h.org[h.org.length - 1]) + 12] : h.org, bass: h.bass, lvl: lerpS(0.72, 1.3, p), hit: bar === 24, cut: bar === 31 }); }
      ev.organ.push({ t0: T_IGNITE, t1: T_END + 2.5, tones: ['D3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5'], bass: 'D2', lvl: 1.6, hit: true, settle: true });

      // Drums. A hit on every cut, a fill into every cut, a two-against-three pulse under the build.
      const HIT: Record<number, number> = { 18: 0.85, 30: 0.9, 42: 0.95, 48: 1.0, 54: 1.05, 60: 1.0, 63: 1.0 };
      for (const [b, g] of Object.entries(HIT)) ev.boom.push({ t: beatTime(+b), g, crash: 0.5 });
      ev.riser.push({ t0: beatTime(16.6), t1: beatTime(18), g: 0.16 });
      [17, 17.5].forEach((b, i) => ev.tom.push({ t: beatTime(b), f: 96 + i * 22, g: 0.22 + i * 0.1 }));
      for (const c of [...CUTS.slice(1), { b0: B_FREEZE }]) {
        const fb = c.b0 - 1, g0 = c.b0 >= B_COL ? 0.5 : 0.38;
        [104, 124, 148, 176].forEach((f, i) => ev.tom.push({ t: beatTime(fb + i / 4), f, g: g0 + i * 0.1 }));
        ev.riser.push({ t0: beatTime(fb - 0.25), t1: beatTime(c.b0), g: 0.2 });
      }
      for (let bar = 7; bar <= 21; bar++) for (let e = 0; e < 6; e++) {
        const b = bar * 3 + e / 2; if (inHold(b) || b >= B_FREEZE - 1 || CUTS.some(c => b >= c.b1 - 1 && b < c.b1)) continue;
        const lv = DYN[bar];
        if (e === 0 && !cutAt(b)) ev.tom.push({ t: beatTime(b), f: 70, g: 0.62 * lv });
        if (e === 3) ev.tom.push({ t: beatTime(b), f: 82, g: 0.5 * lv });
        if (e === 5 && bar >= 11) ev.tom.push({ t: beatTime(b), f: 118, g: 0.34 * lv });
        if (bar >= 14) for (let s = 0; s < 2; s++) ev.shaker.push({ t: beatTime(b + s / 4), g: (s === 0 ? 0.11 : 0.06) * lv });
      }
      ev.sub.push({ t0: T_HORIZON, t1: T_COLLAPSE, f: 36.71, g: 0.5 });
      for (let i = 0; i < (B_END - B_COLLAPSE) * 6; i++) {
        const b = B_COLLAPSE + i / 6, p = i / ((B_END - B_COLLAPSE) * 6), q = i % 6;
        ev.tom.push({ t: beatTime(b), f: [84, 108, 136][i % 3] * (1 + 0.25 * p), g: lerpS(0.14, 0.62, p * p) * (q === 0 ? 1.5 : q === 3 ? 1.15 : 0.7) });
        const kick = p < 0.5 ? q === 0 : p < 0.875 ? q % 3 === 0 : (i % 3 === 0 || i % 6 === 1 || i % 6 === 4);
        if (kick) ev.boom.push({ t: beatTime(b), g: lerpS(0.42, 0.95, p), short: true, crash: 0 });
      }
      ev.boom.push({ t: T_COLLAPSE, g: 1.0, crash: 0.6 });
      ev.riser.push({ t0: beatTime(84), t1: T_SILENCE, g: 0.42 });
      ev.boom.push({ t: T_IGNITE, g: 1.6, crash: 2.2, long: true });
      ev.sub.push({ t0: T_IGNITE, t1: T_IGNITE + 2.8, f: 36.71, g: 0.9, drop: true });
      for (const k of TICKS) ev.tick.push({ t: beatTime(k.b), v: k.v, k: k.k });
    } else {
      // ── "Flutter": an original piano piece on the same bars. Rolled chords under falling triplets, the top note singing. ──
      ev.mix = { piano: 0.62, pianoWet: 0.30, organ: 0, organWet: 0, tick: 0, room: 2.5, pre: 0.016 };
      const up = (name: string) => { const t = H[name].org.map(midi).slice(-3).map((m: number): number => m + 12), lo = t[0], out = [lo, t[1], t[2], lo + 12]; return out; };   // four chord tones, low to high, across an octave
      const roll = (b: number, name: string, v: number, a = 2) => { const h = H[name], bm = midi(h.bass); [bm, bm + 12, ...h.org.slice(1).map(midi)].forEach((m, i) => Pt(beatTime(b) + i * 0.028, m, v * (1 - i * 0.05), -0.3 + i * 0.1, i === 0 ? a : 0)); };
      // two bars of single notes, like the first drops of rain
      ([[0, 'A5'], [2, 'D6'], [3, 'A5'], [4.5, 'E6'], [5.5, 'F6']] as Array<[number, string]>).forEach(([b, n], i) => P(b, n, 0.34 + i * 0.02, i % 2 ? 0.3 : -0.3, 2));
      for (let bar = 2; bar <= 21; bar++) {
        const name = BARS[bar], T = up(name), b0 = bar * 3, d = lerpS(0.36, 0.86, (bar - 2) / 19), bm = midi(H[name].bass), odd = bar % 2;
        if (cutAt(b0)) roll(b0, name, Math.min(1, d * 1.25));
        else { P(b0, bm + 12, d * 0.72, -0.3, 1); P(b0 + 0.06, bm + 19, d * 0.5, -0.2); }
        const pat = odd ? [3, 2, 1, 3, 2, 1, 2, 1, 0] : [3, 2, 1, 2, 1, 0, 3, 2, 1];
        for (let i = 0; i < 9; i++) {
          const b = b0 + i / 3; if (inHold(b)) continue;
          const sw = 0.82 + 0.3 * Math.sin(Math.PI * (i + 0.5) / 9), top = i % 3 === 0;
          P(b, T[pat[i]], d * sw * (top ? 1.0 : 0.66), top ? 0.18 : (i % 3 - 1) * 0.3, top ? 1 : 0);
          if (bar >= 10 && top) P(b, T[pat[i]] + 12, d * sw * 0.42, 0.4);
          if (bar >= 14 && !top) P(b + 1 / 6, T[pat[i]] - 12, d * 0.34, -0.36);
        }
        if (!inHold(b0 + 2)) P(b0 + 2, bm + 24 + (odd ? 7 : 3), d * 0.44, -0.1);
        if (MEL[bar] && (inHold(b0 + 1) || bar % 2 === 0)) P(inHold(b0 + 1) ? b0 + 1.5 : b0, midi(MEL[bar]) + (bar < 10 ? 12 : 0), d * 0.7, 0.05, 2);
      }
      P(B_FREEZE, 'E6', 0.5, 0.1, 2); P(B_FREEZE, 'A5', 0.32, -0.1);
      P(69, 'D6', 0.34, -0.2, 2); P(70, 'E6', 0.42, 0.2, 2); P(71, 'A6', 0.5, 0, 2);
      for (let bar = 24; bar <= 31; bar++) {
        const name = BARS[bar], T = up(name), b0 = bar * 3, bm = midi(H[name].bass), fast = bar >= 28, per = fast ? 6 : 3;
        for (let q = 0; q < 3; q++) for (let i = 0; i < per; i++) {
          const b = b0 + q + i / per, p = (b - B_COLLAPSE) / (B_END - B_COLLAPSE), k = [3, 2, 1][i % 3], top = i % 3 === 0;
          P(b, T[k] + (q === 2 && !top ? 0 : 0), lerpS(0.5, 1.0, p) * (top ? 1.05 : 0.7), (i % 3 - 1) * 0.3, top && i === 0 ? 1 : 0);
          if (top) P(b, T[k] + 12, lerpS(0.3, 0.6, p), 0.4);
        }
        const pv = lerpS(0.66, 1.0, (bar - 24) / 7);
        P(b0, bm, pv, -0.2, 2); P(b0, bm - 12, pv * 0.85, -0.1); P(b0 + 1, bm + 12, pv * 0.6, -0.25); P(b0 + 2, bm + 7, pv * 0.6, -0.25);
      }
      ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6'].forEach((n, i) => Pt(T_IGNITE + i * 0.026, n, 1.05 - i * 0.03, (i - 6) * 0.1, i === 0 ? 2 : 0));
      ['F#6', 'D6', 'A5', 'D6', 'A5', 'F#5', 'A5', 'F#5', 'D5', 'F#5', 'D5', 'A4'].forEach((n, i) => Pt(T_IGNITE + 0.95 + i * 0.2, n, 0.36 - i * 0.014, (i % 3 - 1) * 0.3, i % 3 === 0 ? 2 : 0));
      // Nothing but the piano [T 12-21]: no organ under it, no drums, no clock. The pedal changes with each bar, as a
      // pianist's foot would; the hands are not a machine's (a few milliseconds and a little weight either way).
      for (let bar = 3; bar <= 32; bar++) ev.pedal.push(beatTime(bar * 3) - 0.035);
      ev.pedal.push(T_IGNITE - 0.05);
      { const hr = rng(4711); for (const e of ev.piano) { e.t = Math.max(0, e.t + (hr() + hr() - 1) * 0.007); e.v *= 0.93 + 0.14 * hr(); } }
      // what the picture still feels on the cuts, without a sound of its own
      for (const c of CUTS) ev.mark.push({ t: beatTime(c.b0), g: 0.6 });
      ev.mark.push({ t: T_IGNITE, g: 1 });
    }
    if (ev.mix.tick) ev.tick.push({ t: T_LASTTICK, v: 0.8 / ev.mix.tick, k: 0 });
    ev.bloop.push({ t: T_CALVE, g: 1 });
    ev.tom.push({ t: T_COMP, f: 58, g: 0.5 });
    return ev;
  }
  // What the picture listens to: every piano note with its accent (0 passing, 1 pulse, 2 sung), and the big hits.
  const listen = (ev: Piece): MusicEvent[] => [...ev.piano.map(e => ({ t: e.t, m: e.m, v: e.v, a: e.a })), ...[...ev.boom.filter(b => !b.short), ...ev.mark].map(b => ({ t: b.t, m: -1, v: b.g, a: 3 }))].sort((x, y) => x.t - y.t);

  // ── instruments ───────────────────────────────────────────────────────────────────────────────────────────────
  // Piano: each string is a sum of stretched partials, every partial with its own two-stage decay and a detuned twin,
  // plus the hammer. Rendered once per pitch; velocity opens a filter at playback.
  function renderPiano(m: number, sr: number): Stereo {
    const f0 = 440 * Math.pow(2, (m - 69) / 12), dur = clampS(4.4 - (m - 36) * 0.045, 1.5, 4.4), N = Math.floor(dur * sr);
    const L = new Float32Array(N), R = new Float32Array(N), r = rng(7001 + m * 131);
    const B = 0.00007 + 0.00022 * Math.pow(f0 / 440, 1.3), tau0 = clampS(3.2 * Math.pow(200 / f0, 0.6), 0.45, 6.5);
    const strike = 0.115 + r() * 0.012, nMax = Math.min(56, Math.floor(sr * 0.44 / f0)), det = 0.00022 + r() * 0.00016;
    for (let n = 1; n <= nMax; n++) {
      const fn = n * f0 * Math.sqrt(1 + B * n * n); if (fn > sr * 0.45) break;
      const amp = (1 / n) * (0.25 + 0.75 * Math.abs(Math.sin(Math.PI * n * strike))) * Math.exp(-n * 0.022 * Math.sqrt(f0 / 110));
      const tau = tau0 / (1 + 0.045 * Math.pow(n, 1.35) * (0.45 + f0 / 520)), M = Math.min(N, Math.floor(tau * 1.55 * 7.2 * sr));
      const k1 = Math.exp(-1 / (tau * 0.30 * sr)), k2 = Math.exp(-1 / (tau * 1.55 * sr));
      let e1 = 0.74 * amp, e2 = 0.26 * amp;
      const dn = det * (1 + 0.15 * n), wa = 2 * Math.PI * fn * (1 + dn) / sr, wb = 2 * Math.PI * fn * (1 - dn) / sr;
      const ca = Math.cos(wa), sa = Math.sin(wa), cb = Math.cos(wb), sb = Math.sin(wb);
      let s1 = 0, c1 = 1, s2 = 0, c2 = 1;
      for (let i = 0; i < M; i++) {
        const e = e1 + e2;
        L[i] += e * (0.62 * s1 + 0.38 * s2); R[i] += e * (0.38 * s1 + 0.62 * s2);
        const t1 = s1 * ca + c1 * sa; c1 = c1 * ca - s1 * sa; s1 = t1;
        const t2 = s2 * cb + c2 * sb; c2 = c2 * cb - s2 * sb; s2 = t2;
        e1 *= k1; e2 *= k2;
      }
    }
    const hN = Math.min(N, Math.floor(0.05 * sr)), a = clampS(f0 * 5 / sr * 6.283, 0.02, 0.6); let l1 = 0, l2 = 0;
    for (let i = 0; i < hN; i++) {
      const en = Math.exp(-i / (0.0045 * sr)), th = Math.sin(2 * Math.PI * 82 * i / sr) * Math.exp(-i / (0.018 * sr)) * 0.05;
      l1 += a * ((r() * 2 - 1) - l1); l2 += a * ((r() * 2 - 1) - l2);
      L[i] += l1 * en * 0.10 + th; R[i] += l2 * en * 0.10 + th;
    }
    let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
    const g = 0.8 / (pk || 1), fN = Math.floor(0.04 * sr);
    for (let i = 0; i < N; i++) { const f = i > N - fN ? (N - i) / fN : 1; L[i] *= g * f; R[i] *= g * f; }
    return [L, R];
  }
  function renderTick(sr: number, low: boolean) {
    const N = Math.floor(0.06 * sr), d = new Float32Array(N), r = rng(low ? 31 : 17), fs = low ? [1480, 2390, 3620] : [2050, 3310, 5120];
    for (let i = 0; i < N; i++) {
      const t = i / sr; let s = 0;
      fs.forEach((f, k) => { s += Math.sin(2 * Math.PI * f * t) * Math.exp(-t / (0.007 - k * 0.0016)) * (1 - k * 0.25); });
      d[i] = s * 0.42 + (r() * 2 - 1) * Math.exp(-t / 0.0007) * 0.5 + Math.sin(2 * Math.PI * (low ? 310 : 420) * t) * Math.exp(-t / 0.012) * 0.3;
    }
    return d;
  }
  function makeIR(ctx: OfflineAudioContext, secs: number, seed: number) {
    const sr = ctx.sampleRate, N = Math.floor(secs * sr), ir = ctx.createBuffer(2, N, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch), r = rng(seed + ch * 977); let lp = 0;
      for (let i = 0; i < N; i++) {
        const t = i / sr, a = lerpS(0.85, 0.10, Math.min(1, t / secs * 1.5));
        lp += a * ((r() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-t * 6.9 / secs) * Math.min(1, i / (0.006 * sr));
      }
      [0.011, 0.019, 0.027, 0.037, 0.053, 0.071].forEach((t, k) => { d[Math.floor((t + ch * 0.0013) * sr)] += (k % 2 ? -1 : 1) * (0.5 - k * 0.06); });
    }
    return ir;
  }

  // ── the mix: every instrument is written straight into the tracks; Web Audio only adds the room and the glue ─────
  // A thick drop: the pinch-off, a low bubble whose pitch rises as it closes, a sub under it, one small echo.
  function renderBloop(sr: number) {
    const N = Math.floor(0.8 * sr), d = new Float32Array(N), r = rng(808);
    const drop = (t0: number, fA: number, fB: number, rise: number, dec: number, g: number) => { let ph = 0; const i0 = Math.floor(t0 * sr); for (let i = 0; i0 + i < N; i++) { const t = i / sr, f = fA + (fB - fA) * Math.pow(Math.min(1, t / rise), 1.7); ph += 2 * Math.PI * f / sr; d[i0 + i] += Math.sin(ph) * g * Math.min(1, i / (0.003 * sr)) * Math.exp(-t / dec); } };
    for (let i = 0; i < 0.006 * sr; i++) d[i] += (r() * 2 - 1) * 0.12 * Math.exp(-i / (0.0015 * sr));
    drop(0.012, 110, 420, 0.15, 0.11, 0.9); drop(0.012, 55, 92, 0.17, 0.17, 0.8); drop(0.012, 220, 840, 0.15, 0.06, 0.16); drop(0.24, 200, 620, 0.08, 0.05, 0.28);
    return d;
  }
  const made: Partial<Record<Soundtrack, RenderedScore>> = {}, pend: Partial<Record<Soundtrack, Promise<RenderedScore>>> = {}, bank = new Map<number, Stereo>();
  let held = 0;   // counts release(): what was asked for before it is dropped
  const tick0 = () => new Promise(res => setTimeout(res, 0));
  /* The piano is a recorded grand: the Salamander Grand Piano V3 (a Yamaha C5) by Alexander Holm, CC BY 3.0, one file per key
     and dynamic in public/audio/first-light. Every third key is there at up to three dynamics; the keys between are the
     nearest recording moved by at most a semitone. Only the files a piece needs are read, when it is first prepared. If one
     cannot be read, the built piano above plays the whole piece instead. */
  interface Sample { m: number; v: number; L: Float32Array<ArrayBuffer>; R: Float32Array<ArrayBuffer> }
  const Smp = { by: new Map<string, Sample>(), ok: false };
  /** One gain per dynamic, so the keyboard keeps the balance it was recorded with: 0.72 over the middle peak of all its files. */
  const LAYER_GAIN: Record<number, number> = { 4: 3.7901, 8: 2.2323, 12: 1.5574 };
  const sampleOf = (m: number, v: number): string => { const m0 = clampS(21 + 3 * Math.round((m - 21) / 3), 21, 108), k = `${m0}_${layerOf(v)}`; return PIANO_FILES.includes(k) ? k : `${m0}_8`; };
  async function loadPiano(keys: string[], sr: number, onProgress: (p: number) => void): Promise<boolean> {
    const want = keys.filter(k => !Smp.by.has(k));
    if (!want.length) return Smp.ok = true;
    try {
      const ctx = new OfflineAudioContext(2, 1, sr);
      const read = async (k: string) => {
        const r = await fetch(`${FIRST_LIGHT_AUDIO}/${k}.mp3`); if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const b = await ctx.decodeAudioData(await r.arrayBuffer()), L0 = b.getChannelData(0), R0 = b.numberOfChannels > 1 ? b.getChannelData(1) : L0;
        let pk = 0; for (let i = 0; i < L0.length; i++) pk = Math.max(pk, Math.abs(L0[i]), Math.abs(R0[i]));
        let on = 0; const th = pk * 0.015; while (on < L0.length && Math.abs(L0[on]) < th && Math.abs(R0[on]) < th) on++;   // the file's lead-in is not the note
        on = Math.max(0, on - Math.floor(0.0015 * sr));
        const [m, v] = k.split('_').map(Number), L = L0.slice(on), R = R0.slice(on), g = LAYER_GAIN[v];
        for (let i = 0; i < L.length; i++) { L[i] *= g; R[i] *= g; }
        Smp.by.set(k, { m, v, L, R });
      };
      for (let i = 0; i < want.length; i += 6) { await Promise.all(want.slice(i, i + 6).map(read)); onProgress(i / want.length); }
      return Smp.ok = true;
    } catch { return Smp.ok = false; }
  }
  const layerOf = (v: number) => v < 0.40 ? 4 : v < 0.74 ? 8 : 12;
  // One key at one dynamic, as [left, right].
  function pianoBuf(m: number, v: number, sr: number): Stereo {
    if (!Smp.ok) { if (!bank.has(m)) bank.set(m, renderPiano(m, sr)); return bank.get(m)!; }
    const q = Smp.by.get(sampleOf(m, v))!, m0 = q.m, key = m * 16 + q.v;
    const held = bank.get(key); if (held) return held;
    const ratio = Math.pow(2, (m - m0) / 12);
    let out: Stereo;
    if (m === m0) out = [q.L, q.R];
    else {
      const n = Math.floor((q.L.length - 3) / ratio), L = new Float32Array(n), R = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = i * ratio, k = x | 0, f = x - k, k0 = k > 0 ? k - 1 : 0;
        for (const [src, dst] of [[q.L, L], [q.R, R]]) { const a = src[k0], b = src[k], c = src[k + 1], d = src[k + 2]; dst[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
      }
      out = [L, R];
    }
    bank.set(key, out); return out;
  }
  async function fillBank(notes: Piece['piano'], sr: number, onProgress: (p: number) => void, span: number, breathe: () => Promise<void>): Promise<void> {
    const keys = notes.filter(e => e.m >= 21 && e.m <= 108);
    await loadPiano([...new Set(keys.map(e => sampleOf(e.m, e.v)))], sr, p => onProgress(span * 0.6 * p)); await breathe();
    const seen = new Set<number>(); let n = 0;
    for (const e of keys) { const k = e.m * 16 + layerOf(e.v); if (seen.has(k)) continue; seen.add(k); pianoBuf(e.m, e.v, sr); if (++n % 12 === 0) { onProgress(span * (0.6 + 0.4 * Math.min(1, n / 120))); await breathe(); } }
  }
  async function render(variant: Soundtrack = 'flutter', onProgress: (p: number) => void = () => {}): Promise<RenderedScore> {
    if (made[variant]) { onProgress(1); return made[variant]; }
    if (pend[variant]) return pend[variant];
    pend[variant] = (async () => {
      const sr = 44100, total = T_END + 5, N = Math.ceil(total * sr);
      const ev = compose(variant), MX = ev.mix, asked = held;
      /* LocAI is starting beside this: the page gets a turn between steps, and a piece nobody waits for any more stops here. */
      const breathe = async () => { await tick0(); if (asked !== held) throw new Error('The film is over.'); };
      const mk = (): Stereo => [new Float32Array(N), new Float32Array(N)];
      // Two rooms: everything before the silence is cut dead at the silence; first light rings in a clean one.
      const A: Room = { dry: mk(), wet: mk(), org: mk() }, Z: Room = { dry: mk(), wet: mk(), org: mk() };
      const side = (t: number) => t < T_SILENCE - 0.001 ? A : Z;
      const iSil = Math.floor((T_SILENCE + 0.05) * sr);
      const r = rng(555);

      // Piano.
      await fillBank(ev.piano, sr, onProgress, 0.45, breathe);
      let cnt = 0;
      const lifts = (ev.pedal || []).slice().sort((x, y) => x - y), relN = Math.floor(0.22 * sr);
      for (const e of ev.piano) {
        const v = clampS(e.v, 0.02, 1.15), [sL, sR] = pianoBuf(e.m, v, sr), s = side(e.t), i0 = Math.round(e.t * sr);
        // the recording already carries the dynamic; only the very softest notes are rounded further
        const fc = Smp.ok ? clampS(2500 + 40000 * v * v, 2500, 20000) : clampS(hz(e.m) * (2.0 + 15 * Math.pow(v, 1.5)), 420, 17000), a = 1 - Math.exp(-2 * Math.PI * fc / sr);
        const g = Math.pow(v, 1.55) * MX.piano, th = (clampS(e.pan * (Smp.ok ? 0.5 : 1), -1, 1) + 1) * Math.PI / 4, gl = g * Math.cos(th) * 1.414, gr = g * Math.sin(th) * 1.414;
        // the dampers come down at the next change of pedal
        let off = Infinity; for (const lt of lifts) if (lt > e.t + 0.12) { off = Math.round((lt - e.t) * sr); break; }
        const end = Math.min(sL.length, (s === A ? iSil : N) - i0, N - i0, off + relN), dl = s.dry[0], dr = s.dry[1], wl = s.wet[0], wr = s.wet[1];
        let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
        for (let i = 0; i < end; i++) {
          l1 += a * (sL[i] - l1); l2 += a * (l1 - l2); r1 += a * (sR[i] - r1); r2 += a * (r1 - r2);
          const dk = i > off ? 1 - (i - off) / relN : 1, x = l2 * gl * dk, y = r2 * gr * dk, j = i0 + i;
          dl[j] += x; dr[j] += y; wl[j] += x * MX.pianoWet; wr[j] += y * MX.pianoWet;
        }
        if (++cnt % 120 === 0) { onProgress(0.45 + 0.2 * cnt / ev.piano.length); await breathe(); }
      }

      // Organ: a pipe organ, built pipe by pipe. Every note of every stop is its own pipe with its own tuning, its own
      // moment of speech (the chiff, and a puff of wind), breath while it sounds, and a quick stop that leaves the
      // room to carry it. All pipes share one wind supply, which is never perfectly steady.
      const TS = 2048;
      const table = (amps: number[], cap: number) => { const t = new Float32Array(TS + 1); let pk = 0; for (let i = 0; i < TS; i++) { let v = 0; for (let h = 0; h < Math.min(cap, amps.length); h++) v += amps[h] * Math.sin(2 * Math.PI * (h + 1) * i / TS + h * h * 0.31); t[i] = v; pk = Math.max(pk, Math.abs(v)); } for (let i = 0; i < TS; i++) t[i] /= pk; t[TS] = t[0]; return t; };
      const CAPS = [48, 28, 16, 10, 6, 4, 2, 1];
      const bankW = (amps: number[]) => CAPS.map(c => table(amps, c));
      const mkA = (n: number, fn: (i: number) => number) => Array.from({ length: n }, (_, i) => fn(i + 1));
      const RK: Record<'gedackt' | 'flute4' | 'princ' | 'string' | 'reed' | 'bourdon' | 'bombarde', Rank> = {
        gedackt: { tab: bankW([1, 0.04, 0.30, 0.015, 0.11, 0.008, 0.045, 0, 0.02]), speak: 16, chiff: 0.50, chH: 5, puff: 0.30, breath: 0.030, det: 3 },                                  // stopped flute 8'
        flute4: { tab: bankW([1, 0.30, 0.10, 0.04, 0.015]), speak: 12, chiff: 0.32, chH: 3, puff: 0.24, breath: 0.034, det: 3 },                                                           // open flute 4'
        princ: { tab: bankW(mkA(26, (n): number => Math.pow(n, -1.05) * Math.exp(-n * 0.06) * (n % 2 ? 1 : 0.82))), speak: 10, chiff: 0.28, chH: 2, puff: 0.15, breath: 0.018, det: 4 },              // principal chorus
        string: { tab: bankW(mkA(34, (n): number => (n === 1 ? 0.55 : 1) * Math.pow(n, -0.62) * Math.exp(-n * 0.05))), speak: 18, chiff: 0.12, chH: 2, puff: 0.10, breath: 0.020, det: 3 },          // salicional and its celeste
        reed: { tab: bankW(mkA(46, (n): number => Math.pow(n, -0.38) * Math.exp(-n * 0.04))), speak: 4, chiff: 0, chH: 2, puff: 0.05, breath: 0.010, det: 5 },                                       // trumpet 8'
        bourdon: { tab: bankW([1, 0.03, 0.20, 0.01, 0.06, 0, 0.02]), speak: 9, chiff: 0.26, chH: 3, puff: 0.34, breath: 0.050, det: 3 },                                                   // pedal 16' and 32'
        bombarde: { tab: bankW(mkA(48, (n): number => Math.pow(n, -0.30) * Math.exp(-n * 0.032))), speak: 3, chiff: 0, chH: 2, puff: 0.06, breath: 0.012, det: 4 },                                  // pedal reed 16'
      };
      const pick = (bk: Float32Array[], f: number) => { const lim = Math.floor(sr * 0.45 / f); for (let i = 0; i < CAPS.length; i++) if (CAPS[i] <= lim) return bk[i]; return bk[CAPS.length - 1]; };
      const ro = rng(90210), ramp01 = (x: number) => clampS(x, 0, 1);
      const wind = new Float32Array(N); { const p1 = ro() * 6.283, p2 = ro() * 6.283, p3 = ro() * 6.283, c = Math.LN2 / 1200; for (let i = 0; i < N; i++) { const t = i / sr; wind[i] = 1 + c * (1.5 * Math.sin(1.95 * t + p1) + 0.9 * Math.sin(10.7 * t + p2) + 0.5 * Math.sin(27 * t + p3)); } }

      for (const o of ev.organ) {
        await breathe();   // a chord at a time
        const s = side(o.t0), att = o.swellIn ?? 0.004, rel = o.cut ? 0.004 : 0.075, tEnd = o.cut ? T_SILENCE : o.t1 + rel;
        const i0 = Math.round(o.t0 * sr), M = Math.min(N - i0, Math.ceil((tEnd - o.t0) * sr)), E = new Float32Array(M);
        for (let i = 0; i < M; i++) {
          const t = i / sr, d = o.t1 - o.t0; let e = Math.min(1, t / att);
          if (o.swellIn) e = e * e;
          if (o.settle) e *= t < 0.9 ? 1 : t < 5 ? Math.pow(0.2, (t - 0.9) / 4.1) : 0.2 * Math.min(1, Math.max(0, (d - t) / 2.5));
          else if (t > d) e *= Math.max(0, 1 - (t - d) / rel);
          E[i] = e * o.lvl;
        }
        const L = o.lvl, n = o.tones.length, ol = s.org[0], or = s.org[1], s01 = (a: number, b: number) => ramp01((L - a) / (b - a));
        const pipe = (rk: Rank, f: number, g: number) => {
          if (g < 0.003 || f > 9500 || f < 14) return;

          const tab = pick(rk.tab, f), inc = f * Math.pow(2, (ro() - 0.5) * 2 * rk.det / 1200) * TS / sr;
          const th = (0.5 + (ro() - 0.5) * 0.9) * Math.PI / 2, gl = g * Math.cos(th) * 1.414, gr = g * Math.sin(th) * 1.414;      // pipes stand where they stand, not where the note is
          const ta = clampS(rk.speak / f, 0.007, 0.14) * (0.8 + 0.4 * ro()), ka = 1 - Math.exp(-1 / (ta * sr)), kc = Math.exp(-1 / (ta * 0.8 * sr));
          const fch = f * rk.chH * 1.005, wch = 2 * Math.PI * fch / sr, chOn = rk.chiff > 0 && fch < sr * 0.4, onN = 0.0015 * sr;
          const aN = 1 - Math.exp(-2 * Math.PI * clampS(f * 4, 500, 6500) / sr), late = o.swellIn ? 0 : 1;
          let ph = ro() * TS, a = 0, tr = late, pc = ro() * 6.283, n1 = 0, n2 = 0, seed = (ro() * 4294967296) >>> 0;
          for (let i = 0; i < M; i++) {
            a += ka * (1 - a);
            const k = ph | 0; let v = (tab[k] + (tab[k + 1] - tab[k]) * (ph - k)) * a;
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const w = seed / 2147483648 - 1;
            n1 += aN * (w - n1); n2 += aN * 0.2 * (n1 - n2);
            v += (n1 - n2) * 3 * (rk.breath * a + rk.puff * tr);
            if (tr > 0.002) { if (chOn) { v += rk.chiff * tr * Math.min(1, i / onN) * Math.sin(pc); pc += wch; } tr *= kc; }
            v *= E[i];
            const j = i0 + i; ol[j] += v * gl; or[j] += v * gr; ph += inc * wind[j]; if (ph >= TS) ph -= TS;
          }
        };
        o.tones.forEach((tn) => {
          const f = hz(tn), k = 0.44 / Math.sqrt(n);
          pipe(RK.gedackt, f, k * 0.85);
          pipe(RK.string, f, k * 0.46 * (1 - 0.6 * s01(0.5, 0.9)) * (o.fluteOnly ? 0.5 : 1));
          pipe(RK.string, f * 1.0042, k * 0.38 * (1 - s01(0.35, 0.75)) * (o.fluteOnly ? 0.5 : 1));        // the celeste: a second rank tuned a hair sharp, so the quiet chords shimmer
          if (o.fluteOnly) return;
          pipe(RK.princ, f, k * 0.90 * s01(0.24, 0.50));
          pipe(RK.flute4, f * 2, k * 0.34 * s01(0.30, 0.60));
          pipe(RK.princ, f * 2, k * 0.60 * s01(0.40, 0.66));
          pipe(RK.princ, f * 4, k * 0.34 * s01(0.56, 0.80));
          for (const h of [3, 6, 8]) { let fm = f * h; while (fm > 4400) fm /= 2; pipe(RK.princ, fm, k * 0.15 * s01(0.66, 0.90)); }      // the mixture, breaking back at the top
          pipe(RK.reed, f, k * 0.50 * s01(0.74, 0.98));
          pipe(RK.reed, f / 2, k * 0.26 * s01(1.0, 1.4));
        });
        // the pedal division: 16' and 32' flues, an 8' so small speakers can find the note, and the 16' reed when she is loud
        if (o.bass) {
          const fb = hz(o.bass), q = o.fluteOnly ? 0.5 : 1;
          pipe(RK.bourdon, fb, 0.34 * q); pipe(RK.bourdon, fb / 2, 0.20 * q * s01(0.45, 0.8)); pipe(RK.princ, fb, 0.36 * q * s01(0.25, 0.5)); pipe(RK.princ, fb * 2, 0.30 * q);
          if (!o.fluteOnly) { pipe(RK.bombarde, fb, 0.36 * s01(0.66, 0.95)); pipe(RK.bombarde, fb / 2, 0.16 * s01(0.92, 1.2)); }
        }
      }
      // The swell box: shutters that open with her. Closed, they take the edge off the pipes; they never turn them into a hum.
      const swellAt = (t: number) => {
        if (t < T_FREEZE) { const b = Math.min(21, Math.floor(t / (3 * BEAT))); return SWELL[b]; }
        if (t < T_COLLAPSE) return 2600;
        if (t < T_SILENCE) return 1100 * Math.pow(9000 / 1100, (t - T_COLLAPSE) / (T_SILENCE - T_COLLAPSE));
        return 7500 * Math.pow(1500 / 7500, clampS((t - T_IGNITE) / 4.2, 0, 1));
      };
      for (const s of [A, Z]) for (let ch = 0; ch < 2; ch++) {
        const x = s.org[ch], d = s.dry[ch], w = s.wet[ch]; let y1 = 0, y2 = 0, a = 0, cur = 400, hf = 0.1;
        for (let i = 0; i < N; i++) {
          if ((i & 63) === 0) { const tgt = swellAt(i / sr); cur += (tgt - cur) * 0.06; a = 1 - Math.exp(-2 * Math.PI * Math.max(520, cur) / sr); hf = clampS((cur - 150) / 2600, 0.16, 1); }
          y1 += a * (x[i] - y1); y2 += a * (y1 - y2);
          const y = y2 + hf * (x[i] - y2);
          d[i] += y * MX.organ; w[i] += y * MX.organWet;
        }
      }
      onProgress(0.8); await breathe();

      // Drums and her clock.
      const put = (s: Room, i: number, v: number, wet: number) => { if (i >= 0 && i < N) { s.dry[0][i] += v; s.dry[1][i] += v; s.wet[0][i] += v * wet; s.wet[1][i] += v * wet; } };
      const sweep = (t: number, f0: number, f1: number, tf: number, g: number, dec: number, wet: number) => { const s = side(t), i0 = Math.round(t * sr), M = Math.ceil((dec * 1.05) * sr), kd = Math.log(1e-4) / (dec * sr); let ph = 0; for (let i = 0; i < M; i++) { const tt = i / sr, f = f1 * Math.pow(f0 / f1, Math.max(0, 1 - tt / tf)); ph += 2 * Math.PI * f / sr; put(s, i0 + i, Math.sin(ph) * g * Math.min(1, i / (0.004 * sr)) * Math.exp(kd * i), wet); } };
      const burst = (t: number, dur: number, g: number, mode: 'lp' | 'hp' | 'bp', fc: number, wet: number, dec?: number) => { const s = side(t), i0 = Math.round(t * sr), M = Math.ceil(dur * sr), a = 1 - Math.exp(-2 * Math.PI * fc / sr), kd = Math.log(1e-3) / ((dec || dur) * sr); let lp = 0, lp2 = 0; for (let i = 0; i < M; i++) { const w = r() * 2 - 1; lp += a * (w - lp); lp2 += a * (lp - lp2); const v = mode === 'hp' ? w - lp : mode === 'bp' ? lp - lp2 : lp2; put(s, i0 + i, v * g * Math.min(1, i / 60) * Math.exp(kd * i), wet); } };
      for (const b of ev.boom) {
        sweep(b.t, b.short ? 120 : 132, b.long ? 30 : 41, b.short ? 0.1 : 0.26, 0.5 * b.g, b.long ? 2.6 : b.short ? 0.34 : 1.1, b.short ? 0.05 : 0.2);
        burst(b.t, 0.1, 0.34 * b.g, 'lp', 900, 0.2);
        if (b.crash) burst(b.t, b.long ? 2.2 : 1.1, 0.16 * b.g * b.crash, 'hp', 3800, 0.5);
      }
      for (const m of ev.tom) { sweep(m.t, m.f * 1.7, m.f, 0.05, 0.42 * m.g, 0.30, 0.16); burst(m.t, 0.035, 0.5 * m.g, 'bp', m.f * 9, 0.1); }
      for (const s of ev.shaker) burst(s.t, 0.03, s.g * 1.3, 'hp', 6800, 0.06);
      for (const rz of ev.riser) {
        const s = side(rz.t0), i0 = Math.round(rz.t0 * sr), M = Math.ceil((rz.t1 - rz.t0) * sr); let lo = 0, bd = 0;
        for (let i = 0; i < M; i++) { const p = i / M, fc = 500 * Math.pow(14, p), f = 2 * Math.sin(Math.PI * fc / sr), w = r() * 2 - 1, hi = w - lo - 1.1 * bd; bd += f * hi; lo += f * bd; put(s, i0 + i, bd * rz.g * 1.6 * Math.pow(p, 2.2) * Math.min(1, (M - i) / 500), 0.4); }
      }
      for (const sb of ev.sub) {
        const s = side(sb.t0), i0 = Math.round(sb.t0 * sr), M = Math.ceil((sb.t1 - sb.t0 + 0.03) * sr), D = (sb.t1 - sb.t0) * sr; let ph = 0;
        for (let i = 0; i < M; i++) { const tt = i / sr, f = sb.f * (sb.drop ? Math.pow(3, Math.max(0, 1 - tt / 1.6)) : 1); ph += 2 * Math.PI * f / sr; const env = sb.drop ? Math.min(1, i / 800) * Math.pow(1e-4, i / D) : Math.pow(Math.min(1, i / D), 2.4) * Math.min(1, (M - i) / 1300); put(s, i0 + i, (Math.sin(ph) + 0.5 * (2 / Math.PI) * Math.asin(Math.sin(2 * ph)) + 0.16 * Math.sin(3 * ph)) * sb.g * env, 0.1); }
      }
      const tk = [renderTick(sr, false), renderTick(sr, true)];
      for (const k of ev.tick) {
        const lone = k.t >= T_SILENCE - 0.001 && k.t < T_IGNITE, s = lone ? Z : side(k.t), i0 = Math.round(k.t * sr), d = tk[k.k], g = 0.36 * k.v * MX.tick, pl = k.k ? 0.84 : 1.16, pr = k.k ? 1.16 : 0.84, wet = lone ? 0.5 : 0.14;
        for (let i = 0; i < d.length && i0 + i < N; i++) { const v = d[i] * g; s.dry[0][i0 + i] += v * pl; s.dry[1][i0 + i] += v * pr; s.wet[0][i0 + i] += v * wet; s.wet[1][i0 + i] += v * wet; }
      }
      // Nothing written before the silence survives it.
      for (const tr of [A.dry, A.wet]) for (let ch = 0; ch < 2; ch++) { const x = tr[ch], i1 = Math.floor(T_SILENCE * sr); for (let i = i1; i < N; i++) x[i] *= Math.max(0, 1 - (i - i1) / (0.02 * sr)); }
      onProgress(0.86); await breathe();

      // The room. Each side is convolved over its own stretch only (the long reverb is the costly part).
      const nA = Math.min(N, Math.ceil((T_SILENCE + 0.06) * sr)), iZ = Math.floor((T_SILENCE - 0.01) * sr), nZ = N - iZ;
      const room = async (s: Room, from: number, len: number, gate: boolean) => {
        const ctx = new OfflineAudioContext(2, len, sr), out = ctx.createGain(), conv = ctx.createConvolver(), pre = ctx.createDelay(0.1);
        const play = (tr: Stereo) => { const b = ctx.createBuffer(2, len, sr); b.getChannelData(0).set(tr[0].subarray(from, from + len)); b.getChannelData(1).set(tr[1].subarray(from, from + len)); const q = ctx.createBufferSource(); q.buffer = b; q.start(0); return q; };
        conv.buffer = makeIR(ctx, MX.room || 3.4, 4242); pre.delayTime.value = MX.pre || 0.022; play(s.dry).connect(out); play(s.wet).connect(pre); pre.connect(conv); conv.connect(out); out.connect(ctx.destination);
        if (gate) { out.gain.setValueAtTime(1, T_SILENCE); out.gain.linearRampToValueAtTime(0, T_SILENCE + 0.03); }
        return ctx.startRendering();
      };
      const [ra, rz] = await Promise.all([room(A, 0, nA, true), room(Z, iZ, nZ, false)]);
      const buf = new AudioBuffer({ numberOfChannels: 2, length: N, sampleRate: sr });
      for (let ch = 0; ch < 2; ch++) {
        const o = buf.getChannelData(ch), a = ra.getChannelData(ch), z = rz.getChannelData(ch);
        for (let i = 0; i < nA; i++) o[i] = a[i];
        for (let i = 0; i < nZ; i++) o[iZ + i] += z[i];
      }
      // Soft ceiling for the transients only, so the hits do not set the level of everything else.
      let loud = 0; { const o0 = buf.getChannelData(0), o1 = buf.getChannelData(1), w = sr >> 1; for (let s0 = 0; s0 + w <= N; s0 += w >> 1) { let q = 0; for (let i = s0; i < s0 + w; i += 2) q += o0[i] * o0[i] + o1[i] * o1[i]; loud = Math.max(loud, Math.sqrt(q / w)); } }
      const K = 0.62, norm = 0.40 / (loud || 1);
      // The drop is laid in at a fixed level after the music is levelled, and the music leans back under it for a third of a second.
      const bl = renderBloop(sr), duck = new Float32Array(N).fill(1); let blPk = 0; for (let i = 0; i < bl.length; i++) blPk = Math.max(blPk, Math.abs(bl[i]));
      for (const b of ev.bloop) { const i0 = Math.round(b.t * sr), a0 = i0 - Math.round(0.05 * sr), a1 = i0 + Math.round(0.32 * sr), a2 = i0 + Math.round(0.75 * sr); for (let i = Math.max(0, a0); i < Math.min(N, a2); i++) { const k = i < i0 ? (i - a0) / (i0 - a0) : i < a1 ? 1 : 1 - (i - a1) / (a2 - a1); duck[i] = Math.min(duck[i], 1 - 0.6 * k * k * (3 - 2 * k)); } }
      for (let ch = 0; ch < 2; ch++) { const o = buf.getChannelData(ch); for (let i = 0; i < N; i++) o[i] *= duck[i]; for (const b of ev.bloop) { const i0 = Math.round(b.t * sr); for (let i = 0; i < bl.length && i0 + i < N; i++) o[i0 + i] += bl[i] * (0.64 * b.g / blPk) / norm; } }
      for (let ch = 0; ch < 2; ch++) { const o = buf.getChannelData(ch); for (let i = 0; i < N; i++) { const x = o[i] * norm, m = Math.abs(x); if (m > K) { o[i] = Math.sign(x) * (K + (1 - K) * Math.tanh((m - K) / (1 - K))); } else o[i] = x; } }
      let pk = 0; const c0 = buf.getChannelData(0), c1 = buf.getChannelData(1);
      for (let i = 0; i < c0.length; i++) { const a = Math.abs(c0[i]), b = Math.abs(c1[i]); if (a > pk) pk = a; if (b > pk) pk = b; }
      const peakGain = 0.84 / (pk || 1);
      made[variant] = { buffer: buf, gain: peakGain, events: listen(ev), name: variant, piano: Smp.ok ? 'recorded' : 'built' }; onProgress(1);
      return made[variant]!;
    })();
    const p = pend[variant]!; p.catch(() => { delete pend[variant]; });   // a failure is tried again the next time it is asked for
    return p;
  }

  /** The film is over: the pieces and the piano's recordings are let go (about 100 MB, which her model can use). */
  function release(): void { held++; for (const k of ['flutter', 'organ'] as const) { delete made[k]; delete pend[k]; } bank.clear(); Smp.by.clear(); Smp.ok = false; }
  return { render, get: (v: Soundtrack): RenderedScore | null => made[v] ?? null, /** What the picture hears, without rendering a sound (a silent play). */ events: (v: Soundtrack): MusicEvent[] => listen(compose(v)), release };
})();
