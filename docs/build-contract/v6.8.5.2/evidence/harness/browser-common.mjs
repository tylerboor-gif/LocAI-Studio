// v6.8.5.2 Gate E1 browser harness: the real product (Vite dev server on 127.0.0.1:6851) in headless Chromium with
// WebGL2 through SwiftShader, a scripted launcher (no provider, no native app, no network beyond loopback) and Test Lab
// opened on TAI Companion. Shared by the void-composer capture scripts.
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
export const ORIGIN = 'http://127.0.0.1:6851';
export async function openTai({ width = 1440, height = 900, colorScheme = 'dark', reducedMotion = 'no-preference' } = {}) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion });
  const calls = [], blocked = [], errors = [];
  await context.addInitScript(() => { sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'xai', welcome: false })); localStorage.setItem('locai-rail-pinned', '1'); });
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.host !== '127.0.0.1:6851') { blocked.push(u.origin + u.pathname); return route.abort(); }
    if (!u.pathname.startsWith('/launcher/')) return route.continue();
    const path = u.pathname.slice('/launcher'.length); calls.push(path);
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/tai/local/status') return json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
    if (path.startsWith('/tai/memory/')) return json({ error: 'not part of visual fixture' }, 503);
    if (path === '/tai/native/status') return json({ mode: 'fixture', platform: 'linux', building: false, apps: { voice: { state: 'stopped', hello: null, manifest: [], lastError: null }, senses: { state: 'stopped', hello: null, manifest: [], lastError: null } }, build: { voice: { freshness: 'fresh' }, senses: { freshness: 'fresh' } }, lastBuild: null, protocol: 'fixture', receipts: 0 });
    return json({ ok: true, capabilities: [], entries: [], turns: [], decisions: [], fingerprints: [], records: [] });
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /shader|WebGL|surface|void/i.test(m.text())) errors.push(m.text()); });
  await page.goto(ORIGIN);
  await page.locator('[data-tai-composer]').first().waitFor({ timeout: 120000 });
  await page.waitForTimeout(1500);
  return { browser, context, page, calls, blocked, errors };
}
