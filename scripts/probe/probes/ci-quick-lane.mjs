// v6.8.7.1 ci stage: the quick lane (always-on + change-impact vs origin/main) on this Mac. The receipt carries the
// verdict, the counts, the escalation codes and, for each failing file, its first assertion line and last line of
// output. ESCALATED (exit 3, every test that ran passed) is reported as NOT RUN `ESCALATED`: neither pass nor fail.
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { commandDetail, runCommand } from './ci-lib.mjs';
import { budgetLine, jobsFor } from '../../quick-lane.mjs';

/** v6.8.8.4 session 5 (CI time): how many lane processes run at once on this machine. LOCAI_QUICK_JOBS overrides (1 = one
 *  at a time, as before). */
export function laneJobs(env = process.env, cores = typeof availableParallelism === 'function' ? availableParallelism() : cpus().length) {
  const set = Math.floor(Number(env.LOCAI_QUICK_JOBS));
  return { cores, jobs: Number.isFinite(set) && set >= 1 ? Math.min(set, 16) : jobsFor(cores) };
}

/**
 * Grid modernization (2026-11-17, Ty's answer 6a): what the lane plans against. A push run (sandbox-ci.yml) passes the
 * push's "before" commit in LOCAI_QUICK_BASE, so the lane covers what this push changed, not everything the branch has
 * changed since main (which escalated every large build). A first push (all zeros), a commit this checkout does not have
 * (a force push), or no variable (Ty's Mac, a pull request) keeps origin/main. The milestone grid still covers the whole.
 */
/* v6.8.8.3 corrective G5 (item 2): the branch's last commit with a green sandbox run (LOCAI_QUICK_GREEN_BASE, read by
   sandbox-ci.yml from the workflow's own run history) comes first when it is an ancestor of HEAD: the push's "before"
   misses commits pushed with [skip ci] since the last run. Then the push's "before", then origin/main.
   v6.8.8.6 session 1 close (run 47562079350): a branch whose first run came after its gates were pushed with [skip ci]
   planned from the push's "before", so the run was green and tested none of the branch's code. Now
   LOCAI_QUICK_GREEN_BASE is `none` when the branch has no green run whose own lane covered back to where the branch
   left main (scripts/ci-last-failed.mjs), and the lane then plans from that point (`fork`): everything the branch has. */
export const BASE_WORDS = Object.freeze({ green: 'last covering run (green, or red with its failures carried)', before: 'push before', fork: 'where the branch left main' });
export function quickLaneBase(env = process.env, root = process.cwd()) {
  const usable = (sha) => /^[0-9a-f]{40}$/.test(sha) && !/^0+$/.test(sha) && spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: root }).status === 0;
  const green = String(env.LOCAI_QUICK_GREEN_BASE ?? '').trim();
  if (usable(green) && spawnSync('git', ['merge-base', '--is-ancestor', green, 'HEAD'], { cwd: root }).status === 0) return { sha: green, from: 'green' };
  if (green === 'none') {
    const fork = String(spawnSync('git', ['merge-base', 'origin/main', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout ?? '').trim();
    if (usable(fork)) return { sha: fork, from: 'fork' };
  }
  const before = String(env.LOCAI_QUICK_BASE ?? '').trim();
  return usable(before) ? { sha: before, from: 'before' } : null;
}
/** Did a lane planned from this base cover everything since the branch left main? Only then may its green run be a later
 *  run's base. A plan from the push's "before" covers that push alone. Null (origin/main) covers it all. Pure. */
export const baseCovers = (base) => !base || base.from !== 'before';

/** Session 5: lines from the lane copied to this step's log (the lane's own output is captured): a test's TIMING line
 *  (repository paths, counts and milliseconds only), the lane's timing, the budget, and a file that failed beside others. */
export const LOGGED = /^(TIMING |Quick lane timing:|Budget:|BESIDE OTHERS |━━ quick lane)/;

/** v6.8.8.6 Gate 0 (item 1): the files the lane must run again, from LOCAI_QUICK_CARRY (scripts/ci-last-failed.mjs sets it
 *  from the branch's last finished sandbox run). Repository test paths only. */
export const carriedFiles = (env = process.env) => [...new Set(String(env.LOCAI_QUICK_CARRY ?? '').split(/[\s,]+/).filter(f => /^(tests|scripts)\/[A-Za-z0-9._@\-/]+$/.test(f) && !f.split('/').includes('..')))];
/** Gate 0 (item 1): the files this run failed, kept beside the receipt (LOCAI_QUICK_FAILED_OUT) so the branch's next run
 *  runs them again. A test that failed counts, and so does one this Mac could not run (NOT_RUN_MACOS: its Swift compiler did not
 *  start), so a Swift change is tested once the compiler works again. FLAKY (passed on its rerun) and KNOWN do not. */
export const failedFiles = (report) => (report?.rows ?? []).filter(r => (r.status === 'FAILED' || r.status === 'NOT_RUN_MACOS') && /^(tests|scripts)\//.test(r.file) && !/^scripts\/(check-no-artifacts|boot-check)\.mjs$/.test(r.file)).map(r => r.file);

/** Gate 0 (item 6): free space on the temp folder's disk, where the lane builds its bundles, in GiB (one decimal), or null. */
export function freeGiB(dir = tmpdir(), statfs = statfsSync) {
  try { const s = statfs(dir); return Math.round((Number(s.bavail) * Number(s.bsize)) / 2 ** 30 * 10) / 10; } catch { return null; }
}

export function summarize(report) {
  const rows = report?.rows ?? [];
  const by = s => rows.filter(r => r.status === s).length;
  const metrics = { files: rows.length, passed: by('PASS'), failed: by('FAILED'), flaky: by('FLAKY'), known: by('KNOWN'), notRunMacos: by('NOT_RUN_MACOS'), escalations: report?.escalations?.length ?? 0, deferred: report?.deferred ?? 0 };
  const detail = { verdict: report?.verdict ?? 'unknown' };
  const codes = [...new Set((report?.escalations ?? []).map(e => e.code))];
  if (codes.length) detail.escalationCodes = codes.join(',');
  rows.filter(r => r.status === 'FAILED').slice(0, 10).forEach((r, i) => {
    detail[`fail${i + 1}`] = r.file; detail[`fail${i + 1}Assertion`] = r.firstAssertion ?? '(none)'; detail[`fail${i + 1}LastLine`] = r.lastLine ?? '(none)';
    if (r.timedOut) detail[`fail${i + 1}TimedOut`] = true;
    // v6.8.7.1.2: a Python traceback's last line (the exception), for the Qwen-fixture tests that spawn python3.
    if (r.traceback) detail[`fail${i + 1}Traceback`] = r.traceback;
    // v6.8.7.1.1: a wait that timed out names what it waited for and where the session stood; the assertion line is
    // capped at 240 characters and a long claim list used to hide it (apple-bridge: "…: timed out: TAI").
    const waited = r.waiting ?? /timed out: .*/i.exec(String(r.firstAssertion ?? ''))?.[0];   // v6.8.7.2: full wait line from the lane
    if (waited) detail[`fail${i + 1}Waiting`] = waited;
  });
  const flaky = rows.filter(r => r.status === 'FLAKY').map(r => r.file);
  if (flaky.length) detail.flaky = flaky.join(',');
  // Session 5: a file that failed while other lane processes ran and passed alone (it belongs in SERIAL_TESTS).
  const beside = rows.filter(r => r.besideOthers).map(r => r.file);
  if (beside.length) { detail.besideOthers = beside.join(','); metrics.besideOthers = beside.length; }
  if (Number.isFinite(report?.laneMs)) metrics.laneMs = report.laneMs;
  return { metrics, detail };
}

/** How the lane is started here. scripts/ci-plan-size.mjs asks with the same words how large it will be. */
export const laneArgs = ({ base, carry, jobs }) => ['scripts/quick-lane.mjs', ...(base ? ['--base', base.sha] : []), ...(carry.length ? ['--carry', carry.join(',')] : []), '--no-budget', '--jobs', String(jobs)];

export async function run(ctx) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-quick-'));
  const out = join(dir, 'report.json');
  try {
    ctx.event?.('quick lane started');
    const base = quickLaneBase(process.env, ctx.root);
    (ctx.log ?? console.log)(`quick lane: planned from ${base ? `${BASE_WORDS[base.from]} ${base.sha.slice(0, 8)}` : 'origin/main'}${baseCovers(base) ? '' : ' (this push only)'}`);
    const { cores, jobs } = laneJobs();
    (ctx.log ?? console.log)(`quick lane: ${jobs} lane process(es) at once on ${cores} cores`);
    const free = freeGiB();
    (ctx.log ?? console.log)(`quick lane: ${free === null ? 'free space unknown' : `${free} GiB free`} on the temp folder's disk as the lane starts`);
    const carry = carriedFiles();
    (ctx.log ?? console.log)(`quick lane: ${carry.length ? `${carry.length} file(s) that failed in this branch's last finished sandbox run run again: ${carry.join(', ')}` : 'nothing carried from this branch\'s last finished sandbox run'}`);
    const r = await runCommand(process.execPath, [...laneArgs({ base, carry, jobs }), '--report', out], { cwd: ctx.root, timeoutMs: 3000000, onLine: l => { if (l.startsWith('━━')) ctx.event?.(`quick lane: ${l.replace(/━/g, '').trim()}`); if (LOGGED.test(l)) (ctx.log ?? console.log)(l.slice(0, 400)); } });
    let report = null; try { report = JSON.parse(readFileSync(out, 'utf8')); } catch { /* reported below */ }
    if (!report) return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : 'NO_REPORT', metrics: { ms: r.ms }, detail: commandDetail(r) };
    if (process.env.LOCAI_QUICK_FAILED_OUT) { try { writeFileSync(process.env.LOCAI_QUICK_FAILED_OUT, JSON.stringify({ schema: 'locai-quick-lane-failed/1', sha: report.sha ?? null, files: failedFiles(report), base: base ? { from: base.from, sha: base.sha } : { from: 'main', sha: null }, covers: baseCovers(base) })); } catch { /* the next run then carries nothing from this one, and says so */ } }
    const { metrics, detail } = summarize(report); metrics.ms = r.ms; if (carry.length) metrics.carried = carry.length; detail.base = base ? `${BASE_WORDS[base.from]} ${base.sha.slice(0, 8)}` : 'origin/main';
    metrics.baseLastGreen = base?.from === 'green' ? 1 : 0; metrics.baseFork = base?.from === 'fork' ? 1 : 0;
    metrics.cores = cores; metrics.jobs = jobs; if (free !== null) metrics.freeGiB = free;
    /* Session 5 (budget): the lane's time and its five slowest files, on the run's summary page beside the receipt, so a
       slow test is seen the day it lands. Repository test paths and seconds only. */
    const budget = budgetLine(report.laneMs ?? r.ms, report.rows ?? []);
    (ctx.log ?? console.log)(`Budget: ${budget} (${jobs} at once, ${cores} cores)`);
    if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Budget:** ${budget} (${jobs} lane processes at once, ${cores} cores)\n\n`); } catch { /* the summary is a convenience */ } }
    // G5 (item 4): the 20 slowest files' times (a passing receipt carries numbers only; their names are in the lane's log, "Slowest files").
    // The lane's own output is captured here, so the names are printed to this step's log (repository test paths and times only).
    /* Every test file's recorded time, those that run alone too, so the next lane's queue is ordered by what the Mac
       measured (scripts/quick-lane-timings.mjs reads these lines into quick-lane-data.json). Paths and milliseconds only. */
    (report.rows ?? []).filter(x => Number.isFinite(x.ms)).forEach(x => (ctx.log ?? console.log)(`quick lane time ${x.file}:${x.ms}`));
    (report.rows ?? []).filter(x => Number.isFinite(x.ms)).sort((a, b) => b.ms - a.ms).slice(0, 20).forEach((x, i) => { metrics[`slow${i + 1}Ms`] = x.ms; (ctx.log ?? console.log)(`quick lane slow${i + 1} ${x.file}:${x.ms}`); });
    if (r.code === 0) return { status: 'pass', code: 'OK', metrics };
    if (r.code === 3 && metrics.failed === 0) return { status: 'not-run', code: 'ESCALATED', metrics, detail };
    return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : metrics.failed ? 'TESTS_FAILED' : `EXIT_${r.code}`, metrics, detail: { ...detail, ...commandDetail(r) } };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
