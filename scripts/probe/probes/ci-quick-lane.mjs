// v6.8.7.1 ci stage: the quick lane (always-on + change-impact vs origin/main) on this Mac. The receipt carries the
// verdict, the counts, the escalation codes and, for each failing file, its first assertion line and last line of
// output. ESCALATED (exit 3, every test that ran passed) is reported as NOT RUN `ESCALATED`: neither pass nor fail.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { commandDetail, runCommand } from './ci-lib.mjs';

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
    const r = await runCommand(process.execPath, ['scripts/quick-lane.mjs', '--report', out], { cwd: ctx.root, timeoutMs: 3000000, onLine: l => { if (l.startsWith('━━')) ctx.event?.(`quick lane: ${l.replace(/━/g, '').trim()}`); } });
    let report = null; try { report = JSON.parse(readFileSync(out, 'utf8')); } catch { /* reported below */ }
    if (!report) return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : 'NO_REPORT', metrics: { ms: r.ms }, detail: commandDetail(r) };
    const { metrics, detail } = summarize(report); metrics.ms = r.ms;
    if (r.code === 0) return { status: 'pass', code: 'OK', metrics };
    if (r.code === 3 && metrics.failed === 0) return { status: 'not-run', code: 'ESCALATED', metrics, detail };
    return { status: 'fail', code: r.timedOut ? 'TIMEOUT' : metrics.failed ? 'TESTS_FAILED' : `EXIT_${r.code}`, metrics, detail: { ...detail, ...commandDetail(r) } };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
