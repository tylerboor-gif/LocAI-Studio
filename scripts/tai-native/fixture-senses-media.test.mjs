// v6.8.8.8 session 6, Gate T2 (rule 22): the stand-in for LocAI Senses' `media` module answers as MediaModule.swift now does: a named
// play is `played: true` (state playing) only when the player is playing what it found; with behave media-found-not-playing it is
// found and not started (state stopped); a control play answers `done` from the player's state (behave media-not-playing: stopped).
// Fixture twin only (no Mac, no clock, no network); the library is the stand-in's own made-up one.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createSensesTwins, FIXTURE_LIBRARY } from './fixture-senses.mjs';
import { MEDIA_SCRIPT_LIMITS, MEDIA_LAUNCH_LIMITS, MEDIA_FIRST_GRANT_LIMITS, MEDIA_APP_BUNDLES, MEDIA_PLAY_PAGE_DEADLINE_MS, MEDIA_PLAYING_WAIT, mediaPendingLine } from './media-limits.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';

const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
const media = (...behave) => createSensesTwins({ behave: new Set(behave), now: () => Date.UTC(2031, 0, 6, 9) }).media;
const HIT = FIXTURE_LIBRARY[0];
/** A stand-in whose Music has answered once (one press), and only then does `behave` (v6.8.8.13 s1, A3: an app that has not
 *  answered this build yet is macOS's question, not a hang). */
const answered = async (...behave) => {
  const set = new Set(), m = createSensesTwins({ behave: set, now: () => Date.UTC(2031, 0, 6, 9) }).media;
  assert.equal((await run(m, 'control', { app: 'music', action: 'pause' })).ok, true);
  for (const b of behave) set.add(b);
  return m;
};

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
  const m = await answered('media-hangs');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, false); assert.equal(r.value.searched, true); assert.equal(r.value.timedOut, true);
  assert.equal(m.played.length, 1); assert.equal(m.played[0].played, false); assert.equal(m.played[0].endedAtMs, MEDIA_SCRIPT_LIMITS.deadlineMs);
  const fine = media();
  const n = await run(fine, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(n.value.played, true); assert.equal(n.value.timedOut, undefined); assert.equal(fine.played[0].endedAtMs, undefined);
});
test('X1 media-hangs: a control play is not done and timedOut; pause, next and previous fail media-timeout and press nothing', async () => {
  const m = await answered('media-hangs');
  const a = await run(m, 'control', { app: 'music', action: 'play' });
  assert.equal(a.ok, true); assert.equal(a.value.done, false); assert.equal(a.value.timedOut, true);
  for (const action of ['pause', 'next', 'previous']) { const c = await run(m, 'control', { app: 'music', action }); assert.equal(c.ok, false); assert.equal(c.code, 'media-timeout'); }
  assert.deepEqual(m.pressed, [{ app: 'music', action: 'pause' }], 'nothing pressed while it hangs');
});
test('X1 media-hangs does not touch an app other than Music, or a denied refusal', async () => {
  const m = media('media-hangs');
  assert.equal((await run(m, 'play', { app: 'spotify', what: HIT.title, kind: 'song' })).value.timedOut, undefined);
  const d = media('media-hangs', 'media-denied');
  assert.equal((await run(d, 'control', { app: 'music', action: 'pause' })).code, 'permission');
});

// v6.8.8.8 session 9A (C1, C2, C3): one name rule (music-library.mjs nameFold) for apps and for the library's names.
const appsTwin = () => createSensesTwins({ behave: new Set(), now: () => Date.UTC(2031, 0, 6, 9) }).apps;
const names = (r) => r.value.matches.map(m => m.name);
test('S9A C1 apps.find: "text edit" and "textedit" find TextEdit; "logic pro" and "LogicPro" find Logic Pro', async () => {
  const a = appsTwin();
  for (const q of ['text edit', 'textedit', 'TextEdit.app']) assert.deepEqual(names(await run(a, 'find', { name: q })), ['TextEdit'], q);
  for (const q of ['logic pro', 'LogicPro', 'Logic Pro']) assert.deepEqual(names(await run(a, 'find', { name: q })), ['Logic Pro'], q);
});
test('S9A C1 apps.find: an exact fold wins over a prefix; a prefix finds the app; a middle of a name does not', async () => {
  const a = appsTwin();
  assert.deepEqual(names(await run(a, 'find', { name: 'tv' })), ['TV'], 'exact TV, not every name that starts with tv');
  assert.deepEqual(names(await run(a, 'find', { name: 'Text' })), ['TextEdit']);
  assert.deepEqual(names(await run(a, 'find', { name: 'Edit' })), []);
});
test('S9A C1 apps.open: "text edit" opens TextEdit, "logic pro" opens Logic Pro, an unknown name is not-found', async () => {
  const a = appsTwin();
  const t = await run(a, 'open', { name: 'text edit' });
  assert.equal(t.ok, true); assert.equal(t.value.opened, true); assert.equal(t.value.app, 'TextEdit');
  assert.equal((await run(a, 'open', { name: 'logic pro' })).value.app, 'Logic Pro');
  const none = await run(a, 'open', { name: 'No Such App' });
  assert.equal(none.ok, false); assert.equal(none.code, 'not-found');
});
test('S9A C1 media.library {has}: true carries the library\'s own spelling; false carries none', async () => {
  const m = media();
  const yes = await run(m, 'library', { has: 'paper lanterns' });
  assert.equal(yes.value.has, true); assert.equal(yes.value.canonical, HIT.title);
  assert.equal((await run(m, 'library', { has: 'the quiet harbors' })).value.canonical, HIT.artist, 'a leading "the" is not part of the fold');
  const no = await run(m, 'library', { has: 'Nothing Like It' });
  assert.equal(no.value.has, false); assert.equal(no.value.canonical, undefined);
});
test('S9A C2 media.library {anyOf}: the first candidate in order that is his, with its index and spelling; null when none', async () => {
  const m = media();
  const r = await run(m, 'library', { anyOf: ['Nothing Like It', 'low tide', 'paper lanterns'] });
  assert.deepEqual(r.value.match, { index: 1, canonical: HIT.album });
  assert.equal(r.value.has, undefined);
  assert.equal((await run(m, 'library', { anyOf: ['Nothing', 'Else'] })).value.match, null);
  assert.equal((await run(m, 'library', { anyOf: [] })).value.match, null);
});
test('S9A C2 media.library {anyOf}: at most 64 candidates are looked at', async () => {
  const m = media();
  const past = Array.from({ length: 64 }, (_, i) => `Unknown ${i}`);
  assert.equal((await run(m, 'library', { anyOf: [...past, HIT.title] })).value.match, null, 'the 65th is not looked at');
  assert.deepEqual((await run(m, 'library', { anyOf: [...past.slice(1), HIT.title] })).value.match, { index: 63, canonical: HIT.title });
});
test('S9A C2 behave music-library-refused: the library stays unreadable for has and anyOf', async () => {
  const r = await run(media('music-library-refused'), 'library', { anyOf: [HIT.title] });
  assert.equal(r.value.readable, false); assert.equal(r.value.error, 'library-unreadable'); assert.equal(r.value.match, undefined);
});
test('S9A C1 media.play library:true: an exact name by fold is resolved to the library\'s spelling, matchedBy exact', async () => {
  const m = media();
  const r = await run(m, 'play', { app: 'music', what: 'paper  LANTERNS', kind: 'song', library: true });
  assert.equal(r.ok, true); assert.equal(r.value.name, HIT.title); assert.equal(r.value.matchedBy, 'exact'); assert.equal(r.value.played, true);
  assert.equal(m.played[0].what, HIT.title, 'played[].what is the resolved name (old: what he said)');
});
test('S9A C3 media.play library:true: one near name resolves, matchedBy near; a far name is none and keeps his words', async () => {
  const m = media();
  const near = await run(m, 'play', { app: 'music', what: 'Paper Lantrns', kind: 'song', library: true });
  assert.equal(near.value.matchedBy, 'near'); assert.equal(near.value.name, HIT.title); assert.equal(near.value.played, true);
  const none = await run(m, 'play', { app: 'music', what: 'Something Else Entirely', kind: 'song', library: true });
  assert.equal(none.value.matchedBy, 'none'); assert.equal(none.value.name, 'Something Else Entirely'); assert.equal(none.value.played, false); assert.equal(none.value.searched, true);
});
test('S9A C1 media.play without library:true: no name and no matchedBy, and it plays as before', async () => {
  const m = media();
  const r = await run(m, 'play', { app: 'music', what: 'Paper Lantrns', kind: 'song' });
  assert.equal(r.value.name, undefined); assert.equal(r.value.matchedBy, undefined); assert.equal(r.value.played, false);
  const ok = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(ok.value.name, undefined); assert.equal(ok.value.matchedBy, undefined); assert.equal(ok.value.played, true);
  const sp = await run(m, 'play', { app: 'spotify', what: HIT.title, kind: 'song', library: true });
  assert.equal(sp.value.matchedBy, undefined, 'the library is Music\'s only');
});

// v6.8.8.8 session 10Z (F4): behave music-not-running: Music is started and answered first, then the play runs and plays; music-launch-hangs:
// Music did not answer within the launch's bound: its search, said as out of time, never played late.
test('F4 music-not-running: a named play plays and says how long the launch took; a play with Music running says none', async () => {
  const m = media('music-not-running');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, true); assert.equal(r.value.state, 'playing'); assert.equal(r.value.launchedMs, 2400); assert.equal(r.value.timedOut, undefined);
  assert.deepEqual(m.played.map(p => [p.played, p.launchedMs]), [[true, 2400]]);
  const running = await run(media(), 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(running.value.played, true); assert.equal('launchedMs' in running.value, false);
  const other = await run(m, 'play', { app: 'spotify', what: HIT.title, kind: 'song' });
  assert.equal('launchedMs' in other.value, false, 'only Music is the not-running app');
});
test('F4 music-launch-hangs: not played, searched and timedOut, ended at the launch bound; Spotify and a next play without the hang are unaffected', async () => {
  const m = await answered('music-launch-hangs');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, false); assert.equal(r.value.searched, true); assert.equal(r.value.timedOut, true);
  assert.equal(m.played[0].played, false); assert.equal(m.played[0].launchEndedAtMs, MEDIA_LAUNCH_LIMITS.deadlineMs); assert.equal(m.played[0].endedAtMs, undefined, 'the launch ran out, not the play');
  assert.equal((await run(m, 'play', { app: 'spotify', what: HIT.title, kind: 'song' })).value.timedOut, undefined);
  assert.equal((await run(media(), 'play', { app: 'music', what: HIT.title, kind: 'song' })).value.played, true);
});
test('F4 the page deadline covers the stand-in\'s longest answer: the launch bound, the play bound and their kill graces', () => {
  assert.ok(MEDIA_PLAY_PAGE_DEADLINE_MS > MEDIA_LAUNCH_LIMITS.deadlineMs + MEDIA_SCRIPT_LIMITS.deadlineMs + 2 * MEDIA_SCRIPT_LIMITS.killGraceMs);
});

// v6.8.8.9 session 6, Gate M (rule 22): the wait for "playing" and the read-only `state` operation come from the one list and the one set of numbers.
test('M1 behave music-starts-late: Music started by this play begins 4 s after; the longer wait (from media-limits.mjs) catches it on the first ask, with the numbers in the answer', async () => {
  assert.ok(MEDIA_PLAYING_WAIT.usualSeconds < 4 && MEDIA_PLAYING_WAIT.afterLaunchSeconds >= 4, 'the late start is past the usual wait and inside the longer one');
  const m = media('music-starts-late');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, true); assert.equal(r.value.state, 'playing'); assert.equal(r.value.launchedMs, 2400); assert.equal(r.value.playingWaitSeconds, MEDIA_PLAYING_WAIT.afterLaunchSeconds);
  assert.equal(m.played.length, 1, 'one ask');
  const usual = await run(media(), 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(usual.value.playingWaitSeconds, MEDIA_PLAYING_WAIT.usualSeconds, 'Music already running: the usual wait'); assert.equal('launchedMs' in usual.value, false);
});
test('M1b media.state is in the one list, is read-only, and the stand-in lists and obeys it', async () => {
  assert.ok(NATIVE_OPERATIONS.media.includes('state'));
  const m = media(); assert.deepEqual(m.manifest().operations, [...NATIVE_OPERATIONS.media]);
  const none = await run(m, 'state', { app: 'music' });
  assert.equal(none.ok, true); assert.equal(none.value.running, false); assert.equal(none.value.state, '');
  const bad = await run(m, 'state', { app: 'tv' }); assert.equal(bad.ok, false); assert.equal(bad.code, 'invalid');
  assert.equal(m.played.length, 0, 'reading the player starts and presses nothing');
  await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  const on = await run(m, 'state', { app: 'music' });
  assert.equal(on.value.running, true); assert.equal(on.value.state, 'playing'); assert.equal(on.value.title, HIT.title); assert.equal(m.played.length, 1, 'still one play: state wrote nothing');
});
test('M1b behave music-played-after-stop: a play that did not report started does start, and state says so', async () => {
  const m = media('music-played-after-stop', 'media-found-not-playing');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.value.played, false, 'the play itself did not report it playing');
  const s = await run(m, 'state', { app: 'music' });
  assert.equal(s.value.state, 'playing'); assert.equal(s.value.title, HIT.title);
  const plain = media('media-found-not-playing'); await run(plain, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal((await run(plain, 'state', { app: 'music' })).value.state, 'stopped', 'without the behaviour it stayed stopped');
});

// v6.8.8.9 session 7, Gate H4 (rule 22): Music takes the track and stays paused until a second play; the play is sent again once a second (every fifth
// 0.2 s read) to the end of the wait, and the answer says how many plays were sent. Swift-only text is held equal below.
test('H4 behave music-paused-until-second-play, Music running: played on the first ask, playSent 2; a plain play sent 1; a name not in the library is not found', async () => {
  const m = media('music-paused-until-second-play');
  const r = await run(m, 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(r.ok, true); assert.equal(r.value.played, true); assert.equal(r.value.state, 'playing'); assert.equal(r.value.playSent, 2); assert.equal('launchedMs' in r.value, false);
  assert.equal(m.played.length, 1, 'one ask of Music'); assert.equal(m.played[0].playSent, 2);
  const plain = await run(media(), 'play', { app: 'music', what: HIT.title, kind: 'song' });
  assert.equal(plain.value.played, true); assert.equal(plain.value.playSent, 1);
  const miss = await run(media('music-paused-until-second-play'), 'play', { app: 'music', what: 'A Made-Up Name Not In The Library', kind: 'album' });
  assert.equal(miss.value.played, false); assert.equal(miss.value.searched, true);
});
test('H4 the Swift wait sends play again every fifth read to the end of the wait, only while paused or stopped on what was asked for, and counts the plays', async () => {
  const swift = readFileSync(new URL('./Senses/MediaModule.swift', import.meta.url), 'utf8');
  const wait = /func playingWaitAgain[\s\S]*?\n\}\n/.exec(swift)?.[0] ?? '';
  assert.ok(wait, 'playingWaitAgain is found');
  assert.match(wait, /repeat \\\(max\(1, seconds \* 5\)\) times/, 'five reads a second to the end of the wait'); assert.match(wait, /delay 0\.2/); assert.equal(MEDIA_PLAYING_WAIT.everySeconds, 0.2);
  assert.match(wait, /k mod 5 is 0 and \(player state is paused or player state is stopped\)/, 'once a second, only paused or stopped');
  assert.match(wait, /if \\\(onWanted\) then set again to true/, 'only on what was asked for'); assert.match(wait, /set sent to sent \+ 1/);
  assert.match(swift, /let PLAYLIST_WAIT = playingWaitAgain\(seconds: waitSeconds, onWanted: "\(name of current playlist\) is \(name of want\)"\)/);
  assert.match(swift, /let TRACK_WAIT = playingWaitAgain\(seconds: waitSeconds, onWanted: "\(persistent ID of current track\) is \(persistent ID of want\)"\)/);
  assert.match(swift, /& tab & cs & tab & sent"\)/, 'the track answer returns sent as its 7th field'); assert.ok(swift.includes('& same & tab & \\"\\" & tab & sent'), 'and the playlist answer too');
  assert.match(swift, /func playOutcome\(_ parts: \[String\]\) -> \(playing: Bool, state: String, cloudStatus: String, sent: Int\)/);
  assert.equal((swift.match(/"playSent": o\.sent/g) ?? []).length, 2, 'both answers carry playSent');
});

/* v6.8.8.13 s1 (A3, rule 22): the stand-in's first ask of each app, as MediaModule.swift: budgets from media-limits.mjs mediaBudget,
   which apps have answered from desktop-bridge.mjs desktopConfirmedAfter. */
const NAMES = { music: 'Music', tv: 'TV', spotify: 'Spotify' };
const press = (m, app, action = 'pause') => run(m, 'control', { app, action });
const lastRead = (m) => m.automation.reads.at(-1);
const FIRST = (app, launch = false) => ({ app, launch, first: true, eventSeconds: MEDIA_FIRST_GRANT_LIMITS.appleEventTimeoutSeconds, deadlineMs: MEDIA_FIRST_GRANT_LIMITS.deadlineMs });
const NEXT = (app, launch = false) => { const l = launch ? MEDIA_LAUNCH_LIMITS : MEDIA_SCRIPT_LIMITS; return { app, launch, first: false, eventSeconds: l.appleEventTimeoutSeconds, deadlineMs: l.deadlineMs }; };

for (const app of Object.keys(NAMES)) {
  test(`A3 ${app}: first ask unanswered is AUTOMATION_PENDING, then answered, then the ordinary budget; a refusal starts it over`, async () => {
    const behave = new Set(['media-automation-pending']), m = createSensesTwins({ behave }).media, bundle = MEDIA_APP_BUNDLES[app];
    for (let i = 0; i < 2; i++) {
      const r = await press(m, app);
      assert.deepEqual([r.ok, r.code, r.cls, r.message], [false, 'AUTOMATION_PENDING', 'denied', mediaPendingLine(NAMES[app])]);
      assert.deepEqual(lastRead(m), FIRST(app)); assert.deepEqual(m.automation.confirmed, []);
    }
    assert.deepEqual(m.pressed, [], 'nothing was pressed while macOS asked');
    behave.delete('media-automation-pending');
    assert.equal((await press(m, app)).ok, true); assert.deepEqual(lastRead(m), FIRST(app)); assert.deepEqual(m.automation.confirmed, [bundle]);
    assert.equal((await press(m, app)).ok, true); assert.deepEqual(lastRead(m), NEXT(app));
    for (const other of Object.keys(NAMES).filter(a => a !== app)) { await press(m, other); assert.deepEqual(lastRead(m), FIRST(other), `${app} answering says nothing of ${other}`); }
    behave.add('media-denied');
    assert.equal((await press(m, app)).code, 'permission'); assert.ok(!m.automation.confirmed.includes(bundle));
    assert.equal(m.automation.confirmed.length, 2, 'the other two stay');
    behave.delete('media-denied');
    await press(m, app); assert.deepEqual(lastRead(m), FIRST(app), 'first again');
  });
}
test('A3 a named play: a closed Music is started on the first budget and the play then on the ordinary one; an unanswered question is said, nothing played; Spotify sends no script', async () => {
  const closed = media('music-not-running'), what = { app: 'music', what: HIT.title, kind: 'song' };
  assert.equal((await run(closed, 'play', what)).value.played, true);
  assert.deepEqual(closed.automation.reads, [FIRST('music', true), NEXT('music')]);
  closed.automation.reads.length = 0; await run(closed, 'play', what);
  assert.deepEqual(closed.automation.reads, [NEXT('music', true), NEXT('music')]);
  for (const behave of [['media-automation-pending'], ['media-automation-pending', 'music-not-running'], ['music-launch-hangs'], ['media-hangs']]) {
    const m = media(...behave), r = await run(m, 'play', what);
    assert.deepEqual([r.code, r.message], ['AUTOMATION_PENDING', mediaPendingLine('Music')], behave.join());
    assert.equal(m.automation.reads.length, 1, 'no second script'); assert.deepEqual(m.played, []);
  }
  const sp = media('media-automation-pending');
  assert.equal((await run(sp, 'play', { app: 'spotify', what: HIT.title, kind: 'song' })).ok, true); assert.deepEqual(sp.automation.reads, []);
});
