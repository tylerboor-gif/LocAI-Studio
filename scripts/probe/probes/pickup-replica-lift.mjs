// Probe (v6.8.7.3 D7, pickup-b): one lift on Ty's desk. Was a still taken, was an object found in his hand, how big is the
// cut-out, and how long from the Expand gesture to the copy on the stage? Ty holds something up and makes the gesture; the
// probe reads the Desk Lab's own lift records back (pickup-replica-lib.mjs). Numbers, flags and codes only: no picture.
import { launcher, sleep } from './launcher-client.mjs';
import { replicaRows, classifyLift } from './pickup-replica-lib.mjs';

export const ASK_LIFT = 'Lifting an object: in LocAI → Test Lab → Desk Lab, press Start. Hold something in one hand in view of the desk webcam and keep it still until a border appears around it, then raise it toward the camera (or press "Lift what I’m holding"). Wait for the copy. Then put something on the desk, frame it with both hands until a border appears, and widen your hands. Leave the Desk Lab running. Answer y when you have tried it, or s to skip. (y/s)';
export const ASK_SAW = 'Did a copy of just the object (not the whole desk) appear on the picture? (y/n)';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_LIFT) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? 1500);
  const { rows, notRunning } = await replicaRows(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const saw = String(await ctx.ask(ASK_SAW) ?? '').trim().toLowerCase();
  return classifyLift(rows, saw === 'y' || saw === 'yes' ? true : saw === 'n' || saw === 'no' ? false : null);
}
