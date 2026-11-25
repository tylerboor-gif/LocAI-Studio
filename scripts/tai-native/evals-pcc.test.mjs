// v6.8.8.2 Gate A (A5): the check-up's "Apple's private cloud" subject: asked for by name, six skills, quick size only,
// Qwen's instructions label, and the default run unchanged. Fixture engine: $0, no model, no Apple.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createEvalsService, planRun, instructionsFor, SUBJECTS } from './evals.mjs';
import { loadSkills } from './fixture-evals.mjs';

const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const PCC_SKILLS = ['carries-conversation', 'picks-up-where-left-off', 'web-faithfulness', 'fast-lane-quality', 'context', 'guardrail-false-refusals'];

test('the default run is Apple and Qwen only; pcc is asked for by name and gets exactly six skills', () => {
  assert.ok(SUBJECTS.includes('pcc'));
  const skills = loadSkills();
  assert.ok(!planRun(skills, { size: 'quick' }).some(s => s.subject === 'pcc'));
  const steps = planRun(skills, { subjects: ['pcc'], size: 'quick' });
  assert.ok(steps.every(s => s.subject === 'pcc'));
  assert.deepEqual(steps.map(s => s.skillId).sort(), [...PCC_SKILLS].sort());
  assert.equal(steps.length, 6);
});

test('the private cloud runs under Qwen\'s instructions label, like Qwen', () => {
  assert.equal(instructionsFor({ skillId: 'context', subject: 'pcc' }, { label: 'production-new' }), 'production-new');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'qwen' }, { label: 'production-new' }), 'production-new');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'apple' }, { label: 'production-new' }), 'stand-in');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'pcc' }, null), 'stand-in');
});

test('the service refuses a non-quick pcc run, lists its cost, and runs a quick one on the fixture engine', async () => {
  const svc = createEvalsService({ engine: 'fixture' });
  const refused = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'full' });
  assert.equal(refused.code, 422); assert.equal(refused.body.code, 'pcc-quick-only');
  const list = await call(svc, 'GET', '/tai/evals/list');
  assert.ok(list.body.privateCloud.calls > 0);
  assert.equal(list.body.privateCloud.skills.length, 6);
  assert.ok(list.body.privateCloud.estimateMs > 0);
  const r = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(r.code, 202);
  assert.equal(r.body.pccCalls, list.body.privateCloud.calls);
  await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.equal(p.body.state, 'done'); assert.ok(p.body.pccCalls > 0, 'the view carries pccCalls');
  assert.deepEqual(p.body.results.map(x => x.skillId).sort(), [...PCC_SKILLS].sort());
  assert.ok(p.body.results.every(x => x.subject === 'pcc' && x.engine === 'fixture'));
});
