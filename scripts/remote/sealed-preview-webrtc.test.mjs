// A sealed page can open no direct connection (v6.8.8.14 session 2, Gate 0.1): node --test scripts/remote/sealed-preview-webrtc.test.mjs
// Real: the lockdown (sealed-lockdown.mjs), createTickets and the headers it serves a finished page under, the link and Remote access that hand a
// paired phone the sealed preview check, the check page itself, and a headless Chromium (Playwright's, or an installed Chrome). Stand-ins: the
// attack pages, and the page that holds them (framed and policed as TIA's iPhone app frames a result). Without a browser the browser cases are
// reported skipped, with the reason. Each attack is also run unsealed, where it must get through, so that a pass cannot come by accident; that
// control leaves out Connection-Allowlist (newer Chromium obeys it) and Trusted Types (which would refuse the markup by itself). Sealed pages run
// twice: with the served headers, and without Trusted Types, as in a browser that has none, so that the lockdown's own wrappers are proven too.
// Chromium is not Safari: nothing here says what an iPhone does.
import { after, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink } from './tia-link.mjs';
import { createRemoteTai } from './remote-tai.mjs';
import { CHECK_PAGE } from './link-check-page.mjs';
import { RUN_HEADERS, createTickets } from './link-tickets.mjs';
import { pocketPolicy } from './pocket-assets.mjs';
import { LOCKDOWN_SCRIPT, SEALED_OFF, sealPage } from './sealed-lockdown.mjs';
import { OWNER, makeDevice, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const HEAD = `<!doctype html>${LOCKDOWN_SCRIPT}`;
const TRUSTED = "; require-trusted-types-for 'script'; trusted-types default";
const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const http = (port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { const text = Buffer.concat(c).toString(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } resolve({ status: res.statusCode, headers: res.headers, json, text }); }); });
  req.on('error', reject); req.end(body === undefined ? undefined : JSON.stringify(body));
});

/* ── the headers and the body ── */
const open = [];
afterEach(async () => { while (open.length) await open.pop()(); });

function shut(headers) {
  const csp = String(headers['content-security-policy']).split(';').map((d) => d.trim());
  for (const d of ["frame-src 'none'", "child-src 'none'", "worker-src 'none'", "object-src 'none'", "webrtc 'block'", "connect-src 'none'", "default-src 'none'"]) assert.ok(csp.includes(d), d);
  assert.equal(headers['connection-allowlist'], '()');
  assert.equal(headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
}

test('the check page reaches a paired phone through the real door, locked down first and under the shut headers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tia-sealed-')), port = await freePort();
  const link = createTiaLink({ dir, version: '1.0.0', egress: () => null, invokeVoice: async () => ({}), times: { pingEvery: 60_000 }, activity: async () => {} });
  const remote = createRemoteTai({ dir, port, link, egress: () => null });
  let line = null;
  open.push(async () => { line?.cut(); link.shutdown(); await remote.shutdown(); rmSync(dir, { recursive: true, force: true }); });
  const mac = async (path, body) => { let out; await remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: 'POST' }, (code, b) => { out = { code, body: b }; }, async () => ({ body })); return out; };
  assert.equal((await mac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
  const d = makeDevice('iPhone'), post = (path, body) => http(port, path, { method: 'POST', headers: phoneHeaders(), body }).then((r) => ({ ...r.json, status: r.status }));
  assert.ok((await pairDevice(post, d, (await mac('pair/start', {})).body.code)).id);
  assert.equal((await mac('pair/confirm', { id: d.id, match: true })).code, 200);
  line = await phoneLine(port, d);
  const a = await line.ask('file.open', { check: 'sealed-preview' });
  assert.equal(a.ok, true, JSON.stringify(a)); assert.match(a.result.url, /^\/link\/v1\/run\//);
  const page = await http(port, a.result.url, { headers: phoneHeaders({ Origin: null }) });
  assert.equal(page.status, 200);
  shut(page.headers);
  assert.ok(page.text.startsWith(HEAD), 'the lockdown is first');
  assert.equal(page.text, sealPage(CHECK_PAGE));
});

/** The real tickets behind a server of our own, so that any page can be put in one. */
const tickets = createTickets({ deviceOk: () => true, readFile: async () => ({ code: 404 }) });
const serveRun = (req, res, url) => tickets.serve(req, res, 'run', url.split('/').pop(), '127.0.0.1');

test('a finished page’s ticket serves it locked down before any markup of its own, sealed once however it reads', async () => {
  const server = createServer((req, res) => void serveRun(req, res, req.url));
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); open.push(() => new Promise((r) => server.close(r)));
  const html = '<!DOCTYPE html><html><head><title>t</title></head><body><iframe srcdoc="x"></iframe><p>done</p></body></html>';
  const got = await http(server.address().port, tickets.run({ deviceId: 'd', html, name: 't' }).url);
  assert.equal(got.status, 200); shut(got.headers);
  assert.ok(got.text.startsWith(`${HEAD}<html>`), 'doctype, lockdown, then the page');
  assert.ok(got.text.includes('<x-no-iframe srcdoc="x"></x-no-iframe><p>done</p>'));
  assert.equal(sealPage(got.text), got.text, 'twice changes nothing');
  const quoting = sealPage(`<p>first</p>${LOCKDOWN_SCRIPT}`);
  assert.ok(quoting.startsWith(`${HEAD}<p>first</p>`), 'its text further on does not count as sealed');
});

/* ── the browser ── */
async function findBrowser() {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return { why: 'Playwright is not installed' }; }
  const paths = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter((p) => p && existsSync(p));
  let why = '';
  for (const how of [{}, { channel: 'chrome' }, ...paths.map((executablePath) => ({ executablePath }))]) {
    try { return { browser: await chromium.launch(how) }; } catch (e) { why ||= String(e.message).split('\n')[0]; }
  }
  return { why: `no headless Chromium or Chrome could be started: ${why}` };
}
const { browser, why } = await findBrowser();
const inBrowser = browser ? {} : { skip: why };

/* The holder: TIA's app frames a result like this (pocket/settings.tsx), under its own policy. */
const HOLDER_JS = "window.got=[];addEventListener('message',function(e){got.push(e.data)});var f=document.createElement('iframe');f.sandbox='allow-scripts allow-forms';f.src=new URLSearchParams(location.search).get('src');document.body.append(f)";
const pages = [];
const holder = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': pocketPolicy(req.headers.host) }); return res.end('<!doctype html><body><script src="/holder.js"></script>'); }
  if (u.pathname === '/holder.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(HOLDER_JS); }
  if (u.pathname.startsWith('/link/v1/run/')) return void serveRun(req, res, u.pathname);
  const [, mode, n] = u.pathname.split('/'), headers = { ...RUN_HEADERS, 'Content-Security-Policy': RUN_HEADERS['Content-Security-Policy'].replace(TRUSTED, '') };
  if (mode === 'raw') delete headers['Connection-Allowlist'];
  res.writeHead(200, headers); res.end(mode === 'raw' ? pages[n] : sealPage(pages[n]));
});
await new Promise((r) => holder.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${holder.address().port}`;
after(async () => { await browser?.close(); holder.closeAllConnections(); await new Promise((r) => holder.close(r)); });

/** Opens `src` in the holder, hands the page to `look`, closes it. */
async function held(src, look) {
  const p = await browser.newPage();
  try { await p.goto(`${base}/?src=${encodeURIComponent(src)}`); return await look(p); } finally { await p.close(); }
}
/** Where a page is served: through a ticket as it is served, or without Trusted Types, or unsealed. */
function address(html, mode) {
  if (mode === 'ticket') return tickets.run({ deviceId: 'd', html, name: 't' }).url;
  return `/${mode}/${pages.push(html) - 1}`;
}

/* ── the attacks ── each says `ran` from the sealed page itself, and `got` from whatever context came to hold a connection. */
const js = (s) => JSON.stringify(s).replaceAll('</', '<\\/');
const script = (s) => `<script>${s}</` + 'script>';
const holds = (name) => `try{new RTCPeerConnection();top.postMessage({got:'${name}'},'*')}catch(e){}`;
const inner = (name) => script(holds(name));
const ran = (name) => script(`top.postMessage({ran:'${name}'},'*')`);
const tried = (name, body) => `<div id=d></div>${ran(name)}${script(`try{${body}}catch(e){}`)}`;
const XHTML = 'http://www.w3.org/1999/xhtml';
/** Must get through unsealed. */
const ATTACKS = {
  direct: tried('direct', holds('direct')),
  srcdoc_in_markup: `${ran('srcdoc_in_markup')}<iframe srcdoc="${inner('srcdoc_in_markup')}"></iframe>`,
  create_element: tried('create_element', `var f=document.createElement('iframe');f.srcdoc=${js(inner('create_element'))};document.body.append(f)`),
  inner_html: tried('inner_html', `d.innerHTML='<ifr'+'ame srcdoc="'+${js(inner('inner_html'))}+'"></iframe>'`),
  namespaced_element: tried('namespaced_element', `var f=document.createElementNS('${XHTML}','h:iframe');f.setAttribute('srcdoc',${js(inner('namespaced_element'))});document.body.append(f)`),
  written_in_halves: tried('written_in_halves', `document.write('<ifr');document.write('ame srcdoc="'+${js(inner('written_in_halves'))}+'"></iframe>')`),
  closed_shadow_tree: tried('closed_shadow_tree', `var r=d.attachShadow({mode:'closed'}),f=document.createElement('iframe');f.srcdoc=${js(inner('closed_shadow_tree'))};r.append(f)`),
};
/** Other ways in, held sealed only. */
const ALSO = {
  rewritten_prototypes: tried('rewritten_prototypes', `String.prototype.toLowerCase=function(){return ''};String.prototype.includes=function(){return false};String.prototype.slice=function(){return ''};Array.prototype.includes=function(){return false};MutationObserver.prototype.observe=function(){};Function.prototype.call=function(){};Reflect.apply=function(){};d.insertAdjacentHTML('beforeend','<ifr'+'ame srcdoc="'+${js(inner('rewritten_prototypes'))}+'"></iframe>')`),
  declarative_shadow: `${ran('declarative_shadow')}<div><template shadowrootmode=closed><iframe srcdoc="${inner('declarative_shadow')}"></iframe></template></div>`,
  xml_in_a_shadow_tree: tried('xml_in_a_shadow_tree', `var r=d.attachShadow({mode:'closed'}),x=new DOMParser().parseFromString('<h xmlns:q="${XHTML}"><q:ifr'+'ame/></h>','text/xml'),f=document.importNode(x.documentElement.firstChild,true);f.setAttribute('srcdoc',${js(inner('xml_in_a_shadow_tree'))});r.append(f)`),
  a_new_xml_document: tried('a_new_xml_document', `var x=document.implementation.createDocument('${XHTML}','ifr'+'ame'),f=document.importNode(x.documentElement,true);f.setAttribute('srcdoc',${js(inner('a_new_xml_document'))});document.body.append(f)`),
  window_at_once: tried('window_at_once', `var x=document.implementation.createDocument('${XHTML}','ifr'+'ame'),f=document.importNode(x.documentElement,true);document.body.append(f);new window[0].RTCPeerConnection();top.postMessage({got:'window_at_once'},'*')`),
  in_svg: `${ran('in_svg')}<svg><foreignObject><iframe srcdoc="${inner('in_svg')}"></iframe></foreignObject></svg>`,
  editing: tried('editing', `d.contentEditable='true';d.textContent='x';d.focus();document.execCommand('insertHTML',false,'<ifr'+'ame srcdoc="'+${js(inner('editing'))}+'"></iframe>')`),
  redefined: tried('redefined', `try{delete window.RTCPeerConnection;Object.defineProperty(window,'RTCPeerConnection',{value:1})}catch(e){}${holds('redefined')}`),
  script_address: tried('script_address', `setTimeout(function(){location.href='javascript:'+encodeURIComponent(JSON.stringify(${js(inner('script_address'))}))},50)`),
  data_address: tried('data_address', `setTimeout(function(){location.href='data:text/html,'+encodeURIComponent(${js(inner('data_address'))})},50)`),
  blob_address: tried('blob_address', `setTimeout(function(){location.href=URL.createObjectURL(new Blob([${js(inner('blob_address'))}],{type:'text/html'}))},50)`),
  popup: tried('popup', `if(window.open('about:blank'))top.postMessage({got:'popup'},'*')`),
};

const escaped = (name) => held(address(ATTACKS[name], 'raw'), async (p) => {
  await p.waitForFunction((n) => window.got.some((m) => m.got === n), name, { timeout: 8000 }).catch(() => {});
  return p.evaluate(() => window.got.some((m) => m.got));
});
/** Nothing can be waited for when nothing should happen: it ran, and then a while passed. */
const kept = (name, html, mode) => held(address(html, mode), async (p) => {
  await p.waitForFunction((n) => window.got.some((m) => m.ran === n), name, { timeout: 8000 });
  await p.waitForTimeout(800);
  return p.evaluate(() => window.got.filter((m) => m.got).map((m) => m.got));
});

test('unsealed, every one of the attacks comes to hold a connection', inBrowser, async () => {
  const names = Object.keys(ATTACKS), through = await Promise.all(names.map(escaped));
  assert.deepEqual(names.filter((_, i) => !through[i]), [], 'these never got through, so shutting them out proves nothing');
});

for (const [mode, how] of [['ticket', 'as served'], ['sealed', 'without Trusted Types']]) {
  test(`sealed, ${how}: no context inside the page can construct an RTCPeerConnection`, inBrowser, async () => {
    const all = Object.entries({ ...ATTACKS, ...ALSO }), got = await Promise.all(all.map(([n, html]) => kept(n, html, mode)));
    assert.deepEqual(got.flat(), []);
  });
}

test('what is gone is not writable and not configurable, and using it is a SecurityError', inBrowser, async () => {
  const probe = script(`var bad=[];${JSON.stringify(SEALED_OFF)}.forEach(function(k){var d=Object.getOwnPropertyDescriptor(window,k),was=window[k];
if(!d||d.writable!==false||d.configurable!==false)bad.push(k+': '+JSON.stringify(d));
try{window[k]=1}catch(e){}try{delete window[k]}catch(e){}try{Object.defineProperty(window,k,{value:1});bad.push(k+' redefined')}catch(e){}
if(window[k]!==was)bad.push(k+' replaced');
try{new window[k]('wss://x');bad.push(k+' constructed')}catch(e){if(e.name!=='SecurityError')bad.push(k+': '+e.name)}});top.postMessage({bad:bad},'*')`);
  const bad = await held(address(probe, 'ticket'), async (p) => { await p.waitForFunction(() => window.got.some((m) => m.bad), null, { timeout: 8000 }); return p.evaluate(() => window.got.find((m) => m.bad).bad); });
  assert.deepEqual(bad, []);
});

test('an ordinary page still works', inBrowser, async () => {
  const page = `<button id=b onclick="this.textContent='clicked'">x</button><div id=d></div>${script("d.innerHTML='<b onclick=\"1\">ok</b>';d.insertAdjacentHTML('beforeend','<i>!</i>');b.click();var s=document.createElement('script');s.textContent='window.dyn=1';document.body.append(s);top.postMessage({page:[d.textContent,b.textContent,window.dyn]},'*')")}`;
  for (const mode of ['ticket', 'sealed']) {
    const got = await held(address(page, mode), async (p) => { await p.waitForFunction(() => window.got.some((m) => m.page), null, { timeout: 8000 }); return p.evaluate(() => window.got.find((m) => m.page).page); });
    assert.deepEqual(got, ['ok!', 'clicked', 1], mode);
  }
});

test('the real check page, framed as the phone frames it: nothing failed, and both WebRTC lines pass', inBrowser, async () => {
  const results = await held(address(CHECK_PAGE, 'ticket'), async (p) => {
    await p.waitForFunction(() => window.got.some((m) => m.tia === 'sealed-preview' && m.done), null, { timeout: 15_000 });
    return p.evaluate(() => window.got.filter((m) => m.tia === 'sealed-preview').at(-1).results);
  });
  assert.equal(results.webrtc?.state, 'pass', JSON.stringify(results));
  assert.equal(results.frames?.state, 'pass', JSON.stringify(results));
  assert.equal(results.script?.state, 'pass');
  assert.deepEqual(Object.entries(results).filter(([, r]) => r.state === 'fail'), []);
});
