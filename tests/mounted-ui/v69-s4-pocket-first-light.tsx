// v6.9 session 4, Gate B — First Light on TIA's iPhone app (src/pocket/firstLight.ts) and her welcome clips. In a real headless Chromium, on the real TIA Link and Remote
// access (../support/pocket-app/film.mjs drives it, turning the film by hand; rig.mjs is the pretend Mac); and, on their own: where the film leaves her, whose turn a clip is,
// which day it is, and her body under a film. Proven: it waits for the Mac's real answer and for nothing made up; it says there is no signal, without a voice, when there is none;
// the first tap gives it its sound in the tap itself and Skip never does; it plays by itself once a day and not over anything he asked for; his clips stay on the phone.
// Chromium is not Safari: what an iPhone does with sound is Ty's to hear. No date of today matters here. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves, provesAsync } from '../support/evidence';
import { createTiaBody, ALTITUDE, LOOKS, type FilmFrame } from '../../src/pocket/tiaBody';
import { createTake, dayOf, DOWN, FORMED, GO, HOLD, LANDED, NO_SIGNAL, SAY, SCORE, SCORES, SKIP, HUSHED } from '../../src/pocket/firstLight';
import { midi, samplesOf } from '../../src/pocket/firstLightSound';
import { BUILT_IN, ClipProblem, MAX_BYTES, nextWelcome, readClip } from '../../src/pocket/welcomeClips';
import { FIRST_LIGHT_SOUNDS, PIANO_KEYS } from '../../scripts/remote/first-light-files.mjs';

type Any = any;
const ID = 'v69.s4.pocket_first_light.', WELCOME = 'Welcome back, boss. What are we working on today?', ALONE = 'No signal, boss. I’m slower on my own, but I’ve got your day.', same = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < .5, `${what}: ${a} and ${b}`);

/* ── her body, on a canvas that only writes down what is drawn ── */
const arcs: number[][] = [], pen: Any = new Proxy({}, { get: (_t, k) => (k === 'arc' ? (...a: number[]) => { arcs.push(a); } : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
const canvases = Object.getPrototypeOf(document.createElement('canvas')); canvases.getContext = (kind: string) => (kind === '2d' ? pen : null);
const host = document.createElement('div'); for (const [k, v] of [['clientWidth', 440], ['clientHeight', 956]] as const) Object.defineProperty(host, k, { value: v });
let ticks: Array<(t: number) => void> = [], clock = 0; const turn = (n: number) => { for (let i = 0; i < n; i++) { const f = ticks; ticks = []; for (const g of f) g(clock += 16); } };
const body = createTiaBody(host, { flat: true, reduced: () => false, hidden: () => false, raf: f => ticks.push(f), caf: () => { ticks = []; } }); body.start(); body.sit('now'); body.look('rest'); turn(200);
const take = createTake(body), [nx, ny, nr] = ALTITUDE.now(440, 956), at = (f: FilmFrame) => [f.x, f.y, f.r] as const, there = (f: FilmFrame, what: string) => { same(f.x, nx, `${what} x`); same(f.y, ny, `${what} y`); same(f.r, nr, `${what} r`); };

proves({ claim: undefined as never, id: `${ID}each_way_the_film_ends_leaves_her_where_she_sits_on_now`, evidence: 'production-behavior', sourceRef: 'pocket/firstLight.ts createTake at, alone, skipping' }, () => {
  const end = take.at(LANDED).frame, none = take.alone(DOWN + 1.25, HOLD, 6).frame, skipped = take.skipping(SKIP, () => take.at(5.2)).frame;
  there(end, 'the end'); there(none, 'no signal'); there(skipped, 'skipped'); for (const f of [end, none, skipped]) { assert.equal(f.node, null, 'her points are her own again'); assert.ok(f.hole < .004); assert.ok(f.night < 1e-6, 'the hour he has'); assert.ok(Math.abs(f.net - 1) < .01); }
  assert.deepEqual(none.look.tint.map(v => +v.toFixed(3)), [...LOOKS.alone.tint], 'grey'); assert.ok(Math.abs(skipped.mix - body.own().mix) < 1e-6);
  const [x, , r] = at(take.at(2).frame); assert.ok(x === 220 && r < nr, 'and it began in the middle, small');
});
proves({ claim: undefined as never, id: `${ID}no_frame_jumps_from_the_black_hole_to_now_whoever_answers`, evidence: 'production-behavior', sourceRef: 'pocket/firstLight.ts createTake' }, () => {
  const smooth = (from: number, to: number, f: (t: number) => FilmFrame, what: string) => { let was = at(f(from)); for (let t = from + 1 / 60; t < to; t += 1 / 60) { const now = at(f(t)); now.forEach((v, i) => assert.ok(Math.abs(v - was[i]!) < 40, `${what} at ${t.toFixed(2)}: ${was} to ${now}`)); was = now; } };
  smooth(0, LANDED, t => take.at(t).frame, 'the film'); for (const from of [0, .6, HOLD]) smooth(0, DOWN + 1.25, l => take.alone(l, from, 2).frame, `no signal from ${from}`); for (const from of [.5, 5, 8.4]) smooth(0, SKIP, k => take.skipping(k, () => take.at(from)).frame, `skip from ${from}`);
  // Held, nothing but the stars and the disc moves.
  const [a, b] = [take.at(HOLD, 1).frame, take.at(HOLD, 5).frame]; assert.deepEqual(at(a).slice(0, 2), at(b).slice(0, 2)); assert.ok(b.clock > a.clock);
  assert.ok(FORMED < 3.35 && GO < SAY && SAY < LANDED);
});
proves({ claim: undefined as never, id: `${ID}a_film_holds_her_body_frame_by_frame_and_gives_her_back_from_exactly_there`, evidence: 'production-behavior', sourceRef: 'pocket/tiaBody.ts film' }, () => {
  const f = take.at(5.2).frame; arcs.length = 0; const drawn = body.frames(); body.film(f, .016); assert.equal(body.frames(), drawn + 1); assert.ok(body.filming()); assert.ok(arcs.some(a => a[0] === f.x && a[1] === f.y && a[2] === f.r), 'she is drawn where the film has her');
  turn(5); assert.equal(body.frames(), drawn + 1, 'and by nobody else meanwhile'); same(body.place().r, f.r, 'held'); assert.deepEqual(body.size(), { W: 440, H: 956 });
  body.spark(3, 1, [1, 0, 0]); body.wave(3, [1, 0, 0]); body.film(take.at(LANDED).frame, .016); body.clear(); body.film(null); assert.equal(body.filming(), false); there({ ...f, ...body.place() } as FilmFrame, 'given back'); turn(60); there({ ...f, ...body.place() } as FilmFrame, 'a second later'); assert.ok(body.frames() > drawn + 20);
  body.film(f, .016); body.film(null); turn(200); there({ ...f, ...body.place() } as FilmFrame, 'let go of in the middle, she goes there by herself');
});
body.destroy();

proves({ claim: undefined as never, id: `${ID}the_music_asks_only_for_recordings_the_mac_serves_and_a_missing_signal_has_no_voice`, evidence: 'production-behavior', sourceRef: 'pocket/firstLight.ts SCORES; firstLightSound.ts samplesOf; first-light-files.mjs' }, () => {
  const wanted = samplesOf(...SCORES); assert.ok(wanted.length > 25); for (const k of wanted) assert.ok(PIANO_KEYS.includes(k), k); assert.equal(FIRST_LIGHT_SOUNDS.length, 47); assert.equal(midi('A4'), 69); assert.equal(midi('C#3'), 49); assert.equal(midi('Bb2'), 46);
  assert.equal(SCORE.filter(e => e[1] === 'voice').length, 1); assert.ok(HUSHED.every(e => e[1] === 'note')); assert.equal(NO_SIGNAL.map(w => w[0]).join(''), ALONE); assert.equal(BUILT_IN.words.map(w => w[0]).join(''), WELCOME);
});
proves({ claim: undefined as never, id: `${ID}the_day_is_his_own_calendars_and_clips_take_turns_and_never_twice_running`, evidence: 'production-behavior', sourceRef: 'pocket/firstLight.ts dayOf; welcomeClips.ts nextWelcome' }, () => {
  assert.equal(dayOf(new Date(2031, 0, 5, 23, 59)), '2031-01-05'); assert.equal(dayOf(new Date(2031, 0, 6, 0, 1)), '2031-01-06');
  assert.equal(nextWelcome([], null), 'built-in'); assert.equal(nextWelcome([], 'built-in'), 'built-in', 'she has only the one');
  for (const ids of [['a'], ['a', 'b'], ['a', 'b', 'c']]) { let last: string | null = null; const seen = new Set<string>(); for (let i = 0; i < 20; i++) { const n = nextWelcome(ids, last); assert.notEqual(n, last); seen.add(n); last = n; } assert.equal(seen.size, ids.length + 1); }
  assert.equal(nextWelcome(['b'], 'gone'), 'built-in', 'the last one was deleted');
});
await provesAsync({ claim: undefined as never, id: `${ID}a_clip_is_looked_at_before_it_is_kept`, evidence: 'production-behavior', sourceRef: 'pocket/welcomeClips.ts readClip' }, async () => {
  const file = (n: number) => Object.assign(new Blob([new Uint8Array(n)], { type: 'audio/wav' }), { name: 'x.wav' }), no = async (n: number, measure: () => Promise<number>, re: RegExp) => assert.rejects(readClip(file(n), measure), (e: Error) => e instanceof ClipProblem && re.test(e.message));
  let asked = 0; await no(MAX_BYTES + 1, async () => { asked++; return 1; }, /over 2 MB/); assert.equal(asked, 0, 'a heavy one is not even read');
  await no(0, async () => 1, /empty/); await no(10, async () => 12.01, /12\.0 seconds long.*12 seconds at most/); await no(10, async () => 0, /no sound/); await no(10, async () => { throw new Error('x'); }, /cannot read that as a sound/);
  const ok = await readClip(file(10), async () => 12); assert.deepEqual([ok.name, ok.seconds, ok.bytes.byteLength], ['x.wav', 12, 10]);
});

/* ── in the browser ── */
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/pocket-app/film.mjs')], { encoding: 'utf8', timeout: 150_000, maxBuffer: 1 << 24 }), line = String(run.stdout ?? '').trim().split('\n').pop();
let r: Any; try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
if (process.env.POCKET_TIMES) console.error(String(run.stderr));
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `${ID}${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  proves(what, () => { assert.equal(r.failed, undefined, r.failed); for (const k of keys) { assert.ok(r[k] !== undefined, `the drive never reached ${k}`); assert.equal(r[k]?.error, undefined, `${k}: ${r[k]?.error}`); } check(...keys.map(k => r[k])); });
}
const quiet = (s: Any) => { assert.deepEqual(s.made, []); assert.equal(s.resumed, 0); assert.equal(s.session, 'auto'); };

sees('it_waits_at_the_black_hole_for_the_macs_real_answer_and_goes_on_when_it_comes', ['slow'], 'pocket/firstLight.ts run; app.ts homeLine; main.tsx Home', s => {
  assert.equal(s.day, true, 'today is noted'); assert.equal(s.first.film, 'film'); assert.ok(s.first.hidden, 'Now stands aside'); assert.ok(s.first.stage && s.first.skip && s.first.tap, 'Skip, and Tap for sound');
  assert.equal(s.early.word, ''); for (const h of s.held) { assert.equal(h.T, HOLD, 'it goes no further'); assert.equal(h.mode, 'run'); } assert.deepEqual(s.held.map((h: Any) => h.word), ['Looking for home', 'Still looking for home']);
  assert.ok(s.on.T > HOLD && s.on.mode === 'run', 'the first welcome of the line lets it go on'); quiet(s.before);
});
sees('her_states_come_in_their_order_with_four_bars_for_his_phone_and_the_hole_gives_its_memory_back', ['slow', 'states'], 'pocket/firstLight.ts WORDS, at; tiaBody.ts drawHole, dropHole', (s, t) => {
  assert.deepEqual(t.seen, ['Listening', 'Looking', 'Thinking', 'Document work', 'Answering your phone', 'Dreaming', 'Checking', 'Speaking']); assert.deepEqual(t.bars, [1, 1, 1, 1]); assert.ok(t.hidden, 'Now is still aside');
  assert.deepEqual(s.gl, { made: 1, dropped: 0 }); assert.deepEqual(t.gl, { made: 1, dropped: 1 });
});
sees('she_lands_on_now_says_her_line_word_by_word_and_now_is_itself_again', ['landing'], 'pocket/firstLight.ts typed; screens.tsx Now', l => {
  assert.equal(l.landing.film, 'landing'); assert.equal(l.landing.hidden, false); assert.ok(!l.landing.skip && !l.landing.tap); assert.equal(l.landing.hello, WELCOME); assert.ok(l.words.length > 4 && l.words.every((w: string) => WELCOME.startsWith(w))); assert.equal(l.words.at(-1), WELCOME); assert.equal(l.last, 'built-in');
  assert.ok(l.over); assert.equal(l.after.film, null); assert.equal(l.after.stage, false); assert.match(l.after.hello, /, boss\. One thing needs your decision\.$/); quiet(l.sound);
});
sees('it_plays_by_itself_once_a_day_and_not_right_after_pairing', ['pairing', 'sameDay', 'nextDay'], 'pocket/main.tsx isDue; firstLight.ts playedToday', (p, s, n) => { assert.equal(p.film, null); assert.equal(p.day, null); assert.equal(s.film, null); assert.equal(s.stage, false); assert.equal(n.film, 'film'); });
sees('a_notice_calm_and_reduce_motion_are_not_kept_waiting_by_it', ['notice', 'calm', 'reduced'], 'pocket/main.tsx isDue', (n, c, m) => { assert.equal(n.film, null); assert.equal(n.day, null, 'the day is still his'); assert.equal(c.auto.film, null); assert.equal(m.film, null); assert.equal(m.day, null); });
sees('the_first_tap_gives_it_its_sound_in_the_tap_itself_at_the_devices_own_rate', ['tap', 'sounding'], 'pocket/firstLight.ts tap; firstLightSound.ts unlock', (t, s) => {
  assert.deepEqual(t.first, { made: 1, resumed: 1, resumedAs: 'playback', session: 'playback' }, 'made, resumed and told what it is before the tap was over'); assert.deepEqual(s.made, [null], 'no rate of our own'); assert.equal(s.mode, 'run', 'a tap is not a skip');
  assert.ok(s.T >= 5 && s.T < 6, 'the film did not start again'); assert.ok(s.notes > 30); assert.equal(s.voice, 1); assert.equal(s.tap, false); assert.deepEqual([s.more.made, s.more.resumed], [1, 1], 'a second tap asks for nothing');
});
sees('a_yes_she_needs_there_or_arriving_sends_the_film_straight_to_now_with_its_card', ['asksMid', 'asksThere'], 'pocket/main.tsx Home asksYes', (m, t) => {
  assert.equal(m.before.mode, 'run', 'it was playing when the card came');
  for (const [s, what] of [[m, 'arriving'], [t, 'already there']]) { assert.ok(s.over, what); assert.equal(s.after.film, null, what); assert.equal(s.after.stage, false, what); assert.equal(s.after.hidden, false, what); assert.match(s.need ?? '', /answer it on your Mac|say yes or no/, `${what}: the card is on Now`); }
});
sees('skip_works_while_a_replay_still_waits_for_its_sound', ['replaySkip'], 'pocket/firstLight.ts step: the wait holds the run only', s => { assert.equal(s.waiting.T, 0, 'it was still waiting'); assert.equal(s.waiting.mode, 'run'); assert.ok(s.over, 'the skip ran to its end'); assert.equal(s.after.film, null); assert.equal(s.after.hidden, false); });
sees('talking_to_her_ends_it_at_once_and_the_microphones_own_setting_stands', ['toTalk'], 'pocket/main.tsx go, quiet; firstLightSound.ts close', t => { assert.ok(t.over); assert.equal(t.closed, 1); assert.equal(t.session, 'play-and-record'); assert.equal(t.film, null); });
sees('skip_goes_to_now_and_asks_for_no_sound', ['skip'], 'pocket/firstLight.ts skip, skipping', s => { assert.deepEqual([s.made, s.resumed, s.session], [0, 0, 'auto']); assert.equal(s.mode, 'skip'); assert.equal(s.landing.film, 'landing'); assert.equal(s.landing.typing, false, 'he skipped her line'); assert.equal(s.after.film, null); assert.equal(s.after.hidden, false); assert.equal(s.last, null, 'and it is still that line’s turn'); });
sees('replay_is_heard_from_its_first_frame_and_plays_for_him_who_asked_for_calm', ['calm'], 'pocket/settings.tsx FirstLight; main.tsx replay', c => { assert.deepEqual(c.replay, { made: 1, resumed: 1, session: 'playback' }); assert.equal(c.tap, false); assert.equal(c.T, 0, 'it waits for its sound'); });
sees('after_six_seconds_without_the_mac_she_says_so_in_words_and_never_in_a_voice', ['away'], 'pocket/firstLight.ts lose, alone', a => {
  assert.equal(a.wait.mode, 'run'); assert.ok(a.a.held > 6 && a.a.held < 6.1); assert.equal(a.a.mode, 'alone'); assert.equal(a.a.word, ''); assert.equal(a.mid.film, 'film'); assert.equal(a.landed.film, 'landing'); assert.equal(a.said.said, ALONE); assert.equal(a.after.film, null); assert.match(a.after.hello, /finding home/); quiet(a.sound);
});
sees('a_door_that_is_shut_is_said_at_once_and_a_skip_without_the_mac_lands_there_too', ['shut', 'skipAlone'], 'pocket/firstLight.ts run, skipping', (s, k) => { assert.equal(s.a.mode, 'alone'); assert.equal(s.a.held, 0, 'it did not pretend to look'); assert.equal(s.said.hello, ALONE); assert.equal(k.hello, ALONE); });
sees('without_webgl2_it_is_drawn_flat_and_lands_as_well', ['flat'], 'pocket/tiaBody.ts flatPainter', f => { assert.equal(f.word, 'Document work'); assert.ok(f.colours > 12, `${f.colours} colours`); assert.equal(f.landing.film, 'landing'); });
sees('his_clips_are_checked_kept_on_the_phone_only_and_deleted', ['refused', 'added', 'deleted'], 'pocket/settings.tsx FirstLight; welcomeClips.ts', (n, a, d) => {
  assert.match(n.said.words, /cannot read that as a sound/); assert.match(n.said.heavy, /over 2 MB/); assert.match(n.said.long, /12\.6 seconds long/); assert.deepEqual(n.list, [WELCOME]);
  assert.deepEqual(a.list, [WELCOME, 'Ready when you are, boss.', 'quiet.wav']); assert.deepEqual(a.db, [['ready.wav', 'Ready when you are, boss.', 24044], ['quiet.wav', '', 16044]]); assert.deepEqual(a.heard, { names: ['Stop “Ready when you are, boss.”'], session: 'playback' }, 'he hears it first'); assert.equal(a.stopped, 'auto'); assert.deepEqual(a.sent, [], 'nothing was sent to the Mac or anywhere');
  assert.match(a.command, /pocket-tts generate --voice azelma --text "[^"]+" --output-path ~\/Desktop\/tia-welcome-2\.wav$/); assert.ok(a.credit); assert.deepEqual(d, [WELCOME, 'quiet.wav']);
});
sees('she_takes_them_in_turn_with_their_own_words_or_none', ['turns'], 'pocket/welcomeClips.ts chooseWelcome; firstLight.ts', t => { assert.deepEqual(t.map((x: Any) => x[1]), [WELCOME, 'Ready when you are, boss.', null, WELCOME]); });
sees('its_sounds_are_kept_apart_from_the_app_and_play_when_the_mac_cannot_be_reached', ['kept'], 'pocket/sw.ts sound, everySound', k => { assert.ok(k.app.length > 3 && !k.app.some((p: string) => p.includes('/audio/')), 'putting the app in does not wait for them'); assert.equal(k.status, 200); assert.equal(k.bytes, 51_351); });
sees('nothing_in_the_page_broke', [], 'src/pocket', () => { assert.deepEqual(r.errors, []); });
const DRIVEN = ['src/pocket/firstLight.ts', 'src/pocket/firstLightSound.ts', 'src/pocket/welcomeClips.ts', 'src/pocket/tiaBody.ts', 'src/pocket/main.tsx', 'src/pocket/settings.tsx', 'src/pocket/screens.tsx', 'src/pocket/app.ts', 'src/pocket/pocket.css', 'src/pocket/sw.ts'];
sees('what_was_driven_is_in_the_packed_app', [], 'scripts/remote/pocket-assets.mjs bundlePocket', () => { for (const f of DRIVEN) assert.ok(r.sources.includes(f), f); });

finishEvidenceSuite('v69-s4-pocket-first-light');
