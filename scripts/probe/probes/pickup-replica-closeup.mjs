// Probe (v6.8.7.3 D7, pickup-b): the iPhone as the close-up camera. What does holding it ready cost (LocAI Senses'
// processor use, the Mac's thermal state), does it disturb the desk webcam's hand tracking (frames per second with and
// without it), and how long from gesture to still for each camera? Ty makes two short runs, one with Close-ups set to
// the desk webcam and one with the iPhone; the probe compares the Desk Lab's own records. If standby disturbs the
// webcam or costs too much, the code says so and "Keep the iPhone ready" should be turned off (it then starts on
// demand and shows "Getting the close-up…"). Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { SAMPLE_SETTLE_MS } from './hands-workspace-evidence.mjs';
import { replicaRows, classifyCloseUp } from './pickup-replica-lib.mjs';

export const ASK_CLOSEUP = 'The iPhone as close-up camera (skip if no iPhone is connected as a camera). In the Desk Lab: 1) set Close-ups to "Desk webcam", press Start, keep a hand in view for 10 seconds, lift an object once, press Stop. 2) Set Close-ups to "iPhone" (leave "Keep the iPhone ready" on), press Start, keep a hand in view for 10 seconds, lift an object twice, press Stop. Answer y when both runs are done, or s to skip. (y/s)';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_CLOSEUP) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? SAMPLE_SETTLE_MS);
  const { rows, notRunning } = await replicaRows(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  // The Mac's own thermal state right after the standby run (nominal or not); unknown when the launcher can't say.
  const health = await launcher(ctx, '/tai/insights/health');
  const thermal = health.ok && typeof health.body?.thermalState === 'string' ? health.body.thermalState === 'nominal' : null;
  return classifyCloseUp(rows, thermal);
}
