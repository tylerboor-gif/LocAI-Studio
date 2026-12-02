// v6.8.8.5 Gate A (A7): the tests a model integration requires, as their own named check on every sandbox-ci push: the
// completeness test (COMPLETENESS_TEST) and every request-shape test (REQUEST_SHAPE_TESTS) in src/utils/modelIntegration.ts,
// read from the pushed commit, so an integration's own new request-shape test is among them. Before, these ran only when
// the quick lane selected them, and a check that did not run passed both the page and the publisher. A Hub job that
// integrates a model requires this check to have run and passed (requiredChecksFor in src/utils/hubCiLane.ts).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** The files, in order and once each: the completeness test, then each request-shape test. Read from the source text. */
export function integrationTestFiles(root) {
  const s = readFileSync(join(root, 'src/utils/modelIntegration.ts'), 'utf8');
  const completeness = /COMPLETENESS_TEST\s*=\s*'([^']+)'/.exec(s)?.[1];
  const block = /REQUEST_SHAPE_TESTS[^=]*=\s*\[([\s\S]*?)\n\];/.exec(s)?.[1] ?? '';
  const shapes = [...block.matchAll(/file:\s*'([^']+)'/g)].map(m => m[1]);
  return [...new Set([...(completeness ? [completeness] : []), ...shapes])];
}

export async function run(ctx, { runFile } = {}) {
  const files = integrationTestFiles(ctx.root);
  if (files.length < 2) return { status: 'fail', code: 'NO_INTEGRATION_TESTS', metrics: { files: files.length } };
  const { firstAssertion, lastOutputLine } = await import('../../test-verdict.mjs');
  const exec = runFile ?? (async f => { const { runBundledTestDetailed } = await import('../../run-bundled-test.mjs'); const r = await runBundledTestDetailed(f, `probe-${f.replace(/\W+/g, '-')}`, [], { capture: true }); return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), timedOut: !!r.timedOut, output: `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}` }; });
  const metrics = { files: files.length, passed: 0, failed: 0, missing: 0 }, detail = {};
  let n = 0;
  for (const f of files) {
    if (!existsSync(join(ctx.root, f))) { metrics.missing++; n++; if (n <= 8) { detail[`file${n}`] = f; detail[`file${n}Assertion`] = 'the file does not exist'; } continue; }
    ctx.event?.(`running ${f}`);
    const r = await exec(f);
    if (r.exitCode === 0) { metrics.passed++; continue; }
    metrics.failed++; n++; if (n > 8) continue;
    detail[`file${n}`] = f; detail[`file${n}Assertion`] = firstAssertion(r.output); detail[`file${n}LastLine`] = lastOutputLine(r.output);
    if (r.timedOut) detail[`file${n}TimedOut`] = true;
  }
  if (metrics.missing) return { status: 'fail', code: 'INTEGRATION_TEST_MISSING', metrics, detail };
  return metrics.failed ? { status: 'fail', code: 'INTEGRATION_TESTS_FAILED', metrics, detail } : { status: 'pass', code: 'OK', metrics };
}
