// v6.8.8.5 session 2 (Gate 0): a focus run. `sandbox-ci.yml` dispatched by hand with the `focus` input runs the probe
// stage `sandbox-focus`: typecheck, then exactly the test files named in LOCAI_FOCUS_FILES, one at a time, through the
// quick lane's own runner. It is for a Mac-only failure, instead of a full lane. It is never a gate's green and never a
// job's CI evidence: its stage is not `sandbox-ci` (the publisher trusts only that stage, from a push run), and its
// receipt says FOCUS RUN.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCommand } from './ci-lib.mjs';

/** A test file a focus run may name: a repository-relative test or script test path, nothing else. */
const TEST_PATH = /^(?:tests\/[A-Za-z0-9._/-]+\.(?:ts|tsx|mjs)|scripts\/[A-Za-z0-9._/-]+\.test\.mjs)$/;

/** The files named in the input (spaces, commas or new lines between them), once each, in order; and the rejected ones. */
export function focusFiles(input, root) {
  const named = [...new Set(String(input ?? '').split(/[\s,]+/).map(s => s.trim().replace(/^\.\//, '')).filter(Boolean))];
  const files = [], rejected = [];
  for (const f of named) {
    if (!TEST_PATH.test(f) || f.includes('..')) rejected.push({ file: f, why: 'not a test file path' });
    else if (!existsSync(join(root, f))) rejected.push({ file: f, why: 'the file does not exist' });
    else files.push(f);
  }
  return { files, rejected };
}

export async function run(ctx) {
  const { files, rejected } = focusFiles(process.env.LOCAI_FOCUS_FILES, ctx.root);
  const detail = { focus: 'FOCUS RUN: typecheck and the named files only; not a gate green, not a job CI evidence' };
  rejected.slice(0, 8).forEach((r, i) => { detail[`rejected${i + 1}`] = `${r.file}: ${r.why}`; });
  if (!files.length) return { status: 'fail', code: rejected.length ? 'FOCUS_FILES_REJECTED' : 'NO_FOCUS_FILES', metrics: { files: 0, rejected: rejected.length }, detail };
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-focus-'));
  try {
    const list = join(dir, 'files.json'), out = join(dir, 'rows.json');
    writeFileSync(list, JSON.stringify(files));
    ctx.event?.(`focus run: ${files.length} file(s)`);
    const r = await runCommand(process.execPath, ['scripts/quick-lane.mjs', '--run-files', list, '--rows-out', out], { cwd: ctx.root, timeoutMs: 3000000 });
    let rows = null; try { rows = JSON.parse(readFileSync(out, 'utf8')); } catch { /* reported below */ }
    if (!rows) return { status: 'fail', code: 'NO_ROWS', metrics: { files: files.length, ms: r.ms }, detail };
    const { firstAssertion, lastOutputLine } = await import('../../test-verdict.mjs');
    const metrics = { files: rows.length, passed: rows.filter(x => x.status === 'PASS').length, failed: rows.filter(x => x.status === 'FAILED' || x.status === 'KNOWN').length, notRunMacos: rows.filter(x => x.status === 'NOT_RUN_MACOS').length, rejected: rejected.length, ms: r.ms };
    rows.forEach(x => (ctx.log ?? console.log)(`focus ${x.status} ${x.file}:${x.ms ?? 0}`));
    rows.filter(x => x.status === 'FAILED' || x.status === 'KNOWN').slice(0, 10).forEach((x, i) => {
      detail[`fail${i + 1}`] = x.file; detail[`fail${i + 1}Assertion`] = firstAssertion(x.message ?? '') ?? '(none)'; detail[`fail${i + 1}LastLine`] = lastOutputLine(x.message ?? '') ?? '(none)';
    });
    if (metrics.failed || rejected.length) return { status: 'fail', code: metrics.failed ? 'TESTS_FAILED' : 'FOCUS_FILES_REJECTED', metrics, detail };
    return { status: 'pass', code: 'OK', metrics };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
