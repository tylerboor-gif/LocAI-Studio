// Deterministic Desk Lab checks only. Never described as live-camera acceptance.
import { runBundledTestDetailed } from '../../run-bundled-test.mjs';
export const DESK_GESTURE_FIXTURES = Object.freeze([
  'tests/mounted-ui/v6866-desk-lab.tsx',
  'tests/mounted-ui/v687-desk-gestures.tsx',
]);
export async function run(ctx, options = {}) {
  return runFixtures(DESK_GESTURE_FIXTURES, options);
}
/** v6.8.7 R3: a code names the first failing file (receipt codes are A-Z/0-9/_ only; metrics are numbers). */
export const fixtureCode = file => `FIXTURE_FAILED_${String(file).split('/').pop().replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()}`.slice(0, 64);
export async function runFixtures(files, options = {}) {
  const started = performance.now();
  let passed = 0, failed = 0, timedOut = 0, firstFailed = null;
  for (const file of files) {
    try {
      const result = options.runTest ? await options.runTest(file) :
        await runBundledTestDetailed(file, `probe-${file.replace(/\W+/g, '-')}`, [], { timeoutMs: 45000, capture: true });
      if (!result?.timedOut && (result === 0 || result?.exitCode === 0)) passed++;
      else { failed++; firstFailed ??= file; if (result?.timedOut) timedOut++; }
    } catch { failed++; firstFailed ??= file; }
  }
  return { status: failed ? 'fail' : 'pass', code: timedOut ? 'FIXTURE_TIMEOUT' : failed ? fixtureCode(firstFailed) : 'OK', durationMs: performance.now() - started,
    metrics: { files: files.length, passed, failed, timedOut, ...(firstFailed ? { firstFailedIndex: files.indexOf(firstFailed) + 1 } : {}) } };
}
