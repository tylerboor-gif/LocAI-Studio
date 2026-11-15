// Probe (v6.8.7.3, desk-1): how fast the Desk Lab keeps up while a hand moves: analysed frames a second, delay and processor use. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifySpeed } from './desk-lib.mjs';

export const ASK_SPEED = 'In LocAI → Test Lab → Desk Lab, with it running (press Start if it is not), move one hand around in view of the camera for 20 seconds. Answer y after the 20 seconds, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SPEED, { own: true });
  return r.result ?? classifySpeed(r.rows);
}
