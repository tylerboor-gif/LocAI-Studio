// ── firstLight.ts (v6.9 session 4, Gate A2) — whether First Light plays, and who waits for it ───────────────────────────
// First Light is the film LocAI opens with. The film itself (components/FirstLightOverlay.tsx and what it loads) is a file
// of its own that is read only when it plays; this is the small part the rest of LocAI knows:
//   · it plays by itself once a day, on the first fresh open; a reload in the same tab goes back to where he was;
//   · with Reduce Motion or her Calm motion on, it does not play by itself; Replay plays it whenever he asks;
//   · as he enters, her voice, LocAI Senses and her model start warming (TaiAppHost.tsx, the one warm walk);
//   · while it plays, nothing else of hers speaks by itself (standing/live.ts; a timer still chimes), and her stage under it rests;
//   · as it gives way to her stage, LocAI's version in the top bar shimmers once (VersionBadge.tsx; v6.9 s7).
import { localDateKey } from './welcomeLines';
import type { Soundtrack } from './firstLightScore';

export const FIRST_LIGHT_DAY_KEY = 'locai:first-light:day:v1';
const SCORE_KEY = 'locai:first-light:score:v1', CALM_KEY = 'locai:first-light:calm:v1';

/** `gate`: the black page with Enter LocAI. `film`: playing. `landed`: dissolved onto her stage; the last chord and her line. */
export type FirstLightPhase = 'off' | 'gate' | 'film' | 'landed';
export interface FirstLightState { phase: FirstLightPhase; /** He pressed Replay. */ manual: boolean; /** The film hides her stage. */ covers: boolean; /** Counts plays, so a replay starts afresh. */ run: number; /** Counts films that gave way to her stage (a black page passed without one is none). */ settled: number }
let state: FirstLightState = { phase: 'off', manual: false, covers: false, run: 0, settled: 0 };
const listeners = new Set<() => void>();
const set = (p: Partial<FirstLightState>) => { state = { ...state, ...p }; for (const f of [...listeners]) f(); };
export const firstLight = (): FirstLightState => state;
export const subscribeFirstLight = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

const read = (k: string) => { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } };
const write = (k: string, v: string) => { try { globalThis.localStorage?.setItem(k, v); } catch { /* private window: this run only */ } };

/** The piece he chose: Flutter unless he chose the organ. */
export const loadSoundtrack = (): Soundtrack => (read(SCORE_KEY) === 'organ' ? 'organ' : 'flutter');
export const saveSoundtrack = (s: Soundtrack) => write(SCORE_KEY, s);

/** He wants little motion: Reduce Motion, or her Calm motion as last known. */
export const littleMotion = (): boolean => reducedMotion() || read(CALM_KEY) === '1';
const reducedMotion = () => { try { return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true; } catch { return false; } };
/** Her Calm motion setting is kept with her look in the launcher, which answers after the page is up; the last known value is kept here. */
export function noteCalmMotion(calm: boolean): void {
  if ((read(CALM_KEY) === '1') !== calm) write(CALM_KEY, calm ? '1' : '0');
  if (calm && state.phase === 'gate' && !state.manual) endFirstLight();
}
/** Whether it plays by itself now: a fresh open, not played today, and motion wanted. */
export const firstLightDue = (o: { fresh: boolean; now?: Date }): boolean =>
  o.fresh && read(FIRST_LIGHT_DAY_KEY) !== localDateKey(o.now ?? new Date()) && !littleMotion();

/** Show it: the day's own, at the black page; or a replay, which starts at once (his click is what lets the sound start). */
export function openFirstLight(manual: boolean): void { set({ phase: manual ? 'film' : 'gate', manual, covers: true, run: state.run + 1 }); if (manual) entered(); }
/** He entered, with or without sound: today's is played. */
export function enterFirstLight(now = new Date()): void { write(FIRST_LIGHT_DAY_KEY, localDateKey(now)); set({ phase: 'film' }); entered(); }
/** The film is about to end: her stage under it draws again, ready to be seen. */
export const uncoverFirstLight = (): void => { if (state.covers) set({ covers: false }); };
export const landFirstLight = (): void => { if (state.phase === 'film') set({ phase: 'landed', covers: false, settled: state.settled + 1 }); };
/** Over, skipped, or it cannot be drawn here. At the black page that counts as today's too. */
export function endFirstLight(now = new Date()): void {
  if (state.phase === 'off') return;
  if (state.phase === 'gate') write(FIRST_LIGHT_DAY_KEY, localDateKey(now));
  set({ phase: 'off', manual: false, covers: false, settled: state.settled + (state.phase === 'film' ? 1 : 0) }); paused = false; letGo();
}

/* ── who waits ── */
const waiting: Array<() => void> = [];
/** What of hers would speak by itself waits for the film and her line in it; `gate`: also for him to enter or go past the black page
 *  (the start brief, which is for when he is in). A film that stands still holds nobody. Resolves at once when nothing plays. */
export const afterFirstLight = (o: { gate?: boolean } = {}): Promise<void> =>
  ((state.phase === 'film' || state.phase === 'landed') && !paused) || (o.gate === true && state.phase === 'gate') ? new Promise(r => { waiting.push(r); }) : Promise.resolve();
let paused = false;
const letGo = () => { for (const f of waiting.splice(0)) f(); };
/** He paused the film, or LocAI's tab is not in sight; or it goes on. */
export function pauseFirstLight(p: boolean): void { paused = p; if (p) letGo(); }

/* ── asked for again ── */
const replays = new Set<() => void>();
/** "Replay First Light", from a page that cannot open it itself: LocAI goes to her stage and plays it (App.tsx). */
export const requestReplayFirstLight = (): void => { for (const f of [...replays]) f(); };
export const subscribeReplayFirstLight = (f: () => void) => { replays.add(f); return () => { replays.delete(f); }; };

let hasEntered = false; const onEnter = new Set<() => void>();
const entered = () => { hasEntered = true; for (const f of [...onEnter]) f(); };
/** Calls `f` once, the moment he enters (or now, when he has). Returns the stop. */
export function onFirstLightEntered(f: () => void): () => void {
  if (hasEntered) { f(); return () => {}; }
  const once = () => { onEnter.delete(once); f(); }; onEnter.add(once);
  return () => { onEnter.delete(once); };
}

/* ── her voice ── */
export interface FirstLightVoice {
  /** Her chosen Pocket voice is loaded and can speak now. */ ready: () => Promise<boolean>;
  /** Every part of the warm walk is ready (her voice, LocAI Senses, her model). */ allWarm: () => boolean;
  /** Says the line in it. True only when it was heard in her own voice. */ say: (line: string) => Promise<boolean>;
  stop: () => void;
  /** A voice conversation is open: its microphone would hear the film. */ live: () => boolean;
}
/** The id her welcome is said under (sayAloud.ts). */
export const FIRST_LIGHT_SAY = 'first-light';
let voice: FirstLightVoice | null = null;
/** TIA's host gives it (TaiAppHost.tsx). */
export const setFirstLightVoice = (v: FirstLightVoice | null): void => { voice = v; };
export const firstLightVoice = (): FirstLightVoice | null => voice;

export function resetFirstLightForTests(): void { state = { phase: 'off', manual: false, covers: false, run: 0, settled: 0 }; hasEntered = false; paused = false; onEnter.clear(); waiting.length = 0; voice = null; }
