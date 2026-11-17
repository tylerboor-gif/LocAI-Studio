// Probe (v6.8.7.3 D6, pickup-b): can the Desk Lab page and LocAI Senses use the desk webcam at the same time on Ty's Mac?
// The page shows the camera with the browser's own video while Senses analyses the same camera for hand joints. A probe
// can't open a browser camera, so it asks Ty to start the Desk Lab and reads back the Desk Lab's own per-second status
// (pickup-desk-lib.mjs). shareWorks true: both ran together for at least 3 s and the page never fell back. Otherwise the
// receipt says why (reason* flags) and whether Senses' preview took over. Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { SAMPLE_SETTLE_MS } from './hands-workspace-evidence.mjs';
import { deskSummaries, classifyShare } from './pickup-desk-lib.mjs';

export const ASK_START = 'Desk Lab camera sharing: open LocAI → Test Lab → Desk Lab, choose your desk webcam and press Start. Hold one hand in view for about 10 seconds and leave it running. The camera turns on only for this; nothing is saved. Answer y when it has run for 10 seconds, or s to skip. (y/s)';
export const ASK_STOP = 'Thanks. You can press Stop in the Desk Lab now. Press Enter to finish.';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_START) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? SAMPLE_SETTLE_MS);   // the last summary reaches the store
  const { rows, notRunning } = await deskSummaries(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  await ctx.ask(ASK_STOP);
  return classifyShare(rows);
}
