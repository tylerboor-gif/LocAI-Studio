// Probe (v6.8.7.3 D7, pickup-b): TAI is shown a lifted object only when Ty enlarges it. Ty lifts an object, handles the
// copy for a while (nothing may be sent), then enlarges it with a Qwen conversation running. The probe reads the Desk
// Lab's records: every look must carry `expanded`, and at least one must have happened. LOOK_WITHOUT_EXPAND is the
// failure this guards against. If TAI had no conversation that can see, the step is NOT RUN (TAI_COULD_NOT_LOOK), never
// a pass. Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { SAMPLE_SETTLE_MS } from './hands-workspace-evidence.mjs';
import { replicaRows, classifyLook } from './pickup-replica-lib.mjs';

export const ASK_LOOK = 'TIA looks only when you enlarge: start a conversation with TIA on a Qwen option. In the Desk Lab (running), lift an object, then move the copy around for about ten seconds. Then make the Expand gesture (or press "Enlarge for TIA") and wait for TIA to answer. Answer y when she has answered, or s to skip. (y/s)';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_LOOK) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? SAMPLE_SETTLE_MS);
  const { rows, notRunning } = await replicaRows(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  return classifyLook(rows);
}
