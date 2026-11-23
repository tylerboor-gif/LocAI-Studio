// Probe (v6.8.8 D0, stage desk-3-capture-measure): the same run as desk3-capture-measure, the close-up camera's stills.
// No question: it reads the rows recorded since the stage's desk question (desk-lib.mjs), only when Ty answered it.
import { launcher } from './launcher-client.mjs';
import { deskRows, deskStageBegan } from './desk-lib.mjs';
import { classifyCloseUpMeasure } from './desk3-lib.mjs';

export async function run(ctx) {
  const since = deskStageBegan(ctx);
  if (since == null) return { status: 'not-run', code: 'OWNER_SKIPPED' };   // the desk question was not answered y
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  ctx.event?.('reading the Desk Lab rows');
  const { rows, notRunning } = await deskRows(ctx, since);
  if (notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  return classifyCloseUpMeasure(rows);
}
