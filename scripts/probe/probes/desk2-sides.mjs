// Probe (v6.8.7.3, desk-2): more sides added to a picked-up object while it is held steady and turned (a measurement). Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifySides } from './desk2-lib.mjs';

export const ASK_SIDES = 'In LocAI → Test Lab → Desk Lab: pick an object up, hold it steady in view of the camera for a couple of seconds, then slowly turn it so the camera sees its other sides. Answer y when you have done it, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SIDES);
  return r.result ?? classifySides(r.rows);
}
