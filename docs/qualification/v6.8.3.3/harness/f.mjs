import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const out = [];
for (const [w, h, theme] of [[1920, 1080, 'dark'], [1440, 900, 'light'], [900, 900, 'dark']]) {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  await ctx.addInitScript("sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}))");
  const pg = await ctx.newPage(); pg.on('pageerror', e => console.error('[pageerror]', String(e).slice(0, 200)));
  await pg.goto('http://127.0.0.1:5173/', { waitUntil: 'load' }); await pg.waitForTimeout(3000);
  await pg.getByText('Radial Send To', { exact: true }).first().click(); await pg.waitForTimeout(800);
  await pg.getByText('Gallery entry preview · not promoted').click(); await pg.waitForTimeout(1500);
  const tag = `${w}x${h}-${theme}`;
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-f/shots/f-entry-rest-${tag}.png` });
  await pg.click('[data-gallery-entry-preview] [data-radial-send-to]'); await pg.waitForTimeout(600);
  const layout = await pg.evaluate(() => document.querySelector('.radial-send-to')?.getAttribute('data-layout'));
  // open OpenAI (provider index 1) via keyboard-equivalent click on its button
  await pg.evaluate(() => document.querySelector('[data-radial-provider="1"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(700);
  const routes = await pg.evaluate(() => [...document.querySelectorAll('[data-route]')].map(b => `${b.getAttribute('data-route')}:${b.getAttribute('data-route-state')}`));
  const chat = await pg.evaluate(() => { const b = document.querySelector('[data-route^="chat:"]'); return b ? { label: b.getAttribute('aria-label'), state: b.getAttribute('data-route-state') } : null; });
  await pg.evaluate(() => document.querySelector('.radial-wheel, .radial-list')?.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(500);
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-f/shots/f-dial-openai-${tag}.png` });
  await pg.evaluate(() => document.querySelector('[data-route^="chat:"]')?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))); await pg.waitForTimeout(300);
  // choose the chat route (unconnected here → explains, no receipt)
  await pg.evaluate(() => document.querySelector('[data-route^="chat:"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))); await pg.waitForTimeout(400);
  const alert = await pg.evaluate(() => document.querySelector('.radial-error')?.textContent);
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  const after = await pg.evaluate(() => ({ menuOpen: document.querySelector('[data-radial-send-to]')?.getAttribute('aria-expanded'), focus: document.activeElement?.getAttribute('data-radial-send-to') !== null, docScroll: document.documentElement.scrollHeight - innerHeight, src: document.querySelector('[data-preview-source]')?.getAttribute('data-preview-source') }));
  out.push({ tag, layout, routes, chat, alert, after });
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
