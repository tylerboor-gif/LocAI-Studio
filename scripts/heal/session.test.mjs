// v6.8.8.4: stageFault names why a repository stage was refused, with no path in it.
// v6.8.8.12 session 2A (0.4): staging from a branch Ty chose copies that branch's commit and never switches or edits his folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { stageFault, stage, codeWorkspace } from './session.mjs';
import { remoteLaneOf } from './remote-lane.mjs';
import { git } from '../github/gitCopy.mjs';

test('stageFault: a clone failure names the step, exit status and git\'s first line, path removed', () => {
  const e = Object.assign(new Error('Command failed: git clone --no-checkout /Users/x/repo /tmp/y'), { status: 128, stderr: "fatal: could not open '/Users/x/.git/objects/ab': Too many open files\nmore" });
  assert.equal(stageFault(e, 'git'), 'git clone; exit 128; fatal: could not open [path]: Too many open files');
});
test('stageFault: a copy failure names the code, no path', () => {
  const e = Object.assign(new Error("EMFILE: too many open files, open '/home/u/repo/a.ts'"), { code: 'EMFILE' });
  const out = stageFault(e, 'copy');
  assert.match(out, /^copy; EMFILE; /); assert.doesNotMatch(out, /\/home\/|\/Users\//);
});
test('stageFault: a timeout names the code and the signal; output is bounded', () => {
  const e = Object.assign(new Error('spawnSync git checkout ETIMEDOUT'), { code: 'ETIMEDOUT', signal: 'SIGTERM', stderr: 'x'.repeat(500) + ' /Users/a/b' });
  const out = stageFault(e, 'git');
  assert.match(out, /^git checkout; ETIMEDOUT; SIGTERM; /); assert.ok(out.length <= 220, String(out.length));
  assert.doesNotMatch(out, /\/Users\/|\/home\//);
});
test('stageFault: keeps git\'s fatal line, not the leading progress line', () => {
  const e = Object.assign(new Error('Command failed: git clone --no-local /x /y'), { status: 128, stderr: "Cloning into '/var/x/repo'...\nfatal: failed to copy file to '/var/x/a': No such file or directory" });
  assert.equal(stageFault(e, 'git'), 'git clone; exit 128; fatal: failed to copy file to [path]: No such file or directory');
});

/* A folder on `main` with another branch `feature`, then left as Ty's folder really is: a staged edit, an unstaged edit and
   an untracked file. */
function folder() {
  const base = mkdtempSync(join(tmpdir(), 'session-branch-')), root = join(base, 'folder');
  mkdirSync(root);
  const run = (...a) => git(root, a), put = (name, body) => writeFileSync(join(root, name), body);
  run('init', '-q', '-b', 'main');
  put('package.json', '{"name":"x","version":"1.0.0"}'); put('f.txt', 'main\n'); put('g.txt', 'kept\n');
  run('add', '-A'); run('commit', '-q', '-m', 'main');
  run('checkout', '-q', '-b', 'feature');
  put('f.txt', 'feature\n'); put('only-feature.txt', 'new\n');
  run('add', '-A'); run('commit', '-q', '-m', 'feature');
  const feature = run('rev-parse', 'HEAD');
  run('checkout', '-q', 'main');
  put('g.txt', 'staged edit\n'); run('add', 'g.txt');
  put('f.txt', 'unstaged edit\n'); put('untracked.txt', 'mine\n');
  const state = () => ({ head: run('rev-parse', 'HEAD'), branch: run('symbolic-ref', '--short', 'HEAD'), index: run('ls-files', '-s'),
    status: run('status', '--porcelain'), files: ['f.txt', 'g.txt', 'untracked.txt'].map(n => readFileSync(join(root, n)).toString('hex')), extra: existsSync(join(root, 'only-feature.txt')) });
  const ws = codeWorkspace(join(base, 'ws'), 'job-a');
  return { base, root, run, ws, feature, state, src: { kind: 'root', path: root, rootId: 'r', label: 'r' } };
}
for (const repository of [true, false]) {
  test(`stage: a chosen branch copies that branch's commit, folder untouched (${repository ? 'repository job: latched' : 'local checks: not latched'})`, () => {
    const f = folder();
    try {
      const before = f.state();
      const r = stage(f.ws, f.src, { repository, branch: 'feature' });
      assert.equal(r.ok, true, r.error);
      for (const dir of [f.ws.base, f.ws.repo]) {
        assert.equal(readFileSync(join(dir, 'f.txt'), 'utf8'), 'feature\n');
        assert.equal(readFileSync(join(dir, 'g.txt'), 'utf8'), 'kept\n', 'no uncommitted edit');
        assert.equal(readFileSync(join(dir, 'only-feature.txt'), 'utf8'), 'new\n');
        assert.equal(existsSync(join(dir, 'untracked.txt')), false);
      }
      const src = JSON.parse(readFileSync(f.ws.source, 'utf8'));
      assert.deepEqual([src.branch, src.baseSHA, src.chosen, src.copyOf], ['feature', f.feature, true, 'commit']);
      assert.equal(remoteLaneOf(f.ws.dir) !== null, repository, 'only a repository job is latched to the CI lane');
      assert.deepEqual(f.state(), before, 'HEAD, branch, index and uncommitted files are as they were');
    } finally { rmSync(f.base, { recursive: true, force: true }); }
  });
}
test('stage: an unknown or unusable branch is refused NO_SUCH_BRANCH and leaves no workspace', () => {
  const f = folder();
  try {
    f.run('branch', 'locai/job-1', f.feature);
    const before = f.state();
    for (const branch of ['nope', '../x', 'locai/job-1']) for (const repository of [true, false]) {
      const r = stage(f.ws, f.src, { repository, branch });
      assert.equal(r.ok, false, branch); assert.equal(r.code, 'NO_SUCH_BRANCH', branch);
      assert.equal(existsSync(f.ws.dir), false, 'no workspace');
      assert.equal(remoteLaneOf(f.ws.dir), null, 'no latch');
    }
    assert.deepEqual(f.state(), before);
  } finally { rmSync(f.base, { recursive: true, force: true }); }
});
test('stage: with no branch nothing changes (repository job = own commit, not chosen; otherwise the working folder)', () => {
  const f = folder();
  try {
    assert.equal(stage(f.ws, f.src, { repository: true }).ok, true);
    let src = JSON.parse(readFileSync(f.ws.source, 'utf8'));
    assert.deepEqual([src.branch, src.baseSHA, 'chosen' in src], ['main', f.state().head, false]);
    assert.equal(readFileSync(join(f.ws.base, 'f.txt'), 'utf8'), 'main\n');
    const plain = codeWorkspace(join(f.base, 'ws'), 'job-b');
    assert.equal(stage(plain, f.src, {}).ok, true);
    src = JSON.parse(readFileSync(plain.source, 'utf8'));
    assert.deepEqual(['copyOf' in src, 'chosen' in src, 'branch' in src], [false, false, false]);
    assert.equal(readFileSync(join(plain.base, 'f.txt'), 'utf8'), 'unstaged edit\n');
    assert.equal(remoteLaneOf(plain.dir), null);
  } finally { rmSync(f.base, { recursive: true, force: true }); }
});
