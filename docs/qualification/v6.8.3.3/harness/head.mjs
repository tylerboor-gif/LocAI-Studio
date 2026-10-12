import { open } from './harness.mjs';
const [w, h] = process.argv.slice(2);
const { browser, pg } = await open({ w: +w, h: +h, pinned: '1' });
const m = await pg.evaluate(() => { const r = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { cls: String(e.className).slice(0, 70), y: Math.round(b.y), h: Math.round(b.height), x: Math.round(b.x), w: Math.round(b.width) }; };
  const ph = document.querySelector('.studio-pagehead'); const out = { pagehead: r(ph), kids: [...ph.querySelectorAll(':scope > *, :scope .studio-pagehead-row > *, .studio-banner > *, .studio-banner > * > *')].map(r), cs: getComputedStyle(ph).padding }; return out; });
console.log(JSON.stringify(m, null, 0));
await browser.close();
