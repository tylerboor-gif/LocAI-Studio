// v6.8.8.8 session 6, Gate T2 (rule 22): the stand-in for LocAI Senses' `media` module answers as MediaModule.swift now does: a named
// play is `played: true` (state playing) only when the player is playing what it found; with behave media-found-not-playing it is
// found and not started (state stopped); a control play answers `done` from the player's state (behave media-not-playing: stopped).
// Fixture twin only (no Mac, no clock, no network); the library is the stand-in's own made-up one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSensesTwins, FIXTURE_LIBRARY } from './fixture-senses.mjs';
import { MEDIA_SCRIPT_LIMITS } from './media-limits.mjs';

const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
const media = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) }).media;
const HIT = FIXTURE_LIBRARY[0];

test('T2 a library hit plays: played true, found by its title and artist, the player state playing', async () => {
  const m = media();
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, true); assert.equal(r.value.state, 'playing'); assert.equal(r.value.title, HIT.title); assert.equal(r.value.artist, HIT.artist);
  assert.deepEqual(m.played.map(p => p.played), [true]);
});
test('T2 behave media-found-not-playing: found and not started: played false, found true, the player stopped, with the title and artist (old: played true)', async () => {
  const m = media('media-found-not-playing');
  const r = await run(m, 'play', { app: 'music', what: HIT.album, kind: 'album' });
  assert.equal(r.ok, true); assert.equal(r.value.played, false); assert.equal(r.value.found, true); assert.equal(r.value.state, 'stopped'); assert.equal(r.value.title, HIT.title); assert.equal(r.value.artist, HIT.artist);
  assert.equal(r.value.searched, undefined, 'it was found, so its search was not opened'); assert.deepEqual(m.played.map(p => p.played), [false]);
});
test('T2 a name not in the library opens the search: played false, searched true, never found', async () => {
  const r = await run(media(), 'play', { app: 'music', what: 'A Made-Up Name Not In The Library', kind: 'album' });
  assert.equal(r.value.played, false); assert.equal(r.value.searched, true); assert.equal(r.value.found, undefined);
});
test('T2 a control play is done only when the player says playing; behave media-not-playing leaves it stopped; the other controls are done as before', async () => {
  const on = media(), off = media('media-not-playing');
  const a = await run(on, 'control', { app: 'music', action: 'play' });
  assert.equal(a.value.done, true); assert.equal(a.value.state, 'playing');
  const b = await run(off, 'control', { app: 'music', action: 'play' });
  assert.equal(b.ok, true); assert.equal(b.value.done, false); assert.equal(b.value.state, 'stopped');
  for (const action of ['pause', 'next', 'previous']) { const c = await run(off, 'control', { app: 'music', action }); assert.equal(c.value.done, true, `${action} is done even with the player not playing`); assert.equal(c.value.state, undefined); }
  assert.deepEqual(off.pressed.map(p => p.action), ['play', 'pause', 'next', 'previous']);
});
test('T2 media-denied still refuses both operations as before', async () => {
  const m = media('media-denied');
  assert.equal((await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' })).code, 'permission'); assert.equal((await run(m, 'control', { app: 'music', action: 'play' })).code, 'permission');
});

// v6.8.8.8 session 8 (X1): behave media-hangs: Music does not answer; the script is ended at the one bound and the search is opened.
test('X1 media-hangs: a play is not played, searched and timedOut, its entry ended at the limit; a next play without the hang plays', async () => {
  const m = media('media-hangs');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, false); assert.equal(r.value.searched, true); assert.equal(r.value.timedOut, true);
  assert.equal(m.played.length, 1); assert.equal(m.played[0].played, false); assert.equal(m.played[0].endedAtMs, MEDIA_SCRIPT_LIMITS.deadlineMs);
  const fine = media();
  const n = await run(fine, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(n.value.played, true); assert.equal(n.value.timedOut, undefined); assert.equal(fine.played[0].endedAtMs, undefined);
});
test('X1 media-hangs: a control play is not done and timedOut; pause, next and previous fail media-timeout and press nothing', async () => {
  const m = media('media-hangs');
  const a = await run(m, 'control', { app: 'music', action: 'play' });
  assert.equal(a.ok, true); assert.equal(a.value.done, false); assert.equal(a.value.timedOut, true);
  for (const action of ['pause', 'next', 'previous']) { const c = await run(m, 'control', { app: 'music', action }); assert.equal(c.ok, false); assert.equal(c.code, 'media-timeout'); }
  assert.deepEqual(m.pressed, []);
});
test('X1 media-hangs does not touch an app other than Music, or a denied refusal', async () => {
  const m = media('media-hangs');
  assert.equal((await run(m, 'play', { app: 'spotify', what: HIT.title, kind: 'song' })).value.timedOut, undefined);
  const d = media('media-hangs', 'media-denied');
  assert.equal((await run(d, 'control', { app: 'music', action: 'pause' })).code, 'permission');
});
