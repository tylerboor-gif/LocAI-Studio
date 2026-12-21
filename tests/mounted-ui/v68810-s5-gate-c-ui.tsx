// v6.8.8.10 session 5, Gate C mounted: (C.1) TaiScene, the real scene on a counting stand-in renderer, draws Document work for six seconds without throwing, springs her nodes
// away from the sphere into the word, and springs them back when the state ends; reduced motion does not fly; (C.2) TaiCompanion given documentWork draws 'document-edit' on the
// scene's host over rest, keeps 'speaking' while she speaks, goes back when the work ends; the Visual-State Previewer's Document work plays it; documentWork ends a playing
// preview. Real: TaiScene, TaiCompanion, visualPreview. Stand-ins: a counting WebGL renderer, made-up sessions, a fetch that fails the proof. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TaiScene } from '../../src/components/tai/taiScene';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { visualPreviewPlaying, playVisualPreview, resetVisualPreviewForTests } from '../../src/components/tai/visualPreview';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
let foreign = 0;
globalThis.fetch = (async () => { foreign++; throw new Error('no network in this proof'); }) as typeof fetch;
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const renderer = () => { const calls = { render: 0, dispose: 0 }; return { calls, make: (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() { calls.render++; }, dispose() { calls.dispose++; }, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer }; };
const rt = (state: string, speaking = false) => ({ state, micOn: false, speaking, fixture: false }) as never;

type Buf = { g: { n: number; pos: Float32Array }; dpos: Float32Array; last: number; frame: (t: number) => void };
const meanDist = (b: Buf) => { let s = 0; for (let i = 0; i < b.g.n; i++) s += Math.hypot(b.dpos[i * 3]! - b.g.pos[i * 3]!, b.dpos[i * 3 + 1]! - b.g.pos[i * 3 + 1]!, b.dpos[i * 3 + 2]! - b.g.pos[i * 3 + 2]!); return s / b.g.n; };
const frames = (b: Buf, seconds: number) => { for (let i = 0; i < Math.round(seconds / 0.04); i++) b.frame(b.last + 40); };

await provesAsync({ ...C, id: 'v68810.s5.gc.the_scene_draws_document_work_for_six_seconds_flies_into_the_word_and_returns_to_the_sphere', sourceRef: 'taiScene.ts setRuntime(document-edit), docSpring, docFront' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const gl = renderer();
  const scene = new TaiScene(host, { quality: 'low', reducedMotion: false, volatility: 0, compact: false }, gl.make);
  const b = scene as unknown as Buf;
  try {
    scene.setActive(true); await settle(60); frames(b, 1);
    const rest = meanDist(b);
    scene.setRuntime(rt('document-edit'));
    let flew = 0; const before = scene.stats().frames;
    assert.doesNotThrow(() => { for (let i = 0; i < 150; i++) { b.frame(b.last + 40); flew = Math.max(flew, meanDist(b)); } }, 'six seconds of Document work draw without throwing');
    assert.ok(scene.stats().frames >= before + 100, 'the frames really ran'); assert.ok(scene.stats().nodes > 0);
    assert.ok(flew > rest + 8, `her nodes left the sphere for the word (rest ${rest.toFixed(2)}, most ${flew.toFixed(2)})`);
    scene.setRuntime(rt('rest')); frames(b, 6);
    assert.ok(meanDist(b) < rest + 3, `leaving the state returns her nodes to the sphere (${meanDist(b).toFixed(2)} vs rest ${rest.toFixed(2)})`);
    // reduced motion: no flight
    scene.setReducedMotion(true); scene.setRuntime(rt('document-edit')); let reduced = 0; assert.doesNotThrow(() => { for (let i = 0; i < 150; i++) { b.frame(b.last + 40); reduced = Math.max(reduced, meanDist(b)); } });
    assert.ok(reduced < 3, `reduced motion does not fly (${reduced.toFixed(2)})`);
    assert.equal(scene.stats().reducedMotion, true);
  } finally { scene.dispose(); host.remove(); }
  assert.ok(gl.calls.dispose > 0); assert.equal(foreign, 0);
});

let at = 2;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent);
const idle = () => newTaiSession({ sessionId: 'gc-idle', mode: 'text', at: 1 });
const speaking = () => { let s = step(newTaiSession({ sessionId: 'gc-speak', mode: 'qwen-local', at: 1 }), { type: 'session.connected' }); s = step(s, { type: 'response.started', responseId: 'r1', source: 'qwen-local' }); s = step(s, { type: 'response.generated', responseId: 'r1', text: 'one two three', cumulative: true }); return step(s, { type: 'playback.started', responseId: 'r1' }); };
const convo = (session: TaiSessionV1) => ({ session, transports: [], voices: {}, voiceIds: {}, onVoice() {}, onLoadVoices() {}, onStart() {}, onStop() {}, onInterrupt() {}, composer: <div>composer</div> });
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const runtime = () => q('.tai-host')?.dataset.taiRuntime;

await provesAsync({ ...C, id: 'v68810.s5.gc.document_work_draws_document_edit_over_rest_keeps_speaking_ends_with_the_work_and_ends_a_preview', sourceRef: 'TaiCompanion runtimeDoc, previewYieldsTo; visualPreview.ts document-work' }, async () => {
  __resetTaiSessionForTests(); resetVisualPreviewForTests();
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el), gl = renderer();
  const render = async (s: TaiSessionV1, documentWork: boolean) => { await act(async () => root.render(<TaiCompanion active selected webgl createRenderer={gl.make} conversation={convo(s)} documentWork={documentWork} />)); await settle(); };
  try {
    await render(idle(), false); assert.equal(runtime(), 'rest');
    await render(idle(), true); assert.equal(runtime(), 'document-edit', 'a document tool is running: Document work over rest');
    await render(idle(), false); assert.equal(runtime(), 'rest', 'the work ended: back to her own state');
    await render(speaking(), false); assert.equal(runtime(), 'speaking');
    await render(speaking(), true); assert.equal(runtime(), 'speaking', 'speaking keeps its own look');
    await render(idle(), false);
    // the previewer's Document work plays document-edit; Stop returns
    await act(async () => { playVisualPreview('document-work'); }); await settle(); assert.equal(visualPreviewPlaying(), 'document-work'); assert.equal(runtime(), 'document-edit');
    await act(async () => { playVisualPreview('speaking'); }); await settle(); assert.equal(runtime(), 'speaking', 'previews still choose their own look');
    await act(async () => { playVisualPreview('document-work'); }); await settle();
    // real document work ends a playing preview
    await render(idle(), true); assert.equal(visualPreviewPlaying(), null, 'real document work took over: the preview stopped'); assert.equal(runtime(), 'document-edit');
    await render(idle(), false); assert.equal(runtime(), 'rest'); assert.equal(foreign, 0, 'nothing reached the network');
  } finally { await act(async () => root.unmount()); el.remove(); resetVisualPreviewForTests(); }
});

finishEvidenceSuite('v68810-s5-gate-c-ui');
