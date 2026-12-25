// v6.8.8.13 session 1 (A1) — LocAI Vault, the parts vault-sim.mjs does not reach (no Swift): the allowlist against what it copies, the
// launcher's client (its frame reader and each way it can fail), that no page can reach the app, and what the bundle may not hold.
// The stand-in (fixture-vault.mjs) and one server on this machine; made-up keys; no provider, no Keychain.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALIBABA_REGIONS } from '../alibaba-mediation.mjs';
import { capabilityFor } from './consent.mjs';
import { NATIVE_OPERATIONS } from './native-operations.mjs';
import { APP_NAMES, BACKGROUND_APPS } from './supervisor.mjs';
import { createVaultClient, vaultFrameReader } from './vault-client.mjs';
import { VAULT_ALIBABA_REGIONS, VAULT_OPERATIONS, VAULT_PROVIDERS, VAULT_WORKSPACE_RE, vaultHostAllowed } from './vault-rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..');
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');
const KEY = 'sk-made-up-0123456789abcdefWXYZ';
const B64 = Buffer.from(KEY).toString('base64').slice(0, 24);

/* ── the allowlist against its sources of truth ── */
test('Alibaba: the regions and the workspace pattern are the mediation\'s own', () => {
  assert.deepEqual([...VAULT_ALIBABA_REGIONS], [...ALIBABA_REGIONS]);
  const found = /^const WORKSPACE_RE = \/(.+)\/;$/m.exec(read('scripts', 'alibaba-mediation.mjs'));
  assert.ok(found, 'alibaba-mediation.mjs declares WORKSPACE_RE');
  assert.equal(VAULT_WORKSPACE_RE.source, found[1]); assert.equal(VAULT_WORKSPACE_RE.flags, '');
});

test('each static host list holds the host vite.config.ts proxies that provider to', () => {
  const vite = read('vite.config.ts');
  const targetOf = (path) => { const m = new RegExp(`'${path}': \\{\\s*target: '([^']+)'`).exec(vite); assert.ok(m, `PROXY_TABLE has ${path}`); return new URL(m[1]); };
  const ROUTES = { xai: '/v1', 'xai-mgmt': '/mgmt', openai: '/openai', anthropic: '/anthropic', kimi: '/kimi', deepseek: '/deepseek', zai: '/zai', gemini: '/gemini' };
  // the China hosts Ty's own endpoint choice may name; the dev proxy has one target each
  const ALSO = { kimi: ['api.moonshot.cn'], zai: ['open.bigmodel.cn'] };
  assert.deepEqual(Object.keys(VAULT_PROVIDERS).sort(), [...Object.keys(ROUTES), 'alibaba'].sort());
  for (const [id, path] of Object.entries(ROUTES)) {
    const to = targetOf(path);
    assert.equal(to.protocol, 'https:', id);
    assert.deepEqual([...VAULT_PROVIDERS[id].hosts], [to.hostname, ...(ALSO[id] ?? [])], id);
  }
  assert.deepEqual([...VAULT_PROVIDERS.alibaba.hosts], []);
  assert.equal(vaultHostAllowed('xai', targetOf('/mgmt').hostname), false, 'the management API never gets the inference key');
  assert.equal(vaultHostAllowed('xai-mgmt', targetOf('/v1').hostname), false, 'and the inference API never gets the management key');
});

/* ── the frame reader ── */
function reader(max = 1024) {
  const frames = [], bad = [];
  return { frames, bad, feed: vaultFrameReader(max, (f) => frames.push(f), (why) => bad.push(why)) };
}
test('vaultFrameReader: a frame split over chunks, several in one chunk, blank lines and non-objects', () => {
  const r = reader();
  for (const piece of ['{"a"', ':1', '}', '\n\n{"b":2}\n[1]\n7\nnull\n{"c":', '3}\n{"d":4}']) r.feed(Buffer.from(piece));
  assert.deepEqual(r.frames, [{ a: 1 }, { b: 2 }, { c: 3 }]);
  r.feed(Buffer.from('\n'));
  assert.deepEqual(r.frames.at(-1), { d: 4 }); assert.deepEqual(r.bad, []);
});
test('vaultFrameReader: a 20 MB frame in 64 KB pieces is read in under a second (time grows with the bytes, not their square)', () => {
  const line = Buffer.from(`${JSON.stringify({ body: 'a'.repeat(20 << 20) })}\n`), r = reader(48 << 20);
  const started = performance.now();
  for (let at = 0; at < line.length; at += 65536) r.feed(line.subarray(at, at + 65536));
  const ms = performance.now() - started;
  assert.equal(r.frames.length, 1); assert.equal(r.frames[0].body.length, 20 << 20);
  assert.ok(ms < 1000, `${Math.round(ms)} ms`);
});
test('vaultFrameReader: past the cap or not JSON ends it, once, and nothing after is read', () => {
  const big = reader(16);
  big.feed(Buffer.from('{"a":1}\n')); big.feed(Buffer.from('{"aaaaaaaaaaaa')); big.feed(Buffer.from('aaaa')); big.feed(Buffer.from('"}\n{"b":2}\n'));
  assert.deepEqual(big.frames, [{ a: 1 }]); assert.deepEqual(big.bad, ['frame-too-large']);
  const exact = reader(7); exact.feed(Buffer.from('{"a":1}\n')); assert.deepEqual(exact.frames, [{ a: 1 }], 'a frame of exactly the cap is read');
  const junk = reader();
  junk.feed(Buffer.from('not json\n{"b":2}\n')); junk.feed(Buffer.from('{"c":3}\n'));
  assert.deepEqual(junk.frames, []); assert.deepEqual(junk.bad, ['bad-frame']);
});

/* ── the client over the stand-in ── */
const tmps = [], clients = [];
const server = createServer((req, res) => { req.resume(); req.on('end', () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); }); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const upstream = `http://127.0.0.1:${server.address().port}`;
after(async () => { for (const c of clients) await c.stop(); server.closeAllConnections(); server.close(); for (const d of tmps) rmSync(d, { recursive: true, force: true }); });

/** A client over the stand-in. `behave(n)`: what the n-th child started does (0 first). What each child was started with is kept. */
function client({ behave = () => '', ...options } = {}) {
  const starts = [], logs = [], written = [];
  const launch = ({ stdio, env }) => {
    const how = behave(starts.length);
    const args = [join(HERE, 'fixture-vault.mjs'), '--stdio', '--upstream', upstream, ...(how ? ['--behave', how] : [])];
    const child = spawn(process.execPath, args, { stdio, env });
    const write = child.stdin.write.bind(child.stdin);
    child.stdin.write = (frame, ...rest) => { written.push(String(frame)); return write(frame, ...rest); };
    starts.push({ args, env, child });
    return child;
  };
  const vault = createVaultClient({ selfRoot: ROOT, launch, log: (m) => logs.push(m), ...options });
  clients.push(vault);
  return { vault, starts, logs, written };
}
async function refused(promise, code) {
  let error = null;
  try { await promise; } catch (e) { error = e; }
  assert.ok(error, `not refused: ${code}`);
  assert.equal(error.code, code, `${error.code}: ${error.message}`);
  const said = `${error.message}\n${error.stack}\n${JSON.stringify(error.receipt ?? {})}\n${JSON.stringify(error)}`;
  assert.ok(!said.includes(KEY) && !said.includes(B64), 'an error holds no key');
  return error;
}

for (const how of ['bad-token', 'old-protocol']) {
  test(`${how}: what answered is refused as unauthorized, the key is never written to it, and it is ended`, async () => {
    const { vault, starts, logs } = client({ behave: () => how });
    const made = vault.set('openai', KEY);
    await refused(made, 'unauthorized');
    assert.equal(vault.running(), null);
    await new Promise((r) => { if (starts[0].child.exitCode !== null || starts[0].child.signalCode) r(); else starts[0].child.once('exit', r); });
    assert.ok(!logs.join('\n').includes(KEY));
  });
}
test('no-pong: a silent app is ended as `silent`, and the next call starts a new one', async () => {
  // the stand-in never answers a ping; the first call is a provider that never answers, so only the heartbeat can end it
  const hang = createServer((req) => req.resume());
  await new Promise((r) => hang.listen(0, '127.0.0.1', r));
  const starts = [];
  const vault = createVaultClient({ selfRoot: ROOT, heartbeatMs: 20, silenceKillMs: 150, launch: ({ stdio, env }) => {
    const first = starts.length === 0;
    const child = spawn(process.execPath, [join(HERE, 'fixture-vault.mjs'), '--stdio', '--upstream', first ? `http://127.0.0.1:${hang.address().port}` : upstream, ...(first ? ['--behave', 'no-pong'] : [])], { stdio, env });
    starts.push(child); return child;
  } });
  clients.push(vault);
  try {
    await vault.set('openai', KEY);
    await refused(vault.proxy({ provider: 'openai', url: 'https://api.openai.com/v1/x' }), 'silent');
    assert.equal(vault.running(), null);
    assert.equal((await vault.status()).providers.openai.configured, false, 'a new stand-in: its memory is empty');
    assert.equal(starts.length, 2);
  } finally { hang.closeAllConnections(); hang.close(); }
});
test('an app that exits before it says what it can do is launch-failed (nothing was asked of it), and the next call starts another', async () => {
  let n = 0;
  const vault = createVaultClient({ selfRoot: ROOT, launch: ({ stdio, env }) => (n++ === 0
    ? spawn(process.execPath, ['-e', "process.stdin.once('data', () => process.exit(3))"], { stdio, env })
    : spawn(process.execPath, [join(HERE, 'fixture-vault.mjs'), '--stdio', '--upstream', upstream], { stdio, env })) });
  clients.push(vault);
  await refused(vault.set('openai', KEY), 'launch-failed');
  assert.equal(vault.running(), null);
  assert.equal((await vault.set('openai', KEY)).configured, true);
  assert.equal(n, 2);
});
test('exit-on-set: the call is rejected as broker-exited, names no key, and the next call works', async () => {
  const { vault, starts, logs } = client({ behave: (n) => (n === 0 ? 'exit-on-set' : '') });
  await refused(vault.set('openai', KEY), 'broker-exited');
  assert.deepEqual(await vault.set('openai', KEY), { provider: 'openai', configured: true, last4: 'WXYZ', fixture: true });
  assert.equal(starts.length, 2);
  assert.ok(!logs.join('\n').includes(KEY));
});
test('keychain-refused: said as keychain, for a save and a removal, and nothing is kept', async () => {
  const { vault } = client({ behave: () => 'keychain-refused' });
  const e = await refused(vault.set('openai', KEY), 'keychain');
  assert.equal(e.receipt.resultClass, 'error');
  await refused(vault.remove('openai'), 'keychain');
  assert.equal((await vault.status()).providers.openai.configured, false);
});
test('ad-hoc: status says how it is signed', async () => {
  const { vault } = client({ behave: () => 'ad-hoc' });
  assert.equal((await vault.status()).signingMode, 'ad-hoc');
});
test('the child is given no token and no key, on its command line or in its environment', async () => {
  const before = process.env.MADE_UP_PROVIDER_KEY;
  process.env.MADE_UP_PROVIDER_KEY = KEY;
  try {
    const { vault, starts, written } = client();
    await vault.set('openai', KEY);
    const token = JSON.parse(written[0]).token;   // the launch token is the first frame down the pipe
    assert.match(token, /^[0-9a-f]{64}$/);
    const { args, env } = starts[0];
    assert.deepEqual(Object.keys(env).filter((k) => !['PATH', 'HOME', 'TMPDIR', 'USER', 'LANG'].includes(k)), []);
    const given = JSON.stringify([args, env]);
    assert.ok(!given.includes(KEY) && !given.includes(B64));
    assert.ok(!given.includes(token), 'no launch token');
  } finally { if (before === undefined) delete process.env.MADE_UP_PROVIDER_KEY; else process.env.MADE_UP_PROVIDER_KEY = before; }
});
test('no log line, receipt or running() holds the key, whether a call works or fails', async () => {
  const { vault, logs } = client();
  await vault.set('openai', KEY);
  const done = await vault.proxy({ provider: 'openai', url: 'https://api.openai.com/v1/models' });
  assert.equal(done.status, 200);
  await refused(vault.proxy({ provider: 'openai', url: 'https://evil.example/' }), 'host-not-allowed');
  const said = JSON.stringify([logs, done.receipt, vault.running()]);
  assert.ok(!said.includes(KEY) && !said.includes(B64));
});
test('not built on a Mac, and any other platform, are said as such', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'locai-vault-none-')); tmps.push(empty);
  const mac = createVaultClient({ selfRoot: empty, platform: 'darwin' }), other = createVaultClient({ selfRoot: empty, platform: 'linux' });
  clients.push(mac, other);
  assert.match((await refused(mac.status(), 'not-built')).message, /LocAI Vault\.app has not been built yet/);
  await refused(other.set('openai', KEY), 'unsupported-platform');
  assert.equal(mac.running(), null); assert.equal(other.running(), null);
});
test('after stop() a call is refused and nothing is started again', async () => {
  const { vault, starts } = client();
  await vault.start();
  const gone = new Promise((r) => starts[0].child.once('exit', r));
  await vault.stop(); await gone;
  await refused(vault.status(), 'stopped');
  assert.equal(starts.length, 1);
});
test('a caller\'s bad arguments never start the app', async () => {
  const { vault, starts } = client();
  await refused(vault.set('nobody', KEY), 'unknown-provider');
  await refused(vault.set('constructor', KEY), 'unknown-provider');
  await refused(vault.set('openai', `${KEY} two words`), 'invalid-key');
  await refused(vault.remove('nobody'), 'unknown-provider');
  await refused(vault.proxy({ provider: 'openai', url: 'https://evil.example/' }), 'host-not-allowed');
  await refused(vault.proxy({ provider: 'openai', url: 'http://api.openai.com/' }), 'https-only');
  await refused(vault.proxy({ provider: 'openai', url: 'https://api.openai.com/', method: 'CONNECT' }), 'method-not-allowed');
  await refused(vault.proxy({ provider: 'openai', url: 'https://api.openai.com/', body: 'on a GET' }), 'invalid-body');
  assert.equal(starts.length, 0);
  assert.equal(vault.running(), null);
});

test('v6.8.8.13 s3: xAI\'s two keys are two slots, and each call carries its own key to its own host only', async () => {
  const seen = [];
  const both = createServer((req, res) => { seen.push([req.headers['x-vault-host'], req.headers.authorization]); req.resume(); req.on('end', () => { res.writeHead(200); res.end('{}'); }); });
  await new Promise((r) => both.listen(0, '127.0.0.1', r));
  const vault = createVaultClient({ selfRoot: ROOT, launch: ({ stdio, env }) => spawn(process.execPath, [join(HERE, 'fixture-vault.mjs'), '--stdio', '--upstream', `http://127.0.0.1:${both.address().port}`], { stdio, env }) });
  clients.push(vault);
  try {
    const mgmt = 'xai-mgmt-made-up-0123456789MGMT';
    await vault.set('xai', KEY);
    await refused(vault.proxy({ provider: 'xai-mgmt', url: 'https://management-api.x.ai/auth/teams' }), 'no-key');
    assert.deepEqual(await vault.set('xai-mgmt', mgmt), { provider: 'xai-mgmt', configured: true, last4: 'MGMT', fixture: true });
    assert.equal((await vault.proxy({ provider: 'xai-mgmt', url: 'https://management-api.x.ai/auth/teams' })).status, 200);
    assert.equal((await vault.proxy({ provider: 'xai', url: 'https://api.x.ai/v1/models' })).status, 200);
    await refused(vault.proxy({ provider: 'xai-mgmt', url: 'https://api.x.ai/v1/models' }), 'host-not-allowed');
    await refused(vault.proxy({ provider: 'xai', url: 'https://management-api.x.ai/auth/teams' }), 'host-not-allowed');
    assert.deepEqual(seen, [['management-api.x.ai', `Bearer ${mgmt}`], ['api.x.ai', `Bearer ${KEY}`]]);
  } finally { both.closeAllConnections(); both.close(); }
});

/* ── no page reaches it ── */
test('the ledger refuses every vault operation, and the supervisor does not hold the app', () => {
  assert.deepEqual([...NATIVE_OPERATIONS.vault], [...VAULT_OPERATIONS]);
  for (const op of VAULT_OPERATIONS) {
    assert.deepEqual(capabilityFor('vault', op, {}), { refuse: 'LocAI Vault answers the launcher only, never a page.' }, `vault.${op}`);
  }
  for (const op of ['read', 'get', '']) assert.ok(capabilityFor('vault', op, {})?.refuse, `vault.${op}`);
  assert.ok(!APP_NAMES.includes('vault'), '/tai/native/invoke has no app to send it to');
  assert.ok(!BACKGROUND_APPS.includes('vault'));
});

/* ── what the bundle holds ── */
test('Info.plist: a background app that asks for no permission', () => {
  const plist = read('scripts', 'tai-native', 'Vault', 'Info.plist');
  assert.match(plist, /<key>CFBundleIdentifier<\/key><string>local\.locai\.vault<\/string>/);
  assert.match(plist, /<key>LSUIElement<\/key><true\/>/);
  const keys = [...plist.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1]);
  assert.deepEqual(keys.filter((k) => /UsageDescription/.test(k)), []);
});
test('Vault/*.swift: no clipboard, capture, Accessibility, script or socket; main.swift serves its pipes only', () => {
  const dir = join(HERE, 'Vault'), files = readdirSync(dir).filter((f) => f.endsWith('.swift'));
  assert.ok(files.length >= 5);
  for (const f of files) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /NSPasteboard|AVCapture|AXUIElement|NSAppleScript|socket\(|listen\(|NWListener/, f);
  const main = readFileSync(join(dir, 'main.swift'), 'utf8');
  assert.match(main, /runPiped\(maxFrame: VAULT_MAX_FRAME\)/);
  assert.doesNotMatch(main, /--socket|\.run\(\)/);
});
