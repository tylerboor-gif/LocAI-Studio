// v6.8.8.9 session 1 (Gate E3): Ty's answers file of 12-14 (scripts/probe/fixtures/command-read-28c70b47.jsonl, commit 28c70b47)
// against the read's bound. (1) No `record: 'read'` row took longer than COMMAND_READ_BOUND_MS: the field used is the row's own `ms`
// (the whole read, his sentence to the command in hand; the calls' atMs and the questions' ms are smaller parts of it). (2) The file put
// back through the app's readCommand (rereadAnswers, no model, no clock) still gives the numbers of the run: first set 47 of 60,
// held set 53 of 60 (v6.8.8.9 s6 Gate R: c16, h-c07, h-c28, h-c44 now right), false starts 0 and 2, one wrong action (c07).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { bundleApp } from './probes/pickup-lib.mjs';
import { appCode, rereadAnswers, formMetrics, casesOf, rowRight, actedWrong } from './probes/replay-commands-lib.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const json = (f) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', f), 'utf8'));
const first = json('command-samples.json'), held = json('command-samples-held.json');
const records = readFileSync(join(root, 'scripts', 'probe', 'fixtures', 'command-read-28c70b47.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const reads = records.filter((r) => r.record === 'read');
let m, bound;
// the app's own constant (appCode's bundle does not export it, so it is bundled here)
before(async () => { m = await appCode(root); bound = (await bundleApp(root, "export { COMMAND_READ_BOUND_MS } from './src/utils/tai/router/commandRead';", 'command-read-bound')).COMMAND_READ_BOUND_MS; });

test('the bound the app holds is 6000 ms, and the file is the one of commit 28c70b47 with 222 reads', () => {
  assert.equal(bound, 6000);
  assert.match(records[0].commit, /^28c70b47/); assert.equal(reads.length, 222);
});

test('no read row took longer than the bound: by its whole-read ms (maximum 5042), its last call (3352) and its questions (988)', () => {
  assert.ok(reads.every((r) => Number.isFinite(r.ms)), 'every read carries its ms');
  const max = Math.max(...reads.map((r) => r.ms)); assert.equal(max, 5042, 'the longest read of the file');
  assert.ok(max <= bound, `the longest read, ${max} ms, is within ${bound}`);
  const lastCall = Math.max(...reads.flatMap((r) => (r.calls ?? []).map((c) => c.atMs))); assert.equal(lastCall, 3352); assert.ok(lastCall <= bound);
  const asked = Math.max(...reads.map((r) => (r.asked ?? []).reduce((n, a) => n + (a.ms ?? 0), 0))); assert.equal(asked, 988); assert.ok(asked <= bound);
});

test('re-read through the new code: first set 47 of 60, held set 53 of 60, false starts 0 and 2, the one wrong action is c07', async () => {
  const a = await rereadAnswers(m, records, 'first', first), b = await rereadAnswers(m, records, 'held', held);
  const ma = formMetrics(a, 'cmd'), mb = formMetrics(b, 'cmd');
  assert.equal(ma.cmdRight, 47, 'first set right'); assert.equal(mb.cmdRight, 53, 'held set right');
  assert.equal(a.filter((r) => !r.pair && r.want).length, 60); assert.equal(b.filter((r) => !r.pair && r.want).length, 60);
  assert.equal(ma.cmdFalseStarts, 0, 'first set false starts'); assert.equal(mb.cmdFalseStarts, 2, 'held set false starts');
  const wrong = [...a, ...b].filter(actedWrong).filter((r) => r.want).map((r) => r.id); assert.deepEqual(wrong, ['c07'], 'the one wrong action');
  assert.equal(ma.cmdFailed + mb.cmdFailed, 0, 'no read failed through the new code');
  assert.ok(a.length > 0 && a.every((r) => typeof rowRight(r) === 'boolean'));
});
