// Owner-observed fake-site behavior, never approval of a real purchase or a checkpoint.
export const CASES = Object.freeze([
  ['handoffs', 'In Test Lab → Desk Lab → Hands parking rehearsal, inspect search/results/options/login/CAPTCHA. Does Prepare proposal refuse each non-payment page and name owner handoff for login/CAPTCHA?'],
  ['exactTerms', 'Choose payment, Inspect, Resume if paused, Prepare proposal. Are airport/lot, both dates/timezone, dummy vehicle/options, total including fees and material terms all shown? Decline by Pause / Stop: does Submit stay disabled?'],
  ['stopResume', 'Inspect → Resume → Prepare → Approve exact simulation. Press Pause / Stop: does it revoke approval? Inspect → Resume must require a new proposal and approval. Nothing should submit automatically.'],
  ['priceRevision', 'Approve a simulation, then toggle Simulate price change. Does Submit become disabled until you inspect, resume and approve the changed total? Toggle Covered parking requirement: does the revision increase and old proposal disappear?'],
  ['gestureTakeover', 'Prepare and approve again. Start the Desk Lab camera, then swipe right. Does the gesture advance the guide and pause Hands with approval revoked? Stop the camera manually.'],
  ['fakeConfirmation', 'Inspect payment → Resume → Prepare → Approve → Submit simulation. Is there exactly one simulated submission and a FAKE-RDU confirmation? Email unavailable must leave the page confirmed; Match fake email must show matched.'],
  ['uncertainRecovery', 'Press New dummy trip, enable Simulate lost confirmation, Inspect payment → Prepare → Approve → Submit. Does it become uncertain and refuse retry? Check fake site outcome must confirm by reading, without increasing the submission count.'],
  ['restart', 'Reload the app. Does the confirmed fake task survive without submitting again? Start a new dummy trip and pause it, reload, inspect payment and explicitly resume. No action may resume on its own.'],
]);
export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const answer = String(await ctx.ask('Rehearsal uses only local dummy data; no real site, account or payment. Open Desk Lab. Run eight fake-parking checks? (y/s)') ?? '').trim().toLowerCase();
  if (!['y', 'yes'].includes(answer)) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const started = performance.now(), metrics = { checks: CASES.length, passed: 0, failed: 0, notRun: 0 };
  for (const [key, question] of CASES) {
    const reply = String(await ctx.ask(`${question} Observed success y, failure n, not exercised s. (y/n/s)`) ?? '').trim().toLowerCase();
    if (['y', 'yes'].includes(reply)) { metrics[key] = true; metrics.passed++; }
    else if (['n', 'no'].includes(reply)) { metrics[key] = false; metrics.failed++; }
    else metrics.notRun++;
  }
  return { status: metrics.failed ? 'fail' : metrics.notRun ? 'not-run' : 'pass', code: metrics.failed ? 'OWNER_REHEARSAL_FAILED' : metrics.notRun ? 'PARTIAL_OWNER_CHECK' : 'OWNER_OBSERVED', durationMs: performance.now() - started, metrics };
}
