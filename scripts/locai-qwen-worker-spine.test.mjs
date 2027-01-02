// v6.9.1 s1: the REAL scripts/locai-qwen-worker.py under Python's unittest (tests/support/qwen-worker-spine-unittest.py), once
// per profile, since the worker picks its profile at import: top-k none stays none (never Gemma's 64), Gemma's picture cost
// is not Qwen3-VL's, both models' tool frames parse with no markup leaked, a call named by its action is read, /prime-yield
// stops a read, and a reply that is only a call completes. No mlx, no model, 127.0.0.1 only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SUITE = fileURLToPath(new URL('../tests/support/qwen-worker-spine-unittest.py', import.meta.url));
const TESTS = 9;   // a run that collected fewer (or none) fails

for (const profile of ['qwen3.5-4b', 'gemma4-e4b']) {
  test(`the worker's spine under ${profile}`, () => {
    const r = spawnSync('python3', ['-I', SUITE], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', LOCAI_LOCAL_MODEL: profile } });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stderr, new RegExp(`^Ran ${TESTS} tests in `, 'm'), r.stderr);
    assert.match(r.stderr, /^OK$/m, 'none skipped');
  });
}
