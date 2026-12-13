import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { skipMarkersIn, runsCiProblem, testsReadingChanged } from './preflight.mjs';
import { runsCiHygieneProblem } from './check-no-artifacts.mjs';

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

test('runsCiHygieneProblem is null on the repository as it stands', () => {
  const repo = resolve(dirname(PREFLIGHT), '..');
  assert.equal(runsCiHygieneProblem(repo), null, 'the checkout passes scripts/check-no-artifacts.mjs, so a push meant to run CI is not refused');
});

test('runsCiHygieneProblem names DOC_SIZE under PREFLIGHT_HYGIENE for an oversized doc in a temp repo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'preflight-hygiene-'));
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  try {
    assert.equal(git('init', '-q').status, 0);
    mkdirSync(join(dir, 'docs')); mkdirSync(join(dir, 'scripts'));
    writeFileSync(join(dir, 'docs', 'big.md'), 'x'.repeat(513 * 1024));
    writeFileSync(join(dir, 'scripts', 'artifact-guard-allowlist.json'), '{"files":[]}');
    assert.equal(git('add', '.').status, 0);
    assert.equal(git('commit', '-q', '-m', 'big doc').status, 0);
    const p = runsCiHygieneProblem(dir);
    assert.match(p, /^PREFLIGHT_HYGIENE/, 'a failing check is refused with the PREFLIGHT_HYGIENE marker');
    assert.match(p, /DOC_SIZE/, 'the line names the rule that failed');
    assert.match(p, /docs\/big\.md/, 'and the file');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('runsCiHygieneProblem is null for a small doc in a temp repo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'preflight-hygiene-ok-'));
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  try {
    assert.equal(git('init', '-q').status, 0);
    mkdirSync(join(dir, 'docs')); mkdirSync(join(dir, 'scripts'));
    writeFileSync(join(dir, 'docs', 'small.md'), 'x');
    writeFileSync(join(dir, 'scripts', 'artifact-guard-allowlist.json'), '{"files":[]}');
    assert.equal(git('add', '.').status, 0);
    assert.equal(git('commit', '-q', '-m', 'small doc').status, 0);
    assert.equal(runsCiHygieneProblem(dir), null, 'a small doc passes');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/* ── v6.8.8.8 session 9 (Y10): the push check lists the test files that read what the push changes ── */
const TESTS = ['tests/router/commandRead-pins.ts', 'tests/live-session/other.ts', 'scripts/probe/night-1.test.mjs', 'scripts/tai-store/sleep.test.mjs', 'tests/support/helper.ts'];
const TEXTS = {
  'tests/router/commandRead-pins.ts': "import { readCommand } from '../../src/utils/tai/router/commandRead';",
  'tests/live-session/other.ts': "import { x } from '../../src/utils/tai/mac/musicLibrary';",
  'scripts/probe/night-1.test.mjs': "import { nightReport } from '../tai-store/nightReport.mjs';",
  'scripts/tai-store/sleep.test.mjs': "import { createSleepService } from './sleep.mjs'; // reads nothing else",
  'tests/support/helper.ts': 'export const helper = 1;',
};
const reads = (f) => { if (!(f in TEXTS)) throw new Error('no such file'); return TEXTS[f]; };
test('a test file naming router/commandRead is listed for a change to src/utils/tai/router/commandRead.ts, and no other is', () => {
  assert.deepEqual(testsReadingChanged(['src/utils/tai/router/commandRead.ts'], TESTS, reads), ['tests/router/commandRead-pins.ts']);
});
test('a changed test file lists itself (and a changed test file that is not a known test file does not)', () => {
  assert.deepEqual(testsReadingChanged(['scripts/probe/night-1.test.mjs'], TESTS, reads), ['scripts/probe/night-1.test.mjs']);
  assert.deepEqual(testsReadingChanged(['tests/live-session/other.ts'], TESTS, reads), ['tests/live-session/other.ts']);
  assert.deepEqual(testsReadingChanged(['tests/live-session/gone.ts'], TESTS, reads), [], 'a deleted test file is not run');
});
test('a docs change lists nothing, and neither does a change no test file names', () => {
  assert.deepEqual(testsReadingChanged(['docs/HOUSE_RULES.md', 'RESUME.md', 'docs/build-contract/v6.8.8.8/SESSION_9.md'], TESTS, reads), []);
  assert.deepEqual(testsReadingChanged(['src/utils/tai/unrelated/neverNamed.ts'], TESTS, reads), []);
  assert.deepEqual(testsReadingChanged([], TESTS, reads), []);
});
test('a test names a changed file by its path relative to its own folder: ./x.mjs and ../folder/x.mjs list it, ./xOld.mjs does not', () => {
  const T = ['scripts/tai-store/a.test.mjs', 'scripts/tai-store/b.test.mjs', 'scripts/probe/c.test.mjs'];
  const X = { 'scripts/tai-store/a.test.mjs': "import { n } from './nightReport.mjs';", 'scripts/tai-store/b.test.mjs': "import { n } from './nightReportOld.mjs';", 'scripts/probe/c.test.mjs': "import { n } from '../tai-store/nightReport.mjs';" };
  assert.deepEqual(testsReadingChanged(['scripts/tai-store/nightReport.mjs'], T, (f) => X[f]), ['scripts/probe/c.test.mjs', 'scripts/tai-store/a.test.mjs']);
});
test('the list is sorted and has each file once, whatever the order of the changes and of the test files; a file that cannot be read is left out', () => {
  const changed = ['src/utils/tai/mac/musicLibrary.ts', 'scripts/tai-store/nightReport.mjs', 'src/utils/tai/router/commandRead.ts', 'scripts/probe/night-1.test.mjs'];
  const want = ['scripts/probe/night-1.test.mjs', 'tests/live-session/other.ts', 'tests/router/commandRead-pins.ts'];
  assert.deepEqual(testsReadingChanged(changed, TESTS, reads), want);
  assert.deepEqual(testsReadingChanged([...changed].reverse(), [...TESTS].reverse(), reads), want);
  assert.deepEqual(testsReadingChanged(['src/utils/tai/router/commandRead.ts'], ['tests/missing.ts', ...TESTS], reads), ['tests/router/commandRead-pins.ts']);
});

/* lastCiCommit reads git: a temp repository, run in a child process whose folder it is (the function reads the folder it is run in). */
function tempRepoOf(messages) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-ci-commit-')), git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' });
  git('init', '-q'); const shas = [];
  messages.forEach((m, i) => { writeFileSync(join(dir, 'f.txt'), String(i)); git('add', '.'); git('commit', '-q', '-m', m); shas.push(git('rev-parse', 'HEAD').stdout.trim()); });
  return { dir, shas };
}
const lastCi = (dir) => spawnSync(process.execPath, ['--input-type=module', '-e', `import { lastCiCommit } from ${JSON.stringify(pathToFileURL(PREFLIGHT).href)}; console.log(String(lastCiCommit()));`], { cwd: dir, encoding: 'utf8' });
test('lastCiCommit is the newest commit before HEAD whose message has no skip marker; HEAD itself is never it', () => {
  const { dir, shas } = tempRepoOf(['first run', 'work one [skip ci]', 'work two [CI SKIP]', 'head commit']);
  try {
    const r = lastCi(dir); assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), shas[0], 'the two skipped commits are passed over; the one before them ran CI');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('lastCiCommit is null when every earlier commit is a skipped one, and when there is no earlier commit', () => {
  const a = tempRepoOf(['one [skip ci]', 'two [skip ci]', 'head']), b = tempRepoOf(['only']);
  try {
    assert.equal(lastCi(a.dir).stdout.trim(), 'null'); assert.equal(lastCi(b.dir).stdout.trim(), 'null');
  } finally { rmSync(a.dir, { recursive: true, force: true }); rmSync(b.dir, { recursive: true, force: true }); }
});
