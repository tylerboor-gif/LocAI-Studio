// v6.8.5.2 Gate B2/B3 (#59/#69) — vision evidence graduates into the conversation, mounted in the real Test Lab page.
// No permanent stage entry: the owner asks in conversation, inspects and confirms one still with "Save image with
// conversation" ON, and TAI answers through the real session controller and Qwen responder. The turn then carries
// "View vision evidence": the read-only panel shows source, times, question and answer, model, approval hash and the
// exact original bytes lazily loaded from local storage; deleting it leaves the receipts and says so. A second look
// without the opt-in says "Original image not retained". Scripted launcher; no camera, MLX, GPU or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { horizon } from '../../src/components/tai/horizon/horizonBus';
import { lookState } from '../../src/utils/tai/senses/look';
import { lookImageStatus, loadLookImage } from '../../src/utils/tai/lookMedia';
import { setLookRetainPreference } from '../../src/utils/tai/senses/lookDirect';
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

Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const click = async (el: Element | null | undefined, what = 'element to click') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const byText = (root: ParentNode, text: RegExp, sel = 'button') => [...root.querySelectorAll(sel)].find(b => text.test(b.textContent ?? '')) as HTMLElement | undefined;
const until = async (test: () => boolean, label: string) => { for (let i = 0; i < 150 && !test(); i++) await settle(20); assert.ok(test(), `${label}; phase=${lookState().phase}; detail=${lookState().detail}; calls=${calls.slice(-6).map(c => c.path).join(',')}; text=${document.querySelector('.taui-conversation')?.textContent?.slice(-1800)}`); };
(globalThis as { confirm?: () => boolean }).confirm = () => true;

await provesAsync({ claim: ['v6852.vision_turn_evidence', 'v6852.look_media_retention', 'v6852.look_intents'], id: 'v6852.b2.evidence_lives_on_the_turn_with_the_retained_original', evidence: ['production-mount', 'production-callsite'], sourceRef: 'TestLab → TaiCompanion (no stage entry) → conversation look → TaiVisionEvidence confirm(retain) → lookRetention → lookMedia; transcript turn → View vision evidence → TaiVisionInspect (lazy Blob load, delete)' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  const page = () => <><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>;
  const sheet = (label: string) => document.querySelector(`[role="dialog"][aria-label="${label}"]`) as HTMLElement | null;
  const say = async (text: string) => { const box = host.querySelector('#tl-command')!; await act(async () => props(box).onChange!({ target: { value: text } })); await settle(10); await act(async () => props(box).onKeyDown!({ key: 'Enter', preventDefault() {} })); await settle(120); };
  try {
    await act(async () => root.render(page())); await settle();
    assert.equal(host.querySelector('[data-tai-vision] button'), null, 'no permanent Vision Evidence entry');
    assert.equal(byText(host, /Vision Evidence/), undefined);
    // v6.8.8.9 s3 (0.4): the Qwen card is retired; the start the app offers is Apple + deep brain with Deep brain on this Mac
    // ('qwen-apple', "Her voice"), a spoken session whose look runs through Qwen.
    await act(async () => saveDeepBrain('qwen')); await settle(40);
    await act(async () => { (rail.querySelector('[data-tai-mode-option="qwen-apple"]') as HTMLElement).click(); }); await settle(120);
    await until(() => !domStartBlocked(document.querySelector('[data-tai-session="start"]')), 'the spoken Qwen start can start');
    await click(document.querySelector('[data-tai-session="start"]'));
    await until(() => !!document.querySelector('[data-tai-session="stop"]'), 'session live');

    // Look 1: saved with the conversation.
    // v6.8.5.3 Gate B: no confirmation card for a direct owner turn; the owner's standing "save look images" choice
    // (TAI Tuning › Diagnostics, off by default) decides retention.
    setLookRetainPreference(true);
    await say('TAI, camera analysis');
    await until(() => lookState().phase === 'answered', 'TAI answered the look');
    assert.equal(sheet('Vision Evidence / Look Results'), null, 'no pane, no approval card');
    await until(() => lookState().evidence?.retention?.state === 'retained', 'the frame was actually retained');

    const turnButton = await (async () => { await until(() => !!host.querySelector('[data-tai-vision-turn]'), 'the look turn carries its evidence'); return host.querySelector('[data-tai-vision-turn]') as HTMLButtonElement; })();
    assert.match(turnButton.textContent!, /View vision evidence/);
    assert.ok(turnButton.closest('li'), 'on the conversation turn itself');
    await click(turnButton);
    const panel = sheet('Vision evidence')!;
    assert.ok(panel, 'the read-only evidence panel opened');
    await until(() => !!panel.querySelector('[data-tai-vision-original] img'), 'the retained original loads lazily');
    const img = panel.querySelector('[data-tai-vision-original] img') as HTMLImageElement;
    assert.match(img.getAttribute('src') ?? '', /^blob:/, 'an object URL for the stored Blob, not a data URI');
    assert.match(panel.textContent!, new RegExp(sha256), 'approval hash'); assert.match(panel.textContent!, /Your typed request authorized one look; the exact captured bytes were verified automatically/);
    assert.match(panel.textContent!, /TAI, camera analysis/, 'the owner\'s actual request (the turn that authorized the look)');
    assert.match(panel.textContent!, /red mug/, 'TAI\'s answer'); assert.match(panel.textContent!, /mlx-community\/Qwen3\.5-4B-MLX-4bit · mlx-vlm 0\.7\.8/);
    assert.match(panel.textContent!, /Source\s*Camera/); assert.match(panel.textContent!, /80 image tokens/);
    const sessionId = (await import('../../src/utils/tai/transcriptStore')).taiHistoryIndex;
    const idx = await sessionId(); const sid = idx.entries[0].id;
    assert.equal(createHash('sha256').update(new Uint8Array(await (await loadLookImage(sid, sha256))!.arrayBuffer())).digest('hex'), sha256, 'stored bytes are the approved bytes');
    await click(byText(panel.parentElement!.parentElement!, /Delete saved image/) ?? byText(document.body, /Delete saved image/), 'delete the saved image');
    await until(() => panel.querySelector('[data-tai-vision-original-state]')?.getAttribute('data-tai-vision-original-state') === 'deleted', 'deletion is reflected');
    assert.match(panel.textContent!, /You deleted this image\. The conversation and its receipts are kept/);
    assert.match(panel.textContent!, /red mug/, 'receipts remain');
    assert.equal((await lookImageStatus(sid, sha256)).state, 'deleted');
    await click(panel.querySelector('.hub-sheet-x'), 'close evidence');

    // Look 2: not saved — the panel says so.
    setLookRetainPreference(false);
    await say('TAI, camera analysis');
    await until(() => lookState().phase === 'answered', 'answered again');
    await until(() => host.querySelectorAll('[data-tai-vision-turn]').length >= 2, 'second look turn');
    // The first look's frame was deleted; the second was never saved. Both turns state it.
    const buttons = host.querySelectorAll('[data-tai-vision-turn]');
    await click(buttons[buttons.length - 1]);
    const p2 = sheet('Vision evidence')!;
    await until(() => p2.querySelector('[data-tai-vision-original-state]')?.getAttribute('data-tai-vision-original-state') === 'never-saved', 'status checked');
    assert.match(p2.textContent!, /Original image not retained\. You did not choose to save it\./);
    assert.equal(p2.querySelector('img'), null, 'no image is shown that is not retained');
    await click(p2.querySelector('.hub-sheet-x'));
    assert.ok(calls.every(c => c.path.startsWith('/')), 'launcher only'); assert.equal(horizon.state.visionStage === 'examining', false);
  } finally {
    await act(async () => root.unmount());
    host.remove(); rail.remove(); usage.remove();
  }
});

finishEvidenceSuite('v6.8.5.2 Gate B2 — vision evidence on its conversation turn, mounted (scripted launcher; no camera, MLX or GPU claim)');
