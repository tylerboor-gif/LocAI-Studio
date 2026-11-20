// v6.8.8 D1R — the layout of a capture from the hand, in a real browser. Headless Chrome at 1400 x 1100 opens the real
// Desk Lab with the app's own stylesheet (tests/support/desk-capture-layout/entry.tsx, run by run.mjs). With the camera
// running and nothing selected, lifted or enlarged, the one control "Capture what I’m holding" is on the preview. Ty has
// scrolled down to the options and presses C: the capture starts and the preview is brought back into the window. Then
// the prompt card (that a capture has started, the prompt, the dots, the small view kept last, the coaching line) and its
// ✕ are inside the preview's box and inside the window; the prompt is the large text; nothing about a capture is
// rendered below the preview. Afterwards the copy's turntable line, its dots, previous / next and its ✕ are on the
// preview too. And what is read there is legible over a bright or a dark picture, in the light and in the dark colour
// scheme: a nearly solid backing, full-contrast text, nothing dimmed. NOT RUN (never a pass) where there is no Chromium.
// Causes it guards: at Checkpoint D1 the capture's prompts and buttons were under the fold; at the next one the prompt
// was dim text on a see-through dark card, hard to read over the camera picture. $0, no camera, no network, no picture.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { CAPTURE_LINES, CAPTURE_START, SIDE_REASON_LINES } from '../../src/utils/tai/senses/replicaStage';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Shot = { window: { width: number; height: number }; scrollY: number; preview: Box | null; start: Box | null; offer: Box | null; block: Box | null; started: Box | null; prompt: Box | null; dots: Box | null; why: Box | null; kept: Box | null; discardCapture: Box | null;
  turntable: Box | null; next: Box | null; previous: Box | null; discardCopy: Box | null; startText: string | null; promptText: string | null; whyText: string | null; dotsAttr: string | null; turntableText: string | null; promptPx: number; whyPx: number; below: number; captureButtons: number };
type Ink = { ink: number[]; opacity: number; px: number } | null;
type Block = { back: number[]; lines: Ink[] } | null;
type Colours = { what: 'capture' | 'copy'; scheme: 'light' | 'dark'; dark: boolean; capture: Block; start: Block; turntable: Block };
type Result = { notRun?: string; failed?: string; started?: boolean; scrolledTo?: number; idle?: Shot; capturing?: Shot; round?: Shot; after?: Shot; colours?: Colours[]; errors?: string[] };

const S = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.capture.layout_control_prompt_dots_kept_view_and_discard_are_inside_the_preview_and_legible',
  sourceRef: 'DeskLab → DeskStage overlay → ReplicaLayer .replica-capture-start / .replica-capture / .replica-turntable (91-v688-d1r.css); DeskLab scrollIntoView on capture start; headless Chrome 1400 x 1100, light and dark' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/desk-capture-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

/** WCAG contrast of an ink on a backing that is itself drawn over `under` (the camera picture: white or black). */
function contrast(ink: number[], back: number[], under: number): number {
  const lum = (c: number[]) => { const [R, G, B] = c.slice(0, 3).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R! + 0.7152 * G! + 0.0722 * B!; };
  const a = back[3] ?? 1, solid = back.slice(0, 3).map(v => v * a + under * (1 - a)), A = lum(ink), B = lum(solid);
  return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05);
}

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const WIN: Box = { left: 0, top: 0, right: 1400, bottom: 1100, width: 1400, height: 1100 };
  const inside = (outer: Box, inner: Box | null, what: string) => { assert.ok(inner, `${what} is rendered`); assert.ok(inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5, `${what} ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`); assert.ok(inner.width > 0 && inner.height > 0, `${what} has a size`); };
  const onPreview = (shot: Shot, what: string, b: Box | null) => { assert.ok(shot.preview, 'the preview'); inside(shot.preview, b, `${what} / the preview`); inside(WIN, b, `${what} / the window`); };
  // the camera runs, nothing is selected, lifted or enlarged: the one control is on the preview
  const idle = r.idle!;
  assert.deepEqual([idle.window, idle.startText, idle.block, idle.turntable], [{ width: 1400, height: 1100 }, CAPTURE_START, null, null]);
  onPreview(idle, 'idle: “Capture what I’m holding”', idle.start); onPreview(idle, 'idle: its backing', idle.offer);
  assert.ok(idle.start!.height >= 28, 'a control large enough to press');
  assert.equal(idle.below, 0, 'idle: nothing about a capture below the preview');
  // C pressed with the page scrolled down to the options: it starts, and the preview comes back into the window by itself
  assert.equal(r.started, true, 'the C key started the capture');
  assert.ok(r.scrolledTo! > 0 && r.capturing!.scrollY < r.scrolledTo!, `scrolled to ${r.scrolledTo}, then ${r.capturing!.scrollY}`);
  assert.ok(r.capturing!.preview!.top >= -0.5 && r.capturing!.preview!.bottom <= 1100.5, 'the whole preview is in the window');
  for (const [name, shot] of [['raise it', r.capturing!], ['turn it round', r.round!]] as const) {
    for (const [what, b] of [['the prompt', shot.prompt], ['the dots', shot.dots], ['the coaching line', shot.why], ['“a capture has started”', shot.started], ['the prompt card', shot.block], ['the discard ✕', shot.discardCapture]] as const) onPreview(shot, `${name}: ${what}`, b);
    inside(shot.block!, shot.discardCapture, `${name}: the ✕ / the prompt card`);
    assert.ok(shot.started!.bottom <= shot.prompt!.top + 0.5 && shot.prompt!.bottom <= shot.dots!.top + 0.5 && shot.dots!.bottom <= shot.why!.top + 0.5, `${name}: started, the prompt, the dots, then the coaching line under it`);
    assert.ok(shot.promptPx >= 20 && shot.promptPx >= shot.whyPx * 1.5 && shot.whyPx >= 14, `${name}: the prompt is the large text (${shot.promptPx}px), the coaching line readable (${shot.whyPx}px)`);
    assert.ok(shot.discardCapture!.left >= shot.prompt!.right - 0.5 || shot.discardCapture!.bottom <= shot.prompt!.top + 0.5, `${name}: the ✕ does not lie over the prompt`);
    assert.deepEqual([shot.start, shot.below, shot.captureButtons], [null, 0, 0], `${name}: the start control gives way; nothing about a capture below the preview; no Next step, no Done`);
  }
  assert.deepEqual([r.capturing!.promptText, r.capturing!.dotsAttr, r.capturing!.whyText, r.capturing!.kept], [CAPTURE_LINES.raise, '0/1', SIDE_REASON_LINES['same-view'], null]);
  assert.deepEqual([r.round!.promptText, r.round!.dotsAttr, r.round!.whyText], [CAPTURE_LINES.round, '1/8', SIDE_REASON_LINES.blurry], 'it moved on by itself when the first view was kept');
  // the view kept last, small, beside the dots
  onPreview(r.round!, 'turn it round: the small kept view', r.round!.kept); inside(r.round!.dots!, r.round!.kept, 'the small kept view / the dots’ row');
  assert.ok(r.round!.kept!.height <= 48 && r.round!.kept!.width <= 72, 'small');
  // after he set it down: the copy's turntable line, its controls and its ✕ are on the preview, in the window
  const a = r.after!;
  assert.equal(a.block, null, 'the prompt card is gone'); assert.equal(a.turntableText, 'View 1 of 2');
  for (const [what, b] of [['the turntable line', a.turntable], ['next', a.next], ['previous', a.previous], ['the copy’s ✕', a.discardCopy], ['“Capture what I’m holding”, offered again', a.start]] as const) onPreview(a, `after: ${what}`, b);
  for (const b of [a.next, a.previous, a.discardCopy]) inside(a.turntable!, b, 'a turntable control / the turntable line');
  assert.ok(a.start!.bottom <= a.turntable!.top, 'the start control and the turntable line do not overlap');
  assert.equal(a.below, 0, 'and nothing about the turntable below the preview');
  // legible over any picture, in both colour schemes: a nearly solid backing, full-contrast text, nothing dimmed
  const seen = r.colours!.map(c => `${c.what}:${c.scheme}:${c.dark}`);
  assert.deepEqual(seen, ['capture:light:false', 'capture:dark:true', 'copy:light:false', 'copy:dark:true'], 'measured with a capture on and with a copy on the stage, in light and in dark');
  for (const c of r.colours!) {
    const blocks: Array<[string, Block]> = c.what === 'capture' ? [['the prompt card', c.capture]] : [['the start control’s backing', c.start], ['the turntable line', c.turntable]];
    for (const [name, b] of blocks) {
      assert.ok(b, `${c.scheme}: ${name} is drawn`);
      assert.ok((b.back[3] ?? 1) >= 0.9, `${c.scheme}: ${name} has a nearly solid backing (${b.back[3]})`);
      for (const l of b.lines) {
        assert.ok(l, `${c.scheme}: ${name}: every line is drawn`);
        assert.equal(l.opacity, 1, `${c.scheme}: ${name}: no line is dimmed`); assert.equal(l.ink[3] ?? 1, 1);
        for (const under of [255, 0]) { const k = contrast(l.ink, b.back, under); assert.ok(k >= 7, `${c.scheme}: ${name} over a ${under ? 'bright' : 'dark'} picture: contrast ${k.toFixed(1)} (7 or more)`); }
        assert.ok(l.px >= 13, `${c.scheme}: ${name}: ${l.px}px`);
      }
    }
  }
});
finishEvidenceSuite('v6.8.8 D1R — a capture from the hand is started, read and discarded on the preview: its layout and its colours in headless Chrome at 1400 x 1100');
