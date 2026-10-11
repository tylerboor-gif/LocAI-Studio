// v6.4.3 §25/§26 — workspace containment and runner guards. Node-side, $0.
// Separate from the bundled suite because these exercise the launcher module
// directly against a real temporary directory, including real symlinks.
import { mkdtempSync, writeFileSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureWorkspace, containedPath, readWorkspaceFile, writeWorkspaceFile,
  deleteWorkspaceFile, moveWorkspaceFile, scriptRefusal, listWorkspace,
  runWorkspaceScript, RUNNABLE_SCRIPTS, DAEMON_SCRIPTS,
} from '../scripts/job-workspace.mjs';

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e?.message ?? e}`); process.exitCode = 1; }
};
const asyncTests = [];
const asyncTest = (name, fn) => asyncTests.push([name, fn]);
const assert = (ok, m) => { if (!ok) throw new Error(m); };
const equal = (a, b, m) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}`);

const base = mkdtempSync(join(tmpdir(), 'locai-ws-'));
const root = ensureWorkspace(base, 'job-1');
const outside = mkdtempSync(join(tmpdir(), 'locai-out-'));
writeFileSync(join(outside, 'secret.txt'), 'do not read me');
mkdirSync(join(root, 'src'), { recursive: true });
symlinkSync(outside, join(root, 'escape'));
symlinkSync(join(outside, 'secret.txt'), join(root, 'src', 'linked.txt'));

test('a workspace id is validated before a directory is made', () => {
  assert(ensureWorkspace(base, 'ok_id-1'), 'a sane id works');
  equal(ensureWorkspace(base, '../evil'), null, 'traversal in the id is refused');
  equal(ensureWorkspace(base, ''), null, 'an empty id is refused');
  equal(ensureWorkspace(base, 'a/b'), null, 'a separator in the id is refused');
});

test('ordinary reads and writes work inside the workspace', () => {
  assert(writeWorkspaceFile(root, 'src/a.ts', 'export const a = 1;').ok, 'write');
  equal(readWorkspaceFile(root, 'src/a.ts').content, 'export const a = 1;', 'read back');
  assert(writeWorkspaceFile(root, 'deep/new/dir/file.txt', 'x').ok, 'creates intermediate directories');
  assert(listWorkspace(root, '.').files.some(f => f.path === 'src/a.ts'), 'listed');
  assert(moveWorkspaceFile(root, 'src/a.ts', 'src/b.ts').ok, 'move');
  assert(deleteWorkspaceFile(root, 'src/b.ts').ok, 'delete');
});

test('lexical traversal cannot leave the workspace', () => {
  for (const p of ['../secret.txt', '../../etc/passwd', 'src/../../escape/secret.txt', '/etc/passwd']) {
    const r = readWorkspaceFile(root, p);
    assert(!r.ok, `refused: ${p}`);
  }
  assert(!writeWorkspaceFile(root, '../outside.txt', 'x').ok, 'writes cannot climb out either');
});

test('a SYMLINK cannot leave the workspace — realpath is the authority', () => {
  // This is the case `path.resolve` alone cannot catch: lexically inside,
  // really outside. The directory symlink...
  const viaDir = readWorkspaceFile(root, 'escape/secret.txt');
  assert(!viaDir.ok, 'a directory symlink escape is refused');
  assert(/outside the job workspace/.test(viaDir.error), `named as such: ${viaDir.error}`);
  // ...and the file symlink.
  assert(!readWorkspaceFile(root, 'src/linked.txt').ok, 'a file symlink escape is refused');
  // Writing THROUGH a symlinked directory must not create a file outside.
  assert(!writeWorkspaceFile(root, 'escape/planted.txt', 'x').ok, 'a write through a symlink is refused');
  assert(!deleteWorkspaceFile(root, 'escape/secret.txt').ok, 'so is a delete');
  assert(!moveWorkspaceFile(root, 'deep/new/dir/file.txt', 'escape/moved.txt').ok, 'and a move out');
});

test('workspace listing never follows or discloses symlink targets', () => {
  const listed = listWorkspace(root, '.');
  assert(listed.ok, 'listing succeeds');
  assert(!listed.files.some(f => f.path.includes('secret.txt')), 'outside target names are not disclosed');
  assert(!listed.files.some(f => f.path === 'escape' || f.path === 'src/linked.txt'), 'symlink entries are omitted');
});

test('containment reports the resolved root it enforced', () => {
  const c = containedPath(root, 'src/a.ts', { allowMissing: true });
  assert(c.ok && c.rootReal, 'the realpath root travels with the result');
  assert(!containedPath(root, '').ok, 'an empty path is refused');
});

test('only non-daemon allowlisted scripts may run', () => {
  for (const s of DAEMON_SCRIPTS) {
    const why = scriptRefusal(s);
    assert(why && /never exits/.test(why), `${s} refused as a daemon: ${why}`);
  }
  for (const s of RUNNABLE_SCRIPTS) equal(scriptRefusal(s), null, `${s} is runnable`);
  assert(/allowlist/.test(scriptRefusal('rm -rf /')), 'a shell string is not a script name');
  assert(/allowlist/.test(scriptRefusal('postinstall')), 'an unlisted script is refused');
  assert(scriptRefusal(''), 'an empty name is refused');
  // The allowlist and the daemon list must never overlap.
  assert(!RUNNABLE_SCRIPTS.some(s => DAEMON_SCRIPTS.includes(s)), 'no script is both runnable and a daemon');
});

asyncTest('runner requires both allowlist eligibility and a declared package script', async () => {
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    scripts: { typecheck: 'node -e "process.stdout.write(\'verified\')"' },
  }));
  const unavailable = await runWorkspaceScript(root, 'test');
  assert(!unavailable.ok && /unavailable/.test(unavailable.error), 'allowlisted but absent is explicit');
  const ran = await runWorkspaceScript(root, 'typecheck');
  assert(ran.ok && /verified/.test(ran.output), 'an allowlisted declared script runs without a shell');
});

asyncTest('runner cancellation and timeout remain operational outcomes', async () => {
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    scripts: { build: 'node -e "setTimeout(() => {}, 2000)"' },
  }));
  const controller = new AbortController();
  controller.abort();
  const cancelled = await runWorkspaceScript(root, 'build', { signal: controller.signal });
  assert(cancelled.cancelled && !cancelled.ok, 'pre-cancelled work never spawns');
  const timed = await runWorkspaceScript(root, 'build', { timeoutMs: 30 });
  assert(timed.timedOut && !timed.ok, 'timeout is explicitly reported');
});

for (const [name, fn] of asyncTests) {
  try { await fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e?.message ?? e}`); process.exitCode = 1; }
}

console.log(`v6.4.3.1 workspace: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
