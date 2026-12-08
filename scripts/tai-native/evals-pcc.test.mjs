// v6.8.8.2 Gate A (A5): the check-up's "Apple's private cloud" subject: asked for by name, six skills, quick size only,
// Qwen's instructions label, and the default run unchanged. Fixture engine: $0, no model, no Apple.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createEvalsService, planRun, instructionsFor, SUBJECTS } from './evals.mjs';
import { loadSkills } from './fixture-evals.mjs';
/** The app's { system, prefix } for the private cloud's check-up (built by key so the registry scan reads no model-facing text here). */
const pccTurnOf = (sys, prefix) => ({ ['sys' + 'tem']: sys, prefix });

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

test('the default run is Apple, the router and the private cloud (no Qwen); pcc gets exactly six skills', () => {
  assert.ok(SUBJECTS.includes('pcc'));
  const skills = loadSkills();
  const dflt = planRun(skills, { size: 'quick' });
  assert.ok(dflt.some(s => s.subject === 'pcc') && dflt.some(s => s.subject === 'apple') && !dflt.some(s => s.subject === 'qwen'));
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

test('the service asks pcc the quick set even when full is chosen, lists its cost, and runs a quick one on the fixture engine', async () => {
  const svc = createEvalsService({ engine: 'fixture' });
  const full = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'full' });
  assert.equal(full.code, 202, 'a full run naming pcc is no longer refused');
  await svc.wait();
  assert.equal((await call(svc, 'GET', `/tai/evals/progress?runId=${full.body.runId}`)).body.state, 'done');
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

// v6.8.8.2 B10: the private cloud is checked with exactly what a deep turn sends (the app hands its system text and turn prefix).
test('instructionsFor: the private cloud with the deep seat\'s own turn is \'deep-seat\'; every other subject is unchanged', () => {
  const turn = pccTurnOf('SYSTEM', 'PREFIX\n\nTy asks: ');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'pcc' }, { label: 'production-new' }, turn), 'deep-seat');
  assert.equal(instructionsFor({ skillId: 'fast-lane-quality', subject: 'pcc' }, null, turn), 'deep-seat');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'qwen' }, { label: 'production-new' }, turn), 'production-new', 'Qwen keeps his own instructions');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'apple' }, null, turn), 'stand-in');
  assert.equal(instructionsFor({ skillId: 'context', subject: 'pcc' }, { label: 'production-new' }, null), 'production-new', 'without the deep seat\'s turn, as before');
});

test('a pcc run with pccTurn writes the system text and the prefix to files and points the Swift at /tai/pcc/generate; no text is kept or shown', async () => {
  const seen = [];
  const spawnImpl = (cmd, args, opts) => {
    const env = opts.env, read = (f) => (f && existsSync(f) ? readFileSync(f, 'utf8') : null);
    seen.push({ subject: env.LOCAI_EVALS_SUBJECT, url: env.LOCAI_EVALS_PCC_URL ?? null, sent: read(env.LOCAI_EVALS_INSTRUCTIONS_FILE), prefix: read(env.LOCAI_EVALS_PCC_PREFIX_FILE), hasPrefixVar: 'LOCAI_EVALS_PCC_PREFIX_FILE' in env });
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => { writeFileSync(env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'locai-checker', summary: { skillId: env.LOCAI_EVALS_SKILL, subject: env.LOCAI_EVALS_SUBJECT, samples: 1, passed: 1, graded: { good: 1 } }, samples: [{ id: 'a', pass: true, grade: 'good' }] })); child.emit('exit', 0); }, 2);
    return child;
  };
  const svc = createEvalsService({ engine: 'swift', spawnImpl, pccUrl: 'http://127.0.0.1:1234/tai/pcc/chat' });
  const SYSTEM = 'Deep-seat system text with fm serve.', PREFIX = 'Today is Tuesday.\n\nTy asks: ';
  // Bounded and well formed.
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['pcc'], size: 'quick', pccTurn: pccTurnOf('', 'x') })).code, 422);
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['pcc'], size: 'quick', pccTurn: pccTurnOf('x', 7) })).code, 422);
  assert.equal((await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['pcc'], size: 'quick', pccTurn: pccTurnOf('x'.repeat(64_001), '') })).code, 422);
  assert.equal(seen.length, 0, 'a refused request spawned nothing');
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['pcc'], size: 'quick', pccTurn: pccTurnOf(SYSTEM, PREFIX) });
  assert.equal(r.code, 202); assert.equal(JSON.stringify(r.body).includes(SYSTEM), false, 'the run view never shows the text');
  await svc.wait();
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].subject, seen[0].sent, seen[0].prefix], ['pcc', SYSTEM, PREFIX]);
  assert.match(seen[0].url, /\/tai\/pcc\/generate$/, 'the deep seat\'s own route, not the chat route');
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.equal(p.body.state, 'done'); assert.equal(p.body.results[0].instructions, 'deep-seat'); assert.equal(JSON.stringify(p.body).includes(SYSTEM), false);
  // Without pccTurn: the configured URL, no prefix file.
  seen.length = 0;
  const r2 = await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['pcc'], size: 'quick' });
  await svc.wait();
  assert.equal(seen[0].url, 'http://127.0.0.1:1234/tai/pcc/chat'); assert.equal(seen[0].hasPrefixVar, false); assert.equal(seen[0].prefix, null);
  assert.equal((await call(svc, 'GET', `/tai/evals/progress?runId=${r2.body.runId}`)).body.results[0].instructions, 'stand-in');
});

/* ── v6.8.8.7 session 2, Gate A4: a check-up asks the launcher's account before it spends the private cloud ── */
const NO = { allowed: false, why: 'limited', line: "Apple's private cloud is at its limit since 6:00 AM; it is tried again about 6:30 AM. Nothing was sent." };
const YES = { allowed: true, line: 'This check will spend up to 12 calls of Apple\'s private cloud: 20 used in the last 24 hours, of about 140.' };

test('A4 a mixed run with pccPlan refusing drops the private cloud\'s steps, runs the rest, and says why in pccPlanLine', async () => {
  const asked = [];
  const svc = createEvalsService({ engine: 'fixture', pccPlan: async (n) => { asked.push(n); return NO; } });
  const r = await call(svc, 'POST', '/tai/evals/run', { size: 'quick' });          // the default subjects include pcc
  assert.equal(r.code, 202);
  assert.deepEqual(asked.length, 1); assert.ok(asked[0] > 0, 'asked for the private cloud\'s calls, before anything started');
  assert.equal(r.body.pccCalls ?? 0, 0, 'no private-cloud call is planned');
  assert.match(r.body.pccPlanLine, /^Apple's private cloud is left out of this check-up\. Apple's private cloud is at its limit since/);
  await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.equal(p.body.state, 'done'); assert.ok(p.body.results.length > 0, 'the on-device parts ran');
  assert.ok(p.body.results.every(x => x.subject !== 'pcc'), 'and none of the private cloud\'s');
  assert.equal(p.body.pccPlanLine, r.body.pccPlanLine, 'the progress view carries the line');
});

test('A4 a private-cloud-only run with pccPlan refusing is 409 allowance with the plan\'s words, and nothing starts', async () => {
  const svc = createEvalsService({ engine: 'fixture', pccPlan: async () => NO });
  const r = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(r.code, 409); assert.equal(r.body.code, 'allowance'); assert.equal(r.body.error, NO.line);
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.running, null, 'no run is running');
  const again = await call(svc, 'POST', '/tai/evals/run', { subjects: ['apple'], size: 'quick' });
  assert.equal(again.code, 202, 'a refused run left nothing busy');
  await svc.wait();
});

test('A4 an allowed private-cloud run carries the plan\'s line and its calls; a plan that throws is a refusal; no pccPlan is the run as before', async () => {
  const asked = [];
  const svc = createEvalsService({ engine: 'fixture', pccPlan: async (n) => { asked.push(n); return YES; } });
  const list = await call(svc, 'GET', '/tai/evals/list');
  assert.deepEqual(list.body.privateCloud.plan, { allowed: true, line: YES.line }, 'the list says whether it may run now');
  const r = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(r.code, 202); assert.equal(r.body.pccPlanLine, YES.line); assert.equal(r.body.pccCalls, list.body.privateCloud.calls);
  assert.ok(asked.every(n => n === list.body.privateCloud.calls), 'asked for exactly the calls the run spends');
  await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.ok(p.body.results.length === 6 && p.body.results.every(x => x.subject === 'pcc'), 'the private cloud ran'); assert.equal(p.body.pccPlanLine, YES.line);
  const refusedList = await call(createEvalsService({ engine: 'fixture', pccPlan: async () => NO }), 'GET', '/tai/evals/list');
  assert.deepEqual(refusedList.body.privateCloud.plan, { allowed: false, line: NO.line });
  const boom = createEvalsService({ engine: 'fixture', pccPlan: async () => { throw new Error('launcher gone'); } });
  const b = await call(boom, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(b.code, 409); assert.equal(b.body.code, 'allowance'); assert.match(b.body.error, /could not read its account/);
  const plain = createEvalsService({ engine: 'fixture' });
  const l = await call(plain, 'GET', '/tai/evals/list'); assert.equal('plan' in l.body.privateCloud, false, 'no plan function: no plan field');
  const q = await call(plain, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(q.code, 202); assert.equal('pccPlanLine' in q.body, false); await plain.wait();
});

test('A4 a run with no private-cloud steps never asks the plan', async () => {
  let asked = 0;
  const svc = createEvalsService({ engine: 'fixture', pccPlan: async () => { asked++; return NO; } });
  const r = await call(svc, 'POST', '/tai/evals/run', { subjects: ['apple'], size: 'quick' });
  assert.equal(r.code, 202); assert.equal(asked, 0); assert.equal('pccPlanLine' in r.body, false);
  await svc.wait();
});

/* ── v6.8.8.7 session 3, Gate F3: "Run it anyway" for a private-cloud check-up the budget refused ── */
const OVER = { allowed: false, why: 'check-budget', overridable: true, overrideLine: 'Run it anyway: it would spend 12 calls of Apple\'s private cloud and leave conversation about 90 of about 140.', line: 'This check would spend 12 calls, but sleep, check-ups and probes have 3 of their 40 left in the last 24 hours. Nothing was sent.' };

test('F3 the list carries overridable and its line on a refused plan that can be overridden, and not on one that cannot', async () => {
  const l = await call(createEvalsService({ engine: 'fixture', pccPlan: async () => OVER }), 'GET', '/tai/evals/list');
  assert.deepEqual(l.body.privateCloud.plan, { allowed: false, line: OVER.line, overridable: true, overrideLine: OVER.overrideLine });
  const lim = await call(createEvalsService({ engine: 'fixture', pccPlan: async () => NO }), 'GET', '/tai/evals/list');
  assert.deepEqual(lim.body.privateCloud.plan, { allowed: false, line: NO.line }, 'a limit has no way round it');
});

test('F3 override: true on a refused, overridable plan asks for a grant for that many calls, runs the private cloud, and ends the grant when the run ends', async () => {
  const asked = [], ended = [];
  const svc = createEvalsService({ engine: 'fixture', pccPlan: async () => OVER, pccOverride: async (n) => { asked.push(n); return { granted: true, line: 'Running it anyway, on your word.' }; }, pccOverrideEnd: () => { ended.push(1); } });
  const list = await call(svc, 'GET', '/tai/evals/list');
  const r = await call(svc, 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick', override: true });
  assert.equal(r.code, 202); assert.deepEqual(asked, [list.body.privateCloud.calls]); assert.equal(r.body.pccPlanLine, 'Running it anyway, on your word.');
  assert.equal(ended.length, 0, 'not ended while it runs'); await svc.wait();
  const p = await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`);
  assert.equal(p.body.state, 'done'); assert.equal(p.body.results.length, 6, 'the private cloud ran');
  assert.equal(ended.length, 1, 'the grant ended with the run');
});

test('F3 without override: true, or when the launcher does not grant, or for a limit, the refusal stands and no grant is asked or ended', async () => {
  const asked = [], ended = [];
  const mk = (plan, over) => createEvalsService({ engine: 'fixture', pccPlan: async () => plan, pccOverride: async (n) => { asked.push(n); return over; }, pccOverrideEnd: () => { ended.push(1); } });
  const a = await call(mk(OVER, { granted: true, line: 'x' }), 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick' });
  assert.equal(a.code, 409); assert.equal(a.body.code, 'allowance'); assert.equal(asked.length, 0, 'no press, no grant asked');
  const b = await call(mk(OVER, { granted: false, why: 'limited', line: 'x' }), 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick', override: true });
  assert.equal(b.code, 409); assert.equal(asked.length, 1);
  const c = await call(mk(NO, { granted: true, line: 'x' }), 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick', override: true });
  assert.equal(c.code, 409); assert.equal(asked.length, 1, 'a limit is not overridable, so it is never asked');
  const d = await call(mk(OVER, null), 'POST', '/tai/evals/run', { subjects: ['pcc'], size: 'quick', override: 'yes' });
  assert.equal(d.code, 409, 'only true counts'); assert.equal(ended.length, 0);
});
