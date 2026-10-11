// v6.6.3 — CONTAINED SELF-HEAL CORE, REAL EXECUTION ($0, no network, no provider).
// Runs real `npm run` scripts against disposable repositories. §45 I–U/W and
// the §46 builder-owned proof live here; browser-side contracts are in
// tests/v663-contracts.ts.
import { strict as assert } from 'node:assert';
import AdmZip from 'adm-zip';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildManifest } from '../scripts/heal/manifest.mjs';
import { inspectZip, extractZip } from '../scripts/heal/intake.mjs';
import { classifyScript, discoverScripts, validateProfile } from '../scripts/heal/profile.mjs';
import { dependencyStatus, prepareOffline } from '../scripts/heal/runner.mjs';
import { refreshIndex, searchIndex } from '../scripts/heal/repoIndex.mjs';
import * as S from '../scripts/heal/session.mjs';

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${(e && e.stack) || e}`.slice(0, 1500)); }
};
const tmp = mkdtempSync(join(tmpdir(), 'locai-v663-'));
const write = (root, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), t); } };
const fingerprintTree = (root) => JSON.stringify(buildManifest(root).files);

/** A tiny repo with a REAL bug and a REAL failing test. */
function makeRepo(name) {
  const root = join(tmp, name);
  write(root, {
    'package.json': JSON.stringify({
      name, version: '1.0.0', private: true,
      scripts: {
        typecheck: 'node --check src/math.js',
        test: 'node test/math.test.js',
        build: 'node scripts/build.js',
        lint: 'node scripts/lint.js',
        'test:net': 'node test/net.js',
        dev: 'node server.js',
        install2: 'npm install left-pad',
        fetch: 'curl http://example.com/x.json -o x.json',
        pull: 'git pull origin main',
        shell: 'bash scripts/setup.sh',
        chain: 'npm run test && npm run fetch',
      },
    }, null, 2),
    'src/math.js': 'exports.add = (a, b) => a - b;\nexports.mul = (a, b) => a * b;\n',
    'test/math.test.js': "const assert = require('node:assert');\nconst { add, mul } = require('../src/math.js');\nassert.equal(add(2, 3), 5, 'add(2,3) should be 5');\nassert.equal(mul(2, 3), 6);\nconsole.log('math ok');\n",
    'test/net.js': "fetch('https://example.com').then(() => { console.log('NETWORK REACHED'); process.exit(0); }, e => { console.error(String(e && e.message)); process.exit(3); });\n",
    'scripts/build.js': "const fs = require('node:fs');\nfs.mkdirSync('dist', { recursive: true });\nfs.writeFileSync('dist/bundle.js', fs.readFileSync('src/math.js', 'utf8'));\nconsole.log('built');\n",
    'scripts/lint.js': "console.log('lint advisory ok');\n",
    'README.md': '# fixture\n',
    '.env': 'SECRET_TOKEN=abc123456789\n',
    'node_modules/junk/index.js': 'module.exports = 1;\n',
    '.git/HEAD': 'ref: refs/heads/main\n',
  });
  return root;
}

const WS_BASE = join(tmp, 'code-workspaces');

// ── §46 real proof ──────────────────────────────────────────────────────────
await test('§46 R/T/U/W/M: stage copy → real failing test → patch in copy → full profile passes → diff → candidate ZIP; source untouched', async () => {
  const src = makeRepo('proof');
  const before = fingerprintTree(src);
  const envBefore = readFileSync(join(src, '.env'), 'utf8');
  const ws = S.codeWorkspace(WS_BASE, 'job_proof');
  const staged = S.stage(ws, { kind: 'root', path: src, rootId: 'r1', label: 'proof' });
  assert.equal(staged.ok, true, staged.error);
  assert.ok(!existsSync(join(ws.repo, '.env')), 'credential file never copied');
  assert.ok(!existsSync(join(ws.repo, 'node_modules')), 'node_modules never copied');
  assert.ok(!existsSync(join(ws.repo, '.git')), '.git never copied');
  const profile = S.approveProfile(ws, { required: ['typecheck', 'test', 'build'], advisory: ['lint'] });
  assert.equal(profile.ok, true, JSON.stringify(profile));

  // Initial candidate: REAL failure with REAL output.
  const first = await S.verify(ws);
  assert.equal(first.passed, false);
  const failing = first.results.find(r => !r.ok);
  assert.equal(failing.script, 'test');
  assert.equal(failing.exitCode, 1);
  assert.match(failing.output, /add\(2,3\) should be 5/);

  // A (fake) worker patches the COPY through the model tool path.
  const read = await S.tool(ws, 'workspace_read', { path: 'src/math.js' }, { canWrite: true, taskId: 't1' });
  assert.equal(read.ok, true);
  const edit = await S.tool(ws, 'workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' }, { canWrite: true, taskId: 't1' });
  assert.equal(edit.ok, true, edit.error);

  // Failing gate first, then the FULL required profile.
  const second = await S.verify(ws, { first: ['test'] });
  assert.equal(second.passed, true, JSON.stringify(second.results.map(r => [r.script, r.ok, r.output])));
  assert.deepEqual(second.results.map(r => `${r.pass}:${r.script}`), ['targeted:test', 'full:typecheck', 'full:test', 'full:build', 'advisory:lint']);
  assert.equal(second.fullProfilePassed, true);

  const d = S.diff(ws);
  assert.equal(d.totals.files, 1, JSON.stringify(d.changes.map(c => c.path)));
  assert.equal(d.changes[0].path, 'src/math.js');
  assert.equal(d.changes[0].kind, 'edited');
  assert.match(d.changes[0].diff, /-exports\.add = \(a, b\) => a - b;\n\+exports\.add = \(a, b\) => a \+ b;/);
  assert.equal(d.changes[0].adds, 1);
  assert.equal(d.changes[0].dels, 1);

  const zip = S.exportZip(ws, { version: '6.6.4' });
  assert.equal(zip.ok, true);
  assert.equal(zip.name, 'LocAI-studio_v6_6_4_candidate.zip');
  const names = new AdmZip(zip.path).getEntries().map(e => e.entryName);
  assert.ok(names.includes('LocAI-studio_v6_6_4/src/math.js'), names.join(','));
  assert.ok(names.includes('LocAI-studio_v6_6_4/dist/bundle.js'), 'approved build output included');
  assert.ok(!names.some(n => /node_modules|\.git\/|\.locai|\.env/.test(n)), names.join(','));
  const shipped = new AdmZip(zip.path).readAsText('LocAI-studio_v6_6_4/src/math.js');
  assert.match(shipped, /a \+ b/);

  assert.equal(fingerprintTree(src), before, 'original repository is byte-for-byte unchanged');
  assert.equal(readFileSync(join(src, 'src/math.js'), 'utf8').includes('a - b'), true);
  assert.equal(readFileSync(join(src, '.env'), 'utf8'), envBefore);
  assert.ok(!existsSync(join(src, 'dist')), 'the build ran in the copy, not the source');
  const toolLog = readFileSync(join(ws.run, 'tools.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.ok(toolLog.some(x => x.name === 'workspace_edit' && x.taskId === 't1' && x.ok), 'writes are logged');
});

await test('O/P: profile discovery, no-network refusals, only approved names run', async () => {
  const src = makeRepo('profile');
  const pkg = JSON.parse(readFileSync(join(src, 'package.json'), 'utf8'));
  const { scripts, proposal } = discoverScripts(pkg);
  const by = Object.fromEntries(scripts.map(s => [s.name, s]));
  assert.deepEqual(proposal, { required: ['typecheck', 'test', 'build'], advisory: ['lint'] });
  for (const n of ['install2', 'fetch', 'pull', 'dev', 'shell', 'chain']) assert.equal(by[n].status, 'unavailable', `${n} must be unavailable`);
  assert.match(by.install2.reason, /no-network/);
  assert.match(by.fetch.reason, /no-network/);
  assert.match(by.pull.reason, /git remote/);
  assert.match(by.chain.reason, /fetch/);
  assert.match(by.shell.reason, /bash/);
  assert.equal(classifyScript('x', { x: 'npx -y cowsay hi' }).status, 'unavailable');
  assert.equal(classifyScript('x', { x: 'tsc -b && vite build', prex: 'curl x' }).status, 'unavailable', 'pre-hooks are checked');
  assert.equal(validateProfile(pkg, { required: ['fetch'] }).ok, false);
  const ws = S.codeWorkspace(WS_BASE, 'job_profile');
  S.stage(ws, { kind: 'root', path: src });
  S.approveProfile(ws, { required: ['test'] });
  const refused = await S.tool(ws, 'workspace_run_check', { script: 'build' }, { canWrite: true });
  assert.equal(refused.ok, false);
  assert.match(refused.output, /not in this job's approved verification profile/);
  const shell = await S.tool(ws, 'workspace_run_check', { script: 'rm -rf /' }, { canWrite: true });
  assert.equal(shell.ok, false, 'shell text is never a script name');
});

await test('P: the network guard blocks a real fetch inside a contained run', async () => {
  const src = makeRepo('net');
  const ws = S.codeWorkspace(WS_BASE, 'job_net');
  S.stage(ws, { kind: 'root', path: src });
  S.approveProfile(ws, { required: ['test:net'] });
  const r = await S.runCheck(ws, 'test:net');
  assert.equal(r.ok, false);
  assert.equal(r.exitCode, 3);
  assert.match(r.output, /no-network policy/);
  assert.doesNotMatch(r.output, /NETWORK REACHED/);
});

await test('Q: offline dependency preparation — offline-only command, honest block, ancestor resolution', async () => {
  const noCache = join(tmp, 'deps-missing');
  write(noCache, {
    'package.json': JSON.stringify({ name: 'deps-missing', version: '1.0.0', dependencies: { 'locai-surely-not-cached-pkg': '1.0.0' }, scripts: { test: 'node -e "require(\'locai-surely-not-cached-pkg\')"' } }),
    'package-lock.json': JSON.stringify({ name: 'deps-missing', version: '1.0.0', lockfileVersion: 3, requires: true, packages: { '': { name: 'deps-missing', version: '1.0.0', dependencies: { 'locai-surely-not-cached-pkg': '1.0.0' } }, 'node_modules/locai-surely-not-cached-pkg': { version: '1.0.0', resolved: 'https://registry.npmjs.org/locai-surely-not-cached-pkg/-/locai-surely-not-cached-pkg-1.0.0.tgz', integrity: 'sha512-AAAA' } } }),
  });
  assert.equal(dependencyStatus(noCache).status, 'needs-offline-prep');
  const prep = await prepareOffline(noCache);
  assert.equal(prep.ok, false);
  assert.equal(prep.blocked, true, 'an incomplete cache blocks; it never passes');
  assert.match(prep.command, /npm ci --offline --ignore-scripts/);
  const noLock = join(tmp, 'deps-nolock');
  write(noLock, { 'package.json': JSON.stringify({ name: 'x', dependencies: { 'locai-surely-not-cached-pkg': '1' } }) });
  assert.equal(dependencyStatus(noLock).status, 'blocked');
  // §22.1 — a copy under the LocAI root resolves LocAI's installed packages via ancestors.
  const inside = join(resolve('.locai'), 'v663-test', 'ancestor-copy');
  rmSync(inside, { recursive: true, force: true });
  write(inside, { 'package.json': JSON.stringify({ name: 'anc', dependencies: { 'adm-zip': '*' }, scripts: { test: 'node -e "require(\'adm-zip\'); console.log(\'resolved\')"' } }) });
  try {
    assert.equal(dependencyStatus(inside).status, 'ready');
    const ws = S.codeWorkspace(join(resolve('.locai'), 'v663-test', 'ws'), 'job_anc');
    S.stage(ws, { kind: 'root', path: inside });
    const approved = S.approveProfile(ws, { required: ['test'] });
    assert.equal(approved.ok, true, JSON.stringify(approved));
    const r = await S.runCheck(ws, 'test');
    assert.equal(r.ok, true, r.output);
    assert.match(r.output, /resolved/);
  } finally { rmSync(join(resolve('.locai'), 'v663-test'), { recursive: true, force: true }); }
});

await test('S-support: a blocked dependency state blocks verification instead of passing', async () => {
  const src = join(tmp, 'blocked-verify');
  write(src, { 'package.json': JSON.stringify({ name: 'b', dependencies: { 'locai-surely-not-cached-pkg': '1' }, scripts: { test: 'node -e "0"' } }) });
  const ws = S.codeWorkspace(WS_BASE, 'job_blocked');
  S.stage(ws, { kind: 'root', path: src });
  S.approveProfile(ws, { required: ['test'] });
  const v = await S.verify(ws);
  assert.equal(v.passed, false);
  assert.equal(v.blocked, true);
});

await test('P (adversarial): a network-seeking script and its children cannot egress; loopback still works', async () => {
  const root = join(tmp, 'egress');
  write(root, {
    'package.json': JSON.stringify({ name: 'egress', scripts: { test: 'node attack.js' } }),
    'attack.js': `
const net = require('node:net'), tls = require('node:tls'), https = require('node:https'), dns = require('node:dns'), cp = require('node:child_process');
const results = {};
const code = (e) => (e && (e.code || e.message)) || 'no-error';
const step = (name, fn) => new Promise(done => {
  let settled = false; const finish = (v) => { if (!settled) { settled = true; results[name] = v; done(); } };
  try { fn(finish); } catch (e) { finish(code(e)); }
  setTimeout(() => finish('timeout'), 4000);
});
(async () => {
  // Loopback must keep working (local test servers).
  await step('loopback', finish => {
    const srv = net.createServer(s => s.end('hi')).listen(0, '127.0.0.1', () => {
      const c = net.connect(srv.address().port, '127.0.0.1');
      c.on('data', () => { finish('LOOPBACK_OK'); c.destroy(); srv.close(); });
      c.on('error', e => { finish(code(e)); srv.close(); });
    });
  });
  await step('rawSocket', finish => { const s = net.connect({ host: '93.184.216.34', port: 80 }); s.on('connect', () => finish('EGRESS')); s.on('error', e => finish(code(e))); });
  await step('rawSocketIp', finish => { const s = net.connect(443, '1.1.1.1'); s.on('connect', () => finish('EGRESS')); s.on('error', e => finish(code(e))); });
  await step('tls', finish => { const s = tls.connect(443, 'example.com'); s.on('secureConnect', () => finish('EGRESS')); s.on('error', e => finish(code(e))); });
  await step('https', finish => { const r = https.get('https://example.com/', () => finish('EGRESS')); r.on('error', e => finish(code(e))); });
  await step('dns', finish => dns.lookup('example.com', (e) => finish(e ? code(e) : 'EGRESS')));
  await step('fetch', finish => fetch('https://example.com/').then(() => finish('EGRESS'), e => finish(code(e))));
  // A child with a SCRUBBED environment tries a raw socket.
  await step('childScrubbedEnv', finish => {
    const c = cp.spawn(process.execPath, ['-e', "const s=require('node:net').connect(443,'8.8.8.8');s.on('connect',()=>{console.log('EGRESS');process.exit(0)});s.on('error',e=>{console.log(e.code);process.exit(0)})"], { env: {} });
    let out = ''; c.stdout.on('data', d => { out += d; }); c.on('close', () => finish(out.trim() || 'no-output')); c.on('error', e => finish(code(e)));
  });
  // Direct network binaries from JavaScript.
  await step('execFileCurl', finish => { try { cp.execFile('curl', ['-s', 'https://example.com'], (e) => finish(e ? code(e) : 'EGRESS')); } catch (e) { finish(code(e)); } });
  await step('execShellWget', finish => { try { cp.exec('wget -qO- https://example.com', (e) => finish(e ? code(e) : 'EGRESS')); } catch (e) { finish(code(e)); } });
  await step('spawnSyncGit', finish => { try { const r = cp.spawnSync('git', ['clone', 'https://example.com/x.git']); finish(r.error ? code(r.error) : 'EGRESS'); } catch (e) { finish(code(e)); } });
  console.log('RESULTS ' + JSON.stringify(results));
  process.exit(0);
})();
`,
  });
  const ws = S.codeWorkspace(WS_BASE, 'job_egress');
  assert.equal(S.stage(ws, { kind: 'root', path: root }).ok, true);
  assert.equal(S.approveProfile(ws, { required: ['test'] }).ok, true);
  const r = await S.runCheck(ws, 'test');
  const m = /RESULTS (\{.*\})/.exec(r.output);
  assert.ok(m, r.output);
  const res = JSON.parse(m[1]);
  assert.equal(res.loopback, 'LOOPBACK_OK', 'loopback remains available');
  for (const k of ['rawSocket', 'rawSocketIp', 'tls', 'https', 'dns', 'fetch', 'childScrubbedEnv', 'execFileCurl', 'execShellWget', 'spawnSyncGit']) {
    assert.notEqual(res[k], 'EGRESS', `${k} reached the network`);
    // The GUARD is the blocker (not an incidental sandbox/DNS failure).
    assert.equal(res[k], 'LOCAI_NETWORK_BLOCKED', `${k}: ${res[k]}`);
  }
  assert.doesNotMatch(r.output, /EGRESS/);
});

// ── ZIP safety ──────────────────────────────────────────────────────────────
await test('L: ZIP traversal / absolute / symlink / limits are refused fail-closed; no file escapes', () => {
  const evil = new AdmZip();
  evil.addFile('repo/ok.txt', Buffer.from('ok'));
  evil.addFile('repo/escape.txt', Buffer.from('pwned'));
  // adm-zip sanitizes names on CREATE; a hostile archive carries the raw name.
  evil.getEntries()[1].entryName = 'repo/../../escape.txt';
  const buf = evil.toBuffer();
  const dest = join(tmp, 'zip-dest', 'repo');
  const r = extractZip(buf, dest);
  assert.equal(r.ok, false);
  assert.match(r.error, /escapes/);
  assert.ok(!existsSync(join(tmp, 'escape.txt')) && !existsSync(join(tmp, 'zip-dest', 'escape.txt')));
  assert.ok(!existsSync(join(dest, 'ok.txt')), 'nothing is written when any entry is refused');
  const abs = new AdmZip(); abs.addFile('etc/passwd2', Buffer.from('x')); abs.getEntries()[0].entryName = '/etc/passwd2';
  assert.equal(inspectZip(abs.toBuffer()).ok, false);
  const link = new AdmZip(); link.addFile('a/link', Buffer.from('/etc/passwd')); link.getEntries()[0].header.attr = (0o120777 << 16) >>> 0;
  assert.match(inspectZip(link.toBuffer()).error ?? '', /symbolic link/);
  const many = new AdmZip(); for (let i = 0; i < 5; i++) many.addFile(`f${i}.txt`, Buffer.from('x'));
  assert.match(inspectZip(many.toBuffer(), { maxCompressedBytes: 1e9, maxEntries: 3, maxEntryBytes: 1e9, maxTotalBytes: 1e9 }).error, /entries/);
  const big = new AdmZip(); big.addFile('big.txt', Buffer.alloc(2048, 65));
  assert.match(inspectZip(big.toBuffer(), { maxCompressedBytes: 1e9, maxEntries: 10, maxEntryBytes: 1024, maxTotalBytes: 1e9 }).error, /per-file limit/);
  // A good ZIP with one top folder stages cleanly (prefix stripped, excluded dirs skipped).
  const good = new AdmZip();
  good.addFile('my-repo-main/package.json', Buffer.from('{"name":"z","scripts":{"test":"node -e 0"}}'));
  good.addFile('my-repo-main/src/a.js', Buffer.from('1'));
  good.addFile('my-repo-main/node_modules/x/i.js', Buffer.from('1'));
  const ws = S.codeWorkspace(WS_BASE, 'job_zip');
  const st = S.stage(ws, { kind: 'zip', buffer: good.toBuffer(), name: 'my-repo-main.zip' });
  assert.equal(st.ok, true, st.error);
  assert.ok(existsSync(join(ws.repo, 'src/a.js')));
  assert.ok(!existsSync(join(ws.repo, 'node_modules')));
  assert.equal(st.source.kind, 'zip');
  assert.equal(st.source.sha256.length, 64);
});

// ── Index ───────────────────────────────────────────────────────────────────
await test('I/J/K: incremental index reuse/refresh/removal; forbidden files absent; source vs workspace index', async () => {
  const src = makeRepo('index');
  write(src, { 'src/other.js': 'export function parseMeter(text) { return text.split("/"); }\n', 'secrets.json': '{"k":"v"}', 'certs/server.pem': 'x' });
  const first = refreshIndex(src, { id: 'src' });
  const paths = first.index.files.map(f => f.path);
  assert.ok(paths.includes('src/other.js'));
  for (const hidden of ['.env', 'secrets.json', 'certs/server.pem', 'node_modules/junk/index.js', '.git/HEAD']) assert.ok(!paths.includes(hidden), `${hidden} must not be indexed`);
  const other = first.index.files.find(f => f.path === 'src/other.js');
  assert.deepEqual(other.symbols.map(s => s.name), ['parseMeter']);
  assert.ok(other.exports.includes('parseMeter'));
  const readmeRef = first.index.files.find(f => f.path === 'README.md');
  // Modify one, delete one.
  await new Promise(r => setTimeout(r, 20));
  writeFileSync(join(src, 'src/math.js'), 'exports.add = (a, b) => a + b; // fixed\n');
  rmSync(join(src, 'scripts/lint.js'));
  const second = refreshIndex(src, { previous: first.index, id: 'src' });
  assert.equal(second.stats.indexed, 1, JSON.stringify(second.stats));
  assert.equal(second.stats.removed, 1);
  assert.equal(second.stats.reused, first.index.files.length - 2);
  assert.equal(second.index.files.find(f => f.path === 'README.md'), readmeRef, 'unchanged entries are reused, not rebuilt');
  assert.ok(!second.index.files.some(f => f.path === 'scripts/lint.js'));
  const hit = searchIndex(second.index, 'parseMeter').hits[0];
  assert.equal(hit.path, 'src/other.js');
  assert.equal(hit.stale, false);
  assert.match(hit.excerpt, /parseMeter/);
  assert.equal(hit.fingerprint.length, 64);
  // Allowlist filter: the index never sees more than repo_read could.
  const restricted = refreshIndex(src, { readable: rel => rel.startsWith('src/') });
  assert.ok(restricted.index.files.every(f => f.path.startsWith('src/')));
  // Source vs workspace: a workspace repair changes only the workspace index.
  const ws = S.codeWorkspace(WS_BASE, 'job_index');
  S.stage(ws, { kind: 'root', path: src });
  const srcIndex = refreshIndex(src, { id: 'src' }).index;
  await S.tool(ws, 'workspace_write', { path: 'src/repair.js', content: 'export function uniqueRepairSymbol() {}\n' }, { canWrite: true });
  const wsHits = await S.tool(ws, 'workspace_search', { query: 'uniqueRepairSymbol' });
  assert.equal(wsHits.hits[0]?.path, 'src/repair.js');
  assert.equal(searchIndex(srcIndex, 'uniqueRepairSymbol').hits.length, 0, 'source index unchanged');
  assert.ok(!existsSync(join(src, 'src/repair.js')));
  // A stale hit is flagged, and the file is truth.
  writeFileSync(join(src, 'src/other.js'), 'export function parseMeter(t) { return []; } // changed\n');
  assert.equal(searchIndex(srcIndex, 'parseMeter').hits[0].stale, true);
});

// ── Tools ───────────────────────────────────────────────────────────────────
await test('N: workspace tools — containment, symlink escape, excluded paths, read-only roles, fingerprints', async () => {
  const src = makeRepo('tools');
  const ws = S.codeWorkspace(WS_BASE, 'job_tools');
  S.stage(ws, { kind: 'root', path: src });
  const outside = join(tmp, 'outside-secret.txt');
  writeFileSync(outside, 'secret');
  symlinkSync(outside, join(ws.repo, 'src', 'link.txt'));
  for (const [name, args] of [
    ['workspace_read', { path: '../../outside-secret.txt' }],
    ['workspace_read', { path: 'src/link.txt' }],
    ['workspace_read', { path: '.env' }],
    ['workspace_read', { path: 'node_modules/junk/index.js' }],
  ]) {
    const r = await S.tool(ws, name, args, { canWrite: true });
    assert.equal(r.ok, false, `${name} ${args.path} must be refused`);
  }
  const ro = await S.tool(ws, 'workspace_write', { path: 'src/x.js', content: '1' }, { canWrite: false });
  assert.equal(ro.ok, false);
  assert.match(ro.error, /read-only/);
  const w = await S.tool(ws, 'workspace_write', { path: 'node_modules/evil.js', content: '1' }, { canWrite: true });
  assert.equal(w.ok, false, 'dependency mounts are unwritable');
  const r1 = await S.tool(ws, 'workspace_read', { path: 'README.md' });
  await S.tool(ws, 'workspace_write', { path: 'README.md', content: '# changed\n' }, { canWrite: true });
  const stale = await S.tool(ws, 'workspace_write', { path: 'README.md', content: '# again\n', expect_fingerprint: r1.fingerprint }, { canWrite: true });
  assert.equal(stale.ok, false);
  assert.equal(stale.stale, true, 'a write over unseen bytes is refused');
  // Index = navigation, file = truth: a search hit is not a read.
  const hit = await S.tool(ws, 'workspace_search', { query: 'math' }, { taskId: 'w2' });
  assert.ok(hit.hits.length > 0);
  const blind = await S.tool(ws, 'workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' }, { canWrite: true, taskId: 'w2' });
  assert.equal(blind.ok, false);
  assert.match(blind.error, /Read src\/math\.js with workspace_read/);
  await S.tool(ws, 'workspace_read', { path: 'src/math.js' }, { taskId: 'w2' });
  // Someone else changes the file after w2 read it → w2's edit is refused as stale.
  await S.tool(ws, 'workspace_read', { path: 'src/math.js' }, { taskId: 'w3' });
  await S.tool(ws, 'workspace_write', { path: 'src/math.js', content: 'exports.add = (a, b) => a - b; // touched\n' }, { canWrite: true, taskId: 'w3' });
  const staleEdit = await S.tool(ws, 'workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' }, { canWrite: true, taskId: 'w2' });
  assert.equal(staleEdit.ok, false);
  assert.match(staleEdit.error, /changed since you read it/);
  await S.tool(ws, 'workspace_read', { path: 'src/math.js' }, { taskId: 'w2' });
  const fresh = await S.tool(ws, 'workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' }, { canWrite: true, taskId: 'w2' });
  assert.equal(fresh.ok, true, fresh.error);
  await S.tool(ws, 'workspace_read', { path: 'README.md' });
  const mv = await S.tool(ws, 'workspace_move', { from: 'README.md', to: 'docs/README.md' }, { canWrite: true });
  assert.equal(mv.ok, true);
  await S.tool(ws, 'workspace_read', { path: 'scripts/lint.js' });
  const del = await S.tool(ws, 'workspace_delete', { path: 'scripts/lint.js' }, { canWrite: true });
  assert.equal(del.ok, true);
  const add = await S.tool(ws, 'workspace_write', { path: 'src/new.js', content: 'module.exports = 1;\n' }, { canWrite: true });
  assert.equal(add.ok, true);
  const d = S.diff(ws);
  const kinds = Object.fromEntries(d.changes.map(c => [c.path, c.kind]));
  assert.deepEqual(kinds, { 'README.md': 'deleted', 'docs/README.md': 'added', 'scripts/lint.js': 'deleted', 'src/math.js': 'edited', 'src/new.js': 'added' });
  assert.equal(d.totals.added, 2);
  assert.equal(d.totals.deleted, 2);
  // Restaging over changes is refused unless explicit.
  assert.equal(S.stage(ws, { kind: 'root', path: src }).ok, false);
});

rmSync(tmp, { recursive: true, force: true });
console.log(`v6.6.3 contained self-heal core (REAL execution): ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
