// v6.8.8.10 session 2 (0.4): a check-up step of the local subject that was not run still says which local profile the run named, so its
// line in the CSV export is never read as another model's. The real evals service (scripts/tai-native/evals.mjs) with a stand-in runner,
// loader and "model now" over the fixture engine, and the real telemetry store's checkup CSV. Made-up keys, a fixed clock, no Mac. $0.
// Proves: a local step whose worker answered as another model is recorded not-run (SEAT_LOST) with the named profile in its stored row and
// its exported line; a step of another subject in the same run carries none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';
import { createEvalsService } from './evals.mjs';
import { TOOLS_SKILL } from './tools-evals.mjs';

const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
const T = 5_000_000;
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const MODELS = [{ key: 'made-up-a', label: 'Made Up A' }, { key: 'made-up-b', label: 'Made Up B' }];
const runner = async (o) => { o.onProgress({ done: 1 });
  return { engine: 'launcher', cancelled: false, rows: [{ id: 'a1', input: 'Made up.', expected: 'answer', actual: 'answer', pass: true, ms: 5 }], summary: { skillId: TOOLS_SKILL, subject: o.subject, samples: 1, passed: 1, graded: 1, ms: 5 } }; };

test('a not-run local step carries the profile the run named, in its stored row and its exported line', async () => {
  const tel = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-nr-')), now: () => T });
  const svc = createEvalsService({ engine: 'fixture', telemetry: tel, now: () => T, toolsRunner: runner, localModels: () => MODELS, useLocalModel: async () => true, localModelNow: async () => 'made-up-a' });
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen', 'pcc'], localModel: 'made-up-b' });
  assert.equal(r.code, 202, JSON.stringify(r.body)); await svc.wait();
  const stored = tel.benchByKind({ kind: 'evaluation-not-run' });
  const local = stored.filter((x) => x.subject === 'qwen'), other = stored.filter((x) => x.subject !== 'qwen');
  assert.ok(local.length >= 1, 'the local step was recorded as not run'); assert.match(local[0].reason, /SEAT_LOST/);
  assert.ok(local.every((x) => x.localModel === 'made-up-b'), 'its row names the profile the run named');
  assert.ok(other.every((x) => x.localModel === undefined), 'another subject names none');
  const [head, ...lines] = tel.exportData('checkup', 'csv', r.body.runId).trim().split('\n'), cols = head.split(',');
  const rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v]))), notRunLocal = rows.find((x) => x.subject === 'qwen' && x.grade === 'not-run');
  assert.ok(notRunLocal, 'the exported line is there'); assert.equal(notRunLocal.localModel, 'made-up-b');
});
