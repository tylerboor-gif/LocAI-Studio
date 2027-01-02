// v6.9 session 4, Gate B — First Light on TIA's iPhone app in a headless Chromium, against the pretend Mac (./rig.mjs). The film is turned by hand
// (src/pocket/firstLight.ts `__filmByHand`), so no second of it is waited for; its sound goes to a counter around the browser's own AudioContext.
// Prints one line of JSON: what was on the screen, what was asked of the browser, never a verdict (../../mounted-ui/v69-s4-pocket-first-light.tsx has those).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, errors, exe, home, newPage, enterCode, accept, pause } from './browser.mjs';
import { files } from './helpers.mjs';

const say = o => process.stdout.write(`${JSON.stringify(o)}\n`), out = {};
if (!exe) { say({ notRun: 'no Chromium found' }); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-film-')), DAY = 'tia-pocket:first-light:day', LAST = 'tia-pocket:first-light:last';
/** A second (or more) of a tone, as a WAV: 8,000 samples a second, 16 bits. */
const wav = (name, seconds) => { const n = Math.round(8000 * seconds), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * .2) * 8000), 44 + i * 2); const p = join(dir, name); writeFileSync(p, b); return p; };

/** Before the app: Safari's switch for the kind of sound, a count of what is asked of sound and of WebGL, and a door that can be held, broken or shut. */
function spy() {
  if (window.top !== window) return;
  Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true });
  const Real = window.AudioContext, a = window.__sound = { made: [], resumed: 0, resumedAs: [], played: [], closed: 0, states: [] };
  window.AudioContext = class extends Real { constructor(...o) { super(...o); a.made.push(o[0] ?? null); a.ctx = this; } resume() { a.resumed++; a.resumedAs.push(navigator.audioSession.type); return super.resume(); } close() { a.closed++; return super.close(); }
    createBufferSource() { const s = super.createBufferSource(), start = s.start.bind(s); s.start = (...x) => { a.played.push(+(s.buffer?.duration ?? 0).toFixed(2)); return start(...x); }; return s; } };
  const g = window.__gl = { made: 0, dropped: 0 }, P = WebGL2RenderingContext.prototype; for (const [n, k] of [['createFramebuffer', 'made'], ['deleteFramebuffer', 'dropped']]) { const f = P[n]; P[n] = function (...x) { g[k]++; return f.apply(this, x); }; }
  const f = window.fetch, door = window.__door = { how: 'open', open: [] }; window.__asked = [];
  window.fetch = (u, o) => { const url = String(u?.url ?? u); if (door.sounds === 'held' && url.includes('/audio/')) return new Promise(() => {}); if ((o?.method ?? 'GET') !== 'GET') window.__asked.push(`${o.method} ${url}`); if (!url.endsWith('/link/v1')) return f(u, o); return door.how === 'open' ? f(u, o) : door.how === 'away' ? Promise.reject(new TypeError('Load failed')) : door.how === 'shut' ? Promise.resolve(Response.json({ reason: 'zero-egress' }, { status: 503 })) : new Promise(r => door.open.push(() => r(f(u, o)))); };
}
/** A paired phone that has not had First Light today. `door`: how the Mac's door is when it opens next. */
async function phone(b, rig, o = {}) { const p = await newPage(b, rig, { film: 'hand', ...o }); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${spy})();` }); await p.cdp('DOM.enable');
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 440, height: 956, deviceScaleFactor: .5, mobile: true, screenWidth: 440, screenHeight: 956 });   // a quarter of the pixels: several of these pages draw at once, in software
  await p.load(); await enterCode(p, rig); await accept(p, rig); return p; }
let doors = null;
async function again(p, { door = 'open', fresh = true, url } = {}) {
  if (doors) await p.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: doors.get(p) }).catch(() => {}); doors ??= new Map();
  doors.set(p, (await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if (window.__door) window.__door.how = ${JSON.stringify(door)};` })).identifier);
  if (fresh) await p.eval(k => localStorage.removeItem(k), DAY);
  if (url) { await p.eval(() => { window.__old = true; }); await p.cdp('Page.navigate', { url: 'about:blank' }); await p.cdp('Page.navigate', { url }); await p.until('the app', () => !window.__old && !!document.querySelector('[data-view]')); } else await p.reload();
}
const plays = p => p.until('the film', () => typeof window.__filmByHand.step === 'function');
const step = (p, s) => p.eval(x => window.__filmByHand.step?.(x) ?? null, s);
const look = p => p.eval(() => { const now = document.querySelector('.view.now'), main = now?.querySelector('.limb'), b = document.querySelector('.fl-bars'), hello = now?.querySelector('.hello'); return { film: document.documentElement.dataset.film ?? null, hidden: !main || getComputedStyle(main).visibility === 'hidden', hello: hello?.textContent ?? '', said: hello ? [...hello.querySelectorAll('span.in')].map(e => e.textContent).join('') : '', typing: !!hello?.querySelector('span'), stage: !!document.querySelector('.fl'), skip: !!document.querySelector('.fl-skip') && getComputedStyle(document.querySelector('.fl-skip')).visibility !== 'hidden', tap: !!document.querySelector('.fl-tap:not([hidden])') && getComputedStyle(document.querySelector('.fl-tap')).visibility !== 'hidden', bars: b ? [...b.children].map(e => +(+e.style.opacity).toFixed(2)) : [] }; });
const sound = p => p.eval(() => { const { ctx: _c, ...s } = window.__sound; return { ...s, session: navigator.audioSession.type }; });
/** The whole of a tap, all in one go; and what had been asked of sound when it was over. */
const tapped = (p, css) => p.eval(q => { const e = document.querySelector(q); for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true })); e.click(); const s = window.__sound; return { made: s.made.length, resumed: s.resumed, resumedAs: s.resumedAs[0] ?? null, session: navigator.audioSession.type }; }, css);
const watch = async (at, f) => { const t = Date.now(); try { out[at] = await f(); } catch (e) { out[at] = { error: String(e?.message ?? e).split('\n')[0] }; } if (process.env.POCKET_TIMES) console.error(`${at} ${Date.now() - t} ms`); };

/** Her day opens: the slow Mac, every state, the sound, the landing. */
async function whole(b, rig) {
  const p = await phone(b, rig); await watch('pairing', async () => ({ ...(await look(p)), day: await p.eval(k => localStorage.getItem(k), DAY) }));
  await watch('slow', async () => {
    await again(p, { door: 'held' }); await plays(p); const day = await p.eval(k => localStorage.getItem(k) !== null, DAY), first = await look(p), gl0 = await p.eval(() => ({ ...window.__gl }));
    const early = await step(p, 1), held = [await step(p, 1.2), await step(p, 3.5)], gl = await p.eval(() => ({ ...window.__gl })), before = await sound(p);
    await p.eval(() => { window.__door.how = 'open'; for (const f of window.__door.open.splice(0)) f(); }); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home'));
    return { day, first, gl0, early, held, gl, before, on: await step(p, .5) };
  });
  await watch('states', async () => { const seen = []; let bars = null, a = await step(p, 1.65); while (a && a.T < 10.3) { if (a.word && a.word !== seen.at(-1)) seen.push(a.word); if (a.T > 7.6 && a.T < 7.9) bars = (await look(p)).bars; a = await step(p, .15); } return { seen, bars, gl: await p.eval(() => ({ ...window.__gl })), hidden: (await look(p)).hidden }; });
  await watch('landing', async () => { const a = await step(p, .9), landing = await look(p), words = []; for (let i = 0; i < 12; i++) { await step(p, .25); const l = await look(p); if (l.said !== words.at(-1)) words.push(l.said); } const last = await p.eval(k => localStorage.getItem(k), LAST); await step(p, 2.5); await pause(60); return { T: a.T, landing, words, last, after: await look(p), over: await p.eval(() => window.__filmByHand.step === undefined), sound: await sound(p) }; });
  await watch('sameDay', async () => { await again(p, { fresh: false }); await home(p); return look(p); });
  await watch('nextDay', async () => { await p.eval(k => localStorage.setItem(k, '2001-01-01'), DAY); await again(p, { fresh: false }); await plays(p); return look(p); });
  await watch('tap', async () => {
    await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await step(p, 5); const first = await tapped(p, '.fl'), T = (await step(p, .01)).T; await p.until('its sound', () => { window.__filmByHand.step?.(.01); return window.__sound.ctx?.state === 'running' && !document.querySelector('.fl-tap:not([hidden])'); }); return { first, T };
  }).catch(() => {});
  await watch('sounding', async () => { await p.until('the piano', () => { window.__filmByHand.step?.(.01); return window.__sound.played.length > 30; }); const a = await step(p, .01), s = await sound(p); const more = await tapped(p, '.fl'); return { mode: a.mode, T: a.T, notes: s.played.length, voice: s.played.filter(d => d > 3.6 && d < 3.9).length, made: s.made, tap: (await look(p)).tap, more }; });
  await watch('toTalk', async () => { while ((await look(p)).film !== 'landing') await step(p, .5); await p.eval(() => document.querySelector('.talkto').click()); const s = await sound(p); await p.screen('talk'); return { closed: s.closed, session: s.session, over: await p.eval(() => window.__filmByHand.step === undefined), film: (await look(p)).film }; });
}
/** Skip, the notice, and the days it does not play by itself. */
async function apart(b, rig) {
  const p = await phone(b, rig);
  await watch('skip', async () => { await again(p); await plays(p); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await step(p, 2.4); const s = await tapped(p, '.fl-skip'), a = await step(p, .1), mid = await step(p, .4), landing = await look(p); await step(p, .7); await pause(60); return { ...s, mode: a.mode, mid: mid.mode, landing, after: await look(p), last: await p.eval(k => localStorage.getItem(k), LAST) }; });
  await watch('notice', async () => { await again(p, { url: `${rig.url}#need=phone-check` }); await p.screen('checks'); return { ...(await look(p)), day: await p.eval(k => localStorage.getItem(k), DAY) }; });
  await watch('calm', async () => { await p.eval(() => localStorage.setItem('tia-pocket:look:v1', JSON.stringify({ calm: true }))); await again(p); await home(p); const l = await look(p); await p.click({ css: '.duo .round[aria-label^="Brains"]' }); await p.screen('brains'); await p.click({ name: '^This iPhone' }); await p.screen('phone'); const s = await p.eval(() => { const b = [...document.querySelectorAll('button')].find(e => e.textContent.includes('Replay First Light')); b.click(); const s = window.__sound; return { made: s.made.length, resumed: s.resumed, session: navigator.audioSession.type }; }); await plays(p); const a = await step(p, .01); return { auto: l, replay: s, tap: (await look(p)).tap, T: a.T }; });
  await watch('away', async () => { const u = { ...(await p.eval(() => { localStorage.removeItem('tia-pocket:look:v1'); return {}; })) }; await again(p, { door: 'away' }); await plays(p); const wait = await step(p, 6), a = await step(p, 1.4), b2 = await step(p, 1), mid = await look(p); await step(p, 2.5); const landed = await look(p); await step(p, 2.2); const said = await look(p); await step(p, 1.6); await pause(60); return { ...u, wait, a, b2, mid, landed, said, after: await look(p), sound: await sound(p) }; });
  await watch('shut', async () => { await again(p, { door: 'shut' }); await plays(p); await p.until('the door', () => document.querySelector('.pill.line')?.textContent.startsWith('Blocked')); const a = await step(p, .1); await step(p, 5.3); return { a, said: await look(p) }; });
  await watch('skipAlone', async () => { await again(p, { door: 'away' }); await plays(p); await p.until('the door', () => document.querySelector('.pill.line')?.textContent.startsWith('Reconnecting')); await step(p, 3); await tapped(p, '.fl-skip'); await step(p, 3.4); return look(p); });
}
/** A yes she needs from him, during the film; and Skip on a Replay whose sounds have not come. */
async function asks(b, rig) {
  const p = await phone(b, rig), need = () => p.eval(() => document.querySelector('.view.now button.need')?.textContent ?? null);
  const line = () => p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home'));
  /** To the skip the card brings, and on to Now. */
  const toNow = async () => { await p.until('the film to make way', () => window.__filmByHand.step?.(.01)?.mode === 'skip'); await step(p, .4); const landing = await look(p); await step(p, .7); await pause(60); return { landing, after: await look(p), need: await need(), over: await p.eval(() => window.__filmByHand.step === undefined) }; };
  await watch('replaySkip', async () => {
    await home(p); await p.click({ css: '.duo .round[aria-label^="Brains"]' }); await p.screen('brains'); await p.click({ name: '^This iPhone' }); await p.screen('phone');
    await p.eval(() => { window.__door.sounds = 'held'; [...document.querySelectorAll('button')].find(e => e.textContent.includes('Replay First Light')).click(); }); await plays(p);
    const waiting = await step(p, .2); await tapped(p, '.fl-skip'); await step(p, 1.2); await pause(60);   // a skip is .95 s, well inside the 2.5 s it would wait
    return { waiting, over: await p.eval(() => window.__filmByHand.step === undefined), after: await look(p) };
  });
  await watch('asksMid', async () => { await again(p); await plays(p); await line(); const before = await step(p, 2.4); rig.card('yes-mid'); return { before, ...(await toNow()) }; });
  await watch('asksThere', async () => { await again(p); await plays(p); return toNow(); });
}
/** iOS asks for less motion; and a phone with no WebGL2. */
async function still(b, rig) {
  await watch('reduced', async () => { const p = await phone(b, rig, { reduced: true }); await again(p); await home(p); return { ...(await look(p)), day: await p.eval(k => localStorage.getItem(k), DAY) }; });
}
async function flat(b, rig) { await watch('flat', async () => { const p = await phone(b, rig, { noGl: true }); await again(p); await plays(p); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); const a = await step(p, 6.2); await pause(80); const colours = await p.eval(async png => window.__t.colours(png), await p.png()); await step(p, 5.4); return { word: a.word, colours, landing: await look(p) }; }); }
/** His clips, and the sounds kept for a day without the Mac. */
async function clips(b, rig) {
  const p = await phone(b, rig), list = () => p.eval(() => [...document.querySelectorAll('.clips .row b')].map(e => e.textContent)), why = () => p.eval(() => document.querySelector('.error')?.textContent ?? null), pick = async f => { await files(p, 'input[type=file][accept*="audio"]', f); await p.until('an answer', () => !!document.querySelector('.error,.sure textarea')); };
  const settings = async () => { await p.click({ css: '.duo .round[aria-label^="Brains"]' }); await p.screen('brains'); await p.click({ name: '^This iPhone' }); await p.screen('phone'); };
  await watch('refused', async () => { await settings(); const text = join(dir, 'not-a-sound.mp3'); writeFileSync(text, 'These are only words.'); const heavy = join(dir, 'heavy.wav'); writeFileSync(heavy, Buffer.alloc(2 * 1024 * 1024 + 1)); const said = {}; for (const [n, f] of [['words', text], ['heavy', heavy], ['long', wav('long.wav', 12.6)]]) { await pick(f); said[n] = await why(); } return { said, list: await list() }; });
  await watch('added', async () => {
    await p.eval(() => { window.__asked.length = 0; }); await pick(wav('ready.wav', 1.5)); await p.eval(() => document.querySelector('.sure textarea').focus()); await p.type('Ready when you are, boss.'); await p.click({ name: '^Add it$' }); await p.until('it in the list', () => document.querySelectorAll('.clips .row').length === 2); await pick(wav('quiet.wav', 1)); await p.click({ name: '^Add it$' }); await p.until('the second', () => document.querySelectorAll('.clips .row').length === 3);
    const db = await p.eval(() => new Promise(r => { const q = indexedDB.open('tia-pocket-welcome-clips'); q.onsuccess = () => { const g = q.result.transaction('clips').objectStore('clips').getAll(); g.onsuccess = () => { r(g.result.map(c => [c.name, c.caption, c.bytes.byteLength]).sort((x, y) => (x[0] < y[0] ? 1 : -1))); q.result.close(); }; }; }));
    await p.click({ name: '^Play “Ready when you are, boss.”$' }); await pause(350); const heard = await p.eval(() => ({ names: [...document.querySelectorAll('.clips button')].map(e => e.getAttribute('aria-label')).filter(n => n.startsWith('Stop')), session: navigator.audioSession.type })); await p.click({ name: '^Stop “Ready' }); const stopped = await p.eval(() => navigator.audioSession.type);
    return { list: await list(), heard, stopped, db, sent: await p.eval(() => window.__asked), command: await p.text('.command'), credit: await p.eval(() => document.body.innerText.includes('Alexander Holm')) };
  });
  await watch('turns', async () => {
    const seen = [];
    for (let i = 0; i < 4; i++) { await again(p); await plays(p); await p.until('the line', () => document.querySelector('.pill.line')?.textContent.startsWith('Home')); await step(p, 11.4); const l = await look(p); seen.push([await p.eval(k => localStorage.getItem(k)?.slice(0, 5), LAST), l.typing ? l.hello : null]); }
    return seen;
  });
  await watch('deleted', async () => { await again(p, { fresh: false }); await home(p); await settings(); await p.click({ name: '^Delete “Ready when you are, boss.”$' }); await p.click({ name: '^Delete it$' }); await p.until('it gone', () => document.querySelectorAll('.clips .row').length === 2); return list(); });
  await watch('kept', async () => {
    await p.until('the worker', () => !!navigator.serviceWorker.controller); const app = await p.eval(async () => { const k = (await caches.keys()).find(n => n.startsWith('tia-app-')); return (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname); });
    await p.eval(() => navigator.serviceWorker.controller.postMessage({ tia: 'sounds' })); await p.until('every sound', async () => { const k = (await caches.keys()).filter(n => n.startsWith('tia-sounds-')); return k.length === 1 && (await (await caches.open(k[0])).keys()).length === 47; });
    rig.zero(true); const r = await p.eval(async () => { const r = await fetch('/remote/audio/first-light/voice.mp3'); return { status: r.status, bytes: (await r.arrayBuffer()).byteLength, }; }); rig.zero(false); return { app, ...r };
  });
}

const rigs = []; let b = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 120 s', ...out }); void Promise.resolve(b?.close()).catch(() => {}).then(() => process.exit(1)); }, 120_000);   // the browser with it: left behind, it draws on for ever
try {
  const { startRig } = await import('./rig.mjs'), { bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const pocket = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } }); await pocket.ready();
  b = await browser(dir);
  await Promise.all([whole, apart, asks, still, flat, clips].map(async pass => { const rig = await startRig({ pocket }); rigs.push(rig); try { await pass(b, rig); } catch (e) { out[`${pass.name}Pass`] = { error: String(e?.message ?? e).split('\n')[0] }; } }));
  say({ ...out, errors });
} catch (e) { say({ failed: String(e?.stack ?? e).split('\n').slice(0, 3).join(' · ') }); } finally {
  clearTimeout(deadline); await b?.close().catch(() => {}); await Promise.all(rigs.map(r => r.close().catch(() => {})));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
  process.exit(0);
}
