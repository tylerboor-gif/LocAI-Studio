// ── firstLight/player.ts (v6.9 session 4, Gates A2, A3) — First Light's clock, sound and end ───────────────────────────
// Steps the film on the display's frames and leans it towards the music's own time (following the audio clock exactly, which
// moves in blocks, made motion stutter: Rev 8). The music is one rendered piece on Web Audio. Her line at the end is said
// live by LocAI Voice when her Pocket voice is ready, with the music leaning back under it; otherwise the recording of her
// voice plays. The picture lets go of the graphics memory once it has dissolved onto her stage; the last chord rings on.
import { FIRST_LIGHT_AUDIO, Score, T_END, T_IGNITE, T_SWEEP, T_VOICE, type RenderedScore, type Soundtrack } from '../../utils/firstLightScore';
import { nextWelcomeLine, noteWelcomeLine, RECORDED_LINE, WELCOME_LINES } from '../../utils/firstLightLines';
import type { FirstLightVoice } from '../../utils/firstLight';
import type { FilmLanding, FirstLightFilm } from './film';

/** How long the film takes to dissolve into her stage, and how long before that the stage starts drawing under it. */
export const DISSOLVE_S = 0.9, UNCOVER_LEAD_S = 1.6;
/** A skip: the film's last frame and its music go in this long. */
export const SKIP_S = 0.7;
/** How long before her line is due she is asked whether her voice is ready. */
const ASK_LEAD_S = 3;
/** How long her line may take, when LocAI Voice never says that it ended. */
const LINE_LIMIT_MS = 14_000;
export interface PlayerHooks {
  /** The piece being prepared, 0 to 1. */ tuning(p: number): void;
  sound(on: boolean): void; paused(p: boolean): void; caption(line: string | null): void;
  /** Her stage may draw again. */ uncover(): void; /** The film starts to dissolve. */ land(): void; /** It is over. */ end(): void;
  landing(): FilmLanding | null; voice(): FirstLightVoice | null;
}
export interface FirstLightPlayer {
  /** Prepare the piece ahead of time. */ tune(s: Soundtrack): Promise<void>;
  /** Start. Call it in his click: the sound is allowed by it. */ begin(sound: boolean): Promise<void>;
  pause(p: boolean): void; paused(): boolean; setSound(on: boolean): Promise<void>; skip(): void; setDark(dark: boolean): void; resize(): void; destroy(): void;
  time(): number;
}
type Timers = { frame(f: (now: number) => void): number; cancel(id: number): void; now(): number };
const browser: Timers = { frame: f => requestAnimationFrame(f), cancel: id => cancelAnimationFrame(id), now: () => performance.now() };

export function createFirstLightPlayer(film: FirstLightFilm, hooks: PlayerHooks, clock: Timers = browser): FirstLightPlayer {
  let picture: FirstLightFilm | null = film, piece: RenderedScore | null = null, name: Soundtrack = 'flutter', dead = false, going = false, held = false, soundOn = false;
  let T = 0, raf = 0, last = 0, slow = 0, cap = 1.5, uncovered = false, landed = 0, spoke = false, lineDone = false, landingAt = -1e9, canSay: Promise<boolean> | null = null;
  let ac: AudioContext | null = null, src: AudioBufferSourceNode | null = null, gain: GainNode | null = null, t0 = 0, asked = 0, clip: Promise<AudioBuffer | null> | null = null, clipSrc: AudioBufferSourceNode | null = null, talking: FirstLightVoice | null = null;

  /* ── sound ── */
  const context = (): AudioContext | null => {
    if (ac) return ac;
    const C = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    try { ac = C ? new C() : null; } catch { ac = null; }
    return ac;
  };
  const recording = () => (clip ??= (async () => { try { const c = context(); if (!c) return null; const r = await fetch(`${FIRST_LIGHT_AUDIO}/voice.mp3`); return r.ok ? await c.decodeAudioData(await r.arrayBuffer()) : null; } catch { return null; } })());
  const quiet = (n: AudioBufferSourceNode | null) => { try { n?.stop(); n?.disconnect(); } catch { /* already over */ } };
  const silence = () => { quiet(src); src = null; };
  const level = () => (piece ? piece.gain * 0.9 : 0);
  /** The music under her line: down to half as she starts, most of the way back when she has finished. */
  const lean = (k: number, over: number) => { if (!ac || !gain) return; const n = ac.currentTime; gain.gain.cancelScheduledValues(n); gain.gain.setValueAtTime(gain.gain.value, n); gain.gain.linearRampToValueAtTime(level() * k, n + over); };
  const prepare = (s: Soundtrack) => Score.render(s, p => { if (!dead && name === s) hooks.tuning(p); });
  const cannot = () => { if (!dead) { soundOn = false; hooks.sound(false); hooks.tuning(1); } };   // no piece: the film plays silent
  /** Starts the piece at the film's time. */
  async function play(): Promise<void> {
    const mine = ++asked;
    try { piece = await prepare(name); } catch { if (mine === asked) cannot(); return; }
    if (dead || mine !== asked || !soundOn) return;
    const c = context(); if (!c) { soundOn = false; hooks.sound(false); return; }
    await c.resume().catch(() => undefined);
    if (dead || mine !== asked || !soundOn) return;
    silence();
    const now = c.currentTime, when = now + 0.06, at = Math.max(0, T); gain = c.createGain(); src = c.createBufferSource(); src.buffer = piece.buffer; src.connect(gain); gain.connect(c.destination);
    gain.gain.setValueAtTime(0.0001, now); gain.gain.linearRampToValueAtTime(level() * (spoke && !lineDone ? 0.5 : 1), when + 0.03);
    if (at < piece.buffer.duration - 0.05) src.start(when, at);
    t0 = when - at; if (held) void c.suspend();
  }
  const heardAt = (): number | null => (src && ac && ac.state === 'running' ? ac.currentTime - t0 - (ac.outputLatency || 0) : null);

  /* ── her line ── */
  /** Whether her own voice can say it: asked while the last chord rings, so that the line starts on time, and once more when it
   *  is due if she was not ready yet. */
  const ask = (ms: number) => { const v = hooks.voice(); return v && !v.live() ? within(v.ready(), ms, false) : Promise.resolve(false); };
  async function welcome(): Promise<void> {
    spoke = true;
    const v = hooks.voice();
    // when her voice is not ready the recording of it plays: a line is never started that cannot be finished in her voice
    if ((await canSay || await ask(700)) && v && !dead && soundOn) {
      const i = nextWelcomeLine({ allWarm: v.allWarm() }); noteWelcomeLine(i);
      hooks.caption(WELCOME_LINES[i]!); lean(0.5, 0.3); talking = v;
      const heard = await within(v.say(WELCOME_LINES[i]!), LINE_LIMIT_MS, true); talking = null;
      if (heard || dead || !soundOn) return finished();
    }
    const b = await recording();
    if (dead || !soundOn || !b || !ac) return finished();
    noteWelcomeLine(RECORDED_LINE); hooks.caption(WELCOME_LINES[RECORDED_LINE]!); lean(0.5, 0.2);
    clipSrc = ac.createBufferSource(); clipSrc.buffer = b; clipSrc.connect(ac.destination); clipSrc.onended = finished; clipSrc.start();
  }
  const finished = () => { if (lineDone) return; lineDone = true; talking = null; lean(0.85, 1.1); if (!dead) setTimeout(() => { if (!dead) hooks.caption(null); }, 1600); };
  const hush = () => { talking?.stop(); talking = null; if (clipSrc) { clipSrc.onended = null; quiet(clipSrc); clipSrc = null; } };

  /* ── the picture ── */
  /** Where her stage is, until she is on it; after that only when the window changes. */
  const measure = () => { if (!picture || T - landingAt < 0.25 || (T > T_IGNITE && landingAt >= 0)) return; landingAt = T; picture.setLanding(hooks.landing()); };
  function advance(dtMs: number): void {
    let dt = Math.min(0.05, Math.max(0, dtMs / 1000)); const a = heardAt();
    if (a != null) {
      const d = a - T;
      if (d < -0.4) { picture?.seek(Math.max(0, a)); T = Math.max(0, a); if (picture) picture.setMusic(Score.events(name)); dt = 0; }
      else if (d > 0.25) { while (picture && T + 1 / 30 < a) { picture.step(1 / 30); T += 1 / 30; } dt = Math.max(0, a - T); }
      else { dt = Math.min(0.12, Math.max(0, dtMs / 1000)); dt = Math.max(0, dt + Math.min(0.25 * dt, Math.max(-0.25 * dt, (d - dt) * 0.1))); }
    }
    if (dt > 0) { picture?.step(dt); T += dt; }
  }
  function letGo(): void { picture?.destroy(); picture = null; }
  function frame(now: number): void {
    if (dead) return; raf = clock.frame(frame);
    const ms = now - last; last = now;
    if (!going || held) return;
    advance(ms); measure();
    if (!uncovered && T >= T_SWEEP - UNCOVER_LEAD_S) { uncovered = true; hooks.uncover(); }
    if (!landed && T >= T_SWEEP) { landed = T; hooks.land(); }
    if (picture) { if (landed && T > landed + DISSOLVE_S) letGo(); else picture.draw(); }
    if (!canSay && soundOn && T >= T_VOICE - ASK_LEAD_S) canSay = ask(ASK_LEAD_S * 1000);
    if (!spoke && soundOn && T >= T_VOICE - 0.25) void welcome();
    if (T >= T_END && (!spoke || lineDone || !soundOn)) return finish();
    // a display that cannot keep up gets a smaller picture, never a slower one
    if (picture && ms < 250) { slow = ms > 24 ? slow + ms : Math.max(0, slow - ms * 0.5); if (slow > 2000 && cap > 1) { slow = 0; cap = cap > 1.25 ? 1.25 : 1; picture.resize(cap); } }
  }
  function finish(): void { if (dead) return; quietDown(1.4); letGo(); hooks.end(); }
  /** No more frames, no more of her line; the music fades over `fade` seconds and everything prepared is let go. */
  function quietDown(fade: number): void {
    dead = true; asked++; clock.cancel(raf); hush();
    const c = ac, g = gain; ac = null;
    if (c && g && c.state === 'running' && fade > 0) { const n = c.currentTime; try { g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0.0001, n + fade); } catch { /* it just stops */ } }
    setTimeout(() => { quiet(src); void c?.close().catch(() => undefined); }, c ? fade * 1000 + 60 : 0);
    Score.release();
  }

  const player: FirstLightPlayer = {
    async tune(s) {
      name = s; picture?.setMusic(Score.events(s));
      if (soundOn && going) return play();
      try { await prepare(s); } catch { if (!dead && name === s) hooks.tuning(1); }
    },
    async begin(sound) {
      if (going || dead) return; soundOn = sound; hooks.sound(sound);
      if (sound) { void context()?.resume().catch(() => undefined); void recording(); }   // in his click
      // the piece is ready before the first frame: the film and the music start together
      if (sound) { let s: Soundtrack; do { s = name; try { await prepare(s); } catch { cannot(); } } while (!dead && s !== name); }   // he may choose the other piece meanwhile
      if (dead) return;
      picture?.setLanding(hooks.landing()); picture?.seek(0); picture?.setMusic(Score.events(name)); T = 0; going = true; last = clock.now(); raf = clock.frame(frame);
      if (soundOn) await play();
    },
    /** Also before the first frame (he went to another tab while the piece was prepared): then it starts standing still. */
    pause(p) { if (dead || p === held || landed) return; held = p; last = clock.now(); if (ac && going) void (p ? ac.suspend() : ac.resume()).catch(() => undefined); hooks.paused(p); },
    paused: () => held,
    async setSound(on) { if (dead || on === soundOn) return; soundOn = on; hooks.sound(on); if (!on) { asked++; silence(); hush(); if (spoke) finished(); return; } void context()?.resume().catch(() => undefined); void recording(); if (going) await play(); },
    /** Straight to her stage: the music fades and she does not speak. */
    skip() { if (dead) return; hooks.uncover(); if (!landed) hooks.land(); quietDown(SKIP_S); setTimeout(() => { letGo(); hooks.end(); }, SKIP_S * 1000); },
    setDark(d) { picture?.setDark(d); }, resize() { picture?.resize(cap); landingAt = -1e9; }, destroy() { if (!dead) quietDown(0); letGo(); }, time: () => T,
  };
  return player;
}
/** The answer, or `late` when it has not come in time; a failure is false. */
const within = (p: Promise<boolean>, ms: number, late: boolean): Promise<boolean> => new Promise(res => { const t = setTimeout(() => res(late), ms); p.then(v => { clearTimeout(t); res(v); }, () => { clearTimeout(t); res(false); }); });
