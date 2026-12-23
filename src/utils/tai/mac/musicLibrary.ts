// ── mac/musicLibrary.ts (v6.8.8.8 session 9, Gates Y3 and Y5) — his Music library's names, only after his yes ──
// Ty's run of 12-12: "I'm planning a short trip to the coast … what 3 things should I pack first?" was read on this Mac as
// a play of "short trip" and opened Music's search. Every check passed: "short trip" are his words. A play in Music is a
// command on this Mac only when the name the reader gives is in his Music library (an artist, an album, a song or a
// playlist of the whole library: LocAI Senses' `media.library {has}`, Senses/MusicLibrary.swift).
//
// Nothing asks for the library until he turns on Abilities › Automations & Retention › Advanced › "Use my Music library's names" (off at first).
// On: LocAI Senses reads it, and macOS asks him once for Media & Apple Music (one app asks: LocAI Senses). Refused or off:
// nothing is read, and a play is not read on this Mac (router/commandRead.ts `commandKindsNow` leaves it to the deep
// brain; the Mac commands card says why). The pill's line says how many names were read, never a name. The top names go
// to LocAI Voice's start as words to expect (appleSpeechAdapter.ts vocabularyNow); they stay on this Mac.
import { nativeInvoke } from '../nativeClient';
import { taiPrefGet, taiPrefSet, subscribeTaiPrefs } from '../prefsStore';
import { nameFold, LIBRARY_ANY_OF_MAX } from '../../../../scripts/tai-native/music-library.mjs';

const KEY = 'locai:tai:music-library:v1';
export const MUSIC_LIBRARY_PILL = "Use my Music library's names";
export const MUSIC_LIBRARY_PURPOSE = 'To hear names you say, and to play what you name on this Mac.';

/** What LocAI Senses said of his library: `names`, how many distinct names it holds; `top`, the names for the words to
 *  expect. `error`: "not-compiled" (this build of LocAI Senses cannot read it), "library-unreadable" (macOS refused, or no
 *  library), "unreachable" (LocAI Senses did not answer). */
export interface MusicLibraryState { readable: boolean; names: number; error: string | null; top: { playlists: string[]; artists: string[]; albums: string[] } }
const NO_TOP = Object.freeze({ playlists: [], artists: [], albums: [] });

let state: MusicLibraryState | null = null;
let reading: Promise<MusicLibraryState> | null = null;
let revision = 0;
const listeners = new Set<() => void>();
const changed = () => { revision++; for (const f of listeners) f(); };
export const subscribeMusicLibrary = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const musicLibraryRevision = () => revision;
// His Mac-side preferences load once per page: with the pill on, the library is read then (macOS asked once already).
subscribeTaiPrefs(key => { if (key === '*' || key === KEY) changed(); if (key === '*' && musicLibraryOn() && !state) void readMusicLibrary(); });

/** Whether his pill is on (off until he turns it on). */
export function musicLibraryOn(): boolean {
  try { return (JSON.parse(taiPrefGet(KEY) ?? 'null') as { on?: unknown } | null)?.on === true; } catch { return false; }
}
/** His pill. On: LocAI Senses reads the library now (macOS asks once). Off: what was read is dropped from this page. */
export function setMusicLibraryOn(on: boolean): void {
  try { taiPrefSet(KEY, JSON.stringify({ version: 1, on })); } catch { /* kept off */ }
  state = null; reading = null;
  changed();
  if (on) void readMusicLibrary();
}
/** What was read, or null when nothing has been (the pill off, or not read yet). */
export const musicLibraryState = (): MusicLibraryState | null => (musicLibraryOn() ? state : null);
/** A play in Music can be read on this Mac: the pill is on and LocAI Senses read his library. */
export const musicLibraryReady = (): boolean => musicLibraryOn() && !!state?.readable;

const asState = (r: Record<string, unknown> | null | undefined): MusicLibraryState => {
  const top = (r?.top && typeof r.top === 'object' ? r.top : {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40) : []);
  return { readable: r?.readable === true, names: Number.isFinite(r?.names) ? Number(r!.names) : 0, error: typeof r?.error === 'string' ? r.error : null,
    top: r?.readable === true ? { playlists: list(top.playlists), artists: list(top.artists), albums: list(top.albums) } : { ...NO_TOP } };
};
/** Ask LocAI Senses for the library's counts and top names (only with the pill on; one read at a time). */
export function readMusicLibrary(invoke: typeof nativeInvoke = nativeInvoke): Promise<MusicLibraryState | null> {
  if (!musicLibraryOn()) return Promise.resolve(null);
  if (reading) return reading;
  reading = invoke<Record<string, unknown>>('senses', 'media', 'library', { top: true }, { deadlineMs: 20000 })
    .then(({ result }) => asState(result), () => ({ readable: false, names: 0, error: 'unreachable', top: { ...NO_TOP } }))
    .then(s => { if (musicLibraryOn()) { state = s; changed(); } return s; })
    .finally(() => { reading = null; });
  return reading;
}
/** Y3: whether a name is in his Music library: true or false as LocAI Senses read it; null when it was not read (the pill
 *  off, macOS refused, or LocAI Senses did not answer). Never a name in a receipt. */
export async function musicLibraryHas(name: string, invoke: typeof nativeInvoke = nativeInvoke): Promise<boolean | null> {
  if (!musicLibraryOn() || !name.trim()) return null;
  try {
    const { result } = await invoke<{ readable?: boolean; has?: boolean }>('senses', 'media', 'library', { has: name.slice(0, 120) }, { deadlineMs: 5000 });
    return result?.readable === true && typeof result.has === 'boolean' ? result.has : null;
  } catch { return null; }
}
/* ── v6.8.8.8 session 9A (C1, C2): a play's name from his words, as his library spells it ──
   Ty's Mac, 12-13: "Play dance, Gavin dance." (the recognizer's comma) was read as a play of "dance", not in his library, twice.
   The names are compared by the one rule (scripts/tai-native/music-library.mjs nameFold: LocAI Senses holds the same). When the
   reader's name is not in his library, the runs of his sentence's words that hold or extend it are asked, longest first, in one
   question (LocAI Senses' `media.library {anyOf}`): the first that is his is played by the library's own spelling. A run never
   leaves the reader's name out, so "a short trip to the coast" can never become "Coast". */
/** His sentence's words, across commas and every other mark (letters and digits of any script, apostrophes kept). v6.8.8.8
 *  s10 (A7): "&" is the word "and", as the one rule folds it (nameFold), so "Of Mice & Men" said is the run "Of Mice and
 *  Men", whose fold is the library's. Pure. */
export const sentenceWords = (said: string): string[] => said.replace(/&/g, ' and ').split(/[^\p{L}\p{N}'\u2019]+/u).map(w => w.replace(/^['\u2019]+|['\u2019]+$/g, '')).filter(Boolean);
/** A run of words longer than this is never asked (no name in his library is a sentence). */
export const PLAY_RUN_MAX_WORDS = 12;
/** C2: what to ask his library, in order: the runs of his words that hold the reader's name (by the one rule) or extend it,
 *  longest first, the name itself last; at most LIBRARY_ANY_OF_MAX, each at most 120 characters. The reader's name alone
 *  when it is not a run of his words. Pure. */
export function playCandidates(said: string, what: string): string[] {
  const words = sentenceWords(said), key = nameFold(what), folds = words.map(nameFold);
  if (!key) return [];
  const spans: Array<[number, number]> = [];
  for (let a = 0; a < words.length; a++) {
    let f = '';
    for (let b = a; b < words.length && f.length < key.length; b++) { f += folds[b]; if (f === key) spans.push([a, b + 1]); }
  }
  if (!spans.length) return [what.slice(0, 120)];
  const runs = new Map<string, number>();
  for (const [a, b] of spans) for (let i = a; i >= 0; i--) for (let j = b; j <= words.length; j++) {
    if (j - i > PLAY_RUN_MAX_WORDS) break;
    const run = words.slice(i, j).join(' ');
    if (run.length <= 120 && !runs.has(run)) runs.set(run, j - i);
  }
  const exact = words.slice(spans[0]![0], spans[0]![1]).join(' ');
  const longer = [...runs.entries()].filter(([r]) => r !== exact).sort((x, y) => y[1] - x[1]).map(([r]) => r).slice(0, LIBRARY_ANY_OF_MAX - 1);
  return [...longer, exact.slice(0, 120)];
}
/** What his library said of a play's name: in it (`canonical`: the library's own spelling), not, or not read (null). */
export interface LibraryFound { has: boolean | null; canonical?: string }
/** C1, C2: the name he said to play, found in his Music library by the one rule: the runs of his words that hold or extend the
 *  reader's name, asked once (`media.library {anyOf}`); `canonical` is the library's own spelling of the first that is his.
 *  `has: null` when it was not read (the pill off, macOS refused, or LocAI Senses did not answer). Never a name in a receipt. */
export async function musicLibraryFind(what: string, said: string, invoke: typeof nativeInvoke = nativeInvoke): Promise<LibraryFound> {
  if (!musicLibraryOn() || !what.trim()) return { has: null };
  const anyOf = playCandidates(said, what);
  if (!anyOf.length) return { has: null };
  try {
    const { result } = await invoke<{ readable?: boolean; match?: { index?: unknown; canonical?: unknown } | null }>('senses', 'media', 'library', { anyOf }, { deadlineMs: 5000 });
    if (result?.readable !== true || result.match === undefined) return { has: null };
    const c = result.match && typeof result.match.canonical === 'string' && result.match.canonical.trim() ? result.match.canonical.trim().slice(0, 120) : null;
    return c ? { has: true, canonical: c } : { has: false };
  } catch { return { has: null }; }
}
/** The pill's line: what it is for and, once read, how many names (never a name). Pure. */
export function musicLibraryLine(on: boolean, s: MusicLibraryState | null): string {
  if (!on) return `${MUSIC_LIBRARY_PURPOSE} Off: nothing is read, and a play goes to the deep brain.`;
  if (!s) return `${MUSIC_LIBRARY_PURPOSE} Reading your library on this Mac…`;
  if (s.readable) return `${MUSIC_LIBRARY_PURPOSE} ${s.names.toLocaleString('en-US')} names read on this Mac; none leave it.`;
  if (s.error === 'library-unreadable') return `${MUSIC_LIBRARY_PURPOSE} macOS has not allowed it: System Settings › Privacy & Security › Media & Apple Music › LocAI Senses. Nothing was read.`;
  if (s.error === 'not-compiled') return `${MUSIC_LIBRARY_PURPOSE} This build of LocAI Senses cannot read your library. Nothing was read.`;
  return `${MUSIC_LIBRARY_PURPOSE} LocAI Senses did not answer. Nothing was read.`;
}
/** The top names for LocAI Voice's words to expect (empty unless the pill is on and the library was read). */
export const musicTopNames = (): MusicLibraryState['top'] => (musicLibraryReady() ? state!.top : { ...NO_TOP });
export function resetMusicLibraryForTests(next: MusicLibraryState | null = null): void { state = next; reading = null; changed(); }
