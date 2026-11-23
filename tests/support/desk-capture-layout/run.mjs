// v6.8.8 D1R — opens ./entry.tsx (the real Desk Lab, the app's stylesheet) in headless Chrome at 1400 x 1100, runs a
// capture from the hand, and prints the measured boxes as one line of JSON; then the colours of what is read on the
// preview, in the light and in the dark colour scheme (`colours`). Run by tests/mounted-ui/v688-desk-capture-layout.ts.
// The browser: Playwright's Chromium where Playwright is installed (the builders' Linux container); otherwise an installed
// Chrome, Chromium or Edge (CHROME_PATH, or the usual macOS and Linux places) started headless and driven over its
// DevTools socket. Prints {"notRun": "..."} when there is neither (that is not a pass). Nothing is written into the
// repository: the bundle and the browser's profile go to the system temp folder and are removed. No screenshot is taken.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = fileURLToPath(new URL('.', import.meta.url));
const say = o => { console.log(JSON.stringify(o)); };
let chromium = null, build;
if (!process.env.DESK_LAYOUT_NO_PLAYWRIGHT) { try { ({ chromium } = require('playwright')); } catch { chromium = null; } }
try { ({ build } = require('esbuild')); } catch { say({ notRun: 'esbuild is not installed here' }); process.exit(0); }
const SYSTEM_BROWSERS = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean);
const systemBrowser = () => SYSTEM_BROWSERS.find(p => existsSync(p)) ?? null;
if (!chromium && !systemBrowser()) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }

/** Without Playwright: the page opened in a headless browser at 1400 x 1100, `window.deskLayout.run()` awaited, over the
 *  DevTools protocol (one socket, three commands). Returns the run's result. */
async function overDevTools(exe, url, profile) {
  const child = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--window-size=1400,1100', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1100, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url }, sessionId);
    const evaluate = async expression => {
      const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (out.exceptionDetails) throw new Error(String(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text).split('\n')[0]);
      return JSON.parse(out.result.value);
    };
    const result = await evaluate(`(async () => { const end = Date.now() + 20000; while (!(window.deskLayout && document.querySelector('[data-desk-stage]'))) { if (Date.now() > end) throw new Error('the Desk Lab did not mount'); await new Promise(r => setTimeout(r, 100)); } return JSON.stringify(await window.deskLayout.run()); })()`);
    const colours = [];
    for (const what of ['capture', 'copy']) {
      await evaluate(`(async () => { await window.deskLayout.show(${JSON.stringify(what)}); return 'null'; })()`);
      for (const scheme of ['light', 'dark']) {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
        colours.push({ what, scheme, ...(await evaluate(`JSON.stringify(window.deskLayout.colours())`)) });
      }
    }
    sock.close();
    return { ...result, colours };
  } finally { const gone = new Promise(r => child.once('exit', r)); child.kill('SIGKILL'); await Promise.race([gone, new Promise(r => setTimeout(r, 3000))]); }
}

const dir = mkdtempSync(join(tmpdir(), 'locai-desk-layout-'));
let browser = null, server = null;
try {
  await build({ entryPoints: [join(here, 'entry.tsx')], outdir: dir, bundle: true, platform: 'browser', format: 'iife', jsx: 'automatic', logLevel: 'silent',
    define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
    loader: { '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'empty' },
    plugins: [{ name: 'vite-url-assets', setup(ctx) {
      ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, args => ({ path: args.path, namespace: 'vite-url-asset' }));
      ctx.onLoad({ filter: /.*/, namespace: 'vite-url-asset' }, () => ({ contents: 'export default "about:blank";', loader: 'js' }));
    } }] });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/entry.css"></head><body><div id="root"></div><script src="/entry.js"></script></body></html>');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname, file = path === '/' ? 'index.html' : path.slice(1);
    if (['index.html', 'entry.js', 'entry.css'].includes(file)) { res.writeHead(200, { 'Content-Type': types[extname(file)] }); res.end(readFileSync(join(dir, file))); return; }
    res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{}');   // there is no launcher here
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  if (chromium) { try { browser = await chromium.launch(); } catch { browser = null; } }
  if (browser) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1100 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e?.message ?? e).slice(0, 200)));
    await page.goto(url);
    await page.waitForFunction(() => !!window.deskLayout && !!document.querySelector('[data-desk-stage]'), null, { timeout: 20_000 });
    const result = await page.evaluate(() => window.deskLayout.run());
    const colours = [];
    for (const what of ['capture', 'copy']) {
      await page.evaluate(w => window.deskLayout.show(w), what);
      for (const scheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme: scheme }); colours.push({ what, scheme, ...(await page.evaluate(() => window.deskLayout.colours())) }); }
    }
    say({ ...result, colours, errors, browser: 'playwright' });
  } else {
    const exe = systemBrowser();
    if (!exe) { say({ notRun: 'Playwright’s Chromium did not start and no other browser was found' }); }
    else say({ ...(await overDevTools(exe, url, join(dir, 'profile'))), errors: [], browser: 'devtools' });   // (a page error rejects the run itself)
  }
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  await browser?.close().catch(() => {});
  server?.close();
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the temp folder is the system's to clear */ }
}
