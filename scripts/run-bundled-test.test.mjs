// v6.8.8.11 s4 (Gate 0): the one command that runs named test files says the truth with its exit code. Cause (GATE_S3): it had
// no command line, ran nothing and exited 0. Every case here is a real child process on a real file. $0, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { notATest } from './run-bundled-test.mjs';

const dir = mkdtempSync(join(tmpdir(), 'locai-run-one-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const file = (name, text) => { const p = join(dir, name); writeFileSync(p, text); return p; };
const run = (...paths) => { const r = spawnSync(process.execPath, ['scripts/run-bundled-test.mjs', ...paths], { encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };

const pass = file('pass.ts', "import assert from 'node:assert/strict';\nconst n: number = 2;\nassert.equal(n, 2);\nconsole.log('ran-pass');\n");
const fail = file('fail.ts', "import assert from 'node:assert/strict';\nconsole.log('ran-fail');\nassert.equal(1, 2);\n");
const passMjs = file('pass.test.mjs', "import test from 'node:test';\ntest('ran-mjs', () => {});\n");
const failMjs = file('fail.test.mjs', "import test from 'node:test';\ntest('no', () => { throw new Error('no'); });\n");

test('a passing test exits 0, and it really ran', () => {
  for (const [p, mark] of [[pass, 'ran-pass'], [passMjs, 'ran-mjs']]) { const r = run(p); assert.equal(r.code, 0, r.out); assert.match(r.out, new RegExp(mark)); assert.match(r.out, /PASS {2}/); }
});
test('a failing assertion exits 1, alone or beside a passing file', () => {
  for (const p of [fail, failMjs]) { const r = run(p); assert.equal(r.code, 1, r.out); assert.match(r.out, /FAIL {2}/); }
  const both = run(fail, pass); assert.equal(both.code, 1); assert.match(both.out, /ran-pass/, 'the file after a failure still runs'); assert.match(both.out, /1 of 2 files passed/);
});
test('a file that does not build, and one killed by a signal, exit 1', () => {
  assert.equal(run(file('broken.ts', "import assert from 'node:assert';\nimport { x } from './not-there';\nassert(x);\n")).code, 1);
  const killed = run(file('killed.ts', "import assert from 'node:assert';\nassert(true);\nprocess.kill(process.pid, 'SIGKILL');\n"));
  assert.equal(killed.code, 1); assert.match(killed.out, /SIGKILL/);
});
test('nothing named, a missing file, a helper page and a file with no assertion exit 2 and run nothing', () => {
  assert.equal(run().code, 2);
  assert.equal(run(join(dir, 'gone.ts')).code, 2);
  assert.equal(run('tests/support/rail-layout/entry.tsx').code, 2);
  assert.equal(run('tests/support/evidence.ts').code, 2, 'a helper that names proves() is still a helper');
  assert.equal(run('--list').code, 2);
  const mixed = run(pass, file('no-assert.ts', "console.log('silent');\n")); assert.equal(mixed.code, 2); assert.doesNotMatch(mixed.out, /ran-pass/, 'nothing runs when one of them cannot');
  mkdirSync(join(dir, 'folder.ts')); assert.match(notATest(join(dir, 'folder.ts')), /not a file/);
});
