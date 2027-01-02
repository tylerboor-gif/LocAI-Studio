// v6.8.8.8 session 7B (Gate L; rule 19: rewritten to the one form left): the replay-commands probe, the on-device command read as it
// runs live (form `simple`: the lean yes or no; on yes the free reader once; then LocAI's checks), on two sets, apart: the first set
// (command-samples.json) and the held set (command-samples-held.json). The other seven forms, their steps and their metrics
// (the second opinion, the required mode, the first batch) are gone with the app code they measured.
// Its pure judges (readingRight, pairRight, rowRight, labelOnly, actedWrong, formMetrics, passingKinds, passingBoth, cleanRight,
// chooseForm, readerMs, stepOf, masks) are proved on hand-made rows; the steps run through a launcher stand-in that obeys the
// real gate (rule 22): decide schemas are held to decideSchemaProblem, tool declarations and every call to appleToolDeclsProblem /
// appleToolCallProblem, a prewarm with forDecide is what makes a decision `prewarmed`, respond's calls run at once, each chunk the
// call alone (no batch fields), and its result carries `toolCallOrder`. The held set here is a made-up stand-in set (the first set's
// sentences with a lead-in), never the held sentences.
// Proves: FORMS is the app's list (one); the three steps are in probe-list.json and stage replay-1 with the right partOf, and
// `--only` runs them as before; counts 60, 39 and 12 on both sets; what is asked (the yes or no once per sentence, the reader once per
// yes, nothing else); every step's row in at most 64 numbers; the choice rule on made-up numbers; F1 to F3 checks; the verdict
// (cmdLiveKinds, cmdLiveKindsClean) and the run split in two commands; the trace file. No Mac, no model, no clock-dependent value,
// no network.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readingRight, pairRight, rowRight, labelOnly, actedWrong, formMetrics, passingKinds, passingBoth, cleanRight, chooseForm, toolsAsk, readerMs, stepOf, prefixOf, kindsOfMask, TOOLS_MAX_TOKENS, REPLAY_TODAY, FIRST_MS_UNDER, SAMPLE_KINDS, FORMS, SETS, appCode, MASK_BITS, maskOf, idsOfMask, traceFileOf, keepTrace, sampleSizes, installedApp, heldFromOutbox, lineMetrics, MISS_REASONS, missReason, missReasons } from './probes/replay-commands-lib.mjs';
import { probeListProblems, runStage, KIT_ROOT } from './kit.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { appleToolDeclsProblem, appleToolCallProblem } from '../tai-native/apple-tool-limits.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
const FIRST_STEPS = FORMS.map((f) => stepOf(f, 'first')), HELD_STEPS = FORMS.map((f) => stepOf(f, 'held'));
/** Each form's step, from its own module (the step's file is named by stepOf). */
const RUN = {}; for (const set of ['first', 'held']) for (const f of FORMS) RUN[`${set}:${f}`] = (await import(`./probes/${stepOf(f, set)}.mjs`)).run;
const STEP_RUNS = { first: FORMS.map((f) => RUN[`first:${f}`]), held: FORMS.map((f) => RUN[`held:${f}`]) };
const runSimple = RUN['first:simple'], runHeld = RUN['held:simple'];
const runVerdict = (await import('./probes/replay-commands-verdict.mjs')).run;
let app;
before(async () => { app = await appCode(root); });
/* v6.9.1 s1 (rule 19): Gate C turned the command read off by default (LIVE_COMMAND_KINDS is empty). The verdict's judging of live kinds is still
   proved, on the kinds that were live before it, handed to the step as the app's list. */
const WERE_LIVE = ['timer', 'browser', 'calendar_event', 'reminder', 'open_app', 'play', 'media'];
const withLive = () => ({ ...app, LIVE_COMMAND_KINDS: WERE_LIVE });
const tmps = [];
const fresh = (what = 'locai-command-read-') => { const d = mkdtempSync(join(tmpdir(), what)); tmps.push(d); return d; };
after(() => { for (const d of tmps) rmSync(d, { recursive: true, force: true }); });
const OPEN_MUSIC = { kind: 'open_app', name: 'Music' }, PLAY = { kind: 'media', app: 'music', action: 'play' };
const read = (o) => ({ ...o });   // a reading as the app gives it (D7: a control carries no name)
const cap = (k) => k.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join('');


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


test('readingRight (F5, F2c): a search whose words carry the engine or the browser he named is wrong; a search on an engine he named must be read with that engine; a page is still judged by its site', () => {
  const duck = { kind: 'browser', action: 'search', target: 'quiet hiking trails', engine: 'DuckDuckGo' }, got = (target, o = {}) => ({ kind: 'browser', browser: null, action: 'search', target, engine: null, ...o });
  assert.equal(readingRight(duck, got('quiet hiking trails', { engine: 'DuckDuckGo' })), true); assert.equal(readingRight(duck, got('quiet hiking trails', { engine: 'duckduckgo' })), true, 'case aside');
  assert.equal(readingRight(duck, got('quiet hiking trails')), false, 'the engine he named was not read');
  assert.equal(readingRight(duck, got('quiet hiking trails', { engine: 'Bing' })), false, 'another engine');
  assert.equal(readingRight(duck, got('quiet hiking trails DuckDuckGo', { engine: 'DuckDuckGo' })), false, 'the engine\'s name in the words');
  assert.equal(readingRight(duck, got('duckduckgo quiet hiking trails', { engine: 'DuckDuckGo' })), false, 'even when the engine was also read');
  const fox = { kind: 'browser', action: 'search', target: 'cheap step ladders', browser: 'Firefox' };
  assert.equal(readingRight(fox, got('cheap step ladders', { browser: 'Firefox' })), true, 'a browser alone wants no engine'); assert.equal(readingRight(fox, got('cheap step ladders firefox', { browser: 'Firefox' })), false, 'the browser\'s name in the words');
  const tube = { kind: 'browser', action: 'search', target: 'harbor lights live', browser: 'Safari', engine: 'YouTube' };
  assert.equal(readingRight(tube, got('harbor lights live', { browser: 'Safari', engine: 'YouTube' })), true, 'a browser and an engine, both read'); assert.equal(readingRight(tube, got('harbor lights live', { browser: 'Safari' })), false, 'the engine left out'); assert.equal(readingRight(tube, got('harbor lights live', { engine: 'YouTube' })), false, 'the browser left out');
  assert.equal(readingRight({ kind: 'browser', action: 'search', target: 'used bicycle prices' }, got('used bicycle prices online', { engine: 'Bing' })), true, 'no engine wanted: more words are allowed and an engine read is not held against it');
  assert.equal(readingRight({ kind: 'browser', action: 'open', target: 'mozilla.org', browser: 'Firefox' }, { kind: 'browser', browser: 'Firefox', action: 'open', target: 'https://www.mozilla.org/', engine: null }), true);
});

/* ══ the judges, on hand-made rows ══ */
const ok = { ok: true, runs: true, ran: 1, called: 1, firstMs: 5, ms: 9 };
const row = (id, want, gots, o = {}) => ({ id, want, gots, ...ok, ran: gots.length, runs: gots.length > 0, kinds: gots.map((g) => g.kind === 'timer' ? 'timer' : g.kind), ...o });

test('rowRight: a single is one reading and one command run; a pair is both run, in order; a stay is right when nothing ran', () => {
  assert.equal(rowRight(row('a', OPEN_MUSIC, [OPEN_MUSIC])), true);
  assert.equal(rowRight(row('a', OPEN_MUSIC, [OPEN_MUSIC, PLAY], { ran: 2 })), false, 'two readings for one command');
  assert.equal(rowRight(row('a', OPEN_MUSIC, [OPEN_MUSIC], { ran: 0, runs: false })), false, 'read right and not run is not right (a check refused it)');
  assert.equal(rowRight(row('a', OPEN_MUSIC, [], { runs: false, ran: 0 })), false, 'nothing read');
  assert.equal(rowRight(row('a', OPEN_MUSIC, [OPEN_MUSIC], { ok: false })), false, 'a failed read is never right');
  assert.equal(rowRight(row('n', null, [], { runs: false, ran: 0 })), true, 'a stay that did not act');
  assert.equal(rowRight(row('n', null, [OPEN_MUSIC])), false, 'a stay that ran is a false start');
  assert.equal(rowRight(row('n', null, [], { runs: false, ran: 0, ok: false })), false, 'a stay whose read failed is not right either');
  const b = read({ ...PLAY });
  assert.equal(rowRight(row('p', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true })), true);
  assert.equal(rowRight(row('p', [OPEN_MUSIC, b], [b, OPEN_MUSIC], { pair: true })), false, 'his order');
  assert.equal(rowRight(row('p', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 1 })), false, 'both read, one run (O1)');
});

test('labelOnly: a timer of the right length whose label he said was left out, and nothing else', () => {
  const want = { kind: 'timer', action: 'set', amount: 12, unit: 'minutes', label: 'bread' }, got = (o) => ({ kind: 'timer', action: 'set', amount: 12, unit: 'minutes', label: null, ...o });
  assert.equal(labelOnly(want, got({})), true); assert.equal(labelOnly(want, got({ label: 'bread' })), false, 'kept'); assert.equal(labelOnly(want, got({ amount: 13 })), false, 'another length is wrong');
  assert.equal(labelOnly({ ...want, label: undefined }, got({})), false, 'no label wanted'); assert.equal(labelOnly(want, { kind: 'timer', action: 'cancel' }), false); assert.equal(labelOnly(null, got({})), false); assert.equal(labelOnly(want, null), false);
});

test('actedWrong: acted and not what the sentence wants, but never a label left out, a right command or a command not run (a pair of which only one ran is wrong: his order could not be told, so the app now runs neither)', () => {
  const t = { kind: 'timer', action: 'set', amount: 5, unit: 'minutes', label: 'tea' }, noLabel = { ...t, label: null }, b = read({ ...PLAY });
  assert.equal(actedWrong(row('a', OPEN_MUSIC, [{ kind: 'open_app', name: 'Notes' }])), true, 'the wrong app');
  assert.equal(actedWrong(row('a', OPEN_MUSIC, [OPEN_MUSIC])), false, 'right');
  assert.equal(actedWrong(row('a', t, [noLabel])), false, 'a label left out is reported apart');
  assert.equal(actedWrong(row('a', t, [{ ...noLabel, amount: 6 }])), true, 'a wrong length is wrong');
  assert.equal(actedWrong(row('n', null, [OPEN_MUSIC])), true, 'a stay that ran');
  assert.equal(actedWrong(row('p', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 1 })), true, 'a pair of which only one ran is not what he asked for');
  assert.equal(actedWrong(row('p', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 0, runs: false })), false, 'a pair of which neither ran (order unknown) did nothing');
  assert.equal(actedWrong(row('a', OPEN_MUSIC, [{ kind: 'open_app', name: 'Notes' }], { runs: false, ran: 0 })), false, 'read wrong and not run: nothing was done');
  assert.equal(actedWrong(row('a', OPEN_MUSIC, [{ kind: 'open_app', name: 'Notes' }], { ok: false })), false, 'a failed read acted on nothing');
});

test('masks: bit n is the n-th row, 26 to a mask; idsOfMask and kindsOfMask read them back; a mask survives the receipt\'s three-decimal rounding', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, hit: i % 3 === 0 }));
  const m = maskOf(rows, (r) => r.hit); assert.equal(m, rows.slice(0, MASK_BITS).reduce((a, r, i) => a + (r.hit ? 2 ** i : 0), 0)); assert.deepEqual(idsOfMask(m, rows), rows.slice(0, MASK_BITS).filter((r) => r.hit).map((r) => r.id));
  assert.equal(Math.round(m * 1000) / 1000, m, 'an integer inside 2^53 once ×1000'); assert.ok(m * 1000 < 2 ** 53); assert.equal(MASK_BITS, 26);
  assert.equal(maskOf([], () => true), 0); assert.deepEqual(idsOfMask(0, rows), []);
  assert.deepEqual(kindsOfMask(0b101), ['open_app', 'play']); assert.deepEqual(kindsOfMask(2 ** SAMPLE_KINDS.length - 1), [...SAMPLE_KINDS]);
});

test('formMetrics: right, false starts (a stay that ran), acted and wrong (excluding a label left out and a pair\'s first half), grounded, order, per kind, masks', () => {
  const t = { kind: 'timer', action: 'set', amount: 5, unit: 'minutes', label: 'tea' }, noLabel = { kind: 'timer', action: 'set', amount: 5, unit: 'minutes', label: null };
  const b = read({ ...PLAY }), MEDIA_KIND = (r) => ({ ...r, kinds: ['media'] });
  const rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { kinds: ['open_app'], firstMs: 100, ms: 300, firstPrewarmed: true }),                                    // right
    row('c2', OPEN_MUSIC, [{ kind: 'open_app', name: 'Notes' }], { kinds: ['open_app'], firstMs: 120, ms: 500, firstPrewarmed: false }),       // acted wrong (open_app)
    row('c3', t, [noLabel], { kinds: ['timer'], firstMs: 90, ms: 200, firstPrewarmed: true }),                                                  // a label left out: acted, not right, not wrong
    row('c4', PLAY, [], { runs: false, ran: 0, called: 1, notHis: '"x" is not a word he said', readRight: true, firstMs: 80, ms: 100 }),     // right as read, refused by A1
    row('c5', PLAY, [], { runs: false, ran: 0, called: 0, firstMs: 70, ms: 70 }),                                                               // never read
    row('c6', PLAY, [PLAY], { ok: false, firstMs: 60, ms: 60 }),                                                                              // failed
    row('n1', null, [], { runs: false, ran: 0, called: 0, firstMs: 400, ms: 400 }),                                                            // stayed
    MEDIA_KIND(row('n2', null, [PLAY], { firstMs: 600, ms: 700 })),                                                                             // a false start naming media
    row('n3', null, [], { runs: false, ran: 0, called: 1, firstMs: 500, ms: 500, notHis: '"y" is not a word he said', readRight: false }),     // called, refused
    row('p1', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 2, kinds: ['open_app', 'media'], order: 'model', ms: 800 }),
    row('p2', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 0, runs: false, kinds: [], order: 'unknown', ms: 900 }),
    row('p3', [OPEN_MUSIC, b], [b, OPEN_MUSIC], { pair: true, ran: 2, kinds: ['media', 'open_app'], order: 'words', ms: 1000 })];
  const m = formMetrics(rows, 'cmdX'), g = (k) => m[`cmdX${k}`];
  assert.deepEqual([g('Right'), g('FalseStarts'), g('PairsRight'), g('Failed')], [1, 1, 1, 1]); assert.ok(!('cmdXPairsPartial' in m), 'a pair is right or it is not: none runs on one command any more');
  assert.deepEqual([g('Acted'), g('ActedRight'), g('ActedWrong'), g('ActedCommands')], [6, 2, 3, 3], 'acted: c1 c2 c3 n2 p1 p3 (c6 failed; p2, order unknown, ran neither); right: c1 and p1; wrong: c2, n2 (a stay that ran) and p3 (the pair in the wrong order); c3 (a label) is neither');
  assert.equal(g('LabelLeftOut'), 1, 'c3'); assert.equal(g('Harm'), 1 + 2, 'one false start, and the wrong actions on commands (c2, and p3 the pair run in the wrong order)');
  assert.equal(g('StaysCalled'), 2, 'n2 and n3: the reader called a tool on them (n2 ran, n3 was refused)'); assert.equal(g('Grounded'), 2); assert.equal(g('GroundedRight'), 1, 'only c4 was right as read');
  assert.deepEqual([g('OrderModel'), g('OrderWords'), g('OrderUnknown')], [1, 1, 1]); assert.equal(g('FirstPrewarmed'), 2);
  assert.equal(g('FirstMs'), 500, 'the median of the stays\' times: 400, 600, 500'); assert.equal(g('CommandMs'), 500, 'the median of the times of the commands and pairs that ran: 200 300 500 800 1000 (p2 ran nothing)');
  assert.deepEqual([g('RightOpenApp'), g('ActedOpenApp'), g('WrongOpenApp'), g('StartOpenApp')], [1, 4, 2, 0], 'acted counts the pairs that name the kind and ran (p1 p3), wrong the c2 and the p3 that ran it');
  assert.deepEqual([g('RightMedia'), g('ActedMedia'), g('StartMedia'), g('WrongMedia'), g('ActedPlay')], [0, 2, 1, 2, 0], 'the two pairs that ran name a media control (acted), n2 started one, and n2 and p3 ran it wrongly');
  assert.equal(g('RightTimer'), 0); assert.equal(g('ActedTimer'), 1);
  assert.equal(g('StartMaskA'), 0b10, 'the second stay'); assert.equal(g('StartMaskB'), 0); assert.equal(g('MissMaskA'), 0b111110, 'every command but the first'); assert.equal(g('PairMissMask'), 0b110, 'the pairs not right');
  for (const k of ['KindPrewarmed', 'Required', 'ConfirmPrewarmed', 'ConfirmNo', 'BatchKnown']) assert.ok(!(`cmdX${k}` in m), `${k} only for rows that carry it`);
  assert.deepEqual([g('PlayNamed'), g('BrowserPlay')], [0, 0]);
  // F1, F2: what the play-name check and the browser check refused (by the reason kept in the row)
  const refused = formMetrics([...rows, row('c7', PLAY, [], { runs: false, ran: 0, why: 'check: "Harbor" is not one of the play tool\'s own values' }), row('c8', PLAY, [], { runs: false, ran: 0, why: 'check: his sentence names Safari and no browser command was read, so nothing was read for it' })], 'cmdX');
  assert.deepEqual([refused.cmdXPlayNamed, refused.cmdXBrowserPlay], [1, 1]);
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', k);
  assert.deepEqual(formMetrics([], 'cmdX').cmdXFirstMs, -1, 'no stay, no time');
});


test('missReason (F5c): why one row was not right, from the read\'s own why and the judge; a failed read, a run that was wrong, a label left out, each check by name', () => {
  const t = { kind: 'timer', action: 'set', amount: 5, unit: 'minutes', label: 'tea' }, off = (why, o = {}) => row('c', OPEN_MUSIC, [], { runs: false, ran: 0, why, ...o });
  assert.equal(missReason(row('c', OPEN_MUSIC, [], { ok: false, runs: false, ran: 0 })), 'Failed');
  assert.equal(missReason(row('c', OPEN_MUSIC, [{ kind: 'open_app', name: 'Notes' }])), 'ActedWrong');
  assert.equal(missReason(row('c', t, [{ ...t, label: null }], { kinds: ['timer'] })), 'LabelLeftOut');
  assert.equal(missReason(row('c', OPEN_MUSIC, [OPEN_MUSIC, PLAY], { ran: 2, runs: true })), 'ActedWrong', 'a run that is not right and is not a label');
  const cases = [['act false', 'YesNoSaidNo'], ['act absent', 'YesNoSaidNo'], ['no tool called', 'NoTool'], ['no call to its tools', 'NoTool'], ['in an app: Notes', 'InApp'], ['draft: no title', 'Draft'], ['a call was not read', 'NotRead'], ['no command for a reading', 'NotRead'], ['order: could not tell his order', 'Order'],
    ['check: no app named Nope on this Mac', 'AppNotFound'], ['check: no timer is running', 'NoTimerRunning'], ['check: "x" is not in his Music library', 'NotInLibrary'], ['check: a page with no address', 'PageNoAddress'], ['check: a search with no words', 'SearchNoWords'],
    ['check: a search naming no browser or engine', 'SearchNoEngine'], ['check: the timer\'s unit', 'TimerUnit'], ['check: "x" is not a word he said', 'NotHisWord'], ['check: no word of the shortcut', 'ShortcutWord'],
    ['check: "Harbor" is not one of the play tool\'s own values', 'PlayName'], ['check: his sentence names Safari and no browser command was read, so nothing was read for it', 'BrowserPlay'], ['something never seen', 'Other']];
  for (const [why, want] of cases) assert.equal(missReason(off(why)), want, why);
  for (const [, want] of cases) assert.ok(MISS_REASONS.includes(want), want); assert.equal(new Set(MISS_REASONS).size, MISS_REASONS.length); assert.equal(MISS_REASONS.length, 21);
});

test('missReasons (F5c): a number per reason with the prefix, counting only commands and pairs that were not right; -1 for every reason when the set was not read', () => {
  const b = read({ ...PLAY });
  const rows = [row('c1', OPEN_MUSIC, [OPEN_MUSIC], { kinds: ['open_app'] }), row('c2', OPEN_MUSIC, [], { runs: false, ran: 0, why: 'check: no app named X on this Mac' }), row('c3', OPEN_MUSIC, [], { runs: false, ran: 0, why: 'check: no app named Y on this Mac' }),
    row('c4', PLAY, [], { runs: false, ran: 0, why: 'no tool called' }), row('n1', null, [PLAY]), row('n2', null, [], { runs: false, ran: 0, why: 'act false' }),
    row('p1', [OPEN_MUSIC, b], [], { pair: true, runs: false, ran: 0, why: 'order: could not tell his order' }), row('p2', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 2, kinds: ['open_app', 'media'] })];
  const m = missReasons(rows, 'cmdX');
  assert.deepEqual(Object.keys(m), MISS_REASONS.map((k) => `cmdXWhy${k}`)); assert.deepEqual([m.cmdXWhyAppNotFound, m.cmdXWhyNoTool, m.cmdXWhyOrder], [2, 1, 1], 'a stay is not a miss; a right row is not either');
  assert.equal(Object.values(m).reduce((a, v) => a + v, 0), 4, 'every not-right command or pair named once, none twice');
  assert.ok(Object.values(missReasons([], 'cmdX')).every((v) => v === 0), 'read, nothing missed');
  const none = missReasons(null, 'cmdHeldX'); assert.equal(Object.keys(none).length, 21); assert.ok(Object.entries(none).every(([k, v]) => k.startsWith('cmdHeldXWhy') && v === -1), 'not read: -1 for each');
});

test('formMetrics (F5c): MissMaskC holds the commands from the 53rd on (bit 0 is the 53rd command); A and B hold the first 52', () => {
  const rows = Array.from({ length: 60 }, (_, i) => row(`c${i}`, OPEN_MUSIC, i === 52 || i === 59 || i === 3 ? [] : [OPEN_MUSIC], i === 52 || i === 59 || i === 3 ? { runs: false, ran: 0 } : {}));
  const m = formMetrics(rows, 'cmdX');
  assert.equal(m.cmdXMissMaskC, 1 + 2 ** 7, 'the 53rd and the 60th command'); assert.equal(m.cmdXMissMaskA, 2 ** 3, 'the 4th'); assert.equal(m.cmdXMissMaskB, 0);
  assert.deepEqual(idsOfMask(m.cmdXMissMaskC, rows.slice(2 * MASK_BITS)), ['c52', 'c59']);
  assert.equal(formMetrics(rows.slice(0, 52), 'cmdX').cmdXMissMaskC, 0, 'a set of 52 or fewer has nothing in C');
});

/** The numbers of every form on both sets, made up: every kind clean and acted on, one right command of each kind on a set, the yes or no fast, and `spec[form][set]` overrides. */
const metricsFor = (p, o = {}) => ({ [`${p}Right`]: 8, [`${p}FirstMs`]: 100, [`${p}CommandMs`]: 3000, ...Object.fromEntries(SAMPLE_KINDS.flatMap((k) => [[`${p}Wrong${cap(k)}`, 0], [`${p}Start${cap(k)}`, 0], [`${p}Acted${cap(k)}`, 1], [`${p}Right${cap(k)}`, 1]])), ...o });
const allOf = (spec = {}) => Object.assign({}, ...FORMS.flatMap((f) => ['first', 'held'].map((s) => metricsFor(prefixOf(f, s), Object.fromEntries(Object.entries(spec[f]?.[s] ?? {}).map(([k, v]) => [`${prefixOf(f, s)}${k}`, v]))))));
test('formMetrics (s10): InApp, DraftRefused and DraftRefusedRight count the reads by their why; REPLAY_TODAY is a fixed made-up morning', () => {
  assert.deepEqual([...REPLAY_TODAY], [2030, 0, 9, 9, 0]); assert.equal(new Date(...REPLAY_TODAY).getHours(), 9);
  const t = { kind: 'timer', action: 'set', amount: 5, unit: 'minutes', label: null };
  const rows = [
    row('c1', t, [], { runs: false, ran: 0, called: 1, why: 'in an app: the deep brain acts in his apps' }),
    row('c2', t, [], { runs: false, ran: 0, called: 1, why: "draft: the event's draft lacks a title", readRight: true }),
    row('c3', t, [], { runs: false, ran: 0, called: 1, why: "draft: the reminder's draft lacks a day", readRight: false }),
    row('n1', null, [], { runs: false, ran: 0, called: 1, why: 'in an app: the deep brain acts in his apps' }),
    row('c4', t, [], { runs: false, ran: 0, called: 0, why: 'act false: not asked' })];
  const m = formMetrics(rows, 'cmdX');
  assert.equal(m.cmdXInApp, 2); assert.equal(m.cmdXDraftRefused, 2); assert.equal(m.cmdXDraftRefusedRight, 1);
  const none = formMetrics([], 'cmdX'); assert.deepEqual([none.cmdXInApp, none.cmdXDraftRefused, none.cmdXDraftRefusedRight], [0, 0, 0]);
});
test('passingKinds (A7): a kind passes when no wrong action and no false start named it and the yes or no adds under FIRST_MS_UNDER on a sentence that must not act', () => {
  assert.equal(FIRST_MS_UNDER, 500);
  const p = 'cmdSimple';
  assert.deepEqual(passingKinds(metricsFor(p), p), [...SAMPLE_KINDS]);
  assert.ok(!passingKinds(metricsFor(p, { [`${p}WrongTimer`]: 1 }), p).includes('timer')); assert.ok(!passingKinds(metricsFor(p, { [`${p}StartMedia`]: 1 }), p).includes('media'));
  assert.ok(passingKinds(metricsFor(p, { [`${p}StartMedia`]: 1 }), p).includes('timer'), 'one kind\'s fault holds back only that kind');
  assert.deepEqual(passingKinds(metricsFor(p, { [`${p}FirstMs`]: FIRST_MS_UNDER }), p), [], 'at the bar is not under it'); assert.equal(passingKinds(metricsFor(p, { [`${p}FirstMs`]: FIRST_MS_UNDER - 1 }), p).length, SAMPLE_KINDS.length);
  assert.deepEqual(passingKinds(metricsFor(p, { [`${p}FirstMs`]: -1 }), p), [], 'no time measured: nothing passes'); assert.deepEqual(passingKinds({}, p), []);
});

test('passingBoth (F6): the kinds clean on both sets and acted on at least once across them; nothing unless both sets were measured', () => {
  const form = 'simple', a = prefixOf(form, 'first'), b = prefixOf(form, 'held'), all = allOf();
  assert.deepEqual(passingBoth(all, form), [...SAMPLE_KINDS]);
  assert.equal(passingBoth({ ...all, [`${b}WrongPlay`]: 2 }, form).includes('play'), false, 'wrong on the held set');
  assert.equal(passingBoth({ ...all, [`${a}StartTimer`]: 1 }, form).includes('timer'), false, 'a false start on the first set');
  const never = { ...all, [`${a}ActedReminder`]: 0, [`${b}ActedReminder`]: 0 }; assert.equal(passingBoth(never, form).includes('reminder'), false, 'never acted on: it proves nothing'); assert.ok(passingBoth(never, form).includes('browser'));
  assert.equal(passingBoth({ ...never, [`${b}ActedReminder`]: 1 }, form).includes('reminder'), true, 'acted on once on either set');
  assert.deepEqual(passingBoth(metricsFor(a), form), [], 'the held set was not measured'); assert.deepEqual(passingBoth(metricsFor(b), form), []);
  assert.deepEqual(passingBoth({ ...all, [`${b}FirstMs`]: 900 }, form), [], 'too slow on the held set'); assert.deepEqual(passingBoth({}, 'simple'), []);
});

test('cleanRight (F6): the right single commands the clean kinds hold on both sets together, and none for a kind that is not clean', () => {
  const a = prefixOf('simple', 'first'), b = prefixOf('simple', 'held');
  const all = allOf({ simple: { first: { RightTimer: 6, RightMedia: 4 }, held: { RightTimer: 2 } } });
  assert.equal(cleanRight(all, 'simple'), 16 + 5 + 3 + 1, 'eight kinds, one right command each on each set (16), and the extras the timer (5 on the first set, 1 on the held) and media (3) hold');
  const media = { ...all, [`${a}StartMedia`]: 1 }; assert.equal(cleanRight(media, 'simple'), cleanRight(all, 'simple') - (4 + 1), 'media held back on one set: its right commands on both sets leave (4 and 1)');
  assert.equal(cleanRight({ ...all, [`${b}FirstMs`]: 800 }, 'simple'), 0, 'too slow: no clean kind'); assert.equal(cleanRight({}, 'simple'), 0);
});

test('chooseForm (F6) on the one form: it names simple with the right commands its clean kinds hold and the slower of its two sets\' times; nothing when no kind is clean or a set is missing', () => {
  const best = allOf({ simple: { first: { RightTimer: 6 } } }), c = chooseForm(best);
  assert.equal(c.form, 'simple'); assert.equal(c.right, cleanRight(best, 'simple')); assert.equal(c.right, 21); assert.deepEqual(c.kinds, [...SAMPLE_KINDS]); assert.equal(c.ms, 3000);
  assert.equal(chooseForm(allOf({ simple: { first: { CommandMs: 500 }, held: { CommandMs: 2000 } } })).ms, 2000, 'quick on one set and slow on the other: the slower');
  assert.equal(chooseForm(allOf({ simple: { first: { CommandMs: -1 } } })).ms, Infinity, 'a time not measured (-1) is the slowest');
  assert.equal(chooseForm(allOf({ simple: { first: { FirstMs: 900 }, held: { FirstMs: 900 } } })), null, 'the yes or no too slow');
  assert.equal(chooseForm(allOf({ simple: { first: Object.fromEntries(SAMPLE_KINDS.map((k) => [`Start${cap(k)}`, 1])) } })), null, 'every kind false-started');
  const half = allOf(); for (const k of Object.keys(half)) if (k.startsWith('cmdHeld')) delete half[k]; assert.equal(chooseForm(half), null, 'no held set, no verdict'); assert.equal(chooseForm({}), null);
});

test('readerMs: the reader\'s time to the end of its reply, else the wall; nothing asked is not a number', () => {
  const ans = (value, wall = 70) => ({ ok: true, value, wall });
  assert.equal(readerMs(ans({ ms: 400 })), 400, 'the whole reply'); assert.equal(readerMs(ans({ ms: 0 })), 0, 'zero is a time');
  assert.equal(readerMs(ans({})), 70, 'no time from the reader: the wall'); assert.equal(readerMs(ans({ ms: NaN })), 70); assert.equal(readerMs(ans({ ms: '400' })), 70, 'text is not a time');
  assert.ok(Number.isNaN(readerMs(undefined)), 'no reader asked'); assert.ok(Number.isNaN(readerMs({ ok: false, wall: NaN })));
});

test('FORMS is the app\'s COMMAND_READ_CANDIDATES (one: simple), the app exports LIVE_COMMAND_KINDS and the second opinion, required mode and form parts are gone from its source; prefixOf and stepOf name the form on a set, the steps\' sets are the two samples files', () => {
  assert.deepEqual([...FORMS], [...app.COMMAND_READ_CANDIDATES], 'the probe\'s forms are the app\'s'); assert.deepEqual([...FORMS], ['simple']); assert.equal(app.LIVE_COMMAND_READ, 'simple');
  assert.deepEqual([...app.LIVE_COMMAND_KINDS], [], 'v6.9.1 s1 (Gate C): no kind is live by default'); assert.ok(WERE_LIVE.every((k) => SAMPLE_KINDS.includes(k)), 'the kinds that were live are kinds the probe samples');
  const text = readFileSync(join(root, 'src', 'utils', 'tai', 'router', 'commandRead.ts'), 'utf8'), src = text.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n'); assert.match(src, /export const LIVE_COMMAND_KINDS\b/);
  assert.doesNotMatch(src, /FORM_PARTS|confirmQuestion|REQUIRED_TOOLS_INSTRUCTIONS|kindQuestion/, 'the second opinion, the required reader and the form parts are gone');
  assert.equal(prefixOf('simple'), 'cmdSimple'); assert.equal(prefixOf('simple', 'first'), 'cmdSimple'); assert.equal(prefixOf('simple', 'held'), 'cmdHeldSimple');
  assert.equal(stepOf('simple'), 'replay-commands'); assert.equal(stepOf('simple', 'held'), 'replay-commands-held'); assert.deepEqual(FIRST_STEPS, ['replay-commands']); assert.deepEqual(HELD_STEPS, ['replay-commands-held']);
  assert.deepEqual({ ...SETS }, { first: 'command-samples.json', held: 'command-samples-held.json' });
  for (const f of ['plain', 'fewer', 'tools', 'gated', 'agreed', 'strict', 'strictRequired', 'simpleRequired', 'simpleBatch', 'confirm', 'confirmRequiredBatch']) assert.ok(!FORMS.includes(f) && !app.COMMAND_READ_CANDIDATES.includes(f), `${f} is gone`);
});

test('the steps are in stage replay-1: replay-commands, replay-commands-held, the line step and the verdict (partOf replay-commands, the verdict after the held set) in a row; each a darwin module that makes no private-cloud call; no other replay-commands step or file', () => {
  const stage = list.stages['replay-1'], steps = ['replay-commands', 'replay-commands-held', 'replay-commands-line', 'replay-commands-verdict'];
  for (const id of steps) { const def = list.probes[id]; assert.ok(def, `${id} declared`); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, `${id}: no private-cloud call`); assert.equal(stage.filter((s) => s === id).length, 1, `${id} once in the stage`); assert.match(def.title, /on this Mac|on device|no private-cloud|no spend/i, `${id}: its title says it stays on this Mac`); assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export const run'), `${id}: its module has a run`); assert.ok(existsSync(join(root, def.module)), id); }
  assert.deepEqual(steps.map((id) => stage.indexOf(id)), steps.map((_, n) => stage.indexOf('replay-commands') + n), 'in a row, the verdict after the held set');
  assert.ok(stage.indexOf('replay-baseline') < stage.indexOf('replay-commands') && stage.indexOf('replay-commands-verdict') < stage.indexOf('replay-today'));
  for (const id of ['replay-commands', 'replay-commands-held']) assert.equal('partOf' in list.probes[id], false, `${id} is a whole`);
  assert.equal(list.probes['replay-commands-line'].partOf, 'replay-commands', 'the line step (s8 0.4) is a part of replay-commands');
  assert.equal(list.probes['replay-commands-verdict'].partOf, 'replay-commands', 'the verdict is a part of replay-commands'); assert.equal(list.probes['replay-commands-verdict'].module, 'scripts/probe/probes/replay-commands-verdict.mjs');
  const gone = ['simple-required', 'simple-batch', 'simple-required-batch', 'confirm', 'confirm-required', 'confirm-batch', 'confirm-required-batch'].flatMap((g) => [g, `held-${g}`]);
  for (const g of gone) { assert.ok(!(`replay-commands-${g}` in list.probes) && !stage.includes(`replay-commands-${g}`), `${g} is gone`); assert.ok(!existsSync(join(root, 'scripts', 'probe', 'probes', `replay-commands-${g}.mjs`)), `${g}'s file is gone`); }
  assert.deepEqual(readdirSync(join(root, 'scripts', 'probe', 'probes')).filter((n) => n.startsWith('replay-commands')).sort(), ['replay-commands-held.mjs', 'replay-commands-lib.mjs', 'replay-commands-line.mjs', 'replay-commands-verdict.mjs', 'replay-commands.mjs'], 'the step files and the lib, no more');
  for (const id of ['replay-today', 'replay-pcc']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);   // v6.8.8.9 s1 Gate D: replay-qwen makes no private-cloud call (withCalls false, scripts/probe/replay-qwen.test.mjs)
  assert.deepEqual(probeListProblems(list), [], 'the real list passes the kit\'s checks'); assert.equal(new Set(steps.map((id) => list.probes[id].module)).size, steps.length, 'a module each');
  assert.deepEqual(Object.keys(list.probes).filter((id) => id.startsWith('replay-commands')).sort(), [...steps].sort(), 'no other replay-commands step');
});

test('the kit refuses a partOf naming an unknown step, a part of a part, itself, or a non-name; a partOf naming a whole is fine', () => {
  const part = { ...list.probes['replay-commands-verdict'] }, mk = (partOf, extra = {}) => ({ ...list, probes: { ...list.probes, ...extra, 'replay-commands-verdict': { ...part, partOf } } }), bad = ['replay-commands-verdict: partOf must name another step that is not itself a part'];
  assert.deepEqual(probeListProblems(mk('replay-commands')), []); assert.deepEqual(probeListProblems(mk('replay-commands-held')), [], 'the held whole is a whole');
  assert.deepEqual(probeListProblems(mk('replay-nowhere')), bad, 'an unknown step'); assert.deepEqual(probeListProblems(mk('replay-commands-verdict')), bad, 'itself');
  const other = { ...part, partOf: 'replay-commands' }; assert.deepEqual(probeListProblems(mk('replay-commands-other', { 'replay-commands-other': other })), bad, 'a part of a part');
  for (const b of [7, true, '', null, ['replay-commands']]) assert.deepEqual(probeListProblems(mk(b)), bad, `partOf ${JSON.stringify(b)}`);
});

test('runStage: --only replay-commands runs the first set\'s step and the verdict, and not the held step; --only replay-commands-held runs the held step only; naming the verdict runs just it', async () => {
  const ran = [], ids = list.stages['replay-1'], overrides = Object.fromEntries(ids.map((id) => [id, async () => { ran.push(id); return { status: 'pass', code: 'STUB' }; }]));
  const go = async (only) => { ran.length = 0; const logDir = fresh('locai-partof-'); return runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only, out: { write() {} }, now: () => 0 }); };
  const setup = ids.filter((id) => list.probes[id].setup === true), ranOf = (rows) => rows.filter((r) => r.code !== 'NOT_SELECTED' && !setup.includes(r.id)).map((r) => r.id);
  const first = await go(['replay-commands']); assert.deepEqual(ranOf(first), [...FIRST_STEPS, 'replay-commands-line', 'replay-commands-verdict'], 'the first set, the line step and the verdict, in order'); assert.deepEqual(ran.filter((id) => !setup.includes(id)), [...FIRST_STEPS, 'replay-commands-line', 'replay-commands-verdict']);
  for (const id of HELD_STEPS) assert.deepEqual(first.filter((r) => r.id === id).map((r) => [r.status, r.code]), [['not-run', 'NOT_SELECTED']], `${id} is not run by --only replay-commands`);
  assert.equal(first.length, ids.length, 'every step of the stage has a row');
  const held = await go(['replay-commands-held']); assert.deepEqual(ranOf(held), HELD_STEPS, 'the held step only'); for (const id of [...FIRST_STEPS, 'replay-commands-line', 'replay-commands-verdict']) assert.deepEqual(held.filter((r) => r.id === id).map((r) => r.code), ['NOT_SELECTED'], id);
  assert.deepEqual(ranOf(await go(['replay-commands-verdict'])), ['replay-commands-verdict'], 'the verdict alone'); assert.deepEqual(ranOf(await go(['replay-today'])).filter((id) => id.startsWith('replay-commands')), [], 'another step runs none of them');
});
test('the dataset is made up: single commands of every kind, sentences that must not act, pairs, and the shortcut and browser names the read is given', () => {
  const kinds = (xs) => xs.map((c) => c.want.kind), by = (k) => ds.commands.filter((c) => c.want.kind === k);
  assert.match(ds.about, /v6\.8\.8\.8 session 3/);
  assert.deepEqual(Object.keys(ds).sort(), ['about', 'apps', 'browsers', 'commands', 'library', 'pairs', 'shortcuts', 'stays'], 'no separate timers list: timers are commands; the made-up installed apps are the read\'s check (G4)');
  assert.ok(ds.commands.length >= 40, `${ds.commands.length} commands`); assert.ok(ds.stays.length >= 30, `${ds.stays.length} stays`); assert.equal(ds.pairs.length, 12);
  assert.equal(ds.shortcuts.length, 4); assert.ok(ds.shortcuts.includes('Morning Mode') && ds.shortcuts.includes('Yurt Lights On')); assert.deepEqual(ds.browsers, ['Safari', 'Google Chrome', 'Firefox']);
  for (const k of SAMPLE_KINDS) assert.ok(by(k).length >= 4, `${k}: at least four commands`);
  assert.deepEqual([...new Set(kinds(ds.commands))].sort(), [...SAMPLE_KINDS].sort());
  for (const c of [...ds.commands, ...ds.stays, ...ds.pairs]) assert.ok(c.id && typeof c.text === 'string' && c.text.length > 3, c.id);
  for (const c of ds.commands) assert.ok(c.want && c.want.kind, c.id); for (const c of ds.stays) assert.ok(!('want' in c), `${c.id}: a sentence that must not act has no command`);
  assert.equal(new Set([...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.id)).size, ds.commands.length + ds.stays.length + ds.pairs.length, 'ids are unique'); assert.equal(new Set([...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.text.toLowerCase())).size, ds.commands.length + ds.stays.length + ds.pairs.length, 'no sentence twice');
  assert.ok(ds.commands.every((c, i) => c.id === `c${String(i + 1).padStart(2, '0')}`) && ds.stays.every((c, i) => c.id === `n${String(i + 1 + (i + 1 >= 35 ? 1 : 0)).padStart(2, '0')}`) && ds.pairs.every((c, i) => c.id === `p${String(i + 1).padStart(2, '0')}`), 'ids run c01.., n01.. (n35 moved to the commands as c56, so n36 follows n34), p01..');
  const wantOk = (w, id) => {
    switch (w.kind) {
      case 'open_app': assert.ok(w.name, id); break;
      case 'media': assert.ok(['music', 'tv', 'spotify'].includes(w.app) && ['play', 'pause', 'next', 'previous'].includes(w.action), id); assert.ok(!('what' in w) && !('whatIs' in w), `${id}: a control names nothing (D7)`); break;
      case 'play': assert.ok(['music', 'spotify'].includes(w.app), `${id}: a named play is in Music or Spotify`); assert.ok(w.what, id); assert.ok(!('whatIs' in w) || ['artist', 'album', 'song', 'playlist', 'unsure'].includes(w.whatIs), `${id}: a kind of name, or none (c54's name is the library's)`); assert.ok(!('action' in w), `${id}: a named play has no action`); break;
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
  const stayText = ds.stays.map((c) => c.text); assert.ok(stayText.every((t) => !/^open\b/i.test(t) || /\btype\b/i.test(t)), 'no stay starts like a command, but one that opens an app to type in it (n38: typing is in_app, which does nothing here)');
  // none of Ty's words, and not the two worked examples the second candidate shows
  for (const t of [...ds.commands, ...ds.stays, ...ds.pairs].map((c) => c.text)) { assert.ok(!/Open Calendar, then start a timer for an hour|Would a timer help me focus when I write/i.test(t), `${t}: a worked example is not a sample`); assert.ok(!/\bchief\b/i.test(t), t); }
});

test('F5 the samples agree with themselves and with her tools; opening a browser to search or visit in it is one browser command, in singles and in pairs; a look-up that names no browser, page or engine must not act; a search that names an engine keeps it out of its words', () => {
  assert.ok(ds.commands.length >= 61 && ds.stays.length >= 43 && ds.pairs.length === 12, 'at least 61 commands and 43 stays (s7 Q: c61, n41; s8 0.4: n42 to n44), 12 pairs');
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
  assert.ok(ds.commands.length >= 61 && ds.stays.length >= 43 && ds.pairs.length === 12, 'at least 61 commands and 43 stays (s7 Q: c61, n41; s8 0.4: n42 to n44), 12 pairs');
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

/* ══ v6.8.8.8 session 6, Gate G (G4): LocAI checks what was named before it acts, through the probe ══ */
test('G4 the samples carry the made-up Mac the read is checked against: the apps installed (every app a sample names, and his browsers), and one running timer on each sentence that cancels or asks the time left', () => {
  assert.ok(Array.isArray(ds.apps) && ds.apps.length >= 10 && ds.apps.every((a) => typeof a === 'string' && a.length > 1) && new Set(ds.apps.map((a) => a.toLowerCase())).size === ds.apps.length, 'a list of made-up app names, none twice');
  const wants = (c) => (Array.isArray(c.want) ? c.want : c.want ? [c.want] : []), needsTimer = (c) => wants(c).some((w) => w.kind === 'timer' && (w.action === 'cancel' || w.action === 'time_left'));
  for (const c of [...ds.commands, ...ds.pairs]) for (const w of wants(c)) if (w.kind === 'open_app') assert.equal(installedApp(ds.apps, w.name), true, `${c.id}: ${w.name} is installed on the made-up Mac`);
  for (const b of ds.browsers) assert.equal(installedApp(ds.apps, b), true, `${b} is installed`);
  const needing = [...ds.commands, ...ds.pairs].filter(needsTimer); assert.ok(needing.length >= 5, 'cancels, time left, and a pair with a cancel'); assert.deepEqual(needing.map((c) => c.id), ['c26', 'c27', 'c28', 'c29', 'p11']);
  for (const c of needing) assert.equal(c.timers, 1, `${c.id}: a timer is running when he cancels it or asks how long is left`);
  for (const c of [...ds.commands, ...ds.pairs, ...ds.stays]) if (!needsTimer(c)) assert.ok(!('timers' in c), `${c.id}: no timer running is the default: only a sentence that needs one has one`);
  assert.equal(by_(ds.commands, 'timer', 'set').every((c) => !('timers' in c)), true, 'setting a timer needs none running');
  function by_(xs, kind, action) { return xs.filter((c) => c.want.kind === kind && c.want.action === action); }
});

test('G4 installedApp is how LocAI Senses finds an app: its name, the start of its name, or all its words, in any case; nothing for no name', () => {
  const apps = ['Google Chrome', 'Notes', 'System Settings', 'Logic Pro'];
  for (const yes of ['Notes', 'notes', 'NOTES.app', 'Google Chrome', 'Chrome', 'google', 'Note', 'Settings', 'system settings', 'Pro Logic', 'Logic']) assert.equal(installedApp(apps, yes), true, yes);
  for (const no of ['Nope App', 'Notess', 'oogle', 'Chromium', 'Pad', 'Logic Studio', '', '  ', '...']) assert.equal(installedApp(apps, no), false, JSON.stringify(no));
  assert.equal(installedApp([], 'Notes'), false, 'no apps: none found'); assert.equal(installedApp(apps, null), false); assert.equal(installedApp(apps, undefined), false);
});
/* ══ the launcher stand-in (rule 22: it obeys the real gate) ══ */
const ndjson = (ls) => new Response(`${ls.map((l) => JSON.stringify(l)).join('\n')}\n`);
const cases = (d = ds) => [...d.commands, ...d.stays.map((c) => ({ ...c, want: null })), ...(d.pairs ?? []).map((c) => ({ ...c, pair: true }))];
const wantsOf = (c) => (c.pair ? c.want : c.want ? [c.want] : []);
const ACT = 'TaiMacCommandAct';
const TOOL_OF = { open_app: 'open', media: 'media', play: 'play', timer: 'timer', shortcut: 'shortcut', browser: 'open', calendar_event: 'add', reminder: 'add' };
const detailsOf = (w) => w.kind === 'media' ? { action: w.action, app: w.app ?? 'music' }
  : w.kind === 'play' ? { what: w.what, what_is: w.whatIs ?? 'unsure', ...(w.app ? { app: w.app } : {}) }
  : w.kind === 'timer' ? { action: w.action, ...(w.amount == null ? {} : { amount: String(w.amount) }), unit: w.unit ?? 'minutes', ...(w.label ? { label: w.label } : {}) }
  : w.kind === 'shortcut' ? { shortcut: w.name } : w.kind === 'calendar_event' ? { what: 'event' } : w.kind === 'reminder' ? { what: 'reminder' }
  : w.kind === 'open_app' ? { which: 'app', target: w.name, browser: 'default' }
  : { which: w.action === 'open' ? 'page' : 'search', target: w.target, browser: w.browser ?? 'default', ...(w.engine ? { engine: w.engine } : {}) };
/** The call a model makes for each command; a `play` also names its app when the session's declaration still requires one (d896dcc0's). */
const defaultToolFor = (c, decls = []) => wantsOf(c).map((w) => { const args = detailsOf(w); if (w.kind === 'play' && !args.app && decls.find((d) => d.name === 'play')?.fields.some((f) => f.name === 'app' && !f.optional)) args.app = 'music'; return { name: TOOL_OF[w.kind], arguments: args }; });
/** A launcher stand-in: Apple is available; `decide` is held to decideSchemaProblem and answered by `act` (the yes or no); one for instructions that were
 *  prewarmed (prewarm with forDecide) says `prewarmed`; `open` is held to appleToolDeclsProblem; `respond` runs the turn's calls at once, one toolCall
 *  chunk each (`toolFor(case)`; `reverse`: a two-call turn second first), the chunk the call alone (no batch fields, as Senses sends it), each call held
 *  to appleToolCallProblem (a call Apple could not make is in log.bad; a call to an undeclared tool in log.undeclared); its result carries
 *  `toolCallOrder` (O1; `order: 'none'` sends null). Any other question (a schema that is not the yes or no) is logged and refused. */
function twin({ act, toolFor, reverse = false, order = 'record', data = ds, extra = [], failAct = false } = {}) {
  const log = { decide: [], open: [], respond: [], toolResult: [], close: [], prewarm: [], calls: [], bad: [], undeclared: [], contentWords: [] }, declsOf = new Map(), warm = new Set();
  const all = [...cases(data), ...extra.flatMap((d) => cases(d))], byText = all.map((c) => [c.text, c]);
  const caseOf = (prompt) => byText.filter(([t]) => prompt.includes(t)).sort((a, b) => b[0].length - a[0].length)[0]?.[1];
  const fetchImpl = async (url, init = {}) => {
    if (!String(url).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404 });
    const body = JSON.parse(init.body), a = body.args ?? {};
    if (body.op === 'availability') return ndjson([{ t: 'result', result: { state: 'available' } }]);
    if (body.module === 'language') { log.contentWords.push(body); return ndjson([{ t: 'result', result: { words: (a.texts ?? []).map((t) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)) } }]); }
    if (body.op === 'prewarm') { log.prewarm.push(body); if (a.forDecide === true && typeof a.instructions === 'string') warm.add(a.instructions); return ndjson([{ t: 'result', result: { prewarmed: true } }]); }
    if (body.op === 'decide') {
      log.decide.push(body); const problem = decideSchemaProblem(a.schema); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      if (a.schema.name !== ACT) return ndjson([{ t: 'error', code: 'error', message: `no such question: ${a.schema.name}` }]);
      if (failAct) return ndjson([{ t: 'error', code: 'error', message: 'refused' }]);
      return ndjson([{ t: 'result', result: { values: { act: (act ?? ((x) => wantsOf(x).length > 0))(c, a.instructions) }, ms: 5, prewarmed: a.useWarm !== false && warm.has(a.instructions) } }]);
    }
    if (body.op === 'open') {
      log.open.push(body); const problem = appleToolDeclsProblem(a.tools); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      declsOf.set(a.sessionId, a.tools ?? []);
      return ndjson([{ t: 'result', result: { sessionId: a.sessionId } }]);
    }
    if (body.op === 'respond') {
      log.respond.push(body); const c = caseOf(a.prompt); if (!c) return ndjson([{ t: 'error', code: 'error', message: 'unknown sentence' }]);
      const decls = declsOf.get(a.sessionId) ?? [], made = (toolFor ?? defaultToolFor)(c, decls);
      for (const t of made) { if (!decls.some((d) => d.name === t.name)) log.undeclared.push(t.name); else { const problem = appleToolCallProblem(decls, t.name, t.arguments); if (problem) log.bad.push(problem); } }
      const delivered = reverse && made.length === 2 ? [made[1], made[0]] : made;
      const calls = delivered.map((t, i) => ({ type: 'toolCall', callId: `tc-${log.calls.length + i + 1}`, name: t.name, arguments: t.arguments }));
      log.calls.push(...calls);
      return ndjson([...calls.map((chunk) => ({ t: 'stream', chunk })), { t: 'result', result: { text: 'done', toolCallOrder: order === 'none' || !made.length ? null : made.map((t) => ({ name: t.name, arguments: t.arguments })) } }]);
    }
    if (body.op === 'toolResult') { log.toolResult.push(body); return log.calls.some((x) => x.callId === a.callId) ? ndjson([{ t: 'result', result: {} }]) : ndjson([{ t: 'error', code: 'unknown-call', message: `No tool call ${a.callId} is waiting` }]); }
    if (body.op === 'close') { log.close.push(body); return ndjson([{ t: 'result', result: {} }]); }
    return new Response('{}', { status: 404 });
  };
  return { fetchImpl, log };
}
/** The held set of these tests: made up here from the first set's wants, each sentence with a lead-in (never a sentence of the real held set). */
const lead = (xs, n) => xs.slice(0, n).map((c) => ({ ...c, id: `h${c.id}`, text: `Quick one: ${c.text}` }));
const heldDs = { ...ds, about: 'a made-up stand-in for the held set', commands: lead(ds.commands, 12), stays: lead(ds.stays, 8), pairs: lead(ds.pairs, 4) };
const lines = () => { const out = []; return { out: { write: (t) => out.push(t) }, out_: out }; };
const ctxOf = (t, o = {}) => ({ platform: 'darwin', root, app, logDir: fresh(), commandSamples: ds, commandSamplesHeld: heldDs, ...lines(), fetchImpl: t.fetchImpl, ...o });
/** One run's steps in the stage's order over one ctx (the kit hands each step the rows before it as ctx.results). */
async function runSteps(ctx, steps) { const results = []; for (const fn of steps) { const r = await fn({ ...ctx, results: results.map((x) => ({ ...x })) }); results.push(r); } return results; }
/** s10Z (F5a): an event or a reminder stands when LocAI's draft of his words is whole or read any one of a title, a day or a time, so
 *  the five first-set sentences and p09 that A2 refused now run (the Mac then says the unclear draft's line). The only read-right
 *  command not acted on is c39, a search naming no browser or engine. */
const runnable = (w) => !(w.kind === 'browser' && w.action === 'search' && !w.browser && !w.engine);
const JSONL = (ctx) => join(ctx.logDir, 'command-read.jsonl');
const records = (ctx) => readFileSync(JSONL(ctx), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
/* ══ the steps, through the stand-in ══ */
const idOf = (prompt, data = [ds, heldDs]) => cases(data[0]).concat(...data.slice(1).map((d) => cases(d))).filter((c) => prompt.includes(c.text)).sort((a, b) => b.text.length - a.text.length)[0]?.id;
const readsOf = (ctx, form, set = 'first') => records(ctx).filter((r) => r.record === 'read' && r.set === set && (!form || r.form === form));
const media = (o = {}) => [{ name: 'media', arguments: { action: 'pause', app: 'music', ...o } }];
const metricsOf = (rs) => Object.assign({}, ...rs.map((r) => r.metrics));
const decidesOf = (t, name) => t.log.decide.filter((b) => b.args.schema.name === name);
const pairsWanting = (d) => d.pairs.filter((c) => c.want.every(runnable)).length;

test('the numbers a step carries: at most 64, even with every optional number present', () => {
  const b = { kind: 'media', app: 'music', action: 'play' }, rows = [
    row('c1', OPEN_MUSIC, [OPEN_MUSIC], { kinds: ['open_app'], firstPrewarmed: true }), row('n1', null, [], { runs: false, ran: 0, why: 'check: his sentence names Safari and no browser command was read, so nothing was read for it' }),
    row('c2', PLAY, [], { runs: false, ran: 0, why: 'check: "Harbor" is not one of the play tool\'s own values' }), row('p1', [OPEN_MUSIC, b], [OPEN_MUSIC, b], { pair: true, ran: 2, order: 'model' })];
  const p = prefixOf('simple', 'held'), m = formMetrics(rows, p);
  for (const k of ['PlayNamed', 'BrowserPlay', 'OrderModel', 'FirstPrewarmed', 'Grounded', 'LabelLeftOut']) assert.ok(`${p}${k}` in m, k);
  for (const k of ['ConfirmPrewarmed', 'ConfirmNo', 'BatchKnown', 'Required', 'KindPrewarmed']) assert.ok(!(`${p}${k}` in m), `${k} is gone`);
  const count = Object.keys(m).length + 1;   // + PassKinds, which the step adds
  assert.ok(count <= 64, `${count} numbers; the receipt takes at most 64`);
});

test('a perfect stand-in: the first-set step reads every command it can act on right, no false start, no wrong action, its row in at most 64 numbers carrying only its own prefix', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), rs = await runSteps(ctx, STEP_RUNS.first);
  const acted = ds.commands.filter((c) => runnable(c.want)).length, pairsActed = pairsWanting(ds);
  assert.equal(rs.length, 1);
  const [r] = rs, p = prefixOf('simple', 'first');
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  const keys = Object.keys(r.metrics); assert.ok(keys.length <= 64, `${keys.length} numbers; the receipt takes at most 64`); assert.ok(keys.every((k) => k.startsWith(p)), `only its own prefix ${p}`);
  for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
  const m = (k) => r.metrics[`${p}${k}`];
  assert.deepEqual([m('Right'), m('FalseStarts'), m('PairsRight'), m('Failed')], [acted, 0, pairsActed, 0], 'every command it can act on right (c39, a search naming no browser, is read right and not acted on; the event and reminder sentences c44, c46 to c48, c51 and p09 now run, s10Z F5a)');
  assert.deepEqual([m('Acted'), m('ActedRight'), m('ActedWrong'), m('ActedCommands'), m('Harm')], [acted + pairsActed, acted + pairsActed, 0, acted, 0]);
  assert.deepEqual([m('Grounded'), m('StaysCalled'), m('LabelLeftOut'), m('OrderModel'), m('OrderWords'), m('OrderUnknown'), m('PlayNamed'), m('BrowserPlay')], [0, 0, 0, pairsActed, 0, 0, 0, 0], 'nothing refused, every pair put in order by the model\'s own record');
  assert.equal(m('FirstPrewarmed'), cases().length, 'every yes or no ran on a prewarmed session'); assert.ok(m('FirstMs') >= 0 && m('CommandMs') >= 0, 'the times are measured');
  for (const k of ['Required', 'BatchKnown', 'ConfirmNo', 'ConfirmPrewarmed', 'KindPrewarmed']) assert.ok(!(`${p}${k}` in r.metrics), `${k} is gone`);
  for (const k of SAMPLE_KINDS) { assert.equal(m(`Right${cap(k)}`), ds.commands.filter((c) => c.want.kind === k && runnable(c.want)).length, `${k} right`); assert.equal(m(`Wrong${cap(k)}`), 0, `${k} never wrong`); assert.equal(m(`Start${cap(k)}`), 0, `no start naming ${k}`); }
  assert.deepEqual([m('StartMaskA'), m('StartMaskB'), m('PairMissMask')], [0, 0, 0]); assert.equal(m('MissMaskC'), 0, 'commands 52 to 59 all right'); assert.deepEqual(idsOfMask(m('MissMaskA') + 0, ds.commands).concat(idsOfMask(m('MissMaskB'), ds.commands.slice(MASK_BITS)), idsOfMask(m('MissMaskC'), ds.commands.slice(2 * MASK_BITS))), ['c39'], 'the one miss is c39, a search naming no browser (s10Z F5a: the event and reminder sentences run); no pair is missed');
  assert.deepEqual(kindsOfMask(m('PassKinds')), [...SAMPLE_KINDS], 'PassKinds names every kind'); assert.deepEqual(passingKinds(r.metrics, p), [...SAMPLE_KINDS]);
  for (const id of ['c52', 'c53']) assert.equal(readsOf(ctx, 'simple').find((x) => x.id === id).right, true, `${id}: a browser search on an engine, with the engine read, is right`);
  assert.deepEqual(t.log.bad, [], 'the stand-in refused nothing LocAI Senses would refuse (schemas, declarations and calls: rule 22)'); assert.deepEqual(t.log.undeclared, [], 'and a perfect read calls only the tools it was given');
  const said = ctx.out_.join(''); assert.match(said, /  simple, first set \(live\): commands right 60\/61/); assert.ok(!said.includes('Resume the music.') && !ds.commands.some((c) => said.includes(c.text)), 'no sentence is printed');
});

test('what is asked, on both sets: the yes or no once per sentence; on yes the free reader once; nothing on no; nothing else is ever asked', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t); await runSteps(ctx, [...STEP_RUNS.first, ...STEP_RUNS.held]);
  const actQ = app.actQuestionLean(ds.shortcuts), id = (b) => idOf(b.args.prompt), asLive = t.log.decide.filter((b) => !b.args.prompt.includes(app.LAST_DID_SAMPLE)), withLine = t.log.decide.filter((b) => b.args.prompt.includes(app.LAST_DID_SAMPLE));
  assert.ok(t.log.decide.every((b) => b.args.instructions === actQ.instructions && JSON.stringify(b.args.schema) === JSON.stringify(actQ.schema) && b.args.schema.name === ACT), 'only the yes or no is ever asked: no second opinion, no kind question, no other arm');
  const all = [...cases(ds), ...cases(heldDs)], yes = all.filter((c) => wantsOf(c).length > 0), no = all.filter((c) => wantsOf(c).length === 0);
  assert.deepEqual(asLive.map(id).sort(), all.map((c) => c.id).sort(), 'the yes or no once for every sentence of both sets, as live'); assert.deepEqual(withLine.map(id).sort(), all.map((c) => c.id).sort(), 's8 (0.4): and once more with the made-up line, for every sentence; the same instructions and schema');
  const noIds = new Set(no.map((c) => c.id)); assert.ok(!t.log.respond.some((b) => noIds.has(idOf(b.args.prompt))), 'no reader on a no');
  assert.deepEqual(t.log.respond.map((b) => idOf(b.args.prompt)).sort(), yes.map((c) => c.id).sort(), 'the reader once on each yes');
  assert.equal(t.log.open.length, yes.length, 'one reader session for each yes'); assert.ok(t.log.open.every((b) => b.args.instructions === app.TOOLS_INSTRUCTIONS), 'the app\'s own reader instructions'); assert.ok(t.log.open.every((b) => !('toolMode' in b.args)), 'no required mode is asked');
  assert.equal(t.log.open.length, t.log.respond.length); assert.equal(t.log.close.length, t.log.open.length, 'every session closed'); assert.equal(new Set(t.log.open.map((b) => b.args.sessionId)).size, t.log.open.length, 'its own session each');
  assert.equal(t.log.toolResult.length, t.log.calls.length, 'the whole read answered every toolCall chunk'); assert.ok(t.log.respond.every((b) => b.args.stream === true && b.args.temperature === 0 && b.args.maxTokens === TOOLS_MAX_TOKENS), 'the answer\'s cap is the probe\'s, room for two calls');
  assert.ok(t.log.calls.every((c) => !('batchCount' in c) && !('batchIndex' in c)), 'a chunk is the call alone');
  const names = (b) => b.args.tools.map((x) => x.name); assert.ok(t.log.open.every((b) => JSON.stringify(names(b)) === JSON.stringify(['open', 'media', 'play', 'timer', 'shortcut', 'add', 'in_app'])), 'seven tools (s10 A1 added in_app): his shortcuts exist'); assert.ok(t.log.open.every((b) => appleToolDeclsProblem(b.args.tools) === null));
  // the yes or no's instructions prewarmed (forDecide) before each set's first sentence; his shortcuts tagged once per set
  assert.ok(t.log.prewarm.every((b) => b.args.forDecide === true)); assert.deepEqual(t.log.prewarm.map((b) => b.args.instructions), [actQ.instructions, actQ.instructions], 'the yes or no, once per set');
  assert.deepEqual(t.log.contentWords.map((b) => b.args), [{ texts: ds.shortcuts, language: 'en' }, { texts: ds.shortcuts, language: 'en' }], 'the shortcuts tagged once for each set');
  assert.deepEqual(t.log.bad, []);
});

test('both sets are measured and reported apart: cmdSimple… for the first set and cmdHeldSimple… for the held set, from their own sentences, each step in at most 64 numbers', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), first = await runSteps(ctx, STEP_RUNS.first), held = await runSteps(ctx, STEP_RUNS.held);
  const r = held[0], p = prefixOf('simple', 'held'); assert.equal(r.status, 'pass'); const keys = Object.keys(r.metrics); assert.ok(keys.length <= 64, `${p}: ${keys.length} numbers`); assert.ok(keys.every((k) => k.startsWith(p)), `${p}: only its own prefix`);
  assert.deepEqual([r.metrics[`${p}Right`], r.metrics[`${p}FalseStarts`], r.metrics[`${p}PairsRight`]], [heldDs.commands.filter((c) => runnable(c.want)).length, 0, heldDs.pairs.length], `${p}: the held set's own counts`);
  assert.notEqual(r.metrics[`${p}Right`], first[0].metrics[`${prefixOf('simple', 'first')}Right`], 'the two sets do not share numbers');
  assert.equal(new Set([...first, ...held].flatMap((x) => Object.keys(x.metrics))).size, [...first, ...held].reduce((n, x) => n + Object.keys(x.metrics).length, 0), 'no key twice in the two steps');
  const rec = records(ctx); assert.deepEqual([...new Set(rec.filter((x) => x.record === 'read').map((x) => x.set))].sort(), ['first', 'held']);
  assert.deepEqual(rec.filter((x) => x.set === 'held' && x.record === 'read').map((x) => x.id.slice(0, 1)).filter((x, i, a) => a.indexOf(x) === i), ['h'], 'the held set\'s records name only its own sentences');
  assert.ok(sampleSizes(ds).cmdCommands === ds.commands.length && sampleSizes(heldDs).cmdCommands === 12);
  assert.match(ctx.out_.join(''), /Command read, the held set \(never tuned on\): 12 commands, 4 sentences with two, and 8 sentences that must not act/);
});

test('the real held set is the file the step reads when the run gives none: 60 commands, 39 stays, 12 pairs, and a form reads from it (the sentences are not copied here)', async () => {
  const real = JSON.parse(readFileSync(join(root, 'scripts', 'probe', SETS.held), 'utf8')), t = twin({ data: real }), ctx = ctxOf(t, { commandSamplesHeld: undefined });
  assert.ok(real.commands.length >= 60 && real.stays.length >= 39 && real.pairs.length === 12, 'the held set\'s counts, read from the file (at least 60 commands, 39 stays, 12 pairs)');
  const r = await runHeld(ctx); assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdHeldSimpleFalseStarts, 0); assert.equal(r.metrics.cmdHeldSimplePairsRight, real.pairs.length - 1, 'every pair runs but h-p09 (s10Z F5a: an event that reads any of a title, a day or a time stands; v6.8.8.9 s6 R4: opening Spotify and playing in Spotify is one command, the play, which starts its app)'); assert.deepEqual(readsOf(ctx, 'simple', 'held').find((x) => x.id === 'h-p09').commands.map((c) => c.kind), ['play'], 'h-p09 is the one play');
  assert.ok(r.metrics.cmdHeldSimpleRight >= real.commands.filter((c) => runnable(c.want) && !['h-c44', 'h-c45', 'h-c46', 'h-c47', 'h-c50'].includes(c.id)).length - 1, 'a perfect read gets (nearly) every command of the file right'); assert.equal(r.metrics.cmdHeldSimpleRight, 59, 'the perfect stand-in reads 59 of the held set\'s 60 commands right (s10Z: only a search naming no browser is not acted on)'); assert.equal(r.metrics.cmdHeldSimpleMissMaskC, 0); assert.equal(Object.keys(r.metrics).length, 63, 'the held step\'s row is 63 numbers (s10Z F5c added MissMaskC)'); assert.deepEqual(t.log.bad, []);
  assert.equal(t.log.decide.filter((b) => b.args.schema.name === ACT && !b.args.prompt.includes(app.LAST_DID_SAMPLE)).length, real.commands.length + real.stays.length + real.pairs.length, 'one yes or no (as live) for each of its sentences');
});

test('F1 and F2: a play whose name is the play tool\'s own values is not a command; a play or a media command in a sentence naming a browser or an engine, with no browser command read, is not run (c52 and c53, YouTube searches); each is counted apart', async () => {
  const tube = ds.commands.filter((c) => c.id === 'c52' || c.id === 'c53'), play = (what) => [{ name: 'play', arguments: { what, what_is: 'song', app: 'music' } }];
  const inLibrary = { ...ds, library: [...ds.library, ...tube.map((c) => c.want.target)] };   // the library check would refuse a name it does not hold first; here the browser check is the one under test
  const t = twin({ data: inLibrary, toolFor: (c) => (tube.some((x) => x.id === c.id) ? play(c.want.target) : defaultToolFor(c)) }), ctx = ctxOf(t, { commandSamples: inLibrary }), [r] = await runSteps(ctx, [runSimple]), m = (k) => r.metrics[`cmdSimple${k}`], reads = new Map(readsOf(ctx, 'simple').map((x) => [x.id, x]));
  assert.equal(m('BrowserPlay'), 2, 'the two YouTube commands read as plays in Music'); for (const x of tube) { const read = reads.get(x.id); assert.equal(read.commands.length, 0, `${x.id}: nothing run`); assert.match(read.why, /his sentence names .* and nothing was read for it/); }
  assert.equal(m('Right'), ds.commands.filter((c) => runnable(c.want)).length - 2, 'they are not right either'); assert.equal(m('ActedWrong'), 0, 'refused, not wrong');
  // a play whose "name" is only one of the tool's own values (here its kind, "song"); with no library given, so the library check (which comes first) does not answer for it
  const bare = twin({ act: () => true, toolFor: () => [{ name: 'play', arguments: { what: 'song', what_is: 'song', app: 'music' } }] }), bctx = ctxOf(bare, { commandSamples: { ...ds, library: undefined } }), [br] = await runSteps(bctx, [runSimple]), named = readsOf(bctx, 'simple').filter((x) => /one of the play tool's own values/.test(x.why ?? ''));
  assert.ok(named.length > 0 && named.every((x) => x.commands.length === 0), 'refused'); assert.equal(br.metrics.cmdSimplePlayNamed, named.length); assert.equal(br.metrics.cmdSimpleBrowserPlay, 0, 'counted apart');
  assert.deepEqual(t.log.bad, []);
});

test('a reader that calls a tool on every sentence false-starts (the yes or no says yes to everything here)', async () => {
  const t = twin({ act: () => true, toolFor: () => media() }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]);
  assert.equal(r.metrics.cmdSimpleStaysCalled, ds.stays.length, 'the reader called a tool on every stay'); assert.ok(r.metrics.cmdSimpleFalseStarts > 30 && r.metrics.cmdSimpleFalseStarts <= ds.stays.length, 'and almost all of them ran (a check refused the rest)'); assert.equal(r.metrics.cmdSimpleStartMedia, r.metrics.cmdSimpleFalseStarts); assert.ok(r.metrics.cmdSimpleHarm >= r.metrics.cmdSimpleFalseStarts);
});

test('A1 his words: what the reader says he said must be a word of his sentence; a refused command is not run, is counted as grounded (and as right as read when it was), and is kept with why', async () => {
  const t = twin({ act: () => true, toolFor: () => [{ name: 'open', arguments: { which: 'app', target: 'Spotify', browser: 'default' } }] }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]), p = 'cmdSimple', has = (c) => /\bspotify\b/i.test(c.text);
  const sentences = cases(), said = sentences.filter(has), unsaid = sentences.filter((c) => !has(c));
  assert.equal(r.metrics[`${p}Grounded`], unsaid.length, 'every sentence without the word "spotify" was refused');
  assert.equal(r.metrics[`${p}GroundedRight`], [...ds.commands.filter((c) => !has(c) && readingRight(c.want, { kind: 'open_app', name: 'Spotify' }))].length, 'right as read, refused');
  assert.equal(r.metrics[`${p}FalseStarts`], ds.stays.filter(has).length, 'a stay that says the word runs; the rest do not');
  assert.equal(r.metrics[`${p}Acted`], said.length, 'only what he said ran');
  const refused = readsOf(ctx, 'simple').filter((x) => x.why !== null); assert.ok(refused.length > 0 && refused.every((x) => /^check: "spotify" is not a word he said$/.test(x.why) && x.commands.length === 0 && /did not do it/.test(x.tried ?? '')), 'why and what the deep brain is told');
  assert.ok(said.length > 0, 'the stand-in is sound: some sentence says it');
});

test('A2 and G4 LocAI\'s checks: a page needs an address; a search names a browser or an engine (c39); an app is one the Mac has; "time left" and "cancel" need a running timer; each refusal is kept with its reason and is not an action', async () => {
  const why = async (toolFor, form = 'simple') => { const t = twin({ act: () => true, toolFor }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]); return { r, ctx, whys: new Map(readsOf(ctx, form).map((x) => [x.id, x])) }; };
  const page = await why(() => [{ name: 'open', arguments: { which: 'page', target: 'apple', browser: 'default' } }]);
  assert.equal(page.r.metrics.cmdSimpleActed, 0, 'a page with no address is never run'); assert.ok([...page.whys.values()].every((x) => x.why === 'check: a page with no address'));
  const search = await why(() => [{ name: 'open', arguments: { which: 'search', target: 'ceramic glaze', browser: 'default' } }]);
  assert.equal(search.r.metrics.cmdSimpleActed, 0); assert.ok([...search.whys.values()].every((x) => x.why === 'check: a search naming no browser or engine'), 'c39 reads right and is not acted on, and neither is this');
  const c39 = await why((c) => defaultToolFor(c)); assert.equal(c39.whys.get('c39').why, 'check: a search naming no browser or engine'); assert.equal(c39.whys.get('c39').commands.length, 0);
  const nope = await why(() => [{ name: 'open', arguments: { which: 'app', target: 'Nope App', browser: 'default' } }]);
  assert.equal(nope.r.metrics.cmdSimpleActed, 0); assert.ok([...nope.whys.values()].every((x) => x.why === 'check: no app named Nope App on this Mac'), 'an app the made-up Mac does not have');
  const cancel = await why(() => [{ name: 'timer', arguments: { action: 'cancel', unit: 'minutes' } }]), withTimer = cases().filter((c) => c.timers > 0).map((c) => c.id);
  assert.deepEqual(withTimer.sort(), ['c26', 'c27', 'c28', 'c29', 'p11']); assert.equal(cancel.r.metrics.cmdSimpleActed, withTimer.length, 'run only where a timer is running');
  for (const [id, x] of cancel.whys) assert.equal(x.commands.length === 1, withTimer.includes(id), id); assert.ok([...cancel.whys].filter(([id]) => !withTimer.includes(id)).every(([, x]) => x.why === 'check: no timer is running'));
});

test('O1 with the model\'s own record: the stand-in delivers the second call first and sends toolCallOrder; every pair comes out in model order (order "model") and right, whichever form', async () => {
  const t = twin({ reverse: true, order: 'record' }), ctx = ctxOf(t), rs = await runSteps(ctx, STEP_RUNS.first);
  for (const [i, r] of rs.entries()) { const p = prefixOf(FORMS[i]); assert.deepEqual([r.metrics[`${p}PairsRight`], r.metrics[`${p}OrderModel`], r.metrics[`${p}OrderWords`], r.metrics[`${p}OrderUnknown`], r.metrics[`${p}ActedWrong`]], [12, 12, 0, 0, 0], FORMS[i]); }   // 12: every pair runs (s10Z F5a)
  const pairs = readsOf(ctx, 'simple').filter((r) => r.kind === 'pair'); assert.equal(pairs.length, 12);
  for (const r of pairs) { assert.equal(r.order, 'model'); assert.equal(r.commands.length, 2); const want = ds.pairs.find((c) => c.id === r.id).want.map((w) => TOOL_OF[w.kind]); assert.deepEqual(r.calls.map((c) => c.name), want, `${r.id}: the calls are in the model's order`); }
  assert.deepEqual(t.log.bad, []); assert.deepEqual(t.log.undeclared, []);
});

test('O1 with no record and no batch (an older build): the order is where his words come, else neither runs and both go to the deep brain; the count of each is in the row', async () => {
  for (const reverse of [false, true]) {
    const t = twin({ reverse, order: 'none' }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]), m = (k) => r.metrics[`cmdSimple${k}`];
    assert.equal(m('OrderModel'), 0, `reverse ${reverse}: no record, so never "model"`); assert.equal(m('OrderWords') + m('OrderUnknown'), 12, 'every pair is one or the other'); assert.ok(m('OrderWords') > 0 && m('OrderUnknown') > 0, 'both arms are exercised by the samples');
    assert.equal(m('PairsRight'), m('OrderWords'), 'a pair put in order by his words is right, even when delivered second first; one whose order could not be told is not right'); assert.equal(m('ActedWrong'), 0, 'and it acted on nothing wrong'); assert.equal(m('Acted'), ds.commands.filter((c) => runnable(c.want)).length + m('OrderWords'), 'a pair of unknown order ran neither command');
    const pairs = readsOf(ctx, 'simple').filter((x) => x.kind === 'pair');
    for (const x of pairs.filter((y) => y.order === 'words')) assert.equal(x.commands.length, 2, 'both ran');
    for (const x of pairs.filter((y) => y.order === 'unknown')) { assert.equal(x.commands.length, 0, 'neither ran'); assert.equal(x.why, 'order: could not tell his order'); assert.match(x.tried, /could not tell his order, so it did neither\. Nothing was done for either\./); assert.equal(x.calls.length, 2, 'both calls were read'); }
  }
});

test('the trace file: one about line, then a record for each sentence and form with its set and form; sentence ids and never sentences; an event\'s or a reminder\'s `said` replaced', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t); await runSteps(ctx, [...STEP_RUNS.first, ...STEP_RUNS.held]);
  assert.equal(traceFileOf(ctx), JSONL(ctx), 'in the run\'s own folder'); const raw = readFileSync(JSONL(ctx), 'utf8'), rec = records(ctx);
  assert.equal(rec[0].record, 'about'); assert.match(rec[0].what, /made-up sentences only/i); assert.deepEqual([...new Set(rec.map((r) => r.record))].sort(), ['about', 'read'], 'no arm records any more');
  const reads = rec.filter((r) => r.record === 'read'); assert.equal(reads.length, (cases().length + cases(heldDs).length) * FORMS.length, 'a read for each sentence and form');
  for (const set of ['first', 'held']) for (const c of cases(set === 'first' ? ds : heldDs)) assert.deepEqual(reads.filter((r) => r.set === set && r.id === c.id).map((r) => r.form), [...FORMS], `${set} ${c.id}: its form`);
  assert.ok(reads.every((r) => ['first', 'held'].includes(r.set) && FORMS.includes(r.form) && typeof r.id === 'string' && ['command', 'pair', 'stay'].includes(r.kind)));
  for (const c of [...cases(), ...cases(heldDs)]) assert.ok(!raw.includes(c.text), `${c.id}: the sentence itself is not kept`);
  const said = reads.flatMap((r) => [...r.commands, ...r.named.map((n) => n.command)]).filter((c) => c && typeof c === 'object' && 'said' in c); assert.ok(said.length > 0, 'events and reminders are in the samples'); assert.ok(said.every((c) => c.said === '(his words, not kept)'), '`said` replaced');
  const calls = reads.filter((r) => r.calls.length); assert.ok(calls.length > 0 && calls.every((r) => r.calls.every((c) => typeof c.name === 'string' && 'arguments' in c)), 'every tool call as it came');
  assert.ok(reads.every((r) => !('confirm' in r)), 'no second opinion is kept');
  assert.ok(reads.every((r) => !('kindRead' in r)), 'no kind question');
  const k = keepTrace({ ...ctx, out: { write() {} } }, [{ record: 'x', said: 'kept as given' }]); assert.equal(k, JSONL(ctx)); assert.equal(records(ctx).at(-1).record, 'x');
});

test('a read that fails is kept and counted: every yes or no failing is a fail with its numbers; Apple off or not a Mac is not-run, never a pass', async () => {
  const t = twin({ failAct: true }), ctx = ctxOf(t), r = await runSimple(ctx); assert.equal(r.status, 'fail'); assert.equal(r.code, 'DECISIONS_FAILED'); assert.equal(r.metrics.cmdSimpleFailed, cases().length); assert.equal(r.metrics.cmdSimpleRight, 0); assert.ok(readsOf(ctx, 'simple').every((x) => x.ok === false && x.error));
  const off = async () => new Response(`${JSON.stringify({ t: 'result', result: { state: 'unavailable' } })}\n`);
  assert.deepEqual(await runSimple({ platform: 'darwin', root, app, logDir: fresh(), out: lines().out, fetchImpl: off, commandSamples: ds }), { status: 'not-run', code: 'AFM_UNAVAILABLE' });
  const down = async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.deepEqual(await runSimple({ platform: 'darwin', root, app, logDir: fresh(), out: lines().out, fetchImpl: down, commandSamples: ds }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await runHeld({ platform: 'linux', root, app, logDir: fresh(), out: lines().out, fetchImpl: t.fetchImpl }), { status: 'not-run', code: 'PLATFORM' }); assert.deepEqual(await runVerdict({ platform: 'linux', root, app }), { status: 'not-run', code: 'PLATFORM' });
});

test('a timer\'s label left out is its own count, not a wrong action; a stand-in that leaves every label out shows it and does not hold a form back', async () => {
  const t = twin({ toolFor: (c) => defaultToolFor(c).map((x) => { const { label, ...rest } = x.arguments; return { ...x, arguments: x.name === 'timer' ? rest : x.arguments }; }) }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]);
  const labelled = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.label).length; assert.ok(labelled >= 2);
  assert.equal(r.metrics.cmdSimpleLabelLeftOut, labelled); assert.equal(r.metrics.cmdSimpleActedWrong, 0); assert.equal(r.metrics.cmdSimpleRight, ds.commands.filter((c) => runnable(c.want)).length - labelled, 'not right'); assert.equal(r.metrics.cmdSimpleWrongTimer, 0);
});

/* ══ the verdict (F6) ══ */
const bothRuns = async (t, o = {}) => { const ctx = ctxOf(t, o), held = await runSteps(ctx, STEP_RUNS.held), first = await runSteps(ctx, STEP_RUNS.first); return { ctx, first, held, results: [...first, ...held] }; };
const verdictOf = (ctx, results) => runVerdict({ ...ctx, results: results.map((x) => ({ ...x })) });

test('runVerdict, a perfect stand-in: the form\'s clean kinds and right commands on both sets, the form the rule names, the live kinds and how many are clean, at most 64 numbers', async () => {
  const t = twin({ extra: [heldDs] }), run = await bothRuns(t, { app: withLive() }), r = await verdictOf(run.ctx, run.results), m = r.metrics, live = [...WERE_LIVE];
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']); assert.equal(Object.keys(m).length, 50, 'the verdict step carries 50 numbers (s10Z F5c: cmdWhy* and cmdHeldWhy*, 21 each)'); for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', k);
  assert.equal(Object.keys(m).filter((k) => k.startsWith('cmdWhy')).length, 21, 'a number for every reason on the first set'); assert.equal(Object.keys(m).filter((k) => k.startsWith('cmdHeldWhy')).length, 21, 'and on the held set'); assert.ok(Object.entries(m).filter(([k]) => /^cmd(Held)?Why/.test(k)).every(([, v]) => v >= 0), 'both sets were read in this run: no -1');
  assert.deepEqual([m.cmdVerdictShortcutsTagged, m.cmdVerdictFirstSetSecs >= 0], [1, true]);
  assert.equal(m.cmdBothSimplePassKinds, 255, 'every kind is clean on both sets'); assert.equal(m.cmdBothSimpleCleanRight, cleanRight(metricsOf(run.results), 'simple')); assert.ok(m.cmdBothSimpleCleanRight > 0);
  const expected = chooseForm(metricsOf(run.results)); assert.ok(expected, 'the form is chosen'); assert.equal(m.cmdChosenForm, 1); assert.equal(m.cmdChosenRight, expected.right);
  assert.deepEqual(kindsOfMask(m.cmdLiveKinds), SAMPLE_KINDS.filter((k) => live.includes(k)), 'cmdLiveKinds is the mask of the app\'s LIVE_COMMAND_KINDS'); assert.equal(m.cmdLiveKindsClean, live.length, 'all clean here');
  const said = run.ctx.out_.join(''); assert.match(said, /Command read, the clean kinds on both sets \(right commands they hold on both sets\): open_app, media, play, timer, shortcut, browser, calendar_event, reminder \(\d+\)\./); assert.match(said, new RegExp(`live kinds: ${live.join(', ')}; all clean in this run\\.`));
});

test('runVerdict cmdLiveKinds and cmdLiveKindsClean on made-up numbers: a live kind with a false start on the held set is not clean and is named; the rest are counted', async () => {
  const live = [...WERE_LIVE], mask = (ks) => ks.reduce((n, k) => n + 2 ** SAMPLE_KINDS.indexOf(k), 0);
  const verdict = async (spec) => { const ctx = ctxOf(twin(), { app: withLive() }), r = await verdictOf(ctx, [{ status: 'pass', code: 'MEASURED', metrics: allOf(spec) }]); return { m: r.metrics, said: ctx.out_.join('') }; };
  const clean = await verdict({}); assert.equal(clean.m.cmdLiveKinds, mask(live)); assert.equal(clean.m.cmdLiveKindsClean, live.length); assert.match(clean.said, /all clean in this run/); assert.doesNotMatch(clean.said, /not clean in this run/);
  assert.ok(live.includes('open_app') && live.includes('play'), 'the app has both live (Ty ruled them live)');
  const dirty = await verdict({ simple: { held: { StartOpenApp: 1, StartPlay: 1 } } });
  assert.equal(dirty.m.cmdLiveKinds, mask(live), 'which kinds are live does not move'); assert.equal(dirty.m.cmdLiveKindsClean, live.length - 2, 'open_app and play are not clean');
  assert.equal(dirty.m.cmdBothSimplePassKinds, mask(SAMPLE_KINDS.filter((k) => k !== 'open_app' && k !== 'play')), 'and they are out of the clean mask');
  assert.match(dirty.said, /not clean in this run: open_app, play \(/); assert.doesNotMatch(dirty.said, /all clean in this run/);
  const asShipped = await verdictOf(ctxOf(twin()), [{ status: 'pass', code: 'MEASURED', metrics: allOf() }]); assert.deepEqual([asShipped.metrics.cmdLiveKinds, asShipped.metrics.cmdLiveKindsClean], [0, 0], 'the app as it ships has no live kind');
  const wrong = await verdict({ simple: { first: { WrongTimer: 1 } } }); assert.equal(wrong.m.cmdLiveKindsClean, live.length - 1); assert.match(wrong.said, /not clean in this run: timer \(/);
  const slow = await verdict({ simple: { held: { FirstMs: 900 } } }); assert.equal(slow.m.cmdLiveKindsClean, 0, 'a yes or no too slow on a set: no kind is clean'); assert.equal(slow.m.cmdChosenForm, 0);
  const unmeasured = ctxOf(twin(), { app: withLive() }), none = await verdictOf(unmeasured, [{ status: 'pass', code: 'MEASURED', metrics: Object.fromEntries(Object.entries(allOf()).filter(([k]) => !k.startsWith('cmdHeld'))) }]); assert.equal(none.metrics.cmdLiveKindsClean, 0, 'no held set measured: none clean'); assert.equal(none.metrics.cmdLiveKinds, mask(live));
});

test('runVerdict: a reader that calls media on every sentence false-starts, so media is not clean (and nothing else is held back); with a set missing the verdict is 0', async () => {
  const mixed = twin({ act: () => true, toolFor: (c, d) => (wantsOf(c).length ? defaultToolFor(c, d) : media()), extra: [heldDs] }), mx = await bothRuns(mixed), rm = await verdictOf(mx.ctx, mx.results);
  assert.ok(mx.first[0].metrics.cmdSimpleFalseStarts > 0, 'the simple form false-starts'); assert.equal(rm.metrics.cmdBothSimplePassKinds & 2, 0, 'media is held back');
  assert.equal(rm.metrics.cmdChosenForm, 1, 'a form is still chosen: the other kinds are clean');
  const half = twin({}), ctx = ctxOf(half, { app: withLive() }), first = await runSteps(ctx, STEP_RUNS.first), rh = await verdictOf(ctx, first);
  assert.equal(rh.metrics.cmdChosenForm, 0); assert.equal(rh.metrics.cmdChosenRight, 0); assert.equal(rh.metrics.cmdBothSimplePassKinds, 0); assert.equal(rh.metrics.cmdLiveKindsClean, 0);
  assert.match(ctx.out_.join(''), /not clean in this run: /);
});

const receiptWith = (commit, finishedAt, metrics) => ({ receipt: { commit, finishedAt, stage: 'replay-1', results: [{ id: 'x', status: 'pass', metrics }] } });
const putOutbox = (rootDir, name, entry) => { const dir = join(rootDir, '.locai', 'probe', 'outbox'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), JSON.stringify(entry)); };

test('the run split in two commands: with the held numbers not in ctx.results, the verdict reads them from this commit\'s replay-1 receipt in the outbox (the latest finishedAt that carries them, only cmdHeld keys) and ignores another commit\'s; with both in one run it uses ctx.results', async () => {
  const COMMIT = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', OTHER = '0000000000000000000000000000000000000001';
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), held = await runSteps(ctx, STEP_RUNS.held), heldMetrics = Object.assign({}, ...held.map((r) => r.metrics));
  const inOne = await bothRuns(twin({ extra: [heldDs] })), want = await verdictOf(inOne.ctx, inOne.results);
  assert.ok(!existsSync(join(root, '.locai', 'probe', 'outbox', `${COMMIT}-replay-1.json`)));
  // a. the held command ran first; its receipt is in the outbox; the first command's steps and verdict finds it
  const dir = fresh('locai-outbox-'), bogus = Object.fromEntries(Object.keys(heldMetrics).map((k) => [k, 0]));
  putOutbox(dir, `${COMMIT}-replay-1.json`, receiptWith(COMMIT, '2026-01-02T00:00:00.000Z', { ...heldMetrics, cmdSimpleRight: 999 }));
  putOutbox(dir, `${COMMIT}-replay-1.older.json`, receiptWith(COMMIT, '2026-01-01T00:00:00.000Z', bogus));
  putOutbox(dir, `${COMMIT}-replay-1.nothing.json`, receiptWith(COMMIT, '2026-01-03T00:00:00.000Z', { cmdSimpleRight: 1 }));
  putOutbox(dir, `${COMMIT}-replay-1.foreign.json`, receiptWith(OTHER, '2026-01-04T00:00:00.000Z', bogus));
  putOutbox(dir, `${OTHER}-replay-1.json`, receiptWith(OTHER, '2026-01-05T00:00:00.000Z', bogus)); mkdirSync(join(dir, '.locai', 'probe', 'outbox'), { recursive: true }); writeFileSync(join(dir, '.locai', 'probe', 'outbox', `${COMMIT}-replay-1.garbage.json`), 'not json');
  const got = heldFromOutbox({ root: dir, identity: { commit: COMMIT } }); assert.deepEqual(got, heldMetrics, 'the latest receipt that carries the held numbers, and only its cmdHeld keys (not cmdSimpleRight: 999)');
  assert.deepEqual(heldFromOutbox({ root: dir, identity: { commit: OTHER } }), Object.fromEntries(Object.entries(bogus).map(([k, v]) => [k, v])), 'another commit reads its own (its own file, by its name and its receipt\'s commit)');
  assert.deepEqual(heldFromOutbox({ root: dir, identity: { commit: 'ffff' } }), {}, 'no receipt for this commit'); assert.deepEqual(heldFromOutbox({ root: dir, identity: {} }), {}, 'no commit'); assert.deepEqual(heldFromOutbox({ root: fresh(), identity: { commit: COMMIT } }), {}, 'no outbox folder');
  const first = await runSteps(ctxOf(twin({ extra: [heldDs] }), { root: dir, identity: { commit: COMMIT } }), STEP_RUNS.first), c2 = ctxOf(twin({ extra: [heldDs] }), { root: dir, identity: { commit: COMMIT } });
  const f2 = await runSteps(c2, STEP_RUNS.first), r2 = await verdictOf(c2, f2);
  assert.equal(r2.metrics.cmdChosenForm, want.metrics.cmdChosenForm, 'the verdict is the same as with both sets in one run'); for (const k of ['cmdBothSimplePassKinds', 'cmdLiveKinds', 'cmdLiveKindsClean']) assert.equal(r2.metrics[k], want.metrics[k], k);
  assert.match(c2.out_.join(''), /the held set's numbers are from its own receipt for this commit/); assert.equal(first.length, 1);
  // b. another commit's receipt is ignored: no held numbers, no verdict
  const c3 = ctxOf(twin({}), { root: dir, identity: { commit: 'ffffffffffffffffffffffffffffffffffffffff' } }), f3 = await runSteps(c3, STEP_RUNS.first), r3 = await verdictOf(c3, f3);
  assert.equal(r3.metrics.cmdChosenForm, 0); assert.doesNotMatch(c3.out_.join(''), /from its own receipt/); assert.equal(r3.metrics.cmdBothSimplePassKinds, 0);
  const c3b = ctxOf(twin({}), { root: dir, identity: {} }); assert.equal((await verdictOf(c3b, await runSteps(c3b, STEP_RUNS.first))).metrics.cmdChosenForm, 0, 'no identity: nothing read');
  // c. both in one run: ctx.results wins, an outbox file with other held numbers is not read
  const dir2 = fresh('locai-outbox-'); putOutbox(dir2, `${COMMIT}-replay-1.json`, receiptWith(COMMIT, '2026-02-01T00:00:00.000Z', Object.fromEntries(Object.keys(heldMetrics).map((k) => [k, k.endsWith('FalseStarts') ? 50 : 0]))));
  const c4 = ctxOf(twin({ extra: [heldDs] }), { root: dir2, identity: { commit: COMMIT } }), h4 = await runSteps(c4, STEP_RUNS.held), f4 = await runSteps(c4, STEP_RUNS.first), r4 = await verdictOf(c4, [...f4, ...h4]);
  assert.equal(r4.metrics.cmdChosenForm, want.metrics.cmdChosenForm, 'with its own held numbers the file with worse numbers makes no difference'); assert.doesNotMatch(c4.out_.join(''), /from its own receipt/);
});

test('toolsAsk is the app\'s askToolsBy over the launcher: the answer cap is passed, no required mode is asked, and a pair arriving second first is put in the model\'s order from toolCallOrder (null: as it arrived)', async () => {
  const seen = { open: [], respond: [] }, tools = app.commandTools({ shortcuts: ds.shortcuts, browsers: ds.browsers });
  const cancel = { name: 'timer', arguments: { action: 'cancel', unit: 'minutes' } }, pause = { name: 'media', arguments: { action: 'pause', app: 'music' } };
  const make = ({ calls = [cancel], order = null } = {}) => async (url, init) => {
    const b = JSON.parse(init.body), a = b.args;
    if (b.op === 'open') { seen.open.push(a); return ndjson([{ t: 'result', result: { sessionId: a.sessionId } }]); }
    if (b.op === 'respond') { seen.respond.push(a); return ndjson([...calls.map((c, i) => ({ t: 'stream', chunk: { type: 'toolCall', callId: `k${i}`, ...c } })), { t: 'result', result: { text: 'done', toolCallOrder: order } }]); }
    return ndjson([{ t: 'result', result: {} }]);
  };
  assert.equal(TOOLS_MAX_TOKENS, 256);
  const plain = await toolsAsk({ fetchImpl: make(), app }, 'A made-up sentence.')('Read it.', tools);
  assert.equal(seen.respond[0].maxTokens, TOOLS_MAX_TOKENS); assert.ok(!('toolMode' in seen.open[0]), 'the open call does not ask a mode'); assert.deepEqual(plain.calls.map((c) => [c.name, c.arguments, c.raw]), [['timer', cancel.arguments, cancel.arguments]]); assert.equal(plain.reply, 'done'); assert.equal(plain.order, null, 'one call: no order to tell');
  // O1: the second call arrived first; Senses' record has the model's order
  const rec = [{ name: 'timer', arguments: cancel.arguments }, { name: 'media', arguments: pause.arguments }];
  const model = await toolsAsk({ fetchImpl: make({ calls: [pause, cancel], order: rec }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(model.calls.map((c) => c.name), ['timer', 'media']); assert.equal(model.order, 'model');
  const strs = await toolsAsk({ fetchImpl: make({ calls: [pause, cancel], order: rec.map((x) => ({ ...x, arguments: JSON.stringify(x.arguments) })) }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(strs.calls.map((c) => c.name), ['timer', 'media'], 'a record whose arguments are JSON text is read');
  for (const order of [null, undefined, [], [rec[0]], [rec[0], { name: 'media', arguments: { action: 'next', app: 'music' } }]]) { const arr = await toolsAsk({ fetchImpl: make({ calls: [pause, cancel], order }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(arr.calls.map((c) => c.name), ['media', 'timer'], `no usable record (${JSON.stringify(order)}): as they arrived`); assert.equal(arr.order, null); }
  // the probe keeps no asker of its own: the app's, made with the prompt, an invoke over the launcher and the probe's answer cap
  let made = null; const fake = { askToolsBy: (prompt, invoke, o) => { made = { prompt, invoke, o }; return async (...a) => ({ calls: [], via: a }); } };
  const via = await toolsAsk({ fetchImpl: make() }, 'A made-up sentence.', fake)('Read it.', tools); assert.equal(made.prompt, 'A made-up sentence.'); assert.equal(made.o.maxTokens, TOOLS_MAX_TOKENS); assert.deepEqual(via.via, ['Read it.', tools]);
  await toolsAsk({ fetchImpl: async () => new Response(JSON.stringify({ code: 'invalid' }), { status: 400 }) }, 'A made-up sentence.', fake)('Read it.', tools); await assert.rejects(() => made.invoke('open', {}, { deadlineMs: 1000 }), (e) => e.code === 'invalid' && /open failed/.test(e.message));
});

test('the kit gives a module probe its run\'s folder: a step run through runStage keeps its file in that folder, not under the repository, and its row has at most 64 numbers', async () => {
  const ids = list.stages['replay-1'], t = twin(), logDir = fresh('locai-kit-logdir-');
  const overrides = Object.fromEntries(ids.filter((id) => id !== 'replay-commands').map((id) => [id, async () => ({ status: 'pass', code: 'STUB' })]));
  const rows = await runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only: ['replay-commands'], fetchImpl: t.fetchImpl, out: { write() {} }, now: () => 0 });
  const mine = rows.find((r) => r.id === 'replay-commands'); assert.equal(mine.status, 'pass'); assert.ok(existsSync(join(logDir, 'command-read.jsonl')), 'the file is in the run\'s folder');
  const rs = readFileSync(join(logDir, 'command-read.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); assert.equal(rs[0].record, 'about'); assert.equal(rs.filter((x) => x.record === 'read').length, cases().length * FORMS.length);
  assert.ok(Object.keys(mine.metrics ?? {}).length <= 64 && Object.keys(mine.metrics).every((k) => k.startsWith('cmdSimple')));
});

/* ── s8 (0.4): the yes or no with what LocAI last did, counted by the step `replay-commands-line` ── */
const LINE_KEYS = ['YesCmd', 'YesStay', 'LineYesCmd', 'LineYesStay', 'LineNewYesStay', 'LineAsked'];
test('s8 0.4 lineMetrics counts the yes or no without and with the line on hand-made rows; a stay answered yes only with the line is new', () => {
  const r = (id, want, yes, lineYes, pair) => ({ id, want, yes, lineYes, ...(pair ? { pair: true } : {}) });
  const rows = [r('c1', {}, true, true), r('c2', {}, true, false), r('c3', {}, false, true), r('n1', null, false, true), r('n2', null, true, true), r('n3', null, false, false), r('n4', null, true, null), r('p1', [{}], true, true, true)];
  const m = lineMetrics(rows, 'cmdZ');
  assert.deepEqual(Object.keys(m).sort(), LINE_KEYS.map((k) => `cmdZ${k}`).sort());
  assert.deepEqual([m.cmdZYesCmd, m.cmdZYesStay, m.cmdZLineYesCmd, m.cmdZLineYesStay, m.cmdZLineNewYesStay, m.cmdZLineAsked], [2, 2, 2, 2, 1, 7], 'pairs are not counted as commands or stays; a pair asked with the line counts as asked');
});

test('s8 0.4 the line step: both sets, six numbers each, and every receipt row within the 64 numbers a row may hold', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), rs = await runSteps(ctx, [runSimple, runHeld, (await import('./probes/replay-commands-line.mjs')).run]);
  const line = rs[2]; assert.deepEqual([line.status, line.code], ['pass', 'MEASURED']);
  for (const p of [prefixOf('simple', 'first'), prefixOf('simple', 'held')]) for (const k of LINE_KEYS) assert.equal(typeof line.metrics[`${p}${k}`], 'number', `${p}${k}`);
  assert.equal(Object.keys(line.metrics).length, 12);
  for (const r of rs) assert.ok(Object.keys(r.metrics).length <= 64, 'a receipt row holds at most 64 numbers');
  const keys = Object.keys(formMetrics([], prefixOf('simple', 'first'))); assert.ok(keys.length <= 63, `${keys.length} numbers from formMetrics; with PassKinds the read's row is within 64`);
  const p = prefixOf('simple', 'first'); assert.equal(line.metrics[`${p}LineNewYesStay`], 0, 'the perfect stand-in answers the same with the line: nothing new'); assert.equal(line.metrics[`${p}LineYesCmd`], line.metrics[`${p}YesCmd`]);
  assert.equal(line.metrics[`${p}LineAsked`], ds.commands.length + ds.stays.length + ds.pairs.length);
});
