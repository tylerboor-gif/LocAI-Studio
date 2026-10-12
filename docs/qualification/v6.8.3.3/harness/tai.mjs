import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const [w, h, tag, theme, action] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, colorScheme: theme || 'dark' });
// Test-environment instrumentation only (software GPU): extend the 4000 ms first-frame watchdog. Product code unchanged.
await ctx.addInitScript("(()=>{const st=window.setTimeout.bind(window);window.setTimeout=(f,d,...a)=>st(f,d===4000?180000:d,...a)})()");
await ctx.addInitScript("sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));localStorage.setItem('locai:welcome-dismissed','1')");
const pg = await ctx.newPage();
pg.on('pageerror', e => console.error('[pageerror]', String(e).slice(0, 200)));
await pg.goto('http://127.0.0.1:5173/', { waitUntil: 'load', timeout: 120000 });
await pg.waitForSelector('.tai-panel', { timeout: 120000 });
try { await pg.waitForSelector('[data-tai-liveness=ready]', { timeout: 150000 }); } catch { console.error('no first frame'); }
await pg.waitForTimeout(2500);
const out = {};
if (action === 'hover') {
  const fr = await pg.evaluate(() => { const r = document.querySelector('.tai-stage-frame').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  // sweep the outer ring, lower-right first, until the scene reports a hovered node
  let found = null;
  outer: for (const rf of [0.42, 0.36, 0.3, 0.46]) for (let a = 0.15; a < Math.PI * 2; a += 0.12) {
    const x = fr.x + fr.w / 2 + Math.cos(a) * rf * Math.min(fr.w, fr.h), y = fr.y + fr.h / 2 + Math.sin(a) * rf * Math.min(fr.w, fr.h);
    await pg.mouse.move(x, y); await pg.waitForTimeout(120);
    if (await pg.$('.tai-tip')) { found = { x: Math.round(x), y: Math.round(y), rf, a }; break outer; }
  }
  out.hover = found;
  out.tip = await pg.evaluate(() => { const t = document.querySelector('.tai-tip'); if (!t) return null; const r = t.getBoundingClientRect(); const masked = []; for (let e = t; e; e = e.parentElement) { const cs = getComputedStyle(e); const m = cs.maskImage || cs.webkitMaskImage; if (m && m !== 'none') masked.push(e.className); } const f = document.querySelector('.tai-stage-frame').getBoundingClientRect(); return { inFrame: r.left >= f.left && r.right <= f.right && r.top >= f.top && r.bottom <= f.bottom, flip: t.getAttribute('data-tai-tip-flip'), text: t.innerText, rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], maskedAncestors: masked }; });
}
if (action === 'grok') {
  await pg.click('.taui-rail-session >> text=Grok voice · paid'); await pg.waitForTimeout(800);
  out.overflow = await pg.evaluate(() => { const rail = document.querySelector('.taui-rail-session'); const rr = rail.getBoundingClientRect(); const bad = []; rail.querySelectorAll('*').forEach(el => { const r = el.getBoundingClientRect(); if (!r.width) return; if (r.right > rr.right + 1 || r.left < rr.left - 1) bad.push({ t: (el.textContent||'').trim().slice(0, 40), l: Math.round(r.left), r: Math.round(r.right) }); if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') bad.push({ clip: (el.textContent||'').trim().slice(0, 40) }); });
    const fonts = new Set(); rail.querySelectorAll('*').forEach(el => { if (el.children.length === 0 && (el.textContent||'').trim()) fonts.add(getComputedStyle(el).fontSize); });
    const wide = []; rail.querySelectorAll('*').forEach(el => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); if (r.width > rr.width - 20) wide.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), w: Math.round(r.width), disp: cs.display, minW: cs.minWidth, ws: cs.whiteSpace }); });
    const rcs = getComputedStyle(rail);
    return { railDisp: rcs.display, railPad: rcs.padding, railOverflow: rcs.overflowX + '/' + rcs.overflowY, wide: wide.slice(0, 20), railW: Math.round(rr.width), outside: bad.slice(0, 15), fontSizes: [...fonts] }; });
  const sel = await pg.$$eval('.taui-rail-session select, .taui-rail-session [role=radio], .taui-rail-session button', els => els.map(e => (e.tagName + ':' + (e.textContent || e.value || '').trim()).slice(0, 50)));
  out.controls = sel.slice(0, 40);
}
out.rails = await pg.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), sh: e.scrollHeight, ch: e.clientHeight }; }; return { session: r('.taui-rail-session'), frame: r('.tai-stage-frame'), doc: document.documentElement.scrollHeight }; });
console.log(JSON.stringify(out));
await pg.screenshot({ path: `.probe/shots/${tag}.png` });
await browser.close();
