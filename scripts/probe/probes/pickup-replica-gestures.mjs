// Probe (v6.8.7.3 D7, pickup-b): each of the six new gestures recognised once on Ty's desk: pinch and drag (move),
// two-hand twist (rotate), pinch and hold (loupe), flick to the edge (dock), open-palm push (dismiss), wrist turn (flip).
// Ty performs them when asked; the probe reads the Desk Lab's gesture records back. A gesture that was never recognised
// is named by a flag (missingMove, …). Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { replicaRows, classifyGestures } from './pickup-replica-lib.mjs';

export const ASK_GESTURES = 'The copy’s gestures: with the Desk Lab running and a copy on the stage (lift one, turn the object over and lift again so it has two sides), do each of these once, resting your hands in between (your other hand can stay in view): 1) pinch the copy and drag to move it; 2) pinch with both hands and turn them to rotate it; 3) pinch the copy and hold still for a second to open the magnifier; 4) turn your open hand over to flip it; 5) pinch the copy, drag it to a side edge and let go to put it on the shelf, then click it on the shelf to bring it back; 6) push an open palm toward the camera to let it go. Answer y when you have done them, or s to skip. (y/s)';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const since = (ctx.now ?? Date.now)();
  const a = String(await ctx.ask(ASK_GESTURES) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await sleep(ctx.settleMs ?? 1500);
  const { rows, notRunning } = await replicaRows(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  return classifyGestures(rows);
}
