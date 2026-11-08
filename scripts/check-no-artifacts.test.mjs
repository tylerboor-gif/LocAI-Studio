// v6.8.6.4 Gate 3 — the artifact guard (house rule 8).   node --test scripts/check-no-artifacts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { artifactProblems, loadAllowlist, FIXTURE_MAX_BYTES } from './check-no-artifacts.mjs';

test('new images, videos, archives and logs under docs/ or tests/ are refused', () => {
  const files = ['docs/build-contract/v6.8.6.4/screens/after.png', 'tests/mounted-ui/run.log', 'docs/qualification/x/report.tar.gz', 'docs/a.webm', 'tests/support/trace.har', 'docs/HOUSE_RULES.md', 'tests/pricing/x.ts', 'public/icon.png', 'scripts/tai-native/fixture-look/a.png'];
  assert.deepEqual(artifactProblems(files), ['docs/build-contract/v6.8.6.4/screens/after.png', 'tests/mounted-ui/run.log', 'docs/qualification/x/report.tar.gz', 'docs/a.webm', 'tests/support/trace.har']);
});

test('grandfathered files pass; small test-input fixtures pass; large ones do not', () => {
  assert.deepEqual(artifactProblems(['docs/old.png'], { allow: new Set(['docs/old.png']) }), []);
  assert.deepEqual(artifactProblems(['tests/support/fixtures/look.png'], { sizeOf: () => 10_000 }), []);
  assert.deepEqual(artifactProblems(['tests/support/fixtures/huge.png'], { sizeOf: () => FIXTURE_MAX_BYTES + 1 }), ['tests/support/fixtures/huge.png']);
});

test('the repository passes the guard and the allowlist only names tracked files', () => {
  const r = spawnSync(process.execPath, ['scripts/check-no-artifacts.mjs'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const tracked = new Set(spawnSync('git', ['ls-files', 'docs', 'tests'], { encoding: 'utf8' }).stdout.split('\n'));
  for (const f of loadAllowlist()) assert.ok(tracked.has(f), `stale allowlist entry ${f}`);
});
