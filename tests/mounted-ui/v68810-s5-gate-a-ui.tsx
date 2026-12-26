// v6.8.8.10 session 5, Gate A mounted: (A.1) the stage has no left pane; the readout holds a "Visuals" handle; a click opens the drawer pinned, on the app shell, with the
// graphics controls; Unpinned, leaving the readout and the drawer closes it after the grace (coming back cancels), Escape closes it unless a popover or list opened from
// inside it has the key, and the handle closes it; (A.2) no Minimize or Close in the drawer; one Motion card (the four render qualities as one segmented choice, Calm
// motion and the state chip), the three top sliders on one Look card; (A.3) the Visual-State Previewer: Play draws the chosen state on the scene's host, Stop returns
// to the session's, a live session ends it, and nothing starts, listens or is sent. Real: TaiCompanion's stage, StageReadoutDrawer, visualPreview, the ui blocks.
// Stand-ins: a counting WebGL renderer, made-up sessions, a fetch that fails the proof. No provider, no microphone, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { parseHTML } from 'linkedom';
import { Select } from '../../src/components/ui';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { newTaiSession, reduceTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { visualPreviewPlaying, visualPreviewChosen, resetVisualPreviewForTests } from '../../src/components/tai/visualPreview';
import { DRAWER_CLOSE_GRACE_MS } from '../../src/components/tai/StageReadoutDrawer';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
// a fixed layout box, and a window the drawer can be placed in (the test DOM has neither)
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
const click = async (el: Element | null, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
// events dispatched on linkedom nodes must be linkedom events
const DomEvent = (parseHTML('<!doctype html><html></html>') as unknown as { Event: typeof Event }).Event;
const escape = async (target: EventTarget) => { await act(async () => { target.dispatchEvent(Object.assign(new DomEvent('keydown', { bubbles: true, cancelable: true }), { key: 'Escape' })); }); await settle(); };
const renderer = () => { const calls = { render: 0, dispose: 0 }; return { calls, make: (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() { calls.render++; }, dispose() { calls.dispose++; }, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer }; };

let starts = 0;
const convo = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() { starts++; }, onStop() {}, onInterrupt() {}, composer: <div data-fixture-composer>composer</div> });
const idle = () => newTaiSession({ sessionId: 'ga-idle', mode: 'text', at: 1 });
const listening = () => reduceTaiSession(reduceTaiSession(newTaiSession({ sessionId: 'ga-live', mode: 'xai-realtime', at: 1 }), { type: 'session.connected', epoch: 0, at: 2 }), { type: 'mic.started', epoch: 0, at: 3 });   // a live voice session with her microphone capturing

const mount = async (session: TaiSessionV1) => {
  __resetTaiSessionForTests(); resetVisualPreviewForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), gl = renderer();
  const render = async (s: TaiSessionV1) => { await act(async () => root.render(<TaiCompanion active selected webgl createRenderer={gl.make} conversation={convo(s)} />)); await settle(); };
  await render(session);
  return { el, gl, render, unmount: async () => { await act(async () => root.unmount()); el.remove(); resetVisualPreviewForTests(); } };
};
const handle = () => q('[data-taui-drawer-handle]');
const drawer = () => q('[data-taui-drawer]');
const runtime = () => q('.tai-host')?.dataset.taiRuntime;

await provesAsync({ ...C, id: 'v68810.s5.ga.stage_has_no_left_pane_and_the_readout_opens_a_pinned_visuals_drawer_that_closes_four_ways', sourceRef: 'TaiCompanion TaiStage; StageReadoutDrawer (handle, pin, leave grace, Escape, handle again)' }, async () => {
  const m = await mount(idle());
  try {
    assert.equal(q('.taui-rail-context'), null, 'no left pane'); assert.equal(q('[aria-label="About this experiment"]'), null);
    assert.ok(q('.taui-center .taui-hud-slot dl.tai-hud'), 'the readout stays in the stage\'s upper right'); assert.ok(q('.taui-hud-slot [data-taui-readout-dock]'), 'inside its dock');
    assert.ok(q('.taui-status-slot[data-taui-status]'), 'the stage keeps its status slot');
    assert.equal(qa('[data-taui-visual-controls]').length, 0, 'closed: no controls mounted'); assert.equal(drawer(), null);
    assert.match(handle()!.textContent!, /Visuals/); assert.equal(handle()!.getAttribute('aria-expanded'), 'false');
    // open: pinned, on the shell (not in the stage), with the controls, the renderer status and the folds
    await click(handle(), 'the handle');
    assert.equal(drawer()!.getAttribute('data-taui-drawer'), 'pinned'); assert.equal(drawer()!.getAttribute('role'), 'dialog'); assert.equal(handle()!.getAttribute('aria-expanded'), 'true');
    assert.equal(q('.taui-center')!.contains(drawer()), false, 'the drawer is a layer on the shell, out of the stage');
    assert.equal(qa('[data-taui-drawer] [data-taui-readout][data-taui-visual-controls]').length, 1, 'one graphics control owner');
    assert.ok(q('[data-taui-drawer] [data-tai-liveness]'), 'the renderer status is in the drawer');
    for (const k of ['data-taui-reactions', 'data-taui-about']) assert.ok(q(`[data-taui-drawer] [${k}]`), `${k} fold in the drawer`);
    assert.equal(q('[data-taui-drawer] [data-owner-eval]'), null, 'no owner evaluation without a lifecycle');
    assert.equal(q('.taui-center')!.querySelectorAll('[data-taui-visual-controls]').length, 0, 'and none left on the stage');
    // Pinned: leaving does not close it
    const dock = q('[data-taui-readout-dock]')!;
    await act(async () => { reactProps(dock).onMouseLeave(); reactProps(drawer()!).onMouseLeave(); }); await settle(DRAWER_CLOSE_GRACE_MS + 120);
    assert.ok(drawer(), 'pinned: leaving does not close it');
    // Unpin
    const pin = q('[data-taui-drawer-pin]')!; assert.equal(pin.getAttribute('data-taui-drawer-pin'), 'pinned'); assert.equal(pin.getAttribute('aria-pressed'), 'true');
    await click(pin, 'unpin'); assert.equal(drawer()!.getAttribute('data-taui-drawer'), 'unpinned'); assert.equal(q('[data-taui-drawer-pin]')!.getAttribute('aria-pressed'), 'false');
    // Unpinned: leaving both closes it after the grace; coming back first cancels
    await act(async () => { reactProps(dock).onMouseLeave(); }); await settle(40);
    assert.ok(drawer(), 'not yet: inside the grace');
    await act(async () => { reactProps(drawer()!).onMouseEnter(); }); await settle(DRAWER_CLOSE_GRACE_MS + 120);
    assert.ok(drawer(), 'coming back (into the drawer) cancels the close');
    await act(async () => { reactProps(drawer()!).onMouseLeave(); }); await settle(DRAWER_CLOSE_GRACE_MS + 150);
    assert.equal(drawer(), null, 'unpinned: leaving the readout and the drawer closes it after the grace'); assert.equal(handle()!.getAttribute('aria-expanded'), 'false');
    // Escape closes it
    await click(handle(), 'reopen'); assert.equal(drawer()!.getAttribute('data-taui-drawer'), 'pinned', 'opening again is pinned again');
    await escape(document); assert.equal(drawer(), null, 'Escape closes the drawer');
    // Escape belongs to a popover opened from inside it first
    await click(handle(), 'reopen'); await click(q('[data-taui-drawer] .tai-horizon-advanced .ui-detail-pill'), 'Advanced horizon tuning');
    const pop = q('.ui-detail-popover')!; assert.ok(pop, 'the popover opened');
    await escape(pop); assert.ok(drawer(), 'Escape from inside a popover does not close the drawer');
    // ... and to a list
    assert.equal(q('.ui-detail-popover'), null, 'the popover took that Escape for itself and closed');
    await click(q('[data-taui-drawer] [data-taui-visual-preview] .ui-select-button'), 'the preview list'); const list = q('[role="listbox"]')!; assert.ok(list);
    await escape(list); assert.ok(drawer(), 'Escape from inside a list does not close the drawer');
    // the handle closes it
    await click(handle(), 'the handle again'); assert.equal(drawer(), null, 'the handle closes it'); assert.equal(foreign, 0, 'nothing reached the network');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.s5.ga.drawer_has_no_minimize_or_close_one_motion_card_and_the_three_sliders_on_one_card', sourceRef: 'TaiCompanion controlsNode (previewRow, Card Motion, Card Look)' }, async () => {
  const m = await mount(idle());
  try {
    await click(handle(), 'the handle');
    assert.equal(q('[data-taui-drawer] [data-tai-action="minimize"]'), null, 'no Minimize in the drawer'); assert.equal(q('[data-taui-drawer] [data-tai-action="close"]'), null, 'no Close in the drawer');
    assert.equal(q('.tai-modes'), null, 'the view group is gone');
    // Motion: the four qualities as one segmented choice, Calm motion, and the state chip
    const motion = q('[data-taui-drawer] [data-taui-motion]')!; assert.ok(motion, 'one Motion card');
    const group = motion.querySelector('[role="radiogroup"][aria-label="Render quality"]')!; assert.ok(group, 'Render quality is one segmented choice on the Motion card');
    const seg = (name: string) => [...group.querySelectorAll('button[role="radio"]')].find(b => b.textContent === name) as HTMLButtonElement;
    assert.deepEqual([...group.querySelectorAll('button[role="radio"]')].map(b => b.textContent), ['Auto', 'High', 'Balanced', 'Low']);
    assert.equal(group.querySelectorAll('[aria-checked="true"]').length, 1, 'exactly one quality is chosen');
    await click(seg('Low'), 'Low'); assert.equal(seg('Low').getAttribute('aria-checked'), 'true'); assert.equal(group.querySelectorAll('[aria-checked="true"]').length, 1, 'choosing Low unchooses the rest');
    await click(seg('High'), 'High'); assert.equal(seg('High').getAttribute('aria-checked'), 'true'); assert.equal(seg('Low').getAttribute('aria-checked'), 'false');
    const calm = motion.querySelector('[role="switch"][aria-label^="Calm motion:"]') as HTMLButtonElement; assert.ok(calm, 'Calm motion sits on the Motion card');
    const chip = () => motion.querySelector('[data-taui-motion-state]')!.getAttribute('data-taui-motion-state');
    const before = chip(); assert.ok(['full', 'system'].includes(before!), `starts full (or by the system's setting): ${before}`);
    if (before === 'full') { await click(calm, 'Calm motion'); assert.equal(chip(), 'calm', 'the chip says Calm'); assert.equal(motion.querySelector('[data-taui-motion-state]')!.textContent, 'Calm'); await click(calm, 'Calm motion off'); assert.equal(chip(), 'full'); }
    else assert.equal(calm.hasAttribute('disabled'), true, 'reduced by the system: the switch says so and is not the owner\'s to change');
    // Look: the three sliders on one card
    const look = q('[data-taui-drawer] [data-taui-sliders]')!; assert.ok(look, 'one Look card');
    const labels = [...look.querySelectorAll('label.tai-range')].map(l => l.querySelector('span')!.textContent);
    assert.deepEqual(labels, ['Volatility', 'Horizon intensity', 'Black point'], 'the three sliders, together, in order');
    assert.equal(look.querySelectorAll('input[type="range"]').length, 3);
    const dreaming = q('[data-taui-drawer] [data-taui-dreaming]')!; assert.ok(dreaming, 'v6.8.8.11 s2: the Dreaming sliders have their own card');
    assert.equal(qa('[data-taui-drawer] label.tai-range').filter(l => !look.contains(l) && !dreaming.contains(l)).length, 0, 'the other advanced sliders stay in the advanced pill, not loose in the drawer');
    const volatility = look.querySelector('input')!; await act(async () => reactProps(volatility).onChange({ target: { value: '37' } })); await settle(20);
    assert.equal(volatility.getAttribute('value'), '37', 'a slider changes the look');
    // the horizon fold keeps its switch and its advanced pill
    const fold = q('[data-taui-drawer] fieldset.tai-horizon-settings')!; assert.match(fold.textContent!, /Show horizon/); assert.ok(fold.querySelector('.tai-horizon-advanced'), 'Advanced horizon tuning stays');
    const show = fold.querySelector('[role="switch"]') as HTMLButtonElement; await click(show, 'Show horizon off');
    assert.equal(look.querySelectorAll('input:disabled, input[disabled]').length, 2, 'with the horizon off, its two sliders are disabled and Volatility is not');
    await click(show, 'Show horizon on');
    assert.ok(q('[data-taui-drawer] [data-taui-preview]'), 'the previewer card is the first thing in the drawer');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.s5.ga.previewer_play_draws_the_state_stop_returns_a_live_session_takes_over_and_nothing_starts', sourceRef: 'TaiCompanion previewRow, vpLook, previewYieldsTo; visualPreview.ts' }, async () => {
  const m = await mount(idle());
  try {
    await click(handle(), 'the handle');
    const row = () => q('[data-taui-drawer] [data-taui-visual-preview]')!, play = () => q('[data-taui-drawer] [data-taui-preview-action="play"]') as HTMLButtonElement | null, stop = () => q('[data-taui-drawer] [data-taui-preview-action="stop"]');
    assert.equal(row().getAttribute('data-taui-visual-preview'), 'stopped'); assert.equal(runtime(), 'rest', 'the session\'s own state'); assert.ok(play() && !play()!.disabled, 'Play is offered'); assert.equal(stop(), null);
    assert.equal(row().querySelector('.ui-select-value')!.textContent, 'Document work', 'the row starts on Document work');
    // Play (the default state)
    await click(play(), 'Play');
    assert.equal(row().getAttribute('data-taui-visual-preview'), 'document-work'); assert.equal(runtime(), 'document-edit', 'the scene is drawn in Document work'); assert.equal(visualPreviewPlaying(), 'document-work');
    assert.ok(stop() && !play(), 'Play becomes Stop');
    // choose another while playing: it plays that one
    await click(row().querySelector('.ui-select-button'), 'the list'); assert.equal(qa('[role="listbox"] [role="option"]').length, 16, 'every state to choose');
    await click(q('[role="listbox"] [data-value="speaking"]'), 'Speaking'); assert.equal(runtime(), 'speaking'); assert.equal(row().getAttribute('data-taui-visual-preview'), 'speaking'); assert.equal(q('.tai-host')!.dataset.taiMic, 'off');
    await click(row().querySelector('.ui-select-button'), 'the list'); await click(q('[role="listbox"] [data-value="listening"]'), 'Listening');
    assert.equal(runtime(), 'listening'); assert.equal(q('.tai-host')!.dataset.taiMic, 'on', 'a previewed listening draws the hot microphone look');
    await click(row().querySelector('.ui-select-button'), 'the list'); await click(q('[role="listbox"] [data-value="ambient"]'), 'Ambient');
    assert.equal(q('.tai-host')!.dataset.taiAmbient, 'hot', 'a previewed ambient look is the photon ring hot');
    // Stop
    await click(stop(), 'Stop'); assert.equal(runtime(), 'rest', 'Stop returns to the session\'s own state'); assert.equal(row().getAttribute('data-taui-visual-preview'), 'stopped'); assert.equal(visualPreviewPlaying(), null);
    assert.equal(visualPreviewChosen(), 'ambient', 'the row keeps the choice'); assert.equal(q('.tai-host')!.dataset.taiAmbient, 'off');
    // a live session takes over: it ends a preview, and Play is not offered while it draws her
    await click(play(), 'Play again'); assert.equal(runtime(), 'listening', 'ambient previews as listening (hot ring)');
    await m.render(listening()); assert.equal(visualPreviewPlaying(), null, 'a live session started: the preview stopped'); assert.equal(runtime(), 'listening', 'her state is the session\'s');
    assert.equal(row().getAttribute('data-taui-visual-preview'), 'stopped'); assert.equal(play()!.disabled, true, 'Play is disabled while a session draws her');
    await m.render(idle()); assert.equal(play()!.disabled, false, 'and offered again when it ends'); assert.equal(runtime(), 'rest', 'the ended preview left nothing behind');
    assert.equal(starts, 0, 'no session or microphone was ever started'); assert.equal(foreign, 0, 'nothing was sent');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.z0.ga.preview_list_is_on_the_shell_picks_and_closes_and_a_plain_select_keeps_its_list_inside', sourceRef: 'ui Select `portal` (onShell, outside click, Escape); TaiCompanion previewRow' }, async () => {
  const m = await mount(idle());
  try {
    await click(handle(), 'the handle');
    const row = () => q('[data-taui-drawer] [data-taui-visual-preview]')!, button = () => row().querySelector('.ui-select-button') as HTMLButtonElement, list = () => q('[role="listbox"]');
    assert.equal(row().children.length, 2, 'the row holds the choice and Play');
    assert.ok(row().children[0]!.contains(button())); assert.equal(row().children[1]!.getAttribute('data-taui-preview-action'), 'play');
    await click(button(), 'open');
    assert.ok(list()!.hasAttribute('data-select-portal'));
    assert.equal(drawer()!.contains(list()), false, 'the list is out of the drawer, so it is not clipped by it');
    assert.ok(list()!.parentElement === (document.querySelector('.app-shell') ?? document.body), 'on the shell');
    assert.equal(row().children.length, 2, 'and adds nothing to the row');
    const mousedown = async (t: Element) => { await act(async () => { t.dispatchEvent(new DomEvent('mousedown', { bubbles: true })); }); await settle(); };
    await mousedown(list()!.querySelector('[data-value="ambient"]')!); assert.ok(list(), 'a press on the list itself does not close it');
    await click(q('[role="listbox"] [data-value="camera-look"]'), 'Camera look');
    assert.equal(list(), null, 'a pick closes it'); assert.equal(visualPreviewChosen(), 'camera-look'); assert.equal(row().querySelector('.ui-select-value')!.textContent, 'Camera look');
    await click(button(), 'reopen'); await escape(list()!); assert.equal(list(), null, 'Escape closes the list'); assert.ok(drawer(), 'and not the drawer');
    await click(button(), 'reopen'); await mousedown(document.body); assert.equal(list(), null, 'a press outside closes it'); assert.ok(drawer());
  } finally { await m.unmount(); }
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<Select label="Plain" value="a" onChange={() => {}} options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]} />));
  try {
    await click(el.querySelector('.ui-select-button'), 'the plain Select');
    const list = el.querySelector('[role="listbox"]')!; assert.ok(list, 'a plain Select keeps its list inside itself');
    assert.equal(list.hasAttribute('data-select-portal'), false); assert.equal(qa('[role="listbox"]').length, 1);
  } finally { await act(async () => root.unmount()); el.remove(); }
});

finishEvidenceSuite('v68810-s5-gate-a-ui');
