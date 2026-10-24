const { chromium } = require('playwright');
const OUT = process.argv[2];
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'c'.repeat(64) };
const js = (b, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(b) });
function launcher(path) {
  if (path === '/tai/local/status') return js({ state: 'stopped', configured: { pythonExists: true, modelExists: true }, health: null });
  if (path.startsWith('/tai/memory/')) return js({ error: 'n/a' }, 503);
  if (path.startsWith('/tai/')) return js({ ok: true });
  return js({}, 503);
}
(async () => {
  setTimeout(() => { console.log('global timeout'); process.exit(3); }, 280000);
  const b = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce', colorScheme: scheme });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await p.route('**/launcher/**', r => r.fulfill(launcher(new URL(r.request().url()).pathname.replace(/^\/launcher/, ''))));
    p.on('pageerror', e => console.log('pageerror', e.message));
    await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.locator('button[role=tab][title="Multi-model jobs"]').click(); await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('button.nav-item')].find(e => /Test Lab/.test(e.textContent))?.click());
    await p.waitForSelector('#tl-command', { timeout: 20000 }); await p.waitForTimeout(800);
    // Qwen + Apple voice (the owner's eligible voice session) — the empty composer's microphone.
    await p.evaluate(() => document.querySelector('[data-tai-model-card="qwen"] .taui-model-pick, [data-tai-mode-option="qwen-apple"]')?.click()); await p.waitForTimeout(400);
    const composer = p.locator('.tai-void').first();
    const shot = async (name) => { const box = await composer.boundingBox(); await p.screenshot({ path: `${OUT}/${name}-${scheme}.png`, clip: { x: Math.max(0, box.x - 120), y: Math.max(0, box.y - 340), width: Math.min(1920, box.width + 240), height: box.height + 380 } }); };
    const slot = async () => p.evaluate(() => { const b = document.querySelector('.tai-void [data-composer-primary]'); return b ? `${b.getAttribute('data-composer-action')} aria-disabled=${b.getAttribute('aria-disabled')} label=${b.getAttribute('aria-label')}` : 'none'; });
    console.log(scheme, 'full empty:', await slot()); await shot('c1-full-empty-mic');
    await p.locator('#tl-command').fill('What is on my calendar today?'); await p.waitForTimeout(200);
    console.log(scheme, 'full text:', await slot()); await shot('c2-full-text-send');
    await p.locator('#tl-command').fill('/projects'); await p.waitForTimeout(300);
    console.log(scheme, 'full slash:', await slot()); await shot('c3-full-slash-open');
    await p.locator('#tl-command').fill('/nowhere-at-all'); await p.waitForTimeout(300);
    console.log(scheme, 'full bad slash:', await slot()); await shot('c4-full-unfinished-slash');
    await p.locator('#tl-command').fill('');
    await p.locator('.tai-void [data-composer-destinations]').click(); await p.waitForTimeout(400);
    const geo = await p.evaluate(() => { const pop = document.querySelector('[data-composer-destination-popup]').getBoundingClientRect(), v = document.querySelector('.tai-void').getBoundingClientRect(); return { popBottom: Math.round(pop.bottom), voidTop: Math.round(v.top), popLeft: Math.round(pop.left), height: Math.round(pop.height) }; });
    console.log(scheme, 'full destinations popup', JSON.stringify(geo)); await shot('c5-full-destinations');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // Mini: leave Test Lab for Projects; summon the whisper composer (Ctrl+Shift+Space).
    await p.evaluate(() => [...document.querySelectorAll('button[role=tab]')].find(e => /Projects/.test(e.textContent))?.click()); await p.waitForTimeout(1500);
    await p.keyboard.press('Control+Shift+Space'); await p.waitForTimeout(800);
    const mini = p.locator('.tai-whisper .tai-void, .tai-void-mini').first();
    if (await mini.count()) {
      const shotMini = async (name) => { const box = await mini.boundingBox(); await p.screenshot({ path: `${OUT}/${name}-${scheme}.png`, clip: { x: Math.max(0, box.x - 260), y: Math.max(0, box.y - 300), width: Math.min(1920 - Math.max(0, box.x - 260), box.width + 520), height: box.height + 340 } }); };
      const mslot = async () => p.evaluate(() => { const b = document.querySelector('.tai-void-mini [data-composer-primary]'); return b ? `${b.getAttribute('data-composer-action')}` : 'none'; });
      console.log(scheme, 'mini empty:', await mslot()); await shotMini('c6-mini-empty-mic');
      await p.locator('.tai-void-mini #tl-command').fill('/gallery'); await p.waitForTimeout(300);
      console.log(scheme, 'mini slash:', await mslot()); await shotMini('c7-mini-slash-open');
      await p.locator('.tai-void-mini #tl-command').fill('');
      await p.locator('.tai-void-mini [data-composer-destinations]').click(); await p.waitForTimeout(400);
      const mgeo = await p.evaluate(() => { const pop = document.querySelector('[data-composer-destination-popup]').getBoundingClientRect(), v = document.querySelector('.tai-void-mini').getBoundingClientRect(); return { popBottom: Math.round(pop.bottom), popTop: Math.round(pop.top), voidTop: Math.round(v.top), voidBottom: Math.round(v.bottom), inViewport: pop.top >= 0 && pop.bottom <= innerHeight && pop.left >= 0 && pop.right <= innerWidth }; });
      console.log(scheme, 'mini destinations popup', JSON.stringify(mgeo)); await shotMini('c8-mini-destinations');
    } else console.log(scheme, 'mini whisper not found');
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(2); });
