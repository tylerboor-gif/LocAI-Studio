// Probe (v6.8.8 D1, stage desk-3, part capture): guided capture of three objects, one at a time. Ty sets each down, lifts
// its copy, enlarges it and picks the object up; from there the preview guides him and he touches nothing. The probe
// reads the Desk Lab's own rows back for this exact commit (desk-lib.mjs, desk3-lib.mjs): views kept per object, reasons
// for the tries that kept nothing, time taken. Numbers and codes only: no picture, no name, no owner text.
// D1 correction (Ty's run on 0ae77481: one long sentence, told to enlarge before lifting, scrolling between steps):
// numbered steps, one line each, the full path to anything pressed; it prints "object 1 of 3 done" as each capture
// ends; one short question at the end.
import { askThenRead } from './desk-lib.mjs';
import { classifyCapture, captureProgress } from './desk3-lib.mjs';

const LAB = 'LocAI › Hub › Test Lab › Desk Lab';
export const CAPTURE_STEPS = [
  'Desk Lab, guided capture. About 6 minutes, no spend.',
  'First switch the sandbox VM off: your last run said “The Mac is short on memory” and ran at 16 to 28 frames a second.',
  ` 1. Open ${LAB} and press ${LAB} › Camera › Start. Mark the corners if it asks.`,
  ' 2. Put object 1 on the desk inside the work area and take your hand away. Wait for its number.',
  ' 3. Point at it and keep pointing until its copy lifts off (the ring fills twice).',
  ` 4. Close both hands on the copy and pull them apart until it is enlarged (or press ${LAB} › Enlarge).`,
  ' 5. Pick the object up. The preview says a capture has started. From here read the preview only; touch nothing.',
  ' 6. Do what the preview says: raise it, turn it slowly all the way round, turn it over. The dots fill as views are kept.',
  ' 7. Set the object down. That ends the capture, and this window prints “object 1 of 3 done”.',
  ` 8. Press ${LAB} › Select another (the copy goes to the shelf).`,
  ' 9. Do steps 2 to 8 with object 2, then with object 3.',
  '10. Leave the Desk Lab running and come back to this window.',
];
export const ASK_CAPTURE = 'When “object 3 of 3 done” has printed, type y and press Return (s and Return to skip). (y/s)';

export async function run(ctx) {
  ctx.event?.('waiting for Ty to capture three objects');
  const said = new Set();
  const r = await askThenRead(ctx, ASK_CAPTURE, { steps: CAPTURE_STEPS, watch: rows => captureProgress(rows, said) });
  ctx.event?.('reading the Desk Lab rows');
  return r.result ?? classifyCapture(r.rows);
}
