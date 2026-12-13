// ── mac/musicLibrary.ts (v6.8.8.8 session 9, Gates Y3 and Y5) — his Music library's names, only after his yes ──
// Ty's run of 12-12: "I'm planning a short trip to the coast … what 3 things should I pack first?" was read on this Mac as
// a play of "short trip" and opened Music's search. Every check passed: "short trip" are his words. A play in Music is a
// command on this Mac only when the name the reader gives is in his Music library (an artist, an album, a song or a
// playlist of the whole library: LocAI Senses' `media.library {has}`, Senses/MusicLibrary.swift).
//
// Nothing asks for the library until he turns on Abilities › This Mac › "Use my Music library's names" (off at first).
// On: LocAI Senses reads it, and macOS asks him once for Media & Apple Music (one app asks: LocAI Senses). Refused or off:
// nothing is read, and a play is not read on this Mac (router/commandRead.ts `commandKindsNow` leaves it to the deep
// brain; the Mac commands card says why). The pill's line says how many names were read, never a name. The top names go
// to LocAI Voice's start as words to expect (appleSpeechAdapter.ts vocabularyNow); they stay on this Mac.
import { nativeInvoke } from '../nativeClient';
import { taiPrefGet, taiPrefSet, subscribeTaiPrefs } from '../prefsStore';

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
