// Deterministic Desk Lab checks only. Never described as live-camera acceptance.
import { runBundledTestDetailed } from '../../run-bundled-test.mjs';
export const DESK_GESTURE_FIXTURES = Object.freeze([
  'tests/mounted-ui/v6866-desk-lab.tsx',
  'tests/mounted-ui/v687-desk-gestures.tsx',
]);
export async function run(ctx, options = {}) {
  const started = performance.now();
  let passed = 0, failed = 0, timedOut = 0;
  for (const file of DESK_GESTURE_FIXTURES) {
    try {
      const result = options.runTest ? await options.runTest(file) :
        await runBundledTestDetailed(file, `probe-${file.replace(/\W+/g, '-')}`, [], { timeoutMs: 45000, capture: true });
      if (!result?.timedOut && (result === 0 || result?.exitCode === 0)) passed++;
      else { failed++; if (result?.timedOut) timedOut++; }
    } catch { failed++; }
  }
  return { status: failed ? 'fail' : 'pass', code: timedOut ? 'FIXTURE_TIMEOUT' : failed ? 'FIXTURE_FAILED' : 'OK', durationMs: performance.now() - started,
    metrics: { files: DESK_GESTURE_FIXTURES.length, passed, failed, timedOut } };
}
