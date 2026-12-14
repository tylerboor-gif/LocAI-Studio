// v6.8.8.8 session 6, Gate T4: a check-up that failed before Z1 is kept (.locai/tai/evals/last-failed-run.json) with each step that
// wrote no result as a red failure, "The check stopped (code 1) before it wrote a result". storedFailureRead reads that kept run as
// Z1 reads a new one: such a step is not run, with its cause, and only what really failed stays a failure; a run left with no
// failure is no red box and is given as `last`, a finished run with its not-run lines. The file is not rewritten.
// Pure function, then through the launcher's /tai/evals/status with a file written in the old form. Made-up data; no clock, no model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEvalsService, storedFailureRead, NO_RESULT_LINE, OLD_NO_RESULT } from './evals.mjs';

const AT = 1_800_000_000_000;   // a made-up fixed instant
const OLD = (code) => `The check stopped (code ${code}) before it wrote a result`;
const fail = (skillId, subject, reason) => ({ skillId, subject, reason, at: AT });
const kept = (failures, extra = {}) => ({ runId: 'e-old', state: 'failed', size: 'quick', engine: 'swift', startedAt: AT, endedAt: AT + 5, done: 4, total: 4, reason: `${failures.length} of the steps failed.`, results: [], failures, ...extra });

test('only old no-result failures: no failure left (failed null), the run is last, done, with a not-run entry for each (reason, noResult, code, cause)', () => {
  const f = kept([fail('latency', 'apple', OLD(1)), fail('context', 'pcc', `${OLD(-6)}.`)]);
  const { failed, last } = storedFailureRead(f);
  assert.equal(failed, null);
  assert.equal(last.state, 'done'); assert.equal(last.runId, 'e-old'); assert.deepEqual(last.failures, []); assert.equal(last.reason, null);
  assert.equal(last.notRun.length, 2);
  assert.deepEqual(last.notRun[0], { skillId: 'latency', subject: 'apple', reason: NO_RESULT_LINE, noResult: true, code: 1, cause: 'Recorded before LocAI kept the check program\'s own error lines (v6.8.8.8 session 5); it stopped with code 1.', at: AT });
  assert.equal(last.notRun[1].code, -6); assert.equal(last.notRun[1].skillId, 'context'); assert.match(last.notRun[1].cause, /code -6\.$/, 'a closing stop in the old reason is read too');
});
test('mixed: failed keeps only the real failure (state failed, its own failure line), last is null, the old ones are not run', () => {
  const real = fail('fast-lane-quality', 'apple', 'Two of the answers were wrong');
  const { failed, last } = storedFailureRead(kept([fail('latency', 'apple', OLD(1)), real]), (rest) => `${rest.length} real: ${rest[0].reason}`);
  assert.equal(last, null); assert.equal(failed.state, 'failed'); assert.deepEqual(failed.failures, [real]); assert.equal(failed.reason, '1 real: Two of the answers were wrong');
  assert.equal(failed.notRun.length, 1); assert.equal(failed.notRun[0].skillId, 'latency'); assert.equal(failed.notRun[0].noResult, true);
});
test('none old: the kept run is returned as it is, last is null; notRun entries a run already had stay', () => {
  const f = kept([fail('latency', 'apple', 'It answered too slowly')], { notRun: [{ skillId: 'context', subject: 'pcc', reason: 'x', at: AT }] });
  const r = storedFailureRead(f); assert.equal(r.failed, f, 'the same object'); assert.equal(r.last, null);
  const g = kept([fail('latency', 'apple', OLD(1))], { notRun: [{ skillId: 'context', subject: 'pcc', reason: 'x', at: AT }] });
  assert.deepEqual(storedFailureRead(g).last.notRun.map(n => n.skillId), ['context', 'latency'], 'what it had, then the old ones');
  assert.equal(storedFailureRead(kept([])).failed.runId, 'e-old', 'a failed run with no failures listed has none to read');
});
test('null and garbage: both null; a failure with no reason is not an old one; the pattern is the old words only', () => {
  for (const v of [null, undefined, 0, '', 'text', 7]) assert.deepEqual(storedFailureRead(v), { failed: null, last: null }, String(v));
  const odd = { runId: 'x', failures: [null, { skillId: 'a' }, 5, { reason: 7 }] }; assert.equal(storedFailureRead(odd).failed, odd, 'nothing in it matches, so it is as it was');
  assert.equal(OLD_NO_RESULT.test('The check stopped (code 1) before it wrote a result'), true); assert.equal(OLD_NO_RESULT.test('The check stopped (code 1) before it wrote a result: made-up error'), false); assert.equal(OLD_NO_RESULT.test('The check stopped (code x) before it wrote a result'), false);
});

/* ── through the launcher's /tai/evals/status ── */
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
async function call(svc, method, path, body) {
  const req = Object.assign(new EventEmitter(), { method, headers: H });
  let out;
  const done = svc.handle(new URL(`http://127.0.0.1${path}`), req, (code, b) => { out = { code, body: b }; });
  if (method === 'POST') { req.emit('data', Buffer.from(JSON.stringify(body ?? {}))); req.emit('end'); }
  assert.equal(await done, true);
  return out;
}
const FILE = (root) => join(root, '.locai', 'tai', 'evals', 'last-failed-run.json');
function rootWith(run) {
  const r = mkdtempSync(join(tmpdir(), 'locai-evals-stored-'));
  symlinkSync(fileURLToPath(new URL('../../scripts', import.meta.url)), join(r, 'scripts'));
  mkdirSync(join(r, '.locai', 'tai', 'evals'), { recursive: true }); writeFileSync(FILE(r), JSON.stringify(run));
  return r;
}
test('status with an old-form file of only no-result failures: failed null, last present with its not-run lines; the file is not rewritten', async () => {
  const run = kept([fail('latency', 'apple', OLD(1)), fail('context', 'pcc', OLD(1))]), root = rootWith(run), before = readFileSync(FILE(root), 'utf8');
  const svc = createEvalsService({ engine: 'swift', selfRoot: root });
  const st = (await call(svc, 'GET', '/tai/evals/status')).body;
  assert.equal(st.failed, null, 'no red box'); assert.equal(st.last.runId, 'e-old'); assert.equal(st.last.state, 'done'); assert.deepEqual(st.last.notRun.map(n => `${n.skillId}:${n.subject}`), ['latency:apple', 'context:pcc']);
  assert.ok(st.last.notRun.every(n => n.reason === NO_RESULT_LINE && n.noResult === true && n.code === 1));
  assert.equal(readFileSync(FILE(root), 'utf8'), before, 'his record is not rewritten');
  // read again, and by a service started again on the same folder: the same
  assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.last.runId, 'e-old');
  assert.equal((await call(createEvalsService({ engine: 'swift', selfRoot: root }), 'GET', '/tai/evals/status')).body.failed, null);
});
test('status with a mixed old-form file: failed keeps the real failure and says it in the launcher\'s own failure line; no last', async () => {
  const run = kept([fail('latency', 'apple', OLD(1)), fail('fast-lane-quality', 'apple', 'Two of the answers were wrong')]), root = rootWith(run);
  const st = (await call(createEvalsService({ engine: 'swift', selfRoot: root }), 'GET', '/tai/evals/status')).body;
  assert.equal(st.last, undefined); assert.equal(st.failed.failures.length, 1); assert.equal(st.failed.failures[0].reason, 'Two of the answers were wrong'); assert.match(st.failed.reason, /^1 of the steps failed\. First: .*Two of the answers were wrong/);
  assert.equal(st.failed.notRun.length, 1);
});
test('status with a file of no old failure is as before: failed as written, no last; with no file, failed null and no last; dismissing still clears it', async () => {
  const run = kept([fail('latency', 'apple', 'It answered too slowly')]), root = rootWith(run), svc = createEvalsService({ engine: 'swift', selfRoot: root });
  const st = (await call(svc, 'GET', '/tai/evals/status')).body; assert.deepEqual(st.failed, run); assert.equal(st.last, undefined);
  assert.equal((await call(svc, 'POST', '/tai/evals/dismiss', { runId: 'e-old' })).body.dismissed, true); assert.equal((await call(svc, 'GET', '/tai/evals/status')).body.failed, null);
  const none = (await call(createEvalsService({ engine: 'swift', selfRoot: mkdtempSync(join(tmpdir(), 'locai-evals-stored-')) }), 'GET', '/tai/evals/status')).body; assert.equal(none.failed, null); assert.equal(none.last, undefined);
});
