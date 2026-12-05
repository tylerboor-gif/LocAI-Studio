// v6.8.8.5 session 5 (Gate X5, X1): real-browser checks on the CI VM, on a push that changed what they cover. The step's
// `browser` names which:
//   ownership  — scripts/hub-ownership-browser.test.mjs (the job lease's Web Lock in two real Chromium pages), when the lock
//                or what it is built on changed;
//   hub-entry  — scripts/hub-entry-measure.mjs (how long the Hub takes to open on a made-up store of Ty's shape), when the
//                measurement changed. It measures; it fails only when the Hub never became usable.
// The VM had no Playwright, so the ownership test reported SKIPPED there. The cheapest way on: the first run that needs it
// installs a pinned Playwright and its headless Chromium shell into the runner's home folder (~/.locai-playwright, outside
// the repository and the lock file), and later runs reuse it. Nothing is installed when the files did not change. If it
// cannot be installed (no network to the browser download, no disk), the step says NOT RUN with the reason: never a pass.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { quickLaneBase } from './ci-quick-lane.mjs';

export const PLAYWRIGHT_VERSION = '1.63.0';
export const BROWSER_PATHS = {
  ownership: ['src/utils/hubOwnership.ts', 'src/utils/idb.ts', 'src/utils/steadyTimer.ts', 'scripts/hub-ownership-browser.test.mjs', 'scripts/probe/probes/ci-browser.mjs'],
  'hub-entry': ['scripts/hub-entry-measure.mjs', 'scripts/probe/probes/ci-browser.mjs'],
};

/** Did this push change the files a browser check covers? The same base as the quick lane and the native simulations;
 *  when no base can be read the answer is yes (an unknown diff runs the check rather than skipping it). */
export function browserChanged(root, which, env = process.env, git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' })) {
  const base = quickLaneBase(env, root);
  const ref = base?.sha ?? 'origin/main';
  const from = base ? (base.from === 'green' ? 'last green run' : 'push before') : 'origin/main';
  const r = git(['diff', '--name-only', ref, 'HEAD', '--', ...BROWSER_PATHS[which]]);
  if (r.status !== 0) return { changed: true, base: `${from} (unreadable)`, files: [] };
  const files = String(r.stdout ?? '').split('\n').filter(Boolean);
  return { changed: files.length > 0, base: base ? `${from} ${ref.slice(0, 8)}` : from, files };
}

/** Playwright for the check: the repository's own if it has one, else the pinned copy in the runner's home folder,
 *  installed once. Returns the folder to put on NODE_PATH, or why it is not there. */
export function ensurePlaywright(root, { home = homedir(), exec = spawnSync, event = () => {} } = {}) {
  if (existsSync(join(root, 'node_modules', 'playwright', 'package.json'))) return { ok: true, nodePath: join(root, 'node_modules'), installed: false };
  const dir = join(home, '.locai-playwright');
  const mod = join(dir, 'node_modules', 'playwright');
  const marker = join(dir, `chromium-${PLAYWRIGHT_VERSION}.ok`);
  if (existsSync(join(mod, 'package.json')) && existsSync(marker)) return { ok: true, nodePath: join(dir, 'node_modules'), installed: false };
  mkdirSync(dir, { recursive: true });
  event(`installing Playwright ${PLAYWRIGHT_VERSION} and its headless Chromium into ${dir} (once)`);
  const npm = exec(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-save', '--no-audit', '--no-fund', '--prefix', dir, `playwright@${PLAYWRIGHT_VERSION}`], { encoding: 'utf8' });
  if (npm.status !== 0) return { ok: false, code: 'PLAYWRIGHT_INSTALL_FAILED', why: installWhy(npm) };
  /* Session 5 corrective: on the VM the first download stopped after about 28 s and only two stack lines were kept, so its
     cause was not visible. The connection timeout is two minutes, and the reason kept is the error's own line. */
  const browser = exec(process.execPath, [join(mod, 'cli.js'), 'install', '--only-shell', 'chromium'], { encoding: 'utf8', cwd: dir, env: { ...process.env, PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT: '120000' } });
  if (browser.status !== 0) return { ok: false, code: 'CHROMIUM_INSTALL_FAILED', why: installWhy(browser) };
  exec('sh', ['-c', `touch '${marker}'`]);
  return { ok: true, nodePath: join(dir, 'node_modules'), installed: true };
}

/** Why an install failed, in its own words: the lines that say an error or a failed download, not the stack under them. */
export function installWhy(r) {
  const lines = `${r.stderr ?? ''}\n${r.stdout ?? ''}`.split('\n').map(l => l.trim()).filter(Boolean);
  const said = lines.filter(l => !/^at\s/.test(l) && /error|fail|timed? ?out|ENOTFOUND|ECONN|EAI_AGAIN|ETIMEDOUT|403|404|certificate|proxy|space/i.test(l));
  return (said.length ? said : lines.filter(l => !/^at\s/.test(l))).slice(0, 4).join(' | ').slice(0, 600) || `exit ${r.status}`;
}

const lastLines = (s, n = 4) => String(s ?? '').trim().split('\n').slice(-n).map(l => l.slice(0, 300));

export async function run(ctx, { changed = browserChanged, playwright = ensurePlaywright, exec = spawnSync } = {}) {
  const which = ctx.step?.browser;
  if (!BROWSER_PATHS[which]) return { status: 'fail', code: 'NO_BROWSER_CHECK_NAMED' };
  const c = changed(ctx.root, which);
  if (!c.changed) return { status: 'not-applicable', code: 'BROWSER_UNCHANGED', detail: { base: c.base } };
  const pw = playwright(ctx.root, { event: ctx.event });
  if (!pw.ok) return { status: 'not-run', code: pw.code, detail: { why: pw.why, base: c.base } };
  const env = { ...process.env, NODE_PATH: [pw.nodePath, process.env.NODE_PATH].filter(Boolean).join(process.platform === 'win32' ? ';' : ':') };
  if (which === 'ownership') {
    ctx.event?.(`lock browser test started (${c.files.length} file(s) changed since ${c.base})`);
    const r = exec(process.execPath, ['--test', 'scripts/hub-ownership-browser.test.mjs'], { cwd: ctx.root, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
    const num = (k) => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(out)?.[1] ?? 0);
    const metrics = { pass: num('pass'), fail: num('fail'), skipped: num('skipped'), installedNow: pw.installed ? 1 : 0 };
    if (r.status !== 0 || metrics.fail) return { status: 'fail', code: 'OWNERSHIP_BROWSER_FAILED', metrics, detail: Object.fromEntries(lastLines(out, 6).map((l, i) => [`line${i + 1}`, l])) };
    /* Skipped is never a pass: the test skips only when Playwright or Chromium could not start. */
    if (metrics.skipped || !metrics.pass) return { status: 'not-run', code: 'OWNERSHIP_BROWSER_SKIPPED', metrics, detail: Object.fromEntries(lastLines(out).map((l, i) => [`line${i + 1}`, l])) };
    return { status: 'pass', code: 'OK', metrics };
  }
  ctx.event?.(`Hub entry measurement started (a made-up store; ${c.files.length} file(s) changed since ${c.base})`);
  const outFile = join(process.env.OUT && existsSync(process.env.OUT) ? process.env.OUT : ctx.root, 'hub-entry-measurement.json');
  const r = exec(process.execPath, ['scripts/hub-entry-measure.mjs', '--out', outFile], { cwd: ctx.root, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = String(r.stdout ?? '');
  const at = out.indexOf('HUB ENTRY MEASUREMENT\n');
  /* The whole report goes to the log, so it can be read from the run without the artifact. */
  if (at >= 0) console.log(out.slice(at));
  let report = null;
  try { report = at >= 0 ? JSON.parse(out.slice(at + 'HUB ENTRY MEASUREMENT\n'.length)) : null; } catch { report = null; }
  if (!report) return { status: r.status === 2 ? 'not-run' : 'fail', code: r.status === 2 ? 'PLAYWRIGHT_MISSING' : 'HUB_ENTRY_MEASURE_FAILED', detail: Object.fromEntries(lastLines(`${out}\n${r.stderr ?? ''}`, 6).map((l, i) => [`line${i + 1}`, l])) };
  const metrics = {};
  for (const run of report.runs) {
    const k = (run.label ?? run.scenario).replace(/[^a-z]+/gi, '_');
    metrics[`${k}_usableMs`] = run.usableMs ?? -1;
    metrics[`${k}_longTaskMs`] = run.longTasks?.untilUsable?.totalMs ?? -1;
    metrics[`${k}_longestTaskMs`] = run.longTasks?.untilUsable?.longestMs ?? -1;
    metrics[`${k}_launcherHeldMost`] = run.launcherHeldMostAtOnce ?? -1;
  }
  const parts = report.components;
  if (parts) Object.assign(metrics, { jobRecordsReadMs: parts.jobRecords.readMs, jobRecordsParseMs: parts.jobRecords.parseMs, walletsReadMs: parts.wallets.readAndDecodeMs, ledgerCursorMs: parts.ledger.cursorMs });
  metrics.wallets = report.runs[0]?.wallets ?? -1;
  metrics.jobRecordMB = Math.round((report.store?.jobRecordBytes ?? 0) / 1e6);
  const never = report.runs.filter(x => !x.usable).map(x => x.label ?? x.scenario);
  if (never.length) return { status: 'fail', code: 'HUB_NEVER_USABLE', metrics, detail: { runs: never.join(', ') } };
  return { status: 'pass', code: 'MEASURED', metrics };
}
