// v6.8.7.1 ci stage: the quick lane (always-on + change-impact vs origin/main) on this Mac. The receipt carries the
// verdict, the counts, the escalation codes and, for each failing file, its first assertion line and last line of
// output. ESCALATED (exit 3, every test that ran passed) is reported as NOT RUN `ESCALATED`: neither pass nor fail.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { commandDetail, runCommand } from './ci-lib.mjs';

/**
 * Grid modernization (2026-11-17, Ty's answer 6a): what the lane plans against. A push run (sandbox-ci.yml) passes the
 * push's "before" commit in LOCAI_QUICK_BASE, so the lane covers what this push changed, not everything the branch has
 * changed since main (which escalated every large build). A first push (all zeros), a commit this checkout does not have
 * (a force push), or no variable (Ty's Mac, a pull request) keeps origin/main. The milestone grid still covers the whole.
 */
/* v6.8.8.3 corrective G5 (item 2): the branch's last commit with a green sandbox run (LOCAI_QUICK_GREEN_BASE, read by
   sandbox-ci.yml from the workflow's own run history) comes first when it is an ancestor of HEAD: the push's "before"
   misses commits pushed with [skip ci] since the last run. Then the push's "before", then origin/main. */
export function quickLaneBase(env = process.env, root = process.cwd()) {
  const usable = (sha) => /^[0-9a-f]{40}$/.test(sha) && !/^0+$/.test(sha) && spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: root }).status === 0;
  const green = String(env.LOCAI_QUICK_GREEN_BASE ?? '').trim();
  if (usable(green) && spawnSync('git', ['merge-base', '--is-ancestor', green, 'HEAD'], { cwd: root }).status === 0) return { sha: green, from: 'green' };
  const before = String(env.LOCAI_QUICK_BASE ?? '').trim();
  return usable(before) ? { sha: before, from: 'before' } : null;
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
  return { metrics, detail };
}

export async function run(ctx) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-quick-'));
  const out = join(dir, 'report.json');
  try {
    ctx.event?.('quick lane started');
    const base = quickLaneBase(process.env, ctx.root);
    const r = await runCommand(process.execPath, ['scripts/quick-lane.mjs', ...(base ? ['--base', base.sha] : []), '--no-budget', '--report', out], { cwd: ctx.root, timeoutMs: 3000000, onLine: l => { if (l.startsWith('━━')) ctx.event?.(`quick lane: ${l.replace(/━/g, '').trim()}`); } });
    let report = null; try { report = JSON.parse(readFileSync(out, 'utf8')); } catch { /* reported below */ }
    if (!report) return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : 'NO_REPORT', metrics: { ms: r.ms }, detail: commandDetail(r) };
    const { metrics, detail } = summarize(report); metrics.ms = r.ms; detail.base = base ? `${base.from === 'green' ? 'last green run' : 'push before'} ${base.sha.slice(0, 8)}` : 'origin/main';
    metrics.baseLastGreen = base?.from === 'green' ? 1 : 0;
    // G5 (item 4): the 20 slowest files' times (a passing receipt carries numbers only; their names are in the lane's log, "Slowest files").
    // The lane's own output is captured here, so the names are printed to this step's log (repository test paths and times only).
    (report.rows ?? []).filter(x => Number.isFinite(x.ms)).sort((a, b) => b.ms - a.ms).slice(0, 20).forEach((x, i) => { metrics[`slow${i + 1}Ms`] = x.ms; (ctx.log ?? console.log)(`quick lane slow${i + 1} ${x.file}:${x.ms}`); });
    if (r.code === 0) return { status: 'pass', code: 'OK', metrics };
    if (r.code === 3 && metrics.failed === 0) return { status: 'not-run', code: 'ESCALATED', metrics, detail };
    return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : metrics.failed ? 'TESTS_FAILED' : `EXIT_${r.code}`, metrics, detail: { ...detail, ...commandDetail(r) } };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
