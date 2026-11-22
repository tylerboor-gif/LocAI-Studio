// Probe (v6.8.7.3, desk-2): 'where do I start?' with several things on the desk: TAI looks at the desk and outlines a part by its number. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs, desk2-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, answeredYes, answeredNo } from './desk-lib.mjs';
import { classifyWhereToStart } from './desk2-lib.mjs';

export const ASK_START = 'In LocAI → Test Lab → Desk Lab, with the Desk Lab running, a conversation with TIA on, and at least three different things set on the desk (each outlined and numbered): ask out loud, "where do I start?". Wait for TIA to finish. Answer y when you have done it, or s to skip. (y/s)';
export const ASK_OUTLINE = 'Did TIA outline the part she was talking about? (y/n)';

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_START);
  if (r.result) return r.result;
  const a = await ctx.ask(ASK_OUTLINE);
  return classifyWhereToStart(r.rows, answeredYes(a) ? true : answeredNo(a) ? false : null);
}
