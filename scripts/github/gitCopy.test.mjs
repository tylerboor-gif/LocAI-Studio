// v6.8.8.4: checkoutCommit reads a commit out of a folder through git's pack transfer.
// v6.8.8.12 session 2A (0.4): listBranches and branchCommit, which decide the branches a job can be made from and the commit it builds on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { git, checkoutCommit, dropCheckout, listBranches, branchCommit, usableBranch } from './gitCopy.mjs';

function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'gitcopy-test-'));
  const root = join(base, 'src');
  git(base, ['init', '-q', '-b', 'main', root]);
  const commit = (name, body) => {
    writeFileSync(join(root, 'f.txt'), body);
    git(root, ['add', '-A']);
    git(root, ['commit', '-q', '-m', name]);
    return git(root, ['rev-parse', 'HEAD']);
  };
  return { base, root, commit, scratch: join(base, 'scratch') };
}
function check(f, sha, body) {
  const repo = checkoutCommit(f.scratch, f.root, sha);
  try {
    assert.equal(git(repo, ['rev-parse', 'HEAD']), sha);
    assert.equal(readFileSync(join(repo, 'f.txt'), 'utf8'), body);
  } finally { dropCheckout(repo); }
}

test('checkoutCommit: the branch head', () => {
  const f = fixture();
  try { f.commit('a', 'one'); const b = f.commit('b', 'two'); check(f, b, 'two'); } finally { rmSync(f.base, { recursive: true, force: true }); }
});
test('checkoutCommit: a detached HEAD commit no branch has', () => {
  const f = fixture();
  try {
    f.commit('a', 'one');
    git(f.root, ['checkout', '-q', '--detach']);
    const d = f.commit('d', 'detached');
    check(f, d, 'detached');
  } finally { rmSync(f.base, { recursive: true, force: true }); }
});
test('checkoutCommit: a commit no ref reaches any more', () => {
  const f = fixture();
  try {
    f.commit('a', 'one');
    const lost = f.commit('b', 'two');
    git(f.root, ['reset', '-q', '--hard', 'HEAD~1']);
    git(f.root, ['reflog', 'expire', '--expire=now', '--all']);
    check(f, lost, 'two');
  } finally { rmSync(f.base, { recursive: true, force: true }); }
});
test('checkoutCommit: succeeds beside a concurrent repack (5 runs)', async () => {
  const f = fixture();
  try {
    for (let i = 0; i < 20; i++) f.commit('c' + i, 'v' + i);
    const head = git(f.root, ['rev-parse', 'HEAD']);
    for (let i = 0; i < 5; i++) {
      const p = spawn('git', ['repack', '-a', '-d', '-q'], { cwd: f.root, stdio: 'ignore' });
      const done = new Promise(r => p.on('close', r));
      check(f, head, 'v19');
      await done;
    }
  } finally { rmSync(f.base, { recursive: true, force: true }); }
});

/* A folder with fixed commit dates (so "newest first" does not depend on the clock) and what this Mac last read from GitHub. */
function branched() {
  const f = fixture();
  let n = 0;
  const at = (name, body) => {
    process.env.GIT_COMMITTER_DATE = `${1700000000 + 100 * ++n} +0000`;
    try { return f.commit(name, body); } finally { delete process.env.GIT_COMMITTER_DATE; }
  };
  const run = (...a) => git(f.root, a);
  const base = at('base', 'base');
  run('checkout', '-q', '-b', 'old');
  const old = at('old', 'old');
  run('checkout', '-q', '-b', 'newer', 'main');
  const newer = at('newer', 'newer');
  run('checkout', '-q', 'main');
  return { ...f, at, run, shas: { base, old, newer } };
}
const done = f => rmSync(f.base, { recursive: true, force: true });

test('listBranches: the checked-out branch leads, then newest; local and GitHub flags; LocAI job branches and origin/HEAD left out', () => {
  const f = branched();
  try {
    f.run('update-ref', 'refs/remotes/origin/main', f.shas.base);
    f.run('update-ref', 'refs/remotes/origin/only-github', f.shas.newer);
    f.run('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    f.run('branch', 'locai/job-1', f.shas.old);
    f.run('update-ref', 'refs/remotes/origin/locai/job-2', f.shas.old);
    const r = listBranches(f.root);
    assert.equal(r.ok, true); assert.equal(r.current, 'main'); assert.equal(r.detached, false); assert.equal(r.more, 0);
    assert.equal(r.branches[0].name, 'main', 'checked out leads although it is the oldest');
    assert.deepEqual(r.branches.map(b => b.name).sort(), ['main', 'newer', 'old', 'only-github']);
    assert.equal(r.branches.at(-1).name, 'old', 'the rest newest commit first');
    const by = Object.fromEntries(r.branches.map(b => [b.name, b]));
    assert.deepEqual([by.main.local, by.main.github, by.main.sha], [true, true, f.shas.base]);
    assert.deepEqual([by.newer.local, by.newer.github, by.newer.sha], [true, false, f.shas.newer]);
    assert.deepEqual([by['only-github'].local, by['only-github'].github, by['only-github'].sha], [false, true, f.shas.newer]);
  } finally { done(f); }
});
test('listBranches: detached HEAD has no current branch; a folder that is not a git checkout is ok:false', () => {
  const f = branched(), plain = mkdtempSync(join(tmpdir(), 'gitcopy-plain-'));
  try {
    f.run('checkout', '-q', '--detach');
    const r = listBranches(f.root);
    assert.equal(r.ok, true); assert.equal(r.current, null); assert.equal(r.detached, true);
    assert.equal(r.branches.length, 3);
    const none = listBranches(plain);
    assert.equal(none.ok, false); assert.deepEqual(none.branches, []);
  } finally { done(f); rmSync(plain, { recursive: true, force: true }); }
});
test('branchCommit: checked out = its own commit; another branch behind GitHub = GitHub\'s; ahead = local', () => {
  const f = branched();
  try {
    const { base, old, newer } = f.shas;
    // The checked-out branch (main) is behind what was read from GitHub: the job builds on what Ty sees.
    f.run('update-ref', 'refs/remotes/origin/main', newer);
    assert.equal(branchCommit(f.root, 'main'), base);
    assert.equal(listBranches(f.root).branches.find(b => b.name === 'main').sha, base);
    // The same refs while another branch is checked out: GitHub's newer commit.
    f.run('checkout', '-q', 'old');
    assert.equal(branchCommit(f.root, 'main'), newer);
    assert.equal(listBranches(f.root).branches.find(b => b.name === 'main').sha, newer);
    // Local ahead of GitHub.
    f.run('update-ref', 'refs/remotes/origin/newer', base);
    assert.equal(branchCommit(f.root, 'newer'), newer);
    // Diverged: this Mac's copy.
    f.run('update-ref', 'refs/remotes/origin/newer', old);
    assert.equal(branchCommit(f.root, 'newer'), newer);
    // Only on one side.
    assert.equal(branchCommit(f.root, 'old'), old);
    f.run('update-ref', 'refs/remotes/origin/remote-only', newer);
    assert.equal(branchCommit(f.root, 'remote-only'), newer);
    assert.equal(branchCommit(f.root, 'no-such-branch'), null);
  } finally { done(f); }
});
test('branchCommit: names a draft cannot target are refused, even when git has such a ref', () => {
  const f = branched();
  try {
    f.run('branch', 'locai/job-1', f.shas.old);
    for (const name of ['../x', '--upload-pack=x', '-x', 'locai/job-1', 'a..b', 'x/', 'x.lock', '', 'a b', 'HEAD~1', null, undefined]) {
      assert.equal(usableBranch(name), false, String(name));
      assert.equal(branchCommit(f.root, name), null, String(name));
    }
  } finally { done(f); }
});
