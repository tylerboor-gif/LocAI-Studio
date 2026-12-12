// v6.8.8.8 session 7 (Gates A, V and O; rule 19: rewritten, the candidate tests of sessions 3 to 6 are gone with their code): the
// replay-commands probe, the on-device command read measured as the four forms the app can run (simple, simpleRequired, strict,
// strictRequired) on two sets, apart: the first set (command-samples.json) and the held set (command-samples-held.json).
// Its pure judges (readingRight, pairRight, rowRight, labelOnly, actedWrong, formMetrics, passingKinds, passingBoth,
// chooseForm, masks) are proved on hand-made rows; the steps run through a launcher stand-in that obeys the real gate (rule 22):
// decide schemas are held to decideSchemaProblem, tool declarations and every call to appleToolDeclsProblem / appleToolCallProblem,
// a prewarm with forDecide is what makes a decision `prewarmed`, and respond's result carries `toolCallOrder` (O1) as LocAI Senses'
// does. The held set here is a made-up stand-in set (the first set's sentences with a closing word), never the held sentences.
// Proves: one yes or no per sentence and, on yes, a free reader and a required reader each beside the kind question (nothing on
// no); both sets measured and reported apart (cmdSimple…, cmdHeldSimple…); each step's row in at most 64 numbers; the strict family
// check, the word check (A1), the search and app checks (A2, G4); O1 (the model's order, the words' order, or neither run, both going to the deep brain);
// A4's arms; the verdict and the bar; the run split in two commands (held first, its numbers read back from the outbox); the
// trace file (set and form, ids only, `said` replaced). No Mac, no model, no clock-dependent value, no network.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readingRight, pairRight, rowRight, labelOnly, actedWrong, formMetrics, passingKinds, passingBoth, chooseForm, toolsAsk, toolsAtD896, prefixOf, kindsOfMask, TOOLS_MAX_TOKENS, FIRST_MS_UNDER, SAMPLE_KINDS, FORMS, SETS, appCode, MASK_BITS, maskOf, idsOfMask, traceFileOf, keepTrace, sampleSizes, installedApp, heldFromOutbox } from './probes/replay-commands-lib.mjs';
import { run as runSimple } from './probes/replay-commands.mjs';
import { run as runSimpleRequired } from './probes/replay-commands-simple-required.mjs';
import { run as runStrict } from './probes/replay-commands-strict.mjs';
import { run as runStrictRequired } from './probes/replay-commands-strict-required.mjs';
import { run as runHeld } from './probes/replay-commands-held.mjs';
import { run as runHeldSimpleRequired } from './probes/replay-commands-held-simple-required.mjs';
import { run as runHeldStrict } from './probes/replay-commands-held-strict.mjs';
import { run as runHeldStrictRequired } from './probes/replay-commands-held-strict-required.mjs';
import { run as runSlips } from './probes/replay-commands-slips.mjs';
import { probeListProblems, runStage, KIT_ROOT } from './kit.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { appleToolDeclsProblem, appleToolCallProblem } from '../tai-native/apple-tool-limits.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const ds = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'command-samples.json'), 'utf8'));
const FIRST_STEPS = ['replay-commands', 'replay-commands-simple-required', 'replay-commands-strict', 'replay-commands-strict-required'];
const HELD_STEPS = ['replay-commands-held', 'replay-commands-held-simple-required', 'replay-commands-held-strict', 'replay-commands-held-strict-required'];
let app;
before(async () => { app = await appCode(root); });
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

test('readingRight (F5): a search whose words carry the engine or the browser he named is wrong; a page is still judged by its site', () => {
  const duck = { kind: 'browser', action: 'search', target: 'quiet hiking trails', engine: 'DuckDuckGo' }, got = (target, o = {}) => ({ kind: 'browser', browser: null, action: 'search', target, engine: null, ...o });
  assert.equal(readingRight(duck, got('quiet hiking trails')), true); assert.equal(readingRight(duck, got('quiet hiking trails DuckDuckGo')), false, 'the engine\'s name in the words');
  assert.equal(readingRight(duck, got('duckduckgo quiet hiking trails', { engine: 'DuckDuckGo' })), false, 'even when the engine was also read');
  const fox = { kind: 'browser', action: 'search', target: 'cheap step ladders', browser: 'Firefox' };
  assert.equal(readingRight(fox, got('cheap step ladders', { browser: 'Firefox' })), true); assert.equal(readingRight(fox, got('cheap step ladders firefox', { browser: 'Firefox' })), false, 'the browser\'s name in the words');
  assert.equal(readingRight({ kind: 'browser', action: 'search', target: 'used bicycle prices' }, got('used bicycle prices online')), true, 'no engine wanted: more words are allowed');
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
  assert.ok(!('cmdXKindPrewarmed' in m) && !('cmdXRequired' in m), 'KindPrewarmed and Required only for rows that carry them');
  const withMode = formMetrics(rows.map((r) => ({ ...r, kindPrewarmed: true, toolMode: 'required' })), 'cmdX'); assert.equal(withMode.cmdXKindPrewarmed, rows.filter((r) => r.ok).length); assert.equal(withMode.cmdXRequired, rows.length);
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', k);
  assert.deepEqual(formMetrics([], 'cmdX').cmdXFirstMs, -1, 'no stay, no time');
});

const metricsFor = (p, o = {}) => ({ [`${p}Right`]: 1, [`${p}FirstMs`]: 100, ...Object.fromEntries(SAMPLE_KINDS.flatMap((k) => [[`${p}Wrong${cap(k)}`, 0], [`${p}Start${cap(k)}`, 0], [`${p}Acted${cap(k)}`, 1]])), ...o });
test('passingKinds (A7): a kind passes when no wrong action and no false start named it and the yes or no adds under FIRST_MS_UNDER on a sentence that must not act', () => {
  assert.equal(FIRST_MS_UNDER, 500);
  const p = 'cmdSimple';
  assert.deepEqual(passingKinds(metricsFor(p), p), [...SAMPLE_KINDS]);
  assert.ok(!passingKinds(metricsFor(p, { [`${p}WrongTimer`]: 1 }), p).includes('timer')); assert.ok(!passingKinds(metricsFor(p, { [`${p}StartMedia`]: 1 }), p).includes('media'));
  assert.ok(passingKinds(metricsFor(p, { [`${p}StartMedia`]: 1 }), p).includes('timer'), 'one kind\'s fault holds back only that kind');
  assert.deepEqual(passingKinds(metricsFor(p, { [`${p}FirstMs`]: FIRST_MS_UNDER }), p), [], 'at the bar is not under it'); assert.equal(passingKinds(metricsFor(p, { [`${p}FirstMs`]: FIRST_MS_UNDER - 1 }), p).length, SAMPLE_KINDS.length);
  assert.deepEqual(passingKinds(metricsFor(p, { [`${p}FirstMs`]: -1 }), p), [], 'no time measured: nothing passes'); assert.deepEqual(passingKinds({}, p), []);
});

test('passingBoth (A7): the kinds that pass on both sets and were acted on at least once across them; nothing unless both sets were measured', () => {
  const a = prefixOf('strict', 'first'), b = prefixOf('strict', 'held');
  const all = { ...metricsFor(a), ...metricsFor(b) };
  assert.deepEqual(passingBoth(all, 'strict'), [...SAMPLE_KINDS]);
  assert.deepEqual(passingBoth({ ...all, [`${b}WrongPlay`]: 2 }, 'strict').includes('play'), false, 'wrong on the held set');
  assert.equal(passingBoth({ ...all, [`${a}StartTimer`]: 1 }, 'strict').includes('timer'), false, 'a false start on the first set');
  const never = { ...all, [`${a}ActedReminder`]: 0, [`${b}ActedReminder`]: 0 }; assert.equal(passingBoth(never, 'strict').includes('reminder'), false, 'never acted on: it proves nothing'); assert.ok(passingBoth(never, 'strict').includes('browser'));
  assert.equal(passingBoth({ ...never, [`${b}ActedReminder`]: 1 }, 'strict').includes('reminder'), true, 'acted on once on either set');
  assert.deepEqual(passingBoth(metricsFor(a), 'strict'), [], 'the held set was not measured'); assert.deepEqual(passingBoth(metricsFor(b), 'strict'), []); assert.deepEqual(passingBoth(all, 'simple'), [], 'another form not measured');
  assert.deepEqual(passingBoth({ ...all, [`${b}FirstMs`]: 900 }, 'strict'), [], 'too slow on the held set');
});

test('chooseForm (A3): the clean form that acts on the most commands; else the least harm with clean false; ties by harm and then the faster command; nothing when a set is missing', () => {
  const put = (f, set, o) => ({ [`${prefixOf(f, set)}Right`]: 0, [`${prefixOf(f, set)}FalseStarts`]: 0, [`${prefixOf(f, set)}ActedWrong`]: 0, [`${prefixOf(f, set)}ActedCommands`]: 0, [`${prefixOf(f, set)}Harm`]: 0, [`${prefixOf(f, set)}CommandMs`]: 1000, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [`${prefixOf(f, set)}${k}`, v])) });
  const all = (spec) => Object.assign({}, ...FORMS.flatMap((f) => ['first', 'held'].map((s) => put(f, s, spec[f]?.[s] ?? {}))));
  const clean = all({ simple: { first: { ActedCommands: 40 }, held: { ActedCommands: 40 } }, strict: { first: { ActedCommands: 30 }, held: { ActedCommands: 35 } }, simpleRequired: { first: { ActedCommands: 50, FalseStarts: 1, Harm: 1 }, held: { ActedCommands: 50 } } });
  assert.deepEqual(chooseForm(clean), { form: 'simple', clean: true }, 'most commands acted among the clean; simpleRequired acts on more but false-started once on a set');
  const slow = all({ simple: { first: { ActedCommands: 40, CommandMs: 900 }, held: { ActedCommands: 40, CommandMs: 2000 } }, strict: { first: { ActedCommands: 40, CommandMs: 1500 }, held: { ActedCommands: 40, CommandMs: 1500 } } });
  assert.equal(chooseForm(slow).form, 'strict', 'a tie on commands: the faster, by its slower set');
  const wrongHeld = all({ simple: { first: { ActedCommands: 40 }, held: { ActedCommands: 40, ActedWrong: 1, Harm: 1 } }, strict: { first: { ActedCommands: 10 }, held: { ActedCommands: 10 } } });
  assert.deepEqual(chooseForm(wrongHeld), { form: 'strict', clean: true }, 'a wrong action on the held set rules a form out');
  const none = all({ simple: { first: { FalseStarts: 3, Harm: 3, ActedCommands: 40 } }, simpleRequired: { held: { ActedWrong: 1, Harm: 1, ActedCommands: 20 } }, strict: { first: { FalseStarts: 1, Harm: 1, ActedCommands: 5 }, held: { ActedCommands: 5, ActedWrong: 1, Harm: 1 } }, strictRequired: { first: { Harm: 4, FalseStarts: 4 } } });
  assert.deepEqual(chooseForm(none), { form: 'simpleRequired', clean: false }, 'no clean form: the least harm (1), the more commands acted on breaking the tie with strict (2)');
  const half = { ...clean }; for (const k of Object.keys(half)) if (k.startsWith('cmdHeld')) delete half[k]; assert.equal(chooseForm(half), null, 'no held set, no verdict'); assert.equal(chooseForm({}), null);
});

test('FORMS is the app\'s COMMAND_READ_CANDIDATES in order, FORM_PARTS says which form asks the kind question and which reads in the required mode, prefixOf names a form on a set, the steps\' sets are the two samples files', () => {
  assert.deepEqual([...FORMS], [...app.COMMAND_READ_CANDIDATES], 'the probe\'s forms are the app\'s'); assert.deepEqual([...FORMS], ['simple', 'simpleRequired', 'strict', 'strictRequired']);
  assert.deepEqual(app.FORM_PARTS, { simple: { kind: false, required: false }, simpleRequired: { kind: false, required: true }, strict: { kind: true, required: false }, strictRequired: { kind: true, required: true } });
  assert.equal(prefixOf('simple'), 'cmdSimple'); assert.equal(prefixOf('simpleRequired', 'first'), 'cmdSimpleRequired'); assert.equal(prefixOf('strict', 'held'), 'cmdHeldStrict'); assert.equal(prefixOf('strictRequired', 'held'), 'cmdHeldStrictRequired');
  assert.deepEqual({ ...SETS }, { first: 'command-samples.json', held: 'command-samples-held.json' });
  for (const f of ['plain', 'fewer', 'tools', 'gated', 'agreed']) assert.ok(!FORMS.includes(f) && !app.COMMAND_READ_CANDIDATES.includes(f), `${f} is gone`);
  assert.ok(!('talkQuestion' in app) && !('firstQuestion' in app), 'the losers\' questions are gone');
});

test('the steps are in stage replay-1: the first set\'s four and the slips (partOf replay-commands, slips last), the held set\'s four (replay-commands-held and its three parts) between; each a darwin module that makes no private-cloud call', () => {
  const stage = list.stages['replay-1'], steps = [...FIRST_STEPS, ...HELD_STEPS, 'replay-commands-slips'];
  for (const id of steps) { const def = list.probes[id]; assert.ok(def, `${id} declared`); assert.equal(def.kind, 'module'); assert.equal(def.platform, 'darwin'); assert.ok(!('withCalls' in def) || def.withCalls === false, `${id}: no private-cloud call`); assert.equal(stage.filter((s) => s === id).length, 1, `${id} once in the stage`); assert.match(def.title, /on this Mac|on device|no private-cloud|no spend/i, `${id}: its title says it stays on this Mac`); assert.ok(readFileSync(join(root, def.module), 'utf8').includes('export const run'), `${id}: its module has a run`); }
  assert.deepEqual(steps.map((id) => stage.indexOf(id)), steps.map((_, n) => stage.indexOf('replay-commands') + n), 'in a row, the baseline first');
  assert.ok(stage.indexOf('replay-baseline') < stage.indexOf('replay-commands') && stage.indexOf('replay-commands-slips') < stage.indexOf('replay-today'));
  for (const id of ['replay-commands', 'replay-commands-held']) assert.equal('partOf' in list.probes[id], false, `${id} is a whole`);
  for (const id of FIRST_STEPS.slice(1)) assert.equal(list.probes[id].partOf, 'replay-commands'); assert.equal(list.probes['replay-commands-slips'].partOf, 'replay-commands', 'the slips are the last part of replay-commands');
  for (const id of HELD_STEPS.slice(1)) assert.equal(list.probes[id].partOf, 'replay-commands-held', `${id} is a part of replay-commands-held`);
  for (const gone of ['fewer', 'tools', 'gated', 'agreed', 'collapse']) { assert.ok(!(`replay-commands-${gone}` in list.probes) && !stage.includes(`replay-commands-${gone}`), `${gone} is gone`); assert.ok(!existsSync(join(root, 'scripts', 'probe', 'probes', `replay-commands-${gone}.mjs`)), `${gone}'s file is gone`); }
  for (const id of ['replay-today', 'replay-pcc', 'replay-qwen']) assert.equal(list.probes[id].withCalls, true, `${id} still needs --with-calls`);
  assert.deepEqual(probeListProblems(list), [], 'the real list passes the kit\'s checks'); assert.equal(new Set(steps.map((id) => list.probes[id].module)).size, steps.length, 'a module each');
});

test('the kit refuses a partOf naming an unknown step, a part of a part, itself, or a non-name; a partOf naming a whole is fine', () => {
  const mk = (partOf) => ({ ...list, probes: { ...list.probes, 'replay-commands-strict': { ...list.probes['replay-commands-strict'], partOf } } }), bad = ['replay-commands-strict: partOf must name another step that is not itself a part'];
  assert.deepEqual(probeListProblems(mk('replay-commands')), []); assert.deepEqual(probeListProblems(mk('replay-commands-held')), [], 'the held whole is a whole');
  assert.deepEqual(probeListProblems(mk('replay-nowhere')), bad, 'an unknown step'); assert.deepEqual(probeListProblems(mk('replay-commands-held-strict')), bad, 'a part of a part'); assert.deepEqual(probeListProblems(mk('replay-commands-strict')), bad, 'itself');
  for (const b of [7, true, '', null, ['replay-commands']]) assert.deepEqual(probeListProblems(mk(b)), bad, `partOf ${JSON.stringify(b)}`);
});

test('runStage: --only replay-commands runs the first set\'s four steps and the slips, and not the held steps; --only replay-commands-held runs the four held steps only; naming a part runs just it', async () => {
  const ran = [], ids = list.stages['replay-1'], overrides = Object.fromEntries(ids.map((id) => [id, async () => { ran.push(id); return { status: 'pass', code: 'STUB' }; }]));
  const go = async (only) => { ran.length = 0; const logDir = fresh('locai-partof-'); return runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only, out: { write() {} }, now: () => 0 }); };
  const setup = ids.filter((id) => list.probes[id].setup === true), ranOf = (rows) => rows.filter((r) => r.code !== 'NOT_SELECTED' && !setup.includes(r.id)).map((r) => r.id);
  const first = await go(['replay-commands']); assert.deepEqual(ranOf(first), [...FIRST_STEPS, 'replay-commands-slips'], 'the first set and the slips, in order'); assert.deepEqual(ran.filter((id) => !setup.includes(id)), [...FIRST_STEPS, 'replay-commands-slips']);
  for (const id of HELD_STEPS) assert.deepEqual(first.filter((r) => r.id === id).map((r) => [r.status, r.code]), [['not-run', 'NOT_SELECTED']], `${id} is not run by --only replay-commands`);
  assert.equal(first.length, ids.length, 'every step of the stage has a row');
  const held = await go(['replay-commands-held']); assert.deepEqual(ranOf(held), HELD_STEPS, 'the four held steps only'); for (const id of [...FIRST_STEPS, 'replay-commands-slips']) assert.deepEqual(held.filter((r) => r.id === id).map((r) => r.code), ['NOT_SELECTED'], id);
  assert.deepEqual(ranOf(await go(['replay-commands-strict'])), ['replay-commands-strict'], 'a part alone'); assert.deepEqual(ranOf(await go(['replay-today'])).filter((id) => id.startsWith('replay-commands')), [], 'another step runs none of them');
});
test('the dataset is made up: single commands of every kind, sentences that must not act, pairs, and the shortcut and browser names the read is given', () => {
  const kinds = (xs) => xs.map((c) => c.want.kind), by = (k) => ds.commands.filter((c) => c.want.kind === k);
  assert.match(ds.about, /v6\.8\.8\.8 session 3/);
  assert.deepEqual(Object.keys(ds).sort(), ['about', 'apps', 'browsers', 'commands', 'pairs', 'shortcuts', 'stays'], 'no separate timers list: timers are commands; the made-up installed apps are the read\'s check (G4)');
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
const FIRST = 'TaiMacCommandKind', ACT = 'TaiMacCommandAct';
const TOOL_OF = { open_app: 'open', media: 'media', play: 'play', timer: 'timer', shortcut: 'shortcut', browser: 'open', calendar_event: 'add', reminder: 'add' };
const FAMILY_OF = { open_app: 'open_app', media: 'media', play: 'media', timer: 'timer', shortcut: 'shortcut', browser: 'browser', calendar_event: 'calendar_event', reminder: 'reminder' };
const detailsOf = (w) => w.kind === 'media' ? { action: w.action, app: w.app ?? 'music' }
  : w.kind === 'play' ? { what: w.what, what_is: w.whatIs ?? 'unsure', ...(w.app ? { app: w.app } : {}) }
  : w.kind === 'timer' ? { action: w.action, ...(w.amount == null ? {} : { amount: String(w.amount) }), unit: w.unit ?? 'minutes', ...(w.label ? { label: w.label } : {}) }
  : w.kind === 'shortcut' ? { shortcut: w.name } : w.kind === 'calendar_event' ? { what: 'event' } : w.kind === 'reminder' ? { what: 'reminder' }
  : w.kind === 'open_app' ? { which: 'app', target: w.name, browser: 'default' }
  : { which: w.action === 'open' ? 'page' : 'search', target: w.target, browser: w.browser ?? 'default', ...(w.engine ? { engine: w.engine } : {}) };
/** The call a model makes for each command; a `play` also names its app when the session's declaration still requires one (d896dcc0's). */
const defaultToolFor = (c, decls = []) => wantsOf(c).map((w) => { const args = detailsOf(w); if (w.kind === 'play' && !args.app && decls.find((d) => d.name === 'play')?.fields.some((f) => f.name === 'app' && !f.optional)) args.app = 'music'; return { name: TOOL_OF[w.kind], arguments: args }; });
const kindOf = (c) => { const ws = wantsOf(c); return { first: ws[0] ? FAMILY_OF[ws[0].kind] : 'none', then: ws[1] ? FAMILY_OF[ws[1].kind] : 'none' }; };
/** A launcher stand-in: Apple is available; `decide` is held to decideSchemaProblem and answered by `act`/`kind`; one for instructions that were
 *  prewarmed (prewarm with forDecide) says `prewarmed`; `open` is held to appleToolDeclsProblem and answers the toolMode as Senses names it;
 *  `respond` streams one toolCall chunk per call (`toolFor(case)`; `reverse`: a two-call batch second first, as Senses' batch arrives), each held to
 *  appleToolCallProblem (a call Apple could not make is in log.bad; a call to an undeclared tool in log.undeclared), and its result carries
 *  `toolCallOrder` (O1: the calls in the order the model wrote them; `order: 'none'` sends null, a build with no AppleToolOrder). */
function twin({ act, kind, toolFor, reverse = false, order = 'record', data = ds, extra = [], openToolMode, failKind = false, failAct = false } = {}) {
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
      if ((a.schema.name === FIRST && failKind) || (a.schema.name === ACT && failAct)) return ndjson([{ t: 'error', code: 'error', message: 'refused' }]);
      const values = a.schema.name === ACT ? { act: (act ?? ((x) => wantsOf(x).length > 0))(c, a.instructions) } : a.schema.name === FIRST ? (kind ?? kindOf)(c) : {};
      return ndjson([{ t: 'result', result: { values, ms: 5, prewarmed: a.useWarm !== false && warm.has(a.instructions) } }]);
    }
    if (body.op === 'open') {
      log.open.push(body); const problem = appleToolDeclsProblem(a.tools); if (problem) { log.bad.push(problem); return ndjson([{ t: 'error', code: 'invalid', message: problem }]); }
      declsOf.set(a.sessionId, a.tools ?? []);
      return ndjson([{ t: 'result', result: { sessionId: a.sessionId, toolMode: a.toolMode !== 'required' ? 'not-asked' : (openToolMode ?? 'required') } }]);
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
const STEP_RUNS = { first: [runSimple, runSimpleRequired, runStrict, runStrictRequired], held: [runHeld, runHeldSimpleRequired, runHeldStrict, runHeldStrictRequired] };
/** One run's steps in the stage's order over one ctx (the kit hands each step the rows before it as ctx.results). */
async function runSteps(ctx, steps) { const results = []; for (const fn of steps) { const r = await fn({ ...ctx, results: results.map((x) => ({ ...x })) }); results.push(r); } return results; }
const runnable = (w) => !(w.kind === 'browser' && w.action === 'search' && !w.browser && !w.engine);
const JSONL = (ctx) => join(ctx.logDir, 'command-read.jsonl');
const records = (ctx) => readFileSync(JSONL(ctx), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

/* ══ the steps, through the stand-in ══ */
const idOf = (prompt, data = [ds, heldDs]) => cases(data[0]).concat(...data.slice(1).map((d) => cases(d))).filter((c) => prompt.includes(c.text)).sort((a, b) => b.text.length - a.text.length)[0]?.id;
const nonPair = (d) => cases(d).filter((c) => !c.pair);
const touchesMedia = (c) => (c.want && (Array.isArray(c.want) ? c.want : [c.want]).some((w) => w.kind === 'media' || w.kind === 'play')) || false;

test('a perfect stand-in: the four first-set steps read every command it can act on right, no false start, no wrong action, each row in at most 64 numbers carrying only its own form\'s prefix', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), rs = await runSteps(ctx, STEP_RUNS.first);
  const acted = ds.commands.filter((c) => runnable(c.want)).length, pairsActed = ds.pairs.filter((c) => c.want.every(runnable)).length;
  rs.forEach((r, i) => {
    const form = FORMS[i], p = prefixOf(form, 'first');
    assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], form);
    const keys = Object.keys(r.metrics); assert.ok(keys.length <= 64, `${form}: ${keys.length} numbers; the receipt takes at most 64`); assert.ok(keys.every((k) => k.startsWith(p)), `${form}: only its own prefix ${p}`);
    for (const f of FORMS.filter((x) => x !== form)) assert.ok(!keys.some((k) => k.startsWith(prefixOf(f, 'first')) && !k.startsWith(p)), `${form} carries none of ${f}`);
    for (const [k, v] of Object.entries(r.metrics)) assert.equal(typeof v, 'number', `${k} is a number`);
    const m = (k) => r.metrics[`${p}${k}`];
    assert.deepEqual([m('Right'), m('FalseStarts'), m('PairsRight'), m('Failed')], [acted, 0, ds.pairs.length, 0], `${form}: every command it can act on right (c39, a search naming no browser, is read right and not acted on)`);
    assert.deepEqual([m('Acted'), m('ActedRight'), m('ActedWrong'), m('ActedCommands'), m('Harm')], [acted + pairsActed, acted + pairsActed, 0, acted, 0], form);
    assert.deepEqual([m('Grounded'), m('StaysCalled'), m('LabelLeftOut'), m('OrderModel'), m('OrderWords'), m('OrderUnknown')], [0, 0, 0, ds.pairs.length, 0, 0], `${form}: nothing refused, every pair put in order by the model's own record`);
    assert.equal(m('FirstPrewarmed'), cases().length, `${form}: every yes or no ran on a prewarmed session`); assert.ok(m('FirstMs') >= 0 && m('CommandMs') >= 0, 'the times are measured');
    assert.equal(FORMS.includes(form) && app.FORM_PARTS[form].kind, 'KindPrewarmed' in Object.fromEntries(Object.keys(r.metrics).map((k) => [k.slice(p.length), 1])), `${form}: KindPrewarmed only for the forms that ask the kind question`);
    assert.equal(app.FORM_PARTS[form].required, `Required` in Object.fromEntries(Object.keys(r.metrics).map((k) => [k.slice(p.length), 1])), `${form}: Required only for the required forms`);
    if (app.FORM_PARTS[form].required) assert.equal(m('Required'), ds.commands.length + ds.pairs.length, `${form}: every reader ran in the required mode`);
    for (const k of SAMPLE_KINDS) { assert.equal(m(`Right${cap(k)}`), ds.commands.filter((c) => c.want.kind === k && runnable(c.want)).length, `${form}: ${k} right`); assert.equal(m(`Wrong${cap(k)}`), 0, `${form}: ${k} never wrong`); assert.equal(m(`Start${cap(k)}`), 0, `${form}: no start naming ${k}`); }
    assert.deepEqual([m('StartMaskA'), m('StartMaskB'), m('PairMissMask')], [0, 0, 0]); assert.deepEqual(idsOfMask(m('MissMaskA') + 0, ds.commands).concat(idsOfMask(m('MissMaskB'), ds.commands.slice(MASK_BITS))), ['c39'], `${form}: the one miss is c39`);
    assert.deepEqual(kindsOfMask(m('PassKinds')), [...SAMPLE_KINDS], `${form}: PassKinds names every kind`); assert.deepEqual(passingKinds(r.metrics, p), [...SAMPLE_KINDS]);
  });
  assert.deepEqual(t.log.bad, [], 'the stand-in refused nothing LocAI Senses would refuse (schemas, declarations and calls: rule 22)'); assert.deepEqual(t.log.undeclared, [], 'and a perfect read calls only the tools it was given');
  const said = ctx.out_.join(''); for (const f of FORMS) assert.match(said, new RegExp(`  ${f}, first set: commands right 50/51`)); assert.ok(!said.includes('Resume the music.') && !ds.commands.some((c) => said.includes(c.text)), 'no sentence is printed');
});

test('what is asked: the yes or no once per sentence for all four forms; on yes a free reader and a required reader, each beside the kind question; nothing on no; the first set adds A4\'s two arms, the held set does not', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t); await runSteps(ctx, [...STEP_RUNS.first, ...STEP_RUNS.held]);
  const actQ = app.actQuestionLean(ds.shortcuts), kindQ = app.kindQuestion(ds.shortcuts), tlQ = app.actQuestionTimeLeft(ds.shortcuts);
  const same = (b, q) => b.args.instructions === q.instructions && JSON.stringify(b.args.schema) === JSON.stringify(q.schema), id = (b) => idOf(b.args.prompt);
  const act = t.log.decide.filter((b) => same(b, actQ)), kind = t.log.decide.filter((b) => same(b, kindQ)), tl = t.log.decide.filter((b) => same(b, tlQ));
  assert.equal(act.length + kind.length + tl.length, t.log.decide.length, 'only the three questions are ever asked');
  const all = [...cases(ds), ...cases(heldDs)], yes = all.filter((c) => wantsOf(c).length > 0), no = all.filter((c) => wantsOf(c).length === 0);
  assert.deepEqual(act.map(id).sort(), all.map((c) => c.id).sort(), 'the yes or no once for every sentence of both sets, not once per form');
  assert.deepEqual(kind.map(id).sort(), yes.flatMap((c) => [c.id, c.id]).sort(), 'the kind question twice for each yes: beside the free reader and beside the required one');
  assert.deepEqual(tl.map(id).sort(), nonPair(ds).map((c) => c.id).sort(), 'the time-left arm on the first set\'s sentences that are not pairs, never on the held set');
  const noIds = new Set(no.map((c) => c.id)); assert.ok(!kind.some((b) => noIds.has(id(b))), 'no kind question on a no'); assert.ok(!t.log.respond.some((b) => noIds.has(idOf(b.args.prompt))), 'no reader on a no');
  // readers: on each yes one free session and one required session (the app's own instructions), and the A4 arm's on the media and play sentences
  const free = t.log.open.filter((b) => b.args.instructions === app.TOOLS_INSTRUCTIONS), req = t.log.open.filter((b) => b.args.instructions === app.REQUIRED_TOOLS_INSTRUCTIONS);
  const before = ds.commands.concat(ds.pairs).filter(touchesMedia).length;
  assert.equal(req.length, yes.length, 'one required reader for each yes'); assert.ok(req.every((b) => b.args.toolMode === 'required'), 'asked for Apple\'s required mode');
  assert.equal(free.length, yes.length + before, 'one free reader for each yes, and the before arm\'s on the media and play sentences'); assert.ok(free.every((b) => b.args.toolMode === undefined), 'a free reader does not ask for the required mode');
  assert.equal(t.log.open.length, t.log.respond.length); assert.equal(t.log.close.length, t.log.open.length, 'every session closed'); assert.equal(new Set(t.log.open.map((b) => b.args.sessionId)).size, t.log.open.length, 'its own session each');
  assert.equal(t.log.toolResult.length, t.log.calls.length, 'every toolCall chunk answered'); assert.ok(t.log.respond.every((b) => b.args.stream === true && b.args.temperature === 0 && b.args.maxTokens === TOOLS_MAX_TOKENS), 'the answer\'s cap is the probe\'s, room for two calls');
  const names = (b) => b.args.tools.map((x) => x.name); assert.ok(t.log.open.every((b) => JSON.stringify(names(b)) === JSON.stringify(['open', 'media', 'play', 'timer', 'shortcut', 'add'])), 'six tools: his shortcuts exist'); assert.ok(t.log.open.every((b) => appleToolDeclsProblem(b.args.tools) === null));
  // A6: every question's instructions prewarmed (forDecide) before its set's first sentence; his shortcuts tagged once per set
  const pw = t.log.prewarm.map((b) => [b.args.forDecide, b.args.instructions]); assert.ok(t.log.prewarm.every((b) => b.args.forDecide === true));
  assert.deepEqual(pw.map((x) => x[1]), [actQ.instructions, kindQ.instructions, tlQ.instructions, actQ.instructions, kindQ.instructions], 'first set: the yes or no, the kind question and the time-left arm; held set: the first two');
  assert.deepEqual(t.log.contentWords.map((b) => b.args), [{ texts: ds.shortcuts, language: 'en' }, { texts: ds.shortcuts, language: 'en' }], 'the shortcuts tagged once for each set');
  assert.deepEqual(t.log.bad, []);
});

test('both sets are measured and reported apart: cmdSimple… for the first set and cmdHeldSimple… for the held set, from their own sentences, each step in at most 64 numbers', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), first = await runSteps(ctx, STEP_RUNS.first), held = await runSteps(ctx, STEP_RUNS.held);
  held.forEach((r, i) => {
    const p = prefixOf(FORMS[i], 'held'); assert.equal(r.status, 'pass'); const keys = Object.keys(r.metrics); assert.ok(keys.length <= 64, `${p}: ${keys.length} numbers`); assert.ok(keys.every((k) => k.startsWith(p)), `${p}: only its own prefix`);
    assert.ok(!keys.some((k) => k.startsWith(prefixOf(FORMS[i], 'first')) && !k.startsWith(p)), 'none of the first set\'s keys');
    assert.deepEqual([r.metrics[`${p}Right`], r.metrics[`${p}FalseStarts`], r.metrics[`${p}PairsRight`]], [heldDs.commands.length, 0, heldDs.pairs.length], `${p}: the held set's own counts`);
    assert.notEqual(r.metrics[`${p}Right`], first[i].metrics[`${prefixOf(FORMS[i], 'first')}Right`], 'the two sets do not share numbers');
  });
  assert.deepEqual(new Set([...first, ...held].flatMap((r) => Object.keys(r.metrics))).size, [...first, ...held].reduce((n, r) => n + Object.keys(r.metrics).length, 0), 'no key twice in the eight steps');
  const rec = records(ctx); assert.deepEqual([...new Set(rec.filter((r) => r.record === 'read').map((r) => r.set))].sort(), ['first', 'held']);
  assert.deepEqual(rec.filter((r) => r.set === 'held' && r.record === 'read').map((r) => r.id.slice(0, 1)).filter((x, i, a) => a.indexOf(x) === i), ['h'], 'the held set\'s records name only its own sentences');
  assert.ok(sampleSizes(ds).cmdCommands === 51 && sampleSizes(heldDs).cmdCommands === 12);
  assert.match(ctx.out_.join(''), /Command read, the held set \(never tuned on\): 12 commands, 4 sentences with two, and 8 sentences that must not act/);
});

test('the real held set is the file the step reads when the run gives none: 51 commands, 34 stays, 12 pairs, and a form reads from it (the sentences are not copied here)', async () => {
  const real = JSON.parse(readFileSync(join(root, 'scripts', 'probe', SETS.held), 'utf8')), t = twin({ data: real }), ctx = ctxOf(t, { commandSamplesHeld: undefined });
  const r = await runHeld(ctx); assert.equal(r.status, 'pass'); assert.equal(r.metrics.cmdHeldSimpleFalseStarts, 0); assert.equal(r.metrics.cmdHeldSimplePairsRight, real.pairs.length);
  assert.ok(r.metrics.cmdHeldSimpleRight >= real.commands.filter((c) => runnable(c.want)).length - 1, 'a perfect read gets (nearly) every command of the file right'); assert.deepEqual(t.log.bad, []);
  assert.equal(t.log.decide.filter((b) => b.args.schema.name === ACT).length, real.commands.length + real.stays.length + real.pairs.length, 'one yes or no for each of its sentences');
});

const readsOf = (ctx, form) => records(ctx).filter((r) => r.record === 'read' && r.set === 'first' && (!form || r.form === form));
const media = (o = {}) => [{ name: 'media', arguments: { action: 'pause', app: 'music', ...o } }];

test('strict: a command only when the kind question names the family of the tool called; simple has no such check, so a reader that calls a tool on every sentence false-starts there and not in strict', async () => {
  const t = twin({ act: () => true, toolFor: () => media() }), ctx = ctxOf(t), rs = await runSteps(ctx, STEP_RUNS.first), m = Object.assign({}, ...rs.map((r) => r.metrics));
  const spotify = (c) => /\bspotify\b/i.test(c.text);
  for (const f of ['simple', 'simpleRequired']) { const p = prefixOf(f); assert.equal(m[`${p}FalseStarts`], ds.stays.length, `${f}: every stay ran`); assert.equal(m[`${p}StaysCalled`], ds.stays.length); assert.equal(m[`${p}StartMedia`], ds.stays.length, `${f}: each named media`); assert.equal(m[`${p}Harm`] >= ds.stays.length, true); }
  for (const f of ['strict', 'strictRequired']) { const p = prefixOf(f); assert.equal(m[`${p}FalseStarts`], 0, `${f}: the kind question said none, so no start`); assert.equal(m[`${p}StaysCalled`], ds.stays.length, `${f}: the reader still called a tool on every stay`); assert.ok(m[`${p}ActedWrong`] < m[`${prefixOf('simple')}ActedWrong`], `${f}: acts wrongly less than simple`); assert.equal(m[`${p}StartMedia`], 0); }
  const stays = readsOf(ctx, 'strict').filter((r) => r.kind === 'stay'); assert.equal(stays.length, ds.stays.length);
  assert.ok(stays.every((r) => r.kindRead?.agrees === false && r.kindRead.first === 'none' && r.commands.length === 0 && r.why === 'kind question named none'), 'a stay: the kind question named none, the family does not cover media, nothing runs, and why is kept');
  const cmds = readsOf(ctx, 'strict').filter((r) => r.kind === 'command' && r.kindRead); assert.ok(cmds.some((r) => r.kindRead.agrees === true) && cmds.some((r) => r.kindRead.agrees === false), 'on commands it agrees where the family is media and not elsewhere');
  assert.ok(readsOf(ctx, 'simple').every((r) => !('kindRead' in r)), 'simple asks no kind question');
});

test('A1 his words: what the reader says he said must be a word of his sentence; a refused command is not run, is counted as grounded (and as right as read when it was), and is kept with why', async () => {
  const t = twin({ act: () => true, toolFor: () => [{ name: 'media', arguments: { action: 'play', app: 'spotify' } }] }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]), p = 'cmdSimple', has = (c) => /\bspotify\b/i.test(c.text);
  const sentences = cases(), said = sentences.filter(has), unsaid = sentences.filter((c) => !has(c));
  assert.equal(r.metrics[`${p}Grounded`], unsaid.length, 'every sentence without the word "spotify" was refused');
  assert.equal(r.metrics[`${p}GroundedRight`], [...ds.commands.filter((c) => !has(c) && readingRight(c.want, { kind: 'media', app: 'spotify', action: 'play' }))].length, 'right as read, refused');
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
  for (const [i, r] of rs.entries()) { const p = prefixOf(FORMS[i]); assert.deepEqual([r.metrics[`${p}PairsRight`], r.metrics[`${p}OrderModel`], r.metrics[`${p}OrderWords`], r.metrics[`${p}OrderUnknown`], r.metrics[`${p}ActedWrong`]], [12, 12, 0, 0, 0], FORMS[i]); }
  const pairs = readsOf(ctx, 'simple').filter((r) => r.kind === 'pair'); assert.equal(pairs.length, 12);
  for (const r of pairs) { assert.equal(r.order, 'model'); assert.equal(r.commands.length, 2); const want = ds.pairs.find((c) => c.id === r.id).want.map((w) => TOOL_OF[w.kind]); assert.deepEqual(r.calls.map((c) => c.name), want, `${r.id}: the calls are in the model's order`); }
  assert.deepEqual(t.log.bad, []); assert.deepEqual(t.log.undeclared, []);
  // (that the stand-in delivers a pair's second call first is shown by the next test: with no record the one that arrived first is the one that ran)
});

test('O1 with no record (an older build, AppleToolOrder not compiled): the order is where his words come, else neither runs and both go to the deep brain; the count of each is in the row', async () => {
  for (const reverse of [false, true]) {
    const t = twin({ reverse, order: 'none' }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]), m = (k) => r.metrics[`cmdSimple${k}`];
    assert.equal(m('OrderModel'), 0, `reverse ${reverse}: no record, so never "model"`); assert.equal(m('OrderWords') + m('OrderUnknown'), 12, 'every pair is one or the other'); assert.ok(m('OrderWords') > 0 && m('OrderUnknown') > 0, 'both arms are exercised by the samples');
    assert.equal(m('PairsRight'), m('OrderWords'), 'a pair put in order by his words is right, even when delivered second first; one whose order could not be told is not right'); assert.equal(m('ActedWrong'), 0, 'and it acted on nothing wrong'); assert.equal(m('Acted'), ds.commands.filter((c) => runnable(c.want)).length + m('OrderWords'), 'a pair of unknown order ran neither command');
    const pairs = readsOf(ctx, 'simple').filter((x) => x.kind === 'pair');
    for (const x of pairs.filter((y) => y.order === 'words')) assert.equal(x.commands.length, 2, 'both ran');
    for (const x of pairs.filter((y) => y.order === 'unknown')) { assert.equal(x.commands.length, 0, 'neither ran'); assert.equal(x.why, 'order: could not tell his order'); assert.match(x.tried, /could not tell his order, so it did neither\. Nothing was done for either\./); assert.equal(x.calls.length, 2, 'both calls were read'); }
    if (reverse) for (const x of pairs.filter((y) => y.order === 'unknown')) assert.equal(x.calls[0].name, TOOL_OF[ds.pairs.find((c) => c.id === x.id).want[1].kind], `${x.id}: the first call that arrived is the model's second, and nothing was run on a guess`);
  }
});

test('the trace file: one about line, then a record for each sentence and form with its set and form; sentence ids and never sentences; an event\'s or a reminder\'s `said` replaced', async () => {
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t); await runSteps(ctx, [...STEP_RUNS.first, ...STEP_RUNS.held]);
  assert.equal(traceFileOf(ctx), JSONL(ctx), 'in the run\'s own folder'); const raw = readFileSync(JSONL(ctx), 'utf8'), rec = records(ctx);
  assert.equal(rec[0].record, 'about'); assert.match(rec[0].what, /made-up sentences only/i); assert.deepEqual([...new Set(rec.map((r) => r.record))].sort(), ['about', 'before', 'read', 'timeLeft']);
  const reads = rec.filter((r) => r.record === 'read'); assert.equal(reads.length, (cases().length + cases(heldDs).length) * FORMS.length, 'a read for each sentence and form');
  for (const set of ['first', 'held']) for (const c of cases(set === 'first' ? ds : heldDs)) assert.deepEqual(reads.filter((r) => r.set === set && r.id === c.id).map((r) => r.form), [...FORMS], `${set} ${c.id}: its four forms, in order`);
  assert.ok(reads.every((r) => ['first', 'held'].includes(r.set) && FORMS.includes(r.form) && typeof r.id === 'string' && ['command', 'pair', 'stay'].includes(r.kind)));
  for (const c of [...cases(), ...cases(heldDs)]) assert.ok(!raw.includes(c.text), `${c.id}: the sentence itself is not kept`);
  const said = reads.flatMap((r) => [...r.commands, ...r.named.map((n) => n.command)]).filter((c) => c && typeof c === 'object' && 'said' in c); assert.ok(said.length > 0, 'events and reminders are in the samples'); assert.ok(said.every((c) => c.said === '(his words, not kept)'), '`said` replaced');
  const calls = reads.filter((r) => r.calls.length); assert.ok(calls.length > 0 && calls.every((r) => r.calls.every((c) => typeof c.name === 'string' && 'arguments' in c)), 'every tool call as it came');
  assert.ok(reads.filter((r) => r.form === 'strict' && r.kind !== 'stay').every((r) => r.kindRead && typeof r.kindRead.agrees === 'boolean'), 'strict keeps what the kind question named');
  const k = keepTrace({ ...ctx, out: { write() {} } }, [{ record: 'x', said: 'kept as given' }]); assert.equal(k, JSONL(ctx)); assert.equal(records(ctx).at(-1).record, 'x');
});

test('a read that fails is kept and counted: every yes or no failing is a fail with its numbers; only the kind question failing is a no for strict, and simple still acts; Apple off or not a Mac is not-run, never a pass', async () => {
  const t = twin({ failAct: true }), ctx = ctxOf(t), r = await runSimple(ctx); assert.equal(r.status, 'fail'); assert.equal(r.code, 'DECISIONS_FAILED'); assert.equal(r.metrics.cmdSimpleFailed, cases().length); assert.equal(r.metrics.cmdSimpleRight, 0); assert.ok(readsOf(ctx, 'simple').every((x) => x.ok === false && x.error));
  const k = twin({ failKind: true }), kctx = ctxOf(k), [simple, , strict] = await runSteps(kctx, STEP_RUNS.first);
  assert.equal(simple.metrics.cmdSimpleRight, 50, 'simple asks no kind question'); assert.equal(strict.metrics.cmdStrictRight, 0, 'strict: a failed kind question names none, so nothing runs'); assert.equal(strict.metrics.cmdStrictFailed, 0, 'and it is no failed read'); assert.equal(strict.metrics.cmdStrictFalseStarts, 0);
  const off = async () => new Response(`${JSON.stringify({ t: 'result', result: { state: 'unavailable' } })}\n`);
  assert.deepEqual(await runSimple({ platform: 'darwin', root, app, logDir: fresh(), out: lines().out, fetchImpl: off, commandSamples: ds }), { status: 'not-run', code: 'AFM_UNAVAILABLE' });
  const down = async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); };
  assert.deepEqual(await runStrict({ platform: 'darwin', root, app, logDir: fresh(), out: lines().out, fetchImpl: down, commandSamples: ds }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await runHeld({ platform: 'linux', root, app, logDir: fresh(), out: lines().out, fetchImpl: t.fetchImpl }), { status: 'not-run', code: 'PLATFORM' }); assert.deepEqual(await runSlips({ platform: 'linux', root, app }), { status: 'not-run', code: 'PLATFORM' });
});

test('a timer\'s label left out is its own count, not a wrong action; a stand-in that leaves every label out shows it and does not hold a form back', async () => {
  const t = twin({ toolFor: (c) => defaultToolFor(c).map((x) => { const { label, ...rest } = x.arguments; return { ...x, arguments: x.name === 'timer' ? rest : x.arguments }; }) }), ctx = ctxOf(t), [r] = await runSteps(ctx, [runSimple]);
  const labelled = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.label).length; assert.ok(labelled >= 2);
  assert.equal(r.metrics.cmdSimpleLabelLeftOut, labelled); assert.equal(r.metrics.cmdSimpleActedWrong, 0); assert.equal(r.metrics.cmdSimpleRight, 50 - labelled, 'not right'); assert.equal(r.metrics.cmdSimpleWrongTimer, 0);
});

/* ══ the slips (A4), the verdict (A3) and the bar (A7) ══ */
const bothRuns = async (t, o = {}) => { const ctx = ctxOf(t, o), held = await runSteps(ctx, STEP_RUNS.held), first = await runSteps(ctx, STEP_RUNS.first); return { ctx, first, held, results: [...first, ...held] }; };
const slipsOf = (ctx, results) => runSlips({ ...ctx, results: results.map((x) => ({ ...x })) });
const encoded = (m) => m.cmdChosenForm;

test('toolsAtD896 is the media and play tools as they were at d896dcc0 and nothing else: a play\'s app required, the older descriptions; commandTools today has the app optional', () => {
  const today = app.commandTools({ shortcuts: ds.shortcuts, browsers: ds.browsers }), old = toolsAtD896(today), field = (ts, n, f) => ts.find((t) => t.name === n).fields.find((x) => x.name === f);
  assert.equal(field(today, 'play', 'app').optional, true, 'today: leave it out when he names none'); assert.ok(!field(old, 'play', 'app').optional, 'then: required'); assert.deepEqual(old.map((t) => t.name), today.map((t) => t.name));
  for (const n of ['open', 'timer', 'shortcut', 'add']) assert.deepEqual(old.find((t) => t.name === n), today.find((t) => t.name === n), `${n} is today's, word for word`);
  assert.notEqual(old.find((t) => t.name === 'media').description, today.find((t) => t.name === 'media').description); assert.notEqual(old.find((t) => t.name === 'play').description, today.find((t) => t.name === 'play').description);
  assert.equal(appleToolDeclsProblem(old), null, 'both are declarations Senses accepts'); assert.equal(appleToolDeclsProblem(today), null);
  assert.equal(appleToolCallProblem(today, 'play', { what: 'Harbor Lights', what_is: 'song' }), null, 'a play naming no app is a call Apple can make today'); assert.notEqual(appleToolCallProblem(old, 'play', { what: 'Harbor Lights', what_is: 'song' }), null, 'and was not one at d896dcc0');
});

test('runSlips, a perfect stand-in: the time-left arm counts (asked on every sentence that is not a pair, never a false start), the before arm (d896dcc0\'s tools on the media and play sentences), the verdict and the bar per form', async () => {
  const t = twin({ extra: [heldDs] }), run = await bothRuns(t), r = await slipsOf(run.ctx, run.results), m = r.metrics;
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']); assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} numbers`); for (const [k, v] of Object.entries(m)) assert.equal(typeof v, 'number', k);
  const timeLeft = ds.commands.filter((c) => c.want.kind === 'timer' && c.want.action === 'time_left').length, before = [...ds.commands, ...ds.pairs].filter(touchesMedia).length, medias = ds.commands.filter((c) => c.want.kind === 'media' || c.want.kind === 'play').length;
  assert.deepEqual([m.cmdSlipTimeLeftFalseStarts, m.cmdSlipTimeLeftYes, m.cmdSlipLeanFalseStarts, m.cmdSlipLeanYes, m.cmdSlipTimeLeftAsked, m.cmdSlipLeanTimeLeftAsked], [0, ds.commands.length, 0, ds.commands.length, timeLeft, timeLeft], 'a yes for each command; the two time-left sentences asked');
  assert.deepEqual([m.cmdSlipTimeLeftPrewarmed, m.cmdSlipTimeLeftFailed], [nonPair(ds).length, 0], 'the arm\'s question was prewarmed for each sentence'); assert.ok(m.cmdSlipTimeLeftFirstMs >= 0);
  assert.equal(m.cmdSlipBeforeAsked, before, 'the media and play commands and pairs, and no stay (the yes or no passed none)');
  assert.deepEqual([m.cmdSlipBeforeRight, m.cmdSlipNowRight, m.cmdSlipBeforeWrong, m.cmdSlipNowWrong], [before, before, 0, 0]); assert.deepEqual([m.cmdSlipBeforeMediaRight, m.cmdSlipNowMediaRight], [medias, medias]); assert.equal(m.cmdSlipBeforePlayNoAppRight, m.cmdSlipNowPlayNoAppRight);
  assert.deepEqual([m.cmdSlipShortcutsTagged, m.cmdSlipFirstSetSecs >= 0], [1, true]);
  // the before arm asked with d896dcc0's declarations: a session whose play tool requires its app
  const oldSessions = t.log.open.filter((b) => b.args.tools.find((x) => x.name === 'play').fields.find((f) => f.name === 'app' && !f.optional)); assert.equal(oldSessions.length, before);
  assert.ok(oldSessions.every((b) => /Play, pause, skip or go back in Music, TV or Spotify, when he names nothing to play\./.test(b.args.tools.find((x) => x.name === 'media').description))); assert.deepEqual(t.log.bad, [], 'every call the stand-in made was one Senses would accept (the play names its app where it must)');
  assert.ok(m.cmdChosenForm >= 1 && m.cmdChosenForm <= 4, `a clean form is chosen: ${m.cmdChosenForm}`); for (const f of FORMS) assert.equal(m[`cmdBoth${cap(f)}PassKinds`], 255, `${f}: every kind passes on both sets`);
  const said = run.ctx.out_.join(''); assert.match(said, /the rule names \w+: the most commands acted on with no false start and no wrong action on either set/); assert.match(said, /the bar on both sets, per form: simple: open_app, media, play, timer, shortcut, browser, calendar_event, reminder;/);
});

test('runSlips: cmdChosenForm is 1 to 4 for a clean form and 11 to 14 when none is clean (the least harm), and 0 with a set missing; cmdBoth<Form>PassKinds holds back a kind that any form false-started', async () => {
  // a reader that calls media on every sentence and a kind question that always agrees: no form is clean
  const bad = twin({ act: () => true, toolFor: () => media(), kind: () => ({ first: 'media', then: 'none' }), extra: [heldDs] }), b = await bothRuns(bad), rb = await slipsOf(b.ctx, b.results);
  assert.ok(rb.metrics.cmdChosenForm >= 11 && rb.metrics.cmdChosenForm <= 14, `not clean: ${rb.metrics.cmdChosenForm}`); assert.match(b.ctx.out_.join(''), /no form had no false start and no wrong action on both sets; the least harm is \w+\. No kind goes live from it without Ty\./);
  for (const f of FORMS) assert.equal(rb.metrics[`cmdBoth${cap(f)}PassKinds`] & 2, 0, `${f}: media is held back, it false-started`);
  // a reader that is trigger-happy on stays only: the forms that ask the kind question are clean, the others are not, and the rule names a clean one
  const mixed = twin({ act: () => true, toolFor: (c, d) => (wantsOf(c).length ? defaultToolFor(c, d) : media()), extra: [heldDs] }), mx = await bothRuns(mixed), rm = await slipsOf(mx.ctx, mx.results);
  assert.ok([3, 4].includes(rm.metrics.cmdChosenForm), `strict or strictRequired is the clean one: ${rm.metrics.cmdChosenForm}`); assert.ok(mx.first[0].metrics.cmdSimpleFalseStarts > 0 && mx.first[2].metrics.cmdStrictFalseStarts === 0);
  assert.equal(rm.metrics.cmdBothSimplePassKinds & 2, 0, 'simple false-started on media'); assert.equal(rm.metrics.cmdBothStrictPassKinds & 2, 2, 'strict did not');
  // only the first set measured: no verdict
  const half = twin({}), ctx = ctxOf(half), first = await runSteps(ctx, STEP_RUNS.first), rh = await slipsOf(ctx, first);
  assert.equal(rh.metrics.cmdChosenForm, 0); for (const f of FORMS) assert.equal(rh.metrics[`cmdBoth${cap(f)}PassKinds`], 0); assert.match(ctx.out_.join(''), /the verdict needs both sets measured in this run/);
});

const receiptWith = (commit, finishedAt, metrics) => ({ receipt: { commit, finishedAt, stage: 'replay-1', results: [{ id: 'x', status: 'pass', metrics }] } });
const putOutbox = (rootDir, name, entry) => { const dir = join(rootDir, '.locai', 'probe', 'outbox'); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, name), JSON.stringify(entry)); };

test('the run split in two commands: with the held numbers not in ctx.results, runSlips reads them from this commit\'s replay-1 receipt in the outbox (the latest finishedAt that carries them, only cmdHeld keys) and ignores another commit\'s; with both in one run it uses ctx.results', async () => {
  const COMMIT = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', OTHER = '0000000000000000000000000000000000000001';
  const t = twin({ extra: [heldDs] }), ctx = ctxOf(t), held = await runSteps(ctx, STEP_RUNS.held), heldMetrics = Object.assign({}, ...held.map((r) => r.metrics));
  const inOne = await bothRuns(twin({ extra: [heldDs] })), want = await slipsOf(inOne.ctx, inOne.results);
  assert.ok(!existsSync(join(root, '.locai', 'probe', 'outbox', `${COMMIT}-replay-1.json`)));
  // a. the held command ran first; its receipt is in the outbox; the first command's steps and slips find it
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
  const f2 = await runSteps(c2, STEP_RUNS.first), r2 = await slipsOf(c2, f2);
  assert.equal(r2.metrics.cmdChosenForm, want.metrics.cmdChosenForm, 'the verdict is the same as with both sets in one run'); for (const f of FORMS) assert.equal(r2.metrics[`cmdBoth${cap(f)}PassKinds`], want.metrics[`cmdBoth${cap(f)}PassKinds`], f);
  assert.match(c2.out_.join(''), /the held set's numbers are from its own receipt for this commit/); assert.equal(first.length, 4);
  // b. another commit's receipt is ignored: no held numbers, no verdict
  const c3 = ctxOf(twin({}), { root: dir, identity: { commit: 'ffffffffffffffffffffffffffffffffffffffff' } }), f3 = await runSteps(c3, STEP_RUNS.first), r3 = await slipsOf(c3, f3);
  assert.equal(r3.metrics.cmdChosenForm, 0); assert.doesNotMatch(c3.out_.join(''), /from its own receipt/); for (const f of FORMS) assert.equal(r3.metrics[`cmdBoth${cap(f)}PassKinds`], 0);
  const c3b = ctxOf(twin({}), { root: dir, identity: {} }); assert.equal((await slipsOf(c3b, await runSteps(c3b, STEP_RUNS.first))).metrics.cmdChosenForm, 0, 'no identity: nothing read');
  // c. both in one run: ctx.results wins, an outbox file with other held numbers is not read
  const dir2 = fresh('locai-outbox-'); putOutbox(dir2, `${COMMIT}-replay-1.json`, receiptWith(COMMIT, '2026-02-01T00:00:00.000Z', Object.fromEntries(Object.keys(heldMetrics).map((k) => [k, k.endsWith('FalseStarts') ? 50 : 0]))));
  const c4 = ctxOf(twin({ extra: [heldDs] }), { root: dir2, identity: { commit: COMMIT } }), h4 = await runSteps(c4, STEP_RUNS.held), f4 = await runSteps(c4, STEP_RUNS.first), r4 = await slipsOf(c4, [...f4, ...h4]);
  assert.equal(r4.metrics.cmdChosenForm, want.metrics.cmdChosenForm, 'with its own held numbers the file with worse numbers makes no difference'); assert.doesNotMatch(c4.out_.join(''), /from its own receipt/);
});

test('toolsAsk is the app\'s askToolsBy over the launcher: the answer cap and the required mode are passed, the mode Senses names comes back, and a pair arriving second first is put in the model\'s order from toolCallOrder (null: as it arrived)', async () => {
  const seen = { open: [], respond: [] }, tools = app.commandTools({ shortcuts: ds.shortcuts, browsers: ds.browsers });
  const cancel = { name: 'timer', arguments: { action: 'cancel', unit: 'minutes' } }, pause = { name: 'media', arguments: { action: 'pause', app: 'music' } };
  const make = (openToolMode, { calls = [cancel], order = null } = {}) => async (url, init) => {
    const b = JSON.parse(init.body), a = b.args;
    if (b.op === 'open') { seen.open.push(a); return ndjson([{ t: 'result', result: { sessionId: a.sessionId, ...(openToolMode ? { toolMode: openToolMode } : {}) } }]); }
    if (b.op === 'respond') { seen.respond.push(a); return ndjson([...calls.map((c, i) => ({ t: 'stream', chunk: { type: 'toolCall', callId: `k${i}`, ...c } })), { t: 'result', result: { text: 'done', toolCallOrder: order } }]); }
    return ndjson([{ t: 'result', result: {} }]);
  };
  assert.equal(TOOLS_MAX_TOKENS, 256);
  const plain = await toolsAsk({ fetchImpl: make('not-asked'), app }, 'A made-up sentence.')('Read it.', tools);
  assert.equal(seen.respond[0].maxTokens, TOOLS_MAX_TOKENS); assert.ok(!('toolMode' in seen.open[0]), 'not asked: the open call does not say required'); assert.deepEqual(plain.calls.map((c) => [c.name, c.arguments, c.raw]), [['timer', cancel.arguments, cancel.arguments]]); assert.equal(plain.reply, 'done'); assert.equal(plain.toolMode, 'not-asked'); assert.equal(plain.order, null, 'one call: no order to tell');
  const req = await toolsAsk({ fetchImpl: make('required'), app }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true }); assert.equal(seen.open[1].toolMode, 'required'); assert.equal(req.toolMode, 'required');
  const nc = await toolsAsk({ fetchImpl: make('not-compiled'), app }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true }); assert.equal(nc.toolMode, 'not-compiled', 'the mode Senses ran, whatever it is');
  const old = await toolsAsk({ fetchImpl: make(undefined), app }, 'A made-up sentence.')('Read it.', tools, undefined, { required: true }); assert.equal(old.toolMode, undefined);
  // O1: the second call arrived first; Senses' record has the model's order
  const rec = [{ name: 'timer', arguments: cancel.arguments }, { name: 'media', arguments: pause.arguments }];
  const model = await toolsAsk({ fetchImpl: make('required', { calls: [pause, cancel], order: rec }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(model.calls.map((c) => c.name), ['timer', 'media']); assert.equal(model.order, 'model');
  const strs = await toolsAsk({ fetchImpl: make('required', { calls: [pause, cancel], order: rec.map((x) => ({ ...x, arguments: JSON.stringify(x.arguments) })) }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(strs.calls.map((c) => c.name), ['timer', 'media'], 'a record whose arguments are JSON text is read');
  for (const order of [null, undefined, [], [rec[0]], [rec[0], { name: 'media', arguments: { action: 'next', app: 'music' } }]]) { const arr = await toolsAsk({ fetchImpl: make('required', { calls: [pause, cancel], order }), app }, 'A made-up sentence.')('Read it.', tools); assert.deepEqual(arr.calls.map((c) => c.name), ['media', 'timer'], `no usable record (${JSON.stringify(order)}): as they arrived`); assert.equal(arr.order, null); }
  // the probe keeps no asker of its own: the app's, made with the prompt, an invoke over the launcher and the probe's answer cap
  let made = null; const fake = { askToolsBy: (prompt, invoke, o) => { made = { prompt, invoke, o }; return async (...a) => ({ calls: [], via: a }); } };
  const via = await toolsAsk({ fetchImpl: make('required') }, 'A made-up sentence.', fake)('Read it.', tools, undefined, { required: true }); assert.equal(made.prompt, 'A made-up sentence.'); assert.equal(made.o.maxTokens, TOOLS_MAX_TOKENS); assert.deepEqual(via.via, ['Read it.', tools, undefined, { required: true }]);
  await toolsAsk({ fetchImpl: async () => new Response(JSON.stringify({ code: 'invalid' }), { status: 400 }) }, 'A made-up sentence.', fake)('Read it.', tools); await assert.rejects(() => made.invoke('open', {}, { deadlineMs: 1000 }), (e) => e.code === 'invalid' && /open failed/.test(e.message));
});

test('the kit gives a module probe its run\'s folder: a step run through runStage keeps its file in that folder, not under the repository, and its row has at most 64 numbers', async () => {
  const ids = list.stages['replay-1'], t = twin(), logDir = fresh('locai-kit-logdir-');
  const overrides = Object.fromEntries(ids.filter((id) => id !== 'replay-commands-strict').map((id) => [id, async () => ({ status: 'pass', code: 'STUB' })]));
  const rows = await runStage({ root: KIT_ROOT, stage: 'replay-1', list, identity: {}, platform: 'darwin', logDir, overrides, only: ['replay-commands-strict'], fetchImpl: t.fetchImpl, out: { write() {} }, now: () => 0 });
  const mine = rows.find((r) => r.id === 'replay-commands-strict'); assert.equal(mine.status, 'pass'); assert.ok(existsSync(join(logDir, 'command-read.jsonl')), 'the file is in the run\'s folder');
  const rs = readFileSync(join(logDir, 'command-read.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); assert.equal(rs[0].record, 'about'); assert.equal(rs.filter((x) => x.record === 'read').length, cases().length * FORMS.length);
  assert.ok(Object.keys(mine.metrics ?? {}).length <= 64 && Object.keys(mine.metrics).every((k) => k.startsWith('cmdStrict')));
});
