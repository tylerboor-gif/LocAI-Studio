// v6.8.8.11 session 5, Gate A mounted (Ty 12-22): her thinking on the stage. TaiDelivery given the host's `thought`: nothing with none; "Thinking…" then
// "Thought"; the inspector (who thought it, the text as it grows, a Gemini "**Title**" block as a heading, Copy, Close, Escape); the drawer goes when the
// thinking goes. TaiCompanion: her status says Thinking and the stage transcript has no second Thought pill. The reviewed transcript has one. Real:
// TaiDelivery, TaiThought, TaiCompanion, TaiTranscriptSheet, the delivery and horizon buses, the reducer. Stand-ins: a counting WebGL renderer, a fixed
// stage ring, an in-memory findings store, a sleep transport with no changes, a clipboard that keeps what it is given, a fetch that fails the proof. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { parseHTML } from 'linkedom';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { TaiTranscriptSheet } from '../../src/components/TaiTranscriptHistory';
import { __resetDeliveryBusForTests, openNodeState } from '../../src/components/tai/deliveryBus';
import { thoughtNow, type ThoughtNow } from '../../src/utils/tai/turn/thoughtNow';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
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
// v6.9 s7: the stage plan reads the stage's padding once a line is said; linkedom has no getComputedStyle.
(globalThis as { getComputedStyle?: unknown }).getComputedStyle ??= () => ({ paddingBottom: '0px', position: 'static', getPropertyValue: () => '' });
let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;
const copied: string[] = [];
Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { copied.push(t); } } });
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const DomEvent = (parseHTML('<!doctype html><html></html>') as unknown as { Event: typeof Event }).Event;
const escape = async () => { await act(async () => { document.dispatchEvent(Object.assign(new DomEvent('keydown', { bubbles: true, cancelable: true }), { key: 'Escape' })); }); await settle(); };

let at = 2;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent);
const micOff = () => step(newTaiSession({ sessionId: 'a-live', mode: 'xai-realtime', at: 1 }), { type: 'session.connected' });

const delivery = async (body: (render: (thought: ThoughtNow | null) => Promise<void>) => Promise<void>) => {
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host), session = micOff();
  try { await body(async thought => { await act(async () => root.render(<TaiDelivery session={session} firstReadMs={0} thought={thought} />)); await settle(80); }); }
  finally { await act(async () => root.unmount()); host.remove(); detach(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null); }
};
const pill = () => q('[data-tai-open-node="thought"]') as HTMLButtonElement | null;
const drawer = () => q('[data-tai-drawer][data-tai-drawer-list="thought"]');
const th = (o: Partial<ThoughtNow> = {}): ThoughtNow => ({ active: true, model: 'Qwen 3.5 4B', text: 'Weighing the two dates.', turnId: 'r1', ...o });

await provesAsync({ ...C, id: 'v68811.s5.ga.ui.nothing_at_all_with_no_thinking_and_the_pill_says_thinking_then_thought', sourceRef: 'TaiDelivery.tsx thought pill, setNodeBusy' }, async () => {
  await delivery(async render => {
    await render(null);
    assert.equal(pill(), null); assert.equal(q('[data-tai-drawer]'), null); assert.equal(openNodeState('thought').count, 0); assert.doesNotMatch(document.body.textContent!, /Thinking|Thought/);
    await render(th());
    assert.equal(pill()!.textContent, 'Thinking…'); assert.equal(pill()!.dataset.taiThinking, 'true'); assert.equal(pill()!.getAttribute('aria-expanded'), 'false');
    assert.equal(openNodeState('thought').count, 1); assert.equal(openNodeState('thought').busy, true); assert.equal(drawer(), null, 'it never opens by itself');
    await render(th({ active: false }));
    assert.equal(pill()!.textContent, 'Thought'); assert.equal(pill()!.dataset.taiThinking, 'false'); assert.ok(!openNodeState('thought').busy); assert.equal(openNodeState('thought').count, 1);
    await render(null); assert.equal(pill(), null); assert.equal(openNodeState('thought').count, 0);
  });
});

await provesAsync({ ...C, id: 'v68811.s5.ga.ui.the_inspector_says_who_follows_the_text_copies_it_and_escape_only_closes_it', sourceRef: 'TaiThought.tsx ThoughtInspector, thoughtBlocks' }, async () => {
  await delivery(async render => {
    await render(th());
    await click(pill(), 'the pill');
    assert.ok(drawer(), 'the inspector'); assert.equal(drawer()!.getAttribute('aria-label'), 'Her thinking'); assert.equal(pill()!.getAttribute('aria-expanded'), 'true');
    assert.equal(q('[data-tai-thought-model]')!.textContent, 'Qwen 3.5 4B · Thinking');
    assert.equal(q('[data-tai-thought-body]')!.textContent, 'Weighing the two dates.'); assert.doesNotMatch(drawer()!.textContent!, /Nothing is waiting/);
    const grown = 'Weighing the two dates.\n\n**Checking the calendar**\n\nThe **sixth** is free.';
    await render(th({ text: grown }));
    assert.deepEqual([...q('[data-tai-thought-body]')!.querySelectorAll('.tai-thought-title')].map(e => e.textContent), ['Checking the calendar'], 'a bold title line is a heading');
    assert.deepEqual([...q('[data-tai-thought-body]')!.querySelectorAll('p.tai-thought-text')].map(e => e.textContent), ['Weighing the two dates.', 'The sixth is free.'], 'and the marks for bold are not shown');
    copied.length = 0; await click(q('[data-tai-thought-copy]'), 'Copy'); assert.deepEqual(copied, [grown]); assert.match(drawer()!.textContent!, /Copied\./);
    await render(th({ text: grown, active: false })); assert.equal(q('[data-tai-thought-model]')!.textContent, 'Qwen 3.5 4B · Thought');
    await escape(); assert.equal(drawer(), null, 'Escape closes it'); assert.equal(pill()!.textContent, 'Thought', 'and only that: the pill stays');
  });
});

await provesAsync({ ...C, id: 'v68813.s3.ga.ui.close_closes_only_the_card_and_the_pill_stays_until_the_next_reply', sourceRef: 'TaiDelivery.tsx ThoughtInspector onClose (v6.8.8.13 s3; no putAway)' }, async () => {
  await delivery(async render => {
    await render(th()); await click(pill(), 'open'); await click(q('[data-tai-thought-close]'), 'Close while she thinks');
    assert.equal(drawer(), null); assert.ok(pill(), 'still thinking: the pill stays');
    await render(th({ active: false })); await click(pill(), 'open'); await click(q('[data-tai-thought-close]'), 'Close after');
    assert.equal(drawer(), null); assert.equal(pill()!.textContent, 'Thought', 'the pill stays'); assert.equal(openNodeState('thought').count, 1);
    await render(th({ turnId: 'r2', text: 'A new question.' })); assert.equal(pill()!.textContent, 'Thinking…', 'a new reply replaces it'); assert.equal(drawer(), null);
  });
});

await provesAsync({ ...C, id: 'v68811.s5.ga.ui.the_drawer_closes_when_the_thinking_goes', sourceRef: 'TaiDelivery.tsx (setOpen on no thought)' }, async () => {
  await delivery(async render => {
    await render(th()); await click(pill(), 'open'); assert.ok(drawer());
    await render(null); assert.equal(q('[data-tai-drawer]'), null); assert.equal(pill(), null);
    await render(th({ turnId: 'r2' })); assert.equal(drawer(), null, 'and it does not reopen by itself');
  });
});

/* ── TaiCompanion: the status word, and one home for the thinking ── */
const renderer = () => ({ make: (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer });
const convo = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() { assert.fail('nothing starts'); }, onStop() {}, onInterrupt() {}, composer: <div>composer</div> });
const replying = () => { let s = step(newTaiSession({ sessionId: 'a-think', mode: 'qwen-text', at: 1 }), { type: 'session.connected' }); s = step(s, { type: 'response.started', responseId: 'r1', source: 'qwen-local' }); return step(s, { type: 'response.thought', responseId: 'r1', text: 'Weighing the two dates.' }); };
await provesAsync({ ...C, id: 'v68811.s5.ga.ui.her_status_says_thinking_and_the_stage_transcript_has_no_second_thought_pill', sourceRef: 'TaiCompanion thought (stateWord, data-tai-thought); TaiConversation turnExtras onStage' }, async () => {
  __resetTaiSessionForTests(); __resetDeliveryBusForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), gl = renderer(), session = replying();
  const render = async (thought: ThoughtNow | null, selected: boolean, shown = session) => { await act(async () => root.render(<TaiCompanion active selected={selected} webgl createRenderer={gl.make} conversation={convo(shown)} thought={thought} />)); await settle(); };
  const host = () => q('.tai-host')!;
  try {
    const now = thoughtNow(session)!; assert.equal(now.active, true);
    await render(now, true);
    assert.equal(host().dataset.taiThoughtState, 'thinking'); assert.ok(q('.taui-stage'), 'the stage is up'); await render(thoughtNow(session), true, step(session, { type: 'response.generated', responseId: 'r1', text: 'The sixth.', cumulative: false }));
    assert.match(q('.taui-stage')!.textContent!, /The sixth\./, 'her reply is in the stage transcript'); assert.equal(!!q('.taui-stage [data-tai-streamer] [data-tai-thought]'), false, 'with no inline pill');
    await render(now, false);
    assert.match(qa('[data-tai-dock-live]').map(e => e.textContent).join(' '), /Thinking/, 'Mini TIA says it');
    await render({ ...now, active: false }, false);
    assert.equal(host().dataset.taiThoughtState, 'thought'); assert.doesNotMatch(qa('[data-tai-dock-live]').map(e => e.textContent).join(' '), /Thinking/);
    await render(null, false); assert.equal(host().dataset.taiThoughtState, undefined);
  } finally { await act(async () => root.unmount()); el.remove(); __resetTaiSessionForTests(); __resetDeliveryBusForTests(); }
});

await provesAsync({ ...C, id: 'v68811.s5.ga.ui.the_reviewed_transcript_shows_a_thought_pill_under_a_reply_with_thinking', sourceRef: 'TaiTranscriptHistory.tsx TaiTranscriptSheet' }, async () => {
  let s = step(replying(), { type: 'response.generated', responseId: 'r1', text: 'The sixth.', cumulative: false }); s = step(s, { type: 'response.completed', responseId: 'r1', audible: false });
  s = step(s, { type: 'response.started', responseId: 'r2', source: 'qwen-local' }); s = step(s, { type: 'response.generated', responseId: 'r2', text: 'Nothing to weigh.', cumulative: false }); s = step(s, { type: 'response.completed', responseId: 'r2', audible: false });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiTranscriptSheet record={null} session={s} onClose={() => {}} />)); await settle();
    const pills = qa('ol.tai-transcript [data-tai-thought]'); assert.deepEqual(pills.map(p => p.getAttribute('data-tai-thought')), ['r1']);
    assert.doesNotMatch(q('ol.tai-transcript')!.textContent!, /Weighing/, 'not in the reply\'s own line');
    await click(pills[0]!.querySelector('button'), 'Thought');
    assert.ok(qa('.ui-popover').some(p => /Weighing the two dates\./.test(p.textContent!)), 'opened on demand');
  } finally { await act(async () => root.unmount()); host.remove(); qa('.ui-popover').forEach(p => p.remove()); }
});

assert.equal(foreign, 0, 'nothing left this process');
finishEvidenceSuite('v6.8.8.11 s5 Gate A mounted: the Thought pill, its inspector, one home');
