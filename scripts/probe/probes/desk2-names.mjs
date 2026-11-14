// Probe (v6.8.7.3, desk-2): an object named two ways: a name TAI suggested, accepted by a tap; and a name Ty says. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifyNames } from './desk2-lib.mjs';

export const ASK_NAMES = 'In LocAI → Test Lab → Desk Lab: when TAI suggests a name for an object (it shows beside the number), tap it to accept it. Then pick another object and say out loud, "call this the …" with a name of your own. Answer y when you have done both, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_NAMES);
  return r.result ?? classifyNames(r.rows);
}
