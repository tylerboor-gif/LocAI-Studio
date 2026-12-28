// v6.8.8.14 — how the drives of TIA's iPhone app (./run.mjs, ./worlds.mjs) find a browser and use it, over its DevTools socket, so no Playwright
// is needed where a browser is installed: Playwright's Chromium where installed, else an installed Chrome, Chromium or Edge. `exe` is null when
// there is none. With POCKET_SHOTS=<folder> (a builder's look check only) pages save pictures there.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
export let exe = null;
if (!process.env.POCKET_NO_PLAYWRIGHT) { try { const p = require('playwright').chromium.executablePath(); if (existsSync(p)) exe = p; } catch { /* not installed */ } }
exe ??= [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean).find(p => existsSync(p)) ?? null;

export const pause = ms => new Promise(r => setTimeout(r, ms));

/* ── inside the page ── */
export function helpers(opts) {
  if (window.top !== window) return;   // the sealed preview's frame is left as it is
  window.__start = location.href;
  // v6.9 S4: First Light plays by itself once a day. A drive that is not about it has had it today; one that is turns it by hand (src/pocket/firstLight.ts), or lets it run.
  if (!opts.film) { const d = new Date(); try { localStorage.setItem('tia-pocket:first-light:day', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); } catch { /* a page with no store */ } }
  if (opts.film === 'hand') window.__filmByHand = {};
  if (opts.standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
  if (opts.noGl) { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return kind === 'webgl2' ? null : get.call(this, kind, ...a); }; }
  const gum = window.__gum = { calls: 0, tracks: [], videos: [], deny: false };
  if (navigator.mediaDevices) {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async c => { gum.calls++; if (gum.deny) throw new DOMException('no', 'NotAllowedError'); const s = await real(c); gum.tracks.push(...s.getAudioTracks()); gum.videos.push(...s.getVideoTracks()); return s; };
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
    where(q) { const e = find(q)[q.nth ?? 0]; if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'nearest' }); if (window.scrollY) window.scrollTo(0, 0); /* the page itself never moves (src/pocket/screenFit.ts): not between looking and pressing either */ const s = seen(e), x = (s.l + s.r) / 2, y = (s.t + s.b) / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit) || (q.under && hit.closest('button'))) ? { x, y } : null; },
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
        // The one layering that is meant: Now's "Tap to talk" is the whole bottom of the screen, and the round and shoulder buttons lie on top of it.
        const big = a.e.matches('.talkto') ? a : b.e.matches('.talkto') ? b : null, round = big === a ? b : a;
        if (big && round.e.matches('.limb .round,.side')) { const hit = document.elementFromPoint((round.s.l + round.s.r) / 2, (round.s.t + round.s.b) / 2); if (round.e.contains(hit) && ![...big.e.children].some(c => meet(c.getBoundingClientRect().toJSON && { l: c.getBoundingClientRect().left, r: c.getBoundingClientRect().right, t: c.getBoundingClientRect().top, b: c.getBoundingClientRect().bottom }, round.s))) continue; }
        out.overlaps.push(`${say(a.e)} over ${say(b.e)}`);
      }
      const day = document.documentElement.dataset.sky === 'day', ground = day ? { r: 248, g: 249, b: 251 } : { r: 5, g: 7, b: 15 };
      for (const e of document.querySelectorAll('.soft,.src,.when,.row small,.none,.why')) {
        if (!shown(e) || !e.textContent.trim()) continue; out.checked.texts++;
        const c = colour(getComputedStyle(e).color), mix = { r: c.r * c.a + ground.r * (1 - c.a), g: c.g * c.a + ground.g * (1 - c.a), b: c.b * c.a + ground.b * (1 - c.a) };
        const [hi, lo] = [lum(mix), lum(ground)].sort((p, q) => q - p), ratio = (hi + 0.05) / (lo + 0.05);
        if (ratio < 4.5) out.faint.push(`${e.className || e.tagName} "${e.textContent.slice(0, 30)}" ${ratio.toFixed(2)}`);
      }
      // v6.8.8.14 Z.1: where the bar begins, and whether her canvas reaches every edge.
      const bar = document.querySelector('.view .bar'), sky = document.querySelector('.sky canvas').getBoundingClientRect();
      out.bar = bar ? Math.round(bar.getBoundingClientRect().top * 10) / 10 : null; out.ground = [sky.left, sky.top, sky.right - W, sky.bottom - document.getElementById('tia').clientHeight, Math.min(0, sky.bottom - window.innerHeight)].map(Math.round);
      out.sky = document.documentElement.dataset.sky;
      return out;
    },
    /** How many different colours a picture of the screen has, on a grid (no fetch: the page's policy forbids one). */
    async colours(png) { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' })); const c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, b.width, b.height).data, set = new Set(); for (let i = 0; i < d.length; i += 4 * 97) set.add((d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | d[i + 2] >> 2); return set.size; },
  };
}

/* ── the browser, over its DevTools socket ── */
export async function browser(profile) {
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
    let id = 0; const waiting = new Map(), sessions = new Map(), /** v6.8.8.14 s2: a page that wants more of what happens in it (./worlds.mjs) */ watchers = new Map();
    sock.onmessage = e => { const m = JSON.parse(String(e.data)); watchers.get(m.sessionId)?.(m); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') sessions.get(m.sessionId)?.push(String(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).split('\n')[0]); };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
    return { send, sessions, watchers, close: async () => { sock.close(); await kill(); } };
  } catch (e) { await kill(); throw e; }
}

export const errors = [];
export async function newPage(b, rig, { width = 440, height = 956, ua, standalone = true, noGl = false, reduced = false, mobile = true, permissions = [], /** v6.9 S4: 'hand' or 'live' */ film = null } = {}) {
  const { browserContextId } = await b.send('Target.createBrowserContext');
  const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
  const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (m, p) => b.send(m, p, sessionId);
  b.sessions.set(sessionId, errors);
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (ua) await cdp('Emulation.setUserAgentOverride', { userAgent: ua });
  await b.send('Browser.grantPermissions', { browserContextId, origin: new URL(rig.url).origin, permissions: ['audioCapture', 'notifications', ...permissions] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${helpers})(${JSON.stringify({ standalone, noGl, film })})` });
  const page = {
    cdp, sessionId,
    /** `screenHeight`: a screen higher than the page iOS gives it (src/pocket/screenFit.ts). */
    async view(w, h, scheme, { screenHeight = h } = {}) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile, screenWidth: w, screenHeight });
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

/** A paired phone. */
export const home = async p => { await p.screen('now'); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); };
export async function enterCode(p, rig) {
  await p.screen('pair'); const code = await rig.code();
  await p.click({ css: '.field input' }); await p.type(code.toLowerCase()); await p.click({ name: '^Pair$' }); await p.screen('words');
}
export const phoneWords = p => p.eval(() => [...document.querySelectorAll('.words span')].map(e => e.textContent));
export async function accept(p, rig) { const pairs = (await rig.mac()).pairs; await rig.confirm(pairs.at(-1).id); await home(p); }
/** The passes that use her rather than look at her drawing ask for Reduce Motion: she then draws once a second, and software WebGL in four
 *  pages at once does not starve the frames a hold is counted by. */
export const CALM = { reduced: true };
export async function paired(b, rig, o = CALM) { const p = await newPage(b, rig, o); await p.load(); await enterCode(p, rig); await accept(p, rig); return p; }
