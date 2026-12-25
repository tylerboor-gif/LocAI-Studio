// v6.8.8.13 Gate Z.0.1: the neuron for what was said while LocAI was closed. (1) Pure: its fallback place in the stage ring is no other
// neuron's, and with every neuron lit spreadLabels keeps each label clear of the others. (2) The real TaiScene: its own node, far from
// every other marked one at each quality, its own colour, and a place published only while it is lit. Stand-ins: a WebGL renderer that
// draws nothing, a fixed stage size, hand-driven frames. No model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type * as THREE from 'three';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { TaiScene } from '../../src/components/tai/taiScene';
import { TAI_QUALITY, clusterIndex, hopDistances, BACKGROUND_MIN_HOPS, type TaiQuality } from '../../src/components/tai/taiModel';
import { NODE_KINDS, setOpenNode, openNodeState, openNodeAt, __resetDeliveryBusForTests, type NodeKind } from '../../src/components/tai/deliveryBus';
import { NODE_AT, stageNode, spreadLabels, type LabelBox } from '../../src/components/TaiDelivery';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ringAt = { cx: 700, cy: 400, rh: 260 };

proves({ ...C, id: 'v68813.z0.away.its_place_in_the_ring_is_its_own_and_no_label_covers_another_with_every_neuron_lit', sourceRef: 'TaiDelivery.tsx NODE_AT, stageNode, spreadLabels' }, () => {
  assert.ok(NODE_KINDS.includes('away'));
  const at = NODE_KINDS.map(k => stageNode(ringAt, k));
  NODE_KINDS.forEach((k, i) => { for (let j = 0; j < i; j++) assert.ok(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y) > 40, `${k} and ${NODE_KINDS[j]} stand apart`); });
  for (const k of NODE_KINDS) if (k !== 'away') assert.notDeepEqual(NODE_AT[k], NODE_AT.away, k);
  // The boxes as TaiDelivery makes them: 18 px right of the neuron, centred on it; then all on one spot, the worst case.
  for (const places of [at, at.map(() => at[0]!)]) {
    const boxes: LabelBox[] = places.map(p => ({ x: p.x + 18, y: p.y - 11, w: 190, h: 22 }));
    const moved = spreadLabels(boxes, { floor: 800 }), shown = boxes.map((b, i) => ({ ...b, y: b.y + moved[i]! }));
    shown.forEach((a, i) => { for (let j = 0; j < i; j++) { const b = shown[j]!; assert.ok(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), `${NODE_KINDS[i]} covers ${NODE_KINDS[j]}`); } });
  }
});

const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
const renderer = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
type Inner = { last: number; frame(t: number): void; openIdx: Record<NodeKind, number>; g: { n: number; adj: number[][]; cluster: Uint8Array }; nodes: { c: Float32Array } };
const rt = { state: 'rest', micOn: false, speaking: false, fixture: false } as never;
const withScene = (quality: TaiQuality, body: (b: Inner) => void) => {
  const realRaf = globalThis.requestAnimationFrame, realCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame; globalThis.cancelAnimationFrame = () => {};
  const host = document.createElement('div'); document.body.append(host); __resetDeliveryBusForTests();
  const scene = new TaiScene(host, { quality, reducedMotion: false, volatility: 0.4, compact: false }, renderer);
  try { scene.setActive(true); scene.setRuntime(rt); body(scene as unknown as Inner); }
  finally { scene.dispose(); host.remove(); __resetDeliveryBusForTests(); globalThis.requestAnimationFrame = realRaf; globalThis.cancelAnimationFrame = realCancel; }
};
const run = (b: Inner, frames: number) => { for (let i = 0; i < frames; i++) b.frame(b.last + 40); };

proves({ ...C, id: 'v68813.z0.away.its_neuron_is_its_own_node_far_from_every_marked_one_at_every_quality', sourceRef: 'taiScene.ts openIdx.away, AWAY_CLUSTER' }, () => {
  for (const q of Object.keys(TAI_QUALITY) as TaiQuality[]) withScene(q, b => {
    const k = b.openIdx.away;
    assert.ok(k >= 0 && k < b.g.n && b.g.adj[k]!.length > 0, `${q}: a real neuron`); assert.equal(b.g.cluster[k], clusterIndex('projects'), q);
    for (const other of NODE_KINDS) { if (other === 'away') continue; const j = b.openIdx[other]; assert.notEqual(j, k, `${q} ${other}`); const h = hopDistances(b.g as never, j)[k]!; assert.ok(h === -1 || h >= BACKGROUND_MIN_HOPS, `${q}: ${h} hops from ${other}`); }
  });
});

proves({ ...C, id: 'v68813.z0.away.lit_in_its_own_colour_and_placed_only_while_lit', sourceRef: 'taiScene.ts NODE_COLOR.away, publishOpenNode' }, () => {
  withScene('balanced', b => {
    run(b, 10); assert.equal(openNodeState('away').count, 0); assert.equal(openNodeAt('away'), null, 'no place while dark');
    for (const k of NODE_KINDS) setOpenNode(k, 1, 'made-up');
    run(b, 10);
    assert.ok(openNodeAt('away'), 'published while lit');
    // Hue alone (each colour scaled to its strongest channel), so how bright a neuron pulses does not count.
    const hue = (k: NodeKind) => { const c = [0, 1, 2].map(a => b.nodes.c[b.openIdx[k] * 3 + a]!), m = Math.max(...c); return c.map(v => v / m); };
    for (const other of NODE_KINDS) if (other !== 'away') assert.ok(Math.hypot(...hue('away').map((v, i) => v - hue(other)[i]!)) > 0.25, `${other} is too near in colour: ${hue('away')} / ${hue(other)}`);
    setOpenNode('away', 0, ''); run(b, 5); assert.equal(openNodeAt('away'), null, 'and none again once seen'); assert.ok(openNodeAt('ideas'), 'the others keep theirs');
  });
});

finishEvidenceSuite('v6.8.8.13 Gate Z.0.1: the away neuron\'s place, node and colour');
