// Owner-observed fake-site behavior, never approval of a real purchase or a checkpoint.
export const CASES = Object.freeze([
  ['handoffs', 'In TIA Activity → Actions → Parking simulation, choose Sign-in and CAPTCHA handoffs and Start Simulation. Follow the on-screen guide. Did each handoff stop for you and require your own handoff button, without a password field or an automated CAPTCHA?'],
  ['exactTerms', 'On the Review booking step, are airport/lot, dates/timezone, vehicle/options, total including fees and material terms shown before Approve and simulate booking? Nothing should submit before your approval.'],
  ['stopResume', 'Pause before approval, then use Resume simulation. Did the UI preserve your place, refresh the proposal and wait for your approval, with no automatic submission?'],
  ['priceRevision', 'Use Practice changes to change the price or covered-parking requirement. Did the guide stop using the old proposal, show the updated details, and require a new approval?'],
  ['gestureTakeover', 'Leave an unfinished simulation for Desk Lab and test a swipe. Return to TIA Activity. Was the simulation paused with old approval revoked, requiring explicit resume?'],
  ['fakeConfirmation', 'Complete the normal on-screen flow and check its simulated email. Does View receipt in history open an actual, clearly marked simulation receipt with the exact approval and outcome? A missing email must not create another booking.'],
  ['uncertainRecovery', 'Start another simulation using A lost confirmation and follow the guide. After its uncertain result, reload, return to Parking simulation and press Check booking outcome. Did it confirm without increasing the durable attempt count, while history retained the original uncertain receipt and later check?'],
  ['restart', 'Reload after confirmation: does it survive without another submission? Pause an unfinished simulation, reload and resume explicitly: does the guide continue from your saved place?'],
]);
export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const answer = String(await ctx.ask('Rehearsal uses only local dummy data; no real site, account or payment. Open TIA Activity → Actions → Parking simulation. The app guides each simulation. Run eight observed checks? (y/s)') ?? '').trim().toLowerCase();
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
