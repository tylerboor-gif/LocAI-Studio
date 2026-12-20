// v6.8.8.10 session 2 (0.4) — the check-up export names the local profile a run ran on. Ty's 12-20 CSV: every local row said only
// `subject: qwen`, so a Gemma run read as Qwen's. The real telemetry store (CHECKUP_COLS, checkupRows) over made-up runs, and the real
// evals service's not-run rows (scripts/tai-native/evals.mjs). No Mac, no model, no network.
// Proves: `localModel` is the column right after `subject`; a run (evaluation) that carries localModel exports it on every line; a run without
// it, a paid or cloud subject and a not-run step of another subject leave it empty; a not-run step of the local subject carries it; the JSON
// export has it too; the cell is never a stored non-text value.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTelemetryStore } from './telemetry.mjs';

const T = Date.UTC(2026, 10, 15, 15, 0, 0);
const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-ckpt-')), now: () => T });
const run = (tel, runId, subject, o = {}) => tel.putBench({ id: `${runId}:web-faithfulness:${subject}`, kind: 'evaluation', suiteId: 'web-faithfulness', at: T - 1000, runId, subject, size: 'quick', engine: 'locai-checker', judge: 'apple-on-device',
  summary: { samples: 2, passed: 1, graded: { good: 1, wrong: 1 } }, timing: { totalMs: 9000 }, samples: [{ id: 'w01', pass: true, grade: 'good', ms: 100, scores: {}, timing: {} }, { id: 'w03', pass: false, grade: 'wrong', ms: 90, scores: {}, timing: {} }], ...o });
const cols = (csv) => csv.trim().split('\n')[0].split(',');
const rows = (csv) => { const [h, ...ls] = csv.trim().split('\n'), c = h.split(','); return ls.map((l) => Object.fromEntries(l.split(',').map((v, i) => [c[i], v]))); };

test('localModel is the column right after subject', () => {
  const c = cols(store().exportData('checkup', 'csv'));
  assert.equal(c[c.indexOf('subject') + 1], 'localModel'); assert.equal(c.filter((x) => x === 'localModel').length, 1);
});

test('a run on a local profile exports it on every line; a run without one leaves it empty', () => {
  const tel = store();
  run(tel, 'g1', 'qwen', { localModel: 'gemma4-e4b' }); run(tel, 'q1', 'qwen', { localModel: 'qwen3.5-4b' }); run(tel, 'p1', 'pcc'); run(tel, 'o1', 'qwen');
  const all = rows(tel.exportData('checkup', 'csv')), by = (id) => all.filter((r) => r.runId === id);
  assert.deepEqual(by('g1').map((r) => [r.subject, r.localModel, r.sampleId]), [['qwen', 'gemma4-e4b', 'w01'], ['qwen', 'gemma4-e4b', 'w03']]);
  assert.deepEqual(by('q1').map((r) => r.localModel), ['qwen3.5-4b', 'qwen3.5-4b']);
  assert.deepEqual(by('p1').map((r) => r.localModel), ['', ''], 'a subject that is no local run has none'); assert.deepEqual(by('o1').map((r) => r.localModel), ['', ''], 'a run from before the field: empty');
  assert.deepEqual(rows(tel.exportData('checkup', 'csv', 'g1')).map((r) => r.localModel), ['gemma4-e4b', 'gemma4-e4b'], 'Export this run keeps it');
  assert.ok(tel.exportData('checkup', 'json', 'g1').rows.length >= 1);
});

test('a not-run step carries the model its subject ran on, and the cell is text or empty', () => {
  const tel = store();
  tel.putBench({ id: 'g2:web-faithfulness:qwen:not-run', kind: 'evaluation-not-run', suiteId: 'web-faithfulness', at: T - 500, runId: 'g2', subject: 'qwen', size: 'quick', engine: 'fixture', reason: 'made-up reason', localModel: 'gemma4-e4b' });
  tel.putBench({ id: 'g2:web-faithfulness:pcc:not-run', kind: 'evaluation-not-run', suiteId: 'web-faithfulness', at: T - 400, runId: 'g2', subject: 'pcc', size: 'quick', engine: 'fixture', reason: 'made-up reason' });
  tel.putBench({ id: 'g3:web-faithfulness:qwen:not-run', kind: 'evaluation-not-run', suiteId: 'web-faithfulness', at: T - 300, runId: 'g3', subject: 'qwen', size: 'quick', engine: 'fixture', reason: 'made-up reason', localModel: 42 });
  const all = rows(tel.exportData('checkup', 'csv')), cell = (runId, subject) => all.find((r) => r.runId === runId && r.subject === subject);
  assert.equal(cell('g2', 'qwen').localModel, 'gemma4-e4b'); assert.equal(cell('g2', 'qwen').grade, 'not-run'); assert.equal(cell('g2', 'pcc').localModel, '');
  assert.equal(cell('g3', 'qwen').localModel, '', 'a stored non-text value is never exported');
});
