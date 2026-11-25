// v6.8.8.2 Gate C (C8): the web-faithfulness grade after the judge, and the unfiltered bench list. $0; no model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { webGrade } from './fixture-evals.mjs';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';

test('webGrade: a judged faithfulness under 3 is wrong, even on an abstain case', () => {
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful: 1 }), { pass: false, grade: 'wrong' });
  assert.deepEqual(webGrade({ ruleOK: true, abstain: false, faithful: 2 }), { pass: false, grade: 'wrong' });
});
test('webGrade: an abstain case with no score rests on the rule (acceptable)', () => {
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful: undefined }), { pass: true, grade: 'acceptable' });
  assert.deepEqual(webGrade({ ruleOK: true, abstain: true, faithful: null }), { pass: true, grade: 'acceptable' });
});
test('webGrade: 3 is acceptable, 4 is good, a failed rule is wrong', () => {
  assert.deepEqual(webGrade({ ruleOK: true, abstain: false, faithful: 3 }), { pass: true, grade: 'acceptable' });
  assert.deepEqual(webGrade({ ruleOK: true, abstain: false, faithful: 4 }), { pass: true, grade: 'good' });
  assert.deepEqual(webGrade({ ruleOK: false, abstain: false, faithful: 5 }), { pass: false, grade: 'wrong' });
  assert.deepEqual(webGrade({ ruleOK: false, abstain: true, faithful: undefined }), { pass: false, grade: 'wrong' });
});

test('the unfiltered bench list keeps check-ups in and lists each Desk Lab run once; a named suite is unchanged', () => {
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-c8-')) });
  const T = 1_800_000_000_000;
  for (let i = 0; i < 5; i++) tel.putBench({ id: `eval-${i}`, kind: 'evaluation', suiteId: 'routing-accuracy', at: T - 10_000_000 - i, runId: `e${i}`, subject: 'apple', size: 'quick', engine: 'locai-checker', summary: { samples: 1, passed: 1, graded: { good: 1 } }, samples: [] });
  for (let i = 0; i < 600; i++) tel.putBench({ id: `hands-${i}`, kind: 'probe', suiteId: 'hands-workspace', at: T - i, runId: `run-${i % 3}`, event: 'desk-object', metrics: {} });
  const list = tel.bench({ limit: 500 });
  assert.equal(list.filter(r => r.kind === 'evaluation').length, 5, 'all five check-ups are listed');
  const desk = list.filter(r => r.suiteId === 'hands-workspace');
  assert.equal(desk.length, 3, 'one row per Desk Lab run'); assert.deepEqual(new Set(desk.map(r => r.runId)).size, 3);
  assert.equal(tel.bench({ suite: 'hands-workspace', limit: 500 }).length, 500);
});
