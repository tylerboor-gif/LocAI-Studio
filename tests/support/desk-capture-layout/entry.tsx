// v6.8.8 D1 correction — the page the layout test opens in headless Chrome (tests/mounted-ui/v688-desk-capture-layout.ts,
// run by ./run.mjs). The real Desk Lab with the app's own stylesheet, and a stand-in for the launcher that answers the
// one lift a copy needs. No camera, no network, no picture of anything: the "cut-out" is a plain rectangle drawn here.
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
  let body: { op?: string } = {};
  try { body = JSON.parse(String(init?.body ?? '{}')); } catch { /* not JSON */ }
  if (path.endsWith('/native/invoke')) {
    const result = body.op === 'lift' ? { found: true, cutout: plainPng(), sha256: '1'.repeat(64), width: 240, height: 150, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 } } : {};
    return new Response(`${JSON.stringify({ t: 'result', result })}\n`, { headers: { 'Content-Type': 'application/x-ndjson' } });
  }
  return Response.json({});
}) as typeof fetch);

let stage: ReplicaStage | null = null;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const box = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const text = (sel: string) => document.querySelector(sel)?.textContent ?? null;
const CAPTURE_UI = '[data-replica-capture], [data-replica-capture-prompt], [data-replica-capture-dots], [data-replica-capture-why], [data-replica-turntable], [data-replica-view-next], [data-replica-view-previous]';
function measure() {
  const prompt = document.querySelector('[data-replica-capture-prompt]');
  return { window: { width: window.innerWidth, height: window.innerHeight }, scrollY: Math.round(window.scrollY), pageHeight: document.documentElement.scrollHeight,
    preview: box('[data-desk-stage]'), block: box('[data-replica-capture]'), started: box('[data-replica-capture-started]'), prompt: box('[data-replica-capture-prompt]'), dots: box('[data-replica-capture-dots]'), why: box('[data-replica-capture-why]'),
    turntable: box('[data-replica-turntable]'), next: box('[data-replica-view-next]'), previous: box('[data-replica-view-previous]'),
    promptText: text('[data-replica-capture-prompt]'), whyText: text('[data-replica-capture-why]'), dotsAttr: document.querySelector('[data-replica-capture-dots]')?.getAttribute('data-replica-capture-dots') ?? null, turntableText: text('[data-replica-turntable-line]'),
    promptPx: prompt ? parseFloat(getComputedStyle(prompt).fontSize) : 0, whyPx: document.querySelector('[data-replica-capture-why]') ? parseFloat(getComputedStyle(document.querySelector('[data-replica-capture-why]')!).fontSize) : 0,
    below: document.querySelector('[data-replica-controls]')?.querySelectorAll(CAPTURE_UI).length ?? -1, captureButtons: document.querySelectorAll('[data-replica-capture-next], [data-replica-capture-done]').length };
}
async function run() {
  const s = stage;
  if (!s) throw new Error('the Desk Lab did not hand out its stage');
  s.runStarted('layout-camera', null);
  const lifted = await s.liftObject({ number: 1, pictureId: 1, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, name: null }, 'point-hold', { mirror: false });
  s.expand();
  await wait(100);
  // Ty had scrolled down to the options under the preview when he picked the object up
  window.scrollTo(0, document.documentElement.scrollHeight);
  await wait(100);
  const scrolledTo = Math.round(window.scrollY);
  const started = s.objectPickedUp(1);
  s.viewMissed(1, 'same-view');
  await wait(1200);   // the preview is brought into the window (a smooth scroll)
  const capturing = measure();
  await s.addView(1, 2);
  await wait(100);
  const round = measure();
  s.objectReturned(1);
  await wait(500);
  const after = measure();
  return { lifted, started, scrolledTo, capturing, round, after };
}
(window as unknown as { deskLayout: unknown }).deskLayout = { run };
createRoot(document.getElementById('root')!).render(<>
  <div style={{ height: APP_CHROME_PX }} data-app-chrome />
  <DeskLab drawerSlot={st => { stage = st; return null; }} />
</>);
