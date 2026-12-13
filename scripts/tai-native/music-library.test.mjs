// v6.8.8.8 session 9 / 9A (Y3, C1 to C3): how a name he said is compared with a name LocAI holds.
//   · nameFold gives each of NAME_FOLD_CASES; libraryCanonical / libraryHasName / libraryMatch compare by the fold;
//   · nearAllowance, editDistance and libraryNear are the C3 near-name rule (the Swift twins are run against these in
//     tests/live-session/v6888-s9a-name-fold-native.ts);
//   · the stand-in Senses' media twin, op 'library': counts, has, top only when asked, behave music-library-refused.
// No clock, no network; the library is the stand-in's own made-up one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nameFold, NAME_FOLD_CASES, libraryCanonical, libraryHasName, libraryMatch, LIBRARY_ANY_OF_MAX, nearAllowance, editDistance, libraryNear } from './music-library.mjs';
import { createSensesTwins, FIXTURE_LIBRARY } from './fixture-senses.mjs';

const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
const media = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) }).media;

test('nameFold gives each case in NAME_FOLD_CASES; null and undefined fold to empty', () => {
  assert.ok(NAME_FOLD_CASES.length >= 10);
  for (const [name, fold] of NAME_FOLD_CASES) assert.equal(nameFold(name), fold, `${JSON.stringify(name)} -> ${JSON.stringify(fold)}`);
  assert.equal(nameFold(null), ''); assert.equal(nameFold(undefined), '');
});

test('libraryCanonical gives the library\'s own spelling of the name he said; null for none or an empty fold', () => {
  const names = ['Dance Gavin Dance', 'TextEdit', 'Beyoncé'];
  assert.equal(libraryCanonical(names, 'dance, Gavin dance.'), 'Dance Gavin Dance');
  assert.equal(libraryCanonical(names, 'text edit'), 'TextEdit');
  assert.equal(libraryCanonical(names, 'beyonce'), 'Beyoncé');
  assert.equal(libraryCanonical(names, 'short trip'), null);
  assert.equal(libraryCanonical(names, '!!!'), null); assert.equal(libraryCanonical(names, ''), null);
  assert.equal(libraryCanonical(null, 'text edit'), null);
  assert.equal(libraryCanonical(['text edit', 'TextEdit'], 'TEXTEDIT'), 'text edit', 'the first name with the same fold');
});

test('libraryHasName compares by the fold: case, accents, "the", "&" and punctuation do not matter; an empty name is never his', () => {
  const names = ['The Quiet Harbors', 'Beyoncé', 'Simon & Garfunkel', 'Paper Lanterns'];
  for (const n of ['quiet harbors', 'QUIET HARBORS', 'the quiet harbors', 'Beyonce', 'simon and garfunkel', ' paper   lanterns ']) assert.equal(libraryHasName(names, n), true, n);
  for (const n of ['short trip', 'harbors quiet', '', '   ', '!!!']) assert.equal(libraryHasName(names, n), false, JSON.stringify(n));
  assert.equal(libraryHasName([], 'paper lanterns'), false);
  assert.equal(libraryHasName(['The'], 'the'), true, 'a lone "the" is a name, not an article');
});

test('libraryMatch gives the first candidate in the order given, with its index and the library\'s spelling; null when none', () => {
  const names = ['Dance Gavin Dance', 'TextEdit', 'Paper Lanterns'];
  assert.deepEqual(libraryMatch(names, ['short trip', 'text edit', 'paper lanterns']), { index: 1, canonical: 'TextEdit' });
  assert.deepEqual(libraryMatch(names, ['paper lanterns', 'text edit']), { index: 0, canonical: 'Paper Lanterns' });
  assert.equal(libraryMatch(names, ['short trip', 'nothing']), null);
  assert.equal(libraryMatch(names, []), null); assert.equal(libraryMatch(names, null), null); assert.equal(libraryMatch(names, 'text edit'), null);
  assert.deepEqual(libraryMatch(names, [null, 'text edit']), { index: 1, canonical: 'TextEdit' }, 'a null candidate is skipped');
});

test('libraryMatch looks at no more than LIBRARY_ANY_OF_MAX candidates', () => {
  assert.equal(LIBRARY_ANY_OF_MAX, 64);
  const names = ['Paper Lanterns'];
  const filler = Array.from({ length: LIBRARY_ANY_OF_MAX - 1 }, (_, i) => `nothing ${i}`);
  assert.deepEqual(libraryMatch(names, [...filler, 'paper lanterns']), { index: LIBRARY_ANY_OF_MAX - 1, canonical: 'Paper Lanterns' }, 'the last one looked at is found');
  assert.equal(libraryMatch(names, [...filler, 'nothing else', 'paper lanterns']), null, 'the one after the limit is never looked at');
});

test('nearAllowance: never 4 or fewer, 1 for 5 to 8, 2 from 9', () => {
  const got = [0, 1, 4, 5, 8, 9, 30].map(nearAllowance);
  assert.deepEqual(got, [0, 0, 0, 1, 1, 2, 2]);
});

test('editDistance counts inserts, deletes and changes; stops early above the cap', () => {
  assert.equal(editDistance('', ''), 0); assert.equal(editDistance('abc', 'abc'), 0);
  assert.equal(editDistance('abc', ''), 3); assert.equal(editDistance('', 'abc'), 3);
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(editDistance('gabin', 'gavin'), 1); assert.equal(editDistance('gavn', 'gavin'), 1); assert.equal(editDistance('gaavin', 'gavin'), 1);
  assert.equal(editDistance('abcdef', 'xyzxyz', 2), 3, 'above the cap gives cap + 1');
  assert.equal(editDistance('a', 'abcdef', 2), 3, 'a length gap beyond the cap gives cap + 1');
  assert.equal(editDistance('abcd', 'abxd', 2), 1);
});

test('libraryNear: one letter off a name of 5 or more is near; the library\'s own spelling comes back', () => {
  const names = ['Dance Gavin Dance', 'Paper Lanterns', 'Simon & Garfunkel'];
  assert.equal(libraryNear(names, 'dance, gabin dance'), 'Dance Gavin Dance');
  assert.equal(libraryNear(names, 'paper lanters'), 'Paper Lanterns');
  assert.equal(libraryNear(names, 'short trip'), null, 'nothing near');
  assert.equal(libraryNear(names, ''), null); assert.equal(libraryNear(null, 'paper lanters'), null);
});

test('libraryNear: a name of 4 letters or fewer is never fuzzy', () => {
  assert.equal(libraryNear(['Abba'], 'abbe'), null);
  assert.equal(libraryNear(['Abba'], 'aba'), null);
  assert.equal(libraryNear(['Abbas', 'Abba'], 'abbe'), null, 'the shorter folded name (4) allows none');
  assert.equal(libraryNear(['Moby Grape'], 'moby'), null);
});

test('libraryNear: 2 edits are allowed only when the shorter folded name has 9 or more letters', () => {
  assert.equal(libraryNear(['Paper Lanterns'], 'paper lantrns'), 'Paper Lanterns', '11 letters, 2 off');
  assert.equal(libraryNear(['Lanterns'], 'lantrn'), null, '8 letters: 1 allowed, 2 off is not near');
  assert.equal(libraryNear(['Lantern'], 'lantrn'), 'Lantern', '7 letters, 1 off');
  assert.equal(libraryNear(['Paper Lanterns'], 'papr lantrn'), null, '3 off is never near');
  assert.equal(libraryNear(['Paper Lanterns'], 'prlant'), null, 'the shorter name (6) allows only 1');
});

test('libraryNear: a tie between two library names is null; the nearer one wins when not tied; an exact name is null', () => {
  assert.equal(libraryNear(['Pepper Lanterns', 'Paper Lanterns'], 'papar lanterns'), 'Paper Lanterns', 'distance 1 against 2: the nearer wins');
  assert.equal(libraryNear(['Quiet Harbor', 'Quiet Harbos'], 'quiet harbot'), null, 'two at one edit is a tie');
  assert.equal(libraryNear(['Paper Lanterns', 'Paper Lanterns'], 'paper lanters'), 'Paper Lanterns', 'the same name twice is not a tie');
  assert.equal(libraryNear(['Paper Lanterns'], 'paper, lanterns'), null, 'exact is libraryCanonical\'s');
  assert.equal(libraryNear(['Paper Lanterns', 'Paper Lanternz'], 'paper lanterns'), null, 'an exact name anywhere gives null');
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
