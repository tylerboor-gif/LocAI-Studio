// v6.8.8.12 session 2A, Gate 0 (0.5): the frame "Thought" first lights in is not spent on layout. The real TaiDelivery, with every
// offsetWidth/offsetHeight of the pill and every getBoundingClientRect of the composer and the side rail counted: mounting the pill reads
// none during the commit (with a ResizeObserver the sizes are read in its callback, without one in the next animation frame); a
// re-render with nothing open never measures the composer or the rail; opening her thinking measures them and places the popover.
// Stand-ins: a ResizeObserver and animation frames that run only when told, a fixed stage ring, a composer and a rail with given
// boxes, an empty findings store, a sleep transport with no changes. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDelivery, stagePopover } from '../../src/components/TaiDelivery';
import { __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import type { ThoughtNow } from '../../src/utils/tai/turn/thoughtNow';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { horizon, horizonFrame, horizonRingGeometry, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
Object.assign(globalThis, { innerWidth: 1400, innerHeight: 900 });
globalThis.fetch = (async () => { throw new Error('no network in this proof'); }) as typeof fetch;

/* Counted reads: the pill's size, and the boxes of what a popover must keep clear of. */
let sizes: string[] = [], boxes: string[] = [];
const proto = Object.getPrototypeOf(document.createElement('div')) as object;
for (const [prop, value] of [['offsetWidth', 90], ['offsetHeight', 22]] as const) Object.defineProperty(proto, prop, { configurable: true, get(this: Element) { if (this.classList.contains('tai-open-node-label')) sizes.push(prop); return value; } });
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
(proto as { getBoundingClientRect: (this: Element) => unknown }).getBoundingClientRect = function (this: Element) {
  if (this.classList.contains('taui-composer')) { boxes.push('composer'); return rect(300, 700, 700, 100); }
  if (this.classList.contains('srail')) { boxes.push('rail'); return rect(1100, 60, 300, 800); }
  return rect(0, 0, 0, 0);
};

/* Animation frames and size reports that come only when told. */
let frames: Array<[number, (t: number) => void]> = [], frameId = 0;
globalThis.requestAnimationFrame = (cb => { frames.push([++frameId, cb]); return frameId; }) as typeof requestAnimationFrame;
globalThis.cancelAnimationFrame = (id => { frames = frames.filter(f => f[0] !== id); }) as typeof cancelAnimationFrame;
const nextFrame = () => act(async () => { const run = frames; frames = []; run.forEach(([, cb]) => cb(performance.now())); });
let observers: Array<{ cb: () => void; seen: Element[]; live: boolean }> = [];
class Observer { o: (typeof observers)[number]; constructor(cb: () => void) { this.o = { cb, seen: [], live: true }; observers.push(this.o); } observe(el: Element) { this.o.seen.push(el); } unobserve() {} disconnect() { this.o.live = false; } }

const th = (o: Partial<ThoughtNow> = {}): ThoughtNow => ({ active: true, model: 'Qwen 3.5 4B', text: 'Weighing the two dates.', turnId: 'r1', ...o });
const at = (s: ReturnType<typeof newTaiSession>, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: 2, ...e } as TaiSessionEvent);

async function stage(withObserver: boolean, body: (render: (thought: ThoughtNow | null) => Promise<void>) => Promise<void>) {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = withObserver ? Observer : undefined;
  observers = []; frames = [];
  setAnalystBackingForTests({ load: async () => null, save: async () => {} }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  const page = document.createElement('div');
  page.innerHTML = '<section class="tai-panel" data-taui><div class="taui-composer"></div></section><div class="srail-zone"><aside class="srail"></aside></div>';
  const host = document.createElement('div'); document.body.append(page, host); const root = createRoot(host);
  const session = at(newTaiSession({ sessionId: 's2a', mode: 'xai-realtime', at: 1 }), { type: 'session.connected' });
  const render = async (thought: ThoughtNow | null) => { await act(async () => root.render(<TaiDelivery session={session} firstReadMs={60_000} thought={thought} />)); };
  try { await body(render); }
  finally { await act(async () => root.unmount()); host.remove(); page.remove(); detach(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null); }
}
const pill = () => document.querySelector('[data-tai-open-node="thought"]') as HTMLButtonElement | null;
const drawer = () => document.querySelector('[data-tai-drawer][data-tai-drawer-list="thought"]') as HTMLElement | null;

await provesAsync({ ...C, id: 'v68812.s2a.thought.sizes_are_read_in_the_observers_report_never_in_the_commit', sourceRef: 'TaiDelivery.tsx label sizes (ResizeObserver)' }, async () => {
  await stage(true, async render => {
    await render(null); await nextFrame(); await nextFrame();
    sizes = []; boxes = [];
    await render(th());
    assert.ok(pill(), 'the pill is mounted');
    assert.deepEqual(sizes, [], 'its size is not read in the commit that added it');
    assert.deepEqual(boxes, [], 'nor the composer or the rail');
    const mine = observers.filter(o => o.live && o.seen.includes(pill()!.querySelector('.tai-open-node-label')!));
    assert.equal(mine.length, 1, 'its label is observed');
    await act(async () => mine[0]!.cb());
    assert.deepEqual(sizes, ['offsetWidth', 'offsetHeight'], 'read in the report');
  });
});

await provesAsync({ ...C, id: 'v68812.s2a.thought.without_an_observer_sizes_wait_for_the_next_frame', sourceRef: 'TaiDelivery.tsx label sizes (requestAnimationFrame)' }, async () => {
  await stage(false, async render => {
    await render(null); await nextFrame(); await nextFrame();
    sizes = []; boxes = [];
    await render(th());
    assert.ok(pill());
    assert.deepEqual([sizes, boxes], [[], []], 'nothing read in the commit');
    await nextFrame();
    assert.deepEqual(sizes, ['offsetWidth', 'offsetHeight'], 'read in the next frame');
  });
});

await provesAsync({ ...C, id: 'v68812.s2a.thought.nothing_open_measures_nothing_and_opening_still_places_the_popover', sourceRef: 'TaiDelivery.tsx composerTop / railBox only while open' }, async () => {
  await stage(true, async render => {
    await render(th()); await nextFrame();
    boxes = [];
    for (const text of ['More.', 'More still.', 'And more.']) await render(th({ text }));
    await render(th({ active: false }));
    assert.deepEqual(boxes, [], 'her thinking arriving lays nothing out for a popover nobody opened');
    await act(async () => pill()!.click());
    assert.ok(drawer(), 'her thinking opens');
    assert.ok(boxes.includes('composer') && boxes.includes('rail'), `measured when open (${boxes.join()})`);
    const want = stagePopover(horizonRingGeometry()!, { w: 340, vw: 1100, vh: 900, composerTop: 700 });
    assert.deepEqual([drawer()!.style.left, drawer()!.style.top, drawer()!.style.getPropertyValue('--tai-drawer-max')], [`${want.x}px`, `${want.y}px`, `${want.maxH}px`], 'beside her, clear of the rail and the composer');
  });
});

finishEvidenceSuite('v6.8.8.12 s2A: no layout read when Thought lights');
