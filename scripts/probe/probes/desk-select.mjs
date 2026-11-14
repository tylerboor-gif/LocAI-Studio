// Probe (v6.8.7.3, desk-1): objects selected by pointing, and by closing an open hand over one. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifySelect } from './desk-lib.mjs';

export const ASK_SELECT = 'In LocAI → Test Lab → Desk Lab, with your three things on the desk: point at each one in turn with your index finger out and the other fingers curled, and hold still until it is selected. Then select one by closing an open hand over it. Answer y when done, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SELECT);
  return r.result ?? classifySelect(r.rows);
}
