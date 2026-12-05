#!/usr/bin/env node
// ── hub-entry-measure.mjs (v6.8.8.5 session 5, Gate X1) — how long the Hub takes to open on a populated store ───────────
// Issue #53: Ty reports a lag spike on entering the Hub ("all the wallets saturating on initial navigation"). This measures
// it, and changes nothing in the app. It:
//   1. builds the app with source maps (unless --no-build), into a folder of its own;
//   2. serves the build from a small local server that also stands in for the launcher: a request that asks the launcher
//      to wait (`wait=N`, and the capture shield's 25 s poll) is held open for that long, as the real launcher holds it,
//      so the browser's six connections per host are really used; every other launcher path answers 503 at once;
//   3. writes a MADE-UP store of Ty's shape into the browser's IndexedDB (no data of his: ids, names and text are
//      generated): active and recent jobs plus archived ones, their job and role wallets with settled requests, and
//      Ledger rows. Sizes are arguments; the default is about 275 MB of job records, as recorded on 11-19;
//   4. opens the app in Chromium three ways, each in a fresh browser process on the same saved store:
//        cold-direct  — the app starts on the Hub;
//        cold-click   — the app starts on Projects, settles, and the Hub's tab is pressed (Ty's case);
//        warm-click   — from that same page, away to Projects and back to the Hub;
//      and for each records: time to the first usable Hub screen (the "Loading your jobs…" line gone and the Hub's main
//      area shown), long tasks (count, total, longest) until then and in the 3 s after, the wallets in the store, the
//      launcher requests held open at that moment and the most held at once, and a CPU profile of the main thread mapped
//      back to the source through the build's source maps (which functions blocked it).
// Output: one JSON document on stdout after the line `HUB ENTRY MEASUREMENT`, and with --out a file. Needs Playwright and
// Chromium (NOT RUN, exit 2, without them). No provider key, no network beyond localhost, no paid call.
//
//   node scripts/hub-entry-measure.mjs [--no-build] [--settle-ms 5000] [--jobs-mb 275] [--active 20] [--archived 40] [--ledger 8000] [--out file]

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const arg = (f, d) => { const i = argv.indexOf(f); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const JOBS_MB = Number(arg('--jobs-mb', '275'));
const ACTIVE = Number(arg('--active', '20'));
const ARCHIVED = Number(arg('--archived', '40'));
const LEDGER_ROWS = Number(arg('--ledger', '8000'));
const OUT = arg('--out', '');
const require = createRequire(import.meta.url);

let chromium;
try { ({ chromium } = require('playwright')); }
catch { console.log('HUB ENTRY MEASUREMENT NOT RUN: Playwright is not installed here. This is not a pass.'); process.exit(2); }
let traceMapping;
try { traceMapping = require('@jridgewell/trace-mapping'); } catch { traceMapping = null; }

const work = mkdtempSync(join(tmpdir(), 'locai-hub-entry-'));
const DIST = has('--no-build') && existsSync(join(ROOT, 'dist-measure', 'index.html')) ? join(ROOT, 'dist-measure') : join(work, 'dist');
if (!has('--no-build') || DIST !== join(ROOT, 'dist-measure')) {
  console.log('Building with source maps…');
  const vite = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const b = spawnSync(process.execPath, ['scripts/with-app-env.mjs', process.execPath, vite, 'build', '--sourcemap', '--outDir', DIST, '--emptyOutDir'], { cwd: ROOT, stdio: 'inherit' });
  if (b.status !== 0) { console.log('HUB ENTRY MEASUREMENT FAIL: the build failed.'); process.exit(1); }
}

// ── The server: the build, a blank seeding page, and a stand-in launcher that holds what the real one holds ──────────────
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.map': 'application/json', '.wasm': 'application/wasm' };
const held = new Map(); // path → open count
let heldNow = 0, heldMost = 0;
const asked = new Map(); // launcher path → requests
const heldLog = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__seed') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><title>seed</title>'); return; }
  if (url.pathname.startsWith('/launcher/')) {
    const path = url.pathname.replace(/\/[0-9a-f-]{8,}(?=\/|$)/g, '/:id');
    asked.set(path, (asked.get(path) ?? 0) + 1);
    const wait = url.searchParams.has('wait') ? Number(url.searchParams.get('wait')) : /gallery-shield\/poll$/.test(url.pathname) ? 25_000 : 0;
    if (wait > 0) {
      heldNow++; heldMost = Math.max(heldMost, heldNow); held.set(path, (held.get(path) ?? 0) + 1); heldLog.push({ at: Date.now(), path, open: true });
      let done = false;
      const finish = () => { if (done) return; done = true; heldNow--; held.set(path, held.get(path) - 1); heldLog.push({ at: Date.now(), path, open: false }); };
      const t = setTimeout(() => { finish(); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); }, Math.min(wait, 30_000));
      req.on('close', () => { clearTimeout(t); finish(); });
      return;
    }
    res.writeHead(503, { 'content-type': 'application/json' }); res.end('{"error":"no launcher in this measurement"}'); return;
  }
  let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const heldOpen = () => Object.fromEntries([...held].filter(([, n]) => n > 0));

// ── The made-up store ───────────────────────────────────────────────────────────────────────────────────────────────────
/* Deterministic filler, so two runs write the same bytes. */
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const WORDS = 'the plan reads the record and writes one test for each model price limit context check wallet ledger draft branch commit receipt'.split(' ');
const prose = (chars) => { let s = ''; while (s.length < chars) s += WORDS[Math.floor(rnd() * WORDS.length)] + ' '; return s.slice(0, chars); };
const T0 = Date.UTC(2026, 10, 1); // a fixed date: nothing here depends on today
const PROVIDERS = [['anthropic', 'claude-opus-5-5'], ['openai', 'gpt-6.1-sol'], ['gemini', 'gemini-3.8-flash'], ['xai', 'grok-4.7']];
function makeJob(i, archived) {
  const id = `job_seed${String(i).padStart(4, '0')}`;
  const at = T0 + i * 3_600_000;
  const roles = ['lead', 'writer', 'checker'].map((kind, r) => ({ id: `r_${id}_${r}`, name: kind === 'lead' ? 'Lead' : kind === 'writer' ? 'Implementer' : 'Checker', icon: '•', kind,
    provider: PROVIDERS[r][0], model: PROVIDERS[r][1], ceilingUsd: 4, canWrite: kind === 'writer', tools: {}, brief: prose(400) }));
  const tasks = Array.from({ length: 6 }, (_, t) => ({ id: `t_${id}_${t}`, title: `Task ${t + 1}: ${prose(40)}`, detail: prose(600), roleId: roles[1].id, status: 'done', order: t, dependsOn: [], attempts: 1 + (t % 3),
    spendUsd: 0.3 + rnd(), estimateUsd: 0.4, finalOutcome: 'verified', note: prose(200), result: prose(4000), producedFiles: [`src/utils/seed${t}.ts`],
    toolLog: Array.from({ length: 60 }, (_, k) => ({ name: k % 3 ? 'workspace_read' : 'workspace_write', ok: true, at: at + k * 1000, args: prose(900) })),
    writerTurns: Array.from({ length: 4 }, (_, k) => ({ at: at + k * 60_000, tools: ['workspace_read', 'workspace_write'], grant: null, stagedCommit: null, changedFiles: 2 })),
    startedAt: at, finishedAt: at + 600_000 }));
  const job = { id, name: `Seed job ${i}`, projectId: '', goal: prose(800), roles, tasks, status: archived || i % 4 === 0 ? 'done' : 'stopped',
    settings: { jobCeilingUsd: 8 }, spendByRole: Object.fromEntries(roles.map(r => [r.id, 1.1])), totalUsd: 3.3, estimate: { plan: 0.2, job: 2.4 },
    log: Array.from({ length: 300 }, (_, k) => ({ at: at + k * 2000, kind: 'info', text: prose(220), taskId: tasks[k % 6].id })),
    events: Array.from({ length: 400 }, (_, k) => ({ at: at + k * 1500, type: 'task.started', taskId: tasks[k % 6].id, reason: prose(40) })),
    createdAt: at, updatedAt: at + 900_000, startedAt: at, finishedAt: at + 900_000, consentAt: at,
    ...(archived ? { archivedAt: at + 1_000_000 } : {}) };
  return job;
}
function padTo(job, bytes) {
  const now = JSON.stringify(job).length;
  if (now < bytes) job.tasks[0].result += prose(bytes - now);
  return job;
}
const wallet = (id, ceilingUsd, n) => ({ schema: 1, id, version: n, ceilingUsd, migratedKnownUsd: 0, migrationId: 'retained',
  requests: Object.fromEntries(Array.from({ length: n }, (_, k) => {
    const rid = `${id}-req-${k}`; const [provider, model] = PROVIDERS[k % PROVIDERS.length];
    return [rid, { id: rid, actionId: `hub-${id}`, stage: 'execution', provider, model, state: 'settled', reservedUsd: 0, knownUsd: 0.011, createdAt: T0 + k * 1000, updatedAt: T0 + k * 1000 + 500, taskClass: 'writer', operation: 'turn' }];
  })) });

const jobCount = ACTIVE + ARCHIVED;
const perJob = Math.max(20_000, Math.floor(JOBS_MB * 1_000_000 / jobCount));
const seedPlan = { jobs: jobCount, active: ACTIVE, archived: ARCHIVED, bytesPerJob: perJob, ledgerRows: LEDGER_ROWS, walletsPerJob: 4 };

async function seedStore(page) {
  await page.goto(`${ORIGIN}/__seed`);
  await page.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('grok-studio', 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('images')) r.result.createObjectStore('images'); }; r.onsuccess = () => { r.result.close(); res(); }; r.onerror = () => rej(r.error); }));
  const put = (entries) => page.evaluate((entries) => new Promise((res, rej) => {
    const r = indexedDB.open('grok-studio', 1);
    r.onsuccess = () => { const db = r.result; const tx = db.transaction('images', 'readwrite'); const st = tx.objectStore('images'); for (const [k, v] of entries) st.put(v, k); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); };
    r.onerror = () => rej(r.error);
  }), entries);
  const ids = [];
  let bytes = 0;
  for (let i = 0; i < jobCount; i++) {
    const job = padTo(makeJob(i, i >= ACTIVE), perJob);
    ids.push(job.id);
    const text = JSON.stringify(job); bytes += text.length;
    const entries = [[`hub:job:${job.id}`, text], [`budget:hub:${job.id}:job`, JSON.stringify(wallet(`hub:${job.id}:job`, 8, 180))],
      ...job.roles.map(r => [`budget:hub:${job.id}:role:${r.id}`, JSON.stringify(wallet(`hub:${job.id}:role:${r.id}`, r.ceilingUsd, 60))])];
    await put(entries);
  }
  await put([['hub:jobs:index', JSON.stringify({ v: 1, ids })]]);
  for (let k = 0; k < LEDGER_ROWS; k += 1000) {
    await put(Array.from({ length: Math.min(1000, LEDGER_ROWS - k) }, (_, j) => { const n = k + j; const [provider, model] = PROVIDERS[n % 4];
      return [`ledger:seed-${n}`, JSON.stringify({ id: `seed-${n}`, at: T0 + n * 60_000, space: 'hub', provider, model, usd: 0.011, inputTokens: 4000, outputTokens: 600, jobId: ids[n % ids.length] })]; }));
  }
  return { jobRecordBytes: bytes };
}

// ── In the page: when the Hub became usable, and the long tasks around it ──────────────────────────────────────────────────
const PROBE = () => {
  const w = window;
  w.__m = { longTasks: [], loadingSeen: null, usableAt: null, missionAt: null, entryAt: null };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) w.__m.longTasks.push({ start: e.startTime, ms: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch { /* no long-task timing */ }
  /* Every IndexedDB transaction the page opens: its mode, what it read or wrote first (a key prefix, never a value), when
     it was opened and when it completed. Measurement only: the app's own calls are passed through unchanged. */
  w.__m.idb = [];
  const prefix = (k) => { const t = k instanceof IDBKeyRange ? String(k.lower) : String(k); return t.replace(/[:_-][^:]*$/, ':').slice(0, 40); };
  const tx0 = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function (...a) {
    const tx = tx0.apply(this, a); const rec = { mode: a[1] ?? 'readonly', at: performance.now(), ops: 0, first: '' };
    if (w.__m.idb.length < 20000) w.__m.idb.push(rec);
    tx.__rec = rec; tx.addEventListener('complete', () => { rec.doneAt = performance.now(); }); tx.addEventListener('abort', () => { rec.doneAt = performance.now(); rec.aborted = true; });
    return tx;
  };
  for (const op of ['get', 'getAll', 'getAllKeys', 'put', 'delete', 'openCursor', 'count']) {
    const f = IDBObjectStore.prototype[op];
    if (!f) continue;
    IDBObjectStore.prototype[op] = function (...a) { const rec = this.transaction.__rec; if (rec) { rec.ops++; if (!rec.first) rec.first = `${op} ${a[0] === undefined ? '(all)' : prefix(a[op === 'put' ? 1 : 0] ?? a[0])}`; } return f.apply(this, a); };
  }
  const look = () => {
    const loading = document.querySelector('[data-hub-loading]');
    if (loading && w.__m.loadingSeen == null) w.__m.loadingSeen = performance.now();
    if (!loading && document.querySelector('.hub-main') && w.__m.usableAt == null && w.__m.entryAt != null) w.__m.usableAt = performance.now();
    if (document.querySelector('[data-mission-navigation]') && w.__m.missionAt == null && w.__m.entryAt != null) w.__m.missionAt = performance.now();
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true });
};

function mapProfile(profile) {
  const maps = new Map();
  const tracer = (url) => {
    if (!traceMapping || !url.startsWith(ORIGIN)) return null;
    if (maps.has(url)) return maps.get(url);
    const file = join(DIST, new URL(url).pathname) + '.map';
    const t = existsSync(file) ? new traceMapping.TraceMap(readFileSync(file, 'utf8')) : null;
    maps.set(url, t); return t;
  };
  const self = new Map();
  const dt = new Map();
  profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) ?? 0) + (profile.timeDeltas[i + 1] ?? 0)));
  for (const node of profile.nodes) {
    const us = dt.get(node.id) ?? 0; if (!us) continue;
    const cf = node.callFrame;
    let where = cf.url ? cf.url.replace(ORIGIN, '') : `(${cf.functionName || 'native'})`;
    let fn = cf.functionName || '(anonymous)';
    const t = cf.url ? tracer(cf.url) : null;
    if (t && cf.lineNumber >= 0) {
      const o = traceMapping.originalPositionFor(t, { line: cf.lineNumber + 1, column: Math.max(0, cf.columnNumber) });
      if (o.source) { where = `${o.source.replace(/^(\.\.\/)+/, '')}:${o.line}`; if (o.name) fn = o.name; }
    }
    const key = `${fn} @ ${where}`;
    self.set(key, (self.get(key) ?? 0) + us);
  }
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, us]) => ({ at: k, selfMs: Math.round(us / 100) / 10 }));
  const byFile = new Map();
  for (const [k, us] of self) { const f = k.split(' @ ')[1].replace(/:\d+$/, ''); byFile.set(f, (byFile.get(f) ?? 0) + us); }
  return { top, byFile: [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([f, us]) => ({ file: f, selfMs: Math.round(us / 100) / 10 })), totalMs: Math.round([...self.values()].reduce((a, b) => a + b, 0) / 1000) };
}

async function countWallets(page) {
  return page.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('grok-studio', 1);
    r.onsuccess = () => { const tx = r.result.transaction('images'); const q = tx.objectStore('images').getAllKeys(IDBKeyRange.bound('budget:hub:', 'budget:hub:￿'));
      q.onsuccess = () => { const keys = q.result; const v = tx.objectStore('images').getAll(IDBKeyRange.bound('budget:hub:', 'budget:hub:￿'));
        v.onsuccess = () => { const versions = v.result.map(x => { try { return JSON.parse(x).version; } catch { return -1; } }); r.result.close(); res({ wallets: keys.length, versionSum: versions.reduce((a, b) => a + b, 0) }); }; }; };
    r.onerror = () => res({ wallets: -1, versionSum: -1 });
  }));
}

async function waitUsable(page, limitMs = 180_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < limitMs) {
    const m = await page.evaluate(() => window.__m && window.__m.usableAt);
    if (m != null) return true;
    await page.waitForTimeout(25);
  }
  return false;
}

async function scenario(userDir, name, start) {
  const context = await chromium.launchPersistentContext(userDir, { viewport: { width: 1440, height: 900 }, ...(process.env.LOCAI_PW_EXECUTABLE ? { executablePath: process.env.LOCAI_PW_EXECUTABLE } : {}) });
  const page = context.pages()[0] ?? await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));
  await page.addInitScript(PROBE);
  await page.addInitScript((nav) => { try { sessionStorage.setItem('locai-navigation-v1', JSON.stringify(nav)); } catch { /* no storage */ } if (nav.page === 'hub' && window.__m) window.__m.entryAt = 0; }, start === 'hub' ? { page: 'hub', space: 'hub', welcome: false } : { page: 'projects', space: 'projects', welcome: false });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  const before = await (async () => { const p2 = await context.newPage(); await p2.goto(`${ORIGIN}/__seed`); const w = await countWallets(p2); await p2.close(); return w; })();
  const out = { scenario: name, usableMs: null, jobViewMs: null, longTasks: {}, profile: null, launcherHeldAtUsable: {}, launcherHeldMostAtOnce: 0, wallets: before.wallets, walletsRewritten: false, errors };
  const measureEntry = async (enter, label) => {
    heldMost = heldNow;
    await cdp.send('Profiler.start');
    const t = await enter();
    const ok = await waitUsable(page);
    const heldAtUsable = heldOpen();
    const prof = (await cdp.send('Profiler.stop')).profile;
    await page.waitForTimeout(3000);
    const m = await page.evaluate(() => window.__m);
    const from = m.entryAt ?? t;
    const lt = m.longTasks.filter(x => x.start >= from);
    const until = lt.filter(x => m.usableAt != null && x.start < m.usableAt), after = lt.filter(x => m.usableAt != null && x.start >= m.usableAt && x.start < m.usableAt + 3000);
    const sum = (xs) => Math.round(xs.reduce((a, b) => a + b.ms, 0));
    /* The IndexedDB transactions between the entry and the usable screen: grouped by what they touched first. */
    const end = m.usableAt ?? Infinity;
    const txs = (m.idb ?? []).filter(x => x.at >= from && x.at < end);
    const groups = new Map();
    for (const x of txs) { const g = groups.get(`${x.mode} ${x.first}`) ?? { n: 0, waitAndRunMs: 0, firstAtMs: Infinity, lastDoneMs: 0, ops: 0 }; g.n++; g.ops += x.ops; g.waitAndRunMs += (x.doneAt ?? end) - x.at; g.firstAtMs = Math.min(g.firstAtMs, x.at - from); g.lastDoneMs = Math.max(g.lastDoneMs, (x.doneAt ?? end) - from); groups.set(`${x.mode} ${x.first}`, g); }
    const idb = [...groups].map(([k, g]) => ({ what: k, transactions: g.n, ops: g.ops, openedAtMs: Math.round(g.firstAtMs), lastDoneAtMs: Math.round(g.lastDoneMs), summedMs: Math.round(g.waitAndRunMs) })).sort((a, b) => b.summedMs - a.summedMs).slice(0, 20);
    return { label, idb, usable: ok, usableMs: ok ? Math.round(m.usableAt - from) : null, jobViewMs: m.missionAt != null ? Math.round(m.missionAt - from) : null,
      longTasks: { untilUsable: { count: until.length, totalMs: sum(until), longestMs: Math.round(Math.max(0, ...until.map(x => x.ms))) }, threeSecondsAfter: { count: after.length, totalMs: sum(after), longestMs: Math.round(Math.max(0, ...after.map(x => x.ms))) } },
      profile: mapProfile(prof), launcherHeldAtUsable: heldAtUsable, launcherHeldMostAtOnce: heldMost };
  };
  const results = [];
  if (start === 'hub') {
    /* Same-origin first, so the profiler is attached to the renderer the app loads in. Time counts from the navigation. */
    await page.goto(`${ORIGIN}/__seed`);
    results.push(await measureEntry(async () => { await page.goto(ORIGIN, { waitUntil: 'commit' }); return 0; }, name));
  } else {
    await page.goto(ORIGIN);
    await page.waitForSelector('.studio-dest', { timeout: 60_000 });
    await page.waitForTimeout(Number(arg('--settle-ms', '5000'))); // the app settles on Projects first, as when Ty opens LocAI and then goes to the Hub
    const press = async () => {
      const t = await page.evaluate(() => { window.__m.usableAt = null; window.__m.missionAt = null; window.__m.entryAt = performance.now(); return window.__m.entryAt; });
      await page.locator('button.studio-dest', { hasText: 'Hub' }).first().click();
      return t;
    };
    results.push(await measureEntry(press, name));
    if (name === 'cold-click') {
      await page.locator('button.studio-dest', { hasText: 'Projects' }).first().click();
      await page.waitForTimeout(3000);
      results.push(await measureEntry(press, 'warm-click'));
    }
  }
  const after = await countWallets(page);
  for (const r of results) { r.wallets = after.wallets; r.walletsRewritten = after.versionSum !== before.versionSum; r.errors = errors; }
  await context.close();
  return results;
}

/* The same reads the Hub's start makes, timed one by one in a fresh browser process, outside the app: all job records in
   one transaction (hubJobStore loadStoredJobs), parsing each, every wallet in groups of 32 one after another
   (ensureJobsLoaded → hydrateBudgets), and the Ledger's cursor over every row (readLedgerHotTail). */
async function components(userDir) {
  const context = await chromium.launchPersistentContext(userDir, { ...(process.env.LOCAI_PW_EXECUTABLE ? { executablePath: process.env.LOCAI_PW_EXECUTABLE } : {}) });
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(`${ORIGIN}/__seed`);
  const r = await page.evaluate(async () => {
    const db = await new Promise((res, rej) => { const q = indexedDB.open('grok-studio', 1); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const req = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const longest = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) longest.push(e.duration); }).observe({ type: 'longtask' }); } catch { /* none */ }
    const t0 = performance.now();
    const st = db.transaction('images').objectStore('images');
    const range = IDBKeyRange.bound('hub:job:', 'hub:job:\uffff');
    const [keys, values] = await Promise.all([req(st.getAllKeys(range)), req(st.getAll(range))]);
    const t1 = performance.now();
    let bytes = 0; for (const v of values) { bytes += String(v).length; JSON.parse(String(v)); }
    const t2 = performance.now();
    const wkeys = await req(db.transaction('images').objectStore('images').getAllKeys(IDBKeyRange.bound('budget:hub:', 'budget:hub:\uffff')));
    for (let i = 0; i < wkeys.length; i += 32) {
      const s2 = db.transaction('images').objectStore('images');
      const vals = await Promise.all(wkeys.slice(i, i + 32).map(k => req(s2.get(k))));
      for (const v of vals) { JSON.parse(String(v)); JSON.parse(String(v)); }
    }
    const t3 = performance.now();
    let rows = 0;
    await new Promise((res, rej) => { const c = db.transaction('images').objectStore('images').openCursor(IDBKeyRange.bound('ledger:', 'ledger:\uffff')); c.onsuccess = () => { const cur = c.result; if (!cur) return res(); rows++; JSON.parse(String(cur.value)); cur.continue(); }; c.onerror = () => rej(c.error); });
    const t4 = performance.now();
    await new Promise(r => setTimeout(r, 200));
    db.close();
    return { jobRecords: { count: keys.length, mb: Math.round(bytes / 1e5) / 10, readMs: Math.round(t1 - t0), parseMs: Math.round(t2 - t1) },
      wallets: { count: wkeys.length, groupsOf32: Math.ceil(wkeys.length / 32), readAndDecodeMs: Math.round(t3 - t2) },
      ledger: { rows, cursorMs: Math.round(t4 - t3) }, longTasks: { count: longest.length, longestMs: Math.round(Math.max(0, ...longest)), totalMs: Math.round(longest.reduce((a, b) => a + b, 0)) } };
  });
  await context.close();
  return r;
}

const userDir = mkdtempSync(join(tmpdir(), 'locai-hub-profile-'));
const report = { kind: 'locai-hub-entry-measurement', at: new Date().toISOString(), node: process.version, platform: `${process.platform}-${process.arch}`, chromium: chromium.executablePath?.() ?? null,
  store: { ...seedPlan }, walletRefs: jobCount * 4, walletGroupsOf32: Math.ceil(jobCount * 4 / 32), sourceMapped: !!traceMapping, runs: [], launcherAsked: {} };
try {
  {
    const ctx = await chromium.launchPersistentContext(userDir, { ...(process.env.LOCAI_PW_EXECUTABLE ? { executablePath: process.env.LOCAI_PW_EXECUTABLE } : {}) });
    const p = ctx.pages()[0] ?? await ctx.newPage();
    console.log(`Writing the made-up store: ${jobCount} jobs (${ACTIVE} active and recent, ${ARCHIVED} archived), about ${JOBS_MB} MB of job records, ${jobCount * 4} wallets, ${LEDGER_ROWS} Ledger rows…`);
    Object.assign(report.store, await seedStore(p));
    await ctx.close();
  }
  /* The first load after writing the store settles it (a wallet whose stored ceiling differs is rewritten once, Ledger
     projections are flushed): reported, then not counted as an entry Ty makes every day. */
  report.runs.push({ ...(await scenario(userDir, 'first-load-after-seeding', 'hub'))[0], note: 'settles the made-up store; not an everyday entry' });
  report.components = await components(userDir);
  report.runs.push(...await scenario(userDir, 'cold-direct', 'hub'));
  report.runs.push(...await scenario(userDir, 'cold-click', 'projects'));
  report.launcherAsked = Object.fromEntries(asked);
} finally {
  server.close();
  try { rmSync(userDir, { recursive: true, force: true }); } catch { /* left in the temp folder */ }
  if (DIST.startsWith(work)) try { rmSync(work, { recursive: true, force: true }); } catch { /* left in the temp folder */ }
}
const text = JSON.stringify(report, null, 1);
console.log('HUB ENTRY MEASUREMENT');
console.log(text);
if (OUT) writeFileSync(OUT, text);
const failed = report.runs.filter(r => !r.usable);
process.exit(failed.length ? 1 : 0);
