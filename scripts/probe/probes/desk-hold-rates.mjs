// Probe (v6.8.7.3, desk-1): how steadily a pinch and a fist keep hold of a copy while it is carried. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyHoldRates } from './desk-lib.mjs';

export const ASK_HOLD_RATES = 'In LocAI → Test Lab → Desk Lab, with a copy on the stage: grab it and carry it across the picture three times with a pinch (thumb and finger together), then three times with a fist. Answer y when done, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_HOLD_RATES);
  return r.result ?? classifyHoldRates(r.rows);
}
