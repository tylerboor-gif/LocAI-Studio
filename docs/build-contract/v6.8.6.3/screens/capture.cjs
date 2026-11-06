// v6.8.6.3 Stage 1 browser evidence: real Chromium, real app UI, dedicated fixture launcher (fixture-launcher.mjs). Fixture
// data only; no owner calendar, consents, notes, memory or voices. Proves layout and wiring, not macOS behavior or owner
// acceptance.
//   node docs/build-contract/v6.8.6.3/screens/fixture-launcher.mjs
//   node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5179 --strictPort
//   node docs/build-contract/v6.8.6.3/screens/capture.cjs http://127.0.0.1:5179
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const BASE = process.argv[2] || 'http://127.0.0.1:5179', OUT = __dirname, rows = [];
const press = loc => loc.evaluate(el => el.click());
async function shot(loc, name, meta) {
  const file = `${name}.jpg`;
  await loc.evaluate(el => el.scrollIntoView({ block: 'start', inline: 'nearest' })); await loc.page().waitForTimeout(150);
  const b = await loc.boundingBox(), v = loc.page().viewportSize();
  if (!b || b.width <= 0 || b.height <= 0) throw new Error(`Surface is not visible: ${name}`);
  const clip = { x: Math.max(0, b.x), y: Math.max(0, b.y), width: Math.min(b.width, v.width - Math.max(0, b.x)), height: Math.min(b.height, v.height - Math.max(0, b.y), 1400) };
  await loc.page().screenshot({ path: path.join(OUT, file), clip, type: 'jpeg', quality: 72, animations: 'disabled' });
  rows.push({ file, fixture: true, ...meta });
}
async function open(browser, { theme, width }, page, errors) {
  const p = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, timezoneId: 'America/New_York' }); p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(pg => { sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: pg, space: 'hub' })); localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-text'); localStorage.setItem('locai-rail-pinned', '1'); }, page);
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  return p;
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const theme of ['light', 'dark']) for (const width of [1440, 800, 390]) {
      const tag = `${theme}-${width}`, errors = [], meta = { theme, width };
      if (process.env.ONLY && process.env.ONLY !== tag) continue;
      // Test Lab: the conversation surface with the temporary smoke fold.
      const p = await open(browser, meta, 'hub-test-lab', errors);
      await p.waitForSelector('[data-tai-mode-selector]', { timeout: 90000 }); await p.waitForTimeout(1200);
      // Fixture consent: calendar reading kept on (standing), so the consent lines show since-when and last used.
      await p.evaluate(async () => {
        const c = await import('/src/utils/tai/senses/calendar.ts'), n = await import('/src/utils/tai/nativeClient.ts');
        await c.requestCalendarAccess(); await n.nativeConsentArm('calendar-read', { standing: true });
      });
      const fold = p.locator('[data-v6863-smoke-fold]').first();
      if (!await fold.count()) throw new Error('The v6.8.6.3 smoke fold is missing.');
      await fold.evaluate(el => { el.open = true; }); await p.waitForTimeout(300);
      await shot(fold, `smoke-panel-${tag}`, { ...meta, surface: 'v6.8.6.3 Smoke (temporary): Stage 1 sections A, A2, A3, A4, B (nothing run)' });
      await fold.evaluate(el => { el.open = false; });
      const unpin = p.getByRole('button', { name: 'Unpin', exact: true }).first(); if (await unpin.count()) await press(unpin);
      // TAI Tuning: How TAI speaks, What TAI can do (Zero-egress, consent line), TAI Activity banner, Reliability.
      await press(p.locator('[data-tl-experiment="tai-tuning"]')); await p.waitForTimeout(600);
      await press(p.locator('[data-ttune-area="voice"]').first()); await p.waitForSelector('[data-tai-voice-delivery]', { timeout: 30000 });
      // A fixture Qwen voice (a CustomVoice preset) as TAI's voice, so readiness and the warm-up choices show.
      await press(p.getByRole('button', { name: 'Use as TAI’s voice' }).first());
      await p.waitForSelector('[data-tai-voice-delivery] select', { timeout: 30000 }); await p.waitForSelector('[data-tai-voice-ready="ready"]', { timeout: 30000 }).catch(() => undefined); await p.waitForTimeout(400);
      await shot(p.locator('[data-tai-voice-delivery]').first(), `voice-delivery-${tag}`, { ...meta, surface: 'How TAI speaks: readiness, speed, warm-up wait, Apple voice while warming' });
      await press(p.locator('[data-ttune-area="capabilities"]').first()); await p.waitForSelector('[data-tai-capabilities] [data-tai-capability-consent]', { timeout: 30000 });
      await shot(p.locator('[data-tai-zero-egress]').first(), `zero-egress-${tag}`, { ...meta, surface: 'What TAI can do: Zero-egress' });
      await shot(p.locator('[data-tai-capability]:has([data-tai-capability-consent])').first(), `capability-consent-${tag}`, { ...meta, surface: 'What TAI can do: consent line (kept on, since when, last used, Turn off)' });
      await press(p.locator('[data-ttune-area="activity"]').first()); await p.waitForSelector('[data-tai-activity]', { timeout: 30000 }); await p.waitForTimeout(800);
      // A recordable action whose Activity entry could not be written (three failed appends): seeded after the view loaded,
      // so the mount-time recovery has already run and the banner stays.
      await p.evaluate(async () => {
        const pa = await import('/src/utils/tai/capabilities/pendingActivity.ts');
        pa.pendingUnrecorded({ id: 'act-shot-unrecorded', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', method: 'shortcut', effect: 'create', status: 'succeeded', reason: 'Saved.',
          why: { turnId: 'shot-turn', sessionId: null, paraphrase: 'Save the screenshot note', requestedBy: 'owner-intent' }, where: { app: 'Notes', shortcut: null, module: null }, approval: null,
          inputs: 'Screenshot note', verification: { spec: null, channel: null }, duplicateKey: null, undo: null }, 'shot-turn', 'Activity log unavailable (fixture)');
      });
      await p.waitForSelector('[data-tai-activity-unrecorded]', { timeout: 10000 });
      await shot(p.locator('[data-tai-activity-unrecorded]').first(), `activity-unrecorded-${tag}`, { ...meta, surface: 'TAI Activity: not recorded yet banner with Try again now' });
      await press(p.locator('[data-ttune-area="diagnostics"]').first()); await p.waitForSelector('[data-tai-reliability]', { timeout: 30000 }); await p.waitForTimeout(400);
      await shot(p.locator('[data-tai-reliability]').first(), `reliability-${tag}`, { ...meta, surface: 'Diagnostics: Reliability card (zero-egress, cloud, unrecorded, Qwen worker, restarts, voice)' });
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      await p.close();
      // Decision Lab → Native capabilities: per-sense macOS permission, LocAI consent, since-when, last used, buttons.
      const q = await open(browser, meta, 'hub-decision-lab', errors);
      await q.waitForSelector('[data-dl-mode="Native capabilities"]', { timeout: 90000 }); await press(q.locator('[data-dl-mode="Native capabilities"]'));
      await q.waitForSelector('[data-capability="calendar-read"] [data-consent-revoke]', { timeout: 30000 });
      await shot(q.locator('[data-capability="calendar-read"]').first(), `native-calendar-consent-${tag}`, { ...meta, surface: 'Native capabilities: calendar reading kept on (standing), Turn off' });
      await press(q.locator('[data-capability="calendar-read"] [data-consent-revoke]')); await q.waitForSelector('[data-capability="calendar-read"] [data-consent-standing-on]', { timeout: 20000 });
      await shot(q.locator('[data-capability="calendar-read"]').first(), `native-calendar-off-${tag}`, { ...meta, surface: 'Native capabilities: calendar reading off; Keep on until I turn it off / Turn on for today' });
      await q.locator('[data-capability="calendar-read"]').getByRole('button', { name: 'Turn on for today', exact: true }).evaluate(el => el.click());
      await q.waitForSelector('[data-capability="calendar-read"] [data-consent-keep-on]', { timeout: 20000 });
      await shot(q.locator('[data-capability="calendar-read"]').first(), `native-calendar-today-${tag}`, { ...meta, surface: 'Native capabilities: on for today (temporary) with Keep this on' });
      const overflow2 = await q.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      await q.close();
      rows.push({ page: tag, errors, horizontalOverflow: overflow || overflow2 }); console.log(tag, JSON.stringify({ errors: errors.slice(0, 3), overflow, overflow2 }));
      fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2));
    }
  } finally { fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2)); await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
