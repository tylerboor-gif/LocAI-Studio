// v6.6.3.1 — REAL EXECUTION: runtime child-executable policy, profile network
// policy, and the §17 builder proof. $0, no provider, no network.
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { buildManifest } from '../scripts/heal/manifest.mjs';
import { validateProfile, profileExecutables } from '../scripts/heal/profile.mjs';
import * as S from '../scripts/heal/session.mjs';

let passed = 0, failed = 0;
const test = async (name, fn) => { try { await fn(); passed++; console.log(`PASS ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${(e && e.stack) || e}`.slice(0, 1500)); } };
const tmp = mkdtempSync(join(tmpdir(), 'locai-v6631-'));
const WS = join(tmp, 'ws');
const write = (root, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), t); } };

await test('C: a running script cannot start executables outside the approved toolchain; Node children still work', async () => {
  const root = join(tmp, 'exec');
  write(root, {
    'package.json': JSON.stringify({ name: 'exec', scripts: { test: 'node attack.js' } }),
    'attack.js': `
const cp = require('node:child_process');
const r = {};
const code = e => (e && (e.code || e.message)) || 'no-error';
const tryIt = (name, fn) => { try { const out = fn(); r[name] = out && out.error ? code(out.error) : (out && out.status === 0 ? 'RAN' : 'RAN'); } catch (e) { r[name] = code(e); } };
tryIt('python', () => cp.spawnSync('python3', ['-c', 'print(1)']));
tryIt('perl', () => cp.execFileSync('perl', ['-e', 'print 1']));
tryIt('unknownBinary', () => cp.spawnSync('/usr/bin/some-unknown-tool', []));
tryIt('shellPython', () => cp.execSync('python3 -c "print(1)"'));
tryIt('shellFlagPerl', () => cp.spawnSync('sh', ['-c', 'echo hi && perl -e 1']));
tryIt('nodeChild', () => { const x = cp.spawnSync(process.execPath, ['-e', 'console.log(7)']); return x.error ? x : { status: x.status }; });
tryIt('shellNode', () => { cp.execSync('node -e "0"'); return { status: 0 }; }); // v6.6.4: shell TEXT fails closed
console.log('RESULTS ' + JSON.stringify(r));
`,
  });
  const ws = S.codeWorkspace(WS, 'job_exec');
  assert.equal(S.stage(ws, { kind: 'root', path: root }).ok, true);
  assert.equal(S.approveProfile(ws, { required: ['test'] }).ok, true);
  const out = await S.runCheck(ws, 'test');
  const m = /RESULTS (\{.*\})/.exec(out.output);
  assert.ok(m, out.output);
  const r = JSON.parse(m[1]);
  for (const k of ['python', 'perl', 'unknownBinary', 'shellPython', 'shellFlagPerl']) assert.equal(r[k], 'LOCAI_EXEC_BLOCKED', `${k}: ${r[k]}`);
  assert.equal(r.nodeChild, 'RAN');
  // v6.6.4 §4 — exec/execSync shell text is refused unless it IS an approved script text.
  assert.equal(r.shellNode, 'LOCAI_EXEC_BLOCKED');
});

await test('C/§15: the reusable profile carries networkPolicy offline; any other policy is refused; runtime family derives from the profile', () => {
  const pkg = { scripts: { typecheck: 'tsc -b', test: 'vitest run && node x.js', lint: 'eslint .' } };
  const ok = validateProfile(pkg, { required: ['typecheck', 'test'] });
  assert.equal(ok.ok, true);
  assert.equal(ok.profile.networkPolicy, 'offline');
  const bad = validateProfile(pkg, { required: ['test'], networkPolicy: 'controlled-dependency-access' });
  assert.equal(bad.ok, false);
  assert.match(bad.problems.join(' '), /not available; contained verification runs offline/);
  assert.deepEqual(profileExecutables(pkg, { required: ['typecheck', 'test'] }).sort(), ['node', 'tsc', 'vitest']);
});

await test('§17 builder proof: stage → read → edit copy → failing check → repair → full profile → diff → ZIP; source byte-identical; no live write path', async () => {
  const src = join(tmp, 'calc');
  write(src, {
    'package.json': JSON.stringify({ name: 'tiny-calc', scripts: { test: 'node test.js', build: 'node build.js' } }),
    'calc.js': 'exports.mul = (a, b) => a + b;\nexports.sub = (a, b) => a - b;\n',
    'test.js': "const a=require('node:assert');const c=require('./calc.js');a.equal(c.mul(3,4),12,'mul broken');a.equal(c.sub(5,2),3);console.log('ok');\n",
    'build.js': "require('node:fs').mkdirSync('dist',{recursive:true});require('node:fs').copyFileSync('calc.js','dist/calc.js');\n",
  });
  const before = JSON.stringify(buildManifest(src).files);
  const ws = S.codeWorkspace(WS, 'job_calc');
  assert.equal(S.stage(ws, { kind: 'root', path: src }).ok, true);
  assert.equal(S.approveProfile(ws, { required: ['test', 'build'] }).ok, true);
  // First attempt: a wrong edit (still failing).
  await S.tool(ws, 'workspace_read', { path: 'calc.js' }, { taskId: 'w1' });
  assert.equal((await S.tool(ws, 'workspace_edit', { path: 'calc.js', old_text: 'a + b', new_text: 'a - b' }, { canWrite: true, taskId: 'w1' })).ok, true);
  const first = await S.verify(ws);
  assert.equal(first.passed, false);
  assert.match(first.results.find(x => !x.ok).output, /mul broken/);
  // Repair from the evidence.
  await S.tool(ws, 'workspace_read', { path: 'calc.js' }, { taskId: 'r1' });
  assert.equal((await S.tool(ws, 'workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a - b;', new_text: 'exports.mul = (a, b) => a * b;' }, { canWrite: true, taskId: 'r1' })).ok, true);
  const second = await S.verify(ws, { first: ['test'] });
  assert.equal(second.passed, true);
  assert.equal(second.fullProfilePassed, true);
  const d = S.diff(ws);
  assert.deepEqual(d.changes.map(c => `${c.kind}:${c.path}`), ['edited:calc.js']);
  assert.match(d.changes[0].diff, /\+exports\.mul = \(a, b\) => a \* b;/);
  const zip = S.exportZip(ws, { repoName: 'tiny-calc' });
  assert.equal(zip.ok, true);
  const entries = new AdmZip(zip.path).getEntries().map(e => e.entryName);
  assert.ok(entries.some(e => e.endsWith('/calc.js')) && entries.some(e => e.endsWith('/dist/calc.js')));
  assert.equal(JSON.stringify(buildManifest(src).files), before, 'source byte-identical');
  assert.ok(!existsSync(join(src, 'dist')));
  // There is no live write path in the contained tool set.
  const live = await S.tool(ws, 'repo_write', { path: 'calc.js', content: 'x' }, { canWrite: true });
  assert.equal(live.ok, false);
  assert.match(live.error, /Unknown workspace tool/);
  assert.equal(readFileSync(join(src, 'calc.js'), 'utf8').includes('a + b'), true);
});

rmSync(tmp, { recursive: true, force: true });
console.log(`v6.6.3.1 contained execution (REAL): ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
