// v6.8.8.9 session 5, Gate 0 (0.4): the check-up's local subject runs on the local model the caller names. A stand-in runner and a
// stand-in model loader over the fixture engine: the named model is loaded once before the first local step, every local result and
// stored row carries its key, an unknown key is refused 422 `local-model`, and a model that cannot load ends the run failed naming
// its label. Made-up keys, a fixed clock, no Mac, no model. $0.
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
const T = 5_000_000;   // a fixed made-up clock
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const MODELS = [{ key: 'made-up-a', label: 'Made Up A' }, { key: 'made-up-b', label: 'Made Up B' }];
const store = () => createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-evals-local-')), now: () => T });
const runnerOf = (log) => async (o) => { log.push(`step:${o.subject}`); o.onProgress({ done: 1 });
  return { engine: 'launcher', cancelled: false, rows: [{ id: 'a1', input: 'Made up.', expected: 'answer', actual: 'answer', pass: true, ms: 5 }], summary: { skillId: TOOLS_SKILL, subject: o.subject, samples: 1, passed: 1, graded: 1, ms: 5 } }; };

test('the named local model is loaded once before the first local step, and every local result and stored row carries its key', async () => {
  const log = [], tel = store();
  const svc = createEvalsService({ engine: 'fixture', telemetry: tel, now: () => T, toolsRunner: runnerOf(log), localModels: () => MODELS, useLocalModel: async (key) => { log.push(`use:${key}`); return true; } });
  const list = await call(svc, 'GET', '/tai/evals/list');
  assert.deepEqual(list.body.localModels, MODELS, 'the list carries the installed local models');
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen', 'pcc'], localModel: 'made-up-b' });
  assert.equal(r.code, 202, JSON.stringify(r.body)); await svc.wait();
  assert.equal(log.filter((x) => x.startsWith('use:')).length, 1, 'loaded once');
  assert.equal(log[0], 'use:made-up-b', 'and before the first local step'); assert.ok(log.indexOf('step:qwen') > 0);
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'done');
  const local = p.results.filter((x) => x.subject === 'qwen'), other = p.results.filter((x) => x.subject !== 'qwen');
  assert.ok(local.length >= 1 && local.every((x) => x.localModel === 'made-up-b'), 'every local result says which model');
  assert.ok(other.every((x) => x.localModel === undefined), 'another subject says none');
  const rows = tel.benchByKind({ kind: 'evaluation' }).filter((x) => x.subject === 'qwen');
  assert.ok(rows.length >= 1 && rows.every((x) => x.localModel === 'made-up-b'), 'the stored rows carry it too');
});

test('a run with no local model named loads nothing and its local results say none', async () => {
  const log = [];
  const svc = createEvalsService({ engine: 'fixture', telemetry: store(), now: () => T, toolsRunner: runnerOf(log), localModels: () => MODELS, useLocalModel: async (key) => { log.push(`use:${key}`); return true; } });
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'] }); assert.equal(r.code, 202); await svc.wait();
  assert.deepEqual(log, ['step:qwen'], 'the loader is not called');
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.ok(p.results.every((x) => x.localModel === undefined));
});

test('an unknown local model is refused 422 local-model, and one that cannot load ends the run failed naming its label', async () => {
  const log = [];
  const svc = createEvalsService({ engine: 'fixture', telemetry: store(), now: () => T, toolsRunner: runnerOf(log), localModels: () => MODELS, useLocalModel: async (key) => { log.push(`use:${key}`); return false; } });
  const bad = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'], localModel: 'made-up-zzz' });
  assert.equal(bad.code, 422); assert.equal(bad.body.code, 'local-model'); assert.deepEqual(log, [], 'nothing was loaded or run');
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick', skills: [TOOLS_SKILL], subjects: ['qwen'], localModel: 'made-up-a' }); assert.equal(r.code, 202); await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'failed'); assert.match(p.reason, /Made Up A/, `the reason names the model's label: ${p.reason}`);
  assert.deepEqual(log, ['use:made-up-a'], 'asked once, and no step ran');
});
