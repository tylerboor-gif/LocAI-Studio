// ── pocket/firstLightSound.ts (v6.9 session 4, Gate B2) — what First Light sounds like on the phone ──
//
// A recorded grand, one low thump, moving air, and her own recorded voice (the approved design's sound.js; no synth tones). Its score is written in film time (firstLight.ts), so it
// can begin at any moment of the film: iOS lets a page make sound only from a tap, and his may come late. `unlock` is what such a tap calls, and everything iOS asks for
// happens in it, before anything is waited for. A recording that did not come is one note fewer, never a stopped film.
import { FIRST_LIGHT_PATH } from '../../scripts/remote/first-light-files.mjs';
import { BUILT_IN, type Welcome } from './welcomeClips';

/** [film time, instrument, ...what it takes] */
export type Score = ReadonlyArray<readonly [number, 'note' | 'thump' | 'air' | 'hush' | 'click' | 'voice', ...unknown[]]>;
export interface FilmClock { (): number; /** the context's own time at film time 0 */ zero: number }
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'C#5' as its key on the piano. Pure. */
export function midi(n: string | number): number { if (typeof n === 'number') return n; const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return m ? 12 * (+m[3]! + 1) + NOTE[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : 60; }
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), layerOf = (v: number) => (v < .42 ? 4 : 8), sampled = (m: number) => clamp(21 + 3 * Math.round((m - 21) / 3), 24, 99);
/** The recordings a score needs: every third key is recorded, softly and firmly. Pure. */
export const samplesOf = (...scores: Score[]): string[] => [...new Set(scores.flat().filter(e => e[1] === 'note').map(e => `${sampled(midi(e[2] as string))}_${layerOf((e[3] as number | undefined) ?? .5)}`))];

interface Sample { b: AudioBuffer; /** where the note begins in it */ on: number; peak: number; gain: number }
/** The instruments on one context. */
function desk(ac: AudioContext, bank: Map<string, Sample>, voice: () => AudioBuffer | null) {
  const out = ac.createGain(), press = ac.createDynamicsCompressor(), room = ac.createConvolver(), wet = ac.createGain(), music = ac.createGain(), soft = ac.createWaveShaper(), pre = ac.createGain(), live = new Set<AudioScheduledSourceNode>();
  press.threshold.value = -12; press.ratio.value = 4; press.attack.value = .004; press.release.value = .2; out.gain.value = .62;
  // Loud peaks are rounded off, never cut.
  const curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 4096 * 2 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .34 * Math.tanh((a - .6) / .34)); } soft.curve = curve; pre.gain.value = .5; out.connect(press).connect(pre).connect(soft).connect(ac.destination);
  const len = ac.sampleRate * 2.6 | 0, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (.7 - .55 * t); d[i] = lp * Math.pow(1 - t, 3); } } room.buffer = ir;
  wet.gain.value = .32; music.connect(out); music.connect(room); room.connect(wet).connect(out);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const track = (n: AudioScheduledSourceNode, a: number, z: number, from?: number) => { live.add(n); n.onended = () => live.delete(n); if (from == null) n.start(a); else (n as AudioBufferSourceNode).start(a, from); n.stop(z); };
  const I = {
    note(t: number, n: string, v = .5, pan = 0, dur = 3.4) { const m = midi(n), m0 = sampled(m), q = bank.get(`${m0}_${layerOf(v)}`) ?? bank.get(`${m0}_8`) ?? bank.get(`${m0}_4`); if (!q) return; const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = q.b; s.playbackRate.value = Math.pow(2, (m - m0) / 12); g.gain.setValueAtTime(Math.pow(v, 1.5) * .8 * q.gain, t); g.gain.setTargetAtTime(0, t + dur, .3); p.pan.value = pan; s.connect(g).connect(p).connect(music); track(s, t, t + dur + 1.6, q.on); },
    thump(t: number, v = 1) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(82, t); o.frequency.exponentialRampToValueAtTime(36, t + .16); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7 * v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(out); track(o, t, t + .6); I.air(t, .12, 'lowpass', 500, 120, .22 * v, .05); },
    air(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, v: number, rise = .6, q = .8) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * rise); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b).connect(g).connect(music); track(s, t, t + dur + .05); },
    hush(t: number, d: number) { for (const [g, v] of [[music, 1], [wet, .32]] as const) { g.gain.setTargetAtTime(.0001, t, .035); g.gain.setValueAtTime(v, t + d - .005); } },
    click(t: number, v = 1) { I.air(t, .03, 'bandpass', 2600, 2300, .7 * v, .1, 2.5); I.air(t + .085, .04, 'bandpass', 1300, 1100, .6 * v, .1, 2.5); },
    /** Her line, over a piano that leans back for as long as it lasts. `from`: seconds of it that are past already. */
    voice(t: number, from = 0) { const b = voice(); if (!b || from >= b.duration) return; const s = ac.createBufferSource(), g = ac.createGain(), w = ac.createGain(); s.buffer = b; g.gain.value = 1.5; s.connect(g).connect(out); w.gain.value = .12; g.connect(w).connect(room); track(s, t, t + b.duration - from + .05, from); music.gain.setTargetAtTime(.5, t + .1, .25); music.gain.setTargetAtTime(1, t + b.duration - from - .1, .5); },
  };
  return { I: I as unknown as Record<string, (t: number, ...a: unknown[]) => void>, stop() { for (const n of live) try { n.stop(); } catch { /* already over */ } live.clear(); }, fade(x: number) { out.gain.setTargetAtTime(.0001, ac.currentTime, x); } };
}

export interface FilmSound {
  /** Inside a tap, and all of it at once: iOS lets the page be heard from now on. Again is harmless. */ unlock(): void;
  /** he tapped, so there is to be sound */ wanted(): boolean; /** it can be heard now */ running(): boolean; /** resolves once what the film needs is there, or did not come */ ready(): Promise<void>;
  /** The score from film time `from`; what comes back tells film time by the sound's own clock. */ play(score: Score, from?: number, to?: number): FilmClock | null;
  /** More of it, on the same clock, or on a new one that is at `from` now. */ add(score: Score, from: number, to: number, zero?: number): FilmClock | null;
  one(kind: 'note' | 'thump', ...a: unknown[]): void; stop(): void;
  /** how long her line is, once it is known; how loud she is `x` seconds into it, 0 to 1 */ spoken(): number | null; mouth(x: number): number; /** his clip could not be read, so the built-in line is what is heard */ fellBack(): boolean;
  /** The film is over. `now`: he is about to talk to her, so not a tail of it is left. */ close(now?: boolean): void;
}
export interface FilmSoundOptions { scores: Score[]; welcome: Promise<Welcome>; /* tests */ AudioContext?: typeof AudioContext; f?: typeof fetch }
export function createFilmSound(o: FilmSoundOptions): FilmSound {
  const Ctx = o.AudioContext ?? globalThis.AudioContext, f: typeof fetch = o.f ?? ((...a) => fetch(...a)), bank = new Map<string, Sample>();
  let ac: AudioContext | null = null, on: ReturnType<typeof desk> | null = null, said: AudioBuffer | null = null, loud: number[] | null = null, loading: Promise<void> | null = null, over = false, fell = false;
  const get = async (name: string) => { const r = await f(`${FIRST_LIGHT_PATH}${name}.mp3`); if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); };
  // Asked for at once and kept packed; unpacked only once he wants to hear it, for that takes some 50 MB of a phone.
  const packed = new Map(samplesOf(...o.scores).map(k => [k, get(k).catch(() => null)]));
  const session = (type: string, only?: string) => { const a = (navigator as { audioSession?: { type: string } }).audioSession; if (a && (!only || a.type === only)) try { a.type = type; } catch { /* an older iOS */ } };
  async function load(c: AudioContext) {
    const peaks: Record<string, number[]> = { 4: [], 8: [] };
    const speak = async () => { const w = await o.welcome; try { said = await c.decodeAudioData((await w.bytes()).slice(0)); } catch { try { said = await c.decodeAudioData((await get('voice')).slice(0)); fell = true; } catch { return; /* her words are shown, and not heard */ } } const d = said.getChannelData(0), n = Math.max(1, said.sampleRate / 50 | 0), env: number[] = []; let m = 0; for (let i = 0; i < d.length; i += n) { let s = 0; for (let j = i; j < Math.min(d.length, i + n); j++) s += d[j]! * d[j]!; const v = Math.sqrt(s / n); env.push(v); m = Math.max(m, v); } loud = env.map(v => Math.min(1, v / (m || 1) * 1.3)); };
    await Promise.all([speak(), ...[...packed].map(async ([k, bytes]) => {
      try { const p = await bytes; if (!p) return; const b = await c.decodeAudioData(p.slice(0)), d = b.getChannelData(0); let peak = 0, at = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); while (at < d.length && Math.abs(d[at]!) < peak * .015) at++; bank.set(k, { b, peak, on: Math.max(0, at / b.sampleRate - .0015), gain: 1 }); peaks[k.split('_')[1]!]!.push(peak); } catch { /* she plays without that note */ }
    })]);
    for (const l of ['4', '8']) { const a = peaks[l]!.sort((x, y) => x - y), gain = .72 / (a[a.length >> 1] || 1); for (const [k, s] of bank) if (k.endsWith(`_${l}`)) s.gain = gain; }
  }
  const clockOf = (zero: number): FilmClock => { const c = ac!; return Object.assign(() => c.currentTime - zero, { zero }); };
  const put = (score: Score, from: number, to: number, zero: number) => { for (const [t, kind, ...a] of score) if (t >= from && t < to) on!.I[kind]!(zero + t, ...a); };
  const S: FilmSound = {
    unlock() {
      if (over) return;
      try {
        session('playback');   // heard with the ring switch on silent too, as a film is
        if (!ac) { if (!Ctx) return; ac = new Ctx(); }   // the device's own rate: iOS crackles at any other
        void ac.resume().catch(() => undefined);   // also when it says it runs: iOS has a state between, after a call
        const b = ac.createBufferSource(); b.buffer = ac.createBuffer(1, 1, ac.sampleRate); b.connect(ac.destination); b.start();   // older iOS counts it as begun only when something plays in the tap
        loading ??= load(ac).catch(() => undefined);
      } catch { ac = null; /* the film goes on, silent */ }
    },
    wanted: () => ac !== null, running: () => ac?.state === 'running', ready: () => loading ?? Promise.resolve(),
    play(score, from = 0, to = 1e9) {
      S.stop(); if (!ac || ac.state !== 'running') return null; on = desk(ac, bank, () => said);
      const zero = ac.currentTime + .06 - from; put(score, from - .01, to, zero);
      const line = score.find(e => e[1] === 'voice'); if (line && line[0] < from - .01) on.I['voice']!(ac.currentTime + .06, from - line[0]);   // he turned the sound on while she says it
      return clockOf(zero);
    },
    add(score, from, to, zero) { if (!on || !ac) return null; const z = zero ?? ac.currentTime + .06 - from; put(score, from, to, z); return clockOf(z); },
    one(kind, ...a) { if (on && ac) on.I[kind]!(ac.currentTime + .03, ...a); },
    stop() { const d = on; on = null; if (d) { d.fade(.05); setTimeout(() => d.stop(), 350); } },
    spoken: () => said?.duration ?? null, fellBack: () => fell,
    mouth: x => (loud ? loud[Math.max(0, x * 50 | 0)] ?? 0 : 0),
    close(now = false) {
      over = true; const c = ac, d = on; on = null; ac = null; session('auto', 'playback');   // what talking to her sets (sound.ts) is never touched
      bank.clear(); packed.clear(); if (!c) return;
      if (now) { d?.stop(); void c.close().catch(() => undefined); } else { d?.fade(.45); setTimeout(() => { d?.stop(); void c.close().catch(() => undefined); }, 2200); }
      S.close = again => { if (again && c.state !== 'closed') void c.close().catch(() => undefined); };
    },
  };
  return S;
}
/** How loud her built-in line is where nothing is heard: she speaks it without a sound. Pure. */
export const silentMouth = (x: number): number => (BUILT_IN.said.some(([a, b]) => x > a && x < b) ? .4 + .5 * Math.abs(Math.sin(x * 17)) : 0);
