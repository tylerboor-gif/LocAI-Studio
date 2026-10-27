// HISTORICAL (Gate S): uses the temporary visual override (src/components/tai/visualOverride.ts), removed in Gate H.
// Kept with the captures it produced; it no longer runs against the current source.
// v6.8.6 UI evidence — real browser screenshots of the real app (Vite dev server, no launcher). LocAI Senses / Voice
// answers for the Shortcuts list and microphone list come from a scripted page-level native transport (labelled fixture);
// the Gate C states are drawn by TAI's real renderer through the temporary visual override (presentation only).
//   node docs/build-contract/v6.8.6/screens/capture.cjs http://127.0.0.1:5179
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const BASE = process.argv[2] || 'http://127.0.0.1:5179', OUT = __dirname;
const rows = [];
const press = (loc) => loc.evaluate(el => el.click()); // the pinned rail overlays parts of the page, so click in-DOM
// Whole-page shots (WebGL scene) are JPEG to keep the repo small; element shots stay PNG.
const shot = async (target, name, meta = {}) => { const page = /^(testlab|mic-popover|state-)/.test(name), file = path.join(OUT, `${name}.${page ? 'jpg' : 'png'}`); await target.screenshot(page ? { path: file, type: 'jpeg', quality: 82 } : { path: file }); rows.push({ file: path.basename(file), ...meta }); };
const FIXTURE_TRANSPORT = () => {
  const nc = window.__nc;
  const json = (o) => new Response(JSON.stringify(o) + '\n', { status: 200 });
  nc.setNativeTransportForTests(async (url, init) => {
    const b = init && init.body ? JSON.parse(String(init.body)) : {};
    if (String(url).endsWith('/tai/native/invoke')) {
      if (b.module === 'shortcuts' && b.op === 'list') return json({ t: 'result', result: { names: ['TAI Cloud', 'TAI ChatGPT', 'Morning Brief', 'Summarize Clipboard', 'Set Focus (iPhone)', 'A rather long shortcut name that has to truncate in the rail'], folderMissing: false, ms: 120 }, receipt: null });
      if (b.module === 'voice' && b.op === 'inputs') return json({ t: 'result', result: { inputs: [{ uid: 'usb', name: 'Studio Interface', kind: 'usb', isDefault: true, channels: 2 }, { uid: 'phone', name: 'iPhone Microphone', kind: 'iphone', isDefault: false, channels: 1 }], systemDefault: 'usb' }, receipt: null });
    }
    return new Response(JSON.stringify({ error: 'launcher not running (screenshot fixture)' }), { status: 503 });
  });
};
async function open(browser, theme, width, extra = {}) {
  const p = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, ...extra });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub' })); localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-apple'); localStorage.setItem('locai-rail-pinned', '1'); });
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-tai-mode-selector]', { state: 'attached', timeout: 60000 });
  await p.waitForTimeout(4000);
  await p.evaluate(async () => { window.__nc = await import('/src/utils/tai/nativeClient.ts'); window.__vo = await import('/src/components/tai/visualOverride.ts'); });
  await p.evaluate(FIXTURE_TRANSPORT);
  return { p, errors };
}
const override = (p, state, ambient = false) => p.evaluate(([state, ambient]) => window.__vo.setTaiVisualOverride({ runtime: { micOn: true, speaking: state === 'speaking', state, fixture: false }, ambient }), [state, ambient]);
const STATES = [['listening-hot', 'listening', false], ['processing-hot', 'processing', false], ['deliberating-hot', 'deliberating', false], ['speaking-hot', 'speaking', false], ['ambient-hot', 'listening', true]];

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    for (const theme of ['light', 'dark']) for (const width of [1440, 800, 390]) {
      const { p, errors } = await open(browser, theme, width);
      const tag = `${theme}-${width}`;
      const session = p.locator('[data-taui-session]').first();
      await session.scrollIntoViewIfNeeded(); await shot(session, `models-${tag}`, { surface: 'Model cards (MacGPT) and Qwen + Apple settings', theme, width });
      const apple = p.locator('[data-tai-cloud-lane="apple-cloud"]').first();
      await press(apple.getByRole('button', { name: 'Check' })); await p.waitForTimeout(400);
      await apple.scrollIntoViewIfNeeded(); await shot(apple, `apple-cloud-settings-${tag}`, { surface: 'Apple Cloud lane settings (status checked against fixture list)', theme, width, fixture: true });
      await press(p.locator('[data-tai-model-card="macgpt"] button').first()); await p.waitForTimeout(400);
      const mac = p.locator('[data-tai-model-settings="macgpt"]').first();
      await press(mac.getByRole('button', { name: 'Check' })); await p.waitForTimeout(400);
      await mac.scrollIntoViewIfNeeded(); await shot(mac, `macgpt-settings-${tag}`, { surface: 'MacGPT card settings and sharing toggle', theme, width, fixture: true });
      const sc = p.locator('[data-tai-shortcuts]').first();
      await press(sc.getByRole('button', { name: 'Refresh' })); await p.waitForTimeout(600);
      await press(sc.locator('[data-tai-shortcut="Morning Brief"]').getByRole('radio', { name: 'Ask first' }));
      await press(sc.locator('[data-tai-shortcut="Summarize Clipboard"]').getByRole('radio', { name: 'Run freely' }));
      await sc.scrollIntoViewIfNeeded(); await shot(sc, `shortcuts-panel-${tag}`, { surface: 'Shortcuts panel (fixture list)', theme, width, fixture: true });
      const smoke = p.locator('[data-tai-smoke-panel]').first();
      await smoke.scrollIntoViewIfNeeded(); await shot(smoke, `smoke-panel-${tag}`, { surface: 'Temporary smoke panel (not run)', theme, width });
      const tail = smoke.locator('[data-tai-smoke-check="retained-state"]');
      await tail.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(p.locator('aside.srail').first(), `smoke-panel-end-${tag}`, { surface: 'Temporary smoke panel, last checks and Copy / Save results', theme, width });
      // Rail surfaces are captured pinned; the page surfaces with the rail unpinned so it does not cover them at 800 and 390.
      await press(p.getByRole('button', { name: 'Unpin' }).first()); await p.waitForTimeout(800);
      await p.evaluate(() => window.scrollTo(0, 0));
      await shot(p, `testlab-${tag}`, { surface: 'Test Lab with Mic pill in the composer', theme, width });
      const mic = p.locator('[data-tai-mic-picker] button').first();
      await mic.scrollIntoViewIfNeeded(); await press(mic); await p.waitForTimeout(600);
      await shot(p, `mic-popover-${tag}`, { surface: 'Mic picker popover with echo-cancellation test', theme, width, fixture: true });
      await press(mic); await p.waitForTimeout(400); // close it again
      if (width === 1440) {
        for (const [name, state, ambient] of STATES) { await override(p, state, ambient); await p.waitForTimeout(2500); await shot(p, `state-full-${name}-${theme}`, { surface: `Gate C state ${name} (Full TAI)`, theme, width }); }
        await p.evaluate(() => window.__vo.setTaiVisualOverride(null));
        const minimize = p.getByRole('button', { name: 'Minimize', exact: true }).first();
        if (await minimize.count()) {
          await press(minimize); await p.waitForTimeout(1500);
          for (const [name, state, ambient] of STATES) { await override(p, state, ambient); await p.waitForTimeout(2000); await shot(p, `state-mini-${name}-${theme}`, { surface: `Gate C state ${name} (Mini TAI)`, theme, width }); }
          await p.evaluate(() => window.__vo.setTaiVisualOverride(null));
        } else rows.push({ file: null, surface: 'Mini TAI', note: 'Minimize control not found' });
      }
      rows.push({ page: tag, errors });
      await p.close();
    }
    const { p, errors } = await open(browser, 'dark', 1440, { reducedMotion: 'reduce' });
    for (const [name, state, ambient] of STATES.slice(1, 3)) { await override(p, state, ambient); await p.waitForTimeout(1500); await shot(p, `state-reduced-${name}-dark`, { surface: `Gate C state ${name}, reduced motion`, theme: 'dark', width: 1440 }); }
    rows.push({ page: 'reduced', errors }); await p.close();
  } finally { fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(rows, null, 2)); await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
