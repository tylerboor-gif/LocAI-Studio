// v6.8.8.9 session 10 (Z3): the check-up's local subject holds the seat for its run. A local step the worker says another model
// answered is not run (SEAT_LOST: nothing of it is scored), and the run's end releases the hold once. A stand-in runner and loader
// over the fixture engine; made-up keys, a fixed clock, no Mac, no model. $0.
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
const service = (answered, released) => createEvalsService({ engine: 'fixture', telemetry: createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-hold-')), now: () => T }), now: () => T,
  toolsRunner: runner, localModels: () => MODELS, useLocalModel: async () => true, localModelNow: async () => answered, releaseLocalModel: () => { released.n++; } });

test('a local step another model answered is not run (SEAT_LOST) and the hold ends once with the run', async () => {
  const released = { n: 0 }, svc = service('made-up-a', released);
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'], localModel: 'made-up-b' });
  assert.equal(r.code, 202, JSON.stringify(r.body)); await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.results.filter((x) => x.subject === 'qwen').length, 0, 'nothing another model answered is scored');
  assert.ok(p.notRun.some((x) => x.subject === 'qwen' && /^SEAT_LOST/.test(x.reason)), JSON.stringify(p.notRun));
  assert.equal(released.n, 1, 'released once, at the run\'s end');
});

test('a local step the seated model answered is scored, and the hold still ends with the run', async () => {
  const released = { n: 0 }, svc = service('made-up-b', released);
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'], localModel: 'made-up-b' });
  assert.equal(r.code, 202); await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.results.filter((x) => x.subject === 'qwen' && x.localModel === 'made-up-b').length, 1);
  assert.equal(released.n, 1);
});
