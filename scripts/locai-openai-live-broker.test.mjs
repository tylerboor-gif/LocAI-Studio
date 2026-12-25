// v6.8.8.13 session 5, Gate B2: the launcher makes a GPT Live session (scripts/locai-openai-live-broker.mjs).
// REAL: the broker, the launcher's guard and body reader, the wire; in the Vault tests createVaultService's wrap and the vault client.
// STAND-IN: OpenAI is a recording fetch (or, behind Vault, one server on this machine); LocAI Vault.app is fixture-vault.mjs. Made-up keys only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOpenaiLiveBroker } from './locai-openai-live-broker.mjs';
import { createVaultService } from './locai-vault-service.mjs';
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { openaiLiveSession, OPENAI_LIVE_URL } from './openai-live-wire.mjs';
import { vaultMark } from './tai-native/vault-mark.mjs';
import { ZERO_EGRESS_CODE, ZERO_EGRESS_ON } from './zero-egress.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'sk-made-up-openai-0123456789-Zq9';
const OFFER = 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
const ANSWER = 'v=0\r\no=- 3 4 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
const H = { host: '127.0.0.1:8890', origin: 'http://localhost:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
const TOOL = { name: 'look_up', description: 'Look something up.', parameters: { type: 'object', properties: { query: { type: 'string' } } } };
const ASK = { purpose: 'tai-live-session', apiKey: KEY, audioEgressConsent: true, capMs: 120_000, sdp: OFFER, persona: 'You are a made-up persona.', voice: 'cedar', eagerness: 'high', tools: [TOOL] };
const created = () => new Response(JSON.stringify({ session: { id: 'live_sess_1' }, transport: { type: 'webrtc', sdp: ANSWER }, extra: 'ignored' }), { status: 201 });

const replies = [];   // every body the page got, searched for a key at the end
function request(method, headers, body) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  req.method = method; req.headers = headers; return req;
}
async function call(broker, body, { method = 'POST', headers = H, path = '/tai/openai/live-session' } = {}) {
  let status = 0, out = null;
  const handled = await broker.handle(new URL(path, 'http://127.0.0.1:8890'), request(method, headers, body), (c, b) => { status = c; out = b; });
  replies.push(JSON.stringify(out));
  return { handled, status, body: out };
}
function setup(o = {}) {
  const sent = []; let clock = 1_000_000;
  const respond = o.respond ?? created;
  const broker = createOpenaiLiveBroker({ fetchImpl: async (url, init) => { sent.push({ url: String(url), init }); return respond(); }, now: () => clock, egress: o.egress });
  return { broker, sent, tick: (ms) => { clock += ms; } };
}
const without = (k) => { const b = { ...ASK }; delete b[k]; return b; };

/** The broker's own 15 second signal, ended by the test instead of by the clock: nothing waits. */
async function withLate(t, run) {
  const late = new AbortController(), real = AbortSignal.timeout.bind(AbortSignal);
  const stand = t.mock.method(AbortSignal, 'timeout', (ms) => (ms === 15_000 ? late.signal : real(ms)));
  try { return await run(() => late.abort(new DOMException('t', 'TimeoutError'))); } finally { stand.mock.restore(); }
}

test('gpt-live broker: a foreign Host or Origin, or no LocAI header, is refused and nothing is sent', async () => {
  const s = setup();
  for (const headers of [{ ...H, host: 'evil.example' }, { ...H, origin: 'https://evil.example' }, { ...H, origin: 'not a url' }, without2(H, 'x-locai-client'), { ...H, 'x-locai-client': 'other' }]) {
    for (const [path, method, body] of [['/tai/openai/live-session', 'POST', ASK], ['/tai/openai/live-status', 'GET', undefined]]) {
      const r = await call(s.broker, body, { headers, path, method });
      assert.equal(r.status, 403, `${path} ${JSON.stringify(headers)}`);
    }
  }
  assert.equal((await call(s.broker, undefined, { method: 'GET' })).status, 405, 'a session is made by POST only');
  assert.equal(s.sent.length, 0);
});
function without2(o, k) { const c = { ...o }; delete c[k]; return c; }

test('gpt-live broker: the body is closed: extra key, no consent, no offer, no audio, a bad limit are 422 and nothing is sent', async () => {
  const s = setup();
  const bad = {
    extra: { ...ASK, stream: true }, model: { ...ASK, model: 'gpt-live-9' }, noPurpose: without('purpose'), otherPurpose: { ...ASK, purpose: 'x' },
    noConsent: without('audioEgressConsent'), consentString: { ...ASK, audioEgressConsent: 'true' }, noSdp: without('sdp'), sdpNotSdp: { ...ASK, sdp: 'hello\nm=audio 9 x' },
    noAudio: { ...ASK, sdp: 'v=0\r\nm=video 9 x\r\n' }, hugeSdp: { ...ASK, sdp: OFFER + 'a'.repeat(70_000) }, noCap: without('capMs'), cap0: { ...ASK, capMs: 0 },
    capNegative: { ...ASK, capMs: -1 }, capText: { ...ASK, capMs: '60000' }, capNaN: { ...ASK, capMs: NaN }, capOver: { ...ASK, capMs: 5 * 60_000 + 1 },
    badVoice: { ...ASK, voice: 'nova' }, badEagerness: { ...ASK, eagerness: 'eager' }, noPersona: without('persona'), badTool: { ...ASK, tools: [{ ...TOOL, name: 'run_shell' }] },
    toolsNotList: { ...ASK, tools: 'all' }, notJson: '{', nul: 'null',
  };
  for (const [name, body] of Object.entries(bad)) {
    s.tick(10_000);
    const r = await call(s.broker, body);
    assert.equal(r.status, 422, name);
    assert.match(r.body.error, /Nothing was sent/, name);
  }
  assert.equal(s.sent.length, 0);
  s.tick(10_000);
  assert.equal((await call(s.broker, { ...ASK, capMs: 5 * 60_000 })).status, 200, 'five minutes exactly is allowed');
});

test('gpt-live broker: without a key it is 412 and nothing is sent', async () => {
  const s = setup();
  for (const body of [without('apiKey'), { ...ASK, apiKey: '' }, { ...ASK, apiKey: '   ' }, { ...ASK, apiKey: 'a\nb' }, { ...ASK, apiKey: 7 }]) {
    const r = await call(s.broker, body);
    assert.equal(r.status, 412); assert.equal(r.body.kind, 'broker');
  }
  assert.equal(s.sent.length, 0);
});

test('gpt-live broker: Zero-egress on, unreadable, throwing or rejecting: nothing is sent', async () => {
  for (const why of [ZERO_EGRESS_ON, 'Your cloud settings could not be read, so nothing leaves this Mac.']) {
    for (const egress of [() => why, async () => why]) {
      const s = setup({ egress }), r = await call(s.broker, ASK);
      assert.deepEqual([r.status, r.body.code, r.body.kind], [403, ZERO_EGRESS_CODE, 'broker']);
      assert.ok(r.body.error.startsWith(why));
      assert.equal(s.sent.length, 0);
    }
  }
  for (const egress of [() => { throw new Error('store gone'); }, async () => { throw new Error('store gone'); }]) {
    const s = setup({ egress });
    const r = await call(s.broker, ASK).catch((e) => ({ threw: e }));
    assert.ok(r.threw || r.status >= 400, 'never a session');
    assert.equal(s.sent.length, 0);
  }
});

test('gpt-live broker: the one POST that leaves is the wire session and the offer, under the key, following no redirect', async () => {
  const s = setup();
  const r = await call(s.broker, ASK);
  assert.deepEqual([r.status, r.body], [200, { kind: 'ok', sessionId: 'live_sess_1', sdp: ANSWER, model: 'gpt-live-1.2' }]);
  assert.equal(s.sent.length, 1);
  const { url, init } = s.sent[0];
  assert.equal(url, OPENAI_LIVE_URL);
  assert.equal(url, 'https://api.openai.com/v1/live/sessions');
  assert.deepEqual([init.method, init.redirect, init.headers.Authorization, init.headers['Content-Type']], ['POST', 'error', `Bearer ${KEY}`, 'application/json']);
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(init.body), { session: openaiLiveSession({ persona: ASK.persona, voice: 'cedar', eagerness: 'high', tools: [TOOL] }), transport: { type: 'webrtc', sdp: OFFER } });
  for (const k of ['purpose', 'capMs', 'audioEgressConsent', 'apiKey']) assert.ok(!(k in JSON.parse(init.body).session), k);
});

test('gpt-live broker: one session per 3 seconds', async () => {
  const s = setup();
  assert.equal((await call(s.broker, ASK)).status, 200);
  s.tick(2999);
  assert.equal((await call(s.broker, ASK)).status, 429);
  assert.equal(s.sent.length, 1);
  s.tick(1);
  assert.equal((await call(s.broker, ASK)).status, 200);
  assert.equal(s.sent.length, 2);
});

test('gpt-live broker: each upstream failure has its kind and code', async (t) => {
  const json = (status, b) => () => new Response(JSON.stringify(b), { status });
  for (const [upstream, status] of [[401, 401], [403, 403], [429, 429], [500, 502], [400, 502]]) {
    const s = setup({ respond: json(upstream, { error: { code: 'made_up_code', message: `about ${KEY}` } }) });
    const r = await call(s.broker, ASK);
    assert.deepEqual([r.status, r.body.kind, r.body.upstreamStatus, r.body.providerCode], [status, 'upstream', upstream, 'made_up_code'], `upstream ${upstream}`);
    assert.ok(!('maybeMade' in r.body), 'refused: nothing was made');
  }
  const boom = (e) => () => { throw e; };
  const net = await call(setup({ respond: boom(Object.assign(new TypeError(`fetch failed ${KEY}`), {})) }).broker, ASK);
  // Not known to have stopped before the connection: it may have been made, and paid for.
  const lost = 'The connection to OpenAI was lost before it answered. If a session was made there, it is billed for 15 seconds.';
  assert.deepEqual([net.status, net.body.kind, net.body.maybeMade, net.body.error], [502, 'transport', true, lost]);
  for (const code of ['ECONNRESET', 'UND_ERR_SOCKET', 'ETIMEDOUT']) {
    const r = await call(setup({ respond: boom(new TypeError('fetch failed', { cause: Object.assign(new Error('x'), { code }) })) }).broker, ASK);
    assert.deepEqual([r.body.maybeMade, r.body.error], [true, lost], code);
  }
  for (const code of ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']) {
    const r = await call(setup({ respond: boom(new TypeError(`fetch failed ${KEY}`, { cause: Object.assign(new Error(`about ${KEY}`), { code }) })) }).broker, ASK);
    assert.deepEqual([r.status, r.body.kind], [502, 'transport'], code); assert.ok(!('maybeMade' in r.body), code);
    assert.equal(r.body.error, `LocAI could not reach OpenAI (${code}). Nothing was sent.`);
  }
  const slow = await withLate(t, (end) => call(setup({ respond: () => { end(); throw new DOMException('t', 'TimeoutError'); } }).broker, ASK));
  assert.deepEqual([slow.status, slow.body.kind, slow.body.maybeMade], [502, 'transport', true]); assert.match(slow.body.error, /15 seconds/);
  const notSent = await call(setup({ respond: boom(Object.assign(new Error('Vault has no key.'), { requestSent: false })) }).broker, ASK);
  assert.match(notSent.body.error, /Nothing was sent to OpenAI/); assert.ok(!('maybeMade' in notSent.body));
  const blocked = await call(setup({ respond: boom(Object.assign(new Error('Zero-egress is on.'), { code: ZERO_EGRESS_CODE })) }).broker, ASK);
  assert.deepEqual([blocked.status, blocked.body.code], [403, ZERO_EGRESS_CODE]);
  for (const b of [{ transport: { sdp: ANSWER } }, { session: { id: 'x' } }, { session: { id: '' }, transport: { sdp: ANSWER } }, { session: { id: 'x' }, transport: { sdp: 'no' } }, null]) {
    const r = await call(setup({ respond: json(201, b) }).broker, ASK);
    assert.deepEqual([r.status, r.body.kind, r.body.maybeMade], [502, 'malformed', true], JSON.stringify(b));
  }
  const html = await call(setup({ respond: () => new Response('<html>', { status: 200 }) }).broker, ASK);
  assert.deepEqual([html.body.kind, html.body.maybeMade], ['malformed', true]);
});

test('gpt-live broker: the status route contacts nobody', async () => {
  const s = setup();
  const get = (q) => call(s.broker, undefined, { method: 'GET', path: `/tai/openai/live-status${q}` });
  assert.deepEqual((await get('?browserKey=1')).body, { kind: 'broker', reachable: true, keySource: 'loopback-request', providerContacted: false });
  assert.equal((await get('?browserKey=0')).body.keySource, 'none');
  assert.equal((await get('')).body.keySource, 'none');
  assert.equal(s.sent.length, 0);
  assert.equal((await call(s.broker, ASK, { path: '/tai/openai/other' })).status, 404);
  assert.equal((await call(s.broker, ASK, { path: '/tai/gemini/live-token' })).handled, false, 'another route is not this broker’s');
});

/* ── through the real vault wrap, as locai-local-services.mjs builds it ── */
const got = [];
let onUpstream = null;   // set: the next request is heard and not answered; the hook gets the response
const upstream = createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    got.push({ method: req.method, path: req.url, host: req.headers['x-vault-host'], auth: req.headers.authorization, all: JSON.stringify(req.headers), body: Buffer.concat(chunks).toString() });
    if (onUpstream) { const heard = onUpstream; onUpstream = null; heard(res); return; }
    res.writeHead(201, { 'content-type': 'application/json' }); res.end(JSON.stringify({ session: { id: 'live_vault' }, transport: { sdp: ANSWER } }));
  });
});
await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
const vaults = [];
after(async () => { for (const v of vaults) v.shutdown(); upstream.closeAllConnections(); await new Promise((r) => upstream.close(r)); });

async function throughVault({ save = true, egress = async () => null } = {}) {
  const vars = { LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: `http://127.0.0.1:${upstream.address().port}` };
  const vault = createVaultService({ selfRoot: ROOT, envValue: (k) => vars[k], platform: 'linux', egress, guardRequest, readBoundedJson });
  vaults.push(vault);
  if (save) {
    let set = null;
    await vault.handle(new URL('/vault/set', 'http://127.0.0.1'), request('POST', H, { provider: 'openai', key: KEY }), (c) => { set = c; }, null);
    assert.equal(set, 200);
  }
  const plain = [];
  const viaVault = vault.wrap(async (...a) => { plain.push(a); return created(); });
  return { plain, broker: createOpenaiLiveBroker({ fetchImpl: viaVault, egress }) };
}

test('gpt-live broker: the Vault mark leaves through Vault’s openai slot, never by the plain fetch and never as the mark', async () => {
  got.length = 0;
  const v = await throughVault();
  const r = await call(v.broker, { ...ASK, apiKey: vaultMark('openai') });
  assert.equal(vaultMark('openai'), 'locai-vault-key.openai');
  assert.deepEqual([r.status, r.body.sessionId, r.body.sdp], [200, 'live_vault', ANSWER]);
  assert.equal(v.plain.length, 0, 'the plain fetch is never used');
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].method, got[0].path, got[0].host, got[0].auth], ['POST', '/v1/live/sessions', 'api.openai.com', `Bearer ${KEY}`]);
  assert.ok(!got[0].all.includes('locai-vault-key') && !got[0].body.includes('locai-vault-key'));
  assert.equal(JSON.parse(got[0].body).transport.sdp, OFFER);
});

test('gpt-live broker: with no key in Vault, nothing reaches OpenAI and the page is told so', async () => {
  got.length = 0;
  const v = await throughVault({ save: false });
  const r = await call(v.broker, { ...ASK, apiKey: vaultMark('openai') });
  assert.deepEqual([r.status, r.body.kind], [502, 'transport']);
  assert.match(r.body.error, /Nothing was sent to OpenAI/);
  assert.equal(got.length, 0); assert.equal(v.plain.length, 0);
});

test('gpt-live broker: through Vault, a call that ran out of time still says a session may be billed', async (t) => {
  got.length = 0;
  const v = await throughVault();
  const r = await withLate(t, (end) => { onUpstream = () => end(); return call(v.broker, { ...ASK, apiKey: vaultMark('openai') }); });
  assert.equal(got.length, 1, 'it did reach the upstream');
  assert.deepEqual([r.status, r.body.kind, r.body.maybeMade], [502, 'transport', true]);
  assert.equal(r.body.error, 'OpenAI did not answer in 15 seconds. If a session was made there, it is billed for 15 seconds.');
});

test('gpt-live broker: through Vault, a connection lost after OpenAI heard the call says a session may be billed', async () => {
  got.length = 0;
  const v = await throughVault();
  onUpstream = (res) => res.destroy();
  const r = await call(v.broker, { ...ASK, apiKey: vaultMark('openai') });
  assert.equal(got.length, 1, 'it did reach the upstream');
  assert.deepEqual([r.status, r.body.kind, r.body.maybeMade], [502, 'transport', true], JSON.stringify(r.body));
});

test('gpt-live broker: through Vault, a call whose time ran out before Vault sent it says nothing was sent', async (t) => {
  got.length = 0;
  let end = () => {}, looks = 0;
  // The vault's own second look at Zero-egress is the last step before it sends: the 15 seconds end there.
  const v = await throughVault({ egress: async () => { if (++looks === 3) end(); return null; } });
  const r = await withLate(t, (over) => { end = over; return call(v.broker, { ...ASK, apiKey: vaultMark('openai') }); });
  assert.equal(got.length, 0, 'nothing reached the upstream');
  assert.ok(!('maybeMade' in r.body), `no receipt for a session that was never asked for: ${r.body.error}`);
  assert.match(r.body.error, /Nothing was sent/);
});

test('gpt-live broker: a real key goes out by the plain fetch', async () => {
  got.length = 0;
  const v = await throughVault({ save: false });
  assert.equal((await call(v.broker, ASK)).status, 200);
  assert.equal(v.plain.length, 1); assert.equal(got.length, 0);
});

test('gpt-live broker: no reply ever carried the key', () => {
  assert.ok(replies.length > 30);
  for (const text of replies) assert.ok(!String(text).includes(KEY), text);
});
