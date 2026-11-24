// v6.8.8 D1R — the page the layout test opens in headless Chrome (tests/mounted-ui/v688-desk-capture-layout.ts,
// run by ./run.mjs). The real Desk Lab with the app's own stylesheet, and a stand-in for the launcher that answers the
// lifts a capture's views need and the capture command. No camera, no network, no picture of anything: the "cut-out" is a plain rectangle drawn here.
// A bar of APP_CHROME_PX stands for what the app puts above the Desk Lab (its top bar and the Test Lab's heading).
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { DeskLab } from '../../../src/components/DeskLab';
import { setNativeTransportForTests } from '../../../src/utils/tai/nativeClient';
import type { ReplicaStage } from '../../../src/utils/tai/senses/replicaStage';

const APP_CHROME_PX = 170;
const plainPng = () => { const c = document.createElement('canvas'); c.width = 240; c.height = 150; const g = c.getContext('2d')!; g.fillStyle = '#b5412f'; g.fillRect(0, 0, 240, 150); return c.toDataURL('image/png').split(',')[1]!; };
setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = new URL(String(input), 'http://layout.test').pathname;
  if (path.endsWith('/consent/grant')) return Response.json({ ok: true, consentRef: 'layout-test', expiresAt: Date.now() + 60_000 });
  let body: { op?: string; args?: { do?: string; on?: boolean } } = {};
  try { body = JSON.parse(String(init?.body ?? '{}')); } catch { /* not JSON */ }
  if (path.endsWith('/native/invoke')) {
    const result = body.op === 'lift' ? { found: true, cutout: plainPng(), sha256: '1'.repeat(64), width: 240, height: 150, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 } }
      : body.op === 'desk' && body.args?.do === 'capture' ? { capturing: body.args.on === true, object: body.args.on === true ? ++senseId : 0, hands: 1 } : {};
    return new Response(`${JSON.stringify({ t: 'result', result })}\n`, { headers: { 'Content-Type': 'application/x-ndjson' } });
  }
  return Response.json({});
}) as typeof fetch);

let stage: ReplicaStage | null = null, senseId = 300000;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const box = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const text = (sel: string) => document.querySelector(sel)?.textContent ?? null;
const CAPTURE_UI = '[data-replica-capture], [data-replica-capture-start], [data-replica-capture-prompt], [data-replica-capture-dots], [data-replica-capture-why], [data-replica-capture-kept], [data-replica-capture-discard], [data-replica-discard], [data-replica-turntable], [data-replica-view-next], [data-replica-view-previous]';
function measure() {
  const px = (sel: string) => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
  return { window: { width: window.innerWidth, height: window.innerHeight }, scrollY: Math.round(window.scrollY), pageHeight: document.documentElement.scrollHeight,
    preview: box('[data-desk-stage]'), start: box('[data-replica-capture-start]'), offer: box('[data-replica-capture-offer]'), block: box('[data-replica-capture]'), started: box('[data-replica-capture-started]'), prompt: box('[data-replica-capture-prompt]'), dots: box('[data-replica-capture-dots]'), why: box('[data-replica-capture-why]'),
    kept: box('[data-replica-capture-kept]'), discardCapture: box('[data-replica-capture-discard]'), note: box('[data-replica-capture-note]'),
    turntable: box('[data-replica-turntable]'), next: box('[data-replica-view-next]'), previous: box('[data-replica-view-previous]'), discardCopy: box('[data-replica-discard]'),
    startText: text('[data-replica-capture-start]'), promptText: text('[data-replica-capture-prompt]'), whyText: text('[data-replica-capture-why]'), noteText: text('[data-replica-capture-note]'), dotsAttr: document.querySelector('[data-replica-capture-dots]')?.getAttribute('data-replica-capture-dots') ?? null, turntableText: text('[data-replica-turntable-line]'),
    promptPx: px('[data-replica-capture-prompt]'), whyPx: px('[data-replica-capture-why]'),
    below: document.querySelector('[data-replica-controls]')?.querySelectorAll(CAPTURE_UI).length ?? -1, captureButtons: document.querySelectorAll('[data-replica-capture-next], [data-replica-capture-done]').length };
}
/** What is read on the preview, as drawn in the colour scheme in force: each block's backing and each line's colour and
 *  opacity (numbers only). Called once in light and once in dark by run.mjs, with a capture on and with a copy on the stage. */
function colours() {
  const rgba = (c: string) => { const m = /rgba?\(([^)]+)\)/.exec(c); const p = m ? m[1]!.split(/[,/\s]+/).filter(Boolean).map(Number) : [0, 0, 0, 0]; return [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 1]; };
  const one = (blockSel: string, lines: string[]) => { const b = document.querySelector(blockSel); if (!b) return null; return { back: rgba(getComputedStyle(b).backgroundColor), lines: lines.map(sel => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); return { ink: rgba(cs.color), opacity: Number(cs.opacity), px: parseFloat(cs.fontSize) }; }) }; };
  return { dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    capture: one('[data-replica-capture]', ['[data-replica-capture-started]', '[data-replica-capture-prompt]', '[data-replica-capture-dots]', '[data-replica-capture-why]']),
    start: one('[data-replica-capture-offer]', ['[data-replica-capture-note]']), turntable: one('[data-replica-turntable]', ['[data-replica-turntable-line]']) };
}
async function run() {
  const s = stage;
  if (!s) throw new Error('the Desk Lab did not hand out its stage');
  s.runStarted('layout-camera', null);   // the camera runs; nothing is selected, lifted or enlarged
  await wait(100);
  const idle = measure();
  // Ty had scrolled down to the options under the preview; with a thing in his hand he presses C
  window.scrollTo(0, document.documentElement.scrollHeight);
  await wait(100);
  const scrolledTo = Math.round(window.scrollY);
  // the C key starts nothing now; the frozen capture flow is reached through the stage API
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true, cancelable: true }));
  await wait(50);
  const keyStarted = !!s.state().capture;
  s.startCapture('key');
  await wait(50);
  const started = !!s.state().capture, S = senseId;
  s.viewMissed({ object: S, side: 0, found: false, reason: 'same-view', held: true, following: true });
  await wait(1200);   // the preview is brought into the window (a smooth scroll)
  const capturing = measure();
  await s.addView({ object: S, side: 2, found: true, held: true, following: true });
  await s.addView({ object: S, side: 3, found: true, held: true, following: true });
  s.viewMissed({ object: S, side: 0, found: false, reason: 'blurry', held: true, following: true });
  await wait(100);
  const round = measure();
  // he sets it down: three tries in a row find nothing held, and the copy is made
  for (let k = 0; k < 3; k++) s.viewMissed({ object: S, side: 0, found: false, reason: 'only-hand', held: false, following: true });
  await wait(500);
  const after = measure();
  return { keyStarted, started, scrolledTo, idle, capturing, round, after };
}
/** For the colours: a capture on with a reason showing (`capture`), or the copy on the stage and the start control with its
 *  one line (`copy`). */
async function show(what: 'capture' | 'copy') {
  const s = stage!;
  if (what === 'capture') { s.startCapture(); await wait(50); s.viewMissed({ object: senseId, side: 0, found: false, reason: 'blurry', held: true, following: true }); }
  else { s.discard(); await wait(50); }   // the capture is discarded: the copy's turntable line and "Capture discarded" show
  await wait(100);
}
(window as unknown as { deskLayout: unknown }).deskLayout = { run, show, colours };
createRoot(document.getElementById('root')!).render(<>
  <div style={{ height: APP_CHROME_PX }} data-app-chrome />
  <DeskLab drawerSlot={st => { stage = st; return null; }} />
</>);
