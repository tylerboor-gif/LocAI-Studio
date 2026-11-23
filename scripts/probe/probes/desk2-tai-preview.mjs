// Probe (v6.8.7.3, desk-2): TAI on the preview: he arrives, moves out of the hands' way and turns toward the selected object. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, answeredYes, answeredNo } from './desk-lib.mjs';
import { classifyTaiPreview } from './desk2-lib.mjs';

export const ASK_TAI = 'In LocAI → Test Lab → Desk Lab: press Start. Watch for TIA to fly onto the camera picture. Then slowly move one hand over the spot where she is sitting, and afterwards put an object on the desk and select it by pointing at it. Answer y when you have done all three, or s to skip. (y/s)';
export const ASK_SAW = 'Was TIA on the camera picture and out of your hands\' way? (y/n)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_TAI);
  if (r.result) return r.result;
  const a = await ctx.ask(ASK_SAW);
  return classifyTaiPreview(r.rows, answeredYes(a) ? true : answeredNo(a) ? false : null);
}
