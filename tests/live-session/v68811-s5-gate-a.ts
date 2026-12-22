// v6.8.8.11 session 5, Gate A (Ty 12-22): her thinking on the web. (1) turn/thoughtNow.ts over sessions built by the real reducer: nothing without thinking;
// active only while it arrives; gone when the conversation ends or a newer reply has none; named by the model that answered. (2) a kept conversation holds
// thoughtText and an older record without it still reads. (3) the real TaiScene: a real neuron of the interact cluster, at least two hops from every other
// marked one at every tier, with pathways that end at it; unlit and quiet with nothing, pulses running home while busy, none under reduced motion.
// Stand-ins: a WebGL renderer that draws nothing, a fixed stage size, hand-driven frames. Made-up sentences. No model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type * as THREE from 'three';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { thoughtNow } from '../../src/utils/tai/turn/thoughtNow';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord, reviewTaiTranscript } from '../../src/utils/tai/transcriptStore';
import { TaiScene } from '../../src/components/tai/taiScene';
import { TAI_QUALITY, clusterIndex, hopDistances, BACKGROUND_MIN_HOPS, type TaiQuality } from '../../src/components/tai/taiModel';
import { NODE_KINDS, setOpenNode, setNodeBusy, openNodeState, openNodeAt, __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

let at = 2;
const step = (s: TaiSessionV1, e: Record<string, unknown>) => reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent);
const connected = (mode = 'qwen-text') => step(newTaiSession({ sessionId: 'a5', mode: mode as never, at: 1 }), { type: 'session.connected' });
const reply = (s: TaiSessionV1, id = 'r1', source = 'qwen-local') => step(s, { type: 'response.started', responseId: id, source });
const think = (s: TaiSessionV1, text: string, id = 'r1') => step(s, { type: 'response.thought', responseId: id, text });
const say = (s: TaiSessionV1, text: string, id = 'r1') => step(s, { type: 'response.generated', responseId: id, text, cumulative: false });

proves({ ...C, id: 'v68811.s5.ga.no_thinking_or_blank_thinking_or_an_ended_conversation_shows_nothing', sourceRef: 'turn/thoughtNow.ts' }, () => {
  assert.equal(thoughtNow(connected()), null, 'no reply yet');
  assert.equal(thoughtNow(say(reply(connected()), 'Hello.')), null, 'a reply with none');
  assert.equal(thoughtNow(think(reply(connected()), '  \n ')), null, 'a blank one');
  const s = think(reply(connected()), 'Weighing it.');
  assert.ok(thoughtNow(s), 'there is some');
  assert.equal(thoughtNow(step(s, { type: 'session.stopped', reason: 'done' })), null, 'stopped');
  const failed = step(s, { type: 'error', error: { code: 'x', reason: 'broken', recoverable: false } });
  assert.equal(failed.state, 'error'); assert.equal(thoughtNow(failed), null, 'error');
  assert.equal(thoughtNow({ ...s, state: 'idle' }), null, 'idle');
  let next = step(s, { type: 'response.completed', responseId: 'r1', audible: false });
  assert.ok(thoughtNow(next), 'still the newest reply');
  next = reply(next, 'r2');
  assert.equal(thoughtNow(next), null, 'a newer reply with no thinking: nothing, never the old one');
  assert.equal(thoughtNow(think(next, 'Again.', 'r2'))!.turnId, 'r2');
});

proves({ ...C, id: 'v68811.s5.ga.active_only_while_thinking_arrives', sourceRef: 'turn/thoughtNow.ts; sessionProtocol thoughtAtChars' }, () => {
  let s = think(reply(connected()), 'First.');
  assert.deepEqual(thoughtNow(s), { active: true, model: thoughtNow(s)!.model, text: 'First.', turnId: 'r1' });
  s = think(s, ' More.'); assert.equal(thoughtNow(s)!.active, true);
  s = say(s, 'The answer'); assert.equal(thoughtNow(s)!.active, false, 'words came: she is answering');
  s = think(s, ' Wait.'); assert.equal(thoughtNow(s)!.active, true, 'thinking again after words');
  assert.equal(thoughtNow(s)!.text, 'First. More. Wait.');
  const done = step(s, { type: 'response.completed', responseId: 'r1', audible: false });
  assert.equal(thoughtNow(done)!.active, false, 'completed');
  assert.equal(thoughtNow(step(s, { type: 'response.completed', responseId: 'r1', audible: true }))!.active, false, 'its text is complete, voice still to play');
  const cancelled = step(s, { type: 'response.cancelled', responseId: 'r1', remote: false });
  assert.equal(thoughtNow(cancelled)!.active, false, 'cancelled');
  let spoken = think(say(reply(connected()), 'Hi'), 'Then this.');
  spoken = step(spoken, { type: 'playback.started', responseId: 'r1' });
  assert.equal(thoughtNow(spoken)!.active, true, 'the control: still being made');
  const cut = step(spoken, { type: 'playback.ended', responseId: 'r1', completed: false, heardText: 'Hi', heardMs: 100 });
  assert.equal(cut.turns.at(-1)!.role === 'assistant' && (cut.turns.at(-1) as { delivery: string }).delivery, 'interrupted');
  assert.equal(thoughtNow(cut)?.active ?? false, false, 'interrupted');
});

proves({ ...C, id: 'v68811.s5.ga.the_thinker_is_named_by_the_turns_route', sourceRef: 'turn/thoughtNow.ts thinkerOf' }, () => {
  const routed = (route: Record<string, unknown>, source = 'qwen-local') => thoughtNow(think(step(reply(connected('qwen-apple'), 'r1', source), { type: 'response.route', responseId: 'r1', route: { tier: 'rules', routeMs: 1, ...route } }), 'x'))!.model;
  assert.equal(routed({ answeredBy: 'qwen', deepBrain: 'qwen', localModel: 'qwen' }), 'Qwen 3.5 4B', 'the local model by its full label');
  assert.equal(routed({ answeredBy: 'qwen', localModel: 'qwen' }), 'Qwen 3.5 4B');
  const paid = routed({ answeredBy: 'qwen', deepBrain: 'paid', paidModel: 'Claude Sonnet 5.5' }, 'qwen-apple');
  assert.equal(paid, 'Claude Sonnet 5.5', 'a paid model by its name');
});

proves({ ...C, id: 'v68811.s5.ga.a_kept_conversation_holds_her_thinking_and_an_older_record_still_reads', sourceRef: 'transcriptStore.ts taiTranscriptRecord, reviewTaiTranscript' }, () => {
  let s = think(say(reply(connected()), 'Done.'), 'How I got there.');
  s = step(s, { type: 'response.completed', responseId: 'r1', audible: false });
  s = think(say(reply(s, 'r2'), 'Plain.', 'r2'), '   ', 'r2');
  s = step(s, { type: 'response.completed', responseId: 'r2', audible: false });
  const record = JSON.parse(JSON.stringify(taiTranscriptRecord(s, 50))) as ReturnType<typeof taiTranscriptRecord>;
  const turns = reviewTaiTranscript(record).turns.filter(t => t.role === 'assistant') as Array<{ thoughtText?: string; generatedText: string }>;
  assert.equal(turns[0]!.thoughtText, 'How I got there.'); assert.equal('thoughtText' in turns[1]!, false, 'a blank one is not kept');
  for (const t of record.session.turns) delete (t as { thoughtText?: string }).thoughtText;
  const old = reviewTaiTranscript(record).turns.filter(t => t.role === 'assistant') as Array<{ thoughtText?: string; generatedText: string }>;
  assert.deepEqual(old.map(t => [t.generatedText, t.thoughtText]), [['Done.', undefined], ['Plain.', undefined]]);
});

/* ── the neuron ── */
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
const renderer = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
type Inner = { last: number; frame(t: number): void; openIdx: Record<string, number>; g: { n: number; adj: number[][]; cluster: Uint8Array; edges: ArrayLike<number> }; thoughtHome: Int16Array | null; thoughtPath: Map<number, number>; thoughtFrom: number[]; thinkMix: number; pulses: Array<{ a: number; b: number; home?: Int16Array }>; nodes: { c: Float32Array } };
const rt = { state: 'rest', micOn: false, speaking: false, fixture: false } as never;
const withScene = (quality: TaiQuality, reducedMotion: boolean, body: (scene: TaiScene, b: Inner) => void) => {
  const realRaf = globalThis.requestAnimationFrame, realCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame; globalThis.cancelAnimationFrame = () => {};
  const host = document.createElement('div'); document.body.append(host); __resetDeliveryBusForTests();
  const scene = new TaiScene(host, { quality, reducedMotion, volatility: 0.4, compact: false }, renderer);
  try { scene.setActive(true); scene.setRuntime(rt); body(scene, scene as unknown as Inner); }
  finally { scene.dispose(); host.remove(); __resetDeliveryBusForTests(); globalThis.requestAnimationFrame = realRaf; globalThis.cancelAnimationFrame = realCancel; }
};

proves({ ...C, id: 'v68811.s5.ga.the_thought_neuron_is_a_real_interact_node_two_hops_from_every_marked_one_at_every_tier', sourceRef: 'taiScene.ts openIdx.thought, layThoughtPaths' }, () => {
  assert.equal(NODE_KINDS.at(-1), 'thought', 'last, so its label is the one that gives way');
  for (const q of Object.keys(TAI_QUALITY) as TaiQuality[]) withScene(q, false, (_s, b) => {
    const k = b.openIdx.thought!;
    assert.ok(k >= 0 && k < b.g.n && b.g.adj[k]!.length > 0, `${q}: a real neuron`);
    assert.equal(b.g.cluster[k], clusterIndex('interact'), `${q}: in the interact cluster`);
    for (const other of NODE_KINDS) { if (other === 'thought') continue; const j = b.openIdx[other]!; assert.notEqual(j, k, `${q} ${other}`); const h = hopDistances(b.g as never, j)[k]!; assert.ok(h === -1 || h >= BACKGROUND_MIN_HOPS, `${q}: ${h} hops from ${other}`); }
    assert.ok(b.thoughtFrom.length > 0 && b.thoughtPath.size > 0, `${q}: pathways`);
    const touches = [...b.thoughtPath].filter(([e]) => b.g.edges[e * 2] === k || b.g.edges[e * 2 + 1] === k);
    assert.ok(touches.length > 0, `${q}: they end at it`);
    for (const from of b.thoughtFrom) { let a = from, hops = 0; while (a !== k && hops < 20) { const next = b.g.adj[a]!.find(n => b.thoughtHome![n]! === b.thoughtHome![a]! - 1); assert.ok(next !== undefined, `${q}: a way home`); a = next!; hops++; } assert.equal(a, k); }
  });
});

const run = (b: Inner, frames: number) => { for (let i = 0; i < frames; i++) b.frame(b.last + 40); };
const home = (b: Inner) => b.pulses.filter(p => p.home === b.thoughtHome);
proves({ ...C, id: 'v68811.s5.ga.the_neuron_is_dark_with_nothing_runs_light_home_while_busy_and_holds_still_under_reduced_motion', sourceRef: 'taiScene.ts thinkMix, thinkAcc; deliveryBus setNodeBusy' }, () => {
  const violet = (b: Inner) => { const k = b.openIdx.thought! * 3; return [b.nodes.c[k]!, b.nodes.c[k + 1]!, b.nodes.c[k + 2]!]; };
  const isViolet = (c: number[]) => Math.abs(c[0]! / c[2]! - 0.72) < 0.02 && Math.abs(c[1]! / c[2]! - 0.52) < 0.02;
  withScene('balanced', false, (_s, b) => {
    run(b, 30);
    assert.equal(openNodeState('thought').count, 0); assert.equal(isViolet(violet(b)), false, 'not lit'); assert.equal(openNodeAt('thought'), null, 'no place published');
    assert.equal(b.thinkMix, 0); assert.equal(home(b).length, 0);
    setNodeBusy('thought', true); run(b, 30); assert.equal(home(b).length, 0, 'busy alone, with no thinking, runs nothing');
    setOpenNode('thought', 1, 'r1'); setNodeBusy('thought', true); run(b, 40);
    assert.ok(isViolet(violet(b)), `lit: ${violet(b)}`); assert.ok(openNodeAt('thought'), 'published'); assert.ok(b.thinkMix > 0.8); assert.ok(home(b).length > 0, 'light runs home');
    setNodeBusy('thought', false); run(b, 100);
    assert.equal(home(b).length, 0, 'thought: nothing more runs'); assert.ok(b.thinkMix < 0.05); assert.ok(isViolet(violet(b)), 'still lit, steady');
    setOpenNode('thought', 0, ''); run(b, 5); assert.equal(openNodeAt('thought'), null); assert.equal(isViolet(violet(b)), false);
  });
  withScene('balanced', true, (_s, b) => {
    setOpenNode('thought', 1, 'r1'); setNodeBusy('thought', true);
    for (let i = 0; i < 40; i++) { b.frame(b.last + 600); assert.equal(b.pulses.length, 0, 'reduced motion: nothing runs'); }
    assert.equal(b.thinkMix, 1, 'its pathways are lit');
  });
});

finishEvidenceSuite('v6.8.8.11 s5 Gate A: her thinking on the web');
