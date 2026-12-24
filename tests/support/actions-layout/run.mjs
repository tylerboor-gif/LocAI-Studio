// v6.8.8.12 session 2B (Gate B): opens ./entry.tsx (Test Bench > GitHub Actions, with the app's stylesheet) in headless Chrome, light and
// dark, at three window widths, and prints what it measured as one line of JSON. Run by
// tests/mounted-ui/v68812-s2b-actions-layout.tsx. The browser rules are ../new-models-layout/run.mjs's; {"notRun": "..."} is not a pass.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listWorkflows } from '../../../scripts/github/workflows.mjs';

const require = createRequire(import.meta.url);
const here = fileURLToPath(new URL('.', import.meta.url));
const say = o => { console.log(JSON.stringify(o)); };
/* The window; the app's main column is as wide as it less a 320 px rail. */
const VIEWS = [820, 1440, 1720].flatMap(width => ['light', 'dark'].map(scheme => ({ key: `w${width}-${scheme}`, width, height: 900, form: width, scheme })));
let chromium = null, build;
if (!process.env.ACTIONS_LAYOUT_NO_PLAYWRIGHT) { try { ({ chromium } = require('playwright')); } catch { chromium = null; } }
try { ({ build } = require('esbuild')); } catch { say({ notRun: 'esbuild is not installed here' }); process.exit(0); }
const SYSTEM_BROWSERS = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean);
const systemBrowser = () => SYSTEM_BROWSERS.find(p => existsSync(p)) ?? null;
if (!chromium && !systemBrowser()) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const READY = form => `(async () => { const end = Date.now() + 20000; while (!window.nmLayout) { if (Date.now() > end) throw new Error('the page did not mount'); await new Promise(r => setTimeout(r, 50)); } return JSON.stringify(await window.nmLayout.run(${form})); })()`;

/** Without Playwright: the page in a headless browser at each width, `window.capLayout.run()` awaited. */
async function overDevTools(exe, url, profile) {
  const child = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--window-size=${VIEWS[0].width},${VIEWS[0].height}`, '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const ws = await new Promise((res, rej) => {
      let err = ''; const t = setTimeout(() => rej(new Error(`the browser did not open its DevTools socket: ${err.slice(-200)}`)), 30_000);
      child.stderr.on('data', d => { err += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(err); if (m) { clearTimeout(t); res(m[1]); } });
      child.on('exit', c => { clearTimeout(t); rej(new Error(`the browser exited (${c}): ${err.slice(-200)}`)); });
    });
    const sock = new WebSocket(ws);
    await new Promise((res, rej) => { sock.onopen = res; sock.onerror = () => rej(new Error('the DevTools socket did not open')); });
    let id = 0; const waiting = new Map();
    sock.onmessage = e => { const m = JSON.parse(String(e.data)); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); } };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const out = {};
    for (const v of VIEWS) {
      await send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: v.scheme }] }, sessionId);
      await send('Page.navigate', { url }, sessionId);
      const r = await send('Runtime.evaluate', { expression: READY(v.form), awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0]);
      out[v.key] = JSON.parse(r.result.value);
    }
    sock.close();
    return out;
  } finally { const gone = new Promise(r => child.once('exit', r)); child.kill('SIGKILL'); await Promise.race([gone, new Promise(r => setTimeout(r, 3000))]); }
}

const dir = mkdtempSync(join(tmpdir(), 'locai-actions-layout-'));
let browser = null, server = null;
try {
  await build({ entryPoints: [join(here, 'entry.tsx')], outdir: dir, bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'empty' },
    plugins: [{ name: 'vite-url-assets', setup(ctx) {
      ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, args => ({ path: args.path, namespace: 'vite-url-asset' }));
      ctx.onLoad({ filter: /.*/, namespace: 'vite-url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' }));
    } }] });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/entry.css"></head><body><div id="root"></div><script src="/workflows.js"></script><script src="/entry.js"></script></body></html>');
  writeFileSync(join(dir, 'workflows.js'), `window.WORKFLOWS=${JSON.stringify(listWorkflows(fileURLToPath(new URL('../../../.github/workflows', import.meta.url))))}`);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname, file = path === '/' ? 'index.html' : path.slice(1);
    if (['index.html', 'entry.js', 'entry.css', 'workflows.js'].includes(file)) { res.writeHead(200, { 'Content-Type': types[extname(file)] }); res.end(readFileSync(join(dir, file))); return; }
    res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{}');   // there is no launcher here
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  if (chromium) { try { browser = await chromium.launch(); } catch { browser = null; } }
  if (browser) {
    const out = { errors: [], browser: 'playwright' };
    for (const v of VIEWS) {
      const page = await browser.newPage({ viewport: { width: v.width, height: v.height }, colorScheme: v.scheme });
      page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 400)); }); page.on('pageerror', e => { out.errors.push(String(e?.message ?? e).slice(0, 200)); if (process.env.ACTIONS_LAYOUT_LOUD) console.error(e?.stack); });
      await page.goto(url);
      out[v.key] = JSON.parse(await page.evaluate(READY(v.form)));
      if (process.env.ACTIONS_LAYOUT_SHOTS) { await page.goto(`${url}?stay`); await page.evaluate(READY(v.form)); await page.screenshot({ path: join(process.env.ACTIONS_LAYOUT_SHOTS, `actions-${v.key}-going.png`), fullPage: true }); await page.goto(url); await page.evaluate(READY(v.form)); }
      if (process.env.ACTIONS_LAYOUT_SHOTS) await page.screenshot({ path: join(process.env.ACTIONS_LAYOUT_SHOTS, `actions-${v.key}.png`), fullPage: true });
      await page.close();
    }
    say(out);
  } else {
    const exe = systemBrowser();
    if (!exe) say({ notRun: 'Playwright’s Chromium did not start and no other browser was found' });
    else say({ ...(await overDevTools(exe, url, join(dir, 'profile'))), errors: [], browser: 'devtools' });
  }
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  await browser?.close().catch(() => {});
  server?.close();
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the temp folder is the system's to clear */ }
}
