// v6.8.7.3 D7 (Gate 5) — the replicator mounted in the production Desk Lab, with synthetic streamed hand joints and a
// stand-in LocAI Senses at the launcher transport: the Expand gesture lifts a copy onto the stage's overlay; pinch and
// drag moves it; Expand with nothing in hand enlarges it, and only then is a cut-out sent down the look path ("TAI is
// looking at this object."), once; his answer, the name and the callouts appear with it; Collapse shrinks it and Stop
// clears the stage. Also the close-up camera (one Select, warm standby, an inset only when needed, released on Stop),
// the privacy copy and the slot where keeping objects mounts its button. $0, no camera, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeskLab, DESK_PRIVACY, setDeskCloseUp } from '../../src/components/DeskLab';
import { Button } from '../../src/components/ui';
import { fixtureCutoutPng } from '../../scripts/tai-native/fixture-senses.mjs';
import { setDeskLabCamera, type DeskFrame, type TrackedHand } from '../../src/utils/tai/senses/deskLab';
import { __setCameraListerForTests, refreshCameraList } from '../../src/utils/tai/senses/cameraList';
import { setNativeTransportForTests, nativeInvoke } from '../../src/utils/tai/nativeClient';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { finishLook, lookProgress, lookState, resetLookForTests, takeLook } from '../../src/utils/tai/senses/look';
import { FIRST_QUESTION, LOOKING_LINE, NOTHING_IN_HAND, type ReplicaTai } from '../../src/utils/tai/senses/replicaStage';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-callsite', 'production-behavior'] as const };
type Shape = 'cup' | 'fist' | 'pinch';
function hand(shape: Shape, x = 0.5, chirality: TrackedHand['chirality'] = 'right'): TrackedHand {
  const joints: TrackedHand['joints'] = { wrist: [x, 0.8, 0.95] };
  for (const [i, f] of (['index', 'middle', 'ring', 'little'] as const).entries()) {
    const px = x - 0.045 + i * 0.03, up = shape === 'cup' || (shape === 'pinch' && i === 0);
    joints[`${f}MCP`] = [px, 0.65, 0.95]; joints[`${f}PIP`] = [px, up ? 0.56 : 0.64, 0.95];
    joints[`${f}DIP`] = [px, up ? 0.49 : 0.69, 0.95]; joints[`${f}Tip`] = [px, up ? (shape === 'cup' ? 0.57 : 0.43) : 0.72, 0.95];
  }
  joints.thumbCMC = [x - 0.05, 0.75, 0.95]; joints.thumbMP = [x - 0.09, 0.7, 0.95]; joints.thumbIP = [x - 0.12, 0.66, 0.95];
  joints.thumbTip = shape === 'pinch' ? [x - 0.05, 0.44, 0.95] : [x - 0.15, 0.62, 0.95];
  return { chirality, confidence: 0.95, joints };
}
const frame = (at: number, hands: TrackedHand[], seq: number): DeskFrame => ({ seq, hands, w: 640, h: 480, sourceWidth: 640, sourceHeight: 480, analyzeMs: 10, captureToSendMs: 20, cpuPercent: 15, sentAt: at - 5, receivedAt: at });
const realNow = Date.now;

/** The Desk Lab on a stand-in launcher: a joints stream the test writes to, and LocAI Senses' lift answered here. */
async function mount(o: { closeUp?: boolean } = {}) {
  resetLookForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const seen = { spots: 0, aims: [] as Array<string | null>, lift: [] as string[], standby: [] as string[], release: 0, liftLook: 0, confirm: 0, discard: 0, grants: 0 };
  const world = { held: true, made: 0 };
  let stream: ReadableStreamDefaultController<Uint8Array> | null = null, seq = 0, clock = realNow();
  const encoder = new TextEncoder(), line = (o: unknown) => new Response(JSON.stringify(o) + '\n');
  setNativeTransportForTests((async (url, init) => {
    const path = new URL(String(url), 'http://x').pathname, body = JSON.parse(String(init?.body ?? '{}'));
    if (path.endsWith('/consent/grant')) { seen.grants++; return Response.json({ ok: true, consentRef: `grant-${seen.grants}` }); }
    if (path.endsWith('/tai/native/lift-look')) { seen.liftLook++; return Response.json({ imageRef: `img-${seen.liftLook}`, expiresAt: realNow() + 120_000, sha256: body.sha256, fixture: true }); }
    if (path.endsWith('/vision/confirm')) { seen.confirm++; return Response.json({ ok: true, confirmed: true }); }
    if (path.endsWith('/vision/discard')) { seen.discard++; return Response.json({ ok: true, discarded: true }); }
    if (!path.endsWith('/invoke')) return Response.json({ error: 'not here' }, { status: 404 });
    if (body.module === 'objectLift') {
      if (body.op === 'standby') { seen.standby.push(body.args.deviceId); return line({ t: 'result', result: { standby: true, already: false }, receipt: {} }); }
      if (body.op === 'release') { seen.release++; return line({ t: 'result', result: { released: true }, receipt: {} }); }
      // The border (boxOnly) makes no picture: it is not a lift.
      if (body.args.boxOnly === true) { seen.spots++; return line({ t: 'result', result: world.held ? { found: true, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 } } : { found: false, reason: 'no-object-near-hand' }, receipt: {} }); }
      seen.lift.push(body.args.deviceId); seen.aims.push(body.args.mode ?? null);
      const facts = { stillWidth: 1920, stillHeight: 1080, hands: 1, stillMs: 40, totalMs: 80, warm: false, camera: body.args.deviceId === 'phone' ? 'continuity' : 'external' };
      if (!world.held) return line({ t: 'result', result: { found: false, reason: 'no-object-near-hand', ...facts }, receipt: {} });
      const png = fixtureCutoutPng(48, 32, ++world.made);
      return line({ t: 'result', result: { found: true, cutout: png.toString('base64'), sha256: createHash('sha256').update(png).digest('hex'), width: 48, height: 32, bytes: png.length, box: { x: 0.1, y: 0.3, w: 0.2, h: 0.2 }, analyzeMs: 30, ...facts }, receipt: {} });
    }
    return new Response(new ReadableStream<Uint8Array>({ start(c) { stream = c; init?.signal?.addEventListener('abort', () => { c.enqueue(encoder.encode(JSON.stringify({ t: 'result', result: { stopped: 'stopped' } }) + '\n')); c.close(); }, { once: true }); } }));
  }) as typeof fetch);
  __setCameraListerForTests(async () => [{ id: 'desk', label: 'Desk webcam (fixture)', kind: 'external' }, { id: 'phone', label: 'Ty’s iPhone Camera', kind: 'continuity' }]);
  setDeskLabCamera({ id: 'desk', label: 'Desk webcam (fixture)' }); setDeskCloseUp(o.closeUp ? { id: 'phone', label: 'Ty’s iPhone Camera' } : null);
  const asked: string[] = []; let answer: (() => void) | null = null;
  // The conversation's own turn, held until the test lets TAI answer: it takes the armed look as the Qwen responder does.
  const tai: ReplicaTai = { unavailable: () => null, ask: text => { asked.push(text); answer = () => { const look = takeLook(text); assert.ok(look, 'the turn finds the look armed for exactly this question'); lookProgress('examining', look.operationId); finishLook('answered', { source: 'camera', outcome: 'answered', discarded: true } as never, null, { answer: 'This is a guitar capo. It clamps across the strings. Parts: a spring, a rubber pad and a lever.', operationId: look.operationId }); }; } };
  const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const send = async (hands: TrackedHand[]) => { clock += 100; Date.now = () => clock; await act(async () => { stream!.enqueue(encoder.encode(JSON.stringify({ t: 'stream', chunk: frame(clock, hands, ++seq) }) + '\n')); await new Promise(r => setTimeout(r, 0)); }); };
  const click = async (selector: string) => { await act(async () => { (host.querySelector(selector) as HTMLElement).click(); await new Promise(r => setTimeout(r, 0)); }); await settle(); };
  const rest = async () => { for (let i = 0; i < 14; i++) await send([hand('fist')]); };
  const expandGesture = async () => { for (let i = 0; i < 8; i++) await send([hand('cup', 0.37 - i * 0.02), hand('cup', 0.63 + i * 0.02, 'left')]); await settle(); };
  const collapseGesture = async () => { for (let i = 0; i < 10; i++) await send([hand('cup', 0.23 + i * 0.015), hand('cup', 0.77 - i * 0.015, 'left')]); await settle(); };
  await refreshCameraList();
  await act(async () => root.render(<DeskLab tai={tai} keepSlot={() => <Button size="sm" data-test-keep>Keep</Button>} />)); await settle();
  return { host, seen, world, asked, letTaiAnswer: async () => { await act(async () => { answer?.(); answer = null; await new Promise(r => setTimeout(r, 0)); }); await settle(); }, settle, send, click, rest, expandGesture, collapseGesture,
    async close() { await act(async () => root.unmount()); host.remove(); Date.now = realNow; setNativeTransportForTests(null); } };
}

await provesAsync({ ...C, id: 'v6873.replicator.lift_handle_and_look_only_on_expand', sourceRef: 'DeskLab → DeskSession (expand gesture, frames) → ReplicaStage → objectLift client → DeskStage overlay (ReplicaLayer); enlarge → /tai/native/lift-look → look.ts → the conversation turn' }, async () => {
  const D = await mount();
  try {
    const { host, seen } = D;
    assert.equal(host.querySelector('[data-desk-privacy]')!.textContent, DESK_PRIVACY);
    assert.match(DESK_PRIVACY, /aren’t saved.*only when you enlarge an object.*Nothing is kept unless you say/);
    await D.click('[data-desk-start]');
    assert.equal(host.querySelector('[data-replica]'), null);
    // Frame something on the desk with both hands and hold still: a border appears around what LocAI Senses finds between
    // them (no picture is made). Widening the hands (Expand) then lifts a copy onto the stage's overlay; the view itself
    // is not enlarged.
    for (let i = 0; i < 8; i++) await D.send([hand('cup', 0.37), hand('cup', 0.63, 'left')]);
    await D.settle();
    assert.ok(host.querySelector('[data-desk-overlay] [data-replica-spot="framed"]'), 'the border around what is framed'); assert.deepEqual(seen.lift, []);
    await D.expandGesture();
    const overlay = host.querySelector('[data-desk-stage] [data-desk-overlay]')!;
    const copy = overlay.querySelector('[data-replica]') as HTMLElement;
    assert.ok(copy, 'the copy is on the stage’s overlay layer'); assert.deepEqual(seen.lift, ['desk']); assert.deepEqual(seen.aims, ['framed'], 'LocAI Senses is told to look between the two hands');
    assert.match(copy.querySelector('img')!.getAttribute('src')!, /^data:image\/png;base64,/);
    assert.ok(overlay.querySelector('[data-replica-scan]'), 'the scan line is over the object while it lifts'); assert.ok(copy.classList.contains('is-arriving'));
    assert.equal(copy.getAttribute('data-replica-expanded'), 'no'); assert.equal(document.querySelector('[data-desk-expanded]'), null);
    // A hand that grips and stays still gets a border around what LocAI Senses finds there (no picture made, nothing lifted).
    await D.settle(1500); await D.rest(); await D.settle();   // the lift's own moment (the scan line) ends first
    assert.ok(seen.spots >= 1); assert.ok(overlay.querySelector('[data-replica-spot="held"]'), 'the border is on the picture'); assert.deepEqual(seen.lift, ['desk']);
    // Pinch the copy and drag: it moves (mirrored by default: raw x falling is rightward on the picture). The copy is at
    // 80% across as shown, so the pinch starts at raw x 0.25. A pinch elsewhere is not about the copy.
    const left0 = parseFloat((host.querySelector('[data-replica]') as HTMLElement).style.left);
    for (let i = 0; i < 9; i++) await D.send([hand('pinch', 0.75 - i * 0.02)]);
    assert.equal(parseFloat((host.querySelector('[data-replica]') as HTMLElement).style.left), left0, 'a pinch away from the copy does not move it');
    await D.rest();
    for (let i = 0; i < 9; i++) await D.send([hand('pinch', 0.31 - i * 0.02)]);
    const left1 = parseFloat((host.querySelector('[data-replica]') as HTMLElement).style.left);
    assert.ok(left1 > left0 + 10, `the copy follows the pinch (${left0}% → ${left1}%)`);
    await D.rest();
    // Turn the object over and lift again (the button; raising it does the same): the other side, and Flip appears.
    await D.click('[data-replica-lift]');
    assert.equal(host.querySelectorAll('[data-replica]').length, 1); assert.equal(host.querySelector('[data-replica]')!.getAttribute('data-replica-side'), 'back');
    await D.click('[data-replica-flip]'); assert.equal(host.querySelector('[data-replica]')!.getAttribute('data-replica-side'), 'front');
    // Up to here TAI has been shown nothing: no look route, no confirmation, no turn.
    assert.equal(seen.liftLook, 0); assert.equal(seen.confirm, 0); assert.deepEqual(D.asked, []); assert.equal(lookState().phase, 'idle');
    assert.equal(host.querySelector('[data-replica-looking]'), null); assert.equal(host.querySelector('[data-replica-panel]'), null);
    // Expand with nothing in hand enlarges the copy: the consent moment. One look, said on screen.
    await D.rest(); D.world.held = false;
    await D.expandGesture();
    assert.equal(host.querySelector('[data-replica]')!.getAttribute('data-replica-expanded'), 'yes');
    assert.equal(document.querySelector('[data-desk-expanded]'), null, 'the copy is enlarged, not the camera view');
    assert.equal(seen.liftLook, 1); assert.equal(seen.confirm, 1); assert.deepEqual(D.asked, [FIRST_QUESTION]);
    assert.equal(host.querySelector('[data-replica-looking]')!.textContent, LOOKING_LINE); assert.equal(LOOKING_LINE, 'TAI is looking at this object.');
    await D.letTaiAnswer();
    const panel = host.querySelector('[data-replica-panel]')!;
    assert.ok(panel.classList.contains('ui-surface'), 'his analysis sits in a shared Surface beside the copy');
    assert.equal(panel.querySelector('.ui-surface-title')!.textContent, 'guitar capo'); assert.match(panel.querySelector('[data-replica-notes]')!.textContent!, /clamps across the strings/);
    assert.deepEqual([...host.querySelectorAll('[data-replica] [data-replica-callout]')].map(b => b.textContent), ['spring', 'rubber pad', 'lever'], 'the parts he names are pinned to the copy');
    assert.ok([...host.querySelectorAll('[data-replica-callout]')].every(b => b.classList.contains('ui-button')));
    assert.ok(host.querySelector('[data-replica-controls] [data-replica-keep-slot] [data-test-keep]'), 'the slot where keeping mounts its button, beside the copy’s own buttons');
    assert.ok(panel.querySelector('[data-replica-ask="what"]') && panel.querySelector('[data-replica-ask="label"]'));
    // A callout: TAI says more about it, with one more look.
    const looks = seen.liftLook;
    await D.settle(1400); await D.click('[data-replica-callout]');
    assert.equal(D.asked.at(-1), 'Tell me more about the spring on this object.'); assert.ok(seen.liftLook > looks);
    await D.letTaiAnswer();
    // Collapse shrinks it; Stop clears the stage.
    await D.rest(); await D.collapseGesture();
    assert.equal(host.querySelector('[data-replica]')!.getAttribute('data-replica-expanded'), 'no'); assert.equal(host.querySelector('[data-replica-panel]'), null);
    const after = seen.liftLook; await D.settle(1400); assert.equal(seen.liftLook, after, 'shrunk: nothing more is shown to TAI');
    assert.notEqual(lookState().phase, 'armed');
    await D.click('[data-desk-stop]');
    assert.equal(host.querySelector('[data-replica]'), null, 'copies vanish when the run ends');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.replicator.close_up_camera_and_nothing_in_hand', sourceRef: 'DeskLab Close-ups Select → ReplicaStage.runStarted (standby) → lift from the iPhone → inset only during the lift → release on Stop; nothing in hand is said' }, async () => {
  const D = await mount({ closeUp: true });
  try {
    const { host, seen } = D;
    const select = host.querySelector('[data-desk-close-up]')!;
    assert.ok(select.classList.contains('ui-select'), 'one shared Select'); assert.match(select.textContent!, /iPhone/);
    await act(async () => { (select.querySelector('button') as HTMLElement).click(); });
    assert.deepEqual([...select.querySelectorAll('[role="option"]')].map(o => o.textContent!.replace(/Ty’s iPhone Camera/, '').trim()), ['Desk webcam', 'iPhone']);
    await act(async () => { (select.querySelector('button') as HTMLElement).click(); });
    await D.click('[data-desk-start]'); await D.send([hand('fist')]); await D.settle(60);
    assert.deepEqual(seen.standby, ['phone'], 'the iPhone is held ready once the run is tracking');
    assert.equal(host.querySelector('[data-replica-inset]'), null, 'and shows no picture while it waits');
    await D.click('[data-replica-lift]');
    assert.deepEqual(seen.lift, ['phone'], 'the still comes from the iPhone');
    assert.match(host.querySelector('[data-replica-inset]')!.textContent!, /iPhone/); assert.ok(host.querySelector('[data-replica-inset] img'));
    await D.settle(1500); assert.equal(host.querySelector('[data-replica-inset]'), null, 'the inset goes once the lift is over');
    // Nothing in hand on either camera: said in one line; the copy on the stage is enlarged instead (no new copy).
    await D.click('[data-replica-dismiss]'); D.world.held = false;
    await D.click('[data-replica-lift]');
    assert.deepEqual(seen.lift.slice(-2), ['phone', 'desk'], 'the desk webcam is tried when the iPhone finds nothing');
    assert.equal(host.querySelector('[data-replica-line]')!.textContent, `${NOTHING_IN_HAND}.`); assert.equal(host.querySelector('[data-replica]'), null);
    assert.equal(seen.liftLook, 0);
    await D.click('[data-desk-stop]'); await D.settle(60);
    assert.ok(seen.release >= 1, 'Stop releases the close-up camera');
  } finally { await D.close(); }
});

await provesAsync({ ...C, id: 'v6873.replicator.through_the_real_launcher_and_twin', sourceRef: 'DeskLab → the launcher\'s real routes (grants, handPose.track, objectLift standby/lift/release) → the fixture LocAI Senses twin' }, async () => {
  resetLookForTests(); Date.now = realNow;
  const L = await ttsLauncher('all-downloaded', { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'iphone-continuity' });
  const lifts: string[] = [];
  setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/tai/native/invoke')) { const b = JSON.parse(String(init?.body ?? '{}')); if (b.module === 'objectLift') lifts.push(`${b.op}:${b.args?.deviceId ?? ''}`); }
    return L.fetcher(input, init);
  }) as typeof fetch);
  __setCameraListerForTests(async () => (await nativeInvoke<{ cameras: Array<{ id: string; label: string; kind: string }> }>('senses', 'imageSource', 'cameras', {})).result.cameras);
  setDeskLabCamera({ id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)' }); setDeskCloseUp({ id: 'fixture-continuity', label: 'Ty’s iPhone Camera (fixture)' });
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const standby = async () => { await L.services.tai!.native.supervisor.refreshCapabilities('senses'); return (L.services.tai!.native.supervisor.status().apps.senses.manifest.find((m: { id: string }) => m.id === 'objectLift') as { standby: string }).standby; };
  try {
    await act(async () => root.render(<DeskLab />)); await act(async () => { await refreshCameraList(); }); await settle(200);
    await act(async () => { (host.querySelector('[data-desk-start]') as HTMLElement).click(); });
    await until(() => lifts.includes('standby:fixture-continuity'), 'the close-up camera is asked to stand by once joints stream'); await settle(200);
    assert.equal(await standby(), 'fixture-continuity', 'the twin holds the iPhone warm');
    assert.equal(host.querySelector('[data-replica-line]'), null, 'and nothing claims it is not connected');
    await act(async () => { (host.querySelector('[data-replica-lift]') as HTMLElement).click(); });
    await until(() => !!host.querySelector('[data-desk-overlay] [data-replica] img'), 'a copy from the twin is on the stage'); await settle();
    assert.ok(lifts.includes('lift:fixture-continuity')); assert.match(host.querySelector('[data-replica] img')!.getAttribute('src')!, /^data:image\/png;base64,/);
    assert.match(host.querySelector('[data-replica-inset]')?.textContent ?? '', /iPhone/);
    await act(async () => { (host.querySelector('[data-desk-stop]') as HTMLElement).click(); });
    await until(() => !host.querySelector('[data-replica]'), 'Stop clears the stage'); await settle(300);
    assert.equal(await standby(), '', 'and the iPhone is released');
  } finally { await act(async () => root.unmount()); host.remove(); setNativeTransportForTests(null); await L.close(); }
});

finishEvidenceSuite('v6.8.7.3 D7 — the replicator mounted on the Desk Lab stage: lift, handle, look only on expand, the close-up camera');
