/* First Light on the phone. `both` is the combined take; the three it came from follow it. Each one is drawn by her real phone body (tia.js) from the first frame to the last,
 * so when it ends she is already the planet on the live screen: nothing is swapped.
 *   grow    one spark, and her web grows out of it, one hop at a time, along her real 240 points and their real links
 *   wake    she's there, asleep; each of her real states switches on one part of her
 *   hole    Rev 8's black hole; the stars circling it are her points, and they fall in and become her
 */
(function () {
'use strict';
const P = window.__proto, tia = P.tia, G = tia.G, N = G.n, S = window.SOUND, phone = document.querySelector('#phone'), $ = s => document.querySelector(s);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, out = x => 1 - Math.pow(1 - cl(x), 3), io = x => { x = cl(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const kick = (T, t, k) => T < t ? 0 : Math.exp(-(T - t) * k), mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const rnd = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R1 = rnd(41), J = Float32Array.from({ length: N }, R1), DIR = Array.from({ length: N }, (_, i) => { const p = [G.P[i*3], G.P[i*3+1], G.P[i*3+2]], l = Math.hypot(...p); return p.map(v => v / l); });
const REST = tia.STATES.rest, YAW = .4, PITCH = -.18, GREEN = [.18, .92, .54];
const look = (o = {}) => ({ ...REST, ...o }), blend = (a, b, k) => { const o = {}; for (const q of ['beam', 'rw', 'osc', 'breath', 'energy']) o[q] = mix(a[q], b[q], k); o.tint = mix3(a.tint, b.tint, k); return o; };
const hero = () => { const { W, H } = tia.size(); return [W / 2, H * .40, Math.min(W * .37, H * .18)]; }, home = () => { const { W, H } = tia.size(); return [W / 2, H * .985, W * .76]; };
const frame = o => Object.assign({ x: 0, y: 0, r: 100, yaw: YAW, pitch: PITCH, look: look(), level: 0, hot: 0, life: 1, mix: .30, root: 0, follow: 0, floor: 0, net: 1, wide: 1, size: 1, core: 1, rim: 1, body: 1, eye: 0, dust: 1, hole: 0, clock: 0, tilt: .2, roll: 0, pull: 0, node: null, edge: null, color: null, extra: null }, o);

/* ── the end they share: she sinks to the edge of the screen and says her line ── */
const SINK = 1.25, LINE = [['Welcome ', .44], ['back, ', .80], ['boss. ', 1.07], ['What ', 2.26], ['are ', 2.42], ['we ', 2.50], ['working ', 2.58], ['on ', 2.82], ['today?', 2.95]];
const sink = (f, T, t0) => { const [x, y, r] = hero(), [X, Y, R] = home(), k = io((T - t0) / SINK); f.x = mix(x, X, k); f.y = mix(y, Y, k); f.r = mix(r, R, k); f.floor = k; };
/* Rev 8's last chord, and the notes that fall from it */
const LIGHT = (t, v = 1) => ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6', 'F#6'].map((n, i) => [t + i * .026, 'note', n, (1 - i * .03) * v, (i - 6) * .09, 5]);
const FALL = (t, n = 9) => ['F#6', 'D6', 'A5', 'D6', 'A5', 'F#5', 'A5', 'F#5', 'D5'].slice(0, n).map((m, i) => [t + i * .2, 'note', m, .40 - i * .02, (i % 3 - 1) * .3, 3]);
const pan = m => cl((S.midi(m) - 69) / 40, -.45, .45);
const run = (t0, t1, notes, v0, v1, pw = 1) => notes.map((n, i) => { const k = i / notes.length; return [t0 + (t1 - t0) * Math.pow(k, pw), 'note', n, mix(v0, v1, k) * (i % 3 ? .84 : 1), pan(n), 2.2]; });

const TAKES = {};
/* ─────────────────────────── out of the dark, then switching on ─────────────────────────── */
{
  /* The stars fall in and become her. Then her states ride Rev 8's climbing bass, one bar each, into the last chord. */
  const ST = [['', 0], ['Listening', 3.35], ['Looking', 4.10], ['Thinking', 4.85], ['Document work', 5.65], ['Answering your phone', 6.95], ['Dreaming', 7.95], ['Checking', 8.95], ['Speaking', 9.80]], [, LIS, LOO, THI, DOC, MOB, DRE, CHE, SPE] = ST.map(s => s[1]);
  const HOLD = 1.2, FALLS = 1.25, FULL = 3.15, SHUT = LOO + .36, HUSH = SPE - .17, GO = SPE + .75, SAY = GO + .30, U = 130 * 1.22, D = 230, all = N + D, r2 = rnd(907), BLUE = [.42, .62, 1], PAPER = [1, .82, .52];
  const sky = Array.from({ length: all }, (_, i) => ({ rho: 1.7 + Math.pow(r2(), 1.25) * (i < N ? 2.2 : 3.4), a: r2() * 6.283, h: (r2() - .5) * .10, on: FALLS + r2() * (FULL - FALLS - .62), c: tia.CLUSTERS[i < N ? G.cl[i] : r2() * 5 | 0].c, b: .5 + r2() * .5 }));
  let drift = 0;   // seconds spent waiting: the stars keep circling while the film stands still
  const orbit = (i, T, v, s, c, sr, cr) => { const p = sky[i], q = cl((T - p.on) / .62), rho = mix(p.rho, .55, q * q), a = p.a + (T + drift) * 6.4 * Math.pow(p.rho, -1.5) + 5.2 * q * q * q, x = Math.cos(a) * rho, z = c * Math.sin(a) * rho; let y = -s * Math.sin(a) * rho + p.h * rho, X = x, Y = y, R = Math.hypot(x, y), hid = 0; if (z < 0) { const n = (R + Math.sqrt(R * R + 4 * Math.min(1.3, -z * .75))) / 2, k = n / Math.max(R, 1e-3); X *= k; Y *= k; if (n < 1.02) hid = 1; } v[0] = (X * cr + Y * sr) * U; v[1] = (-X * sr + Y * cr) * U; v[2] = z * 40; v[3] = hid ? 0 : 1; v[4] = 1; return q; };
  /* docWork.ts: the word as dots, and which dot each of her points takes */
  const GL = { D: [30, 17, 17, 17, 17, 17, 30], R: [30, 17, 17, 30, 20, 18, 17], A: [14, 17, 17, 31, 17, 17, 17], F: [31, 16, 16, 30, 16, 16, 16], T: [31, 4, 4, 4, 4, 4, 4] }, dots = [], cols = 29, step = 236 / 28;
  [...'DRAFT'].forEach((ch, l) => GL[ch].forEach((m, r) => { for (let c = 0; c < 5; c++) if (m & 1 << (4 - c)) { const k = l * 6 + c; dots.push([(k - 14) * step, (3 - r) * step, k / (cols - 1)]); } }));
  const PAL = [[.28, .07, .92], [.10, .16, 1], [.04, .72, .95], [.95, .10, .62], [1, .28, .20], [1, .55, .14]], hue = u => { const x = (((u % 1) + 1) % 1) * 6, i = x | 0, k = x - i; return mix3(PAL[i], PAL[(i + 1) % 6], k * k * (3 - 2 * k)); };
  const lobes = tia.CLUSTERS.map(c => { const l = Math.hypot(...c.s); return c.s.map(v => v / l); }), shape = (d, t) => { let q = 0; lobes.forEach((l, c) => { const k = Math.max(0, d[0]*l[0] + d[1]*l[1] + d[2]*l[2]); q += k * k * k * Math.sin(t * .46 + c * 2.1); }); return cl(q * .72 + .38 * Math.sin(d[1] * 2.6 + t * .37) * Math.cos(d[0] * 2.2 - t * .29), -1, 1); };
  const warm = look({ tint: [1, .80, .52], beam: .3, rw: .8, osc: .02, breath: 2600, energy: .12 });
  const LK = [warm, tia.STATES.listening, tia.STATES.looking, tia.STATES.processing, look({ tint: PAPER, beam: .42, rw: 1.15, osc: .12, breath: 5400, energy: .30 }), look({ tint: BLUE, beam: .5, rw: 1.1, osc: .06, breath: 2600, energy: .45 }), tia.STATES.dreaming, look({ tint: GREEN, beam: .85, rw: 1.15, osc: .08, breath: 3200, energy: .35 }), tia.STATES.speaking];
  const chord = (t, ns, v, dt = .01) => ns.map((n, i) => [t + i * dt, 'note', n, v * (i ? .8 : 1), pan(n), 2]);
  const bar = (t0, t1, low, ns, v0, v1) => [...chord(t0, [low, S.midi(low) + 12], v0 + .08), ...run(t0, t1, ns, v0, v1)];
  const score = [[.02, 'note', 'D1', .75, 0, 5], [.02, 'note', 'D2', .55, -.1, 5], [HOLD, 'air', LIS - HOLD, 'lowpass', 160, 1300, .15, .92, .5], [.75, 'thump', .5], [1.45, 'thump', .6], [2.1, 'thump', .7], [2.7, 'thump', .8],
    ...run(.4, LIS, ['A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'D5', 'A5'], .34, .50, .75),
    ...bar(LIS, LOO, 'E2', ['G4', 'C5', 'E5', 'G5'], .48, .52), [LIS, 'thump', .5], ...bar(LOO, THI, 'F2', ['A4', 'C5', 'F5', 'A5'], .52, .56), [LOO, 'thump', .5], [SHUT, 'click', .8], ...bar(THI, DOC, 'G2', ['Bb4', 'D5', 'G5', 'Bb5', 'G5', 'D5'], .56, .62), [THI, 'thump', .6], ...bar(DOC, MOB, 'A2', ['A4', 'C#5', 'E5', 'A5', 'E5', 'C#5', 'E5', 'A5', 'C#6', 'E6'], .60, .68), [DOC, 'thump', .6],
    ...bar(MOB, DRE, 'Bb2', ['Bb4', 'D5', 'F5', 'Bb5', 'D6', 'Bb5', 'F5', 'Bb5', 'D6'], .66, .74), [MOB, 'thump', .7], ...bar(DRE, CHE, 'C3', ['C5', 'E5', 'G5', 'C6', 'E6', 'C6', 'G5', 'C6', 'E6', 'G6'], .72, .82), [DRE, 'thump', .75], ...bar(CHE, HUSH, 'C#3', ['A4', 'C#5', 'G5', 'A5', 'C#6', 'A5', 'C#6', 'G6', 'A6', 'C#6', 'G6', 'A6'], .80, .98), [CHE, 'thump', .85], [DRE, 'air', HUSH - DRE, 'bandpass', 300, 3600, .16, .97, .7],
    [HUSH, 'hush', SPE - HUSH - .01], ...LIGHT(SPE), [SPE, 'thump', 1.1], [SPE, 'air', 1.8, 'lowpass', 5200, 220, .22, .02], ...FALL(SPE + .9, 9), [SAY, 'voice']];
  const pick = Math.max(0, G.cl.indexOf(2)), bars = $('#bars');
  TAKES.both = { name: 'Out of the dark, switching on', line: 'The stars fall in and become her. Her states ride the build, one by one, into the last chord. Then she settles.', GO, SAY, score, end: GO + SINK, words: ST, off: GO - .05, hold: HOLD, formed: 3.30,
    events: [[THI, () => tia.wave(pick)], [THI + .3, () => tia.wave(N - 9, [.75, .4, 1])], [SPE, () => { for (let i = 0; i < N; i++) tia.spark(i, 1.25); tia.wave(pick, [1, .85, .5]); }], [SPE + .35, () => tia.wave(N - 20, [.35, .62, 1])]],
    draw(f, T, held = 0) {
      drift = held; const [x, y, r] = hero(); let s = 0; while (s < 8 && T >= ST[s + 1][1]) s++; const u = T - ST[s][1], pre = T < LIS; f.x = x; f.y = y; f.r = r * mix(.34, 1, io(T / 3.1));
      f.look = blend(LK[Math.max(0, s - 1)], LK[s], s === 8 ? 1 : s ? sm(0, .16, u) : 1); let turn = 0, hit = 0; for (let i = 1; i < 9; i++) { turn += (i === 4 || i === 5 ? .35 : .75) * out((T - ST[i][1]) / .5); if (i < 8) hit += kick(T, ST[i][1], 9); } f.yaw = YAW - 5.2 + turn + (T + held) * .10 - 1.0 * (1 - sm(.5, LIS, T));
      const beat = Math.max(kick(T, .75, 4), kick(T, 1.45, 4), kick(T, 2.1, 4), kick(T, 2.7, 4), T <= HOLD && held > .9 ? Math.exp(-(held % .9) * 4) : 0), rise = sm(LIS, SPE, T);
      f.r *= (1 + .04 * hit) * (1 + .06 * rise * (T < HUSH ? 1 : 0)) * (T >= HUSH && T < SPE ? 1.06 - .13 * sm(HUSH, SPE, T) : 1) * (1 + .09 * kick(T, SPE, 5)); f.look.energy += .30 * hit + 1.2 * kick(T, SPE, 2.4) + (pre ? .3 * beat : 0);
      /* the hole */
      const st = mix(.13, .30, sm(0, 3.1, T)), S1 = Math.sin(st), C1 = Math.cos(st), ro = mix(.34, -.10, sm(0, 3.2, T)), sr = Math.sin(ro), cr = Math.cos(ro); f.clock = (T + held) * 1.3 + 20 + 1.2 * sm(1.5, 3.2, T); f.tilt = st; f.roll = ro; f.pull = sm(1.95, LIS - .05, T); f.hole = T < LIS + .15 ? sm(-.1, .3, T) * (1 - sm(LIS - .12, LIS + .15, T)) : 0;
      /* her states */
      const mind = sm(THI, THI + .35, T), eye = sm(LOO, LOO + .16, T) * (1 - sm(THI - .06, THI + .10, T)), doc = out((T - DOC) / .42) * (1 - sm(MOB - .16, MOB + .12, T)), dream = sm(DRE, DRE + .32, T) * (1 - sm(CHE, CHE + .45, T)), voice = T >= SPE ? 1 : 0, still = T >= HUSH && T < SPE ? 1 - .75 * sm(HUSH, HUSH + .08, T) : 1;
      f.look.rw *= pre ? mix(.55, 1.05, sm(2, LIS, T)) : 1; f.body = pre ? .15 : mix(.15, 1, sm(LIS, LIS + .3, T)); f.hot = s === 1 ? 1 : 0; f.level = s === 1 ? .35 + .65 * Math.abs(Math.sin(T * 21) * Math.sin(T * 8.3)) : 0; f.eye = eye; f.r *= 1 - .05 * eye - .05 * eye * Math.max(0, 1 - Math.abs(T - SHUT - .05) / .10);
      f.core = (voice ? 1 + .9 * kick(T, SPE, 3) : pre ? .16 + .75 * beat + .5 * sm(1.4, 3, T) : .45) * (1 - .92 * doc) * still; f.net = mix(mix(.55, .32, sm(LIS, LIS + .2, T)), 1, mind) * (1 - doc) * (1 - doc) * still * (1 + .5 * kick(T, SPE, 3)); f.life = T > THI && doc < .02; f.dust = sm(LIS, THI, T); f.size = 1 + .25 * doc;
      const band = 1.25 - 2.5 * cl((T - CHE) / (HUSH - CHE - .04)), scan = (T - DOC - .18) / .72, late = i => out((T - DOC - .20 * dots[i % dots.length][2]) / .28);
      f.node = T >= SPE ? null : (i, v) => {
        if (T < LIS) { const h = [v[0], v[1], v[2]], q = orbit(i, T, v, S1, C1, sr, cr), in2 = sm(.5, 1, q), F = 420 / (420 - Math.min(h[2], 250)); if (in2 > 0) { v[0] = mix(v[0], h[0] * F, in2); v[1] = mix(v[1], h[1] * F, in2); v[2] = mix(v[2], h[2], in2); v[3] = Math.max(v[3], in2); v[4] = mix(1, F, in2); v[0] /= v[4]; v[1] /= v[4]; } v[3] *= sm(.05, .4, T + J[i] * .3) * .85; return; }
        v[3] = mix(mix(.85, .55, sm(LIS, LIS + .2, T)), 1, sm(THI + J[i] * .22, THI + .10 + J[i] * .22, T)) * still; if (dream > .001) { const q = 1 + dream * shape(DIR[i], (T - DRE) * 6.5 + 3) * .36; v[0] *= q; v[1] *= q; v[2] *= q; }
        if (doc > .001) { const p = dots[i % dots.length], m = doc * late(i), F = 420 / (420 - Math.min(v[2], 250)), g = mix(F, 1, m), dup = Math.floor(i / dots.length); v[0] = mix(v[0] * F, p[0], m) / g; v[1] = mix(v[1] * F, p[1], m) / g; v[2] = mix(v[2], 40 - dup * 70, m); v[4] = g; }
      };
      f.edge = T >= LIS ? null : (e, a, b) => { const q = Math.min(T - sky[a].on, T - sky[b].on) - .60; return q <= 0 ? 0 : cl(q * 4); };
      f.mix = pre ? .10 : s < 3 ? .74 : s === 3 ? .62 : s === 5 ? .45 : s === 8 ? mix(.12, .30, sm(GO, GO + SINK, T)) : .12;
      f.color = T > SPE + .3 ? null : (i, c) => { const d = DIR[i]; if (doc > .001) { const p = dots[i % dots.length], q = Math.exp(-Math.pow((p[2] - scan) / .10, 2)); c = mix3(c, PAPER.map(g => g * (.78 + .5 * q) + .35 * q), Math.min(1, doc * 1.2)); } if (dream > .001) { const al = d[0] * .52 + d[1] * .78 + d[2] * .35, w = .55 + .75 * (.5 + .5 * Math.sin(6.283 * (al * .95 - T * .5))); c = mix3(c, hue(al * .42 - T * .34).map(q => (q * .85 + .15) * w), dream); } if (s === 7) { const q = Math.exp(-Math.pow((d[1] - band) / .16, 2)), wake = d[1] > band ? Math.exp(-(d[1] - band) * 2.2) : 0; c = mix3(c, GREEN.map(g => g * 1.2 + q * .5), cl(q + wake * .75)); } return c; };
      const w = [0, 0, 0, 0, 1], w2 = [0, 0, 0, 0, 1];
      f.extra = (addP, addL, C, big) => {
        const ring = (R, a, c, n = 80) => { let p = null; for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, q = [C.x + Math.cos(g) * R, C.y + Math.sin(g) * R]; if (p) addL(p, q, c, a); p = q; } };
        if (T < LIS) { const k = C.r / U; for (let i = 0; i < all; i++) { const q = orbit(i, T, w, S1, C1, sr, cr); if (q >= (i < N ? .75 : 1)) continue; orbit(i, T - .045 - .04 * q, w2, S1, C1, sr, cr); if (!w[3] || !w2[3]) continue; const lit = sm(.03, .4, T) * sky[i].b * (1 - sm(.7, 1, q)), A = [C.x + w2[0] * k, C.y - w2[1] * k], B = [C.x + w[0] * k, C.y - w[1] * k]; if (Math.hypot(A[0] - B[0], A[1] - B[1]) < C.r * .6) addL(A, B, mix3(sky[i].c, [1, .9, .75], .25), lit * .7); if (i >= N) addP(B[0], B[1], 3.6 * big, mix3(sky[i].c, [1, .92, .8], .35), lit * .8); } }
        if (s === 1) for (let i = 0; i < 3; i++) { const p = ((u * 1.5 + i / 3) % 1); ring(C.r * mix(1.75, 1.03, p), .55 * Math.sin(p * 3.14) * sm(0, .12, u) * (1 - sm(.6, .75, u)), [1, .25, .3]); }
        if (s === 7 && T < HUSH) { const Y = C.y - band * C.r * .97, h = Math.sqrt(Math.max(0, 1 - band * band)) * C.r; addL([C.x - h, Y], [C.x + h, Y], GREEN, .5); }
        if (T >= SPE && T < SPE + 1.3) { const p = (T - SPE) / 1.3; for (const [m, col] of [[1, [1, .5, .6]], [1.06, [.6, 1, .85]], [1.12, [.5, .65, 1]]]) ring(C.r * (1 + 2 * out(p)) * m, .75 * (1 - p), col); }
      };
      /* TaiRemoteGlyph.tsx: four signal bars just outside her ring at 12 o'clock. They light in turn, then hold. */
      const on5 = sm(MOB, MOB + .1, T) * (1 - sm(DRE - .12, DRE + .05, T)); bars.style.opacity = on5; if (on5) { const g = r * .34; bars.style.width = g + 'px'; bars.style.left = f.x - g / 2 + 'px'; bars.style.top = f.y - f.r * 1.045 - g * 22 / 28 + 'px'; [...bars.children].forEach((b, i) => { b.style.opacity = .22 + .78 * sm(MOB + .08 + i * .11, MOB + .16 + i * .11, T); }); }
      if (T >= GO) sink(f, T, GO);
    } };
}
/* ─────────────────────────── one: from one spark ─────────────────────────── */
{
  let root = 0, best = -9; for (let i = 0; i < N; i++) { const [x, y, z] = DIR[i], z1 = -x * Math.sin(YAW) + z * Math.cos(YAW), f = y * Math.sin(PITCH) + z1 * Math.cos(PITCH); if (f > best) { best = f; root = i; } }
  const HOP = tia.hops(root), MAX = Math.max(...HOP), at = h => .25 + 4.60 * Math.pow(Math.max(0, h) / MAX, .74), ON = Float32Array.from({ length: N }, (_, i) => HOP[i] < 1 ? .22 : at(HOP[i]) + (J[i] - .5) * .10);
  const CORE = 5.0, CLOSE = 5.72, GO = 6.45, SAY = 6.9;
  const tune = [['D6'], ['A5'], ['E6'], ['F6', 'D3'], ['D6', 'A3'], ['F5', 'Bb2'], ['G6', 'F3', 'D5'], ['A5', 'A2'], ['C6', 'F3', 'F5'], ['E6', 'C3'], ['G6', 'G3', 'C5'], ['F6', 'D3', 'D5'], ['A6', 'A3', 'F5'], ['C#6', 'A2', 'E5'], ['E6', 'C#4', 'A5'], ['A6', 'E4', 'C#5'], ['C#6', 'G4', 'E6']];
  const score = [[.10, 'note', 'A5', .72, 0, 4]]; for (let h = 1; h <= MAX; h++) { const c = tune[Math.min(h - 1, tune.length - 1)], v = .66 + .14 * h / MAX; c.forEach((n, i) => score.push([at(h) + i * .012, 'note', n, v * (i ? .72 : 1), pan(n), 3])); if (h > 4 && h < MAX) score.push([(at(h) + at(h + 1)) / 2, 'note', h % 4 < 2 ? 'A4' : 'D5', v * .5, -.12, 2]); }
  score.push([1.6, 'air', 3.3, 'bandpass', 240, 1900, .055, .9, .6], [CORE, 'thump', .5], [CORE, 'note', 'D2', .7, -.2, 4], [CORE + .01, 'note', 'A4', .55, 0, 3], ...run(CORE + .12, CLOSE, ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'], .34, .6), ...LIGHT(CLOSE), [CLOSE, 'thump', 1], [CLOSE, 'air', 1.6, 'lowpass', 4200, 240, .16, .02], ...FALL(CLOSE + .9, 8), [SAY, 'voice']);
  TAKES.grow = { name: 'One spark', line: 'One light. A thread finds the next one, and her web grows out of it until she’s whole.', root, GO, SAY, score, end: GO + SINK, events: [...Array.from({ length: MAX }, (_, h) => [at(h + 1), () => { for (let i = 0; i < N; i++) if (HOP[i] === h + 1) tia.spark(i, 1.05); }]), [CLOSE, () => tia.wave(root, [1, .86, .55])]],
    draw(f, T) {
      const [x, y, r] = hero(), g = sm(.5, 4.9, T), z = Math.exp(mix(Math.log(9.5), 0, Math.pow(g, .72))); f.x = x; f.y = y; f.r = r * z; f.root = root; f.follow = 1 - sm(2.4, 4.7, T); f.wide = mix(2.4, 1, sm(1, 4, T)); f.net = mix(2.6, 1, sm(1.4, 4.4, T));
      f.yaw = YAW - .10 + .035 * T + .30 * sm(3.6, 6.6, T) + .10 * Math.max(0, T - 6); f.life = T > 4.8; f.size = mix(3.0, 1, sm(.5, 3.4, T)) * (1 + .5 * kick(T, CLOSE, 3)); f.dust = sm(.8, 3, T) ;
      f.core = sm(CORE, CORE + .35, T) * (1 + .6 * kick(T, CORE + .1, 3)); f.rim = T < CORE + .12 ? 0 : T >= CLOSE ? 1 : io((T - CORE - .12) / (CLOSE - CORE - .12)) * .998; f.body = sm(CORE - .6, CLOSE, T);
      const gold = tia.STATES.speaking; f.look = blend(REST, look({ ...gold }), sm(CORE, CORE + .3, T)); f.look.energy += 1.1 * kick(T, CLOSE, 2.6); f.mix = mix(.12, .30, sm(CLOSE, GO, T));
      f.r *= 1 + .05 * kick(T, CLOSE, 5) - .035 * sm(CORE, CLOSE, T) * (T < CLOSE ? 1 : 0); 
      f.node = T > 5 ? null : (i, v) => { const a = T - ON[i]; v[3] = i === root ? sm(-.1, .22, T) * (1 + .25 * Math.sin(T * 7) * (1 - sm(.4, 1, T))) : cl(a * 9); };
      f.color = T > 2.4 ? null : (i, c) => i === root ? mix3([1, .86, .58], c, sm(1, 2.4, T)) : c;
      f.edge = T > 5.2 ? null : (e, a, b) => { let A = ON[a], B = ON[b], s = 1; if (A > B) { [A, B] = [B, A]; s = -1; } const same = HOP[a] === HOP[b], t0 = same ? B : A, q = cl((T - t0) / Math.max(.16, same ? .22 : B - A)); return q <= 0 ? 0 : s * (q >= 1 ? 1 : 1 - Math.pow(1 - q, 1.6)); };
      if (T >= GO) sink(f, T, GO);
    } };
}
/* ─────────────────────────── two: switching on ─────────────────────────── */
{
  const ST = [['Asleep', 0], ['Listening', .75], ['Looking', 1.60], ['Thinking', 2.45], ['Dreaming', 3.45], ['Checking', 4.75], ['Speaking', 5.60]], [, LIS, LOO, THI, DRE, CHE, SPE] = ST.map(s => s[1]), GO = 6.35, SAY = 6.55, SHUT = LOO + .42;
  const LK = [look({ tint: [.52, .57, .68], beam: .04, rw: .7, osc: .03, breath: 7400, energy: .02 }), tia.STATES.listening, tia.STATES.looking, tia.STATES.processing, tia.STATES.dreaming, look({ tint: GREEN, beam: .85, rw: 1.15, osc: .08, breath: 3200, energy: .35 }), tia.STATES.speaking];
  const PAL = [[.28, .07, .92], [.10, .16, 1], [.04, .72, .95], [.95, .10, .62], [1, .28, .20], [1, .55, .14]], hue = u => { const x = (((u % 1) + 1) % 1) * 6, i = x | 0, k = x - i; return mix3(PAL[i], PAL[(i + 1) % 6], k * k * (3 - 2 * k)); };   // dreaming.ts
  const lobes = tia.CLUSTERS.map(c => { const l = Math.hypot(...c.s); return c.s.map(v => v / l); }), shape = (d, t) => { let q = 0; lobes.forEach((l, c) => { const k = Math.max(0, d[0]*l[0] + d[1]*l[1] + d[2]*l[2]); q += k * k * k * Math.sin(t * .46 + c * 2.1); }); return cl(q * .72 + .38 * Math.sin(d[1] * 2.6 + t * .37) * Math.cos(d[0] * 2.2 - t * .29), -1, 1); };
  const chord = (t, ns, v, dt = .012) => ns.map((n, i) => [t + i * dt, 'note', n, v * (i ? .8 : 1), pan(n), 2.4]);
  const score = [...chord(.05, ['D2', 'A2'], .45), [.45, 'note', 'A5', .30, .2, 2], ...chord(LIS, ['D3', 'A3', 'F5', 'D5'], .62), [LIS, 'thump', .55], [LIS + .42, 'note', 'E5', .42, .15, 2], ...chord(LOO, ['Bb2', 'F3', 'D6', 'F5'], .60), [LOO, 'thump', .45], [SHUT, 'click', .8], [SHUT, 'note', 'A6', .36, .3, 2], ...chord(THI, ['F2', 'C3', 'A3'], .70), [THI, 'thump', .7], ...run(THI, DRE, ['F4', 'A4', 'C5', 'F5', 'A5', 'C6', 'A5', 'F5', 'C5', 'F5', 'A5', 'C6', 'F6', 'C6'], .5, .72),
    ...chord(DRE, ['G2', 'D3', 'Bb3', 'D4', 'G4'], .50, .06), [DRE + .42, 'note', 'D6', .42, -.3, 3], [DRE + .70, 'note', 'Bb5', .38, .3, 3], [DRE + .98, 'note', 'G6', .36, -.1, 3], [DRE, 'air', 1.3, 'bandpass', 300, 900, .07, .5, .7], ...chord(CHE, ['A2', 'E3', 'C#4'], .68), [CHE, 'thump', .5], ...run(CHE, SPE - .06, ['C#5', 'E5', 'G5', 'A5', 'C#6', 'E6', 'G6', 'A6'], .48, .74), ...LIGHT(SPE), [SPE, 'thump', 1], [SPE, 'air', 1.4, 'lowpass', 4200, 240, .15, .02], ...FALL(SPE + .85, 9), [SAY, 'voice']];
  const pick = Math.max(0, G.cl.indexOf(2));
  TAKES.wake = { name: 'Switching on', line: 'She’s asleep. Then ears, eyes, mind, dreams, checks, and a voice: each of her states wakes one part of her.', GO, SAY, score, end: GO + SINK, words: ST, off: GO - .1,
    events: [[THI, () => tia.wave(pick)], [THI + .3, () => tia.wave(N - 9, [.75, .4, 1])], [THI + .6, () => tia.wave(20, [.75, .4, 1])], [SPE, () => { tia.wave(pick, [1, .8, .35]); }]],
    draw(f, T) {
      const [x, y, r] = hero(); let s = 0; while (s < 6 && T >= ST[s + 1][1]) s++; const t0 = ST[s][1], u = T - t0, k = s ? sm(0, .16, u) : 1; f.x = x; f.y = y; f.r = r;
      f.look = blend(LK[Math.max(0, s - 1)], LK[s], k); let turn = 0; for (let i = 1; i < 7; i++) turn += .82 * out((T - ST[i][1]) / .5); f.yaw = YAW - 4.92 + turn + T * .10;
      let hit = 0; for (let i = 1; i < 6; i++) hit += kick(T, ST[i][1], 9) * (T >= ST[i][1] ? 1 : 0); f.r *= 1 + .045 * hit + .075 * kick(T, SPE, 5); f.look.energy += .35 * hit + 1.0 * kick(T, SPE, 2.6);
      const mind = sm(THI, THI + .5, T), ears = sm(LIS, LIS + .12, T), eye = sm(LOO, LOO + .18, T) * (1 - sm(THI - .06, THI + .10, T)), dream = sm(DRE, DRE + .45, T) * (1 - sm(CHE, CHE + .55, T)), voice = sm(SPE, SPE + .15, T);
      f.rim = 1; f.look.rw *= mix(.45, 1, ears); f.body = mix(.25, 1, ears); f.hot = s === 1 ? 1 : 0; f.level = s === 1 ? .35 + .65 * Math.abs(Math.sin(T * 21) * Math.sin(T * 8.3)) : 0; f.eye = eye; f.r *= 1 - .05 * eye - .05 * eye * Math.max(0, 1 - Math.abs(T - SHUT - .05) / .10);
      f.core = mix(.16, 0, ears) + mix(0, .30, mind) + .95 * voice + .7 * kick(T, SPE, 3); f.net = mix(.18, 1, mind) * (1 + .5 * kick(T, THI, 4)); f.life = T > THI; f.dust = mix(.3, 1, mind);
      const band = 1.25 - 2.5 * cl((T - CHE) / (SPE - CHE - .08)), quiet = 1 - mind;
      f.node = (i, v) => { v[3] = mix(.22 + .08 * Math.sin(T * 2 + J[i] * 6), 1, sm(THI + J[i] * .35, THI + .12 + J[i] * .35, T)); if (dream > .001) { const q = 1 + dream * shape(DIR[i], (T - DRE) * 5.5 + 3) * .36; v[0] *= q; v[1] *= q; v[2] *= q; } };
      f.mix = s < 3 ? .8 : s === 3 ? .62 : mix(.30, .12, sm(CHE, SPE, T)); if (s === 6) f.mix = mix(.12, .30, sm(GO, GO + SINK, T));
      f.color = T > GO + .2 ? null : (i, c) => { if (quiet > .001) { const g = LK[Math.min(s, 2)].tint; c = mix3(c, g, quiet * .8); } const d = DIR[i]; if (dream > .001) { const al = d[0] * .52 + d[1] * .78 + d[2] * .35, w = .55 + .75 * (.5 + .5 * Math.sin(6.283 * (al * .95 - T * .5))); c = mix3(c, hue(al * .42 - T * .34).map(q => (q * .85 + .15) * w), dream); } if (s === 5 || s === 6 && u < .3) { const q = Math.exp(-Math.pow((d[1] - band) / .16, 2)), wake = d[1] > band ? Math.exp(-(d[1] - band) * 2.2) : 0; c = mix3(c, GREEN.map(g => g * 1.2 + q * .5), cl(q + wake * .75) * (s === 5 ? 1 : 1 - u / .3)); } return c; };
      f.extra = (addP, addL, C) => {
        const ring = (R, a, c, n = 72) => { let p = null; for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, q = [C.x + Math.cos(g) * R, C.y + Math.sin(g) * R]; if (p) addL(p, q, c, a); p = q; } };
        if (s === 1) for (let i = 0; i < 3; i++) { const p = ((u * 1.5 + i / 3) % 1); ring(C.r * mix(1.75, 1.03, p), .55 * Math.sin(p * 3.14) * (1 - sm(.7, .85, u)), [1, .25, .3]); }
        if (T >= SPE && T < SPE + 1.1) { const p = (T - SPE) / 1.1; ring(C.r * (1 + 1.5 * out(p)), .8 * (1 - p), [1, .8, .4], 90); }
        if (s === 5) { const Y = C.y - band * C.r * .97, h = Math.sqrt(Math.max(0, 1 - band * band)) * C.r; addL([C.x - h, Y], [C.x + h, Y], GREEN, .5); }
      };
      if (T >= GO) sink(f, T, GO);
    } };
}
/* ─────────────────────────── three: out of the black hole ─────────────────────────── */
{
  const FALLS = 2.3, FULL = 4.85, HUSH = 4.95, LIT = 5.35, GO = 6.15, SAY = 6.55, U = 130 * 1.22, D = 230, all = N + D, r2 = rnd(907);
  const o = Array.from({ length: all }, (_, i) => ({ rho: 1.7 + Math.pow(r2(), 1.25) * (i < N ? 2.2 : 3.4), a: r2() * 6.283, h: (r2() - .5) * .10, on: FALLS + (i < N ? r2() * (FULL - FALLS - .75) : r2() * (FULL - FALLS - .4)), c: tia.CLUSTERS[i < N ? G.cl[i] : r2() * 5 | 0].c, b: .5 + r2() * .5 }));
  const tilt = T => mix(.13, .30, sm(0, 4.6, T)), roll = T => mix(.34, -.10, sm(0, 4.8, T));
  /* a star on the disc, in her own view space. Light from behind the hole bends round it, as in the picture under it */
  const orbit = (i, T, v, s, c, sr, cr) => { const p = o[i], q = cl((T - p.on) / .75), rho = mix(p.rho, .55, q * q), a = p.a + T * 3.1 * Math.pow(p.rho, -1.5) * 1.9 + 5.2 * q * q * q, x = Math.cos(a) * rho, z = c * Math.sin(a) * rho; let y = -s * Math.sin(a) * rho + p.h * rho, X = x, Y = y, R = Math.hypot(x, y), hid = 0; if (z < 0) { const n = (R + Math.sqrt(R * R + 4 * Math.min(1.3, -z * .75))) / 2, k = n / Math.max(R, 1e-3); X *= k; Y *= k; if (n < 1.02) hid = 1; } const X2 = X * cr + Y * sr, Y2 = -X * sr + Y * cr; v[0] = X2 * U; v[1] = Y2 * U; v[2] = z * 40; v[3] = hid ? 0 : 1; v[4] = 1; return q; };
  const BARS = [['D2', 'D4', 'A4', 'D5', 'F5'], ['E2', 'G4', 'C5', 'E5', 'G5'], ['F2', 'A4', 'C5', 'F5', 'A5'], ['G2', 'Bb4', 'D5', 'G5', 'Bb5'], ['A2', 'A4', 'C#5', 'E5', 'A5'], ['Bb2', 'D5', 'F5', 'Bb5', 'D6'], ['C3', 'E5', 'G5', 'C6', 'E6'], ['C#3', 'G5', 'A5', 'C#6', 'G6']];   // Rev 8's collapse: a bass that climbs a step a bar
  const score = [[.02, 'note', 'D1', .8, 0, 5], [.02, 'note', 'D2', .6, -.1, 5], [0.02, 'air', 4.9, 'lowpass', 120, 1500, .20, .95, .5], [.95, 'thump', .55], [1.75, 'thump', .7], [2.45, 'thump', .85]]; { const all = BARS.flatMap((b, i) => [b[0], b[2], b[1], b[3], b[2], b[4]].map((n, j) => [n, i, j])); all.forEach(([n, i, j], q) => { const k = q / all.length, t = .5 + (HUSH - .5) * Math.pow(k, .70), v = mix(.36, .92, k) * (j ? .78 : 1); score.push([t, 'note', n, v, pan(n), mix(2.4, .8, k)]); if (!j) score.push([t, 'note', S.midi(n) - 12 < 24 ? S.midi(n) : S.midi(n) - 12, v * .8, -.2, 1.6]); }); }
  /* silence, for half a breath */
  score.push([HUSH + .02, 'hush', LIT - HUSH - .02], ...LIGHT(LIT), [LIT, 'thump', 1.1], [LIT, 'air', 1.8, 'lowpass', 5200, 220, .22, .02], ...FALL(LIT + .95, 8), [SAY, 'voice']);
  let mid = 0, bz = -1e9; for (let i = 0; i < N; i++) { const z = -DIR[i][0] * Math.sin(YAW) + DIR[i][2] * Math.cos(YAW); if (z > bz) { bz = z; mid = i; } } const HOP = tia.hops(mid);
  TAKES.hole = { name: 'Out of the dark', line: 'The black hole from the big First Light. The stars circling it are her. They fall in, and the ring of light becomes her edge.', GO, SAY, score, end: GO + SINK, hush: [HUSH, LIT],
    events: [[LIT, () => { for (let i = 0; i < N; i++) tia.spark(i, 1.3); tia.wave(mid, [1, .85, .55]); }], [LIT + .35, () => tia.wave(N - 20, [.35, .62, 1])], [LIT + .6, () => tia.wave(30, [1, .4, .72])]],
    draw(f, T) {
      const [x, y, r] = hero(), grow = io(T / 4.4); f.x = x; f.y = y; f.r = r * mix(.34, 1, grow) * (1 - .10 * sm(HUSH - .5, HUSH + .1, T) * (T < LIT ? 1 : 0)) * (1 + .09 * kick(T, LIT, 5)); f.yaw = YAW - 1.0 * (1 - sm(1, 6, T)) + .10 * T;
      const st = tilt(T), s = Math.sin(st), c = Math.cos(st), ro = roll(T), sr = Math.sin(ro), cr = Math.cos(ro); f.clock = T * 1.15 + 20 + 1.2 * sm(2.5, 4.9, T); f.tilt = st; f.roll = ro; f.pull = sm(FULL - 1.5, HUSH + .05, T); f.hole = T < HUSH + .12 ? sm(-.1, .35, T) * (1 - sm(HUSH - .1, HUSH + .12, T)) : 0;
      const beat = Math.max(kick(T, .95, 4), kick(T, 1.75, 4), kick(T, 2.45, 4)); f.core = T < LIT ? (.16 + .75 * beat + .55 * sm(2.4, 4.6, T)) * (1 - .8 * sm(HUSH - .1, HUSH + .1, T)) : 1 + .9 * kick(T, LIT, 3); f.life = T > LIT; f.dust = sm(LIT, LIT + .5, T); f.body = T < LIT ? .15 : sm(LIT - .3, LIT + .3, T); f.rim = 1;
      const warm = look({ tint: [1, .80, .52], beam: .3, rw: .8, osc: .02, breath: 2600, energy: .12 }); f.look = T < LIT ? warm : blend(look({ tint: [1, .84, .60], energy: .5 }), tia.STATES.speaking, sm(LIT + .3, GO, T)); f.look.energy += 1.2 * kick(T, LIT, 2.4) + .3 * beat; f.look.rw *= T < LIT ? mix(.55, 1.05, sm(3, 5, T)) * (1 - .5 * sm(HUSH, HUSH + .15, T)) : 1; f.mix = T < LIT ? .10 : mix(.12, .30, sm(LIT, GO + .6, T));
      f.net = T < LIT ? .55 : 1 + .6 * kick(T, LIT, 3);
      f.node = T >= LIT ? null : (i, v) => { const h = [v[0], v[1], v[2]], q = orbit(i, T, v, s, c, sr, cr), in2 = sm(.55, 1, q), lit = sm(.1, .5, T + J[i] * .3); if (in2 > 0) { const F = 420 / (420 - Math.min(h[2], 250)); v[0] = mix(v[0], h[0] * F, in2); v[1] = mix(v[1], h[1] * F, in2); v[2] = mix(v[2], h[2], in2); v[3] = Math.max(v[3], in2); v[4] = mix(1, F, in2); v[0] /= v[4]; v[1] /= v[4]; } v[3] *= lit * mix(.85, .8 - .35 * sm(HUSH - .05, HUSH + .12, T), in2); };
      f.edge = T >= LIT + .6 ? null : (e, a, b) => { if (T < LIT) { const q = Math.min(T - o[a].on, T - o[b].on) - .78; return q <= 0 ? 0 : cl(q * 4); } return 1; };
      const w = [0, 0, 0, 0, 1], w2 = [0, 0, 0, 0, 1];
      f.extra = (addP, addL, C, big) => { const k = C.r / U; if (T < LIT) for (let i = 0; i < all; i++) { const q = orbit(i, T, w, s, c, sr, cr); if (q >= (i < N ? .75 : 1)) continue; orbit(i, T - .045 - .05 * q, w2, s, c, sr, cr); const lit = sm(.05, .5, T) * o[i].b * (1 - sm(.7, 1, q)); if (!w[3] || !w2[3]) continue; const A = [C.x + w2[0] * k, C.y - w2[1] * k], B = [C.x + w[0] * k, C.y - w[1] * k]; if (Math.hypot(A[0] - B[0], A[1] - B[1]) < C.r * .6) addL(A, B, mix3(o[i].c, [1, .9, .75], .25), lit * .7); if (i >= N) addP(B[0], B[1], 3.6 * big, mix3(o[i].c, [1, .92, .8], .35), lit * .8); }
        if (T >= LIT && T < LIT + 1.3) { const p = (T - LIT) / 1.3; for (const [m, col] of [[1, [1, .5, .6]], [1.06, [.6, 1, .85]], [1.12, [.5, .65, 1]]]) { let pv = null; const R = C.r * (1 + 2.0 * out(p)) * m; for (let i = 0; i <= 80; i++) { const g = i / 80 * 6.2832, z = [C.x + Math.cos(g) * R, C.y + Math.sin(g) * R]; if (pv) addL(pv, z, col, .75 * (1 - p)); pv = z; } } } };
      if (T >= GO) sink(f, T, GO);
    } };
}

/* ── when home can't be reached ──
 * No fanfare and no run of states: the hole lets go, she comes together in grey, and she settles and says so. Her line is
 * written, not spoken, because there's no recording of her saying it and she never gets a stand-in voice. */
const ALONE = tia.STATES.alone, DOWN = 2.7, GONE = [['No ', 0], ['signal, ', .14], ['boss. ', .30], ['I’m ', .75], ['slower ', .87], ['on ', .99], ['my ', 1.08], ['own, ', 1.20], ['but ', 1.50], ['I’ve ', 1.62], ['got ', 1.74], ['your ', 1.86], ['day.', 1.98]];
const HUSHED = [[.05, 'note', 'D3', .50, -.2, 4], [.35, 'note', 'A4', .46, -.1, 3], [.95, 'note', 'F5', .46, .1, 3], [1.55, 'note', 'E5', .44, .1, 3], [2.15, 'note', 'D5', .44, 0, 4], [DOWN, 'note', 'D2', .46, -.2, 5], [DOWN + .04, 'note', 'A3', .40, 0, 4], [DOWN + .08, 'note', 'F4', .38, .1, 4]];
function setAlone(x, L, dt) {
  const k = x.take, at = k.hold + L * .85, T = Math.min(at, k.formed), f = frame(), g = sm(.1, 1.6, L), s = sm(1.7, DOWN + .3, L); x.L = L; k.draw(f, T, x.held + Math.max(0, at - T));
  f.look = blend(f.look, ALONE, g); f.mix = mix(f.mix, .74, g); f.hole *= 1 - sm(.7, 2.3, L); f.body = mix(f.body, 1, s); f.net = mix(f.net, 1, s); f.dust = s; f.core *= mix(1, .45, g); f.life = L > DOWN; f.node = L > DOWN ? null : f.node; if (L > DOWN) f.edge = null; if (L >= DOWN) sink(f, L, DOWN);
  tia.film(f); if (dt) tia.draw(dt); word.classList.remove('on'); phone.classList.toggle('filming', L < DOWN + .62); type(GONE, L - DOWN - .9);
}
function lose(x) { x.lost = true; x.L = 0; S.stop(); P.link = 'alone'; P.go('now'); phone.classList.add('filming'); const h = hello(); h.textContent = ''; h.dataset.n = ''; S.play(HUSHED); }

/* ── the play head ── */
let on = null; const word = $('#state'), hello = () => $('#hello');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function set(x, T, dt) {
  const k = x.take, p = x.T; x.T = T; const f = frame(); k.draw(f, Math.min(T, k.end), x.held); const v = T - k.SAY; if (v > 0) { const m = S.mouth(v); f.level = m; f.look = blend(f.look, REST, sm(3.35, 4.1, v)); f.look.energy += .25 * m; }   /* gold until she's finished her line, then at rest */
  tia.film(f); for (const [t, fn] of k.events) if (t > p && t <= T) fn(); if (dt) tia.draw(dt);
  let w = x.held > .8 && T <= k.hold ? x.held > 4 ? 'Still looking for home' : 'Looking for home' : ''; if (k.words) for (const [n, t] of k.words) if (n && T >= t && T < k.off) w = n; if (word.textContent !== w && w) word.textContent = w; word.classList.toggle('on', !!w); if (w) { const { H } = tia.size(), [, y, r] = hero(); word.style.top = Math.min(H - 90, y + r * 1.22 + 14) + 'px'; }
  phone.classList.toggle('filming', T < k.GO + .62); type(LINE, v);
}
function type(line, v) { const h = hello(); if (!h) return; const n = line.filter(q => v >= q[1]).length; if (h.dataset.n !== String(n)) { h.dataset.n = n; h.innerHTML = line.map((q, i) => `<span class="${i < n ? 'in' : ''}">${q[0]}</span>`).join(''); } }
const rest = x => tia.state(x.lost ? 'alone' : 'rest');
/* how long until the Mac answers, in seconds. In the app this is the link's own `hello` */
const ANSWERS = { quick: .7, slow: 5.5, none: Infinity }, GIVE_UP = 6; let how = 'quick';
function begin(id) {
  stop(); P.APP.cutFilm?.(); P.link = 'home'; P.rest(); P.go('now'); phone.classList.add('filming', 'taken'); tia.stop(); tia.clear(); const h = hello(); h.textContent = ''; h.dataset.n = '';
  document.querySelectorAll('[data-take]').forEach(b => b.setAttribute('aria-pressed', b.dataset.take === id)); return on = { id, take: TAKES[id], T: -.001, raf: 0, held: 0, t: 0, answers: TAKES[id].hold ? ANSWERS[how] : 0, go: !TAKES[id].hold };
}
function stop() { if (!on) return; const x = on; cancelAnimationFrame(x.raf); on = null; S.stop(); word.classList.remove('on'); $('#bars').style.opacity = 0; phone.classList.remove('filming'); tia.film(null); rest(x); tia.start(); }
async function play(id) {
  const x = begin(id); set(x, 0, .016); await S.open(); if (on !== x) return; if (calm.matches) { if (x.answers === Infinity) { lose(x); x.L = DOWN + SINK; } else { x.from = x.take.GO + SINK - .1; x.go = true; } }
  roll(x, x.from || 0);
}
function roll(x, from) {
  cancelAnimationFrame(x.raf); if (from) { x.T = from; x.go = true; } const k = x.take; let clock = x.lost ? null : S.play(k.score, from, x.go ? 1e9 : k.hold), t = from, tick = 0, last = performance.now(), fin = k.SAY + 4.2;
  const step = now => { if (on !== x) return; x.raf = requestAnimationFrame(step); const dt = Math.min(.1, (now - last) / 1000); last = now; x.t += dt; const home = x.t >= x.answers;
    if (x.lost) { setAlone(x, x.L + dt, dt); if (x.L > DOWN + 4.2) { on = null; cancelAnimationFrame(x.raf); tia.film(null); rest(x); tia.start(); } return; }
    if (!x.go && home && x.hurry) return roll(x, k.GO);
    if (!x.go && home && t >= k.hold - .4) { x.go = true; if (x.held) clock = S.add(k.score, k.hold, 1e9); else if (clock) S.add(k.score, k.hold, 1e9, clock.t0); }
    if (!x.go && t >= k.hold) {   /* wait here: the disc turns, her heart beats, the piano keeps its figure going, quietly */
      const p = x.held; x.held += dt; t = k.hold; if (Math.floor(x.held / .3) > Math.floor(p / .3)) S.one('note', ['A4', 'D5', 'A4', 'E5', 'A4', 'F5', 'A4', 'E5'][tick++ % 8], tick % 2 ? .30 : .40, tick % 2 ? -.15 : .2, 2); if (Math.floor(x.held / .9) > Math.floor(p / .9)) S.one('thump', .45); if (Math.floor(x.held / 3.6) > Math.floor(p / 3.6)) S.one('note', 'D2', .5, -.1, 5);
      if (x.held > GIVE_UP) return lose(x); return set(x, t, dt);
    }
    t += dt; if (clock) { const a = clock(); if (Math.abs(a - t) > .08) t = Math.max(x.T, a); else t += (a - t) * .06; } if (t < 0) return; set(x, Math.max(x.T, t), dt); if (t >= fin) { cancelAnimationFrame(x.raf); on = null; tia.film(null); rest(x); tia.start(); } };
  x.raf = requestAnimationFrame(step);
}
/* a tap hurries her straight to the last part; once she's landed, the screen is live */
phone.addEventListener('pointerdown', e => { if (!on) return; const x = on; if (x.lost ? x.L < DOWN : x.T < x.take.GO) { e.stopPropagation(); e.preventDefault(); skip = true; if (x.lost) x.L = DOWN; else if (x.go || x.t >= x.answers) roll(x, x.take.GO); else if (x.held) lose(x); else x.hurry = true; } else if ((x.lost ? x.L > DOWN + SINK : x.T > x.take.end) && e.target.closest('button,#her')) { stop(); } }, true);
let skip = false; phone.addEventListener('click', e => { if (skip) { skip = false; e.stopPropagation(); e.preventDefault(); } }, true); phone.addEventListener('pointerup', e => { if (skip) e.stopPropagation(); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

/* ── the panel ── */
const panel = $('#panel'); const row = q => q.map(([k, t]) => `<button data-take="${k}" id="take-${k}" aria-pressed="false"><b>${t.name}</b><span>${t.line}</span><i aria-hidden="true"></i></button>`).join('');
$('#takes').innerHTML = row(Object.entries(TAKES).slice(0, 1)); $('#first3').innerHTML = row(Object.entries(TAKES).slice(1));
panel.addEventListener('click', e => { const b = e.target.closest('[data-take]'); if (b) { panel.classList.remove('open'); play(b.dataset.take); } });
$('#mac').addEventListener('change', e => { how = e.target.value; panel.classList.remove('open'); play('both'); });
$('#old').addEventListener('click', () => { stop(); panel.classList.remove('open'); document.querySelectorAll('[data-take]').forEach(b => b.setAttribute('aria-pressed', 'false')); phone.classList.remove('taken'); P.play('first'); });
$('#sound').addEventListener('change', e => { S.on = e.target.checked; if (!S.on) S.stop(); const b = $('#soundbox'); if (b.checked !== S.on) b.click(); });
$('#again').addEventListener('click', () => panel.classList.toggle('open'));
S.prime();
window.__takes = { HUSHED, setAlone, lose, cur: () => on, TAKES, begin, play, stop, set, step(T, dt = .033) { while (on.T < T - 1e-6) set(on, Math.min(T, on.T + dt), dt); } };
})();
