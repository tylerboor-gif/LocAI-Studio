// v6.8.7.3 Desk Lab rework (D1, D3–D5, D7, D11) — the Desk Lab's states, mounted against the real launcher routes and the
// fixture LocAI Senses twin (desk scenes ten times faster): with no work area the page says to mark the corners, and four
// clicks on the picture save one for this camera and outline it; with a saved work area the twin's three objects are
// outlined with number tags; a tag selects, Lift puts a copy on the stage and the tags go quiet; "Select another" puts the
// copy on the shelf and the desk is watched again; Enlarge shows the panel and starts no look; Stop clears it all.
// $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab, DESK_PRIVACY } from '../../src/components/DeskLab';
import { setDeskLabCamera } from '../../src/utils/tai/senses/deskLab';
import { savedCorners, saveCorners } from '../../src/utils/tai/senses/deskGeometry';
import { NEEDS_CORNERS } from '../../src/utils/tai/senses/deskWatch';
import { FIX_CORNERS } from '../../scripts/tai-native/desk-fixtures.mjs';
import { setNativeTransportForTests, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { lookState, resetLookForTests } from '../../src/utils/tai/senses/look';
import type { DeskCorners } from '../../src/utils/tai/senses/deskProtocol';
import type { TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { shelfSlot, SHELF } from '../../src/utils/tai/senses/replicaShelf';
import { ReplicaStage, CAPTURE_IDLE_MS, replicaWidth, type ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { ReplicaLayer, ReplicaPanel } from '../../src/components/desklab/ReplicaLayer';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { pngDataUri, type LiftResult } from '../../src/utils/tai/senses/objectLift';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'] as Array<'production-mount' | 'production-callsite' | 'production-behavior'> };
const CAMERA = { id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' };
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

/** The Desk Lab on the launcher with the Senses twin playing desk scenes; the transport records the launcher paths and
 *  what each handPose call asked for. */
async function mount() {
  resetLookForTests();
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'desk-fast' });
  const seen = { paths: [] as string[], track: [] as Array<Record<string, unknown>>, desk: [] as Array<Record<string, unknown>>, lifts: [] as Array<Record<string, unknown>> };
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.paths.push(new URL(String(input), 'http://x').pathname);
    if (String(input).endsWith('/tai/native/invoke')) {
      const body = JSON.parse(String(init?.body ?? '{}'));
      if (body.module === 'handPose' && body.op === 'track') seen.track.push(body.args ?? {});
      if (body.module === 'handPose' && body.op === 'desk') seen.desk.push(body.args ?? {});
      if (body.module === 'objectLift') seen.lifts.push(body.args ?? {});
    }
    return L.fetcher(input, init);
  }) as typeof fetch);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  setDeskLabCamera(CAMERA);
  const asked: string[] = [];
  const tai: ReplicaTai = { unavailable: () => null, ask: text => { asked.push(text); } };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<DeskLab tai={tai} />)); await act(async () => { await refreshCameraList(); }); await settle(100);
  const q = (s: string) => host.querySelector(s);
  const click = async (el: Element | string | null) => {
    const e = (typeof el === 'string' ? q(el) : el) as HTMLElement | null;
    assert.ok(e, `there is ${typeof el === 'string' ? el : 'the element'} to press`);
    await act(async () => { e.click(); await new Promise(r => setTimeout(r, 0)); }); await settle();
  };
  /** Wait for a condition while React and the twin keep working. */
  const poll = async (f: () => boolean, label: string, ms = 10_000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await settle(25); } };
  const flow = () => q('[data-desk-flow]')?.getAttribute('data-desk-flow') ?? null;
  return { L, host, seen, asked, q, click, poll, flow,
    async close() { await act(async () => root.unmount()); host.remove(); setDeskLabCamera(null); setNativeTransportForTests(null); __setCameraListerForTests(null); saveCorners(CAMERA.id, null); await L.close(); } };
}
/** One click on the corner-marking layer at (x, y) of the stage as shown (the layer measures itself, 1000 × 600 here). */
async function markAt(D: Awaited<ReturnType<typeof mount>>, x: number, y: number) {
  const layer = D.q('[data-desk-marking]') as HTMLElement;
  assert.ok(layer, 'the marking layer is over the picture');
  layer.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600, x: 0, y: 0, toJSON() { return this; } }) as DOMRect;
  // The test DOM has no mouse events with coordinates: hand React's click handler what a click there carries.
  const props = (layer as unknown as Record<string, { onClick: (e: unknown) => void }>)[Object.keys(layer).find(k => k.startsWith('__reactProps$'))!]!;
  await act(async () => { props.onClick({ currentTarget: layer, target: layer, clientX: x * 1000, clientY: y * 600, button: 0 }); await new Promise(r => setTimeout(r, 0)); });
  await settle();
}

await provesAsync({ ...C, id: 'v6873.replicator.mark_the_corners_first', sourceRef: 'DeskLab Start without saved corners → DeskWatch calibrate (NEEDS_CORNERS) → Mark the corners → DeskObjectsLayer marking clicks → saveCorners + desk {do: corners} → the work area outlined' }, async () => {
  const D = await mount();
  try {
    saveCorners(CAMERA.id, null);
    assert.equal(D.q('[data-desk-privacy]')!.textContent, DESK_PRIVACY);
    await D.click('[data-desk-start]');
    await D.poll(() => D.seen.track.length > 0 && D.q('[data-desk-camera-state="on"]') !== null, 'the run starts');
    assert.equal(D.seen.track[0]!.desk, undefined, 'no work area: LocAI Senses runs no desk memory');
    assert.equal(D.flow(), 'calibrate'); assert.match(D.q('[data-desk-flow]')!.textContent!, /Mark your desk/);
    assert.equal(D.q('[data-desk-line]')!.textContent, NEEDS_CORNERS);
    const mark = D.q('[data-desk-mark]')!;
    assert.equal(mark.textContent, 'Mark the corners'); assert.equal((mark as HTMLButtonElement).disabled, false);
    assert.equal(D.q('[data-desk-area]'), null); assert.equal(D.q('[data-desk-tag]'), null);
    await D.click(mark);
    assert.equal(D.q('[data-desk-marking]')!.getAttribute('data-desk-marking'), '0');
    assert.match(D.q('[data-desk-marking]')!.textContent!, /nearest your left hand.*1 of 4/);
    // Near-left, near-right, far-right, far-left, as shown on the (mirrored) picture.
    await markAt(D, 0.12, 0.9); await markAt(D, 0.88, 0.9);
    assert.equal(D.q('[data-desk-marking]')!.getAttribute('data-desk-marking'), '2'); assert.match(D.q('[data-desk-marking]')!.textContent!, /far right corner.*3 of 4/);
    await markAt(D, 0.82, 0.12); await markAt(D, 0.18, 0.12);
    await D.poll(() => D.q('[data-desk-area]') !== null, 'the work area is outlined');
    assert.equal(D.q('[data-desk-marking]'), null);
    const saved = savedCorners(CAMERA.id) as DeskCorners;
    assert.ok(saved, 'saved for this camera');
    assert.ok(Math.abs(saved[0][0] - 0.88) < 0.01 && Math.abs(saved[0][1] - 0.9) < 0.01, `the picture is mirrored, so the first click is at x 0.88 of the frame: ${JSON.stringify(saved)}`);
    assert.deepEqual(D.seen.desk.at(-1)!.do, 'corners'); const sent = D.seen.desk.at(-1)!.corners as DeskCorners;
    assert.ok(sent.every((p, i) => Math.abs(p[0] - saved[i]![0]) < 1e-4 && Math.abs(p[1] - saved[i]![1]) < 1e-4), 'LocAI Senses was given the same corners');
    assert.match(D.q('[data-desk-area-note]')!.textContent!, /saved for this camera/);
    assert.equal(D.q('[data-desk-mark]')!.textContent, 'Recalibrate');
    assert.notEqual(D.flow(), 'calibrate'); assert.equal(D.q('[data-desk-line]'), null);
    await D.click('[data-desk-stop]');
    await D.poll(() => D.q('[data-desk-camera-state="off"]') !== null, 'camera off');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.replicator.objects_select_lift_shelf_enlarge_stop', sourceRef: 'DeskLab (saved corners) → track {desk.corners} → twin threeObjects → DeskWatch → DeskObjectsLayer tags → selectByTag → Lift → liftKnownObject {object} → ReplicaLayer; Select another → shelf; Enlarge → ReplicaPanel, no look; Stop' }, async () => {
  const D = await mount();
  try {
    assert.equal(saveCorners(CAMERA.id, FIX_CORNERS as DeskCorners), true);
    await D.click('[data-desk-start]');
    await D.poll(() => D.seen.track.length > 0, 'the run starts');
    assert.deepEqual((D.seen.track[0]!.desk as { corners: unknown }).corners, FIX_CORNERS, 'the saved work area goes to LocAI Senses with the run');
    assert.equal(D.seen.track[0]!.fps, 30);
    assert.ok(D.q('[data-desk-area]'), 'the work area is outlined');
    // The twin sets three things down, one after another; each gets an outline and a number.
    await D.poll(() => D.host.querySelectorAll('[data-desk-tag]').length === 3, 'three numbered objects', 15_000);
    const tags = () => [...D.host.querySelectorAll('[data-desk-tag]')];
    assert.deepEqual(tags().map(t => t.getAttribute('data-desk-tag')), ['1', '2', '3']);
    assert.equal(D.host.querySelectorAll('[data-desk-outline]').length, 3);
    await D.poll(() => /Watching · 3 objects/.test(D.q('[data-desk-flow]')?.textContent ?? ''), 'the chip counts them');
    assert.equal(D.flow(), 'watching');
    // Pressing a tag selects that object; Lift puts its copy on the stage.
    const tagButton = (n: number) => D.q(`[data-desk-tag="${n}"] button`) as HTMLButtonElement;
    assert.equal(tagButton(1).getAttribute('aria-pressed'), 'false');
    await D.click(tagButton(1));
    assert.equal(tagButton(1).getAttribute('aria-pressed'), 'true'); assert.equal(D.flow(), 'selected');
    assert.equal(D.host.querySelectorAll('[data-desk-lift]').length, 1);
    await D.click('[data-desk-lift]');
    await D.poll(() => D.q('[data-replica]') !== null, 'a copy on the stage');
    assert.equal(D.seen.lifts.length, 1); assert.equal(typeof D.seen.lifts[0]!.object, 'number', 'from the picture desk memory holds, by its id');
    assert.equal(D.flow(), 'copy'); assert.match(D.q('[data-desk-flow]')!.textContent!, /^Copy on stage/);
    assert.ok(tags().length === 3 && tags().every(t => (t.querySelector('button') as HTMLButtonElement).disabled), 'the tags are disabled while a copy is on the stage');
    assert.equal(D.q('[data-desk-lift]'), null);
    // Select another: the copy goes to the shelf and the desk is watched again.
    await D.click('[data-replica-select-another]');
    assert.equal(D.q('[data-replica]'), null); assert.equal(D.host.querySelectorAll('[data-replica-docked]').length, 1);
    assert.equal(D.flow(), 'watching'); assert.match(D.q('[data-desk-flow]')!.textContent!, /^Watching/);
    assert.ok(tags().every(t => !(t.querySelector('button') as HTMLButtonElement).disabled));
    // Enlarge another copy: the panel shows, and TAI is shown nothing.
    await D.click(tagButton(2)); await D.click('[data-desk-lift]');
    await D.poll(() => D.q('[data-replica]') !== null, 'the second copy');
    await D.click('[data-replica-enlarge]');
    assert.ok(D.q('[data-replica-panel]'), 'the enlarged panel'); assert.equal(D.q('[data-replica]')!.getAttribute('data-replica-expanded'), 'yes');
    assert.equal(D.flow(), 'enlarged'); assert.ok(D.q('[data-replica-ask="what"]') && D.q('[data-replica-ask="label"]'), 'Ty’s own two questions');
    await settle(100);
    assert.equal(D.seen.paths.some(p => p.endsWith('/tai/native/lift-look') || p.includes('/vision/')), false, 'no look was started');
    assert.deepEqual(D.asked, []); assert.equal(lookState().phase, 'idle');
    assert.equal(D.host.querySelectorAll('[data-desk-tag]').length, 0, 'while enlarged no tags or outlines');
    // Stop: the copies, the shelf, the objects and the chip all go.
    await D.click('[data-desk-stop]');
    await D.poll(() => D.q('[data-desk-camera-state="off"]') !== null, 'camera off');
    assert.equal(D.q('[data-replica]'), null); assert.equal(D.q('[data-replica-docked]'), null); assert.equal(D.q('[data-replica-panel]'), null);
    assert.equal(D.q('[data-desk-tag]'), null); assert.equal(D.q('[data-desk-outline]'), null); assert.equal(D.q('[data-desk-flow]'), null);
  } finally { await D.close(); }
});

// v6.8.8 D1R: capture is from the hand, before any copy exists. One control on the preview starts it (or the C key);
// from then until it ends nothing needs a click, a key or a scroll, and everything Ty reads is on the preview; its copy is
// made from the views and comes with its turntable; an ✕ on the preview (or Escape) discards a capture or lets the copy
// go. Under the preview only the chips remain.
await provesAsync({ ...C, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v6873.replicator.capture_from_the_hand_and_the_turntable_on_the_preview', sourceRef: 'ReplicaLayer: Capture what I’m holding (button, C) → the prompt, dots, the view kept last, why the last try kept nothing, ✕ / Escape → the copy made from the views → the turntable line, previous / next, the arrow keys, Turn over, ✕ / Escape; ReplicaPanel: the chips, no "See more of it"' }, async () => {
  const picture = (id: number): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(40 + id % 7, 32, id)); return { found: true, png, dataUri: pngDataUri(png), sha256: String(id).padStart(64, '0'), width: 40 + id % 7, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 0, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 0, warm: false, camera: 'external' }; };
  const asked: boolean[] = [], said: string[] = [];
  let clock = 1000, sense = 300000;
  const stage = new ReplicaStage({ lift: async id => picture(id), momentMs: 1, capture: async on => { asked.push(on); return on ? { object: ++sense } : { object: 0 }; }, say: text => { said.push(text); }, now: () => clock });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    // `preview`: what DeskStage's overlay holds (on the picture); `below`: what the Desk Lab puts under the preview
    await act(async () => root.render(<><div data-test-preview><ReplicaLayer stage={stage} /></div><div data-test-below><ReplicaPanel stage={stage} onSelectAnother={() => stage.dock()} /></div></>));
    const q = (sel: string) => host.querySelector(sel), click = async (sel: string) => { const b = q(sel) as HTMLButtonElement; assert.ok(b, sel); await act(async () => { b.click(); await new Promise(r => setTimeout(r, 0)); }); };
    const preview = host.querySelector('[data-test-preview]')!, below = host.querySelector('[data-test-below]')!;
    const img = () => (q('[data-replica] img') as HTMLImageElement).getAttribute('src');
    const line = () => preview.querySelector('[data-replica-turntable-line]')?.textContent ?? null;
    // (the test DOM has no KeyboardEvent: a keydown event carrying the same fields)
    const key = async (k: string, o: { metaKey?: boolean } = {}) => { await act(async () => { const e = new Event('keydown', { bubbles: true, cancelable: true }); Object.assign(e, { key: k, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, ...o }); window.dispatchEvent(e); await new Promise(r => setTimeout(r, 0)); }); };
    // Nothing on the page starts a capture (the C key and the button are gone); the frozen flow is reached through the stage API.
    const startCapture = async () => { await act(async () => { stage.startCapture('key'); await new Promise(r => setTimeout(r, 0)); }); };
    const CAPTURE_UI = '[data-replica-capture], [data-replica-capture-start], [data-replica-capture-prompt], [data-replica-capture-dots], [data-replica-capture-why], [data-replica-capture-kept], [data-replica-capture-discard], [data-replica-discard], [data-replica-turntable], [data-replica-view-next], [data-replica-view-previous], [data-replica-capture-next], [data-replica-capture-done]';
    const nothingBelow = (when: string) => { assert.equal(below.querySelector(CAPTURE_UI), null, `${when}: nothing about a capture or the turntable is rendered below the preview`); assert.ok(!/Hold it up|Raise it|Turn it|views? kept|View \d|See more/.test(below.textContent ?? ''), `${when}: ${below.textContent}`); };
    // No camera running: nothing is offered. The camera runs: one control, with nothing selected, lifted or enlarged.
    assert.equal(q('[data-replica-capture-start]'), null); await key('c'); assert.deepEqual(asked, []);
    await act(async () => { stage.runStarted('desk', null); });
    assert.equal(q('[data-replica-capture-start]'), null, 'no capture button: the hand capture starts with the C key'); assert.equal(q('[data-replica-capture-offer]'), null, 'no note: nothing is offered'); assert.equal(q('[data-replica]'), null);
    nothingBelow('watching');
    await key('c'); assert.deepEqual([q('[data-replica-capture]'), asked], [null, []], 'the C key does not start a capture while the camera runs');
    // A copy lifted by pointing keeps its one picture. Its line and an ✕ are on the preview; Flip mirrors it, with a short turn.
    await act(async () => { await stage.liftObject({ number: 3, pictureId: 1, box: { x: 0.4, y: 0.4, w: 0.1, h: 0.1 }, name: null }, 'button', { mirror: false }); });
    assert.equal(line(), 'One view'); assert.equal(q('[data-replica-view-next]'), null, 'one view: nothing to step through');
    assert.equal(preview.querySelector('.replica-turntable [data-replica-discard]')!.getAttribute('aria-label'), 'Let it go', 'an ✕ on the preview for the copy on the stage');
    const mirrored = () => q('[data-replica] img')!.getAttribute('data-replica-mirrored');
    assert.equal(q('[data-replica-flip]')!.textContent, 'Flip'); assert.equal(mirrored(), 'no'); assert.equal(q('.replica-face.is-flipping'), null, 'no turn on arrival');
    await click('[data-replica-flip]');
    assert.equal(mirrored(), 'yes'); assert.ok(q('[data-replica] img.is-mirrored'), 'drawn mirrored'); assert.ok(q('.replica-face.is-flipping'), 'with the turn');
    await click('[data-replica-flip]');
    assert.equal(mirrored(), 'no', 'and back');
    await click('[data-replica-enlarge]');
    assert.equal(q('[data-replica]')!.getAttribute('data-replica-expanded'), 'yes'); assert.ok(!/See more of it|Pick the object up/.test(host.textContent ?? ''), 'the old way in is gone, with its panel text');
    nothingBelow('enlarged');
    // The stage API starts it (the C key does not). The enlarged copy is shrunk out of the hand's way; the capture has the top of the preview.
    await startCapture();
    assert.deepEqual([asked, said], [[true], ['Hold it up to the camera.']], 'LocAI Senses is asked for a capture from the hand; the prompt is handed over to be spoken once');
    const cap = () => preview.querySelector('[data-replica-capture]')!, prompt = () => preview.querySelector('[data-replica-capture-prompt]')!.textContent, dots = () => preview.querySelector('[data-replica-capture-dots]')!.getAttribute('data-replica-capture-dots');
    const why = () => preview.querySelector('[data-replica-capture-why]')!, kept = () => preview.querySelector('[data-replica-capture-kept]') as HTMLImageElement | null;
    assert.deepEqual([cap().getAttribute('data-replica-capture'), cap().getAttribute('data-replica-capture-following'), q('[data-replica]')!.getAttribute('data-replica-expanded')], ['raise', 'no', 'no']);
    assert.match(preview.querySelector('[data-replica-capture-started]')!.textContent ?? '', /^Capture started · /, 'the preview says a capture has started');
    assert.deepEqual([prompt(), dots(), why().getAttribute('data-replica-capture-why'), kept()], ['Hold it up to the camera.', '0/1', '', null], 'the prompt, the dots (kept of wanted), no reason before a try, no view kept yet');
    assert.equal(preview.querySelector('[data-replica-capture-discard]')!.getAttribute('aria-label'), 'Discard this capture', 'an ✕ on the preview for a capture in progress');
    assert.equal(preview.querySelectorAll('.replica-capture .replica-dot').length, 1); assert.equal(preview.querySelector('[data-replica-turntable]'), null, 'the capture has the preview to itself');
    assert.equal(q('[data-replica]')!.getAttribute('data-replica-capturing'), 'yes'); assert.equal(q('[data-replica-capture-start]'), null);
    assert.equal(host.querySelector('[data-replica-capture-next], [data-replica-capture-done]'), null, 'no Next step, no Done: it advances by itself');
    nothingBelow('capturing');
    const S = sense, miss = async (reason: 'only-hand' | 'sliver' | 'blurry' | 'same-view', held = true) => { await act(async () => { stage.viewMissed({ object: S, side: 0, found: false, reason, held, following: true }); }); };
    const view = async (side: number) => { await act(async () => { await stage.addView({ object: S, side, found: true, held: true, following: true }); }); };
    const frame = async (ms: number, held?: { following: boolean; lost: number }) => { await act(async () => { clock += ms; stage.frame({ hands: [{ chirality: 'right', confidence: 0.9, joints: {} }], sourceWidth: 640, sourceHeight: 480, ...(held ? { held: { object: S, views: 0, ...held } } : {}) } as never, { armed: false, mirror: false, sensitivity: 0.5 }, clock); }); };
    await frame(100, { following: true, lost: 0 });
    assert.equal(prompt(), 'Raise it to the camera.', 'a hand is seen to hold something');
    await miss('only-hand'); assert.equal(why().textContent, 'I mostly saw your hand. Hold it by the edges.', 'a try that kept nothing says why, under the prompt');
    await miss('sliver'); assert.equal(why().textContent, 'Too small in the picture. Raise it to the camera.');
    await miss('blurry'); assert.equal(why().textContent, 'That one was blurred. Hold it still for a moment.');
    await miss('same-view'); assert.equal(why().textContent, 'That looks like the last view. Turn it a little more.');
    await frame(1100, { following: false, lost: 1 });
    assert.deepEqual([why().getAttribute('data-replica-capture-why'), why().textContent], ['hand-lost', 'I lost your hand. Bring it back into the picture.'], 'the followed hand left: said on the preview');
    await frame(300, { following: true, lost: 1 });
    await view(200001);
    assert.deepEqual([prompt(), dots(), why().getAttribute('data-replica-capture-why')], ['Turn it slowly, all the way round.', '0/8', ''], 'the first view kept is the front: the next prompt by itself, and the reason goes');
    assert.equal(kept()!.getAttribute('src'), picture(200001).dataUri, 'the view kept last shows small beside the dots');
    await view(200002); await view(200003);
    assert.equal(dots(), '2/8'); assert.equal(kept()!.getAttribute('src'), picture(200003).dataUri);
    assert.equal(preview.querySelectorAll('.replica-capture .replica-dot.is-filled').length, 2); assert.equal(preview.querySelectorAll('.replica-capture .replica-dot').length, 8);
    // no new view for CAPTURE_IDLE_MS: "turn it over", by itself
    await frame(CAPTURE_IDLE_MS);
    assert.deepEqual([prompt(), dots()], ['Turn it over.', '0/3']);
    await view(200004);
    assert.equal(dots(), '1/3'); assert.deepEqual(said, ['Hold it up to the camera.', 'Turn it slowly, all the way round.', 'Turn it over.'], 'each prompt once');
    assert.equal(q('[data-replica]')!.getAttribute('data-replica-side'), 'front', 'the copy that was on the stage is not touched: a lifted copy keeps its one picture');
    nothingBelow('turning it over');
    // He sets it down: three tries in a row find nothing held. The capture ends and its copy is made from the views.
    await miss('only-hand', false); await miss('only-hand', false); assert.ok(q('[data-replica-capture]'));
    await miss('only-hand', false);
    assert.deepEqual(asked, [true, false], 'LocAI Senses stops trying'); assert.equal(q('[data-replica-capture]'), null); assert.equal(q('[data-replica-capture-start]'), null, 'still no capture button');
    assert.equal(preview.querySelector('[data-replica-captured]')!.textContent, 'Captured · 4 views', 'the preview says what was captured');
    assert.deepEqual([line(), img(), q('[data-replica]')!.getAttribute('data-replica-views')], ['View 1 of 3 · 4 views in all', picture(200001).dataUri, '4'], 'the copy on the stage, its front the first view kept');
    assert.equal(preview.querySelectorAll('[data-replica-docked]').length, 1, 'the copy that was on the stage is on the shelf');
    nothingBelow('captured');
    // The turntable on the preview: previous / next, the arrow keys through every view, Turn over.
    assert.deepEqual([preview.querySelectorAll('.replica-turntable .replica-dot').length, preview.querySelectorAll('.replica-turntable .replica-dot.is-current').length], [3, 1], 'a dot a view, the one showing marked');
    assert.deepEqual([preview.querySelector('.replica-turntable [data-replica-view-next]')!.getAttribute('aria-label'), preview.querySelector('.replica-turntable [data-replica-view-previous]')!.getAttribute('aria-label')], ['Next view', 'Previous view']);
    await click('[data-replica-view-next]');
    assert.deepEqual([img(), line()], [picture(200002).dataUri, 'View 2 of 3 · 4 views in all']); assert.equal(preview.querySelector('[data-replica-captured]'), null, 'turned: the notice goes');
    await key('ArrowRight'); assert.equal(img(), picture(200003).dataUri, 'the right arrow key: the next view');
    await key('ArrowRight'); assert.deepEqual([img(), line(), q('[data-replica]')!.getAttribute('data-replica-side')], [picture(200004).dataUri, 'View 1 of 1 · turned over · 4 views in all', 'back'], 'and on into the turned-over set: every view without a gesture');
    await key('ArrowRight'); assert.equal(img(), picture(200001).dataUri, 'round to the front');
    await key('ArrowLeft'); assert.equal(img(), picture(200004).dataUri, 'the left arrow key: back again');
    await key('ArrowRight', { metaKey: true }); await key('ArrowDown');
    assert.equal(img(), picture(200004).dataUri, 'only the plain left and right arrow keys');
    assert.equal(preview.querySelector('[data-replica-turn-over]')!.textContent, 'Turn back'); assert.equal(q('[data-replica-flip]')!.textContent, 'Turn back');
    await click('[data-replica-turn-over]');
    assert.equal(preview.querySelector('[data-replica-turn-over]')!.textContent, 'Turn over'); assert.equal(q('[data-replica]')!.getAttribute('data-replica-side'), 'front');
    await click('[data-replica-view-previous]');
    assert.equal(img(), picture(200004).dataUri, 'Previous view: round the other way');
    // Enlarged: previous and next are on the copy itself.
    await click('[data-replica-enlarge]');
    assert.ok(q('[data-replica] [data-replica-view-next]') && q('[data-replica] [data-replica-view-previous]')); assert.equal(preview.querySelector('.replica-turntable [data-replica-view-next]'), null);
    assert.equal(host.querySelector('select'), null, 'no native dropdown');
    await click('[data-replica-shrink]');
    // Discard. Escape lets the copy on the stage go (the same as the ✕ and "Let it go").
    await key('Escape');
    assert.equal(q('[data-replica]'), null); assert.equal(preview.querySelector('[data-replica-turntable]'), null);
    // A capture started through the stage API; Escape discards it, keeping nothing, and the preview says so in one line.
    await key('c', { metaKey: true }); assert.equal(q('[data-replica-capture]'), null, 'not with a modifier');
    await startCapture();
    assert.ok(q('[data-replica-capture]')); await view(200010);
    await key('Escape');
    assert.deepEqual([q('[data-replica-capture]'), q('[data-replica]'), preview.querySelector('[data-replica-capture-note]')!.textContent], [null, null, 'Capture discarded. Nothing was kept.']);
    // The ✕ on a capture in progress does the same.
    await startCapture(); assert.equal(q('[data-replica-capture-note]'), null, 'the line goes when the next capture starts');
    await click('[data-replica-capture-discard]');
    assert.deepEqual([q('[data-replica-capture]'), asked], [null, [true, false, true, false, true, false]]);
    // A capture that kept nothing makes no copy, and the preview says why in one line.
    await startCapture();
    await act(async () => { stage.viewMissed({ object: sense, side: 0, found: false, reason: 'only-hand', held: false, following: false }); });
    await frame(30_000);
    assert.deepEqual([q('[data-replica-capture]'), q('[data-replica]'), preview.querySelector('[data-replica-capture-note]')!.textContent], [null, null, 'No copy was made: I never saw anything in your hand.']);
  } finally { await act(async () => root.unmount()); host.remove(); stage.clear(); }
});

await provesAsync({ ...C, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v6873.replicator.a_shelf_item_clicked_comes_back', sourceRef: 'ReplicaLayer shelf (slots from replicaShelf.ts) → click → ReplicaStage.undock: back on the stage clear of the shelf; with a copy out the two swap; the hand-hover highlight' }, async () => {
  const picture = (id: number): LiftResult => { const png = new Uint8Array(fixtureCutoutPng(40, 32, id)); return { found: true, png, dataUri: pngDataUri(png), sha256: String(id).padStart(64, '0'), width: 40, height: 32, bytes: png.length, box: { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, analyzeMs: 0, stillWidth: 1920, stillHeight: 1080, hands: 0, stillMs: 0, totalMs: 0, warm: true, camera: 'desk-memory' }; };
  const stage = new ReplicaStage({ lift: async id => picture(id), momentMs: 1 });
  stage.runStarted('desk', null);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const q = (sel: string) => host.querySelector(sel);
  const click = async (sel: string) => { const b = q(sel) as HTMLButtonElement; assert.ok(b, sel); assert.equal(b.disabled, false); await act(async () => { b.click(); }); };
  try {
    await act(async () => root.render(<><ReplicaLayer stage={stage} /><ReplicaPanel stage={stage} onSelectAnother={() => stage.dock()} /></>));
    // Docked at the right edge (where the shelf is drawn), as a hand releasing it there does.
    await act(async () => { await stage.liftObject({ number: 1, pictureId: 1, box: { x: 0.9, y: 0.4, w: 0.1, h: 0.1 }, name: null }, 'button', { mirror: false }); });
    const a = stage.state().stage!.id;
    await click('[data-replica-dock]');
    assert.equal(q('[data-replica]'), null);
    const item = q(`[data-replica-docked="${a}"]`) as HTMLElement;
    assert.ok(item && item.tagName === 'BUTTON', 'a button on the shelf');
    const slot = shelfSlot(0);
    assert.deepEqual([item.style.left, item.style.top, item.style.width], [`${Math.round(slot.x * 10000) / 100}%`, `${Math.round(slot.y * 10000) / 100}%`, `${Math.round(slot.w * 10000) / 100}%`], 'placed from the shared shelf geometry');
    await click(`[data-replica-docked="${a}"]`);
    assert.equal(q('[data-replica]')!.getAttribute('data-replica'), a, 'clicked: it is back on the stage'); assert.equal(q('[data-replica-shelf]'), null);
    const left = parseFloat((q('[data-replica]') as HTMLElement).style.left) / 100;
    assert.ok(left + replicaWidth(stage.state().stage!, false) / 2 < SHELF.left, `clear of the shelf, not under it (${left})`);
    // The swap: a copy is out, and another is clicked on the shelf.
    await click('[data-replica-dock]');
    await act(async () => { await stage.liftObject({ number: 2, pictureId: 2, box: { x: 0.3, y: 0.3, w: 0.1, h: 0.1 }, name: null }, 'button', { mirror: false }); });
    const b = stage.state().stage!.id;
    await click(`[data-replica-docked="${a}"]`);
    assert.equal(q('[data-replica]')!.getAttribute('data-replica'), a); assert.deepEqual([...host.querySelectorAll('[data-replica-docked]')].map(e => e.getAttribute('data-replica-docked')), [b], 'the one that was out took its place');
    // A full shelf still gives one back.
    for (const n of [3, 4]) await act(async () => { await stage.liftObject({ number: n, pictureId: n, box: { x: 0.3, y: 0.3, w: 0.1, h: 0.1 }, name: null }, 'button', { mirror: false }); });
    assert.equal(host.querySelectorAll('[data-replica-docked]').length, 3);
    await click(`[data-replica-docked="${b}"]`);
    assert.equal(stage.state().stage!.id, b, 'a full shelf: still swaps'); assert.equal(host.querySelectorAll('[data-replica-docked]').length, 3);
    // An open hand resting on a shelf item highlights it (the stage says which).
    const target = stage.state().shelf[1]!.id, s1 = shelfSlot(1), A = 16 / 9;
    /** An open hand, palm centre at (x, y), fingers up the picture (as in v6873-replica-gestures.ts). */
    const openHand = (x: number, y: number): TrackedHand => {
      const at = (dx: number, dy: number): [number, number, number] => [x + dx, y + dy + 0.12, 0.95];
      const joints: TrackedHand['joints'] = { wrist: at(0, 0), thumbCMC: at(-0.05, -0.05), thumbMP: at(-0.09, -0.1), thumbIP: at(-0.12, -0.14), thumbTip: at(-0.15, -0.18) };
      (['index', 'middle', 'ring', 'little'] as const).forEach((f, i) => { const px = (i - 1.5) * 0.035; joints[`${f}MCP`] = at(px, -0.15); joints[`${f}PIP`] = at(px, -0.24); joints[`${f}DIP`] = at(px, -0.31); joints[`${f}Tip`] = at(px, -0.37); });
      return { chirality: 'right', confidence: 0.95, joints };
    };
    let now = 50_000;
    await act(async () => { for (let i = 1; i <= 5; i++) { now += 50; stage.frame({ seq: i, hands: [openHand(s1.x + s1.w / 2, s1.y + s1.h / 2)], receivedAt: now }, { armed: true, mirror: false, sensitivity: 0.5, aspect: A }, now); } });
    assert.equal(q('[data-replica-shelf-hover="yes"]')!.getAttribute('data-replica-docked'), target, 'an open hand resting on it highlights it');
    assert.ok(q(`[data-replica-docked="${target}"]`)!.classList.contains('is-hovered'));
  } finally { await act(async () => root.unmount()); host.remove(); stage.clear(); }
});

finishEvidenceSuite('v6.8.7.3 Desk Lab rework — the Desk Lab’s states: mark the corners, numbered objects, select, lift, shelf, enlarge, stop');
