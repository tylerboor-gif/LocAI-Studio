// v6.8.8 D1 correction — the layout of a guided capture, in a real browser. Headless Chrome at 1400 x 1100 opens the real
// Desk Lab with the app's own stylesheet (tests/support/desk-capture-layout/entry.tsx, run by run.mjs), lifts a copy,
// enlarges it, scrolls down to the options under the preview as Ty had, and "picks the object up". Then: the prompt,
// the dots and the coaching line are inside the preview's box and inside the window; the prompt is the large text and the
// coaching line sits under it, small; nothing about a capture is rendered below the preview; afterwards the turntable's
// line and previous / next are on the preview too. NOT RUN (never a pass) where there is no Chromium.
// Cause it guards: at Checkpoint D1 the capture's prompts and its buttons were under the fold, so Ty scrolled between
// steps with one hand full. $0, no camera, no network, no picture of anything.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { CAPTURE_LINES, SIDE_REASON_LINES } from '../../src/utils/tai/senses/replicaStage';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Shot = { window: { width: number; height: number }; scrollY: number; preview: Box | null; block: Box | null; started: Box | null; prompt: Box | null; dots: Box | null; why: Box | null; turntable: Box | null; next: Box | null; previous: Box | null;
  promptText: string | null; whyText: string | null; dotsAttr: string | null; turntableText: string | null; promptPx: number; whyPx: number; below: number; captureButtons: number };
type Result = { notRun?: string; failed?: string; lifted?: string; started?: boolean; scrolledTo?: number; capturing?: Shot; round?: Shot; after?: Shot; errors?: string[] };

const S = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.capture.layout_prompt_dots_and_coaching_are_inside_the_preview_and_the_window',
  sourceRef: 'DeskLab → DeskStage overlay → ReplicaLayer .replica-capture / .replica-turntable (78-ui-blocks.css); DeskLab scrollIntoView on capture start; headless Chrome 1400 x 1100' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/desk-capture-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  assert.deepEqual([r.lifted, r.started], ['lifted', true], 'a copy lifted and enlarged; picking the object up started the capture');
  const inside = (outer: Box, inner: Box | null, what: string) => { assert.ok(inner, `${what} is rendered`); assert.ok(inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5, `${what} ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`); assert.ok(inner.width > 0 && inner.height > 0, `${what} has a size`); };
  for (const [name, shot] of [['raise it', r.capturing!], ['turn it round', r.round!]] as const) {
    assert.deepEqual(shot.window, { width: 1400, height: 1100 });
    const win: Box = { left: 0, top: 0, right: shot.window.width, bottom: shot.window.height, width: shot.window.width, height: shot.window.height };
    assert.ok(shot.preview, 'the preview');
    for (const [what, b] of [['the prompt', shot.prompt], ['the dots', shot.dots], ['the coaching line', shot.why], ['“a capture has started”', shot.started], ['the capture block', shot.block]] as const) {
      inside(shot.preview, b, `${name}: ${what} / the preview`);
      inside(win, b, `${name}: ${what} / the window`);
    }
    assert.ok(shot.started!.bottom <= shot.prompt!.top + 0.5 && shot.prompt!.bottom <= shot.dots!.top + 0.5 && shot.dots!.bottom <= shot.why!.top + 0.5, `${name}: started, the prompt, the dots, then the coaching line under it`);
    assert.ok(shot.promptPx >= 20 && shot.promptPx >= shot.whyPx * 1.5, `${name}: the prompt is the large text (${shot.promptPx}px), the coaching line small (${shot.whyPx}px)`);
    assert.deepEqual([shot.below, shot.captureButtons], [0, 0], `${name}: nothing about a capture below the preview; no Next step, no Done`);
  }
  assert.deepEqual([r.capturing!.promptText, r.capturing!.dotsAttr, r.capturing!.whyText], [CAPTURE_LINES.raise, '0/1', SIDE_REASON_LINES['same-view']]);
  assert.deepEqual([r.round!.promptText, r.round!.dotsAttr], [CAPTURE_LINES.round, '1/8'], 'it moved on by itself when the first view was kept');
  // Ty had scrolled down to the options; the capture brought the preview back into the window without a scroll by hand
  assert.ok(r.scrolledTo! > 0 && r.capturing!.scrollY < r.scrolledTo!, `scrolled to ${r.scrolledTo}, then ${r.capturing!.scrollY}`);
  assert.ok(r.capturing!.preview!.top >= -0.5 && r.capturing!.preview!.bottom <= 1100.5, 'the whole preview is in the window');
  // after the object is set down: the turntable's line and its controls are on the preview, in the window
  const a = r.after!, win: Box = { left: 0, top: 0, right: 1400, bottom: 1100, width: 1400, height: 1100 };
  assert.equal(a.block, null, 'the capture block is gone'); assert.equal(a.turntableText, 'View 2 of 2');
  for (const [what, b] of [['the turntable line', a.turntable], ['next', a.next], ['previous', a.previous]] as const) { inside(a.preview!, b, `after: ${what} / the preview`); inside(win, b, `after: ${what} / the window`); }
  assert.equal(a.below, 0, 'and nothing about the turntable below the preview');
});
finishEvidenceSuite('v6.8.8 D1 correction — a guided capture is read on the preview: its layout in headless Chrome at 1400 x 1100');
