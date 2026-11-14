// v6.8.7.2 insights-a: the carried apple-bridge test (v683.b.apple_end_to_end) on its own, on this Mac, using its fixture
// helper. A timeout reports the last session state and events the test printed (its wait line).
// v6.8.7.3 Gate 0 (pickup-a): the test now runs its services in a temp root (never the checkout's live `.locai`) with a
// write guard on the real stores. A failure carries its own code: the wait that timed out (`WAIT_TAI_SPEAKING`, ...),
// `REAL_STORE_WRITTEN` when the guard caught a write to the real stores, or `ASSERTION_FAILED`.
// v6.8.7.3 D15 (probe first): the wait line names the first error event's class (`error GENERATED_VOICE_NEEDS_LOCAI_VOICE`)
// and the hosts of refused foreign requests (`foreign requests 2 [launcher-proxy x2]`, host:port only). They go on the
// receipt as their own detail fields (`error`, `foreignHosts`) and the count as a metric, so a long wait line that is cut
// at 240 characters never loses them. `POCKET_VOICE_LEAKED`: a Pocket voice reached the fixture's voice list.
import { runTestFiles } from './test-files.mjs';
import { timedOutWait } from '../../test-verdict.mjs';
export const FILES = ['tests/live-session/apple-bridge.ts'];

/** The failing step's own code, from the test's output. */
export function bridgeCode(output) {
  const text = String(output ?? '');
  if (/REAL_STORE_WRITTEN/.test(text)) return 'REAL_STORE_WRITTEN';
  if (/a Pocket voice here came from outside the temp root/.test(text)) return 'POCKET_VOICE_LEAKED';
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
  const { foreignRequests, foreignHosts, error } = bridgeFacts(output);
  return { ...r, code: bridgeCode(output), metrics: { ...r.metrics, tempRoot: true, ...(foreignRequests != null ? { foreignRequests } : {}) },
    detail: { ...r.detail, ...(wait ? { wait: wait.slice(0, 240) } : {}), ...(error ? { error } : {}), ...(foreignHosts ? { foreignHosts } : {}) } };
}

/** What the test's wait line or final assertion said about foreign requests and the first error event: a count, the
 *  host:port list (as the test wrote it: host names only, never paths) and a fixed error class. */
export function bridgeFacts(output) {
  const text = String(output ?? '');
  const out = {};
  const f = /foreign requests (\d+)(?: \[([^\]\n]{0,200})\])?/.exec(text);
  if (f) { out.foreignRequests = Number(f[1]); if (f[2]) out.foreignHosts = f[2].split(',').map((h) => h.trim().replace(/[^A-Za-z0-9.:\[\]_ -]/g, '')).filter(Boolean).join(', ').slice(0, 200); }
  const e = /\berror ([A-Z][A-Z0-9_]{1,47})\b/.exec(text);
  if (e) out.error = e[1];
  return out;
}

async function defaultRun(f) {
  const { runBundledTestDetailed } = await import('../../run-bundled-test.mjs');
  const r = await runBundledTestDetailed(f, `probe-${f.replace(/\W+/g, '-')}`, [], { capture: true });
  return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), timedOut: !!r.timedOut, output: `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}` };
}
