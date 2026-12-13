// v6.8.8.8 session 9A (Track 2 E2) — how the night's read-score step ended, per pass: history().passes[i].readStep
// {planned, ran, code} from a made-up journal (scripts/tai-store/sleep.mjs), and the night report's readStepPlanned,
// readStepRan and p<n>ReadEnd<Code> (nightReport.mjs). Made-up journal rows in a temp folder, a fixed injected clock, no model,
// no network, no launcher. Codes and counts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSleepService } from './sleep.mjs';
import { nightReport, nightLearnMetrics, NIGHT_PASSES_SHOWN } from './nightReport.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed afternoon
const READ = { id: 'read-score', kind: 'read-score' }, OTHER = { id: 'tidy', kind: 'tidy' };

// One pass's rows: its plan row (with or without the read-score step), then what the pass wrote, then its finish.
const planRow = (id, hoursAgo, steps) => ({ type: 'plan', passId: id, at: NOW - hoursAgo * HOUR, steps, summary: { quiet: false } });
const finished = (id, hoursAgo) => ({ type: 'finished', passId: id, at: NOW - hoursAgo * HOUR + 60_000, pccCalls: 0 });
const journalRows = [
  // newest first by time: A (scored nothing, no labels), B (step threw), C (yielded before it), D (done, no row), E (not planned), F (open pass)
  planRow('pa', 1, [OTHER, READ]),
  { type: 'read-score', passId: 'pa', at: NOW - 1 * HOUR + 1000, stepId: 'read-score', scored: 0, failed: 0, labelled: 0, waiting: 0, testRun: 0, scriptedSpoken: 0, code: 'no-labels' },
  { type: 'done', passId: 'pa', at: NOW - 1 * HOUR + 2000, stepId: 'read-score' },
  finished('pa', 1),
  planRow('pb', 2, [READ]),
  { type: 'done', passId: 'pb', at: NOW - 2 * HOUR + 1000, stepId: 'read-score', error: 'boom' },
  finished('pb', 2),
  planRow('pc', 3, [OTHER, READ]),
  { type: 'yield', passId: 'pc', at: NOW - 3 * HOUR + 1000, why: 'conversation' },
  finished('pc', 3),
  planRow('pd', 4, [READ]),
  { type: 'done', passId: 'pd', at: NOW - 4 * HOUR + 1000, stepId: 'read-score' },
  finished('pd', 4),
  planRow('pe', 5, [OTHER]),
  { type: 'done', passId: 'pe', at: NOW - 5 * HOUR + 1000, stepId: 'tidy' },
  finished('pe', 5),
  planRow('pf', 6, [READ]),   // an open pass: nothing after its plan
];

function service(rows) {
  const dir = mkdtempSync(join(tmpdir(), 'sleep-read-step-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'journal.jsonl'), rows.map((r) => JSON.stringify(r) + '\n').join(''));
  return createSleepService({ dir, memory: () => null, now: () => NOW, autoTick: false });
}
const byId = (h) => Object.fromEntries(h.passes.map((p) => [p.passId, p.readStep]));

test('history: each pass says whether read-score was planned, whether it ran, and how it ended, as one code', () => {
  const steps = byId(service(journalRows).history({ days: 1 }));
  assert.deepEqual(steps.pa, { planned: true, ran: true, code: 'no-labels' }, 'the step\'s own code');
  assert.deepEqual(steps.pb, { planned: true, ran: true, code: 'error-boom' }, 'it threw before writing its row');
  assert.deepEqual(steps.pc, { planned: true, ran: false, code: 'yielded-conversation' }, 'the pass stopped before it');
  assert.deepEqual(steps.pd, { planned: true, ran: true, code: 'no-row' }, 'its done row, no row of its own');
  assert.deepEqual(steps.pe, { planned: false, ran: false, code: 'not-planned' }, 'no command reader on that launcher');
  assert.deepEqual(steps.pf, { planned: true, ran: false, code: 'not-reached' }, 'an open pass');
});

test('history: the scratch fields the code is made from do not leak into the pass', () => {
  const p = service(journalRows).history({ days: 1 }).passes.find((x) => x.passId === 'pa');
  assert.ok(!('readDone' in p) && !('lastYield' in p) && !('stepKinds' in p));
});

test('history: a code is lower-case letters, digits and hyphens, at most 40 long', () => {
  const rows = [planRow('pg', 1, [READ]), { type: 'done', passId: 'pg', at: NOW - HOUR + 1000, stepId: 'read-score', error: 'Bad Thing: 123!' }];
  const { code } = byId(service(rows).history({ days: 1 })).pg;
  assert.match(code, /^[a-z0-9-]{1,40}$/); assert.equal(code, 'error-bad-thing-123-');
});

test('night report: each pass\'s readStep is passed on, and the metrics count planned and ran and name each pass\'s end', () => {
  const h = service(journalRows).history({ days: 1 });
  const r = nightReport({ now: NOW, passes: h.passes });
  assert.deepEqual(r.passes.map((p) => p.readStep), [
    { planned: true, ran: true, code: 'no-labels' }, { planned: true, ran: true, code: 'error-boom' }, { planned: true, ran: false, code: 'yielded-conversation' },
    { planned: true, ran: true, code: 'no-row' }, { planned: false, ran: false, code: 'not-planned' }, { planned: true, ran: false, code: 'not-reached' }], 'newest first');
  const m = nightLearnMetrics(r);
  assert.equal(NIGHT_PASSES_SHOWN, 4, 'only the newest four passes are named one by one');
  assert.equal(m.readStepPlanned, 4); assert.equal(m.readStepRan, 3);
  assert.equal(m.p1ReadEndNoLabels, true); assert.equal(m.p2ReadEndErrorBoom, true); assert.equal(m.p3ReadEndYieldedConversation, true);
  assert.equal(m.p4ReadEndNoRow, true); assert.ok(!('p5ReadEndNotPlanned' in m));
  for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'boolean' || Number.isFinite(v), k);
});

test('night report: a pass with no readStep (an older journal) gives null and adds no end code', () => {
  const r = nightReport({ now: NOW, passes: [{ passId: 'old', startedAt: NOW - HOUR, finished: true }] });
  assert.equal(r.passes[0].readStep, null);
  const m = nightLearnMetrics(r);
  assert.equal(m.readStepPlanned, 0); assert.equal(m.readStepRan, 0); assert.ok(!Object.keys(m).some((k) => /ReadEnd/.test(k)));
});
