// Probe (v6.8.7.3, desk-1): three different things set down in the work area are each outlined and numbered. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyObjects } from './desk-lib.mjs';

export const ASK_OBJECTS = 'In LocAI → Test Lab → Desk Lab, with it running and your work area marked, set three different things down in the work area, one at a time. After each one, take your hand away and wait until it gets an outline and a number. Answer y after the third, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_OBJECTS);
  return r.result ?? classifyObjects(r.rows);
}
