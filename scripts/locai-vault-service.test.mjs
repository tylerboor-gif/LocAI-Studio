// v6.8.8.13 session 3, Gate B1: the launcher's routes to LocAI Vault (scripts/locai-vault-service.mjs).
// REAL: the routes, the launcher's guard and body reader, the vault client, the frames and the rules (vault-rules.mjs); in the last tests
//       the launcher's own services (createLocalServices) with TIA's store for Zero-egress.
// STAND-IN: LocAI Vault.app is fixture-vault.mjs (keys in its memory); every provider is one server on this machine. Made-up keys only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVaultService, vaultNeverSent } from './locai-vault-service.mjs';
import { createLocalServices, guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { APPS, bundlePath } from './tai-native/build.mjs';
import { vaultMark } from './tai-native/vault-mark.mjs';
import { VAULT_PROBLEMS, VAULT_PROVIDERS, VAULT_PROVIDER_IDS } from './tai-native/vault-rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..');
const keyOf = (id) => `sk-made-up-${id}-0123456789-Z${id.slice(0, 1)}9q`;
const ALL_KEYS = VAULT_PROVIDER_IDS.map(keyOf);
const hostOf = (id) => (id === 'alibaba' ? 'ws1.ap-southeast-1.maas.aliyuncs.com' : VAULT_PROVIDERS[id].hosts[0]);
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const b64 = (s) => Buffer.from(s).toString('base64');
const later = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };

/* Everything the page got and everything logged: searched for a key at the end. */
const seen = [], logs = [];
const tmps = [], closers = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'locai-vault-svc-')); tmps.push(d); return d; };
after(async () => { for (const c of closers.reverse()) await c(); for (const d of tmps) rmSync(d, { recursive: true, force: true }); });

/* ── the providers, as one server ── */
const got = [];
let hold = null;   // what the slow stream waits for between pieces
let hung = null;   // { opened, closed } of the call that never answers
const upstream = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    const body = Buffer.concat(chunks), key = String(req.headers.authorization ?? req.headers['x-api-key'] ?? req.headers['x-goog-api-key'] ?? '').replace(/^Bearer /, '');
    got.push({ method: req.method, path: req.url, host: req.headers['x-vault-host'], headers: req.headers, key, body });
    const path = req.url.split('?')[0];
    if (path === '/slow') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'strict-transport-security': 'max-age=1', 'alt-svc': 'h3=":443"', 'set-cookie': 'a=1', 'x-request-id': 'r-slow' });
      res.write('data: {"n":1}\n\n');
      await hold.promise;
      res.end('data: [DONE]\n\n');
    } else if (path === '/429' || path === '/401') {
      res.writeHead(Number(path.slice(1)), { 'content-type': 'application/json', 'x-request-id': 'r-no', 'retry-after': '7' }); res.end(`{"error":"provider says ${path.slice(1)}"}`);
    } else if (path === '/echo') {
      res.writeHead(200, { 'content-type': 'text/plain', 'x-echo': key });
      res.write(`you sent ${key.slice(0, 9)}`); setTimeout(() => res.end(`${key.slice(9)} and again ${key}`), 5);
    } else if (path === '/die') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"n":1}\n\n', () => setTimeout(() => res.destroy(), 20));
    } else if (path === '/hang') {
      res.on('close', () => hung.closed.resolve());
      res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: {"n":1}\n\n'); hung.opened.resolve();
    } else if (path === '/v1/realtime/client_secrets') {
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ value: 'made-up-client-secret', expires_at: 9_999_999_999 }));
    } else if (path === '/v1beta/auth_tokens') {
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ name: 'auth_tokens/made-up' }));
    } else { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); }
  });
});
await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
const UP = `http://127.0.0.1:${upstream.address().port}`;
closers.push(async () => { upstream.closeAllConnections(); await new Promise((r) => upstream.close(r)); });

/* ── the routes on a server of their own ── */
const jsonOf = (res) => (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
async function serve(handle) {
  const server = createServer(async (req, res) => { const json = jsonOf(res); if (!(await handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  closers.push(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (path, body, o = {}) => {
    const r = await fetch(`${base}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: o.headers ?? H, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
    const text = await r.text();
    seen.push(text, JSON.stringify([...r.headers]));
    let parsed = null; try { parsed = JSON.parse(text); } catch { /* not JSON */ }
    return { status: r.status, headers: r.headers, text, body: parsed, said: r.headers.get('x-locai-vault') };
  };
  return { base, call };
}
async function vaultOn({ behave, egress, env = {}, ...o } = {}) {
  const vars = { LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: UP, ...(behave ? { LOCAI_VAULT_BEHAVE: behave } : {}), ...env };
  const service = createVaultService({ selfRoot: ROOT, envValue: (k) => vars[k], platform: 'linux', guardRequest, readBoundedJson, log: (m) => logs.push(m), ...(egress ? { egress } : {}), ...o });
  closers.push(async () => service.shutdown());
  return { service, ...(await serve(service.handle)) };
}
const through = (provider, path, extra = {}) => ({ provider, method: 'GET', url: `https://${hostOf(provider)}${path}`, headers: {}, ...extra });

const main = await vaultOn();

test('status: what LocAI Vault has, never a key', async () => {
  const empty = await main.call('/vault/status');
  assert.equal(empty.status, 200);
  assert.deepEqual([empty.body.available, empty.body.mode, empty.body.signingMode, empty.body.selfSigned], [true, 'fixture', 'self-signed', true]);
  assert.deepEqual(Object.keys(empty.body.providers).sort(), [...VAULT_PROVIDER_IDS].sort());
  assert.ok(Object.values(empty.body.providers).every((p) => p.configured === false && p.last4 === null));
});

test('set: answers provider, configured and last4 only; refuses a mark, a bad key and an unknown provider', async () => {
  const r = await main.call('/vault/set', { provider: 'openai', key: keyOf('openai') });
  assert.deepEqual([r.status, r.body], [200, { provider: 'openai', configured: true, last4: keyOf('openai').slice(-4) }]);
  const mark = await main.call('/vault/set', { provider: 'openai', key: vaultMark('openai') });
  assert.deepEqual([mark.status, mark.body.code], [422, 'a-mark']);
  const bad = await main.call('/vault/set', { provider: 'openai', key: 'two\nlines of key' });
  assert.deepEqual([bad.status, bad.body.code], [422, 'invalid-key']);
  const nobody = await main.call('/vault/set', { provider: 'nobody', key: keyOf('openai') });
  assert.deepEqual([nobody.status, nobody.body.code], [422, 'unknown-provider']);
  assert.equal((await main.call('/vault/status')).body.providers.openai.last4, keyOf('openai').slice(-4), 'the refused ones changed nothing');
});

test('delete: removes it, and says so', async () => {
  await main.call('/vault/set', { provider: 'kimi', key: keyOf('kimi') });
  assert.deepEqual((await main.call('/vault/delete', { provider: 'kimi' })).body, { provider: 'kimi', configured: false });
  assert.equal((await main.call('/vault/status')).body.providers.kimi.configured, false);
  assert.equal((await main.call('/vault/delete', { provider: 'nobody' })).status, 422);
});

test('proxy, whole: the request arrives with the Keychain’s key and none of the caller’s credentials', async () => {
  got.length = 0;
  const body = Buffer.from([0, 255, 1, 254, 10, 13, 0]);
  const r = await main.call('/vault/proxy', { provider: 'openai', method: 'POST', url: 'https://api.openai.com/v1/things?x=1', bodyBase64: body.toString('base64'),
    headers: { authorization: 'Bearer somebody-elses', 'x-api-key': 'somebody-elses', 'x-goog-api-key': 'somebody-elses', 'api-key': 'somebody-elses', cookie: 's=1', 'x-kept': 'yes' } });
  assert.deepEqual([r.status, r.said, r.text], [200, 'answered', '{"ok":true}']);
  const up = got.at(-1);
  assert.deepEqual([up.method, up.path, up.host, up.key], ['POST', '/v1/things?x=1', 'api.openai.com', keyOf('openai')]);
  assert.equal(up.headers['x-kept'], 'yes');
  for (const name of ['x-api-key', 'x-goog-api-key', 'api-key', 'cookie']) assert.equal(up.headers[name], undefined, name);
  assert.ok(up.body.equals(body), 'bytes as sent');
});

test('proxy, streamed: the pieces come as they are sent, with the provider’s status and headers but not those about its own address', async () => {
  hold = later();
  const r = await fetch(`${main.base}/vault/proxy`, { method: 'POST', headers: H, body: JSON.stringify(through('openai', '/slow', { stream: true })) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-locai-vault'), 'answered');
  assert.equal(r.headers.get('content-type'), 'text/event-stream');
  assert.equal(r.headers.get('x-request-id'), 'r-slow');
  for (const name of ['strict-transport-security', 'alt-svc', 'set-cookie']) assert.equal(r.headers.get(name), null, name);
  const reader = r.body.getReader(), first = new TextDecoder().decode((await reader.read()).value);
  assert.equal(first, 'data: {"n":1}\n\n', 'the first piece is here while the provider has not finished');
  hold.resolve();
  let rest = '';
  for (;;) { const { done, value } = await reader.read(); if (done) break; rest += new TextDecoder().decode(value); }
  assert.equal(rest, 'data: [DONE]\n\n');
  seen.push(first, rest, JSON.stringify([...r.headers]));
});

test('the provider’s own 429 and 401 pass as answered; a refusal made here says refused', async () => {
  for (const status of [429, 401]) for (const stream of [false, true]) {
    const r = await main.call('/vault/proxy', through('openai', `/${status}`, { stream }));
    assert.deepEqual([r.status, r.said, r.body.error, r.headers.get('retry-after')], [status, 'answered', `provider says ${status}`, '7']);
  }
  const no = await main.call('/vault/proxy', through('deepseek', '/x'));
  assert.deepEqual([no.status, no.said, no.body.code], [404, 'refused', 'no-key']);
  const bad = await main.call('/vault/proxy', { provider: 'openai', url: 'http://api.openai.com/x' });
  assert.deepEqual([bad.status, bad.said, bad.body.code], [422, 'refused', 'https-only']);
});

test('each provider’s key goes to its own hosts only; xai and xai-mgmt never cross', async () => {
  const v = await vaultOn();
  for (const id of VAULT_PROVIDER_IDS) assert.equal((await v.call('/vault/set', { provider: id, key: keyOf(id) })).status, 200, id);
  for (const id of VAULT_PROVIDER_IDS) {
    got.length = 0;
    assert.equal((await v.call('/vault/proxy', through(id, '/x'))).status, 200, id);
    assert.deepEqual(got.map((g) => [g.host, g.key]), [[hostOf(id), keyOf(id)]], id);
    for (const other of VAULT_PROVIDER_IDS.filter((o) => o !== id)) {
      got.length = 0;
      const r = await v.call('/vault/proxy', { provider: id, url: `https://${hostOf(other)}/x`, headers: {} });
      assert.deepEqual([r.status, r.body.code, got.length], [403, 'host-not-allowed', 0], `${id} to ${other}`);
    }
  }
  assert.equal((await v.call('/vault/proxy', { provider: 'xai', url: 'https://management-api.x.ai/auth', headers: {} })).status, 403);
  assert.equal((await v.call('/vault/proxy', { provider: 'xai-mgmt', url: 'https://api.x.ai/v1/models', headers: {} })).status, 403);

  /* self-test with all nine places taken: none is used, none is touched */
  const before = (await v.call('/vault/status')).body.providers;
  got.length = 0;
  const t = await v.call('/vault/self-test', {});
  assert.deepEqual([t.status, t.body.ok, t.body.tried, got.length], [200, true, false, 0]);
  assert.deepEqual((await v.call('/vault/status')).body.providers, before);
});

test('self-test: a made-up key in a free place, removed again; no provider is called and no saved key changes', async () => {
  const before = (await main.call('/vault/status')).body.providers;
  got.length = 0;
  const t = await main.call('/vault/self-test', {});
  assert.deepEqual([t.status, t.body.ok, t.body.tried, t.body.signingMode, got.length], [200, true, true, 'self-signed', 0]);
  assert.deepEqual((await main.call('/vault/status')).body.providers, before);
});

test('a key the provider echoes is cut out of the headers and the body, also when it is split across pieces', async () => {
  for (const stream of [false, true]) {
    const r = await main.call('/vault/proxy', through('openai', '/echo', { stream }));
    assert.equal(r.status, 200);
    assert.ok(!r.text.includes(keyOf('openai')), r.text);
    assert.equal(r.text, 'you sent [key removed by LocAI Vault] and again [key removed by LocAI Vault]');
    assert.equal(r.headers.get('x-echo'), '[key removed by LocAI Vault]');
  }
});

test('a closed page ends the call to the provider', async () => {
  hung = { opened: later(), closed: later() };
  const stop = new AbortController();
  const r = await fetch(`${main.base}/vault/proxy`, { method: 'POST', headers: H, signal: stop.signal, body: JSON.stringify(through('openai', '/hang', { stream: true })) });
  await r.body.getReader().read();
  stop.abort();
  await hung.closed.promise;   // the provider saw its call closed; without the abort this never resolves
});

test('a provider that dies mid-stream does not end as a whole answer', async () => {
  const r = await fetch(`${main.base}/vault/proxy`, { method: 'POST', headers: H, body: JSON.stringify(through('openai', '/die', { stream: true })) });
  let text = '';
  await assert.rejects(async () => { for await (const piece of r.body) text += new TextDecoder().decode(piece); }, 'the stream is cut off, not finished');
  assert.equal(text, 'data: {"n":1}\n\n');
});

test('guard: no client header, a foreign origin, GET on a POST route, an oversized or unreadable body', async () => {
  got.length = 0;
  const set = { provider: 'zai', key: keyOf('zai') };
  for (const [path, body] of [['/vault/status'], ['/vault/set', set], ['/vault/delete', { provider: 'openai' }], ['/vault/proxy', through('openai', '/x')], ['/vault/self-test', {}]]) {
    assert.equal((await main.call(path, body, { headers: { 'Content-Type': 'application/json' } })).status, 403, path);
    assert.equal((await main.call(path, body, { headers: { ...H, Origin: 'https://evil.example' } })).status, 403, path);
  }
  for (const op of ['set', 'delete', 'proxy', 'self-test']) assert.equal((await main.call(`/vault/${op}`)).status, 404, `GET ${op}`);
  assert.equal((await main.call('/vault/nothing', {})).status, 404);
  assert.equal((await main.call('/vault/set', { ...set, pad: 'a'.repeat(20 * 1024) })).status, 413);
  assert.equal((await main.call('/vault/set', '{not json')).status, 400);
  assert.equal((await main.call('/vault/proxy', `"${'a'.repeat(49 * 1024 * 1024)}"`)).status, 413);
  const s = (await main.call('/vault/status')).body.providers;
  assert.deepEqual([s.zai.configured, s.openai.configured, got.length], [false, true, 0], 'nothing was done');
});

test('off macOS status says unavailable and why, and never “not configured”; ad-hoc says it is not self-signed', async () => {
  const linux = await vaultOn({ env: { LOCAI_VAULT_FIXTURE: undefined } });
  const s = (await linux.call('/vault/status')).body;
  assert.deepEqual([s.available, s.code, s.selfSigned, s.providers], [false, 'unsupported-platform', false, {}]);
  assert.match(s.reason, /only on a Mac/);
  const adhoc = (await (await vaultOn({ behave: 'ad-hoc' })).call('/vault/status')).body;
  assert.deepEqual([adhoc.available, adhoc.signingMode, adhoc.selfSigned], [true, 'ad-hoc', false]);
});

test('not built yet: status says so, and a call waits for the build', async () => {
  const selfRoot = tmp();
  let state = 'stale', asked = 0;
  const v = await vaultOn({ env: { LOCAI_VAULT_FIXTURE: undefined }, platform: 'darwin', selfRoot, fresh: () => { asked++; return state; }, waitMs: 5000 });
  const s = (await v.call('/vault/status')).body;
  assert.deepEqual([s.available, s.code, s.providers], [false, 'not-built', {}]);
  /* The build finishes: the app is there, here a script that runs the stand-in. */
  const exe = join(bundlePath(selfRoot, 'vault'), 'Contents', 'MacOS', APPS.vault.exe);
  const before = asked, call = v.call('/vault/proxy', through('openai', '/x'));
  while (asked < before + 2) await new Promise((r) => setTimeout(r, 20));
  mkdirSync(dirname(exe), { recursive: true });
  writeFileSync(exe, `#!/bin/sh\nexec "${process.execPath}" "${join(HERE, 'tai-native', 'fixture-vault.mjs')}" --stdio\n`); chmodSync(exe, 0o755);
  state = 'fresh';
  const r = await call;
  assert.deepEqual([r.status, r.body.code], [404, 'no-key'], 'it reached LocAI Vault once built');
});

test('Zero-egress is asked first: nothing reaches the provider and LocAI Vault is not asked, also when the setting cannot be read', async () => {
  for (const [egress, words] of [[async () => 'Zero-egress is on.', /Zero-egress is on/], [async () => { throw new Error('damaged'); }, /could not be read/]]) {
    let asked = 0;
    const v = await vaultOn({ egress, client: { proxy: async () => { asked++; return { status: 200, headers: {}, body: Buffer.alloc(0) }; }, status: async () => ({}), stop: async () => {} } });
    got.length = 0;
    for (const stream of [false, true]) {
      const r = await v.call('/vault/proxy', through('openai', '/x', { stream }));
      assert.deepEqual([r.status, r.said, r.body.code], [403, 'refused', 'ZERO_EGRESS']);
      assert.match(r.body.error, words);
    }
    await assert.rejects(v.service.wrap(async () => { throw new Error('sent as it is'); })('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${vaultMark('openai')}` } }), (e) => e.code === 'ZERO_EGRESS');
    assert.deepEqual([asked, got.length], [0, 0]);
  }
});

test('wrap: a marked request goes through LocAI Vault, an unmarked one is sent as it is', async () => {
  const sent = [];
  const send = main.service.wrap(async (...a) => { sent.push(a); return new Response('plain'); });
  const init = { method: 'POST', headers: { Authorization: 'Bearer a-real-looking-key' }, body: '{}' };
  assert.equal(await (await send('https://api.openai.com/v1/x', init)).text(), 'plain');
  assert.equal(sent[0][1], init, 'the very same arguments');
  got.length = 0;
  const r = await send('https://api.openai.com/v1/x', { method: 'POST', headers: { Authorization: `Bearer ${vaultMark('openai')}` }, body: '{"a":1}' });
  assert.deepEqual([r.status, await r.json(), sent.length, got[0].key, String(got[0].body)], [200, { ok: true }, 1, keyOf('openai'), '{"a":1}']);
});

/* ── the launcher as it is wired ── */
const CLOUD = 'locai:tai:cloud-lanes:v1';
async function launcher(prefs) {
  const store = tmp(), plain = [];
  if (prefs != null) writeFileSync(join(store, 'prefs.json'), prefs);
  const env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_STORE_DIR: store, LOCAI_TAI_VOICE_PREVIEWS_DIR: tmp(), LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: UP };
  const local = createLocalServices({ selfRoot: ROOT, envValue: (k) => env[k], platform: 'linux', fetchImpl: async (url) => { plain.push(String(url)); return Response.json({}); }, log: (m) => logs.push(m) });
  await local.taiReady;
  closers.push(async () => { await local.tai.native.shutdown(); local.shutdown(); });
  return { plain, ...(await serve(local.handle)) };
}
const GEMINI = { purpose: 'tai-gemini-live', profileId: 'gemini-live-free', tier: 'free', apiKey: vaultMark('gemini'), audioEgressConsent: true, persona: 'TIA', capMs: 60_000 };

test('the launcher’s own calls: a Gemini Live token and an xAI client secret with a mark for the key', async () => {
  const l = await launcher(null);
  for (const id of ['gemini', 'xai']) assert.equal((await l.call('/vault/set', { provider: id, key: keyOf(id) })).status, 200);
  got.length = 0;
  const g = await l.call('/tai/gemini/auth-token', GEMINI);
  assert.deepEqual([g.status, g.body.value], [200, 'auth_tokens/made-up']);
  const x = await l.call('/tai/xai/client-secret', { purpose: 'tai-live-session', apiKey: vaultMark('xai') });
  assert.deepEqual([x.status, x.body.value], [200, 'made-up-client-secret']);
  assert.deepEqual(got.map((c) => [c.host, c.key]), [['generativelanguage.googleapis.com', keyOf('gemini')], ['api.x.ai', keyOf('xai')]]);
  assert.deepEqual(l.plain, [], 'neither went out any other way');
});

test('a damaged settings file closes the proxy', async () => {
  const l = await launcher('{ not json');
  got.length = 0;
  const r = await l.call('/vault/proxy', through('openai', '/x'));
  assert.deepEqual([r.status, r.said, r.body.code, got.length], [403, 'refused', 'ZERO_EGRESS', 0]);
});

test('his switch, turned on while running, closes the proxy', async () => {
  const l = await launcher(null);
  await l.call('/vault/set', { provider: 'openai', key: keyOf('openai') });
  assert.equal((await l.call('/vault/proxy', through('openai', '/x'))).status, 200);
  assert.equal((await l.call('/tai/store/prefs/set', { key: CLOUD, value: JSON.stringify({ zeroEgress: true }) })).status, 200);
  got.length = 0;
  assert.equal((await l.call('/vault/proxy', through('openai', '/x'))).body.code, 'ZERO_EGRESS');
  assert.equal(got.length, 0);
});

/* ── sources changed under a LocAI Vault on disk ── */
/** A service that reads the app's state from `how.now`, with the app on disk as a script that runs the stand-in. */
async function onDisk({ now = 'fresh', waitMs = 250, egress, asked = () => {}, upstream = false } = {}) {
  const selfRoot = tmp(), how = { now, asked: 0 };
  const exe = join(bundlePath(selfRoot, 'vault'), 'Contents', 'MacOS', APPS.vault.exe);
  mkdirSync(dirname(exe), { recursive: true });
  const pids = join(selfRoot, 'pids');   // each start of the app says who it is (`exec` keeps the number)
  writeFileSync(exe, `#!/bin/sh\necho $$ >> "${pids}"\nexec "${process.execPath}" "${join(HERE, 'tai-native', 'fixture-vault.mjs')}" --stdio${upstream ? ` --upstream ${UP}` : ''}\n`); chmodSync(exe, 0o755);
  how.pids = () => readFileSync(pids, 'utf8').trim().split('\n').map(Number);
  const v = await vaultOn({ env: { LOCAI_VAULT_FIXTURE: undefined }, platform: 'darwin', selfRoot, waitMs, ...(egress ? { egress } : {}), fresh: () => { how.asked++; asked(how); return how.now; } });
  return { ...v, how };
}

test('a LocAI Vault that is running is used although the sources on disk changed since', async () => {
  const v = await onDisk({ waitMs: 60_000 });
  assert.equal((await v.call('/vault/set', { provider: 'openai', key: keyOf('openai') })).status, 200);
  v.how.now = 'stale';
  const s = (await v.call('/vault/status')).body;
  assert.deepEqual([s.available, s.providers.openai.last4], [true, keyOf('openai').slice(-4)], 'at once, with the keys it holds');
  assert.equal((await v.call('/vault/proxy', through('openai', '/x'))).body.code, 'network', 'the call went to it (this one has no provider server)');
});

test('the same with a client handed in: running() answers for it', async () => {
  let running = null, asked = 0;
  const client = { running: () => running, status: async () => ({ signingMode: 'self-signed', providers: {} }), stop: async () => {} };
  const v = await vaultOn({ env: { LOCAI_VAULT_FIXTURE: undefined }, platform: 'darwin', client, fresh: () => { asked++; return 'stale'; }, waitMs: 60_000 });
  assert.equal((await v.call('/vault/status')).body.code, 'not-built');
  assert.equal(asked, 1);
  running = { pid: 1 };
  assert.equal((await v.call('/vault/status')).body.available, true);
});

test('one whose sources changed and that no build replaced is used after the wait, and status answers too', async () => {
  const v = await onDisk({ now: 'stale', waitMs: 250 });
  assert.equal((await v.call('/vault/status')).body.code, 'not-built', 'before the wait: a new one may be coming');
  const at = Date.now();
  assert.equal((await v.call('/vault/set', { provider: 'openai', key: keyOf('openai') })).status, 200);
  assert.ok(Date.now() - at >= 150, 'it waited for the builder first');
  assert.equal((await v.call('/vault/status')).body.available, true);
  const only = await onDisk({ now: 'stale', waitMs: 100 });
  assert.equal((await only.call('/vault/status')).body.available, false);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal((await only.call('/vault/status')).body.available, true, 'status alone comes round, with no call in between');
});

test('an old LocAI Vault that was started for want of a new one is replaced once the new one is there, never under a call', async () => {
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const v = await onDisk({ now: 'stale', waitMs: 100, upstream: true });
  assert.equal((await v.call('/vault/set', { provider: 'openai', key: keyOf('openai') })).status, 200);   // on the old one, after the wait
  hold = later();
  const r = await fetch(`${v.base}/vault/proxy`, { method: 'POST', headers: H, body: JSON.stringify(through('openai', '/slow', { stream: true })) });
  const reader = r.body.getReader();
  await reader.read();
  v.how.now = 'fresh';   // the build finished while a reply is streaming
  assert.equal((await v.call('/vault/status')).body.providers.openai.configured, true, 'still the one the call is on (it alone has this key)');
  assert.equal(v.how.pids().length, 1);
  hold.resolve();
  let rest = '';
  for (;;) { const { done, value } = await reader.read(); if (done) break; rest += new TextDecoder().decode(value); }
  assert.equal(rest, 'data: [DONE]\n\n', 'that call finishes on it');
  assert.equal((await v.call('/vault/status')).body.providers.openai.configured, false, 'now the new one answers (the stand-in’s keys are its own)');
  const [old, next, ...more] = v.how.pids();
  assert.ok(next && !more.length, 'one new start');
  while (alive(old)) await new Promise((done) => setTimeout(done, 20));
  assert.ok(alive(next));
});

test('a LocAI Vault that is not there stays not built', async () => {
  const v = await onDisk({ now: 'missing', waitMs: 100 });
  const no = await v.call('/vault/set', { provider: 'openai', key: keyOf('openai') });
  assert.deepEqual([no.status, no.body.code], [503, 'not-built']);
  assert.equal((await v.call('/vault/status')).body.code, 'not-built');
  const p = await v.call('/vault/proxy', through('openai', '/x'));
  assert.deepEqual([p.body.code, p.body.requestSent], ['not-built', false]);
});

/* ── whether a failed call can have reached the provider ── */
const MAYBE = ['network', 'redirect-to-another-host', 'response-too-large', 'cancelled', 'stopped', 'broker-exited', 'silent', 'bad-frame', 'frame-too-large', 'error', 'deadline'];
const NEVER = [...Object.keys(VAULT_PROBLEMS).filter((c) => !['network', 'redirect-to-another-host', 'response-too-large'].includes(c)), 'not-built', 'busy', 'launch-timeout', 'launch-failed'];

test('vaultNeverSent, and the proxy’s refusal says requestSent by it', async () => {
  let thrown;
  const v = await vaultOn({ client: { proxy: async () => { throw thrown; }, status: async () => ({}), stop: async () => {} } });
  /* [code, can it have reached the provider, LocAI Vault’s receipt] */
  const net = (number, ms) => ({ ms, diagnostics: { code: number } });
  const cases = [...NEVER.map((c) => [c, false]), ...MAYBE.map((c) => [c, true]),
    ...[-1003, -1004, -1006].flatMap((n) => [['network', false, net(n, 5)], ['network', false, net(n, 90_000)]]),
    ...[-1009, -1018, -1020].flatMap((n) => [['network', false, net(n, 2999)], ['network', true, net(n, 3000)], ['network', true, { diagnostics: { code: n } }]]),
    ['network', true, net(-1005, 5)],
    /* an address refused with a receipt is a redirect LocAI Vault would not follow: the provider had the call */
    ...['invalid-url', 'https-only', 'credentials-in-url', 'port-not-allowed'].map((c) => [c, true, { ms: 5 }]),
    ['host-not-allowed', false, { ms: 5 }], ['no-key', false, { ms: 5 }]];
  for (const [code, sent, receipt] of cases) {
    thrown = Object.assign(new Error('x'), { code, ...(receipt ? { receipt } : {}) });
    const what = `${code} ${JSON.stringify(receipt ?? '')}`;
    assert.equal(vaultNeverSent(thrown), !sent, what);
    const r = await v.call('/vault/proxy', through('openai', '/x'));
    assert.deepEqual([r.said, r.body.code, r.body.requestSent], ['refused', code, sent], what);
  }
});

test('wrap: what is known not to have been sent carries requestSent false, the rest does not', async () => {
  let thrown;
  const v = await vaultOn({ client: { proxy: async () => { throw thrown; }, status: async () => ({}), stop: async () => {} } });
  const send = v.service.wrap(async () => { throw new Error('sent as it is'); });
  for (const [code, sent] of [['no-key', false], ['not-built', false], ['network', true], ['broker-exited', true]]) {
    thrown = Object.assign(new Error('x'), { code });
    await assert.rejects(send('https://api.openai.com/v1/x', { headers: { Authorization: `Bearer ${vaultMark('openai')}` } }), (e) => e.code === code && e.requestSent === (sent ? undefined : false), code);
  }
  const off = await vaultOn({ egress: async () => 'Zero-egress is on.' });
  await assert.rejects(off.service.wrap(async () => new Response())('https://api.openai.com/v1/x', { headers: { Authorization: `Bearer ${vaultMark('openai')}` } }), (e) => e.code === 'ZERO_EGRESS' && e.requestSent === false);
});

test('Zero-egress turned on while LocAI Vault is waited for: nothing is sent, by the proxy or by wrap', async () => {
  for (const way of ['proxy', 'wrap']) {
    let on = false;
    const v = await onDisk({ now: 'stale', waitMs: 200, egress: async () => (on ? 'Zero-egress is on.' : null), asked: (how) => { if (how.asked === 2) on = true; } });
    got.length = 0;
    if (way === 'proxy') {
      const r = await v.call('/vault/proxy', through('openai', '/x'));
      assert.deepEqual([r.status, r.body.code, r.body.requestSent], [403, 'ZERO_EGRESS', false], 'LocAI Vault was not asked: it would have said no-key');
    } else {
      await assert.rejects(v.service.wrap(async () => new Response())('https://api.openai.com/v1/x', { headers: { Authorization: `Bearer ${vaultMark('openai')}` } }), (e) => e.code === 'ZERO_EGRESS' && e.requestSent === false);
    }
    assert.ok(on && v.how.asked >= 2 && got.length === 0, way);
  }
});

/* ── the page’s server: an answer the launcher broke off ── */
test('vite.config’s /launcher proxy cuts the page’s answer off when the launcher’s breaks off', async () => {
  const { createServer: createVite, loadConfigFromFile } = await import('vite');
  const config = (await loadConfigFromFile({ command: 'serve', mode: 'development' }, join(ROOT, 'vite.config.ts'), ROOT, 'silent')).config;
  const entry = config.server.proxy['/launcher'];
  const launcherLike = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: {"n":1}\n\n', () => setTimeout(() => res.socket.destroy(), 20)); });
  await new Promise((r) => launcherLike.listen(0, '127.0.0.1', r));
  const vite = await createVite({ configFile: false, root: tmp(), logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] },
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, proxy: { '/launcher': { ...entry, target: `http://127.0.0.1:${launcherLike.address().port}` } } } });
  try {
    await vite.listen();
    const r = await fetch(`http://127.0.0.1:${vite.httpServer.address().port}/launcher/vault/proxy`, { signal: AbortSignal.timeout(1500) });
    let text = '';
    await assert.rejects(async () => { for await (const piece of r.body) text += new TextDecoder().decode(piece); }, (e) => e.name !== 'TimeoutError', 'the page’s answer is cut off, not left waiting or ended as whole');
    assert.equal(text, 'data: {"n":1}\n\n');
  } finally { await vite.close(); launcherLike.closeAllConnections(); await new Promise((r) => launcherLike.close(r)); }
});

test('no key in any response, header or log line of all the above', () => {
  assert.ok(seen.length > 100, String(seen.length));
  const all = [...seen, ...logs.map(String)].join('\n');
  for (const k of ALL_KEYS) assert.ok(!all.includes(k), k);
});
