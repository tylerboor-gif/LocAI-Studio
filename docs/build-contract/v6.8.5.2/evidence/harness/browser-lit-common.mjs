// Corrective E1 proof: real application, isolated browser profile, scripted launcher, no native app/provider calls.
// Set LOCAI_PLAYWRIGHT_MODULE to the installed Playwright ESM entry; no project dependency changes are required.
const { chromium } = await import(process.env.LOCAI_PLAYWRIGHT_MODULE ?? 'playwright');
export const ORIGIN = process.env.LOCAI_VISUAL_ORIGIN ?? 'http://127.0.0.1:6852';
export async function openLitTai({ width = 1440, height = 900, colorScheme = 'dark', reducedMotion = 'no-preference', waitForNeural = true } = {}) {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.LOCAI_CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion });
  const calls = [], blocked = [], errors = [];
  await context.addInitScript(() => {
    sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'xai', welcome: false }));
    localStorage.setItem('locai-rail-pinned', '1'); localStorage.setItem('locai-surface-choice', 'lit');
    localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-local');
  });
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) { blocked.push(u.origin + u.pathname); return route.abort(); }
    if (!u.pathname.startsWith('/launcher/')) return route.continue();
    const path = u.pathname.slice('/launcher'.length); calls.push({ path, method: route.request().method() });
    const json = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/tai/local/status') return json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
    if (path.startsWith('/tai/memory/')) return json({ error: 'not part of visual fixture' }, 503);
    if (path === '/tai/native/status') return json({ mode: 'fixture', platform: 'linux', building: false, apps: { voice: { state: 'stopped', hello: null, manifest: [], lastError: null }, senses: { state: 'stopped', hello: null, manifest: [], lastError: null } }, build: { voice: { freshness: 'fresh' }, senses: { freshness: 'fresh' } }, lastBuild: null, protocol: 'fixture', receipts: 0 });
    return json({ ok: true, capabilities: [], entries: [], turns: [], decisions: [], fingerprints: [], records: [] });
  });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(ORIGIN); await page.locator('[data-void-presentation="full"]').waitFor({ timeout: 120000 });
    await page.waitForTimeout(1200);
    if (waitForNeural) await page.locator('[data-tai-liveness="ready"]').waitFor({ state: 'attached', timeout: 30000 });
    await page.waitForTimeout(300);
  } catch (error) { await browser.close(); throw error; }
  return { browser, context, page, calls, blocked, errors };
}

export const measure = page => page.evaluate(async () => {
  const rect = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const vf = await import('/src/surface/voidField.ts'), tier = await import('/src/surface/tier.ts');
  const v = document.querySelector('[data-void-presentation]'), input = v?.querySelector('textarea');
  return {
    tier: tier.getTierState(), deform: vf.voidRenderMode(), claim: vf.currentVoid(), black: v ? getComputedStyle(v).backgroundColor : null,
    stage: rect(document.querySelector('.taui-stage')), neural: rect(document.querySelector('.tai-stage-frame')), void: rect(v),
    horizon: Object.fromEntries(['--tai-hx','--tai-hy','--tai-hrx','--tai-hry'].map(k => [k, document.documentElement.style.getPropertyValue(k)])),
    input: input ? { rect: rect(input), length: input.value.length, scrollHeight: input.scrollHeight, clientHeight: input.clientHeight, overflow: getComputedStyle(input).overflowY } : null,
    surfaceCanvases: document.querySelectorAll('canvas.surface-field').length, composerCount: document.querySelectorAll('[data-tai-composer]').length,
    neuralLiveness: document.querySelector('[data-tai-liveness]')?.textContent,
    neuralFallback: document.querySelector('[data-tai-fallback] p')?.textContent ?? null,
  };
});
