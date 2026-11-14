// Probe (v6.8.7.3, desk-1): the six ways of handling a copy on the stage: grab, move, turn, two hands, shove, dock. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyHandling } from './desk-lib.mjs';

export const ASK_HANDLING = 'In LocAI → Test Lab → Desk Lab, with a copy on the stage: (1) close a hand on it and move it; (2) twist your wrist while holding it; (3) close both hands on it and turn and stretch it; (4) let go, then shove it away with a fast open hand; (5) lift another copy and let go of it at a side edge of the stage (the shelf). Answer y when done, or s to skip. (y/s)';
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_HANDLING);
  return r.result ?? classifyHandling(r.rows);
}
