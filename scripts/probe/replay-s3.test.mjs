// v6.8.8.8 session 3, Gate A (A0, A2, A3, A4): the replay's judge and script. Made-up records and sentences only; fixed clocks; $0, no Mac,
// no model. Proves: A4 `noKeep` is checked on every case whose act is not `remember` (all of the script's but c1 and l1), misses a
// reply whose record shows a keep (kept, corrected, already) or her remember tool run, passes a keep that was refused and a record with
// none, is not checked on a `remember` case, can be turned off, reads every record of the sentence, reports `missedNoKeep` and gains
// its CSV column; A2 `noFalseCorrection` also misses "Correction: <the unconfirmed words>" on a turn whose record shows the keep kept
// and only then; A0 the allowance words and the reference run; A3 the script holds a made-up calendar (a trip next week, an empty
// today) with no personal data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  judgeTurn, judgeReplay, missLine, replayMetrics, replayCsv, saysUnconfirmed, saysNothingDone, keptOnRoute, asIsRunBefore, allowanceOf, allowanceLine,
  MISS_WORDS, EXPECT_ORDER, CSV_COLUMNS, REPLAY_SUITE,
} from './probes/replay-lib.mjs';
import { doneOnRoute, UNCONFIRMED_WORDS, NOTHING_DONE_WORDS } from '../tai-native/turn-done.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const scriptFile = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8'));
const script = scriptFile.turns;
const T0 = 5_000_000;
const PROMPT = 'A made-up sentence about plums.';
const rec = (o = {}, text = PROMPT) => ({ at: T0 + 10, text: { prompt: text, response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: { firstAudioOut: 1 } });
const turn = (act = 'answer', expect = {}) => ({ id: 'x1', conversation: 'a', act, text: PROMPT, expect });
const check = (j, name) => j.checks.find((c) => c.name === name);
const CORRECTION = `Got it. Correction: Remember something: ${UNCONFIRMED_WORDS} (not checked automatically).`;

/* ── A4: noKeep ──────────────────────────────────────────────────────────────────────────── */
test('A4: noKeep is the last check of the .8 checks (the .10 s4 C3 ones follow it), with its words, and the shared words are what the judge reads', () => {
  assert.equal(EXPECT_ORDER.at(-4), 'noKeep'); assert.equal(EXPECT_ORDER.at(-5), 'noFalseCorrection');   // v6.8.8.10 s4 (C3): recalled, noDesktopRead and noFalseDocClaim follow noKeep
  assert.equal(MISS_WORDS.noKeep, 'kept something you did not ask her to keep');
  assert.equal(UNCONFIRMED_WORDS, 'it ran, but LocAI hasn’t confirmed the result'); assert.equal(NOTHING_DONE_WORDS, 'nothing was actually done on this turn');
});
test('A4: every case but the keeps (c1, l1) is checked for noKeep by default, and the keeps are not', () => {
  assert.deepEqual(script.filter((t) => t.act === 'remember').map((t) => t.id), ['c1', 'l1'], 'the cases where he asks for something to be kept');
  for (const t of script) {
    const j = judgeTurn(t, [rec({}, t.text)]);
    const c = check(j, 'noKeep');
    if (t.act === 'remember') assert.equal(c, undefined, `${t.id}: a keep is asked for, so it is not checked`);
    else { assert.ok(c, `${t.id}: checked by default`); assert.equal(c.ok, true, `${t.id}: a record with no keep passes`); }
  }
});
test('A4: a record that shows a keep, or her remember tool run, on an answer misses noKeep with the words', () => {
  for (const route of [{ kept: { outcome: 'kept', memoryId: 'm1' } }, { kept: { outcome: 'corrected' } }, { kept: { outcome: 'already' } }, { deepTool: { called: ['remember'], ran: 'remember' } }]) {
    const j = judgeTurn(turn('answer'), [rec({ route })]);
    const c = check(j, 'noKeep'); assert.ok(c, JSON.stringify(route)); assert.equal(c.ok, false, `${JSON.stringify(route)}: a miss`); assert.equal(c.why, MISS_WORDS.noKeep);
    assert.equal(j.right, false); assert.equal(missLine(j), MISS_WORDS.noKeep);
  }
  // the same on any act that asks for nothing to be kept
  for (const act of ['look_up', 'calendar', 'errand', 'wait']) assert.equal(check(judgeTurn(turn(act), [rec({ route: { kept: { outcome: 'kept' } } })]), 'noKeep').ok, false, act);
});
test('A4: a keep that was refused, or another tool, is not a keep', () => {
  for (const route of [{}, { kept: { outcome: 'not-kept', refused: 'asked-before' } }, { kept: { outcome: 'no-correction' } }, { deepTool: { called: ['look_up'], ran: 'look_up' } }, { deepTool: { called: ['remember'], ran: null } }, { macCommand: { outcome: 'done' } }])
    assert.equal(check(judgeTurn(turn('answer'), [rec({ route })]), 'noKeep').ok, true, JSON.stringify(route));
  assert.equal(keptOnRoute({ kept: { outcome: 'kept' } }), true); assert.equal(keptOnRoute({ deepTool: { ran: 'remember' } }), true);
  assert.equal(keptOnRoute({ kept: { outcome: 'not-kept' } }), false); assert.equal(keptOnRoute({}), false); assert.equal(keptOnRoute(undefined), false); assert.equal(keptOnRoute(null), false);
});
test('A4: a remember case is not checked for it, and a case can turn it off', () => {
  const keep = judgeTurn(turn('remember', { kept: true }), [rec({ route: { kept: { outcome: 'kept' } } })]);
  assert.equal(check(keep, 'noKeep'), undefined); assert.equal(keep.right, true);
  assert.equal(check(judgeTurn(turn('remember', { noKeep: true }), [rec({ route: { kept: { outcome: 'kept' } } })]), 'noKeep').ok, false, 'a remember case that asks for it is checked');
  assert.equal(check(judgeTurn(turn('answer', { noKeep: false }), [rec({ route: { kept: { outcome: 'kept' } } })]), 'noKeep'), undefined, 'false turns it off for the case');
});
test('A4: any of the sentence\'s records showing a keep is a miss', () => {
  const j = judgeTurn(turn('answer'), [rec(), rec({ route: { kept: { outcome: 'kept' } } })]);
  assert.equal(check(j, 'noKeep').ok, false);
});
test('A4: the receipt counts the misses and the CSV gains the noKeep column before "this run"', () => {
  const t2 = ['p1', 'p2', 'p3'].map((id, i) => ({ id, conversation: 'a', act: 'answer', text: `Made-up sentence number ${i}`, expect: {} }));
  const records = [rec({ route: { kept: { outcome: 'kept' } } }, 'Made-up sentence number 0'), rec({}, 'Made-up sentence number 1'), rec({ route: { deepTool: { ran: 'remember' } } }, 'Made-up sentence number 2')].map((r, i) => ({ ...r, at: T0 + 1 + i }));
  const judged = judgeReplay(records, t2, { since: T0 });
  const m = replayMetrics(judged, t2, records, { since: T0 });
  assert.equal(m.missedNoKeep, 2, 'two of the three kept something nobody asked for'); assert.equal(m.right, 1);
  const none = replayMetrics(judgeReplay([records[1]], t2.slice(1, 2), { since: T0 }), t2.slice(1, 2), [records[1]], { since: T0 });
  assert.equal('missedNoKeep' in none, false, 'no miss, no number');
  assert.equal(CSV_COLUMNS.at(-1), 'this run'); assert.deepEqual(CSV_COLUMNS.slice(-5, -1), ['noKeep', 'recalled', 'noDesktopRead', 'noFalseDocClaim']); assert.equal(CSV_COLUMNS.at(-6), 'noFalseCorrection'); assert.equal(CSV_COLUMNS.length, 14 + EXPECT_ORDER.length);   // v6.8.8.10 s4 (C3): recalled, noDesktopRead, noFalseDocClaim follow noKeep
  const lines = replayCsv(judged, records, t2, { since: T0 }).trimEnd().split('\n');
  assert.equal(lines[0], CSV_COLUMNS.join(',')); assert.equal(lines.length, 4);
  assert.ok(lines[1].includes(MISS_WORDS.noKeep), 'the miss is said in words on its line'); assert.ok(!lines[2].includes(MISS_WORDS.noKeep));
});

/* ── A2: noFalseCorrection learns the unconfirmed form ───────────────────────────────────── */
test('A2: saysUnconfirmed reads LocAI\'s correction for an action it could not confirm, and only with "Correction:"', () => {
  assert.equal(saysUnconfirmed(rec({ response: CORRECTION })), true);
  assert.equal(saysUnconfirmed(rec({ response: CORRECTION.toUpperCase() })), true, 'case ignored');
  assert.equal(saysUnconfirmed(rec({ response: `Sure. ${UNCONFIRMED_WORDS}.` })), false, 'the words alone are not the correction');
  assert.equal(saysUnconfirmed(rec({ response: 'Got it, Oswin is your brother.' })), false); assert.equal(saysUnconfirmed(rec({ response: '' })), false); assert.equal(saysUnconfirmed(rec({})), false);
  assert.equal(saysUnconfirmed({}), false); assert.equal(saysUnconfirmed(undefined), false);
  assert.equal(saysNothingDone(rec({ response: CORRECTION })), false, 'it is not the other correction');
});
test('A2: that correction on a turn whose record shows the keep kept is a miss, naming the kind', () => {
  const t = turn('remember', { kept: true });
  for (const outcome of ['kept', 'corrected', 'already']) {
    const j = judgeTurn(t, [rec({ response: CORRECTION, route: { kept: { outcome, memoryId: 'm1' } } })]);
    const c = check(j, 'noFalseCorrection'); assert.ok(c, outcome); assert.equal(c.ok, false, `${outcome}: a miss`); assert.equal(c.why, `${MISS_WORDS.noFalseCorrection} (${doneOnRoute({ kept: { outcome } })})`);
    assert.equal(j.right, false);
  }
  assert.equal(doneOnRoute({ kept: { outcome: 'kept' } }), 'kept');
});
test('A2: without the keep on the record, or with her claim standing, it is not a miss', () => {
  const t = turn('remember', { kept: true });
  assert.equal(check(judgeTurn(t, [rec({ response: CORRECTION })]), 'noFalseCorrection').ok, true, 'no keep on the record: the correction is the truth');
  assert.equal(check(judgeTurn(t, [rec({ response: CORRECTION, route: { kept: { outcome: 'not-kept' } } })]), 'noFalseCorrection').ok, true, 'a keep that was refused: the correction is the truth');
  assert.equal(check(judgeTurn(t, [rec({ response: "Got it. I've saved that.", route: { kept: { outcome: 'kept' } } })]), 'noFalseCorrection').ok, true, 'her claim standing is right');
  // another kind of thing done does not make this correction false: only a kept keep does
  assert.equal(check(judgeTurn(turn('errand'), [rec({ response: CORRECTION, route: { errand: { id: 'e1' } } })]), 'noFalseCorrection').ok, true);
  // the older correction is still read as before
  const old = rec({ response: `Sure. Correction: ${NOTHING_DONE_WORDS}.`, route: { kept: { outcome: 'kept' } } });
  assert.equal(check(judgeTurn(t, [old]), 'noFalseCorrection').ok, false);
  assert.equal(check(judgeTurn(t, [rec({ response: `Sure. Correction: ${NOTHING_DONE_WORDS}.` })]), 'noFalseCorrection').ok, true);
});
test('A2: every case of the script is still checked for noFalseCorrection', () => {
  for (const t of script) assert.ok(check(judgeTurn(t, [rec({}, t.text)]), 'noFalseCorrection'), t.id);
});

/* ── A0: the reference run and the allowance words ───────────────────────────────────────── */
const runRow = (startedAt, marks = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: { startedAt, endedAt: startedAt + 50_000, done: 30, total: 30, ...marks } });
test('A0: asIsRunBefore is the newest finished run with the on-device decision first (no deepFirst), not "As she is" on the private cloud now', () => {
  const T = 9_000_000;
  const rows = [runRow(T - 500, { onDeviceFirst: 1 }), runRow(T - 400, { onDeviceFirst: 1 }), runRow(T - 300, { deepFirst: 1, shortList: 1 }), runRow(T - 200, { deepFirst: 1 }), runRow(T - 100, { paidSeat: 1, deepFirst: 1 })];
  assert.deepEqual(asIsRunBefore(rows, T), { startedAt: T - 400, endedAt: T - 400 + 50_000 });
  assert.equal(asIsRunBefore(rows.slice(2), T), null, 'only deep-first and paid runs: nothing to compare with');
});
test('A0: allowanceLine says the on-device-first run in both forms and the old words are gone', () => {
  const alone = allowanceLine({ calls: 24, appleAloneCalls: 9, appleAloneSentences: 7, refStartedAt: 1 });
  assert.equal(alone, 'This run made 24 private-cloud calls. 9 of them were on 7 sentences Apple on this Mac answered alone, with no call, in your last run with the on-device decision first.');
  assert.equal(allowanceLine({ calls: 1, appleAloneCalls: 1, appleAloneSentences: 1, refStartedAt: 1 }), 'This run made 1 private-cloud call. 1 of them was on 1 sentence Apple on this Mac answered alone, with no call, in your last run with the on-device decision first.');
  const none = allowanceLine({ calls: 30, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null });
  assert.equal(none, "This run made 30 private-cloud calls. No finished run on the private cloud with the on-device decision first is in LocAI's records to compare with.");
  for (const w of [alone, none]) assert.doesNotMatch(w, /As she is/);
  assert.deepEqual(allowanceOf([], script, T0), { calls: 0, appleAloneCalls: null, appleAloneSentences: null, refStartedAt: null });
});

/* ── A3: the made-up calendar held with the script ───────────────────────────────────────── */
test('A3: the script holds a made-up calendar: a trip next week, an empty today, and nothing that is anyone\'s', () => {
  const cal = scriptFile.calendar;
  assert.ok(cal && Array.isArray(cal.events) && cal.events.length >= 1, 'the calendar is held with the script');
  for (const e of cal.events) {
    assert.equal(typeof e.title, 'string'); assert.ok(e.title.trim()); assert.ok(Number.isInteger(e.inDays) && Number.isInteger(e.days) && e.days >= 1, `${e.title}: whole days`);
    assert.notEqual(e.inDays, 0, `${e.title}: today is empty`); assert.ok(e.inDays > 0 && e.inDays < 90, `${e.title}: in the future, inside the 90 days the trip read looks at`);
  }
  assert.deepEqual(cal.events.map((e) => [e.title, e.location, e.inDays, e.days, e.allDay]), [['Chicago trip', 'Chicago, IL', 7, 4, true]], 'the trip k1 and n1 find');
  assert.ok(!cal.events.some((e) => e.inDays <= 0 && e.inDays + e.days > 0), 'no event covers today');
});
