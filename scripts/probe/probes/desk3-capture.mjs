// Probe (v6.8.8 D1, stage desk-3, part capture): guided capture of three objects. Ty lifts each, enlarges its copy,
// presses "See more of it" and follows the prompts; the probe reads the Desk Lab's own rows back for this exact commit
// (desk-lib.mjs, desk3-lib.mjs): views kept per object, reasons for the tries that kept nothing, time taken.
// Numbers and codes only: no picture, no name, no owner text. One instruction, one answer.
import { askThenRead } from './desk-lib.mjs';
import { classifyCapture } from './desk3-lib.mjs';

export const ASK_CAPTURE = 'About 6 minutes, no spend. In LocAI › Hub › Test Lab › Desk Lab: press Start, and mark the corners if it asks. ' +
  'Then, for each of three objects: set it down inside the work area and wait for its number; pick it up so its copy appears (or point at it and hold, or press Lift on its tag); ' +
  'press Enlarge, then “See more of it”; follow the prompts one at a time (raise it to the camera; turn it slowly one way, all the way round; press “Next step” and turn it over); ' +
  'press Done, set the object down, and press “Put on the shelf”. Leave the Desk Lab running and answer y here (or s to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to capture three objects');
  const r = await askThenRead(ctx, ASK_CAPTURE);
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyCapture(r.rows);
}
