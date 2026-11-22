// Probe (v6.8.7.3, desk-2): dropping a copy on TAI is a look at that object, with a conversation on and with none. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifyHandToTai } from './desk2-lib.mjs';

export const ASK_HAND = 'In LocAI → Test Lab → Desk Lab: lift an object so its copy appears, close a hand on the copy, carry it onto TIA on the camera picture and open your hand. Do this twice: once with a conversation with TIA on, and once with it ended. Answer y when you have done both, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_HAND);
  return r.result ?? classifyHandToTai(r.rows);
}
