// Real-app corrective visual proof. Loopback fixtures only; no session/native app/provider is started.
// LOCAI_PLAYWRIGHT_MODULE=file:///.../playwright/index.mjs node .../void-lit-capture.mjs <external-output-directory>
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { openLitTai, measure } from './browser-lit-common.mjs';
const out = process.argv[2]; assert.ok(out, 'supply a new evidence directory'); mkdirSync(out, { recursive: true });
const report = { at: new Date().toISOString(), environment: 'Linux Chromium; Canvas2D Lit; software WebGL neural renderer; launcher fixtures; $0', runs: {} };
const requested = process.env.LOCAI_VISUAL_CASES?.split(',');
const selected = name => !requested || requested.includes(name);
const draft = n => ('Please consider this recording setup, and explain it carefully.\n'.repeat(30)).slice(0, n);
async function typeDraft(page, text) {
  await page.locator('[data-void-presentation] textarea').focus();
  await page.keyboard.press('Control+A'); await page.keyboard.insertText(text); await page.waitForTimeout(180);
  assert.equal(await page.locator('[data-void-presentation] textarea').inputValue(), text, 'the exact canonical draft is preserved');
}
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' });
for (const colorScheme of ['light', 'dark']) {
  if (!selected(colorScheme)) continue;
  const run = report.runs[colorScheme] = {};
  const { browser, page, calls, blocked, errors } = await openLitTai({ colorScheme });
  try {
    run.full = await measure(page);
    assert.equal(run.full.tier.tier, 'lit'); assert.equal(run.full.deform, 'geometry'); assert.equal(run.full.black, 'rgb(0, 0, 0)');
    assert.equal(run.full.surfaceCanvases, 1); assert.equal(run.full.composerCount, 1);
    await shot(page, `full-lit-${colorScheme}`);
    // Snapshot the actual Surface Field pixels as well: animation elsewhere cannot hide or manufacture the A/B result.
    const geom = run.full.claim.geom;
    run.deformation = [];
    for (const push of [0, 18]) {
      await page.evaluate(async ({ geom, push }) => { const vf = await import('/src/surface/voidField.ts'); window.__litProbe ??= Symbol('visual-probe'); vf.claimVoid(window.__litProbe, geom, { push }); }, { geom, push });
      await page.waitForTimeout(120);
      const pixels = await page.evaluate(() => {
        const c = document.querySelector('canvas.surface-field'), data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let hash = 2166136261; for (const byte of data) hash = Math.imul(hash ^ byte, 16777619);
        return { hash: (hash >>> 0).toString(16), width: c.width, height: c.height };
      });
      run.deformation.push({ push, pixels, measure: await measure(page) });
      await shot(page, `deformation-${push === 0 ? 'off' : 'on'}-${colorScheme}`);
      await page.locator('canvas.surface-field').screenshot({ path: `${out}/surface-${push === 0 ? 'off' : 'on'}-${colorScheme}.png` });
    }
    assert.deepEqual(run.deformation[0].measure.void, run.deformation[1].measure.void);
    assert.notEqual(run.deformation[0].pixels.hash, run.deformation[1].pixels.hash, 'actual lattice pixels change at identical geometry');
    // Release the diagnostic claim and let the real composer reclaim its measured box.
    await page.evaluate(async () => { const vf = await import('/src/surface/voidField.ts'); vf.releaseVoid(window.__litProbe); window.dispatchEvent(new Event('locai:surface-layout')); });
    run.prompts = [];
    const before = await measure(page);
    for (const length of [42, 300, 1000]) {
      await typeDraft(page, draft(length)); const after = await measure(page);
      assert.deepEqual(after.stage, before.stage, 'typing must not change the stage rectangle');
      assert.deepEqual(after.neural, before.neural, 'typing must not change TAI/Event Horizon host geometry');
      assert.deepEqual(after.horizon, before.horizon, 'the real Event Horizon centre/radii must remain stable');
      assert.equal(after.input.length, length); assert.ok(after.input.rect.h <= 148.1);
      run.prompts.push(after);
    }
    assert.equal(run.prompts.at(-1).input.overflow, 'auto');
    assert.ok(run.prompts.at(-1).input.scrollHeight > run.prompts.at(-1).input.clientHeight, 'long text scrolls internally');
    await shot(page, `prompt-1000-${colorScheme}`);
    await typeDraft(page, '');

    const mutationsBefore = calls.filter(c => c.method !== 'GET').length;
    await page.locator('[data-composer-readiness]').click(); await page.waitForTimeout(200);
    run.readiness = await page.locator('[data-composer-readiness-state]').innerText();
    assert.ok(run.readiness.length > 0); await shot(page, `readiness-${colorScheme}`);
    await page.locator('[data-tai-mode-option="xai-realtime"]').click();
    await page.locator('.taui-composer-bar [data-taui-voice] button').click(); await page.waitForTimeout(200);
    assert.ok(await page.locator('[data-tai-voice-popup] [role="option"]').count() > 3);
    await shot(page, `voice-menu-${colorScheme}`);
    await page.keyboard.press('Escape');
    assert.equal(calls.filter(c => c.method !== 'GET').length, mutationsBefore, 'opening voices and readiness does not send consent/session/provider mutations');
    assert.equal(await page.locator('[data-tai-session="stop"]').count(), 0);
    await page.locator('[data-tai-mode-option="qwen-local"]').click();
    await page.locator('.taui-model-truth').first().scrollIntoViewIfNeeded();
    run.facts = await page.locator('.taui-model-truth .taui-model-fact').evaluateAll(entries => entries.map(el => {
      const dt = el.querySelector('dt').getBoundingClientRect(), dd = el.querySelector('dd').getBoundingClientRect();
      return { text: el.textContent, width: el.clientWidth, scrollWidth: el.scrollWidth, titleBottom: dt.bottom, valueTop: dd.top };
    }));
    assert.ok(run.facts.length > 2); for (const f of run.facts) { assert.ok(f.valueTop >= f.titleBottom); assert.ok(f.scrollWidth <= f.width + 1); }
    await shot(page, `model-rail-${colorScheme}`);
    await page.getByRole('button', { name: 'Minimize', exact: true }).first().click();
    await page.locator('[data-tai-summon]').click(); await page.waitForTimeout(600);
    run.mini = await measure(page);
    assert.equal(run.mini.black, 'rgb(0, 0, 0)'); assert.equal(run.mini.deform, 'geometry'); assert.equal(run.mini.composerCount, 1);
    run.mini.focused = await page.evaluate(() => !!document.activeElement?.closest('[data-tai-whisper]'));
    assert.equal(run.mini.focused, true);
    await shot(page, `mini-lit-${colorScheme}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.equal(await page.locator('[data-tai-whisper]').count(), 0);
    run.escapeFocus = await page.evaluate(() => document.activeElement?.hasAttribute('data-tai-summon'));
    assert.equal(run.escapeFocus, true);
    run.calls = calls; run.blocked = blocked; run.errors = errors; assert.deepEqual(errors, []);
  } finally { await browser.close(); writeFileSync(`${out}/measurements.json`, JSON.stringify(report, null, 2)); }
}
for (const width of [1280, 900, 640, 390]) {
  if (!selected(`width-${width}`)) continue;
  const { browser, page, errors } = await openLitTai({ width });
  const run = report.runs[`width-${width}`] = {};
  try {
    await page.locator('[data-void-presentation] textarea').focus();
    await page.locator('[data-void-presentation]').scrollIntoViewIfNeeded();
    const before = await measure(page); run.before = before;
    run.prompts = [];
    for (const n of [42, 300, 1000]) {
      await typeDraft(page, draft(n)); const after = await measure(page);
      assert.deepEqual(after.stage, before.stage); assert.deepEqual(after.neural, before.neural);
      assert.ok(after.void.x >= 0 && after.void.x + after.void.w <= width + 1, 'composer fits the viewport');
      run.prompts.push(after);
    }
    await shot(page, `responsive-${width}`); run.errors = errors; assert.deepEqual(errors, []);
  } finally { await browser.close(); writeFileSync(`${out}/measurements.json`, JSON.stringify(report, null, 2)); }
}
for (const colorScheme of ['light', 'dark']) {
  if (!selected(`reduced-${colorScheme}`)) continue;
  const { browser, page, errors } = await openLitTai({ colorScheme, reducedMotion: 'reduce', waitForNeural: false });
  try {
    const run = report.runs[`reduced-${colorScheme}`] = await measure(page);
    assert.equal(run.tier.tier, 'calm'); assert.equal(run.deform, 'static'); assert.equal(run.black, 'rgb(0, 0, 0)');
    await shot(page, `reduced-motion-${colorScheme}`); assert.deepEqual(errors, []);
  } finally { await browser.close(); writeFileSync(`${out}/measurements.json`, JSON.stringify(report, null, 2)); }
}
console.log(JSON.stringify({ status: 'PASS', runs: Object.keys(report.runs), out }, null, 2));
