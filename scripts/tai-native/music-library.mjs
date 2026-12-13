// ── scripts/tai-native/music-library.mjs (v6.8.8.8 session 9, Y3) — how a name is compared with his Music library ──
//
// LocAI Senses (Senses/MusicLibrary.swift nameFold) and the stand-in Senses (fixture-senses.mjs, media.library and the
// app finder) compare a name he said with a name LocAI holds by the one rule below (session 9A, C1): lower case, accents
// folded, "&" as "and", a leading "the" dropped, letters and digits only, spaces and punctuation ignored. The cases below are held by
// scripts/tai-native/music-library.test.mjs here and are the cases the Swift is written to (the Swift is not run on Linux).

/** A name as it is compared with his library. Pure. (v6.8.8.8 s9: words with one space; s9A C1 folds the spaces away too:
 *  nameFold below is the one rule; this key stays the words of that rule, for the top names' tests.) */
export function musicLibraryKey(raw) {
  return nameWords(raw).join(' ');
}
/* ── v6.8.8.8 session 9A (C1, C2, C3): the one rule for a name he said against a name LocAI holds ──
   An app, a name in his Music library, a shortcut: letters and digits only (any script), case and accents folded, "&" as
   "and", apostrophes dropped, a leading "the" dropped when more words follow, and spaces and punctuation ignored, so
   "text edit" is "textedit" and "dance, Gavin dance" is "dancegavindance". LocAI Senses holds the same rule in
   Senses/MusicLibrary.swift nameFold (the app finder, the library and the play use it); NAME_FOLD_CASES are the cases both
   sides are held to (the Swift is compiled and run on the CI Mac). */
function nameWords(raw) {
  const words = String(raw ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/['\u2019]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length > 1 && words[0] === 'the') words.shift();
  return words;
}
/** C1: a name as LocAI compares it with the names it holds. Pure. */
export const nameFold = (raw) => nameWords(raw).join('');
/** The cases both sides are written to: [name, fold]. */
export const NAME_FOLD_CASES = Object.freeze([
  ['Dance Gavin Dance', 'dancegavindance'], ['dance, Gavin dance.', 'dancegavindance'], ['  dance   gavin dance ', 'dancegavindance'],
  ['text edit', 'textedit'], ['TextEdit', 'textedit'], ['TextEdit.app', 'texteditapp'], ['The Beatles', 'beatles'], ['the', 'the'],
  ['Beyoncé', 'beyonce'], ['Simon & Garfunkel', 'simonandgarfunkel'], ["Don't Stop Me Now", 'dontstopmenow'], ['AC/DC', 'acdc'],
  ['Sigur Rós', 'sigurros'], ['Mötley Crüe', 'motleycrue'], ['1st Song', '1stsong'], ['short trip', 'shorttrip'], ['!!!', ''], ['', ''],
]);
/** The cases of the words with one space (musicLibraryKey). */
export const MUSIC_LIBRARY_KEY_CASES = Object.freeze([
  ['Dance Gavin Dance', 'dance gavin dance'], ['  dance   gavin dance ', 'dance gavin dance'], ['The Beatles', 'beatles'], ['the', 'the'],
  ['Beyoncé', 'beyonce'], ['Simon & Garfunkel', 'simon and garfunkel'], ["Don't Stop Me Now", 'dont stop me now'], ['AC/DC', 'ac dc'],
  ['short trip', 'short trip'], ['', ''],
]);
/** Whether a name is in a library given as its names (the stand-in's), by the one rule. Pure. */
export const libraryHasName = (names, name) => libraryCanonical(names, name) !== null;
/** C1: the library's own spelling of the name he said (the first name with the same fold), or null. Pure. */
export function libraryCanonical(names, name) {
  const k = nameFold(name);
  if (!k) return null;
  for (const n of names ?? []) if (nameFold(n) === k) return n;
  return null;
}
/** C2 (Senses' side, media.library {anyOf}): the first candidate, in the order given, that is in the library, with the
 *  library's own spelling; null when none. At most LIBRARY_ANY_OF_MAX candidates are looked at. Pure. */
export const LIBRARY_ANY_OF_MAX = 64;
export function libraryMatch(names, candidates) {
  const list = (Array.isArray(candidates) ? candidates : []).slice(0, LIBRARY_ANY_OF_MAX);
  for (let i = 0; i < list.length; i++) { const c = libraryCanonical(names, String(list[i] ?? '').slice(0, 120)); if (c !== null) return { index: i, canonical: c }; }
  return null;
}
/** C3: how far a name may be from a library name, by its folded length: never for 4 letters or fewer, 1 from 5, 2 from 9. Pure. */
export const nearAllowance = (len) => (len >= 9 ? 2 : len >= 5 ? 1 : 0);
/** Edit distance (insert, delete, change one character), stopping early above `cap`. Pure. */
export function editDistance(a, b, cap = Infinity) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
    if (best > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}
/** C3: the one library name nearest to what he said, within nearAllowance of the shorter folded name; null on a tie, on
 *  none, or when it is an exact match (that is libraryCanonical's). Pure. */
export function libraryNear(names, name) {
  const k = nameFold(name);
  if (!k) return null;
  let best = Infinity, hit = null, tie = false;
  const seen = new Set();
  for (const n of names ?? []) {
    const f = nameFold(n);
    if (!f || seen.has(f)) continue; seen.add(f);
    const cap = nearAllowance(Math.min(k.length, f.length));
    if (!cap) continue;
    const d = editDistance(k, f, cap);
    if (d === 0) return null;
    if (d > cap) continue;
    if (d < best) { best = d; hit = n; tie = false; } else if (d === best) tie = true;
  }
  return tie ? null : hit;
}
