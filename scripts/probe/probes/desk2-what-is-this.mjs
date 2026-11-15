// Probe (v6.8.7.3, desk-2): 'what is this?' while pointing at an object attaches a look at that object. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead } from './desk-lib.mjs';
import { classifyWhatIsThis } from './desk2-lib.mjs';

export const ASK_WHAT = 'In LocAI → Test Lab → Desk Lab, with the Desk Lab running and a conversation with TAI on: point at one object on the desk until it is selected, and say out loud, "what is this?". Wait for TAI to answer. Answer y when you have done it, or s to skip. (y/s)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_WHAT);
  return r.result ?? classifyWhatIsThis(r.rows);
}
