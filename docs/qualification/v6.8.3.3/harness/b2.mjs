import { open } from './harness.mjs';
const out = [];
for (const [w, h, pinned, theme] of [[1920, 1080, '1', 'dark'], [1920, 1080, '0', 'dark'], [1440, 900, '1', 'dark'], [1440, 900, '0', 'light'], [1280, 800, '1', 'dark']]) {
  const { browser, pg } = await open({ w, h, pinned, theme });
  await pg.keyboard.press('Escape'); await pg.mouse.click(5, h - 10); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => { const b = s => document.querySelector(s)?.getBoundingClientRect(); const ph = b('.studio-pagehead'), hub = b('[data-workspace-root=hub]'), main = document.querySelector('.hub-main');
    const strip = document.querySelector('.hub-scorestrip--hero'); const kpis = strip ? [...strip.querySelectorAll('.hub-score-lbl')].map(e => e.textContent.trim()) : [];
    return { pagehead: Math.round(ph.height), hubTop: Math.round(hub.y), hubH: Math.round(hub.height), hubBottomGap: Math.round(innerHeight - hub.bottom), mainClientH: main.clientHeight, mainScrollH: main.scrollHeight, docScroll: document.documentElement.scrollHeight - innerHeight, kpis }; });
  out.push({ size: `${w}x${h}`, rail: pinned === '1' ? 'pinned' : 'unpinned', theme, ...m });
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-b/shots/b-hub-${w}x${h}-${pinned === '1' ? 'pinned' : 'unpinned'}-${theme}.png` });
  await browser.close();
}
console.log(JSON.stringify(out, null, 0));
