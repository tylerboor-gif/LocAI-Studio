// Probe (v6.8.7.3, desk-1): the desk with no hands in view: how much the picture shimmers on its own. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyReferenceNoise } from './desk-lib.mjs';

export const ASK_REFERENCE_NOISE = 'In LocAI → Test Lab → Desk Lab, with it running (press Start if it is not), keep both hands out of view of the camera for 12 seconds. Do not move anything on the desk. Answer y after the 12 seconds, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_REFERENCE_NOISE, { own: true });
  return r.result ?? classifyReferenceNoise(r.rows);
}
