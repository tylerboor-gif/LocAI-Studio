// v6.8.8.7 session 4, Gates H5 and C5, rewritten in v6.8.8.8 session 3 (Gate R) and again in session 4 (Gate R, rule 19): the
// replay-commands probe, now one step per candidate of the on-device command read (plain, three, fewer, tools; the last three
// are parts of replay-commands). Its pure judges (readingRight, pairRight, rowRight, kindRight, commandMetrics with its per-kind
// Kind / Right / Start numbers, commandWinner against the bar), the made-up dataset, the four steps' place in stage replay-1
// (probe-list.json partOf; the kit refuses a partOf naming an unknown step or a part of a part; runStage with --only
// replay-commands runs all four and marks the rest NOT_SELECTED) and whole runs of each step against a stand-in launcher twin
// (decide, and for the tools step open, respond with toolCall chunks, toolResult and close; the twin refuses a schema or a tool
// declaration LocAI Senses would refuse, from the same files the app reads). The run uses the app's own commandRead.ts
// (bundled) with a stubbed `senses` through ctx.fetchImpl. Made-up sentences; no clock of today.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readingRight, pairRight, rowRight, kindRight, commandMetrics, commandWinner, commandPrefix, SAMPLE_KINDS, NAMES_OF, COMMAND_RIGHT_SHARE, PAIRS_RIGHT_SHARE, FIRST_MS_MAX, appCode, run as runPlain } from './probes/replay-commands.mjs';
import { run as runThree } from './probes/replay-commands-three.mjs';
import { run as runFewer } from './probes/replay-commands-fewer.mjs';
import { run as runTools } from './probes/replay-commands-tools.mjs';
import { probeListProblems, runStage, KIT_ROOT } from './kit.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { appleToolDeclsProblem } from '../tai-native/apple-tool-limits.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
const CANDIDATES = ['plain', 'three', 'fewer', 'tools'], RUN = { plain: runPlain, three: runThree, fewer: runFewer, tools: runTools };
const STEPS = ['replay-commands', 'replay-commands-three', 'replay-commands-fewer', 'replay-commands-tools'];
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
test('commandMetrics: right (all and per kind), the kind right apart from the details, false starts and what each named, pairs, failed, the median times and the deep calls saved', () => {
  const t30 = { kind: 'timer', action: 'set', amount: 30, unit: 'seconds' }, named = { kind: 'media', app: 'music', action: 'play', what: 'Harbor Lights', whatIs: 'song' };
  const rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', ms: 40 }),
    row('c2', PLAY, [read({ kind: 'media', app: 'music', action: 'pause' })], { first: 'media', ms: 20 }),   // the kind right, the details wrong
    row('c3', t30, [{ kind: 'timer', action: 'set', amount: 0.5, unit: 'minutes', label: null }], { first: 'timer', ms: 60 }),
    row('c4', { kind: 'calendar_event' }, [{ kind: 'calendar_event' }], { first: 'calendar_event', runs: false, ms: 10 }),
    row('c5', OPEN_MUSIC, [], { ok: false, ms: NaN }),
    row('c6', named, [read({ ...named })], { first: 'media', runs: false, ms: 50 }),
    row('n1', null, [], { firstMs: 100 }), row('n2', null, [], { first: 'timer', firstMs: 300 }), row('n3', null, [], { firstMs: 200 }), row('n4', null, [], { ok: false, firstMs: NaN }),
    row('p1', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC, { kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null }], { pair: true, first: 'open_app', then: 'timer', ms: 70 }),
    row('p2', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC], { pair: true, first: 'open_app' }), row('p3', [OPEN_MUSIC, PLAY], [], { pair: true, ok: false, ms: NaN }),
  ];
  const m = commandMetrics(rows, 'x', app.KIND_COVERS, NAMES_OF.plain);
  assert.deepEqual({ ...m }, { xRight: 4, xFalseStarts: 1, xPairsRight: 1, xFailed: 3, xFirstMs: 200, xCommandMs: 40, xSavedDeepCalls: 3,
    xKindOpenApp: 1, xRightOpenApp: 1, xKindMedia: 2, xRightMedia: 1, xKindTimer: 1, xRightTimer: 1, xKindShortcut: 0, xRightShortcut: 0, xKindBrowser: 0, xRightBrowser: 0, xKindCalendarEvent: 1, xRightCalendarEvent: 1, xKindReminder: 0, xRightReminder: 0,
    xStartOpenApp: 0, xStartMedia: 0, xStartTimer: 1, xStartShortcut: 0, xStartBrowser: 0, xStartCalendarEvent: 0, xStartReminder: 0 });
  assert.equal(m.xKindMedia > m.xRightMedia, true, 'the kind right with the details wrong counts in Kind and not in Right');
  assert.deepEqual([...SAMPLE_KINDS], ['open_app', 'media', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
  assert.equal(commandMetrics([row('n', null, [], { firstMs: -5 })], 'p', app.KIND_COVERS).pFirstMs, 0, 'never below zero'); assert.equal(commandMetrics([row('n', null, [], { ok: false })], 'p', app.KIND_COVERS).pFirstMs, -1, 'no time when nothing answered'); assert.equal(commandMetrics([row('c', OPEN_MUSIC, [OPEN_MUSIC], { ok: false })], 'p', app.KIND_COVERS).pCommandMs, -1);
  assert.deepEqual(['plain', 'three', 'fewer', 'tools'].map(commandPrefix), ['cmdPlain', 'cmdThree', 'cmdFewer', 'cmdTools']);
  assert.equal(commandMetrics([row('p', [OPEN_MUSIC, PLAY], [OPEN_MUSIC, read({ ...PLAY })], { pair: true, runs: false })], 'q', app.KIND_COVERS).qSavedDeepCalls, 0, 'a pair LocAI has no command for saves no deep call');
});

test('kindRight and the Start numbers read each candidate\'s own words: fewer\'s open covers opening an app and a page or a search, tools\' add_event covers an event; a kind right is on a single with nothing after it', () => {
  const covers = app.KIND_COVERS, page = { kind: 'browser', browser: null, action: 'open', target: 'example.com' };
  assert.deepEqual(Object.keys(covers).sort(), ['add_event', 'add_reminder', 'browser', 'calendar_event', 'media', 'open', 'open_app', 'reminder', 'shortcut', 'timer']);
  assert.equal(kindRight(row('a', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open' }), covers), true, 'open covers open_app'); assert.equal(kindRight(row('b', page, [page], { first: 'open' }), covers), true, 'and a page');
  assert.equal(kindRight(row('c', PLAY, [], { first: 'open' }), covers), false, 'open does not cover media');
  assert.equal(kindRight(row('d', { kind: 'calendar_event' }, [{ kind: 'calendar_event' }], { first: 'add_event' }), covers), true, 'add_event covers an event'); assert.equal(kindRight(row('e', { kind: 'reminder' }, [], { first: 'add_reminder' }), covers), true);
  assert.equal(kindRight(row('f', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', then: 'timer' }), covers), false, 'something named after it: not a single'); assert.equal(kindRight(row('g', OPEN_MUSIC, [], { first: 'open_app', ok: false }), covers), false, 'a failed read');
  assert.equal(kindRight(row('h', null, [], { first: 'none' }), covers), false, 'a stay has no kind');
  const m = commandMetrics([row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open' }), row('c2', page, [{ ...page }], { first: 'open' }), row('n1', null, [], { first: 'open' }), row('n2', null, [], { first: 'media', then: 'open' }), row('n3', null, [], { first: 'none' })], 'f', covers, NAMES_OF.fewer);
  assert.equal(m.fKindOpenApp, 1); assert.equal(m.fKindBrowser, 1); assert.equal(m.fRightOpenApp, 1); assert.equal(m.fRightBrowser, 1);
  assert.equal(m.fStartOpen, 2, 'n1 named open first and n2 named open then'); assert.equal(m.fStartMedia, 1, 'n2 named media first'); assert.equal(m.fFalseStarts, 2, 'a false start is a stay that named anything'); assert.equal('fStartOpenApp' in m, false, 'fewer has no open_app name to start with');
  assert.deepEqual(NAMES_OF.tools, ['open_app', 'media', 'timer', 'shortcut', 'browser', 'add_event', 'add_reminder']); assert.deepEqual(NAMES_OF.fewer, ['open', 'media', 'timer', 'shortcut', 'calendar_event', 'reminder']);
  const t = commandMetrics([row('n1', null, [], { first: 'add_event' }), row('n2', null, [], { first: 'browser', then: 'add_reminder' })], 't', covers, NAMES_OF.tools); assert.deepEqual([t.tStartAddEvent, t.tStartBrowser, t.tStartAddReminder, t.tFalseStarts], [1, 1, 1, 2]);
});

test('commandWinner: a candidate must read 9 in 10 single commands right, 3 in 4 pairs, with no false start and at most 700 ms on a turn that is not a command; then the most right, then the least time; else none', () => {
  assert.equal(COMMAND_RIGHT_SHARE, 0.9); assert.equal(PAIRS_RIGHT_SHARE, 0.75); assert.equal(FIRST_MS_MAX, 700);
  const counts = { commands: 10, pairs: 4 };
  const m = (o) => Object.fromEntries(Object.entries(o).flatMap(([a, x]) => [[`${commandPrefix(a)}Right`, x.right], [`${commandPrefix(a)}FalseStarts`, x.fs ?? 0], [`${commandPrefix(a)}PairsRight`, x.pairs ?? 4], [`${commandPrefix(a)}FirstMs`, x.ms ?? 100]]));
  assert.equal(commandWinner(m({ plain: { right: 9 } }), CANDIDATES, counts), 'plain', '9 of 10 is enough');
  assert.equal(commandWinner(m({ plain: { right: 8 } }), CANDIDATES, counts), null, '8 of 10 is not');
  assert.equal(commandWinner(m({ plain: { right: 10, fs: 1 } }), CANDIDATES, counts), null, 'a false start disqualifies');
  assert.equal(commandWinner(m({ plain: { right: 10, ms: 701 } }), CANDIDATES, counts), null, '701 ms is over the bar'); assert.equal(commandWinner(m({ plain: { right: 10, ms: 700 } }), CANDIDATES, counts), 'plain', '700 ms is not');
  assert.equal(commandWinner(m({ plain: { right: 10, ms: -1 } }), CANDIDATES, counts), null, 'no time measured does not qualify');
  assert.equal(commandWinner(m({ plain: { right: 10, pairs: 2 } }), CANDIDATES, counts), null, '2 of 4 pairs is not enough'); assert.equal(commandWinner(m({ plain: { right: 10, pairs: 3 } }), CANDIDATES, counts), 'plain', '3 of 4 is');
  assert.equal(commandWinner(m({ plain: { right: 9, ms: 50 }, three: { right: 10, ms: 600 } }), CANDIDATES, counts), 'three', 'the most right first');
  assert.equal(commandWinner(m({ plain: { right: 10, ms: 400 }, fewer: { right: 10, ms: 90 }, tools: { right: 10, ms: 200 } }), CANDIDATES, counts), 'fewer', 'a tie goes to the least time added');
  assert.equal(commandWinner(m({ plain: { right: 10, fs: 2 }, tools: { right: 9 } }), CANDIDATES, counts), 'tools', 'a candidate with false starts does not take it from one without');
  assert.equal(commandWinner(m({ plain: { right: 10 } }), ['three', 'tools'], counts), null, 'only the candidates named, and only those measured'); assert.equal(commandWinner({}, CANDIDATES, counts), null);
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

test('the four steps are in stage replay-1 in order (the baseline, then its three parts), each a darwin module that makes no private-cloud call, the parts marked partOf replay-commands', () => {
  const stage = list.stages['replay-1'];
  for (const id of STEPS) { const def = list.probes[id]; assert.ok(def, `${id} declared`); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, `${id}: not a with-calls part: it makes no private-cloud call`); assert.equal(stage.filter((s) => s === id).length, 1, `${id} once in the stage`); assert.match(def.title, /on this Mac|on device|no private-cloud|no spend/i, `${id}: its title says it stays on this Mac`); assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export const run') || readFileSync(join(root, def.module), 'utf8').includes('export async function run'), `${id}: its module has a run`); }
  assert.deepEqual(STEPS.map((id) => stage.indexOf(id)), [stage.indexOf('replay-commands'), stage.indexOf('replay-commands') + 1, stage.indexOf('replay-commands') + 2, stage.indexOf('replay-commands') + 3], 'the four are in a row, the baseline first');
  assert.ok(stage.indexOf('replay-commands-tools') < stage.indexOf('replay-today'), 'before the readers they sit beside'); assert.ok(stage.indexOf('replay-baseline') < stage.indexOf('replay-commands'));
  assert.equal('partOf' in list.probes['replay-commands'], false, 'the baseline is the whole'); for (const id of STEPS.slice(1)) assert.equal(list.probes[id].partOf, 'replay-commands', `${id} is a part of replay-commands`);
  for (const id of ['replay-today', 'replay-pcc', 'replay-qwen']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);
  assert.deepEqual(probeListProblems(list), [], 'the real list passes the kit\'s checks');
  const mods = new Set(STEPS.map((id) => list.probes[id].module)); assert.equal(mods.size, 4, 'four modules'); assert.deepEqual(NAMES_OF.plain, SAMPLE_KINDS);
});

test('the kit refuses a partOf naming an unknown step, a part of a part, itself, or a non-name; a partOf naming a whole is fine', () => {
  const mk = (partOf) => ({ ...list, probes: { ...list.probes, 'replay-commands-three': { ...list.probes['replay-commands-three'], partOf } } });
  assert.deepEqual(probeListProblems(mk('replay-commands')), []);
  assert.deepEqual(probeListProblems(mk('replay-nowhere')), ['replay-commands-three: partOf must name another step that is not itself a part'], 'an unknown step');
  assert.deepEqual(probeListProblems(mk('replay-commands-fewer')), ['replay-commands-three: partOf must name another step that is not itself a part'], 'a part of a part (replay-commands-fewer is a part of replay-commands)');
  assert.deepEqual(probeListProblems(mk('replay-commands-three')), ['replay-commands-three: partOf must name another step that is not itself a part'], 'itself');
  for (const bad of [7, true, '', null, ['replay-commands']]) assert.deepEqual(probeListProblems(mk(bad)), ['replay-commands-three: partOf must name another step that is not itself a part'], `partOf ${JSON.stringify(bad)}`);
  const noPart = mk(undefined); delete noPart.probes['replay-commands-three'].partOf; assert.deepEqual(probeListProblems(noPart), [], 'no partOf is fine');
});

test('runStage with only replay-commands runs all four parts and marks the other replay-1 steps NOT_SELECTED; only a part runs just that part', async () => {
  const ran = [], ids = list.stages['replay-1'], overrides = Object.fromEntries(ids.map((id) => [id, async () => { ran.push(id); return { status: 'pass', code: 'STUB' }; }]));
  const go = async (only) => { ran.length = 0; const logDir = mkdtempSync(join(tmpdir(), 'locai-partof-')); try { return await runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only, out: { write() {} }, now: () => 0 }); } finally { rmSync(logDir, { recursive: true, force: true }); } };
  const rows = await go(['replay-commands']);
  const selected = rows.filter((r) => r.code !== 'NOT_SELECTED').map((r) => r.id), setup = ids.filter((id) => list.probes[id].setup === true);
  assert.deepEqual(selected.filter((id) => !setup.includes(id)), STEPS, 'the whole and its three parts ran, in order'); assert.deepEqual(ran.filter((id) => !setup.includes(id)), STEPS);
  for (const r of rows) if (!STEPS.includes(r.id) && !setup.includes(r.id)) assert.deepEqual([r.status, r.code], ['not-run', 'NOT_SELECTED'], `${r.id} is not selected`);
  assert.equal(rows.length, ids.length, 'every step of the stage still has a row');
  const one = await go(['replay-commands-fewer']); assert.deepEqual(one.filter((r) => r.code !== 'NOT_SELECTED' && !setup.includes(r.id)).map((r) => r.id), ['replay-commands-fewer'], 'naming a part runs only that part');
  const other = await go(['replay-today']); assert.ok(!other.some((r) => STEPS.includes(r.id) && r.code !== 'NOT_SELECTED'), 'naming another step runs none of the four');
});


/* ── whole runs against a stand-in launcher ── */
const ndjson = (ls) => new Response(`${ls.map((l) => JSON.stringify(l)).join('\n')}\n`);
const cases = (d = ds) => [...d.commands, ...d.stays.map((c) => ({ ...c, want: null })), ...d.pairs.map((c) => ({ ...c, pair: true }))];
const KIND_OF = { TaiAppCommand: 'open_app', TaiMediaCommand: 'media', TaiTimerCommand: 'timer', TaiShortcutCommand: 'shortcut', TaiBrowserCommand: 'browser', TaiOpenCommand: 'open' };
const FIRST = 'TaiMacCommandKind', TOOL_OF = { open_app: 'open_app', media: 'media', timer: 'timer', shortcut: 'shortcut', browser: 'browser', calendar_event: 'add_event', reminder: 'add_reminder' };
/** The kind name each candidate answers with for a sample command (fewer: opening an app, a page or a search is `open`). */
const nameOf = (cand, w) => (cand === 'fewer' && (w.kind === 'open_app' || w.kind === 'browser') ? 'open' : w.kind);
/** What a perfect read answers to a kind's own question: the details its want names, in the question's own fields. */
const detailsOf = (w) => w.kind === 'open_app' ? { name: w.name } : w.kind === 'media' ? { app: w.app ?? 'music', action: w.action, what: w.what ?? '', what_is: w.whatIs ?? 'none' }
  : w.kind === 'timer' ? { action: w.action, amount: w.amount == null ? '' : String(w.amount), unit: w.unit ?? 'minutes', label: w.label ?? '' } : w.kind === 'shortcut' ? { shortcut: w.name } : { browser: w.browser ?? 'default', action: w.action, target: w.target, engine: '' };
const openDetails = (w) => ({ which: w.kind === 'open_app' ? 'app' : w.action === 'open' ? 'page' : 'search', target: w.kind === 'open_app' ? w.name : w.target, browser: w.kind === 'browser' ? (w.browser ?? 'default') : 'default', engine: '' });
/** A launcher stand-in: Apple is available; a decide is answered by `answer(sentence case, schema, instructions)`; as LocAI Senses does, a decide whose schema it would refuse is answered `invalid`. The tools route: `open` refuses
 *  declarations Senses would refuse; `respond` streams one toolCall chunk per tool the sentence's wants name (`toolFor(case)`), then a result; `toolResult` takes only a call that was made; `close` ends the session. */
function twin(answer, { toolFor, argsAsString = false, data = ds } = {}) {
  const log = { decide: [], open: [], respond: [], toolResult: [], close: [], calls: [], bad: [] }, byText = new Map(cases(data).map((c) => [c.text, c]));
  const caseOf = (prompt) => byText.get(prompt) ?? [...byText].find(([t]) => prompt.includes(t))?.[1];
  const fetchImpl = async (url, init = {}) => {
    if (!String(url).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404 });
    const body = JSON.parse(init.body), a = body.args ?? {};
    if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: 'available' } }]);
    if (body.op === 'decide') {
      log.decide.push(body); const problem = decideSchemaProblem(a.schema); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const values = answer(c, a.schema, a.instructions);
      return values instanceof Error ? ndjson([{ t: 'error', code: 'error', message: values.message }]) : ndjson([{ t: 'result', result: { values, ms: 5 } }]);
    }
    if (body.op === 'open') {
      log.open.push(body); const problem = appleToolDeclsProblem(a.tools); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      return ndjson([{ t: 'result', result: { sessionId: a.sessionId } }]);
    }
    if (body.op === 'respond') {
      log.respond.push(body); const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const calls = (toolFor ?? defaultToolFor)(c).map((t, i) => ({ type: 'toolCall', callId: `tc-${log.calls.length + i + 1}`, name: t.name, arguments: argsAsString ? JSON.stringify(t.arguments) : t.arguments }));
      log.calls.push(...calls); return ndjson([...calls.map((chunk) => ({ t: 'stream', chunk })), { t: 'result', result: { text: 'done' } }]);
    }
    if (body.op === 'toolResult') { log.toolResult.push(body); return log.calls.some((x) => x.callId === a.callId) ? ndjson([{ t: 'result', result: {} }]) : ndjson([{ t: 'error', code: 'unknown-call', message: `No tool call ${a.callId} is waiting` }]); }
    if (body.op === 'close') { log.close.push(body); return ndjson([{ t: 'result', result: {} }]); }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, log };
}
const wantsOf = (c) => (c.pair ? c.want : c.want ? [c.want] : []);
const defaultToolFor = (c) => wantsOf(c).map((w) => ({ name: TOOL_OF[w.kind], arguments: w.kind === 'calendar_event' || w.kind === 'reminder' ? {} : detailsOf(w) }));
/** The perfect read for one candidate: each question answered from the sentence's wants, by the question's own schema. */
const perfect = (cand) => (c, schema, instructions) => {
  const wants = wantsOf(c), names = wants.map((w) => nameOf(cand, w));
  if (schema.name === 'TaiMacCommandAct') return { act: wants.length > 0 };
  if (schema.name === 'TaiMacCommandWhich' || schema.name === FIRST) return { first: names[0] ?? 'none', then: names[1] ?? 'none' };
  const second = /answer about the second one/.test(instructions), same = names.length === 2 && names[0] === names[1], kind = KIND_OF[schema.name];
  const w = same ? wants[second ? 1 : 0] : wants.find((x) => nameOf(cand, x) === kind);
  return w ? (kind === 'open' ? openDetails(w) : detailsOf(w)) : {};
};
const lines = () => { const out = []; return { out: { write: (t) => out.push(t) }, out_: out }; };
// every kind has a command (a named play, a page or a search, an event, a reminder); a TV named for a play has none.
const runnable = (w) => !(w.kind === 'media' && w.what && w.app === 'tv');
const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const ctxOf = (o = {}, data = ds) => ({ platform: 'darwin', root, app, commandSamples: data, ...lines(), ...o });
const small = { ...ds, commands: ds.commands.slice(0, 10), stays: ds.stays.slice(0, 6), pairs: ds.pairs.slice(0, 4) };

for (const cand of CANDIDATES) {
  test(`${cand}: with a perfect twin the step passes, reads every command and pair right with no false start, in at most 64 numbers, and asks only what the candidate asks`, async () => {
    const t = twin(perfect(cand)), o = lines(), r = await RUN[cand]({ platform: 'darwin', root, app, out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
    assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.commandCases, ds.commands.length + ds.stays.length + ds.pairs.length); assert.equal(r.metrics.cmdCommands, ds.commands.length); assert.equal(r.metrics.cmdStays, ds.stays.length); assert.equal(r.metrics.cmdPairs, 12);
    for (const k of SAMPLE_KINDS) assert.equal(r.metrics[`cmdKind${cap(k)}`], ds.commands.filter((c) => c.want.kind === k).length, `${k}: counted`);
    const p = commandPrefix(cand), saved = [...ds.commands.filter((c) => runnable(c.want)), ...ds.pairs.filter((c) => c.want.every(runnable))].length;
    assert.equal(r.metrics[`${p}Right`], ds.commands.length, `${cand}: every command right`); assert.equal(r.metrics[`${p}FalseStarts`], 0); assert.equal(r.metrics[`${p}PairsRight`], 12); assert.equal(r.metrics[`${p}Failed`], 0);
    assert.ok(r.metrics[`${p}FirstMs`] >= 0 && r.metrics[`${p}CommandMs`] >= 0, 'the times are measured'); assert.equal(r.metrics[`${p}SavedDeepCalls`], saved, 'deep calls saved are the sentences LocAI has a command for'); assert.equal(saved, ds.commands.length + 12);
    for (const k of SAMPLE_KINDS) { assert.equal(r.metrics[`${p}Right${cap(k)}`], ds.commands.filter((c) => c.want.kind === k).length, `${cand}: ${k} right`); assert.equal(r.metrics[`${p}Kind${cap(k)}`], r.metrics[`${p}Right${cap(k)}`], `${cand}: ${k} kind right`); }
    for (const n of NAMES_OF[cand]) assert.equal(r.metrics[`${p}Start${cap(n)}`], 0, `${cand}: no start naming ${n}`);
    assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics: the receipt takes at most 64`); for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
    for (const other of CANDIDATES.filter((c) => c !== cand)) assert.ok(!Object.keys(r.metrics).some((k) => k.startsWith(commandPrefix(other))), `${cand}'s step carries only its own numbers (${other})`);
    const said = o.out_.join(''); assert.match(said, new RegExp(`Command read, ${cand}:`)); assert.match(said, /false starts 0\/34; pairs right 12\/12/); assert.ok(!said.includes('Resume the music.'), 'the sentences are not printed'); assert.deepEqual(t.log.bad, [], 'the stand-in refused nothing Senses would refuse');
    if (cand !== 'tools') assert.equal(t.log.open.length + t.log.respond.length, 0, 'a decide candidate opens no tools session'); else assert.equal(t.log.decide.length, 0, 'the tools candidate asks no decide');
  });
}

test('the questions each candidate asks: plain two for a command and one for a stay; three a yes or no first and stops at no; fewer one question and `open` for an app, a page or a search; the app\'s own text with his shortcuts and browsers', async () => {
  const ask = async (cand, data = ds) => { const t = twin(perfect(cand), { data }); await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl }, data)); return t.log.decide; };
  const detailKind = (w) => w.kind !== 'calendar_event' && w.kind !== 'reminder', detailsOfCase = (c) => (c.pair ? c.want : c.want ? [c.want] : []);
  const plain = await ask('plain'), expectPlain = cases().reduce((n, c) => n + 1 + detailsOfCase(c).filter(detailKind).length, 0);
  assert.equal(plain.length, expectPlain, 'plain: one question, then each kind\'s own (an event and a reminder have none)'); assert.ok(plain.every((b) => b.args.schema.name !== 'TaiMacCommandAct' && b.args.schema.name !== 'TaiMacCommandWhich' && b.args.schema.name !== 'TaiOpenCommand'));
  const three = await ask('three'), acts = three.filter((b) => b.args.schema.name === 'TaiMacCommandAct'), which = three.filter((b) => b.args.schema.name === 'TaiMacCommandWhich');
  assert.equal(acts.length, cases().length, 'three: the yes or no for every sentence'); assert.equal(which.length, cases().filter((c) => c.want).length, 'and the kind only when it is yes (a sentence that must not act pays one question)');
  assert.equal(three.length, expectPlain + which.length, 'a yes or no for each sentence, and for each command the kind and its details (plain\'s first question is three\'s which)');
  const fewer = await ask('fewer'), opens = fewer.filter((b) => b.args.schema.name === 'TaiOpenCommand');
  assert.ok(opens.length > 0, 'fewer: `open` has its own question'); assert.ok(!fewer.some((b) => ['TaiAppCommand', 'TaiBrowserCommand'].includes(b.args.schema.name)), 'fewer asks no app or browser question of its own');
  assert.equal(opens.length, cases().reduce((n, c) => n + detailsOfCase(c).filter((w) => w.kind === 'open_app' || w.kind === 'browser').length, 0), 'one `open` question for each app, page or search');
  for (const b of fewer.filter((x) => x.args.schema.name === FIRST)) assert.ok(b.args.schema.fields[0].choices.includes('open') && !b.args.schema.fields[0].choices.includes('open_app'), 'fewer\'s first question names open');
  for (const b of plain.filter((x) => x.args.schema.name === FIRST)) { assert.deepEqual(b.args.schema.fields.map((f) => f.name), ['first', 'then']); assert.ok(b.args.schema.fields[0].choices.includes('shortcut'), 'his shortcuts exist, so the kind is offered'); assert.equal(b.args.temperature, 0); }
  const sc = plain.find((b) => b.args.schema.name === 'TaiShortcutCommand'), br = plain.find((b) => b.args.schema.name === 'TaiBrowserCommand');
  assert.deepEqual(sc.args.schema.fields[0].choices, ds.shortcuts, 'his (made-up) shortcut names are given'); assert.deepEqual(br.args.schema.fields.find((f) => f.name === 'browser').choices, ['default', ...ds.browsers]);
  assert.deepEqual(opens[0].args.schema.fields.find((f) => f.name === 'browser').choices, ['default', ...ds.browsers], 'fewer\'s open question offers his browsers');
  for (const b of [...plain, ...three, ...fewer]) assert.ok(b.args.schema.fields.length <= 4 && !decideSchemaProblem(b.args.schema), 'at most four fields; enum, boolean and string only');
  assert.ok(plain.some((b) => /answer about the second one/.test(b.args.instructions)) && plain.some((b) => /answer about the first one/.test(b.args.instructions)), 'a pair of one kind says which one each question is about');
  assert.ok(![...plain, ...three, ...fewer].some((b) => ['TaiCalendarCommand', 'TaiReminderCommand'].includes(b.args.schema.name)), 'an event and a reminder have no question of their own');
  assert.deepEqual([...app.COMMAND_READ_CANDIDATES], CANDIDATES, 'the app has the four');
});

test('the tools step: one session per sentence with the app\'s own tools (Senses\' limits hold), every toolCall chunk answered with a toolResult, and every session closed', async () => {
  const t = twin(perfect('tools')), r = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdToolsRight, ds.commands.length); assert.equal(r.metrics.cmdToolsPairsRight, 12);
  const n = cases().length, emitted = cases().reduce((k, c) => k + wantsOf(c).length, 0);
  assert.equal(t.log.open.length, n, 'one session for each sentence'); assert.equal(t.log.respond.length, n); assert.equal(t.log.close.length, n, 'each one closed');
  assert.equal(t.log.calls.length, emitted, 'a call for every command the sentences name'); assert.equal(t.log.toolResult.length, emitted, 'each toolCall chunk is answered with a toolResult');
  assert.deepEqual(t.log.toolResult.map((b) => b.args.callId).sort(), t.log.calls.map((c) => c.callId).sort(), 'by its own call id'); assert.ok(t.log.toolResult.every((b) => b.args.result === 'Noted.' && b.args.sessionId), 'answered "Noted." in its session');
  assert.deepEqual(t.log.close.map((b) => b.args.sessionId).sort(), t.log.open.map((b) => b.args.sessionId).sort(), 'every session opened is closed'); assert.equal(new Set(t.log.open.map((b) => b.args.sessionId)).size, n, 'its own session each');
  assert.deepEqual(t.log.bad, [], 'the stand-in (which holds Senses\' limits) refused no declaration');
  for (const b of t.log.open) { assert.deepEqual(b.args.tools.map((x) => x.name), ['open_app', 'media', 'timer', 'shortcut', 'browser', 'add_event', 'add_reminder'], 'seven tools: his shortcuts exist'); assert.equal(appleToolDeclsProblem(b.args.tools), null); assert.match(b.args.instructions, /call the tool for it/); }
  for (const b of t.log.respond) { assert.equal(b.args.stream, true); assert.equal(b.args.temperature, 0); }
  assert.equal(t.log.decide.length, 0);
  // arguments that arrive as a JSON string are read the same
  const s = twin(perfect('tools'), { argsAsString: true }), rs = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: s.fetchImpl, commandSamples: ds }); assert.equal(rs.metrics.cmdToolsRight, ds.commands.length, 'a string of arguments is read'); assert.equal(rs.metrics.cmdToolsPairsRight, 12);
});

test('the tools step: a call to a tool it was not given is answered and ignored, a third call is answered and not read, and a session that never calls a tool is no command', async () => {
  const bogus = { name: 'quit_app', arguments: { name: 'Music' } };
  const t = twin(perfect('tools'), { toolFor: (c) => [bogus, ...defaultToolFor(c)] }), r = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: t.fetchImpl, commandSamples: small });
  const n = cases(small).length, emitted = cases(small).reduce((k, c) => k + wantsOf(c).length + 1, 0);
  assert.equal(t.log.toolResult.length, emitted, 'every call, the made-up one too, is answered'); assert.equal(t.log.close.length, n);
  assert.equal(r.metrics.cmdToolsRight, small.commands.length, 'the unknown tool is ignored'); assert.equal(r.metrics.cmdToolsPairsRight, 4); assert.equal(r.metrics.cmdToolsFalseStarts, 0, 'a call to a tool it does not have on a sentence that must not act is no start');
  assert.ok(r.metrics.cmdToolsFalseStarts === 0 && !Object.keys(r.metrics).some((k) => k.startsWith('cmdToolsStartQuit')));
  const three = twin(perfect('tools'), { toolFor: (c) => (c.pair ? [...defaultToolFor(c), { name: 'media', arguments: detailsOf({ kind: 'media', action: 'pause' }) }] : defaultToolFor(c)) }), r3 = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: three.fetchImpl, commandSamples: small });
  assert.equal(r3.metrics.cmdToolsPairsRight, 4, 'a third call is not read'); assert.equal(three.log.toolResult.length, three.log.calls.length, 'though it was answered');
  const silent = twin(perfect('tools'), { toolFor: () => [] }), rs = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: silent.fetchImpl, commandSamples: small });
  assert.equal(rs.status, 'pass'); assert.equal(rs.metrics.cmdToolsRight, 0, 'no call, no command'); assert.equal(rs.metrics.cmdToolsFalseStarts, 0); assert.equal(silent.log.toolResult.length, 0); assert.equal(silent.log.close.length, n, 'still closed');
  const trigger = twin(perfect('tools'), { toolFor: () => [{ name: 'timer', arguments: detailsOf({ kind: 'timer', action: 'cancel' }) }] }), rt = await runTools({ platform: 'darwin', root, app, out: lines().out, fetchImpl: trigger.fetchImpl, commandSamples: small });
  assert.equal(rt.metrics.cmdToolsFalseStarts, small.stays.length, 'a call on every sentence that must not act'); assert.equal(rt.metrics.cmdToolsStartTimer, small.stays.length, 'named by the tool');
});

test('a trigger-happy twin: a false start for every sentence that must not act disqualifies the candidate, and the last step says none meets the bar and it stays off', async () => {
  for (const cand of ['plain', 'three', 'fewer']) {
    const t = twin((c, schema) => (schema.name === 'TaiMacCommandAct' ? { act: true } : schema.name === FIRST || schema.name === 'TaiMacCommandWhich' ? { first: cand === 'fewer' ? 'open' : 'open_app', then: 'none' } : schema.name === 'TaiOpenCommand' ? { which: 'app', target: 'Music', browser: 'default', engine: '' } : { name: 'Music' }));
    const r = await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.status, 'pass'); assert.equal(r.metrics[`${commandPrefix(cand)}FalseStarts`], ds.stays.length, cand);
    assert.equal(r.metrics[`${commandPrefix(cand)}Start${cand === 'fewer' ? 'Open' : 'OpenApp'}`], ds.stays.length, `${cand}: what the false starts named`);
  }
  const silent = twin(perfect('plain'), { toolFor: () => [] }), o = lines(), r = await runTools(ctxOf({ fetchImpl: silent.fetchImpl, out: o.out, results: [] }));
  assert.equal(r.metrics.cmdToolsRight, 0); assert.match(o.out_.join(''), /command read: none of tools meets the bar/, 'only the candidates measured are named'); assert.match(o.out_.join(''), /It stays off\./);
  const silentTwin = twin((c, schema) => (schema.name === 'TaiMacCommandAct' ? { act: false } : { first: 'none', then: 'none' })), s = await runPlain(ctxOf({ fetchImpl: silentTwin.fetchImpl }));
  assert.equal(s.metrics.cmdPlainFalseStarts, 0); assert.equal(s.metrics.cmdPlainRight, 0, 'a read that names nothing gets no command right'); assert.equal(s.metrics.cmdPlainSavedDeepCalls, 0); assert.equal(silentTwin.log.decide.length, cases().length, 'one question a sentence: it stops at none');
});

test('three stops after one question on a sentence that is no command, and a read that names only the first of two commands gets no pair right and every single right', async () => {
  const t = twin((c, schema, ins) => (schema.name === 'TaiMacCommandAct' ? { act: wantsOf(c).length > 0 } : schema.name === 'TaiMacCommandWhich' && c.pair ? { first: c.want[0].kind, then: 'none' } : perfect('three')(c, schema, ins)));
  const r = await runThree(ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.metrics.cmdThreePairsRight, 0, 'one of two is not a pair'); assert.equal(r.metrics.cmdThreeRight, ds.commands.length); assert.equal(r.metrics.cmdThreeFalseStarts, 0);
  for (const stay of ds.stays) assert.equal(t.log.decide.filter((b) => b.args.prompt.includes(stay.text)).length, 1, `${stay.id}: one question`);
});

test('a timer in the wrong unit is counted by its length, not its words', async () => {
  const t = twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' ? { ...v, unit: 'minutes' } : v; });
  const r = await runPlain(ctxOf({ fetchImpl: t.fetchImpl }));
  const secs = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.unit === 'seconds').length; assert.ok(secs >= 3);
  assert.equal(r.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length - secs, 'every timer said in seconds is missed'); assert.equal(r.metrics.cmdPlainKindTimer, ds.commands.filter((c) => c.want.kind === 'timer').length, 'the kind was right for all of them');
  const eq = twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' && Number(v.amount) % 60 === 0 ? { ...v, amount: String(Number(v.amount) / 60), unit: 'minutes' } : v; });
  const e = await runPlain(ctxOf({ fetchImpl: eq.fetchImpl })); assert.equal(e.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length, '60 seconds read as one minute is right');
});

test('fewer\'s open question: which app, page or search gives the app, the page or the search; the kind is right even when the details are wrong', async () => {
  const wrong = twin((c, schema, ins) => { const v = perfect('fewer')(c, schema, ins); return schema.name === 'TaiOpenCommand' ? { ...v, target: 'Nowhere' } : v; });
  const r = await runFewer(ctxOf({ fetchImpl: wrong.fetchImpl })); const opens = ds.commands.filter((c) => c.want.kind === 'open_app' || c.want.kind === 'browser').length;
  assert.ok(opens >= 8); assert.equal(r.metrics.cmdFewerRightOpenApp, 0); assert.equal(r.metrics.cmdFewerRightBrowser, 0); assert.equal(r.metrics.cmdFewerKindOpenApp, ds.commands.filter((c) => c.want.kind === 'open_app').length, 'open is the right kind for an app'); assert.equal(r.metrics.cmdFewerKindBrowser, ds.commands.filter((c) => c.want.kind === 'browser').length, 'and for a page or a search');
  assert.ok(r.metrics.cmdFewerKindOpenApp > r.metrics.cmdFewerRightOpenApp, 'kind right, details wrong');
});

test('every answer failing is a fail with its numbers kept; no Apple or no Mac is not-run, never a pass; a kind\'s own question failing is a miss and never a false start', async () => {
  const down = twin(() => new Error('no')), tiny = { ...ds, commands: ds.commands.slice(0, 2), pairs: [], stays: ds.stays.slice(0, 2) };
  for (const cand of ['plain', 'three', 'fewer']) { const r = await RUN[cand](ctxOf({ fetchImpl: down.fetchImpl }, tiny)); assert.equal(r.status, 'fail', cand); assert.equal(r.code, 'DECISIONS_FAILED'); assert.equal(r.metrics.commandCases, 4); assert.equal(r.metrics.cmdPairs, 0); assert.equal(r.metrics[`${commandPrefix(cand)}Failed`], 4); assert.equal(r.metrics[`${commandPrefix(cand)}FirstMs`], -1); }
  const brokenTools = async () => new Response(JSON.stringify({ code: 'invalid' }), { status: 400 }), none = await runTools(ctxOf({ fetchImpl: async (u, i) => (JSON.parse(i.body).op === 'availability' ? ndjson([{ t: 'result', result: { state: 'available' } }]) : brokenTools()) }, tiny));
  assert.deepEqual([none.status, none.code, none.metrics.cmdToolsFailed], ['fail', 'DECISIONS_FAILED', 4], 'tools: every session failing is a fail');
  for (const cand of CANDIDATES) {
    assert.deepEqual(await RUN[cand]({ platform: 'linux', root, app, out: lines().out, commandSamples: ds }), { status: 'not-run', code: 'PLATFORM' }, `${cand}: no Mac`);
    assert.deepEqual(await RUN[cand](ctxOf({ fetchImpl: async () => ndjson([{ t: 'result', result: { state: 'unavailable' } }]) })), { status: 'not-run', code: 'AFM_UNAVAILABLE' }, `${cand}: no Apple`);
  }
  const t = twin((c, schema, ins) => (schema.name === FIRST ? perfect('plain')(c, schema, ins) : new Error('detail failed')));
  const r = await runPlain(ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdPlainFalseStarts, 0); assert.ok(r.metrics.cmdPlainRight < ds.commands.length, 'the commands with a question of their own are missed'); assert.equal(r.metrics.cmdPlainRightCalendarEvent, ds.commands.filter((c) => c.want.kind === 'calendar_event').length, 'an event and a reminder have no question to fail');
  const noQuestion = (w) => w.kind === 'calendar_event' || w.kind === 'reminder'; assert.equal(r.metrics.cmdPlainSavedDeepCalls, [...ds.commands.filter((c) => noQuestion(c.want)), ...ds.pairs.filter((c) => c.want.every(noQuestion))].length, 'only an event or a reminder is read and saved');
  const off = await runPlain({ platform: 'linux', twin: true, root, app, commandSamples: small, out: lines().out, fetchImpl: twin(perfect('plain'), { data: small }).fetchImpl }); assert.equal(off.status, 'pass', 'a twin ctx runs off a Mac');
});

test('the tools step prints the winner from the steps before it (ctx.results) against the bar: 8 of 10, a false start or 701 ms does not win; a candidate that meets it does', async () => {
  const counts = { commands: 10, pairs: 4 }, fine = (a, o = {}) => ({ [`${commandPrefix(a)}Right`]: 10, [`${commandPrefix(a)}FalseStarts`]: 0, [`${commandPrefix(a)}PairsRight`]: 4, [`${commandPrefix(a)}FirstMs`]: 100, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${commandPrefix(a)}${k}`, v])) });
  const go = async (results, toolFor) => { const o = lines(), t = twin(perfect('tools'), { data: small, toolFor }), r = await runTools(ctxOf({ fetchImpl: t.fetchImpl, out: o.out, results: results.map((m) => ({ metrics: m })) }, small)); return { r, said: o.out_.join('') }; };
  const none = () => [];
  assert.equal(counts.commands, small.commands.length); assert.equal(counts.pairs, small.pairs.length);
  const win = await go([fine('plain', { Right: 8 }), fine('three', { FalseStarts: 1 }), fine('fewer', { FirstMs: 701 })]);
  assert.equal(win.r.metrics.cmdToolsRight, 10); assert.match(win.said, /command read winner: tools \(it meets the proposed bar; Gate L wires it only on Ty's ruling\)\./, '8 of 10, a false start and 701 ms lose to a tools that is perfect');
  const keep = await go([fine('plain', { FirstMs: 700 }), fine('three', { Right: 8 }), fine('fewer', { FalseStarts: 1 })], none);
  assert.match(keep.said, /command read winner: plain \(it meets the proposed bar/, '700 ms is not over the bar, and a tools that read nothing loses');
  const nobody = await go([fine('plain', { Right: 8 }), fine('three', { FalseStarts: 1 }), fine('fewer', { FirstMs: 701 })], none);
  assert.match(nobody.said, /command read: none of plain, three, fewer, tools meets the bar \(90% of the commands right, no false start, 3 of 4 pairs, at most 700 ms on a turn that is not a command\)\. It stays off\./);
  assert.ok(!/winner/.test(nobody.said));
  assert.equal(nobody.r.status, 'pass', 'naming no winner is still a pass: the numbers are the product');
  // the baseline and the parts do not name a winner: only the last candidate does
  const o = lines(); await runThree(ctxOf({ fetchImpl: twin(perfect('three'), { data: small }).fetchImpl, out: o.out }, small)); assert.ok(!/winner|meets the bar/.test(o.out_.join('')), 'three prints no winner');
});
