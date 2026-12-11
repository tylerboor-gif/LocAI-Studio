// v6.8.8.8 session 5, Gate Z (Z1): a swift step that stops with no result file is kept as "cannot finish" (beside his test set,
// keyed `${skillId}:${subject}` with the package's hash), so the next check-up leaves it out of the private cloud's part and says
// so first, spending nothing on it, until the package changes; a step that writes a result clears its mark. A stand-in
// `swift test` and a temp launcher root holding a real copy of the evals package. Made-up data; no clock, no network, no model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEvalsService, packageHash, leftOutLine, NO_RESULT_LINE } from './evals.mjs';

const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const PACKAGE = fileURLToPath(new URL('./evals', import.meta.url));
/** A launcher root of its own holding a COPY of the package (so a change to it is made in the temp folder, never the repo's). */
function rootWithPackage() {
  const r = mkdtempSync(join(tmpdir(), 'locai-evals-noresult-'));
  const dir = join(r, 'scripts', 'tai-native', 'evals');
  cpSync(PACKAGE, dir, { recursive: true });
  return { root: r, dir };
}
const MARKS = (root) => join(root, '.locai', 'tai', 'evals', 'no-result.json');
const readMarks = (root) => JSON.parse(readFileSync(MARKS(root), 'utf8'));
/** A stand-in `swift test`: a step whose "skill:subject" is in `silent` exits 1 with an error line and no result; the rest write one. */
function standIn(seen, silent) {
  return (cmd, args, opts) => {
    const e = opts.env, key = `${e.LOCAI_EVALS_SKILL}:${e.LOCAI_EVALS_SUBJECT}`;
    seen.push(key);
    const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
    setTimeout(() => {
      if (silent.has(key)) { child.stderr.emit('data', 'Tests/AppleEvaluation.swift:3: error: made-up stop\n'); child.emit('exit', 1); return; }
      writeFileSync(e.LOCAI_EVALS_OUT, JSON.stringify({ engine: 'locai-checker', summary: { samples: 1, passed: 1, graded: { good: 1 } }, samples: [{ id: 'a', pass: true, grade: 'good' }] }));
      child.emit('exit', 0);
    }, 2);
    return child;
  };
}
const service = (root, seen, silent, extra = {}) => createEvalsService({ engine: 'swift', selfRoot: root, spawnImpl: standIn(seen, silent), pccReceipts: () => [], ...extra });
const finish = async (svc, runId) => { await svc.wait(); return (await call(svc, 'GET', `/tai/evals/progress?runId=${runId}`)).body; };
const PCC_ONLY = { skills: ['fast-lane-quality'], subjects: ['pcc'], size: 'quick' };
const MIXED = { skills: ['fast-lane-quality', 'context'], subjects: ['apple', 'pcc'], size: 'quick' };

test('the no-result list survives a new service on the same root, keyed skill:subject with the package hash', async () => {
  const { root, dir } = rootWithPackage();
  const first = service(root, [], new Set(['fast-lane-quality:pcc']));
  const r = await call(first, 'POST', '/tai/evals/run', PCC_ONLY); assert.equal(r.code, 202);
  const p = await finish(first, r.body.runId);
  assert.equal(p.notRun.length, 1); assert.equal(p.notRun[0].noResult, true);
  const marks = readMarks(root);
  assert.deepEqual(Object.keys(marks), ['fast-lane-quality:pcc']);
  assert.equal(marks['fast-lane-quality:pcc'].packageHash, packageHash(dir)); assert.equal(marks['fast-lane-quality:pcc'].code, 1);
  assert.match(marks['fast-lane-quality:pcc'].cause, /made-up stop/);
  // a service started again on the same folder reads it: the same check-up cannot start (nothing is left)
  const seen = [], again = service(root, seen, new Set());
  const r2 = await call(again, 'POST', '/tai/evals/run', PCC_ONLY);
  assert.equal(r2.code, 409); assert.equal(r2.body.code, 'cannot-finish'); assert.equal(seen.length, 0, 'nothing was spawned');
});

test('a second check-up with the same package leaves the private-cloud step out, says so first, and plans fewer calls before anything runs', async () => {
  const { root } = rootWithPackage();
  const asked = [], plan = (n) => { asked.push(n); return { allowed: true, line: null }; };
  const seen1 = [], one = service(root, seen1, new Set(['fast-lane-quality:pcc']), { pccPlan: plan });
  const r1 = await call(one, 'POST', '/tai/evals/run', MIXED); assert.equal(r1.code, 202);
  await finish(one, r1.body.runId);
  assert.ok(seen1.includes('fast-lane-quality:pcc') && seen1.includes('context:pcc'), 'the first time both private-cloud steps were run');
  assert.equal(asked.length, 1); const planned = asked[0]; assert.ok(planned > 0);
  const seen2 = [], two = service(root, seen2, new Set(), { pccPlan: plan });
  const r2 = await call(two, 'POST', '/tai/evals/run', MIXED); assert.equal(r2.code, 202);
  assert.equal(r2.body.pccPlanLine, leftOutLine(1), 'its plan line is the left-out line, there in the answer that starts the run');
  assert.equal(asked.length, 2); assert.ok(asked[1] < planned, `the planned private-cloud calls dropped (${planned} to ${asked[1]})`);
  const p = await finish(two, r2.body.runId);
  assert.ok(!seen2.includes('fast-lane-quality:pcc'), 'the stopped step was not spawned');
  assert.ok(seen2.includes('context:pcc') && seen2.includes('fast-lane-quality:apple'), 'the other steps still ran');
  assert.equal(p.state, 'done'); assert.equal(p.pccPlanLine, leftOutLine(1));
});

test('with only private-cloud steps left out, the check-up is 409 cannot-finish with the left-out line', async () => {
  const { root } = rootWithPackage();
  const one = service(root, [], new Set(['fast-lane-quality:pcc'])); await finish(one, (await call(one, 'POST', '/tai/evals/run', PCC_ONLY)).body.runId);
  const seen = [], r = await call(service(root, seen, new Set()), 'POST', '/tai/evals/run', PCC_ONLY);
  assert.equal(r.code, 409); assert.equal(r.body.code, 'cannot-finish'); assert.equal(r.body.error, leftOutLine(1)); assert.equal(seen.length, 0);
});

test('when the package changes the step runs again', async () => {
  const { root, dir } = rootWithPackage();
  const one = service(root, [], new Set(['fast-lane-quality:pcc'])); await finish(one, (await call(one, 'POST', '/tai/evals/run', PCC_ONLY)).body.runId);
  assert.equal((await call(service(root, [], new Set()), 'POST', '/tai/evals/run', PCC_ONLY)).code, 409, 'held while the package is the same');
  const before = packageHash(dir);
  writeFileSync(join(dir, 'Sources', 'LocAIEvalsCore', 'MadeUpChange.swift'), '// a made-up change to the check program\n');
  assert.notEqual(packageHash(dir), before, 'the hash follows the package');
  const seen = [], again = service(root, seen, new Set());
  const r = await call(again, 'POST', '/tai/evals/run', PCC_ONLY); assert.equal(r.code, 202, 'a changed package is tried again');
  assert.equal(r.body.pccPlanLine ?? null, null);
  const p = await finish(again, r.body.runId);
  assert.deepEqual(seen, ['fast-lane-quality:pcc']); assert.equal(p.state, 'done'); assert.equal(p.results.length, 1);
});

test('a step that writes a result clears its mark, and only its own', async () => {
  const { root, dir } = rootWithPackage();
  // both private-cloud steps stop, then change the package so that one of them can run and write
  const one = service(root, [], new Set(['fast-lane-quality:pcc', 'context:pcc']));
  await finish(one, (await call(one, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality', 'context'], subjects: ['pcc'], size: 'quick' })).body.runId);
  assert.deepEqual(Object.keys(readMarks(root)).sort(), ['context:pcc', 'fast-lane-quality:pcc']);
  writeFileSync(join(dir, 'Sources', 'LocAIEvalsCore', 'MadeUpChange.swift'), '// changed\n');
  const two = service(root, [], new Set(['context:pcc']));   // fast-lane-quality now writes a result, context still stops
  const p = await finish(two, (await call(two, 'POST', '/tai/evals/run', { skills: ['fast-lane-quality', 'context'], subjects: ['pcc'], size: 'quick' })).body.runId);
  assert.equal(p.results.length, 1);
  const marks = readMarks(root);
  assert.deepEqual(Object.keys(marks), ['context:pcc'], 'fast-lane-quality:pcc is cleared, context:pcc is kept (with the new hash)');
  assert.equal(marks['context:pcc'].packageHash, packageHash(dir));
  assert.ok(existsSync(MARKS(root)));
});
