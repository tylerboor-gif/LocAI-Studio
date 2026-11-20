// Probe (v6.8.8 D1R, stage desk-3, part turntable): the copy the last capture made shows every view with the arrow keys,
// is kept, let go, put back from Kept objects with its turntable, and shows its views again. No gesture is asked for.
// Ty does it; the probe reads the Desk Lab's own rows back for this exact commit (desk-lib.mjs, desk3-lib.mjs). Numbers
// and codes only: no picture, no name, no owner text.
// Numbered steps, one line each, the full path to anything pressed; one short question at the end.
import { askThenRead } from './desk-lib.mjs';
import { classifyTurntable } from './desk3-lib.mjs';

const LAB = 'LocAI › Hub › Test Lab › Desk Lab';
export const TURNTABLE_STEPS = [
  'Desk Lab, the turntable. About 4 minutes, no spend.',
  'The Desk Lab is still running from the part before, with the last copy on the camera picture.',
  ' 1. Press the right arrow key until the line at the bottom of the camera picture has shown every view and is back at the first.',
  ` 2. Press ${LAB} › Keep (in the row under the camera picture; leave the name as it is).`,
  ` 3. Press ${LAB} › Let it go.`,
  ` 4. Open ${LAB} › Kept objects › What’s kept on this Mac.`,
  ` 5. Press ${LAB} › Kept objects › What’s kept on this Mac › Put on the stage, on the object you just kept.`,
  ' 6. Press the right arrow key again until every view has shown and it is back at the first.',
  ` 7. Press ${LAB} › Camera › Stop and come back to this window.`,
];
export const ASK_TURNTABLE = 'When you have done steps 1 to 7, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to step a captured copy and a kept one with the arrow keys');
  const r = await askThenRead(ctx, ASK_TURNTABLE, { steps: TURNTABLE_STEPS });
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyTurntable(r.rows);
}
