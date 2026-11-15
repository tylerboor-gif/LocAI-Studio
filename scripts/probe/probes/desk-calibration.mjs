// Probe (v6.8.7.3, desk-1): the work area was marked and saved. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyCalibration } from './desk-lib.mjs';

export const ASK_CALIBRATION = 'In LocAI → Test Lab → Desk Lab, press Start. Then mark the four corners of your work area on the picture (or press “Recalibrate” if you did it before). Answer y when the corners are saved, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_CALIBRATION);
  return r.result ?? classifyCalibration(r.rows);
}
