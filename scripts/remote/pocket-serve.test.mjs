// The Home Screen app as the Mac serves it (v6.8.8.14 session 1): node --test scripts/remote/pocket-serve.test.mjs
// The real Remote access on a real socket, asked as Tailscale Serve would forward a phone's request, and the real packing of src/pocket/.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createTiaLink } from './tia-link.mjs';
import { createRemoteTai, REMOTE_ROUTES } from './remote-tai.mjs';
import { MANIFEST, POCKET_FILES, bundlePocket, createPocket } from './pocket-assets.mjs';
import { pocketIcon } from './pocket-icon.mjs';
import { FIRST_LIGHT_PATH, FIRST_LIGHT_SOUNDS } from './first-light-files.mjs';
import { REMOTE_PAGE } from './remote-page.mjs';
import { CLOUD_PREFS_KEY, zeroEgressReader } from '../zero-egress.mjs';
import { askHttp, OWNER, PHONE_HOST, phoneHeaders } from '../../tests/support/linkClient.mjs';

const START = Date.UTC(2031, 0, 5, 12), ROOT = join(import.meta.dirname, '../..');
const bundled = bundlePocket({ selfRoot: ROOT });   // packed once for every rig here
const pocket = createPocket({ selfRoot: ROOT, bundle: () => bundled });
const open = [];
afterEach(async () => { while (open.length) await open.pop().close(); });

const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const http = (port, path, o = {}) => askHttp(port, path, { headers: phoneHeaders({ Origin: null }), ...o });

async function rig({ pocket: p = pocket, triggers = null } = {}) {
  const R = { dir: mkdtempSync(join(tmpdir(), 'tia-pocket-')), prefs: {} };
  const egress = zeroEgressReader(() => R.prefs);
  R.link = createTiaLink({ dir: R.dir, now: () => START, egress, times: { pingEvery: 60_000 } });
  R.port = await freePort();
  R.remote = createRemoteTai({ dir: R.dir, port: R.port, link: R.link, egress, now: () => START, pocket: p, triggers });
  R.mac = async (path, body) => { let out; await R.remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  R.zero = (on) => { R.prefs[CLOUD_PREFS_KEY] = JSON.stringify({ zeroEgress: on }); };
  R.get = (path, o) => http(R.port, path, o);
  R.close = async () => { R.link.shutdown(); await R.remote.shutdown(); rmSync(R.dir, { recursive: true, force: true }); };
  open.push(R);
  assert.equal((await R.mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  return R;
}
const PAGES = ['/remote', '/remote/', '/pocket', '/pocket/'];
const directives = (csp) => Object.fromEntries(csp.split(';').map((d) => { const [name, ...rest] = d.trim().split(/\s+/); return [name, rest]; }));

test('every one of the app’s addresses for the page gives it, under a strict policy', async () => {
  const R = await rig();
  for (const path of PAGES) {
    const r = await R.get(path);
    assert.equal(r.status, 200, path); assert.match(r.headers['content-type'], /^text\/html/); assert.match(r.text, /<div id="root">/);
    const csp = r.headers['content-security-policy'], d = directives(csp);
    assert.deepEqual(d['default-src'], ["'none'"]); assert.deepEqual(d['script-src'], ["'self'"]);
    assert.ok(!csp.includes('unsafe-inline') && !csp.includes('unsafe-eval'), csp);
    for (const k of ['base-uri', 'form-action', 'frame-ancestors']) assert.deepEqual(d[k], ["'none'"], k);
    assert.deepEqual(d['connect-src'], ["'self'", `wss://${PHONE_HOST}`, `ws://${PHONE_HOST}`]);
  }
});

test('a malformed Host adds nothing to where the page may connect', async () => {
  const R = await rig();
  for (const host of ['mac.ts.net;script-src *', 'mac.ts.net other.example', 'user@evil.example']) {
    const r = await R.get('/remote/', { headers: phoneHeaders({ Origin: null, Host: host }) });
    assert.equal(r.status, 200, host);
    assert.deepEqual(directives(r.headers['content-security-policy'])['connect-src'], ["'self'"], host);
  }
});

test('the page holds no inline script or style and names no other host', async () => {
  const R = await rig(), html = (await R.get('/remote/')).text;
  assert.ok([...html.matchAll(/<script\b[^>]*>/g)].every(([tag]) => /\ssrc="\/remote\//.test(tag)));
  assert.equal([...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1].trim()).join(''), '');
  assert.ok(!/<style\b|\sstyle=|\son[a-z]+=|https?:|wss?:|(?:src|href)="\/\//i.test(html), html);
  assert.ok(!html.includes('%BUILD%'));
});

test('the manifest says TIA from /remote/, and each icon it names is a PNG of the size it says', async () => {
  const R = await rig(), r = await R.get('/remote/manifest.webmanifest');
  assert.equal(r.status, 200); assert.equal(r.headers['content-type'], 'application/manifest+json');
  const m = r.json;
  assert.deepEqual([m.name, m.short_name, m.start_url, m.scope, m.display, m.background_color, m.theme_color], ['TIA', 'TIA', '/remote/', '/remote/', 'standalone', '#05070f', '#05070f']);
  assert.ok(m.icons.length >= 3); assert.deepEqual(m, JSON.parse(JSON.stringify(MANIFEST)));
  for (const icon of [...m.icons, { src: '/remote/icon-180.png', sizes: '180x180' }]) {
    const p = await R.get(icon.src);
    assert.equal(p.status, 200, icon.src); assert.equal(p.headers['content-type'], 'image/png');
    assert.equal(p.buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(`${p.buf.readUInt32BE(16)}x${p.buf.readUInt32BE(20)}`, icon.sizes, icon.src);
  }
});

test('its scripts and styles are served, the worker for /remote/ with its build filled in', async () => {
  const R = await rig();
  for (const [path, type] of [['/remote/app.js', /^text\/javascript/], ['/remote/app.css', /^text\/css/], ['/remote/ears.js', /^text\/javascript/], ['/remote/sw.js', /^text\/javascript/]]) {
    const r = await R.get(path);
    assert.equal(r.status, 200, path); assert.match(r.headers['content-type'], type); assert.ok(r.buf.length > 0, path);
    assert.equal(r.headers['service-worker-allowed'], path === '/remote/sw.js' ? '/remote/' : undefined, path);
  }
  const sw = (await R.get('/remote/sw.js')).text, build = /app\.js\?v=([A-Za-z0-9_-]{12})"/.exec((await R.get('/remote/')).text)?.[1];
  assert.ok(build); assert.ok(!sw.includes('%BUILD%')); assert.ok(sw.includes(build), 'the worker knows the build the page asks for');
});

test('gzip when accepted, the same bytes unzipped; the same ETag gives 304', async () => {
  const R = await rig();
  for (const path of ['/remote/', '/remote/app.js', '/remote/app.css', '/remote/ears.js']) {
    const plain = await R.get(path), zipped = await R.get(path, { headers: phoneHeaders({ Origin: null, 'Accept-Encoding': 'gzip, br' }) });
    assert.equal(plain.headers['content-encoding'], undefined, path);
    if (plain.buf.length > 1400) { assert.equal(zipped.headers['content-encoding'], 'gzip', path); assert.ok(zipped.buf.length < plain.buf.length); }
    assert.deepEqual(zipped.headers['content-encoding'] === 'gzip' ? gunzipSync(zipped.buf) : zipped.buf, plain.buf, path);
    const again = await R.get(path, { headers: phoneHeaders({ Origin: null, 'If-None-Match': plain.headers.etag }) });
    assert.equal(again.status, 304, path); assert.equal(again.buf.length, 0); assert.equal(again.headers.etag, plain.headers.etag);
  }
});

test('the bundle is the phone’s own: no Node, none of LocAI’s screens or stores, nothing loaded from elsewhere', async () => {
  const b = await bundled;
  const allowed = [/^src\/pocket\//, /^contracts\//, /^scripts\/remote\/[^/]+\.mjs$/, /^src\/utils\/tai\/link\/(client|protocol|composerMath)\.ts$/, /^src\/utils\/tai\/pcmResampler\.ts$/, /^src\/utils\/tai\/standing\/todayTruth\.ts$/ /* v6.9 S1: what counts as a decision, pure; the phone counts with the Mac's own file */, /^src\/components\/tai\/(taiModel|horizon\/horizonBus)\.ts$/, /^node_modules\/(react|react-dom|scheduler)\//, /^node_modules\/pdfjs-dist\/legacy\/build\/pdf\.mjs$/, /^<define:/];
  assert.deepEqual(b.inputs.filter((i) => !allowed.some((a) => a.test(i))), []);
  const code = [b.app, b.ears, b.sw].join('\n');
  assert.ok(b.pdf.includes('GlobalWorkerOptions') && !code.includes('GlobalWorkerOptions'), 'the PDF reader is apart, and comes only when a PDF is opened');
  assert.ok(!/["'`]node:[a-z_/]+["'`]|\brequire\(["'`]/.test(code), 'no Node import');
  // What a library names without loading it: XML namespaces, React's error address and the schema's own dialect.
  const named = /^(?:http:\/\/www\.w3\.org\/|https:\/\/react\.dev\/errors\/|https:\/\/json-schema\.org\/)/;
  assert.deepEqual((code.match(/(?:https?|wss?):\/\/[A-Za-z0-9][^"'`\s)]*/g) ?? []).filter((u) => !named.test(u)), []);
  assert.ok(!/@import|url\(\s*["']?(?:https?:)?\/\//i.test(b.css), 'no remote style');
});

test('what is not one of the app’s files, or not asked properly, is never given', async () => {
  const R = await rig();
  const bad = ['/remote/app.js.map', '/remote/../package.json', '/remote/%2e%2e/package.json', '/remote/..%2fpackage.json', '/remote/%2e%2e%2fpackage.json', '/remote/../../scripts/remote/remote-tai.mjs', '/remote/....//package.json', '//remote/app.js', '/remote//app.js', '/pocket//', '/remote/%61pp.js', '/remote/index.html', '/remote/main.tsx', '/src/pocket/main.tsx', '/src/pocket/index.html', '/remote/constructor', '/__proto__', '/remote/legacy/'];
  const refusedOnly = (r, what) => { assert.equal(r.status, 404, what); assert.ok(r.json?.error && Object.keys(r.json).every((k) => k === 'error' || k === 'reason'), what); assert.ok(r.buf.length < 200, what); };
  for (const path of bad) refusedOnly(await R.get(path), path);
  for (const method of ['POST', 'PUT', 'DELETE']) for (const path of ['/remote/', '/remote/app.js', '/remote/sw.js', '/remote/legacy']) refusedOnly(await R.get(path, { method }), `${method} ${path}`);
});

const APP = [...Object.keys(POCKET_FILES), '/remote/legacy'];
test('without his login, through Funnel or from another site: 403 for every file', async () => {
  const R = await rig();
  for (const path of APP) {
    assert.ok(REMOTE_ROUTES.includes(`GET ${path}`), path);
    for (const [more, reason] of [[{ 'Tailscale-User-Login': null }, 'identity'], [{ 'Tailscale-User-Login': 'stranger@example.com' }, 'identity'], [{ 'Tailscale-Funnel-Request': '?1' }, 'funnel'], [{ Origin: 'https://evil.example' }, 'origin']]) {
      const r = await R.get(path, { headers: phoneHeaders({ Origin: null, ...more }) });
      assert.equal(r.status, 403, `${path} ${reason}`); assert.equal(r.json.reason, reason);
    }
  }
});

test('Zero-egress shuts every address of the app, and off again serves it', async () => {
  const R = await rig();
  assert.equal((await R.get('/remote/')).status, 200);
  R.zero(true);
  for (const [path, o] of [...APP.map((p) => [p]), ['/remote/api/ask', { method: 'POST', body: { ping: true } }]]) {
    const r = await R.get(path, o);
    assert.equal(r.status, 503, path); assert.equal(r.json.reason, 'zero-egress', path); assert.deepEqual(Object.keys(r.json).sort(), ['error', 'reason'], path);
  }
  R.zero(false);
  for (const path of APP) assert.equal((await R.get(path)).status, 200, path);
});

test('the Ask TAI shortcut, its trigger and its notices work as before, and its link is the older page', async () => {
  const fired = [];
  const R = await rig({ triggers: { fireExternal: (name, device) => { fired.push([name, device]); return { code: 200, body: { status: 'started', reply: 'Started.' } }; }, notices: () => [{ id: 'n1', name: 'Morning', at: START, headline: 'made-up', text: 'words' }], cancelRemoteDevice: () => {} } });
  const code = (await R.mac('pair/start', {})).body.code;
  const paired = await R.get('/remote/api/pair', { method: 'POST', body: { code, name: 'Shortcut' } });
  assert.equal(paired.status, 200, paired.text);
  const call = (path, body) => R.get(path, { method: body === undefined ? 'GET' : 'POST', body, headers: phoneHeaders({ Origin: null, Authorization: `Bearer ${paired.json.token}` }) });
  const link = `https://${PHONE_HOST}/remote/`;
  const ping = await call('/remote/api/ask', { ping: true });
  assert.equal(ping.status, 200); assert.equal(ping.json.status, 'ping'); assert.equal(ping.json.link, link);
  const waiting = R.mac('inbox?wait=10000');   // the Mac's window, polling as before
  await new Promise((r) => setImmediate(r));
  const asked = call('/remote/api/ask', { text: 'what is next' });
  const { item } = (await waiting).body;
  assert.equal(item.kind, 'turn'); assert.equal(item.text, 'what is next'); assert.equal(item.via, 'ask');
  assert.equal((await R.mac('outbox', { id: item.id, status: 'answered', reply: 'Nothing today.' })).code, 200);
  const a = await asked;
  assert.equal(a.status, 200); assert.equal(a.json.status, 'answered'); assert.equal(a.json.reply, 'Nothing today.');
  assert.match(item.id, /^rt-/); assert.equal(a.json.link, `${link}#turn=${item.id}`);
  const t = await call('/remote/api/trigger', { trigger: 'morning' });
  assert.equal(t.status, 200); assert.equal(t.json.status, 'started'); assert.deepEqual(fired, [['morning', 'Shortcut']]);
  assert.equal((await call('/remote/api/notices')).json.notices[0].headline, 'made-up');
  const older = await R.get('/remote/legacy');
  assert.equal(older.status, 200); assert.equal(older.text, REMOTE_PAGE);
});

test('an app that cannot be packed is said plainly, with the older page, and tried again next time', async () => {
  let tries = 0;
  const R = await rig({ pocket: createPocket({ selfRoot: ROOT, bundle: async () => { if (++tries < 3) throw new Error('made-up packing failure'); return bundled; } }) });
  const first = await R.get('/remote/');
  assert.equal(first.status, 503); assert.match(first.headers['content-type'], /^text\/html/); assert.match(first.text, /href="\/remote\/legacy"/); assert.ok(!first.text.includes('made-up packing failure'));
  const script = await R.get('/remote/app.js');
  assert.equal(script.status, 503); assert.ok(script.json.error); assert.equal(tries, 2);
  assert.equal((await R.get('/remote/legacy')).status, 200);
  assert.equal((await R.get('/remote/')).status, 200); assert.equal(tries, 3);
});
/* v6.9 S4 (Gate B4) */
test('First Light’s sounds are served by their own names, as they are, and are in no script', async () => {
  const R = await rig(), heard = Object.keys(POCKET_FILES).filter((p) => p.startsWith(FIRST_LIGHT_PATH));
  assert.deepEqual(heard, FIRST_LIGHT_SOUNDS.map((n) => `${FIRST_LIGHT_PATH}${n}.mp3`)); assert.equal(heard.length, 47);
  for (const path of heard) {
    const r = await R.get(path, { headers: phoneHeaders({ Origin: null, 'Accept-Encoding': 'gzip' }) });
    assert.equal(r.status, 200, path); assert.equal(r.headers['content-type'], 'audio/mpeg', path); assert.equal(r.headers['content-encoding'], undefined, 'an MP3 is not zipped');
    assert.ok(r.buf.equals(readFileSync(join(ROOT, 'public/audio/first-light', path.split('/').pop()))), path); assert.ok(r.buf.length > 5000 && r.buf.length < 60_000);
    assert.equal((await R.get(path, { headers: phoneHeaders({ Origin: null, 'If-None-Match': r.headers.etag }) })).status, 304, path);
  }
  for (const path of ['60_12.mp3', 'CREDITS.txt', '../voice.wav', '..%2f..%2fvite.svg', '', 'voice.MP3', 'toString'].map((n) => FIRST_LIGHT_PATH + n)) assert.equal((await R.get(path)).status, 404, path);
  const b = await bundled, sw = (await R.get('/remote/sw.js')).text; for (const t of [b.app, b.sw]) assert.ok(!/SUQz|data:audio/.test(t) && t.length < 700_000, 'no sound is packed in');
  assert.ok(!sw.includes('%SOUNDS%')); assert.match(sw, /tia-sounds-[A-Za-z0-9_-]{12}/);
});
test('an app without one of its sounds is served all the same', async () => {
  const lines = [], away = mkdtempSync(join(tmpdir(), 'tia-no-sounds-')); mkdirSync(join(away, 'src/pocket'), { recursive: true }); mkdirSync(join(away, 'node_modules/pdfjs-dist/legacy/build'), { recursive: true });
  try {
    writeFileSync(join(away, 'src/pocket/index.html'), readFileSync(join(ROOT, 'src/pocket/index.html'))); writeFileSync(join(away, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'), 'made up');
    const p = createPocket({ selfRoot: away, bundle: () => bundled, log: (l) => lines.push(l) }); assert.equal((await p.file('/remote/')).unchanged, false); assert.equal(lines.length, 47);
    await assert.rejects(p.file(`${FIRST_LIGHT_PATH}voice.mp3`));
  } finally { rmSync(away, { recursive: true, force: true }); }
});
test('her icon is the same picture every time, a real PNG, and leaves room round her when it may be cropped', () => {
  const a = pocketIcon(48), b = pocketIcon(48); assert.ok(a.equals(b)); assert.equal(a.subarray(1, 4).toString('latin1'), 'PNG'); assert.equal(a.readUInt32BE(16), 48);
  assert.ok(!pocketIcon(48, 0.26).equals(a));
});
