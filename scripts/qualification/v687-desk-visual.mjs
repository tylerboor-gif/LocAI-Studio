// Actual app UI with synthetic launcher responses. Screenshots are CI artifacts only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const modulePath = process.env.PLAYWRIGHT_MODULE_PATH;
if (!modulePath) throw new Error('PLAYWRIGHT_MODULE_PATH must identify the installed Playwright module');
const { chromium } = await import(pathToFileURL(modulePath).href);
const root = process.cwd(), beforeRoot = resolve(process.env.DESK_BEFORE_ROOT ?? '../LocAI-v687-reference');
const out = resolve(process.env.DESK_VISUAL_OUT ?? '.locai/desk-visual');
await mkdir(out, { recursive: true });
const sha = dir => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim();
const sourceIdentity = () => ({ source: sha(root), tree: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], {cwd:root,encoding:'utf8'}).trim(), dirty: execFileSync('git', ['status', '--porcelain'], {cwd:root,encoding:'utf8'}).trim().length > 0 });
const sourceAtStart = sourceIdentity();
function syntheticHand(shape, x, chirality = 'right') {
  const joints = { wrist: [x, 0.8, 0.58] };
  for (const [i, f] of ['index', 'middle', 'ring', 'little'].entries()) {
    const px = x - 0.045 + i * 0.03, up = shape === 'open' || shape === 'cup' || (shape === 'pointer' && i === 0) || (shape === 'middle' && i === 1);
    joints[f + 'MCP'] = [px, 0.65, 0.58]; joints[f + 'PIP'] = [px, up ? 0.56 : 0.64, 0.58];
    joints[f + 'DIP'] = [px, up ? 0.49 : 0.69, 0.2]; joints[f + 'Tip'] = [px, up ? (shape === 'cup' ? 0.57 : 0.43) : 0.72, 0.58];
  }
  joints.thumbMP = [x - 0.09, 0.7, 0.58]; joints.thumbTip = shape === 'middle' ? [...joints.indexTip] : [x - 0.15, 0.62, 0.58];
  return { chirality, confidence: 0.6, joints };
}
async function serve(dir) {
  const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const base = resolve(dir, 'dist'); let hands = [], active = 0;
  const jpeg = (await readFile(join(root, 'scripts/tai-native/fixture-look/camera.jpg'))).toString('base64');
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, 'http://local').pathname;
      if (pathname.startsWith('/launcher/tai/native/')) {
        const chunks = []; for await (const c of req) chunks.push(c);
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
        if (pathname.endsWith('/consent/grant')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ consentRef: 'synthetic-per-use' })); return; }
        if (body.op === 'cameras') { res.end(JSON.stringify({ t: 'result', result: { cameras: [{ id: 'synthetic-camera', label: 'Synthetic camera · no hardware', kind: 'external' }] } }) + '\n'); return; }
        if (body.module === 'handPose' && body.op === 'track') {
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' }); res.flushHeaders(); active++;
          let seq = 0;
          const timer = setInterval(() => res.write(JSON.stringify({ t: 'stream', chunk: { seq: ++seq, hands, frame: jpeg, w: 320, h: 240, sourceWidth: 640, sourceHeight: 480, analyzeMs: 20, captureToSendMs: 125, cpuPercent: 20, sentAt: Date.now() - 20 } }) + '\n'), 170);
          res.on('close', () => { clearInterval(timer); active--; }); return;
        }
        res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ state: 'stopped', apps: {}, capabilities: [] })); return;
      }
      const path = resolve(base, '.' + pathname);
      if (path !== base && !path.startsWith(base + '/')) { res.writeHead(403); res.end(); return; }
      const file = path === base ? join(base, 'index.html') : path;
      res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, hands: value => { hands = value; }, active: () => active, close: () => new Promise(r => server.close(r)) };
}
async function exercise(page, app, outName) {
  await page.locator('[data-desk-start]').click();
  await page.waitForFunction(() => document.querySelector('[data-desk-action-state]')?.getAttribute('data-desk-action-state') === 'armed');
  const rest = async () => { app.hands([syntheticHand('fist', 0.5)]); await page.waitForTimeout(1200); };
  const stroke = async direction => {
    for (let i = 0; i < 6; i++) { app.hands([syntheticHand('open', direction > 0 ? 0.65 - i * 0.04 : 0.35 + i * 0.04)]); await page.waitForTimeout(220); }
  };
  await stroke(1); await page.waitForFunction(() => document.querySelector('[data-desk-step="swipe-right"]')?.getAttribute('data-desk-step-state') === 'complete');
  assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '1');
  await rest(); await stroke(-1); await page.waitForFunction(() => document.querySelector('[data-desk-step="swipe-left"]')?.getAttribute('data-desk-step-state') === 'complete');
  assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '2');
  await rest();
  app.hands([syntheticHand('cup', 0.37, 'left'), syntheticHand('cup', 0.63)]);
  await page.waitForFunction(() => document.querySelector('[data-desk-action-state]')?.textContent?.includes('Two hands · widen'));
  for (let i = 0; i < 6; i++) { app.hands([syntheticHand('cup', 0.37 - i * 0.014, 'left'), syntheticHand('cup', 0.63 + i * 0.014)]); await page.waitForTimeout(220); }
  await page.locator('[data-desk-expanded]').waitFor().catch(async e => { await page.screenshot({path:join(out, outName+'-expand-failed.png')}); console.error(outName, await page.locator('[data-desk-lab]').evaluate(el=>({camera:el.querySelector('[data-desk-camera-state]')?.textContent,feedback:el.querySelector('[data-desk-action-state]')?.textContent,accepted:el.querySelector('[data-desk-accepted]')?.textContent,last:el.querySelector('[data-desk-last-action]')?.textContent}))); throw e; });
  if (outName === 'after-dark') await page.screenshot({ path: join(out, 'expanded-streamed-actions.png'), animations: 'disabled' });
  for (let i = 0; i < 8; i++) { app.hands([syntheticHand('cup', 0.30 + i * 0.015, 'left'), syntheticHand('cup', 0.70 - i * 0.015)]); await page.waitForTimeout(220); }
  await page.locator('[data-desk-expanded]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('[data-desk-camera-state]').getAttribute('data-desk-camera-state'), 'on', 'Collapse keeps the camera running');
  await rest();
  app.hands([syntheticHand('pointer', 0.5)]); await page.waitForTimeout(1200);
  assert.equal(await page.locator('[data-desk-camera-state]').getAttribute('data-desk-camera-state'), 'on', 'pointer cannot stop camera');
  await rest(); app.hands([syntheticHand('middle', 0.5)]);
  await page.waitForFunction(() => document.querySelector('[data-desk-camera-state]')?.getAttribute('data-desk-camera-state') === 'off');
  assert.equal(await page.locator('[data-desk-guide-complete]').getAttribute('data-desk-guide-complete'), 'true');
  assert.equal(await page.locator('[data-desk-accepted]').innerText(), '5', 'five action gestures actually dispatched once each');
  await page.waitForTimeout(200); assert.equal(app.active(), 0, 'Stop closes the streaming camera transport');
}
async function rehearsal(page) {
  const state = async phase => page.waitForFunction(p => document.querySelector('[data-hands-state]')?.getAttribute('data-hands-state') === p, phase);
  const selectPage = async name => { await page.getByRole('button', { name: /^Fake parking page:/ }).click(); await page.getByRole('option', { name: new RegExp('^' + name + '\\b') }).click(); await page.locator('[data-hands-inspect]').click(); };
  for (const name of ['search', 'results', 'options', 'login', 'captcha']) {
    await selectPage(name); await page.locator('[data-hands-resume]').click(); await page.locator('[data-hands-propose]').click();
    await page.locator('[data-hands-error]').waitFor();
    assert.match(await page.locator('[data-hands-error]').innerText(), /payment proposal/);
  }
  await selectPage('payment'); await page.locator('[data-hands-resume]').click();
  const approve = async () => { await page.locator('[data-hands-propose]').click(); await page.locator('[data-hands-proposal]').waitFor(); await page.locator('[data-hands-approve]').click(); await state('ready'); };
  await approve(); await page.locator('[data-hands-pause]').click(); await state('paused');
  assert.equal(await page.locator('[data-hands-submit]').isEnabled(), false, 'Stop revokes approval');
  await page.locator('[data-hands-inspect]').click(); await page.locator('[data-hands-resume]').click(); await approve();
  await page.locator('[data-hands-submit]').click(); await state('confirmed');
  assert.match(await page.locator('[data-hands-attempts]').innerText(), /1/);
  await page.getByRole('button', { name: 'Email unavailable', exact: true }).click(); await state('confirmed');
  await page.getByRole('button', { name: 'Match fake email', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[data-hands-pilot]')?.textContent?.includes('Email: matched'));
  await page.getByRole('button', { name: 'New dummy trip', exact: true }).click(); await state('planning');
  await page.getByRole('switch', { name: 'Simulate lost confirmation', exact: true }).click();
  await page.locator('[data-hands-inspect]').click(); await approve();
  await page.locator('[data-hands-submit]').click(); await state('uncertain');
  assert.equal(await page.locator('[data-hands-submit]').isEnabled(), false, 'timeout cannot retry');
  await page.locator('[data-hands-reconcile]').click(); await state('confirmed');
  assert.match(await page.locator('[data-hands-attempts]').innerText(), /2/, 'reconciliation reads the fake site without submitting again');
}
const before = await serve(beforeRoot), after = await serve(root), results = [];
try {
  for (const [name, app, theme, width] of [
    ['before', before, 'light', 1440], ['after-light', after, 'light', 1440],
    ['after-dark', after, 'dark', 1440], ['after-narrow', after, 'dark', 900],
  ]) {
    if (process.env.DESK_VISUAL_SCENARIO && name !== process.env.DESK_VISUAL_SCENARIO) continue;
    const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
      page.setDefaultTimeout(15000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(app.url + '/launcher/tai/native/')) return route.continue();
        if (url.startsWith(app.url + '/launcher/')) return route.fulfill({ json: { state: 'stopped', configured: {}, apps: {}, capabilities: [], standing: [], receipts: [] } });
        return url.startsWith(app.url + '/') ? route.continue() : route.abort();
      });
      await page.addInitScript(() => {
        sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub', welcome: false }));
        localStorage.setItem('test-lab:view:v1', 'tai-desk-lab');
        localStorage.setItem('locai.deskLab.camera', JSON.stringify({ id: 'synthetic-camera', label: 'Synthetic camera · no hardware' }));
      });
      await page.goto(app.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.locator('[data-desk-lab]').waitFor({ timeout: 45000 });
      if (name !== 'before') {
        await page.getByRole('button', { name: 'Next guide', exact: true }).focus(); await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '1');
        await page.getByRole('button', { name: 'Previous guide', exact: true }).focus(); await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-desk-gesture-guide]').getAttribute('data-desk-gesture-guide'), '0');
        assert.equal(await page.locator('[data-gesture="middle-finger"]').count(), 1);
        assert.equal(await page.locator('[data-gesture]').count(), 8, 'every pose and motion gesture has a card');
        assert.equal(await page.getByRole('switch', { name: 'Gesture actions', exact: true }).getAttribute('aria-checked'), 'false');
        await exercise(page, app, name);
        await rehearsal(page);
      }
      await page.locator('[data-desk-gestures]').scrollIntoViewIfNeeded();
      if (name !== 'before') {
        await page.waitForTimeout(350);
        const overlaps = await page.evaluate(() => {
          const dock = document.querySelector('.tai-dock'); if (!dock) return [];
          const r = dock.getBoundingClientRect();
          return [...document.querySelectorAll('[data-desk-lab] button, [data-desk-lab] [role="switch"]')].filter(el => {
            const b = el.getBoundingClientRect(); return b.width && b.height && b.top < innerHeight && b.bottom > 250 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
          }).map(el => el.textContent);
        });
        assert.deepEqual(overlaps, [], 'Mini clears Desk Lab controls after scrolling settles');
      }
      const layout = await page.locator('[data-desk-lab]').evaluate(el => ({ columns: getComputedStyle(el).gridTemplateColumns, overflow: el.scrollWidth > el.clientWidth }));
      assert.equal(layout.overflow, false);
      if (width < 1100) assert.equal(layout.columns.split(' ').length, 1, 'narrow page has one column');
      assert.deepEqual(errors, [], 'no browser page errors');
      await page.screenshot({ path: join(out, `${name}.png`), timeout: 30000, animations: 'disabled' });
      results.push({ name, theme, width, ...layout, status: 'PASS' });
      console.log(`${name}: PASS`);
    } finally { await browser.close(); }
  }
} finally {
  await Promise.all([before.close(), after.close()]);
  const sourceAtEnd = sourceIdentity(), changedDuringRun = JSON.stringify(sourceAtStart) !== JSON.stringify(sourceAtEnd);
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ ...sourceAtStart, baseline: sha(beforeRoot), changedDuringRun, scope: 'Synthetic streamed landmarks with real browser clocks and local fake parking; no camera hardware or real transaction; not owner-Mac acceptance', results }, null, 2));
  assert.equal(changedDuringRun, false, 'source identity stayed fixed throughout browser qualification');
  if (process.env.CI) assert.equal(sourceAtStart.dirty, false, 'CI browser evidence requires a clean checkout');
}
