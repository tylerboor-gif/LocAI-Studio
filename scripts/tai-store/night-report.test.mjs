// v6.8.8.6 session 4, Gate M: the night report (nightReport.mjs: pure; probe stage night-1 and Check-up › Health › Sleep read
// it) and the memory store's scriptedSkips. Made-up passes, memories and noticer rows with a fixed, injected clock. Counts and
// codes only: the report never holds a word of memory or turn text, never an id. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nightReport, nightMetrics, nightLearnMetrics, nightWords, NIGHT_WINDOW_MS, NIGHT_PASSES_SHOWN } from './nightReport.mjs';
import { createMemoryStore } from './memory.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2026, 10, 27, 12).getTime();
const NAME = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const pass = (hoursAgo, o = {}) => ({ passId: `sleep-${hoursAgo}`, startedAt: NOW - hoursAgo * HOUR, finished: true, quiet: false, steps: 5, yields: 0, privateCloud: { calls: 0 }, changes: [], verdicts: [], heavy: null, ...o });
const change = (kind, o = {}) => ({ id: `chg-${kind}`, kind, undoneAt: null, ...o });
const mem = (hoursAgo, o = {}) => ({ id: `m-${hoursAgo}-${o.source ?? 's'}`, createdAt: NOW - hoursAgo * HOUR, source: 'tai-noticed', kind: 'fact', text: 'Ty keeps a very private secret word', deletedAt: null, ...o });
const nrow = (hoursAgo, o = {}) => ({ at: NOW - hoursAgo * HOUR, kept: 0, reinforced: 0, skipped: null, ...o });
const assertMetrics = (m) => {
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} names`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, NAME, k); assert.ok(typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)), `${k} is ${typeof v}`); }
};

test('nightReport: passes, memories and notice rows are windowed to the last 24 hours from the injected now', () => {
  assert.equal(NIGHT_WINDOW_MS, 24 * HOUR);
  const r = nightReport({ now: NOW,
    passes: [pass(2), pass(23.9), pass(24.1), pass(60)],
    memories: [mem(1), mem(23), mem(25), mem(100)],
    noticeRows: [nrow(1), nrow(23), nrow(25)] });
  assert.equal(r.since, NOW - 24 * HOUR); assert.equal(r.windowMs, 24 * HOUR);
  assert.equal(r.totals.passes, 2); assert.equal(r.passes.length, 2);
  assert.deepEqual(r.passes.map((p) => p.startedAt), [NOW - 2 * HOUR, NOW - 23.9 * HOUR], 'newest first, whatever the input order');
  assert.equal(r.memoriesMade.total, 2); assert.equal(r.noticer.takenIn, 2);
  // a pass exactly at the edge is inside; a custom window is honoured
  assert.equal(nightReport({ now: NOW, passes: [pass(24)] }).totals.passes, 1);
  assert.equal(nightReport({ now: NOW, windowMs: HOUR, passes: [pass(0.5), pass(2)] }).totals.passes, 1);
  // a different now moves the window
  assert.equal(nightReport({ now: NOW + 30 * HOUR, passes: [pass(2)] }).totals.passes, 0);
});

test('nightReport: bad input is an empty report, never a throw', () => {
  for (const bad of [undefined, {}, { passes: null, memories: 'x', noticeRows: 5, scripted: 7 }, { passes: [null, 3, {}, { startedAt: 'x' }], now: NOW }]) {
    const r = nightReport(bad);
    assert.equal(r.totals.passes, 0); assert.deepEqual(r.changesByKind, {}); assert.equal(r.memoriesMade.total, 0); assert.equal(r.noticer.takenIn, 0); assert.equal(r.noticer.skippedScripted, 0);
  }
});

test('nightReport: changes by kind, undone, private-cloud calls and yields are counted across passes', () => {
  const r = nightReport({ now: NOW, passes: [
    pass(2, { privateCloud: { calls: 4 }, yields: 1, changes: [change('decision-lesson'), change('decision-lesson', { undoneAt: NOW - HOUR }), change('memory-retire')] }),
    pass(6, { privateCloud: { calls: 2 }, yields: 2, quiet: true, changes: [change('routing-pin')], finished: false }),
    pass(30, { privateCloud: { calls: 99 }, changes: [change('playbook')] })] });
  assert.deepEqual(r.changesByKind, { 'decision-lesson': 2, 'memory-retire': 1, 'routing-pin': 1 }, 'the pass outside the window is not counted');
  assert.deepEqual(r.totals, { passes: 2, finished: 1, quiet: 1, heavy: 0, changes: 4, undone: 1, pccCalls: 6, yields: 3 });
  assert.deepEqual(r.passes[0], { startedAt: NOW - 2 * HOUR, finished: true, quiet: false, steps: 5, yields: 1, pccCalls: 4, changes: 3, undone: 1, heavy: null, notKept: {}, readStep: null, read: null, teacher: null, launcherSha: null }, 'a pass without the steps\' rows has readStep, read and teacher null');
  assert.equal(r.passes[1].finished, false); assert.equal(r.passes[1].quiet, true);
  const rs = nightReport({ now: NOW, passes: [pass(2, { launcherSha: 'abcdef123456' })] });
  assert.equal(rs.passes[0].launcherSha, 'abcdef123456', 'a pass whose plan row had a launcher sha keeps it');
  assert.equal(nightLearnMetrics(rs, { sha: 'abcdef1234567890abcdef1234567890abcdef12' }).p1LauncherThisBuild, true);
});

test('nightReport: the heavier step\'s stop codes, and the codes of what was not kept from the verdicts', () => {
  const r = nightReport({ now: NOW, passes: [
    pass(2, { heavy: { asked: true, window: false, stop: 'kept' }, verdicts: [{ kind: 'heavy', kept: true, why: null }, { kind: 'learn', kept: false, why: 'replay' }, { kind: 'learn', kept: false, why: 'replay' }, { kind: 'draft', kept: false, why: 'owner pin!' }, { kind: 'learn', kept: false }] }),
    pass(8, { heavy: { asked: false, window: true, stop: 'no-draft' } }),
    pass(14, { heavy: { asked: false, window: true } }),
    pass(20)] });
  assert.deepEqual(r.passes.map((p) => p.heavy), [{ asked: true, stop: 'kept' }, { asked: false, stop: 'no-draft' }, { asked: false, stop: null }, null]);
  assert.equal(r.totals.heavy, 3);
  assert.deepEqual(r.passes[0].notKept, { replay: 2, other: 1, unknown: 1 }, 'codes only: a why that is not a code (spaces, punctuation) counts as "other", never squashed text; a missing why is "unknown"');
  assert.deepEqual(r.passes[1].notKept, {});
});

test('nightReport: memories made by source and kind, the handover note excluded, deleted ones counted as made but not live', () => {
  const r = nightReport({ now: NOW, memories: [
    mem(1, { source: 'tai-noticed', kind: 'fact' }), mem(2, { source: 'tai-noticed', kind: 'preference' }), mem(3, { source: 'owner', kind: 'fact' }),
    mem(4, { source: 'tai-learned', kind: 'fact', deletedAt: NOW - HOUR }), mem(5, { source: 'tai-learned', kind: 'handover' }), mem(30, { source: 'owner', kind: 'fact' })] });
  assert.deepEqual(r.memoriesMade, { total: 4, live: 3, bySource: { 'tai-noticed': 2, owner: 1, 'tai-learned': 1 }, byKind: { fact: 3, preference: 1 } });
});

test('nightReport: the noticer\'s conversations taken in against those skipped by code, and skippedScripted from the memory store', () => {
  const r = nightReport({ now: NOW, scripted: { noticer: 3, tai: 9 }, noticeRows: [
    nrow(1, { kept: 2, reinforced: 1 }), nrow(2, { kept: 1 }), nrow(3, { skipped: 'scripted' }), nrow(4, { skipped: 'mode' }), nrow(5, { skipped: 'mode' }), nrow(6, { skipped: 'interrupted' }), nrow(40, { kept: 5 })] });
  assert.deepEqual(r.noticer, { takenIn: 2, kept: 3, reinforced: 1, skippedScripted: 3, skipped: { scripted: 1, mode: 2, interrupted: 1 } });
  assert.equal(nightReport({ now: NOW, scripted: { noticer: 'x' } }).noticer.skippedScripted, 0, 'not a number is none');
  assert.equal(nightReport({ now: NOW }).noticer.skippedScripted, 0);
});

test('nightReport holds counts and codes only: no memory text, no id', () => {
  const r = nightReport({ now: NOW, memories: [mem(1, { id: 'm-secret-id', text: 'Ty keeps a very private secret word' })], passes: [pass(1, { passId: 'sleep-secret-pass', changes: [change('decision-lesson', { id: 'chg-secret', lesson: { text: 'secret lesson words' }, reason: 'secret reason words' })] })],
    noticeRows: [nrow(1, { sessionId: 'sess-secret', text: 'secret turn words' })] });
  const out = JSON.stringify(r) + JSON.stringify(nightMetrics(r)) + nightWords(r).join(' ');
  for (const w of ['secret', 'chg-', 'sess-', 'm-secret']) assert.ok(!out.includes(w), `"${w}" must not appear`);
});

/* ── nightMetrics ───────────────────────────────────────────────────────────────────────────────────────────────── */
const FULL = () => nightReport({ now: NOW, scripted: { noticer: 2, tai: 0 },
  passes: [pass(2, { heavy: { asked: true, window: false, stop: 'set-lost' }, privateCloud: { calls: 3 }, changes: [change('decision-lesson'), change('memory-retire')], verdicts: [{ kind: 'learn', kept: false, why: 'replay' }, { kind: 'learn', kept: false, why: 'no-model' }] }), pass(7, { quiet: true }), pass(12), pass(16), pass(20)],
  memories: [mem(1), mem(2, { source: 'owner', kind: 'preference' })], noticeRows: [nrow(1, { kept: 1 }), nrow(2, { skipped: 'mode' })] });

test('nightMetrics: every name is a camelCase receipt metric, every value a number or a boolean', () => {
  const m = nightMetrics(FULL());
  assertMetrics(m);
  assert.deepEqual([m.passesN, m.passesFinished, m.passesQuiet, m.passesHeavy, m.changesN, m.changesUndone, m.pccCalls, m.yields], [5, 5, 1, 1, 2, 0, 3, 0]);
  assert.deepEqual([m.memoriesMade, m.memoriesMadeLive, m.madeSourceTaiNoticed, m.madeSourceOwner, m.madeKindFact, m.madeKindPreference], [2, 2, 1, 1, 1, 1]);
  assert.deepEqual([m.noticerTookIn, m.noticerKept, m.noticerSkippedScripted, m.noticerSkippedMode], [1, 1, 2, 1]);
  assert.equal(m.changeKindDecisionLesson, 1); assert.equal(m.changeKindMemoryRetire, 1);
  assert.equal(m.p1Heavy, true); assert.equal(m.p1HeavyStopSetLost, true); assert.equal(m.p1PccCalls, 3); assert.equal(m.p1NotKeptReplay, 1); assert.equal(m.p1NotKeptNoModel, 1);
  assert.equal(m.p2Heavy, false); assert.ok(!('p2HeavyStopKept' in m));
  assert.equal('metricsDropped' in m, false, 'a normal night drops none');
  assert.ok(`p${NIGHT_PASSES_SHOWN}Steps` in m); assert.ok(!(`p${NIGHT_PASSES_SHOWN + 1}Steps` in m), 'only NIGHT_PASSES_SHOWN passes are listed one by one');
});

test('nightMetrics: an empty or missing report is still a valid set of metrics', () => {
  for (const r of [nightReport({ now: NOW }), null, undefined, {}]) { const m = nightMetrics(r); assertMetrics(m); assert.equal(m.passesN, 0); assert.equal(m.memoriesMade, 0); }
});

test('nightMetrics: never more than 64 names; past that the extra are dropped and metricsDropped says how many', () => {
  const kinds = Array.from({ length: 90 }, (_, i) => `kind${i}`);
  const r = nightReport({ now: NOW, passes: [pass(1, { changes: kinds.map((k) => change(k)) })] });
  const m = nightMetrics(r);
  assertMetrics(m);
  assert.equal(Object.keys(m).length, 64, '63 kept plus metricsDropped');
  assert.ok(m.metricsDropped > 0 && Number.isInteger(m.metricsDropped));
  const asked = Object.keys(nightMetrics({ ...r, changesByKind: {} })).length + 90;   // what it would have held with every kind
  assert.equal(m.metricsDropped, asked - 63, 'dropped = all that was asked for less the 63 kept');
});

test('nightMetrics: hostile or odd codes still make valid names, and no text reaches a metric', () => {
  const r = nightReport({ now: NOW, memories: [mem(1, { source: 'Ty said: hello!', kind: 'a-b_c d' }), mem(2, { source: '9lives', kind: '' })],
    passes: [pass(1, { changes: [change('x'.repeat(200)), change('日本語'), change('mixed Case-kind')], heavy: { stop: 'a b/c' }, verdicts: [{ kept: false, why: 'Ty said hi' }] })] });
  const m = nightMetrics(r);
  assertMetrics(m);
  for (const [k, v] of Object.entries(m)) assert.notEqual(typeof v, 'string', k);
  assert.ok(Object.keys(m).every((k) => k.length <= 48), 'every name within 48 characters');
});

/* ── nightWords ─────────────────────────────────────────────────────────────────────────────────────────────────── */
test('nightWords: the no-pass line', () => {
  assert.deepEqual(nightWords(nightReport({ now: NOW })), ['No sleep pass in the last 24 hours.']);
  assert.deepEqual(nightWords(null), ['No sleep pass in the last 24 hours.']);
  assert.deepEqual(nightWords({ totals: { passes: 0 } }), ['No sleep pass in the last 24 hours.']);
});

test('nightWords: the pass line says passes, quiet ones, changes, undone, private-cloud calls and stops for a conversation', () => {
  const one = nightWords(nightReport({ now: NOW, passes: [pass(2)], memories: [] }));
  assert.equal(one[0], '1 pass in the last 24 hours: 0 changes, 0 private-cloud calls.');
  const lines = nightWords(nightReport({ now: NOW, passes: [pass(2, { changes: [change('a'), change('b', { undoneAt: 5 })], privateCloud: { calls: 4 }, yields: 1 }), pass(9, { quiet: true, privateCloud: { calls: 1 }, changes: [change('c')], yields: 1 })] }));
  assert.equal(lines[0], '2 passes in the last 24 hours (1 quiet): 3 changes, 1 undone, 5 private-cloud calls, stopped 2 times for a conversation.');
  assert.match(nightWords(nightReport({ now: NOW, passes: [pass(2, { changes: [change('a')], privateCloud: { calls: 1 }, yields: 1 })] }))[0], /: 1 change, 1 private-cloud call, stopped 1 time for a conversation\.$/, 'singulars');
});

test('nightWords: the heavier step line, with words for each stop and a plain line for an unknown or missing one', () => {
  const said = (heavy) => nightWords(nightReport({ now: NOW, passes: [pass(2, { heavy })] }))[1];
  assert.equal(said({ asked: true, stop: 'kept' }), 'The heavier step kept a change.');
  assert.equal(said({ stop: 'unsupported' }), 'The heavier step found no supported edit.');
  assert.equal(said({ stop: 'nothing-to-try' }), 'The heavier step had nothing to work on.');
  assert.equal(said({ stop: 'no-draft' }), 'The heavier step drafted nothing.');
  assert.equal(said({ stop: 'composed-failed' }), 'The heavier step failed its re-run.');
  assert.match(said({ stop: 'set-lost' }), /cost the routing set a case/);
  assert.match(said({ stop: 'check-unavailable' }), /could not run a check and waits/);
  assert.match(said({ stop: 'cap' }), /drafts used up/);
  assert.match(said({ stop: 'conversation' }), /stopped for a conversation/);
  assert.equal(said({ stop: 'strange' }), 'The heavier step stopped (strange).');
  assert.equal(said({ stop: null }), 'The heavier step did not finish.');
  // no heavy pass, no heavier line: the next line is the memories one
  assert.match(nightWords(nightReport({ now: NOW, passes: [pass(2)] }))[1], /^She made no new memory\.$/);
  // the newest pass that had one is the one reported
  const two = nightWords(nightReport({ now: NOW, passes: [pass(10, { heavy: { stop: 'no-draft' } }), pass(2, { heavy: { stop: 'kept' } })] }));
  assert.equal(two[1], 'The heavier step kept a change.');
});

test('nightWords: the memory and noticer lines', () => {
  const lines = nightWords(nightReport({ now: NOW, scripted: { noticer: 4 }, passes: [pass(2)],
    memories: [mem(1), mem(2), mem(3, { source: 'owner' })], noticeRows: [nrow(1, { kept: 2 }), nrow(2, { kept: 1 }), nrow(3, { skipped: 'mode' }), nrow(4, { skipped: 'interrupted' }), nrow(5, { skipped: 'interrupted' })] }));
  assert.equal(lines.length, 3);
  assert.equal(lines[1], 'She made 3 memories (2 tai-noticed, 1 owner).');
  assert.equal(lines[2], 'The noticer took in 2 conversations and kept 3 memories; it skipped 4 as scripted and 3 for other reasons.');
  const quiet = nightWords(nightReport({ now: NOW, passes: [pass(2)], memories: [mem(1)], noticeRows: [nrow(1, { kept: 1 })] }));
  assert.equal(quiet[1], 'She made 1 memory (1 tai-noticed).');
  assert.equal(quiet[2], 'The noticer took in 1 conversation and kept 1 memory; it skipped 0 as scripted.');
});

/* ── memory.mjs scriptedSkips ──────────────────────────────────────────────────────────────────────────────────── */
test('scriptedSkips counts the noticer\'s skipped conversations, by who skipped them, since a time', () => {
  const dir = mkdtempSync(join(tmpdir(), 'night-mem-'));
  let t = NOW;
  const s = createMemoryStore({ dir, now: () => t });
  try {
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { noticer: 0, tai: 0 }, 'a new store skipped nothing');
    // a conversation that started before any window is the owner's: not skipped
    assert.equal(s.scriptedSession({ sessionId: 'sess-before', startedAt: NOW - HOUR }), false);
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { noticer: 0, tai: 0 });
    const w = s.openScripted('probe-kit'); t = NOW + 10 * 60_000;
    assert.equal(s.scriptedSession({ sessionId: 'sess-inside', startedAt: NOW + 5 * 60_000 }), true, 'a session started inside the open window is skipped');
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { noticer: 1, tai: 0 }, 'one noticer skip');
    // TAI's own learning while the window is open is refused and counted under tai
    assert.equal(s.put({ text: 'Ty prefers tea in the evening hours', kind: 'preference', source: 'tai-learned' }, { by: 'tai' }).skipped, 'scripted-run');
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { noticer: 1, tai: 1 });
    // since cuts it
    assert.deepEqual(s.scriptedSkips({ since: t + 1 }), { noticer: 0, tai: 0 });
    assert.deepEqual(s.scriptedSkips({ since: NOW }), { noticer: 1, tai: 1 });
    assert.deepEqual(s.scriptedSkips(), { noticer: 1, tai: 1 }, 'no argument is since the beginning');
    // a second skipped conversation adds one; one that started after the window closed is Ty's again
    assert.equal(s.scriptedSession({ sessionId: 'sess-inside-2', startedAt: NOW + 6 * 60_000 }), true);
    s.closeScripted(w.id); t += 5 * 60_000;
    assert.equal(s.scriptedSession({ sessionId: 'sess-after', startedAt: t }), false);
    assert.deepEqual(s.scriptedSkips({ since: 0 }), { noticer: 2, tai: 1 });
    // the report takes the noticer's count from it
    assert.equal(nightReport({ now: t, scripted: s.scriptedSkips({ since: t - 24 * HOUR }) }).noticer.skippedScripted, 2);
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
});

/* ── v6.8.8.8 session 9 (Y7, Y8): the read score and the teacher, per pass ── */
const READ = (o = {}) => ({ scored: 12, failed: 1, labelled: 30, waiting: 18, testRun: 2, scriptedSpoken: 3, code: 'cap', ...o });
const TEACH = (o = {}) => ({ qualified: 5, free: 3, diffs: { verbosity: 2, 'tool-order': 1 }, candidates: 1, kept: 0, why: 'not-kept', lessonWaiting: true, ...o });
test('nightReport: a pass carries `read` and `teacher` as counts and codes (not waiting or scriptedSpoken), null when the pass has none', () => {
  const r = nightReport({ now: NOW, passes: [pass(2, { readScore: READ(), teacher: TEACH() }), pass(5)] });
  assert.deepEqual(r.passes[0].read, { scored: 12, failed: 1, labelled: 30, testRun: 2, code: 'cap' });
  assert.deepEqual(r.passes[0].teacher, { qualified: 5, free: 3, diffs: { verbosity: 2, 'tool-order': 1 }, candidates: 1, kept: 0, why: 'not-kept', lessonWaiting: true });
  assert.equal(r.passes[1].read, null); assert.equal(r.passes[1].teacher, null);
  const bad = nightReport({ now: NOW, passes: [pass(1, { readScore: { code: 'two words & more' }, teacher: { why: 'x'.repeat(80), diffs: { 'a b c': 1 } } })] }).passes[0];
  assert.equal(bad.read.code, 'other', 'a code, never squashed text'); assert.equal(bad.teacher.why, 'other'); assert.deepEqual(bad.teacher.diffs, { other: 1 });
  assert.equal(bad.read.scored, 0); assert.equal(bad.teacher.lessonWaiting, false);
});
test('nightLearnMetrics: per pass, newest first: read scored, labelled, test-run, failed, its code; teacher counts, diffs, why and lessonWaiting; valid names, at most 64', () => {
  const m = nightLearnMetrics(nightReport({ now: NOW, passes: [pass(2, { readScore: READ({ code: 'no-labels', scored: 0 }), teacher: TEACH() }), pass(4, { readScore: READ({ code: 'cap' }) })] }));
  assertMetrics(m);
  assert.equal(m.readStepPasses, 2); assert.equal(m.teacherPasses, 1); assert.equal(m.lessonWaiting, true);
  assert.equal(m.p1ReadScored, 0); assert.equal(m.p1ReadLabelled, 30); assert.equal(m.p1ReadTestRun, 2); assert.equal(m.p1ReadFailed, 1); assert.equal(m.p1ReadWhyNoLabels, true);
  assert.equal(m.p2ReadScored, 12); assert.equal(m.p2ReadWhyCap, true); assert.equal(m.p2ReadWhyNoLabels, undefined);
  assert.equal(m.p1TeachQualified, 5); assert.equal(m.p1TeachFree, 3); assert.equal(m.p1TeachCandidates, 1); assert.equal(m.p1TeachKept, 0);
  assert.equal(m.p1TeachDiffVerbosity, 2); assert.equal(m.p1TeachDiffToolOrder, 1); assert.equal(m.p1TeachWhyNotKept, true);
  assert.equal(m.p2TeachQualified, undefined, 'a pass with no teacher row has no teacher metrics');
});
test('nightLearnMetrics: the codes become names: p1ReadWhyAllScored, p1ReadWhyCap, p1ReadWhyStopped, p1TeachWhyNoPaidTurns; no row, no names; lessonWaiting false by default', () => {
  const one = (o) => nightLearnMetrics(nightReport({ now: NOW, passes: [pass(1, o)] }));
  assert.equal(one({ readScore: READ({ code: 'all-scored' }) }).p1ReadWhyAllScored, true);
  assert.equal(one({ readScore: READ({ code: 'cap' }) }).p1ReadWhyCap, true);
  assert.equal(one({ readScore: READ({ code: 'stopped' }) }).p1ReadWhyStopped, true);
  const sc = one({ readScore: READ({ code: 'scored' }) }); assert.equal(sc.p1ReadWhyScored, true); assert.equal(sc.p1ReadScored, 12, 'a pass with code scored keeps its count');
  const t = one({ teacher: TEACH({ why: 'no-paid-turns', qualified: 0, diffs: {}, lessonWaiting: false }) });
  assert.equal(t.p1TeachWhyNoPaidTurns, true); assert.equal(t.lessonWaiting, false); assert.equal(t.readStepPasses, 0);
  assert.equal(one({ teacher: TEACH({ kept: 1, why: null }) }).p1TeachKept, 1);
  assert.ok(!Object.keys(one({ teacher: TEACH({ kept: 1, why: null }) })).some((k) => k.startsWith('p1TeachWhy')), 'kept: no why');
  assert.deepEqual(nightLearnMetrics(nightReport({ now: NOW })), { readStepPasses: 0, teacherPasses: 0, readStepPlanned: 0, readStepRan: 0, lessonWaiting: false });
  assert.deepEqual(nightLearnMetrics(null), { readStepPasses: 0, teacherPasses: 0, readStepPlanned: 0, readStepRan: 0, lessonWaiting: false });
});
test('nightLearnMetrics: only the newest NIGHT_PASSES_SHOWN passes, and never more than 64 metrics however many diff kinds', () => {
  const diffs = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`kind${i}`, i + 1]));
  const passes = Array.from({ length: 6 }, (_, i) => pass(i + 1, { readScore: READ(), teacher: TEACH({ diffs }) }));
  const m = nightLearnMetrics(nightReport({ now: NOW, passes }));
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length}`); assertMetrics(m);
  assert.equal(m.metricsDropped > 0, true, 'the surplus is counted, not silently cut');
  const few = nightLearnMetrics(nightReport({ now: NOW, passes: Array.from({ length: 6 }, (_, i) => pass(i + 1, { readScore: READ() })) }));
  assert.equal(few.readStepPasses, NIGHT_PASSES_SHOWN); assert.ok(!('p5ReadScored' in few));
});
test('nightLearnMetrics carries no words: the planted text of a turn never reaches a name or a value', () => {
  const m = nightLearnMetrics(nightReport({ now: NOW, passes: [pass(1, { readScore: READ(), teacher: TEACH(), text: 'a very private secret word' })] }));
  assert.ok(!JSON.stringify(m).includes('secret'));
});
