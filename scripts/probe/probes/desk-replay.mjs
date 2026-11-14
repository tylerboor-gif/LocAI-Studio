// Probe (v6.8.7.3, desk-1): a test clip is recorded and replayed through the Desk Lab. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyReplay } from './desk-lib.mjs';

export const ASK_REPLAY = 'In LocAI → Test Lab → Desk Lab, press “Record a test clip” and set one thing down during the ten seconds. Wait for “Clip saved”, then press Stop, press “Replay the last clip” and wait until it says the clip finished. Answer y when the replay is done, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_REPLAY);
  return r.result ?? classifyReplay(r.rows);
}
