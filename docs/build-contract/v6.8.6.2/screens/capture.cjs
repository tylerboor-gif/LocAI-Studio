// v6.8.6.2 browser evidence: real Chromium, real app UI, dedicated fixture launcher (fixture-launcher.mjs). Fixture data only;
// no owner calendar, notes, shortcuts, memory or voices. Proves layout and wiring, not macOS behavior or owner acceptance.
//   node docs/build-contract/v6.8.6.2/screens/fixture-launcher.mjs
//   node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5179 --strictPort
//   node docs/build-contract/v6.8.6.2/screens/capture.cjs http://127.0.0.1:5179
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
async function say(p, text) {
  const box = p.locator('textarea[aria-label^="Ask TAI something"], textarea[placeholder^="Ask TAI something"]').first();
  await box.fill(text); await box.press('Enter');
}
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const theme of ['light', 'dark']) for (const width of [1440, 800, 390]) {
      const tag = `${theme}-${width}`, errors = [];
      if (process.env.ONLY && process.env.ONLY !== tag) continue;
      const p = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, timezoneId: 'America/New_York' }); p.on('pageerror', e => errors.push(e.message));
      await p.addInitScript(() => { sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub' })); localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-text'); localStorage.setItem('locai-rail-pinned', '1'); });
      await p.goto(BASE, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-tai-mode-selector]', { timeout: 90000 }); await p.waitForTimeout(1200);
      // 1–3. Seed real data through the app's own dispatcher (fixture shortcuts and calendar): a Notes save verified by the
      // fixture "TAI Read Note" (Activity entry + verified memory), the same save again (a duplicate stop), a calendar event.
      await p.evaluate(async (body) => {
        const d = await import('/src/utils/tai/capabilities/dispatch.ts');
        const run = await d.dispatchCapability({ id: 'minutes.notes-send', args: { body, title: body.split('\n')[0] }, requestedBy: 'owner-intent', turnId: 'shot-turn-1', why: 'Save the screenshot note to Notes' });
        await run.pendingVerification;
        const again = await d.dispatchCapability({ id: 'minutes.notes-send', args: { body, title: body.split('\n')[0] }, requestedBy: 'owner-intent', turnId: 'shot-turn-2', why: 'Save the screenshot note again' });
        await again.pendingVerification;
        const c = await import('/src/utils/tai/senses/calendar.ts'); const n = await import('/src/utils/tai/nativeClient.ts'); await c.requestCalendarAccess(); await n.nativeConsentArm('calendar-read', { minutes: 30 });
        const day = new Date(); day.setDate(day.getDate() + 1); day.setHours(9, 0, 0, 0);
        const r = await c.createConfirmedEvent(c.previewEvent({ title: `Screenshot fixture event ${body.split(' ')[2]}`, start: day, end: new Date(day.getTime() + 900000) })); await r.pendingVerification;
      }, `Screenshot note ${tag}\nA fixed line for the screenshot.`);
      // The two conversation surfaces: the real TaiConversation and TaiVerificationChip components, mounted in the running
      // app page with a fixture session (a live session cannot start in Linux Chromium); app CSS and theme are real.
      for (const variant of ['verified', 'unverified', 'duplicate']) {
        await p.evaluate(async (variant) => {
          const deps = [...(await fetch('/src/main.tsx').then(r => r.text())).matchAll(/from ["']([^"']+)["']/g)].map(m => m[1]);
          const React = (await import(deps.find(x => x.includes('/react.js')))).default, rdc = await import(deps.find(x => x.includes('react-dom_client'))), createRoot = rdc.createRoot ?? rdc.default.createRoot;
          const { TaiConversation } = await import('/src/components/tai/TaiConversation.tsx'), { TaiVerificationChip } = await import('/src/components/TaiVerificationChip.tsx');
          const v = await import('/src/utils/tai/capabilities/verify.ts'), sp = await import('/src/utils/tai/sessionProtocol.ts');
          document.getElementById('shot-host')?.remove();
          const host = document.createElement('div'); host.id = 'shot-host'; host.setAttribute('data-shot-fixture', variant);
          host.style.cssText = 'position:fixed;left:16px;right:16px;top:120px;z-index:9999;max-width:760px;margin:0 auto;padding:12px;border-radius:16px;background:var(--bg2,#fff);border:1px solid var(--border)';
          document.body.appendChild(host);
          const dup = variant === 'duplicate';
          const ask = dup ? 'save a note: Screenshot note\nA fixed line for the screenshot.' : 'save this to Notes: Screenshot note\nA fixed line for the screenshot.';
          const reply = dup ? `You already have “Screenshot note” from ${new Date().toLocaleString()}. Do it again?` : 'Saved it to Notes.';
          const s = { ...sp.newTaiSession({ sessionId: 'shot', mode: 'apple-intelligence', at: 1 }), state: 'listening', turns: [
            { id: 'shot-u1', role: 'user', source: 'typed', recognizedOn: 'none', text: ask, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 },
            { id: 'shot-a1', role: 'assistant', responseId: 'shot-r1', source: 'apple-intelligence', generatedText: reply, heardText: reply, heardMs: 1, delivery: 'text-only', startedAt: 2, updatedAt: 2 }] };
          if (!dup) v.setVerificationChip({ turnId: 'shot-u1', activityId: 'act-shot', capabilityId: 'minutes.notes-send', title: 'Save to Apple Notes', state: variant, reason: variant === 'verified' ? 'Found through notes.read.' : 'Not found through notes.read.', retrying: false, followUp: variant === 'verified' ? null : v.followUpLine({ id: 'minutes.notes-send', title: 'Save to Apple Notes' }, 'unverified') });
          createRoot(host).render(React.createElement(TaiConversation, { session: s, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: null,
            renderTurnChip: id => React.createElement(TaiVerificationChip, { turnId: id, onOpen() {} }) }));
        }, variant);
        await p.waitForTimeout(400);
        const li = p.locator('#shot-host li', { hasText: variant === 'duplicate' ? 'You already have' : 'Saved it to Notes.' }).first();
        await shot(li, `${variant === 'duplicate' ? 'duplicate-ask' : `chip-${variant}`}-${tag}`, { theme, width, surface: variant === 'duplicate' ? 'duplicate guard question (fixture session)' : `turn verification chip: ${variant} (fixture session)` });
      }
      await p.evaluate(() => document.getElementById('shot-host')?.remove());
      // 4. tool cards in the Shortcuts panel (rail).
      const panel = p.locator('[data-tai-shortcuts]').first();
      if (await panel.count()) {
        await press(panel.getByRole('button', { name: 'Refresh', exact: true })); await p.waitForSelector('[data-tai-shortcut="Summarize Clipboard"]', { timeout: 30000 });
        const row = panel.locator('[data-tai-shortcut="Summarize Clipboard"]');
        await press(row.getByRole('radio', { name: 'Ask first' })); await p.waitForSelector('[data-tai-toolcard="Summarize Clipboard"]');
        await shot(row, `toolcard-questions-${tag}`, { theme, width, surface: 'shortcut tool-card questions' });
        await press(row.getByRole('button', { name: 'Save tool details' }));
        const legacy = panel.locator('[data-tai-shortcut="Log Water"]');
        await press(legacy.getByRole('radio', { name: 'Run freely' })); await press(legacy.getByRole('button', { name: 'Cancel' }));
        const missing = panel.locator('[data-tai-shortcut-recipe]').first(); if (await missing.count()) await missing.evaluate(el => { el.open = true; });
        await shot(panel, `shortcuts-panel-${tag}`, { theme, width, surface: 'Shortcuts panel: reserved Installed / Missing (recipe) / Not checked, effect chip, Add tool details' });
      } else rows.push({ file: null, theme, width, surface: 'Shortcuts panel', note: 'rail not shown at this width' });
      // 5. the smoke panel fold (temporary).
      const fold = p.locator('[data-v6862-smoke-fold]').first();
      if (await fold.count()) {
        await fold.evaluate(el => { el.open = true; }); await shot(fold, `smoke-panel-${tag}`, { theme, width, surface: 'v6.8.6.2 Smoke (temporary), Round 2' });
        // Gate S R1: check 6 shows the exact event before anything is written.
        const six = fold.locator('[data-v6862-check="6"]');
        await press(six.getByRole('button', { name: 'Prepare', exact: true })); await p.waitForSelector('[data-v6862-event-preview]', { timeout: 20000 });
        await shot(six, `smoke-check6-preview-${tag}`, { theme, width, surface: 'check 6: the event preview (nothing written until Create)' });
        await press(six.getByRole('button', { name: 'Cancel', exact: true }));
        await fold.evaluate(el => { el.open = false; });
      }
      // Gate S R1 (UX-01): Conversations (retention/history) in the rail's card style.
      const hist = p.locator('[data-tai-history-fold]').first();
      if (await hist.count()) { await hist.locator('details').first().evaluate(el => { el.open = true; }).catch(() => undefined); await shot(hist, `conversations-${tag}`, { theme, width, surface: 'Conversations: retention and history' }); }
      const unpin = p.getByRole('button', { name: 'Unpin', exact: true }).first(); if (await unpin.count()) await press(unpin);
      // 6. TAI Tuning areas: What TAI can do, TAI Activity (with the undo confirmation), the Verified memory badge.
      await press(p.locator('[data-tl-experiment="tai-tuning"]')); await p.waitForTimeout(600);
      await press(p.locator('[data-ttune-area="capabilities"]').first()); await p.waitForSelector('[data-tai-capabilities] [data-tai-capability]', { timeout: 30000 });
      await shot(p.locator('[data-tai-capabilities]').first(), `capabilities-${tag}`, { theme, width, surface: 'What TAI can do' });
      await press(p.locator('[data-ttune-area="activity"]').first()); await p.waitForSelector('[data-tai-activity-entry]', { timeout: 30000 });
      const cal = p.locator('[data-tai-activity-entry]', { hasText: 'Add a calendar event' }).first();
      await press(cal.locator('.tai-activity-summary')); await press(cal.locator('[data-tai-activity-undo]')); await p.waitForSelector('[data-tai-activity-undo-confirm]');
      await shot(p.locator('[data-tai-activity]').first(), `activity-${tag}`, { theme, width, surface: 'TAI Activity: list, detail, undo asks first' });
      await press(p.getByRole('button', { name: 'Keep', exact: true }).first());
      await press(p.locator('[data-ttune-area="diagnostics"]').first()); await p.waitForTimeout(500);
      const mem = p.locator('summary', { hasText: 'TAI memory' }).first();
      if (await mem.count()) { await press(mem); await p.waitForSelector('[data-tai-memory-verified]', { timeout: 20000 }); await shot(p.locator('li:has([data-tai-memory-verified])').first(), `memory-verified-${tag}`, { theme, width, surface: 'TAI memory: Verified badge' }); }
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      rows.push({ page: tag, errors, horizontalOverflow: overflow }); console.log(tag, JSON.stringify({ errors: errors.slice(0, 3), overflow }));
      await p.close(); fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2));
    }
  } finally { fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2)); await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
