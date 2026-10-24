const { chromium } = require('playwright');
const OUT = process.argv[2];
const js = (b, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(b) });
(async () => {
  setTimeout(() => { console.log('global timeout'); process.exit(3); }, 400000);
  const b = await chromium.launch();
  for (const [w, h] of [[3440, 1440], [1440, 900]]) for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce', colorScheme: scheme });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await p.route('**/launcher/**', r => { const path = new URL(r.request().url()).pathname.replace(/^\/launcher/, ''); r.fulfill(path.startsWith('/tai/memory/') ? js({}, 503) : path.startsWith('/tai/') ? js({ ok: true }) : js({}, 503)); });
    await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.locator('button[role=tab][title="Multi-model jobs"]').click(); await p.waitForTimeout(1000);
    await p.evaluate(() => [...document.querySelectorAll('button.nav-item')].find(e => /Test Lab/.test(e.textContent))?.click());
    await p.waitForSelector('#tl-command', { timeout: 30000 }); await p.waitForTimeout(800);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent.trim() === 'TAI Tuning')?.click()); await p.waitForTimeout(1000);
    await p.evaluate(() => [...document.querySelectorAll('[data-tai-tuning] button, [data-tai-tuning] a, button')].find(e => e.textContent.trim() === 'Diagnostics')?.click()); await p.waitForTimeout(1200);
    const info = await p.evaluate(() => { const g = document.querySelector('[data-ttune-diag-groups]'); return g ? [...g.children].map(c => { const r = c.getBoundingClientRect(); return `${c.querySelector('h3')?.textContent}:${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)}`; }) : 'no groups'; });
    console.log(w, scheme, JSON.stringify(info));
    await p.screenshot({ path: `${OUT}/f-diagnostics-${w}x${h}-${scheme}.png` });
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
