// Bounded A/B of the REAL Surface Field canvas. Raw PNGs are native canvas exports, not redrawn mockups.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { openLitTai, measure } from './browser-lit-common.mjs';
const out = process.argv[2]; assert.ok(out); mkdirSync(out, { recursive: true });
const report = {};
for (const colorScheme of ['light', 'dark']) {
  const { browser, page } = await openLitTai({ colorScheme, waitForNeural: false });
  try {
    const before = await measure(page), geom = before.claim.geom;
    const run = report[colorScheme] = { geom, band: 96, push: 18, snapshots: [] };
    for (const push of [0, 18]) {
      await page.evaluate(async ({ geom, push }) => {
        const vf = await import('/src/surface/voidField.ts'); window.__pixelsOwner ??= Symbol('pixel-proof'); vf.claimVoid(window.__pixelsOwner, geom, { push });
      }, { geom, push });
      await page.waitForTimeout(150);
      const pixels = await page.evaluate(({ geom, push }) => {
        const c = document.querySelector('canvas.surface-field'), bytes = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let changed = 0, outside = 0;
        const sx = c.width / innerWidth, sy = c.height / innerHeight;
        if (push === 0) window.__offBytes = new Uint8ClampedArray(bytes);
        else for (let i = 0; i < bytes.length; i += 4) {
          if (![0, 1, 2, 3].some(k => bytes[i + k] !== window.__offBytes[i + k])) continue;
          changed++; const x = (i / 4) % c.width, y = Math.floor((i / 4) / c.width);
          if (x < Math.floor(geom.x - 96) * sx - 1 || x > Math.ceil(geom.x + geom.w + 96) * sx + 1 || y < Math.floor(geom.y - 96) * sy - 1 || y > Math.ceil(geom.y + geom.h + 96) * sy + 1) outside++;
        }
        return { png: c.toDataURL('image/png').split(',')[1], width: c.width, height: c.height, changed, outside };
      }, { geom, push });
      const state = push ? 'on' : 'off';
      writeFileSync(`${out}/lattice-only-${state}-${colorScheme}.png`, Buffer.from(pixels.png, 'base64')); delete pixels.png;
      const after = await measure(page); assert.deepEqual(after.void, before.void);
      run.snapshots.push({ push, pixels, void: after.void });
      const x = Math.max(0, geom.x - 100), y = Math.max(0, geom.y - 100);
      await page.screenshot({ path: `${out}/void-comparison-${state}-${colorScheme}.png`, clip: { x, y, width: Math.min(1440 - x, geom.w + 200), height: Math.min(900 - y, geom.h + 200) }, animations: 'disabled' });
      if (push) { assert.ok(pixels.changed > 100, 'real lattice pixels bend'); assert.equal(pixels.outside, 0, 'no pixel outside the bounded replacement patch changes'); }
    }
  } finally { await browser.close(); writeFileSync(`${out}/pixel-measurements.json`, JSON.stringify(report, null, 2)); }
}
console.log(JSON.stringify(report, null, 2));
