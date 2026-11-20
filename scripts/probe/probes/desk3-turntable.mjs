// Probe (v6.8.8 D1, stage desk-3, part turntable): a captured copy steps through every view by gesture, and a kept
// object comes back with its turntable. Ty does it; the probe reads the Desk Lab's own rows back for this exact commit
// (desk-lib.mjs, desk3-lib.mjs). Numbers and codes only: no picture, no name, no owner text.
// D1 correction: numbered steps, one line each, the full path to anything pressed; one short question at the end.
import { askThenRead } from './desk-lib.mjs';
import { classifyTurntable } from './desk3-lib.mjs';

const LAB = 'LocAI › Hub › Test Lab › Desk Lab';
export const TURNTABLE_STEPS = [
  'Desk Lab, the turntable. About 4 minutes, no spend.',
  'The Desk Lab is still running from the part before.',
  ' 1. Click a captured copy on the shelf at the side of the preview. It comes back onto the preview.',
  ' 2. Close a hand on it and turn your wrist slowly. Each dot at the bottom of the preview is one view: go all the way round.',
  ' 3. If the line at the bottom counts turned-over views, roll your wrist over and turn through those too.',
  ` 4. Press ${LAB} › Keep (in the row of chips under the preview).`,
  ` 5. Press ${LAB} › Let it go.`,
  ` 6. Open ${LAB} › Kept objects › What’s kept on this Mac and press Put on the stage on that object.`,
  ' 7. Press the right arrow key until the dots at the bottom of the preview have gone all the way round.',
  ` 8. Press ${LAB} › Camera › Stop and come back to this window.`,
];
export const ASK_TURNTABLE = 'When you have done steps 1 to 8, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to turn a captured copy and a kept one');
  const r = await askThenRead(ctx, ASK_TURNTABLE, { steps: TURNTABLE_STEPS });
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyTurntable(r.rows);
}
