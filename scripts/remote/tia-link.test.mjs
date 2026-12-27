// TIA Link, the server (v6.8.8.13 session 4, Gate A): node --test scripts/remote/tia-link.test.mjs
// The real link and the real Remote access, in this process, with a clock the test holds. LocAI Voice's stand-in is the ears' own rules
// (tai-native/remote-ears.mjs), the Shelf is the real one, a window and a phone speak the contract (house rule 22).
// LINK_FIXTURES=record writes contracts/tia-link/fixtures/ again from the real server.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, rmSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink } from './tia-link.mjs';
import { LOCKDOWN_SCRIPT } from './sealed-lockdown.mjs';
import { createRemoteTai } from './remote-tai.mjs';
import { createLinkVoice } from './link-voice.mjs';
import { createIntentTable, MAX_EACH } from './link-intents.mjs';
import { pairingSeal, pairingWords, publicKeyOf, signedBy } from './link-identity.mjs';
import { SWITCH_KINDS, shownText, createPhoneSpend, PHONE_CAP_DEFAULT_USD, PHONE_HOLD_USD, brainsFor, phoneBrain } from './link-rules.mjs';
import { LINK, LINK_SCHEMA, EVENTS, INTENTS, approveText, canonicalJson, proofText, readEvent, readIntent } from './tia-link-protocol.mjs';
import { OP, acceptKey, createFrameReader, encodeFrame } from './ws-frame.mjs';
import { ingressDecision } from '../launcher-boundary.mjs';
import { guardRequest } from '../locai-local-services.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../zero-egress.mjs';
import { REMOTE_EARS_TIMEOUT_MS, REMOTE_PROBLEMS, createRemoteEars } from '../tai-native/remote-ears.mjs';
import { createShelf } from '../tai-store/shelf.mjs';
import { askHttp, OWNER, helloBody, makeDevice, openLine, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const START = Date.UTC(2031, 0, 5, 12), PAGE = 'http://localhost:5173';
const FIXTURES = join(import.meta.dirname, '../../contracts/tia-link/fixtures');
const HEARD = [];                       // every message the server sent, in every test
const open = [];                        // rigs to close
afterEach(async () => { while (open.length) await open.pop().close(); });

const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (f, what) => { for (let i = 0; i < 2000; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 2)); } throw new Error(`never: ${what}`); };
const http = askHttp;

function voiceStandIn(now) {
  const ears = createRemoteEars(), ops = [], mode = { minutes: false };
  const invoke = async (op, args) => {
    ops.push(op);
    const bad = (code) => { if (code) throw Object.assign(new Error(REMOTE_PROBLEMS[code]), { code }); };
    if (op === 'holdForRemote') { bad(mode.minutes ? 'scribing' : null); ears.hold(args.reason, 'conversation', now()); }
    else if (op === 'releaseFromRemote') ears.release(true);
    else if (op === 'remoteAudioStart') bad(ears.startAudio(args.sampleRate, args.channels, now()));
    else if (op === 'remoteAudioChunk') bad(ears.chunk(args.seq, Buffer.from(args.pcmBase64, 'base64').length, now()));
    else if (op === 'remoteAudioEnd') bad(ears.endAudio(now()));
    else throw new Error(`unknown op ${op}`);
    return {};
  };
  return { ears, ops, mode, invoke };
}

async function rig({ dir = mkdtempSync(join(tmpdir(), 'tia-link-')), setup = true, times = {}, ring, random, home = null, shelf = null, activity } = {}) {
  const R = { dir, t: START, prefs: {}, broken: false, lines: [], activity: [] };
  const now = () => R.t, egress = zeroEgressReader(() => { if (R.broken) throw new Error('unreadable'); return R.prefs; });
  R.voice = voiceStandIn(now);
  let localPort = 0;
  R.link = createTiaLink({ dir, version: '1.0.0', now, egress, ...(random ? { random } : {}), ...(ring ? { ring } : {}), home, shelf,
    times: { pingEvery: 60_000, egressLook: 15, tabAck: 1500, ...times }, invokeVoice: R.voice.invoke,
    activity: activity ?? (async (row) => { R.activity.push(row); }),
    guard: (req) => { const g = ingressDecision(req, { port: localPort }); return g.ok ? guardRequest(req) : g; },
    setZeroEgress: async () => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: true }); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]); } });
  R.port = await freePort();
  R.remote = createRemoteTai({ dir, port: R.port, link: R.link, egress, now });
  const sockets = new Set();
  const server = createServer((req, res) => { const json = (c, b) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!R.link.handleLocal(new URL(req.url, 'http://127.0.0.1'), req, json)) json(404, {}); });
  server.on('upgrade', (req, socket, head) => R.link.handleLocalUpgrade(req, socket, head));
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); localPort = R.localPort = server.address().port;
  /** What the Mac's own tab asks of Remote access. */
  R.mac = async (path, body) => { let out; const url = new URL(`http://127.0.0.1/tai/remote/${path}`); await R.remote.handleLocal(url, { method: body === undefined ? 'GET' : 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.zero = (on) => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: on }); };
  R.close = async () => { for (const l of R.lines) l.cut(); R.link.shutdown(); await R.remote.shutdown(); for (const s of sockets) s.destroy(); await new Promise((r) => server.close(r)); };
  open.push(R);
  if (setup) { const r = await R.mac('settings', { ownerLogin: OWNER, enabled: true }); assert.equal(r.code, 200); }
  else await until(() => R.remote.view().listening, 'listening');
  return R;
}
const keep = (R, line) => { if (line.status === 101) { R.lines.push(line); HEARD.push(line); } return line; };
async function startPair(R, d, route = '/link/v1/pair') {
  const code = (await R.mac('pair/start', {})).body.code;
  return http(R.port, route, { method: 'POST', headers: phoneHeaders(), body: { code, name: d.name, ...(d.jwk ? { publicKey: d.jwk } : {}) } });
}
const poster = (R) => (path, body) => http(R.port, path, { method: 'POST', headers: phoneHeaders(), body }).then((r) => ({ ...r.json, status: r.status }));
const pairStart = async (R) => (await R.mac('pair/start', {})).body.code;
async function pair(R, name = 'iPhone') {
  const d = makeDevice(name), r = await pairDevice(poster(R), d, await pairStart(R));
  assert.ok(r.id, JSON.stringify(r));
  assert.equal((await R.mac('pair/confirm', { id: d.id, match: true })).code, 200);
  return d;
}
const phone = async (R, d, o = {}) => keep(R, await phoneLine(R.port, d, o));
const ticketFor = async (R) => (await http(R.localPort, '/tai/link/ticket', { method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app' } })).json.ticket;
const localOpen = async (R, { ticket, headers = {} } = {}) => keep(R, await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${ticket ?? await ticketFor(R)}`], headers: { Host: `127.0.0.1:${R.localPort}`, Origin: PAGE, ...headers } }));
const fresh = async (line, type, body, id) => { const n = line.of('ack').length; line.send(type, body, id); await line.until(() => line.of('ack').length > n, `a new answer to ${type}`); return line.of('ack').at(-1).body; };
const newDir = () => mkdtempSync(join(tmpdir(), 'tia-link-'));
/** Waits without any timer, for while the test holds them. */
const spin = async (f, what) => { for (let i = 0; i < 200_000; i++) { if (f()) return; await new Promise((r) => setImmediate(r)); } throw new Error(`never: ${what}`); };
/** Waits until Home has read everything this line sent. */
async function sync(line) { const n = line.of('pong').length; line.send('ping'); await line.until(() => line.of('pong').length > n, 'pong'); }
/** A LocAI window: holds her, answers what Home asks of it. `answers[kind](body)`: its result, or a promise of one. */
async function windowLine(R, { id = 'window-0001', capabilities = [], answers = {} } = {}) {
  const line = await localOpen(R);
  line.requests = []; line.answers = answers; line.asleep = false;
  let at = 0;
  const look = async () => { while (at < line.got.length) { const m = line.got[at++]; if (m.type !== 'tab.request') continue; const { requestId, kind, body } = m.body; line.requests.push({ requestId, kind, body }); if (line.asleep) continue; line.send('tab.ack', { requestId }); void Promise.resolve(line.answers[kind]?.(body) ?? { ok: true }).then((r) => line.send('tab.result', { requestId, ...r })); } };
  line.socket.on('data', () => queueMicrotask(() => void look()));
  line.send('hello', helloBody({ window: { id, mind: true, visible: true, capabilities } }));
  await line.until((m) => m.type === 'welcome', 'welcome');
  line.publish = async (type, body) => { line.send('tab.publish', { type, body }); await sync(line); };
  line.asked = (kind) => line.requests.filter((r) => r.kind === kind);
  return line;
}
const notice = (n) => ({ id: `notice-${n}`, text: `note ${n}`, at: START });
const brains = (paid) => ({ chosen: { id: paid ? 'paid' : 'local', name: paid ? 'Paid' : 'Local', paid }, list: [] });
const composer = () => { const rest = { schema: 'composer/1' }; return { contract: createHash('sha256').update(canonicalJson(rest)).digest('hex'), ...rest }; };
const gone = (line) => line.closed.then(({ code, reason }) => ({ code, reason }));

/* ── 1. frames ── */
const MASK = Buffer.from([1, 2, 3, 4]);
const frame = (op, payload, o = {}) => encodeFrame(op, payload, { mask: MASK, ...o });
const closeCode = (bytes, o) => { try { createFrameReader(o).push(bytes); return null; } catch (e) { return e.closeCode; } };

test('the accept key is the RFC’s', () => assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo='));
test('frames: fragments with a ping between them, long lengths, and the right close code for each wrong one', () => {
  const r = createFrameReader();
  const got = r.push(Buffer.concat([frame(OP.text, 'hel', { fin: false }), frame(OP.ping, 'p'), frame(OP.continuation, 'lo')]));
  assert.deepEqual(got.map((m) => [m.type, m.text ?? String(m.data)]), [['ping', 'p'], ['text', 'hello']]);
  for (const n of [200, 70_000]) {
    const bytes = frame(OP.text, 'x'.repeat(n)), reader = createFrameReader();
    assert.equal(bytes[1] & 0x7f, n < 65536 ? 126 : 127);
    assert.deepEqual(reader.push(bytes.subarray(0, 3)), []);
    assert.equal(reader.push(bytes.subarray(3))[0].text.length, n);
  }
  assert.equal(closeCode(encodeFrame(OP.text, 'no mask')), 1002);
  const reserved = frame(OP.text, 'x'); reserved[0] |= 0x40;
  assert.equal(closeCode(reserved), 1002);
  assert.equal(closeCode(frame(OP.text, Buffer.from([0xc3, 0x28]))), 1007);
  assert.equal(closeCode(frame(OP.text, 'x'.repeat(2000)).subarray(0, 4), { maxMessageBytes: 1000 }), 1009, 'refused from its header');
  assert.equal(closeCode(frame(OP.binary, Buffer.from([1]))), 1003);
});
test('a broken frame ends a real line with its close code, and Node’s own WebSocket can open the local door', async () => {
  const R = await rig();
  for (const [bytes, code] of [[encodeFrame(OP.text, '{}'), 1002], [frame(OP.binary, Buffer.from([1])), 1003]]) {
    const line = await localOpen(R); line.bytes(bytes); assert.equal((await line.closed).code, code);
  }
  const ws = new WebSocket(`ws://127.0.0.1:${R.localPort}${LINK.path.local}`, { protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await ticketFor(R)}`], headers: { Origin: PAGE } });
  const got = await new Promise((ok, no) => { ws.onerror = () => no(new Error('the client could not open the line')); ws.onopen = () => ws.send(JSON.stringify({ v: 1, id: 'node-client-hello-1', type: 'hello', at: START, tz: 'UTC', body: helloBody() })); ws.onmessage = (e) => ok(JSON.parse(e.data)); });
  assert.equal(got.type, 'welcome'); assert.equal(ws.protocol, LINK.subprotocol);
  await new Promise((r) => { ws.onclose = r; ws.close(1000); });
});

/* ── 2. handshake ── */
test('a paired key is welcomed and given the whole picture', async () => {
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  assert.equal(line.protocol, LINK.subprotocol); assert.equal(line.welcome.body.resume, 'snapshot'); assert.equal(line.welcome.body.device, 'iPhone');
  await line.until((m) => m.type === 'snapshot', 'snapshot');
});
test('every proof that does not fit is refused the same way (4001)', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other');
  const attempt = async (id, sign) => {
    const line = keep(R, await openLine({ port: R.port, headers: phoneHeaders() }));
    line.send('hello', helloBody({ device: id }));
    const ch = await line.until((m) => m.type === 'challenge', 'challenge');
    line.send('proof', { signature: sign(ch) });
    return { ...(await gone(line)), nonce: ch.body.nonce, ch, types: line.got.map((m) => m.type) };
  };
  const as = (dev, id) => (ch) => dev.sign(proofText(ch.body.nonce, id, ch.epoch));
  const wrongKey = await attempt(d.id, as(other, d.id));
  const replay = await attempt(d.id, () => d.proof(wrongKey.ch));
  const unknown = await attempt('dev-nobody', as(d, 'dev-nobody'));
  const unconfirmed = makeDevice('Waiting'); await pairDevice(poster(R), unconfirmed, await pairStart(R));
  const waiting = await attempt(unconfirmed.id, as(unconfirmed, unconfirmed.id));
  await R.mac('devices/revoke', { id: other.id });
  const revoked = await attempt(other.id, as(other, other.id));
  const bearer = makeDevice('Old'); bearer.jwk = undefined;
  const paired = await startPair(R, bearer, '/remote/api/pair'); bearer.id = paired.json.device.id;
  const old = await attempt(bearer.id, as(bearer, bearer.id));
  for (const [what, r] of Object.entries({ wrongKey, replay, unknown, waiting, revoked, old })) assert.deepEqual([r.code, r.reason, r.types], [4001, 'auth', ['challenge']], what);
});
test('silence before hello ends the line (4002)', async () => {
  const R = await rig({ times: { handshake: 40 } });
  assert.deepEqual(await gone(await localOpen(R)), { code: 4002, reason: 'handshake' });
  assert.equal((await gone(keep(R, await openLine({ port: R.port, headers: phoneHeaders() })))).code, 4002);
});
test('no version in common: upgrade, then 4000; a device’s second line replaces its first (4008)', async () => {
  const R = await rig(), d = await pair(R);
  const line = keep(R, await openLine({ port: R.port, headers: phoneHeaders() }));
  line.send('hello', helloBody({ device: d.id, protocol: { min: 2, max: 3 } }));
  assert.equal((await gone(line)).code, 4000);
  assert.equal(line.of('upgrade')[0].body.who, 'home'); assert.ok(line.of('upgrade')[0].body.losing.length);
  const first = await phone(R, d), second = await phone(R, d);
  assert.deepEqual(await gone(first), { code: 4008, reason: 'replaced' });
  await sync(second);
});

/* ── 3, 4. the two doors ── */
test('the phone door refuses a wrong or missing Origin, Funnel, a wrong login and Remote access off', async () => {
  const R = await rig();
  for (const headers of [{ Origin: null }, { Origin: 'https://evil.example' }, { Origin: 'null' }, { 'Tailscale-Funnel-Request': '?1' }, { 'Tailscale-User-Login': null }, { 'Tailscale-User-Login': 'other@example.com' }]) {
    const r = await openLine({ port: R.port, headers: phoneHeaders(headers) });
    assert.equal(r.status, 403, JSON.stringify(headers));
  }
  const forged = keep(R, await openLine({ port: R.port, headers: phoneHeaders() }));
  forged.send('hello', helloBody({ device: 'dev-forged' }));
  await forged.until((m) => m.type === 'challenge', 'challenge');
  forged.send('say', { text: 'let me in' });
  assert.equal((await gone(forged)).code, 4000);
  assert.deepEqual(forged.got.map((m) => m.type), ['challenge']);
  await R.mac('settings', { enabled: false });
  await assert.rejects(openLine({ port: R.port, headers: phoneHeaders() }), /ECONNREFUSED/);
});
test('the local door wants a ticket, takes it once, and for 30 seconds', async () => {
  const R = await rig(), ticket = await ticketFor(R);
  assert.equal((await localOpen(R, { ticket })).status, 101);
  assert.equal((await localOpen(R, { ticket })).status, 403);
  assert.equal((await localOpen(R, { ticket: 'made-up' })).status, 403);
  const late = await ticketFor(R); R.t += 30_000;
  assert.equal((await localOpen(R, { ticket: late })).status, 403);
});
test('the local door refuses what did not come from this Mac, and stays open with Remote access off and Zero-egress on', async () => {
  const R = await rig();
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'null' }, { Host: 'evil.example' }, { 'X-Forwarded-For': '100.64.0.7' }, { 'Tailscale-User-Login': OWNER }]) assert.equal((await localOpen(R, { headers })).status, 403, JSON.stringify(headers));
  const noOrigin = await openLine({ port: R.localPort, path: LINK.path.local, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${await ticketFor(R)}`], headers: { Host: `127.0.0.1:${R.localPort}` } });
  assert.equal(noOrigin.status, 403);
  await R.mac('settings', { enabled: false }); R.zero(true);
  await windowLine(R);
});
test('a phone that speaks as a window has its line ended', async () => {
  const R = await rig(), d = await pair(R);
  for (const [type, body] of [['tab.publish', { type: 'notice', body: notice(1) }], ['tab.ack', { requestId: 'ask-1' }], ['tab.result', { requestId: 'ask-1', ok: true }], ['tab.visible', { visible: true }]]) {
    const line = await phone(R, d); line.send(type, body);
    assert.equal((await gone(line)).code, 4000, type);
  }
});

/* ── 5. Zero-egress ── */
for (const [how, turnOn] of [['a preference change said to the link', (R) => { R.zero(true); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]); }], ['the saved setting alone', (R) => R.zero(true)], ['settings that cannot be read', (R) => { R.broken = true; }]]) {
  test(`Zero-egress by ${how} ends and refuses every phone line, and keeps the Mac’s`, async () => {
    const R = await rig(), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
    const before = line.got.length;
    turnOn(R);
    assert.deepEqual(await gone(line), { code: 4003, reason: 'zero-egress' });
    await w.publish('notice', notice(1));
    assert.ok(!line.got.slice(before).some((m) => m.type === 'notice'));
    const r = await openLine({ port: R.port, headers: phoneHeaders() });
    assert.deepEqual([r.status, r.json.reason], [503, 'zero-egress']);
    for (const [method, path] of [['GET', '/remote/api/state'], ['POST', '/remote/api/say'], ['POST', '/remote/api/pair'], ['POST', '/link/v1/pair'], ['GET', '/link/v1/pair?id=x'], ['GET', `/link/v1/file/${'a'.repeat(43)}`]]) {
      const got = await http(R.port, path, { method, headers: phoneHeaders(), body: method === 'POST' ? {} : undefined });
      assert.deepEqual([got.status, got.json.reason], [503, 'zero-egress'], path);
    }
    await sync(w);
  });
}
test('a phone that asks while Zero-egress is on is told so every time, however often the door is looked at', async () => {
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  R.zero(true); assert.equal((await gone(line)).code, 4003);
  let looking = true; const look = () => { if (!looking) return; R.link.enforceRemote(); setImmediate(look); }; look();
  try { for (let i = 0; i < 40; i++) { const got = await http(R.port, '/link/v1/pair', { method: 'POST', headers: phoneHeaders(), body: {} }); assert.deepEqual([got.status, got.json.reason], [503, 'zero-egress']); } } finally { looking = false; }
});
test('what is said after Zero-egress went on never reaches the phone, even before anyone has looked', async () => {
  const R = await rig({ times: { egressLook: 600_000 } }), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  R.zero(true); await w.publish('notice', notice(7));
  assert.equal((await gone(line)).code, 4003);
  assert.equal(line.of('notice').length, 0);
});
test('a phone may turn Zero-egress on, answered first and then shut; never off', async () => {
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  assert.equal((await line.ask('control.set', { control: 'zero-egress', value: false })).code, 'mac-only-loosen');
  assert.equal(R.prefs[CLOUD_PREFS_KEY], undefined);
  assert.equal((await line.ask('control.set', { control: 'zero-egress', value: true })).ok, true);
  assert.equal((await gone(line)).code, 4003);
});

/* ── 6. tightening ── */
test('a phone switches things off, never on; what it does not know it refuses', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  const source = readFileSync(join(import.meta.dirname, '../../src/utils/tai/capabilities/controls.ts'), 'utf8');
  for (const part of ["'hands:typing'", "'hands:pressing'", "'hands:send'", "'hands:delete'", "'browser:computer-use'", '`see:${x.source}`']) assert.ok(source.includes(part), `controls.ts no longer has ${part}`);
  const ids = [...SWITCH_KINDS.map((k) => `${k}:thing`), 'hands:typing', 'hands:pressing', 'hands:send', 'hands:delete', 'browser:computer-use', 'see:screen', 'see:camera'];
  for (const control of ids) assert.equal((await line.ask('control.set', { control, value: true })).code, 'mac-only-loosen', control);
  assert.equal(w.asked('control').length, 0, 'nothing reached her mind');
  for (const control of ids) assert.equal((await line.ask('control.set', { control, value: false })).ok, true, control);
  assert.deepEqual(w.asked('control').map((r) => [r.body.control, r.body.value]), ids.map((c) => [c, false]));
  for (const control of ['bogus:thing', 'hands', 'cap:', 'master:zero-egress', 'owner-login']) assert.equal((await line.ask('control.set', { control, value: false })).code, 'unknown-control', control);
});
test('the daily limit goes down only; looking, devices and Remote access only off', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), line = await phone(R, d), second = await phone(R, other);
  const set = (control, value) => line.ask('control.set', { control, value });
  assert.equal((await set('phone-spend-cap', 3)).ok, true);
  for (const v of [10, 0]) assert.equal((await set('phone-spend-cap', v)).code, 'mac-only-loosen', `${v}`);
  assert.equal((await R.mac('state')).body.spend.capUsd, 3);
  await R.mac('settings', { lookSenses: true });
  assert.equal((await set('remote-look', true)).code, 'mac-only-loosen');
  assert.equal((await set('remote-look', false)).ok, true);
  assert.equal((await R.mac('state')).body.lookSenses, false);
  assert.equal((await set(`device:${other.id}`, true)).code, 'mac-only-loosen');
  assert.equal((await set('remote-access', true)).code, 'mac-only-loosen');
  assert.equal((await set(`device:${other.id}`, false)).ok, true);
  assert.equal((await gone(second)).code, 4004);
  assert.equal((await set('remote-access', false)).ok, true);
  assert.equal((await gone(line)).code, 4005);
  await until(() => !R.remote.view().listening, 'the listener to close');
  assert.equal(R.remote.view().enabled, false);
});

/* ── 7. the daily limit ── */
const spent = async (R) => (await R.mac('state')).body.spend;
/** The window's word that the last thing it was asked to make is done, and what it cost. */
const made = (w, spentUsd) => w.publish('make.done', { makeId: w.asked('make').at(-1).body.id, ok: true, spentUsd });
/** Her mind's word on what a phone's message cost. */
const finish = async (R, w, spentUsd) => { const id = w.asked('turn').at(-1).body.id; assert.equal((await R.mac('outbox', { id, status: 'answered', reply: 'ok', spentUsd })).code, 200); };
test('once the day’s limit is spent every paid call of a phone is refused, and nothing else', async () => {
  const R = await rig(), d = await pair(R), c = composer();
  const bearer = await startPair(R, { name: 'Shortcut' }, '/remote/api/pair'), auth = phoneHeaders({ Authorization: `Bearer ${bearer.json.token}` });
  const w = await windowLine(R, { capabilities: ['generate', 'interact'] });
  await w.publish('brains', brains(true)); await w.publish('composer', c);
  const line = await phone(R, d);
  assert.equal((await spent(R)).capUsd, PHONE_CAP_DEFAULT_USD);
  assert.equal((await line.ask('make', { contract: c.contract, request: {} })).ok, true);
  await made(w, 0);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0, 0], 'free costs nothing');
  assert.equal((await line.ask('say', { text: 'hello' })).ok, true); await sync(w);
  await finish(R, w, 5);
  assert.equal((await spent(R)).spentUsd, 5);
  assert.equal((await line.ask('say', { text: 'more' })).code, 'spend-cap');
  assert.equal((await line.ask('make', { contract: c.contract, request: {} })).code, 'spend-cap');
  assert.equal((await line.ask('ask', { surface: 'interact', contract: c.contract, request: {} })).code, 'spend-cap');
  for (const path of ['/remote/api/say', '/remote/api/ask']) { const r = await http(R.port, path, { method: 'POST', headers: auth, body: { text: 'hi' } }); assert.deepEqual([r.status, /\$5\.00/.test(r.text)], [402, true], path); }
  const mac = await localOpen(R); mac.send('hello', helloBody()); await mac.until((m) => m.type === 'welcome', 'welcome');
  assert.equal((await mac.ask('say', { text: 'from the Mac' })).ok, true);
  assert.equal((await spent(R)).spentUsd, 5, 'the Mac is not counted');
  await w.publish('brains', brains(false));
  assert.equal((await line.ask('say', { text: 'free brain' })).ok, true);
  await w.publish('brains', brains(true));
  R.t += 26 * 3_600_000;
  assert.equal((await spent(R)).spentUsd, 0, 'a new day');
  assert.equal((await line.ask('make', { contract: c.contract, request: {} })).ok, true);
});
test('TIA Home’s brain is never refused; 0 is no limit', async () => {
  const R = await rig({ home: { available: () => true, ask: async () => ({ ok: true }) } }), d = await pair(R);
  await R.mac('settings', { remoteDailySpendCapUsd: 0.1 });
  const line = await phone(R, d);
  for (let i = 0; i < 2; i++) assert.equal((await line.ask('say', { text: 'at home' })).ok, true);
  assert.equal((await spent(R)).heldUsd, 0);
  await R.mac('settings', { remoteDailySpendCapUsd: 0 });
  const w = await windowLine(R, { capabilities: ['generate'] }), c = composer();
  await w.publish('composer', c);
  for (let i = 0; i < 3; i++) { assert.equal((await line.ask('make', { contract: c.contract, request: {} })).ok, true); await made(w, 900); }
  assert.equal((await spent(R)).spentUsd, 2700, 'counted, and never limited');
});
test('several at once cannot all pass on the last dollar; an unknown cost counts as its hold; open calls are counted after a restart', async () => {
  const R = await rig(), d = await pair(R), c = composer();
  let usd = 4.5;
  const w = await windowLine(R, { capabilities: ['generate'], answers: { 'work.quote': () => ({ ok: true, result: { usd } }) } });
  await w.publish('composer', c);
  const line = await phone(R, d), make = () => line.ask('make', { contract: c.contract, request: {} });
  assert.equal((await make()).ok, true);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0, 4.5], 'exactly what LocAI says it costs is held, before anything is known');
  await made(w, 4.5);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [4.5, 0]);
  usd = 0.75;
  const over = await make();
  assert.deepEqual([over.code, /\$0\.75.*\$0\.50 left/.test(over.reason)], ['spend-cap', true], over.reason);
  assert.equal(w.asked('make').length, 1, 'what does not fit is never begun');
  usd = null;   // LocAI does not say what these cost
  const before = line.of('ack').length;
  for (let i = 0; i < 4; i++) line.send('make', { contract: c.contract, request: {} });
  await line.until(() => line.of('ack').length === before + 4, 'four answers');
  assert.deepEqual(line.of('ack').slice(before).map((m) => m.body.code ?? 'begun').sort(), ['begun', 'begun', 'spend-cap', 'spend-cap'], 'two held, two refused');
  assert.equal(w.asked('make').length, 3);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [4.5, 0.5]);
  await w.publish('make.done', { makeId: w.asked('make')[1].body.id, ok: true });   // nobody says what it cost
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [4.75, 0.25]);
  assert.equal(JSON.parse(readFileSync(join(R.dir, 'state.json'), 'utf8')).remoteSpend.usd, 4.75);
  // The launcher ends with one still open: the files as they are then are what the next one reads.
  const dir = mkdtempSync(join(tmpdir(), 'tia-link-')); copyFileSync(join(R.dir, 'state.json'), join(dir, 'state.json'));
  const R2 = await rig({ dir, setup: false }); R2.t = R.t;
  assert.deepEqual([(await spent(R2)).spentUsd, (await spent(R2)).heldUsd], [5, 0]);
});

/* ── 8. approvals ── */
const card = (requestId, more = {}) => ({ requestId, capabilityId: 'tai_calendar_create', arguments: { title: 'Lunch', start: '2031-01-06T12:00' }, at: START, expiresAt: START, shown: 'This only reads your calendar.', tier: 'ordinary', macOnly: false, ...more });
async function approving() {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), cards = new Map();
  const w = await windowLine(R, { answers: { 'approval.check': (b) => { const c = cards.get(b.requestId); return c ? { ok: true, result: { capabilityId: c.capabilityId, arguments: c.arguments } } : { ok: false, code: 'gone' }; } } });
  const line = await phone(R, d), second = await phone(R, other);
  const ask = async (id, more) => { const c = card(id, more); cards.set(id, c); await w.publish('approval.asked', c); return c; };
  const challenge = async (l, id) => (await l.ask('approval.challenge', { requestId: id }));
  return { R, d, other, w, line, second, cards, ask, challenge };
}
test('Home writes what is approved; a signed yes is taken once and the mind told once', async () => {
  const { d, w, line, ask, challenge } = await approving();
  await w.publish('needs', { needs: [{ id: 'need-1', kind: 'approval', urgency: 'now', line: 'A card waits', at: START, target: { space: 'tai', view: 'chat', id: 'req-1' } }] });
  const c = await ask('req-1', { needId: 'need-1' });
  const asked = await line.until((m) => m.type === 'approval.asked', 'the card');
  assert.equal(asked.body.shown, shownText({ capabilityId: c.capabilityId, arguments: c.arguments }));
  assert.ok(!JSON.stringify(asked.body).includes('only reads'));
  const ch = await challenge(line, 'req-1'); assert.equal(ch.ok, true);
  const yes = d.yes(ch.result), id = 'approve-once-00000001';
  assert.equal((await line.ask('approve', yes, id)).ok, true);
  assert.equal((await line.ask('approve', yes)).ok, false);
  assert.deepEqual(w.asked('approval.settle').map((r) => [r.body.requestId, r.body.approved, r.body.capabilityId, r.body.arguments]), [['req-1', true, c.capabilityId, c.arguments]]);
  await line.until((m) => m.type === 'needs.cleared' && m.body.ids.includes('need-1'), 'the need cleared');
  assert.deepEqual(line.of('needs').at(-1).body.needs, []);
});
test('a yes that does not match is refused: changed arguments, another device, a used or old challenge, a changed action', async () => {
  const { R, d, other, w, line, second, cards, ask, challenge } = await approving();
  await ask('req-1');
  const fresh = async () => (await challenge(line, 'req-1')).result;
  let c = await fresh();
  assert.equal((await line.ask('approve', d.yes({ ...c, arguments: { title: 'Dinner' } }))).code, 'stale');
  assert.equal((await line.ask('approve', d.yes(c))).code, 'bad-challenge', 'used once');
  c = await fresh(); const good = d.yes(c);
  assert.equal((await line.ask('approve', { ...good, signature: other.sign(approveText(good.digest, d.id)) })).code, 'bad-signature');
  c = await fresh();
  const theirs = { ...other }; theirs.yes = other.yes;
  assert.equal((await second.ask('approve', theirs.yes(c))).code, 'bad-challenge', 'another device’s challenge');
  c = await fresh(); R.t += LINK.approvalChallengeMs;
  assert.equal((await line.ask('approve', d.yes(c))).code, 'bad-challenge', 'two minutes old');
  cards.set('req-1', { ...cards.get('req-1'), arguments: { title: 'Something else' } });
  assert.equal((await challenge(line, 'req-1')).code, 'stale');
  assert.equal(w.asked('approval.settle').length, 0);
});
test('one answer wins: two phones at once, or the Mac’s own card first; a no needs no signature', async () => {
  const { d, other, w, line, second, ask, challenge } = await approving();
  await ask('req-1');
  const a = (await challenge(line, 'req-1')).result, b = (await challenge(second, 'req-1')).result;
  const got = await Promise.all([line.ask('approve', d.yes(a)), second.ask('approve', other.yes(b))]);
  assert.deepEqual(got.map((r) => r.ok).sort(), [false, true]);
  assert.equal(got.find((r) => !r.ok).code, 'already-settled');
  await ask('req-2');
  const c = (await challenge(line, 'req-2')).result;
  await w.publish('approval.settled', { requestId: 'req-2', outcome: 'approved', by: 'owner on this Mac' });
  assert.equal((await line.ask('approve', d.yes(c))).code, 'already-settled');
  await ask('req-3');
  assert.equal((await line.ask('decline', { requestId: 'req-3' })).result.outcome, 'declined');
  assert.deepEqual(w.asked('approval.settle').map((r) => [r.body.requestId, r.body.approved]), [['req-1', true], ['req-3', false]]);
});
test('what sends, deletes, spends or is unknown is the Mac’s, unless the device has a consent key', async () => {
  const { R, d, line, ask, challenge } = await approving();
  const risky = [['req-send', { capabilityId: 'mail.send' }], ['req-del', { capabilityId: 'sense.calendar.create', effect: 'delete' }], ['req-pay', { capabilityId: 'video.generate' }], ['req-new', { capabilityId: 'thing.nobody.knows' }]];
  for (const [id, more] of risky) { await ask(id, { ...more, tier: 'ordinary' }); assert.equal((await challenge(line, id)).code, 'mac-only', id); }
  assert.ok(line.of('approval.asked').every((m) => m.body.macOnly));
  const consent = makeDevice(); consent.id = d.id;
  const state = JSON.parse(readFileSync(join(R.dir, 'state.json'), 'utf8')); state.devices.find((x) => x.id === d.id).consentKey = publicKeyOf(consent.jwk);
  const dir = mkdtempSync(join(tmpdir(), 'tia-link-')); writeFileSync(join(dir, 'state.json'), JSON.stringify(state));
  const R2 = await rig({ dir, setup: false }), w2 = await windowLine(R2, { answers: { 'approval.check': () => ({ ok: true, result: { capabilityId: 'mail.send', arguments: card('x').arguments } }) } });
  const l2 = await phone(R2, d);
  await w2.publish('approval.asked', card('req-send', { capabilityId: 'mail.send' }));
  let c = (await l2.ask('approval.challenge', { requestId: 'req-send' })).result;
  assert.equal((await l2.ask('approve', d.yes(c))).code, 'bad-signature', 'the device’s everyday key is not enough');
  c = (await l2.ask('approval.challenge', { requestId: 'req-send' })).result;
  assert.equal((await l2.ask('approve', consent.yes(c))).ok, true);
});

/* ── 9. resume, once only ── */
test('a line that comes back gets exactly what it missed; another epoch or a lapped ring gets the whole picture', async () => {
  const R = await rig({ ring: { events: 5, bytes: 1e6 } }), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  await w.publish('notice', notice(1));
  const last = (await line.until((m) => m.type === 'notice', 'the note')).seq, epoch = line.welcome.epoch;
  await line.cut();
  for (const n of [2, 3, 4]) await w.publish('notice', notice(n));
  const back = await phone(R, d, { hello: { lastSeq: last, epoch } }); await sync(back);
  assert.equal(back.welcome.body.resume, 'delta');
  assert.deepEqual(back.got.filter((m) => !['challenge', 'welcome', 'pong'].includes(m.type)).map((m) => [m.seq, m.body.id]), [[last + 1, 'notice-2'], [last + 2, 'notice-3'], [last + 3, 'notice-4']]);
  const other = await phone(R, d, { hello: { lastSeq: last, epoch: 'another' } }); await sync(other);
  assert.equal(other.welcome.body.resume, 'snapshot'); assert.equal(other.of('snapshot').length, 1); assert.equal(other.of('notice').length, 0);
  for (let n = 5; n < 14; n++) await w.publish('notice', notice(n));
  const lapped = await phone(R, d, { hello: { lastSeq: last, epoch } }); await sync(lapped);
  assert.equal(lapped.welcome.body.resume, 'snapshot'); assert.equal(lapped.of('snapshot').length, 1);
});
test('what is asked twice is done once, across lines and restarts, for seven days, per device', async () => {
  let release;
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other');
  const answers = { 'memory.remove': (b) => (b.memoryId === 'slow' ? new Promise((r) => { release = r; }) : { ok: true }) };
  const w = await windowLine(R, { answers });
  let line = await phone(R, d);
  const id = 'remove-once-00000001', both = [line.send('memory.remove', { memoryId: 'm1' }, id), line.send('memory.remove', { memoryId: 'm1' }, id)];
  await line.until(() => line.of('ack').length === 2, 'both answers');
  assert.deepEqual(line.of('ack').map((m) => [m.body.id, m.body.ok, !!m.body.again]).sort((a, b) => a[2] - b[2]), [[both[0], true, false], [id, true, true]]);
  await line.cut(); line = await phone(R, d);
  assert.equal((await line.ask('memory.remove', { memoryId: 'm1' }, id)).again, true);
  assert.equal(w.asked('memory.remove').length, 1);
  const second = await phone(R, other);
  assert.equal((await second.ask('memory.remove', { memoryId: 'm2' }, id)).again, undefined);
  assert.equal(w.asked('memory.remove').length, 2);
  line.send('memory.remove', { memoryId: 'slow' }, 'remove-slow-00000001');
  await until(() => w.asked('memory.remove').length === 3, 'the slow one to begin');
  // A launcher that ended in the middle leaves these files.
  const dir = mkdtempSync(join(tmpdir(), 'tia-link-'));
  for (const f of ['state.json', 'link-intents.jsonl']) copyFileSync(join(R.dir, f), join(dir, f));
  assert.equal(statSync(join(dir, 'link-intents.jsonl')).size > 0, true); release({ ok: true });
  const R2 = await rig({ dir, setup: false }), w2 = await windowLine(R2), l2 = await phone(R2, d);
  assert.equal((await l2.ask('memory.remove', { memoryId: 'm1' }, id)).again, true);
  const cut = await l2.ask('memory.remove', { memoryId: 'slow' }, 'remove-slow-00000001');
  assert.deepEqual([cut.ok, cut.code], [false, 'interrupted']);
  assert.equal(w2.asked('memory.remove').length, 0);
  R2.t += LINK.intentKeepMs + 1;
  const answered = l2.of('ack').length;
  l2.send('memory.remove', { memoryId: 'm1' }, id);
  await l2.until(() => l2.of('ack').length > answered, 'a fresh answer');
  assert.equal(l2.of('ack').at(-1).body.again, undefined);
  assert.equal(w2.asked('memory.remove').length, 1);
});

/* ── 10. voice ── */
const PCM = Buffer.alloc(320).toString('base64'), START_EARS = { sampleRate: 16000, channels: 1 };
test('one phone has her ears; its sound is acknowledged in order, and they go back at once', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), line = await phone(R, d), second = await phone(R, other);
  assert.equal((await line.ask('voice.start', START_EARS)).ok, true);
  const go = await line.until((m) => m.type === 'voice.go', 'voice.go');
  assert.equal(go.body.timeoutMs, REMOTE_EARS_TIMEOUT_MS); assert.equal(R.voice.ears.held, true);
  assert.equal((await second.ask('voice.start', START_EARS)).code, 'busy');
  assert.equal(second.of('voice.busy')[0].body.owner, 'iPhone');
  line.send('voice.sound', { seq: 1, pcm: PCM }); line.send('voice.sound', { seq: 2, pcm: PCM });
  await line.until((m) => m.type === 'voice.ack' && m.body.seq === 2, 'ack 2');
  line.send('voice.sound', { seq: 2, pcm: PCM });
  assert.equal((await line.until((m) => m.type === 'voice.busy', 'refusal')).body.code, 'out-of-order');
  assert.deepEqual(line.of('voice.ack').map((m) => m.body.seq), [1, 2]);
  assert.equal((await line.ask('voice.end')).ok, true);
  assert.equal(R.voice.ears.held, false);
  assert.deepEqual(R.voice.ops.slice(-2), ['remoteAudioEnd', 'releaseFromRemote']);
});
test('a lost line, Zero-egress and removal give her ears back; minutes keep them', async () => {
  const R = await rig(), d = await pair(R);
  for (const [what, lose] of [['the line ending', (l) => l.cut()], ['Zero-egress', () => R.zero(true)], ['removal', () => R.mac('devices/revoke', { id: d.id })]]) {
    R.prefs = {};
    const line = await phone(R, d);
    await line.ask('voice.start', START_EARS); assert.equal(R.voice.ears.held, true, what);
    await lose(line);
    await until(() => !R.voice.ears.held, `ears back after ${what}`);
  }
  const d2 = await pair(R, 'Again'), line = await phone(R, d2);
  R.voice.mode.minutes = true;
  assert.equal((await line.ask('voice.start', START_EARS)).code, 'busy');
  assert.equal((await line.until((m) => m.type === 'voice.busy', 'why')).body.input, 'minutes');
  assert.equal(R.voice.ears.held, false);
});
test('twelve seconds of silence give her ears back, and no sooner', async () => {
  assert.equal(LINK.voiceTimeoutMs, 12_000); assert.equal(REMOTE_EARS_TIMEOUT_MS, 12_000);
  let t = 0; const timers = new Map(); let n = 0;
  const advance = async (ms) => { t += ms; for (const [k, x] of timers) if (x.at <= t) { timers.delete(k); x.f(); } await new Promise((r) => setImmediate(r)); };
  const voice = voiceStandIn(() => t), sent = [];
  const v = createLinkVoice({ invoke: voice.invoke, setTimer: (f, ms) => { timers.set(++n, { f, at: t + ms }); return n; }, clearTimer: (k) => timers.delete(k) });
  const c = { name: 'iPhone', send: (type, body) => sent.push([type, body.code]) };
  assert.equal((await v.start(c, START_EARS)).ok, true);
  await advance(11_999); assert.equal(voice.ears.held, true);
  await v.sound(c, { seq: 1, pcm: PCM });
  await advance(11_999); assert.equal(voice.ears.held, true, 'a piece of sound is a sign of life');
  await advance(1);
  assert.equal(voice.ears.held, false); assert.deepEqual(sent.at(-1), ['voice.busy', 'timeout']);
});

/* ── 11. tickets ── */
async function shelfRig() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'tia-shelf-'))), folder = join(home, 'Papers');
  mkdirSync(join(folder, 'sub'), { recursive: true }); writeFileSync(join(folder, 'sub', 'notes.txt'), '0123456789');
  // The place and the drive stand in, as in the Shelf's own tests: a Mac's temp folder is a system folder.
  const real = createShelf({ dir: join(home, 'state'), locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) });
  const seen = await real.preview(folder), added = await real.add({ path: folder, previewDigest: seen.body.digest });
  assert.equal(added.code, 200, JSON.stringify(added.body));
  const shelf = { folders: () => real.status().folders.filter((f) => f.state === 'active').map((f) => ({ id: f.id, name: f.label })), scan: (id) => real.scan(id), read: (id, rel) => real.read(id, rel) };
  return { home, real, shelf, folderId: added.body.folder.id };
}
const get = (R, url, headers = {}) => http(R.port, url, { headers: phoneHeaders({ Origin: null, ...headers }) });
test('a file is found by name, never by path, and opened by a two-minute ticket', async () => {
  const s = await shelfRig(), R = await rig({ shelf: s.shelf }), d = await pair(R), line = await phone(R, d);
  const found = (await line.ask('file.find', { query: 'notes' })).result;
  assert.equal(found.files[0].name, 'notes.txt'); assert.ok(!JSON.stringify(found).includes(s.home) && !JSON.stringify(found).includes('sub/'));
  const opened = (await line.ask('file.open', { fileId: found.files[0].fileId })).result;
  const all = await get(R, opened.url);
  assert.deepEqual([all.status, all.text, all.headers['cache-control']], [200, '0123456789', 'no-store']);
  const part = await get(R, opened.url, { Range: 'bytes=2-4' });
  assert.deepEqual([part.status, part.text, part.headers['content-range']], [206, '234', 'bytes 2-4/10']);
  assert.equal((await get(R, opened.url, { Range: 'bytes=99-' })).status, 416);
  assert.deepEqual(R.activity, [{ kind: 'file', name: 'notes.txt', device: 'iPhone' }]);
  assert.equal((await get(R, opened.url, { 'X-Forwarded-For': '100.64.0.9' })).status, 404);
  assert.equal((await get(R, opened.url, { 'Tailscale-User-Login': 'other@example.com' })).status, 403);
  assert.equal((await get(R, `/link/v1/file/${'A'.repeat(43)}`)).status, 404);
  for (const path of ['/link/v1/file/sub/notes.txt', '/link/v1/file/..%2Fnotes.txt', `/link/v1/file/${join(s.home, 'Papers/sub/notes.txt')}`]) assert.notEqual((await get(R, path)).status, 200, path);
  assert.equal((await line.ask('file.open', { fileId: 'file-made-up' })).code, 'not-found');
  R.t += LINK.ticketMs;
  assert.equal((await get(R, opened.url)).status, 404);
});
test('a found file says its size, date and kind, and an empty query gives the newest', async () => {
  const s = await shelfRig(), papers = join(s.home, 'Papers');
  writeFileSync(join(papers, 'old.md'), 'old'); writeFileSync(join(papers, 'sub', 'new.md'), '<p>x</p>'); writeFileSync(join(papers, 'page.html'), 'the Shelf does not read pages');
  utimesSync(join(papers, 'old.md'), 1_000_000, 1_000_000); utimesSync(join(papers, 'sub', 'notes.txt'), 2_000_000, 2_000_000); utimesSync(join(papers, 'sub', 'new.md'), 3_000_000, 3_000_000);
  const R = await rig({ shelf: s.shelf }), d = await pair(R), line = await phone(R, d);
  const newest = (await line.ask('file.find', { query: '', limit: 2 })).result;
  assert.deepEqual(newest.files.map((f) => [f.name, f.modifiedAt, f.size, f.kind]), [['new.md', 3e9, 8, 'markdown'], ['notes.txt', 2e9, 10, 'text']]);
  assert.deepEqual([newest.folders, newest.more], [1, 1]);
  for (const f of newest.files) assert.deepEqual(Object.keys(f).sort(), ['fileId', 'folder', 'kind', 'matchedBy', 'modifiedAt', 'name', 'size']);
  assert.deepEqual((await line.ask('file.find', { query: 'old' })).result.files.map((f) => f.kind), ['markdown']);
  assert.ok(!JSON.stringify(newest).includes(s.home) && !JSON.stringify(newest).includes('sub/'));
  const page = (await line.ask('file.open', { fileId: newest.files[0].fileId })).result;
  assert.equal(page.as, 'markdown');
  const got = await get(R, page.url);
  assert.deepEqual([got.status, got.headers['content-type'], got.text], [200, 'text/plain; charset=utf-8', '<p>x</p>']);
});
test('one of a result’s files is served by its name’s type, and another file in its place is refused', async () => {
  let swap = false;
  const R = await rig(), d = await pair(R);
  await windowLine(R, { capabilities: ['hub-review'], answers: { run: (b) => ({ ok: true, result: { name: swap ? 'other.txt' : b.file, base64: Buffer.from('<script>1</script>').toString('base64') } }) } });
  const line = await phone(R, d), ask = (file) => line.ask('file.open', { run: { jobId: 'j', artifactId: 'a', revision: 1, contentHash: 'h', file } });
  for (const [file, name, type, as] of [['out/index.html', 'index.html', 'text/plain; charset=utf-8', 'text'], ['shot.png', 'shot.png', 'image/png', 'image']]) {
    const opened = (await ask(file)).result;
    assert.deepEqual([opened.kind, opened.name, opened.as], ['file', name, as]);
    const got = await get(R, opened.url);
    assert.deepEqual([got.status, got.headers['content-type'], got.text], [200, type, '<script>1</script>']);
    assert.ok(opened.url.startsWith('/link/v1/file/'), opened.url);
  }
  swap = true;
  assert.equal((await ask('out/index.html')).code, 'failed');
});
test('windows are told how many phones are there, and phones are not', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), w = await windowLine(R);
  const counts = () => w.of('tab.phones').map((m) => m.body.count), is = (n) => w.until(() => counts().at(-1) === n, `${n} phones`);
  await is(0);
  const one = await phone(R, d); await is(1);
  const two = await phone(R, other); await is(2);
  two.cut(); await is(1);
  one.cut(); await is(0);
  assert.deepEqual(counts(), [0, 1, 2, 1, 0]);
  assert.equal(one.of('tab.phones').length + two.of('tab.phones').length, 0);
});
test('a ticket ends with the folder’s consent and with the device', async () => {
  const s = await shelfRig(), R = await rig({ shelf: s.shelf }), d = await pair(R), line = await phone(R, d);
  const id = (await line.ask('file.find', { query: 'notes' })).result.files[0].fileId;
  const one = (await line.ask('file.open', { fileId: id })).result;
  s.real.revoke(s.folderId);
  const refused = await get(R, one.url);
  assert.equal(refused.status, 403); assert.ok(!refused.text.includes('0123'));
  const two = (await line.ask('file.open', { fileId: id })).result;
  await R.mac('devices/revoke', { id: d.id });
  assert.equal((await get(R, two.url)).status, 404);
});
test('a finished page is served sealed', async () => {
  const R = await rig(), d = await pair(R);
  await windowLine(R, { capabilities: ['hub-review'], answers: { run: () => ({ ok: true, result: { html: '<p>done</p>', title: 'Demo' } }) } });
  const line = await phone(R, d);
  const opened = (await line.ask('file.open', { run: { jobId: 'j', artifactId: 'a', revision: 1, contentHash: 'h' } })).result;
  const r = await get(R, opened.url);
  assert.deepEqual([r.status, r.text], [200, `<!doctype html>${LOCKDOWN_SCRIPT}<p>done</p>`]);
  assert.equal(r.headers['content-security-policy'], "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default");
  assert.equal(r.headers['connection-allowlist'], '()');
  assert.equal(r.headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
  assert.equal(r.headers['x-frame-options'], undefined); assert.equal(r.headers['cache-control'], 'no-store');
});

/* ── 12. a tab Chrome put to sleep ── */
test('a tab that does not acknowledge is said to be asleep, and awake once it answers', async () => {
  const R = await rig({ times: { tabAck: 40 } }), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  w.asleep = true;
  const r = await line.ask('memory.remove', { memoryId: 'm' });
  assert.deepEqual([r.ok, r.code, r.reason], [false, 'tab-not-awake', 'LocAI tab isn’t awake on your Mac']);
  assert.equal((await line.until((m) => m.type === 'chrome.status' && !m.body.awake, 'asleep')).body.why, 'LocAI tab isn’t awake on your Mac');
  w.asleep = false; w.send('tab.visible', { visible: true });
  await line.until(() => line.of('chrome.status').at(-1)?.body.awake === true, 'awake again');
  assert.equal((await line.ask('memory.remove', { memoryId: 'm' })).ok, true);
});

/* ── heartbeat and stop ── */
test('Home pings; an answer or any word keeps the line, silence ends it (4006), and a silent window is asleep', async () => {
  assert.equal(LINK.pingEveryMs, 15_000); assert.equal(LINK.pongWithinMs, 5_000);
  const R = await rig({ times: { pingEvery: 80, pongWithin: 250 } }), d = await pair(R), line = await phone(R, d), w = await windowLine(R);
  line.send('ping'); await line.until((m) => m.type === 'pong', 'pong to a client’s ping');
  let phoneSays = true;
  const answer = (l, type) => { let at = 0; l.socket.on('data', () => queueMicrotask(() => { while (at < l.got.length) if (l.got[at++].type === 'ping' && (l !== line || phoneSays)) l.send(type, type === 'pong' ? {} : { visible: true }); })); };
  answer(w, 'tab.visible'); answer(line, 'pong');
  await line.until(() => line.of('ping').length >= 8, 'eight pings'); // well past one pong wait
  assert.equal(line.ended, null); assert.equal(w.ended, null);
  phoneSays = false;
  assert.deepEqual(await gone(line), { code: 4006, reason: 'silent' });
  const watcher = await phone(R, d);
  watcher.socket.on('data', () => queueMicrotask(() => { if (watcher.got.at(-1)?.type === 'ping') watcher.send('pong'); }));
  w.socket.removeAllListeners('data');   // the window goes quiet: it no longer even reads
  await watcher.until((m) => m.type === 'chrome.status' && !m.body.awake, 'the window asleep');
});
test('Stop from the link stops one reply or one message of its own, never everything', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other');
  const w = await windowLine(R, { answers: { stop: (b) => (b.responseId === 'reply-old' ? { ok: false, code: 'not-that-reply' } : { ok: true }) } });
  const line = await phone(R, d), second = await phone(R, other);
  assert.equal((await line.ask('stop', { responseId: 'reply-1' })).ok, true);
  assert.equal((await line.ask('stop', { responseId: 'reply-old' })).code, 'not-that-reply');
  const id = line.send('say', { text: 'long one' });
  const { turn } = (await line.until((m) => m.type === 'ack' && m.body.id === id, 'the say')).body.result;
  assert.equal((await line.ask('stop', { say: id })).ok, true);
  assert.equal((await second.ask('stop', { say: id })).code, 'not-found');
  assert.equal((await line.ask('stop', {})).code, 'invalid');
  assert.deepEqual(w.asked('stop').map((r) => r.body), [{ responseId: 'reply-1' }, { responseId: 'reply-old' }, { remoteTurn: turn }]);
  const bearer = await startPair(R, { name: 'Shortcut' }, '/remote/api/pair');
  assert.equal((await http(R.port, '/remote/api/stop', { method: 'POST', headers: phoneHeaders({ Authorization: `Bearer ${bearer.json.token}` }), body: {} })).status, 202);
  await until(() => w.asked('stop').length === 4, 'the older Stop');
  assert.equal(w.asked('stop')[3].body.everything, true);
});

/* ── pairing ── */
const pairsAtMac = async (R) => (await R.mac('state')).body.pairs;
test('pairing is sealed: the same words on both sides, shown only after the device shows what it sealed', async () => {
  const R = await rig(), d = makeDevice(), post = poster(R), code = await pairStart(R), key = publicKeyOf(d.jwk), nonce = randomBytes(32).toString('base64url');
  const first = await post('/link/v1/pair', { code, name: d.name, commit: pairingSeal(key, nonce) });
  assert.ok(first.id && first.homeNonce && first.homePublicKey); assert.equal(first.words, undefined);
  assert.deepEqual(await pairsAtMac(R), []);
  assert.equal((await R.mac('pair/confirm', { id: first.id, match: true })).code, 409, 'nothing to say yes to yet');
  const second = await post('/link/v1/pair', { id: first.id, publicKey: d.jwk, nonce });
  assert.equal(second.ok, true); assert.equal(second.words, undefined, 'the words are not sent');
  assert.deepEqual((await pairsAtMac(R))[0].words, pairingWords({ code, homeKey: first.homePublicKey, deviceKey: key, homeNonce: first.homeNonce, deviceNonce: nonce }));
});
test('another key or number than the sealed one is refused and that pairing is over', async () => {
  const R = await rig(), post = poster(R), d = makeDevice(), key = publicKeyOf(d.jwk), nonce = randomBytes(32).toString('base64url');
  for (const wrong of [{ publicKey: makeDevice().jwk, nonce }, { publicKey: d.jwk, nonce: randomBytes(32).toString('base64url') }]) {
    const first = await post('/link/v1/pair', { code: await pairStart(R), name: 'x', commit: pairingSeal(key, nonce) });
    assert.equal((await post('/link/v1/pair', { id: first.id, ...wrong })).status, 403);
    assert.equal((await post('/link/v1/pair', { id: first.id, publicKey: d.jwk, nonce })).status, 409);
    assert.deepEqual(await pairsAtMac(R), []);
  }
});
test('a key without a seal is refused; the older pairing with a credential is as it was; every input changes the words', async () => {
  const R = await rig(), post = poster(R);
  assert.equal((await post('/link/v1/pair', { code: await pairStart(R), name: 'x', publicKey: makeDevice().jwk })).status, 422);
  const old = await post('/remote/api/pair', { code: await pairStart(R), name: 'Shortcut' });
  assert.ok(old.status === 200 && old.token && old.device.id);
  const base = { code: 'ABCDEFGH', homeKey: 'h', deviceKey: 'd', homeNonce: 'm', deviceNonce: 'n' }, words = (p) => pairingWords(p).join(' ');
  for (const k of Object.keys(base)) assert.notEqual(words({ ...base, [k]: `${base[k]}x` }), words(base), k);
});
test('eight pairings that ran out do not block a ninth', async () => {
  const R = await rig();
  for (let i = 0; i < 8; i++) { R.t += 600_001; const r = await poster(R)('/link/v1/pair', { code: await pairStart(R), name: `p${i}`, commit: pairingSeal('k', `${i}`) }); assert.equal(r.status, 200, `pairing ${i}`); }
  R.t += 600_001;
  await pair(R, 'Ninth');
});

/* ── v6.8.8.13 s5 (Gate 0; Ty, 24 December): a paid brain a phone chose, for that phone's messages only ── */
const PICKED = { id: 'paid:made-up-1', name: 'Made-up Paid', choice: { model: 'made-up-1', level: 'low', maxOutput: 1024, tools: [] } };
const PICKABLE = { id: PICKED.id, name: PICKED.name, paid: true };
const freeMac = (more = {}) => ({ chosen: { id: 'local', name: 'Local', paid: false }, list: [{ id: 'local', name: 'Local' }, PICKABLE], ...more });
/** Her mind, as a window or TIA Home answers brain.pick: a paid one comes with what goes with each message; a free one with nothing. */
const mindPicks = (body) => ({ ok: true, result: { brain: body.brain, ...(body.brain.startsWith('paid:') ? { phone: structuredClone(PICKED) } : {}) } });
const pickPaid = (line) => line.ask('brain.pick', { brain: PICKED.id, settings: {} });
/** A message from this phone, and the turn item her mind is handed for it. */
async function sayTurn(w, line, text = 'made-up words') {
  const n = w.asked('turn').length, r = await line.ask('say', { text }); assert.equal(r.ok, true, JSON.stringify(r));
  await until(() => w.asked('turn').length > n, 'the turn'); return w.asked('turn').at(-1).body;
}
const brainOf = async (R, d) => (await R.mac('state')).body.devices.find((x) => x.id === d.id).brain;
const answeredBy = (R, id, more) => R.mac('outbox', { id, status: 'answered', reply: 'ok', ...more });
/** The same phone also holds a credential for the older page and the shortcut, written into the record (the Mac pairs one or the other). */
async function withCredential(R, d, token) {
  const state = JSON.parse(readFileSync(join(R.dir, 'state.json'), 'utf8'));
  state.devices.find((x) => x.id === d.id).tokenHash = createHash('sha256').update(token).digest('hex');
  const dir = newDir(); writeFileSync(join(dir, 'state.json'), JSON.stringify(state)); return rig({ dir, setup: false });
}

test('a phone’s paid pick on a free Mac goes with its own messages, held each time; nobody else’s', async () => {
  const token = 'T'.repeat(43), first = await rig(), d = await pair(first), other = await pair(first, 'Other');
  const R = await withCredential(first, d, token);
  const w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d), second = await phone(R, other);
  await w.publish('brains', freeMac());
  const picked = await pickPaid(line);
  assert.deepEqual([picked.ok, picked.result], [true, { brain: PICKED.id, yours: true }]);
  assert.equal(w.asked('brain.pick')[0].body.remote, true);
  assert.equal(await brainOf(R, d), PICKED.name); assert.equal(await brainOf(R, other), undefined);
  assert.equal((await spent(R)).heldUsd, 0, 'asking whether there is room holds nothing');
  const mine = await sayTurn(w, line);
  assert.deepEqual(mine.paid, PICKED.choice); assert.equal((await spent(R)).heldUsd, PHONE_HOLD_USD);
  const theirs = await sayTurn(w, second);
  assert.equal('paid' in theirs, false); assert.equal((await spent(R)).heldUsd, PHONE_HOLD_USD, 'the other phone is on the Mac’s free brain: nothing is held');
  for (const t of [mine, theirs]) assert.equal((await answeredBy(R, t.id, {})).code, 200);
  assert.equal((await spent(R)).heldUsd, 0);
  // The older page and the Ask shortcut, with this phone's own credential.
  const auth = phoneHeaders({ Authorization: `Bearer ${token}` });
  let n = w.asked('turn').length;
  assert.equal((await http(R.port, '/remote/api/say', { method: 'POST', headers: auth, body: { text: 'from the page' } })).status, 202);
  await until(() => w.asked('turn').length > n, 'the page’s turn');
  assert.deepEqual([w.asked('turn').at(-1).body.via, w.asked('turn').at(-1).body.paid], ['page', PICKED.choice]);
  n = w.asked('turn').length;
  const asking = http(R.port, '/remote/api/ask', { method: 'POST', headers: auth, body: { text: 'from the shortcut', waitMs: 1000 } });
  await until(() => w.asked('turn').length > n, 'the shortcut’s turn');
  assert.deepEqual([w.asked('turn').at(-1).body.via, w.asked('turn').at(-1).body.paid], ['ask', PICKED.choice]);
  R.t += 60_000; assert.equal((await asking).status, 200);
});

test('only the phone that chose is told its brain: in the event, a new picture and a replay, with everyone’s seq and epoch', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other');
  const w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), watching = await windowLine(R, { id: 'window-0002' });
  let line = await phone(R, d); const second = await phone(R, other);
  await w.publish('brains', freeMac());
  assert.equal((await pickPaid(line)).ok, true);
  const told = line.of('brains').at(-1).body;
  assert.deepEqual(told.chosen, { id: PICKED.id, name: PICKED.name, paid: true, settings: { level: 'low', maxOutput: 1024, tools: [] }, yours: true });
  assert.equal(R.link.paidNow(), false, 'the Mac’s own brain is as it was');
  await sync(line); const lastSeq = Math.max(...line.got.map((m) => m.seq ?? 0)), epoch = line.welcome.epoch;
  const next = freeMac({ list: [{ id: 'local', name: 'Local' }, PICKABLE, { id: 'cloud', name: 'Cloud' }] });
  await w.publish('brains', next); await sync(line); await sync(second); await sync(watching);
  const mine = line.of('brains').at(-1), theirs = second.of('brains').at(-1), mac = watching.of('brains').at(-1);
  assert.deepEqual([mine.seq, mine.epoch, mine.at], [theirs.seq, theirs.epoch, theirs.at]); assert.deepEqual([mac.seq, mac.epoch], [mine.seq, mine.epoch]);
  assert.equal(mine.body.chosen.id, PICKED.id); assert.equal(mine.body.chosen.yours, true); assert.deepEqual(mine.body.list, next.list);
  assert.deepEqual(theirs.body, next); assert.deepEqual(mac.body, next);
  assert.ok([...second.of('brains'), ...watching.of('brains')].every((m) => !m.body.chosen.paid && !m.body.chosen.yours));
  assert.equal(R.link.paidNow(), false);
  // A replay of what was missed.
  await line.cut();
  line = await phone(R, d, { hello: { lastSeq, epoch } }); await sync(line);
  assert.equal(line.welcome.body.resume, 'delta');
  const replayed = line.of('brains').at(-1);
  assert.deepEqual([replayed.seq, replayed.epoch, replayed.at], [mine.seq, mine.epoch, mine.at]); assert.deepEqual(replayed.body, mine.body);
  // A new picture.
  await line.cut(); line = await phone(R, d);
  const picture = (await line.until((m) => m.type === 'snapshot', 'snapshot')).body.state.brains;
  assert.equal(picture.chosen.id, PICKED.id); assert.equal(picture.chosen.paid, true); assert.equal(picture.chosen.yours, true);
  const plain = await phone(R, other);
  assert.deepEqual((await plain.until((m) => m.type === 'snapshot', 'snapshot')).body.state.brains, next);
  // Paid brains go off at the Mac: the list loses it, and the phone is told the Mac's.
  const off = freeMac({ list: [{ id: 'local', name: 'Local' }] });
  await w.publish('brains', off); await sync(line);
  assert.deepEqual(line.of('brains').at(-1).body, off);
});

test('the daily limit fails closed for a phone’s own brain: the pick, the next message and three at once', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac());
  // Used up before he picks: her mind is never asked.
  await w.publish('brains', freeMac({ chosen: { id: 'paid', name: 'Paid', paid: true } }));
  const billed = await sayTurn(w, line); assert.equal((await answeredBy(R, billed.id, { spentUsd: 1 })).code, 200);
  await w.publish('brains', freeMac());
  assert.equal((await R.mac('settings', { remoteDailySpendCapUsd: 1 })).code, 200);
  const no = await pickPaid(line);
  assert.deepEqual([no.ok, no.code], [false, 'spend-cap'], JSON.stringify(await spent(R)));
  assert.equal(w.asked('brain.pick').length, 0); assert.equal(await brainOf(R, d), undefined);
  assert.equal((await spent(R)).heldUsd, 0);
});

test('a pick made while there was room does not carry a message past the limit, and three at once cannot pass on the last dollar', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac());
  await R.mac('settings', { remoteDailySpendCapUsd: 1 });
  assert.equal((await pickPaid(line)).ok, true);
  // $0.75 gone: one more hold fits, not three.
  const t = await sayTurn(w, line); assert.equal((await answeredBy(R, t.id, { spentUsd: 0.75 })).code, 200);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0.75, 0]);
  const got = await Promise.all([1, 2, 3].map((n) => line.ask('say', { text: `at once ${n}` })));
  assert.deepEqual(got.map((r) => r.ok).sort(), [false, false, true]);
  assert.ok(got.filter((r) => !r.ok).every((r) => r.code === 'spend-cap'));
  await sync(w);
  assert.equal(w.asked('turn').length, 2); assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0.75, 0.25]);
  const next = await line.ask('say', { text: 'one more' });
  assert.deepEqual([next.ok, next.code], [false, 'spend-cap']); assert.equal(w.asked('turn').length, 2);
  assert.equal(R.link.paidNow(), false);
});

test('a turn a phone’s brain answered free releases its hold', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac()); await pickPaid(line);
  const t = await sayTurn(w, line);
  assert.equal((await spent(R)).heldUsd, PHONE_HOLD_USD);
  assert.equal((await answeredBy(R, t.id, {})).code, 200);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0, 0]);
});

test('with Zero-egress on the line is cut and neither a pick nor a message after it does anything', async () => {
  const R = await rig({ times: { egressLook: 600_000 } }), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } });
  const line = await phone(R, d);
  await w.publish('brains', freeMac());
  R.zero(true); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]);
  assert.equal((await gone(line)).code, 4003);
  line.send('brain.pick', { brain: PICKED.id, settings: {} }); line.send('say', { text: 'after' });
  await sync(w);
  assert.equal(w.asked('brain.pick').length, 0); assert.equal(w.asked('turn').length, 0);
  assert.equal(await brainOf(R, d), undefined); assert.equal((await spent(R)).heldUsd, 0);
});

test('her mind’s refusal is passed on and a malformed answer is refused; neither keeps anything; a free pick clears the phone’s', async () => {
  let answer = () => ({ ok: false, code: 'mac-only-loosen', reason: 'Made-up refusal.' });
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': (b) => answer(b) } }), line = await phone(R, d);
  await w.publish('brains', freeMac());
  const no = await pickPaid(line);
  assert.deepEqual([no.ok, no.code, no.reason], [false, 'mac-only-loosen', 'Made-up refusal.']); assert.equal(await brainOf(R, d), undefined);
  for (const phoneAnswer of [{ ...PICKED, id: 'local:made-up' }, { ...PICKED, id: 'paid:a b' }, { ...PICKED, choice: { ...PICKED.choice, maxOutput: 0 } }, 'paid:made-up-1']) {
    answer = (b) => ({ ok: true, result: { brain: b.brain, phone: phoneAnswer } });
    const bad = await pickPaid(line);
    assert.deepEqual([bad.ok, bad.code], [false, 'failed'], JSON.stringify(phoneAnswer)); assert.equal(await brainOf(R, d), undefined);
  }
  assert.equal('paid' in await sayTurn(w, line), false); assert.equal((await spent(R)).heldUsd, 0);
  answer = mindPicks;
  assert.equal((await pickPaid(line)).ok, true); assert.equal(await brainOf(R, d), PICKED.name);
  const back = await line.ask('brain.pick', { brain: 'local', settings: {} });
  assert.deepEqual([back.ok, back.result], [true, { brain: 'local' }]); assert.equal(await brainOf(R, d), undefined);
  assert.equal(line.of('brains').at(-1).body.chosen.id, 'local');
  assert.equal('paid' in await sayTurn(w, line), false); assert.equal((await spent(R)).heldUsd, 0);
});

test('a phone’s brain ends with the phone, with Remote access and with this run of LocAI', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } });
  const pickAll = async () => { for (const x of [d, other]) { const l = await phone(R, x); assert.equal((await pickPaid(l)).ok, true); await l.cut(); } };
  await w.publish('brains', freeMac()); await pickAll();
  assert.ok(!readFileSync(join(R.dir, 'state.json'), 'utf8').includes('made-up-1'), 'never written down');
  await R.mac('devices/revoke', { id: other.id });
  assert.equal(await brainOf(R, other), undefined); assert.equal(await brainOf(R, d), PICKED.name);
  await R.mac('settings', { enabled: false }); await R.mac('settings', { enabled: true });
  assert.equal(await brainOf(R, d), undefined);
  const l = await phone(R, d);
  assert.equal('paid' in await sayTurn(w, l), false); assert.equal((await spent(R)).heldUsd, 0);
  assert.equal((await pickPaid(l)).ok, true);
  // The launcher starts again over the same folder.
  const dir = newDir(); for (const f of ['state.json', 'link-intents.jsonl']) copyFileSync(join(R.dir, f), join(dir, f));
  const R2 = await rig({ dir, setup: false }), w2 = await windowLine(R2), l2 = await phone(R2, d);
  await w2.publish('brains', freeMac());
  assert.equal(await brainOf(R2, d), undefined);
  assert.equal('paid' in await sayTurn(w2, l2), false); assert.equal((await spent(R2)).heldUsd, 0);
});

test('TIA Home with no window keeps a phone’s brain the same, and holds for it though nothing of hers is billed', async () => {
  const turns = [], picks = [];
  const R = await rig({ home: { available: () => true, ask: async (kind, body) => { if (kind === 'turn') turns.push(body); if (kind === 'brain.pick') { picks.push(body); return mindPicks(body); } return { ok: true }; } } });
  const d = await pair(R), line = await phone(R, d);
  await R.mac('settings', { remoteDailySpendCapUsd: 0.25 });
  assert.equal(R.link.paidNow(), false);
  assert.equal((await pickPaid(line)).ok, true); assert.equal(picks[0].remote, true); assert.equal((await spent(R)).heldUsd, 0);
  assert.equal((await line.ask('say', { text: 'at home' })).ok, true);
  await until(() => turns.length === 1, 'the turn');
  assert.deepEqual(turns[0].paid, PICKED.choice); assert.equal((await spent(R)).heldUsd, 0.25);
  const no = await line.ask('say', { text: 'again' });
  assert.deepEqual([no.ok, no.code], [false, 'spend-cap']); assert.equal(turns.length, 1); assert.equal(R.link.paidNow(), false);
});

test('a reply still being written keeps the phone’s hold; what it cost is counted once when it comes, and a second post is refused', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac()); await pickPaid(line);
  const money = async () => { const s = await spent(R); return [s.spentUsd, s.heldUsd]; };
  let total = 0;
  for (const [status, cost, counted] of [['answered', { spentUsd: 0.8 }, 0.8], ['failed', { spentUsd: 0.1, unpriced: 1 }, 0.1 + PHONE_HOLD_USD], ['failed', {}, 0], ['answered', { spentUsd: null }, PHONE_HOLD_USD]]) {
    const what = `${status} ${JSON.stringify(cost)}`, t = await sayTurn(w, line);
    assert.equal((await R.mac('outbox', { id: t.id, status, reply: 'part', open: true })).code, 200, what);
    assert.deepEqual(await money(), [total, PHONE_HOLD_USD], `${what}: still held`);
    assert.equal((await R.mac('outbox', { id: t.id, cost: true, ...cost })).code, 200, what);
    total = Math.round((total + counted) * 1e6) / 1e6;
    assert.deepEqual(await money(), [total, 0], what);
    assert.equal((await R.mac('outbox', { id: t.id, cost: true, spentUsd: 1 })).code, 409, what);
    assert.deepEqual(await money(), [total, 0], `${what}: once`);
  }
  // A message that was settled with its reply takes no cost afterwards.
  const t = await sayTurn(w, line);
  assert.equal((await answeredBy(R, t.id, { spentUsd: 0.05 })).code, 200);
  assert.equal((await R.mac('outbox', { id: t.id, cost: true, spentUsd: 1 })).code, 409);
  assert.deepEqual(await money(), [Math.round((total + 0.05) * 1e6) / 1e6, 0]);
});

test('a reply left open with nothing more heard counts as what was held when the message is forgotten', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac()); await pickPaid(line);
  const t = await sayTurn(w, line);
  assert.equal((await R.mac('outbox', { id: t.id, status: 'answered', reply: 'part', open: true })).code, 200);
  R.t += 10 * 60_000 + 1;
  const next = await sayTurn(w, line);   // the launcher forgets old messages as it takes a new one
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [PHONE_HOLD_USD, PHONE_HOLD_USD]);
  assert.equal((await R.mac('outbox', { id: t.id, cost: true, spentUsd: 1 })).code, 409);
  assert.equal((await answeredBy(R, next.id, {})).code, 200);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [PHONE_HOLD_USD, 0]);
});

test('a phone is told its brain has only the web search and the fast price that are on at the Mac now', async () => {
  const pick = { ...PICKED, choice: { ...PICKED.choice, tools: ['webSearch', 'other'], fast: true } };
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  const w = await windowLine(R, { answers: { 'brain.pick': (b) => ({ ok: true, result: { brain: b.brain, phone: structuredClone(pick) } }) } });
  const mac = (settings) => freeMac({ chosen: { id: PICKED.id, name: PICKED.name, paid: true, settings } });
  const told = async () => { await sync(w); await sync(line); const c = line.of('brains').at(-1).body.chosen; assert.deepEqual([c.id, c.yours, c.settings.level, c.settings.maxOutput, 'model' in c.settings], [PICKED.id, true, 'low', 1024, false]); return [c.settings.tools, c.settings.fast]; };
  await w.publish('brains', mac({ tools: ['webSearch'], fast: true })); assert.equal((await pickPaid(line)).ok, true);
  assert.deepEqual(await told(), [['webSearch'], true]);
  for (const [what, brains] of [['turned off at the Mac', mac({ tools: [] })], ['the Mac on a free brain', freeMac()]]) {
    await w.publish('brains', brains);
    assert.deepEqual(await told(), [[], undefined], what);
  }
  await w.publish('brains', mac({ tools: ['other', 'webSearch'], fast: true }));
  assert.deepEqual(await told(), [['webSearch', 'other'], true], 'on again: the phone’s own pick is whole');
});

test('Remote access’s own list names a phone’s brain only while it is the one that answers that phone', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } }), line = await phone(R, d);
  await w.publish('brains', freeMac()); assert.equal((await pickPaid(line)).ok, true);
  // Paid brain off at the Mac (the list loses it), or a card with no deep brain to change (Grok, Apple alone).
  for (const gone of [freeMac({ list: [{ id: 'local', name: 'Local' }] }), freeMac({ fixed: true })]) {
    await w.publish('brains', gone);
    assert.equal(await brainOf(R, d), undefined, JSON.stringify(gone));
    const t = await sayTurn(w, line); assert.equal('paid' in t, false, 'and its message carries none'); assert.equal((await answeredBy(R, t.id, {})).code, 200);
    await w.publish('brains', freeMac());
    assert.equal(await brainOf(R, d), PICKED.name, 'back with the brain it picks from');
  }
});

test('a phone whose line comes back is told its brain again, though it missed nothing numbered', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R, { answers: { 'brain.pick': mindPicks } });
  let line = await phone(R, d);
  await w.publish('brains', freeMac()); assert.equal((await pickPaid(line)).ok, true);
  const comeBack = async () => {
    await sync(line); const lastSeq = Math.max(...line.got.map((m) => m.seq ?? 0)), epoch = line.welcome.epoch;
    await line.cut(); return async () => { line = await phone(R, d, { hello: { lastSeq, epoch } }); await sync(line); assert.equal(line.welcome.body.resume, 'delta'); return line.of('brains'); };
  };
  // Kept over a broken line: told it is still its own.
  let told = await (await comeBack())();
  assert.deepEqual([told.length, told.at(-1)?.body.chosen.id, told.at(-1)?.body.chosen.yours], [1, PICKED.id, true]);
  // Cleared while it was away (Remote access off and on): told it is the Mac's again.
  const back = await comeBack();
  await R.mac('settings', { enabled: false }); await R.mac('settings', { enabled: true });
  told = await back();
  assert.deepEqual([told.length, told.at(-1)?.body.chosen.id, told.at(-1)?.body.chosen.paid], [1, 'local', false]);
});

test('a pick still being answered when Remote access goes off, or the phone’s line ends, is not kept', async () => {
  let release; const R = await rig(), d = await pair(R);
  const w = await windowLine(R, { answers: { 'brain.pick': (b) => new Promise((r) => { release = () => r(mindPicks(b)); }) } });
  await w.publish('brains', freeMac());
  for (const [what, meanwhile] of [
    ['off and on again', async () => { await R.mac('settings', { enabled: false }); await R.mac('settings', { enabled: true }); }],
    ['off', async () => { await R.mac('settings', { enabled: false }); }],
    ['the line ended', async (line) => { await line.cut(); }],
  ]) {
    await R.mac('settings', { enabled: true });
    const line = await phone(R, d);
    release = null; line.send('brain.pick', { brain: PICKED.id, settings: {} });
    await until(() => release, 'her mind is asked');
    await meanwhile(line);
    await sync(w); release(); await sync(w);
    await R.mac('settings', { enabled: true });
    assert.equal(await brainOf(R, d), undefined, what);
    const again = await phone(R, d);
    assert.equal('paid' in await sayTurn(w, again), false, what); assert.equal((await spent(R)).heldUsd, 0, what);
    const t = w.asked('turn').at(-1).body; assert.equal((await answeredBy(R, t.id, {})).code, 200);
    await again.cut();
  }
});

test('phoneBrain takes a phone’s brain field by field and nothing else; brainsFor shows it only while the Mac lists it', () => {
  assert.deepEqual(phoneBrain({ ...PICKED, extra: 'x', choice: { ...PICKED.choice, apiKey: 'x', fast: 'yes', tools: ['googleSearch', 'a b', 7, '<x>'] } }),
    { ...PICKED, choice: { ...PICKED.choice, tools: ['googleSearch'] } });
  assert.equal(phoneBrain({ ...PICKED, choice: { ...PICKED.choice, fast: true } }).choice.fast, true);
  for (const id of ['local:made-up', 'paid', 'PAID:x', 'paid:a b', 'paid:a/../b', 'paid:<script>', 'paid:x\n', 'paid:x";rm', `paid:${'x'.repeat(200)}`, 7, null]) assert.equal(phoneBrain({ ...PICKED, id }), null, String(id));
  for (const choice of [null, 'x', {}, { ...PICKED.choice, model: 'a b' }, { ...PICKED.choice, model: 'x'.repeat(101) }, { ...PICKED.choice, level: 'low\n' }, { ...PICKED.choice, maxOutput: 0 }, { ...PICKED.choice, maxOutput: 1.5 }, { ...PICKED.choice, maxOutput: '9' }]) assert.equal(phoneBrain({ ...PICKED, choice }), null, JSON.stringify(choice));
  for (const raw of [null, undefined, 'paid:x', 3, {}, { ...PICKED, name: '   ' }, { ...PICKED, name: 4 }]) assert.equal(phoneBrain(raw), null, JSON.stringify(raw));
  const name = phoneBrain({ ...PICKED, name: 'A\nB\u202e\u0000C' }).name;
  assert.ok(!/[\u0000-\u001f\u202e]/.test(name), JSON.stringify(name)); assert.equal(phoneBrain({ ...PICKED, name: 'n'.repeat(300) }).name.length, 80);
  const mac = freeMac();
  assert.equal(brainsFor(mac, null), mac); assert.equal(brainsFor(mac, { ...PICKED, id: 'paid:not-listed' }), mac); assert.equal(brainsFor(undefined, PICKED), undefined);
  assert.deepEqual(brainsFor(mac, PICKED).chosen, { id: PICKED.id, name: PICKED.name, paid: true, settings: { level: 'low', maxOutput: 1024, tools: [] }, yours: true });
  assert.equal(mac.chosen.id, 'local', 'what the Mac says is not changed');
});

/* ── after the security review ── */
test('a phone cannot set a limit that rounds to none; a limit is kept in whole cents', async () => {
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  for (const value of [1e-7, 0.004]) assert.equal((await line.ask('control.set', { control: 'phone-spend-cap', value })).ok, false, `${value}`);
  assert.equal((await spent(R)).capUsd, 5);
  assert.equal((await line.ask('control.set', { control: 'phone-spend-cap', value: 1.239 })).ok, true);
  assert.equal((await spent(R)).capUsd, 1.24);
  let kept = {}; const s = createPhoneSpend({ load: () => kept, save: (x) => { kept = x; } });
  assert.equal(s.setCap(1e-7), false); assert.equal(s.view().capUsd, 5);
});
test('what an answer cost is counted even when the turn began as free, once; an unpriced call counts as a hold', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  const say = async () => { const n = w.asked('turn').length; assert.equal((await line.ask('say', { text: 'x' })).ok, true); await until(() => w.asked('turn').length > n, 'the turn'); return w.asked('turn').at(-1).body.id; };
  const out = (id, more) => R.mac('outbox', { id, status: 'answered', reply: 'ok', ...more });
  await w.publish('brains', brains(false));
  const free = await say();
  assert.equal((await out(free, { spentUsd: 1.5 })).code, 200);
  assert.equal((await out(free, { spentUsd: 1.5 })).code, 409);
  assert.equal((await spent(R)).spentUsd, 1.5);
  assert.equal((await out(await say(), { spentUsd: 0, unpriced: 2 })).code, 200);
  assert.equal((await spent(R)).spentUsd, 2);
  // Free when asked, paid by the time it begins, and the limit is spent.
  const late = await say();
  await R.mac('settings', { remoteDailySpendCapUsd: 2 });
  await w.publish('brains', brains(true));
  const no = await R.mac('validate', { turnId: late });
  assert.deepEqual([no.code, no.body.code], [409, 'spend-cap']);
  assert.equal((await out(late, { status: 'refused' })).code, 200);
  await w.publish('brains', brains(false));
  await say();
  await R.mac('devices/revoke', { id: d.id });
  R.t += 600_001;
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [2, 0]);
});
test('turns whose answer never comes stop blocking after ten minutes, and their holds are settled', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R), line = await phone(R, d);
  await w.publish('brains', brains(true));
  for (let i = 0; i < 3; i++) assert.equal((await line.ask('say', { text: `${i}` })).ok, true);
  assert.equal((await line.ask('say', { text: 'four' })).code, 'busy');
  R.t += 600_001;
  assert.equal((await line.ask('say', { text: 'five' })).ok, true);
  assert.deepEqual([(await spent(R)).spentUsd, (await spent(R)).heldUsd], [0.75, 0.25]);
});

/** A phone that stops reading while much is waiting for it. */
for (const [what, lose] of [['Zero-egress goes on', (R) => { R.zero(true); R.link.prefChanged(CLOUD_PREFS_KEY, R.prefs[CLOUD_PREFS_KEY]); }], ['the phone is removed', (R, d) => R.mac('devices/revoke', { id: d.id })]]) {
  test(`when ${what}, what still waits for a slow phone is cut, not sent`, async () => {
    const R = await rig({ times: { egressLook: 600_000 } }), d = await pair(R), w = await windowLine(R), line = keep(R, await phoneLine(R.port, d));
    HEARD.splice(HEARD.indexOf(line), 1);
    line.socket.pause();
    const big = 'x'.repeat(190_000);
    for (let i = 0; i < 90; i++) w.send('tab.publish', { type: 'response.delta', body: { responseId: 'r', text: big } });
    await sync(w);
    await lose(R, d);
    await new Promise((r) => setImmediate(r));
    line.socket.resume();
    const end = await line.closed;
    assert.equal(end.code, 1006, 'the socket was reset: no goodbye behind a drained queue');
    assert.ok(line.of('response.delta').length < 90, `${line.of('response.delta').length} of 90 arrived`);
  });
  test(`when ${what}, a download already begun is cut off before its end`, async () => {
    const s = await shelfRig(), size = 20 * 1024 * 1024;
    writeFileSync(join(s.home, 'Papers', 'big.txt'), Buffer.alloc(size, 'a'));
    const R = await rig({ shelf: s.shelf }), d = await pair(R), line = await phone(R, d);
    const id = (await line.ask('file.find', { query: 'big' })).result.files[0].fileId, { url } = (await line.ask('file.open', { fileId: id })).result;
    const res = await new Promise((ok, no) => { const q = request({ host: '127.0.0.1', port: R.port, path: url, headers: phoneHeaders({ Origin: null }) }, ok); q.on('error', no); q.end(); });
    let got = 0; res.on('data', (c) => { got += c.length; }); res.pause();
    const over = new Promise((r) => { res.on('error', () => {}); res.on('close', r); });
    await lose(R, d);
    await new Promise((r) => setImmediate(r));
    res.resume(); await over;
    assert.ok(got < size && !res.complete, `${got} of ${size} arrived`);
  });
}
test('an answer that finishes after the settings became unreadable is not sent', async () => {
  const s = await shelfRig(); let release, scanning = false;
  const shelf = { ...s.shelf, scan: async (id) => { scanning = true; await new Promise((r) => { release = r; }); return s.shelf.scan(id); } };
  const R = await rig({ shelf, times: { egressLook: 600_000 } }), d = await pair(R), line = await phone(R, d);
  const id = line.send('file.find', { query: 'notes' });
  await until(() => scanning, 'the scan');
  R.broken = true; release();
  assert.equal((await gone(line)).code, 4003);
  assert.ok(!line.got.some((m) => m.type === 'ack' && m.body.id === id));
});

test('before proof: empty pieces, too many pieces, a ping flood and a large first message each end the line', async () => {
  const R = await rig();
  const stranger = async () => keep(R, await openLine({ port: R.port, headers: phoneHeaders() }));
  const flood = (first, next, n) => Buffer.concat([first, ...Array(n).fill(next)]);
  for (const piece of ['', 'x']) {
    const line = await stranger();
    line.bytes(flood(frame(OP.text, piece, { fin: false }), frame(OP.continuation, piece, { fin: false }), 4096));
    assert.equal((await line.closed).code, 1008, `pieces of ${piece.length}`);
  }
  const pinger = await stranger(); pinger.socket.pause();
  pinger.bytes(flood(frame(OP.ping, 'p'), frame(OP.ping, 'p'), 200));
  await until(() => { pinger.socket.resume(); return !!pinger.ended; }, 'the ping flood to end the line');
  const loud = await stranger(); loud.raw('x'.repeat(8193));
  assert.equal((await loud.closed).code, 1009);
  const d = await pair(R), known = await phone(R, d);
  known.raw(JSON.stringify({ v: 1, id: 'a-large-ping-000001', type: 'ping', at: START, tz: 'UTC', body: { pad: 'x'.repeat(20_000) } }));
  await known.until((m) => m.type === 'pong', 'a proved device may send more');
});

/* v6.9 S2 (Gate 0): both used to depend on who was faster. */
test('one that is refused while it is still sending is told why, over the line and over plain HTTP', async () => {
  const R = await rig();
  const line = keep(R, await openLine({ port: R.port, headers: phoneHeaders() })), large = frame(OP.text, 'x'.repeat(60_000));
  line.socket.pause();   // it goes on writing for a while before it looks
  for (let k = 0; k < 4; k++) { line.bytes(large.subarray(k * 9000, (k + 1) * 9000)); await new Promise((r) => setTimeout(r, 5)); }
  line.socket.resume();
  assert.deepEqual((({ code }) => code)(await line.closed), 1009, 'the goodbye, not a line that was reset');
  // More than one whole message after the goodbye: it is not read for ever.
  const loud = keep(R, await openLine({ port: R.port, headers: phoneHeaders() })); let over = false; void loud.closed.then(() => { over = true; });
  loud.socket.on('error', () => {}); for (let k = 0; k < 400 && !over && !loud.socket.destroyed; k++) { loud.bytes(large); await new Promise((r) => setImmediate(r)); }
  await loud.closed; assert.ok(loud.socket.bytesWritten < 400 * 60_000, 'cut before he had sent it all');
  const post = (path, body, type = 'image/jpeg') => http(R.port, path, { method: 'POST', headers: phoneHeaders({ 'Content-Type': type }), body });
  for (let i = 0; i < 10; i++) { const r = await post(`/link/v1/look/${'A'.repeat(43)}`, Buffer.alloc(6 * 1024 * 1024 + 1)); assert.deepEqual([r.status, r.json?.reason], [404, 'gone'], `try ${i + 1}`); }
});

test('the real launcher answers an address it cannot read, and goes on', { timeout: 40_000 }, async () => {
  const dir = newDir(), port = await freePort();
  mkdirSync(join(dir, 'store'));
  const env = { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(port), LOCAI_REMOTE_TEST_PORT: String(await freePort()), LOCAI_LAUNCHER_ONLY: '1', LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: 'http://127.0.0.1:9',
    LOCAI_TAI_STORE_DIR: join(dir, 'store'), LOCAI_TAI_HOME_DIR: join(dir, 'home'), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: join(dir, 'remote'), LOCAI_TAI_SHELF_DIR_FOR_TESTS: join(dir, 'shelf'), LOCAI_TAI_TRIGGERS_DIR_FOR_TESTS: join(dir, 'triggers') };
  const child = spawn(process.execPath, ['scripts/dev-local.mjs'], { cwd: join(import.meta.dirname, '../..'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    let log = '';
    await new Promise((ok, no) => { const read = (c) => { log += c; if (/listening on/.test(log)) ok(); }; child.stdout.on('data', read); child.stderr.on('data', read); child.once('exit', (code) => no(new Error(`the launcher stopped (${code}): ${log.slice(-600)}`))); });
    const raw = (headers) => new Promise((ok, no) => { let got = ''; const s = connect(port, '127.0.0.1', () => s.write(`GET // HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n${headers}\r\n`)); s.on('data', (c) => { got += c; s.end(); }); s.on('close', () => ok(got.split('\r\n')[0])); s.on('error', no); });
    assert.match(await raw('Connection: close\r\n'), / 400 /);
    assert.match(await raw(`Connection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n`), / 40\d /);
    assert.equal((await http(port, '/tai/link/status', { headers: { 'x-locai-client': 'locai-app' } })).status, 200);
    assert.equal(child.exitCode, null);
  } finally {
    if (child.exitCode === null) { const over = new Promise((r) => child.once('exit', r)); child.kill('SIGTERM'); await over; }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a ticket is refused to another site’s page and works only from the page it was given to', async () => {
  const R = await rig();
  const ask = (more) => http(R.localPort, '/tai/link/ticket', { method: 'POST', headers: { Origin: PAGE, 'x-locai-client': 'locai-app', ...more } });
  for (const site of ['same-site', 'cross-site']) assert.equal((await ask({ 'Sec-Fetch-Site': site })).status, 403, site);
  const ticket = (await ask({ 'Sec-Fetch-Site': 'same-origin' })).json.ticket;
  assert.equal((await localOpen(R, { ticket, headers: { Origin: 'http://localhost:3000' } })).status, 403);
  assert.equal((await localOpen(R)).status, 101);
});
test('Vite gives a page on another port no leave to call the launcher', { timeout: 40_000 }, async () => {
  const { createServer: vite } = await import('vite'), root = join(import.meta.dirname, '../..');
  const server = await vite({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'silent', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    assert.equal(server.config.server.cors, false); assert.equal(server.config.preview.cors, false);
    await server.listen();
    const r = await http(server.httpServer.address().port, '/launcher/tai/link/ticket', { method: 'OPTIONS', headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-locai-client' } });
    assert.equal(r.headers['access-control-allow-origin'], undefined);
  } finally { await server.close(); }
});

/** A card being answered when the window gives no word of how it ended. */
async function unsure(t, lose) {
  const R = await rig(), d = await pair(R);
  const w = await windowLine(R, { answers: { 'approval.check': () => ({ ok: true, result: { capabilityId: card('x').capabilityId, arguments: card('x').arguments } }), 'approval.settle': () => new Promise(() => {}) } });
  const line = await phone(R, d);
  await w.publish('approval.asked', card('req-1'));
  const yes = d.yes((await line.ask('approval.challenge', { requestId: 'req-1' })).result);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const answered = line.of('ack').length;
  line.send('approve', yes);
  await spin(() => w.asked('approval.settle').length === 1, 'the settle');
  const pongs = w.of('pong').length; w.send('ping'); await spin(() => w.of('pong').length > pongs, 'the window’s ack read');
  await lose(t, w);
  await spin(() => line.of('ack').length > answered, 'the answer to the yes');
  t.mock.timers.reset();
  return { R, w, line, yes, asked: w.asked('approval.settle')[0], ack: line.of('ack').at(-1).body };
}
test('a settle the window began and never finished is “did not say”, not gone; its later word still reaches the phone', async (t) => {
  const { w, line, yes, ack } = await unsure(t, (t2) => t2.mock.timers.tick(10_000));
  assert.deepEqual([ack.ok, ack.code], [false, 'failed']); assert.match(ack.reason, /did not say/);
  assert.equal(line.of('approval.settled').length, 0);
  assert.equal((await line.ask('approve', yes)).code, 'already-settled');
  await w.publish('approval.settled', { requestId: 'req-1', outcome: 'approved', by: 'owner on this Mac' });
  assert.equal((await line.until((m) => m.type === 'approval.settled', 'how it ended')).body.outcome, 'approved');
  const asked = w.got.find((m) => m.type === 'tab.request');
  assert.equal(typeof asked.body.until, 'number');
});
test('a window whose line drops after it began a settle: the phone is told nobody knows, not that it is gone', async (t) => {
  const { ack } = await unsure(t, (_t, w) => w.cut());
  assert.deepEqual([ack.ok, ack.code], [false, 'failed'], ack.reason);
});

test('a value cannot pass for another field, or hide or turn text, in what an approval shows', () => {
  const a = { capabilityId: 'tai_calendar_create', arguments: { title: 'Lunch\nstart: 2031-01-01\r\nx\u2028y', note: 'a\u202eb\u200bc\u0000d\u001be' } };
  const shown = shownText(a);
  assert.equal(shown.split('\n').length, 3);
  for (const code of ['202e', '200b', '0000', '001b']) assert.ok(shown.includes(`\\u${code}`), code);
  // eslint-disable-next-line no-control-regex -- these are what must not be in it
  assert.ok(!/[\u0000-\u0009\u000b-\u001f\u200b\u202e\u2028]/.test(shown));
  assert.equal(shownText(structuredClone(a)), shown);
});

test('with nothing able to be written down, stopping and tightening still happen; saying, approving and making do not', async () => {
  const R = await rig(), d = await pair(R), c = composer();
  const w = await windowLine(R, { capabilities: ['generate'], answers: { 'approval.check': () => ({ ok: true, result: { capabilityId: card('x').capabilityId, arguments: card('x').arguments } }) } });
  await w.publish('composer', c);
  const line = await phone(R, d);
  await w.publish('approval.asked', card('req-1')); await w.publish('approval.asked', card('req-2'));
  const yes = d.yes((await line.ask('approval.challenge', { requestId: 'req-1' })).result);
  mkdirSync(join(R.dir, 'link-intents.jsonl'));
  for (const [type, body] of [['say', { text: 'x' }], ['approve', yes], ['make', { contract: c.contract, request: {} }]]) assert.equal((await line.ask(type, body)).code, 'failed', type);
  assert.deepEqual(w.requests.filter((r) => ['turn', 'approval.settle', 'make'].includes(r.kind)), []);
  for (const [type, body] of [['stop', { responseId: 'r' }], ['decline', { requestId: 'req-2' }], ['control.set', { control: 'cap:thing', value: false }], ['floor.take', {}]]) assert.equal((await line.ask(type, body)).ok, true, type);
  assert.deepEqual(w.requests.filter((r) => r.kind !== 'approval.check').map((r) => r.kind), ['stop', 'approval.settle', 'control']);
});
test('removing a phone and turning Remote access off hold although the state cannot be written', async () => {
  const R = await rig(), d = await pair(R), other = await pair(R, 'Other'), line = await phone(R, d), second = await phone(R, other);
  rmSync(join(R.dir, 'state.json')); mkdirSync(join(R.dir, 'state.json'));
  assert.equal((await R.mac('devices/revoke', { id: d.id })).code, 200);
  assert.equal((await gone(line)).code, 4004);
  const again = keep(R, await openLine({ port: R.port, headers: phoneHeaders() }));
  again.send('hello', helloBody({ device: d.id }));
  again.send('proof', { signature: d.proof(await again.until((m) => m.type === 'challenge', 'challenge')) });
  assert.equal((await gone(again)).code, 4001);
  assert.equal((await R.mac('settings', { enabled: false })).code, 200);
  assert.equal((await gone(second)).code, 4005);
  await assert.rejects(openLine({ port: R.port, headers: phoneHeaders() }), /ECONNREFUSED/);
});

test('the same id for something else is invalid and not done; for the same thing it is answered again', async () => {
  const R = await rig(), d = await pair(R), w = await windowLine(R), line = await phone(R, d), id = 'one-id-000000000001';
  assert.equal((await line.ask('memory.remove', { memoryId: 'm1' }, id)).ok, true);
  for (const [type, body] of [['memory.remove', { memoryId: 'm2' }], ['errand.close', { errandId: 'm1' }]]) assert.equal((await fresh(line, type, body, id)).code, 'invalid', type);
  assert.equal((await fresh(line, 'memory.remove', { memoryId: 'm1' }, id)).again, true);
  assert.equal(w.requests.filter((r) => r.kind !== 'state').length, 1);
});
test('one device’s many ids push out only its own oldest', async () => {
  const table = createIntentTable({ file: join(newDir(), 'intents.jsonl'), now: () => START });
  let ran = 0; const ask = (whose, i) => table.once(whose, { id: `id-${i}`, type: 'say', body: {} }, async () => { ran++; return { ok: true }; });
  await ask('other', 0); await ask('mac', 0);
  for (let i = 0; i <= MAX_EACH; i++) await ask('dev', i);
  ran = 0;
  assert.equal((await ask('other', 0)).again, true); assert.equal((await ask('mac', 0)).again, true);
  assert.equal((await ask('dev', MAX_EACH)).again, true);
  assert.equal(ran, 0);
  assert.equal((await ask('dev', 0)).again, undefined);
});
test('removing a phone that is not paired is not found', async () => {
  const R = await rig(), d = await pair(R), line = await phone(R, d);
  assert.equal((await line.ask('control.set', { control: 'device:dev-nobody', value: false })).code, 'not-found');
});

/* ── fixtures: recorded sessions, replayed against the real server ── */
const counter = () => { let n = 0; return (size) => { const out = []; for (let have = 0; have < size; have += 32) out.push(createHash('sha256').update(`fixture-${++n}`).digest()); return Buffer.concat(out).subarray(0, size); }; };
const plain = (m) => JSON.parse(JSON.stringify(m).replace(/rt-[0-9a-f]{12}/g, 'rt-000000000000').replace(/"until":\d+/g, `"until":${START}`));
/** A rig with one phone already paired (its public key only), a fixed clock and fixed randomness. */
async function fixtureRig(device) {
  const dir = mkdtempSync(join(tmpdir(), 'tia-link-'));
  writeFileSync(join(dir, 'state.json'), JSON.stringify({ schema: 'locai-remote/1', enabled: true, ownerLogin: OWNER, devices: [{ id: device.id, name: 'iPhone', publicKey: device.publicKey, consentKey: null, tokenHash: '', pairedAt: START, lastSeenAt: START, revokedAt: null }] }));
  const R = await rig({ dir, setup: false, random: counter(), times: { pingEvery: 600_000, egressLook: 600_000, tabAck: 30_000 } });
  const lines = {}, read = {};
  R.on = async (name) => {
    if (lines[name]) return lines[name];
    read[name] = 0;
    return (lines[name] = name.startsWith('window') ? await localOpen(R) : keep(R, await openLine({ port: R.port, headers: phoneHeaders() })));
  };
  R.next = async (name) => { const l = await R.on(name), i = read[name]++; await l.until(() => l.got.length > i, `message ${i} on ${name}`); return l.got[i]; };
  return R;
}
const SESSIONS = {
  'say-and-answer': { about: 'A window holds her; a phone says something and hears the answer.', run: async (s) => {
    await s.window(); await s.phone('phone');
    s.client('phone', 'say', { text: 'What is on today?' }); await s.home('window', 1); await s.home('phone', 1);
    s.client('window', 'tab.ack', { requestId: s.last('window').body.requestId });
    s.client('window', 'tab.result', { requestId: s.last('window').body.requestId, ok: true });
    for (const [type, body] of [['turn.user', { turnId: 'turn-1', text: 'What is on today?', where: 'window' }], ['response.started', { responseId: 'reply-1', turnId: 'turn-1', where: 'window' }], ['response.delta', { responseId: 'reply-1', text: 'Lunch at noon.' }], ['response.completed', { responseId: 'reply-1', text: 'Lunch at noon.' }]]) {
      s.client('window', 'tab.publish', { type, body }); await s.home('phone', 1);
    }
  } },
  'resume-delta': { about: 'A phone’s line drops; it comes back with lastSeq and gets what it missed.', run: async (s) => {
    await s.window(); await s.phone('phone');
    s.client('window', 'tab.publish', { type: 'notice', body: notice(1) }); await s.home('phone', 1);
    const { seq, epoch } = s.last('phone');
    await s.drop('phone');
    for (const n of [2, 3]) s.client('window', 'tab.publish', { type: 'notice', body: notice(n) });
    s.client('window', 'ping', {}); await s.home('window', 1);
    await s.phone('phone-again', { lastSeq: seq, epoch }, 2);
  } },
  approval: { about: 'A card her mind raised, challenged and signed on the phone.', run: async (s) => {
    await s.window(); await s.phone('phone');
    s.client('window', 'tab.publish', { type: 'approval.asked', body: card('req-1') }); await s.home('phone', 1);
    s.client('phone', 'approval.challenge', { requestId: 'req-1' }); await s.home('window', 2);   // the card, then the question whether it still waits
    const answer = (result) => { const { requestId } = s.last('window').body; s.client('window', 'tab.ack', { requestId }); s.client('window', 'tab.result', { requestId, ok: true, ...(result ? { result } : {}) }); };
    answer({ capabilityId: card('req-1').capabilityId, arguments: card('req-1').arguments }); await s.home('phone', 1);
    s.client('phone', 'approve', s.device.yes(s.last('phone').body.result)); await s.home('window', 1);
    answer(); await s.home('phone', 2); await s.home('window', 1);
  } },
  'zero-egress': { about: 'A phone turns Zero-egress on: it is answered, then shut with 4003.', run: async (s) => {
    await s.window(); await s.phone('phone');
    s.client('phone', 'control.set', { control: 'zero-egress', value: true }); await s.home('phone', 1); await s.home('window', 2);
  } },
};
/** Plays a session by its script and writes down what went each way. */
async function record(name, { about, run }) {
  const device = makeDevice(); device.id = `dev-fixture-${name}`;
  const publicKey = publicKeyOf(device.jwk), R = await fixtureRig({ id: device.id, publicKey }), messages = [], got = {};
  let n = 0;
  const s = {
    device,
    client(line, type, body) { const message = { v: 1, id: `${name}-${String(++n).padStart(4, '0')}-client`, type, at: START, tz: 'UTC', body }; messages.push({ from: 'client', line, message }); pending = pending.then(async () => (await R.on(line)).raw(JSON.stringify(message))); },
    async home(line, count) { await pending; for (let i = 0; i < count; i++) { const message = await R.next(line); got[line] = message; messages.push({ from: 'home', line, message: plain(message) }); } },
    last: (line) => got[line],
    async window() { s.client('window', 'hello', helloBody({ tz: 'UTC', window: { id: 'window-0001', mind: true, visible: true, capabilities: [] } })); await s.home('window', 4); },   // welcome, snapshot, chrome.status, tab.phones
    async phone(line, more = {}, missed = null) {
      s.client(line, 'hello', helloBody({ tz: 'UTC', device: device.id, ...more })); await s.home(line, 1);
      s.client(line, 'proof', { signature: device.proof(got[line]) }); await s.home(line, 1 + (missed ?? 1)); await s.home('window', 1);   // tab.phones
    },
    async drop(line) { await pending; const l = await R.on(line); await l.cut(); messages.push({ from: 'client', line, drop: true }); await s.home('window', 1); },   // tab.phones
  };
  let pending = Promise.resolve();
  await run(s); await pending;
  writeFileSync(join(FIXTURES, `${name}.json`), `${JSON.stringify({ about, device: { id: device.id, publicKey }, messages }, null, 1)}\n`);
}
if (process.env.LINK_FIXTURES === 'record') test('record the fixtures', async () => { for (const [name, s] of Object.entries(SESSIONS)) await record(name, s); });

const fixtureFiles = () => readdirSync(FIXTURES).filter((f) => f.endsWith('.json'));
test('the recorded sessions are small, hold no private key, and every message fits the contract', () => {
  assert.deepEqual(fixtureFiles().sort(), Object.keys(SESSIONS).map((n) => `${n}.json`).sort());
  for (const f of fixtureFiles()) {
    const text = readFileSync(join(FIXTURES, f), 'utf8'), fx = JSON.parse(text);
    assert.ok(text.length <= 256 * 1024); assert.ok(!/"d"\s*:|PRIVATE/.test(text));
    let nonce = null, epoch = null;
    for (const m of fx.messages) {
      if (m.drop) continue;
      const read = m.from === 'home' ? readEvent(m.message) : readIntent(m.message);
      assert.ok(read.ok, `${f}: ${read.error}`);
      if (m.message.type === 'challenge') { nonce = m.message.body.nonce; epoch = m.message.epoch; }
      if (m.message.type === 'proof') assert.ok(signedBy(fx.device.publicKey, proofText(nonce, fx.device.id, epoch), m.message.body.signature), `${f}: proof`);
      if (m.message.type === 'approve') assert.ok(signedBy(fx.device.publicKey, approveText(m.message.body.digest, fx.device.id), m.message.body.signature), `${f}: yes`);
    }
  }
});
for (const name of Object.keys(SESSIONS)) {
  test(`the server answers the recorded ${name} session as it did`, async () => {
    const fx = JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), 'utf8')), R = await fixtureRig(fx.device);
    for (const [i, m] of fx.messages.entries()) {
      if (m.drop) await (await R.on(m.line)).cut();
      else if (m.from === 'client') (await R.on(m.line)).raw(JSON.stringify(m.message));
      else assert.deepEqual(plain(await R.next(m.line)), m.message, `message ${i} on ${m.line}`);
    }
  });
}

/* ── 13. the contract ── (last: it reads what every test above heard) */
test('every message type has a schema, and every message the server sent fits it', () => {
  for (const [kind, list] of [['event', EVENTS], ['intent', INTENTS]]) for (const t of list) { const s = LINK_SCHEMA.$defs[kind][t]; assert.ok(s.type || s.$ref, `${kind} ${t}`); }
  for (const t of [...LINK.published, ...LINK.localOnly.events]) assert.ok(EVENTS.includes(t), t);
  for (const t of LINK.localOnly.intents) assert.ok(INTENTS.includes(t), t);
  const bad = [];
  let count = 0;
  for (const line of HEARD) for (const m of line.got) { count++; const r = readEvent(m); if (!r.ok) bad.push(`${m.type}: ${r.error}`); else assert.ok(!m.body || canonicalJson(r.message.body).length <= canonicalJson(m.body).length); }
  assert.deepEqual([...new Set(bad)], []); assert.ok(count > 100, `${count} messages`);
});

test('a page that was reloading takes the phone’s message once its line is back: it is not lost, and it is done once', async () => {
  let there = true, asked = 0; const kept = {};
  const R = await rig({ home: { available: () => there, ask: async () => { asked++; there = false; kept.window = await windowLine(R, { answers: { turn: () => ({ ok: true }) } }); return { ok: false, code: 'tia-not-available', reason: 'TIA is in your open LocAI window.' }; } } });
  const d = await pair(R), line = await phone(R, d);
  assert.equal((await line.ask('say', { text: 'made-up question' })).ok, true);
  for (let i = 0; i < 200 && !kept.window?.asked('turn').length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(asked, 1); assert.deepEqual(kept.window.asked('turn').map((r) => [r.body.text, r.body.via]), [['made-up question', 'link']]);
});
