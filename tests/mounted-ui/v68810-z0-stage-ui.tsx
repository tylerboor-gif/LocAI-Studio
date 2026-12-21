// v6.8.8.10 session 5, Gate Z0.5 (c) and Z0.6 mounted: the Companion page's held start brief is a floating card that leaves
// the stage content in place (Today's is not floating) and closes everywhere with "Got it"; the stage's status corner shows
// the host's foreground line, never Mini TIA's board line, and a running simulation's line instead. Real: TestLabShell,
// StartBriefCard, TaiCompanion's stage. Stand-ins: a counting WebGL renderer, a fetch that answers nothing. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TestLabShell } from '../../src/components/TestLabShell';
import { StartBriefCard } from '../../src/components/tai/TaiMiniConversation';
import { showStartBrief, startBriefShown } from '../../src/utils/tai/standing/startBrief';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) })) as unknown as typeof fetch;
console.warn = () => undefined;
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });
const mount = async (node: React.ReactNode) => {
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  const render = async (n: React.ReactNode) => { await act(async () => root.render(n)); await settle(); };
  await render(node);
  return { el, render, q: (s: string) => el.querySelector(s) as HTMLElement | null, unmount: async () => { await act(async () => root.unmount()); el.remove(); } };
};

await provesAsync({ ...C, id: 'v68810.z0.ui.the_companion_brief_floats_and_the_stage_content_keeps_its_order_and_todays_does_not_float', sourceRef: 'TestLabShell; TaiMiniConversation StartBriefCard (is-floating on the Companion only)' }, async () => {
  showStartBrief(null);
  const page = <TestLabShell view="tai-companion" name="TIA" companion><div data-fixture-stage /><div data-fixture-composer /></TestLabShell>;
  const m = await mount(page);
  try {
    const content = () => [...m.q('main.tl-stage-host')!.children].filter(c => !c.hasAttribute('data-tai-start-brief'));
    const before = content();
    await act(async () => { showStartBrief('You missed Stretch.', 5); }); await settle();
    const card = m.q('main.tl-stage-host > [data-tai-start-brief="companion"]')!; assert.ok(card, 'the card is on the stage host');
    assert.equal(card.classList.contains('is-floating'), true);
    assert.equal(content().length, before.length); assert.ok(content().every((c, i) => c === before[i]), 'the stage content is the same nodes in the same order');
    const today = await mount(<StartBriefCard where="today" />);
    try {
      assert.equal(today.q('[data-tai-start-brief="today"]')!.classList.contains('is-floating'), false, 'on Today it stays in the page');
      await act(async () => { m.q('[data-tai-start-brief-close]')!.click(); }); await settle();
      assert.equal(startBriefShown(), null); assert.equal(m.q('[data-tai-start-brief]'), null); assert.equal(today.q('[data-tai-start-brief]'), null, '"Got it" closes it everywhere');
    } finally { await today.unmount(); }
  } finally { await m.unmount(); showStartBrief(null); }
});

await provesAsync({ ...C, id: 'v68810.z0.ui.the_stage_status_corner_shows_the_foreground_line_never_the_board_line_and_a_simulation_first', sourceRef: 'TaiCompanion stageStatus (handsLive ? handsStatus : doingOnStage)' }, async () => {
  __resetTaiSessionForTests();
  const gl = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
  const convo = { session: newTaiSession({ sessionId: 'z0', mode: 'text', at: 1 }), transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div /> };
  const board = <span data-fixture-board>My note for next time · Waiting until the Mac is idle</span>;
  const view = (onStage: React.ReactNode, hands?: { id: string; state: 'acting'; detail: string; onStop: () => void }) =>
    <TaiCompanion active selected webgl createRenderer={gl} conversation={convo} doing={board} doingOnStage={onStage} hands={hands} />;
  const m = await mount(view(null));
  try {
    const corner = () => document.querySelector('[data-taui-status]') as HTMLElement;
    assert.ok(corner(), 'the stage keeps its status slot');
    assert.equal(corner().querySelector('[data-fixture-board]'), null, 'a queued background line is not on the stage');
    assert.equal(corner().childElementCount, 0);
    await m.render(view(<span data-fixture-front>Looking up the weather</span>));
    assert.ok(corner().querySelector('[data-fixture-front]'), 'foreground work is'); assert.equal(corner().querySelector('[data-fixture-board]'), null);
    await m.render(view(<span data-fixture-front>Looking up the weather</span>, { id: 'sim-1', state: 'acting', detail: '', onStop() {} }));
    assert.ok(corner().querySelector('[data-tai-doing="simulation"]'), 'a running simulation shows its line');
    assert.equal(corner().querySelector('[data-fixture-front]'), null);
    assert.ok([...corner().querySelectorAll('button')].some(b => b.textContent === 'Stop simulation'), 'with its Stop');
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v68810-z0-stage-ui');
