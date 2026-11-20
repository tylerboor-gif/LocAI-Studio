// Probe (v6.8.8 D1R, stage desk-3, part capture): capture from the hand, three objects, one at a time. Ty holds a thing
// up and presses the one control on the camera picture; from there the picture guides him and he touches nothing; he
// sets it down and its copy is made. Nothing is selected, lifted or enlarged, and no gesture is asked for. The probe
// reads the Desk Lab's own rows back for this exact commit (desk-lib.mjs, desk3-lib.mjs): views kept per capture, reasons
// for the tries that kept nothing, how each capture ended, the time taken. Numbers and codes only: no picture, no name,
// no owner text.
// Why it was rewritten (Ty at Checkpoint D1 on bbcd6612): he could not do most of the old steps; they assumed selecting,
// lifting and enlarging work better than they do. Numbered steps, one line each, the full path to anything pressed; it
// prints "object N of 3 done" as each capture ends; one short question at the end.
import { askThenRead } from './desk-lib.mjs';
import { classifyCapture, captureProgress } from './desk3-lib.mjs';

const LAB = 'LocAI › Hub › Test Lab › Desk Lab';
export const CAPTURE_STEPS = [
  'Desk Lab, capture from the hand. About 6 minutes, no spend.',
  `First close spare browser tabs, and leave ${LAB} › Camera › Gesture sensitivity on Normal.`,
  ` 1. Open ${LAB} and press ${LAB} › Camera › Start.`,
  ' 2. Pick up object 1 and hold it up to the camera in one hand.',
  // v6.8.8 D2: the cut now keeps what is new at the hand, so a thing held low over the desk is fine
  ' 3. Hold it however is natural, including low over the desk.',
  ` 4. Press ${LAB} › the camera picture › Capture what I’m holding (or the C key).`,
  ' 5. From here read the camera picture only and touch nothing: raise it, turn it slowly all the way round, turn it over.',
  ' 6. Set the object down and take your hand out of the picture. This window prints “object 1 of 3 done”.',
  ' 7. Do steps 2 to 6 with object 2, then with object 3.',
  ' 8. Leave the last copy on the camera picture and the Desk Lab running, and come back to this window.',
];
export const ASK_CAPTURE = 'When “object 3 of 3 done” has printed, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to capture three objects from the hand');
  const said = new Set();
  const r = await askThenRead(ctx, ASK_CAPTURE, { steps: CAPTURE_STEPS, watch: rows => captureProgress(rows, said) });
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyCapture(r.rows);
}
