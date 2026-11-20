// Probe (v6.8.8 D0, stage desk-3-capture-measure): the held-object cut-out measured on the desk camera. Ty turns the
// Desk Lab's "Measure held objects" switch on, holds up three objects and turns each; the probe reads the Desk Lab's own
// rows back for this exact commit (desk-lib.mjs, desk3-lib.mjs). Numbers and codes only: no picture, no name, no owner text.
// The one question of the stage; desk3-capture-measure-closeup reads the same run without asking again.
import { askThenRead } from './desk-lib.mjs';
import { classifyDeskMeasure } from './desk3-lib.mjs';

export const ASK_MEASURE = 'About 10 minutes, no spend. In LocAI › Test Lab › Desk Lab: under “Seeing what it saw”, turn “Measure held objects” on. ' +
  'Leave “Close-ups” as you have it (the iPhone is measured too if it is chosen there). Press Start, and mark the corners if it asks. ' +
  'Then, for each of three objects: set it down inside the work area and wait for its number, point at it and keep pointing until its copy lifts off, enlarge the copy (pull it apart with both hands, or press Enlarge), ' +
  'pick the object up (held objects are tried only then) and follow the preview: raise it toward the camera, turn it slowly all the way round, turn it over; then set it down again and press “Select another”. ' +
  'Press Stop, turn “Measure held objects” off, and answer y here (or s to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to hold up three objects');
  const r = await askThenRead(ctx, ASK_MEASURE);
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyDeskMeasure(r.rows);
}
