// Probe (v6.8.8 D2, stage desk-3, part handling): handling a copy already on the stage. Ty grabs it and moves it five
// times, pushes it away from him five times and swipes it sideways five times; when a push or a swipe lets it go he puts
// it back from Kept objects. The probe reads the Desk Lab's own rows for this exact commit, since its own question
// (desk-lib.mjs, desk3-lib.mjs classifyHandling): grabs, drops and how each happened (read open, or the hand not seen),
// the hold rates, pushes and swipes fired, and for every open-hand move that started on the copy its distance, speed,
// angle from "away from you", whether it stayed read open and the test it failed. Numbers and codes only: no picture,
// no name, no owner text.
// Why (Checkpoint D1R on 0b8d67c7): a held copy was let go by an unclear frame, and the push had never fired on Ty's Mac.
import { askThenRead } from './desk-lib.mjs';
import { classifyHandling } from './desk3-lib.mjs';

const LAB = 'LocAI › Hub › Test Lab › Desk Lab';
export const HANDLING_STEPS = [
  'Desk Lab, handling a copy. About 5 minutes, no spend.',
  ` 1. Press ${LAB} › Camera › Start.`,
  ` 2. Press ${LAB} › Kept objects › What’s kept on this Mac › Put on the stage, on the object you kept.`,
  ' 3. Close your hand on the copy, move it across the camera picture, then open your hand. Do this five times.',
  ` 4. Each time a push or a swipe lets the copy go, press ${LAB} › Kept objects › What’s kept on this Mac › Put on the stage.`,
  ' 5. Rest an open hand on the copy, then push it away from you, fast. Do this five times.',
  ' 6. Rest an open hand on the copy, then swipe it sideways, fast. Do this five times.',
  ` 7. Press ${LAB} › Camera › Stop and come back to this window.`,
];
export const ASK_HANDLING = 'When you have done steps 1 to 7, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to grab, push and swipe a copy five times each');
  const r = await askThenRead(ctx, ASK_HANDLING, { steps: HANDLING_STEPS, own: true });
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyHandling(r.rows);
}
