// v6.8.1 §25 — TAI Companion: Test Lab experiment #3. Pure model, the real TaiScene (stub GL
// renderer — jsdom has no WebGL), the real mounted TaiCompanion mode machine, the real TestLab
// page, Test Lab-local events, containment and zero production authority. $0 — no provider, no network.
import "../support/setup";
import { strict as assert } from "node:assert";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { act, StrictMode } from "react";
import { parseHTML } from "linkedom";
import TestRenderer from "react-test-renderer";
import { createRoot, type Root } from "react-dom/client";
import type * as THREE from "three";
import { proves, provesAsync, finishEvidenceSuite } from "../support/evidence";
import {
  TAI_CLUSTERS, TAI_QUALITY, buildTaiGraph, clusterForDestination, energyTarget, hopDistances, FrameBudget, nextLowerQuality,
} from "../../src/components/tai/taiModel";
import { TaiScene } from "../../src/components/tai/taiScene";
import { TaiCompanion, reactionForEvent, __resetTaiSessionForTests } from "../../src/components/tai/TaiCompanion";
import { BannerSlot } from '../../src/components/TipsSlot';
import { TestLab } from "../../src/pages/TestLab";
import { emitTestLabEvent, subscribeTestLabEvents, recentTestLabEvents, __resetTestLabEventsForTests, type TestLabEvent } from "../../src/utils/testLab/events";
import { promotionPlan, proposalFileName, EXPERIMENTS } from "../../src/utils/testLab/experiments";
import { ensureProjectsLoaded, setProjects } from "../../src/utils/projectStore";

// Deterministic layout box: this proves draw submissions, not GPU pixels/owner aesthetics.
const elementProto = Object.getPrototypeOf(document.createElement('div'));
const originalRect = elementProto.getBoundingClientRect;
const layoutDescriptors = ['clientWidth','clientHeight'].map(k=>[k,Object.getOwnPropertyDescriptor(elementProto,k)] as const);
Object.defineProperties(elementProto,{clientWidth:{configurable:true,get:()=>640},clientHeight:{configurable:true,get:()=>400}});
elementProto.getBoundingClientRect = () => ({left:0,top:0,right:640,bottom:400,width:640,height:400});
/** jsdom here exposes KeyboardEvent only on window. */
/** Events dispatched on linkedom nodes must be linkedom events. */
const DomEvent = (parseHTML("<!doctype html><html></html>") as unknown as { Event: typeof Event }).Event;
const domEvent = (type: string, extra: Record<string, unknown> = {}, bubbles = false) => Object.assign(new DomEvent(type, { bubbles }), extra);
const key = (type: string, init: { key: string; bubbles?: boolean }) => domEvent(type, { key: init.key }, init.bubbles);
/** Every mount is tracked and torn down before the next proof, even when an assertion fails. */
const mounted: Array<{ root: Root; el: HTMLElement }> = [];
const cleanup = async () => { for (const m of mounted.splice(0)) { try { await act(async () => m.root.unmount()); } catch { /* already unmounted */ } m.el.remove(); } };
const settle = async (ms = 40) => { await act(async () => { await new Promise((r) => setTimeout(r, ms)); }); };
let paid = 0;
globalThis.fetch = async () => { paid++; throw new Error("TAI may not reach the network"); };

/** A WebGLRenderer-shaped stub that records the calls the scene makes. */
function stubRenderer() {
  const calls = { clearAlpha: 1, render: 0, dispose: 0, contextLoss: 0, setSize: [] as Array<[number, number]> };
  const make = (canvas: HTMLCanvasElement) => ({
    domElement: canvas,
    setClearColor(_color:unknown,alpha=1) {calls.clearAlpha=alpha;}, setPixelRatio() {},
    setSize(w: number, h: number) { calls.setSize.push([w, h]); },
    render() { calls.render++; },
    dispose() { calls.dispose++; },
    forceContextLoss() { calls.contextLoss++; },
  }) as unknown as THREE.WebGLRenderer;
  return { calls, make };
}

// ── Pure model ──────────────────────────────────────────────────────────────
proves({ claim: 'plan.35.18', id: "v681.tai.model_deterministic", evidence: "production-behavior", sourceRef: "taiModel.buildTaiGraph / hopDistances / clusterForDestination" }, () => {
  const a = buildTaiGraph(240), b = buildTaiGraph(240);
  assert.deepEqual(Array.from(a.pos), Array.from(b.pos), "same seed → identical network on every load");
  assert.deepEqual(Array.from(a.edges), Array.from(b.edges));
  assert.equal(TAI_CLUSTERS.length, 5);
  for (let c = 0; c < 5; c++) assert.ok(a.cluster.some((x) => x === c), `cluster ${TAI_CLUSTERS[c].id} has nodes`);
  assert.ok(a.adj.every((n) => n.length >= 3), "every node keeps at least its three nearest neighbours");
  const d = hopDistances(a, 0);
  assert.ok(Array.from(d).every((x) => x >= 0), "the network is connected, so ripples reach every node");
  for (const tier of ["high", "balanced", "low"] as const) assert.equal(buildTaiGraph(TAI_QUALITY[tier].nodes).n, TAI_QUALITY[tier].nodes);
  assert.equal(clusterForDestination("generate"), "generate");
  assert.equal(clusterForDestination("compare"), null, "the retired Compare space is no lobe");
  assert.equal(clusterForDestination("roundtable"), "collaborate");
  assert.equal(clusterForDestination("gallery"), null, "Gallery and Accounts are not routing lobes");
});

proves({ claim: 'plan.35.18', id: "v681.tai.energy_and_budget", evidence: "production-behavior", sourceRef: "taiModel.energyTarget / FrameBudget / nextLowerQuality" }, () => {
  const rest = energyTarget({ focused: false, deliberating: false, handoffCharge: 0, compact: false });
  assert.ok(rest < 0.1, "at rest energy settles to a quiet drift");
  assert.ok(energyTarget({ focused: true, deliberating: true, handoffCharge: 1, compact: false }) > 2, "real activity raises it");
  assert.ok(energyTarget({ focused: true, deliberating: true, handoffCharge: 1, compact: true }) <= 0.5, "the docked orb is capped calmer");
  const fb = new FrameBudget(22, 2000);
  for (let i = 0; i < 30; i++) assert.equal(fb.sample(i % 10 === 0 ? 80 : 12), false, "isolated spikes never drop quality");
  let dropped = false;
  for (let i = 0; i < 80 && !dropped; i++) dropped = fb.sample(40);
  assert.ok(dropped, "sustained slow frames step the tier down");
  assert.equal(nextLowerQuality("high"), "balanced"); assert.equal(nextLowerQuality("balanced"), "low"); assert.equal(nextLowerQuality("low"), null);
});

proves({ claim: 'plan.35.18', id: "v681.tai.event_mapping", evidence: "production-behavior", sourceRef: "TaiCompanion.reactionForEvent ← utils/testLab/events" }, () => {
  const all: TestLabEvent[] = [
    { type: "composer.route-resolved", destination: "generate", label: "xai" },
    { type: "composer.route-cleared" },
    { type: "composer.route-opened", destination: "hub", label: "hub" },
    { type: "experiment.changed", experimentId: "universal-composer", name: "Universal Composer" },
    { type: "radial.provider-highlighted", provider: "xai" },
    { type: "governor.audition-started", cases: 3 },
    { type: "governor.audition-completed", cases: 3, ok: true },
  ];
  for (const e of all) { const r = reactionForEvent(e); assert.ok(r, e.type); assert.ok(r!.cause.length > 5 && r!.effect.length > 3, `${e.type} explains cause and effect`); }
  assert.deepEqual(reactionForEvent(all[0])!.reaction, { kind: "focus", cluster: "generate" });
  assert.deepEqual(reactionForEvent(all[2])!.reaction, { kind: "handoff", cluster: "hub" });
  assert.equal(reactionForEvent(all[5])!.reaction.kind, "deliberate");
  // The bus is powerless: no subscribers → no-op; a throwing subscriber cannot break an emitter.
  __resetTestLabEventsForTests();
  emitTestLabEvent(all[0]);
  const off = subscribeTestLabEvents(() => { throw new Error("visual bug"); });
  assert.doesNotThrow(() => emitTestLabEvent(all[1]));
  off();
  assert.equal(recentTestLabEvents().length, 2, "bounded recent history for a paused companion");
  for (let i = 0; i < 20; i++) emitTestLabEvent(all[3]);
  assert.ok(recentTestLabEvents().length <= 8, "history is bounded");
});

// ── The real scene, stub GL ──────────────────────────────────────────────────
await provesAsync({ claim: ['plan.35.18','v682.tai.controls.observable'], id: "v681.tai.scene_lifecycle", evidence: "production-behavior", sourceRef: "TaiScene build / react / setQuality / reduced motion / dispose" }, async () => {
  const host = document.createElement("div"); document.body.append(host);
  const gl = stubRenderer();
  const scene = new TaiScene(host, { quality: "high", reducedMotion: false, volatility: 0.6, compact: false }, gl.make);
  const s = scene as unknown as { g: { n: number }; pulses: unknown[]; arcs: unknown[]; handoff: unknown; focus: number; composer: unknown; frame: (t: number) => void; active: boolean };
  assert.equal(s.g.n, TAI_QUALITY.high.nodes);
  assert.equal(s.composer, null, "bloom degrades to a plain render when post-processing cannot start");
  assert.ok(host.querySelector("canvas.tai-canvas"), "one canvas, inside its host");
  scene.setActive(true);
  await settle(60);
  assert.ok(gl.calls.render > 0, "the loop renders while active");
  assert.equal(scene.stats().firstFrame,true);
  const buffers=scene as unknown as {dpos:Float32Array; nodes:{c:Float32Array}; last:number; frame:(t:number)=>void};
  scene.setVolatility(0);buffers.frame(buffers.last+40);const calmPositions=Array.from(buffers.dpos);
  scene.setVolatility(1);buffers.frame(buffers.last+40);assert.notDeepEqual(Array.from(buffers.dpos),calmPositions,'volatility changes actual rendered positions');
  scene.setReducedMotion(true);buffers.frame(buffers.last+40);const restColors=Array.from(buffers.nodes.c);
  scene.react({kind:'focus',cluster:'generate'});for(let i=0;i<30;i++)buffers.frame(buffers.last+40);
  assert.notDeepEqual(Array.from(buffers.nodes.c),restColors,'reduced motion retains destination color response');
  assert.equal(scene.stats().focus,'generate');assert.equal(scene.stats().reducedMotion,true);
  scene.setReducedMotion(false);
  // Regression (found by this suite): resume gaps and stalls are not load and must never drop the tier.
  for (let i = 0; i < 4; i++) { scene.setActive(false); await new Promise((r) => setTimeout(r, 30)); scene.setActive(true); await settle(30); }
  assert.equal(scene.stats().quality, "high", "pausing/resuming never degrades quality");
  scene.react({ kind: "focus", cluster: "generate" });
  assert.equal(s.focus, TAI_CLUSTERS.findIndex((c) => c.id === "generate"));
  scene.react({ kind: "handoff", cluster: "hub" });
  assert.ok(s.handoff, "full-size handoff starts the charge → dive sequence");
  scene.setActive(false);
  const frozen = gl.calls.render; await settle(60);
  assert.equal(gl.calls.render, frozen, "paused: no frames rendered while inactive");
  // Compact orb: a handoff becomes a contained pulse, never a dive.
  scene.setCompact(true); assert.equal(gl.calls.clearAlpha,0,'mini background is transparent'); (s as { handoff: unknown }).handoff = null;
  scene.react({ kind: "handoff", cluster: "projects" });
  assert.equal(s.handoff, null, "the docked orb never dives");
  // The regression bypassed the existing composer in compact mode, stripping the luminous core.
  let compactBloomFrames=0;
  const pipeline=scene as unknown as {composer:{render:()=>void;dispose:()=>void}|null};
  pipeline.composer={render:()=>{compactBloomFrames++;},dispose:()=>{}};
  scene.setActive(true); await settle(80); scene.setActive(false);
  assert.ok(compactBloomFrames>0,'compact mode executes the same available bloom composer');
  assert.equal(scene.stats().bloom,true);
  pipeline.composer=null;
  // Reduced motion: no pulses, arcs or dive.
  scene.setCompact(false); assert.equal(gl.calls.clearAlpha,1,'full-size field remains opaque'); scene.setReducedMotion(true);
  (s as { pulses: unknown[] }).pulses = []; (s as { arcs: unknown[] }).arcs = [];
  scene.react({ kind: "handoff", cluster: "hub" });
  scene.react({ kind: "pulse", cluster: "interact", strength: 1 });
  assert.equal(s.handoff, null); assert.equal(s.pulses.length, 0); assert.equal(s.arcs.length, 0);
  // Tier change rebuilds at the new size without leaking the canvas.
  scene.setQuality("low");
  assert.equal(s.g.n, TAI_QUALITY.low.nodes); assert.equal(host.querySelectorAll("canvas").length, 1);
  assert.equal(scene.stats().bloom, false);
  scene.dispose();
  assert.equal(gl.calls.dispose, 1, "renderer disposed"); assert.equal(gl.calls.contextLoss, 1, "GL context released");
  assert.equal(host.querySelector("canvas"), null, "canvas removed");
  host.remove();
});

// ── The mounted mode machine ────────────────────────────────────────────────
const mount = async (props: { active: boolean; selected: boolean }, gl = stubRenderer(), onOpenCompanion?: () => void) => {
  await cleanup();
  const el = document.createElement("div"); document.body.append(el);
  const root = createRoot(el); mounted.push({ root, el });
  const render = async (p: { active: boolean; selected: boolean }) => { await act(async () => root.render(<TaiCompanion {...p} webgl createRenderer={gl.make} onOpenCompanion={onOpenCompanion} />)); await settle(); };
  await render(props);
  return { el, root, gl, render };
};
const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const press = async (action: string) => { const b = q(`[data-tai-action="${action}"]`); assert.ok(b, `control ${action}`); await act(async () => b!.click()); await settle(); };

await provesAsync({ claim: 'plan.35.18', id: "v681.tai.modes_single_canvas", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiCompanion full → minimized → restore → close → wake; one host, one scene; no expanded overlay (v6.8.8.3 Gate B)" }, async () => {
  __resetTaiSessionForTests(); __resetTestLabEventsForTests();
  const m = await mount({ active: true, selected: true });
  const host = q(".tai-host")!;
  assert.ok(host && q(".tai-slot")!.contains(host), "full: the visualization lives in the experiment panel");
  const canvas = host.querySelector("canvas")!;
  assert.ok(canvas);
  // v6.8.8.3 Gate B: the expanded overlay is retired. There is no Expand control, no overlay, and Escape changes nothing.
  assert.equal(q('[data-tai-action="expand"]'), null, "no Expand button");
  assert.equal(q(".tai-overlay"), null, "no overlay");
  await act(async () => { window.dispatchEvent(Object.assign(new Event("keydown"), { key: "Escape" })); }); await settle();
  assert.ok(q(".tai-slot")!.contains(host), "Escape leaves the panel as it was");
  assert.equal(host.querySelector("canvas"), canvas, "same canvas — no remount, no new WebGL context");
  // v6.8.8.10 s5 (Gate A, Ty 12-21): the panel has no Minimize or Close button any more. TIA docks when her page is left (selected false)
  // and the dock's own Restore / Close remain.
  assert.equal(q('[data-tai-action="minimize"]'), null, "no Minimize button"); assert.equal(q(".tai-panel [data-tai-action=\"close\"]"), null, "no Close button on the panel");
  await m.render({ active: true, selected: false });
  assert.ok(q(".tai-dock-orb")!.contains(host), "minimized: docked in the corner");
  assert.ok(q("[data-tai-dock]"), "dock rendered");
  await m.render({ active: true, selected: true });
  assert.ok(q(".tai-slot")!.contains(host), "coming back to her page brings it back to the panel");
  assert.equal(host.querySelector("canvas"), canvas, "still the same canvas after the full round trip");
  assert.equal(m.gl.calls.dispose, 0, "nothing was torn down while changing modes");
  await m.render({ active: true, selected: false });
  await press("close");   // the Mini dock's own Close
  await m.render({ active: true, selected: true });
  assert.equal(m.gl.calls.dispose, 1, "close releases the renderer");
  assert.equal(q("[data-tai-dock]"), null); assert.equal(q(".tai-overlay"), null);
  assert.ok(q('[data-tai-action="wake"]'), "closed: the panel offers Wake TAI");
  await press("wake");
  assert.ok(q(".tai-host canvas"), "wake creates a fresh scene");
  await act(async () => m.root.unmount()); m.el.remove();
  assert.equal(m.gl.calls.dispose, 2, "unmount disposes the woken scene too");
});

await provesAsync({ claim: 'plan.35.18', id: "v681.tai.containment_and_pause", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiCompanion active/selected props; visibilitychange; leaving the experiment docks" }, async () => {
  __resetTaiSessionForTests();
  let opened = 0;
  const m = await mount({ active: true, selected: true }, stubRenderer(), () => { opened++; });
  const host = q(".tai-host")!;
  await m.render({ active: true, selected: false });
  assert.ok(q(".tai-dock-orb")!.contains(host), "leaving the experiment while full docks TAI instead of dropping it");
  assert.equal(q(".tai-panel"), null, "no panel outside its experiment");
  // v6.8.8.3 Gate B: Mini's restore, with the Companion page not showing, asks the host to open that page. No overlay.
  await press("restore");
  assert.equal(opened, 1, "Mini's restore opens the Companion page");
  assert.equal(q(".tai-overlay"), null, "and nothing expands over the workspace"); assert.equal(q(".tai-overlay-frame"), null);
  assert.ok(q(".tai-dock-orb")!.contains(host), "she stays docked until the page shows");
  await m.render({ active: true, selected: true });
  assert.ok(q(".tai-slot")!.contains(host), "when the Companion page shows she is back on her stage");
  await m.render({ active: true, selected: false });
  assert.ok(q(".tai-dock-orb")!.contains(host));
  const before = m.gl.calls.render; await settle(60);
  assert.ok(m.gl.calls.render > before, "docked orb keeps rendering while Test Lab is active");
  // Test Lab not the active page: nothing visible anywhere, loop paused.
  await m.render({ active: false, selected: false });
  assert.equal(q("[data-tai-dock]"), null); assert.equal(q(".tai-overlay"), null); assert.equal(q(".tai-panel"), null);
  const paused = m.gl.calls.render; await settle(80);
  assert.equal(m.gl.calls.render, paused, "paused while Test Lab is not the active page");
  await m.render({ active: true, selected: false });
  assert.ok(q("[data-tai-dock]"), "returns docked when Test Lab is active again");
  // Background tab.
  Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  await act(async () => { document.dispatchEvent(domEvent("visibilitychange")); }); await settle();
  const hidden = m.gl.calls.render; await settle(80);
  assert.equal(m.gl.calls.render, hidden, "paused while the tab is hidden");
  Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  await act(async () => { document.dispatchEvent(domEvent("visibilitychange")); }); await settle();
  await act(async () => m.root.unmount()); m.el.remove();
});

await provesAsync({ claim: 'plan.35.18', id: "v681.tai.reacts_to_real_events", evidence: ["production-mount", "production-behavior"], sourceRef: "subscribeTestLabEvents → TaiScene.react → reaction log; missed events summarized on return" }, async () => {
  __resetTaiSessionForTests(); __resetTestLabEventsForTests();
  const m = await mount({ active: true, selected: true });
  assert.match(q(".tai-reactions")!.textContent!, /Nothing yet/);
  await act(async () => emitTestLabEvent({ type: "composer.route-resolved", destination: "generate", label: "xai · text-to-image" })); await settle();
  const first = q(".tai-reactions li")!;
  assert.equal(first.dataset.reactionSource, "event");
  assert.match(first.textContent!, /Universal Composer resolved xai · text-to-image/);
  assert.match(first.textContent!, /Generate cluster lit/);
  await act(async () => (Array.from(document.querySelectorAll(".tai-rehearse button")).find((b) => b.textContent === "Deliberate") as HTMLButtonElement).click()); await settle();
  assert.equal(q(".tai-reactions li")!.dataset.reactionSource, "rehearsal", "rehearsals are labelled, never passed off as real events");
  // Paused while away: the latest missed fact is shown once on return.
  await m.render({ active: false, selected: true });
  emitTestLabEvent({ type: "governor.audition-started", cases: 2 });
  emitTestLabEvent({ type: "governor.audition-completed", cases: 2, ok: true });
  await m.render({ active: true, selected: true });
  const back = q(".tai-reactions li")!;
  assert.equal(back.dataset.reactionSource, "missed");
  assert.match(back.textContent!, /audition completed/i); assert.match(back.textContent!, /shown on return/);
  assert.equal(paid, 0, "no network");
  await act(async () => m.root.unmount()); m.el.remove();
});

await provesAsync({ claim: 'plan.35.18', id: "v6886.s5b.r8_native_building_line_shows_on_the_stage_when_given_and_not_otherwise", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiCompanion nativeBuilding (data-tai-native-building)" }, async () => {
  __resetTaiSessionForTests();
  await cleanup();
  const LINE = "Building LocAI's Mac apps (LocAI Voice). She can listen and look once they are built.";
  const el = document.createElement("div"); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<TaiCompanion active selected webgl={false} nativeBuilding={LINE} />)); await settle();
  assert.equal(q("[data-tai-native-building]")?.textContent, LINE, "the host's line is on the stage's liveness lines");
  await act(async () => root.render(<TaiCompanion active selected webgl={false} nativeBuilding={null} />)); await settle();
  assert.equal(q("[data-tai-native-building]"), null, "no line from the host: nothing is drawn");
  await act(async () => root.unmount()); el.remove();
});

await provesAsync({ claim: 'plan.35.18', id: "v681.tai.fallback_and_accessibility", evidence: ["production-mount", "production-behavior"], sourceRef: "TaiCompanion WebGL fallback, aria, keyboard rotate, calm motion" }, async () => {
  __resetTaiSessionForTests();
  await cleanup();
  const el = document.createElement("div"); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<TaiCompanion active selected webgl={false} />)); await settle();
  assert.ok(q("[data-tai-fallback]"), "no WebGL → a still network, not a blank box");
  assert.ok(q("svg.tai-static[role=img]")?.getAttribute("aria-label")?.includes("Interact"));
  await act(async () => root.unmount()); el.remove();
  const gl = stubRenderer();
  const m = await mount({ active: true, selected: true }, gl);
  const host = q(".tai-host")!;
  assert.equal(host.getAttribute("role"), "application"); assert.equal(host.getAttribute("tabindex"), "0");
  assert.match(host.getAttribute("aria-label")!, /not model internals/);
  host.dispatchEvent(key("keydown", { key: "ArrowLeft", bubbles: true }));
  // v6.8.8.10 s5 (Gate A): Minimize and Close left the panel; the Mini dock's own Restore / Close are real buttons.
  for (const a of ["minimize", "close"]) assert.equal(q(`.tai-panel [data-tai-action="${a}"]`), null, `${a} is not on the panel`);
  await m.render({ active: true, selected: false });
  for (const a of ["restore", "close"]) assert.ok(q(`[data-tai-dock] [data-tai-action="${a}"]`)?.tagName === "BUTTON", `the dock's ${a} is a real keyboard-reachable button`);
  await m.render({ active: true, selected: true });
  assert.equal(q('[data-tai-action="expand"]'), null, "v6.8.8.3 Gate B: Expand is retired");
  const calm = q('[role="switch"][aria-label^="Calm motion:"]') as HTMLButtonElement;
  assert.ok(calm && calm.getAttribute("role") === "switch" && !calm.hasAttribute("disabled"), "Calm motion is an owner control (reduced-motion behaviour itself is proven in v681.tai.scene_lifecycle)");
  assert.match(calm.getAttribute("aria-label")!, /Calm motion/);
  assert.match(q(".tai-honesty")!.textContent!, /not model internals or neural activations/);
  assert.match(q(".tai-honesty")!.textContent!, /cannot open, send, spend or choose anything/);
  await act(async () => m.root.unmount()); m.el.remove();
});

// ── The real Test Lab page ──────────────────────────────────────────────────
await provesAsync({ claim: 'plan.35.18', id: "v681.tai.test_lab_integration", evidence: ["production-mount", "production-callsite"], sourceRef: "TestLab experiment selector → TaiCompanion; composer and experiment events; per-experiment proposal" }, async () => {
  await cleanup(); __resetTaiSessionForTests(); __resetTestLabEventsForTests();
  await ensureProjectsLoaded(); setProjects([]);
  const seen: string[] = [];
  const off = subscribeTestLabEvents((e) => seen.push(e.event.type));
  const nav: unknown[] = [];
  let r!: TestRenderer.ReactTestRenderer;
  let active = true;
  const page = () => <><BannerSlot/><TestLab active={active} onNavigate={async (p) => { nav.push(p); }} /></>;
  await act(async () => { r = TestRenderer.create(page()); });
  await settle(80);
  /* v6.8.8.3 Gate B: TestLab is TIA's pages, chosen by her sidebar (the app's route). The shell has no tabs and no experiment list;
     which page shows is its `view`. TIA is the default, and she hosts the composer. */
  const select = r.root.findByType(TestLab).findAll(n => typeof n.type === 'function' && n.type.name === 'TestLabShell')[0];
  assert.equal(select.props.view, 'tai-companion'); assert.equal(select.props.experiments, undefined, "no experiment list"); assert.equal(select.props.onSelect, undefined, "no tab handler");
  assert.equal(r.root.findAll(n => typeof n.props?.['data-tl-experiment'] === 'string').length, 0, "no tabs");
  assert.ok(!EXPERIMENTS.some((e) => e.id === "universal-composer"), "no duplicate Composer tab");
  const panel = r.root.findAll((n) => n.props?.className === "tai-panel");
  assert.equal(panel.length, 1, "TAI is the default experiment");
  // Composer resolution is a Test Lab fact TAI can react to.
  const ta = panel[0].find((n) => n.type === "textarea" && n.props.id === "tl-command");
  await act(async () => ta.props.onChange({ target: { value: "/hub" } })); await settle();
  assert.ok(seen.includes("composer.route-resolved"), "resolving a command emits a Test Lab fact");
  active = false; await act(async () => r.update(page())); await settle(80);
  assert.equal(r.root.findAllByProps({className:"tai-panel"}).length, 0, "leaving hides the full stage (TAI continues as the Mini; v6.8.5.3 Gate A)");
  active = true; await act(async () => r.update(page())); await settle(80);
  panel.splice(0, panel.length, ...r.root.findAll((n) => n.props?.className === "tai-panel"));
  assert.equal(panel.length, 1, "TAI panel renders inside Test Lab");
  assert.equal(panel[0].findAll((n) => n.props?.className === "tl-lifecycle").length, 0, "no owner-evaluation lifecycle on TIA's page");
  assert.equal(nav.length, 0, "TAI never navigates");
  // Leaving and returning keeps ONE TaiCompanion instance mounted; since v6.8.5.3 (Gate A) TAI stays present as the Mini.
  const instance = r.root.find((n) => n.type === TaiCompanion);
  const command=r.root.find(n=>n.type==='textarea'&&n.props.id==='tl-command');
  await act(async()=>command.props.onChange({target:{value:'/generate-xai'}}));await settle();
  active = false; await act(async () => r.update(page())); await settle();
  assert.equal(r.root.find((n) => n.type === TaiCompanion), instance, "the same TaiCompanion instance survives leaving");
  assert.equal(r.root.find((n) => n.type === TaiCompanion).props.active, true, "TAI persists outside Test Lab");
  assert.equal(r.root.find((n) => n.type === TaiCompanion).props.stageVisible, false, "the full stage is Test Lab's presentation only");
  assert.equal(r.root.findAll(n=>n.type==='textarea'&&n.props.id==='tl-command').length, 0, "the composer lives in the TAI panel (or the summoned Mini) only");
  assert.equal(r.root.findAll(n=>n.props?.['data-tai-dock']!==undefined&&typeof n.type==='string').length, 1, "outside Test Lab TAI rests as the Mini");
  active = true; await act(async () => r.update(page())); await settle();
  assert.equal(r.root.find((n) => n.type === TaiCompanion), instance);
  assert.equal(r.root.findAll(n=>n.type==='textarea'&&n.props.id==='tl-command').length, 1);
  // The TAI proposal is TAI's, not the Composer's.
  const plan = promotionPlan({ id: "tai-companion", status: "owner-tested", note: "Smooth", updatedAt: 1 });
  assert.match(plan, /^# TAI Companion — production implementation proposal/);
  assert.doesNotMatch(plan, /slash/i);
  assert.equal(proposalFileName("tai-companion"), "TAI-Companion-production-proposal.md");
  assert.equal(proposalFileName("universal-composer"), "Universal-Composer-production-proposal.md");
  off(); await act(async () => r.unmount());
  /* v6.8.8.10 s5 (Gate A, rule 19): the reaction log moved from the left pane into the Visuals drawer's "What TIA reacted to" pill (both
     mount only while open, on the app shell: a portal the test renderer cannot draw). Same composer → destination → log chain, in the DOM. */
  const el = document.createElement("div"); document.body.append(el); const dom = createRoot(el);
  try {
    await act(async () => dom.render(page())); await settle(80);
    const area = document.querySelector("textarea#tl-command") as HTMLTextAreaElement;
    const reactProps = (n: Element) => (n as unknown as Record<string, any>)[Object.keys(n).find((k) => k.startsWith("__reactProps"))!];
    await act(async () => reactProps(area).onChange({ target: { value: "/generate-xai" } })); await settle();
    await act(async () => (document.querySelector("[data-taui-drawer-handle]") as HTMLButtonElement).click()); await settle(40);
    await act(async () => (document.querySelector("[data-taui-drawer] [data-taui-reactions] .ui-detail-pill") as HTMLButtonElement).click()); await settle(40);
    const logText = document.querySelector(".tai-reactions")!.textContent!;
    assert.match(logText, /Universal Composer resolved/); assert.match(logText, /Generate cluster lit/, "actual Composer destination reaches persistent TAI across leave/return");
  } finally { await act(async () => dom.unmount()); el.remove(); }
});

// ── Containment: one persistent host mounts TAI; TAI itself holds no authority ─────────
proves({ claim: 'plan.35.18', id: "v681.tai.contained_no_authority", evidence: "source-static", sourceRef: "src/** importers of components/tai; TAI module import surface" }, () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f)) files.push(p); } };
  walk("src");
  // Who mounts the companion (imports TaiCompanion). Other shared views may import small TAI parts (LabComposer → VoicePill).
  const importers = files.filter((f) => !f.includes("components/tai/") && /from\s+['"][^'"]*tai\/TaiCompanion['"]/.test(readFileSync(f, "utf8")));
  /* v6.8.5.3 Gate A (owner plan §5.1): the app-shell host owns TAI's lifetime; Test Lab presents it through that host. */
  assert.deepEqual(importers.map((f) => f.replace(/\\/g, "/")), ["src/components/TaiAppHost.tsx"], "TAI is mounted by the one persistent host and nowhere else");
  const taiSources = files.filter((f) => f.includes("components/tai/")).map((f) => readFileSync(f, "utf8")).join("\n");
  const imports = [...taiSources.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  /* v6.8.3 (owner-approved layering): TAI visual components may also read the PURE session protocol and render
     their own conversation view and pure behavior contract. Local persistence remains in the host; transports, navigation, brokers and spend stay outside components/tai. */
  const allowed = /^(react|three|three\/examples\/jsm\/postprocessing\/[A-Za-z]+\.js|\.\/taiModel|\.\/taiScene|\.\/TaiConversation|\.\.\/\.\.\/utils\/testLab\/events|\.\.\/\.\.\/utils\/tai\/(sessionProtocol|behaviorContract))$/;
  // v6.8.3.5: approved shared radial host, local validation, and isolated read-only backdrop rendering.
  // Exact dependencies only; executable transports/financial/navigation modules remain forbidden.
  /* v6.9 s4 (rule 19): whether First Light's film covers her, so that she rests under it (utils/firstLight.ts: a small store). Its Replay, which goes to another page, is handed in by the host. */
  const v635 = new Set(['../../utils/firstLight','../../../utils/firstLight','./sessionPresentation','../CapabilitySwitch','./useTaiDock', 'react-dom','./TaiImageDrop','../RadialSendTo','../../utils/tai/localImage','../../utils/tai/imageDraft','./horizon/horizonBus','./horizon/useTaiHorizon','./horizonBus','./horizonShader','./horizonCanvas','./dockRing','../taiModel','../taiScene','../../../surface/palette','../../../surface/tier','../../../utils/tai/sessionProtocol',
    /* v6.8.5.3 Gate P: the horizon reads the composer void (pure geometry + shared GLSL); the drop target registers its own picker. */
    '../../../surface/voidGlsl','../../../surface/voidField','../../../surface/voidLattice','./taiAttach',
    /* v6.8.5.3 D2: the resting Mini claims its own void (the honeycomb falls into his photon ring). Pure geometry. */
    '../../surface/voidField',
    /* v6.8.6.4: the remote-origin indicator reads the relay's presence state (a plain read-only module, no transport). */
    '../../utils/tai/remote/remotePresence',
    '../../utils/tai/senses/deskPresence',
    /* v6.8.8 D2: the dock counts its placements in a module that imports nothing (checked below); the host writes the row. */
    './dockStats',
    /* v6.8.8.12 s2B (0.3, rule 19): Mini TIA says she is looking a model up. The pill reads the run's progress and nothing else
       (checked below); analyst/runs.ts imports types only. */
    './ResearchPill', '../../utils/tai/analyst/runs',
    /* v6.8.8.10 s3 Gate A3 (Rule 19): the cards read his standing Realtime cloud voices switch and the cloud prefs' revision to re-render (preference readers; no transport, ledger or navigation). */
    '../../utils/tai/realtimePrefs', '../../utils/tai/cloudPrefs',
    /* v6.8.7.1 D6: the shared UI blocks (IconButton for Move / Restore / Close). A pure view module, checked below. */
    '../ui',
    /* v6.8.8.2 U3/U4: the delivery layer's shared state (plain module state, imports nothing) and Mini TIA's conversation
       view (React and sessionProtocol only, checked below). No transport, ledger or navigation. */
    './deliveryBus', './TaiMiniConversation',
    /* v6.8.8.6 session 4B: the stage transcript's layout (its clearance above the composer, following the newest line). React
       only, checked below. */
    './stageLayout',
    /* v6.8.8.7 s4 (C2, D2): the countdown pills read the standing timers (and send one thing, the cancel he presses); Mini TIA's brief
       reads the held start brief. Both asserted below. */
    '../../utils/tai/standing/timers', '../../utils/tai/standing/startBrief',
    /* v6.8.8.9 s5 (0.3): the seat names the seated local model (the profile list: data, no authority). */
    '../../utils/tai/localModels',
    /* v6.8.8.9 s6 (0b.5): when he last changed the Deep brain (a module that imports nothing, checked below). */
    '../../utils/tai/brains/deepChange',
    /* v6.8.8.10 s5 (Gate A): the stage's Visuals drawer (a view: layout and open/pinned state) and the Visual-State Previewer's module state (presentation only; no session, microphone or network). */
    './StageReadoutDrawer', './visualPreview',
    /* v6.8.8.10 s5 (Gate C): Document work's words and clock (pure, imports nothing: checked below). Mini TIA's spend arrives
       as a plain number from the host (no spend module here). */
    './docWork', './mobileWork',
    /* v6.8.8.11 s2 (Gate A): her background looks' words, colours and clocks, and the Dreaming loop (both pure, import nothing: checked below). */
    './backgroundLook', './dreaming']);
  assert.deepEqual(imports.filter((i) => !allowed.test(i) && !v635.has(i)), [], "no navigation, sender, broker, ledger, Hub or Governor imports");
  assert.equal(/^\s*import\s/m.test(readFileSync('src/utils/tai/brains/deepChange.ts', 'utf8')), false, 'deepChange.ts imports nothing');
  assert.deepEqual([...readFileSync('src/components/tai/ResearchPill.tsx','utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]), ['react', '../../utils/tai/analyst/runs'], 'the research pill imports React and the runs only');
  assert.doesNotMatch(readFileSync('src/components/tai/ResearchPill.tsx','utf8'), /fetch\(|recordLedger|onNavigate|requestPacketRun|setPacketRun/, 'the pill starts and sends nothing');
  assert.deepEqual([...readFileSync('src/utils/tai/analyst/runs.ts','utf8').matchAll(/^import\s+(?!type\b)[^\n]*$/gm)], [], 'the runs module has no executable import');
  assert.equal(/^\s*import\s/m.test(readFileSync('src/components/tai/docWork.ts', 'utf8')), false, 'docWork.ts imports nothing');
  for (const pure of ['backgroundLook', 'dreaming']) assert.equal(/^\s*import\s/m.test(readFileSync(`src/components/tai/${pure}.ts`, 'utf8')), false, `${pure}.ts imports nothing`);
  assert.deepEqual([...readFileSync('src/components/tai/stageLayout.ts', 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]), ['react'], 'stageLayout.ts imports React only');
  assert.doesNotMatch(readFileSync('src/components/ui/index.tsx','utf8'), /fetch\(|inferenceFetch|recordLedger|onNavigate|from\s+['"](?!react(?:-dom)?['"])/, 'shared UI blocks are a pure view: React only (react-dom for the popover portal), no transport or navigation');
  // v6.8.8 D2 (Ty, 2026-11-20: one switch on TAI's panels): the switch may import the shared UI blocks, and only them; they
  // are asserted a pure view just above. Still no transport, ledger or navigation.
  assert.doesNotMatch(readFileSync('src/components/tai/dockStats.ts','utf8'), /\bimport\b|fetch\(|recordLedger|onNavigate/, 'the dock\'s counter imports nothing and sends nothing');
  assert.doesNotMatch(readFileSync('src/components/tai/deliveryBus.ts','utf8'), /\bimport\b|fetch\(|recordLedger|onNavigate/, 'the delivery bus imports nothing and sends nothing');
  // v6.8.8.4 Gate A6 (item 9, rule 19): Mini TIA's conversation imports the shared Button from '../ui' for "Show less"; the shared UI
  // blocks are asserted a pure view just above, so '../ui' joins react, sessionProtocol and deliveryBus. Still no transport, ledger or navigation.
  assert.doesNotMatch(readFileSync('src/components/tai/TaiMiniConversation.tsx','utf8'), /fetch\(|recordLedger|onNavigate|actOnProposal|from\s+['"](?!react['"]|\.\.\/\.\.\/utils\/tai\/sessionProtocol['"]|\.\/deliveryBus['"]|\.\.\/ui['"]|\.\.\/\.\.\/utils\/tai\/standing\/startBrief['"])/, 'Mini TIA\'s conversation is a pure view');
  assert.deepEqual([...readFileSync('src/utils/tai/standing/startBrief.ts','utf8').matchAll(/^import\s+(?!type\b)[^\n]*$/gm)], [], 'the start brief module has no executable import: the held text Mini TIA shows is plain state');
  assert.deepEqual([...readFileSync('src/components/tai/TaiCountdowns.tsx','utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]), ['react', '../../utils/tai/standing/timers'], 'the countdown pills import React and the timers only');
  assert.doesNotMatch(readFileSync('src/components/tai/TaiCountdowns.tsx','utf8'), /fetch\(|recordLedger|onNavigate|speak|nativeNotify/, 'the pills send nothing but the cancel he presses (cancelTimer)');
  const capsw = readFileSync('src/components/CapabilitySwitch.tsx','utf8');
  assert.deepEqual([...capsw.matchAll(/(?:from\s+|import\s*\(?\s*)['"]([^'"]+)['"]/g)].map(m => m[1]), ['./ui'], 'shared Interact switch imports only the shared UI blocks');
  assert.doesNotMatch(capsw, /fetch\(|inferenceFetch|recordLedger|onNavigate/, 'shared Interact switch remains a pure supplied-callback view');
  const pureDependencies = ['src/components/tai/sessionPresentation.ts','src/components/tai/taiModel.ts','src/utils/tai/sessionProtocol.ts'];
  assert.deepEqual([...readFileSync('src/utils/tai/brains/deepBrainNames.ts','utf8').matchAll(/(?:from\s+|import\s*\()['"]([^'"]+)['"]/g)].map(m => m[1]), ['../localModels'], 'the deep brain names module imports only the local model profile list (v6.8.8.9 s5 0.3)');
  for (const path of pureDependencies) {
    const source = readFileSync(path,'utf8');
    // Inline import(...).Type annotations are erased, not executable Governor authority.
    const executable = source.replace(/import\(['"](?:\.\.\/governor\/protocol|\.\.\/\.\.\/utils\/tai\/sessionProtocol)['"]\)\.[A-Za-z]+/g,'ErasedType');
    const deps = [...executable.matchAll(/(?:from\s+|import\s*\()['"]([^'"]+)['"]/g)].map(m=>m[1]);
    // v6.8.8.2 Gate F (F4): sessionProtocol names the deep brain through brains/deepBrainNames, itself a pure module (checked below); v6.8.8.9 s5 (0.3): and the local model profile list (localModels.ts: data and pure reads).
    assert.ok(deps.every(d=>['../../utils/tai/sessionProtocol','./taiModel','./brains/deepBrainNames','./localModels'].includes(d)), path+' remains a closed pure dependency chain');
    assert.doesNotMatch(executable,/\bfetch\s*\(|\bimport\s*\(\s*[^\s'"]|recordLedger|onNavigate|sessionController\s*\(/,path+' cannot acquire executable authority');
  }
  const imageAdapter = readFileSync('src/utils/tai/imageDraft.ts','utf8') + readFileSync('src/utils/tai/localImage.ts','utf8');
  assert.doesNotMatch(imageAdapter, /fetch\(|inferenceFetch|recordLedger|navigateLabPlan|from ['"][^'"]*(broker|Governor|senders|ledger)/, 'image host validates then calls supplied draft callbacks, never execution authority');
  assert.doesNotMatch(taiSources, /fetch\(|inferenceFetch|onNavigate|navigateLabPlan|recordLedger/, "no network, spend or navigation calls");
});


await provesAsync({claim:'v682.tai.first_frame_liveness',id:'v682.tai.strict_start_and_runtime_failure',evidence:['production-mount','production-behavior'],sourceRef:'StrictMode TaiCompanion → real TaiScene first frame, failing render, fallback → retry'},async()=>{
 await cleanup();__resetTaiSessionForTests();
 const gl=stubRenderer();let throwFrame=false;
 const create=(canvas:HTMLCanvasElement)=>{const renderer=gl.make(canvas);const draw=renderer.render.bind(renderer);renderer.render=(...args)=>{if(throwFrame)throw new Error('fixture frame failure');draw(...args);};return renderer;};
 const el=document.createElement('div');document.body.append(el);const root=createRoot(el);mounted.push({root,el});
 await act(async()=>root.render(<StrictMode><TaiCompanion active selected webgl createRenderer={create}/></StrictMode>));await settle(150);
 assert.equal(q('[data-tai-liveness]')?.getAttribute('data-tai-liveness'),'ready','effect replay must not deadlock lazy initialization');
 assert.ok(gl.calls.render>0);throwFrame=true;await settle(80);
 assert.match(q('[data-tai-fallback]')!.textContent!,/fixture frame failure/);assert.equal(gl.calls.dispose,1,'failed context released');
 const count=gl.calls.render;await settle(60);assert.equal(gl.calls.render,count,'failed renderer stopped');
 throwFrame=false;const retry=Array.from(el.querySelectorAll('button')).find(b=>b.textContent==='Retry visualization')!;await act(async()=>retry.click());await settle(120);
 assert.equal(q('[data-tai-liveness]')?.getAttribute('data-tai-liveness'),'ready');
 // A later context loss must be visible too, not just a constructor exception.
 await act(async()=>q('canvas')!.dispatchEvent(domEvent('webglcontextlost')));await settle();
 assert.match(q('[data-tai-fallback]')!.textContent!,/context lost/i);
 await cleanup();
});
await provesAsync({claim:'v682.tai.first_frame_liveness',id:'v682.tai.first_frame_deadline',evidence:'production-mount',sourceRef:'TaiCompanion bounded active-visible first-frame deadline'},async()=>{
 await cleanup();__resetTaiSessionForTests();const saved=globalThis.requestAnimationFrame;
 globalThis.requestAnimationFrame=()=>991;
 try{await mount({active:true,selected:true});await settle(4100);assert.equal(q('[data-tai-liveness]')?.getAttribute('data-tai-liveness'),'fallback');assert.match(q('[data-tai-fallback]')!.textContent!,/No first frame/);}finally{await cleanup();globalThis.requestAnimationFrame=saved;}
});
proves({claim:'v682.tai.first_frame_liveness',id:'v682.tai.resize_and_event_failure',evidence:'production-behavior',sourceRef:'TaiScene guarded resize/react'},()=>{
 for(const kind of ['resize','event']){const host=document.createElement('div');const gl=stubRenderer();let failure='';const scene=new TaiScene(host,{quality:'low',reducedMotion:false,volatility:.5,compact:false,onFailure:m=>{failure=m;}},gl.make);
 if(kind==='resize'){Object.defineProperty(host,'clientWidth',{get(){throw new Error('resize fixture');}});scene.resize();}else{(scene as unknown as {spawn:()=>void}).spawn=()=>{throw new Error('reaction fixture');};scene.react({kind:'focus',cluster:'hub'});}
 assert.match(failure,/fixture/);scene.dispose();assert.equal(gl.calls.dispose,1);}
});

proves({claim:undefined as never,id:'v6835.r11.mini_layout_dimensions_ignore_flip',evidence:'production-behavior',sourceRef:'TaiScene.resizeUnsafe layout dimensions → renderer buffer and camera aspect'},()=>{
 const host=document.createElement('div'),gl=stubRenderer();let w=640,h=400;
 Object.defineProperties(host,{clientWidth:{get:()=>w},clientHeight:{get:()=>h}});
 const scene=new TaiScene(host,{quality:'low',reducedMotion:false,volatility:.5,compact:false},gl.make);
 try{for(let i=0;i<3;i++){scene.setCompact(true);w=140;h=140;host.getBoundingClientRect=()=>({width:640,height:400}) as DOMRect;scene.resize();assert.deepEqual(gl.calls.setSize.at(-1),[140,140],'initial/in-flight minimize uses dock layout, never FLIP size');
  w=120;h=120;scene.resize();assert.deepEqual(gl.calls.setSize.at(-1),[120,120],'responsive dock resize');host.getBoundingClientRect=()=>({width:120,height:120}) as DOMRect;scene.resize();assert.deepEqual(gl.calls.setSize.at(-1),[120,120],'completion remains stable');
  scene.setCompact(false);w=700;h=500;host.getBoundingClientRect=()=>({width:120,height:120}) as DOMRect;scene.resize();assert.deepEqual(gl.calls.setSize.at(-1),[700,500],'restore ignores temporarily small transformed box');}
 }finally{scene.dispose();}
});
// v6.8.6.1 owner Mac 2026-10-30: the scribing core "froze", then looked chunky at 12 fps. Scribing neither forces reduced
// motion nor caps frames, and each line LocAI Voice hears is one soft pulse.
await provesAsync({ claim: 'v6861.scribing_visual', id: 'v6861.d.scribing_core_animated_and_pulses', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCompanion scribing/scribeBeat → TaiScene setReducedMotion/setFrameCap/react' }, async () => {
  __resetTaiSessionForTests(); await cleanup();
  const proto = TaiScene.prototype as unknown as Record<string, (...a: unknown[]) => unknown>, calls: Array<[string, unknown]> = [], orig: Record<string, (...a: unknown[]) => unknown> = {};
  for (const k of ['setReducedMotion', 'setFrameCap', 'react']) { orig[k] = proto[k]; proto[k] = function (this: unknown, ...a: unknown[]) { calls.push([k, a[0]]); return orig[k].apply(this, a); }; }
  try {
    const gl = stubRenderer(), el = document.createElement('div'); document.body.append(el);
    const root = createRoot(el); mounted.push({ root, el });
    for (const beat of [0, 1, 2]) { await act(async () => root.render(<TaiCompanion active selected webgl createRenderer={gl.make} scribing scribeBeat={beat} />)); await settle(); }
    assert.ok(!calls.some(([k, v]) => k === 'setFrameCap' && v != null), 'no frame cap while scribing');
    assert.ok(!calls.some(([k, v]) => k === 'setReducedMotion' && v === true), 'scribing never forces reduced motion');
    assert.equal(calls.filter(([k, v]) => k === 'react' && (v as { kind?: string })?.kind === 'pulse').length, 2, 'one pulse per heard update');
  } finally { for (const k of Object.keys(orig)) proto[k] = orig[k]; await cleanup(); }
});
elementProto.getBoundingClientRect=originalRect;
for(const [k,d] of layoutDescriptors){if(d)Object.defineProperty(elementProto,k,d);else delete elementProto[k];}
finishEvidenceSuite("v6.8.1 TAI Companion · Test Lab experiment #3 · real scene (stub GL), mounted modes, events, containment · $0");
