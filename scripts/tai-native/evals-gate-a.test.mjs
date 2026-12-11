// v6.8.8.3 Gate A: the check-up's brains. Default subjects (Apple, the router, the private cloud; never Qwen unless named),
// the private cloud asked the quick set inside a full run, a failed step recorded while the run goes on, the last failed run
// kept until dismissed, and the list carrying `defaultSubjects` and `qwenLoaded`. Fixture engine and a stand-in `swift test`:
// $0, no model, no Apple.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, writeFileSync, existsSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEvalsService, planRun, DEFAULT_SUBJECTS, PCC_NOT_RUN_LINE, NO_RESULT_LINE } from './evals.mjs';
import { loadSkills, loadDataset, samplesFor } from './fixture-evals.mjs';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';

const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const tmp = () => mkdtempSync(join(tmpdir(), 'locai-evals-gate-a-'));
/** A launcher root of its own (the failed run is kept under it) that reads the repo's skills and datasets. */
const rootOf = () => { const r = tmp(); symlinkSync(fileURLToPath(new URL('../../scripts', import.meta.url)), join(r, 'scripts')); return r; };

test('the default plan asks Apple, the router and the private cloud, and never Qwen', () => {
  assert.deepEqual([...DEFAULT_SUBJECTS], ['apple', 'router-apple', 'pcc']);
  const subjects = new Set(planRun(loadSkills(), { size: 'quick' }).map(s => s.subject));
  assert.deepEqual([...subjects].sort(), ['apple', 'pcc', 'router-apple']);
  assert.ok(!subjects.has('qwen'));
  const named = planRun(loadSkills(), { subjects: ['apple', 'qwen'], size: 'quick' });
  assert.ok(named.some(s => s.subject === 'qwen') && !named.some(s => s.subject === 'pcc'), 'Qwen is checked when a caller names him');
});

test('a full plan asks the private cloud the quick set; every step carries its size', () => {
  const skills = loadSkills();
  const steps = planRun(skills, { size: 'full' });
  const pcc = steps.filter(s => s.subject === 'pcc'), others = steps.filter(s => s.subject !== 'pcc');
  assert.ok(pcc.length > 0 && others.length > 0);
  assert.ok(pcc.every(s => s.size === 'quick'), 'pcc steps are quick inside a full run');
  assert.ok(others.every(s => s.size === 'full'), 'the others stay full');
  for (const s of pcc) assert.equal(s.samples, samplesFor(loadDataset(s.skillId), 'quick').length, `${s.skillId}: planned with the quick samples`);
  assert.ok(planRun(skills, { size: 'quick' }).every(s => s.size === 'quick'));
});

/** A stand-in `swift test`: every step passes except Apple's "fast-lane-quality", which really fails: swift is not found on the Mac
 *  (the spawn errors, code -1), the one no-result reading that stays a red failure (v6.8.8.8 s5 Z1: exit 1 with no result is not run). */
function swiftStandIn(seen) {
  return (cmd, args, opts) => {
    const env = opts.env;
    seen.push({ skill: env.LOCAI_EVALS_SKILL, subject: env.LOCAI_EVALS_SUBJECT, size: env.LOCAI_EVALS_SIZE });
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    const bad = env.LOCAI_EVALS_SKILL === 'fast-lane-quality' && env.LOCAI_EVALS_SUBJECT === 'apple';
    setTimeout(() => {
      if (bad) { child.stderr.emit('data', 'Sources/Skills.swift:12: error: cannot find type FooBar in scope\n'); child.emit('error', new Error('spawn swift ENOENT')); return; }
      writeFileSync(env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'locai-checker', summary: { samples: 1, passed: 1, graded: { good: 1 } }, samples: [{ id: 'a', pass: true, grade: 'good' }] }));
      child.emit('exit', 0);
    }, 2);
    return child;
  };
}

test('a failing step is recorded with its error and the run goes on; the run ends failed with a reason', async () => {
  const selfRoot = rootOf(), seen = [];
  const tel = createTelemetryStore({ dir: tmp() });
  const svc = createEvalsService({ engine: 'swift', selfRoot, telemetry: tel, spawnImpl: swiftStandIn(seen) });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality', 'context'], size: 'full' });
  assert.equal(r.code, 202);
  await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'failed');
  assert.equal(p.failures.length, 1);
  assert.deepEqual([p.failures[0].skillId, p.failures[0].subject], ['fast-lane-quality', 'apple']);
  assert.equal(p.failures[0].reason, "Xcode's swift tool was not found on this Mac, so this skill was not run");
  assert.equal('detail' in p.failures[0], false, 'no runner output rides on the failure');
  assert.doesNotMatch(JSON.stringify(p), /FooBar|swift test exited/, 'the runner\'s own lines never reach the screen');
  assert.match(p.reason, /1 of the steps failed/);
  assert.ok(p.results.length >= 1, 'steps after the failure still ran and reported');
  assert.ok(seen.some(s => s.skill === 'context'), 'the run did not stop at the failing step');
  assert.ok(seen.filter(s => s.subject === 'pcc').every(s => s.size === 'quick'), 'the private cloud was spawned at quick size');
  assert.ok(seen.filter(s => s.subject !== 'pcc').every(s => s.size === 'full'));
  // the failure is a bench row of its own kind, and the checkup export carries it
  const rows = tel.benchByKind({ kind: 'evaluation-failure' });
  assert.equal(rows.length, 1); assert.equal(rows[0].runId, r.body.runId); assert.equal(rows[0].subject, 'apple');
  assert.equal(rows[0].reason, "Xcode's swift tool was not found on this Mac, so this skill was not run"); assert.equal('detail' in rows[0], false);
  assert.doesNotMatch(JSON.stringify(rows[0]), /FooBar/);
  const exp = tel.exportData('checkup', 'json');
  assert.equal(exp.failures.length, 1); assert.ok(exp.rows.length >= 1);
});

/* v6.8.8.6 session 6C (K5), rewritten v6.8.8.7 session 1 (P3). AppleEvaluation.swift no longer throws when every sample's
   model call failed: it writes the rows, each marked (the model call failed) with its call's code and message. A step whose
   rows are all marked is not run (never wrong), with the failed check-up receipts of its window as its calls. A step that
   wrote no result at all was a failure whatever the receipts said (the old reading from receipts is retired); since v6.8.8.8
   session 5 (Z1) it is not run too (never a red failure), with its error lines as its cause (NO_RESULT_LINE). */
function noResultStandIn() {
  return (cmd, args, opts) => {
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => { child.stderr.emit('data', '/Users/madeup/Dev/locai/Apple.swift:9: error: Every sample\'s model call failed\n'); child.emit('exit', 1); }, 2);
    return child;
  };
}
/** A stand-in whose Swift writes a result file with every row marked as a failed call (and callFailed facts), then exits 0. */
function allCallsFailedStandIn() {
  return (cmd, args, opts) => {
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => {
      const rows = ['a', 'b'].map(id => ({ id, pass: false, grade: 'wrong', actual: '(the model call failed)', callFailed: { code: 'stream-ended-early', message: 'Apple said stop' } }));
      writeFileSync(opts.env.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'apple-evaluations', summary: { samples: 2, passed: 0, graded: { wrong: 2 } }, samples: rows }));
      child.emit('exit', 0);
    }, 2);
    return child;
  };
}
const T0 = 5_000_000;   // a fixed made-up clock; nothing here reads today's date
const checkupReceipts = () => [
  { purpose: 'checkup', ok: false, at: T0 - 1, httpStatus: 500, finishReason: null, bytes: 1, totalMs: 1, error: { code: 'before-the-step' } },   // before the window
  { purpose: 'turn', ok: false, at: T0 + 1, httpStatus: 500, finishReason: null, bytes: 1, totalMs: 1, error: { code: 'a-turn' } },              // not the check-up
  { purpose: 'checkup', ok: false, at: T0 + 2, httpStatus: 429, finishReason: null, bytes: 87, totalMs: 412, error: { code: 'http-429', body: '  Too many requests today  ' } },
  { purpose: 'checkup', ok: false, at: T0 + 3, httpStatus: 200, finishReason: null, bytes: 321, totalMs: 9000, error: { code: 'stream-ended-early', body: '' } },
];

test('a private-cloud step whose result has every row marked as a failed call is not run, with its window\'s failed receipts as calls (message when Apple said one); not a failure', async () => {
  const selfRoot = rootOf(), tel = createTelemetryStore({ dir: tmp() });
  const svc = createEvalsService({ engine: 'swift', selfRoot, telemetry: tel, spawnImpl: allCallsFailedStandIn(), now: () => T0, pccReceipts: checkupReceipts });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['pcc'], size: 'quick' });
  await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'done', 'a skill that could not run does not fail the run');
  assert.equal(p.failures, undefined, 'it is not counted as a failure');
  assert.equal(p.notRun.length, 1);
  assert.deepEqual([p.notRun[0].skillId, p.notRun[0].subject, p.notRun[0].reason], ['fast-lane-quality', 'pcc', PCC_NOT_RUN_LINE]);
  assert.deepEqual(p.notRun[0].calls, [{ code: 'http-429', httpStatus: 429, finishReason: null, bytes: 87, ms: 412, message: 'Too many requests today' }, { code: 'stream-ended-early', httpStatus: 200, finishReason: null, bytes: 321, ms: 9000 }],
    'the in-window failed check-up receipts, the message trimmed where the receipt had a body and absent where its body was empty');
  assert.deepEqual(p.results, [], 'nothing was scored');
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.failed, null, 'no failed run is kept');
  const stored = tel.benchByKind({ kind: 'evaluation-not-run' });
  assert.equal(stored.length, 1); assert.equal(stored[0].runId, r.body.runId); assert.equal(stored[0].reason, PCC_NOT_RUN_LINE); assert.equal(stored[0].calls.length, 2);
  assert.equal(tel.benchByKind({ kind: 'evaluation-failure' }).length, 0, 'not stored as a failure'); assert.equal(tel.benchByKind({ kind: 'evaluation' }).length, 0, 'nor as a score');
});

test('a private-cloud step with NO result file is not run (NO_RESULT_LINE and its error lines as the cause), even with failed check-up receipts in its window; never a failure', async () => {
  const selfRoot = rootOf(), tel = createTelemetryStore({ dir: tmp() });
  const svc = createEvalsService({ engine: 'swift', selfRoot, telemetry: tel, spawnImpl: noResultStandIn(), now: () => T0, pccReceipts: checkupReceipts });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['pcc'], size: 'quick' });
  await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'done', 'a step that wrote no result does not end the run failed');
  assert.equal(p.failures, undefined, 'not in the failures');
  assert.equal(p.notRun.length, 1);
  const n = p.notRun[0];
  assert.deepEqual([n.skillId, n.subject, n.reason, n.noResult, n.code], ['fast-lane-quality', 'pcc', NO_RESULT_LINE, true, 1]);
  assert.match(n.cause, /Apple\.swift:9: error: Every sample's model call failed/, 'the error line of the tail is the cause');
  assert.doesNotMatch(n.cause, /\/Users\/madeup/, 'a home folder path is scrubbed to ~');
  assert.match(n.cause, /~\/Dev\/locai\/Apple\.swift/);
  assert.notEqual(n.reason, PCC_NOT_RUN_LINE, 'the receipts do not turn it into "the private cloud did not answer" (that old reading stays retired)');
  assert.equal(n.calls.length, 2, 'the window\'s failed calls ride along as facts of the row, as for any not-run step');
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.failed, null, 'no failed run is kept');
  assert.equal(tel.benchByKind({ kind: 'evaluation-failure' }).length, 0); assert.equal(tel.benchByKind({ kind: 'evaluation-not-run' }).length, 1);
  assert.equal(tel.benchByKind({ kind: 'evaluation-not-run' })[0].noResult, true);
});

test('a step with no result and no failed receipts is not run, with its cause; the tail goes to the log too', async () => {
  const selfRoot = rootOf(), logged = [];
  const svc = createEvalsService({ engine: 'swift', selfRoot, spawnImpl: noResultStandIn(), now: () => T0, pccReceipts: () => [], log: l => logged.push(l) });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['apple', 'pcc'], size: 'quick' });
  await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'done'); assert.equal(p.failures, undefined);
  assert.deepEqual(p.notRun.map(f => [f.subject, f.reason]), [['apple', NO_RESULT_LINE], ['pcc', NO_RESULT_LINE]]);
  assert.ok(p.notRun.every(f => f.noResult === true && f.code === 1 && /Every sample/.test(f.cause)));
  assert.ok(logged.some(l => /Every sample/.test(l)), 'the runner\'s tail is in the launcher log');
});

test('the last failed run stays in the status until it is dismissed, and survives a restart of the service', async () => {
  const selfRoot = rootOf(), seen = [];
  const svc = createEvalsService({ engine: 'swift', selfRoot, spawnImpl: swiftStandIn(seen) });
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.failed, null);
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality'], subjects: ['apple'], size: 'quick' });
  await svc.wait();
  const st = (await call(svc, 'GET', '/tai/evals/status')).body;
  assert.equal(st.running, null);
  assert.equal(st.failed.runId, r.body.runId); assert.equal(st.failed.state, 'failed'); assert.equal(st.failed.failures.length, 1);
  // a service started again on the same folder still has it (the page that started the run is long gone)
  const again = createEvalsService({ engine: 'swift', selfRoot, spawnImpl: swiftStandIn([]) });
  assert.equal((await call(again, 'GET', '/tai/evals/status')).body.failed.runId, r.body.runId);
  // a dismiss for another run changes nothing; the right one clears it
  assert.equal((await call(again, 'POST', '/tai/evals/dismiss', { runId: 'someone-else' })).body.dismissed, false);
  assert.equal((await call(again, 'GET', '/tai/evals/status')).body.failed.runId, r.body.runId);
  assert.equal((await call(again, 'POST', '/tai/evals/dismiss', { runId: r.body.runId })).body.dismissed, true);
  assert.equal((await call(again, 'GET', '/tai/evals/status')).body.failed, null);
  assert.equal((await call(createEvalsService({ engine: 'swift', selfRoot }), 'GET', '/tai/evals/status')).body.failed, null, 'and it stays dismissed after another restart');
  assert.equal((await call(again, 'POST', '/tai/evals/dismiss', { runId: r.body.runId })).body.dismissed, false, 'nothing left to dismiss');
});

test('a run with no failing step ends done and keeps no failed run', async () => {
  const selfRoot = rootOf();
  const svc = createEvalsService({ engine: 'fixture', selfRoot });
  const r = await call(svc, 'POST', '/tai/evals/run', { skills: ['context'], subjects: ['apple'], size: 'quick' });
  await svc.wait();
  const p = (await call(svc, 'GET', `/tai/evals/progress?runId=${r.body.runId}`)).body;
  assert.equal(p.state, 'done'); assert.equal(p.failures, undefined);
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.failed, null);
  assert.equal(existsSync(join(selfRoot, '.locai', 'tai', 'evals', 'last-failed-run.json')), false);
});

test('the list returns the default subjects and whether Qwen is loaded', async () => {
  const off = await call(createEvalsService({ engine: 'fixture' }), 'GET', '/tai/evals/list');
  assert.deepEqual(off.body.defaultSubjects, ['apple', 'router-apple', 'pcc']);
  assert.equal(off.body.qwenLoaded, false, 'unloaded unless the launcher says so');
  const on = await call(createEvalsService({ engine: 'fixture', qwenLoaded: async () => true }), 'GET', '/tai/evals/list');
  assert.equal(on.body.qwenLoaded, true);
  const broken = await call(createEvalsService({ engine: 'fixture', qwenLoaded: async () => { throw new Error('x'); } }), 'GET', '/tai/evals/list');
  assert.equal(broken.body.qwenLoaded, false, 'a failing probe reads as not loaded');
});
