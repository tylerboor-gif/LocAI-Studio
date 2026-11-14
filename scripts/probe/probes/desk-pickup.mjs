// Probe (v6.8.7.3, desk-1): picking a selected object up peels a copy off where it lay. Ty does it in the Desk Lab; the probe reads the Desk Lab's own rows back for this exact
// commit (desk-lib.mjs). Numbers, flags and codes only: no picture, no name, no owner text.
import { askThenRead, classifyPickup, answeredYes, answeredNo } from './desk-lib.mjs';

export const ASK_PICKUP = 'In LocAI → Test Lab → Desk Lab, with one thing selected: pick it up and carry it out of its spot, and watch for its copy to peel off where it lay. Answer y when you have tried it, or s to skip. (y/s)';
export const ASK_SAW = "Did a copy of just that object stay behind? (y/n)";

export async function run(ctx) {
  const r = await askThenRead(ctx, ASK_PICKUP);
  if (r.result) return r.result;
  const a = await ctx.ask(ASK_SAW);
  return classifyPickup(r.rows, answeredYes(a) ? true : answeredNo(a) ? false : null);
}
