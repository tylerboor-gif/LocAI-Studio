// v6.9 session 3 (Gate A): opens ./entry.tsx in headless Chrome, light and dark, and prints what it measured as one line of JSON. Run by
// tests/mounted-ui/v69-s3-header-and-contrast.tsx. The browser rules are ../actions-layout/run.mjs's; {"notRun": "..."} is not a pass.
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
if (!process.env.ACTIONS_LAYOUT_NO_PLAYWRIGHT) { try { ({ chromium } = require('playwright')); } catch { chromium = null; } }
try { ({ build } = require('esbuild')); } catch { say({ notRun: 'esbuild is not installed here' }); process.exit(0); }
const SYSTEM_BROWSERS = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'].filter(Boolean);
const systemBrowser = () => SYSTEM_BROWSERS.find(p => existsSync(p)) ?? null;
if (!chromium && !systemBrowser()) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const SCHEMES = ['light', 'dark'], WIDTHS = [820, 1440, 1720, 3440];
const READY = call => `(async () => { const end = Date.now() + 15000; while (!window.nmLayout) { if (Date.now() > end) throw new Error('the page did not mount'); await new Promise(r => setTimeout(r, 30)); } return JSON.stringify(await window.nmLayout.${call}()); })()`;

/** One headless browser as two verbs and a key: open a page at a size and scheme, evaluate in it, press Tab. */
async function overDevTools(exe, profile) {
  const child = spawn(exe, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = async () => { const gone = new Promise(r => child.once('exit', r)); child.kill('SIGKILL'); await Promise.race([gone, new Promise(r => setTimeout(r, 3000))]); };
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
    const evaluate = async expression => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0]);
      return r.result.value;
    };
    return {
      close, evaluate, errors: [],
      open: async (url, width, scheme) => {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
        await send('Page.navigate', { url }, sessionId);
        // the old document may still answer for a moment
        const end = Date.now() + 15_000;
        while (!(await evaluate(`location.href === ${JSON.stringify(url)} && !!window.nmLayout`).catch(() => false))) { if (Date.now() > end) throw new Error('the page did not mount'); await new Promise(r => setTimeout(r, 30)); }
      },
      tab: async () => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId); },
    };
  } catch (e) { await close(); throw e; }
}
async function overPlaywright(browser) {
  const errors = [];
  let page = null;
  return {
    errors, close: () => browser.close(),
    open: async (url, width, scheme) => {
      await page?.close();
      page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
      page.on('pageerror', e => errors.push(String(e?.message ?? e).slice(0, 200)));
      await page.goto(url);
    },
    evaluate: expression => page.evaluate(expression),
    tab: () => page.keyboard.press('Tab'),
  };
}

const dir = mkdtempSync(join(tmpdir(), 'locai-header-contrast-'));
let driver = null, server = null;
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
  if (chromium) { try { driver = await overPlaywright(await chromium.launch()); } catch { driver = null; } }
  if (!driver) { const exe = systemBrowser(); if (exe) driver = await overDevTools(exe, join(dir, 'profile')); }
  if (!driver) say({ notRun: 'Playwright’s Chromium did not start and no other browser was found' });
  else {
    const out = {};
    for (const scheme of SCHEMES) {
      for (const width of WIDTHS) {
        await driver.open(`${url}?w=${width}`, width, scheme);
        out[`bench-${width}-${scheme}`] = JSON.parse(await driver.evaluate(READY('bench')));
      }
      await driver.open(`${url}?blocks`, 1440, scheme);
      const blocks = JSON.parse(await driver.evaluate(READY('blocks')));
      await driver.evaluate('window.nmLayout.before()');
      blocks.focus = [];
      for (let i = 0; i < 3; i++) { await driver.tab(); blocks.focus.push(JSON.parse(await driver.evaluate(READY('focused')))); }
      out[`blocks-${scheme}`] = blocks;
    }
    say({ ...out, errors: driver.errors });
  }
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  await driver?.close().catch(() => {});
  server?.close();
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the temp folder is the system's to clear */ }
}
