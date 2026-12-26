/* The sound of the three takes: a recorded grand (Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0, the notes First
 * Light Rev 8 uses), one low thump, moving air, and her own recorded Azelma line from Rev 8. No synth tones.
 * The files load behind the page. Nothing plays until they're ready or 2.5 seconds have gone by. */
(function () {
'use strict';
const KEYS = '24_8 27_8 30_8 33_8 36_4 36_8 39_4 39_8 42_4 42_8 45_4 45_8 48_4 48_8 51_4 51_8 54_4 54_8 57_4 57_8 60_4 60_8 63_4 63_8 66_4 66_8 69_4 69_8 72_4 72_8 75_4 75_8 78_4 78_8 81_4 81_8 84_4 84_8 87_4 87_8 90_4 90_8 93_4 93_8 96_4 99_4'.split(' ');
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => { if (typeof n === 'number') return n; const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* Wire the instruments to any audio context, so the same code plays live and renders to a file for checking. */
function desk(ac, bank) {
  const out = ac.createGain(), cp = ac.createDynamicsCompressor(), room = ac.createConvolver(), wet = ac.createGain(), music = ac.createGain(), live = new Set();
  cp.threshold.value = -12; cp.ratio.value = 4; cp.attack.value = .004; cp.release.value = .2; out.gain.value = .62;
  /* loud peaks are rounded off, never cut */
  const soft = ac.createWaveShaper(), pre = ac.createGain(), cv = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 4096 * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .6 ? a : .6 + .34 * Math.tanh((a - .6) / .34)); } soft.curve = cv; pre.gain.value = .5; out.connect(cp).connect(pre).connect(soft).connect(ac.destination);
  const len = ac.sampleRate * 2.6 | 0, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.7 - .55 * t); d[i] = lp * Math.pow(1 - t, 3); } } room.buffer = ir;
  wet.gain.value = .32; music.connect(out); music.connect(room); room.connect(wet).connect(out);
  const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const track = (n, a, z, off) => { live.add(n); n.onended = () => live.delete(n); off == null ? n.start(a) : n.start(a, off); n.stop(z); };
  const I = {
    note(t, n, v = .5, pan = 0, dur = 3.4) { const m = midi(n), ly = v < .42 ? 4 : 8, m0 = clamp(21 + 3 * Math.round((m - 21) / 3), 24, 99), q = bank.get(m0 + '_' + ly) || bank.get(m0 + '_8') || bank.get(m0 + '_4'); if (!q) return; const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = q.b; s.playbackRate.value = Math.pow(2, (m - m0) / 12); const a = Math.pow(v, 1.5) * .8 * q.g; g.gain.setValueAtTime(a, t); g.gain.setTargetAtTime(0, t + dur, .3); p.pan.value = pan; s.connect(g).connect(p).connect(music); track(s, t, t + dur + 1.6, q.on); },
    thump(t, v = 1) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(36, t + .16); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7 * v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(out); track(o, t, t + .6); I.air(t, .12, 'lowpass', 500, 120, .22 * v, .05); },
    air(t, dur, type, f0, f1, v, rise = .6, q = .8, pan = 0) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * rise); g.gain.exponentialRampToValueAtTime(.0001, t + dur); p.pan.value = pan; s.connect(b).connect(g).connect(p).connect(music); track(s, t, t + dur + .05); },
    hush(t, d) { const t1 = t + d; for (const [g, v] of [[music, 1], [wet, .32]]) { g.gain.setTargetAtTime(.0001, t, .035); g.gain.setValueAtTime(v, t1 - .005); } },
    click(t, v = 1) { I.air(t, .03, 'bandpass', 2600, 2300, .7 * v, .1, 2.5); I.air(t + .085, .04, 'bandpass', 1300, 1100, .6 * v, .1, 2.5); },
    voice(t) { const q = bank.get('voice'); if (!q) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = q.b; g.gain.value = 1.5; s.connect(g).connect(out); const w = ac.createGain(); w.gain.value = .12; g.connect(w).connect(room); track(s, t, t + q.b.duration + .05, 0); music.gain.setTargetAtTime(.5, t + .1, .25); music.gain.setTargetAtTime(1, t + 3.6, .5); },
  };
  return { I, stop() { for (const n of live) try { n.stop(); } catch { /* already over */ } live.clear(); }, fade(x = .08) { out.gain.setTargetAtTime(.0001, ac.currentTime, x); setTimeout(() => this.stop(), x * 7000); } };
}
async function load(ac) {
  const bank = new Map(), pk = { 4: [], 8: [] };
  await Promise.all([...KEYS, 'voice'].map(async k => { try { const r = await fetch(`audio/${k}.mp3`); if (!r.ok) return; const b = await ac.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); if (k === 'voice') return void bank.set(k, { b }); let on = 0; while (on < d.length && Math.abs(d[on]) < p * .015) on++; bank.set(k, { b, p, on: Math.max(0, on / b.sampleRate - .0015) }); pk[k.split('_')[1]].push(p); } catch { /* she plays without that note */ } }));
  for (const v of [4, 8]) { const a = pk[v].sort((x, y) => x - y), g = .72 / (a[a.length >> 1] || 1); for (const [k, q] of bank) if (k.endsWith('_' + v)) q.g = g; }
  return bank;
}
let ac = null, bank = new Map(), ready = null, desk1 = null;
const S = window.SOUND = {
  on: true, midi, desk, load,
  prime() { if (ready) return ready; try { ac = new (window.AudioContext || window.webkitAudioContext)(); if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { return ready = Promise.resolve(); } return ready = load(ac).then(b => { bank = b; }); },
  /* call from a tap */
  async open() { S.prime(); if (!ac) return; ac.resume?.().catch(() => {}); await Promise.race([ready, new Promise(r => setTimeout(r, 2500))]); },
  /* start a score at film time `from`; returns the audio clock's idea of film time */
  play(score, from = 0, to = 1e9) { S.stop(); if (!ac || ac.state !== 'running' || !S.on) return null; desk1 = desk(ac, bank); const t0 = ac.currentTime + .06 - from; S.add(score, from - .01, to, t0); const clock = () => ac.currentTime - t0; clock.t0 = t0; return clock; },
  /* the rest of a score, once it's known when it can go. With no t0 it starts now and gives back a new clock */
  add(score, from, to, t0) { if (!desk1 || !ac) return null; const z = t0 ?? ac.currentTime + .06 - from; for (const [t, k, ...a] of score) if (t >= from && t < to) desk1.I[k](z + t, ...a); const clock = () => ac.currentTime - z; clock.t0 = z; return clock; },
  one(k, ...a) { if (desk1 && ac) desk1.I[k](ac.currentTime + .03, ...a); },
  stop() { desk1?.fade(.05); desk1 = null; },
  /* how loud her voice is `x` seconds into the line, 0 to 1, from the recording itself */
  mouth(x) { const q = bank.get('voice'); if (!q) return x > .44 && x < 1.5 || x > 2.26 && x < 3.33 ? .4 + .5 * Math.abs(Math.sin(x * 17)) : 0; if (!q.env) { const d = q.b.getChannelData(0), n = q.b.sampleRate / 50 | 0; q.env = []; let m = 0; for (let i = 0; i < d.length; i += n) { let s = 0; for (let j = i; j < Math.min(d.length, i + n); j++) s += d[j] * d[j]; q.env.push(Math.sqrt(s / n)); m = Math.max(m, q.env[q.env.length - 1]); } q.env = q.env.map(v => Math.min(1, v / m * 1.3)); } return q.env[Math.max(0, x * 50 | 0)] || 0; },
};
})();
