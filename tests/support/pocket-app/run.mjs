// v6.8.8.14 session 1 — opens TIA's iPhone app (src/pocket/), as the real launcher code serves it at /remote/ (./rig.mjs), in headless
// Chromium, uses it, and prints what it saw as one line of JSON. Run by tests/mounted-ui/v68814-s1-pocket-ui.tsx. The browser is
// Playwright's Chromium where installed, else an installed Chrome, Chromium or Edge; either way it is driven over its DevTools socket, so
// no Playwright is needed where a browser is installed. {"notRun": "..."} when there is no browser (that is not a pass). Four passes run
// side by side, each against a pretend Mac of its own. With POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there;
// the test never sets it.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const say = o => { console.log(JSON.stringify(o)); };
let exe = null;
if (!process.env.POCKET_NO_PLAYWRIGHT) { try { const p = require('playwright').chromium.executablePath(); if (existsSync(p)) exe = p; } catch { /* not installed */ } }
exe ??= [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean).find(p => existsSync(p)) ?? null;
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }

const pause = ms => new Promise(r => setTimeout(r, ms));
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const DESK_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

/* ── inside the page ── */
function helpers(opts) {
  if (window.top !== window) return;   // the sealed preview's frame is left as it is
  window.__start = location.href;
  if (opts.standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
  if (opts.noGl) { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return kind === 'webgl2' ? null : get.call(this, kind, ...a); }; }
  const gum = window.__gum = { calls: 0, tracks: [], deny: false };
  if (navigator.mediaDevices) {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async c => { gum.calls++; if (gum.deny) throw new DOMException('no', 'NotAllowedError'); const s = await real(c); gum.tracks.push(...s.getAudioTracks()); return s; };
  }
  const text = e => [...e.childNodes].map(n => (n.nodeType === 3 ? n.nodeValue : n.nodeType === 1 && n.getAttribute('aria-hidden') !== 'true' ? text(n) : '')).join(' ').replace(/\s+/g, ' ').trim();
  const name = e => (e.getAttribute('aria-label') ?? (e.getAttribute('aria-labelledby') ? e.getAttribute('aria-labelledby').split(' ').map(i => document.getElementById(i)?.textContent ?? '').join(' ') : null) ?? (e.labels?.length ? text(e.labels[0]) : null) ?? (/^(INPUT|TEXTAREA)$/.test(e.tagName) ? '' : text(e))).trim();
  const shown = e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0; };
  /** The part of it that can be seen: cut by every box above it that cuts, and by the window's height. Sideways it is not cut by the window. */
  const seen = e => {
    const r = e.getBoundingClientRect(); let l = r.left, t = r.top, x = r.right, y = r.bottom;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); t = Math.max(t, q.top); y = Math.min(y, q.bottom); if (p.scrollWidth <= p.clientWidth + 1) { l = Math.max(l, q.left); x = Math.min(x, q.right); } }
    return { l, t: Math.max(0, t), r: x, b: Math.min(window.innerHeight, y) };
  };
  const find = q => [...document.querySelectorAll(q.css ?? 'button,input,textarea,a,[role=switch],[role=radio]')].filter(e => shown(e) && (q.name === undefined || new RegExp(q.name).test(name(e))));
  const colour = s => { const n = s.match(/[\d.]+/g).map(Number); return { r: n[0], g: n[1], b: n[2], a: n[3] ?? 1 }; };
  const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  window.__t = {
    name, find,
    where(q) { const e = find(q)[q.nth ?? 0]; if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' }); const s = seen(e), x = (s.l + s.r) / 2, y = (s.t + s.b) / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit) || (q.under && hit.closest('button'))) ? { x, y } : null; },
    measure() {
      const W = window.innerWidth, out = { sideways: [], outside: [], overlaps: [], unnamed: [], small: [], faint: [], heading: !!document.querySelector('.view h1'), checked: { controls: 0, texts: 0 } };
      const say = e => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${name(e).slice(0, 40)}"`;
      for (const e of [document.scrollingElement, ...document.querySelectorAll('.view,.scroll,.msgs,.body,.sheet,.cap')]) if (e.scrollWidth > (e === document.scrollingElement ? W : e.clientWidth) + 1) out.sideways.push(`${e.className || e.tagName}: ${e.scrollWidth} in ${e.clientWidth}`);
      const controls = [...document.querySelectorAll('button,a[href],input,textarea,[role=switch]')].filter(shown).map(e => ({ e, s: seen(e) })).filter(c => c.s.r - c.s.l > 1 && c.s.b - c.s.t > 1);
      out.checked.controls = controls.length;
      for (const { e, s } of controls) {
        const r = e.getBoundingClientRect();
        if (s.l < -0.5 || s.r > W + 0.5) out.outside.push(`${say(e)} ${Math.round(s.l)}..${Math.round(s.r)} of ${W}`);
        if (!name(e)) out.unnamed.push(e.outerHTML.slice(0, 90));
        if (!e.disabled && !/^(INPUT|TEXTAREA)$/.test(e.tagName) && (r.width < 39.5 || r.height < 39.5)) out.small.push(`${say(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
      for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i], b = controls[j]; if (!meet(a.s, b.s)) continue;
        // The one layering that is meant: Now's "Tap to talk" is the whole bottom of the screen, and the two round buttons lie on top of it.
        const big = a.e.matches('.talkto') ? a : b.e.matches('.talkto') ? b : null, round = big === a ? b : a;
        if (big && round.e.matches('.limb .round')) { const hit = document.elementFromPoint((round.s.l + round.s.r) / 2, (round.s.t + round.s.b) / 2); if (round.e.contains(hit) && ![...big.e.children].some(c => meet(c.getBoundingClientRect().toJSON && { l: c.getBoundingClientRect().left, r: c.getBoundingClientRect().right, t: c.getBoundingClientRect().top, b: c.getBoundingClientRect().bottom }, round.s))) continue; }
        out.overlaps.push(`${say(a.e)} over ${say(b.e)}`);
      }
      const day = document.documentElement.dataset.sky === 'day', ground = day ? { r: 248, g: 249, b: 251 } : { r: 5, g: 7, b: 15 };
      for (const e of document.querySelectorAll('.soft,.src,.when,.row small,.none,.why')) {
        if (!shown(e) || !e.textContent.trim()) continue; out.checked.texts++;
        const c = colour(getComputedStyle(e).color), mix = { r: c.r * c.a + ground.r * (1 - c.a), g: c.g * c.a + ground.g * (1 - c.a), b: c.b * c.a + ground.b * (1 - c.a) };
        const [hi, lo] = [lum(mix), lum(ground)].sort((p, q) => q - p), ratio = (hi + 0.05) / (lo + 0.05);
        if (ratio < 4.5) out.faint.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${ratio.toFixed(2)}`);
      }
      out.sky = document.documentElement.dataset.sky;
      return out;
    },
    /** How many different colours a picture of the screen has, on a grid (no fetch: the page's policy forbids one). */
    async colours(png) { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' })); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, b.width, b.height).data, set = new Set(); for (let i = 0; i < d.length; i += 4 * 97) set.add((d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | d[i + 2] >> 2); return set.size; },
  };
}

/* ── the browser, over its DevTools socket ── */
async function browser(profile) {
  const child = spawn(exe, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-networking', '--disable-component-update', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const kill = async () => { const gone = new Promise(r => child.once('exit', r)); child.kill('SIGKILL'); await Promise.race([gone, pause(3000)]); };
  try {
    const url = await new Promise((res, rej) => {
      let err = ''; const t = setTimeout(() => rej(new Error(`the browser did not open its DevTools socket: ${err.slice(-200)}`)), 30_000);
      child.stderr.on('data', d => { err = (err + d).slice(-4000); const m = /DevTools listening on (ws:\/\/\S+)/.exec(err); if (m) { clearTimeout(t); res(m[1]); } });
      child.on('exit', c => { clearTimeout(t); rej(new Error(`the browser exited (${c}): ${err.slice(-200)}`)); });
    });
    const sock = new WebSocket(url);
    await new Promise((res, rej) => { sock.onopen = res; sock.onerror = () => rej(new Error('the DevTools socket did not open')); });
    let id = 0; const waiting = new Map(), sessions = new Map();
    sock.onmessage = e => { const m = JSON.parse(String(e.data)); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') sessions.get(m.sessionId)?.push(String(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0]); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
    return { send, sessions, close: async () => { sock.close(); await kill(); } };
  } catch (e) { await kill(); throw e; }
}

const errors = [];
async function newPage(b, rig, { width = 440, height = 956, ua, standalone = true, noGl = false, reduced = false, mobile = true } = {}) {
  const { browserContextId } = await b.send('Target.createBrowserContext');
  const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
  const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (m, p) => b.send(m, p, sessionId);
  b.sessions.set(sessionId, errors);
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (ua) await cdp('Emulation.setUserAgentOverride', { userAgent: ua });
  await b.send('Browser.grantPermissions', { browserContextId, origin: new URL(rig.url).origin, permissions: ['audioCapture', 'notifications'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${helpers})(${JSON.stringify({ standalone, noGl })})` });
  const page = {
    cdp,
    async view(w, h, scheme) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    },
    async eval(fn, ...args) {
      const r = await cdp('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: false });
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0]);
      return r.result.value;
    },
    async until(what, fn, args = [], ms = 12_000) {
      const end = Date.now() + ms; let last = '';
      for (;;) {
        try { const v = await page.eval(fn, ...args); if (v) return v; } catch (e) { last = String(e.message); }
        if (Date.now() > end) throw new Error(`waited for ${what} ${last}; on screen: ${await page.eval(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)).catch(() => '?')}`);
        await pause(40);
      }
    },
    screen: (v, ms) => page.until(`the ${v} screen`, x => !!document.querySelector(`[data-view=${x}]`), [v], ms),
    text: (sel = 'body') => page.eval(s => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? null, sel),
    sees: (re, ms) => page.until(`the words ${re}`, s => new RegExp(s).test(document.body.innerText), [re], ms),
    count: q => page.eval(x => window.__t.find(x).length, q),
    at: q => page.until(`something to press ${JSON.stringify(q)}`, x => window.__t.where(x), [q]),
    mouse: (type, p) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : type === 'mousePressed' ? 1 : 0, clickCount: 1 }),
    async click(q) { const p = await page.at(q); await page.mouse('mouseMoved', p); await page.mouse('mousePressed', p); await page.mouse('mouseReleased', p); },
    /** A click with no pointer behind it: what VoiceOver sends. */
    synthetic: async q => { await page.at(q); await page.eval(x => window.__t.find(x)[0].click(), q); },
    type: async t => cdp('Input.insertText', { text: t }),
    async enter() { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); },
    async load(url = rig.url) { await page.eval(() => { window.__old = true; }).catch(() => {}); await cdp('Page.navigate', { url }); await page.until('the app', () => !window.__old && !!document.querySelector('[data-view]')); },
    async reload() { await page.eval(() => { window.__old = true; }); await cdp('Page.reload'); await page.until('the app again', () => !window.__old && !!document.querySelector('[data-view]')); },
    png: async () => (await cdp('Page.captureScreenshot', { format: 'png' })).data,
    async shot(n) { if (process.env.POCKET_SHOTS) writeFileSync(join(process.env.POCKET_SHOTS, `${n}.png`), Buffer.from(await page.png(), 'base64')); },
  };
  await page.view(width, height, 'dark');
  return page;
}

const BACK = { css: '.bar .pill' };
/** Now's one need is a card of hers, not the pointer to something on the Mac that stands there until the card has arrived. */
const carded = p => p.until('her card on Now', () => /Look/.test(document.querySelector('.need')?.innerText ?? ''));
const home = async p => { await p.screen('now'); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); };
async function enterCode(p, rig) {
  await p.screen('pair'); const code = await rig.code();
  await p.click({ css: '.field input' }); await p.type(code.toLowerCase()); await p.click({ name: '^Pair$' }); await p.screen('words');
}
const phoneWords = p => p.eval(() => [...document.querySelectorAll('.words span')].map(e => e.textContent));
async function accept(p, rig) { const pairs = (await rig.mac()).pairs; await rig.confirm(pairs.at(-1).id); await home(p); }
/** The passes that use her rather than look at her drawing ask for Reduce Motion: she then draws once a second, and software WebGL in four
 *  pages at once does not starve the frames a hold is counted by. */
const CALM = { reduced: true };
async function paired(b, rig, o = CALM) { const p = await newPage(b, rig, o); await p.load(); await enterCode(p, rig); await accept(p, rig); return p; }

/* ── the passes ── */
const out = {};
/** One case's doings; a step that cannot go on is that case's failure and no other's. */
async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 500) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t); }

async function guidePass(b, rig) {
  const look = async p => ({ view: await p.eval(() => document.querySelector('[data-view]').dataset.view), steps: await p.eval(() => [...document.querySelectorAll('.steps li')].map(e => e.innerText.trim())), hatch: await p.count({ name: 'Pair in browser anyway' }) });
  await step('guideIos', async () => { const p = await newPage(b, rig, { standalone: false, ua: IOS_UA }); await p.load(); await p.screen('install'); await pause(400); await p.shot('guide-ios'); return { ...await look(p), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)) }; });
  await step('guideDesktop', async () => { const p = await newPage(b, rig, { standalone: false, ua: DESK_UA, width: 1000, height: 800, mobile: false }); await p.load(); await p.screen('install'); const first = await look(p); await p.click({ name: 'Pair in browser anyway' }); await p.screen('pair'); return { ...first, then: 'pair' }; });
  const body = async o => {
    const p = await newPage(b, rig, { standalone: false, ua: IOS_UA, ...o }); await p.load(); await p.screen('install');
    await p.eval(() => { document.querySelector('.view').style.visibility = 'hidden'; }); await pause(700);
    const a = await p.png(); await pause(600); const z = await p.png();
    return { colours: await p.eval(png => window.__t.colours(png), a), moved: a !== z, webgl2: await p.eval(() => !!document.createElement('canvas').getContext('webgl2')), canvases: await p.eval(() => document.querySelectorAll('.sky canvas').length), reduced: await p.eval(() => matchMedia('(prefers-reduced-motion: reduce)').matches) };
  };
  await step('oldShortcut', async () => {
    const p = await newPage(b, rig, { reduced: true }); await p.cdp('Page.navigate', { url: `${rig.url}#turn=rt-0123456789ab` });
    return { at: await p.until('the older page', () => location.pathname === '/remote/legacy' && window.__start.slice(location.origin.length)) };
  });
  await step('bodyMoving', () => body({}));
  await step('bodyStill', () => body({ reduced: true }));
  await step('bodyNoGl', () => body({ noGl: true }));
}

async function flowPass(b, rig) {
  let p;
  await step('pairing', async () => {
    p = await newPage(b, rig, CALM); await p.load(); await enterCode(p, rig);
    const first = { phone: await phoneWords(p), mac: (await rig.mac()).pairs.at(-1)?.words };
    await p.click({ name: 'different' }); await p.screen('pair'); await pause(150);
    const after = await rig.mac();
    const refused = { alert: await p.eval(() => document.querySelector('[role=alert]')?.innerText ?? null), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)), pairs: after.pairs.length, devices: after.devices.length };
    // His yes at the Mac first, then "They're different" on the phone, before the phone has asked again (it asks every 1.5 s).
    await enterCode(p, rig); await pause(300);
    const active = async () => (await rig.mac()).devices.filter(d => !d.revokedAt).length;
    await rig.confirm((await rig.mac()).pairs.at(-1).id); const let_in = await active();
    await p.click({ name: 'different' }); await p.screen('pair'); await pause(150);
    const late = { letIn: let_in, active: await active(), alert: await p.eval(() => document.querySelector('[role=alert]')?.innerText ?? null), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)) };
    await enterCode(p, rig); const second = { phone: await phoneWords(p), mac: (await rig.mac()).pairs.at(-1)?.words };
    await accept(p, rig);
    return { first, refused, late, second, devices: await active() };
  });
  await step('now', async () => {
    rig.card('card-hold'); rig.card('card-second'); await carded(p);
    await p.shot('now');
    const seen = await p.eval(() => ({ hello: document.querySelector('.hello')?.innerText, pill: document.querySelector('.pill.line')?.innerText, needs: document.querySelectorAll('.need').length, buttons: window.__t.find({ css: 'button' }).map(e => window.__t.name(e)) }));
    rig.settleElsewhere('card-second'); return seen;
  });
  await step('hold', async () => {
    await p.click({ css: '.need' }); await p.screen('yes'); await p.sees('Hold to say yes');
    const at = await p.at({ css: '.hold' }), before = rig.state.settled.length;
    await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await pause(450); await p.mouse('mouseReleased', at); await pause(900);
    const short = { settled: rig.state.settled.length - before, asked: await p.eval(() => /Say yes to exactly this/.test(document.body.innerText)), button: await p.count({ css: '.hold' }) };
    const start = Date.now(); await p.mouse('mousePressed', at);
    await p.sees('Done\\. Thank you', 6000); const took = Date.now() - start; await p.mouse('mouseReleased', at);
    await p.shot('yes-done');
    return { short, took, settled: rig.state.settled.slice(before) };
  });
  await step('voiceover', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-tap'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes');
    const before = rig.state.settled.length;
    await p.synthetic({ css: '.hold' }); await p.sees('Say yes to exactly this'); await pause(400);
    const asked = { settled: rig.state.settled.length - before, buttons: await p.count({ name: '^Yes: ' }) };
    await p.synthetic({ name: '^Yes: ' }); await p.sees('Done\\. Thank you');
    return { asked, settled: rig.state.settled.slice(before) };
  });
  await step('slowFrames', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-slow'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes'); await p.sees('Hold to say yes');
    const at = await p.at({ css: '.hold' }), before = rig.state.settled.length;
    await p.eval(() => { const raf = window.__raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => setTimeout(() => raf(f), 200); });
    await p.mouse('mouseMoved', at); const start = Date.now(); await p.mouse('mousePressed', at);
    try { await p.sees('Done\\. Thank you', 8000); } finally { await p.mouse('mouseReleased', at); await p.eval(() => { window.requestAnimationFrame = window.__raf; }); }
    return { took: Date.now() - start, settled: rig.state.settled.slice(before) };
  });
  await step('sendCard', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-send', 'send'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes'); await p.shot('yes-send');
    const seen = { words: await p.text('.sheet'), approve: await p.count({ name: 'say yes|^Yes|^Approve' }), hold: await p.count({ css: '.hold' }) };
    rig.settleElsewhere('card-send'); await p.sees('already handled');
    return { ...seen, elsewhere: await p.text('[data-view=yes]'), approvedHere: rig.state.settled.some(s => s.requestId === 'card-send') };
  });
  await step('thread', async () => {
    await p.click({ name: '^Good$' }); await home(p); await p.click({ name: '^Type to TIA$' }); await p.screen('thread'); await p.sees('From your Mac');
    await p.click({ css: 'textarea' }); await p.type('What does my afternoon look like?'); await p.enter();
    await p.until('her first words', () => /Two things/.test(document.querySelector('.msgs').innerText));
    const during = { stop: await p.count({ name: '^Stop this reply$' }), text: await p.text('.msgs') };
    await p.shot('thread-live');
    await p.sees('free in between', 15_000); await p.until('the Stop button to go', () => !document.querySelector('.send.stop'));
    return { during, after: { stop: await p.count({ name: '^Stop this reply$' }), text: await p.text('.msgs'), sources: await p.eval(() => [...document.querySelectorAll('.turn .src')].map(e => e.innerText.trim())) } };
  });
  await step('abilities', async () => {
    await p.click(BACK); await home(p); await p.click({ name: '^Brains, abilities' }); await p.screen('brains'); await p.click({ css: '.row', name: '^Abilities' }); await p.screen('abilities');
    const before = rig.state.controls.length;
    await p.click({ css: '[role=switch]', name: 'Read Mail' }); await p.sees('Turn .Read Mail. off\\?');
    const asked = { sent: rig.state.controls.length - before, yes: await p.count({ name: '^Turn it off$' }) };
    await p.click({ name: '^Turn it off$' }); await p.until('the word that it is off', () => /Read Mail is off/.test(document.querySelector('.toast')?.innerText ?? ''));
    const sent = rig.state.controls.slice(before);
    await p.click({ css: '[role=switch]', name: 'LocAI’s source' }); await p.until('where to change it', () => /Change on your Mac/.test(document.querySelector('.toast')?.innerText ?? ''));
    return { asked, sent, offSent: rig.state.controls.length - before - sent.length, toast: await p.text('.toast') };
  });
  await step('checks', async () => {
    await p.click(BACK); await p.screen('brains'); await p.click({ css: '.row', name: '^This iPhone' }); await p.screen('phone'); await p.click({ css: '.row', name: '^Phone checks' }); await p.screen('checks');
    const checks = await p.eval(() => [...document.querySelectorAll('.check')].map(c => ({ name: c.getAttribute('aria-label'), run: [...c.querySelectorAll('button')].map(b => b.innerText.trim()) })));
    await p.click({ css: '.check button', name: '^Run$', nth: 3 });
    await p.until('the sealed preview’s verdict', () => !!document.querySelectorAll('.check')[3].querySelector('.verdict'), [], 22_000);
    await p.shot('checks');
    return { checks, ...await p.eval(() => { const c = document.querySelectorAll('.check')[3]; return { verdict: c.querySelector('.verdict').innerText, line: c.querySelector('p').innerText, facts: [...c.querySelectorAll('.facts div')].map(d => [d.querySelector('dt').innerText, d.querySelector('dd').innerText]) }; }) };
  });
  await step('zero', async () => {
    await p.click(BACK); await p.screen('phone'); await p.click(BACK); await p.screen('brains'); await p.click(BACK); await home(p);
    await p.until('the service worker', () => !!navigator.serviceWorker.controller);
    await p.until('the app’s files kept', async () => !!(await caches.match('/remote/', { ignoreSearch: true })) && !!(await caches.match('/remote/app.js', { ignoreSearch: true })));
    rig.zero(true);
    const blocked = () => /Blocked: Zero-egress/.test(document.querySelector('.pill.line')?.innerText ?? '');
    await p.until('the pill', blocked); const before = await p.text('.pill.line');
    await p.reload(); await p.screen('now'); await p.until('the pill after a reload', blocked, [], 15_000); await p.shot('zero');
    return { before, after: await p.text('.pill.line'), why: await p.text('.why'), worker: await p.eval(() => !!navigator.serviceWorker.controller) };
  });
}

async function talkPass(b, rig) {
  let p;
  const phase = (x, ms) => p.until(`talk to be ${x}`, s => document.querySelector('[data-view=talk]')?.dataset.phase === s, [x], ms);
  /** After a talk, Home may wait up to 1.5 s for his last word: the next one begins only once LocAI Voice has her ears back. */
  const earsBack = async () => { const by = Date.now() + 8000; while (rig.earsHeld()) { if (Date.now() > by) throw new Error('her ears were never given back'); await pause(40); } };
  const end = async () => { await p.click({ name: '^End the conversation$' }); await home(p); await earsBack(); };
  const toNow = async () => { for (let i = 0; i < 4 && !await p.eval(() => !!document.querySelector('[data-view=now]')); i++) { await p.click(BACK); await pause(80); } await home(p); };
  const talkTo = async () => { await toNow(); await earsBack(); await p.click({ css: '.talkto' }); };
  const tracks = () => p.eval(() => window.__gum.tracks.map(t => t.readyState));
  await step('talk', async () => {
    p = await paired(b, rig);
    // Home is asked first: what the phone shows while the answer is on its way is noted as it goes by.
    await p.eval(() => { window.__states = []; new MutationObserver(() => { const s = document.querySelector('[data-view=talk]')?.dataset.phase; if (s && window.__states.at(-1)?.[0] !== s) window.__states.push([s, window.__gum.calls]); }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    await p.click({ css: '.talkto' }); await phase('listening');
    const listening = { words: await p.text('.mid'), calls: await p.eval(() => window.__gum.calls) };
    await p.until('the sentence', () => /What does my afternoon look like\?/.test(document.querySelector('.cap')?.innerText ?? ''));
    await phase('speaking'); await p.shot('talk-speaking');
    const speaking = { words: await p.text('.mid') };
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText));
    const muted = { words: await p.text('.mid'), tracks: await p.eval(() => window.__gum.tracks.map(t => t.readyState)) };
    await end();
    return { states: await p.eval(() => window.__states), listening, speaking, muted, after: await p.eval(() => ({ view: document.querySelector('[data-view]').dataset.view, tracks: window.__gum.tracks.map(t => t.readyState) })) };
  });
  await step('unmuteTwice', async () => {
    await talkTo(); await phase('listening');
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText));
    const had = (await tracks()).length;
    await p.eval(() => { const b = window.__t.find({ name: '^Unmute' })[0]; b.click(); b.click(); });   // the second before the microphone has opened
    await p.until('the microphone again', n => window.__gum.tracks.length > n && !!window.__t.find({ name: '^Mute' }).length, [had]); await pause(250);
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText)); await end(); await pause(200);
    return { opened: (await tracks()).length - had, tracks: await tracks() };
  });
  await step('leaving', async () => {
    const left = async (how, view) => {
      await talkTo(); await phase('listening'); const live = (await tracks()).filter(t => t === 'live').length;
      await how(); await p.screen(view); await pause(200);
      const after = { live, stillLive: (await tracks()).filter(t => t === 'live').length }; await earsBack(); return after;
    };
    const notice = await left(() => p.eval(() => { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { tia: 'open', id: 'phone-check' } })); }), 'checks');
    const typed = await left(() => p.click({ name: '^Type instead$' }), 'thread');
    await toNow();
    return { notice, typed };
  });
  await step('voiceDead', async () => {
    rig.state.voiceDead = true;
    try {
      await talkTo(); await p.until('the reason', () => !!document.querySelector('[data-view=talk] [role=alert]')); await p.shot('talk-dead');
      const seen = { words: await p.text('[data-view=talk]'), again: await p.count({ name: '^Try again$' }) };
      await end(); return seen;
    } finally { rig.state.voiceDead = false; }
  });
  await step('macListening', async () => {
    await toNow(); await earsBack();
    rig.macListening(true); const calls = await p.eval(() => window.__gum.calls);
    await p.click({ css: '.talkto' }); await phase('busy'); await p.shot('talk-busy');
    const busy = { words: await p.text('[data-view=talk]'), calls: (await p.eval(() => window.__gum.calls)) - calls };
    await p.click({ name: 'Talk here instead' }); await phase('listening');
    const then = { calls: (await p.eval(() => window.__gum.calls)) - calls };
    rig.macListening(false); await end();
    return { busy, then };
  });
  await step('denied', async () => {
    await p.eval(() => { window.__gum.deny = true; });
    await talkTo(); await phase('blocked'); await p.shot('talk-denied');
    const words = await p.text('[data-view=talk]');
    await p.click({ name: '^Dictate with the keyboard$' }); await p.screen('thread'); await pause(250);
    return { words, focused: await p.eval(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName), note: await p.text('.dictate') };
  });
}

const VIEWS = [['440x956', 440, 956], ['375x812', 375, 812]], SCHEMES = [['night', 'dark'], ['day', 'light']];
async function layoutPass(b, rig) {
  let p; const screens = {}, big = {};
  const measureAll = async name => {
    for (const [size, w, h] of VIEWS) for (const [sky, scheme] of SCHEMES) {
      await p.view(w, h, scheme);
      await p.until(`the ${sky} sky at ${size}`, (s, width) => document.documentElement.dataset.sky === s && innerWidth === width, [sky, w]);
      await p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
      screens[`${name} ${size} ${sky}`] = await p.eval(() => window.__t.measure());
      await p.shot(`${name}-${size}-${sky}`);
    }
    await p.view(440, 956, 'dark');
  };
  const large = async name => {
    await p.view(375, 812, 'dark'); await p.eval(() => { document.documentElement.style.fontSize = '24px'; }); await pause(120);
    big[name] = { ...await p.eval(() => window.__t.measure()), root: await p.eval(() => getComputedStyle(document.documentElement).fontSize) };
    await p.shot(`big-${name}`);
    await p.eval(() => { document.documentElement.style.fontSize = ''; }); await p.view(440, 956, 'dark');
  };
  await step('layout', async () => {
    p = await paired(b, rig);
    rig.card('card-layout'); await carded(p);
    await measureAll('now'); await large('now');
    await p.click({ css: '.need' }); await p.screen('yes'); await pause(450); await measureAll('yes'); await large('yes');
    await p.click(BACK); await p.screen('now');
    await p.click({ name: '^Type to TIA$' }); await p.screen('thread'); await measureAll('thread'); await large('thread'); await p.click(BACK); await p.screen('now');
    await p.click({ css: '.bar .pill', name: '^Today' }); await p.screen('today'); await measureAll('today'); await large('today'); await p.click(BACK); await p.screen('now');
    await p.click({ css: '.talkto' }); await p.screen('talk'); await p.until('the microphone', () => !['off', 'asking'].includes(document.querySelector('[data-view=talk]').dataset.phase)); await measureAll('talk');
    await p.click({ name: '^End the conversation$' }); await p.screen('now');
    await p.click({ name: '^Brains, abilities' }); await p.screen('brains'); await measureAll('brains');
    await p.click({ css: '.row', name: '^Abilities' }); await p.screen('abilities'); await measureAll('abilities'); await p.click(BACK); await p.screen('brains');
    await p.click({ css: '.row', name: '^This iPhone' }); await p.screen('phone'); await measureAll('phone');
    await p.click({ css: '.row', name: '^Phone checks' }); await p.screen('checks'); await measureAll('checks');
    return true;
  });
  out.screens = screens; out.big = big;
}

const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-browser-'));
const rigs = []; let b = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 150 s', ...out }); process.exit(1); }, 150_000);
try {
  const { startRig } = await import('./rig.mjs');
  const { bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const pocket = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } });
  await pocket.ready();
  b = await browser(dir);
  await Promise.all([guidePass, flowPass, talkPass, layoutPass].map(async pass => { const rig = await startRig({ pocket }); rigs.push(rig); await pass(b, rig); }));
  say({ ...out, errors });
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  clearTimeout(deadline);
  await b?.close().catch(() => {});
  await Promise.all(rigs.map(r => r.close().catch(() => {})));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
}
