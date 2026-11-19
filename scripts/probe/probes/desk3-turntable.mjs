// Probe (v6.8.8 D1, stage desk-3, part turntable): a captured copy steps through every view by gesture, and a kept
// object comes back with its turntable. Ty does it; the probe reads the Desk Lab's own rows back for this exact commit
// (desk-lib.mjs, desk3-lib.mjs). Numbers and codes only: no picture, no name, no owner text. One instruction, one answer.
import { askThenRead } from './desk-lib.mjs';
import { classifyTurntable } from './desk3-lib.mjs';

export const ASK_TURNTABLE = 'About 4 minutes, no spend. In LocAI › Hub › Test Lab › Desk Lab, still running: click one captured copy on the shelf to bring it back. ' +
  'Close a hand on it and turn your wrist slowly until every view has come round; roll your wrist over to see the turned-over views, and turn through those too. ' +
  'Then press Keep beside the copy, press “Let it go”, open “Kept objects” › “What’s kept on this Mac”, press “Put on the stage” on it, and press “Next view” until it has gone round. ' +
  'Press Stop and answer y here (or s to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to turn a captured copy and a kept one');
  const r = await askThenRead(ctx, ASK_TURNTABLE);
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyTurntable(r.rows);
}
