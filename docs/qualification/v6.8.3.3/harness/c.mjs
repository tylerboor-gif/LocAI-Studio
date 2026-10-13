import { open } from './harness.mjs';
const out = [];
for (const [w, h, pinned] of [[1920, 1080, '1'], [1440, 900, '1'], [1440, 900, '0']]) {
  const tag = `${w}x${h}-${pinned === '1' ? 'pinned' : 'unpinned'}`;
  let { browser, pg } = await open({ w, h, pinned });
  await pg.keyboard.press('Escape'); await pg.mouse.click(5, h - 10); await pg.waitForTimeout(300);
  const row = await pg.evaluate(() => { const hd = document.querySelector('[data-job-sticky-header] header'); const r = hd.getBoundingClientRect(); const kids = [...hd.children].map(c => { const b = c.getBoundingClientRect(); return { k: c.getAttribute('data-mission-navigation') !== null ? 'nav' : c.hasAttribute('data-context-chips') ? 'pills' : 'commands', y: Math.round(b.y), h: Math.round(b.height) }; }); return { headerH: Math.round(r.height), kids, chips: [...document.querySelectorAll('[data-context-chip] > summary')].map(s => s.textContent.trim()) }; });
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-c/shots/c-toolbar-${tag}.png` });
  // open the merged pill
  await pg.click('[data-context-chip="blocked"] > summary'); await pg.waitForTimeout(400);
  const pop = await pg.evaluate(() => { const p = document.querySelector('[data-context-chip="blocked"] .mc-pop').getBoundingClientRect(); const rail = document.querySelector('.srail-zone').getBoundingClientRect(); const pinned = document.querySelector('.app-shell').getAttribute('data-rail') === 'on'; return { pop: [Math.round(p.x), Math.round(p.right)], railX: Math.round(rail.x), overlapsPinnedRail: pinned && p.right > rail.x }; });
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-c/shots/c-blocked-pill-open-${tag}.png` });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  // inspector
  await pg.evaluate(() => [...document.querySelectorAll('#hub-plan-flow *')].find(e => /Build Tesseract app/.test(e.textContent || '') && e.children.length < 6 && (e.tagName === 'BUTTON' || e.getAttribute('role') === 'button'))?.click());
  await pg.waitForTimeout(700);
  const insp = await pg.evaluate(() => { const i = document.querySelector('.hub-task-inspector')?.getBoundingClientRect(); const rail = document.querySelector('.srail-zone').getBoundingClientRect(); const pinned = document.querySelector('.app-shell').getAttribute('data-rail') === 'on'; return i ? { x: Math.round(i.x), right: Math.round(i.right), w: Math.round(i.width), railX: Math.round(rail.x), overlapsPinnedRail: pinned && i.right > rail.x } : null; });
  await pg.screenshot({ path: `docs/qualification/v6.8.3.3/gate-c/shots/c-inspector-${tag}.png` });
  // Esc closes and returns focus
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  const after = await pg.evaluate(() => ({ inspectorOpen: !!document.querySelector('.hub-task-inspector'), focus: document.activeElement?.textContent?.trim().slice(0, 40) }));
  out.push({ tag, row, pop, insp, after });
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
