// v6.8.8.11 session 2, Gate A mounted: the background work on her stage and on Mini TIA. (A.1) TaiCompanion given background='dreaming' draws it while nothing live
// draws her, and Mini TIA says "Dreaming", never "processing"; (A.2) every live state comes first, at once, and Dreaming is back afterwards; (A.3) the three Dreaming
// sliders in the Visuals drawer, kept through "Reset horizon" and read by Save appearance; the previewer's Play while background work runs; (A.4) TaiDelivery's work
// node on the big stage, its popover, actions, Escape, and nothing on Mini TIA's orb; (A.5) the real TaiScene draws the three looks and holds her shape under reduced
// motion. Real: TaiCompanion, TaiDelivery, TaiScene, the horizon bus, visualPreview. Stand-ins: a counting WebGL renderer, made-up sessions and work, a fixed stage
// ring, an in-memory findings store, a sleep transport with no changes, a fetch that fails the proof. No provider, no microphone, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { parseHTML } from 'linkedom';
import { TaiCompanion, __resetTaiSessionForTests, type TaiCompanionProps } from '../../src/components/tai/TaiCompanion';
import { TaiScene } from '../../src/components/tai/taiScene';
import { TaiDelivery, type WorkNode } from '../../src/components/TaiDelivery';
import { __resetDeliveryBusForTests, openNodeState } from '../../src/components/tai/deliveryBus';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { visualPreviewPlaying, chooseVisualPreview, resetVisualPreviewForTests } from '../../src/components/tai/visualPreview';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst, writeFinding } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests, waitingLabel, openWaiting } from '../../src/utils/tai/delivery/waiting';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const reactProps = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const qa = (s: string) => [...document.querySelectorAll(s)] as HTMLElement[];
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const DomEvent = (parseHTML('<!doctype html><html></html>') as unknown as { Event: typeof Event }).Event;
const escape = async () => { await act(async () => { document.dispatchEvent(Object.assign(new DomEvent('keydown', { bubbles: true, cancelable: true }), { key: 'Escape' })); }); await settle(); };
const renderer = () => ({ make: (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer });

/* what the real scene is told (the calls still reach it) */
const told: string[] = [], dreams: Array<{ shape: number; chroma: number; fade: number }> = [];
const realRuntime = TaiScene.prototype.setRuntime, realDream = TaiScene.prototype.setDream;
TaiScene.prototype.setRuntime = function (v) { told.push(v.state); return realRuntime.call(this, v); };
TaiScene.prototype.setDream = function (d) { dreams.push({ ...d }); return realDream.call(this, d); };

let at = 2;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent);
const idle = () => newTaiSession({ sessionId: 'a-idle', mode: 'text', at: 1 });
const micOff = () => step(newTaiSession({ sessionId: 'a-live', mode: 'xai-realtime', at: 1 }), { type: 'session.connected' });
const listening = () => step(micOff(), { type: 'mic.started' });
const speaking = () => { let s = step(newTaiSession({ sessionId: 'a-speak', mode: 'qwen-local', at: 1 }), { type: 'session.connected' }); s = step(s, { type: 'response.started', responseId: 'r1', source: 'qwen-local' }); s = step(s, { type: 'response.generated', responseId: 'r1', text: 'one two', cumulative: true }); return step(s, { type: 'playback.started', responseId: 'r1' }); };
const inState = (state: string) => ({ ...micOff(), state } as TaiSessionV1);
const convo = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() { assert.fail('nothing starts'); }, onStop() {}, onInterrupt() {}, composer: <div>composer</div> });

const mount = async (initial: Partial<TaiCompanionProps> & { session?: TaiSessionV1 } = {}) => {
  __resetTaiSessionForTests(); resetVisualPreviewForTests(); told.length = 0; dreams.length = 0;
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), gl = renderer();
  const render = async (p: Partial<TaiCompanionProps> & { session?: TaiSessionV1 } = {}) => { const { session = idle(), ...rest } = p; await act(async () => root.render(<TaiCompanion active selected webgl createRenderer={gl.make} conversation={convo(session)} {...rest} />)); await settle(); };
  await render(initial);
  return { render, unmount: async () => { await act(async () => root.unmount()); el.remove(); resetVisualPreviewForTests(); __resetTaiSessionForTests(); } };
};
const runtime = () => q('.tai-host')?.dataset.taiRuntime;
const dockLive = () => qa('[data-tai-dock-live]').map(e => e.textContent);

await provesAsync({ ...C, id: 'v68811.s2.ga.idle_stage_dreams_and_mini_says_dreaming_and_never_processing', sourceRef: 'TaiCompanion bgNow, stateWord, data-tai-dock-live' }, async () => {
  const m = await mount({ background: 'dreaming' });
  try {
    assert.equal(runtime(), 'dreaming', 'the idle stage'); assert.equal(told.at(-1), 'dreaming', 'and the scene draws it');
    await m.render({ background: 'dreaming', selected: false }); assert.ok(q('[data-tai-dock]'), 'she is docked');
    assert.deepEqual(dockLive(), ['Dreaming'], 'an idle session: exactly one line'); assert.doesNotMatch(document.body.textContent!, /processing/i);
    await m.render({ background: 'dreaming', selected: false, session: micOff() });
    assert.deepEqual(dockLive(), ['Mic off · Dreaming · spend unknown'], 'a live voice session, mic off: one line, the microphone\'s word first (a metered session also says its spend)'); assert.doesNotMatch(document.body.textContent!, /processing/i);
    await m.render({ background: 'dreaming', selected: false, working: { id: 'hub:a', caption: 'Job a', since: 1 } });
    assert.equal(runtime(), 'dreaming', 'the general working look does not stand over it'); assert.deepEqual(dockLive(), ['Dreaming']); assert.doesNotMatch(q('.tai-dock')!.textContent!, /processing/i);
    await m.render({ background: null, selected: false }); assert.deepEqual(dockLive(), [], 'no background work: no line when idle'); assert.equal(runtime(), 'rest');
    await m.render({ background: 'checkup-running', selected: false }); assert.deepEqual(dockLive(), ['Check-up running']);
    await m.render({ background: 'handover-note', selected: false }); assert.deepEqual(dockLive(), ['Handover note']);
    assert.equal(foreign, 0);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.every_live_state_comes_before_the_background_and_it_is_back_afterwards', sourceRef: 'TaiCompanion elseQuiet, lookGoingOn, bgNow' }, async () => {
  const m = await mount({ background: 'dreaming', selected: false });
  const live: Array<[string, Partial<TaiCompanionProps> & { session?: TaiSessionV1 }, string]> = [
    ['speaking', { session: speaking() }, 'speaking'], ['listening with the mic', { session: listening() }, 'listening'],
    ['transcribing', { session: inState('transcribing') }, 'transcribing'], ['interrupted', { session: inState('interrupted') }, 'interrupted'], ['error', { session: inState('error') }, 'error'],
    ['scribing', { scribing: true }, 'scribing'], ['a document tool', { documentWork: true }, 'document-edit'],
    ['her hands acting', { handsAction: { act: 'type', app: 'Notes', state: 'acting' } }, 'processing'], ['her hands, yours', { handsAction: { act: 'type', app: 'Notes', state: 'yours' } }, 'rest'],
    ['a look', { vision: { kind: 'camera', stage: 'examining', note: null } }, 'rest'],
  ];
  try {
    for (const [what, props, state] of live) {
      await m.render({ background: 'dreaming', selected: false, ...props });
      assert.equal(runtime(), state, `${what}: its own look, at once`); assert.equal(q('[data-tai-dock-background]'), null, what);
      assert.doesNotMatch(dockLive().join(' '), /Dreaming/, `${what}: the line does not say Dreaming`); assert.notEqual(told.at(-1), 'dreaming', `${what}: the scene too`);
      await m.render({ background: 'dreaming', selected: false });
      assert.equal(runtime(), 'dreaming', `${what} over: Dreaming is back`); assert.deepEqual(dockLive(), ['Dreaming']);
    }
    await m.render({ background: 'dreaming', selected: false, vision: { kind: 'screen', stage: 'done', note: null } });
    assert.equal(runtime(), 'dreaming', 'a finished look does not hold it back'); assert.deepEqual(dockLive(), ['Dreaming']);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.the_three_dreaming_sliders_change_the_look_survive_reset_horizon_and_count_as_unsaved', sourceRef: 'TaiCompanion Card Dreaming, setDream, savedLookOf, Reset horizon' }, async () => {
  const published: number[] = [], realPublish = horizon.publish;
  horizon.publish = (p => { if (p.settings?.dreamShape !== undefined) published.push(p.settings.dreamShape); return realPublish.call(horizon, p); }) as typeof horizon.publish;
  // a look saved before the sliders existed
  const { dreamShape: _s, dreamChroma: _c, dreamFade: _f, ...old } = HORIZON_DEFAULTS;
  const appearance = { saved: { appearance: { quality: 'auto', volatility: 0.55, calm: false, horizon: old }, savedAt: 68811 }, onSave: async () => ({ ok: true, message: '' }) };
  const m = await mount({ appearance });
  try {
    await click(q('[data-taui-drawer-handle]'), 'the Visuals handle');
    const card = () => q('[data-taui-drawer] [data-taui-dreaming]')!;
    const inputs = () => [...card().querySelectorAll('input[type="range"]')] as HTMLInputElement[];
    const values = () => inputs().map(i => i.getAttribute('value'));
    const state = () => q('[data-taui-drawer] [data-appearance-state]')!.getAttribute('data-appearance-state');
    assert.deepEqual([...card().querySelectorAll('label.tai-range')].map(l => l.querySelector('span')!.textContent), ['Shapeshift depth', 'Chromatophore richness', 'Camouflage fade']);
    assert.deepEqual(values(), ['100', '100', '100']); assert.equal(state(), 'saved', 'an old save reads them at full and is still "Saved"');
    for (const [i, v] of [[0, '40'], [1, '60'], [2, '0']] as const) { await act(async () => reactProps(inputs()[i]!).onChange({ target: { value: v } })); await settle(20); }
    assert.deepEqual(values(), ['40', '60', '0']); assert.equal(state(), 'unsaved', 'a moved slider is an unsaved change');
    assert.deepEqual(dreams.at(-1), { shape: 0.4, chroma: 0.6, fade: 0 }, 'her scene has them'); assert.equal(published.at(-1), 0.4, 'and the look\'s settings');
    const horizonSwitch = q('[data-taui-drawer] fieldset.tai-horizon-settings [role="switch"]')!;
    await click(horizonSwitch, 'Show horizon off'); assert.equal(inputs().filter(i => i.hasAttribute('disabled')).length, 0, 'they draw her network, so they stay enabled with the horizon off');
    await click(horizonSwitch, 'Show horizon on');
    await click(q('[data-taui-drawer] .tai-horizon-advanced .ui-detail-pill'), 'Advanced horizon tuning');
    await click(qa('button').find(b => b.textContent === 'Reset horizon'), 'Reset horizon');
    assert.deepEqual(values(), ['40', '60', '0'], '"Reset horizon" leaves them'); assert.deepEqual(dreams.at(-1), { shape: 0.4, chroma: 0.6, fade: 0 });
  } finally { horizon.publish = realPublish; await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.preview_play_works_while_background_work_runs', sourceRef: 'TaiCompanion sessionDraws, vpLook' }, async () => {
  const m = await mount({ background: 'dreaming' });
  try {
    await click(q('[data-taui-drawer-handle]'), 'the Visuals handle');
    const play = () => q('[data-taui-drawer] [data-taui-preview-action="play"]') as HTMLButtonElement | null;
    await act(async () => chooseVisualPreview('checkup-running')); await settle();
    assert.ok(play() && !play()!.disabled, 'Play is offered while she dreams');
    await click(play(), 'Play'); assert.equal(visualPreviewPlaying(), 'checkup-running'); assert.equal(runtime(), 'checkup-running');
    await click(q('[data-taui-drawer] [data-taui-preview-action="stop"]'), 'Stop'); assert.equal(runtime(), 'dreaming', 'and back');
  } finally { await m.unmount(); }
});

/* ── TaiDelivery: the work node ── */
const delivery = async (body: (render: (work: readonly WorkNode[]) => Promise<void>) => Promise<void>) => {
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  __resetDeliveryBusForTests(); __resetWaitingForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const session = micOff();
  try { await body(async work => { await act(async () => root.render(<TaiDelivery session={session} firstReadMs={0} work={work} />)); await settle(80); }); }
  finally { await act(async () => root.unmount()); host.remove(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null); }
};
const dreamingWork = (ran: string[]): WorkNode => ({ kind: 'dreaming', label: 'Dreaming', line: 'Step 2 of 9', since: Date.now() - 65_000, level: 1 / 9, actions: [{ id: 'open-checkup', label: 'Open in Check-up', run: () => { ran.push('open'); } }, { id: 'pause-sleep', label: 'Pause sleep', run: async () => { ran.push('pause'); return 'Paused.'; } }] });
const nodes = () => qa('[data-tai-work-node]');

await provesAsync({ ...C, id: 'v68811.s2.ga.the_stage_node_reads_dreaming_opens_what_it_is_doing_acts_closes_on_escape_and_when_the_work_ends', sourceRef: 'TaiDelivery.tsx WorkNode button, WorkItem' }, async () => {
  __resetHorizonForTests(); const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  try {
    await delivery(async render => {
      const ran: string[] = [], work = dreamingWork(ran);
      await render([work]);
      assert.equal(nodes().length, 1); const node = nodes()[0] as HTMLButtonElement;
      assert.equal(node.dataset.anchor, 'ring'); assert.equal(node.textContent, 'Dreaming', 'the button says exactly that'); assert.equal(node.getAttribute('aria-expanded'), 'false');
      assert.equal(openNodeState('dreaming').count, 1); assert.equal(openNodeState('dreaming').level, 1 / 9, 'her neuron is lit, with how far it is');
      assert.equal(waitingLabel(), null, 'background work is not "waiting"'); assert.equal(openWaiting(), false);
      let focused = 0; (node as unknown as { focus: () => void }).focus = () => { focused++; };
      await click(node, 'the node');
      const pop = () => q('[data-tai-drawer][data-tai-drawer-list="dreaming"]');
      assert.ok(pop(), 'the popover'); assert.equal(pop()!.getAttribute('role'), 'dialog'); assert.equal(pop()!.getAttribute('aria-label'), 'Dreaming'); assert.equal(node.getAttribute('aria-expanded'), 'true');
      assert.equal(pop()!.querySelector('[data-tai-work-line]')!.textContent, 'Step 2 of 9');
      assert.match(pop()!.querySelector('[data-tai-work-elapsed]')!.textContent!, /^Running for 1:\d\d$/);
      assert.deepEqual([...pop()!.querySelectorAll('[data-tai-work-action]')].map(b => b.textContent), ['Open in Check-up', 'Pause sleep']);
      await click(pop()!.querySelector('[data-tai-work-action="pause-sleep"]'), 'Pause sleep'); assert.deepEqual(ran, ['pause']); assert.match(pop()!.textContent!, /Paused\./);
      await escape(); assert.equal(pop(), null, 'Escape closes it'); assert.equal(focused, 1, 'and focus goes back to the node');
      await render([{ ...work, sinceSeen: true }]); await click(nodes()[0], 'reopen'); assert.match(pop()!.querySelector('[data-tai-work-elapsed]')!.textContent!, /^Running for at least 1:\d\d$/);
      await render([]); assert.equal(pop(), null, 'the work ended: the popover closes'); assert.equal(nodes().length, 0); assert.equal(openNodeState('dreaming').count, 0); assert.equal(openNodeState('dreaming').level, undefined);
      await render([work]); assert.equal(pop(), null, 'and the next run does not reopen it');
    });
  } finally { detach(); }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.an_actions_answer_stays_to_be_read_after_its_work_ends_and_never_turns_up_under_what_is_waiting', sourceRef: 'TaiDelivery.tsx said, workSaid, the close-when-work-ends effect, the waiting opener' }, async () => {
  __resetHorizonForTests(); const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 2e6; i < 240; i++) horizonFrame(t += 16.7);
  try {
    await delivery(async render => {
      await writeFinding({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'Merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }], createdAt: Date.now(), state: 'open', actions: ['dismiss'] });
      let answer!: (s: string) => void;
      const work: WorkNode = { ...dreamingWork([]), actions: [{ id: 'quiet', label: 'Open', run: () => {} }, { id: 'pause-sleep', label: 'Pause sleep', run: () => new Promise<string>(res => { answer = res; }) }] };
      const pop = () => q('[data-tai-drawer]'), node = () => q('[data-tai-work-node]');
      const press = (id: string) => click(q(`[data-tai-work-action="${id}"]`), id);
      const away = async () => { await act(async () => { document.body.dispatchEvent(new DomEvent('pointerdown', { bubbles: true })); }); await settle(); };
      const paused = async () => {
        await render([work]); await click(node(), 'the node'); await press('pause-sleep');
        await render([]);   // the work ends before the answer arrives
        await act(async () => answer('Paused. She will not sleep again until you turn it back on.')); await settle();
        assert.equal(node(), null, 'the work is over'); assert.ok(pop(), 'and what it answered stays to be read'); assert.equal(pop()!.getAttribute('aria-label'), 'Dreaming');
        assert.match(pop()!.textContent!, /Paused\. She will not sleep again/); assert.doesNotMatch(pop()!.textContent!, /Nothing is waiting/);
      };
      await paused(); await escape(); assert.equal(pop(), null, 'until Escape');
      await paused(); await away(); assert.equal(pop(), null, 'or a click away');
      const waiting = async () => { await act(async () => { assert.equal(openWaiting(), true); }); await settle(); assert.equal(pop()!.getAttribute('data-tai-drawer-list'), 'all'); assert.match(pop()!.textContent!, /Three old branches/); assert.doesNotMatch(pop()!.textContent!, /Paused/, 'the old answer is not under "What is waiting"'); await escape(); };
      await waiting();                       // after it was closed
      await paused(); await waiting();       // and while it is still up
      await render([work]); await click(node(), 'the node'); await press('quiet'); await render([]);
      assert.equal(pop(), null, 'nothing to read: it closes with the work');
    });
  } finally { detach(); }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.mini_tia_has_no_work_node', sourceRef: 'TaiDelivery.tsx (!anchor.mini)' }, async () => {
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect; dock.append(orb); document.body.append(dock);
  try {
    await delivery(async render => {
      await render([dreamingWork([])]);
      assert.equal(nodes().length, 0); assert.equal(qa('[data-tai-open-node]').length, 0); assert.equal(waitingLabel(), null);
    });
  } finally { dock.remove(); }
});

/* ── the scene ── */
type Buf = { g: { n: number; pos: Float32Array }; dpos: Float32Array; last: number; frame: (t: number) => void };
const meanDist = (b: Buf) => { let s = 0; for (let i = 0; i < b.g.n; i++) s += Math.hypot(b.dpos[i * 3]! - b.g.pos[i * 3]!, b.dpos[i * 3 + 1]! - b.g.pos[i * 3 + 1]!, b.dpos[i * 3 + 2]! - b.g.pos[i * 3 + 2]!); return s / b.g.n; };
await provesAsync({ ...C, id: 'v68811.s2.ga.under_reduced_motion_dreaming_still_turns_its_colours_a_few_frames_a_second_and_rest_draws_nothing', sourceRef: 'taiScene.ts drawFrame: the redraw gate (lastDrawn), dreamT' }, async () => {
  const realRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;   // the frames below are the only ones
  try {
    for (const compact of [false, true]) {
      const host = document.createElement('div'); document.body.append(host);
      const scene = new TaiScene(host, { quality: 'low', reducedMotion: true, volatility: 0, compact }, renderer().make);
      const b = scene as unknown as Buf & { dreamT: number };
      try {
        scene.setActive(true);
        let now = b.last;
        const run = (seconds: number) => { const frames = scene.stats().frames, t = b.dreamT; for (let i = 0; i < Math.round(seconds * 60); i++) b.frame(now += 1000 / 60); return { drawn: (scene.stats().frames - frames) / seconds, dreamt: b.dreamT - t }; };
        scene.setRuntime({ state: 'dreaming', micOn: false, speaking: false, fixture: false } as never); run(1);
        const d = run(10), name = compact ? 'compact' : 'full';
        assert.ok(d.drawn >= 6.5 && d.drawn <= 9, `${name}: a few draws a second (${d.drawn})`);
        assert.ok(Math.abs(d.dreamt - 10) < 0.3, `${name}: her dream keeps real time (${d.dreamt.toFixed(2)} s in 10 s)`);
        assert.ok(meanDist(b) < 0.01, `${name}: her shape holds still (${meanDist(b)})`);
        scene.setRuntime({ state: 'rest', micOn: false, speaking: false, fixture: false } as never); run(5);
        assert.equal(run(5).drawn, 0, `${name}: at rest nothing is drawn`);
      } finally { scene.dispose(); host.remove(); }
    }
  } finally { globalThis.requestAnimationFrame = realRaf; }
});

await provesAsync({ ...C, id: 'v68811.s2.ga.the_scene_draws_the_three_looks_shifts_her_shape_while_dreaming_and_holds_it_under_reduced_motion', sourceRef: 'taiScene.ts setRuntime(background), setDream, reducedMotion' }, async () => {
  const host = document.createElement('div'); document.body.append(host);
  const scene = new TaiScene(host, { quality: 'low', reducedMotion: false, volatility: 0, compact: false }, renderer().make);
  const b = scene as unknown as Buf;
  const rt = (state: string) => ({ state, micOn: false, speaking: false, fixture: false }) as never;
  const most = (seconds: number) => { let m = 0; for (let i = 0; i < Math.round(seconds / 0.04); i++) { b.frame(b.last + 40); m = Math.max(m, meanDist(b)); } return m; };
  try {
    scene.setActive(true); await settle(60);
    const rest = most(1);
    for (const k of ['checkup-running', 'handover-note']) { scene.setRuntime(rt(k)); assert.doesNotThrow(() => most(6), k); }
    scene.setRuntime(rt('dreaming')); const dreaming = most(16);
    assert.ok(dreaming > rest + 4, `her shape shifts (${rest.toFixed(2)} -> ${dreaming.toFixed(2)})`);
    scene.setDream({ shape: 0, chroma: 1, fade: 1 }); most(0.2); const flat = most(4); assert.ok(flat < 1, `shapeshift depth 0 holds it (${flat.toFixed(2)})`);
    scene.setDream({ shape: 1, chroma: 1, fade: 1 }); scene.setReducedMotion(true); most(0.2); const still = most(8); assert.ok(still < 0.01, `reduced motion holds her shape (${still.toFixed(3)})`);
    scene.setReducedMotion(false); scene.setRuntime(rt('rest')); most(6); assert.ok(meanDist(b) < rest + 3, 'back to rest');
  } finally { scene.dispose(); host.remove(); }
});

TaiScene.prototype.setRuntime = realRuntime; TaiScene.prototype.setDream = realDream;
finishEvidenceSuite('v68811-s2-gate-a-ui');
