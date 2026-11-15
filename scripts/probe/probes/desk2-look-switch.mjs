// Probe (v6.8.7.3, desk-2): with "Let TAI see the desk while the Desk Lab is on" switched off, 'what is this?' must not attach a look. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifyLookSwitch } from './desk2-lib.mjs';

export const ASK_SWITCH = 'In LocAI → Test Lab → Desk Lab, in the settings on the right, turn OFF "Let TAI see the desk while the Desk Lab is on". Then, with the Desk Lab running and a conversation with TAI on, point at an object until it is selected and say out loud, "what is this?". Answer y once you have asked, and only then turn the setting back ON. (y/s)';

// own: true, so only the question asked here counts, never the looks earlier steps made with the switch on.
export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_SWITCH, { own: true });
  return r.result ?? classifyLookSwitch(r.rows);
}
