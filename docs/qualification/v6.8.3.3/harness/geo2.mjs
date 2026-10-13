import { open, CHAIN } from './harness.mjs';
const [w, h, pinned, tag, view, tasks] = process.argv.slice(2);
const { browser, pg } = await open({ w: +w, h: +h, pinned, tasks: +(tasks||6) });
if (view) { await pg.evaluate(v => [...document.querySelectorAll('.hub-tab')].find(b => b.textContent.trim().startsWith(v))?.click(), view); await pg.waitForTimeout(800); }
// close any default-open chip popover so we see the layout
await pg.keyboard.press('Escape'); await pg.mouse.click(5, 1000); await pg.waitForTimeout(300);
await pg.evaluate(() => { const m = document.querySelector('.hub-main'); if (m) m.scrollTop = m.scrollHeight; });
await pg.waitForTimeout(300);
const m = await pg.evaluate(eval(CHAIN));
const extra = await pg.evaluate(() => { const b = document.querySelector('.hub-board'); if (!b) return null; const kids = [...b.querySelectorAll(':scope > *')].map(c => { const r = c.getBoundingClientRect(); return { cls: String(c.className).slice(0, 50), y: Math.round(r.y), h: Math.round(r.height), bottom: Math.round(r.bottom), ov: getComputedStyle(c).overflowY, hcss: getComputedStyle(c).height, maxH: getComputedStyle(c).maxHeight }; }); return kids; });
console.log(JSON.stringify({ hubMain: m['.hub-main'] && { y: m['.hub-main'].y, h: m['.hub-main'].h, bottom: m['.hub-main'].bottom, clientH: m['.hub-main'].clientH, scrollH: m['.hub-main'].scrollH }, board: m['.hub-board'], kids: m.mainChildren?.map(c => [c.cls, c.y, c.h, c.bottom]), boardKids: extra, unusedBelowLastChild: m.unusedBelowLastChild, viewportBelowMain: m.viewportBelowMain, doc: m.docScrollH }, null, 0));
await pg.screenshot({ path: `.probe/shots/${tag}.png` });
await browser.close();
