// v6.8.7.2 insights-a: run a fixed set of test files on this Mac with the quick lane's runner. Each failing file names
// itself, its first assertion line and its last line of output (for a timeout: what it was doing). No network.
export async function runTestFiles(ctx, files, { runFile } = {}) {
  const { firstAssertion, lastOutputLine } = await import('../../test-verdict.mjs');
  const exec = runFile ?? (async f => { const { runBundledTestDetailed } = await import('../../run-bundled-test.mjs'); const r = await runBundledTestDetailed(f, `probe-${f.replace(/\W+/g, '-')}`, [], { capture: true }); return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), timedOut: !!r.timedOut, output: `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}` }; });
  const metrics = { files: files.length, passed: 0, failed: 0, timedOut: 0 }, detail = {};
  let n = 0;
  for (const f of files) {
    ctx.event?.(`running ${f}`);
    const r = await exec(f);
    if (r.exitCode === 0) { metrics.passed++; continue; }
    metrics.failed++; if (r.timedOut) metrics.timedOut++;
    n++;
    detail[`file${n}`] = f; detail[`file${n}Assertion`] = firstAssertion(r.output) || '(empty)'; detail[`file${n}LastLine`] = lastOutputLine(r.output) || '(empty)';
    if (r.timedOut) detail[`file${n}TimedOut`] = true;
  }
  return metrics.failed ? { status: 'fail', code: 'TESTS_FAILED', metrics, detail } : { status: 'pass', code: 'OK', metrics };
}
