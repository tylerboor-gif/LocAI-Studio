// Probe (v6.8.7.3, desk-2; v6.8.8 D1R: views now come from a capture from the hand): views added to a picked-up object's copy while it is held steady and turned (a measurement). Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifySides } from './desk2-lib.mjs';

export const ASK_SIDES = 'In LocAI → Test Lab → Desk Lab: hold an object up to the camera in one hand, press “Capture what I’m holding” on the camera picture (or the C key), hold it steady for a couple of seconds, then slowly turn it so the camera sees its other sides, and set it down. Answer y when you have done it, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SIDES);
  return r.result ?? classifySides(r.rows);
}
