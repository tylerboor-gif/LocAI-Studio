// Notices on his iPhone (v6.8.8.14 session 3, Gate B): node --test scripts/remote/link-push.test.mjs
// Real: the sender, the sealing and signing (read back here with Node's own HKDF, ECDH and ECDSA, not with the sender's code), the rule of when a
// notice goes, TIA Link and Remote access over real local sockets, the pairing and each phone's signed requests.
// Stand-ins: the push service (`pushFetch` / `fetchImpl`: nothing leaves this process), the LocAI window, the phone, and Remote access's clock, held still.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NO_CONTACT, PUSH_KINDS, createAlerts, createPushSender, payloadOf, pushAddress, sealFor, validVapidSubject, vapidHeader, vapidKeys, vapidSubjectOf } from './link-push.mjs';
import { createTiaLink } from './tia-link.mjs';
import { createRemoteTai } from './remote-tai.mjs';
import { LINK, requestText } from './tia-link-protocol.mjs';
import { ingressDecision } from '../launcher-boundary.mjs';
import { guardRequest } from '../locai-local-services.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../zero-egress.mjs';
import { OWNER, PHONE_HOST, helloBody, makeDevice, openLine, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const CONTACT = 'https://mac-mini.tailnet-1234.ts.net', OLD_CONTACT = 'mailto:tia@locai.local';
const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const open = [];
afterEach(async () => { while (open.length) await open.pop().close(); });
const tmp = () => mkdtempSync(join(tmpdir(), 'tia-push-'));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const until = async (f, what) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } throw new Error(`never: ${what}`); };
const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const http = (port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { let json = null; try { json = JSON.parse(Buffer.concat(c)); } catch { /* not JSON */ } resolve({ status: res.statusCode, json }); }); });
  req.on('error', reject); req.end(body);
});

/* ── the receiving side, written apart from the sender ── */
/** A phone's browser as far as notices go: its key pair, its secret, and the address a push service gave it. */
function browser(endpoint = `https://web.push.apple.com/${randomBytes(8).toString('hex')}`) {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys(); const auth = randomBytes(16);
  return { ecdh, auth, subscription: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
/** RFC 8291 as the phone reads it: the words inside one aes128gcm record. */
function openSealed(b, body) {
  const salt = body.subarray(0, 16), idlen = body[20], sender = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen);
  const ikm = Buffer.from(hkdfSync('sha256', b.ecdh.computeSecret(sender), b.auth, Buffer.concat([Buffer.from('WebPush: info\0'), b.ecdh.getPublicKey(), sender]), 32));
  const d = createDecipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12)));
  d.setAuthTag(sealed.subarray(-16));
  const padded = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]);
  let end = padded.length - 1; while (padded[end] === 0) end--;
  assert.equal(padded[end], 2, 'the last record’s mark');
  return padded.subarray(0, end).toString('utf8');
}

/* ── RFC 8291 and 8292 ── */
test('the RFC 8291 example is sealed byte for byte', () => {
  const b = (s) => Buffer.from(s, 'base64url');
  const out = sealFor({ p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, 'When I grow up, I want to be a watermelon',
    { privateKey: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), salt: b('DGv6ra1nlYgDCS1FRnbzlw'), pad: 0 });
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('a notice opens with the phone’s key, holds an id and a kind and nothing else, and says nothing by its length', () => {
  const b = browser(), lengths = new Set();
  for (const kind of PUSH_KINDS) {
    const sealed = sealFor(b.subscription.keys, payloadOf('need-1', kind));
    lengths.add(sealed.length);
    assert.deepEqual(JSON.parse(openSealed(b, sealed)), { id: 'need-1', kind });
  }
  lengths.add(sealFor(b.subscription.keys, payloadOf('x'.repeat(128), 'approval')).length);
  assert.equal(lengths.size, 1, `lengths ${[...lengths]}`);
  assert.notDeepEqual(sealFor(b.subscription.keys, payloadOf('need-1', 'need')), sealFor(b.subscription.keys, payloadOf('need-1', 'need')));
  assert.deepEqual(JSON.parse(payloadOf('pay Sam $40 today', 'need')), { id: 'tia', kind: 'need' });
  assert.throws(() => payloadOf('need-1', 'words'));
});
test('the Mac’s key is made once, kept private and kept, and a damaged one is refused and left as it is', () => {
  const dir = tmp(), one = createPushSender({ dir, blocked: () => null }).publicKey(), file = join(dir, 'vapid.json');
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const before = readFileSync(file, 'utf8');
  assert.equal(createPushSender({ dir, blocked: () => null }).publicKey(), one);
  assert.equal(readFileSync(file, 'utf8'), before);
  for (const damaged of ['{ not json', JSON.stringify({ publicKey: one, privateKey: 'short', subject: CONTACT })]) {
    writeFileSync(file, damaged);
    assert.throws(() => createPushSender({ dir, blocked: () => null }).publicKey(), /could not be read, so none are sent/);
    assert.equal(readFileSync(file, 'utf8'), damaged);
  }
});
test('each request carries a pass the push service can check, for that service alone', async () => {
  const dir = tmp(), calls = [], b = browser('https://fcm.googleapis.com/fcm/send/abc'), now = START;
  const sender = createPushSender({ dir, blocked: () => null, subject: () => CONTACT, now: () => now, fetchImpl: async (url, o) => { calls.push({ url, ...o }); return new Response(null, { status: 201 }); } });
  assert.deepEqual(await sender.send(b.subscription, { id: 'need-1', kind: 'need' }), { ok: true });
  const [c] = calls, m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(c.headers.Authorization);
  assert.ok(m, c.headers.Authorization);
  assert.equal(m[4], sender.publicKey());
  const k = Buffer.from(m[4], 'base64url'), key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: k.subarray(1, 33).toString('base64url'), y: k.subarray(33).toString('base64url') }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), 'ES256');
  const read = (s) => JSON.parse(Buffer.from(s, 'base64url'));
  assert.equal(read(m[1]).alg, 'ES256');
  const claims = read(m[2]);
  assert.deepEqual([claims.aud, claims.sub], ['https://fcm.googleapis.com', CONTACT]);
  assert.ok(claims.exp > now / 1000 && claims.exp <= now / 1000 + 24 * 3600, `exp ${claims.exp}`);
  assert.deepEqual([c.url, c.method, c.redirect, c.headers['Content-Encoding']], [b.subscription.endpoint, 'POST', 'manual', 'aes128gcm']);
  assert.ok(Number(c.headers.TTL) > 0);
  assert.deepEqual(JSON.parse(openSealed(b, c.body)), { id: 'need-1', kind: 'need' });
  assert.ok(vapidHeader(vapidKeys(dir), 'https://web.push.apple.com/x', now) !== c.headers.Authorization);
});

/* ── v6.8.8.14 Z.1: the contact in the pass. Apple refused `mailto:tia@locai.local` on Ty's iPhone (403 BadJwtToken) ── */
const claimsOf = (push) => JSON.parse(Buffer.from(/^vapid t=[\w-]+\.([\w-]+)\./.exec(push.headers.Authorization)[1], 'base64url'));
test('a contact is a mailbox or an https address the public internet knows, and nothing that means something at home alone', () => {
  for (const [raw, is] of [['mailto:tia@tyboor.com', 'mailto:tia@tyboor.com'], [`mailto:${OWNER}`, `mailto:${OWNER}`], [' MAILTO:Tia@Mail.Example.COM ', 'mailto:Tia@mail.example.com'], [CONTACT, CONTACT], ['https://Mac-Mini.Tailnet-1234.ts.net:8443/remote/', CONTACT]]) assert.equal(validVapidSubject(raw), is, raw);
  for (const raw of [OLD_CONTACT, 'mailto:tia@localhost', 'mailto:tia@mac.localhost', 'mailto:tia@home.internal', 'mailto:tia@nas.lan', 'mailto:tia@router.home.arpa', 'mailto:tia@127.0.0.1', 'mailto:tia@[::1]', 'mailto:tia@', 'mailto:@tyboor.com', 'mailto:a b@tyboor.com', 'mailto:a@b@tyboor.com', 'tia@tyboor.com',
    'https://localhost', 'https://localhost:8891', 'https://mac-mini.local', 'https://app.localhost', 'https://mac.internal', 'https://mac.lan', 'https://192.168.1.20', 'https://100.64.0.7', 'https://2130706433', 'https://[::1]', 'https://[fd7a:115c::1]', 'https://mac-mini', 'https://user:pw@tyboor.com', 'http://tyboor.com', 'https://', 'https://-a.com', '', null, undefined, 7, {}]) assert.equal(validVapidSubject(raw), null, String(raw));
});
test('the contact is what he set, else this Mac’s own address, else his Tailscale login', () => {
  const host = 'mac-mini.tailnet-1234.ts.net';
  assert.equal(vapidSubjectOf({ set: 'mailto:tia@tyboor.com', host, ownerLogin: OWNER }), 'mailto:tia@tyboor.com');
  for (const set of [undefined, null, '', OLD_CONTACT]) assert.equal(vapidSubjectOf({ set, host, ownerLogin: OWNER }), CONTACT);
  for (const h of [null, '127.0.0.1:8891', 'localhost:8891', 'mac-mini.local']) assert.equal(vapidSubjectOf({ host: h, ownerLogin: OWNER }), `mailto:${OWNER}`);
  assert.equal(vapidSubjectOf({ host: null, ownerLogin: 'ty@github' }), null); assert.equal(vapidSubjectOf({}), null);
});
test('a vapid.json with the contact Apple refused keeps its key pair and gets the new contact, on disk and in the pass', async () => {
  const dir = tmp(), file = join(dir, 'vapid.json'), calls = [], b = browser(), { subject: _none, ...pair } = vapidKeys(dir);
  writeFileSync(file, JSON.stringify({ ...pair, subject: OLD_CONTACT }), { mode: 0o644 });
  let contact = null; const sender = createPushSender({ dir, blocked: () => null, now: () => START, subject: () => contact, fetchImpl: async (url, o) => { calls.push({ url, ...o }); return new Response(null, { status: 201 }); } });
  assert.deepEqual(await sender.send(b.subscription, { id: 'a', kind: 'need' }), { ok: false, code: 'no-contact', reason: NO_CONTACT });
  assert.equal(calls.length, 0, 'the old contact is never sent'); assert.match(NO_CONTACT, /LOCAI_VAPID_SUBJECT/);
  contact = CONTACT; assert.deepEqual(await sender.send(b.subscription, { id: 'a', kind: 'need' }), { ok: true });
  assert.equal(claimsOf(calls[0]).sub, CONTACT); assert.ok(calls[0].headers.Authorization.endsWith(`k=${pair.publicKey}`), 'the key his phone turned notices on with');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ...pair, subject: CONTACT }); assert.equal(statSync(file).mode & 0o777, 0o600);
  contact = null; await sender.send(b.subscription, { id: 'b', kind: 'need' }); assert.equal(claimsOf(calls[1]).sub, CONTACT, 'a good one is kept while no other is known');
  assert.equal(vapidKeys(dir, OLD_CONTACT).subject, CONTACT, 'and never made worse');
});

/* ── where a notice may go ── */
const REFUSED = ['http://web.push.apple.com/x', 'https://web.push.apple.com:8443/x', 'https://user:pw@web.push.apple.com/x', 'https://user@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://localhost/x', 'https://169.254.169.254/latest/meta-data',
  'https://[::1]/x', 'https://push.apple.com.evil.com/x', 'https://evilpush.apple.com.attacker.net/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evil.example/x', 'file:///etc/passwd', 'not an address', ''];
test('only the named push services are called, over https', async () => {
  for (const raw of [...REFUSED, `https://web.push.apple.com/${'x'.repeat(1000)}`, 7, null, undefined, {}, ['https://web.push.apple.com/x']]) assert.equal(pushAddress(raw), null, String(raw).slice(0, 80));
  for (const raw of ['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) assert.equal(pushAddress(raw), raw);
  let called = 0;
  const sender = createPushSender({ dir: tmp(), blocked: () => null, fetchImpl: async () => { called++; return new Response(null, { status: 201 }); } });
  for (const endpoint of REFUSED) assert.equal((await sender.send(browser(endpoint).subscription, { id: 'a', kind: 'need' })).code, 'refused-address', endpoint);
  const off = createPushSender({ dir: tmp(), blocked: () => 'Zero-egress is on.', fetchImpl: async () => { called++; } });
  assert.deepEqual(await off.send(browser().subscription, { id: 'a', kind: 'need' }), { ok: false, code: 'blocked', reason: 'Zero-egress is on.' });
  assert.equal(called, 0);
});

/* ── the rule of when, by the test runner's own clock ── */
function alertsRig(t, answer = { ok: true }) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const sent = [], waiting = new Set();
  const a = createAlerts({ phones: () => [{ id: 'p' }], looking: () => false, waits: (id) => waiting.has(id), send: (phone, what) => { sent.push(what.id); return Promise.resolve(answer); } });
  return { sent, waiting, a, raise: (id) => { waiting.add(id); a.raise(id, 'need'); } };
}
test('a burst of ten sends three in the minute and then one more, the newest', (t) => {
  const r = alertsRig(t);
  for (let i = 1; i <= 10; i++) r.raise(`n-${i}`);
  t.mock.timers.tick(3999); assert.deepEqual(r.sent, []);
  t.mock.timers.tick(1); assert.deepEqual(r.sent, ['n-1', 'n-2', 'n-3']);
  t.mock.timers.tick(59_999); assert.equal(r.sent.length, 3);
  t.mock.timers.tick(1); assert.deepEqual(r.sent, ['n-1', 'n-2', 'n-3', 'n-10']);
  t.mock.timers.tick(600_000); assert.equal(r.sent.length, 4);
});
const turn = () => new Promise((ok) => setImmediate(ok));
test('a push service that cannot take it now is asked again, later each time, and not for ever', async (t) => {
  for (const answer of [{ ok: false, code: 'failed' }, { ok: false, code: 'refused', status: 503 }, { ok: false, code: 'refused', status: 429 }]) {
    const r = alertsRig(t, answer);
    r.raise('n-1'); t.mock.timers.tick(4000); await turn(); assert.equal(r.sent.length, 1);
    t.mock.timers.tick(29_999); assert.equal(r.sent.length, 1); t.mock.timers.tick(1); await turn(); assert.equal(r.sent.length, 2);
    t.mock.timers.tick(59_999); assert.equal(r.sent.length, 2, 'twice as long'); t.mock.timers.tick(1); await turn(); assert.equal(r.sent.length, 3);
    for (let i = 0; i < 20; i++) { t.mock.timers.tick(600_000); await turn(); }
    assert.equal(r.sent.length, 9, 'eight times more'); t.mock.timers.reset();
  }
  const no = alertsRig(t, { ok: false, code: 'refused', status: 403 }); no.raise('n-1'); t.mock.timers.tick(4000); await turn(); t.mock.timers.tick(3_600_000); await turn(); assert.equal(no.sent.length, 1, 'a no is a no');
});

test('when the newest of a burst is answered meanwhile, another that still waits is told', async (t) => {
  const r = alertsRig(t); for (let i = 1; i <= 5; i++) r.raise(`n-${i}`);
  t.mock.timers.tick(4000); await turn(); assert.deepEqual(r.sent, ['n-1', 'n-2', 'n-3']);
  r.waiting.delete('n-5'); r.a.cleared(['n-5']); t.mock.timers.tick(60_000); await turn(); assert.deepEqual(r.sent, ['n-1', 'n-2', 'n-3', 'n-4']);
});
test('what came up while nothing might be sent is told once it may, if it still waits; what he has seen is not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const sent = [], waiting = new Set(['one', 'two', 'seen']); let may = true, looking = true;
  const a = createAlerts({ phones: () => (may ? [{ id: 'p' }] : []), looking: () => looking, waits: (id) => waiting.has(id), send: async (phone, what) => { sent.push(what.id); return { ok: true }; } });
  a.raise('seen', 'need'); t.mock.timers.tick(4000); await turn(); a.seen('p'); looking = false;
  may = false; a.raise('one', 'approval'); a.raise('two', 'need'); t.mock.timers.tick(4000); await turn(); assert.deepEqual(sent, []);
  waiting.delete('two'); may = true; a.allowed(); t.mock.timers.tick(4000); await turn(); assert.deepEqual(sent, ['one']);
  a.allowed(); t.mock.timers.tick(4000); await turn(); assert.deepEqual(sent, ['one'], 'once');
});

/* ── over the real link and Remote access ── */
async function rig({ alerts = {}, testNoticeMs = 5 } = {}) {
  const R = { dir: tmp(), t: START, prefs: {}, pushes: [], lines: [], status: 201 };
  const now = () => R.t, egress = zeroEgressReader(() => R.prefs);
  let localPort = 0;
  R.link = createTiaLink({ dir: R.dir, version: '1.0.0', now, egress, shelf: null, times: { pingEvery: 60_000, egressLook: 15, tabAck: 1500, alerts: { settleMs: 30, most: 100, retryMs: 30, ...alerts } },
    invokeVoice: async () => ({}), activity: async () => {}, guard: (req) => { const g = ingressDecision(req, { port: localPort }); return g.ok ? guardRequest(req) : g; }, setZeroEgress: async () => {} });
  R.port = await freePort();
  R.remote = createRemoteTai({ dir: R.dir, port: R.port, link: R.link, egress, now, testNoticeMs, vapidSubject: () => R.contact, pushFetch: async (url, o) => { R.pushes.push({ url, ...o }); return new Response(R.status >= 300 ? 'no thanks' : null, { status: R.status }); } });
  const sockets = new Set();
  const server = createServer((req, res) => { const json = (c, b) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); localPort = R.localPort = server.address().port;
  R.mac = async (path, body) => { let out; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.zero = (on) => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: on }); };
  R.close = async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise((r) => server.close(r)); };
  open.push(R);
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  return R;
}
async function pair(R, name = 'iPhone') {
  const d = makeDevice(name), post = (path, body) => http(R.port, path, { method: 'POST', headers: phoneHeaders(), body: JSON.stringify(body) }).then((r) => r.json);
  const r = await pairDevice(post, d, (await R.mac('pair/start', {})).body.code);
  assert.ok(r.id, JSON.stringify(r));
  assert.equal((await R.mac('pair/confirm', { id: d.id, match: true })).code, 200);
  return d;
}
/** The headers of a signed request; `over` changes what is signed, apart from what is sent. */
const signed = (R, d, route, text = '', over = {}) => { const at = over.at ?? R.t; return { 'x-tia-device': d.id, 'x-tia-at': String(at), 'x-tia-signature': (over.by ?? d).sign(requestText(d.id, at, over.route ?? route, sha(over.text ?? text))) }; };
async function ask(R, d, route, body, headers) {
  const [method, path] = route.split(' '), text = body === undefined ? '' : JSON.stringify(body);
  return http(R.port, path, { method, headers: phoneHeaders(headers ?? signed(R, d, route, text)), ...(body === undefined ? {} : { body: text }) });
}
const KEY = 'GET /link/v1/push/key', ON = 'POST /link/v1/push/subscribe', OFF = 'POST /link/v1/push/unsubscribe', TEST = 'POST /link/v1/push/test';
const turnOn = async (R, d, b = browser()) => { const r = await ask(R, d, ON, { subscription: b.subscription }); assert.equal(r.status, 200, JSON.stringify(r.json)); return b; };
const stateOf = (R, d) => JSON.parse(readFileSync(join(R.dir, 'state.json'), 'utf8')).devices.find((x) => x.id === d.id);
const to = (R, b) => R.pushes.filter((p) => p.url === b.subscription.endpoint).map((p) => JSON.parse(openSealed(b, p.body)));
const keep = (R, line) => { if (line.status === 101) R.lines.push(line); return line; };
const phone = async (R, d) => keep(R, await phoneLine(R.port, d));
async function sync(line) { const n = line.of('pong').length; line.send('ping'); await line.until(() => line.of('pong').length > n, 'pong'); }
async function windowLine(R) {
  const ticket = (await http(R.localPort, '/tai/link/ticket', { method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } })).json.ticket;
  const line = keep(R, await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${ticket}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE } }));
  line.send('hello', helloBody({ window: { id: 'window-0001', mind: true, visible: true, capabilities: [] } }));
  await line.until((m) => m.type === 'welcome', 'welcome');
  line.publish = async (type, body) => { line.send('tab.publish', { type, body }); await sync(line); };
  return line;
}
const need = (id, more = {}) => ({ id, kind: 'review-wait', urgency: 'now', line: `Secret words about Lunch ${id}`, at: START, target: { space: 'tai', view: 'chat', id }, ...more });
const card = (requestId) => ({ requestId, capabilityId: 'tai_calendar_create', arguments: { title: 'Lunch with Samantha', start: '2031-01-06T12:00' }, at: START, expiresAt: START + 600_000, shown: 'Lunch with Samantha goes in your calendar.', tier: 'ordinary', macOnly: false });

test('a phone asks for the key, turns notices on and off, and gets its test notice', async () => {
  const R = await rig(), d = await pair(R), b = browser();
  const key = await ask(R, d, KEY);
  assert.deepEqual([key.status, key.json.on, key.json.last], [200, false, null]);
  assert.equal(Buffer.from(key.json.key, 'base64url').length, 65);
  assert.equal((await ask(R, d, TEST, {})).status, 409);
  const on = await ask(R, d, ON, { subscription: b.subscription });
  assert.deepEqual([on.status, on.json.on], [200, true]);
  assert.ok(!JSON.stringify(on.json).includes(b.subscription.endpoint));
  assert.equal(stateOf(R, d).push.endpoint, b.subscription.endpoint);
  assert.equal((await ask(R, d, TEST, {})).status, 202);
  await until(() => R.pushes.length, 'the test notice');
  assert.deepEqual(to(R, b), [{ id: 'mac-test', kind: 'check' }]);
  const off = await ask(R, d, OFF, {});
  assert.deepEqual([off.status, off.json.on, stateOf(R, d).push], [200, false, undefined]);
});
test('over Remote access the pass names the address his phone reached the Mac at, with the key pair it had; what he set comes first; a local name is never kept', async () => {
  const R = await rig(), d = await pair(R), b = browser(), { subject: _none, ...was } = vapidKeys(R.dir); writeFileSync(join(R.dir, 'vapid.json'), JSON.stringify({ ...was, subject: OLD_CONTACT })); await turnOn(R, d, b);
  const sub = async () => { const n = R.pushes.length; assert.equal((await ask(R, d, TEST, {})).status, 202); await until(() => R.pushes.length > n, 'the test notice'); return claimsOf(R.pushes.at(-1)).sub; };
  const kept = () => JSON.parse(readFileSync(join(R.dir, 'state.json'), 'utf8')).publicHost;
  assert.equal(await sub(), `https://${PHONE_HOST}`); assert.equal(kept(), PHONE_HOST);
  assert.deepEqual(JSON.parse(readFileSync(join(R.dir, 'vapid.json'), 'utf8')), { ...was, subject: `https://${PHONE_HOST}` });
  for (const Host of ['localhost', '127.0.0.1:8891', 'mac-mini.local']) await http(R.port, '/link/v1', { headers: phoneHeaders({ Host, Origin: null }) });
  await http(R.port, '/link/v1', { headers: phoneHeaders({ Host: 'someone-else.example.org', Origin: null, 'Tailscale-User-Login': 'other@example.com' }) });
  assert.equal(kept(), PHONE_HOST, 'a name of home, and a stranger’s, change nothing');
  R.contact = 'mailto:tia@tyboor.com'; assert.equal(await sub(), 'mailto:tia@tyboor.com');
});
test('a refused address answers 422, is not kept and gets nothing', async () => {
  const R = await rig(), d = await pair(R);
  for (const endpoint of ['http://web.push.apple.com/x', 'https://169.254.169.254/x', 'https://push.apple.com.evil.com/x']) assert.equal((await ask(R, d, ON, { subscription: browser(endpoint).subscription })).status, 422, endpoint);
  assert.equal(stateOf(R, d).push, undefined);
  assert.equal(R.pushes.length, 0);
});
test('only a fresh signature of that phone over that route and body is taken, and only once', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), gone = await pair(R, 'Gone'), sub = { subscription: browser().subscription }, text = JSON.stringify(sub);
  await R.mac('devices/revoke', { id: gone.id });
  for (const [route, body] of [[KEY], [ON, sub], [OFF, {}], [TEST, {}]]) {
    const t = body === undefined ? '' : JSON.stringify(body);
    const cases = { none: {}, wrong: signed(R, d, route, t, { by: other }), stale: signed(R, d, route, t, { at: R.t - 5 * 60_000 - 1 }), early: signed(R, d, route, t, { at: R.t + 5 * 60_000 + 1 }),
      route: signed(R, d, route, t, { route: route === KEY ? OFF : KEY }), body: signed(R, d, route, t, { text: `${t} ` }), removed: signed(R, gone, route, t) };
    for (const [what, h] of Object.entries(cases)) assert.equal((await ask(R, d, route, body, h)).status, 401, `${route} ${what}`);
  }
  assert.equal(stateOf(R, d).push, undefined);
  const once = signed(R, d, ON, text);
  assert.equal((await ask(R, d, ON, sub, once)).status, 200);
  assert.equal((await ask(R, d, ON, sub, once)).status, 401, 'replayed');
  for (const [route, body, status] of [[KEY, undefined, 200], [TEST, {}, 202], [OFF, {}, 200]]) {
    const t = body === undefined ? '' : JSON.stringify(body), h = signed(R, d, route, t);
    assert.equal((await ask(R, d, route, body, h)).status, status, route);
    assert.equal((await ask(R, d, route, body, h)).status, 401, `${route} replayed`);
  }
});
test('a signature written its other way is not a second use of it', async () => {
  const R = await rig(), d = await pair(R), h = signed(R, d, KEY);
  assert.equal((await ask(R, d, KEY, undefined, h)).status, 200);
  const sig = Buffer.from(h['x-tia-signature'], 'base64url'), n = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const twin = Buffer.concat([sig.subarray(0, 32), Buffer.from((n - BigInt(`0x${sig.subarray(32).toString('hex')}`)).toString(16).padStart(64, '0'), 'hex')]).toString('base64url');
  assert.equal((await ask(R, d, KEY, undefined, { ...h, 'x-tia-signature': twin })).status, 401);
});
test('with Zero-egress on or Remote access off nothing is sent', async () => {
  const R = await rig({ testNoticeMs: 25 }), d = await pair(R);
  await turnOn(R, d);
  assert.equal((await ask(R, d, TEST, {})).status, 202);
  R.zero(true);
  for (const [route, body] of [[KEY], [ON, { subscription: browser().subscription }], [OFF, {}], [TEST, {}]]) assert.equal((await ask(R, d, route, body)).status, 503, route);
  await new Promise((r) => setTimeout(r, 40));   // past the test notice's own delay
  assert.equal(R.pushes.length, 0);
  R.zero(false); await R.mac('settings', { enabled: true });
  assert.equal((await ask(R, d, TEST, {})).status, 202);
  await R.mac('settings', { enabled: false });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(R.pushes.length, 0);
  await until(() => !R.remote.view().listening, 'the door to shut');
  await assert.rejects(ask(R, d, KEY), /ECONNREFUSED/);
});
test('an address the push service says is gone is forgotten, one it refuses is kept and the reason told', async () => {
  const R = await rig(), d = await pair(R);
  for (const status of [404, 410]) {
    await turnOn(R, d); R.status = status; const n = R.pushes.length;
    await ask(R, d, TEST, {});
    await until(() => R.pushes.length > n && !stateOf(R, d).push, `forgotten on ${status}`);
    assert.equal((await ask(R, d, KEY)).json.on, false);
  }
  await turnOn(R, d); R.status = 403;
  await ask(R, d, TEST, {});
  let k; for (let i = 0; i < 30 && !/403/.test(k?.json.last?.reason ?? ''); i++) { await new Promise((r) => setTimeout(r, 5)); k = await ask(R, d, KEY); }
  assert.deepEqual([k.json.on, k.json.last.ok], [true, false]);
  assert.match(k.json.last.reason, /web\.push\.apple\.com refused it \(403: no thanks\)/);
  assert.ok(stateOf(R, d).push);
});
test('a card, a finished result and an urgent need each notify a phone once, with nothing of what they say', async () => {
  const R = await rig(), d = await pair(R), b = browser(); await turnOn(R, d, b);
  const w = await windowLine(R);
  await w.publish('approval.asked', card('req-1'));
  await until(() => R.pushes.length === 1, 'the card');
  const hub = need('job-1', { kind: 'hub-finished', urgency: 'soon' }), urgent = need('need-1');
  await w.publish('needs', { needs: [hub] });
  await until(() => R.pushes.length === 2, 'the result');
  await w.publish('needs', { needs: [hub, urgent] });
  await until(() => R.pushes.length === 3, 'the urgent need');
  assert.deepEqual(to(R, b), [{ id: 'req-1', kind: 'approval' }, { id: 'job-1', kind: 'review' }, { id: 'need-1', kind: 'need' }]);
  for (const p of R.pushes) {
    const raw = `${p.url} ${JSON.stringify(p.headers)} ${p.body.toString('latin1')} ${openSealed(b, p.body)}`;
    for (const word of ['Lunch', 'Samantha', 'Secret', 'calendar', '2031-01-06']) assert.ok(!raw.includes(word), word);
  }
});
test('old, early, unhurried and settled things send no notice', async () => {
  const R = await rig(), d = await pair(R), b = browser(); await turnOn(R, d, b);
  const w = await windowLine(R);
  const quiet = [need('old', { old: true }), need('early', { at: START - 1 }), need('early-hub', { kind: 'hub-finished', at: START - 1 }), need('soon', { urgency: 'soon' }), need('approval-kind', { kind: 'approval' })];
  await w.publish('needs', { needs: quiet });
  // Settled in the same breath as raised, before the wait to send is over.
  w.send('tab.publish', { type: 'needs', body: { needs: [...quiet, need('brief')] } });
  w.send('tab.publish', { type: 'needs', body: { needs: quiet } });
  await w.publish('needs', { needs: [...quiet, need('real')] });
  await until(() => R.pushes.length, 'the one that counts');
  assert.deepEqual(to(R, b), [{ id: 'real', kind: 'need' }]);
});
test('the same thing cleared and raised again notifies again', async () => {
  const R = await rig(), d = await pair(R), b = browser(); await turnOn(R, d, b);
  const w = await windowLine(R);
  await w.publish('needs', { needs: [need('again')] });
  await until(() => R.pushes.length === 1, 'the first');
  await w.publish('needs', { needs: [] });
  await w.publish('needs', { needs: [need('again')] });
  await until(() => R.pushes.length === 2, 'the second');
  assert.deepEqual(to(R, b), [{ id: 'again', kind: 'need' }, { id: 'again', kind: 'need' }]);
});
test('a phone showing TIA gets none, and gets them once it says it was put away', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), b = browser(), o = browser(); await turnOn(R, d, b); await turnOn(R, other, o);
  const w = await windowLine(R), line = await phone(R, d);
  await w.publish('needs', { needs: [need('seen')] });
  await until(() => to(R, o).length === 1, 'the phone with no line');
  assert.deepEqual(to(R, b), []);
  line.send('here', { visible: false }); await sync(line);
  await w.publish('needs', { needs: [need('seen'), need('later')] });
  await until(() => to(R, o).length === 2 && to(R, b).length === 1, 'both');
  assert.deepEqual(to(R, b), [{ id: 'later', kind: 'need' }]);
  // It said it was put away, so a line that then ends tells nothing again.
  line.cut();
  await w.publish('needs', { needs: [need('seen'), need('later'), need('last')] });
  await until(() => to(R, b).length === 2, 'the next one');
  assert.deepEqual(to(R, b).map((x) => x.id), ['later', 'last']);
});
test('a line that ends without a word is told again what still waits, and a replaced line is not', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), b = browser(), o = browser(); await turnOn(R, d, b); await turnOn(R, other, o);
  const w = await windowLine(R), first = await phone(R, d);
  await w.publish('needs', { needs: [need('held'), need('answered')] });
  await until(() => to(R, o).length === 2, 'the phone with no line');
  const second = await phone(R, d);
  assert.equal((await first.closed).code, 4008);
  await w.publish('needs', { needs: [need('held'), need('answered'), need('after')] });
  await until(() => to(R, o).length === 3, 'the next');
  await new Promise((r) => setTimeout(r, 50));   // past the wait to send again
  assert.deepEqual(to(R, b), [], 'the new line is in front');
  second.cut();
  await w.publish('needs', { needs: [need('held'), need('after')] });
  await until(() => to(R, b).length === 2, 'what still waits');
  assert.deepEqual(to(R, b).map((x) => x.id).sort(), ['after', 'held']);
});
test('a removed phone’s address is forgotten and gets nothing', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), b = browser(), o = browser(); await turnOn(R, d, b); await turnOn(R, other, o);
  const w = await windowLine(R);
  await R.mac('devices/revoke', { id: d.id });
  assert.equal(stateOf(R, d).push, undefined);
  await w.publish('needs', { needs: [need('n')] });
  await until(() => to(R, o).length === 1, 'the other phone');
  assert.deepEqual(to(R, b), []);
});
