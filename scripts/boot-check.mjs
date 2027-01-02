#!/usr/bin/env node
// ── scripts/boot-check.mjs (v6.8.8 Gate 0, issue 37) — open the built app in a real browser before a push ──
//
// Two launch crashes in v6.8.7.5 (bbdd6e7c: "Illegal invocation" at every launch; cfc910c9: the Gemini settings panel on
// a space change) passed every test and the sandbox CI and were found on Ty's Mac, because nothing loaded the whole app
// in a browser first. This does: it builds the app (unless --no-build), serves the build with `vite preview`, opens it
// in headless Chromium, and visits every top-bar space, every page in each space's side list, and every TAI area in
// TIA's tab. No Mac, no provider key, no launcher: requests to the launcher fail, and that is expected.
//
// It FAILS when, on any visit:
//   · the "Something in this view failed to render" panel (CrashGuard) is on the page;
//   · the page throws an uncaught error (Playwright `pageerror`), or the console reports an uncaught one ("Uncaught …").
// Failed network requests are not failures here (there is no launcher in this container).
//
//   node scripts/boot-check.mjs              build, then check
//   node scripts/boot-check.mjs --no-build   check the build already in dist/
//
// Exit 0 PASS · 1 FAIL · 2 NOT RUN (no Playwright/Chromium here; this is not a pass). Prints one line per visit and a
// summary. Nothing is written into the repository; a failing visit's screenshot goes to the system temp folder.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const SETTLE_MS = Number(process.env.BOOT_CHECK_SETTLE_MS ?? 1200);
const CRASH_TEXT = 'Something in this view failed to render';
const require = createRequire(import.meta.url);

let chromium;
try { ({ chromium } = require('playwright')); }
catch { console.log('BOOT CHECK NOT RUN: Playwright is not installed here (it is pre-installed in the builders\' Linux container). This is not a pass.'); process.exit(2); }

if (!has('--no-build')) {
  console.log('Building (npm run build)…');
  const b = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) { console.log('BOOT CHECK FAIL: the build failed.'); process.exit(1); }
}
if (!existsSync(join(ROOT, 'dist', 'index.html'))) { console.log('BOOT CHECK FAIL: dist/index.html is missing. Run without --no-build.'); process.exit(1); }

/* Serve the build exactly as `npm run preview` does: through the app-env wrapper, the pinned Vite entry under Node. */
const port = 4900 + Math.floor(Math.random() * 90);
const vite = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
const server = spawn(process.execPath, ['scripts/with-app-env.mjs', process.execPath, vite, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', d => { serverOut += d; }); server.stderr.on('data', d => { serverOut += d; });
const stopServer = () => { try { server.kill('SIGTERM'); } catch { /* gone */ } };
process.on('exit', stopServer);
for (let i = 0; i < 200 && !/Local:|localhost:|127\.0\.0\.1:/.test(serverOut); i++) await new Promise(r => setTimeout(r, 100));
if (!/Local:|127\.0\.0\.1:/.test(serverOut)) { console.log(`BOOT CHECK FAIL: the preview server did not start.\n${serverOut.slice(-2000)}`); process.exit(1); }
const URL_ = `http://127.0.0.1:${port}/`;

let browser;
try { browser = await chromium.launch(); }
catch (e) {
  try { browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); }
  catch { console.log(`BOOT CHECK NOT RUN: Chromium could not start (${String(e?.message ?? e).split('\n')[0]}). This is not a pass.`); process.exit(2); }
}
/** Ty's sizes, as browser viewports: a 1440 × 900 screen and the Mac mini's displays, each less 130 px for the menu bar
 *  and the browser's tabs and toolbar; and 1440 × 900 itself (a window with no browser bars). */
const STAGE_SIZES = [['1440 × 900 screen', 1440, 770], ['1440 × 900 window', 1440, 900], ['1920 × 1080 screen', 1920, 950], ['2560 × 1440 screen', 2560, 1310]];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const problems = [];          // { where, what }
let where = 'launch';
page.on('pageerror', e => problems.push({ where, what: `uncaught: ${String(e?.message ?? e).split('\n')[0].slice(0, 300)}` }));
page.on('console', m => { if (m.type() === 'error' && /\bUncaught\b/.test(m.text())) problems.push({ where, what: `console: ${m.text().split('\n')[0].slice(0, 300)}` }); });

const shots = mkdtempSync(join(tmpdir(), 'locai-boot-check-'));
const visits = [];
const ANSWER_MS = 20_000;
class NoAnswer extends Error {}
/** A step that must finish while the page still answers; a page that does not answer for 20 s is a problem too. */
const answer = (p, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new NoAnswer(`the page did not answer for ${ANSWER_MS / 1000} s (${what})`)), ANSWER_MS))]);
async function check(label) {
  where = label;
  await page.waitForTimeout(SETTLE_MS);
  let crash = '';
  try { crash = await answer(page.evaluate((t) => { const el = [...document.querySelectorAll('.card-title')].find(e => e.textContent?.includes(t)); return el ? (el.closest('.card')?.textContent ?? t).replace(/\s+/g, ' ').slice(0, 300) : ''; }, CRASH_TEXT), 'reading the view'); }
  catch (e) { problems.push({ where: label, what: String(e?.message ?? e).split('\n')[0] }); }
  if (crash) problems.push({ where: label, what: `"${CRASH_TEXT}" panel: ${crash}` });
  const failed = problems.some(p => p.where === label);
  if (failed) await answer(page.screenshot({ path: join(shots, `${visits.length}.png`) }), 'screenshot').catch(() => undefined);
  visits.push({ label, ok: !failed });
  console.log(`${failed ? 'FAIL' : 'ok  '} ${label}`);
  /* A visit can open a sheet or a dialog (a locked provider's Connect sheet) that covers the bar: close it. */
  for (let i = 0; i < 2; i++) await answer(page.keyboard.press('Escape'), 'Escape').catch(() => undefined);
}
/** Start again from a fresh load, when something left on screen stops the next step. */
async function reload() { where = 'reload'; await page.goto(URL_, { waitUntil: 'load', timeout: 60_000 }); await page.waitForTimeout(SETTLE_MS); }
const texts = (sel) => answer(page.$$eval(sel, els => els.map(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)), `listing ${sel}`);
/* A DOM click, as a person's click lands: this is a boot check, not a layout test, so an orb or an animation over a
   button does not stop it (Playwright's pointer checks waited on those for ever in Hub › Test Lab). */
const clickText = (sel, text) => answer(page.evaluate(([s, t]) => {
  const el = [...document.querySelectorAll(s)].find(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim() === t);
  if (!el) return false; el.click(); return true;
}, [sel, text]), `opening ${text}`);

try {
  await page.goto(URL_, { waitUntil: 'load', timeout: 60_000 });
  /* v6.9 s4: the day's first open starts at First Light's black page, over TIA's stage; Escape (check presses it) goes in. */
  if (!(await page.waitForSelector('[data-first-light-gate]', { timeout: 30_000 }).then(() => true, () => false))) problems.push({ where: 'launch', what: 'First Light\'s page never appeared on a first open' });
  await check('launch');
  where = 'front door';
  const door = await answer(page.evaluate(() => ({ film: !!document.querySelector('.first-light'), page: document.querySelector('.app-shell')?.dataset.page, door: document.querySelector('.app-shell')?.dataset.frontDoor })), 'reading the front door');
  if (door.film || door.page !== 'tia-companion' || door.door !== 'on') problems.push({ where, what: `after First Light LocAI is not on TIA's stage with its sidebars away: ${JSON.stringify(door)}` });
  console.log(`${problems.some(p => p.where === where) ? 'FAIL' : 'ok  '} First Light, then TIA's stage`);
  const dests = await texts('.studio-dest');
  if (!dests.length) problems.push({ where: 'launch', what: 'no top-bar spaces were found (the app did not render its top bar)' });
  for (const dest of dests) {
    try { await clickText('.studio-dest', dest); }
    catch {
      try { await reload(); await clickText('.studio-dest', dest); }
      catch (e) { problems.push({ where: dest, what: `could not open: ${String(e?.message ?? e).split('\n')[0]}` }); continue; }
    }
    await check(dest);
    for (const item of await texts('.nav-item')) {
      try { if (!(await clickText('.nav-item', item))) continue; }
      catch { try { await reload(); await clickText('.studio-dest', dest); if (!(await clickText('.nav-item', item))) continue; } catch { continue; } }   // covered, or gone with the last click
      await check(`${dest} › ${item}`);
      if (dest === 'TIA' && /Companion$/.test(item)) {
        /* TIA's stage loads with her host (a lazy chunk): wait for it; none at all is a failure, not a pass. */
        const stage = await page.waitForSelector('.tai-panel[data-taui]', { state: 'attached', timeout: 30_000 }).then(() => true, () => false);
        if (!stage) { problems.push({ where: `${dest} › ${item}`, what: 'TIA\'s stage (.tai-panel[data-taui]) never appeared' }); continue; }
        /* v6.8.8.3 Gate B (item 6): the stage fits the window at Ty's sizes without a page scrollbar. Each size is a
           screen with the browser maximised (the viewport is the screen less the menu bar and the browser's own bars). */
        for (const [label, width, height] of STAGE_SIZES) {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(600);
          /* "Scrolls" = the stage's pane, or anything around it up to the document, can be scrolled by Ty: its content is
             taller than it and its overflow is auto or scroll. (Her rails and conversation scroll inside themselves.) */
          const m = await answer(page.evaluate(() => {
            const pane = document.querySelector('main.tl-workspace[data-tl-scroll]'), panel = document.querySelector('.tai-panel[data-taui]');
            if (!pane || !panel) return null;
            const scrollers = [];
            for (let el = pane; el; el = el.parentElement) {
              const o = getComputedStyle(el).overflowY, over = el.scrollHeight - el.clientHeight;
              if (over > 1 && (o === 'auto' || o === 'scroll' || el === document.documentElement)) scrollers.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).trim().split(/\s+/)[0] : ''} +${over}px`);
            }
            const r = panel.getBoundingClientRect();
            return { scrollers, pane: pane.clientHeight, panel: Math.round(r.height), below: Math.round(r.bottom - window.innerHeight) };
          }), `measuring the stage at ${label}`).catch(() => null);
          const ok = !!m && m.scrollers.length === 0 && m.below <= 0 && m.panel > 0;
          console.log(`${ok ? 'ok  ' : 'FAIL'} ${dest} › ${item} · stage at ${label} (${width}×${height}): ${m ? `pane ${m.pane}px, stage ${m.panel}px, ${m.scrollers.length ? `scrolls: ${m.scrollers.join(', ')}` : 'no scrollbar'}` : 'not measured'}`);
          if (!ok) problems.push({ where: `${dest} › ${item}`, what: m ? `the stage does not fit at ${label} (${width}×${height}): ${m.scrollers.length ? `scrolls (${m.scrollers.join(', ')})` : `ends ${m.below}px below the window`}` : `the stage could not be measured at ${label}` });
        }
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      if (dest === 'TIA' && /Abilities$/.test(item)) {
        /* v6.8.8.3 RESUME_AFTER_G2 G2b item 7 [T]: on every ability card the toggle (and its status chip) sits on the title
           line; a long title wraps inside its own column. Measured at 1,440 and 1,100 px: each control's top is above the
           bottom of the title's first line. */
        await page.waitForSelector('.tai-capabilities-workspace .ui-card', { state: 'attached', timeout: 15_000 }).catch(() => undefined);
        for (const width of [1440, 1100]) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForTimeout(500);
          const m = await answer(page.evaluate(() => { const cards = [...document.querySelectorAll('.tai-capabilities-workspace .ui-card')]; return { n: cards.length, below: cards.flatMap(card => {
            const title = card.querySelector('.ui-card-head > .ui-card-title'), head = card.querySelector('.ui-card-head');
            if (!title || !head) return [];
            const t = title.getBoundingClientRect(), line = parseFloat(getComputedStyle(title).lineHeight) || 20;
            return [...head.children].filter(el => el !== title).filter(el => el.getBoundingClientRect().top >= t.top + line)
              .map(() => (title.textContent ?? '').trim().slice(0, 40));
          }) }; }), `measuring Abilities at ${width}px`).catch(() => null);
          const ok = !!m && m.n > 0 && m.below.length === 0;
          console.log(`${ok ? 'ok  ' : 'FAIL'} ${dest} › ${item} · toggles on the title line at ${width}px (${m?.n ?? 0} cards)${m?.below.length ? `: below in ${m.below.join(', ')}` : ''}`);
          if (!ok) problems.push({ where: `${dest} › ${item}`, what: !m || !m.n ? `no ability cards to measure at ${width}px` : `at ${width}px a toggle or status sits below its title in: ${m.below.join(', ')}` });
        }
        await page.setViewportSize({ width: 1440, height: 900 });
      }
    }
  }
} catch (e) {
  problems.push({ where, what: `the check itself stopped: ${String(e?.message ?? e).split('\n')[0]}` });
} finally {
  await browser.close().catch(() => undefined);
  stopServer();
}

const failedVisits = visits.filter(v => !v.ok).length;
console.log(`\n${visits.length} views visited, ${failedVisits} failed, ${problems.length} problem${problems.length === 1 ? '' : 's'}.`);
for (const p of problems) console.log(`  ${p.where}: ${p.what}`);
if (problems.length) { console.log(`Screenshots of failing views: ${shots}`); console.log('BOOT CHECK FAIL'); process.exit(1); }
console.log('BOOT CHECK PASS');
process.exit(0);
