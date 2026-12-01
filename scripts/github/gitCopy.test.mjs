// v6.8.8.4: checkoutCommit reads a commit out of a folder through git's pack transfer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { git, checkoutCommit, dropCheckout } from './gitCopy.mjs';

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
