// v6.8.7.1 ci stage: the requiresSwift test files (REQUIRES_SWIFT_TESTS in suites.ts) on this Mac, where Swift is
// present, so a toolchain error is an ordinary failure. Each failing file names itself, its first assertion line and
// its last line of output (for a timeout: what it was doing). Same runner as the quick lane.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function requiresSwiftFiles(root) {
  const s = readFileSync(join(root, 'src/utils/bench/suites.ts'), 'utf8');
  const m = s.match(/REQUIRES_SWIFT_TESTS[^=]*=\s*\[([\s\S]*?)\]/);
  return m ? (m[1].match(/tests\/[^'"]+/g) ?? []) : [];
}

export async function run(ctx, { runFile } = {}) {
  const files = requiresSwiftFiles(ctx.root);
  if (!files.length) return { status: 'fail', code: 'NO_REQUIRES_SWIFT_LIST' };
  const { firstAssertion, lastOutputLine } = await import('../../test-verdict.mjs');
  const exec = runFile ?? (async f => { const { runBundledTestDetailed } = await import('../../run-bundled-test.mjs'); const r = await runBundledTestDetailed(f, `probe-${f.replace(/\W+/g, '-')}`, [], { capture: true }); return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), timedOut: !!r.timedOut, output: `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}` }; });
  const metrics = { files: files.length, passed: 0, failed: 0, timedOut: 0 }, detail = {};
  let n = 0;
  for (const f of files) {
    ctx.event?.(`running ${f}`);
    const r = await exec(f);
    if (r.exitCode === 0) { metrics.passed++; continue; }
    metrics.failed++; if (r.timedOut) metrics.timedOut++;
    n++; if (n > 8) continue;
    detail[`file${n}`] = f; detail[`file${n}Assertion`] = firstAssertion(r.output); detail[`file${n}LastLine`] = lastOutputLine(r.output);
    if (r.timedOut) detail[`file${n}TimedOut`] = true;
  }
  return metrics.failed ? { status: 'fail', code: 'SWIFT_TESTS_FAILED', metrics, detail } : { status: 'pass', code: 'OK', metrics };
}
