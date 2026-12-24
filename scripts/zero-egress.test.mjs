// v6.8.8.13 session 1, Gate 0.3: with Zero-egress on, or his cloud settings damaged, the launcher sends nothing out. The page's half is
// tests/provider-wire/v68813-zero-egress.ts. Real here: scripts/zero-egress.mjs, the preferences store on disk, the launcher's own
// services wired as dev-local.mjs starts them (createLocalServices, fixture apps, every outbound fetch counted), Apple's
// private-cloud client, and a booking on a real site over a stand-in browser. On and damaged: 0 requests; off: the request is made.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLOUD_PREFS_KEY, readCloudRecord, zeroEgressReader, zeroEgressWhy, zeroEgressLine, ZERO_EGRESS_ON, ZERO_EGRESS_UNREADABLE } from './zero-egress.mjs';
import { createBrowserStore } from './tai-store/browser-store.mjs';
import { createPccService } from './locai-pcc-service.mjs';
import { createLocalServices } from './locai-local-services.mjs';
import { createBookingService } from './tai-standing/booking.mjs';
import { sendsOut } from './tai-native/services.mjs';

const made = [], tmp = () => { const d = mkdtempSync(join(tmpdir(), 'locai-zero-egress-')); made.push(d); return d; };
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const ON = JSON.stringify({ zeroEgress: true }), OFF = JSON.stringify({ zeroEgress: false });
const file = (raw) => JSON.stringify(raw == null ? {} : { [CLOUD_PREFS_KEY]: raw });
/** prefs.json as it is on disk, whether a request may go, and the words of the refusal. */
const WAYS = [['on', file(ON), false, /Zero-egress is on/], ['a damaged record', file('{"zeroEgress":"yes"}'), false, /could not be read/], ['a damaged file', '{"locai', false, /could not be read/], ['off', file(OFF), true], ['never saved', null, true]];

test('one reading: missing is off, whole is what he chose, anything else is on', () => {
  for (const raw of [null, undefined, OFF, '{}', '{"appleCloud":false}', { zeroEgress: false }]) assert.equal(zeroEgressWhy(raw), null, JSON.stringify(raw));
  for (const raw of [ON, { zeroEgress: true }]) assert.equal(zeroEgressWhy(raw), ZERO_EGRESS_ON);
  for (const raw of ['', '{', 'null', '[]', '"x"', '1', '{"zeroEgress":1}', '{"zeroEgress":false,"macgptShare":"no"}']) { assert.equal(zeroEgressWhy(raw), ZERO_EGRESS_UNREADABLE, raw); assert.equal(readCloudRecord(raw).state, 'damaged'); }
  assert.equal(zeroEgressReader(() => { throw new Error('disk'); })(), ZERO_EGRESS_UNREADABLE, 'a store that throws blocks');
  for (const none of [null, undefined, 'x']) assert.equal(zeroEgressReader(() => none)(), ZERO_EGRESS_UNREADABLE);
  assert.equal(zeroEgressReader(() => ({}))(), null);
  assert.match(zeroEgressLine(ZERO_EGRESS_ON), /Turn it off in TIA › Abilities › Overview\.$/); assert.match(zeroEgressLine(ZERO_EGRESS_UNREADABLE), /Choose again in/);
});

test('the store: a damaged prefs.json is not "never saved"; it is kept beside, and stays closed until he chooses', () => {
  const dir = tmp(), path = join(dir, 'prefs.json'), why = (s) => zeroEgressReader(() => s.prefs())();
  assert.equal(why(createBrowserStore({ dir })), null, 'no file yet');
  for (const bad of ['{"locai:tai:cloud', '', '[]', 'null']) {
    writeFileSync(path, bad); const s = createBrowserStore({ dir });
    assert.equal(why(s), ZERO_EGRESS_UNREADABLE, JSON.stringify(bad)); assert.equal(readFileSync(join(dir, 'prefs.damaged.json'), 'utf8'), bad, 'a copy is kept');
    assert.equal(readFileSync(path, 'utf8'), bad, 'reading changes nothing');
  }
  const s = createBrowserStore({ dir }); s.setPref('locai:tai:voice:v1', 'a');
  assert.equal(why(createBrowserStore({ dir })), ZERO_EGRESS_UNREADABLE, 'another preference, and a restart, do not open it');
  assert.equal(s.importFromBrowser({ prefs: { [CLOUD_PREFS_KEY]: OFF } }).imported.prefs, 0, 'nor does the browser’s copy');
  const told = []; const again = createBrowserStore({ dir, onPref: (k) => { told.push(k); throw new Error('a listener'); } });
  assert.deepEqual(again.setPref(CLOUD_PREFS_KEY, OFF), { ok: true }); assert.deepEqual(told, [CLOUD_PREFS_KEY]); assert.equal(why(createBrowserStore({ dir })), null, 'he chose');
  if (process.getuid?.() !== 0) { chmodSync(path, 0); assert.equal(why(createBrowserStore({ dir })), ZERO_EGRESS_UNREADABLE, 'there and unreadable'); chmodSync(path, 0o600); }
  assert.ok(existsSync(join(dir, 'prefs.damaged.json')));
});

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
/** The launcher's own services over fixture apps, with every request it would send out counted. */
async function launcher(prefs) {
  const store = tmp(), root = tmp(), sent = [];
  if (prefs != null) writeFileSync(join(store, 'prefs.json'), prefs);
  const env = { LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_STORE_DIR: store, LOCAI_TAI_VOICE_PREVIEWS_DIR: tmp() };
  const fetchImpl = async (url) => { sent.push(new URL(String(url)).hostname); return Response.json({ name: 'auth_tokens/made-up', value: 'made-up', expires_at: 9_999_999_999 }); };
  const local = createLocalServices({ selfRoot: root, envValue: (k) => env[k], platform: 'linux', fetchImpl, log: () => {} });
  await local.taiReady;
  const server = createServer(async (req, res) => {
    const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await local.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  return { sent, post, local, close: async () => { await local.tai.native.shutdown(); local.shutdown(); server.closeAllConnections(); await new Promise((r) => server.close(r)); } };
}
const GEMINI = { purpose: 'tai-gemini-live', profileId: 'gemini-live-free', tier: 'free', apiKey: 'made-up', audioEgressConsent: true, persona: 'TIA', capMs: 60_000 };
/** Each route that sends something out by itself: the host it asks. */
const MINTS = [['/tai/gemini/auth-token', GEMINI, 'generativelanguage.googleapis.com'], ['/tai/xai/client-secret', { purpose: 'tai-live-session', apiKey: 'made-up' }, 'api.x.ai'], ['/tai/voices/preview', { provider: 'xai', voiceId: 'eve', text: 'Hi.', apiKey: 'made-up' }, 'api.x.ai']];
/** Each route that asks a Mac app to: refused before the app is asked. */
const APPS = [['/tai/native/web/search', { query: 'tides', taskId: 't' }], ['/tai/native/web/fetch', { url: 'https://a.example/', taskId: 't' }], ['/tai/native/web/fetch', { urls: ['https://a.example/'], taskId: 't' }],
  ['/tai/native/invoke', { app: 'browser', module: 'browser', op: 'open', args: { url: 'https://a.example/', taskId: 't' } }], ['/tai/native/invoke', { app: 'senses', module: 'apps', op: 'openURL', args: { url: 'https://www.google.com/search?q=tides' } }], ['/tai/native/invoke', { app: 'senses', module: 'media', op: 'play', args: { app: 'spotify', what: 'x', kind: 'song' } }]];

test('the launcher as it is wired: realtime voices, voice previews, web search and pages, his browser', async () => {
  for (const [way, prefs, open, words] of WAYS) {
    const l = await launcher(prefs);
    try {
      for (const [path, body, host] of MINTS) {
        l.sent.length = 0; const r = await l.post(path, body);
        if (open) assert.deepEqual(l.sent, [host], `${way} ${path}`);
        else { assert.deepEqual(l.sent, [], `${way} ${path}`); assert.equal(r.status, 403); assert.equal(r.body.code, 'ZERO_EGRESS'); assert.match(r.body.error, words); }
      }
      if (open && way !== 'off') continue;
      // off: the web routes go on to his consent; a call to a Mac app would wait for one to start, so there `sendsOut` (below) says what is let by
      for (const [path, body] of APPS.filter(([path]) => !open || path.startsWith('/tai/native/web/'))) {
        const r = await l.post(path, body), refused = r.status === 403 && r.body.code === 'ZERO_EGRESS';
        assert.equal(refused, !open, `${way} ${path} ${body.op ?? ''}: ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
        if (!open) assert.match(r.body.error, words);
      }
    } finally { await l.close(); }
  }
});

test('the launcher follows his switch as it changes, without a restart', async () => {
  const l = await launcher(file(OFF));
  try {
    assert.equal(l.local.tai.egressWhy(), null);
    assert.equal((await l.post('/tai/store/prefs/set', { key: CLOUD_PREFS_KEY, value: ON })).status, 200);
    assert.equal(l.local.tai.egressWhy(), ZERO_EGRESS_ON); assert.equal((await l.post('/tai/gemini/auth-token', GEMINI)).body.code, 'ZERO_EGRESS'); assert.deepEqual(l.sent, []);
  } finally { await l.close(); }
});

test('sendsOut: what leaves through a Mac app, and what this Mac serves itself', () => {
  for (const [m, op, a] of [['browser', 'open', { url: 'https://a.example' }], ['browser', 'navigate', { url: 'nonsense' }], ['browser', 'act', {}], ['browser', 'back', {}], ['browser', 'fetchPages', { urls: ['http://127.0.0.1:1/', 'https://a.example'] }], ['browser', 'fetchPages', {}], ['apps', 'openURL', { url: 'https://a.example' }], ['media', 'play', {}], ['media', 'play', { app: 'music' }], ['media', 'play', { app: 'spotify', search: false }]]) assert.equal(sendsOut(m, op, a), true, `${m}.${op}`);
  for (const [m, op, a] of [['browser', 'open', { url: 'http://127.0.0.1:4100/' }], ['browser', 'close', {}], ['browser', 'show', {}], ['browser', 'fetchPages', { urls: ['http://localhost:4100/'] }], ['apps', 'open', { name: 'Notes' }], ['apps', 'openURL', { url: 'http://localhost:3000/' }], ['media', 'control', {}], ['media', 'play', { app: 'music', search: false }], ['appleModel', 'respond', {}]]) assert.equal(sendsOut(m, op, a), false, `${m}.${op}`);
});

test('Apple’s private cloud: no call for a turn, a night’s sleep, a check-up or the proving call; the model on this Mac still answers', async () => {
  let why = null; const asked = [];
  const sse = ['{"choices":[{"delta":{"content":"Hi."}}]}', '{"choices":[{"delta":{},"finish_reason":"stop"}]}', '[DONE]'].map((d) => `data: ${d}\n\n`).join('');
  const { EventEmitter } = await import('node:events'), { PassThrough } = await import('node:stream');
  const child = () => Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), pid: 4242, kill() {} });
  const dir = tmp(), svc = createPccService({ selfRoot: dir, dir, platform: 'darwin', exists: () => true, checkContext: false, egress: () => why, setTimer: () => ({ unref() {} }), clearTimer: () => {},
    envValue: (k) => (k === 'LOCAI_PCC_PORT' ? '48731' : ''), sleep: () => new Promise((r) => setImmediate(r)),
    spawnImpl: (_c, args) => { const c = child(); if (args.includes('--help')) setImmediate(() => { c.stdout.write('Usage: fm serve\n  --port <n>\n  --host <h>\n'); c.emit('exit', 0, null); }); return c; },
    fetchImpl: async (url, init) => { if (String(url).endsWith('/health')) return new Response('ok'); asked.push(JSON.parse(init.body).model); return new Response(sse, { headers: { 'content-type': 'text/event-stream' } }); } });
  assert.equal((await svc.start()).state, 'ready'); asked.length = 0;
  const messages = [{ role: 'user', content: 'Hello.' }];
  for (const said of [ZERO_EGRESS_ON, ZERO_EGRESS_UNREADABLE]) for (const purpose of ['turn', 'sleep', 'checkup', 'probe', 'prove']) {
    why = said; const { text, receipt } = await svc.chat({ messages, purpose });
    assert.equal(text, ''); assert.equal(receipt.ok, false); assert.deepEqual(receipt.error, { code: 'zero-egress', body: said }, purpose);
  }
  assert.deepEqual(asked, []);
  assert.equal((await svc.chat({ messages, model: 'system' })).receipt.ok, true); assert.deepEqual(asked, ['system'], 'Apple’s model on this Mac');
  why = null; assert.equal((await svc.chat({ messages, purpose: 'sleep' })).text, 'Hi.'); assert.deepEqual(asked, ['system', 'pcc']);
  svc.shutdown();
});

test('a booking on a real site takes no step, one already under way included; the practice site on this Mac does', async () => {
  let why = null; const steps = [], PAGE = 'https://parkrdu.com/RaleighDurhamBooking/';
  const browser = async () => ({ close: async () => {}, call: async (op, args = {}) => { steps.push(op); if (op === 'observe') { why = midway; return { ok: true, result: { url: PAGE, origin: 'https://parkrdu.com', observationId: 'ob', elements: [] } }; } return { ok: true, result: { url: args.url ?? PAGE, text: 'ParkRDU' } }; } });
  let midway = null;
  const svc = createBookingService({ dir: tmp(), site: async () => ({ book: () => 'http://127.0.0.1:1/' }), browser, egress: () => why, pressWaitMs: 5 }), trip = { in: '2026-07-01', out: '2026-07-03' };
  for (const said of [ZERO_EGRESS_ON, ZERO_EGRESS_UNREADABLE]) { why = said; assert.deepEqual(await svc.start({ errandId: 'errand-a', site: 'parkrdu', ...trip }), { ok: false, code: 403, error: said }); }
  assert.deepEqual(steps, []); assert.deepEqual(svc.list(), []);
  why = null; const open = await svc.start({ errandId: 'errand-a', site: 'parkrdu', ...trip });
  assert.equal(open.ok, true); assert.ok(steps.includes('open') && steps.includes('observe'), 'off: it goes'); const taken = steps.length;
  why = ZERO_EGRESS_ON;
  for (const op of ['yes', 'provide', 'goOn', 'paid', 'check']) { const r = await svc[op]({ id: open.booking.id }); assert.equal(r.code, 403, op); assert.equal(r.error, ZERO_EGRESS_ON); assert.equal(r.booking.id, open.booking.id); }
  assert.equal(steps.length, taken, 'its open window is asked nothing more');
  midway = ZERO_EGRESS_ON; why = null; steps.length = 0; await svc.start({ errandId: 'errand-b', site: 'parkrdu', ...trip });
  assert.deepEqual(steps.filter((s) => s !== 'show'), ['open', 'observe'], 'turned on in the middle: no step after it');
  midway = null; why = ZERO_EGRESS_ON; steps.length = 0; await svc.start({ errandId: 'errand-c', site: 'practice', ...trip }); assert.ok(steps.includes('open'), 'the practice site is this Mac’s own');
  await svc.shutdown();
});
