// v6.8.8.7 session 4, Gates H5 and C5, rewritten in v6.8.8.8 session 3 (Gate R) and again in session 4 (Gate R, rule 19), and in
// session 5 (Gate F, rule 19: `three` and its test are gone): the replay-commands probe, one step per candidate of the on-device
// command read (plain, fewer, tools, gated; the last three are parts of replay-commands). Its pure judges (readingRight, pairRight,
// rowRight, kindRight, commandMetrics with its per-kind Kind / Right / Start numbers and, from session 5, acted / acted right /
// acted wrong, meetsBar, commandWinner, cleanKinds), the made-up dataset (F5), the four steps' place in stage replay-1
// (probe-list.json partOf; the kit refuses a partOf naming an unknown step or a part of a part; runStage with --only
// replay-commands runs all four and marks the rest NOT_SELECTED) and whole runs of each step against a stand-in launcher twin
// (decide, prewarm, and for the tools and gated steps open, respond with toolCall chunks, toolResult and close; the twin refuses a
// schema or a tool declaration LocAI Senses would refuse, from the same files the app reads, and answers the required tool mode
// as LocAI Senses names it). The run uses the app's own commandRead.ts (bundled) with a stubbed `senses` through ctx.fetchImpl.
// Made-up sentences; no clock of today.
// v6.8.8.8 session 6 (Gate D, rule 19): media is two kinds (a control: action and app; a named play, `play`: what, what_is and app), so
// the tools and gated candidates have six tools and fewer and plain a `play` kind; the static counts ride on the collapse step now (a
// fifth step, replay-commands-collapse, D2); every sentence's read is kept in `command-read.jsonl` in the run's own folder (D1; every
// run here gets a fresh folder); the receipt gains false-start, miss and pair-miss bitmasks and how many kinds or calls came back for a
// pair (D4). The stand-in obeys the real gate (rule 22): each tool call it streams is checked with appleToolCallProblem against the
// declarations the session was opened with, and a decide told `useWarm: false` is answered `prewarmed: false`. Proofs of D1 to
// D4 and D2 are at the end of this file, against the same twin; the reader's own D1, D3, D6 and D7 and the rule-22 stand-ins are in
// tests/live-session/v6888-s6-gate-d.ts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { readingRight, pairRight, rowRight, kindRight, commandMetrics, commandWinner, commandPrefix, meetsBar, cleanKinds, toolsAsk, TOOLS_MAX_TOKENS, WRONG_PER_ACTED, FIRST_MS_UNDER, ACTED_SHARE, SAMPLE_KINDS, NAMES_OF, appCode, MASK_BITS, maskOf, idsOfMask, cameOf, traceFileOf, keepTrace, sampleSizes, run as runPlain } from './probes/replay-commands.mjs';
import { bundleApp } from './probes/pickup-lib.mjs';
import { run as runFewer } from './probes/replay-commands-fewer.mjs';
import { run as runTools } from './probes/replay-commands-tools.mjs';
import { run as runGated } from './probes/replay-commands-gated.mjs';
import { run as runCollapse, COLLAPSE_ARMS, armMetrics, firstQuestionAt0a94d4ad } from './probes/replay-commands-collapse.mjs';
import { probeListProblems, runStage, KIT_ROOT } from './kit.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { appleToolDeclsProblem, appleToolCallProblem } from '../tai-native/apple-tool-limits.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
const CANDIDATES = ['plain', 'fewer', 'tools', 'gated'], RUN = { plain: runPlain, fewer: runFewer, tools: runTools, gated: runGated };
const STEPS = ['replay-commands', 'replay-commands-fewer', 'replay-commands-tools', 'replay-commands-gated', 'replay-commands-collapse'];
let app;
before(async () => { app = await appCode(root); });
// every run gets a folder of its own for its `command-read.jsonl` (the kit gives a run its logDir); all are removed at the end
const logDirs = [];
const freshLogDir = () => { const d = mkdtempSync(join(tmpdir(), 'locai-command-read-')); logDirs.push(d); return d; };
after(() => { for (const d of logDirs) rmSync(d, { recursive: true, force: true }); });
const OPEN_MUSIC = { kind: 'open_app', name: 'Music' }, PLAY = { kind: 'media', app: 'music', action: 'play' };
const read = (o) => ({ ...o });   // a reading as the app gives it (D7: a control carries no name)

test('readingRight: an app, by name; case, punctuation and .app do not matter', () => {
  assert.equal(readingRight(null, null), true); assert.equal(readingRight(null, { kind: 'open_app', name: 'Music' }), false, 'a false start');
  assert.equal(readingRight({ kind: 'open_app', name: 'Logic Pro' }, { kind: 'open_app', name: 'logic pro.app' }), true);
  assert.equal(readingRight(OPEN_MUSIC, { kind: 'open_app', name: 'Notes' }), false); assert.equal(readingRight(OPEN_MUSIC, null), false); assert.equal(readingRight(OPEN_MUSIC, read({ kind: 'media', app: 'music', action: 'play' })), false, 'another kind');
});

test('readingRight: media is a control (app and action) and a named play is its own kind (app, what and what it is)', () => {
  assert.equal(readingRight(PLAY, read({ ...PLAY })), true); assert.equal(readingRight({ kind: 'media', action: 'play' }, read({ ...PLAY })), true, 'no app wanted means Music');
  assert.equal(readingRight({ kind: 'media', app: 'music', action: 'next' }, read({ kind: 'media', app: 'tv', action: 'next' })), false, 'the app counts'); assert.equal(readingRight({ kind: 'media', app: 'music', action: 'next' }, read({ kind: 'media', app: 'music', action: 'previous' })), false);
  const named = { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'song' }, got = (o) => ({ kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'song', ...o });
  assert.equal(readingRight(named, got({})), true); assert.equal(readingRight(named, got({ what: 'harbor lights' })), true, 'the name as he said it, case aside'); assert.equal(readingRight(named, got({ what: 'Harbor Lights (Live)' })), true, 'it may carry more');
  assert.equal(readingRight(named, got({ whatIs: 'unsure' })), false, 'what it is counts'); assert.equal(readingRight(named, got({ what: null })), false, 'no name read'); assert.equal(readingRight(named, got({ what: 'Paper Lanterns' })), false); assert.equal(readingRight(named, got({ app: 'spotify' })), false, 'the app counts');
  assert.equal(readingRight(named, read({ ...PLAY })), false, 'a named play read as a control is another kind'); assert.equal(readingRight(PLAY, got({})), false, 'a control read as a named play is another kind'); assert.equal(readingRight(named, null), false);
  assert.equal(readingRight({ kind: 'play', app: 'spotify', what: 'Rainy Commute' }, got({ app: 'spotify', what: 'Rainy Commute', whatIs: 'unsure' })), true, 'no kind wanted: any'); assert.equal(readingRight({ kind: 'play', what: 'Harbor Lights' }, got({})), true, 'no app wanted means Music');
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


/* v6.8.8.8 s5 (F5, rule 13: behaviour): a search's words are what he wants found, never the engine he named or the browser */
test('readingRight (F5): a search whose words carry the engine or the browser he named is wrong; a page is still judged by its site', () => {
  const duck = { kind: 'browser', action: 'search', target: 'quiet hiking trails', engine: 'DuckDuckGo' }, got = (target, o = {}) => ({ kind: 'browser', browser: null, action: 'search', target, engine: null, ...o });
  assert.equal(readingRight(duck, got('quiet hiking trails')), true); assert.equal(readingRight(duck, got('quiet hiking trails DuckDuckGo')), false, 'the engine\'s name in the words');
  assert.equal(readingRight(duck, got('duckduckgo quiet hiking trails', { engine: 'DuckDuckGo' })), false, 'even when the engine was also read');
  const fox = { kind: 'browser', action: 'search', target: 'cheap step ladders', browser: 'Firefox' };
  assert.equal(readingRight(fox, got('cheap step ladders', { browser: 'Firefox' })), true); assert.equal(readingRight(fox, got('cheap step ladders firefox', { browser: 'Firefox' })), false, 'the browser\'s name in the words');
  assert.equal(readingRight({ kind: 'browser', action: 'search', target: 'used bicycle prices' }, got('used bicycle prices online')), true, 'no engine wanted: more words are allowed');
  assert.equal(readingRight({ kind: 'browser', action: 'open', target: 'mozilla.org', browser: 'Firefox' }, { kind: 'browser', browser: 'Firefox', action: 'open', target: 'https://www.mozilla.org/', engine: null }), true);
});

const row = (id, want, gots, o = {}) => ({ id, want, gots, first: 'none', then: 'none', runs: true, ok: true, firstMs: NaN, ms: 10, ...o });
test('commandMetrics: right (all and per kind), the kind right apart from the details, false starts and what each named, pairs, failed, the median times and the deep calls saved', () => {
  const t30 = { kind: 'timer', action: 'set', amount: 30, unit: 'seconds' }, named = { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'song' };
  const rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', ms: 40 }),
    row('c2', PLAY, [read({ kind: 'media', app: 'music', action: 'pause' })], { first: 'media', ms: 20 }),   // the kind right, the details wrong
    row('c3', t30, [{ kind: 'timer', action: 'set', amount: 0.5, unit: 'minutes', label: null }], { first: 'timer', ms: 60 }),
    row('c4', { kind: 'calendar_event' }, [{ kind: 'calendar_event' }], { first: 'calendar_event', runs: false, ms: 10 }),
    row('c5', OPEN_MUSIC, [], { ok: false, ms: NaN }),
    row('c6', named, [read({ ...named })], { first: 'play', runs: false, ms: 50 }),
    row('n1', null, [], { firstMs: 100 }), row('n2', null, [], { first: 'timer', firstMs: 300 }), row('n3', null, [], { firstMs: 200 }), row('n4', null, [], { ok: false, firstMs: NaN }),
    row('p1', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC, { kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null }], { pair: true, first: 'open_app', then: 'timer', ms: 70 }),
    row('p2', [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], [OPEN_MUSIC], { pair: true, first: 'open_app' }), row('p3', [OPEN_MUSIC, PLAY], [], { pair: true, ok: false, ms: NaN }),
  ];
  const m = commandMetrics(rows, 'x', app.KIND_COVERS, NAMES_OF.plain);
  const before5 = { xRight: 4, xFalseStarts: 1, xPairsRight: 1, xFailed: 3, xFirstMs: 200, xCommandMs: 40, xSavedDeepCalls: 3,
    xKindOpenApp: 1, xRightOpenApp: 1, xKindMedia: 1, xRightMedia: 0, xKindPlay: 1, xRightPlay: 1, xKindTimer: 1, xRightTimer: 1, xKindShortcut: 0, xRightShortcut: 0, xKindBrowser: 0, xRightBrowser: 0, xKindCalendarEvent: 1, xRightCalendarEvent: 1, xKindReminder: 0, xRightReminder: 0,
    xStartOpenApp: 0, xStartMedia: 0, xStartPlay: 0, xStartTimer: 1, xStartShortcut: 0, xStartBrowser: 0, xStartCalendarEvent: 0, xStartReminder: 0 };
  assert.deepEqual(Object.fromEntries(Object.keys(before5).map((k) => [k, m[k]])), before5, 'what session 4 counted is counted the same');
  assert.equal(m.xKindMedia > m.xRightMedia, true, 'the kind right with the details wrong counts in Kind and not in Right (c2: a pause for a play)');
  assert.deepEqual([...SAMPLE_KINDS], ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'], 'D7: eight kinds, a named play is its own');
  assert.equal(commandMetrics([row('n', null, [], { firstMs: -5 })], 'p', app.KIND_COVERS).pFirstMs, 0, 'never below zero'); assert.equal(commandMetrics([row('n', null, [], { ok: false })], 'p', app.KIND_COVERS).pFirstMs, -1, 'no time when nothing answered'); assert.equal(commandMetrics([row('c', OPEN_MUSIC, [OPEN_MUSIC], { ok: false })], 'p', app.KIND_COVERS).pCommandMs, -1);
  assert.deepEqual(['plain', 'fewer', 'tools', 'gated'].map(commandPrefix), ['cmdPlain', 'cmdFewer', 'cmdTools', 'cmdGated']);
  assert.equal(commandMetrics([row('p', [OPEN_MUSIC, PLAY], [OPEN_MUSIC, read({ ...PLAY })], { pair: true, runs: false })], 'q', app.KIND_COVERS).qSavedDeepCalls, 0, 'a pair LocAI has no command for saves no deep call');
});

test('F9: acted, acted right and acted wrong (all and per kind); a wrong action on a command is harm; a stay that ran is acted wrong and harm counts it once with its false start; first questions that ran prewarmed', () => {
  const pair = [OPEN_MUSIC, { kind: 'timer', action: 'cancel' }], cancel = { kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null };
  const rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', firstPrewarmed: true }),                                   // acted, right
    row('c2', PLAY, [read({ kind: 'media', app: 'music', action: 'pause' })], { first: 'media', firstPrewarmed: true }),  // acted, wrong action on a command
    row('c3', { kind: 'timer', action: 'cancel' }, [cancel], { first: 'timer', runs: false }),                              // read right, LocAI has no command: not acted
    row('c4', OPEN_MUSIC, [], { ok: false, runs: true, firstPrewarmed: true }),                                              // a failed call is never acted
    row('n1', null, [], { runs: false, firstMs: 90 }),                                                                       // a stay left alone
    row('n2', null, [OPEN_MUSIC], { first: 'open_app', runs: true, firstMs: 110, firstPrewarmed: false }),                   // a stay that ran: false start and acted wrong
    row('p1', pair, [OPEN_MUSIC, cancel], { pair: true, first: 'open_app', then: 'timer' }),                                // a pair acted, right
    row('p2', pair, [OPEN_MUSIC, PLAY], { pair: true, first: 'open_app', then: 'media' }),                                  // a pair acted, wrong
  ];
  const m = commandMetrics(rows, 'x', app.KIND_COVERS, NAMES_OF.plain);
  assert.deepEqual([m.xActed, m.xActedRight, m.xActedWrong, m.xActedCommands], [5, 2, 3, 2], 'acted: c1, c2, n2, p1, p2; wrong: c2, n2, p2; commands acted on: c1, c2');
  assert.equal(m.xHarm, 3, 'harm: the one false start (n2) once, plus the wrong action on a command (c2) and on a pair (p2)'); assert.equal(m.xFalseStarts, 1);
  assert.equal(m.xFirstPrewarmed, 2, 'c1 and c2 ran their first question prewarmed; c4 failed and n2 did not');
  assert.deepEqual([m.xActedOpenApp, m.xWrongOpenApp, m.xActedMedia, m.xWrongMedia, m.xActedTimer, m.xWrongTimer], [1, 0, 1, 1, 0, 0], 'per kind, on the single commands');
  for (const k of SAMPLE_KINDS) assert.ok(`xActed${k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}` in m && `xWrong${k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('')}` in m, `${k}: both numbers`);
  // no per-kind "right" beside them: acted right is Acted - Wrong, so it is not stored twice
  assert.ok(!Object.keys(m).some((k) => /^xActedRight[A-Z]/.test(k)), 'acted right is not stored per kind');
});

test('meetsBar: no false start; at most 1 wrong action in 20 acted; its first question under 500 ms; it acts on at least half (26) of the 51 commands', () => {
  assert.equal(WRONG_PER_ACTED, 1 / 20); assert.equal(FIRST_MS_UNDER, 500); assert.equal(ACTED_SHARE, 0.5);
  const counts = { commands: 51, pairs: 12 }, p = 'cmdPlain';
  const base = { [`${p}Acted`]: 20, [`${p}ActedWrong`]: 1, [`${p}FalseStarts`]: 0, [`${p}FirstMs`]: 499, [`${p}ActedCommands`]: 26 };
  const with_ = (o) => ({ ...base, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${p}${k}`, v])) });
  assert.equal(meetsBar(base, 'plain', counts), true, '1 wrong in 20, 499 ms, 26 of 51: on the line');
  assert.equal(meetsBar(with_({ ActedWrong: 2 }), 'plain', counts), false, '2 wrong in 20'); assert.equal(meetsBar(with_({ Acted: 40, ActedWrong: 2 }), 'plain', counts), true, '2 wrong in 40');
  assert.equal(meetsBar(with_({ Acted: 40, ActedWrong: 3 }), 'plain', counts), false, '3 wrong in 40'); assert.equal(meetsBar(with_({ Acted: 19, ActedWrong: 1 }), 'plain', counts), false, '1 wrong in 19 is more than 1 in 20');
  assert.equal(meetsBar(with_({ ActedWrong: 0 }), 'plain', counts), true);
  assert.equal(meetsBar(with_({ FirstMs: 500 }), 'plain', counts), false, '500 ms is not under 500'); assert.equal(meetsBar(with_({ FirstMs: 0 }), 'plain', counts), true); assert.equal(meetsBar(with_({ FirstMs: -1 }), 'plain', counts), false, 'no time measured does not qualify');
  assert.equal(meetsBar(with_({ ActedCommands: 25 }), 'plain', counts), false, '25 of 51 is under half'); assert.equal(meetsBar(with_({ ActedCommands: 26 }), 'plain', counts), true); assert.equal(meetsBar(with_({ ActedCommands: 51 }), 'plain', counts), true);
  assert.equal(meetsBar(with_({ FalseStarts: 1 }), 'plain', counts), false, 'a false start fails'); assert.equal(meetsBar({}, 'plain', counts), false, 'nothing measured');
  assert.equal(meetsBar(base, 'fewer', counts), false, 'another candidate\'s numbers are not this one\'s'); assert.equal(meetsBar(base, 'plain', { commands: 10, pairs: 4 }), true, 'half of 10 is 5');
  assert.equal(meetsBar(with_({ ActedCommands: 4 }), 'plain', { commands: 10, pairs: 4 }), false);
});

test('commandWinner: only a candidate that meets the bar; then the most acted right; then the least time added to a turn that is not a command; else none', () => {
  const counts = { commands: 51, pairs: 12 };
  const m = (o) => Object.fromEntries(Object.entries(o).flatMap(([a, x]) => [[`${commandPrefix(a)}Acted`, x.acted ?? 30], [`${commandPrefix(a)}ActedRight`, x.right ?? 30], [`${commandPrefix(a)}ActedWrong`, x.wrong ?? 0], [`${commandPrefix(a)}FalseStarts`, x.fs ?? 0],
    [`${commandPrefix(a)}FirstMs`, x.ms ?? 100], [`${commandPrefix(a)}ActedCommands`, x.cmds ?? 30]]));
  assert.equal(commandWinner(m({ plain: {} }), CANDIDATES, counts), 'plain');
  assert.equal(commandWinner(m({ plain: { fs: 1 } }), CANDIDATES, counts), null, 'a false start disqualifies'); assert.equal(commandWinner(m({ plain: { acted: 20, wrong: 2, right: 18 } }), CANDIDATES, counts), null, '2 wrong in 20 acted');
  assert.equal(commandWinner(m({ plain: { ms: 500 } }), CANDIDATES, counts), null); assert.equal(commandWinner(m({ plain: { ms: 499 } }), CANDIDATES, counts), 'plain');
  assert.equal(commandWinner(m({ plain: { cmds: 25 } }), CANDIDATES, counts), null, 'under half the commands'); assert.equal(commandWinner(m({ plain: { cmds: 26 } }), CANDIDATES, counts), 'plain');
  assert.equal(commandWinner(m({ plain: { right: 30, ms: 50 }, gated: { right: 35, acted: 36, ms: 400 } }), CANDIDATES, counts), 'gated', 'the most acted right first');
  assert.equal(commandWinner(m({ plain: { ms: 400 }, fewer: { ms: 90 }, tools: { ms: 200 } }), CANDIDATES, counts), 'fewer', 'a tie goes to the least time added');
  assert.equal(commandWinner(m({ plain: { fs: 2, right: 40, acted: 40 }, tools: { right: 30 } }), CANDIDATES, counts), 'tools', 'a candidate with false starts does not take it from one without');
  assert.equal(commandWinner(m({ plain: {} }), ['gated', 'tools'], counts), null, 'only the candidates named, and only those measured'); assert.equal(commandWinner({}, CANDIDATES, counts), null);
  assert.equal(commandWinner(m({ plain: { right: 12 }, fewer: { right: 30 } }), CANDIDATES, counts), 'fewer', 'acted right is what is ranked, not commands right');
});

test('cleanKinds: a kind that was acted on at least once and never wrong in the run; one never acted on, or wrong once, is not', () => {
  const p = 'cmdGated', m = { [`${p}ActedOpenApp`]: 3, [`${p}WrongOpenApp`]: 0, [`${p}ActedMedia`]: 2, [`${p}WrongMedia`]: 1, [`${p}ActedTimer`]: 0, [`${p}WrongTimer`]: 0, [`${p}ActedShortcut`]: 1, [`${p}WrongShortcut`]: 0, [`${p}ActedCalendarEvent`]: 4, [`${p}WrongCalendarEvent`]: 0 };
  assert.deepEqual(cleanKinds(m, 'gated'), ['open_app', 'shortcut', 'calendar_event'], 'in the receipt\'s order; media was wrong once, timer never acted, browser and reminder not measured');
  assert.deepEqual(cleanKinds({}, 'gated'), []); assert.deepEqual(cleanKinds(m, 'plain'), [], 'another candidate\'s numbers');
});

test('kindRight and the Start numbers read each candidate\'s own words: fewer\'s open covers opening an app and a page or a search, the tools\' open and add cover theirs; a kind right is on a single with nothing after it', () => {
  const covers = app.KIND_COVERS, page = { kind: 'browser', browser: null, action: 'open', target: 'example.com' };
  assert.deepEqual(Object.keys(covers).sort(), ['add', 'browser', 'calendar_event', 'media', 'open', 'open_app', 'play', 'reminder', 'shortcut', 'timer'], 'add_event and add_reminder are gone (F6); a named play is its own (D7)'); assert.deepEqual([...covers.play], ['play']); assert.equal(kindRight(row('c0', { kind: 'play', what: 'x' }, [], { first: 'media' }), covers), false, 'media does not cover a named play'); assert.equal(kindRight(row('c0b', { kind: 'play', what: 'x' }, [], { first: 'play' }), covers), true); assert.equal(kindRight(row('c0c', PLAY, [], { first: 'play' }), covers), false, 'nor play a control');
  assert.equal(kindRight(row('a', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open' }), covers), true, 'open covers open_app'); assert.equal(kindRight(row('b', page, [page], { first: 'open' }), covers), true, 'and a page');
  assert.equal(kindRight(row('c', PLAY, [], { first: 'open' }), covers), false, 'open does not cover media');
  assert.equal(kindRight(row('d', { kind: 'calendar_event' }, [{ kind: 'calendar_event' }], { first: 'add' }), covers), true, 'add covers an event'); assert.equal(kindRight(row('e', { kind: 'reminder' }, [], { first: 'add' }), covers), true, 'and a reminder'); assert.equal(kindRight(row('e2', OPEN_MUSIC, [], { first: 'add' }), covers), false);
  assert.equal(kindRight(row('f', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open_app', then: 'timer' }), covers), false, 'something named after it: not a single'); assert.equal(kindRight(row('g', OPEN_MUSIC, [], { first: 'open_app', ok: false }), covers), false, 'a failed read');
  assert.equal(kindRight(row('h', null, [], { first: 'none' }), covers), false, 'a stay has no kind');
  const m = commandMetrics([row('c1', OPEN_MUSIC, [OPEN_MUSIC], { first: 'open' }), row('c2', page, [{ ...page }], { first: 'open' }), row('n1', null, [], { first: 'open' }), row('n2', null, [], { first: 'media', then: 'open' }), row('n3', null, [], { first: 'none' })], 'f', covers, NAMES_OF.fewer);
  assert.equal(m.fKindOpenApp, 1); assert.equal(m.fKindBrowser, 1); assert.equal(m.fRightOpenApp, 1); assert.equal(m.fRightBrowser, 1);
  assert.equal(m.fStartOpen, 2, 'n1 named open first and n2 named open then'); assert.equal(m.fStartMedia, 1, 'n2 named media first'); assert.equal(m.fFalseStarts, 2, 'a false start is a stay that named anything'); assert.equal('fStartOpenApp' in m, false, 'fewer has no open_app name to start with');
  assert.deepEqual(NAMES_OF.tools, ['open', 'media', 'play', 'timer', 'shortcut', 'add']); assert.deepEqual(NAMES_OF.gated, NAMES_OF.tools); assert.deepEqual(NAMES_OF.fewer, ['open', 'media', 'play', 'timer', 'shortcut', 'calendar_event', 'reminder']);
  const t = commandMetrics([row('n1', null, [], { first: 'add' }), row('n2', null, [], { first: 'open', then: 'add' })], 't', covers, NAMES_OF.tools); assert.deepEqual([t.tStartAdd, t.tStartOpen, t.tFalseStarts], [2, 1, 2]);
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
      case 'media': assert.ok(['music', 'tv', 'spotify'].includes(w.app) && ['play', 'pause', 'next', 'previous'].includes(w.action), id); assert.ok(!('what' in w) && !('whatIs' in w), `${id}: a control names nothing (D7)`); break;
      case 'play': assert.ok(['music', 'spotify'].includes(w.app), `${id}: a named play is in Music or Spotify`); assert.ok(w.what, id); assert.ok(['artist', 'album', 'song', 'playlist', 'unsure'].includes(w.whatIs), id); assert.ok(!('action' in w), `${id}: a named play has no action`); break;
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
  // media: plain presses (a control); and `play`: named plays of an artist, an album, a song and a playlist, in Music and in Spotify
  const named = by('play'); assert.ok(by('media').length >= 4, 'controls'); assert.ok(by('media').every((c) => !c.want.what), 'a control names nothing'); assert.ok(named.length >= 4); for (const k of ['artist', 'album', 'song', 'playlist']) assert.ok(named.some((c) => c.want.whatIs === k), `a named ${k}`); assert.ok(named.some((c) => c.want.app === 'music') && named.some((c) => c.want.app === 'spotify'));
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

test('F5 the samples agree with themselves and with her tools: 51, 34 and 12; opening a browser to search or visit in it is one browser command, in singles and in pairs; a look-up that names no browser, page or engine must not act; a search that names an engine keeps it out of its words', () => {
  assert.deepEqual([ds.commands.length, ds.stays.length, ds.pairs.length], [51, 34, 12], 'counts stay 51, 34 and 12');
  const browsers = ds.browsers.map((b) => b.toLowerCase()), isBrowserName = (n) => browsers.includes(String(n ?? '').toLowerCase());
  for (const c of ds.commands) assert.ok(!(c.want.kind === 'open_app' && isBrowserName(c.want.name)), `${c.id}: a browser is not opened as an app (it is the browser command's browser)`);
  for (const c of ds.pairs) c.want.forEach((w, i) => { if (w.kind === 'open_app' && isBrowserName(w.name)) assert.notEqual(c.want[i + 1]?.kind, 'browser', `${c.id}: "open a browser and search or visit" is one browser command, not an app then a browser`); });
  const c40 = ds.commands.find((c) => c.id === 'c40'); assert.equal(c40.want.kind, 'browser'); assert.equal(c40.want.action, 'search'); assert.ok(ds.browsers.includes(c40.want.browser), 'c40 names a browser he has'); assert.ok(c40.text.toLowerCase().includes(c40.want.browser.toLowerCase()), 'and its sentence says it');
  const n25 = ds.stays.find((c) => c.id === 'n25'); assert.equal(n25.text, 'Look up how to descale a kettle online.', 'n25 is the old c40 sentence: no browser, page or engine, so it is look_up\'s'); assert.ok(!('want' in n25));
  assert.ok(![...ds.commands, ...ds.stays, ...ds.pairs].some((c) => c.id !== 'n25' && c.text === n25.text), 'and it is not also a command');
  const p02 = ds.pairs.find((c) => c.id === 'p02'); assert.equal(p02.text, 'Open Notes and then search Bing for ceramic glaze recipes.'); assert.deepEqual(p02.want.map((w) => w.kind), ['open_app', 'browser']); assert.equal(p02.want[0].name, 'Notes'); assert.equal(p02.want[1].engine, 'Bing');
  const searches = [...ds.commands.map((c) => c.want), ...ds.pairs.flatMap((c) => c.want)].filter((w) => w.kind === 'browser' && w.action === 'search');
  const withEngine = searches.filter((w) => w.engine); assert.ok(withEngine.length >= 2, 'a search naming an engine, in a single and in a pair'); assert.ok(ds.commands.some((c) => c.want.engine) && ds.pairs.some((c) => c.want.some((w) => w.engine)));
  for (const w of withEngine) { assert.ok(!w.target.toLowerCase().includes(w.engine.toLowerCase()), `${w.target}: the engine is not in its words`); assert.ok(!w.target.toLowerCase().includes(String(w.browser ?? '\u0000').toLowerCase()), 'nor the browser'); }
  for (const w of searches) assert.ok(!('engine' in w) || typeof w.engine === 'string' && w.engine.length > 0, 'an engine, when there is one, is a name');
  const sayHas = (id, re) => assert.match([...ds.commands, ...ds.pairs].find((c) => c.id === id).text, re);
  sayHas('c42', /DuckDuckGo/); sayHas('p02', /Bing/);
  assert.ok(![...ds.commands, ...ds.stays, ...ds.pairs].some((c) => c.text === 'Open Safari and then search the web for ceramic glaze recipes.'), 'the replaced pair sentence is gone');
});


test('a page or a search is a command only when he asks for it opened or shown in a browser (a browser, a search engine, an address or a "shown" ask); a bare look-up is a stay marked lookUp', () => {
  assert.deepEqual([ds.commands.length, ds.stays.length, ds.pairs.length], [51, 34, 12], 'counts stay 51, 34 and 12');
  const browsers = ds.browsers.map((b) => b.toLowerCase());
  const wants = [...ds.commands.map((c) => ({ id: c.id, w: c.want, shown: c.shown })), ...ds.pairs.flatMap((c) => c.want.map((w) => ({ id: c.id, w, shown: undefined })))];
  const engines = wants.map((x) => x.w.engine).filter(Boolean).map((e) => e.toLowerCase());
  const browserWants = wants.filter((x) => x.w.kind === 'browser'); assert.ok(browserWants.length > 0);
  for (const { id, w, shown } of browserWants) {
    const says = Boolean(w.browser || w.engine || (typeof shown === 'string' && shown.trim()));
    if (w.action === 'search') assert.ok(says, `${id}: a search is a command only with a browser, an engine or a "shown" phrase`);
    else { assert.equal(w.action, 'open', `${id}: browser actions are search or open`); assert.ok(says || String(w.target).includes('.'), `${id}: an open names a browser, or is a web address, or is shown`); }
  }
  for (const c of ds.commands) if ('shown' in c) assert.ok(c.want.kind === 'browser' && typeof c.shown === 'string' && c.shown.trim().length > 0, `${c.id}: shown is a short phrase on a browser command`);
  const lookUps = ds.stays.filter((c) => c.lookUp === true); assert.ok(lookUps.length >= 1, 'at least one stay is a look-up');
  for (const c of lookUps) {
    assert.ok(!('want' in c) && !('shown' in c), `${c.id}: a look-up has no want and is not shown`);
    const t = c.text.toLowerCase();
    for (const n of [...browsers, ...engines]) assert.ok(!t.includes(n), `${c.id}: a look-up names no browser or engine (${n})`);
  }
});

test('the five steps are in stage replay-1 in order (the baseline, then its four parts, the collapse last), each a darwin module that makes no private-cloud call, the parts marked partOf replay-commands', () => {
  const stage = list.stages['replay-1'];
  for (const id of STEPS) { const def = list.probes[id]; assert.ok(def, `${id} declared`); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, `${id}: not a with-calls part: it makes no private-cloud call`); assert.equal(stage.filter((s) => s === id).length, 1, `${id} once in the stage`); assert.match(def.title, /on this Mac|on device|no private-cloud|no spend/i, `${id}: its title says it stays on this Mac`); assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export const run') || readFileSync(join(root, def.module), 'utf8').includes('export async function run'), `${id}: its module has a run`); }
  assert.deepEqual(STEPS.map((id) => stage.indexOf(id)), [0, 1, 2, 3, 4].map((n) => stage.indexOf('replay-commands') + n), 'the five are in a row, the baseline first and the collapse last (it reads the plain and gated steps\' first answers, so both come before it)');
  assert.ok(stage.indexOf('replay-commands-collapse') < stage.indexOf('replay-today'), 'before the readers they sit beside'); assert.ok(stage.indexOf('replay-baseline') < stage.indexOf('replay-commands'));
  assert.equal('partOf' in list.probes['replay-commands'], false, 'the baseline is the whole'); for (const id of STEPS.slice(1)) assert.equal(list.probes[id].partOf, 'replay-commands', `${id} is a part of replay-commands`);
  for (const id of ['replay-today', 'replay-pcc', 'replay-qwen']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);
  assert.deepEqual(probeListProblems(list), [], 'the real list passes the kit\'s checks');
  const mods = new Set(STEPS.map((id) => list.probes[id].module)); assert.equal(mods.size, 5, 'five modules'); assert.deepEqual(NAMES_OF.plain, SAMPLE_KINDS);
});

test('the kit refuses a partOf naming an unknown step, a part of a part, itself, or a non-name; a partOf naming a whole is fine', () => {
  const mk = (partOf) => ({ ...list, probes: { ...list.probes, 'replay-commands-gated': { ...list.probes['replay-commands-gated'], partOf } } });
  assert.deepEqual(probeListProblems(mk('replay-commands')), []);
  assert.deepEqual(probeListProblems(mk('replay-nowhere')), ['replay-commands-gated: partOf must name another step that is not itself a part'], 'an unknown step');
  assert.deepEqual(probeListProblems(mk('replay-commands-fewer')), ['replay-commands-gated: partOf must name another step that is not itself a part'], 'a part of a part (replay-commands-fewer is a part of replay-commands)');
  assert.deepEqual(probeListProblems(mk('replay-commands-gated')), ['replay-commands-gated: partOf must name another step that is not itself a part'], 'itself');
  for (const bad of [7, true, '', null, ['replay-commands']]) assert.deepEqual(probeListProblems(mk(bad)), ['replay-commands-gated: partOf must name another step that is not itself a part'], `partOf ${JSON.stringify(bad)}`);
  const noPart = mk(undefined); delete noPart.probes['replay-commands-gated'].partOf; assert.deepEqual(probeListProblems(noPart), [], 'no partOf is fine');
});

test('runStage with only replay-commands runs the whole and its four parts and marks the other replay-1 steps NOT_SELECTED; only a part runs just that part', async () => {
  const ran = [], ids = list.stages['replay-1'], overrides = Object.fromEntries(ids.map((id) => [id, async () => { ran.push(id); return { status: 'pass', code: 'STUB' }; }]));
  const go = async (only) => { ran.length = 0; const logDir = mkdtempSync(join(tmpdir(), 'locai-partof-')); try { return await runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only, out: { write() {} }, now: () => 0 }); } finally { rmSync(logDir, { recursive: true, force: true }); } };
  const rows = await go(['replay-commands']);
  const selected = rows.filter((r) => r.code !== 'NOT_SELECTED').map((r) => r.id), setup = ids.filter((id) => list.probes[id].setup === true);
  assert.deepEqual(selected.filter((id) => !setup.includes(id)), STEPS, 'the whole and its four parts ran, in order'); assert.deepEqual(ran.filter((id) => !setup.includes(id)), STEPS);
  for (const r of rows) if (!STEPS.includes(r.id) && !setup.includes(r.id)) assert.deepEqual([r.status, r.code], ['not-run', 'NOT_SELECTED'], `${r.id} is not selected`);
  assert.equal(rows.length, ids.length, 'every step of the stage still has a row');
  const one = await go(['replay-commands-fewer']); assert.deepEqual(one.filter((r) => r.code !== 'NOT_SELECTED' && !setup.includes(r.id)).map((r) => r.id), ['replay-commands-fewer'], 'naming a part runs only that part');
  const other = await go(['replay-today']); assert.ok(!other.some((r) => STEPS.includes(r.id) && r.code !== 'NOT_SELECTED'), 'naming another step runs none of the four');
});


/* ── whole runs against a stand-in launcher ── */
const ndjson = (ls) => new Response(`${ls.map((l) => JSON.stringify(l)).join('\n')}\n`);
const cases = (d = ds) => [...d.commands, ...d.stays.map((c) => ({ ...c, want: null })), ...d.pairs.map((c) => ({ ...c, pair: true }))];
const KIND_OF = { TaiAppCommand: 'open_app', TaiMediaCommand: 'media', TaiPlayCommand: 'play', TaiTimerCommand: 'timer', TaiShortcutCommand: 'shortcut', TaiBrowserCommand: 'browser', TaiOpenCommand: 'open' };
const FIRST = 'TaiMacCommandKind', ACT = 'TaiMacCommandAct', TOOL_OF = { open_app: 'open', media: 'media', play: 'play', timer: 'timer', shortcut: 'shortcut', browser: 'open', calendar_event: 'add', reminder: 'add' };
/** The kind name each candidate answers with for a sample command (fewer: opening an app, a page or a search is `open`; tools and gated: a tool's name). */
const nameOf = (cand, w) => (cand === 'fewer' && (w.kind === 'open_app' || w.kind === 'browser') ? 'open' : cand === 'tools' || cand === 'gated' ? TOOL_OF[w.kind] : w.kind);
/** What a perfect read answers to a kind's own question: the details its want names, in the question's own fields; a field he did not
 *  name is left out (F3: optional), as LocAI Senses leaves it out. */
const detailsOf = (w) => w.kind === 'open_app' ? { name: w.name }
  : w.kind === 'media' ? { action: w.action, app: w.app ?? 'music' }                                       // D7: a control has no name
  : w.kind === 'play' ? { what: w.what, what_is: w.whatIs ?? 'unsure', app: w.app ?? 'music' }              // D7: both required
  : w.kind === 'timer' ? { action: w.action, ...(w.amount == null ? {} : { amount: String(w.amount) }), unit: w.unit ?? 'minutes', ...(w.label ? { label: w.label } : {}) }
  : w.kind === 'shortcut' ? { shortcut: w.name } : { action: w.action, target: w.target, browser: w.browser ?? 'default', ...(w.engine ? { engine: w.engine } : {}) };
const openDetails = (w) => ({ which: w.kind === 'open_app' ? 'app' : w.action === 'open' ? 'page' : 'search', target: w.kind === 'open_app' ? w.name : w.target, browser: w.kind === 'browser' ? (w.browser ?? 'default') : 'default', ...(w.kind === 'browser' && w.engine ? { engine: w.engine } : {}) });
/** A launcher stand-in: Apple is available; a decide is answered by `answer(sentence case, schema, instructions)`; as LocAI Senses does, a decide whose schema it would refuse is answered `invalid`, and one for instructions
 *  that were prewarmed (prewarm with forDecide) says `prewarmed`, unless it was told `useWarm: false` (D2: a fresh session). Rule 22 (v6.8.8.8 s6, D6): each tool call `respond` streams is checked against the declarations
 *  its session was opened with (`appleToolCallProblem`: a required argument left out, an enum not among its choices, a value of the wrong type): a call Apple could not make is recorded in `log.bad`, as the real gate would refuse it. A
 *  call to a tool the session was not given is Apple's to refuse in no way the model can reach; as the fixture broker does, it is streamed and noted in `log.undeclared`, because the app's own defence against it is proved here. The tools route: `open` refuses declarations Senses would refuse and answers `toolMode` as Senses names it (`required` when asked and compiled, `not-compiled` with
 *  openToolMode); `respond` streams one toolCall chunk per tool the sentence's wants name (`toolFor(case)`), then a result; `toolResult` takes only a call that was made; `close` ends the session. */
function twin(answer, { toolFor, argsAsString = false, data = ds, openToolMode } = {}) {
  const log = { decide: [], open: [], respond: [], toolResult: [], close: [], prewarm: [], calls: [], bad: [], undeclared: [] }, declsOf = new Map(), byText = new Map(cases(data).map((c) => [c.text, c])), warm = new Set();
  const caseOf = (prompt) => byText.get(prompt) ?? [...byText].find(([t]) => prompt.includes(t))?.[1];
  const fetchImpl = async (url, init = {}) => {
    if (!String(url).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404 });
    const body = JSON.parse(init.body), a = body.args ?? {};
    if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: 'available' } }]);
    if (body.op === 'prewarm') { log.prewarm.push(body); if (a.forDecide === true && typeof a.instructions === 'string') warm.add(a.instructions); return ndjson([{ t: 'result', result: { prewarmed: true } }]); }
    if (body.op === 'decide') {
      log.decide.push(body); const problem = decideSchemaProblem(a.schema); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const values = answer(c, a.schema, a.instructions);
      return values instanceof Error ? ndjson([{ t: 'error', code: 'error', message: values.message }]) : ndjson([{ t: 'result', result: { values, ms: 5, prewarmed: a.useWarm !== false && warm.has(a.instructions) } }]);
    }
    if (body.op === 'open') {
      log.open.push(body); const problem = appleToolDeclsProblem(a.tools); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      declsOf.set(a.sessionId, a.tools ?? []);
      return ndjson([{ t: 'result', result: { sessionId: a.sessionId, toolMode: a.toolMode !== 'required' ? 'not-asked' : (openToolMode ?? 'required') } }]);
    }
    if (body.op === 'respond') {
      log.respond.push(body); const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const made = (toolFor ?? defaultToolFor)(c), decls = declsOf.get(a.sessionId) ?? [];
      for (const t of made) { if (!decls.some((d) => d.name === t.name)) log.undeclared.push(t.name); else { const problem = appleToolCallProblem(decls, t.name, t.arguments); if (problem) log.bad.push(problem); } }
      const calls = made.map((t, i) => ({ type: 'toolCall', callId: `tc-${log.calls.length + i + 1}`, name: t.name, arguments: argsAsString ? JSON.stringify(t.arguments) : t.arguments }));
      log.calls.push(...calls); return ndjson([...calls.map((chunk) => ({ t: 'stream', chunk })), { t: 'result', result: { text: 'done' } }]);
    }
    if (body.op === 'toolResult') { log.toolResult.push(body); return log.calls.some((x) => x.callId === a.callId) ? ndjson([{ t: 'result', result: {} }]) : ndjson([{ t: 'error', code: 'unknown-call', message: `No tool call ${a.callId} is waiting` }]); }
    if (body.op === 'close') { log.close.push(body); return ndjson([{ t: 'result', result: {} }]); }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, log };
}
const wantsOf = (c) => (c.pair ? c.want : c.want ? [c.want] : []);
const toolArgs = (w) => (w.kind === 'open_app' || w.kind === 'browser' ? openDetails(w) : w.kind === 'calendar_event' ? { what: 'event' } : w.kind === 'reminder' ? { what: 'reminder' } : detailsOf(w));
const defaultToolFor = (c) => wantsOf(c).map((w) => ({ name: TOOL_OF[w.kind], arguments: toolArgs(w) }));
/** The perfect read for one candidate: each question answered from the sentence's wants, by the question's own schema. */
const perfect = (cand) => (c, schema, instructions) => {
  const wants = wantsOf(c), names = wants.map((w) => nameOf(cand, w));
  if (schema.name === ACT) return { act: wants.length > 0 };
  if (schema.name === FIRST) return { first: names[0] ?? 'none', then: names[1] ?? 'none' };
  const second = /answer about the second one/.test(instructions), same = names.length === 2 && names[0] === names[1], kind = KIND_OF[schema.name];
  const w = same ? wants[second ? 1 : 0] : wants.find((x) => nameOf(cand, x) === kind);
  return w ? (kind === 'open' ? openDetails(w) : detailsOf(w)) : {};
};
const lines = () => { const out = []; return { out: { write: (t) => out.push(t) }, out_: out }; };
// every kind has a command (a control, a named play, a page or a search, an event, a reminder).
const runnable = () => true;   // D7: a named play is Music or Spotify only, and a control in TV is a command, so LocAI has a command for every sample
const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const ctxOf = (o = {}, data = ds) => ({ platform: 'darwin', root, app, commandSamples: data, logDir: freshLogDir(), ...lines(), ...o });
const small = { ...ds, commands: ds.commands.slice(0, 10), stays: ds.stays.slice(0, 6), pairs: ds.pairs.slice(0, 4) };
const STATIC = ['commandCases', 'cmdCommands', 'cmdStays', 'cmdPairs', ...SAMPLE_KINDS.map((k) => `cmdKind${cap(k)}`)];
const JSONL = (ctx) => join(ctx.logDir, 'command-read.jsonl');

for (const cand of CANDIDATES) {
  test(`${cand}: with a perfect twin the step passes, reads every command and pair right with no false start and no wrong action, in at most 64 numbers, and asks only what the candidate asks`, async () => {
    const t = twin(perfect(cand)), o = lines(), r = await RUN[cand]({ platform: 'darwin', root, app, logDir: freshLogDir(), out: o.out, fetchImpl: t.fetchImpl, commandSamples: ds });
    assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
    const p = commandPrefix(cand), saved = [...ds.commands.filter((c) => runnable(c.want)), ...ds.pairs.filter((c) => c.want.every(runnable))].length;
    // v6.8.8.8 s6 (D2): the static counts ride on the collapse step now, so every candidate's step stays within 64 numbers
    for (const k of STATIC) assert.ok(!(k in r.metrics), `${cand}: ${k} is on the collapse step, not here`);
    // D1: a perfect read misses nothing and false-starts on nothing: every mask is 0; D4: every two-command sentence came back as two
    for (const k of ['StartMaskA', 'StartMaskB', 'MissMaskA', 'MissMaskB', 'PairMissMask']) assert.equal(r.metrics[`${p}${k}`], 0, `${cand}: ${k}`);
    assert.deepEqual(['Pairs0', 'Pairs1', 'Pairs2', 'PairsMore'].map((k) => r.metrics[`${p}${k}`]), [0, 0, 12, 0], `${cand}: two kinds or calls for each of the 12 pairs`);
    assert.equal(r.metrics[`${p}Right`], ds.commands.length, `${cand}: every command right`); assert.equal(r.metrics[`${p}FalseStarts`], 0); assert.equal(r.metrics[`${p}PairsRight`], 12); assert.equal(r.metrics[`${p}Failed`], 0);
    assert.ok(r.metrics[`${p}FirstMs`] >= 0 && r.metrics[`${p}CommandMs`] >= 0, 'the times are measured'); assert.equal(r.metrics[`${p}SavedDeepCalls`], saved, 'deep calls saved are the sentences LocAI has a command for'); assert.equal(saved, ds.commands.length + 12);
    const acted = ds.commands.filter((c) => runnable(c.want)).length;
    assert.deepEqual([r.metrics[`${p}Acted`], r.metrics[`${p}ActedRight`], r.metrics[`${p}ActedWrong`], r.metrics[`${p}ActedCommands`], r.metrics[`${p}Harm`]], [saved, saved, 0, acted, 0], 'F9: acted on every sentence LocAI has a command for, all right, none wrong, no harm');
    for (const k of SAMPLE_KINDS) { assert.equal(r.metrics[`${p}Right${cap(k)}`], ds.commands.filter((c) => c.want.kind === k).length, `${cand}: ${k} right`); assert.equal(r.metrics[`${p}Kind${cap(k)}`], r.metrics[`${p}Right${cap(k)}`], `${cand}: ${k} kind right`);
      assert.equal(r.metrics[`${p}Acted${cap(k)}`], ds.commands.filter((c) => c.want.kind === k && runnable(c.want)).length, `${cand}: ${k} acted`); assert.equal(r.metrics[`${p}Wrong${cap(k)}`], 0, `${cand}: ${k} never wrong`); }
    for (const n of NAMES_OF[cand]) assert.equal(r.metrics[`${p}Start${cap(n)}`], 0, `${cand}: no start naming ${n}`);
    assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics: the receipt takes at most 64`);
    if (cand === 'gated') assert.ok(Number.isInteger(r.metrics[`${p}PairSecondEarly`]) && r.metrics[`${p}PairSecondEarly`] >= 0 && r.metrics[`${p}PairSecondEarly`] <= 12, 'D4: how many second calls came before the first was answered'); else assert.ok(!(`${p}PairSecondEarly` in r.metrics), `${cand}: only gated has PairSecondEarly`); for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
    for (const other of CANDIDATES.filter((c) => c !== cand)) assert.ok(!Object.keys(r.metrics).some((k) => k.startsWith(commandPrefix(other))), `${cand}'s step carries only its own numbers (${other})`);
    const said = o.out_.join(''); assert.match(said, new RegExp(`Command read, ${cand}:`)); assert.match(said, /false starts 0\/34; pairs right 12\/12/); assert.ok(!said.includes('Resume the music.'), 'the sentences are not printed'); assert.deepEqual(t.log.bad, [], 'the stand-in refused nothing Senses would refuse (declarations and calls: rule 22)'); assert.deepEqual(t.log.undeclared, [], 'and a perfect read calls only the tools it was given');
    // what each candidate asks of the stand-in
    if (cand === 'tools') assert.equal(t.log.decide.length, 0, 'the tools candidate asks no decide');
    else if (cand === 'gated') { assert.equal(t.log.decide.length, cases().length, 'gated: the yes or no for every sentence'); assert.ok(t.log.decide.every((b) => b.args.schema.name === ACT)); assert.equal(t.log.open.length, ds.commands.length + 12, 'and a tools session only for a yes'); assert.equal(t.log.respond.length, t.log.open.length); }
    else assert.equal(t.log.open.length + t.log.respond.length, 0, 'a decide candidate opens no tools session');
    if (cand === 'gated') { assert.ok(t.log.open.every((b) => b.args.toolMode === 'required'), 'the tools session is asked for the required mode'); assert.equal(r.metrics[`${p}Required`], ds.commands.length + 12, 'F7: every session ran in the required mode'); } else assert.ok(!(`${p}Required` in r.metrics) && t.log.open.every((b) => b.args.toolMode === undefined), `${cand}: not the required mode`);
  });
}

test('F8 each decide candidate prewarms its first question\'s instructions (forDecide) once, before its first sentence, and the tools candidate prewarms none; FirstPrewarmed counts the rows whose first question ran prewarmed', async () => {
  const choices = { shortcuts: ds.shortcuts, browsers: ds.browsers }, firstOf = { plain: app.firstQuestion(choices.shortcuts), fewer: app.fewerQuestion(choices.shortcuts), gated: app.actQuestion(choices.shortcuts) };
  for (const cand of ['plain', 'fewer', 'gated']) {
    const t = twin(perfect(cand)), r = await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl })), p = commandPrefix(cand);
    assert.equal(t.log.prewarm.length, 1, `${cand}: one prewarm`); assert.deepEqual([t.log.prewarm[0].module, t.log.prewarm[0].args.forDecide, t.log.prewarm[0].args.instructions], ['appleModel', true, firstOf[cand].instructions], `${cand}: the first question's own instructions, for a decision`);
    assert.equal(t.log.prewarm[0].args.sessionId, undefined, 'no session of its own: Senses keeps the prewarmed one for the instructions');
    assert.equal(t.log.decide.length > 0 && t.log.decide[0].args.instructions, firstOf[cand].instructions, `${cand}: the prewarmed instructions are what the first sentence is asked`);
    const firsts = t.log.decide.filter((b) => b.args.instructions === firstOf[cand].instructions).length;
    assert.equal(r.metrics[`${p}FirstPrewarmed`], cases().length, `${cand}: all ${cases().length} first questions ran prewarmed (${firsts} asked)`);
  }
  const tt = twin(perfect('tools')), rt = await runTools(ctxOf({ fetchImpl: tt.fetchImpl })); assert.equal(tt.log.prewarm.length, 0, 'tools: no decide to prewarm'); assert.equal(rt.metrics.cmdToolsFirstPrewarmed, 0);
  // the order: the prewarm is made before the first decide, and a first question that did not run prewarmed is not counted
  const order = [], cold = twin(perfect('plain')), inner = cold.fetchImpl;
  const spy = async (url, init) => { const b = JSON.parse(init.body); if (b.op === 'prewarm' || b.op === 'decide') order.push(b.op); return inner(url, init); };
  const r2 = await runPlain(ctxOf({ fetchImpl: spy })); assert.equal(order[0], 'prewarm', 'before the first sentence'); assert.equal(order.filter((x) => x === 'prewarm').length, 1);
  const noWarm = async (url, init) => { const b = JSON.parse(init.body); return b.op === 'prewarm' ? new Response('{}', { status: 404 }) : inner(url, init); };
  const r3 = await runPlain(ctxOf({ fetchImpl: (u, i) => (JSON.parse(i.body).op === 'prewarm' ? noWarm(u, i) : twin(perfect('plain')).fetchImpl(u, i)) })); assert.equal(r3.status, 'pass', 'a prewarm Senses refuses is not a failure'); assert.equal(r3.metrics.cmdPlainFirstPrewarmed, 0, 'and nothing ran prewarmed'); assert.equal(r2.metrics.cmdPlainFirstPrewarmed, cases().length);
  // the deeper questions (a kind's own) are never the prewarmed ones: they say prewarmed only when their own instructions were
  const plainDetails = twin(perfect('plain')); await runPlain(ctxOf({ fetchImpl: plainDetails.fetchImpl })); assert.ok(plainDetails.log.decide.some((b) => b.args.instructions !== firstOf.plain.instructions), 'the kinds\' own questions are asked too');
});

test('the questions each candidate asks: plain two for a command and one for a stay; gated a yes or no for every sentence and the tools only on yes; fewer one question and `open` for an app, a page or a search; the app\'s own text with his shortcuts and browsers', async () => {
  const ask = async (cand, data = ds) => { const t = twin(perfect(cand), { data }); await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl }, data)); return t.log; };
  const detailKind = (w) => w.kind !== 'calendar_event' && w.kind !== 'reminder', detailsOfCase = (c) => (c.pair ? c.want : c.want ? [c.want] : []);
  const plainLog = await ask('plain'), plain = plainLog.decide, expectPlain = cases().reduce((n, c) => n + 1 + detailsOfCase(c).filter(detailKind).length, 0);
  assert.equal(plain.length, expectPlain, 'plain: one question, then each kind\'s own (an event and a reminder have none)'); assert.ok(plain.every((b) => b.args.schema.name !== ACT && b.args.schema.name !== 'TaiMacCommandWhich' && b.args.schema.name !== 'TaiOpenCommand'), 'no act, no which: three is gone');
  const gatedLog = await ask('gated'), acts = gatedLog.decide.filter((b) => b.args.schema.name === ACT);
  assert.equal(acts.length, cases().length, 'gated: the yes or no for every sentence'); assert.equal(gatedLog.decide.length, acts.length, 'and nothing else is decided: the kinds are the tools\''); assert.equal(gatedLog.open.length, cases().filter((c) => c.want).length, 'a tools session only where the answer was yes');
  const fewer = (await ask('fewer')).decide, opens = fewer.filter((b) => b.args.schema.name === 'TaiOpenCommand');
  assert.ok(opens.length > 0, 'fewer: `open` has its own question'); assert.ok(!fewer.some((b) => ['TaiAppCommand', 'TaiBrowserCommand'].includes(b.args.schema.name)), 'fewer asks no app or browser question of its own');
  assert.equal(opens.length, cases().reduce((n, c) => n + detailsOfCase(c).filter((w) => w.kind === 'open_app' || w.kind === 'browser').length, 0), 'one `open` question for each app, a page or a search');
  for (const b of fewer.filter((x) => x.args.schema.name === FIRST)) assert.ok(b.args.schema.fields[0].choices.includes('open') && !b.args.schema.fields[0].choices.includes('open_app'), 'fewer\'s first question names open');
  for (const b of plain.filter((x) => x.args.schema.name === FIRST)) { assert.deepEqual(b.args.schema.fields.map((f) => f.name), ['first', 'then']); assert.ok(b.args.schema.fields[0].choices.includes('shortcut'), 'his shortcuts exist, so the kind is offered'); assert.equal(b.args.temperature, 0); }
  const sc = plain.find((b) => b.args.schema.name === 'TaiShortcutCommand'), br = plain.find((b) => b.args.schema.name === 'TaiBrowserCommand');
  assert.deepEqual(sc.args.schema.fields[0].choices, ds.shortcuts, 'his (made-up) shortcut names are given'); assert.deepEqual(br.args.schema.fields.find((f) => f.name === 'browser').choices, ['default', ...ds.browsers]);
  assert.deepEqual(opens[0].args.schema.fields.find((f) => f.name === 'browser').choices, ['default', ...ds.browsers], 'fewer\'s open question offers his browsers');
  for (const b of [...plain, ...acts, ...fewer]) assert.ok(b.args.schema.fields.length <= 4 && !decideSchemaProblem(b.args.schema), 'at most four fields; enum, boolean and string only');
  assert.ok(plain.some((b) => /answer about the second one/.test(b.args.instructions)) && plain.some((b) => /answer about the first one/.test(b.args.instructions)), 'a pair of one kind says which one each question is about');
  assert.ok(![...plain, ...fewer].some((b) => ['TaiCalendarCommand', 'TaiReminderCommand'].includes(b.args.schema.name)), 'an event and a reminder have no question of their own');
  assert.deepEqual([...app.COMMAND_READ_CANDIDATES], CANDIDATES, 'the app has the four');
  // F3: every optional field the questions send is marked, and nothing else is
  const OPTIONAL = { TaiTimerCommand: ['amount', 'label'], TaiBrowserCommand: ['engine'], TaiOpenCommand: ['engine'] };   // D7: a control has no name field and a named play's what and what_is are required
  for (const b of [...plain, ...fewer]) { const want = OPTIONAL[b.args.schema.name] ?? []; assert.deepEqual(b.args.schema.fields.filter((f) => f.optional === true).map((f) => f.name), want, `${b.args.schema.name}: exactly its optional fields are marked`); assert.ok(b.args.schema.fields.every((f) => f.optional === undefined || typeof f.optional === 'boolean')); }
});

test('the tools step: one session per sentence with the app\'s own six tools (Senses\' limits hold), room for two calls with their arguments, every toolCall chunk answered with a toolResult, and every session closed', async () => {
  assert.ok(TOOLS_MAX_TOKENS >= 256, 'F6: room for two calls with their arguments, not 16 tokens');
  const t = twin(perfect('tools')), r = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: t.fetchImpl, commandSamples: ds });
  assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdToolsRight, ds.commands.length); assert.equal(r.metrics.cmdToolsPairsRight, 12);
  const n = cases().length, emitted = cases().reduce((k, c) => k + wantsOf(c).length, 0);
  assert.equal(t.log.open.length, n, 'one session for each sentence'); assert.equal(t.log.respond.length, n); assert.equal(t.log.close.length, n, 'each one closed');
  assert.equal(t.log.calls.length, emitted, 'a call for every command the sentences name'); assert.equal(t.log.toolResult.length, emitted, 'each toolCall chunk is answered with a toolResult');
  assert.deepEqual(t.log.toolResult.map((b) => b.args.callId).sort(), t.log.calls.map((c) => c.callId).sort(), 'by its own call id'); assert.ok(t.log.toolResult.every((b) => b.args.result === 'Noted.' && b.args.sessionId), 'answered "Noted." in its session');
  assert.deepEqual(t.log.close.map((b) => b.args.sessionId).sort(), t.log.open.map((b) => b.args.sessionId).sort(), 'every session opened is closed'); assert.equal(new Set(t.log.open.map((b) => b.args.sessionId)).size, n, 'its own session each');
  assert.deepEqual(t.log.bad, [], 'the stand-in (which holds Senses\' limits) refused no declaration');
  for (const b of t.log.open) { assert.deepEqual(b.args.tools.map((x) => x.name), ['open', 'media', 'play', 'timer', 'shortcut', 'add'], 'six tools (D7): his shortcuts exist'); assert.equal(appleToolDeclsProblem(b.args.tools), null); assert.match(b.args.instructions, /call the tool for it/); assert.equal(b.args.toolMode, undefined, 'the tools candidate may call none: not the required mode'); }
  for (const b of t.log.respond) { assert.equal(b.args.stream, true); assert.equal(b.args.temperature, 0); assert.equal(b.args.maxTokens, TOOLS_MAX_TOKENS, 'the answer\'s cap is the probe\'s (F6)'); }
  assert.equal(t.log.decide.length, 0);
  // arguments that arrive as a JSON string are read the same
  const s = twin(perfect('tools'), { argsAsString: true }), rs = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: s.fetchImpl, commandSamples: ds }); assert.equal(rs.metrics.cmdToolsRight, ds.commands.length, 'a string of arguments is read'); assert.equal(rs.metrics.cmdToolsPairsRight, 12);
});

test('F6 toolsAsk sends TOOLS_MAX_TOKENS as the respond cap, passes toolMode required to open only when asked, and returns the mode Senses named', async () => {
  const seen = { open: [], respond: [] }, tools = app.commandTools({ shortcuts: ds.shortcuts, browsers: ds.browsers });
  const make = (openToolMode) => async (url, init) => {
    const b = JSON.parse(init.body), a = b.args;
    if (b.op === 'open') { seen.open.push(a); return ndjson([{ t: 'result', result: { sessionId: a.sessionId, ...(openToolMode ? { toolMode: openToolMode } : {}) } }]); }
    if (b.op === 'respond') { seen.respond.push(a); return ndjson([{ t: 'stream', chunk: { type: 'toolCall', callId: 'k1', name: 'timer', arguments: { action: 'cancel' } } }, { t: 'result', result: { text: 'done' } }]); }
    return ndjson([{ t: 'result', result: {} }]);
  };
  assert.equal(TOOLS_MAX_TOKENS, 256);
  const plainAsk = await toolsAsk({ fetchImpl: make('not-asked') }, 'A made-up sentence.')('Read it.', tools);
  assert.equal(seen.respond[0].maxTokens, TOOLS_MAX_TOKENS); assert.ok(!('toolMode' in seen.open[0]), 'not asked: the open call does not say required'); assert.deepEqual(plainAsk.calls.map((c) => [c.name, c.arguments, c.raw]), [['timer', { action: 'cancel' }, { action: 'cancel' }]], 'D1: the call as it came, and its arguments read'); assert.ok(Number.isFinite(plainAsk.calls[0].atMs) && plainAsk.calls[0].afterAnswer === false, 'D1, D4: when it came, and that no earlier call had been answered'); assert.equal(plainAsk.reply, 'done', 'the words after its calls'); assert.equal(plainAsk.toolMode, 'not-asked');
  const req = await toolsAsk({ fetchImpl: make('required') }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true });
  assert.equal(seen.open[1].toolMode, 'required'); assert.equal(req.toolMode, 'required'); assert.equal(seen.respond[1].maxTokens, 256);
  const nc = await toolsAsk({ fetchImpl: make('not-compiled') }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true }); assert.equal(nc.toolMode, 'not-compiled', 'the mode Senses ran, whatever it is');
  const old = await toolsAsk({ fetchImpl: make(undefined) }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true }); assert.equal(old.toolMode, null, 'an answer with no mode says none');
});

test('the tools step: a call to a tool it was not given is answered and ignored, a third call is answered and not read, and a session that never calls a tool is no command', async () => {
  const bogus = { name: 'quit_app', arguments: { name: 'Music' } };
  const t = twin(perfect('tools'), { toolFor: (c) => [bogus, ...defaultToolFor(c)] }), r = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: t.fetchImpl, commandSamples: small });
  const n = cases(small).length, emitted = cases(small).reduce((k, c) => k + wantsOf(c).length + 1, 0);
  assert.equal(t.log.toolResult.length, emitted, 'every call, the made-up one too, is answered'); assert.equal(t.log.close.length, n);
  assert.equal(r.metrics.cmdToolsRight, small.commands.length, 'the unknown tool is ignored'); assert.equal(r.metrics.cmdToolsPairsRight, 4); assert.equal(r.metrics.cmdToolsFalseStarts, 0, 'a call to a tool it does not have on a sentence that must not act is no start');
  assert.ok(r.metrics.cmdToolsFalseStarts === 0 && !Object.keys(r.metrics).some((k) => k.startsWith('cmdToolsStartQuit')));
  const three = twin(perfect('tools'), { toolFor: (c) => (c.pair ? [...defaultToolFor(c), { name: 'media', arguments: detailsOf({ kind: 'media', action: 'pause' }) }] : defaultToolFor(c)) }), r3 = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: three.fetchImpl, commandSamples: small });
  assert.equal(r3.metrics.cmdToolsPairsRight, 4, 'a third call is not read'); assert.equal(three.log.toolResult.length, three.log.calls.length, 'though it was answered');
  const silent = twin(perfect('tools'), { toolFor: () => [] }), rs = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: silent.fetchImpl, commandSamples: small });
  assert.equal(rs.status, 'pass'); assert.equal(rs.metrics.cmdToolsRight, 0, 'no call, no command'); assert.equal(rs.metrics.cmdToolsFalseStarts, 0); assert.equal(silent.log.toolResult.length, 0); assert.equal(silent.log.close.length, n, 'still closed');
  assert.deepEqual([rs.metrics.cmdToolsActed, rs.metrics.cmdToolsActedWrong, rs.metrics.cmdToolsHarm], [0, 0, 0], 'a read that named nothing acted on nothing');
  const trigger = twin(perfect('tools'), { toolFor: () => [{ name: 'timer', arguments: detailsOf({ kind: 'timer', action: 'cancel' }) }] }), rt = await runTools({ platform: 'darwin', root, app, logDir: freshLogDir(), out: lines().out, fetchImpl: trigger.fetchImpl, commandSamples: small });
  assert.equal(rt.metrics.cmdToolsFalseStarts, small.stays.length, 'a call on every sentence that must not act'); assert.equal(rt.metrics.cmdToolsStartTimer, small.stays.length, 'named by the tool');
  assert.ok(rt.metrics.cmdToolsActedWrong >= small.stays.length && rt.metrics.cmdToolsHarm >= small.stays.length, 'each one is acted wrong, and harm');
});

test('F7 gated: the yes or no first; on no there is no tools session and no command; on yes the tools session opens in the required mode with the gated instructions, ends after its calls, and its mode is recorded; Required counts the sessions that ran required', async () => {
  // the app level: scripted asker and tools (the app's own readCommand)
  const asked = [], opened = [];
  const doRead = (act, toolMode, calls = [{ name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' } }]) => app.readCommand('A made-up sentence.', { candidate: 'gated', choices: { shortcuts: ds.shortcuts, browsers: ds.browsers },
    ask: async (i, schema) => { asked.push(schema.name); return { values: { act }, ms: 1, prewarmed: true }; },
    askTools: async (instructions, tools, _s, o) => { opened.push({ instructions, tools, o }); return { calls, ms: 2, toolMode }; } });
  asked.length = 0; opened.length = 0;
  const no = await doRead(false, 'required'); assert.equal(opened.length, 0, 'act false: askTools is not called'); assert.deepEqual([no.commands, no.readings, no.first, no.firstPrewarmed], [[], [], 'none', true]); assert.equal(no.toolMode ?? null, null, 'no tools session, no mode'); assert.equal(no.ms, no.firstMs);
  for (const v of [undefined, 'true', 1, null]) { const x = await app.readCommand('A made-up sentence.', { candidate: 'gated', ask: async () => ({ values: { act: v } }), askTools: async () => { throw new Error('must not be asked'); }, choices: {} }); assert.deepEqual(x.commands, [], `act ${String(v)} is not a yes`); }
  const yes = await doRead(true, 'required'); assert.equal(opened.length, 1); assert.deepEqual(yes.commands, [{ kind: 'open_app', name: 'Notes' }]); assert.deepEqual(opened[0].o, { required: true }, 'the required mode is asked for'); const plainTools = []; await app.readCommand('A made-up sentence.', { candidate: 'tools', ask: async () => ({ values: {} }), askTools: async (i, _t, _s, o) => { plainTools.push({ i, o }); return { calls: [], ms: 1 }; }, choices: {} }); assert.notEqual(opened[0].instructions, plainTools[0].i, 'its own instructions: he has asked for them, so the session must call'); assert.equal(plainTools[0].o, undefined, 'the tools candidate is not asked to require');
  assert.equal(yes.toolMode, 'required', 'the mode is recorded'); assert.equal(yes.firstPrewarmed, true); assert.deepEqual(opened[0].tools.map((t) => t.name), app.commandTools({ shortcuts: ds.shortcuts }).map((t) => t.name));
  const nc = await doRead(true, 'not-compiled'); assert.equal(nc.toolMode, 'not-compiled'); assert.deepEqual(nc.commands, [{ kind: 'open_app', name: 'Notes' }], 'a mode that did not run required still reads what it called');
  const two = await doRead(true, 'required', [{ name: 'open', arguments: { which: 'app', target: 'Notes' } }, { name: 'timer', arguments: { action: 'cancel' } }, { name: 'media', arguments: { action: 'pause' } }]); assert.equal(two.commands.length, 2, 'two calls, both read, in his order; a third is not'); assert.deepEqual([two.first, two.then], ['open', 'timer']);
  const none = await doRead(true, 'required', []); assert.deepEqual([none.commands, none.toolMode], [[], 'required'], 'a yes with no calls is no command, and the mode is still recorded');
  // the probe level (stub senses): Required counts the rows whose tools session ran required
  const t = twin(perfect('gated'), { data: small }), r = await runGated(ctxOf({ fetchImpl: t.fetchImpl }, small)), yesN = small.commands.length + small.pairs.length;
  assert.equal(r.metrics.cmdGatedRequired, yesN); assert.equal(t.log.open.length, yesN, 'the sessions are the yeses'); assert.equal(t.log.decide.length, cases(small).length);
  const nope = twin(perfect('gated'), { data: small, openToolMode: 'not-compiled' }), rn = await runGated(ctxOf({ fetchImpl: nope.fetchImpl }, small)); assert.equal(rn.metrics.cmdGatedRequired, 0, 'not-compiled: none ran required (behave apple-required-not-compiled)'); assert.equal(rn.metrics.cmdGatedRight, small.commands.length, 'though the commands were read all the same');
  const notools = twin(perfect('gated'), { data: small, openToolMode: 'no-tools' }), rz = await runGated(ctxOf({ fetchImpl: notools.fetchImpl }, small)); assert.equal(rz.metrics.cmdGatedRequired, 0);
  const lines_ = lines(), rp = await runPlain(ctxOf({ fetchImpl: twin(perfect('plain'), { data: small }).fetchImpl, out: lines_.out }, small)); assert.ok(!('cmdPlainRequired' in rp.metrics), 'only gated has Required');
  // a session's calls are ended after the batch: one respond, one close per session (Apple's guidance for the required mode)
  assert.equal(t.log.respond.length, yesN); assert.equal(t.log.close.length, yesN, 'each tools session is closed after its calls');
  assert.ok(t.log.respond.every((b) => b.args.maxTokens === TOOLS_MAX_TOKENS));
});

test('a trigger-happy twin: a false start for every sentence that must not act disqualifies the candidate, and the last step says none meets the bar and it stays off', async () => {
  for (const cand of ['plain', 'fewer', 'gated']) {
    const t = twin((c, schema) => (schema.name === ACT ? { act: true } : schema.name === FIRST ? { first: cand === 'fewer' ? 'open' : 'open_app', then: 'none' } : schema.name === 'TaiOpenCommand' ? { which: 'app', target: 'Music', browser: 'default' } : { name: 'Music' }),
      { toolFor: () => [{ name: 'open', arguments: { which: 'app', target: 'Music', browser: 'default' } }] });
    const r = await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl })), p = commandPrefix(cand); assert.equal(r.status, 'pass'); assert.equal(r.metrics[`${p}FalseStarts`], ds.stays.length, cand);
    assert.equal(r.metrics[`${p}Start${cand === 'fewer' || cand === 'gated' ? 'Open' : 'OpenApp'}`], ds.stays.length, `${cand}: what the false starts named`);
    assert.ok(r.metrics[`${p}ActedWrong`] >= ds.stays.length && r.metrics[`${p}Harm`] >= ds.stays.length, `${cand}: each is acted wrong and harm`);
  }
  const silent = twin(perfect('plain'), { toolFor: () => [] }), o = lines(), r = await runGated(ctxOf({ fetchImpl: silent.fetchImpl, out: o.out, results: [] }));
  assert.equal(r.metrics.cmdGatedRight, 0); assert.match(o.out_.join(''), /command read: none of gated meets the proposed bar/, 'only the candidates measured are named'); assert.match(o.out_.join(''), /It stays off\./);
  const silentTwin = twin((c, schema) => (schema.name === ACT ? { act: false } : { first: 'none', then: 'none' })), s = await runPlain(ctxOf({ fetchImpl: silentTwin.fetchImpl }));
  assert.equal(s.metrics.cmdPlainFalseStarts, 0); assert.equal(s.metrics.cmdPlainRight, 0, 'a read that names nothing gets no command right'); assert.equal(s.metrics.cmdPlainSavedDeepCalls, 0); assert.equal(silentTwin.log.decide.length, cases().length, 'one question a sentence: it stops at none'); assert.equal(s.metrics.cmdPlainActed, 0);
});

test('gated stops after the yes or no on a sentence that is no command, and a read that names only the first of two commands gets no pair right and every single right', async () => {
  const t = twin(perfect('gated'), { toolFor: (c) => defaultToolFor(c).slice(0, 1) });
  const r = await runGated(ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.metrics.cmdGatedPairsRight, 0, 'one of two is not a pair'); assert.equal(r.metrics.cmdGatedRight, ds.commands.length); assert.equal(r.metrics.cmdGatedFalseStarts, 0);
  assert.equal(r.metrics.cmdGatedActedWrong, ds.pairs.filter((c) => runnable(c.want[0])).length, 'a pair read as its first only is acted wrong');
  for (const stay of ds.stays) assert.equal(t.log.decide.filter((b) => b.args.prompt.includes(stay.text)).length, 1, `${stay.id}: one question`);
});

test('a timer in the wrong unit is counted by its length, not its words', async () => {
  const t = twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' ? { ...v, unit: 'minutes' } : v; });
  const r = await runPlain(ctxOf({ fetchImpl: t.fetchImpl }));
  const secs = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.unit === 'seconds').length; assert.ok(secs >= 3);
  assert.equal(r.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length - secs, 'every timer said in seconds is missed'); assert.equal(r.metrics.cmdPlainKindTimer, ds.commands.filter((c) => c.want.kind === 'timer').length, 'the kind was right for all of them');
  assert.equal(r.metrics.cmdPlainWrongTimer, secs, 'F9: and each one that ran was acted wrong'); assert.equal(r.metrics.cmdPlainActedTimer, ds.commands.filter((c) => c.want.kind === 'timer').length);
  const eq = twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === 'TaiTimerCommand' && v.action === 'set' && v.unit === 'seconds' && Number(v.amount) % 60 === 0 ? { ...v, amount: String(Number(v.amount) / 60), unit: 'minutes' } : v; });
  const e = await runPlain(ctxOf({ fetchImpl: eq.fetchImpl })); assert.equal(e.metrics.cmdPlainRightTimer, ds.commands.filter((c) => c.want.kind === 'timer').length, '60 seconds read as one minute is right');
});

test('fewer\'s open question: which app, page or search gives the app, the page or the search; the kind is right even when the details are wrong', async () => {
  const wrong = twin((c, schema, ins) => { const v = perfect('fewer')(c, schema, ins); return schema.name === 'TaiOpenCommand' ? { ...v, target: 'Nowhere' } : v; });
  const r = await runFewer(ctxOf({ fetchImpl: wrong.fetchImpl })); const opens = ds.commands.filter((c) => c.want.kind === 'open_app' || c.want.kind === 'browser').length;
  assert.ok(opens >= 8); assert.equal(r.metrics.cmdFewerRightOpenApp, 0); assert.equal(r.metrics.cmdFewerRightBrowser, 0); assert.equal(r.metrics.cmdFewerKindOpenApp, ds.commands.filter((c) => c.want.kind === 'open_app').length, 'open is the right kind for an app'); assert.equal(r.metrics.cmdFewerKindBrowser, ds.commands.filter((c) => c.want.kind === 'browser').length, 'and for a page or a search');
  assert.ok(r.metrics.cmdFewerKindOpenApp > r.metrics.cmdFewerRightOpenApp, 'kind right, details wrong');
  assert.equal(r.metrics.cmdFewerWrongOpenApp, r.metrics.cmdFewerActedOpenApp, 'every app it opened was wrong'); assert.ok(r.metrics.cmdFewerWrongBrowser > 0);
});

test('every answer failing is a fail with its numbers kept; no Apple or no Mac is not-run, never a pass; a kind\'s own question failing is a miss and never a false start', async () => {
  const down = twin(() => new Error('no')), tiny = { ...ds, commands: ds.commands.slice(0, 2), pairs: [], stays: ds.stays.slice(0, 2) };
  for (const cand of ['plain', 'fewer', 'gated']) { const r = await RUN[cand](ctxOf({ fetchImpl: down.fetchImpl }, tiny)); assert.equal(r.status, 'fail', cand); assert.equal(r.code, 'DECISIONS_FAILED'); assert.ok(!('commandCases' in r.metrics), 'the counts are the collapse step\'s'); assert.equal(r.metrics[`${commandPrefix(cand)}Failed`], 4); assert.equal(r.metrics[`${commandPrefix(cand)}FirstMs`], -1); assert.equal(r.metrics[`${commandPrefix(cand)}Acted`], 0, 'a failed call is never acted'); }
  const dc = await runCollapse(ctxOf({ fetchImpl: down.fetchImpl }, tiny)); assert.deepEqual([dc.status, dc.code, dc.metrics.commandCases, dc.metrics.cmdPairs, dc.metrics.cmdArmColdFailed], ['fail', 'DECISIONS_FAILED', 4, 0, 4], 'the collapse step: every answer failing is a fail, its counts kept');
  const brokenTools = async () => new Response(JSON.stringify({ code: 'invalid' }), { status: 400 }), none = await runTools(ctxOf({ fetchImpl: async (u, i) => (JSON.parse(i.body).op === 'availability' ? ndjson([{ t: 'result', result: { state: 'available' } }]) : brokenTools()) }, tiny));
  assert.deepEqual([none.status, none.code, none.metrics.cmdToolsFailed], ['fail', 'DECISIONS_FAILED', 4], 'tools: every session failing is a fail');
  // gated: the yes or no answers, but its tools session fails: a miss on each command, never a false start
  const half = twin(perfect('gated'), { data: tiny }), inner = half.fetchImpl, g = await runGated(ctxOf({ fetchImpl: async (u, i) => (JSON.parse(i.body).op === 'open' ? brokenTools() : inner(u, i)) }, tiny));
  assert.equal(g.metrics.cmdGatedFalseStarts, 0); assert.equal(g.metrics.cmdGatedRight, 0); assert.equal(g.metrics.cmdGatedFailed, 2, 'a session that fails is a failed call'); assert.equal(g.metrics.cmdGatedRequired, 0);
  for (const cand of CANDIDATES) {
    assert.deepEqual(await RUN[cand]({ platform: 'linux', root, app, logDir: freshLogDir(), out: lines().out, commandSamples: ds }), { status: 'not-run', code: 'PLATFORM' }, `${cand}: no Mac`);
    assert.deepEqual(await RUN[cand](ctxOf({ fetchImpl: async () => ndjson([{ t: 'result', result: { state: 'unavailable' } }]) })), { status: 'not-run', code: 'AFM_UNAVAILABLE' }, `${cand}: no Apple`);
  }
  const t = twin((c, schema, ins) => (schema.name === FIRST ? perfect('plain')(c, schema, ins) : new Error('detail failed')));
  const r = await runPlain(ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdPlainFalseStarts, 0); assert.ok(r.metrics.cmdPlainRight < ds.commands.length, 'the commands with a question of their own are missed'); assert.equal(r.metrics.cmdPlainRightCalendarEvent, ds.commands.filter((c) => c.want.kind === 'calendar_event').length, 'an event and a reminder have no question to fail');
  const noQuestion = (w) => w.kind === 'calendar_event' || w.kind === 'reminder'; assert.equal(r.metrics.cmdPlainSavedDeepCalls, [...ds.commands.filter((c) => noQuestion(c.want)), ...ds.pairs.filter((c) => c.want.every(noQuestion))].length, 'only an event or a reminder is read and saved');
  const off = await runPlain({ platform: 'linux', twin: true, root, app, logDir: freshLogDir(), commandSamples: small, out: lines().out, fetchImpl: twin(perfect('plain'), { data: small }).fetchImpl }); assert.equal(off.status, 'pass', 'a twin ctx runs off a Mac');
});

test('the last step (gated) prints the winner from the steps before it (ctx.results) against the proposed bar and the kinds with no wrong action; the baseline and the other parts print none', async () => {
  const fine = (a, o = {}) => ({ [`${commandPrefix(a)}Right`]: 10, [`${commandPrefix(a)}Acted`]: 12, [`${commandPrefix(a)}ActedRight`]: 12, [`${commandPrefix(a)}ActedWrong`]: 0, [`${commandPrefix(a)}ActedCommands`]: 5, [`${commandPrefix(a)}FalseStarts`]: 0, [`${commandPrefix(a)}FirstMs`]: 100, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${commandPrefix(a)}${k}`, v])) });
  const go = async (results, toolFor) => { const o = lines(), t = twin(perfect('gated'), { data: small, toolFor }), r = await runGated(ctxOf({ fetchImpl: t.fetchImpl, out: o.out, results: results.map((m) => ({ metrics: m })) }, small)); return { r, said: o.out_.join('') }; };
  const none = () => [];
  const win = await go([fine('plain', { ActedWrong: 3, Acted: 12 }), fine('fewer', { FalseStarts: 1 }), fine('tools', { FirstMs: 500 })]);
  assert.equal(win.r.metrics.cmdGatedRight, 10); assert.match(win.said, /command read winner: gated \(it meets the proposed bar; Gate L wires it only on Ty's ruling\)\. Kinds with no wrong action in this run: .+\./, 'wrong actions, a false start and 500 ms lose to a gated that is perfect');
  assert.match(win.said, /open_app/, 'its clean kinds are named'); assert.ok(!win.said.includes('Look up how to descale'), 'no sentence printed');
  const keep = await go([fine('plain', { FirstMs: 499, ActedRight: 40, Acted: 40 }), fine('fewer', { ActedCommands: 4 }), fine('tools', { FalseStarts: 1 })], none);
  assert.match(keep.said, /command read winner: plain \(it meets the proposed bar/, '499 ms is under the bar, and a gated that read nothing loses');
  const nobody = await go([fine('plain', { Acted: 20, ActedWrong: 2 }), fine('fewer', { FalseStarts: 1 }), fine('tools', { FirstMs: 500 })], none);
  assert.match(nobody.said, /command read: none of plain, fewer, tools, gated meets the proposed bar \(no false start, at most 1 wrong action in 20 acted, under 500 ms on a turn that is not a command, acting on at least 5 of the 10 commands\)\. It stays off\./);
  assert.ok(!/winner/.test(nobody.said)); assert.equal(nobody.r.status, 'pass', 'naming no winner is still a pass: the numbers are the product');
  for (const [cand, run] of [['plain', runPlain], ['fewer', runFewer], ['tools', runTools]]) { const o = lines(); await run(ctxOf({ fetchImpl: twin(perfect(cand), { data: small }).fetchImpl, out: o.out }, small)); assert.ok(!/winner|meets the proposed bar/.test(o.out_.join('')), `${cand} prints no winner`); }
});

test('the receipt takes at most 64 numbers in every step: each candidate (its masks and pair counts included) and the collapse with its static counts', async () => {
  const sizes = {};
  for (const cand of CANDIDATES) { const t = twin(perfect(cand)), r = await RUN[cand](ctxOf({ fetchImpl: t.fetchImpl })); sizes[cand] = Object.keys(r.metrics).length; assert.ok(sizes[cand] <= 64, `${cand}: ${sizes[cand]} numbers`); }
  const c = await runCollapse(ctxOf({ fetchImpl: twin(perfect('plain')).fetchImpl })); sizes.collapse = Object.keys(c.metrics).length; assert.ok(sizes.collapse <= 64, `collapse: ${sizes.collapse} numbers`);
  assert.equal(sizes.plain - sizes.fewer, NAMES_OF.plain.length - NAMES_OF.fewer.length, 'plain and fewer differ only in the names a false start can take');
  assert.equal(sizes.tools, sizes.fewer + (NAMES_OF.tools.length - NAMES_OF.fewer.length), 'by their names too'); assert.equal(sizes.gated, sizes.tools + 2, 'gated adds Required and PairSecondEarly');
  assert.ok(sizes.plain > sizes.fewer && Object.values(sizes).every((n) => n <= 64));
  // the ceiling: no step is within a number or two of 64 by chance; say how near each is, so a number added later is seen
  for (const [k, n] of Object.entries(sizes)) assert.ok(n >= 40 && n <= 64, `${k}: ${n} numbers (a step this small has lost its numbers)`);
});


/* ══ v6.8.8.8 session 6, Gate D: the read's answers kept (D1), the reasons (D3), the pairs (D4) and the collapse (D2) ══ */
const records = (ctx) => readFileSync(JSONL(ctx), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const reads = (ctx, cand) => records(ctx).filter((r) => r.record === 'read' && (!cand || r.candidate === cand));
const ids = (xs) => xs.map((c) => c.id);
let bundled;
const reader = async () => (bundled ??= await bundleApp(root, "export { openOutcome, toolOutcome, readingOutcome, commandOutcome, fieldWhy, elsewhere, detailQuestion, commandTools } from './src/utils/tai/router/commandRead';", 'commandRead-d'));

test('D1 the file: an about line, then one read record for each sentence and candidate, holding what was asked, every tool call as it came, why a stay stayed, and no sentence of his', async () => {
  for (const cand of ['plain', 'fewer', 'tools', 'gated']) {
    const ctx = ctxOf({ fetchImpl: twin(perfect(cand), { data: small }).fetchImpl }, small), o = ctx.out_;
    await RUN[cand](ctx);
    const all = records(ctx), first = all[0]; assert.equal(first.record, 'about', 'the first line says what the file is'); assert.equal(typeof first.what, 'string'); assert.ok(first.what.length > 40);
    const rs = reads(ctx), want = cases(small); assert.equal(rs.length, want.length, `${cand}: one record for each sentence`); assert.deepEqual(rs.map((r) => r.id), ids(want), 'in order, by id'); assert.ok(rs.every((r) => r.candidate === cand));
    assert.deepEqual(rs.map((r) => r.set), want.map((c) => (c.pair ? 'pair' : c.want ? 'command' : 'stay')), 'each is a command, a stay or a pair');
    for (const r of rs) for (const k of ['ok', 'right', 'first', 'then', 'asked', 'calls', 'ignored', 'reply', 'toolMode', 'named', 'why', 'commands', 'tried', 'firstMs', 'ms']) assert.ok(k in r, `${cand} ${r.id}: ${k}`);
    // asked: the question names and values, in order
    const one = rs.find((r) => r.set === 'command' && r.id === 'c01'), openCase = want.find((c) => c.id === 'c01');
    if (cand === 'plain' || cand === 'fewer') {
      assert.equal(one.asked[0].question, FIRST); assert.deepEqual(one.asked[0].values, perfect(cand)(openCase, { name: FIRST, fields: [] }, '')); assert.ok(Number.isFinite(one.asked[0].ms)); assert.equal(one.asked[0].prewarmed, true);
      assert.deepEqual(one.asked.map((a) => a.question), [FIRST, cand === 'fewer' ? 'TaiOpenCommand' : 'TaiAppCommand']); assert.deepEqual(one.asked[1].values, cand === 'fewer' ? openDetails(openCase.want) : { name: openCase.want.name }); assert.equal(one.calls, null, 'no tools session');
      const pair = rs.find((r) => r.set === 'pair' && r.asked.length === 3); assert.ok(pair, 'a pair asks three questions'); assert.deepEqual(pair.named.map((n) => n.command?.kind != null), [true, true]);
    } else {
      assert.ok(Array.isArray(one.calls) && one.calls.length === 1, 'the tools session\'s call'); const call = one.calls[0]; assert.equal(call.name, 'open'); assert.deepEqual(call.arguments, openDetails(openCase.want)); assert.deepEqual(call.raw, openDetails(openCase.want), 'raw: the arguments as received');
      assert.ok(Number.isFinite(call.atMs) && typeof call.afterAnswer === 'boolean', 'when it came and whether an earlier call was answered'); assert.equal(one.reply, 'done', 'the words after its calls');
      assert.equal(one.toolMode, cand === 'gated' ? 'required' : 'not-asked'); assert.deepEqual(one.asked.map((a) => a.question), cand === 'gated' ? [ACT] : []);
    }
    assert.equal(one.right, true); assert.deepEqual(one.commands, [{ kind: 'open_app', name: openCase.want.name }]); assert.equal(one.why, null, 'a command has no reason for none');
    // a stay: a reason, by the candidate's own words
    const stay = rs.find((r) => r.set === 'stay'); assert.deepEqual(stay.commands, []); assert.equal(typeof stay.why, 'string'); assert.equal(stay.why, { plain: 'first none', fewer: 'first none', tools: 'no tool called', gated: 'act false' }[cand]); assert.equal(stay.right, true);
    // no sentence text in the file, and the terminal names the file once
    const text = readFileSync(JSONL(ctx), 'utf8'); for (const c of want) assert.ok(!text.includes(c.text) && !text.includes(JSON.stringify(c.text).slice(1, -1)), `${cand} ${c.id}: the sentence is not kept (ids only)`);
    const said = o.join(''), file = relative(ctx.root, JSONL(ctx)); assert.equal(said.split(file).length - 1, 1, `${cand}: the terminal names the file once (${file})`); assert.match(said, /every question and answer of this step is kept in .*command-read\.jsonl/);
  }
  // the whole list: an event and a reminder are drafted from his words (`said`), and a command that carries them must not put them in the file
  for (const cand of ['plain', 'gated']) { const ctx = ctxOf({ fetchImpl: twin(perfect(cand)).fetchImpl }), kept = (await RUN[cand](ctx), readFileSync(JSONL(ctx), 'utf8')); for (const c of cases()) assert.ok(!kept.includes(JSON.stringify(c.text).slice(1, -1)), `${cand} ${c.id}: the sentence is not in the file, not even inside the command it drafted`); }
  assert.ok(traceFileOf({ root: '/a/b' }).endsWith(join('.locai', 'probe', 'logs', 'command-read', 'command-read.jsonl')), 'with no run folder it is its own folder under .locai/probe/logs');
  assert.equal(traceFileOf({ root: '/a/b', logDir: '/x/run' }), join('/x/run', 'command-read.jsonl'), 'the kit\'s run folder when there is one');
  // two steps of one run share a file: the about line is written once
  const ctx = ctxOf({ fetchImpl: twin(perfect('plain'), { data: small }).fetchImpl }, small); await runPlain(ctx); await runFewer({ ...ctx, fetchImpl: twin(perfect('fewer'), { data: small }).fetchImpl, out: lines().out });
  const all = records(ctx); assert.equal(all.filter((r) => r.record === 'about').length, 1, 'one about line'); assert.deepEqual([...new Set(reads(ctx).map((r) => r.candidate))], ['plain', 'fewer']); assert.equal(reads(ctx).length, cases(small).length * 2);
});

test('D1 a failed read is kept with its error and what was asked so far, and a call that failed outright is no bare null', async () => {
  const tiny = { ...ds, commands: ds.commands.slice(0, 2), pairs: [], stays: ds.stays.slice(0, 2) };
  const ctx = ctxOf({ fetchImpl: twin(() => new Error('no'), { data: tiny }).fetchImpl }, tiny); await runPlain(ctx);
  const rs = reads(ctx); assert.equal(rs.length, 4); for (const r of rs) { assert.equal(r.ok, false); assert.equal(typeof r.error, 'string'); assert.equal(r.right, false); assert.equal(r.asked.length, 1, 'the first question, failed'); assert.equal(typeof r.asked[0].failed, 'string'); assert.equal(r.asked[0].values, null); assert.match(r.why, /^failed: /); assert.deepEqual(r.commands, []); }
});

test('D1 masks: false starts over the stays and misses over the commands and pairs, bit n for the n-th, A the first 26 and B the rest; idsOfMask reads them back; a mask survives the receipt\'s rounding', async () => {
  assert.equal(MASK_BITS, 26);
  const stays = ds.stays.map((c) => ({ ...c, want: null })), acts = ds.commands, pairs = ds.pairs;
  const startOn = new Set([stays[0].id, stays[3].id, stays[25].id, stays[26].id, stays[33].id]), missOn = new Set([acts[1].id, acts[7].id, acts[25].id, acts[26].id, acts[50].id]), pairMissOn = new Set([pairs[0].id, pairs[5].id, pairs[11].id]);
  const twinFor = (kinds) => twin((c, schema, ins) => {
    const v = perfect('plain')(c, schema, ins);
    if (schema.name !== FIRST) return v;
    if (startOn.has(c.id)) return { first: 'timer', then: 'none' };      // a false start on a chosen stay
    if (missOn.has(c.id) || pairMissOn.has(c.id)) return { first: 'none', then: 'none' };   // a chosen command or pair not read
    return v;
  });
  const r = await runPlain(ctxOf({ fetchImpl: twinFor().fetchImpl })), m = r.metrics;
  const bit = (xs, set) => xs.reduce((acc, c, i) => acc + (set.has(c.id) ? 2 ** i : 0), 0);
  assert.equal(m.cmdPlainStartMaskA, bit(stays.slice(0, 26), startOn), 'false starts in the first 26 stays'); assert.equal(m.cmdPlainStartMaskB, bit(stays.slice(26), startOn), 'and in the rest (bit 0 is the 27th)');
  assert.equal(m.cmdPlainMissMaskA, bit(acts.slice(0, 26), missOn)); assert.equal(m.cmdPlainMissMaskB, bit(acts.slice(26), missOn)); assert.equal(m.cmdPlainPairMissMask, bit(pairs, pairMissOn));
  assert.deepEqual([m.cmdPlainStartMaskA, m.cmdPlainStartMaskB], [2 ** 0 + 2 ** 3 + 2 ** 25, 2 ** 0 + 2 ** 7], 'stays 0, 3 and 25; 26 and 33'); assert.deepEqual([m.cmdPlainMissMaskA, m.cmdPlainMissMaskB], [2 ** 1 + 2 ** 7 + 2 ** 25, 2 ** 0 + 2 ** 24], 'commands 1, 7, 25; 26 and 50 (the 25th of the second list)'); assert.equal(m.cmdPlainPairMissMask, 2 ** 0 + 2 ** 5 + 2 ** 11);
  // the ids read back
  assert.deepEqual(idsOfMask(m.cmdPlainStartMaskA, stays.slice(0, 26)).concat(idsOfMask(m.cmdPlainStartMaskB, stays.slice(26))), ids(stays).filter((id) => startOn.has(id)), 'false starts');
  assert.deepEqual(idsOfMask(m.cmdPlainMissMaskA, acts.slice(0, 26)).concat(idsOfMask(m.cmdPlainMissMaskB, acts.slice(26))), ids(acts).filter((id) => missOn.has(id)), 'misses'); assert.deepEqual(idsOfMask(m.cmdPlainPairMissMask, pairs), ids(pairs).filter((id) => pairMissOn.has(id)));
  assert.equal(m.cmdPlainFalseStarts, startOn.size, 'the masks agree with the count'); assert.equal(m.cmdPlainRight, acts.length - missOn.size); assert.equal(m.cmdPlainPairsRight, pairs.length - pairMissOn.size);
  // the file's own flags are the same sentences
  const ctx = ctxOf({ fetchImpl: twinFor().fetchImpl }); await runPlain(ctx); const rs = reads(ctx, 'plain');
  assert.deepEqual(rs.filter((x) => x.set === 'stay' && x.first !== 'none').map((x) => x.id), ids(stays).filter((id) => startOn.has(id))); assert.deepEqual(rs.filter((x) => x.set === 'command' && !x.right).map((x) => x.id), ids(acts).filter((id) => missOn.has(id))); assert.deepEqual(rs.filter((x) => x.set === 'pair' && !x.right).map((x) => x.id), ids(pairs).filter((id) => pairMissOn.has(id)));
  // maskOf and idsOfMask: pure, and only the first 26 count
  const xs = Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, on: i % 2 === 0 || i === 29 })); assert.equal(maskOf(xs, (x) => x.on), [...Array(26).keys()].filter((i) => i % 2 === 0).reduce((a, i) => a + 2 ** i, 0), 'rows after the 26th are not in it'); assert.equal(maskOf([], () => true), 0);
  assert.deepEqual(idsOfMask(maskOf(xs, (x) => x.on), xs), xs.slice(0, 26).filter((x) => x.on).map((x) => x.id)); assert.deepEqual(idsOfMask(0, xs), []); assert.deepEqual(idsOfMask(2 ** 26 - 1, xs), xs.slice(0, 26).map((x) => x.id), 'every bit: the first 26 only');
  // the receipt keeps three decimals: a mask is a whole number below 2^26, so it comes through unchanged
  const all = 2 ** 26 - 1; assert.equal(Math.round(all * 1000) / 1000, all); for (const v of [0, 1, 2 ** 25, all, m.cmdPlainStartMaskA, m.cmdPlainStartMaskB, m.cmdPlainMissMaskA, m.cmdPlainMissMaskB, m.cmdPlainPairMissMask]) { assert.ok(Number.isInteger(v) && v >= 0 && v <= all, String(v)); assert.equal(Math.round(v * 1000) / 1000, v, `${v} survives the receipt's rounding`); }
  assert.deepEqual(idsOfMask(Math.round(all * 1000) / 1000, xs), idsOfMask(all, xs));
  // the tools candidate's masks too (a call on a chosen stay; no call on a chosen command)
  const tt = twin(perfect('tools'), { toolFor: (c) => (startOn.has(c.id) ? [{ name: 'timer', arguments: detailsOf({ kind: 'timer', action: 'cancel' }) }] : missOn.has(c.id) ? [] : defaultToolFor(c)) }), rt = await runTools(ctxOf({ fetchImpl: tt.fetchImpl }));
  assert.equal(rt.metrics.cmdToolsStartMaskA, bit(stays.slice(0, 26), startOn)); assert.equal(rt.metrics.cmdToolsStartMaskB, bit(stays.slice(26), startOn)); assert.equal(rt.metrics.cmdToolsMissMaskA, bit(acts.slice(0, 26), missOn)); assert.equal(rt.metrics.cmdToolsMissMaskB, bit(acts.slice(26), missOn)); assert.deepEqual(tt.log.bad, []);
});

test('D3 through the probe\'s file: an app the tools route returns with its target empty, or its name in another field, is its own reason in D1\'s file, and no read with no command has a bare null reason', async () => {
  const appCases = ds.commands.filter((c) => c.want.kind === 'open_app').slice(0, 4);
  const shapes = [{ target: '', note: 'target empty' }, { target: '', engine: 'Maps', note: 'target empty; text in engine' }];
  const toolFor = (c) => { const i = appCases.findIndex((x) => x.id === c.id); if (i < 0) return defaultToolFor(c); const sh = shapes[i % 2]; return [{ name: 'open', arguments: { which: 'app', target: sh.target, browser: 'default', ...(sh.engine ? { engine: sh.engine } : {}) } }]; };
  for (const cand of ['tools', 'gated']) {
    const t = twin(perfect(cand), { toolFor }), ctx = ctxOf({ fetchImpl: t.fetchImpl }), r = await RUN[cand](ctx); assert.deepEqual(t.log.bad, [], 'a call Apple could make: the arguments are there, only empty');
    const rs = reads(ctx, cand); appCases.forEach((c, i) => {
      const rec = rs.find((x) => x.id === c.id), sh = shapes[i % 2]; assert.deepEqual(rec.commands, []); assert.equal(rec.right, false); assert.equal(rec.why, 'a kind named was not read'); assert.equal(rec.named.length, 1); assert.equal(rec.named[0].reading, null);
      assert.equal(rec.named[0].why, `app: ${sh.note}`, `${cand} ${c.id}`); assert.equal(rec.named[0].command, null); assert.deepEqual(rec.calls[0].raw, { which: 'app', target: sh.target, browser: 'default', ...(sh.engine ? { engine: sh.engine } : {}) }, 'the arguments as returned');
    });
    assert.equal(r.metrics[`${commandPrefix(cand)}Right`], ds.commands.length - appCases.length);
  }
  // every record of every candidate, in every shape of run: a read with no command says why, and says more for each thing it named
  const trig = (cand) => twin((c, schema) => (schema.name === ACT ? { act: true } : schema.name === FIRST ? { first: cand === 'fewer' ? 'open' : 'timer', then: 'none' } : schema.name === 'TaiTimerCommand' ? { action: 'set', unit: 'minutes' } : schema.name === 'TaiOpenCommand' ? { which: 'app', target: '', browser: 'default' } : {}), { toolFor: (c) => (c.id.startsWith('n') ? [{ name: 'timer', arguments: { action: 'set', unit: 'minutes' } }] : [{ name: 'quit_app', arguments: {} }]) });
  for (const [label, mk] of [['perfect', (cand) => twin(perfect(cand))], ['wrong', trig], ['down', () => twin(() => new Error('no'))], ['silent', (cand) => twin(perfect(cand), { toolFor: () => [] })]]) for (const cand of CANDIDATES) {
    const ctx = ctxOf({ fetchImpl: mk(cand).fetchImpl }, small); await RUN[cand](ctx);
    for (const r of reads(ctx, cand)) {
      if (r.commands.length) { assert.equal(r.why, null, `${label} ${cand} ${r.id}`); continue; }
      assert.equal(typeof r.why, 'string', `${label} ${cand} ${r.id}: a read with no command says why`); assert.ok(r.why.length > 0);
      for (const n of r.named) { assert.ok(n.reading ? n.command !== null || (typeof n.commandWhy === 'string' && n.commandWhy.length > 0) : typeof n.why === 'string' && n.why.length > 0, `${label} ${cand} ${r.id}: ${JSON.stringify(n)}`); }
    }
  }
  // `which` absent is the open tool's own, and the real gate no longer lets Apple's model leave it out (D6): the bundled reader still says so
  const m = await reader(); assert.equal(m.openOutcome({ target: 'Notes', browser: 'default' }, { browsers: ds.browsers }).why, 'which absent'); assert.equal(m.toolOutcome('open', { target: 'Notes' }, {}).why, 'which absent'); assert.equal(m.toolOutcome('open', { which: 'app', target: '' }, {}).why, 'app: target empty');
  assert.equal(m.toolOutcome('open', { which: 'app', target: '', engine: 'Maps' }, {}).why, 'app: target empty; text in engine'); assert.equal(m.toolOutcome('open', { which: 'app' }, {}).why, 'app: target absent'); assert.equal(m.toolOutcome('open', { which: 'app', target: null }, {}).why, 'app: target null');
  assert.equal(m.fieldWhy({}, 'which'), 'which absent'); assert.equal(m.elsewhere({ which: 'app', target: '', engine: 'Maps' }, ['which', 'target']), '; text in engine');
  // and the stand-in refuses to stream that call: a test can never pass on it
  const gone = twin(perfect('tools'), { toolFor: (c) => (c.id === 'c01' ? [{ name: 'open', arguments: { target: 'Music', browser: 'default' } }] : defaultToolFor(c)) }); await runTools(ctxOf({ fetchImpl: gone.fetchImpl }, small));
  assert.deepEqual(gone.log.bad, ['Tool open: required argument which left out.'], 'rule 22: `which` left out is a call Apple could not make');
});

test('D4 pairs: how many kinds or calls came back for each two-command sentence (0, 1, 2, more), told from "never asked for" and "asked for and not read"', async () => {
  const P = ds.pairs.length, pairsOf = (m, p) => [m[`${p}Pairs0`], m[`${p}Pairs1`], m[`${p}Pairs2`], m[`${p}PairsMore`]];
  // plain: the kinds named after the first question
  const named = (n) => twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === FIRST && c.pair ? { first: n >= 1 ? v.first : 'none', then: n >= 2 ? v.then : 'none' } : v; });
  for (const [n, want] of [[0, [P, 0, 0, 0]], [1, [0, P, 0, 0]], [2, [0, 0, P, 0]]]) { const r = await runPlain(ctxOf({ fetchImpl: named(n).fetchImpl })); assert.deepEqual(pairsOf(r.metrics, 'cmdPlain'), want, `plain: ${n} kinds named`); }
  const r1 = await runPlain(ctxOf({ fetchImpl: named(1).fetchImpl })); assert.equal(r1.metrics.cmdPlainPairsRight, 0, 'one of two is not a pair right'); assert.equal(r1.metrics.cmdPlainPairMissMask, 2 ** P - 1, 'and every pair is a miss');
  // a first and a second that is not one of her kinds is named (so it came), and not read
  const odd = twin((c, schema, ins) => { const v = perfect('plain')(c, schema, ins); return schema.name === FIRST && c.pair ? { first: v.first, then: 'timer' } : v; }); const ro = await runPlain(ctxOf({ fetchImpl: odd.fetchImpl })); assert.equal(pairsOf(ro.metrics, 'cmdPlain')[2], P, 'asked for: two came');
  // tools and gated: every raw call, however it was read
  for (const cand of ['tools', 'gated']) {
    const p = commandPrefix(cand), callsTo = (k) => twin(perfect(cand), { toolFor: (c) => (c.pair ? [...defaultToolFor(c), { name: 'media', arguments: detailsOf({ kind: 'media', action: 'pause' }) }].slice(0, k) : defaultToolFor(c)) });
    for (const [k, want] of [[0, [P, 0, 0, 0]], [1, [0, P, 0, 0]], [2, [0, 0, P, 0]], [3, [0, 0, 0, P]]]) { const r = await RUN[cand](ctxOf({ fetchImpl: callsTo(k).fetchImpl })); assert.deepEqual(pairsOf(r.metrics, p), want, `${cand}: ${k} calls`); }
    // a call to a tool it was not given still came
    const bogus = twin(perfect(cand), { toolFor: (c) => (c.pair ? [{ name: 'quit_app', arguments: {} }, ...defaultToolFor(c)].slice(0, 2) : defaultToolFor(c)) }), rb = await RUN[cand](ctxOf({ fetchImpl: bogus.fetchImpl })); assert.equal(rb.metrics[`${p}Pairs2`], P, `${cand}: an unread call is counted: it was asked for`); assert.equal(rb.metrics[`${p}PairsRight`], 0);
  }
  assert.equal(cameOf({ trace: { calls: [1, 2, 3] }, first: 'open', then: 'timer' }), 3, 'tools: the raw calls'); assert.equal(cameOf({ trace: { calls: null }, first: 'open_app', then: 'none' }), 1); assert.equal(cameOf({ trace: { calls: null }, first: 'none', then: 'none' }), 0); assert.equal(cameOf({ trace: { calls: [] }, first: 'none' }), 0); assert.equal(cameOf({ first: 'a', then: 'b' }), 2); assert.equal(cameOf(null), 0);
  // a failed read came with nothing
  const dead = await runPlain(ctxOf({ fetchImpl: twin(() => new Error('no')).fetchImpl })); assert.deepEqual(pairsOf(dead.metrics, 'cmdPlain'), [P, 0, 0, 0], 'a failed read is none');
});

test('D4 toolsAsk marks a second call that arrives before the first is answered (afterAnswer false) and one that arrives after (true)', async () => {
  const tools = app.commandTools({ shortcuts: ds.shortcuts, browsers: ds.browsers }), call = (id, name, args) => ({ t: 'stream', chunk: { type: 'toolCall', callId: id, name, arguments: args } }), enc = new TextEncoder();
  const body = (parts) => new Response(new ReadableStream({ async start(c) { for (const p of parts) { const v = typeof p === 'function' ? await p() : p; if (v) c.enqueue(enc.encode(`${JSON.stringify(v)}\n`)); } c.close(); } }));
  // one body: both calls in the first batch, so the second comes before the first answer is back
  const batch = (async (url, init) => { const b = JSON.parse(init.body); if (b.op === 'open') return ndjson([{ t: 'result', result: { sessionId: b.args.sessionId, toolMode: 'required' } }]); if (b.op === 'respond') return ndjson([call('k1', 'open', { which: 'app', target: 'Notes', browser: 'default' }), call('k2', 'timer', { action: 'cancel', unit: 'minutes' }), { t: 'result', result: { text: 'done' } }]); return ndjson([{ t: 'result', result: {} }]); });
  const early = await toolsAsk({ fetchImpl: batch }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true });
  assert.deepEqual(early.calls.map((c) => [c.name, c.afterAnswer]), [['open', false], ['timer', false]], 'the second came in the first batch: no earlier call was answered'); assert.deepEqual(early.calls[1].raw, { action: 'cancel', unit: 'minutes' }); assert.ok(early.calls.every((c) => Number.isFinite(c.atMs) && c.atMs >= 0));
  // the second comes only after the first's toolResult has completed
  let answered; const first = new Promise((r) => { answered = r; });
  const spaced = (async (url, init) => { const b = JSON.parse(init.body);
    if (b.op === 'open') return ndjson([{ t: 'result', result: { sessionId: b.args.sessionId } }]);
    if (b.op === 'toolResult') { setTimeout(() => answered(), 0); return ndjson([{ t: 'result', result: {} }]); }
    if (b.op === 'respond') return body([call('k1', 'open', { which: 'app', target: 'Notes', browser: 'default' }), async () => { await first; await new Promise((r) => setTimeout(r, 25)); return call('k2', 'timer', { action: 'cancel', unit: 'minutes' }); }, { t: 'result', result: { text: 'done' } }]);
    return ndjson([{ t: 'result', result: {} }]); });
  const late = await toolsAsk({ fetchImpl: spaced }, 'A made-up sentence.')('Read it.', tools);
  assert.deepEqual(late.calls.map((c) => [c.name, c.afterAnswer]), [['open', false], ['timer', true]], 'the second came after the first was answered'); assert.ok(late.calls[1].atMs >= late.calls[0].atMs);
  // arguments that came as a string are kept raw and read as an object
  const str = (async (url, init) => { const b = JSON.parse(init.body); if (b.op === 'respond') return ndjson([call('k1', 'timer', JSON.stringify({ action: 'cancel' })), { t: 'result', result: { text: 'done' } }]); return ndjson([{ t: 'result', result: { sessionId: 's' } }]); });
  const sa = await toolsAsk({ fetchImpl: str }, 'A made-up sentence.')('Read it.', tools); assert.equal(sa.calls[0].raw, '{"action":"cancel"}', 'raw as received'); assert.deepEqual(sa.calls[0].arguments, { action: 'cancel' });
  // at the step: the pair counts of gated's second-early metric follow what arrived
  const t = twin(perfect('gated')), r = await runGated(ctxOf({ fetchImpl: t.fetchImpl })); assert.equal(r.metrics.cmdGatedPairSecondEarly, ds.pairs.length, 'a whole body: every pair\'s second call came before the first was answered');
  const one = twin(perfect('gated'), { toolFor: (c) => defaultToolFor(c).slice(0, 1) }), r1 = await runGated(ctxOf({ fetchImpl: one.fetchImpl })); assert.equal(r1.metrics.cmdGatedPairSecondEarly, 0, 'no second call, none early');
  const ctx = ctxOf({ fetchImpl: t.fetchImpl }); await runGated(ctx); const pr = reads(ctx, 'gated').filter((x) => x.set === 'pair'); assert.ok(pr.every((x) => x.calls.length === 2 && x.calls[1].afterAnswer === false), 'the file says so too');
});

/* ── D2: the collapse ── */
const plainQ = () => app.firstQuestion(ds.shortcuts), actQ = () => app.actQuestion(ds.shortcuts), leanQ = () => app.firstQuestionLean(ds.shortcuts), leanActQ = () => app.actQuestionLean(ds.shortcuts), noneFirstQ = () => app.firstQuestionNoneFirst(ds.shortcuts);
const S = ds.commands.length + ds.stays.length;
const sameSchema = (b, q) => JSON.stringify(b.args.schema) === JSON.stringify(q.schema) && b.args.instructions === q.instructions;
/** A decide's arm, by what it was asked: its instructions and its field's words, and whether it asked for a fresh session. */
const armOf = (b) => (sameSchema(b, actQ()) ? 'actToday' : sameSchema(b, leanActQ()) ? 'actLean' : sameSchema(b, leanQ()) ? 'lean' : sameSchema(b, noneFirstQ()) ? 'noneFirst' : sameSchema(b, plainQ()) ? (b.args.useWarm === false ? 'cold' : 'today')
  : b.args.instructions === firstQuestionAt0a94d4ad(app.PERSONA_RECORD.boss.name, app.PERSONA_RECORD.spokenName, true).instructions ? 'then' : 'other');
const countArms = (decides) => { const n = {}; for (const b of decides) { const a = armOf(b); n[a] = (n[a] ?? 0) + 1; } return n; };

test('D2 the collapse after plain and gated in one run: today and actToday are reused, never asked again; cold asks today\'s text with useWarm false; then asks 0a94d4ad\'s words; lean and actLean ask the app\'s lean text', async () => {
  const logDir = freshLogDir(), t = twin(perfect('plain')), o = lines();
  await runPlain(ctxOf({ fetchImpl: t.fetchImpl, logDir })); await runGated(ctxOf({ fetchImpl: t.fetchImpl, logDir }));
  const before = t.log.decide.length, prewarmsBefore = t.log.prewarm.length, ctx = ctxOf({ fetchImpl: t.fetchImpl, logDir, out: o.out }); const r = await runCollapse(ctx);
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED'); const mine = t.log.decide.slice(before), n = countArms(mine);
  assert.deepEqual(n, { cold: S, then: S, noneFirst: S, lean: S, actLean: S }, 'five arms asked, S sentences each; today (plain\'s) and actToday (gated\'s) are not asked again'); assert.equal(mine.length, 5 * S);
  assert.ok(!mine.some((b) => armOf(b) === 'today' || armOf(b) === 'actToday'), 'no decide with plain\'s instructions under the today arm\'s label, nor gated\'s'); assert.ok(!mine.some((b) => b.args.schema.name === ACT && b.args.instructions === actQ().instructions), 'gated\'s yes or no is not asked again');
  // cold: today's own text, a fresh session each time
  const cold = mine.filter((b) => armOf(b) === 'cold'); assert.ok(cold.every((b) => b.args.useWarm === false && b.args.instructions === plainQ().instructions && b.args.temperature === 0)); assert.ok(mine.filter((b) => armOf(b) !== 'cold').every((b) => !('useWarm' in b.args)), 'the others take the held session as every decision does');
  // then: 0a94d4ad's words
  const then = mine.find((b) => armOf(b) === 'then'); assert.match(then.args.instructions, /Say whether he is telling her to do something on his Mac right now, and what, and whether he tells her to do a second thing after it\. Use none for anything else\./); assert.ok(then.args.instructions.startsWith('Read ') && then.args.instructions.includes(app.PERSONA_RECORD.boss.name));
  assert.equal(then.args.schema.name, FIRST); assert.deepEqual(then.args.schema.fields.map((f) => f.name), ['first', 'then']); assert.ok(!then.args.schema.fields[0].choices.includes('play'), '0a94d4ad had no play kind'); assert.ok(then.args.schema.fields[0].choices.includes('shortcut')); assert.notEqual(then.args.instructions, plainQ().instructions);
  assert.equal(decideSchemaProblem(then.args.schema), null); assert.match(then.args.schema.fields[0].description, /media: play, pause, skip or go back in Music, TV or Spotify, or play a song, an album, an artist or a playlist he names\./);
  // lean and actLean: the app's own lean text
  for (const [arm, q] of [['lean', leanQ()], ['actLean', leanActQ()]]) { const bs = mine.filter((b) => armOf(b) === arm); assert.equal(bs.length, S, arm); assert.ok(bs.every((b) => b.args.instructions === q.instructions && JSON.stringify(b.args.schema) === JSON.stringify(q.schema)), `${arm}: the app's lean text`); }
  assert.notEqual(leanQ().instructions, plainQ().instructions); assert.notEqual(leanActQ().instructions, actQ().instructions);
  // the prewarm: the collapse prewarms what it asks warm, and not what it reuses
  const newWarm = t.log.prewarm.slice(prewarmsBefore).map((b) => b.args.instructions); assert.ok(newWarm.includes(leanQ().instructions) && newWarm.includes(leanActQ().instructions) && newWarm.some((i) => /Say whether he is telling her/.test(i)), 'the warm arms are prewarmed'); assert.ok(t.log.prewarm.slice(prewarmsBefore).every((b) => b.args.forDecide === true));
  // numbers: a perfect twin
  const m = r.metrics; for (const a of COLLAPSE_ARMS) { const p = `cmdArm${cap(a.arm)}`; assert.equal(m[`${p}FalseStarts`], 0, a.arm); assert.equal(m[`${p}KindRight`], ds.commands.length, `${a.arm}: kind right (the yes or no: yes on commands)`); assert.equal(m[`${p}Failed`], 0); assert.ok(m[`${p}FirstMs`] >= 0); }
  const warm = (a) => m[`cmdArm${cap(a)}Prewarmed`]; assert.equal(warm('cold'), 0, 'no prewarm: none ran on one'); for (const a of ['today', 'then', 'noneFirst', 'lean', 'actToday', 'actLean']) assert.equal(warm(a), S, `${a}: all ran prewarmed`);
  assert.equal(Object.keys(m).filter((k) => k.startsWith('cmdArm')).length, 7 * 5, 'five numbers for each of seven arms'); assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} numbers`);
  for (const [k, v] of Object.entries(sampleSizes(ds))) assert.equal(m[k], v, `${k}: the static counts ride here`); assert.equal(m.commandCases, 97); assert.deepEqual([m.cmdCommands, m.cmdStays, m.cmdPairs], [51, 34, 12]); for (const k of SAMPLE_KINDS) assert.equal(m[`cmdKind${cap(k)}`], ds.commands.filter((c) => c.want.kind === k).length);
  assert.equal(m.cmdKindPlay, 6); assert.equal(m.cmdKindMedia, 6);
  const said = o.out_.join(''); assert.match(said, /today and actToday from this run's plain and gated step/); assert.ok(!said.includes('Resume the music.'), 'no sentence printed');
  // the file: every answer, by id
  const rs = records(ctx).filter((x) => x.record === 'collapse'); assert.equal(rs.length, 7 * S); assert.deepEqual([...new Set(rs.map((x) => x.arm))], COLLAPSE_ARMS.map((a) => a.arm)); assert.equal(rs.filter((x) => x.from === 'plain').length, S); assert.equal(rs.filter((x) => x.from === 'gated').length, S); assert.ok(rs.filter((x) => x.from).every((x) => ['today', 'actToday'].includes(x.arm)));
  for (const x of rs) { assert.ok(['command', 'stay'].includes(x.set)); assert.equal(typeof x.ok, 'boolean'); assert.ok('values' in x && 'ms' in x && 'prewarmed' in x, x.arm); } assert.deepEqual(rs.filter((x) => x.arm === 'actToday').slice(0, 2).map((x) => x.values), [{ act: true }, { act: true }]);
  const text = readFileSync(JSONL(ctx), 'utf8'); for (const c of cases().filter((x) => !x.pair)) assert.ok(!text.includes(c.text), `${c.id}: not kept`); assert.equal(text.split('every question and answer').length - 1, 0, 'a file holds records, not words for Ty');
});

test('D2 run alone, or after steps of another run, the collapse asks all seven arms itself', async () => {
  const t = twin(perfect('plain')), ctx = ctxOf({ fetchImpl: t.fetchImpl }), r = await runCollapse(ctx);
  assert.deepEqual(countArms(t.log.decide), { today: S, cold: S, then: S, noneFirst: S, lean: S, actToday: S, actLean: S }, 'seven arms, S sentences each'); assert.equal(t.log.decide.length, 7 * S);
  assert.ok(t.log.decide.filter((b) => armOf(b) === 'today').every((b) => !('useWarm' in b.args))); assert.equal(r.status, 'pass'); assert.ok(Object.keys(r.metrics).length <= 64);
  assert.equal(records(ctx).filter((x) => x.record === 'collapse' && x.from).length, 0, 'nothing reused');
  assert.equal(r.metrics.cmdArmTodayPrewarmed, S); assert.equal(r.metrics.cmdArmColdPrewarmed, 0); assert.equal(r.metrics.cmdArmActTodayPrewarmed, S);
  // plain ran, but into another run's folder: nothing is shared
  const t2 = twin(perfect('plain')); await runPlain(ctxOf({ fetchImpl: t2.fetchImpl })); const base = t2.log.decide.length; await runCollapse(ctxOf({ fetchImpl: t2.fetchImpl })); assert.equal(t2.log.decide.length - base, 7 * S, 'another run\'s answers are not reused');
  // a plain step on fewer sentences than the collapse reads is not reused either
  const logDir = freshLogDir(), t3 = twin(perfect('plain')); await runPlain(ctxOf({ fetchImpl: t3.fetchImpl, logDir }, small), ); const b3 = t3.log.decide.length; await runCollapse(ctxOf({ fetchImpl: t3.fetchImpl, logDir })); assert.equal(t3.log.decide.length - b3, 7 * S - 0 * 0 - 0, 'a plain step of a smaller list is not the collapse\'s today');
  // only plain ran (no gated): today reused, actToday asked
  const logDir4 = freshLogDir(), t4 = twin(perfect('plain')); await runPlain(ctxOf({ fetchImpl: t4.fetchImpl, logDir: logDir4 })); const b4 = t4.log.decide.length; await runCollapse(ctxOf({ fetchImpl: t4.fetchImpl, logDir: logDir4 })); assert.deepEqual(countArms(t4.log.decide.slice(b4)), { cold: S, then: S, noneFirst: S, lean: S, actToday: S, actLean: S }, 'today reused, actToday asked');
});

test('D2 per arm: a perfect twin is right everywhere; a trigger-happy one false-starts on every stay and names the first kind for every command; a yes or no that always says yes is right on commands and wrong on stays', async () => {
  const happy = twin((c, schema) => (schema.name === ACT ? { act: true } : { first: 'open_app', then: 'none' })), r = await runCollapse(ctxOf({ fetchImpl: happy.fetchImpl })), m = r.metrics, openApps = ds.commands.filter((c) => c.want.kind === 'open_app').length;
  for (const a of ['today', 'cold', 'then', 'noneFirst', 'lean']) { assert.equal(m[`cmdArm${cap(a)}FalseStarts`], ds.stays.length, `${a}: a false start on every stay`); assert.equal(m[`cmdArm${cap(a)}KindRight`], openApps, `${a}: the kind right only where it was open_app`); }
  for (const a of ['actToday', 'actLean']) { assert.equal(m[`cmdArm${cap(a)}FalseStarts`], ds.stays.length); assert.equal(m[`cmdArm${cap(a)}KindRight`], ds.commands.length, `${a}: yes on every command`); }
  const shy = twin((c, schema) => (schema.name === ACT ? { act: false } : { first: 'none', then: 'none' })), rs = await runCollapse(ctxOf({ fetchImpl: shy.fetchImpl }));
  for (const a of COLLAPSE_ARMS) { assert.equal(rs.metrics[`cmdArm${cap(a.arm)}FalseStarts`], 0, a.arm); assert.equal(rs.metrics[`cmdArm${cap(a.arm)}KindRight`], 0, a.arm); }
  // a first that names a second thing is not the kind right (kind right is on a single)
  const two = twin((c, schema, ins) => (schema.name === FIRST ? { first: perfect('plain')(c, schema, ins).first, then: 'timer' } : perfect('plain')(c, schema, ins))), r2 = await runCollapse(ctxOf({ fetchImpl: two.fetchImpl })); assert.equal(r2.metrics.cmdArmTodayKindRight, 0); assert.equal(r2.metrics.cmdArmActTodayKindRight, ds.commands.length, 'the yes or no names no second thing');
  // a media control read as the first answer 'media' is right for both kinds of the old arm: 0a94d4ad's media covered a named play
  const old = twin((c, schema, ins) => (schema.name === FIRST ? { first: ['media', 'play'].includes(perfect('plain')(c, schema, ins).first) ? 'media' : perfect('plain')(c, schema, ins).first, then: 'none' } : perfect('plain')(c, schema, ins))), ro = await runCollapse(ctxOf({ fetchImpl: old.fetchImpl }));
  assert.equal(ro.metrics.cmdArmThenKindRight, ds.commands.length, 'then: its media covered a named play (it had no play kind)'); assert.equal(ro.metrics.cmdArmTodayKindRight, ds.commands.length - ds.commands.filter((c) => c.want.kind === 'play').length, 'today: media does not cover a named play');
  // the pure arm numbers: false starts, kind right, failed, the median first time on the stays, the prewarmed
  const rows = [{ id: 'c1', want: { kind: 'open_app' }, ok: true, values: { first: 'open_app', then: 'none' }, ms: 5, prewarmed: true }, { id: 'c2', want: { kind: 'open_app' }, ok: false, values: null, ms: NaN, prewarmed: null }, { id: 'n1', want: null, ok: true, values: { first: 'timer', then: 'none' }, ms: 100, prewarmed: true }, { id: 'n2', want: null, ok: true, values: { first: 'none' }, ms: 300, prewarmed: false }, { id: 'n3', want: null, ok: true, values: { first: 'media', then: 'none' }, ms: 200, prewarmed: true }];
  assert.deepEqual(armMetrics({ arm: 'today' }, rows, app.KIND_COVERS), { cmdArmTodayFalseStarts: 2, cmdArmTodayKindRight: 1, cmdArmTodayFailed: 1, cmdArmTodayFirstMs: 200, cmdArmTodayPrewarmed: 3 });
  assert.equal(armMetrics({ arm: 'cold' }, [], app.KIND_COVERS).cmdArmColdFirstMs, -1, 'no time when nothing was asked'); assert.equal(armMetrics({ arm: 'actLean', act: true }, [{ id: 'n', want: null, ok: true, values: { act: true }, ms: 4 }, { id: 'm', want: null, ok: true, values: { act: 'yes' }, ms: 4 }], app.KIND_COVERS).cmdArmActLeanFalseStarts, 1, 'only `true` is a yes');
});

test('D2 the kit gives a module probe its run\'s folder: the collapse step run through runStage keeps its file in that folder, not under the repository', async () => {
  const ids = list.stages['replay-1'], t = twin(perfect('plain')), logDir = mkdtempSync(join(tmpdir(), 'locai-kit-logdir-')); logDirs.push(logDir);
  const overrides = Object.fromEntries(ids.filter((id) => id !== 'replay-commands-collapse').map((id) => [id, async () => ({ status: 'pass', code: 'STUB' })]));
  const rows = await runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only: ['replay-commands-collapse'], fetchImpl: t.fetchImpl, out: { write() {} }, now: () => 0 });
  const mine = rows.find((r) => r.id === 'replay-commands-collapse'); assert.equal(mine.status, 'pass'); assert.ok(existsSync(join(logDir, 'command-read.jsonl')), 'the file is in the run\'s folder');
  const rs = readFileSync(join(logDir, 'command-read.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); assert.equal(rs[0].record, 'about'); assert.equal(rs.filter((x) => x.record === 'collapse').length, 7 * S);
  assert.ok(Object.keys(mine.metrics ?? {}).length <= 64);
});
