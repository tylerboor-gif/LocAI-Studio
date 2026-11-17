// Probe (v6.8.7.3 D6, pickup-b): the Desk Lab's smoothness on Ty's Mac after Gate 4, from its own readouts: the picture's
// frame rate, analysed frames per second with and without a hand (adaptive: 15 and 5), the joints' delay, Vision time
// and LocAI Senses' processor use, over a 20-second run Ty makes, plus Ty's own yes/no on whether it looked smooth.
// "Before": the old path (every frame as a JPEG in base64 JSON) was removed in this gate, so it can't be run again here;
// the before figures are the earlier receipts (ready-b `desk-lab-tracking`) and the readouts Ty saw. `beforeMeasured`
// is false on every receipt. Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { SAMPLE_SETTLE_MS } from './hands-workspace-evidence.mjs';
import { deskSummaries, performanceOf } from './pickup-desk-lib.mjs';

export const SECONDS = 20;
export const ASK_RUN = `Desk Lab speed: in LocAI → Test Lab → Desk Lab, press Start (Stop and Start again if it is still running). For ${SECONDS} seconds, move one hand around in view, then take it out of view for a few seconds, then press Stop. Answer y when you have pressed Stop, or s to skip. (y/s)`;
export const ASK_SMOOTH = 'Did the video look smooth, with the hand skeleton keeping up with your hand? (y/n)';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_RUN) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? SAMPLE_SETTLE_MS);
  const { rows, notRunning } = await deskSummaries(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const smooth = String(await ctx.ask(ASK_SMOOTH) ?? '').trim().toLowerCase();
  return performanceResult(rows, smooth === 'y' || smooth === 'yes' ? true : smooth === 'n' || smooth === 'no' ? false : null);
}

export function performanceResult(rows, ownerSmooth) {
  const metrics = performanceOf(rows);
  if (ownerSmooth !== null) metrics.ownerSmooth = ownerSmooth;
  if (!rows.length) return { status: 'not-run', code: 'NO_DESK_LAB_STATUS', metrics };
  if (!metrics.trackedSeconds) return { status: 'fail', code: 'SENSES_NOT_TRACKING', metrics };
  if (metrics.seconds < SECONDS / 2) return { status: 'fail', code: 'RUN_TOO_SHORT', metrics };
  if (ownerSmooth === false) return { status: 'fail', code: 'OWNER_SAW_STUTTER', metrics };
  if (!metrics.handSeconds) return { status: 'fail', code: 'NO_HAND_IN_VIEW', metrics };
  return { status: 'pass', code: ownerSmooth ? 'MEASURED_OWNER_SMOOTH' : 'MEASURED', metrics };
}
