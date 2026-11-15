// v6.8.7.3 Desk Lab rework (D10) — Mini TAI on the Desk Lab preview, mounted: the real Desk Lab (launcher routes and the
// fixture LocAI Senses twin, as in v6873-replicator.tsx) beside the real TaiCompanion (no WebGL). Start flies the same
// Mini (one dock, not a second) onto the preview: a full TAI is minimised and his orb's centre lands inside the stage;
// selecting an object turns him toward it; flash() shows the flash on the preview; the 2× view takes him along (the dock
// is rendered into its dialog); Stop sends him back — the full TAI is full again, and a Mini returns to the exact spot
// he had. Closed stays closed. $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab } from '../../src/components/DeskLab';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { deskPresence } from '../../src/utils/tai/senses/deskPresence';
import { setDeskLabCamera } from '../../src/utils/tai/senses/deskLab';
import { saveCorners } from '../../src/utils/tai/senses/deskGeometry';
import { FIX_CORNERS } from '../../scripts/tai-native/desk-fixtures.mjs';
import { setNativeTransportForTests, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { resetLookForTests } from '../../src/utils/tai/senses/look';
import type { DeskCorners } from '../../src/utils/tai/senses/deskProtocol';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { DESK_TAI_ORB } from '../../src/utils/tai/senses/deskPresence';
import type * as THREE from 'three';
import { emitHandsEvent, flushHandsSamples, SAMPLE_BATCH_MS } from '../../src/utils/tai/hands/events';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'] as Array<'production-mount' | 'production-callsite' | 'production-behavior'> };
const CAMERA = { id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' };
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
Object.assign(globalThis, { innerWidth: 1920, innerHeight: 1080 });
type Box = { left: number; top: number; width: number; height: number };
const boxed = (el: Element, b: Box) => { (el as HTMLElement).getBoundingClientRect = () => ({ ...b, x: b.left, y: b.top, right: b.left + b.width, bottom: b.top + b.height, toJSON() { return this; } }) as DOMRect; };
/** The preview as laid out on a Mac: 960 × 540 at (300, 200); the 2× view's: 1500 × 844 at (200, 100). */
const STAGE = { left: 300, top: 200, width: 960, height: 540 }, STAGE_2X = { left: 200, top: 100, width: 1500, height: 844 };

/** A WebGLRenderer-shaped stub (jsdom has no WebGL): the real TaiScene runs, so his first frame comes and the Mini's
 *  event-horizon ring (DockRing, `.tai-hz-dock-ring`) is placed as on a Mac. */
const stubRenderer = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;

/* The scene draws only into a host with a size: give TAI's one scene host (`.tai-host`, the Mini's 128 px orb) a layout. */
{
  const proto = Object.getPrototypeOf(document.createElement('div')) as object;
  for (const k of ['clientWidth', 'clientHeight'] as const) {
    const d = Object.getOwnPropertyDescriptor(proto, k) ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(proto), k);
    Object.defineProperty(proto, k, { configurable: true, get(this: HTMLElement) { return this.classList?.contains('tai-host') ? DESK_TAI_ORB : d?.get ? d.get.call(this) : 0; } });
  }
}

async function mount(selected: boolean, o: { webgl?: boolean } = {}) {
  resetLookForTests(); __resetTaiSessionForTests(); __resetTaiDockForTests();
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'desk-fast' });
  const rows: Array<Record<string, unknown>> = [];
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => L.fetcher(input, init)) as typeof fetch);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  setDeskLabCamera(CAMERA);
  const tai = document.createElement('div'), lab = document.createElement('div'); document.body.append(tai, lab);
  const taiRoot = createRoot(tai), labRoot = createRoot(lab);
  setTelemetryTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    // The Desk Lab's rows (emitHandsEvent → putBenchRun), exactly as posted to the launcher.
    if (path.endsWith('/tai/telemetry/bench') && init?.method === 'POST') { rows.push(JSON.parse(String(init.body)).run); return Response.json({ stored: 'ok' }); }
    return L.fetcher(input, init);
  }) as typeof fetch);
  await act(async () => taiRoot.render(o.webgl ? <TaiCompanion active selected={selected} webgl createRenderer={stubRenderer} /> : <TaiCompanion active selected={selected} webgl={false} />));
  await act(async () => labRoot.render(<DeskLab />)); await act(async () => { await refreshCameraList(); }); await settle(100);
  const q = (s: string) => document.querySelector(s);
  const click = async (s: string | Element) => { const e = (typeof s === 'string' ? q(s) : s) as HTMLElement | null; assert.ok(e, `there is ${String(s)} to press`); await act(async () => { e.click(); await new Promise(r => setTimeout(r, 0)); }); await settle(); };
  const poll = async (f: () => boolean, label: string, ms = 10_000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await settle(25); } };
  const docks = () => document.querySelectorAll('[data-tai-dock]');
  /** The Mini's orb centre from the dock's own placement (left/top of a DESK_TAI_ORB-wide orb). */
  const centre = () => { const d = docks()[0] as HTMLElement; const w = parseFloat(d.style.width); return { x: parseFloat(d.style.left) + w / 2, y: parseFloat(d.style.top) + w / 2 }; };
  const inside = (p: { x: number; y: number }, b: Box) => p.x > b.left && p.x < b.left + b.width && p.y > b.top && p.y < b.top + b.height;
  boxed(q('[data-desk-stage]')!, STAGE);
  return { L, rows, q, click, poll, docks, centre, inside,
    async close() { await act(async () => { labRoot.unmount(); taiRoot.unmount(); }); tai.remove(); lab.remove(); setDeskLabCamera(null); setNativeTransportForTests(null); setTelemetryTransportForTests(null); __setCameraListerForTests(null); saveCorners(CAMERA.id, null); await L.close(); } };
}

await provesAsync({ ...C, id: 'v6873.desk_presence.start_flies_the_mini_in_and_stop_brings_him_back', sourceRef: 'DeskLab Start → deskPresence.start → TaiCompanion (full → minimized) → useTaiDock deskPlace over session.renderer.stage; select → turnToward; flash() → [data-desk-flash]; Expand 2× → dock portalled into the dialog; Stop → deskPresence.stop → mode full again' }, async () => {
  const D = await mount(true);
  try {
    assert.equal(saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners), true);
    assert.equal(D.q('[data-tai-mode]')?.getAttribute('data-tai-mode'), 'full', 'TAI starts full size');
    assert.equal(D.docks().length, 0);
    await D.click('[data-desk-start]');
    await D.poll(() => D.q('[data-desk-camera-state="on"]') !== null && deskPresence.state().on, 'the run starts and TAI is told');
    await D.poll(() => D.docks().length === 1 && (D.docks()[0] as HTMLElement).dataset.taiDockPlacement === 'desk', 'the Mini is on the preview');
    assert.equal(D.docks().length, 1, 'the same one Mini, not a second');
    assert.equal(D.q('[data-tai-mode]')?.getAttribute('data-tai-mode'), 'minimized', 'a full TAI is minimised for the run');
    const c = D.centre();
    assert.ok(D.inside(c, STAGE), `his centre is on the preview (${JSON.stringify(c)})`);
    const p = deskPresence.state().place!;
    assert.ok(Math.abs(c.x - (STAGE.left + p.x * STAGE.width)) < 1 && Math.abs(c.y - (STAGE.top + p.y * STAGE.height)) < 1, 'exactly at the place deskPresence gives');
    assert.ok(D.q('[data-tai-dock] [data-tai-action="restore"]') && D.q('[data-tai-dock] [data-tai-action="close"]'), 'his own controls are still there');
    // Selecting an object turns him toward it.
    await D.poll(() => document.querySelectorAll('[data-desk-tag]').length > 0, 'a numbered object', 15_000);
    await D.click(D.q('[data-desk-tag="1"] button')!);
    await D.poll(() => deskPresence.state().facing !== null, 'he turns toward the selected object');
    assert.ok(['left', 'right'].includes((D.docks()[0] as HTMLElement).getAttribute('data-tai-desk-facing') ?? ''), 'a visible lean');
    // Each picture he takes flashes the preview, briefly.
    assert.equal(D.q('[data-desk-flash]'), null);
    await act(async () => { deskPresence.flash(); });
    await D.poll(() => D.q('[data-desk-stage] [data-desk-flash]') !== null, 'the flash on the preview');
    await D.poll(() => D.q('[data-desk-flash]') === null, 'and it goes', 2000);
    // The 2× view: he goes along, rendered inside its dialog so he stays visible and clickable.
    await D.click('[data-desk-expand]');
    await D.poll(() => D.q('[data-desk-expanded] [data-desk-stage]') !== null, 'the 2× view');
    boxed(D.q('[data-desk-expanded] [data-desk-stage]')!, STAGE_2X);
    await D.poll(() => D.q('[data-desk-expanded] [data-tai-dock]') !== null && D.inside(D.centre(), STAGE_2X), 'he is on the 2× preview');
    assert.equal(D.docks().length, 1, 'still one Mini');
    await D.click('[data-desk-restore]');
    await D.poll(() => D.q('[data-desk-expanded]') === null && D.docks().length === 1 && D.q('[data-desk-expanded] [data-tai-dock]') === null, 'back in the lab');
    boxed(D.q('[data-desk-stage]')!, STAGE);
    await D.poll(() => D.inside(D.centre(), STAGE), 'on the lab preview again');
    // Stop: he goes back, full size as he was.
    await D.click('[data-desk-stop]');
    await D.poll(() => D.q('[data-desk-camera-state="off"]') !== null, 'camera off');
    await D.poll(() => D.q('[data-tai-mode]')?.getAttribute('data-tai-mode') === 'full', 'full size again');
    assert.equal(deskPresence.state().on, false); assert.equal(D.docks().length, 0, 'no Mini left behind');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_presence.a_mini_returns_to_his_spot_and_closed_stays_closed', sourceRef: 'TaiCompanion minimized → DeskLab Start/Stop → useTaiDock deskChanged → place() back to the pre-run spot; mode closed → no dock' }, async () => {
  const D = await mount(false);
  try {
    await D.poll(() => D.docks().length === 1 && (D.docks()[0] as HTMLElement).style.left !== '', 'the Mini rests in his corner');
    const dock = D.docks()[0] as HTMLElement, before = { left: dock.style.left, top: dock.style.top, width: dock.style.width };
    await D.click('[data-desk-start]');
    await D.poll(() => (D.docks()[0] as HTMLElement | undefined)?.dataset.taiDockPlacement === 'desk' && D.inside(D.centre(), STAGE), 'on the preview');
    assert.notDeepEqual({ left: dock.style.left, top: dock.style.top }, { left: before.left, top: before.top }, 'he really moved');
    await D.click('[data-desk-stop]');
    await D.poll(() => !deskPresence.state().on && (D.docks()[0] as HTMLElement).dataset.taiDockPlacement !== 'desk', 'he leaves the preview');
    const after = D.docks()[0] as HTMLElement;
    assert.equal(after, dock, 'the same Mini');
    assert.deepEqual({ left: after.style.left, top: after.style.top, width: after.style.width }, before, 'back on the exact spot he had');
    // Closed: a run leaves him closed.
    await D.click('[data-tai-dock] [data-tai-action="close"]');
    assert.equal(D.docks().length, 0);
    await D.click('[data-desk-start]');
    await D.poll(() => deskPresence.state().on, 'the run starts');
    await settle(100);
    assert.equal(D.docks().length, 0, 'closed stays closed');
    await D.click('[data-desk-stop]');
    await D.poll(() => !deskPresence.state().on, 'stopped');
    assert.equal(D.docks().length, 0, 'and Stop does not wake him');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_presence.mini_keeps_his_event_horizon_through_the_2x_view', sourceRef: 'TaiCompanion dockAt (callback ref → dockEl) → useTaiHorizon DockRing effect [dockEl] / useTaiDock [dockEl] / host FLIP [dockEl]: the dock remounted into the 2× dialog and back gets its ring and the scene host again (owner Mac: the Mini lost his black-hole ring until his mode changed)' }, async () => {
  const D = await mount(false, { webgl: true });
  /** His ring and his scene host are in the dock that is on screen now (not in a detached old one). */
  const ringed = () => { const d = D.docks()[0]; return D.docks().length === 1 && !!d?.querySelector('.tai-dock-orb > .tai-hz-dock-ring') && !!d.querySelector('.tai-dock-orb .tai-host') && document.querySelectorAll('.tai-hz-dock-ring').length === 1; };
  try {
    assert.equal(saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners), true);
    await D.poll(() => ringed(), 'the Mini rests with his event horizon');
    await D.click('[data-desk-start]');
    await D.poll(() => (D.docks()[0] as HTMLElement | undefined)?.dataset.taiDockPlacement === 'desk', 'on the preview');
    assert.ok(ringed(), 'on the preview he keeps it');
    await D.click('[data-desk-expand]');
    await D.poll(() => D.q('[data-desk-expanded] [data-desk-stage]') !== null, 'the 2× view');
    boxed(D.q('[data-desk-expanded] [data-desk-stage]')!, STAGE_2X);
    await D.poll(() => D.q('[data-desk-expanded] [data-tai-dock]') !== null, 'he is in the 2× view');
    await D.poll(() => ringed() && !!D.q('[data-desk-expanded] [data-tai-dock] .tai-hz-dock-ring'), 'his event horizon came with him into the 2× view');
    await D.click('[data-desk-restore]');
    await D.poll(() => D.q('[data-desk-expanded]') === null && D.docks().length === 1, 'back in the lab');
    await D.poll(() => ringed(), 'and back out of it he has it again');
    await D.click('[data-desk-stop]');
    await D.poll(() => !deskPresence.state().on && (D.docks()[0] as HTMLElement | undefined)?.dataset.taiDockPlacement !== 'desk', 'he leaves the preview');
    await D.poll(() => ringed(), 'after the run, still his event horizon (no mode change needed)');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.desk_presence.rows_reach_the_launcher_through_desk_labs_record', sourceRef: 'DeskLab deskPresence.start({ record: emitHandsEvent }) → deskPresence.frame (hand over him) → putBenchRun POST /tai/telemetry/bench: desk-tai rows arrived, underHand, movedAside, left (owner Mac: NO_HAND_OVER_TAI although he moved)' }, async () => {
  const D = await mount(false);
  const tai = () => D.rows.filter(r => r.event === 'desk-tai').map(r => r.metrics as Record<string, unknown>);
  try {
    assert.equal(saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners), true);
    await D.click('[data-desk-start]');
    await D.poll(() => tai().some(m => m.arrived === true), 'the arrival row reached the launcher');
    const row0 = D.rows.find(r => r.event === 'desk-tai')!;
    assert.equal(row0.suiteId, 'hands-workspace', 'in the suite the desk probes read'); assert.equal(row0.kind, 'probe');
    assert.ok(typeof row0.runId === 'string' && (row0.runId as string).length > 0, 'with this run\'s id');
    // A hand comes over him (the same call DeskLab makes every analysed frame, as shown on the stage): he moves aside and
    // the row says so.
    const p = deskPresence.state().place!;
    await act(async () => { deskPresence.frame({ hands: [{ x: p.x, y: p.y }], corners: null }); });
    await D.poll(() => tai().some(m => m.movedAside === true), 'a movedAside row reached the launcher');
    const q = deskPresence.state().place!;
    assert.ok(Math.hypot((q.x - p.x) * STAGE.width, (q.y - p.y) * STAGE.height) > DESK_TAI_ORB / 2, 'and he really moved');
    // Hands over both his spots: he stays, and that is recorded once as a hand over him.
    await act(async () => { for (let i = 0; i < 5; i++) deskPresence.frame({ hands: [{ x: p.x, y: p.y }, { x: q.x, y: q.y }], corners: null }); });
    await D.poll(() => tai().some(m => m.underHand === true && m.movedAside === false), 'an underHand row reached the launcher');
    assert.equal(tai().filter(m => m.underHand === true && m.movedAside === false).length, 1, 'once per covering, not every frame');
    await D.click('[data-desk-stop]');
    await D.poll(() => tai().some(m => m.left === true), 'the leaving row');
    for (const m of tai()) assert.deepEqual(Object.keys(m).sort(), ['arrived', 'left', 'movedAside', 'overControl', 'turned', 'underHand'], 'flags only');
  } finally { await D.close(); }
});

// v6.8.7.4 D0: the two once-a-second readings are no longer a stored row each. They are kept in the page and stored as
// one row every ten seconds, and at once when the camera stops; every other row is stored as it happens.
await provesAsync({ ...C, id: 'v6874.d0.desk_lab_per_second_readings_are_batched', sourceRef: 'hands/events.ts emitHandsEvent (gesture-sample, desk-sample → one sample-batch row) → putBenchRun; probes unpack with sourceRows' }, async () => {
  const posted: Array<Record<string, unknown>> = [];
  setTelemetryTransportForTests((async (_input: RequestInfo | URL, init?: RequestInit) => { posted.push(JSON.parse(String(init?.body)).run); return Response.json({ stored: 'ok' }); }) as typeof fetch);
  try {
    for (let i = 0; i < 20; i++) { void emitHandsEvent('gesture-sample', 'run-a', { summary: true, hands: 1, analysisRate: 30 }); void emitHandsEvent('desk-sample', 'run-a', { watching: true, hands: 0 }); }
    await settle(20);
    assert.equal(posted.length, 0, 'forty readings: nothing stored yet');
    void emitHandsEvent('desk-object', 'run-a', { appeared: true });
    await settle(20);
    assert.deepEqual(posted.map(r => r.event), ['desk-object'], 'a row for something that happened is stored as it happens');
    void emitHandsEvent('camera-off', 'run-a', { error: false });
    await settle(20);
    assert.deepEqual(posted.map(r => r.event).sort(), ['camera-off', 'desk-object', 'sample-batch'], 'stopping the camera stores the readings collected so far, as one row');
    const batch = posted.find(r => r.event === 'sample-batch') as { samples: Array<{ event: string; at: number; metrics: Record<string, unknown> }>; metrics: { samples: number }; runId: string; suiteId: string };
    assert.deepEqual([batch.samples.length, batch.metrics.samples, batch.runId, batch.suiteId], [40, 40, 'run-a', 'hands-workspace']);
    assert.deepEqual(batch.samples[0], { event: 'gesture-sample', at: batch.samples[0]!.at, metrics: { summary: true, hands: 1, analysisRate: 30 } });
    // A new run never shares a row with the one before it; an empty flush stores nothing.
    posted.length = 0;
    void emitHandsEvent('gesture-sample', 'run-b', { summary: true }); void emitHandsEvent('gesture-sample', 'run-c', { summary: true });
    await settle(20);
    assert.deepEqual(posted.map(r => [r.event, r.runId]), [['sample-batch', 'run-b']]);
    flushHandsSamples(); flushHandsSamples(); await settle(20);
    assert.deepEqual(posted.map(r => r.runId), ['run-b', 'run-c']);
    assert.equal(SAMPLE_BATCH_MS, 10_000);
  } finally { flushHandsSamples(); setTelemetryTransportForTests(null); }
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — Mini TAI flies onto the Desk Lab preview and back');
