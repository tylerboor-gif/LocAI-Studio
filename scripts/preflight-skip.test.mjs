import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { skipMarkersIn, runsCiProblem } from './preflight.mjs';

const PREFLIGHT = resolve(dirname(fileURLToPath(import.meta.url)), 'preflight.mjs');
const BRACKETED = ['skip ci', 'ci skip', 'no ci', 'skip actions', 'actions skip'].map(w => `[${w}]`);
const cases = s => [s, s.toUpperCase(), s.replace(/\b(\w)/g, c => c.toUpperCase())];

test('each bracketed marker is found in any case, in title and in body', () => {
  for (const marker of BRACKETED) for (const m of cases(marker)) {
    assert.deepEqual(skipMarkersIn(`${m} fix the thing`), [m], `title ${m}`);
    assert.deepEqual(skipMarkersIn(`Fix the thing\n\nDetails, ${m} in passing.\n`), [m], `body ${m}`);
  }
});

test('the skip-checks trailer counts only as its own line', () => {
  assert.equal(skipMarkersIn('Title\n\nskip-checks: true\n').length, 1);
  assert.equal(skipMarkersIn('Title\n\nSkip-Checks: TRUE').length, 1);
  assert.equal(skipMarkersIn('Title\n\nskip-checks:   true  \nmore').length, 1);
  assert.deepEqual(skipMarkersIn('Title\n\nthe trailer skip-checks: true is mentioned here'), []);
  assert.deepEqual(skipMarkersIn('Title\n\nskip-checks: false'), []);
});

test('clean messages give no marker', () => {
  for (const msg of ['Fix the build', 'Mention the skip marker in words', 'skip', 'ci', '[skip]', 'skip ci', 'ci skip', '[skip', 'skip ci]', '', undefined, null,
    'Title\n\nthe skip marker is never written here\nskip ci without brackets\n[skip] and [ci]'])
    assert.deepEqual(skipMarkersIn(msg), [], JSON.stringify(msg));
});

test('runsCiProblem is null when clean and names the marker and sha when bad', () => {
  assert.equal(runsCiProblem('Clean message\n\nthe skip marker, in words'), null);
  assert.equal(runsCiProblem('', 'abc12345'), null);
  const bad = runsCiProblem('Fix\n\nbody [Skip CI] here', 'abc12345');
  assert.match(bad, /^PREFLIGHT_SKIP_MARKER/);
  assert.match(bad, /abc12345/);
  assert.match(bad, /\[Skip CI\]/);
});

function repoWith(message) {
  const dir = mkdtempSync(join(tmpdir(), 'preflight-skip-'));
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  assert.equal(git('init', '-q').status, 0);
  writeFileSync(join(dir, 'f.txt'), 'x');
  assert.equal(git('add', 'f.txt').status, 0);
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-F', '-'], { cwd: dir, input: message, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return dir;
}

test('--runs-ci exits 1 with PREFLIGHT_SKIP_MARKER when HEAD carries a marker', () => {
  const dir = repoWith('Fix thing\n\nA note about [skip ci] in passing.\n');
  try {
    const r = spawnSync(process.execPath, [PREFLIGHT, '--runs-ci'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /PREFLIGHT_SKIP_MARKER/);
    assert.match(r.stderr, /\[skip ci\]/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
