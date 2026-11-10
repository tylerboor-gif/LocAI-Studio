// Actual app UI with synthetic launcher responses. Screenshots are CI artifacts only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('PLAYWRIGHT_MODULE_PATH must identify the installed Playwright module');
const { chromium } = await import(pathToFileURL(modulePath).href);
const root = process.cwd(), beforeRoot = resolve(process.env.DESK_BEFORE_ROOT ?? '../LocAI-v687-reference');
const out = resolve(process.env.DESK_VISUAL_OUT ?? '.locai/desk-visual');
await mkdir(out, { recursive: true });
const sha = dir => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
async function serve(dir) {
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const base = resolve(dir, 'dist');
  const server = createServer(async (req, res) => {
    try {
      const path = resolve(base, '.' + new URL(req.url, 'http://local').pathname);
      if (path !== base && !path.startsWith(base + '/')) { res.writeHead(403); res.end(); return; }
      const file = path === base ? join(base, 'index.html') : path;
      res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(r)) };
}
const before = await serve(beforeRoot), after = await serve(root), results = [];
try {
  for (const [name, app, theme, width] of [
    ['before', before, 'light', 1440], ['after-light', after, 'light', 1440],
    ['after-dark', after, 'dark', 1440], ['after-narrow', after, 'dark', 900],
  ]) {
    const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(app.url + '/launcher/')) return route.fulfill({ json: { state: 'stopped', configured: {}, apps: {}, capabilities: [], standing: [], receipts: [] } });
        return url.startsWith(app.url + '/') ? route.continue() : route.abort();
      });
      await page.addInitScript(() => {
        sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub', welcome: false }));
        localStorage.setItem('test-lab:view:v1', 'tai-desk-lab');
      });
      await page.goto(app.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.locator('[data-desk-lab]').waitFor({ timeout: 45000 });
      if (name !== 'before') {
        await page.getByRole('button', { name: 'Next guide', exact: true }).focus(); await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '1');
        await page.getByRole('button', { name: 'Previous guide', exact: true }).focus(); await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '0');
        assert.equal(await page.locator('[data-gesture="middle-finger"]').count(), 1);
        assert.equal(await page.getByRole('switch', { name: 'Gesture actions', exact: true }).getAttribute('aria-checked'), 'false');
      }
      await page.locator('[data-desk-gestures]').scrollIntoViewIfNeeded();
      const layout = await page.locator('[data-desk-lab]').evaluate(el => ({ columns: getComputedStyle(el).gridTemplateColumns, overflow: el.scrollWidth > el.clientWidth }));
      assert.equal(layout.overflow, false);
      if (width < 1100) assert.equal(layout.columns.split(' ').length, 1, 'narrow page has one column');
      assert.deepEqual(errors, [], 'no browser page errors');
      await page.screenshot({ path: join(out, `${name}.png`), timeout: 30000, animations: 'disabled' });
      results.push({ name, theme, width, ...layout, status: 'PASS' });
      console.log(`${name}: PASS`);
    } finally { await browser.close(); }
  }
} finally {
  await Promise.all([before.close(), after.close()]);
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ source: sha(root), baseline: sha(beforeRoot), scope: 'Synthetic launcher; camera off; not owner-Mac visual acceptance', results }, null, 2));
}
