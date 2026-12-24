// v6.8.8.13 session 3 (Gate 0.3), mounted: Close on her Thought card closes only the card. The neuron stays on the stage, to be opened
// again, until her next reply replaces it or there is no thinking. Real: TaiDelivery, TaiThought, the delivery and horizon buses.
// Stand-ins: a fixed stage ring, an in-memory findings store, a sleep transport with no changes, a fetch that fails the proof. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { __resetDeliveryBusForTests, openNodeState } from '../../src/components/tai/deliveryBus';
import type { ThoughtNow } from '../../src/utils/tai/turn/thoughtNow';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const connected = () => { const s = newTaiSession({ sessionId: 'a-close', mode: 'xai-realtime', at: 1 }); return reduceTaiSession(s, { epoch: s.epoch, at: 2, type: 'session.connected' } as TaiSessionEvent); };

const delivery = async (body: (render: (thought: ThoughtNow | null) => Promise<void>) => Promise<void>) => {
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host), session = connected();
  try { await body(async thought => { await act(async () => root.render(<TaiDelivery session={session} firstReadMs={0} thought={thought} />)); await settle(80); }); }
  finally { await act(async () => root.unmount()); host.remove(); detach(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null); }
};
const pill = () => q('[data-tai-open-node="thought"]') as HTMLButtonElement | null;
const drawer = () => q('[data-tai-drawer][data-tai-drawer-list="thought"]');
const text = () => q('[data-tai-thought-body]')?.textContent;
const th = (o: Partial<ThoughtNow> = {}): ThoughtNow => ({ active: false, model: 'Qwen 3.5 4B', text: 'Weighing the two dates.', turnId: 'r1', ...o });

/** Open, Close, and what is left, four times over. */
async function openAndClose(label: 'Thought' | 'Thinking…', said: string) {
  for (let i = 0; i < 4; i++) {
    await click(pill(), `open ${i}`); assert.ok(drawer(), `opens ${i}`); assert.equal(text(), said); assert.equal(pill()!.getAttribute('aria-expanded'), 'true');
    await click(q('[data-tai-thought-close]'), `Close ${i}`);
    assert.equal(q('[data-tai-drawer]'), null, 'the card goes'); assert.equal(pill()!.textContent, label, 'the pill stays'); assert.equal(pill()!.getAttribute('aria-expanded'), 'false'); assert.equal(openNodeState('thought').count, 1);
  }
}

await provesAsync({ ...C, id: 'v68813.s3.thought.close_puts_away_the_card_only_and_it_opens_again_with_the_same_text', sourceRef: 'TaiDelivery.tsx ThoughtInspector onClose' }, async () => {
  await delivery(async render => {
    await render(th()); await openAndClose('Thought', 'Weighing the two dates.');
    await render(th()); assert.equal(pill()!.textContent, 'Thought', 'and after another render of the same reply'); assert.equal(q('[data-tai-drawer]'), null, 'it does not reopen by itself');
  });
});

await provesAsync({ ...C, id: 'v68813.s3.thought.while_she_thinks_close_does_the_same_and_the_answer_keeps_the_neuron', sourceRef: 'TaiDelivery.tsx thought pill, setNodeBusy' }, async () => {
  await delivery(async render => {
    await render(th({ active: true })); await openAndClose('Thinking…', 'Weighing the two dates.'); assert.equal(openNodeState('thought').busy, true, 'the neuron still works');
    await render(th({ active: false })); assert.equal(pill()!.textContent, 'Thought'); assert.ok(!openNodeState('thought').busy); assert.equal(openNodeState('thought').count, 1);
    await openAndClose('Thought', 'Weighing the two dates.');
  });
});

await provesAsync({ ...C, id: 'v68813.s3.thought.the_next_reply_replaces_it_and_no_thinking_removes_it', sourceRef: 'TaiDelivery.tsx thought, setOpenNode' }, async () => {
  await delivery(async render => {
    await render(th()); await openAndClose('Thought', 'Weighing the two dates.');
    await render(th({ turnId: 'r2', active: true, text: 'A new question.' })); assert.equal(pill()!.textContent, 'Thinking…'); assert.equal(q('[data-tai-drawer]'), null);
    await openAndClose('Thinking…', 'A new question.');
    await render(null); assert.equal(pill(), null); assert.equal(openNodeState('thought').count, 0); assert.equal(q('[data-tai-drawer]'), null);
  });
});

assert.equal(foreign, 0, 'nothing left this process');
finishEvidenceSuite('v6.8.8.13 s3 Gate 0.3 mounted: Close closes the card, the Thought neuron stays');
