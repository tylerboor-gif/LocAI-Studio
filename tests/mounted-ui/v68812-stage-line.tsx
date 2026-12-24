// v6.8.8.12 session 1, Gate 0 (0.2): the stage's corner says a read only once it has lasted STAGE_LINE_AFTER_MS, so a short
// one never flickers there; Mini TIA's line is not held back; and the renderer readout names each figure (`data-hud`) so
// the styles can give it room. Real: TaiDoingLine, the work marks, a job queue, TaiCompanion's stage. Stand-ins: the test
// runner's mock timers, a WebGL renderer that draws nothing, a fetch that fails the proof. No model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TaiDoingLine, STAGE_LINE_AFTER_MS } from '../../src/components/TaiJobs';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { createJobQueue, type JobQueue } from '../../src/utils/tai/jobs/queue';
import { beginWork, endWork, resetWorkForTests } from '../../src/utils/tai/hands/events';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };

async function stage(run: (m: { line: () => string | null; tick: (ms: number) => Promise<void>; queue: JobQueue; render: (props: Record<string, unknown>) => Promise<void> }) => Promise<void>) {
  resetWorkForTests(); mock.timers.enable({ apis: ['setTimeout'] });
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), queue = createJobQueue();
  const render = async (props: Record<string, unknown>) => { await act(async () => root.render(<TaiDoingLine queue={queue} {...props} />)); };
  try {
    await run({ queue, render, line: () => el.querySelector('[data-tai-doing]')?.textContent ?? null, tick: async ms => { await act(async () => { mock.timers.tick(ms); }); } });
  } finally { await act(async () => root.unmount()); el.remove(); mock.timers.reset(); resetWorkForTests(); }
}
const work = async (run: () => void) => { await act(async () => run()); };

await provesAsync({ ...C, id: 'v68812.g0.a_read_that_ends_before_the_delay_never_shows_and_its_timer_is_cleared', sourceRef: 'TaiJobs.tsx useLasting, TaiDoingLine foreground' }, async () => {
  await stage(async m => {
    assert.equal(STAGE_LINE_AFTER_MS, 350);
    await m.render({ foreground: true });
    await work(() => beginWork('read:a', 'Reading what is open'));
    assert.equal(m.line(), null, 'not said at once');
    await m.tick(200);
    await work(() => endWork('read:a'));
    await m.tick(100);
    await work(() => beginWork('read:b', 'Reading Mail'));
    await m.tick(100);   // 400 ms after the first read began: its timer, had it been left, would have fired
    assert.equal(m.line(), null, 'the ended read\'s timer says nothing for the next one');
    await m.tick(STAGE_LINE_AFTER_MS - 101);
    assert.equal(m.line(), null, 'one short of the delay');
    await m.tick(1);
    assert.equal(m.line(), 'Reading Mail');
    await work(() => endWork('read:b'));
    assert.equal(m.line(), null);
    await work(() => beginWork('read:c', 'Reading a page'));
    await work(() => endWork('read:c'));
    await m.tick(10_000);
    assert.equal(m.line(), null, 'ended before the delay: never said');
  });
});

await provesAsync({ ...C, id: 'v68812.g0.a_line_already_shown_goes_straight_to_the_next', sourceRef: 'TaiJobs.tsx useLasting' }, async () => {
  await stage(async m => {
    await m.render({ foreground: true });
    await work(() => beginWork('read:a', 'Reading Mail'));
    await m.tick(STAGE_LINE_AFTER_MS);
    assert.equal(m.line(), 'Reading Mail');
    await work(() => beginWork('read:b', 'Reading a page'));
    assert.equal(m.line(), 'Reading a page', 'no gap, no second wait');
    await work(() => endWork('read:b'));
    assert.equal(m.line(), 'Reading Mail');
    await work(() => { endWork('read:a'); beginWork('read:c', 'Reading Calendar'); });
    assert.equal(m.line(), 'Reading Calendar');
    await work(() => endWork('read:c'));
    assert.equal(m.line(), null);
    await work(() => beginWork('read:d', 'Reading Notes'));
    assert.equal(m.line(), null, 'after an empty corner the next one waits again');
  });
});

await provesAsync({ ...C, id: 'v68812.g0.a_turns_own_job_waits_the_same_and_mini_tias_line_does_not', sourceRef: 'TaiJobs.tsx TaiDoingLine foreground, afterMs' }, async () => {
  await stage(async m => {
    let release!: () => void;
    await m.render({ foreground: true, afterMs: 50 });
    let done!: Promise<unknown>;
    await act(async () => { done = m.queue.submit({ kind: 'web-lookup', title: 'Looking up the weather', origin: 'conversation', heavy: true, inTurn: true }, () => new Promise<void>(r => { release = r; })).done; });
    assert.equal(m.queue.jobs()[0]?.state, 'running');
    assert.equal(m.line(), null);
    await m.tick(49); assert.equal(m.line(), null);
    await m.tick(1); assert.match(m.line() ?? '', /^Looking up the weather/);
    await act(async () => { release(); await done; });
    assert.equal(m.line(), null);
    await work(() => beginWork('read:a', 'Reading Mail'));
    await m.render({ foreground: false });
    assert.equal(m.line(), 'Reading Mail', 'Mini TIA says it at once');
    await work(() => endWork('read:a'));
    await work(() => beginWork('read:b', 'Reading a page'));
    assert.equal(m.line(), 'Reading a page');
  });
});

/* ── the readout's figures ── */
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
globalThis.fetch = (async () => { throw new Error('no network in this proof'); }) as typeof fetch;

await provesAsync({ ...C, id: 'v68812.g0.each_figure_of_the_readout_is_named', sourceRef: 'TaiCompanion.tsx .tai-hud data-hud (97-v68810-stage-drawer.css)' }, async () => {
  __resetTaiSessionForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
  const convo = { session: newTaiSession({ sessionId: 'hud', mode: 'text', at: 1 }), transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div /> };
  try {
    await act(async () => root.render(<TaiCompanion active selected webgl createRenderer={make} conversation={convo} />));
    // Wait for the readout itself, not for a length of time.
    for (let i = 0; i < 1000 && !document.querySelector('dl.tai-hud'); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); });
    const named = [...document.querySelectorAll('dl.tai-hud > div')].map(d => [d.getAttribute('data-hud'), d.querySelector('dt')?.textContent]);
    assert.deepEqual(named, [['quality', 'Quality'], ['fps', 'Frame rate'], ['energy', 'Energy'], ['focus', 'Focus'], ['bloom', 'Bloom']]);
  } finally { await act(async () => root.unmount()); el.remove(); __resetTaiSessionForTests(); }
});

finishEvidenceSuite('v6.8.8.12 s1 Gate 0: the stage\'s line waits, and the readout names its figures');
