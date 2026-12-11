// v6.8.8.7 session 4, Gates H5 and C5, rewritten in v6.8.8.8 session 3, Gate R (rule 19): the replay-commands probe step (the
// on-device command read as two small questions, both candidates of the first). Its pure judges (readingRight, pairRight,
// rowRight, commandMetrics, commandWinner), the made-up dataset, the step's place in stage replay-1, and whole runs against a
// stand-in launcher (a perfect twin, a trigger-happy one, one that reads only the first of two, one that fails). The run uses
// the app's own commandRead.ts (bundled) with a stubbed `senses` through ctx.fetchImpl. Made-up sentences; no clock of today.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readingRight, pairRight, rowRight, commandMetrics, commandWinner, commandPrefix, SAMPLE_KINDS, COMMAND_RIGHT_SHARE, appCode, run } from './probes/replay-commands.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
let app;
before(async () => { app = await appCode(root); });

const OPEN_MUSIC = { kind: 'open_app', name: 'Music' }, PLAY = { kind: 'media', app: 'music', action: 'play' };
const read = (o) => ({ what: null, whatIs: null, ...o });

test('readingRight: an app, by name; case, punctuation and .app do not matter', () => {
  assert.equal(readingRight(null, null), true); assert.equal(readingRight(null, { kind: 'open_app', name: 'Music' }), false, 'a false start');
  assert.equal(readingRight({ kind: 'open_app', name: 'Logic Pro' }, { kind: 'open_app', name: 'logic pro.app' }), true);
  assert.equal(readingRight(OPEN_MUSIC, { kind: 'open_app', name: 'Notes' }), false); assert.equal(readingRight(OPEN_MUSIC, null), false); assert.equal(readingRight(OPEN_MUSIC, read({ kind: 'media', app: 'music', action: 'play' })), false, 'another kind');
});

test('readingRight: media, a plain press and a named play', () => {
  assert.equal(readingRight(PLAY, read({ ...PLAY })), true); assert.equal(readingRight({ kind: 'media', action: 'play' }, read({ ...PLAY })), true, 'no app wanted means Music');
  assert.equal(readingRight({ kind: 'media', app: 'music', action: 'next' }, read({ kind: 'media', app: 'tv', action: 'next' })), false, 'the app counts'); assert.equal(readingRight({ kind: 'media', app: 'music', action: 'next' }, read({ kind: 'media', app: 'music', action: 'previous' })), false);
  assert.equal(readingRight(PLAY, read({ ...PLAY, what: 'Harbor Lights', whatIs: 'song' })), false, 'a plain play that was read as a named one is wrong');
  const named = { kind: 'media', app: 'music', action: 'play', what: 'Harbor Lights', whatIs: 'song' };
  assert.equal(readingRight(named, read({ ...PLAY, what: 'harbor lights', whatIs: 'song' })), true, 'the name as he said it, case aside'); assert.equal(readingRight(named, read({ ...PLAY, what: 'Harbor Lights (Live)', whatIs: 'song' })), true, 'it may carry more');
  assert.equal(readingRight(named, read({ ...PLAY, what: 'Harbor Lights', whatIs: 'unsure' })), false, 'what it is counts'); assert.equal(readingRight(named, read({ ...PLAY })), false, 'no name read'); assert.equal(readingRight(named, read({ ...PLAY, what: 'Paper Lanterns', whatIs: 'song' })), false);
  assert.equal(readingRight({ kind: 'media', app: 'spotify', action: 'play', what: 'Rainy Commute' }, read({ kind: 'media', app: 'spotify', action: 'play', what: 'Rainy Commute', whatIs: 'unsure' })), true, 'no kind wanted: any');
});

test('readingRight: a timer is judged by its length in seconds, so the unit he said does not matter', () => {
  const t = (o) => ({ kind: 'timer', action: 'set', ...o });
  assert.equal(readingRight(t({ amount: 90, unit: 'seconds' }), t({ amount: 1.5, unit: 'minutes', label: null })), true, '90 seconds is 1.5 minutes');
  assert.equal(readingRight(t({ amount: 90, unit: 'seconds' }), t({ amount: 90, unit: 'seconds' })), true); assert.equal(readingRight(t({ amount: 3, unit: 'hours' }), t({ amount: 180, unit: 'minutes' })), true);
  assert.equal(readingRight(t({ amount: 30, unit: 'seconds' }), t({ amount: 30, unit: 'minutes' })), false, '30 minutes for 30 seconds is the miss he saw live'); assert.equal(readingRight(t({ amount: 5, unit: 'minutes' }), t({ amount: 6, unit: 'minutes' })), false);
  assert.equal(readingRight(t({ amount: 5, unit: 'minutes' }), t({ amount: '5', unit: 'minutes' })), true, 'an amount as text'); assert.equal(readingRight(t({ amount: 5, unit: 'minutes' }), t({ amount: null, unit: 'minutes' })), false, 'no amount'); assert.equal(readingRight(t({ amount: 5, unit: 'minutes' }), t({ amount: 5 })), false, 'no unit');
  assert.equal(readingRight(t({ amount: 12, unit: 'minutes', label: 'bread' }), t({ amount: 12, unit: 'minutes', label: 'bread' })), true); assert.equal(readingRight(t({ amount: 12, unit: 'minutes', label: 'bread' }), t({ amount: 12, unit: 'minutes', label: null })), false, 'a label that was asked for is kept');
  assert.equal(readingRight({ kind: 'timer', action: 'cancel' }, { kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null }), true, 'cancel needs no length'); assert.equal(readingRight({ kind: 'timer', action: 'time_left' }, { kind: 'timer', action: 'time_left' }), true);
  assert.equal(readingRight({ kind: 'timer', action: 'time_left' }, { kind: 'timer', action: 'cancel' }), false); assert.equal(readingRight(t({ amount: 5, unit: 'minutes' }), { kind: 'timer', action: 'cancel' }), false);
});

test('readingRight: a shortcut by its exact name, a browser page or search (a site is the same with its scheme, www and slash), the browser he named, and the calendar kinds', () => {
  assert.equal(readingRight({ kind: 'shortcut', name: 'Morning Mode' }, { kind: 'shortcut', name: 'Morning Mode' }), true); assert.equal(readingRight({ kind: 'shortcut', name: 'Morning Mode' }, { kind: 'shortcut', name: 'Yurt Lights On' }), false);
  const open = { kind: 'browser', action: 'open', target: 'apple.com' };
  assert.equal(readingRight(open, { kind: 'browser', browser: null, action: 'open', target: 'https://www.apple.com/' }), true, 'scheme, www and the closing slash do not matter'); assert.equal(readingRight(open, { kind: 'browser', browser: null, action: 'open', target: 'HTTP://apple.com' }), true);
  assert.equal(readingRight({ kind: 'browser', action: 'open', target: 'example.net/trails' }, { kind: 'browser', browser: null, action: 'open', target: 'https://www.example.net/trails' }), true, 'a path counts'); assert.equal(readingRight(open, { kind: 'browser', browser: null, action: 'open', target: 'apple.org' }), false);
  assert.equal(readingRight(open, { kind: 'browser', browser: null, action: 'search', target: 'apple.com' }), false, 'a page is not a search');
  const search = { kind: 'browser', action: 'search', target: 'used bicycle prices' };
  assert.equal(readingRight(search, { kind: 'browser', browser: null, action: 'search', target: 'Used bicycle prices near me' }), true, 'the words he said, with more allowed'); assert.equal(readingRight(search, { kind: 'browser', browser: null, action: 'search', target: 'bicycles' }), false);
  assert.equal(readingRight({ ...search, browser: 'Safari' }, { kind: 'browser', browser: 'Safari', action: 'search', target: 'used bicycle prices' }), true); assert.equal(readingRight({ ...search, browser: 'Safari' }, { kind: 'browser', browser: null, action: 'search', target: 'used bicycle prices' }), false, 'a named browser is kept');
  assert.equal(readingRight(search, { kind: 'browser', browser: 'Firefox', action: 'search', target: 'used bicycle prices' }), false, 'a browser he did not name is wrong');
  for (const kind of ['calendar_event', 'reminder']) { assert.equal(readingRight({ kind }, { kind }), true, `${kind}: the kind is the whole command`); assert.equal(readingRight({ kind }, null), false); }
  assert.equal(readingRight({ kind: 'calendar_event' }, { kind: 'reminder' }), false, 'an event is not a reminder');
});

test('pairRight: both readings, in his order, and only two', () => {
  const a = { kind: 'open_app', name: 'Spotify' }, b = read({ kind: 'media', app: 'spotify', action: 'play' });
  assert.equal(pairRight([a, b], [a, b]), true); assert.equal(pairRight([a, b], [b, a]), false, 'his order');
  assert.equal(pairRight([a, b], [a]), false, 'one of two'); assert.equal(pairRight([a, b], []), false); assert.equal(pairRight([a, b], null), false); assert.equal(pairRight([a, b], [a, b, a]), false, 'a third is wrong');
  assert.equal(pairRight([a, b], [a, read({ kind: 'media', app: 'spotify', action: 'pause' })]), false, 'the second\'s details count');
  assert.equal(pairRight([{ kind: 'open_app', name: 'Logic Pro' }, b], [{ kind: 'open_app', name: 'logic pro.app' }, b]), true, 'as a single is judged');
  assert.equal(pairRight([a, a], [a, a]), true, 'two of the same kind');
});

test('rowRight: a single is one reading and nothing after it; a pair is both; a stay is a false start when the first question named a kind', () => {
  const ok = { ok: true, runs: true, firstMs: 5, ms: 9 };
  assert.equal(rowRight({ ...ok, want: OPEN_MUSIC, gots: [OPEN_MUSIC], first: 'open_app', then: 'none' }), true);
  assert.equal(rowRight({ ...ok, want: OPEN_MUSIC, gots: [OPEN_MUSIC], first: 'open_app', then: 'media' }), false, 'a second thing named after a single command is wrong');
  assert.equal(rowRight({ ...ok, want: OPEN_MUSIC, gots: [OPEN_MUSIC, PLAY], first: 'open_app', then: 'none' }), false, 'two readings for one command'); assert.equal(rowRight({ ...ok, want: OPEN_MUSIC, gots: [], first: 'none', then: 'none' }), false, 'nothing read');
  assert.equal(rowRight({ ...ok, want: OPEN_MUSIC, gots: [OPEN_MUSIC], first: 'open_app', then: 'none', ok: false }), false, 'a failed call is never right');
  assert.equal(rowRight({ ...ok, want: null, gots: [], first: 'none', then: 'none' }), true, 'a stay read as none');
  for (const first of ['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']) assert.equal(rowRight({ ...ok, want: null, gots: [], first, then: 'none' }), false, `a stay read as ${first} is a false start`);
  assert.equal(rowRight({ ...ok, want: null, gots: [], first: 'none', then: 'none', ok: false }), false, 'a stay whose call failed is not "right" either');
  const b = read({ ...PLAY });
  assert.equal(rowRight({ ...ok, pair: true, want: [OPEN_MUSIC, b], gots: [OPEN_MUSIC, b], first: 'open_app', then: 'media' }), true); assert.equal(rowRight({ ...ok, pair: true, want: [OPEN_MUSIC, b], gots: [b, OPEN_MUSIC], first: 'media', then: 'open_app' }), false); assert.equal(rowRight({ ...ok, pair: true, want: [OPEN_MUSIC, b], gots: [OPEN_MUSIC], first: 'open_app', then: 'none' }), false);
});

const row = (id, want, gots, o = {}) => ({ id, want, gots, first: 'none', then: 'none', runs: true, ok: true, firstMs: NaN, ms: 10, ...o });
test('commandMetrics: right (all and per kind), false starts (stays only), pairs, failed, the median times and the deep calls saved', () => {
  const t30 = { kind: 'timer', action: 'set', amount: 30, unit: 'seconds' }, named = { kind: 'media', app: 'music', action: 'play', what: 'Harbor Lights', whatIs: 'song' };
  const rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', ms: 40 }),
    row('c2', PLAY, [read({ kind: 'media', app: 'music', action: 'pause' })], { first: 'media', ms: 20 }),
    row('c3', t30, [{ kind: 'timer', action: 'set', amount: 0.5, unit: 'minutes', label: null }], { first: 'timer', ms: 60 }),
    row('c4', { kind: 'calendar_event' }, [{ kind: 'calendar_event' }], { first: 'calendar_event', runs: false, ms: 10 }),
    row('c5', OPEN_MUSIC, [], { ok: false, ms: NaN }),
    row('c6', named, [read({ ...named })], { first: 'media', runs: false, ms: 50 }),
    row('n1', null, [], { firstMs: 100 }), row('n2', null, [], { first: 'open_app', firstMs: 300 }), row('n3', null, [], { firstMs: 200 }), row('n4', null, [], { ok: false, firstMs: NaN }),
    row('p1', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC, { kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null }], { pair: true, first: 'open_app', then: 'timer', ms: 70 }),
    row('p2', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC], { pair: true, first: 'open_app' }), row('p3', [OPEN_MUSIC, PLAY], [], { pair: true, ok: false, ms: NaN }),
  ];
  assert.deepEqual(commandMetrics(rows, 'x'), { xRight: 4, xFalseStarts: 1, xPairsRight: 1, xFailed: 3, xFirstMs: 200, xCommandMs: 40, xSavedDeepCalls: 3,
    xRightOpenApp: 1, xRightMedia: 1, xRightTimer: 1, xRightShortcut: 0, xRightBrowser: 0, xRightCalendarEvent: 1, xRightReminder: 0 });
  assert.deepEqual(SAMPLE_KINDS, ['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
  assert.equal(commandMetrics([row('n', null, [], { firstMs: -5 })], 'p').pFirstMs, 0, 'never below zero'); assert.equal(commandMetrics([row('n', null, [], { ok: false })], 'p').pFirstMs, -1, 'no time when nothing answered'); assert.equal(commandMetrics([row('c', OPEN_MUSIC, [OPEN_MUSIC], { ok: false })], 'p').pCommandMs, -1);
  assert.equal(commandPrefix('plain'), 'cmdPlain'); assert.equal(commandPrefix('examples'), 'cmdExamples');
  assert.equal(commandMetrics([row('p', [OPEN_MUSIC, PLAY], [OPEN_MUSIC, read({ ...PLAY })], { pair: true, runs: false })], 'q').qSavedDeepCalls, 0, 'a pair LocAI has no command for saves no deep call');
});

test('commandWinner: qualifies at the share right with no false start, then the most right, then the least time added to a turn that is not a command, else none', () => {
  const m = (a, b) => ({ cmdCommands: 40, cmdPlainRight: a.right, cmdPlainFalseStarts: a.fs, cmdPlainFirstMs: a.ms, cmdExamplesRight: b.right, cmdExamplesFalseStarts: b.fs, cmdExamplesFirstMs: b.ms });
  const both = ['plain', 'examples']; assert.equal(COMMAND_RIGHT_SHARE, 0.9);
  assert.equal(commandWinner(m({ right: 39, fs: 0, ms: 300 }, { right: 37, fs: 0, ms: 50 }), both), 'plain', 'the most right');
  assert.equal(commandWinner(m({ right: 37, fs: 0, ms: 300 }, { right: 37, fs: 0, ms: 50 }), both), 'examples', 'a tie goes to the least time added');
  assert.equal(commandWinner(m({ right: 40, fs: 1, ms: 1 }, { right: 37, fs: 0, ms: 90 }), both), 'examples', 'a false start disqualifies');
  assert.equal(commandWinner(m({ right: 35, fs: 0, ms: 1 }, { right: 35, fs: 0, ms: 1 }), both), null, 'under 90% right (36 of 40): neither'); assert.equal(commandWinner(m({ right: 36, fs: 0, ms: 1 }, { right: 20, fs: 0, ms: 1 }), both), 'plain', '36 of 40 is enough');
  assert.equal(commandWinner(m({ right: 37, fs: 0, ms: -1 }, { right: 37, fs: 0, ms: 80 }), both), 'examples', 'no time measured counts last');
  assert.equal(commandWinner(m({ right: 38, fs: 0, ms: 5 }, { right: 38, fs: 0, ms: 5 }), ['plain']), 'plain', 'only the candidates the app has');
});

test('the dataset is made up: single commands of every kind, sentences that must not act, pairs, and the shortcut and browser names the read is given', () => {
  const kinds = (xs) => xs.map((c) => c.want.kind), by = (k) => ds.commands.filter((c) => c.want.kind === k);
  assert.match(ds.about, /v6\.8\.8\.8 session 3/);
  assert.deepEqual(Object.keys(ds).sort(), ['about', 'browsers', 'commands', 'pairs', 'shortcuts', 'stays'], 'no separate timers list: timers are commands');
  assert.ok(ds.commands.length >= 40, `${ds.commands.length} commands`); assert.ok(ds.stays.length >= 30, `${ds.stays.length} stays`); assert.equal(ds.pairs.length, 12);
  assert.equal(ds.shortcuts.length, 4); assert.ok(ds.shortcuts.includes('Morning Mode') && ds.shortcuts.includes('Yurt Lights On')); assert.deepEqual(ds.browsers, ['Safari', 'Google Chrome', 'Firefox']);
  for (const k of SAMPLE_KINDS) assert.ok(by(k).length >= 4, `${k}: at least four commands`);
  assert.deepEqual([...new Set(kinds(ds.commands))].sort(), [...SAMPLE_KINDS].sort());
  for (const c of [...ds.commands, ...ds.stays, ...ds.pairs]) assert.ok(c.id && typeof c.text === 'string' && c.text.length > 3, c.id);
  for (const c of ds.commands) assert.ok(c.want && c.want.kind, c.id); for (const c of ds.stays) assert.ok(!('want' in c), `${c.id}: a sentence that must not act has no command`);
  assert.equal(new Set([...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.id)).size, ds.commands.length + ds.stays.length + ds.pairs.length, 'ids are unique'); assert.equal(new Set([...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.text.toLowerCase())).size, ds.commands.length + ds.stays.length + ds.pairs.length, 'no sentence twice');
  assert.ok(ds.commands.every((c, i) => c.id === `c${String(i + 1).padStart(2, '0')}`) && ds.stays.every((c, i) => c.id === `n${String(i + 1).padStart(2, '0')}`) && ds.pairs.every((c, i) => c.id === `p${String(i + 1).padStart(2, '0')}`), 'ids run c01.., n01.., p01..');
  const wantOk = (w, id) => {
    switch (w.kind) {
      case 'open_app': assert.ok(w.name, id); break;
      case 'media': assert.ok(['music', 'tv', 'spotify'].includes(w.app) && ['play', 'pause', 'next', 'previous'].includes(w.action), id); if (w.what) { assert.equal(w.action, 'play', id); assert.ok(['artist', 'album', 'song', 'playlist', 'unsure'].includes(w.whatIs), id); } else assert.ok(!('whatIs' in w), id); break;
      case 'timer': assert.ok(['set', 'cancel', 'time_left'].includes(w.action), id); if (w.action === 'set') assert.ok(w.amount > 0 && ['seconds', 'minutes', 'hours'].includes(w.unit), id); break;
      case 'shortcut': assert.ok(ds.shortcuts.includes(w.name), `${id}: a shortcut he has`); break;
      case 'browser': assert.ok(['open', 'search'].includes(w.action) && w.target, id); if (w.browser) assert.ok(ds.browsers.includes(w.browser), `${id}: a browser he has`); break;
      case 'calendar_event': case 'reminder': assert.deepEqual(Object.keys(w), ['kind'], id); break;
      default: assert.fail(`${id}: unknown kind ${w.kind}`);
    }
  };
  for (const c of ds.commands) wantOk(c.want, c.id);
  for (const c of ds.pairs) { assert.ok(Array.isArray(c.want) && c.want.length === 2, c.id); c.want.forEach((w) => wantOk(w, c.id)); }
  // timers: seconds, minutes and hours, a cancel and a time left
  const sets = by('timer').filter((c) => c.want.action === 'set'); for (const u of ['seconds', 'minutes', 'hours']) assert.ok(sets.some((c) => c.want.unit === u), `a timer in ${u}`); assert.ok(sets.some((c) => c.want.unit === 'seconds' && c.want.amount === 90), '90 seconds'); assert.ok(by('timer').some((c) => c.want.action === 'cancel') && by('timer').some((c) => c.want.action === 'time_left'));
  // media: plain presses, and named plays of an artist, an album, a song and a playlist, in Music and in Spotify
  const named = by('media').filter((c) => c.want.what); assert.ok(by('media').some((c) => !c.want.what), 'plain media'); assert.ok(named.length >= 4); for (const k of ['artist', 'album', 'song', 'playlist']) assert.ok(named.some((c) => c.want.whatIs === k), `a named ${k}`); assert.ok(named.some((c) => c.want.app === 'music') && named.some((c) => c.want.app === 'spotify'));
  // browser: pages and searches, one in a named browser, one naming a search engine
  assert.ok(by('browser').some((c) => c.want.action === 'open') && by('browser').some((c) => c.want.action === 'search') && by('browser').some((c) => c.want.browser) && by('browser').some((c) => !c.want.browser), 'pages, searches, a named browser and the default'); assert.ok(by('browser').some((c) => /duckduckgo|bing|ecosia|google/i.test(c.text) && c.want.action === 'search'), 'a search naming an engine');
  // pairs mix kinds, with two of one kind at least once, and more than one pair has a named play, an event or a browser
  assert.ok(ds.pairs.some((c) => c.want[0].kind === c.want[1].kind), 'two of the same kind'); assert.ok(new Set(ds.pairs.flatMap((c) => c.want.map((w) => w.kind))).size >= 6, 'many kinds');
  // stays: what must not act
  const stay = (re) => ds.stays.some((c) => re.test(c.text)); assert.ok(stay(/^Actually, only the second one\.$/), 'a short follow-up'); assert.ok(stay(/parking/i) && stay(/\bsite\b/i), 'a booking errand on a site'); assert.ok(stay(/call me/i), 'a casual remark'); assert.ok(stay(/\bcall\b/i), 'a sentence with "call"'); assert.ok(stay(/\bput it\b/i), 'a sentence with "put it"');
  for (const re of [/timer/i, /music|song|playlist/i, /\bapps?\b/i, /browser|safari|chrome|firefox/i]) assert.ok(ds.stays.some((c) => re.test(c.text) && c.text.includes('?')), `a question about ${re}`);
  const stayText = ds.stays.map((c) => c.text); assert.ok(stayText.every((t) => !/^open\b/i.test(t)), 'no stay starts like a command');
  // none of Ty's words, and not the two worked examples the second candidate shows
  for (const t of [...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.text)) { assert.ok(!/Open Calendar, then start a timer for an hour|Would a timer help me focus when I write/i.test(t), `${t}: a worked example is not a sample`); assert.ok(!/\bchief\b/i.test(t), t); }
});

test('the step is in stage replay-1, runs by default (on device: no private-cloud call), on a Mac only, and its module is there', () => {
  const def = list.probes['replay-commands'];
  assert.ok(def, 'declared'); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, 'not a with-calls part: it makes no private-cloud call');
  assert.ok(list.stages['replay-1'].includes('replay-commands'), 'in stage replay-1'); assert.ok(list.stages['replay-1'].indexOf('replay-commands') < list.stages['replay-1'].indexOf('replay-today'), 'before the readers it sits beside');
  for (const id of ['replay-today', 'replay-pcc', 'replay-qwen']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);
  assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export async function run')); assert.equal(list.stages['replay-1'].filter((s) => s === 'replay-commands').length, 1);
  assert.match(def.title, /on this Mac|on device|no private-cloud/i, 'its title says it stays on this Mac');
});

/* ── whole runs against a stand-in launcher ── */
const ndjson = (ls) => new Response(`${ls.map((l) => JSON.stringify(l)).join('\n')}\n`);
const cases = () => [...ds.commands, ...ds.stays.map((c) => ({ ...c, want: null })), ...ds.pairs.map((c) => ({ ...c, pair: true }))];
const KIND_OF = { TaiAppCommand: 'open_app', TaiMediaCommand: 'media', TaiTimerCommand: 'timer', TaiShortcutCommand: 'shortcut', TaiBrowserCommand: 'browser' };
const FIRST = 'TaiMacCommandKind';
/** What a perfect read answers to a kind's own question: the details its want names, in the question's own fields. */
const detailsOf = (w) => w.kind === 'open_app' ? { name: w.name } : w.kind === 'media' ? { app: w.app ?? 'music', action: w.action, what: w.what ?? '', what_is: w.whatIs ?? 'none' }
  : w.kind === 'timer' ? { action: w.action, amount: w.amount == null ? '' : String(w.amount), unit: w.unit ?? 'minutes', label: w.label ?? '' } : w.kind === 'shortcut' ? { shortcut: w.name } : { browser: w.browser ?? 'default', action: w.action, target: w.target, engine: '' };
/** A launcher stand-in: Apple is available; a decide is answered by `answer(sentence case, schema name, instructions)`; as LocAI Senses does, a decide whose schema it would refuse is answered `invalid`. */
function twin(answer) {
  const log = { decide: [] }, byText = new Map(cases().map((c) => [c.text, c]));
  const fetchImpl = async (url, init = {}) => {
    if (!String(url).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404 });
    const body = JSON.parse(init.body);
    if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: 'available' } }]);
    if (body.op === 'decide') {
      log.decide.push(body); const problem = decideSchemaProblem(body.args.schema); if (problem) return ndjson([{ t: 'error', code: 'invalid', message: problem }]);
      const c = byText.get(body.args.prompt) ?? [...byText].find(([t]) => body.args.prompt.includes(t))?.[1]; if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const values = answer(c, body.args.schema.name, body.args.instructions);
      return values instanceof Error ? ndjson([{ t: 'error', code: 'error', message: values.message }]) : ndjson([{ t: 'result', result: { values, ms: 5 } }]);
    }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, log };
}
/** The perfect read: the first question names the sentence's kinds in order; each kind's own question gets its want's details. `second`: the order line of a same-kind pair. */
const perfect = (c, schema, instructions) => {
  const wants = c.pair ? c.want : c.want ? [c.want] : [];
  if (schema === FIRST) return { first: wants[0]?.kind ?? 'none', then: wants[1]?.kind ?? 'none' };
  const kind = KIND_OF[schema], second = /answer about the second one/.test(instructions), w = c.pair && wants[0].kind === wants[1].kind ? wants[second ? 1 : 0] : wants.find((x) => x.kind === kind);
  return w ? detailsOf(w) : {};
};
const lines = () => { const out = []; return { out: { write: (t) => out.push(t) }, out_: out }; };
// v6.8.8.8 s3 (Gate C): every kind has a command now (a named play, a page or a search, an event, a reminder); a TV named for a play has none.
const runnable = (w) => !(w.kind === 'media' && w.what && w.app === 'tv');
const detailKind = (w) => w.kind !== 'calendar_event' && w.kind !== 'reminder';
const asksFor = (c) => 1 + (c.pair ? c.want.filter(detailKind).length : c.want && detailKind(c.want) ? 1 : 0);

test('run with a perfect twin: both candidates read every command and pair, no false start, a winner is named with its one-line change, numbers only, at most 64 of them', async () => {
  const t = twin(perfect), o = lines(), r = await run({ platform: 'darwin', root, app, out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.commandCases, ds.commands.length + ds.stays.length + ds.pairs.length); assert.equal(r.metrics.cmdCommands, ds.commands.length); assert.equal(r.metrics.cmdStays, ds.stays.length); assert.equal(r.metrics.cmdPairs, 12);
  for (const k of SAMPLE_KINDS) assert.equal(r.metrics[`cmdKind${k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`], ds.commands.filter((c) => c.want.kind === k).length, `${k}: counted`);
  const saved = [...ds.commands.filter((c) => runnable(c.want)), ...ds.pairs.filter((c) => c.want.every(runnable))].length;
  for (const p of ['cmdPlain', 'cmdExamples']) {
    assert.equal(r.metrics[`${p}Right`], ds.commands.length, `${p}: every command right`); assert.equal(r.metrics[`${p}FalseStarts`], 0); assert.equal(r.metrics[`${p}PairsRight`], 12); assert.equal(r.metrics[`${p}Failed`], 0);
    assert.ok(r.metrics[`${p}FirstMs`] >= 0 && r.metrics[`${p}CommandMs`] >= 0, `${p}: the times are measured`); assert.equal(r.metrics[`${p}SavedDeepCalls`], saved, `${p}: deep calls saved are the sentences LocAI has a command for`); assert.equal(saved, ds.commands.length + 12, 'every sample sentence has a command now (v6.8.8.8 s3 Gate C)');
    for (const k of SAMPLE_KINDS) assert.equal(r.metrics[`${p}Right${k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}`], ds.commands.filter((c) => c.want.kind === k).length, `${p}: ${k} right`);
  }
  assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics: the receipt takes at most 64`); for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
  const said = o.out_.join(''); assert.match(said, /command read winner: (plain|examples)\. The one-line change: in src\/utils\/tai\/router\/commandRead\.ts, LIVE_COMMAND_READ = '(plain|examples)'\./); assert.match(said, /false starts 0\/34, pairs right 12\/12/); assert.ok(!said.includes('Resume the music.'), 'the sentences are not printed');
  assert.equal(t.log.decide.length, 2 * cases().reduce((n, c) => n + asksFor(c), 0), 'asks: one for a stay, one and its kind\'s own for a single, one and each kind\'s own for a pair (an event and a reminder have none), for each of two candidates');
});

test('run: the app\'s own text is what is asked: the first question for each candidate (the second carries two worked examples), his shortcuts and browsers as choices', async () => {
  const t = twin(perfect); await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  const firsts = t.log.decide.filter((b) => b.args.schema.name === FIRST); assert.equal(firsts.length, 2 * cases().length);
  assert.equal(firsts.filter((b) => /Two examples\./.test(b.args.instructions)).length, cases().length, 'half carry the two worked examples'); assert.equal(firsts.filter((b) => !/Two examples\./.test(b.args.instructions)).length, cases().length, 'the other half do not');
  for (const b of firsts) { assert.deepEqual(b.args.schema.fields.map((f) => f.name), ['first', 'then']); assert.ok(b.args.schema.fields[0].choices.includes('shortcut'), 'his shortcuts exist, so the kind is offered'); assert.equal(b.args.temperature, 0); }
  const sc = t.log.decide.find((b) => b.args.schema.name === 'TaiShortcutCommand'), br = t.log.decide.find((b) => b.args.schema.name === 'TaiBrowserCommand');
  assert.deepEqual(sc.args.schema.fields[0].choices, ds.shortcuts, 'his (made-up) shortcut names are given'); assert.deepEqual(br.args.schema.fields.find((f) => f.name === 'browser').choices, ['default', ...ds.browsers]);
  assert.ok(t.log.decide.every((b) => b.args.schema.fields.length <= 4 && !decideSchemaProblem(b.args.schema)), 'at most four fields; enum and string only');
  assert.ok(t.log.decide.some((b) => /answer about the second one/.test(b.args.instructions)) && t.log.decide.some((b) => /answer about the first one/.test(b.args.instructions)), 'a pair of one kind says which one each question is about');
  assert.ok(!t.log.decide.some((b) => ['TaiCalendarCommand', 'TaiReminderCommand'].includes(b.args.schema.name)), 'an event and a reminder have no question of their own');
  assert.ok(app.COMMAND_READ_KINDS.includes('browser') && app.COMMAND_READ_KINDS.includes('calendar_event') && app.COMMAND_READ_KINDS.includes('reminder') && app.COMMAND_READ_KINDS.includes('timer'));
});

test('run with a trigger-happy twin: a false start for every sentence that must not act disqualifies it, neither wins, and it says it stays off', async () => {
  const t = twin((c, schema) => (schema === FIRST ? { first: 'open_app', then: 'none' } : { name: 'Music' })), o = lines();
  const r = await run({ platform: 'darwin', root, app, out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); for (const p of ['cmdPlain', 'cmdExamples']) assert.equal(r.metrics[`${p}FalseStarts`], ds.stays.length);
  assert.match(o.out_.join(''), /neither reads 90% of the commands right with no false start\. It stays off; change nothing\./);
  const silent = twin((c, schema) => (schema === FIRST ? { first: 'none', then: 'none' } : {})), s = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: silent.fetchImpl, commandSamples: ds });
  assert.equal(s.metrics.cmdPlainFalseStarts, 0); assert.equal(s.metrics.cmdPlainRight, 0, 'a read that names nothing gets no command right'); assert.equal(s.metrics.cmdPlainSavedDeepCalls, 0); assert.equal(silent.log.decide.length, 2 * cases().length, 'one question a sentence for each candidate: it stops at none');
});

test('run with a twin that reads only the first of two commands: no pair is right, and the single commands stay right', async () => {
  const t = twin((c, schema, ins) => (schema === FIRST && c.pair ? { first: c.want[0].kind, then: 'none' } : perfect(c, schema, ins)));
  const r = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  for (const p of ['cmdPlain', 'cmdExamples']) { assert.equal(r.metrics[`${p}PairsRight`], 0, `${p}: one of two is not a pair`); assert.equal(r.metrics[`${p}Right`], ds.commands.length); assert.equal(r.metrics[`${p}FalseStarts`], 0); }
});

test('run with a twin that gives a timer in the wrong unit: the miss is counted by its length, not its words', async () => {
  const t = twin((c, schema, ins) => { const v = perfect(c, schema, ins); return schema === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' ? { ...v, unit: 'minutes' } : v; });
  const r = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  const secs = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.unit === 'seconds').length; assert.ok(secs >= 3);
  assert.equal(r.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length - secs, 'every timer said in seconds is missed');
  const eq = twin((c, schema, ins) => { const v = perfect(c, schema, ins); return schema === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' && Number(v.amount) % 60 === 0 ? { ...v, amount: String(Number(v.amount) / 60), unit: 'minutes' } : v; });
  const e = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: eq.fetchImpl, commandSamples: ds }); assert.equal(e.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length, '60 seconds read as one minute is right');
});

test('run: every answer failing is a fail with its numbers kept; no Apple or no Mac is not-run, never a pass', async () => {
  const down = twin(() => new Error('no')), small = { ...ds, commands: ds.commands.slice(0, 2), pairs: [], stays: ds.stays.slice(0, 2) };
  const r = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: down.fetchImpl, commandSamples: small });
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'DECISIONS_FAILED'); assert.equal(r.metrics.commandCases, 4); assert.equal(r.metrics.cmdPairs, 0); assert.equal(r.metrics.cmdPlainFailed, 4); assert.equal(r.metrics.cmdExamplesFailed, 4); assert.equal(r.metrics.cmdPlainFirstMs, -1);
  const linux = await run({ platform: 'linux', root, app, out: lines().out, commandSamples: ds }); assert.deepEqual(linux, { status: 'not-run', code: 'PLATFORM' });
  const unavailable = await run({ platform: 'darwin', root, app, out: lines().out, commandSamples: ds, fetchImpl: async () => ndjson([{ t: 'result', result: { state: 'unavailable' } }]) }); assert.deepEqual(unavailable, { status: 'not-run', code: 'AFM_UNAVAILABLE' });
});

test('run: a kind\'s own question failing is a failed sentence, a miss, and never a false start', async () => {
  const t = twin((c, schema, ins) => (schema === FIRST ? perfect(c, schema, ins) : new Error('detail failed')));
  const r = await run({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdPlainFalseStarts, 0); assert.ok(r.metrics.cmdPlainRight < ds.commands.length, 'the commands with a question of their own are missed'); assert.equal(r.metrics.cmdPlainRightCalendarEvent, ds.commands.filter((c) => c.want.kind === 'calendar_event').length, 'an event and a reminder have no question to fail');
  const noQuestion = (w) => w.kind === 'calendar_event' || w.kind === 'reminder'; assert.equal(r.metrics.cmdPlainSavedDeepCalls, [...ds.commands.filter((c) => noQuestion(c.want)), ...ds.pairs.filter((c) => c.want.every(noQuestion))].length, 'only an event or a reminder (no question of their own to fail) is read and saved');
});
