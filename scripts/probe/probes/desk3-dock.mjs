// Probe (v6.8.8 D2, stage desk-3, part dock): Mini TAI's placements, counted while Ty scrolls a chat that has an
// artifact. Cause named by the planner (J): with no clean spot the Mini re-decided after every scroll settle, resize,
// route and matching mutation, and moved or changed size on soft overlap alone; which trigger Ty sees was not proven.
// The page counts every placement (src/components/tai/dockStats.ts) and writes numbers-only `tai-dock` rows; this part
// reads them for this exact commit, since its own question (desk-lib.mjs, desk3-lib.mjs classifyDock). No content, no
// position, no name.
import { askThenRead } from './desk-lib.mjs';
import { classifyDock } from './desk3-lib.mjs';

export const DOCK_STEPS = [
  'Mini TIA while a chat scrolls. About 2 minutes, no spend.',
  ' 1. Open any chat in LocAI that has an artifact (in its space › its chat list › the chat).',
  ' 2. Open the artifact in that chat (click it), so it shows beside the chat.',
  ' 3. Scroll the chat up and down for about 20 seconds, with Mini TIA on the screen.',
  ' 4. Come back to this window.',
];
export const ASK_DOCK = 'When you have scrolled for about 20 seconds, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to scroll a chat with an artifact for 20 seconds');
  const r = await askThenRead(ctx, ASK_DOCK, { steps: DOCK_STEPS, own: true });
  ctx.event?.('reading the Mini TIA placement rows');
  return r.result ?? classifyDock(r.rows);
}
