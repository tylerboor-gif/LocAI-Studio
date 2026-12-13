// v6.8.8.8 session 9 (Y3): how a name is compared with his Music library.
//   · musicLibraryKey gives each of MUSIC_LIBRARY_KEY_CASES; libraryHasName compares by the key;
//   · Senses/MusicLibrary.swift's musicLibraryKey has the same steps written (SOURCE TEXT ONLY: the Swift is not run on Linux);
//   · the stand-in Senses' media twin, op 'library': counts, has, top only when asked, behave music-library-refused.
// No clock, no network; the library is the stand-in's own made-up one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { musicLibraryKey, MUSIC_LIBRARY_KEY_CASES, libraryHasName } from './music-library.mjs';
import { createSensesTwins, FIXTURE_LIBRARY } from './fixture-senses.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
const media = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) }).media;

test('musicLibraryKey gives each case in MUSIC_LIBRARY_KEY_CASES', () => {
  assert.ok(MUSIC_LIBRARY_KEY_CASES.length >= 10);
  for (const [name, key] of MUSIC_LIBRARY_KEY_CASES) assert.equal(musicLibraryKey(name), key, `${JSON.stringify(name)} -> ${JSON.stringify(key)}`);
  assert.equal(musicLibraryKey(null), ''); assert.equal(musicLibraryKey(undefined), '');
});

test('libraryHasName compares by the key: case, accents, "the", "&" and punctuation do not matter; an empty name is never his', () => {
  const names = ['The Quiet Harbors', 'Beyoncé', 'Simon & Garfunkel', 'Paper Lanterns'];
  for (const n of ['quiet harbors', 'QUIET HARBORS', 'the quiet harbors', 'Beyonce', 'simon and garfunkel', ' paper   lanterns ']) assert.equal(libraryHasName(names, n), true, n);
  for (const n of ['short trip', 'harbors quiet', '', '   ', '!!!']) assert.equal(libraryHasName(names, n), false, JSON.stringify(n));
  assert.equal(libraryHasName([], 'paper lanterns'), false);
  assert.equal(libraryHasName(['The'], 'the'), true, 'a lone "the" is a name, not an article');
});

test('SOURCE TEXT ONLY (the Swift is not run on Linux): Senses/MusicLibrary.swift musicLibraryKey writes the same steps', () => {
  const swift = readFileSync(join(HERE, 'Senses', 'MusicLibrary.swift'), 'utf8');
  const start = swift.indexOf('func musicLibraryKey(');
  assert.ok(start >= 0, 'MusicLibrary.swift has func musicLibraryKey');
  const body = swift.slice(start, swift.indexOf('\n}\n', start));
  const msg = (what) => `MusicLibrary.swift musicLibraryKey must ${what} (source text only; the Swift is not run on Linux)`;
  assert.match(body, /\.diacriticInsensitive/, msg('fold diacritics'));
  assert.match(body, /\.lowercased\(\)/, msg('lower-case'));
  assert.match(body, /replacingOccurrences\(of: "&", with: " and "\)/, msg('turn & into and'));
  assert.match(body, /scalar\.isASCII/, msg('keep letters and digits only (ASCII)'));
  assert.match(body, /scalar == "'"/, msg('drop the apostrophe'));
  assert.match(body, /\\u\{2019\}/, msg('drop the curly apostrophe'));
  assert.match(body, /words\.count > 1 && words\[0\] == "the"[\s\S]*words\.removeFirst\(\)/, msg('drop a leading "the" only with more than one word'));
  assert.match(body, /words\.joined\(separator: " "\)/, msg('join the words with one space'));
});

test('the stand-in media twin lists library as an operation and counts the made-up library\'s names', async () => {
  const m = media();
  assert.ok(m.manifest().operations.includes('library'));
  const r = await run(m, 'library');
  assert.equal(r.ok, true); assert.equal(r.value.readable, true); assert.equal(r.value.compiled, true);
  const L = FIXTURE_LIBRARY[0];
  assert.equal(r.value.names, new Set([L.title, L.artist, L.album, L.playlist]).size);
  assert.equal(r.value.has, undefined, 'has only when asked'); assert.equal(r.value.top, undefined, 'top only when asked');
});

test('library has: "quiet harbors" is his (the artist "The Quiet Harbors"); "short trip" is not; top only when asked', async () => {
  const m = media();
  assert.equal(FIXTURE_LIBRARY[0].artist, 'The Quiet Harbors');
  assert.equal((await run(m, 'library', { has: 'quiet harbors' })).value.has, true);
  assert.equal((await run(m, 'library', { has: 'short trip' })).value.has, false);
  const withTop = (await run(m, 'library', { top: true })).value;
  assert.deepEqual(withTop.top, { playlists: [FIXTURE_LIBRARY[0].playlist], artists: ['The Quiet Harbors'], albums: [FIXTURE_LIBRARY[0].album] });
  assert.equal(withTop.has, undefined);
  assert.equal((await run(m, 'library', { top: false })).value.top, undefined);
});

test('behave music-library-refused: not readable, no names, error library-unreadable', async () => {
  const r = await run(media('music-library-refused'), 'library', { has: 'quiet harbors', top: true });
  assert.equal(r.ok, true); assert.equal(r.value.readable, false); assert.equal(r.value.error, 'library-unreadable'); assert.equal(r.value.names, 0);
  assert.equal(r.value.has, undefined); assert.equal(r.value.top, undefined);
});
