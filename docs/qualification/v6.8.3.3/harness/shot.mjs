import { open } from './harness.mjs';
const [w, h, pinned, tag, clipH, page, theme] = process.argv.slice(2);
const { browser, pg } = await open({ w: +w, h: +h, pinned, page: page || 'hub', theme: theme || 'dark' });
await pg.keyboard.press('Escape'); await pg.mouse.click(5, +h - 10); await pg.waitForTimeout(400);
await pg.screenshot({ path: `.probe/shots/${tag}.png`, clip: clipH ? { x: 0, y: 0, width: +w, height: +clipH } : undefined });
await browser.close();
