// Probe (v6.8.7.3, desk-2; v6.8.8 D1: views now come from guided capture): views added to a picked-up object's copy while it is held steady and turned (a measurement). Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifySides } from './desk2-lib.mjs';

export const ASK_SIDES = 'In LocAI → Test Lab → Desk Lab: point at an object until its copy lifts off, press Enlarge, pick the object up, hold it steady in view of the camera for a couple of seconds, then slowly turn it so the camera sees its other sides, and set it down. Answer y when you have done it, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SIDES);
  return r.result ?? classifySides(r.rows);
}
