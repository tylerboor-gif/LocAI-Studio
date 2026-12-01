// v6.8.8.4: stageFault names why a repository stage was refused, with no path in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageFault } from './session.mjs';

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
