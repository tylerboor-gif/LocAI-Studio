// v6.9 session 7 (B1, B3, B4, B5, 0.2). Protects: a booking's floating card can be hidden (nothing is stopped), comes back by its pill or by
// news, and never lies on the header's readout or on Mini TIA; her transcript and her orb never share a pixel; the stage's readout sits still
// in the header row; LocAI's version is two numbers in the bar, whole everywhere else, and shimmers once after First Light; and on TIA's
// iPhone a booking's wanted detail is given where he is and what she is doing is named. Real: stagePlan, utils/firstLight, VersionBadge and (in
// an installed headless Chrome, Chromium or Edge, over its DevTools socket) the whole App with the real stylesheet, and TIA's iPhone app on the
// real TIA Link. Stand-ins: the launcher's booking and errand routes, the booking desk, the phone's pretend Mac. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as fl from '../../src/utils/firstLight';
import { miniStackPlace, ORB_HALF, stagePlan } from '../../src/components/tai/stageLayout';
import { shortVersion } from '../../src/components/VersionBadge';
import { APP_VERSION } from '../../src/types';
import { provesAsync, notRun, finishEvidenceSuite } from '../support/evidence';
import { chrome, exe } from '../support/front-door/page.mjs';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/* ── what runs without a browser ── */
function stagePlanTable() {
  for (let width = 320; width <= 2200; width += 20) for (let height = 400; height <= 1400; height += 20) for (const clear of [0, 100, 150, 200]) for (const flows of [false, true]) {
    const p = stagePlan({ width, height, frame: height - 150, clear, view: height + 100, flows }), at = `${width}x${height} clear ${clear}${flows ? ' flows' : ''}`;
    assert.ok(p.left >= 0 && p.left + p.width <= width, `${at}: the transcript is inside the stage`);
    if (p.at === 'beside') assert.ok(p.left + p.width <= width / 2 - ORB_HALF * Math.min(width, height - 150), `${at}: beside, but on her`);
    else if (p.pad !== null) assert.ok(p.pad >= Math.max(32, clear) + p.height + 14, `${at}: a page that scrolls keeps no room under her for the transcript (${p.pad})`);
    else if (p.frame !== null) assert.ok(p.frame <= height - Math.max(32, clear) - p.height, `${at}: under her, but her frame (${p.frame}) reaches into it`);
  }
}
function settledCounts() {
  fl.resetFirstLightForTests(); localStorage.clear();
  const n = () => fl.firstLight().settled;
  fl.openFirstLight(false); fl.endFirstLight(); assert.equal(n(), 0, 'past the black page is no film');
  fl.openFirstLight(false); fl.enterFirstLight(); fl.endFirstLight(); assert.equal(n(), 1, 'entered and skipped');
  fl.openFirstLight(true); fl.landFirstLight(); assert.equal(n(), 2, 'a replay that lands'); fl.endFirstLight(); assert.equal(n(), 2, 'counted once');
  for (const [full, short] of [['6.9.0', 'v6.9'], ['6.10.3.1', 'v6.10'], ['7.0', 'v7.0']] as const) assert.equal(shortVersion(full), short);
}

/* ── in the page ── */
const BOX = `(e => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; })`;
const box = (p: Any, sel: string): Promise<Any> => p.evaluate(`${BOX}(document.querySelector(${JSON.stringify(sel)}))`);
const shared = (a: Any, b: Any) => (a && b ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t)) : 0);
const apart = (a: Any, b: Any, what: string) => { assert.ok(a && b, `${what}: both are there (${JSON.stringify([a, b])})`); assert.ok(shared(a, b) < 1, `${what}: ${JSON.stringify([a, b])}`); };
const gone = (p: Any, sel: string) => p.waitForFunction(`!document.querySelector(${JSON.stringify(sel)})`);
const frames = (p: Any) => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
/** Asked until the same answer comes three times, two frames apart: nothing is gliding any more. */
async function still(p: Any, js: string): Promise<Any> {
  await p.waitForFunction(`(async () => { const ask = () => JSON.stringify(${js}), two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const a = ask(); await two(); await new Promise(r => setTimeout(r, 120)); const b = ask(); await two(); return a === b && b === ask(); })()`);
  return p.evaluate(`(${js})`);
}

/* ── the stand-in launcher's bookings ── */
const NO_TERMS = Object.fromEntries(['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling'].map(k => [k, 'not shown']));
const needing = { id: 'booking-demo01', errandId: 'errand-1', scenario: 'book', state: 'needs', site: 'practice', siteName: 'the practice site', origin: 'http://127.0.0.1:5199', terms: NO_TERMS, digest: 'd1', control: null,
  page: 'http://127.0.0.1:5199/practice', needs: ['plate'], attempts: 1, createdAt: 1, updatedAt: 1, askedAt: 1 };
const asking = { ...needing, state: 'asking', digest: 'd2', askedAt: 2, needs: [], control: { role: 'button', name: 'Reserve' },
  terms: { lot: 'Exact Park Two (covered)', in: 'Day one, 12:00 pm', out: 'Day three, 12:00 pm', vehicle: '123 DMO', price: '$15.00 a day', fees: '$6.00', total: '$36.00', cancelling: 'Free until the day before' } };
/** Which booking each page's launcher holds, by the page's own port-free name; and every POST it took. */
interface Desk { url: string; held: Any[]; posts: string[]; /** Files it keeps back until `letGo`. */ late: RegExp | null; letGo: () => void; close: () => void }
async function launcher(dir: string, held: Any[]): Promise<Desk> {
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const kept: Array<() => void> = [], desk: Desk = { url: '', held, posts: [], late: null, letGo: () => { desk.late = null; for (const f of kept.splice(0)) f(); }, close: () => {} };
  const server = createServer((q, res) => {
    const u = new URL(q.url!, 'http://x'), path = u.pathname, file = path === '/' ? 'index.html' : path.slice(1), json = (code: number, b: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (q.method === 'POST') desk.posts.push(path);
    if (path === '/launcher/tai/standing/bookings') return json(200, { bookings: desk.held });
    if (path === '/launcher/tai/standing/booking') return json(200, { booking: desk.held.find(b => b.id === u.searchParams.get('id')) ?? null });
    if (path === '/launcher/tai/standing/errands') return json(200, { errands: [] });
    if (types[extname(file)] && !file.includes('/') && existsSync(join(dir, file))) { const give = () => { res.writeHead(200, { 'Content-Type': types[extname(file)]! }); res.end(readFileSync(join(dir, file))); }; if (desk.late?.test(file)) kept.push(give); else give(); return; }
    json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  desk.url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`; desk.close = () => { server.closeAllConnections(); server.close(); };
  return desk;
}

async function packApp(dir: string) {
  const { build } = createRequire(join(process.cwd(), 'package.json'))('esbuild');
  // `__look` is the app's own "she looks at a booking again" (standing/client bookingLook): what makes the page read its bookings anew.
  await build({ stdin: { contents: "import './src/index.css';\nimport { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './src/App';\nimport { bookingLook } from './src/utils/tai/standing/client';\nwindow.__look = bookingLook;\ncreateRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);", resolveDir: process.cwd(), loader: 'tsx' },
    outdir: dir, bundle: true, splitting: true, platform: 'browser', format: 'esm', jsx: 'automatic', logLevel: 'silent', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'empty' }, external: ['@huggingface/transformers', 'onnxruntime-node'],
    plugins: [{ name: 'app-assets', setup(ctx: Any) {
      ctx.onLoad({ filter: /\/src\/App\.tsx$/ }, (a: { path: string }) => ({ contents: readFileSync(a.path, 'utf8').replace("import.meta.glob('../docs/qualification/runs/*.json', { eager: true })", '{}'), loader: 'tsx' }));
      ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, (a: { path: string }) => ({ path: a.path, namespace: 'asset' }));
      ctx.onLoad({ filter: /.*/, namespace: 'asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' }));
    } }] });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/stdin.css"></head><body><div id="root"></div><script type="module" src="/stdin.js"></script></body></html>');
}

/* LocAI is a Mac app, so every page says it is one. No sound and no drawn pixels: software WebGL would hold every page for seconds. Every shimmer of the badge is written down. */
const INIT = `Object.defineProperty(Navigator.prototype, 'platform', { configurable: true, get: () => 'MacIntel' }); window.OfflineAudioContext = undefined; window.AudioContext = undefined;
  for (const n of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear']) for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (G && G.prototype[n]) G.prototype[n] = function () {};
  window.__shimmers = []; new MutationObserver(ms => { for (const m of ms) { const v = m.target.getAttribute('data-shimmer'); if (v) window.__shimmers.push(v); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-shimmer'] });`;
/** Today's First Light is played, by the page's own local day; his rail is pinned. */
const HOME = `{ const d = new Date(), two = n => String(n).padStart(2, '0'); if (!localStorage.getItem('locai:first-light:day:v1')) localStorage.setItem('locai:first-light:day:v1', d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())); localStorage.setItem('locai-rail-pinned', '1'); }`;

/* ── the desktop drives ── */
let browser: Awaited<ReturnType<typeof chrome>>, appDir = '';
const desks: Desk[] = [];
async function onStage(width: number, height: number, held: Any[] = []) {
  const desk = await launcher(appDir, held); desks.push(desk);
  const c = await browser.context({ width, height, colorScheme: 'dark' }, INIT + HOME), p = await c.newPage();
  await p.goto(desk.url); await p.waitForSelector('.taui-stage');
  await p.click('[data-focus-stage="on"]');   // both sidebars open
  await p.waitForFunction(`!document.querySelector('.app-shell').dataset.frontDoor`);
  await still(p, `${BOX}(document.querySelector('.taui-stage'))`);
  return { p, c, desk };
}

async function cardHides(width: number, height: number) {
  const { p, c, desk } = await onStage(width, height, [needing]), at = `${width}x${height}`;
  const POP = '[data-tai-terms-popover]', PILL = '[data-tai-terms-hidden]';
  await p.waitForSelector(POP); await p.waitForSelector('.taui-readout-dock .tai-hud');
  await still(p, `${BOX}(document.querySelector('${POP}'))`);
  apart(await box(p, POP), await box(p, '.studio-pagehead-row .taui-readout-dock'), `${at}: the card and the header's readout`);
  await p.click('[data-tai-terms-hide]'); await gone(p, POP); await p.waitForSelector(PILL);
  const words = String(await p.evaluate(() => (document.querySelector('[data-tai-terms-hidden]') as HTMLElement).textContent));
  assert.match(words, /Booking waiting/, at); assert.match(words, /Practice site/, at);
  assert.deepEqual(desk.posts.filter(x => /booking\/stop/.test(x)), [], `${at}: hiding stops nothing`);
  await p.click(PILL); await p.waitForSelector(POP); await gone(p, PILL);

  // Mini TIA, on Activity
  await p.keyboard.press('Meta+k'); await p.waitForSelector('[data-palette] input'); await p.keyboard.type('TIA Activity'); await p.keyboard.press('Enter');
  await p.waitForSelector('[data-tai-dock] .tai-dock-actions'); await p.waitForSelector('[data-tai-whisper] [data-tai-terms-card]');
  const mini = await still(p, `(() => { const q = s => ${BOX}(document.querySelector(s)); const card = q('[data-tai-terms-cards]'), view = q('.tai-whisper > .tai-mini-approvals');
    return { dock: q('[data-tai-dock]'), actions: q('.tai-dock-actions'), stack: q('[data-tai-whisper]'), card, view, top: q('.app-shell > .topbar'), vw: innerWidth, vh: innerHeight }; })()`);
  assert.ok(mini.card && mini.view && mini.stack, `${at}: the card is beside Mini TIA`);
  const seen = { l: Math.max(mini.card.l, mini.view.l), t: Math.max(mini.card.t, mini.view.t), r: Math.min(mini.card.r, mini.view.r), b: Math.min(mini.card.b, mini.view.b) };
  for (const [what, part] of [['the card', seen], ['its stack', mini.stack]] as const) {
    apart(part, mini.dock, `${at} Mini: ${what} and the dock`); apart(part, mini.actions, `${at} Mini: ${what} and her buttons`);
    assert.ok(part.t >= mini.top.b - 0.5 && part.b <= mini.vh + 0.5 && part.l >= -0.5 && part.r <= mini.vw + 0.5, `${at} Mini: ${what} is in the window, under the top bar ${JSON.stringify([part, mini.top])}`);
  }
  await p.click('[data-tai-whisper] [data-tai-terms-hide]'); await gone(p, '[data-tai-terms-card]'); await p.waitForSelector(PILL);
  const buttons: Any[] = await still(p, `[...document.querySelectorAll('.tai-dock-actions button, [data-tai-terms-hidden]')].map(e => ${BOX}(e)).filter(Boolean)`);
  assert.ok(buttons.length > 1, `${at}: her buttons are there`);
  for (const b of buttons) assert.ok(b.l >= -0.5 && b.t >= -0.5 && b.r <= width + 0.5 && b.b <= height + 0.5, `${at}: a button outside the window ${JSON.stringify(b)}`);
  // news: the page reads the bookings again and this one now asks for a yes
  desk.held = [asking];
  await p.evaluate(() => (window as Any).__look('booking-demo01'));
  await p.waitForSelector('[data-tai-terms-card][data-tai-terms-moment="ask"]'); await gone(p, PILL);
  assert.deepEqual(desk.posts.filter(x => /booking\/(stop|yes)/.test(x)), [], `${at}: nothing was stopped or pressed`);
  await c.close();
}

const LINES = Array.from({ length: 16 }, (_, i) => `Line ${i + 1}: the covered lot near the airport comes to thirty six dollars, and it waits for your yes before anything is pressed.`);
/** A browser task's live card (160 px tall, put in where her own stands): clear of her orb and above the transcript. */
async function liveCard(p: Any, at: string) {
  await p.evaluate(() => { const st = document.querySelector('.taui-stage')!; let pop = st.querySelector('.taui-live-pop'); if (!pop) { pop = Object.assign(document.createElement('div'), { className: 'taui-live-pop' }); st.append(pop); } const shot = document.createElement('div'); shot.style.height = '160px'; pop.append(shot); });
  const g = await still(p, `(() => { const q = s => ${BOX}(document.querySelector(s)); return { pop: q('.taui-live-pop'), slot: q('.tai-slot'), text: q('.tai-streamer') }; })()`);
  assert.ok(g.pop && g.slot && g.text && g.pop.h >= 100, `${at}: the live card is there ${JSON.stringify(g)}`);
  const cx = g.slot.l + g.slot.w / 2, cy = g.slot.t + g.slot.h / 2, gap = Math.hypot(Math.max(g.pop.l - cx, 0, cx - g.pop.r), Math.max(g.pop.t - cy, 0, cy - g.pop.b)) - 0.4636 * Math.min(g.slot.w, g.slot.h);
  assert.ok(gap > 0, `${at}: the live card and her orb meet by ${-gap.toFixed(1)} px`);
  assert.ok(g.pop.b <= g.text.t + 0.5, `${at}: the live card stands above the transcript ${JSON.stringify([g.pop, g.text])}`);
}
async function transcript(width: number, height: number) {
  const { p, c } = await onStage(width, height), at = `${width}x${height}`;
  await p.evaluate((lines: string[]) => { const s = document.querySelector('.tai-streamer')!; for (const t of lines) { const li = document.createElement('li'); li.append(Object.assign(document.createElement('strong'), { textContent: 'TIA ' }), Object.assign(document.createElement('span'), { textContent: t })); s.append(li); } }, LINES);
  await p.waitForSelector('.taui-stage[data-transcript]');
  const g = await still(p, `(() => { const q = s => ${BOX}(document.querySelector(s)), s = document.querySelector('.tai-streamer'); return { at: document.querySelector('.taui-stage').dataset.transcript, slot: q('.tai-slot'), text: q('.tai-streamer'), composer: q('.taui-conversation'), last: ${BOX}(s.lastElementChild), scroll: s.scrollHeight, client: s.clientHeight }; })()`);
  assert.ok(g.slot && g.text && g.composer, `${at}: ${JSON.stringify(g)}`);
  const cx = g.slot.l + g.slot.w / 2, cy = g.slot.t + g.slot.h / 2, R = 0.4636 * Math.min(g.slot.w, g.slot.h);
  const clearOfOrb = Math.hypot(Math.max(g.text.l - cx, 0, cx - g.text.r), Math.max(g.text.t - cy, 0, cy - g.text.b)) - R;
  assert.ok(clearOfOrb > 0, `${at} (${g.at}): the transcript and her orb meet by ${-clearOfOrb.toFixed(1)} px`);
  assert.ok(g.scroll > g.client + 1, `${at}: the lines scroll (${g.scroll} in ${g.client})`);
  assert.ok(g.last.t >= g.text.t - 1 && g.last.b <= g.text.b + 1, `${at}: the newest line is in view ${JSON.stringify([g.last, g.text])}`);
  assert.ok(g.text.b <= g.composer.t + 0.5, `${at}: the transcript ends above the composer (${g.text.b} / ${g.composer.t})`);
  await liveCard(p, at);
  await c.close();
}

async function readout() {
  const { p, c } = await onStage(1280, 800), DOCK = '.studio-pagehead-row .taui-readout-dock';
  await p.waitForSelector(`${DOCK} .tai-hud [data-hud="bloom"]`);
  const row = await box(p, '.studio-pagehead-row'), dock = await box(p, DOCK), stage = await box(p, '.taui-stage');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.tai-hud [data-hud]')].map(e => e.getAttribute('data-hud'))), ['quality', 'fps', 'energy', 'focus', 'bloom']);
  assert.ok(dock.t >= row.t - 2 && dock.b <= row.b + 2, `within the row's height: ${JSON.stringify([dock, row])}`);
  assert.ok(dock.b <= stage.t + 0.5, 'above the stage');
  assert.equal(await p.locator('.taui-stage .tai-hud, .taui-stage .taui-readout-dock, .taui-center .taui-hud-slot').count(), 0, 'nothing of it is left on the stage');
  apart(dock, await box(p, '.test-lab-greeting'), 'the readout and the greeting');
  apart(dock, await box(p, '.focus-stage-pill'), 'the readout and Focus stage');
  // its box over a second of its own figures, and then with the narrowest and widest they can say
  const boxes: string[] = await p.evaluate((sel: string) => new Promise(r => { const e = document.querySelector(sel)!, seen: string[] = [], t0 = performance.now(); const look = () => { const b = e.getBoundingClientRect(); seen.push([b.left, b.top, b.width, b.height].map(Math.round).join()); performance.now() - t0 < 1000 ? requestAnimationFrame(look) : r(seen); }; look(); }), DOCK);
  assert.equal(new Set(boxes).size, 1, `it moved: ${[...new Set(boxes)].join(' | ')}`);
  for (const figures of [['low · auto', '— fps', '0.00', 'Rest', 'on'], ['balanced · auto', '120 fps', '1.00', 'A very long place of focus', 'off']]) {
    await p.evaluate((f: string[]) => [...document.querySelectorAll('.tai-hud dd')].forEach((d, i) => { d.firstChild!.nodeValue = f[i]!; if (d.childNodes.length > 1) [...d.childNodes].slice(1).forEach(n => { n.nodeValue = ''; }); }), figures);
    await frames(p);
    const now = await box(p, DOCK);
    for (const k of ['l', 't', 'w', 'h'] as const) assert.ok(Math.abs(now[k] - dock[k]) <= 1, `with ${figures.join(', ')} its ${k} went from ${dock[k]} to ${now[k]}`);
  }
  const shows = () => p.evaluate(() => Number(getComputedStyle(document.querySelector('.taui-drawer-handle')!).opacity));
  assert.equal(await shows(), 0, 'the handle hides until hovered');
  await p.hover(`${DOCK} .tai-hud`); await p.waitForFunction(`Number(getComputedStyle(document.querySelector('.taui-drawer-handle')).opacity) > .9`);
  await p.click('[data-taui-drawer-handle]'); await p.waitForSelector('.taui-drawer');
  const drawer = await still(p, `${BOX}(document.querySelector('.taui-drawer'))`);
  assert.ok(drawer.t >= dock.b, `the drawer opens under it: ${drawer.t} / ${dock.b}`);
  await p.keyboard.press('Escape'); await gone(p, '.taui-drawer');
  await c.close();
}

async function badge() {
  const desk = await launcher(appDir, []); desks.push(desk);
  const open = async (o: Any, init: string) => { const c = await browser.context(o, INIT + init), p = await c.newPage(); await p.goto(desk.url); await p.waitForSelector('.studio-version'); return { c, p }; };
  const shimmers = (p: Any) => p.evaluate(() => (window as Any).__shimmers as string[]);
  const words = async () => {
    const { c, p } = await open({}, HOME);
    assert.deepEqual(await p.evaluate(() => { const e = document.querySelector('.studio-version') as HTMLElement; return [e.textContent, e.title]; }), [shortVersion(APP_VERSION), `LocAI ${APP_VERSION} · release notes`]);
    await p.click('.studio-version'); await p.waitForFunction(`document.querySelector('.app-shell').dataset.page === 'releases' && document.querySelector('main').innerText.includes(${JSON.stringify(APP_VERSION)})`);   // the release notes say it whole
    await c.close();
  };
  const entered = async () => {
    const { c, p } = await open({}, '');
    await p.click('[data-first-light-enter="silent"]'); await p.waitForSelector('[data-first-light-action="pause"]');
    assert.deepEqual(await shimmers(p), [], 'not while the film plays');
    await p.keyboard.press('Escape');
    await p.waitForSelector('.studio-version[data-shimmer="sweep"]'); await gone(p, '.studio-version[data-shimmer]'); await gone(p, '.first-light');
    assert.deepEqual(await shimmers(p), ['sweep'], 'once');
    await c.close();
  };
  const passed = async () => {
    const { c, p } = await open({}, '');
    await p.waitForSelector('[data-first-light="gate"]'); await p.keyboard.press('Escape'); await gone(p, '.first-light'); await frames(p);
    assert.deepEqual(await shimmers(p), [], 'past the black page there is none');
    await c.close();
  };
  const calm = async () => {
    const { c, p } = await open({ reducedMotion: 'reduce' }, HOME);
    await p.keyboard.press('Meta+k'); await p.waitForSelector('[data-palette] input'); await p.keyboard.type('Replay First'); await p.keyboard.press('Enter');
    await p.waitForSelector('[data-first-light-action="skip"]'); await p.keyboard.press('Escape');
    await p.waitForSelector('.studio-version[data-shimmer="glow"]');
    assert.deepEqual(await p.evaluate(() => { const e = document.querySelector('.studio-version')!; return [getComputedStyle(e).animationName, getComputedStyle(e, '::after').content]; }), ['version-glow', 'none'], 'it glows and nothing crosses it');
    await gone(p, '.studio-version[data-shimmer]'); assert.deepEqual(await shimmers(p), ['glow']);
    await c.close();
  };
  /* His Escape in the same breath as the black page. The film's own file comes last, when LocAI is quiet, so nothing else hurries the page's effects
     along: this is the start on which its keys used to be heard only after the page had been drawn (CI run 53218887551: the press was lost, and the page stayed). */
  const atOnce = async () => {
    desk.late = /^FirstLightOverlay/;
    const { c, p } = await open({}, `new MutationObserver((_, o) => { if (!document.querySelector('[data-first-light="gate"]')) return; o.disconnect(); window.__pressed = true; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); }).observe(document, { subtree: true, childList: true });`);
    await p.waitForSelector('.taui-stage'); await p.waitForTimeout(600); assert.equal(await p.evaluate(() => (window as Any).__pressed), undefined, 'the black page is still to come');
    desk.letGo();
    await p.waitForFunction('window.__pressed === true'); await gone(p, '.first-light'); await frames(p);
    assert.deepEqual(await shimmers(p), [], 'past the black page there is none');
    await c.close();
  };
  for (const drive of [words, entered, passed, atOnce, calm]) await drive();
}

/* ── typing, the keyboard, Mini on full pages, asleep ── */
const POP = '[data-tai-terms-popover]';
/** More lines of the conversation, as they land in the transcript. */
const say = (p: Any, lines: string[]) => p.evaluate((ls: string[]) => { const s = document.querySelector('.tai-streamer')!; for (const t of ls) { const li = document.createElement('li'); li.textContent = t; s.append(li); } }, lines);
/** `n` lines typed in her composer, by Shift+Enter. */
async function typeLines(p: Any, n: number) {
  await p.click('.taui-composer textarea');
  for (let i = 0; i < n; i++) { await p.keyboard.type(`line ${i}`); await p.keyboard.press('Shift+Enter'); }
  await p.waitForFunction(`document.querySelector('.taui-composer textarea').value.split('\\n').length > ${n}`);
}
/** Where her composer starts on the page, however far the page has scrolled. */
const COMPOSER_TOP = `Math.round(document.querySelector('.taui-conversation').getBoundingClientRect().top + (document.querySelector('.test-lab')?.scrollTop ?? 0) + scrollY)`;
/** `live`: the live card is looked at here too. */
async function typedSmall(width: number, height: number, live = false) {
  const { p, c } = await onStage(width, height), at = `${width}x${height}`;
  await say(p, LINES.slice(0, 6)); await p.waitForSelector('.taui-stage[data-transcript]');
  await typeLines(p, 5);
  const top = await still(p, COMPOSER_TOP), tops: number[] = [];
  for (let i = 0; i < 5; i++) { await say(p, [LINES[6 + i]!]); tops.push(await still(p, COMPOSER_TOP)); }
  assert.deepEqual(tops, Array(5).fill(top), `${at}: five new lines move the composer`);
  await c.close();
  if (!live) return;
  const again = await onStage(width, height);
  await say(again.p, LINES.slice(0, 6)); await again.p.waitForSelector('.taui-stage[data-transcript]');
  await liveCard(again.p, at); await again.c.close();
}
async function askingAndKeyboard() {
  const { p, c } = await onStage(1280, 800, [asking]), PILL = '[data-tai-terms-hidden]';
  await p.waitForSelector(POP);
  const clear = async (when: string) => {
    const [card, composer] = await still(p, `[${BOX}(document.querySelector('${POP}')), ${BOX}(document.querySelector('.taui-composer'))]`);
    apart(card, composer, `the asking card and the composer, ${when}`); return composer;
  };
  const before = await clear('empty');
  await typeLines(p, 4);
  assert.ok((await clear('four lines typed')).h > before.h, 'the composer grew');
  const on = () => p.evaluate(() => { const e = document.activeElement as HTMLElement | null; return e?.dataset.taiTermsHidden ? 'the pill ' + e.dataset.taiTermsHidden : e && 'taiTermsHide' in e.dataset ? 'Hide ' + e.closest<HTMLElement>('[data-tai-terms-card]')?.dataset.taiTermsCard : e?.outerHTML.slice(0, 80); });
  await p.focus('[data-tai-terms-hide]'); await p.keyboard.press('Enter'); await p.waitForSelector(PILL); await frames(p);
  assert.equal(await on(), 'the pill booking-demo01', 'Enter on Hide');
  await p.keyboard.press('Enter'); await p.waitForSelector(POP); await frames(p);
  assert.equal(await on(), 'Hide booking-demo01', 'Enter on the pill');
  await c.close();
}
/** In Mini on a page full of its own things; then, on the Hub, she is closed and what waits is in the Companion's corner. */
async function miniOnPage(width: number, height: number, page: 'Today' | 'Hub') {
  const { p, c } = await onStage(width, height, [asking]), at = `${page} ${width}x${height}`;
  await p.waitForSelector(POP);
  if (page === 'Hub') await p.locator('.studio-dests button', { hasText: 'Hub' }).first().click();
  else { await p.keyboard.press('Meta+k'); await p.waitForSelector('[data-palette] input'); await p.keyboard.type('TIA Today'); await p.keyboard.press('Enter'); }
  await p.waitForFunction(`document.querySelector('.app-shell').dataset.page !== 'tai-companion' && !!document.querySelector('[data-tai-whisper] [data-tai-terms-card]')`);
  const g = await still(p, `(() => { const q = s => { const e = document.querySelector(s); return e && getComputedStyle(e).visibility !== 'hidden' ? ${BOX}(e) : null; };
    return { card: q('[data-tai-terms-cards]'), view: q('.tai-whisper > .tai-mini-approvals'), side: q('.app-shell > .sidebar'), rail: q('.srail-zone .srail'), dock: q('[data-tai-dock]') }; })()`);
  assert.ok(g.card && g.view && g.dock && (page === 'Hub' ? g.rail : g.side), `${at}: ${JSON.stringify(g)}`);
  const seen = { l: Math.max(g.card.l, g.view.l), t: Math.max(g.card.t, g.view.t), r: Math.min(g.card.r, g.view.r), b: Math.min(g.card.b, g.view.b) };
  assert.ok(seen.r - seen.l > 200 && seen.b - seen.t > 90, `${at}: the card is to be seen ${JSON.stringify(seen)}`);
  for (const what of ['side', 'rail', 'dock'] as const) if (g[what]) assert.ok(shared(seen, g[what]) < 1, `${at}: the card lies on the ${what} ${JSON.stringify([seen, g[what]])}`);
  if (page === 'Hub') {
    await p.click('[data-tai-action="close"]'); await gone(p, '[data-tai-dock]');
    await p.keyboard.press('Meta+k'); await p.waitForSelector('[data-palette] input'); await p.keyboard.type('TIA Companion'); await p.keyboard.press('Enter');
    const PILL = '[data-taui-terms-corner="asleep"] [data-tai-terms-hidden="booking-demo01"]';
    await p.waitForSelector(PILL); assert.equal(await p.locator(POP).count(), 0, 'closed: no card of its own');
    await p.click(PILL); await p.waitForSelector(`${POP} [data-tai-terms-card="booking-demo01"]`); await gone(p, '[data-taui-terms-corner="asleep"]');
  }
  await c.close();
}
/** Mini's stack between the side list and a pinned rail, for docks all over the window. */
function miniStackTable() {
  const roof = 56;
  for (let vw = 900; vw <= 2000; vw += 100) for (const vh of [620, 800, 1080]) for (const lo of [0, 220]) for (const hi of [vw, vw - 280]) for (const h of [180, 520, 900]) {
    for (let left = lo; left <= hi - 150; left += 65) for (let top = roof + 8; top <= vh - 190; top += 55) {
      const dock = { left, top, right: left + 150, bottom: top + 190 }, q = miniStackPlace({ dock, vw, vh, h, roof, lo, hi }), at = `${vw}x${vh} lo ${lo} hi ${hi} h ${h} dock ${left},${top}: ${JSON.stringify(q)}`;
      const box = { l: q.left, t: q.top, r: q.left + q.width, b: q.top + Math.min(h, q.maxH) };
      assert.ok(box.l >= lo && box.r <= hi, `${at}: outside the page between the panes`);
      assert.ok(box.t >= roof, `${at}: under the top bar`);
      assert.ok(shared(box, { l: dock.left, t: dock.top, r: dock.right, b: dock.bottom }) < 1, `${at}: on her dock`);
    }
  }
}

/* ── TIA's iPhone ── */
const load = (p: string) => import(pathToFileURL(join(process.cwd(), p)).href);
/** A booking desk with records of the real shape; `given` is what reached it over the link. */
function phoneDesk() {
  const subs = new Set<(b: Any) => void>(), given: Any[] = [];
  let b: Any = { ...needing, goal: 'parking for your trip' };
  const save = (next: Any) => { b = next; for (const f of subs) f(b); return b; };
  return { given, /** the booking comes to wait, as the launcher's own does */ arrive: () => save({ ...b }), moveOn: () => save({ ...b, ...asking, askedAt: 3 }),
    list: () => [b], get: (id: string) => (id === b.id ? b : null), isOpen: () => true, underWay: () => false, onChange: (f: (b: Any) => void) => { subs.add(f); return () => subs.delete(f); },
    provide: async ({ values }: Any) => { given.push(values); return { ok: true, booking: save({ ...b, ...asking }) }; }, stop: async () => ({ ok: false }), yes: async () => ({ ok: false }) };
}
/** The screen as it is: nothing wider than it or outside it, no control on another, and every button of the card reachable and whole. */
async function fits(p: Any, at: string) {
  const m = await p.eval(() => (window as Any).__t.measure());
  assert.deepEqual({ sideways: m.sideways, outside: m.outside, overlaps: m.overlaps }, { sideways: [], outside: [], overlaps: [] }, at);
  const bad = await p.eval(() => [...document.querySelectorAll('.detail button, .detail input')].map(e => {
    e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5 && e.scrollWidth <= e.clientWidth + 1 && (e.matches(':disabled') || (!!hit && e.contains(hit))) ? null : `${e.textContent || e.tagName} ${JSON.stringify(r)}`;
  }).filter(Boolean));
  assert.deepEqual(bad, [], `${at}: the card's buttons`);
}
/** On Talk with a plate waiting: he asks, and her long answer is coming. */
async function longAnswer(p: Any, rig: Any) {
  rig.mind.ask = async (kind: string, q: Any) => { if (kind === 'turn') { rig.link.fromHome('turn.user', { turnId: 't1', text: q.text, asked: q.id, where: 'home', startedAt: 1 }); rig.link.fromHome('response.started', { responseId: 'r1', turnId: 't1', where: 'home', startedAt: 1 }); } return { ok: true }; };
  await p.click({ css: '.talkto' }); await p.screen('talk');
  await p.until('the card', () => !!document.querySelector('.talk .cap .detail input'));
  await p.until('her thinking', () => document.querySelector<HTMLElement>('[data-view=talk]')?.dataset.phase === 'thinking');
  const text = `${'The covered lot by the airport is the better of the two, boss. '.repeat(14)}ONE.`;
  const heard = async (tag: string) => { await p.until(`her words ${tag}`, (t: string) => document.querySelector<HTMLElement>('.talk .cap')!.textContent!.includes(t), [tag]); await p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))); };
  rig.link.fromHome('response.delta', { responseId: 'r1', text }); await heard('ONE');
  return { heard,
    done: (more = '') => rig.link.fromHome('response.completed', { responseId: 'r1', text: text + (more && ` And more of it TWO.${more}`) }),
    /* Where a run of her words stands against the box that scrolls. */
    inCap: (tag: string) => p.eval((t: string) => { const cap = document.querySelector('.talk .cap')!, walk = document.createTreeWalker(cap, NodeFilter.SHOW_TEXT); let n: Node | null;
      while ((n = walk.nextNode())) { const i = n.nodeValue!.indexOf(t); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + t.length); const a = r.getBoundingClientRect(), c = cap.getBoundingClientRect(); return { in: a.top >= c.top - 1 && a.bottom <= c.bottom + 1, over: cap.scrollHeight - cap.clientHeight }; }
      return null; }, tag),
    field: () => p.eval(() => { const cap = document.querySelector('.talk .cap')!.getBoundingClientRect(), e = document.querySelector('.talk .detail input')!, r = e.getBoundingClientRect(), head = document.querySelector('.talk .detail-head')!.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { seen: r.top >= cap.top - 1 && r.bottom <= cap.bottom + 1 && !!hit && e.contains(hit), head: head.top >= cap.top - 1, focus: document.activeElement === e, top: r.top }; }),
  };
}
async function phones() {
  const [{ startRig }, drive] = await Promise.all([load('tests/support/pocket-app/rig.mjs'), load('tests/support/pocket-app/browser.mjs')]);
  const profile = mkdtempSync(join(tmpdir(), 'locai-s7-phone-')), b = await drive.browser(profile);
  const one = (width: number, height: number, run: (p: Any, rig: Any, desk: ReturnType<typeof phoneDesk>, at: string) => Promise<void>) => async () => {
    const rig = await startRig(), desk = phoneDesk();
    try { rig.link.attachBookings(desk); desk.arrive(); const p = await drive.paired(b, rig, { ...drive.CALM, width, height }); await run(p, rig, desk, `${width}x${height}`); } finally { await rig.close(); }
  };
  /** The card as it stands: his Mac named for its own page, Not now a round × at its top right, and Stop booking beside the giving. */
  const card = async (p: Any, at: string) => {
    await p.until('the card', () => !!document.querySelector('.detail input'));
    assert.match(await p.text('.detail'), /For the practice site I need/, at);
    const c = await p.eval(() => { const q = (s: string) => document.querySelector(s)!.getBoundingClientRect(), d = q('.detail'), x = q('.detail button.putaway');
      return { place: document.querySelector<HTMLElement>('.detail small')!.innerText, name: (window as Any).__t.name(document.querySelector('.detail button.putaway')), round: Math.abs(x.width - x.height), right: d.right - x.right, top: x.top - d.top, width: d.width,
        buttons: [...document.querySelectorAll<HTMLElement>('.detail-acts button')].map(e => e.innerText.trim()) }; });
    assert.match(c.place, /On your Mac/, at); assert.doesNotMatch(c.place, /127\.0\.0\.1/, at);
    assert.equal(c.name, 'Not now', at); assert.ok(c.round <= 1 && c.right >= 0 && c.right < c.width / 4 && c.top >= 0 && c.top < 40, `${at}: Not now is a round button at the top right ${JSON.stringify(c)}`);
    assert.deepEqual(c.buttons, ['Give it to her', 'Stop booking'], at);
    await fits(p, at);
  };
  try {
    // one phone after the other: side by side in one browser here, the second one never finished pairing and nothing ended the wait
    for (const phone of [
      // on Talk, while she is at it: typed in the field and given with a real mouse press, which leaves the keyboard where it is
      one(375, 812, async (p, rig, desk, at) => {
        // her mind takes what he said and does not answer yet
        rig.mind.ask = async (kind: string, q: Any) => { if (kind === 'turn') { rig.link.fromHome('turn.user', { turnId: 't1', text: q.text, asked: q.id, where: 'home', startedAt: 1 }); rig.link.fromHome('response.started', { responseId: 'r1', turnId: 't1', where: 'home', startedAt: 1 }); } return { ok: true }; };
        await p.click({ css: '.talkto' }); await p.screen('talk');
        await p.until('her thinking', () => document.querySelector<HTMLElement>('[data-view=talk]')?.dataset.phase === 'thinking');
        rig.link.fromHome('mind.working', { label: 'Searching for parking', doing: 'working', turnId: 't1' });
        await p.until('what she is doing', () => /Working/.test(document.querySelector<HTMLElement>('.talk .mid')?.innerText ?? ''));
        assert.match(await p.text('.talk .mid'), /^Working\s*Searching for parking$/, at);
        assert.deepEqual(await p.eval(() => [...document.querySelectorAll('.talk .mid *')].filter(e => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0).map(e => e.textContent)), [], `${at}: her label is whole`);
        await card(p, `${at} talk`);
        await p.click({ css: '.detail input' }); await p.type('123 DMO');
        const give = await p.at({ name: '^Give it to her$' });
        await p.mouse('mouseMoved', give); await p.mouse('mousePressed', give);
        assert.equal(await p.eval(() => document.activeElement?.matches('.detail input') ?? false), true, `${at}: the press takes no focus from the field`);
        await p.mouse('mouseReleased', give);
        await p.until('the card gone', () => !document.querySelector('.detail'));
        assert.deepEqual(desk.given, [{ plate: '123 DMO' }], `${at}: booking.provide reached the Mac once, with what he typed`);
      }),
      // the booking moves on somewhere else and the card goes without a touch
      one(440, 956, async (p, _rig, desk, at) => {
        await p.click({ name: '^Type to TIA$' }); await p.screen('thread');
        await card(p, `${at} thread`);
        desk.moveOn(); await p.until('the card gone', () => !document.querySelector('.detail'));
        assert.deepEqual(desk.given, [], at);
      }),
      // a long answer while a plate waits: her words are followed, and the card comes back into view when she is done
      one(375, 812, async (p, rig, _desk, at) => {
        const talk = await longAnswer(p, rig);
        const saying = await talk.inCap('ONE');
        assert.ok(saying.over > 40, `${at}: her answer is longer than the room ${JSON.stringify(saying)}`); assert.ok(saying.in, `${at}: her last words are in view while she says it`);
        talk.done();
        await p.until('the card back in view', () => document.querySelector('.talk .cap')!.scrollTop < 2);
        const done = await talk.field(); assert.ok(done.seen && done.head, `${at}: done, the card is in view ${JSON.stringify(done)}`);
      }),
      // and while he types in it, neither more of her words nor her being done scrolls it away
      one(375, 812, async (p, rig, _desk, at) => {
        const talk = await longAnswer(p, rig);
        await p.click({ css: '.talk .detail input' }); await p.type('12');
        const typing = await talk.field(); assert.ok(typing.focus && typing.seen, `${at}: ${JSON.stringify(typing)}`);
        const same = async (when: string) => { const now = await talk.field(); assert.ok(now.focus && now.seen && Math.abs(now.top - typing.top) < 2, `${at}: ${when} scrolled the card away while he types ${JSON.stringify([typing, now])}`); };
        rig.link.fromHome('response.delta', { responseId: 'r1', text: ' And more of it TWO.' }); await talk.heard('TWO'); await same('more of her words');
        talk.done(' THREE.'); await talk.heard('THREE'); await same('her being done');
      }),
      // the line drops with a plate half typed: it is still there when the line is back, the buttons rest meanwhile, and Thread claims no work
      one(375, 812, async (p, rig, desk, at) => {
        await p.click({ name: '^Type to TIA$' }); await p.screen('thread');
        await p.until('the card', () => !!document.querySelector('.detail input'));
        await p.click({ css: '.detail input' }); await p.type('123 D');
        const now = () => p.eval(() => ({ typed: document.querySelector<HTMLInputElement>('.detail input')?.value ?? null, rest: [...document.querySelectorAll<HTMLButtonElement>('.detail-acts button')].map(b => b.disabled), work: document.querySelector<HTMLElement>('[data-view=thread] .work')?.innerText.replace(/\s+/g, ' ').trim() ?? null }));
        rig.link.fromHome('mind.working', { label: 'Searching for parking', doing: 'working', turnId: 't1' });
        await p.until('her work said', () => /Working/.test(document.querySelector<HTMLElement>('[data-view=thread] .work')?.innerText ?? ''));
        rig.zero(true); await p.until('no line', () => /Blocked: Zero-egress/.test(document.querySelector<HTMLElement>('.pill.line')?.innerText ?? ''));
        assert.deepEqual(await now(), { typed: '123 D', rest: [true, true], work: null }, `${at}: line down`);
        rig.zero(false); await p.eval(() => { window.dispatchEvent(new Event('online')); });   // a settled close is tried again when the phone has reason to
        await p.until('the line back', () => document.querySelector('.pill.line')?.textContent?.startsWith('Home'));
        await p.until('the buttons awake', () => !document.querySelector<HTMLButtonElement>('.detail-acts button[type=submit]')?.disabled);
        assert.equal((await now()).typed, '123 D', `${at}: what he typed is still there`);
        assert.deepEqual(desk.given, [], at);
      }),
    ]) await phone();
    assert.deepEqual(drive.errors, [], 'no page threw');
  } finally { await b.close(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ } }
}

/* ── run: one app build, the drives side by side, then each proof ── */
const errors: string[] = [];
const dirs = [mkdtempSync(join(tmpdir(), 'locai-s7-app-')), mkdtempSync(join(tmpdir(), 'locai-s7-profile-'))];
appDir = dirs[0]!;
const run = (f: () => Promise<unknown>) => f().then(() => null, (e: unknown) => e ?? new Error('failed'));
/* Three drives at a time: more of the whole app at once and a page's first load can outlast the driver's wait on a busy machine. */
let free = 3; const queue: Array<() => void> = [];
const turn = async <T,>(f: () => Promise<T>): Promise<T> => { if (free > 0) free--; else await new Promise<void>(r => queue.push(r)); try { return await f(); } finally { const next = queue.shift(); if (next) next(); else free++; } };
let setup: unknown = null;
const results: Record<string, Promise<unknown>> = {};
if (exe) {
  setup = await run(async () => { browser = await chrome(dirs[1]!, errors); await packApp(appDir); });
  if (!setup) {
    results.card = run(() => Promise.all([turn(() => cardHides(1280, 800)), turn(() => cardHides(1200, 640))]));
    results.transcript = run(() => Promise.all([turn(() => transcript(1280, 800)), turn(() => transcript(1440, 900))]));
    results.readout = run(() => turn(readout));
    results.badge = run(() => turn(badge));
    results.phone = run(() => turn(phones));
    results.typed = run(() => Promise.all([turn(() => typedSmall(1180, 800, true)), turn(() => typedSmall(1280, 620))]));
    results.asking = run(() => turn(askingAndKeyboard));
    results.pages = run(() => Promise.all([turn(() => miniOnPage(1280, 800, 'Today')), turn(() => miniOnPage(1100, 760, 'Hub'))]));
    await Promise.all(Object.values(results));
  }
}
const PROOFS: Array<[string, string, string, string, (() => void) | null]> = [
  ['card', 'a_booking_card_hides_to_a_pill_comes_back_and_covers_neither_the_readout_nor_mini_tia',
    'A booking’s floating card can be hidden without stopping anything, comes back by its pill or by news, and never lies on the header readout or on Mini TIA.', 'components/TaiTermsCard useTermsHidden; TaiDelivery stagePopover; tai/stageLayout miniStackPlace', null],
  ['transcript', 'her_transcript_and_her_orb_never_share_a_pixel',
    'Her words scroll above the composer with the newest in view, and never stand on her orb.', 'components/tai/stageLayout stagePlan/useStagePlan; styles/103-v69-stage.css', stagePlanTable],
  ['readout', 'the_readout_sits_still_in_the_header_row_and_opens_its_drawer',
    'The stage’s five figures sit in the header row without moving it, and a press on Visuals opens the drawer under them until Escape.', 'components/tai/StageReadoutDrawer seat; styles/103-v69-stage.css', null],
  ['badge', 'the_badge_says_two_numbers_and_shimmers_once_after_a_film',
    'The top bar says the release, the whole version is one step away, and the badge shimmers once after First Light and not after the black page alone, which hears his keys from the moment it is there.', 'components/VersionBadge; utils/firstLight settled/littleMotion; components/FirstLightOverlay keys', settledCounts],
  ['phone', 'on_his_iphone_a_wanted_detail_is_given_there_and_what_she_does_is_named',
    'On the iPhone a booking that needs a detail takes it there, keeps what is half typed, stays in reach while she speaks, and Talk says what she is doing.', 'pocket/detail DetailCard; pocket/screens TalkScreen; scripts/remote/link-bookings', null],
  ['typed', 'on_a_small_window_new_lines_move_no_composer_and_the_live_card_keeps_off_her',
    'On a small window with lines typed in the composer, new transcript lines leave the composer where it is, and the live card keeps off her orb and the transcript.', 'components/tai/stageLayout stagePlan flows; styles/103-v69-stage.css', null],
  ['asking', 'an_asking_card_keeps_off_the_composer_and_the_keyboard_follows_hide_and_back',
    'The card that asks for a yes never covers the composer as it grows, and by keyboard Hide leaves him on the pill and the pill on the card’s Hide.', 'TaiDelivery STAGE_COMPOSER/stagePopover; TaiTermsCard useTermsHidden', null],
  ['pages', 'mini_keeps_its_card_off_the_panes_and_her_dock_and_a_closed_tia_still_shows_what_waits',
    'Beside Mini TIA the card lies on neither side list, rail nor dock, and with her closed the corner pill wakes her with the card open.', 'tai/stageLayout miniStackPlace/paneEdges; tai/TaiCompanion termsAsleep', miniStackTable],
];
for (const [name, id, claimed, sourceRef, unit] of PROOFS) {
  const what = { claim: undefined as never, id: `v69.s7.ui.${id}`, evidence: 'production-mount' as const, sourceRef, detail: claimed };
  if (unit && !exe) await provesAsync({ ...what, id: `${what.id}.without_a_browser`, evidence: 'production-behavior' }, async () => unit());
  if (!exe) { notRun(what, 'no Chrome, Chromium or Edge found here (set CHROME_PATH to one)'); continue; }
  await provesAsync(what, async () => {
    unit?.();
    if (setup) throw setup;
    assert.ok(results[name], 'its drive was started');
    const failed = await results[name]; if (failed) throw failed;
    if (name !== 'phone') assert.deepEqual(errors, [], 'no page threw');
  });
}
await browser?.close().catch(() => {});
for (const d of desks) d.close();
for (const d of dirs) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
finishEvidenceSuite('v6.9 s7 · The booking card, her stage, the readout, the badge and the iPhone · $0');
