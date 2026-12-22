// v6.8.5.1 Gate C (#59) — Vision Evidence and TAI's Event Horizon vision states, mounted in the real Test Lab page.
// The owner opens Vision Evidence (nothing is read before that), sees why a look is unavailable, runs the vision
// readiness check, takes ONE camera still, inspects the exact frame, confirms it, and TAI answers through the real
// session controller, local text adapter and Qwen responder. The ring's vision stage follows each real step; the answer,
// provenance and grading appear in Vision Evidence; the transcript and the acceptance report carry scalars, never
// pixels. Leaving Test Lab discards an unsent capture. Launcher answers are scripted (their real behaviour is proven in
// tests/live-session/tai-qwen-vision.ts). No WebGL pixels, camera, MLX inference or Mac layout is claimed.
import '../support/setup';
import { setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { HZ_FRAG } from '../../src/components/tai/horizon/horizonShader';
import { lookState } from '../../src/utils/tai/senses/look';
import { lookPreferredTarget } from '../../src/utils/tai/senses/lookDirect';
import { acceptanceSnapshot } from '../../src/utils/tai/acceptanceStore';
import { taiHistoryIndex, loadTaiTranscript } from '../../src/utils/tai/transcriptStore';
import { taiTranscriptJson, taiTranscriptMarkdown } from '../../src/utils/tai/transcriptExport';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { nativeOperationProblem } from '../../scripts/tai-native/native-operations.mjs';
import { speechStandIn } from '../support/launcherSpeechStandIn';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domStartBlocked = (el: Element | null) => !el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';

const jpeg = readFileSync('scripts/tai-native/fixture-look/camera.jpg');
const preview = `data:image/jpeg;base64,${jpeg.toString('base64')}`, sha256 = createHash('sha256').update(jpeg).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'c'.repeat(64) };
const calls: Array<{ path: string; method: string; body?: Record<string, any> }> = [];
let qwenState = 'stopped', captures = 0, held: string | null = null;
let delayedCapture: Promise<void> | null = null;
const stages: string[] = [];
const voice = speechStandIn();   // v6.8.8.9 s3 (0.4): the spoken start's LocAI Voice, its commands from the real gate (native-operations.mjs)
horizon.publish({});   // the bus exists before Test Lab mounts
const ndjson = (lines: object[]) => new Response(lines.map(l => JSON.stringify(l) + '\n').join(''), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/'), `no provider endpoint: ${url}`);
  const path = url.replace(/^\/launcher/, '').split('?')[0], method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, method, body });
  const spoken = voice.handle(path, init); if (spoken) return spoken;
  if (path === '/tai/local/status') return Response.json({ state: qwenState, configured: { pythonExists: true, modelExists: true }, health: qwenState === 'ready' ? { identity } : null,
    vision: { check: null, limits: { protocol: 'locai-qwen-image/1', perRequest: 1, formats: ['jpeg', 'png'], sources: ['camera', 'screen'], maxBytes: 6291456, maxPixels: 1003520 }, pending: null, lastDiscard: null } });
  if (path === '/tai/local/launch') { qwenState = 'ready'; return Response.json({ ok: true, starting: true }, { status: 202 }); }
  if (path === '/tai/local/vision-check') return Response.json({ passed: true, cases: [{ id: 'shapes', answer: 'circle=red, square=blue', passed: true, ms: 900, imageTokens: 192 }, { id: 'blank-control', answer: 'No', passed: true, ms: 700, imageTokens: 192 }], mlxPeakMemoryGb: 3.9, fixture: false, at: Date.now(), ms: 1650 });
  if (path === '/tai/native/consent/grant') return Response.json({ ok: true, consentRef: `consent-${body.capability}-0001`, expiresAt: Date.now() + 120_000 });
  if (path === '/tai/native/invoke') assert.equal(nativeOperationProblem(body.module, body.op), null, `the real gate refuses ${body.module}.${body.op}`);   // rule 22
  if (path === '/tai/native/invoke' && body.op === 'cameras') return ndjson([{ t: 'result', result: { cameras: [{ id: 'cam-1', label: 'Studio Display Camera', kind: 'external' }], permission: 'granted', taiCameraUse: false }, receipt: { callId: 'c1', module: 'imageSource', op: 'cameras', resultClass: 'ok', ms: 2 } }]);
  if (path === '/tai/native/invoke' && body.op === 'targets') return ndjson([{ t: 'result', result: { targets: [{ id: 'window-1', label: 'LocAI window', kind: 'window' }], permission: 'granted' }, receipt: { callId: 'screen-1', module: 'screen', op: 'targets', resultClass: 'ok', ms: 2 } }]);
  if (path === '/tai/native/look') { if (delayedCapture) await delayedCapture; captures++; held = `img-${String(captures).padStart(18, '0')}`; return Response.json({ imageRef: held, expiresAt: Date.now() + 120_000, sha256, preview, source: 'camera', width: 320, height: 240, bytes: jpeg.length, captureMs: 41, cameraStopped: true, meanLuminance: 120, luminanceSpread: 40, kept: false, fixture: false }); }
  if (path === '/tai/local/vision/confirm') { assert.equal(body.imageRef, held); assert.equal(body.sha256, sha256, 'the page confirmed the hash of the frame it showed'); return Response.json({ ok: true, confirmed: true, expiresAt: Date.now() + 100_000 }); }
  if (path === '/tai/local/vision/discard') { const was = body.imageRef === held; held = null; return Response.json({ ok: true, discarded: was }); }
  if (path === '/tai/local/generate') {
    const id = body.requestId, image = body.image;
    stages.push(`generate:${horizon.state.visionStage}`);
    return ndjson([{ type: 'started', requestId: id, identity },
      { type: 'context', requestId: id, promptTokens: 300, ...(image ? { modality: 'image', image: { source: 'camera', format: 'jpeg', bytes: jpeg.length, sourceWidth: 320, sourceHeight: 240, width: 320, height: 240, tokens: 80, meanLuminance: 120, luminanceSpread: 40, prepMs: 4, memoryBudget: { activeGb: 3.2, ceilingGb: 11.2, headroomGb: 1.5, physicalGb: 16 } } } : {}) },
      { type: 'text', requestId: id, text: image ? 'You appear to be holding a red mug; I am fairly sure.' : 'Hello.' },
      { type: 'metrics', requestId: id, outputTokens: 12, ...(image ? { imageDiscarded: true } : {}) },
      { type: 'completed', requestId: id, metrics: { completionMs: 1200 } }]);
  }
  // Trigger notices are queried on every turn; an empty real-shaped response lets the look reach its responder.
  if (path === '/tai/triggers/notices') return Response.json({ notices: [] });
  if (path.startsWith('/tai/memory/')) return Response.json({ error: 'not in this test' }, { status: 503 });
  if (path.startsWith('/tai/telemetry/')) return Response.json({ ok: true });
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: { voice: { hello: null }, senses: { hello: null } } });
  return Response.json({ ok: true });
}) as typeof fetch;
const visionCalls = () => calls.filter(c => /\/tai\/local\/(vision|status)|\/tai\/native\/(look|consent\/grant|invoke)/.test(c.path));

Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null | undefined, what = 'element to click') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const byText = (root: ParentNode, text: RegExp, sel = 'button') => [...root.querySelectorAll(sel)].find(b => text.test(b.textContent ?? '')) as HTMLElement | undefined;
const until = async (test: () => boolean, label: string) => { for (let i = 0; i < 100 && !test(); i++) await settle(20); assert.ok(test(), `${label}; phase=${lookState().phase}; detail=${lookState().detail}; calls=${calls.slice(-6).map(c => c.path).join(',')}; text=${document.querySelector('.taui-conversation')?.textContent?.slice(-1800)}`); };

await provesAsync({ claim: ['v6851.vision_evidence', 'v6851.owner_preview', 'v6851.vision_states'], id: 'v6851.c.one_camera_look_inspected_confirmed_answered_and_graded', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab → TaiCompanion stage → TaiVisionEvidence (captureLook → showCapture → confirmLook) → controller.say → local text adapter → Qwen responder; horizon visionStage; Acceptance store' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host); let isActive = true; let view: string | undefined;   // v6.8.8.3 Gate B: the app's route (TIA's sidebar) gives TestLab its view
  const page = () => <><BannerSlot /><TestLab view={view} active={isActive} settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>;
  try {
    await act(async () => root.render(page())); await settle();
    const entry = host.querySelector('[data-tai-vision]')!;
    assert.ok(entry, 'Vision Evidence entry is part of the TAI Companion view');
    assert.ok(entry.closest('.taui-conversation'), 'entry beside the conversation');
    assert.equal(entry.closest('.taui-stage'), null, 'never displaces the Event Horizon');
    assert.ok(!rail.contains(entry) && !usage.contains(entry), 'not in either rail');
    assert.deepEqual(visionCalls(), [], 'rendering Test Lab reads nothing for vision');
    assert.equal(horizon.state.visionStage, 'none');
    // v6.8.5.2 (#69 binding UX): no permanent stage entry. A look starts in conversation.
    assert.equal(entry.querySelector('button'), null, 'no permanent Vision Evidence / Look Results entry on the stage');
    const sheet = () => document.querySelector('[role="dialog"][aria-label="Vision Evidence / Look Results"]');
    assert.equal(sheet(), null);
    const say = async (text: string) => { const box = host.querySelector('#tl-command')!; await act(async () => props(box).onChange!({ target: { value: text } })); await settle(10); await act(async () => props(box).onKeyDown!({ key: 'Enter', preventDefault() {} })); await settle(120); };

    // Rehearsal has no model that can see: a camera request there opens nothing and captures nothing.
    // v6.8.5.3 Gate E: the fixture transport is a diagnostics fixture now (TAI Tuning › Diagnostics switch).
    await act(async () => setFixtureTransports(true)); await settle();
    await act(async () => { (rail.querySelector('[data-tai-mode-option="fixture"]') as HTMLElement).click(); }); await settle();
    await click(document.querySelector('[data-tai-session="start"]'), 'start rehearsal'); await settle(120);
    await say('TAI, camera analysis');
    assert.equal(sheet(), null); assert.equal(calls.filter(c => c.path === '/tai/native/look' || c.path === '/tai/native/consent/grant').length, 0);
    // v6.8.6.6 Gate 5c (#102): since the v6.8.6.3 split, the one control reads "Stop reply" while the rehearsal's spoken
    // reply is still playing and "End session" between replies. Stop the reply first, then end the session.
    const stopReply = document.querySelector('[data-tai-session="stop-reply"]'); if (stopReply) { await click(stopReply, 'stop the rehearsal reply'); await settle(120); }
    await click(document.querySelector('[data-tai-session="stop"]'), 'stop the rehearsal'); await settle(120);

    // Local Qwen text: "TAI, visual analysis" → "Screen or camera?" (nothing selected or captured) → "camera" → the pane.
    // v6.8.8.9 s3 (0.4): the Qwen card is retired; the start the app offers is Apple + deep brain with Deep brain on this Mac
    // (modelCardFor, TaiAppHost CARD_MODES 'qwen-apple': "Her voice"), a spoken session whose look runs through Qwen.
    await act(async () => saveDeepBrain('qwen')); await settle(40);
    await act(async () => { (rail.querySelector('[data-tai-mode-option="qwen-apple"]') as HTMLElement).click(); }); await settle(120);
    await until(() => !domStartBlocked(document.querySelector('[data-tai-session="start"]')), 'the spoken Qwen start can start');
    await click(document.querySelector('[data-tai-session="start"]'));
    await until(() => !!rail.querySelector('[data-tai-session="stop"]') || !!document.querySelector('[data-tai-session="stop"]'), 'session live');
    await say('TAI, visual analysis');
    await until(() => /Screen or camera\?/.test(host.textContent ?? ''), 'TAI asked which source');
    assert.equal(lookState().phase, 'clarifying'); assert.equal(sheet(), null, 'the question opens nothing');
    // Grid modernization (2026-11-17): since v6.8.7.3 D1 the conversation shows Apple's private-cloud quota line, which
    // reads privateCloud.quota through the native bridge. That read captures nothing, so it is not counted here; every
    // other native call (a look, a consent, any other invoke) still is.
    const pccQuotaRead = (c: { path: string; body?: unknown }) => c.path === '/tai/native/invoke' && (c.body as { module?: string; op?: string } | undefined)?.module === 'privateCloud' && (c.body as { op?: string }).op === 'quota';
    // v6.8.8.9 s3 (0.4): the spoken start also reads Apple's model availability and the Mac's resources (reads; nothing is captured).
    const startRead = (c: { path: string; body?: unknown }) => c.path === '/tai/native/invoke' && ['appleModel.availability', 'system.resources'].includes(`${(c.body as { module?: string } | undefined)?.module}.${(c.body as { op?: string } | undefined)?.op}`);
    assert.equal(calls.filter(c => /\/tai\/native\/(look|consent\/grant|invoke)/.test(c.path) && !pccQuotaRead(c) && !startRead(c)).length, 0, 'the clarification captures nothing');
    assert.equal(horizon.state.visionStage, 'none');
    // v6.8.5.3 Gate B: the typed answer IS the authorization — one grant, one capture, the automatic SHA binding and one
    // local analysis on this turn. No selection pane and no "Show TAI this image" card.
    await say('camera');
    await until(() => lookState().phase === 'answered', 'the camera answer ran one look and TAI answered');
    assert.equal(sheet(), null, 'no pane and no approval card for a direct owner turn');
    assert.ok(visionCalls().some(c => c.path === '/tai/local/status'), 'readiness was checked before capture');
    const grant = calls.find(c => c.path === '/tai/native/consent/grant')!;
    assert.deepEqual(grant.body, { capability: 'camera-look', purpose: 'owner-look' }, 'a per-use camera-look grant, purpose owner-look');
    assert.deepEqual(calls.find(c => c.path === '/tai/native/look')!.body, { app: 'senses', source: 'camera', deviceId: 'cam-1', for: 'qwen', consentRef: 'consent-camera-look-0001' }, 'the one camera is the safe default; v6.8.8.2 R1: the capture names the brain that looks (Qwen here)');
    assert.equal(calls.filter(c => c.path === '/tai/native/look').length, 1, 'exactly one capture');
    assert.equal(calls.filter(c => c.path === '/tai/local/vision/confirm').length, 1, 'the exact bytes were hash-bound automatically');
    const gen = calls.filter(c => c.path === '/tai/local/generate').at(-1)!.body!;
    assert.deepEqual(gen.image, { ref: gen.image.ref, sha256 });
    assert.match(gen.messages.at(-1).content, /Describe what you can see in this camera still/, 'a source-only alias carries a neutral question');
    // Grid modernization (2026-11-17, Ty's answer 3): since v6.8.7.4 D2 the fixed system text comes first and never changes;
    // the look instruction is per-turn text, so it travels in this turn's own (final) message.
    assert.match(gen.messages.at(-1).content, /LOOK \(this reply only\)/, 'the look instruction is in this turn\'s message');
    assert.doesNotMatch(gen.messages[0].content, /LOOK \(this reply only\)/, 'the fixed system text carries no per-turn look');
    assert.equal(stages.length, 1); assert.match(stages[0], /^generate:(armed|sending|holding)$/, 'no examining before the model had the frame');
    assert.equal(horizon.state.visionStage, 'done');
    await until(() => /red mug/.test(host.textContent ?? ''), 'the answer is on the conversation');

    // The transcript keeps the answer and the scalar receipt, never the image.
    await settle(400);   // the transcript recorder checkpoints the live session locally
    const index = await taiHistoryIndex(), retained = await loadTaiTranscript(index.entries.find(e => e.mode === 'qwen-apple')!.id);
    assert.ok(retained, 'the look session was retained as text');
    const rec2 = retained!, json = taiTranscriptJson(rec2), md = taiTranscriptMarkdown(rec2);
    assert.ok(!json.includes(jpeg.toString('base64').slice(0, 32)) && !md.includes('data:image'), 'no pixels in transcript exports');
    const reply = rec2.session.turns.find(t => t.role === 'assistant' && t.generationReceipt?.image)!;
    const img = reply.generationReceipt!.image!;
    assert.ok(Number.isFinite(img.capturedAt) && Number.isFinite(img.confirmedAt) && img.confirmedAt! >= img.capturedAt!, 'v6.8.5.2: capture and confirmation times');
    assert.deepEqual({ ...img, memoryBudget: undefined, capturedAt: undefined, confirmedAt: undefined }, { source: 'camera', consent: 'camera-look', target: 'Studio Display Camera', captureMs: 41, outcome: 'answered', discarded: true, format: 'jpeg', bytes: jpeg.length, sourceWidth: 320, sourceHeight: 240, width: 320, height: 240, tokens: 80, meanLuminance: 120, luminanceSpread: 40, prepMs: 4, memoryBudget: undefined, sha256, retainRequested: false, origin: 'typed', capturedAt: undefined, confirmedAt: undefined });

    // The manual pane survives as diagnostics, never on the mainstage. Grid modernization (2026-11-17, Ty's answer 3):
    // v6.8.7.2 D9 retired TAI Diagnostics; the pane is under TAI Tuning › What TAI can do › Vision (a lazy fold).
    view = 'tai-native'; await act(async () => root.render(page())); await settle(80);   // v6.8.8.3 Gate C (D8): the Vision fold moved from Abilities to This Mac
    // v6.8.8.6 Gate R: the Vision fold is a DetailPill; its content opens in a popover on the app shell, outside the card.
    await until(() => !!document.querySelector('[data-tai-vision-preferences] .ui-detail-pill'), 'the Vision pill');
    await click(document.querySelector('[data-tai-vision-preferences] .ui-detail-pill'), 'open Vision');
    await until(() => !!document.querySelector('[data-tai-vision-diagnostics] button'), 'diagnostics entry');
    // v6.8.6.6 — the look sources moved to Native capabilities › Where TAI looks (tests/mounted-ui/v6866-look-sources.tsx);
    // Diagnostics keeps a read-only line pointing there.
    const prefs = document.querySelector('[data-tai-look-preferred-sources]')!;
    assert.match(prefs.textContent!, /desk look Desk View only · camera ask each time .*Abilities › Permissions & Sources › Where TIA looks/);
    assert.equal(prefs.querySelector('button, [role="listbox"], select'), null, 'read-only');
    assert.equal(lookPreferredTarget('camera'), null);
    await click(byText(document.querySelector('[data-tai-vision-diagnostics]')!, /Open manual Look diagnostics/));
    await until(() => !!sheet(), 'diagnostics opened the manual pane');
    const fold = sheet()!;
    // The pane shows the direct look's transient evidence: the exact frame, the answer, the local model identity.
    assert.equal((fold.querySelector('[data-tai-vision-frame] img') as HTMLImageElement)?.getAttribute('src'), preview);
    assert.match(fold.querySelector('.tai-vision-answer')!.textContent!, /red mug/);
    assert.match(fold.textContent!, /mlx-community\/Qwen3\.5-4B-MLX-4bit · mlx-vlm 0\.7\.8/); assert.match(fold.textContent!, /80 image tokens/); assert.match(fold.textContent!, /answered · image discarded/);
    // Grading reuses the Acceptance checks; the record holds scalars only.
    await click(byText(fold, /^Yes$/));
    const rec = acceptanceSnapshot().records['vision-camera-look'];
    assert.equal(rec.status, 'pass'); assert.equal(rec.ownerAnswer, 'yes'); assert.equal(rec.loop, 'Vision');
    assert.ok(!JSON.stringify(rec).includes(jpeg.toString('base64').slice(0, 32)) && !JSON.stringify(rec).includes('red mug'), 'no pixels or answer text in the acceptance record');
    await click(byText(fold, /Discard image/));
    await click(byText(fold, /Choose camera/));
    await click(byText(fold, /Take one camera still/));
    await until(() => lookState().phase === 'confirming', 'manual capture shown for inspection');
    assert.equal((fold.querySelector('[data-tai-vision-frame] img') as HTMLImageElement).getAttribute('src'), preview, 'the owner sees the exact captured bytes');
    await click(byText(fold, /Discard image/));
    assert.equal(fold.querySelector('[data-tai-vision-frame]'), null, 'the frame left the page');
    assert.equal(lookState().evidence, null);

    // Stop owns selection and a pending capture, not just an already visible preview.
    await click(byText(fold, /^Window \/ display$/));
    await click(byText(fold, /Choose window or display/));
    assert.match(fold.querySelector('button[aria-haspopup="listbox"][aria-label^="Window or display: "]')?.getAttribute('aria-label') ?? '', /LocAI window/);   // v6.8.8.3 Gate C: the shared Select, not a native <select>
    assert.equal(lookState().phase, 'selecting');
    await click(document.querySelector('[data-tai-session="stop"]'));
    assert.equal(lookState().source, null); assert.equal(horizon.state.visionKind, null, 'Stop releases an uncompleted screen selection');
    await click(document.querySelector('[data-tai-session="start"]')); await settle(120);
    await click(byText(fold, /^Camera$/));
    let releaseCapture!: () => void;
    delayedCapture = new Promise<void>(resolve => { releaseCapture = resolve; });
    const previousCaptureCalls = calls.filter(c => c.path === '/tai/native/look').length;
    await click(byText(fold, /Take one camera still/));
    await until(() => calls.filter(c => c.path === '/tai/native/look').length > previousCaptureCalls, 'native capture is pending');
    assert.equal(lookState().phase, 'capturing');
    await click(document.querySelector('[data-tai-session="stop"]'));
    const stoppedOperation = lookState().operationId;
    assert.equal(lookState().source, null); assert.equal(horizon.state.visionKind, null);
    releaseCapture(); delayedCapture = null; await settle(120);
    assert.equal(lookState().operationId, stoppedOperation); assert.equal(lookState().evidence, null, 'late native response after Stop cannot recreate the preview');
    assert.equal(fold.querySelector('[data-tai-vision-frame]'), null);
    await click(document.querySelector('[data-tai-session="start"]')); await settle(120);

    // An unsent capture is discarded when the session ends.
    await click(byText(fold, /Take one camera still/));
    await until(() => lookState().phase === 'confirming', 'second capture waiting');
    const pending = held;
    await click(document.querySelector('[data-tai-session="stop"]')); await settle(120);
    assert.ok(calls.some(c => c.path === '/tai/local/vision/discard' && c.body?.imageRef === pending), 'the launcher slot was discarded');
    assert.equal(lookState().evidence, null);
  } finally {
    await act(async () => root.unmount());
    host.remove(); rail.remove(); usage.remove();
  }
});

await provesAsync({ claim: ['v6851.vision_states', 'v6852.iris_refinement'], id: 'v6851.c.event_horizon_vision_follows_the_real_lifecycle', evidence: ['production-behavior'], sourceRef: 'horizonBus VISION_PROFILES + horizonFrame aperture/scan uniforms; horizonShader u_aperture/u_scan inside the photon ring' }, async () => {
  (globalThis as { innerHeight?: number }).innerHeight ??= 900;
  const run = (kind: 'camera' | 'screen' | null, stages: Array<[string, number]>, reduced = false) => {
    __resetHorizonForTests();
    const detach = horizon.attach({ anchor: () => ({ x: 600, y: 400, radius: 120 }), stage: () => ({ x: 300, y: 100, w: 600, h: 600 }) });
    horizon.publish({ mode: 'full', state: 'rest', reduced, settings: { ...HORIZON_DEFAULTS } });
    let t = 0, f = horizonFrame(t); const out: Array<{ stage: string; ap: number[]; scan: number[]; sight: number[]; detail: number[]; settled: boolean; minOpen: number; minAt: number; maxDefocus: number }> = [];
    for (; t < 2500; t += 16) f = horizonFrame(t);   // the horizon's own fade-in after a reset
    for (const [stage, ms] of stages) {
      horizon.publish({ visionKind: kind, visionStage: stage as never });
      let peakFlash = 0, minOpen = 1, minAt = 0, maxDefocus = 0;
      for (let e = 0; e < ms; e += 16) { f = horizonFrame((t += 16)); peakFlash = Math.max(peakFlash, f.u.aperture[2]); maxDefocus = Math.max(maxDefocus, f.u.sight[0]); if (f.u.aperture[0] > 0.3 && f.u.aperture[1] < minOpen) { minOpen = f.u.aperture[1]; minAt = e; } }
      out.push({ stage, ap: [f.u.aperture[0], f.u.aperture[1], peakFlash], scan: [...f.u.scan], sight: [...f.u.sight], detail: [...f.u.scanDetail], settled: f.settled, minOpen, minAt, maxDefocus });
    }
    detach(); return out;
  };
  const none = run(null, [['none', 3000]]);
  assert.deepEqual(none[0].ap, [0, 1, 0]); assert.deepEqual(none[0].scan, [0, none[0].scan[1], 0]); assert.equal(none[0].settled, true, 'no look: nothing drawn, rest stays settled');
  const cam = run('camera', [['requested', 800], ['capturing', 600], ['holding', 900], ['examining', 900], ['responding', 900], ['done', 1500]]);
  assert.ok(cam[0].ap[0] > 0.4 && cam[0].ap[2] === 0, 'requested: a faint aperture, no shutter');
  // v6.8.5.3 Gate E (owner direction): TAI himself is the lens. aperture = [presence, photon-ring scale, shutter flash];
  // sight[0] = rack-focus error. No iris: the ring tightens ~3 %, the honeycomb is soft while he finds the subject.
  assert.ok(cam[1].ap[1] > 0.96 && cam[1].ap[1] < 0.98 && cam[1].minOpen > 0.965 && cam[1].ap[2] === 0, 'capturing: the ring is tightened, no shutter until the capture is back');
  assert.ok(cam[1].maxDefocus > 0.5, 'capturing: rack focus — the honeycomb around him is soft while he finds the subject');
  assert.ok(cam[2].ap[2] > 0.5, 'the shutter flashes only on capturing → holding (a capture came back)');
  assert.ok(cam[2].minOpen < 0.94 && cam[2].minOpen > 0.9, 'the real shutter: one brief ring contraction of about 4–6 %');
  assert.ok(cam[2].minAt >= 64 && cam[2].minAt <= 128, `it contracts over ~90 ms (${cam[2].minAt} ms)`);
  assert.ok(cam[2].ap[1] > 0.97 && cam[2].sight[0] < 0.01, 'then releases, and the honeycomb has snapped sharp');
  assert.ok(cam[3].minOpen > 0.965 && cam[3].maxDefocus < 0.1, 'examining: no open/close cycle, only tiny slow focus corrections');
  assert.ok(cam[3].ap[0] > 0.9, 'examining: the lens is fully present');
  const calmCam = run('camera', [['capturing', 600], ['holding', 600]], true);
  assert.ok(calmCam[0].maxDefocus === 0 && calmCam[1].ap[2] === 0 && calmCam[1].minOpen > 0.965 && calmCam[1].ap[1] < 0.98, 'reduced motion: a static tightened, crisp ring; no rack focus, contraction or flash');
  assert.ok(cam[5].ap[0] < 0.01 && cam[5].settled, 'done: the aperture fades out and the horizon settles');
  assert.equal(cam[0].sight[2], 0, 'awaiting owner authority is not camera access');
  assert.equal(cam[1].sight[2], 1, 'one-shot camera request in progress');
  assert.equal(cam[2].sight[2], 0, 'capture returned: privacy cue off while preview held');
  assert.equal(cam[3].sight[2], 0, 'model inference is not live camera use');
  const noFlash = run('camera', [['requested', 400], ['holding', 600]]);
  assert.equal(noFlash[1].ap[2], 0, 'no shutter without a capture step');
  const scr = run('screen', [['capturing', 900], ['holding', 900], ['examining', 900], ['failed', 1500]]);
  assert.ok(scr[0].scan[0] > 0.9 && scr[0].scan[2] === 0, 'capturing: frame but no fake examination before approved pixels reach Qwen');
  assert.ok(scr[1].scan[0] > 0.5 && scr[1].scan[2] === 0, 'holding: brackets, no sweep');
  assert.ok(scr[2].scan[2] > 0.9 && scr[2].settled === false, 'examining: the scan sweeps');
  assert.ok(scr[3].scan[0] < 0.01, 'failed: the frame closes'); assert.equal(scr[0].ap[0], 0, 'a screen look never draws the camera aperture');
  assert.equal(scr[0].detail[1], 0, 'no schematic visual regions before actual model examination');
  assert.ok(scr[2].detail[1] > 0, 'approved pixels reached Qwen: examination attention can progress');
  for (const end of ['done', 'refused', 'cancelled', 'failed']) { const terminal = run('screen', [['examining', 800], [end, 1600]]); assert.ok(terminal[1].scan[0] < .01, end + ' releases the frame'); }
  const calm = run('screen', [['examining', 500]], true);
  assert.equal(calm[0].scan[2], 0, 'reduced motion: no sweep'); assert.ok(calm[0].scan[0] > 0.9, 'reduced motion: the frame shows at once');
  assert.match(HZ_FRAG, /uniform vec3 {2}u_aperture;/); assert.match(HZ_FRAG, /uniform vec3 {2}u_scan;/);
  assert.match(HZ_FRAG, /u_aperture\.x > 0\.001/, 'zero presence draws nothing');
  // v6.8.5.3 Gate E: nothing drawn over the core — the blades, barrel, etched ticks, glass and inner lock ring are gone,
  // and the presentation clip on the neural host (iris) is retired.
  for (const gone of [/bladeCol/, /float barrel/, /float glass/, /float lock = /]) assert.doesNotMatch(HZ_FRAG, gone);
  // v6.8.5.3 Gate E reissue (owner authorization, 2026-10-24): NEW focus-scale ticks are allowed only as part of the photon
  // ring's inner edge (never the retired etched ticks over the core): every tick is gated to the rim band.
  assert.match(HZ_FRAG, /float tickA = [^;]*smoothstep\(tIn - 0\.006, tIn, qr\) \* \(1\.0 - smoothstep\(0\.958, 0\.966, qr\)\);/, 'ticks live in the ring band only');
  assert.match(HZ_FRAG, /float lensK = u_aperture\.x, vrR = vr \/ max\(u_aperture\.y, 0\.5\);/, 'the photon ring itself tightens');
  assert.doesNotMatch(readFileSync('src/components/tai/horizon/useTaiHorizon.ts', 'utf8'), /clipPath = clip|polygon\(/, 'no clip on the neural core');
  __resetHorizonForTests();
});

finishEvidenceSuite('v6.8.5.1 Gate C — Vision Evidence and TAI vision states, mounted (scripted launcher; no camera, MLX or GPU claim)');
