// Gate A/B/C real-browser harness (Playwright Chromium, Vite dev server). FIXTURE DATA ONLY — not the owner's IndexedDB.
const {chromium}=await import(process.env.LOCAI_PLAYWRIGHT_MODULE || '/workspace/.locai-review-tools/node_modules/playwright/index.mjs');
export const BASE = process.env.LOCAI_AUDIT_BASE_URL || 'http://127.0.0.1:5174/';
export async function open({ w = 1920, h = 1080, pinned = '1', page = 'hub', theme = 'dark', seed = true, tasks = 6 } = {}) {
  const browser = await chromium.launch({ executablePath: process.env.LOCAI_CHROMIUM_EXECUTABLE || '/usr/bin/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: theme });
  await ctx.addInitScript(`sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'${page}',space:'${page.startsWith('hub')?'hub':page}',welcome:false}));localStorage.setItem('locai-rail-pinned','${pinned}');`);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => console.error('[pageerror]', String(e).slice(0, 300)));
  await pg.goto(BASE, { waitUntil: 'load', timeout: 120000 });
  if (seed && page === 'hub') {
    await pg.waitForSelector('.hub', { timeout: 120000 });
    await pg.evaluate(async (n) => {
      const hub = await import('/src/utils/hub.ts');
      const ia = await import('/src/utils/interactiveArtifact.ts');
      await hub.ensureJobsLoaded();
      const j = hub.newJob('FIXTURE · Tesseract Instrument Mini', 'Build a small offline Tesseract visualization (FIXTURE — not the owner record).', 'native offline', { output: 'job' });
      j.status = 'stopped';
      j.roles = [{ id: 'worker', name: 'Builder', kind: 'worker', provider: 'gpt', model: 'gpt-6.1-sol', ceilingUsd: 0, tools: [] }];
      const base = { roleId: 'worker', createdBy: 'you', spendUsd: 0.05 };
      j.tasks = [{ ...base, id: 'root', title: 'Build Tesseract app', detail: 'Build native artifact', status: 'blocked', verification: 'failed', failureClass: 'verification', note: 'Repair ceiling reached (2/2)', dependsOn: [], order: 0, artifactExpectation: 'interactive-web',
        checkResults: [{ kind: 'interactive-web', passed: true, detail: 'Native file checks passed' }, { kind: 'acceptance', passed: false, target: 'ac2', detail: 'ac2 FAIL: step 2: observed state differs from approved expectation' }] }];
      for (let i = 1; i < n; i++) j.tasks.push({ ...base, id: 't' + i, title: 'Downstream step ' + i, detail: 'Fixture step ' + i, status: 'todo', dependsOn: [i === 1 ? 'root' : 't' + (i - 1)], order: i });
      const files = ['index.html', 'style.css', 'app.js'];
      const manifest = { ...ia.defaultManifest('Build Tesseract app', files, 'index.html', 3), contentHash: '3526af11' };
      j.artifacts = [{ id: 'artifact', kind: 'hub-job', ref: 'interactive-web:/artifact', title: 'Build Tesseract app', createdAt: 1, lineage: { jobId: j.id, taskId: 'root' }, note: ia.stampArtifactNote(ia.encodeManifestNote('', manifest), 'fail', 'candidate') }];
      hub.setJobs([j]);
    }, tasks);
    await pg.waitForTimeout(600);
    await pg.waitForSelector('.hub-main', { timeout: 120000 });
    await pg.evaluate(() => { const el = [...document.querySelectorAll('.hub-job')].find(e => /FIXTURE/.test(e.textContent || '')); el?.click(); });
    await pg.waitForTimeout(1500);
  } else await pg.waitForTimeout(4000);
  return { browser, pg };
}
export const CHAIN = `() => {
  const sels = ['main.app-main, .app-main, main', '[data-workspace-root=hub]', '.hub-main', '[data-job-sticky-header]', '[data-context-chips]', '.hub-board', '#hub-plan-flow', '.hub-jobs', '.srail-zone'];
  const row = el => { if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { cls: (el.className && el.className.baseVal === undefined ? el.className : '').toString().slice(0, 60), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), clientH: el.clientHeight, scrollH: el.scrollHeight, overflowY: cs.overflowY, display: cs.display, flex: cs.flex, minH: cs.minHeight, height: cs.height, pos: cs.position }; };
  const out = { viewport: { w: innerWidth, h: innerHeight }, docScrollH: document.documentElement.scrollHeight, bodyScrollH: document.body.scrollHeight };
  for (const s of sels) out[s] = row(document.querySelector(s));
  // ancestor chain from .hub-main to <html>
  const anc = []; let e = document.querySelector('.hub-main'); while (e) { anc.push(row(e) && { tag: e.tagName.toLowerCase(), ...row(e) }); e = e.parentElement; } out.ancestors = anc;
  const main = document.querySelector('.hub-main'); if (main) { const kids = [...main.children].map(c => ({ cls: String(c.className).slice(0, 50), ...row(c) })); out.mainChildren = kids;
    const last = main.lastElementChild?.getBoundingClientRect(); out.unusedBelowLastChild = last ? Math.round(main.getBoundingClientRect().bottom - last.bottom) : null; out.viewportBelowMain = Math.round(innerHeight - main.getBoundingClientRect().bottom); }
  return out; }`;
