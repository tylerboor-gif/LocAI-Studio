// Owner-observed outcomes, not automatic landmark or accuracy measurements.
// Raw answers stay on the Mac; only counts, durations and booleans enter receipts.
export const CASES = Object.freeze([
  ['swipeRight', 'Hold one open palm still briefly, then swipe RIGHT in the displayed camera view. Did the next guide open exactly once?'],
  ['swipeLeft', 'Lower your hands briefly, hold an open palm still, then swipe LEFT in the displayed view. Did the previous guide open exactly once?'],
  ['expand', 'Lower your hands briefly. Frame a square or sphere with two open or cupped hands and widen both sides. Did the camera view double, up to the screen edge, exactly once? Return to the lab with Escape.'],
  ['pointerSafe', 'Lower your hands briefly. Hold only the POINTER up for two seconds. Did the camera keep running without a middle-finger detection?'],
  ['ordinaryMotionSafe', 'Type, reach for a drink and gesture as in ordinary conversation for ten seconds. Did the lab avoid every swipe, expand and Stop action?'],
  ['confidenceLossSafe', 'Move your hands out of view, then return with the pointer raised. Did the lab avoid dispatching an action from old frames?'],
  ['middleStops', 'Lower your hands briefly. Fold the pointer, ring and little fingers, holding only the MIDDLE finger up for at least 0.7 seconds. Did the lab report middle-finger Stop and did the macOS camera indicator turn off?'],
  ['restartDisarmed', 'Press Start again. Are Gesture actions Off? Press Stop and verify that the camera indicator turns off again.'],
]);
export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const start = String(await ctx.ask('Open Test Lab → Desk Lab. Choose your camera, press Start, then turn Gesture actions On with Normal sensitivity. Camera use is per run; no images are saved or sent. Ready for eight observed checks? (y/s)') ?? '').trim().toLowerCase();
  if (!['y', 'yes'].includes(start)) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const metrics = { checks: CASES.length, passed: 0, failed: 0, notRun: 0 };
  const began = performance.now();
  for (const [key, question] of CASES) {
    const answer = String(await ctx.ask(`${question} Answer y for observed success, n for failure, s if not exercised. (y/n/s)`) ?? '').trim().toLowerCase();
    if (['y', 'yes'].includes(answer)) { metrics[key] = true; metrics.passed++; }
    else if (['n', 'no'].includes(answer)) { metrics[key] = false; metrics.failed++; }
    else metrics.notRun++;
  }
  return { status: metrics.failed ? 'fail' : metrics.notRun ? 'not-run' : 'pass', code: metrics.failed ? 'OWNER_GESTURE_FAILED' : metrics.notRun ? 'PARTIAL_OWNER_CHECK' : 'OWNER_OBSERVED', durationMs: performance.now() - began, metrics };
}
