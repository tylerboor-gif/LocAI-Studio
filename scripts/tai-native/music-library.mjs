// ── scripts/tai-native/music-library.mjs (v6.8.8.8 session 9, Y3) — how a name is compared with his Music library ──
//
// LocAI Senses (Senses/MusicLibrary.swift musicLibraryKey) and the stand-in Senses (fixture-senses.mjs, media.library)
// compare a name the reader gives with his library by the same key: lower case, accents folded, "&" as "and", a leading
// "the" dropped, letters and digits only, one space between words. The cases below are held by
// scripts/tai-native/music-library.test.mjs here and are the cases the Swift is written to (the Swift is not run on Linux).

/** A name as it is compared with his library. Pure. */
export function musicLibraryKey(raw) {
  const words = String(raw ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length > 1 && words[0] === 'the') words.shift();
  return words.join(' ');
}
/** The cases both sides are written to: [name, key]. */
export const MUSIC_LIBRARY_KEY_CASES = Object.freeze([
  ['Dance Gavin Dance', 'dance gavin dance'], ['  dance   gavin dance ', 'dance gavin dance'], ['The Beatles', 'beatles'], ['the', 'the'],
  ['Beyoncé', 'beyonce'], ['Simon & Garfunkel', 'simon and garfunkel'], ["Don't Stop Me Now", 'dont stop me now'], ['AC/DC', 'ac dc'],
  ['short trip', 'short trip'], ['', ''],
]);
/** Whether a name is in a library given as its names (the stand-in's), by the key. Pure. */
export const libraryHasName = (names, name) => { const k = musicLibraryKey(name); return !!k && names.some(n => musicLibraryKey(n) === k); };
