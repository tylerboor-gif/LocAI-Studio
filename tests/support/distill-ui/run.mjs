// v6.9 session 2, Gate C — uses "Distill to Build Plan" (./entry.tsx) in headless Chromium (../pocket-app/browser.mjs) and prints what it saw as one line of JSON. Run by
// tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx. With DISTILL_SHOTS=<folder> (a builder's look check only) it saves pictures at twice the size there.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, errors, exe, newPage, pause } from '../pocket-app/browser.mjs';

const say = o => { console.log(JSON.stringify(o)); };
let build; try { ({ build } = createRequire(import.meta.url)('esbuild')); } catch { say({ notRun: 'esbuild is not installed here' }); process.exit(0); }
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const here = fileURLToPath(new URL('.', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'locai-distill-ui-')), shots = process.env.DISTILL_SHOTS;
const out = {}, looks = {};
async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 700) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t, out[name]?.error ?? ''); }

/** Inside the page: what of the window is cut off, lies on something else or is too small; and the words to be read on the pixels behind them. */
function measure() {
  const root = document.querySelector('.distill-sheet'), o = { cut: [], overlaps: [], small: [], unnamed: [], texts: [] }, W = innerWidth, H = innerHeight;
  const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .05;
  const what = e => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ')[0]} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)}"`;
  const scroller = e => { for (let p = e.parentElement; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return null; };
  /* What can be seen of it: cut by every box above it that cuts. */
  const seen = e => { const r = e.getBoundingClientRect(); let l = r.left, t = r.top, x = r.right, y = r.bottom; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); t = Math.max(t, q.top); y = Math.min(y, q.bottom); l = Math.max(l, q.left); x = Math.min(x, q.right); } return { l, t: Math.max(0, t), r: Math.min(W, x), b: Math.min(H, y) }; };
  const sheet = root.getBoundingClientRect(); if (sheet.left < -.5 || sheet.top < -.5 || sheet.right > W + .5 || sheet.bottom > H + .5) o.cut.push(`the window itself ${Math.round(sheet.left)},${Math.round(sheet.top)}..${Math.round(sheet.right)},${Math.round(sheet.bottom)} of ${W}x${H}`);
  for (const e of [root, ...root.querySelectorAll('*')]) { if (!vis(e)) continue; const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 1 && /hidden|auto|scroll|clip/.test(s.overflowX) && !e.closest('pre,.sr-only')) o.cut.push(`wider than it is: ${what(e)} ${e.scrollWidth} in ${e.clientWidth}`); }
  const controls = [...root.querySelectorAll('button,[role=option],input,a[href]')].filter(vis);
  for (const e of controls) { const r = e.getBoundingClientRect(), s = seen(e); if (!(e.getAttribute('aria-label') || e.textContent.trim())) o.unnamed.push(e.outerHTML.slice(0, 90)); if (!scroller(e) && (s.r - s.l < r.width - 1 || s.b - s.t < r.height - 1)) o.cut.push(`cut: ${what(e)}`); if (!e.disabled && (r.width < 27.5 || r.height < 27.5)) o.small.push(`${what(e)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
  const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
  const blocks = [...controls, ...root.querySelectorAll('.distill-line,.ui-alert,.distill-plan,.distill-who,.hub-sheet-head,.hub-sheet-foot')].filter(vis);
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) { const a = blocks[i], b = blocks[j]; if (a.contains(b) || b.contains(a)) continue; const x = seen(a), y = seen(b); if (x.r > x.l && x.b > x.t && y.r > y.l && y.b > y.t && meet(x, y)) o.overlaps.push(`${what(a)} over ${what(b)}`); }
  let n = 0; for (const e of [root, ...root.querySelectorAll('*')]) {
    const own = [...e.childNodes].filter(c => c.nodeType === 3 && c.nodeValue.trim()); if (!own.length || !vis(e) || e.closest(':disabled,.sr-only,[aria-hidden=true]')) continue;
    const range = document.createRange(); range.selectNodeContents(own[0]); const r = range.getClientRects()[0], s = seen(e); if (!r) continue; const l = Math.max(r.left, s.l), t = Math.max(r.top, s.t), w = Math.min(r.right, s.r) - l, h = Math.min(r.bottom, s.b) - t; if (w < 4 || h < r.height * .7) continue;
    e.dataset.t = String(n); o.texts.push({ i: n++, what: what(e), color: getComputedStyle(e).color, big: parseFloat(getComputedStyle(e).fontSize) >= 24 || e.matches('.hub-sheet-x'), x: l, y: t, w, h });
  }
  return o;
}
async function look(p, name) {
  await pause(120);
  const m = await p.eval(measure);
  await p.eval(() => { const s = document.createElement('style'); s.id = 'clear'; s.textContent = '.distill-sheet, .distill-sheet * { color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important; -webkit-text-fill-color: transparent !important; }'; document.head.append(s); });
  await pause(60); const png = await p.png();
  const faint = await p.eval(async (png, texts) => {
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); document.getElementById('clear').remove();
    const k = b.width / innerWidth, lum = c => c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
    const parse = s => { const n = s.match(/[\d.]+/g).map(Number); return s.startsWith('color(') ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; };
    return texts.flatMap(t => { const d = c.getImageData(Math.round(t.x * k), Math.round(t.y * k), Math.max(1, Math.round(t.w * k)), Math.max(1, Math.round(t.h * k))).data, all = []; for (let i = 0; i < d.length; i += 4) all.push([d[i], d[i + 1], d[i + 2]]); all.sort((a, b) => lum(a) - lum(b)); const g = all[all.length >> 1], n = parse(t.color), ink = g.map((v, j) => n[j] * n[3] + v * (1 - n[3])), [hi, lo] = [lum(ink), lum(g)].sort((x, y) => y - x), ratio = (hi + .05) / (lo + .05); return ratio < (t.big ? 3 : 4.5) ? [`${t.what} ${ratio.toFixed(2)}`] : []; });
  }, png, m.texts);
  looks[name] = { cut: m.cut, overlaps: m.overlaps, small: m.small, unnamed: m.unnamed, faint, texts: m.texts.length };
}

let b = null, server = null, profile = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 90 s', ...out }); process.exit(1); }, 90_000);
try {
  await build({ entryPoints: [join(here, 'entry.tsx')], outdir: dir, bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'empty' },
    plugins: [{ name: 'vite-url-assets', setup(ctx) { ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, a => ({ path: a.path, namespace: 'vite-url-asset' })); ctx.onLoad({ filter: /.*/, namespace: 'vite-url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' })); } }] });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/entry.css"></head><body data-view><div id="root"></div><script src="/entry.js"></script></body></html>');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((q, s) => { const path = new URL(q.url, 'http://x').pathname, file = path === '/' ? 'index.html' : path.slice(1); if (['index.html', 'entry.js', 'entry.css'].includes(file)) { s.writeHead(200, { 'Content-Type': types[extname(file)] }); s.end(readFileSync(join(dir, file))); return; } s.writeHead(404); s.end(); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const rig = { url: `http://127.0.0.1:${server.address().port}/` };
  profile = mkdtempSync(join(tmpdir(), 'locai-distill-profile-')); b = await browser(profile);

  const open = async (scene, o = {}) => {
    const p = await newPage(b, rig, { width: 1280, height: 800, mobile: false, standalone: false, reduced: true });
    await p.cdp('Emulation.setDeviceMetricsOverride', { width: o.w ?? 1280, height: o.h ?? 800, deviceScaleFactor: o.dpr ?? 1, mobile: false });
    await p.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.scheme ?? 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await p.cdp('Page.navigate', { url: rig.url });
    await p.until('the page', () => !!window.dz); if (o.dpr) await pause(0);
    await p.eval((s, o) => window.dz.mount(s, o), scene, { sealed: !!o.sealed });
    await p.until('something to see', () => !!document.querySelector('#root button, #locai-overlay-root button'));
    return p;
  };
  const centre = async (p, css) => p.until(`to press ${css}`, c => { const e = [...document.querySelectorAll(c)].at(-1); if (!e || e.disabled) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit)) ? { x, y } : null; }, [css]);
  const tap = async (p, css) => { const at = await centre(p, css); await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await p.mouse('mouseReleased', at); };
  const key = async (p, k, code) => { for (const type of ['keyDown', 'keyUp']) await p.cdp('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code, ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); };
  const has = (p, css) => p.until(css, c => !!document.querySelector(c), [css], 6000);
  const gone = (p, css) => p.until(`no more ${css}`, c => !document.querySelector(c), [css], 6000);
  const text = (p, css) => p.eval(c => document.querySelector(c)?.innerText.replace(/\s+/g, ' ').trim() ?? null, css);
  const win = p => p.eval(() => { const s = document.querySelector('.distill-sheet'), t = c => s?.querySelector(c)?.innerText.replace(/\s+/g, ' ').trim() ?? null; return s ? { title: t('.hub-sheet-head strong'), sub: t('.hub-sheet-head .hub-fine'), who: t('[data-distill-model] .ui-select-value'), cost: t('[data-distill-cost]'), held: t('[data-distill-held]'), sealed: t('[data-distill-sealed]'), step: t('[data-distill-step]'), draft: s.querySelector('[data-distill-draft]')?.textContent.length ?? null, done: t('[data-distill-done]'), refused: t('[data-distill-refused]'), failed: t('[data-distill-failed]'), stopped: t('[data-distill-stopped]'), note: t('[data-distill-note]'), check: t('[data-distill-check]'), head: (() => { const a = s.querySelector('.hub-sheet-head strong')?.getBoundingClientRect(), x = s.querySelector('.hub-sheet-x')?.getBoundingClientRect(), b = s.getBoundingClientRect(); return a && x ? { titleLeft: a.left - b.left < b.width / 4, closeRight: b.right - x.right < b.width / 8 } : null; })(), buttons: [...s.querySelectorAll('.hub-sheet-foot button')].map(e => ({ text: e.innerText.trim(), disabled: e.disabled, title: e.title })), plan: s.querySelector('[data-distill-plan]')?.innerText ?? null, focus: document.activeElement?.tagName + '.' + String(document.activeElement?.className).split(' ')[0] } : null; });
  const seen = p => p.eval(() => ({ speak: window.dz.seen.speak.map(c => ({ model: c.model, prompt: c.prompt, aborted: c.aborted })), local: window.dz.seen.local.length, booked: window.dz.seen.booked }));
  const ctl = (p, o) => p.eval(o => { Object.assign(window.dz.ctl, o); }, o);
  const start = p => tap(p, '[data-distill-start]');
  const openWindow = async p => { await tap(p, '[data-distill-open]'); await has(p, '.distill-sheet'); await has(p, '[data-distill-start],[data-distill-stop],[data-distill-done]'); };
  const pickModel = async (p, label) => { await tap(p, '[data-distill-model] .ui-select-button'); await has(p, '[role=listbox] [role=option]'); const options = await p.eval(() => [...document.querySelectorAll('[role=listbox] [role=option]')].map(e => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), disabled: e.getAttribute('aria-disabled') === 'true' }))); if (label) { await p.eval(l => { [...document.querySelectorAll('[role=listbox] [role=option]')].find(e => e.innerText.includes(l)).dataset.pick = ''; }, label); await tap(p, '[role=option][data-pick]'); await gone(p, '[role=listbox]'); } return options; };

  /* ── what each case needs ── */
  const flows = async () => {
    await step('button', async () => {
      const p = await open('tia'), at = () => p.eval(() => { const d = document.querySelector('[data-distill-open]'), row = d.closest('.tai-review-actions'), x = [...row.querySelectorAll('button')].find(e => /Export/.test(e.innerText + e.getAttribute('aria-label'))); const a = d.getBoundingClientRect(), b = x?.getBoundingClientRect(); return { words: d.innerText.trim(), disabled: d.disabled, title: d.title, export: !!x, beside: !!b && Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)) < 6 && a.right <= b.left + 1 }; });
      const full = await at(); const q = await open('empty'); const empty = await q.eval(() => { const d = document.querySelector('[data-distill-open]'); return { disabled: d.disabled, title: d.title }; });
      return { full, empty };
    });
    await step('question', async () => {
      const p = await open('tia'); await openWindow(p); const first = await win(p), before = await seen(p);
      const options = await pickModel(p, 'Qwen'); const local = await win(p); await pickModel(p, 'Gemini'); const back = await win(p);
      const picked = await seen(p); await start(p); await has(p, '[data-distill-done]'); const after = await seen(p);
      return { first, options, local, back, sentBefore: before.speak.length + before.local + picked.speak.length + picked.local, after: after.speak.length, prompt: after.speak[0]?.prompt };
    });
    await step('writing', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { hold: true, holdAt: 8 }); await start(p); await p.until('the draft', () => (document.querySelector('[data-distill-draft]')?.textContent.length ?? 0) > 40); await pause(200);
      const one = await win(p); await ctl(p, { holdAt: 20 }); await p.until('more of it', n => document.querySelector('[data-distill-draft]').textContent.length > n, [one.draft]); await pause(200); const two = await win(p);
      await tap(p, '.distill-sheet .hub-sheet-x'); await gone(p, '.distill-sheet'); const outside = await text(p, '[data-distill-open]');
      await openWindow(p); const again = await win(p), sent = (await seen(p)).speak.length;
      await tap(p, '.distill-sheet .hub-sheet-x'); await gone(p, '.distill-sheet'); await ctl(p, { hold: false }); await p.until('it is written', () => window.dz.state()?.phase === 'done'); const after = await text(p, '[data-distill-open]');
      await openWindow(p); const finished = await win(p);
      return { one, two, outside, again, sent, after, finished, sentAtEnd: (await seen(p)).speak.length };
    });
    await step('stopped', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { hold: true, holdAt: 8 }); await start(p); await p.until('the draft', () => (document.querySelector('[data-distill-draft]')?.textContent.length ?? 0) > 40);
      await tap(p, '[data-distill-stop]'); await has(p, '[data-distill-stopped]'); const s = await win(p), first = await seen(p);
      await ctl(p, { hold: false }); await start(p); await has(p, '[data-distill-done]');
      return { s, aborted: first.speak[0].aborted, booked: first.booked, again: (await seen(p)).speak.length };
    });
    await step('done', async () => {
      const p = await open('tia'); await openWindow(p); await start(p); await has(p, '[data-distill-done]'); const s = await win(p), plan = await p.eval(() => ({ markdown: window.dz.state().run.plan.markdown, claims: window.dz.state().run.plan.claims.length, sha: window.dz.state().run.receipt?.sha256 ?? null }));
      await tap(p, '[data-distill-download]'); await p.until('the download', () => window.dz.seen.downloads.length); await has(p, '[data-distill-note]'); const downloaded = await win(p), files = await p.eval(() => window.dz.seen.downloads);
      await tap(p, '[data-distill-hub]'); await gone(p, '.distill-sheet'); await pause(150);
      const hub = await p.eval(() => window.dz.seen.hub.map(h => ({ name: h.name, goal: h.goal.slice(0, 80), standalone: h.standalone, files: h.files.map(f => ({ name: f.name, text: f.text })), sha: h.buildPlan?.sha256 })));
      await openWindow(p); await tap(p, '[data-distill-again]'); await has(p, '[data-distill-start]'); const again = await win(p);
      return { s, plan, downloaded, files, hub, again, sent: (await seen(p)).speak.length };
    });
    await step('refused', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { plan: 'bare' }); await start(p); await has(p, '[data-distill-refused]'); const s = await win(p);
      await tap(p, '[data-distill-download]'); await p.until('the download', () => window.dz.seen.downloads.length);
      return { s, files: await p.eval(() => window.dz.seen.downloads.map(f => f.name)), hub: await p.eval(() => window.dz.seen.hub.length) };
    });
    await step('held', async () => {
      const p = await open('tia'); await openWindow(p); const paid = await win(p); await pickModel(p, 'Qwen'); const local = await win(p); return { paid, local };
    });
    await step('sealed', async () => {
      const p = await open('tia', { sealed: true }); await openWindow(p); const s = await win(p), options = await pickModel(p); await pause(200); const keyboard = await p.eval(() => document.activeElement?.getAttribute('role') ?? document.activeElement?.className ?? null);
      await key(p, 'Escape', 27); await pause(300); const afterEscape = { list: await p.eval(() => !!document.querySelector('[role=listbox]')), window: !!(await win(p)) };
      if (afterEscape.list) { await tap(p, '.distill-sheet .hub-sheet-head strong'); await gone(p, '[role=listbox]'); }
      await start(p); await has(p, '[data-distill-done]'); const sent = await seen(p); return { s, options, keyboard, afterEscape, paid: sent.speak.length, local: sent.local };
    });
    await step('failure', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { fail: 'The maker is over its limit. Try again in a minute.' }); await start(p); await has(p, '[data-distill-failed]'); const s = await win(p);
      await ctl(p, { fail: '' }); await start(p); await has(p, '[data-distill-done]'); return { s, sent: (await seen(p)).speak.length };
    });
    await step('cut', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { cut: 3 }); await start(p); await has(p, '[data-distill-refused]'); const s = await win(p), markdown = await p.eval(() => window.dz.state().run.plan.markdown), sent = (await seen(p)).speak.length;
      await tap(p, '[data-distill-download]'); await p.until('the download', () => window.dz.seen.downloads.length);
      return { s, markdown, sent, files: await p.eval(() => window.dz.seen.downloads), hub: await p.eval(() => window.dz.seen.hub.length) };
    });
    await step('costs', async () => {
      const p = await open('tia'); await openWindow(p); await ctl(p, { cut: 1, costs: [0.0421, null] }); await start(p); await has(p, '[data-distill-done]'); const partly = await win(p);
      await tap(p, '[data-distill-again]'); await ctl(p, { cut: 0, costs: [null] }); await start(p); await has(p, '[data-distill-done]'); return { partly, wholly: await win(p) };
    });
    await step('marked', async () => {
      const p = await open('tia'); await openWindow(p); await pickModel(p, 'Qwen'); await start(p); await has(p, '[data-distill-done]'); await has(p, '[data-distill-private]');
      const m = await p.eval(() => { const l = document.querySelector('[data-distill-private]'), b = document.querySelector('[data-distill-plan]'); return { line: l.innerText.replace(/\s+/g, ' ').trim(), above: l.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1, markdown: window.dz.state().run.plan.markdown }; });
      const s = await seen(p); return { ...m, sent: s.speak.length, local: s.local };
    });
    await step('escape', async () => {
      const p = await open('sheet'); await openWindow(p);
      const sheets = () => p.eval(() => ({ distill: !!document.querySelector('.distill-sheet'), transcript: !!document.querySelector('.tai-transcript-sheet') }));
      await tap(p, '.distill-sheet .distill-line'); await pause(100); const pressedInside = await sheets();
      await p.eval(() => { window.__esc = 0; addEventListener('keydown', e => { if (e.key === 'Escape') window.__esc++; }); }); await key(p, 'Escape', 27); await pause(250); const once = await sheets(), reached = await p.eval(() => window.__esc);
      // Where Escape did not shut it, its own button does, so that the second press can still be looked at.
      if (once.distill) { await tap(p, '.distill-sheet .hub-sheet-x'); await gone(p, '.distill-sheet'); }
      const on = await p.eval(() => document.activeElement?.hasAttribute('data-distill-open')); await key(p, 'Escape', 27); await pause(250); return { pressedInside, once, reached, onTheButton: on, twice: await sheets() };
    });
    await step('row', async () => {
      const p = await open('row'), rows = () => p.eval(() => window.dz.rows.slice());
      await openWindow(p); await tap(p, '.distill-sheet .distill-line'); await tap(p, '[data-distill-model] .ui-select-button'); await has(p, '[role=listbox]'); await tap(p, '[role=option]'); await key(p, 'Tab', 9);
      await tap(p, '.distill-sheet .hub-sheet-x'); await gone(p, '.distill-sheet'); const pressed = await rows();
      await tap(p, '[data-row]'); return { pressed, rowItself: await rows() };
    });
    await step('roundtable', async () => {
      const p = await open('roundtable'); await has(p, '.workspace-child-actions [data-distill-open]');
      const button = await p.eval(() => { const d = document.querySelector('.workspace-child-actions [data-distill-open]'), r = d.getBoundingClientRect(); return { label: d.getAttribute('aria-label'), words: d.innerText.trim(), disabled: d.disabled, w: r.width, h: r.height }; });
      await openWindow(p); return { button, s: await win(p) };
    });
  };
  /* ── how it looks ── */
  const looksAt = async (w, h, scheme) => {
    const at = `${w}x${h} ${scheme}`, shot = async (p, name) => { if (shots && w === 1280) writeFileSync(join(shots, `${name}-${scheme}.png`), Buffer.from(await p.png(), 'base64')); };
    await step(`looks ${at}`, async () => {
      const dpr = 2, p = await open('tia', { w, h, scheme, dpr });
      await openWindow(p); await look(p, `question ${at}`); await shot(p, 'question');
      await ctl(p, { hold: true, holdAt: 14 }); await start(p); await p.until('the draft', () => (document.querySelector('[data-distill-draft]')?.textContent.length ?? 0) > 150); await look(p, `writing ${at}`); await shot(p, 'writing');
      await ctl(p, { hold: false }); await has(p, '[data-distill-done]'); await look(p, `done ${at}`); await shot(p, 'done');
      await tap(p, '[data-distill-again]'); await ctl(p, { plan: 'bare' }); await start(p); await has(p, '[data-distill-refused]'); await look(p, `refused ${at}`); await shot(p, 'refused');
      return true;
    });
  };
  const some = []; for (const [w, h] of [[1280, 800], [900, 700]]) for (const scheme of ['light', 'dark']) some.push([w, h, scheme]);
  await Promise.all([flows(), (async () => { for (const [w, h, s] of some) await looksAt(w, h, s); })()]);
  say({ ...out, looks, errors });
} catch (e) {
  say({ failed: String(e?.stack ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  clearTimeout(deadline);
  await b?.close().catch(() => {}); server?.close();
  for (const d of [dir, profile]) if (d) { try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ } }
  process.exit(0);
}
