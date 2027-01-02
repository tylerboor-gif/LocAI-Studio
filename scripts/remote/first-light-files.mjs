// ── scripts/remote/first-light-files.mjs (v6.9 session 4, Gate B4) — the sounds of the phone's First Light, by name ──
//
// One list, read by the door that serves them (pocket-assets.mjs), the app's worker that keeps them (src/pocket/sw.ts) and the film that plays them (src/pocket/firstLightSound.ts).
// The files are public/audio/first-light/, which LocAI's own First Light plays too: `<key>_<how hard it was struck>.mp3` of a recorded grand, and her welcome line. No Node import:
// the phone's bundle carries this.

/** Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0 (public/audio/first-light/CREDITS.txt). */
export const PIANO_KEYS = Object.freeze('24_8 27_8 30_8 33_8 36_4 36_8 39_4 39_8 42_4 42_8 45_4 45_8 48_4 48_8 51_4 51_8 54_4 54_8 57_4 57_8 60_4 60_8 63_4 63_8 66_4 66_8 69_4 69_8 72_4 72_8 75_4 75_8 78_4 78_8 81_4 81_8 84_4 84_8 87_4 87_8 90_4 90_8 93_4 93_8 96_4 99_4'.split(' '));
export const FIRST_LIGHT_PATH = '/remote/audio/first-light/';
/** Every one of them, by its name without `.mp3`. */
export const FIRST_LIGHT_SOUNDS = Object.freeze([...PIANO_KEYS, 'voice']);
export const PIANO_CREDIT = 'Piano: Salamander Grand Piano V3 (Yamaha C5) by Alexander Holm, CC BY 3.0.';
