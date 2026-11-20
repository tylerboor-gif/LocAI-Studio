// Probe (v6.8.8 D0, stage desk-3-capture-measure): the held-object cut-out measured on the desk camera. Ty turns the
// Desk Lab's "Measure held objects" switch on, holds up three objects and turns each; the probe reads the Desk Lab's own
// rows back for this exact commit (desk-lib.mjs, desk3-lib.mjs). Numbers and codes only: no picture, no name, no owner text.
// The one question of the stage; desk3-capture-measure-closeup reads the same run without asking again.
import { askThenRead } from './desk-lib.mjs';
import { classifyDeskMeasure } from './desk3-lib.mjs';

export const ASK_MEASURE = 'About 10 minutes, no spend. In LocAI › Test Lab › Desk Lab: under “Seeing what it saw”, turn “Measure held objects” on. ' +
  'Leave “Close-ups” as you have it (the iPhone is measured too if it is chosen there). Press Start, and mark the corners if it asks. ' +
  'Then, for each of three objects: hold it up to the camera in one hand, press “Capture what I’m holding” on the camera picture (or the C key; held objects are tried only during a capture), ' +
  'and follow the picture: raise it toward the camera, turn it slowly all the way round, turn it over; then set it down and take your hand out of the picture. ' +
  'Press Stop, turn “Measure held objects” off, and answer y here (or s to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to hold up three objects');
  const r = await askThenRead(ctx, ASK_MEASURE);
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyDeskMeasure(r.rows);
}
