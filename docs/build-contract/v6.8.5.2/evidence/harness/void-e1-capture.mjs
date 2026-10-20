// v6.8.5.2 Gate E1 — Void Composer visual proof. Real product, real WebGL2 Surface Field (SwiftShader), scripted launcher.
// Captures full and Mini composers in both themes, the reduced-motion static opening, a same-frame-layout deformation
// on/off comparison (push 0 vs the shipped 18 px, same geometry, so only the lattice differs), and measures geometry and
// frame cost. Writes PNGs and measurements.json next to this run's output directory.
//   node docs/build-contract/v6.8.5.2/evidence/harness/void-e1-capture.mjs [outDir]
import { writeFileSync } from 'node:fs';
import { openTai } from './browser-common.mjs';
const out = process.argv[2] ?? new URL('../browser/e1/', import.meta.url).pathname;
const report = { capturedAt: new Date().toISOString(), renderer: 'Chromium headless, WebGL2 via ANGLE/SwiftShader (CPU)', runs: {} };

const voidInfo = page => page.evaluate(async () => {
  const vf = await import('/src/surface/voidField.ts'), tier = await import('/src/surface/tier.ts');
  const rect = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  const vs = [...document.querySelectorAll('[data-void-presentation]')];
  return {
    tier: { ...tier.getTierState() }, surface: document.documentElement.getAttribute('data-surface'),
    canvasContext: (() => { const c = document.querySelector('canvas.surface-field'); return c ? (c.getContext('webgl2') ? 'webgl2' : 'other') : null; })(),
    composers: vs.map(v => ({ presentation: v.getAttribute('data-void-presentation'), deform: v.getAttribute('data-void-deform'), background: getComputedStyle(v).backgroundColor, rect: rect(v), radius: getComputedStyle(v).borderTopLeftRadius })),
    claim: vf.currentVoid(), renderMode: vf.voidRenderMode(),
    stage: rect(document.querySelector('.tai-panel[data-taui] .taui-stage')), panel: rect(document.querySelector('.tai-panel[data-taui]')),
    composerSlot: rect(document.querySelector('.tai-panel[data-taui] .taui-composer')),
  };
});
const clipAround = (r, pad = 130) => ({ x: Math.max(0, r.x - pad - 10), y: Math.max(0, r.y - pad), width: r.w + 2 * pad + 20, height: Math.min(900 - Math.max(0, r.y - pad), r.h + 2 * pad) });
// Shader cost A/B. The 12 ms watchdog p95 needs 45 frames inside 2 s, which a CPU rasteriser never reaches, so instead
// the field's OWN context (getContext returns the existing one) re-issues its full-screen pass with the uniforms of the
// frame it last drew, a 1-pixel read-back after each (gl.finish() alone does not wait here), and the mean is compared with the void open vs released. SwiftShader is a
// CPU rasteriser: the ratio is the evidence, the absolute milliseconds are not a GPU number.
const shaderMs = page => page.evaluate(() => {
  const gl = document.querySelector('canvas.surface-field').getContext('webgl2');
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);   // a read-back waits for the pass
  sync(); const t0 = performance.now();
  for (let i = 0; i < 6; i++) { gl.drawArrays(gl.TRIANGLES, 0, 3); sync(); }
  return +((performance.now() - t0) / 6).toFixed(1);
});
const tierNow = page => page.evaluate(async () => ({ ...(await import('/src/surface/tier.ts')).getTierState() }));

for (const scheme of ['dark', 'light']) {
  const run = report.runs[scheme] = {};
  const { browser, page, errors, blocked } = await openTai({ colorScheme: scheme });
  await page.waitForTimeout(900);
  run.full = await voidInfo(page);
  const full = run.full.composers[0].rect;
  await page.screenshot({ path: `${out}/full-${scheme}.png` });
  await page.screenshot({ path: `${out}/full-${scheme}-zoom.png`, clip: clipAround(full) });

  // Same geometry, push 0 vs the shipped push: the only difference is the lattice deformation (the opening, CSS and
  // layout are identical). A probe claim replaces the composer's own claim for the comparison and is released after.
  const g = run.full.claim.geom;
  const clip = clipAround(full);
  for (const [name, push] of [['push0', 0], ['push18', 18]]) {
    await page.evaluate(async ([g, push]) => { const vf = await import('/src/surface/voidField.ts'); window.__probe ??= Symbol('e1-probe'); vf.claimVoid(window.__probe, g, { push }); }, [g, push]);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/deform-${name}-${scheme}.png`, clip });
  }
  await page.evaluate(async () => { const vf = await import('/src/surface/voidField.ts'); vf.releaseVoid(window.__probe); });
  run.deformClip = clip;

  // Ordinary typing must not move the Event Horizon. Type a sentence (no Enter: nothing is sent).
  const before = await voidInfo(page);
  await page.locator('[data-void-presentation="full"] textarea').first().click();
  await page.keyboard.type('what is the weather like on the moon today', { delay: 8 });
  await page.waitForTimeout(400);
  const afterTyping = await voidInfo(page);
  run.typing = { stageBefore: before.stage, stageAfter: afterTyping.stage, voidBefore: before.composers[0].rect, voidAfter: afterTyping.composers[0].rect };
  await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace');

  // Frame cost with the void open vs closed (SwiftShader is a CPU rasteriser: absolute numbers are not GPU numbers).
  // A/B in the same full layout: void open, then the composer removed (display:none releases the claim), alternated.
  const fullEl = v => page.evaluate(v => { document.querySelector('[data-void-presentation="full"]').style.display = v; }, v);
  const withV = [], withoutV = [];
  for (let i = 0; i < 3; i++) {
    await fullEl(''); await page.waitForTimeout(700); withV.push(await shaderMs(page));
    await fullEl('none'); await page.waitForTimeout(700); withoutV.push(await shaderMs(page));
  }
  await fullEl(''); await page.waitForTimeout(700);
  const med = a => [...a].sort((x, y) => x - y)[1];
  run.shaderCost = { msPerFullScreenPassWithVoid: withV, msPerFullScreenPassWithoutVoid: withoutV, medianWith: med(withV), medianWithout: med(withoutV), ratio: +(med(withV) / med(withoutV)).toFixed(3), drawingBuffer: await page.evaluate(() => { const c = document.querySelector('canvas.surface-field'); return [c.width, c.height]; }), tierAfter: await tierNow(page) };

  // Mini: minimise TAI, summon the composer from the orb.
  await page.getByRole('button', { name: 'Minimize', exact: true }).first().click();
  await page.waitForTimeout(900);
  const stageMin = await voidInfo(page);
  await page.locator('[data-tai-summon]').click();
  await page.waitForTimeout(900);
  run.mini = await voidInfo(page);
  run.mini.msToMatch = await page.evaluate(async () => { const vf = await import('/src/surface/voidField.ts'); const t0 = performance.now();
    for (;;) { const v = document.querySelector('[data-void-presentation="mini"]'), c = vf.currentVoid()?.geom; if (v && c) { const b = v.getBoundingClientRect();
      if (Math.abs(c.x - b.x) <= 2 && Math.abs(c.y - b.y) <= 2 && Math.abs(c.w - b.width) <= 2 && Math.abs(c.h - b.height) <= 2) return Math.round(performance.now() - t0); }
      if (performance.now() - t0 > 3000) return null; await new Promise(r => setTimeout(r, 50)); } });
  run.mini.claim = (await voidInfo(page)).claim; run.mini.composers = (await voidInfo(page)).composers;
  run.mini.stageBeforeSummon = stageMin.stage; run.mini.composerSlotBeforeSummon = stageMin.composerSlot;
  run.mini.focused = await page.evaluate(() => !!document.activeElement?.closest('[data-tai-whisper]'));
  const mini = run.mini.composers.find(c => c.presentation === 'mini');
  const cg = run.mini.claim?.geom;
  run.mini.claimMatchesRect = !!(mini && cg) && Math.abs(cg.x - mini.rect.x) <= 2 && Math.abs(cg.y - mini.rect.y) <= 2 && Math.abs(cg.w - mini.rect.w) <= 2 && Math.abs(cg.h - mini.rect.h) <= 2;
  await page.screenshot({ path: `${out}/mini-${scheme}.png` });
  if (mini) await page.screenshot({ path: `${out}/mini-${scheme}-zoom.png`, clip: clipAround(mini.rect, 110) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  run.afterEscape = { whisperOpen: await page.locator('[data-tai-whisper]').count(), focusOnSummon: await page.evaluate(() => document.activeElement?.hasAttribute('data-tai-summon') ?? false), claim: (await voidInfo(page)).claim };
  run.errors = errors; run.blockedRequests = blocked.length;
  await browser.close();
}

// Reduced motion: no field at all, so the composer is a static carved-black opening and says so.
for (const scheme of ['dark', 'light']) {
  const { browser, page, errors } = await openTai({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.waitForTimeout(900);
  const info = await voidInfo(page);
  report.runs[`reduced-${scheme}`] = { ...info, errors };
  await page.screenshot({ path: `${out}/reduced-motion-${scheme}.png` });
  await page.screenshot({ path: `${out}/reduced-motion-${scheme}-zoom.png`, clip: clipAround(info.composers[0].rect) });
  await browser.close();
}
writeFileSync(`${out}/measurements.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 1));
