// The scenarios LocAI Vault is held to, over its own pipes through the launcher's client (vault-client.mjs), against one server on this
// machine: `node drive.mjs app <program>` runs the simulated build of the real app, `node drive.mjs fixture` the stand-in, and
// `node drive.mjs signed <program>` two of its own for the app a Mac has built and signed. The same list for
// both, so the stand-in cannot be kinder than the app (house rule 22). Prints one JSON array of rows. No provider, no Keychain, $0.
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createVaultClient } from '../../../scripts/tai-native/vault-client.mjs';
import { VAULT_MAX_BODY_BYTES, VAULT_MAX_REDIRECTS, VAULT_PROVIDER_IDS, VAULT_PROVIDERS, VAULT_REDACTED } from '../../../scripts/tai-native/vault-rules.mjs';

const [kind, program] = process.argv.slice(2), root = process.cwd();
// made up, and long enough to hold a last four
const KEY = 'sk-made-up-0123456789abcdefWXYZ', OTHER = 'made-up-other-key-987654321QRST';
const ORIGIN = 'https://api.openai.com';
const hits = [];
let streamEnds = null, sawClose = 0;
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (ok, what) => { for (let i = 0; i < 400; i++) { if (ok()) return; await wait(10); } throw new Error(`never: ${what}`); };

const server = createServer((req, res) => {
  const parts = [];
  req.on('data', d => parts.push(d));
  req.on('end', () => {
    const body = Buffer.concat(parts), path = req.url.split('?')[0];
    hits.push({ method: req.method, url: req.url, headers: req.headers, body: body.length < 4096 ? body.toString() : '', bytes: body.length });
    const go = (status, to) => { res.writeHead(status, { location: to }); res.end('moved'); };
    if (path === '/same') return go(302, '/v1/echo?from=same');
    if (path === '/same-whole') return go(307, `${ORIGIN}/v1/echo`);
    if (path === '/other') return go(302, 'https://evil.example/collect');
    if (path === '/other-bare') return go(302, '//evil.example/collect');
    if (path === '/downgrade') return go(302, 'http://api.openai.com/v1/echo');
    if (path === '/number') return go(307, 'https://127.0.0.1/collect');
    if (path === '/port') return go(302, 'https://api.openai.com:8443/v1/echo');
    if (path === '/sister') return go(302, 'https://api.moonshot.cn/v1/echo');
    if (path === '/round') return go(302, '/round');
    if (path === '/leak') { res.writeHead(401, { 'content-type': 'application/json', 'x-debug': `you sent ${KEY}`, 'set-cookie': 'a=b' }); return res.end(JSON.stringify({ error: `Incorrect API key provided: ${KEY}. ${KEY}` })); }
    if (path === '/stream') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      void (async () => { for (const p of ['data: one\n\n', `data: ${KEY.slice(0, 11)}`, `${KEY.slice(11)} two\n\n`, 'data: [DONE]\n\n']) { res.write(p); await wait(60); } streamEnds = Date.now(); res.end(); })();
      return;
    }
    if (path === '/hang') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: first\n\n'); res.on('close', () => { sawClose++; }); return; }
    if (path === '/big') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); const mb = Buffer.alloc(1 << 20, 97); let n = 0; const more = () => { while (n < 34) { n++; if (!res.write(mb)) { res.once('drain', more); return; } } res.end(); }; return void more(); }
    if (path === '/zipped') { const z = gzipSync('{"zipped":true}'); res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': z.length }); return res.end(z); }
    res.writeHead(200, { 'content-type': 'application/json', 'x-request-id': 'r-1' });
    res.end(JSON.stringify({ ok: true, path: req.url }));
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const upstream = `http://127.0.0.1:${server.address().port}`;

let wire = Buffer.alloc(0), envSeen = null;   // every byte the program wrote, on either of its outputs
const launch = ({ stdio, env }) => {
  envSeen = env;
  const child = kind === 'signed' ? spawn(program, ['--stdio'], { stdio, env }) : kind === 'app' ? spawn(program, ['--stdio'], { stdio, env: { ...env, VAULT_SIM_UPSTREAM: upstream } })
    : spawn(process.execPath, [join(root, 'scripts/tai-native/fixture-vault.mjs'), '--stdio', '--upstream', upstream], { stdio, env });
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { if (wire.length < 4 << 20) wire = Buffer.concat([wire, d]); });
  return child;
};
process.env.MADE_UP_PROVIDER_KEY = KEY;   // the launcher's own environment holds one: the child must not be given it
const vault = createVaultClient({ selfRoot: root, launch });
const refused = async (p, code) => { let e = null; try { await p; } catch (x) { e = x; } assert.ok(e, `not refused: ${code}`); assert.equal(e.code, code, `${e.code}: ${e.message}`); assert.ok(!String(e.message).includes(KEY) && !JSON.stringify(e.receipt ?? {}).includes(KEY)); return e; };
const last = () => hits.at(-1);
const call = (path, more = {}, opts = {}) => vault.proxy({ provider: 'openai', url: `${ORIGIN}${path}`, ...more }, opts);

const SCENARIOS = {
  'V1-starts-on-its-pipes-and-says-what-it-can-do': async () => {
    const { hello, manifest } = await vault.start();
    assert.ok(hello.pid > 0); const m = manifest.find(x => x.id === 'vault');
    assert.deepEqual(m.operations, ['status', 'set', 'delete', 'proxy']); assert.equal(m.permission, 'not-required'); assert.deepEqual(m.providers, [...VAULT_PROVIDER_IDS].sort());
    assert.equal(envSeen.MADE_UP_PROVIDER_KEY, undefined, 'the child is given a small environment of its own');
  },
  'V2-no-key-is-said-and-nothing-is-sent': async () => {
    const s = await vault.status();
    assert.deepEqual(Object.keys(s.providers).sort(), [...VAULT_PROVIDER_IDS].sort());
    for (const p of Object.values(s.providers)) assert.deepEqual({ configured: p.configured, last4: p.last4 ?? null }, { configured: false, last4: null });
    const n = hits.length; await refused(call('/v1/echo'), 'no-key'); assert.equal(hits.length, n);
  },
  'V3-a-key-goes-in-and-only-its-last-four-come-back': async () => {
    const r = await vault.set('openai', KEY); assert.equal(r.configured, true); assert.equal(r.last4, 'WXYZ');
    assert.equal((await vault.set('deepseek', 'short-key')).last4 ?? null, null, 'too short for four to say nothing');
    const s = await vault.status(); assert.equal(s.signingMode, 'self-signed'); assert.deepEqual(s.providers.openai, { configured: true, last4: 'WXYZ' }); assert.equal(s.providers.xai.configured, false);
    for (const bad of ['', 'short', 'two words here', 'line\nbreak-in-it', 'x'.repeat(513), 'nöt-plain-characters', null]) await refused(vault.set('openai', bad), 'invalid-key');
    await refused(vault.set('nobody', KEY), 'unknown-provider');
  },
  'V4-the-providers-own-header-from-the-vault-and-no-callers': async () => {
    const r = await call('/v1/echo?n=1', { method: 'POST', body: '{"hi":1}', headers: { 'Content-Type': 'application/json', authorization: 'Bearer from-the-caller', 'X-Api-Key': 'from-the-caller', 'x-goog-api-key': 'from-the-caller', Cookie: 'c=1', 'OpenAI-Beta': 'x=1' } });
    assert.equal(r.status, 200); assert.deepEqual(JSON.parse(r.body.toString()), { ok: true, path: '/v1/echo?n=1' }); assert.equal(r.headers['x-request-id'], 'r-1');
    const h = last(); assert.equal(h.method, 'POST'); assert.equal(h.body, '{"hi":1}'); assert.equal(h.headers.authorization, `Bearer ${KEY}`); assert.equal(h.headers['openai-beta'], 'x=1'); assert.equal(h.headers['content-type'], 'application/json');
    assert.equal(h.headers['x-api-key'], undefined); assert.equal(h.headers['x-goog-api-key'], undefined); assert.equal(h.headers.cookie, undefined);
    assert.ok(!JSON.stringify(h).includes('from-the-caller'));
    for (const [id, url, name] of [['anthropic', 'https://api.anthropic.com/v1/messages', 'x-api-key'], ['gemini', 'https://generativelanguage.googleapis.com/v1beta/models', 'x-goog-api-key'], ['alibaba', 'https://ws-1.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models', 'authorization']]) {
      await vault.set(id, OTHER); await vault.proxy({ provider: id, url }); assert.equal(last().headers[name], `${VAULT_PROVIDERS[id].scheme}${OTHER}`, id);
      for (const other of ['authorization', 'x-api-key', 'x-goog-api-key']) if (other !== name) assert.equal(last().headers[other], undefined, `${id} ${other}`);
    }
  },
  'V5-any-other-address-is-refused-before-anything-is-sent': async () => {
    const n = hits.length;
    for (const [url, code] of [['https://evil.example/v1', 'host-not-allowed'], ['https://api.openai.com.evil.example/', 'host-not-allowed'], ['https://api.x.ai/v1', 'host-not-allowed'], ['http://api.openai.com/v1', 'https-only'], ['https://api.openai.com:8443/', 'port-not-allowed'], ['https://me:pw@api.openai.com/', 'credentials-in-url'], ['https://127.0.0.1/', 'ip-literal'], ['https://[::1]/', 'ip-literal'], ['https://api.openai.com/v1?key=abc', 'credentials-in-url'], ['file:///etc/passwd', 'https-only']]) await refused(vault.proxy({ provider: 'openai', url }), code);
    assert.equal(hits.length, n);
  },
  'V6-a-redirect-on-the-same-host-is-followed-with-the-key': async () => {
    const r = await call('/same'); assert.equal(r.status, 200); assert.equal(last().url, '/v1/echo?from=same'); assert.equal(last().headers.authorization, `Bearer ${KEY}`);
    const p = await call('/same-whole', { method: 'POST', body: 'kept', headers: { 'content-type': 'text/plain' } }); assert.equal(p.status, 200);
    assert.equal(last().method, 'POST'); assert.equal(last().body, 'kept'); assert.equal(last().headers.authorization, `Bearer ${KEY}`);
    await call('/same', { method: 'POST', body: 'not sent on' }); assert.equal(last().method, 'GET', 'a POST moved with 302 is asked for'); assert.equal(last().bytes, 0);
    const n = hits.length; await refused(call('/round'), 'network'); assert.equal(hits.length, n + 1 + VAULT_MAX_REDIRECTS, 'round and round ends');
  },
  'V7-a-redirect-anywhere-else-ends-the-call': async () => {
    for (const [path, code] of [['/other', 'redirect-to-another-host'], ['/other-bare', 'redirect-to-another-host'], ['/number', 'redirect-to-another-host'], ['/downgrade', 'https-only'], ['/port', 'port-not-allowed']]) {
      const n = hits.length; await refused(call(path), code); await wait(40); assert.equal(hits.length, n + 1, `${path}: only the first request was made`);
    }
    await vault.set('kimi', OTHER); const n = hits.length;
    await refused(vault.proxy({ provider: 'kimi', url: 'https://api.moonshot.ai/sister' }), 'redirect-to-another-host'); assert.equal(hits.length, n + 1, "not even to the provider's other host");
  },
  'V8-an-answer-that-repeats-the-key-loses-it': async () => {
    const r = await call('/leak'); assert.equal(r.status, 401); const body = r.body.toString();
    assert.ok(!body.includes(KEY)); assert.equal(body.split(VAULT_REDACTED).length, 3); assert.equal(r.headers['x-debug'], `you sent ${VAULT_REDACTED}`); assert.equal(r.headers['set-cookie'], undefined);
  },
  'V9-a-stream-comes-as-it-is-made-with-the-key-cut-out': async () => {
    const pieces = []; let head = null, firstAt = 0;
    const r = await call('/stream', {}, { onHead: h => { head = h; }, onData: d => { firstAt ||= Date.now(); pieces.push(d); } });
    assert.equal(head.status, 200); assert.match(head.headers['content-type'], /text\/event-stream/); assert.equal(r.body, null); assert.equal(r.status, 200);
    assert.equal(Buffer.concat(pieces).toString(), `data: one\n\ndata: ${VAULT_REDACTED} two\n\ndata: [DONE]\n\n`);
    assert.ok(pieces.length > 1 && firstAt < streamEnds, 'the first words came before the last were made');
  },
  'V10-stopping-a-stream-stops-the-call': async () => {
    const ac = new AbortController(); let first = false; const n = sawClose;
    const p = call('/hang', {}, { signal: ac.signal, onData: () => { first = true; } });
    await until(() => first, 'the first piece'); ac.abort(); await refused(p, 'cancelled'); await until(() => sawClose > n, 'the provider saw it end');
    assert.equal((await call('/v1/echo')).status, 200, 'and the next call works');
  },
  'V11-large-bodies-go-both-ways-and-past-the-bound-are-refused': async () => {
    const eight = Buffer.alloc(8 << 20, 98); const r = await call('/v1/echo', { method: 'POST', body: eight, headers: { 'content-type': 'application/octet-stream' } });
    assert.equal(r.status, 200); assert.equal(last().bytes, eight.length);
    await refused(call('/big'), 'response-too-large');
    let bytes = 0; await call('/big', {}, { onData: d => { bytes += d.length; } }); assert.equal(bytes, 34 << 20, 'as a stream it comes whole');
    await refused(call('/v1/echo', { method: 'POST', body: Buffer.alloc(VAULT_MAX_BODY_BYTES + 1) }), 'body-too-large');
  },
  'V12-an-unpacked-body-is-not-called-packed': async () => { const r = await call('/zipped'); assert.equal(r.body.toString(), '{"zipped":true}'); assert.equal(r.headers['content-encoding'], undefined); assert.equal(r.headers['content-length'], undefined); },
  'V13-a-deleted-key-is-gone': async () => { await vault.remove('openai'); assert.equal((await vault.status()).providers.openai.configured, false); const n = hits.length; await refused(call('/v1/echo'), 'no-key'); assert.equal(hits.length, n); await vault.remove('openai'); },
  'V14-no-key-in-anything-it-ever-wrote': async () => { assert.ok(wire.length > 1000); for (const k of [KEY, OTHER, 'short-key', Buffer.from(KEY).toString('base64').slice(0, 24)]) assert.equal(wire.includes(k), false, `${k.slice(0, 7)}… was written`); },
  'V15-it-ends-with-its-launcher': async () => {
    let child = null; const v = createVaultClient({ selfRoot: root, launch: (o) => (child = launch(o)) }); await v.start();
    const gone = new Promise(r => child.once('exit', r)); child.stdin.end(); await Promise.race([gone, wait(4000).then(() => { throw new Error('still running 4 s after its pipe closed'); })]);
    const raw = launch({ stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH } }), out = []; raw.stdout.on('data', d => out.push(d));
    raw.stdin.write('{"t":"invoke","id":"1","module":"vault","op":"status","args":{}}\n'); await Promise.race([new Promise(r => raw.once('exit', r)), wait(4000).then(() => { throw new Error('it answered without a launch token'); })]);
    assert.equal(Buffer.concat(out).length, 0, 'nothing is said to one who sends no token');
  },
};
/* The app as build.mjs built and signed it, on the CI Mac: it starts, says what it can do and how it is signed, and has no key. Nothing is
   written to the Keychain and no provider is called. */
const SIGNED = {
  'S1-the-built-app-starts-on-its-pipes': async () => { const { hello, manifest } = await vault.start(); assert.equal(hello.build.bundle, 'local.locai.vault'); assert.deepEqual(manifest.find(x => x.id === 'vault').operations, ['status', 'set', 'delete', 'proxy']); },
  'S2-it-says-how-it-is-signed-and-never-a-key': async () => { const s = await vault.status(); assert.match(s.signingMode, /^(self-signed|ad-hoc)$/); assert.deepEqual(Object.keys(s.providers).sort(), [...VAULT_PROVIDER_IDS].sort()); assert.deepEqual([...new Set(Object.values(s.providers).flatMap(p => Object.keys(p)))].sort(), ['configured', 'last4']); },
};
const rows = [];
for (const [scenario, run] of Object.entries(kind === 'signed' ? SIGNED : SCENARIOS)) {
  const started = Date.now();
  try { await run(); rows.push({ scenario: `${kind}-${scenario}`, correct: true, ms: Date.now() - started }); }
  catch (e) { rows.push({ scenario: `${kind}-${scenario}`, correct: false, ms: Date.now() - started, why: String(e?.message ?? e).replaceAll(KEY, '<key>').replaceAll(OTHER, '<key>').slice(0, 400) }); }
}
await vault.stop();
server.closeAllConnections(); server.close();
process.stdout.write(JSON.stringify(rows));
