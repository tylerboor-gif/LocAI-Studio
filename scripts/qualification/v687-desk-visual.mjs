// Actual app UI with synthetic launcher responses. Screenshots are CI artifacts only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { createTelemetryStore } from '../tai-store/telemetry.mjs';
import { createActivityStore } from '../tai-store/activity.mjs';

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
  const activityDir = await mkdtemp(join(tmpdir(), 'locai-hands-browser-'));
  const activity = createActivityStore({ dir: activityDir });
  const telemetry = createTelemetryStore({ dir: join(activityDir, 'telemetry'), selfRoot: dir });
  const base = resolve(dir, 'dist'); let hands = [], active = 0;
  const jpeg = (await readFile(join(root, 'scripts/tai-native/fixture-look/camera.jpg'))).toString('base64');
  const server = createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url, 'http://local').pathname;
      if (pathname.startsWith('/launcher/tai/activity/')) {
        await activity.handle(new URL(req.url.replace('/launcher', ''), 'http://127.0.0.1'), req, (code, body) => { res.writeHead(code, {'Content-Type':'application/json'}); res.end(JSON.stringify(body)); }); return;
      }
      if (pathname.startsWith('/launcher/tai/telemetry/')) {
        await telemetry.handle(new URL(req.url.replace('/launcher', ''), 'http://127.0.0.1'), req, (code, body) => { res.writeHead(code, {'Content-Type':'application/json'}); res.end(JSON.stringify(body)); }); return;
      }
      if (pathname.startsWith('/launcher/tai/native/')) {
        const chunks = []; for await (const c of req) chunks.push(c);
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
        if (pathname.endsWith('/consent/grant')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ consentRef: 'synthetic-per-use' })); return; }
        if (body.op === 'cameras') { res.end(JSON.stringify({ t: 'result', result: { cameras: [{ id: 'synthetic-camera', label: 'Synthetic camera · no hardware', kind: 'external' }] } }) + '\n'); return; }
        if (body.module === 'handPose' && body.op === 'track') {
          await new Promise(r => setTimeout(r, 500)); // exercise native/consent startup before the first landmark frame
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
  return { url: `http://127.0.0.1:${server.address().port}`, hands: value => { hands = value; }, active: () => active, close: async () => { await new Promise(r => server.close(r)); activity.close(); telemetry.close(); await rm(activityDir, {recursive:true,force:true}); } };
}
async function exercise(page, app, outName) {
  app.hands([syntheticHand('fist', 0.5)]);
  await page.locator('[data-desk-start]').click();
  await page.waitForFunction(() => document.querySelector('[data-desk-action-state]')?.getAttribute('data-desk-action-state') === 'armed');
  // Arming is immediate; connection startup is not. Begin the stroke only after
  // a real streamed hand has reached the production pose cards.
  await page.waitForFunction(() => document.querySelector('[data-gesture="open-palm"] .ui-readout-value')?.textContent === 'Not detected');
  const rest = async () => { app.hands([syntheticHand('fist', 0.5)]); await page.waitForTimeout(1200); };
  const stroke = async direction => {
    for (let i = 0; i < 7; i++) { app.hands([syntheticHand('open', direction > 0 ? 0.65 - i * 0.045 : 0.35 + i * 0.045)]); await page.waitForTimeout(220); }
  };
  await stroke(1); await page.waitForFunction(() => document.querySelector('[data-desk-step="swipe-right"]')?.getAttribute('data-desk-step-state') === 'complete');
  await rest(); await stroke(-1); await page.waitForFunction(() => document.querySelector('[data-desk-step="swipe-left"]')?.getAttribute('data-desk-step-state') === 'complete');
  await rest();
  app.hands([syntheticHand('cup', 0.37, 'left'), syntheticHand('cup', 0.63)]);
  await page.waitForFunction(() => document.querySelector('[data-gesture="expand"]')?.getAttribute('data-gesture-state') === 'tracking');   // v6.8.7.3: cards refresh twice a second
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
async function rehearsal(page, name) {
  // v6.8.8.3 Gate B: her pages are her sidebar's (no header tabs). NOTE: the parking simulation left the UI in Gate C; this
  // walk-through is kept for Gate F, which turns its scenarios into practice, and is not called now.
  await page.locator('.nav-item', { hasText: 'Activity' }).click();
  await page.locator('[data-tai-actions-workspace]').waitFor();
  await page.waitForFunction(() => { const count = document.querySelector('[data-tai-activity-count]'); return count && !count.textContent.includes('Loading'); });
  const initialRuns = await page.locator('[data-hands-run]').count();
  await page.getByRole('tab', {name:'Parking simulation',exact:true}).click();
  assert.equal(await page.getByRole('button', {name:'Inspect fake page',exact:true}).count(),0);
  const state = async phase => page.waitForFunction(p => document.querySelector('[data-hands-state]')?.getAttribute('data-hands-state') === p, phase);
  const chooseScenario = async label => { await page.getByRole('button',{name:/^Parking simulation scenario:/}).click(); await page.getByRole('option',{name:new RegExp('^'+label)}).click(); };
  await chooseScenario('Sign-in and CAPTCHA'); await page.locator('[data-hands-start]').click();
  const continueTo = async target => { await page.locator('[data-hands-continue]').click(); await page.waitForFunction(target => document.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage') === target && !document.querySelector('[data-hands-continue], [data-hands-approve]')?.disabled, target); };
  await page.waitForFunction(() => document.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage') === 'login' && !document.querySelector('[data-hands-continue]')?.disabled);
  assert.equal(await page.frameLocator('[title="SIMULATION local parking webpage"]').locator('main').getAttribute('data-page'), 'login');
  assert.match(await page.locator('[data-hands-stage]').innerText(),/simulated sign-in/);
  assert.equal(await page.locator('[data-hands-approve]').count(),0,'sign-in cannot be approved as a booking');
  assert.equal(await page.locator('[data-hands-pilot] input[type="password"]').count(),0);
  await continueTo('captcha'); assert.match(await page.locator('[data-hands-stage]').innerText(),/simulated CAPTCHA/);
  await continueTo('payment'); await page.locator('[data-hands-proposal]').waitFor();
  const localPage = page.frameLocator('[title="SIMULATION local parking webpage"]');
  assert.equal(await localPage.locator('[data-target]').count(), 1, 'highlight is on an observed DOM control');
  await page.locator('[data-hands-takeover]').click(); await state('paused');
  assert.equal(await localPage.locator('[data-target]').count(), 0, 'takeover clears targets');
  await page.locator('[data-hands-resume]').click(); await state('planning');
  await page.getByRole('button',{name:'Practice changes',exact:true}).click();
  await page.locator('[data-hands-price-change]').click(); await state('paused');
  await page.locator('[data-hands-resume]').click();
  assert.match(await page.locator('[data-hands-proposal]').innerText(),/79.00/);
  await page.locator('[data-hands-browser]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const obscured = await page.evaluate(() => {
    const dock = document.querySelector('.tai-dock'), frame = document.querySelector('[data-hands-browser] iframe');
    const target = frame?.contentDocument?.querySelector('[data-target]');
    if (!dock || !target) return false;
    const d = dock.getBoundingClientRect(), f = frame.getBoundingClientRect(), t = target.getBoundingClientRect();
    return d.left < f.left+t.right && d.right > f.left+t.left && d.top < f.top+t.bottom && d.bottom > f.top+t.top;
  });
  assert.equal(obscured, false, 'Mini clears the actual highlighted iframe target');
  await page.screenshot({path:join(out,name+'-visible-simulation.png'),animations:'disabled'});
  await page.locator('[data-hands-approve]').click(); await state('confirmed');
  assert.match(await page.locator('[data-hands-attempts]').innerText(),/1/);
  await page.getByRole('button',{name:'Simulate unavailable email',exact:true}).click(); await state('confirmed');
  await page.locator('[data-hands-mail]').click();
  await page.waitForFunction(()=>document.querySelector('[data-hands-confirmation]')?.textContent?.includes('matched'));
  await page.locator('#hands-pilot-title').scrollIntoViewIfNeeded();
  await page.screenshot({path:join(out,name+'-simulation.png'),animations:'disabled'});
  await page.locator('[data-hands-history]').click();
  await page.locator('[data-tai-activity-detail]').waitFor();
  assert.match(await page.locator('[data-tai-activity]').innerText(),/Simulation|simulation/,'actual Activity history contains the fake receipts');
  await page.getByRole('tab',{name:'Parking simulation',exact:true}).click();
  const another = page.getByRole('button',{name:'Start another simulation',exact:true});
  await another.scrollIntoViewIfNeeded(); await page.waitForTimeout(350); // pane and Mini finish their scroll reflow before the click
  await another.click(); await page.locator('[data-hands-start]').waitFor();
  await chooseScenario('A lost confirmation'); await page.locator('[data-hands-start]').click();
  assert.equal(await page.locator('[data-hands-stage]').getAttribute('data-hands-stage'),'search','a new simulation resets its flow');
  await page.waitForFunction(() => document.querySelector('[data-hands-stage]')?.getAttribute('data-hands-stage') === 'payment' && !document.querySelector('[data-hands-approve]')?.disabled);
  assert.equal(await page.frameLocator('[title="SIMULATION local parking webpage"]').locator('main').getAttribute('data-page'), 'payment');
  await page.locator('[data-hands-approve]').click(); await state('uncertain');
  assert.equal(await page.locator('[data-hands-approve]').count(),0,'uncertain cannot retry');
  await page.reload(); await page.getByRole('tab',{name:'Parking simulation',exact:true}).click(); await state('uncertain');
  assert.match(await page.locator('[data-hands-attempts]').innerText(),/1/,'run attempt count survives restart');
  await page.locator('[data-hands-reconcile]').click(); await state('confirmed');
  assert.match(await page.locator('[data-hands-attempts]').innerText(),/1/,'reconciliation does not submit again');
  await page.locator('[data-hands-history]').click();
  await page.waitForFunction(()=>document.querySelector('[data-tai-activity-detail]')?.textContent?.includes('later read-only'));
  assert.equal(await page.locator('[data-hands-run]').count(), initialRuns + 2, 'one top-level card per run after restart');
  assert.match(await page.locator('[data-tai-activity]').innerText(),/Confirmed later/,'later evidence is shown while original uncertainty is preserved');
  const geometry = await page.locator('[data-tai-actions-workspace]').evaluate(el => ({width:el.clientWidth,scroll:el.scrollWidth,available:el.closest('[data-tl-scroll]').clientWidth,ancestors:[...el.closest('[data-tl-scroll]').querySelectorAll('[data-tai-activity-actions], .tai-board-panel, [data-tai-activity], .tai-activity-browser')].map(e=>({class:e.className,width:e.clientWidth,scroll:e.scrollWidth}))}));
  assert.ok(geometry.scroll <= geometry.width + 2 && geometry.width <= geometry.available + 2, 'Activity fits the available panel: '+JSON.stringify(geometry));
  await page.locator('[data-tai-activity-detail]').scrollIntoViewIfNeeded();
  await page.screenshot({path:join(out,name+'-activity-history.png'),animations:'disabled'});
}
// v6.8.7 Gate 5: the expanded trip-preparation form in each theme and width. Geometry, labels, readable contrast and
// the protected rule that any edit clears the owner's confirmation. Synthetic launcher; no Calendar/Mail is read.
async function tripForm(page, name) {
  await page.getByRole('tab', {name:'Parking simulation',exact:true}).click();
  const form = page.locator('[data-trip-preparation]');
  const open = async title => { const b = form.getByRole('button', {name:title, exact:true}); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
  await form.scrollIntoViewIfNeeded();
  await open('Prepare a trip for review'); await open('Find permitted trip evidence'); await open('Review exact trip and parking terms');
  const audit = await form.evaluate(root => {
    const box = root.getBoundingClientRect();
    // rgb()/rgba() on a 0–255 scale, color(srgb …) on 0–1; returns [r, g, b, alpha].
    const parse = c => { const n = (c.match(/[\d.]+/g) ?? []).map(Number); if (c.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1]; return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1]; };
    // The effective background: composite every translucent layer from the first opaque ancestor (or white) upward.
    const solid = el => { const layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
      let base = [255, 255, 255]; for (const [r, g, b, a] of layers.reverse()) base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a)]; return base; };
    const lum = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = el => { const fg = parse(getComputedStyle(el).color).slice(0, 3), bg = solid(el); const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };
    const controls = [...root.querySelectorAll('input, button, [role="switch"], [role="combobox"]')].filter(el => el.getClientRects().length);
    return {
      overflow: root.scrollWidth > root.clientWidth + 2,
      outside: controls.filter(el => { const b = el.getBoundingClientRect(); return b.left < box.left - 1 || b.right > box.right + 1; }).map(el => el.id || el.textContent.trim().slice(0, 40)),
      unlabelled: [...root.querySelectorAll('input')].filter(el => !el.labels?.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')).map(el => el.id || el.type),
      lowContrast: [...controls, ...root.querySelectorAll('.ui-note, label')].filter(el => el.getClientRects().length && ratio(el) < 4.5).map(el => `${el.id || el.textContent.trim().slice(0, 30)} ${ratio(el).toFixed(2)}`),
      fields: root.querySelectorAll('input').length,
    };
  });
  assert.equal(audit.overflow, false, 'trip form has no horizontal overflow');
  assert.deepEqual(audit.outside, [], 'every trip control stays inside the form');
  assert.deepEqual(audit.unlabelled, [], 'every trip field has a label');
  assert.deepEqual(audit.lowContrast, [], 'trip form text meets 4.5:1 in this theme');
  assert.ok(audit.fields >= 16, 'expanded form shows its search and review fields: ' + audit.fields);
  const save = form.getByRole('button', {name:'Save reviewed trip draft', exact:true}), reviewed = form.getByRole('switch', {name:'Trip details reviewed', exact:true});
  await form.locator('#trip-site').fill('Synthetic airport parking');
  assert.equal(await save.isDisabled(), true, 'nothing saves before the owner confirms');
  await reviewed.click(); assert.equal(await reviewed.getAttribute('aria-checked'), 'true'); assert.equal(await save.isDisabled(), false);
  await form.locator('#trip-airport').fill('XYZ');
  assert.equal(await reviewed.getAttribute('aria-checked'), 'false', 'any edit clears the confirmation'); assert.equal(await save.isDisabled(), true);
  // The working-mode control is host-supplied and follows the selected transport: Notes only is not a local model.
  const working = page.locator('[data-tai-working-mode]');
  assert.equal(await working.count(), 1, 'one working-mode control in the TAI settings rail');
  assert.match(await working.innerText(), /Saved for local TAI/, 'Notes only does not offer working guidance for this session');
  await form.locator('#trip-site').scrollIntoViewIfNeeded();
  await page.screenshot({path:join(out,name+'-trip-form.png'),animations:'disabled'});
}
const before = await serve(beforeRoot), after = await serve(root), results = [];
try {
  for (const [name, app, theme, width] of [
    ['before', before, 'light', 1440], ['after-light', after, 'light', 1440],
    ['after-dark', after, 'dark', 1440], ['after-narrow', after, 'dark', 900],
  ]) {
    if (process.env.DESK_VISUAL_SCENARIO && name !== process.env.DESK_VISUAL_SCENARIO) continue;
    const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    let page;
    try {
      page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce' });
      page.setDefaultTimeout(15000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = route.request().url();
        if (url.startsWith(app.url + '/launcher/tai/native/') || url.startsWith(app.url + '/launcher/tai/activity/') || url.startsWith(app.url + '/launcher/tai/telemetry/')) return route.continue();
        if (url.startsWith(app.url + '/launcher/tai/triggers')) return route.fulfill({json:{triggers:[],runs:[],pending:[],loadError:null,now:Date.now()}});
        if (url.startsWith(app.url + '/launcher/')) return route.fulfill({ json: { state: 'stopped', configured: {}, apps: {}, capabilities: [], standing: [], receipts: [] } });
        return url.startsWith(app.url + '/') ? route.continue() : route.abort();
      });
      await page.addInitScript(() => {
        sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub', welcome: false }));
        if (!localStorage.getItem('test-lab:view:v1')) localStorage.setItem('test-lab:view:v1', 'tai-desk-lab');
        localStorage.setItem('locai.deskLab.camera', JSON.stringify({ id: 'synthetic-camera', label: 'Synthetic camera · no hardware' }));
      });
      await page.goto(app.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.locator('[data-desk-lab]').waitFor({ timeout: 45000 });
      if (name !== 'before') {
        // v6.8.7.3 D6: the flipping guide is gone; one static line of help sits in a Disclosure.
        await page.getByRole('button', { name: 'How to do the gestures', exact: true }).focus(); await page.keyboard.press('Enter');
        assert.equal(await page.locator('[data-desk-gesture-help] p').count(), 1);
        assert.equal(await page.locator('[data-gesture="middle-finger"]').count(), 1);
        assert.equal(await page.locator('[data-gesture]').count(), 8, 'every pose and motion gesture has a card');
        assert.equal(await page.getByRole('switch', { name: 'Gesture actions', exact: true }).getAttribute('aria-checked'), 'false');
        await exercise(page, app, name);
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
      // v6.8.8.3 Gate C: the parking simulation left the UI, so the guided Activity workflow (rehearsal) is not run until Gate F.
      if (false) { await rehearsal(page, name); assert.deepEqual(errors, [], 'no errors through the guided Activity workflow'); }
      if (name !== 'before') { await tripForm(page, name); assert.deepEqual(errors, [], 'no errors through the trip form'); }
      if (name !== 'before') {
        const evidence = await page.evaluate(async () => (await (await fetch('/launcher/tai/telemetry/bench?suite=hands-workspace&limit=500', {headers:{'X-LocAI-Client':'locai-app'}})).json()).runs);
        assert.ok(evidence.some(r => r.event === 'gesture-accepted'), 'actual app emitted gesture classifications');
        assert.ok(evidence.some(r => r.event === 'receipt' && r.metrics.persisted), 'actual store acknowledged receipt');
        assert.ok(evidence.some(r => r.event === 'restored'), 'actual app emitted restart recovery');
        assert.ok(evidence.every(r => r.source.commit === sourceAtStart.source), 'events identify the built source');
        assert.equal(new Set(evidence.map(r => r.id)).size, evidence.length, 'event IDs remain unique');
      }
      results.push({ name, theme, width, ...layout, status: 'PASS' });
      console.log(`${name}: PASS`);
    } catch (e) {
      if (page) {
        await page.screenshot({path:join(out, name+'-failed.png'),animations:'disabled'}).catch(()=>undefined);
        console.error(name, await page.locator('[data-desk-lab]').evaluate(el=>({camera:el.querySelector('[data-desk-camera-state]')?.textContent,feedback:el.querySelector('[data-desk-action-state]')?.textContent,accepted:el.querySelector('[data-desk-accepted]')?.textContent})).catch(()=>({view:'TAI Activity'})));
      }
      results.push({name,theme,width,status:'FAIL',error:String(e.message).slice(0,500)});
      throw e;
    } finally { await browser.close(); }
  }
} finally {
  await Promise.all([before.close(), after.close()]);
  const sourceAtEnd = sourceIdentity(), changedDuringRun = JSON.stringify(sourceAtStart) !== JSON.stringify(sourceAtEnd);
  await writeFile(join(out, 'receipt.json'), JSON.stringify({ ...sourceAtStart, baseline: sha(beforeRoot), changedDuringRun, scope: 'Synthetic streamed landmarks with real browser clocks and local fake parking; no camera hardware or real transaction; not owner-Mac acceptance', results }, null, 2));
  assert.equal(changedDuringRun, false, 'source identity stayed fixed throughout browser qualification');
  if (process.env.CI) assert.equal(sourceAtStart.dirty, false, 'CI browser evidence requires a clean checkout');
}
