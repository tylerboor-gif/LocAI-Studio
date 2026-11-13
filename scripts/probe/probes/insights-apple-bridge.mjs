// v6.8.7.2 insights-a: the carried apple-bridge test (v683.b.apple_end_to_end) on its own, on this Mac, using its fixture
// helper. A timeout reports the last session state and events the test printed (its wait line).
// v6.8.7.3 Gate 0 (pickup-a): the test now runs its services in a temp root (never the checkout's live `.locai`) with a
// write guard on the real stores. A failure carries its own code: the wait that timed out (`WAIT_TAI_SPEAKING`, ...),
// `REAL_STORE_WRITTEN` when the guard caught a write to the real stores, or `ASSERTION_FAILED`.
import { runTestFiles } from './test-files.mjs';
import { timedOutWait } from '../../test-verdict.mjs';
export const FILES = ['tests/live-session/apple-bridge.ts'];

/** The failing step's own code, from the test's output. */
export function bridgeCode(output) {
  const text = String(output ?? '');
  if (/REAL_STORE_WRITTEN/.test(text)) return 'REAL_STORE_WRITTEN';
  const wait = timedOutWait(text);
  if (wait) {
    const what = wait.replace(/^timed out:\s*/i, '').split('(')[0].trim();
    const code = `WAIT_${what.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`.slice(0, 48);
    return code === 'WAIT_' ? 'WAIT_TIMED_OUT' : code;
  }
  if (/AssertionError|FAIL\b/.test(text)) return 'ASSERTION_FAILED';
  return 'TESTS_FAILED';
}

export async function run(ctx, opts = {}) {
  let output = '';
  const runFile = opts.runFile ?? null;
  const capture = async (f) => {
    const r = runFile ? await runFile(f) : await defaultRun(f);
    output = r.output ?? '';
    return r;
  };
  const r = await runTestFiles(ctx, FILES, { runFile: capture });
  if (r.status === 'pass') return { ...r, metrics: { ...r.metrics, tempRoot: true } };
  const wait = timedOutWait(output);
  return { ...r, code: bridgeCode(output), metrics: { ...r.metrics, tempRoot: true }, detail: { ...r.detail, ...(wait ? { wait: wait.slice(0, 240) } : {}) } };
}

async function defaultRun(f) {
  const { runBundledTestDetailed } = await import('../../run-bundled-test.mjs');
  const r = await runBundledTestDetailed(f, `probe-${f.replace(/\W+/g, '-')}`, [], { capture: true });
  return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), timedOut: !!r.timedOut, output: `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}` };
}
