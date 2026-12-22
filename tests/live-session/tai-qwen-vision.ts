// v6.8.5.1 Gate B (#59) — one owner-approved image reaches the local Qwen worker, and text turns are unchanged.
// Real launcher composition (createLocalServices → Qwen service + TAI native services), the real consent ledger and look
// route against the LocAI Senses twin, the production worker HTTP server with the explicit fixture runtime, and the
// production browser responder/hybrid. No Metal inference is claimed: the vision readiness check here is the fixture's.
// $0: no provider, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createQwenService } from '../../scripts/locai-qwen-service.mjs';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { createConsentLedger, capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { setNativeTransportForTests, nativeConsentGrant, nativeInvoke, NativeCallError } from '../../src/utils/tai/nativeClient';
import { captureLook, qwenVisionStatus, runVisionCheck, showCapture, confirmLook, discardLook, lookState, resetLookForTests, lookFor, previewSha256, lookUnsupportedReason, LOOK_MODES, type LookCapture, requestLook, lookOperationSignal, lookOperationCurrent, lookProgress, finishLook, lookVision, ensureVisionReady, setLookPhase } from '../../src/utils/tai/senses/look';
import { TRANSPORT_ORDER } from '../../src/utils/tai/host';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiLocalGenerationReceipt, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd(), dir = mkdtempSync(join(tmpdir(), 'locai-qwen-vision-'));
const config = JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } });
for (const m of ['model', 'model-novision']) { mkdirSync(join(dir, m)); writeFileSync(join(dir, m, 'config.json'), config); }
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const children: ReturnType<typeof spawn>[] = [];
const qwenOpts = (model = 'model') => ({ selfRoot: root, cancelGraceMs: 750, loadTimeoutMs: 4000,
  envValue: (k: string) => ({ LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, model), LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k],
  spawnImpl: (_exe: string, _args: string[], o: Parameters<typeof spawn>[2]) => { const c = spawn(python, [join(root, 'tests/support/qwen-worker-fixture.py')], o); children.push(c); return c; },
  platform: 'linux' as NodeJS.Platform });
const delay = (ms = 20) => new Promise(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, test: (v: T) => boolean, label: string) {
  const end = Date.now() + 6000;
  while (Date.now() < end) { const v = await fn(); if (test(v)) return v; await delay(); }
  throw new Error(`Timed out: ${label}`);
}
type Handle = (url: URL, req: import('node:http').IncomingMessage, json: (c: number, b: unknown) => void, res: import('node:http').ServerResponse) => Promise<boolean>;
async function serve(handle: Handle): Promise<{ server: Server; port: number }> {
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  return { server, port: (server.address() as { port: number }).port };
}
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const refusal = async (p: Promise<unknown>): Promise<NativeCallError> => { try { await p; } catch (e) { if (e instanceof NativeCallError) return e; throw e; } throw new Error('expected a refusal'); };
const events = async (r: Response) => (await r.text()).trim().split('\n').map(x => JSON.parse(x));
const sha = (dataUri: string) => createHash('sha256').update(Buffer.from(dataUri.split(',')[1], 'base64')).digest('hex');

// ── 1. The worker's image validation and decoding (production module, real PIL) ─────────────────────────────────────
proves({ claim: ['v6851.qwen_image_input'], id: 'v6851.b.worker_validates_one_bounded_image', evidence: 'production-behavior', sourceRef: 'locai-qwen-worker.py validate_request/validate_image/decode_image/image_tokens/score_vision_probe (real Pillow decode)' }, () => {
  const script = `
import importlib.util, base64, hashlib, io, struct, zlib
spec=importlib.util.spec_from_file_location('w', ${JSON.stringify(join(root, 'scripts/locai-qwen-worker.py'))}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
from PIL import Image, ImageDraw
def jpeg(img):
    b=io.BytesIO(); img.save(b,'JPEG'); return b.getvalue()
def spec_of(raw, fmt='jpeg', source='camera'):
    return {'format':fmt,'data':base64.b64encode(raw).decode(),'source':source,'sha256':hashlib.sha256(raw).hexdigest()}
def code(fn):
    try: fn()
    except w.WorkerError as e: return e.code
    return None
msgs=[{'role':'user','content':'Hello'}]
# text-only requests are unchanged: no image key, no image
assert w.validate_request({'requestId':'a','messages':msgs})[3] is None
scene=Image.new('RGB',(4000,3000),(30,90,160)); ImageDraw.Draw(scene).rectangle((500,500,2500,2000),fill=(220,40,40))
raw=jpeg(scene)
ok=w.validate_request({'requestId':'b','messages':msgs,'image':spec_of(raw)})[3]
assert ok['source']=='camera' and ok['bytes']==raw
for bad in ['/Users/owner/Pictures/a.jpg','https://example.com/a.jpg',{'path':'/tmp/a.jpg'},{'url':'https://x/y.png'}]:
    assert code(lambda: w.validate_image(bad))=='image', bad
assert code(lambda: w.validate_image({**spec_of(raw),'source':'drop'}))=='image-source'
assert code(lambda: w.validate_image({**spec_of(raw),'format':'gif'}))=='image-format'
assert code(lambda: w.validate_image({**spec_of(raw),'sha256':'0'*64}))=='image-integrity'
assert code(lambda: w.validate_image({**spec_of(raw),'data':'not base64!'}))=='image-size'
assert code(lambda: w.validate_image(spec_of(raw,'png')))=='image-format'
big=b'\\xff\\xd8\\xff'+b'0'*(w.IMAGE_MAX_BYTES)
assert code(lambda: w.validate_image(spec_of(big)))=='image-size'
img,facts=w.decode_image(ok)
assert img.mode=='RGB' and img.size[0]*img.size[1]<=w.IMAGE_MAX_PIXELS and facts['sourceWidth']==4000 and facts['sourceHeight']==3000
assert facts['tokens']<=1024 and facts['tokens']==w.image_tokens(*img.size)
assert set(facts)=={'source','format','bytes','sourceWidth','sourceHeight','width','height','tokens','meanLuminance','luminanceSpread','prepMs'}
blank=jpeg(Image.new('RGB',(640,480),(10,10,10)))
assert code(lambda: w.decode_image(w.validate_image(spec_of(blank))))=='blank-image'
tiny=jpeg(Image.new('RGB',(16,16),(10,200,10)))
assert code(lambda: w.decode_image(w.validate_image(spec_of(tiny))))=='image-dimensions'
def png_header(wd,ht):
    def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',wd,ht,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b'\\x00'*16))+chunk(b'IEND',b'')
assert code(lambda: w.decode_image(w.validate_image(spec_of(png_header(8000,8000),'png','screen'))))=='image-dimensions'
assert code(lambda: w.decode_image(w.validate_image(spec_of(png_header(9000,100),'png','screen'))))=='image-dimensions'
cases=w.vision_probe_images()
assert [c['id'] for c in cases]==['shapes','blank-control']
assert w.score_vision_probe(cases[0],'circle=red, square=blue') and w.score_vision_probe(cases[0],'The circle is red and the square is blue.')
assert not w.score_vision_probe(cases[0],'circle=blue, square=red') and not w.score_vision_probe(cases[0],'red and blue')
assert w.score_vision_probe(cases[1],'No.') and not w.score_vision_probe(cases[1],'Yes, a red circle.')
print('ok')
`;
  const r = spawnSync(python, ['-c', script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout); assert.match(r.stdout, /ok/);
});

// ── 2. The production launcher composition: Qwen service ↔ TAI native look route ──────────────────────────────────
const local = createLocalServices(qwenOpts());
await until(async () => local.tai, t => !!t, 'TAI services mounted');
const L = await serve((u, q, j, r) => local.handle(u, q, j, r));
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${L.port}`), init)) as typeof fetch);
const qcall = (path: string, body?: unknown) => fetch(`http://127.0.0.1:${L.port}/tai/local/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: H, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const request = (requestId: string, extra: Record<string, unknown> = {}) => ({ requestId, messages: [{ role: 'system', content: 'Test only' }, { role: 'user', content: 'What am I holding?' }], maxTokens: 32, ...extra });
const exchangeFiles = async () => readdirSync(await local.tai!.native.supervisor.exchangeDir()).filter(f => f.startsWith('look-'));
const looks = async () => (await nativeInvoke<{ counters: Record<string, number> }>('senses', 'imageSource', 'cameras')).result.counters;
try {
  await provesAsync({ claim: ['v6851.vision_readiness', 'v6851.image_exchange'], id: 'v6851.b.no_capture_until_the_model_passed_its_vision_check', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'look.ts captureLook → /tai/native/look → lookSink.ready() (Qwen service visionReady) before any consent use or capture' }, async () => {
    assert.equal(local.tai!.native.mode, 'fixture');
    assert.equal((await qcall('launch', {})).status, 202);
    await until(() => qwenVisionStatus(), s => s.state === 'ready', 'qwen ready');
    const before = await qwenVisionStatus();
    assert.equal(before.check, null); assert.equal(before.limits?.perRequest, 1); assert.equal(before.limits?.maxPixels, 1_003_520);
    const e = await refusal(captureLook({ source: 'camera' }));
    assert.match(e.message, /vision readiness check/); assert.equal(e.code, 'vision-not-ready');
    assert.equal((await looks()).cameraLooks, 0, 'nothing was captured');
    const check = await runVisionCheck();
    assert.equal(check.passed, true); assert.equal(check.fixture, true, 'the fixture runtime says it is a fixture');
    assert.deepEqual(check.cases.map(c => c.id), ['shapes', 'blank-control']);
    assert.equal((await qwenVisionStatus()).check?.passed, true);
  });

  await provesAsync({ claim: ['v6851.look_consent'], id: 'v6851.b.looks_need_their_own_per_use_grant', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'consent.mjs camera-look/screen-look (purpose from grant) ← services.mjs /tai/native/look; generic invoke of imageSource.look refused' }, async () => {
    const look = (body: Record<string, unknown>) => fetch(`http://127.0.0.1:${L.port}/tai/native/look`, { method: 'POST', headers: H, body: JSON.stringify({ app: 'senses', ...body }) });
    assert.equal((await look({ source: 'camera' })).status, 403, 'no grant');
    const screenGrant = await nativeConsentGrant('screen-look');
    assert.equal((await look({ source: 'camera', consentRef: screenGrant.consentRef })).status, 403, 'a screen grant cannot open the camera');
    const smoke = await nativeConsentGrant('camera-smoke', { purpose: 'owner-smoke' });
    assert.equal((await look({ source: 'camera', consentRef: smoke.consentRef })).status, 403, 'the smoke grant is not a look grant');
    assert.match((await refusal(nativeConsentGrant('camera-look', { purpose: 'tai' }))).message, /purpose must be owner-look/);
    assert.match((await refusal(nativeConsentGrant('camera-look'))).message, /purpose must be owner-look/);
    assert.equal((await look({ source: 'drop', consentRef: screenGrant.consentRef })).status, 422);
    const g = await nativeConsentGrant('camera-look', { purpose: 'owner-look' });
    assert.match((await refusal(nativeInvoke('senses', 'imageSource', 'look', { source: 'camera' }, { consentRef: g.consentRef }))).message, /only through Test Lab/);
    assert.equal((await looks()).cameraLooks, 0);
    // The ledger takes the purpose from the grant, never from the caller; an unknown camera policy keeps the camera off.
    const ledger = createConsentLedger({ selfRoot: root, write: false });
    const lg = ledger.grant('camera-look', { purpose: 'owner-look' }) as { consentRef: string };
    const a = ledger.authorize('imageSource', 'look', { source: 'camera', purpose: 'owner-smoke' }, lg.consentRef, { taiCameraUse: false }) as { ok: boolean; args: Record<string, unknown> };
    assert.equal(a.ok, true); assert.equal(a.args.purpose, 'owner-look');
    assert.equal(ledger.authorize('imageSource', 'look', { source: 'camera' }, ledger.grant('camera-look', { purpose: 'owner-look' }).consentRef, { taiCameraUse: undefined as unknown as boolean }).ok, false);
    assert.equal(capabilityFor('imageSource', 'list', {}), null); assert.equal(capabilityFor('imageSource', 'look', { source: 'screen' }), 'screen-look');
    // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
    assert.deepEqual(capabilityFor('imageSource', 'look', { source: 'drop' }), { refuse: 'TIA can look only through the camera or a screen capture, not drop.' });
  });

  let capture: LookCapture;
  await provesAsync({ claim: ['v6851.image_exchange', 'v6851.look_consent', 'v6851.owner_preview'], id: 'v6851.b.one_camera_still_reaches_the_slot_and_the_exact_preview', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'look.ts captureLook → nativeLook → services.mjs look route → Senses twin imageSource.look → exchange file read+deleted → qwen.vision.holdImage (sha256) → preview of the same bytes' }, async () => {
    capture = await captureLook({ source: 'camera' });
    assert.match(capture.imageRef, /^img-[0-9a-f]{18}$/); assert.equal(capture.source, 'camera'); assert.equal(capture.cameraStopped, true); assert.equal(capture.kept, false);
    assert.equal(capture.width, 320); assert.equal(capture.height, 240); assert.ok(capture.bytes > 1000);
    assert.equal(sha(capture.preview), capture.sha256, 'the preview is exactly the held bytes');
    assert.equal(await previewSha256(capture.preview), capture.sha256, 'the page computes the same hash from what it shows');
    assert.deepEqual(Buffer.from(capture.preview.split(',')[1], 'base64'), readFileSync(join(root, 'scripts/tai-native/fixture-look/camera.jpg')), 'the very bytes LocAI Senses captured');
    assert.ok(!JSON.stringify(capture).match(/"(data|pixels|path)"/), 'no path or raw field beside the preview');
    assert.deepEqual(await exchangeFiles(), [], 'the exchange file was deleted on read');
    assert.equal((await looks()).cameraLooks, 1, 'exactly one still');
    const s = await qwenVisionStatus();
    assert.equal(s.pending?.source, 'camera'); assert.equal(s.pending?.width, 320); assert.equal(s.pending?.confirmed, false, 'nothing is confirmed by capturing');
    assert.ok(s.pending!.expiresAt - Date.now() <= 120_000);
    assert.ok((await (await fetch(`http://127.0.0.1:${L.port}/tai/native/consent`, { headers: H })).json()).log.some((r: { action: string; capability: string }) => r.action === 'use' && r.capability === 'camera-look'));
  });

  await provesAsync({ claim: ['v6851.owner_preview', 'v6851.image_exchange'], id: 'v6851.b.nothing_reaches_qwen_without_the_owners_confirmed_hash', evidence: ['production-behavior'], sourceRef: 'Qwen service confirmImage/takeImage: unconfirmed, mismatched, replaced and malformed references fail closed and discard the capture' }, async () => {
    const gen = (id: string, image: unknown) => qcall('generate', request(id, { image }));
    assert.equal((await gen('no-hash', { ref: capture.imageRef })).status, 422, 'the confirmed hash is required');
    const unconfirmed = await gen('unconfirmed', { ref: capture.imageRef, sha256: capture.sha256 });
    assert.equal(unconfirmed.status, 409); assert.equal((await unconfirmed.json()).code, 'image-not-confirmed');
    assert.equal((await qwenVisionStatus()).lastDiscard?.reason, 'not-confirmed', 'an unconfirmed capture is discarded, not kept for later');
    const second = await captureLook({ source: 'camera' });
    const mismatch = await qcall('vision/confirm', { imageRef: second.imageRef, sha256: 'f'.repeat(64) });
    assert.equal(mismatch.status, 409); assert.equal((await mismatch.json()).code, 'image-mismatch');
    assert.equal((await qwenVisionStatus()).lastDiscard?.reason, 'preview-mismatch');
    assert.equal((await gen('after-mismatch', { ref: second.imageRef, sha256: second.sha256 })).status, 410);
    const a = await captureLook({ source: 'screen', target: 'window-42' }), b = await captureLook({ source: 'screen', target: 'display-1' });
    // v6.8.5.3 Gate E corrective: Senses' framing scalars cross the launcher (allowlisted; never titles or pixels).
    assert.deepEqual(b.geometry, { contentWidthPt: 400, contentHeightPt: 300, pointPixelScale: 1, outputWidth: 400, outputHeight: 300, imageWidth: 400, imageHeight: 300, encodedWidth: 400, encodedHeight: 300, contentX0: 0, contentY0: 0, contentX1: 1000, contentY1: 1000, targetKind: 'display', reduced: false });
    const replaced = await qcall('vision/confirm', { imageRef: a.imageRef, sha256: a.sha256 });
    assert.equal(replaced.status, 410, 'a replaced capture cannot be confirmed'); assert.equal((await replaced.json()).code, 'image-expired');
    assert.equal((await qcall('vision/confirm', { imageRef: b.imageRef, sha256: b.sha256 })).status, 200);
    assert.equal((await qwenVisionStatus()).pending?.confirmed, true);
    assert.notEqual(second.sha256, b.sha256, 'camera and screen fixtures differ');
    const wrong = await gen('wrong-hash', { ref: b.imageRef, sha256: second.sha256 });
    assert.equal(wrong.status, 409); assert.equal((await wrong.json()).code, 'image-mismatch', 'confirmed, but a different hash at send time');
    capture = await captureLook({ source: 'camera' });
    assert.equal((await qcall('vision/confirm', { imageRef: capture.imageRef, sha256: await previewSha256(capture.preview) })).status, 200);
  });

  await provesAsync({ claim: ['v6851.qwen_image_input', 'v6851.image_exchange', 'v6851.text_compat'], id: 'v6851.b.the_reference_carries_the_pixels_once_and_text_is_unchanged', evidence: ['production-behavior'], sourceRef: 'Qwen service /tai/local/generate image.{ref,sha256} → takeImage (single use, confirmed) → worker validate/decode_image → runtime.generate(image=…) → imageDiscarded; text request identical' }, async () => {
    const text = await events(await qcall('generate', request('text-only')));
    assert.equal(text.map(x => x.type).join(','), 'started,context,text,text,text,metrics,completed');
    assert.equal(text.filter(x => x.type === 'text').map(x => x.text).join(''), 'Explicit fixture reply.');
    assert.equal(text[1].modality, undefined, 'a text turn carries no image facts');
    const r = await qcall('generate', request('look-1', { image: { ref: capture.imageRef, sha256: capture.sha256 } }));
    assert.equal(r.status, 200);
    const ev = await events(r);
    const ctx = ev.find(x => x.type === 'context');
    assert.equal(ctx.modality, 'image'); assert.equal(ctx.image.source, 'camera'); assert.equal(ctx.image.sourceWidth, 320); assert.equal(ctx.image.format, 'jpeg');
    assert.equal(ctx.image.tokens, 80, '320×240 is 10×8 image tokens'); assert.ok(ctx.image.luminanceSpread > 2);
    assert.equal(ev.filter(x => x.type === 'text').map(x => x.text).join(''), 'Fixture received one camera image 320x240.', 'the decoded pixels reached the runtime');
    assert.equal(ev.find(x => x.type === 'metrics').imageDiscarded, true);
    const again = await qcall('generate', request('look-2', { image: { ref: capture.imageRef, sha256: capture.sha256 } }));
    assert.equal(again.status, 410, 'single use'); assert.equal((await again.json()).code, 'image-expired');
    const s = await qwenVisionStatus();
    assert.equal(s.pending, null); assert.equal(s.lastDiscard?.reason, 'sent-to-model');
    for (const bad of [{ path: '/Users/owner/a.jpg' }, { url: 'https://example.com/a.jpg' }, { ref: capture.imageRef, sha256: capture.sha256, data: 'AAAA' }, { ref: '../x', sha256: capture.sha256 }, 'img-000000000000000000'])
      assert.equal((await qcall('generate', request('bad', { image: bad }))).status, 422, JSON.stringify(bad));
    const after = await events(await qcall('generate', request('text-after')));
    assert.equal(after.map(x => x.type).join(','), 'started,context,text,text,text,metrics,completed', 'text turns still identical after a look');
  });

  await provesAsync({ claim: ['v6851.image_exchange'], id: 'v6851.b.discard_and_stop_drop_the_capture', evidence: ['production-behavior'], sourceRef: 'Qwen service /tai/local/vision/discard and stop() → discardImage (bytes zeroed); later reference refused' }, async () => {
    const shot = await captureLook({ source: 'screen', target: 'window-42' });
    assert.equal(shot.target, 'window-42'); assert.equal(shot.width, 400);
    assert.deepEqual(await (await qcall('vision/discard', { imageRef: 'img-000000000000000000' })).json(), { ok: true, discarded: false }, 'only the held reference');
    assert.deepEqual(await (await qcall('vision/discard', { imageRef: shot.imageRef })).json(), { ok: true, discarded: true });
    assert.equal((await qcall('generate', request('discarded', { image: { ref: shot.imageRef, sha256: shot.sha256 } }))).status, 410);
    assert.equal((await qwenVisionStatus()).lastDiscard?.reason, 'owner-discarded');
    const kept = await captureLook({ source: 'screen', target: 'display-1' });
    await qcall('stop', {}); await until(() => qwenVisionStatus(), s => s.state === 'stopped', 'stopped');
    assert.equal((await qwenVisionStatus()).lastDiscard?.reason, 'worker-stopped');
    assert.equal(kept.kept, false);
  });

  await provesAsync({ claim: ['v6851.vision_readiness'], id: 'v6851.b.a_failed_vision_check_refuses_every_look', evidence: ['production-behavior'], sourceRef: 'fixture runtime *novision* → worker /vision-check passed:false → service visionReady → look route 409 and worker refuses images itself' }, async () => {
    const q = createQwenService(qwenOpts('model-novision'));
    const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink: q.vision });
    const S = await serve(async (u, req, j, r) => (await q.handle(u, req, j, r)) || n.handle(u, req, j, r));
    try {
      const post = (p: string, b: unknown) => fetch(`http://127.0.0.1:${S.port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
      await post('/tai/local/launch', {});
      await until(async () => (await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).state, v => v === 'ready', 'novision ready');
      const check = await (await post('/tai/local/vision-check', {})).json();
      assert.equal(check.passed, false);
      const g = (await (await post('/tai/native/consent/grant', { capability: 'screen-look' })).json()).consentRef;
      const r = await post('/tai/native/look', { app: 'senses', source: 'screen', target: 'display-1', consentRef: g });
      assert.equal(r.status, 409); assert.match((await r.json()).error, /did not pass its vision readiness check/);
    } finally { await q.stop(); q.shutdown(); await n.shutdown(); await new Promise<void>(r => S.server.close(() => r())); }
  });

  await provesAsync({ claim: ['v6851.qwen_image_input', 'v6851.owner_preview'], id: 'v6851.b.a_blank_capture_is_never_shown_to_the_model_and_captures_expire', evidence: ['production-behavior'], sourceRef: 'Senses twin --behave blank-look → look route (Senses started before the ledger decides) → slot → confirm → worker decode_image blank-image (422) before any inference; slot clock expiry' }, async () => {
    let clock = Date.now();
    const q = createQwenService({ ...qwenOpts(), now: () => clock });
    const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink: q.vision, supervisorOptions: { fixtureArgs: ['--behave', 'blank-look'] } });
    const S = await serve(async (u, req, j, r) => (await q.handle(u, req, j, r)) || n.handle(u, req, j, r));
    try {
      const post = (p: string, b: unknown) => fetch(`http://127.0.0.1:${S.port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
      await post('/tai/local/launch', {});
      await until(async () => (await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).state, v => v === 'ready', 'ready');
      assert.equal((await (await post('/tai/local/vision-check', {})).json()).passed, true);
      const g = (await (await post('/tai/native/consent/grant', { capability: 'camera-look', purpose: 'owner-look' })).json()).consentRef;
      const shot = await (await post('/tai/native/look', { app: 'senses', source: 'camera', consentRef: g })).json();
      assert.equal(shot.luminanceSpread, 0, 'the first look on a fresh launcher works: LocAI Senses reported its camera policy first');
      assert.equal((await post('/tai/local/vision/confirm', { imageRef: shot.imageRef, sha256: shot.sha256 })).status, 200);
      const r = await post('/tai/local/generate', request('blank', { image: { ref: shot.imageRef, sha256: shot.sha256 } }));
      assert.equal(r.status, 422); assert.equal((await r.json()).error.code, 'blank-image');
      const g2 = (await (await post('/tai/native/consent/grant', { capability: 'camera-look', purpose: 'owner-look' })).json()).consentRef;
      const late = await (await post('/tai/native/look', { app: 'senses', source: 'camera', consentRef: g2 })).json();
      clock += 121_000;
      const expired = await post('/tai/local/vision/confirm', { imageRef: late.imageRef, sha256: late.sha256 });
      assert.equal(expired.status, 410, 'a capture older than two minutes cannot be confirmed'); assert.equal((await expired.json()).code, 'image-expired');
    } finally { await q.stop(); q.shutdown(); await n.shutdown(); await new Promise<void>(r => S.server.close(() => r())); }
  });
  await provesAsync({ claim: ['v6851.look_consent'], id: 'v6851.b.denied_permission_or_no_camera_captures_nothing', evidence: ['production-behavior'], sourceRef: 'Senses twin --behave screen-denied,no-camera → look route → 503 unavailable; the Qwen slot stays empty' }, async () => {
    const q = createQwenService(qwenOpts());
    const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', lookSink: q.vision, supervisorOptions: { fixtureArgs: ['--behave', 'screen-denied,no-camera'] } });
    const S = await serve(async (u, req, j, r) => (await q.handle(u, req, j, r)) || n.handle(u, req, j, r));
    try {
      const post = (p: string, b: unknown) => fetch(`http://127.0.0.1:${S.port}${p}`, { method: 'POST', headers: H, body: JSON.stringify(b) });
      await post('/tai/local/launch', {});
      await until(async () => (await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).state, v => v === 'ready', 'ready');
      await post('/tai/local/vision-check', {});
      const screen = await post('/tai/native/look', { app: 'senses', source: 'screen', target: 'display-1', consentRef: (await (await post('/tai/native/consent/grant', { capability: 'screen-look' })).json()).consentRef });
      assert.equal(screen.status, 503); assert.match((await screen.json()).error, /Screen Recording is off/);
      const cam = await post('/tai/native/look', { app: 'senses', source: 'camera', consentRef: (await (await post('/tai/native/consent/grant', { capability: 'camera-look', purpose: 'owner-look' })).json()).consentRef });
      assert.equal(cam.status, 503); assert.match((await cam.json()).error, /No camera is connected/);
      assert.equal((await (await fetch(`http://127.0.0.1:${S.port}/tai/local/status`, { headers: H })).json()).vision.pending, null);
    } finally { await q.stop(); q.shutdown(); await n.shutdown(); await new Promise<void>(r => S.server.close(() => r())); }
  });
} finally {
  setNativeTransportForTests(null);
  await local.qwen.stop(); local.shutdown(); await local.tai?.native.shutdown();
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  await new Promise<void>(r => { L.server.closeAllConnections(); L.server.close(() => r()); });
  rmSync(dir, { recursive: true, force: true });
}

// ── 3. The browser responder and hybrid brain on a look turn (production modules, scripted launcher) ───────────────
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const sent: Array<Record<string, any>> = [];
let generateReply: (body: Record<string, any>) => Response | Promise<Response>;
const ndjson = (requestId: string, packets: object[]) => new Response(packets.map(p => JSON.stringify({ ...p, requestId }) + '\n').join(''), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
const imageAnswer = (b: Record<string, any>) => ndjson(b.requestId, [{ type: 'started', identity }, { type: 'context', promptTokens: 120, modality: 'image', image: { source: 'camera', format: 'jpeg', bytes: 4204, sourceWidth: 320, sourceHeight: 240, width: 320, height: 240, tokens: 80, meanLuminance: 140, luminanceSpread: 52, prepMs: 3, memoryBudget: { activeGb: 3.1, ceilingGb: 11.2, headroomGb: 1.5, physicalGb: 16 }, pixels: 'should-be-dropped' } },
  { type: 'text', text: 'You appear to be holding a red mug.' }, { type: 'metrics', outputTokens: 9, imageDiscarded: true }, { type: 'completed', metrics: { completionMs: 900 } }]);
const textAnswer = (b: Record<string, any>) => ndjson(b.requestId, [{ type: 'started', identity }, { type: 'context', promptTokens: 40 }, { type: 'text', text: 'Hello.' }, { type: 'completed', metrics: {} }]);
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) { sent.push(body); return generateReply(body); }
  return Response.json({ ok: true });
}) as typeof fetch;
const camJpeg = readFileSync(join(root, 'scripts/tai-native/fixture-look/camera.jpg'));
const fakeCapture = (over: Partial<LookCapture> = {}): LookCapture => ({ imageRef: 'img-0123456789abcdef01', expiresAt: Date.now() + 120_000, sha256: createHash('sha256').update(camJpeg).digest('hex'),
  preview: `data:image/jpeg;base64,${camJpeg.toString('base64')}`, source: 'camera', width: 320, height: 240, bytes: camJpeg.length, captureMs: 12, cameraStopped: true, meanLuminance: 140, luminanceSpread: 52, kept: false, fixture: false, ...over });
const confirmed: Array<{ imageRef: string; sha256: string }> = [];
const arm = async (cap: LookCapture, opts: { question?: string } = {}) => { showCapture(cap); return confirmLook(opts, async (imageRef, sha256) => { confirmed.push({ imageRef, sha256 }); return { ok: true, confirmed: true }; }); };

await provesAsync({ claim: ['v6851.look_provenance', 'v6851.qwen_image_input', 'v6851.text_compat'], id: 'v6851.b.responder_sends_the_reference_once_with_the_look_instruction', evidence: ['production-behavior'], sourceRef: 'qwenResponder.respond → takeLook → generate {image:{ref}} + lookInstruction; receipt.image scalars only; look phases captured→looking→answered' }, async () => {
  resetLookForTests(); sent.length = 0; generateReply = (b) => b.image ? imageAnswer(b) : textAnswer(b);
  const qwen = createQwenResponder({ fetchImpl: scripted, pollMs: 1 });
  await qwen.prepare!(new AbortController().signal);
  const phases: string[] = [];
  const { subscribeLook } = await import('../../src/utils/tai/senses/look');
  subscribeLook(s => { if (phases.at(-1) !== s.phase) phases.push(s.phase); });
  await arm(fakeCapture(), { question: 'TAI, look at me. What am I holding?' });
  assert.deepEqual(confirmed.at(-1), { imageRef: 'img-0123456789abcdef01', sha256: fakeCapture().sha256 }, 'the launcher is told the hash of the bytes the page showed');
  assert.equal(lookFor('something else'), null, 'a look armed with a question is taken only by that question');
  const receipts: TaiLocalGenerationReceipt[] = [];
  const answer = await qwen.respond('TAI, look at me — what am I holding?', { turnIndex: 1, onReceipt: r => receipts.push(r) });
  assert.equal(answer, 'You appear to be holding a red mug.');
  assert.deepEqual(sent[0].image, { ref: 'img-0123456789abcdef01', sha256: fakeCapture().sha256 }, 'only the reference and the confirmed hash');
  // v6.8.7.4 D2: the look instruction is per-turn text: it opens the final user message (LocAI's turn note), next to the image.
  assert.match(sent[0].messages.at(-1).content, /LOOK \(this reply only\)/); assert.match(sent[0].messages.at(-1).content, /Do not identify people/);
  assert.equal(sent[0].messages.filter((m: { role: string }) => m.role === 'system').length, 1, 'still exactly one system message');
  const img = receipts.at(-1)!.image!;
  assert.deepEqual({ source: img.source, consent: img.consent, outcome: img.outcome, discarded: img.discarded, tokens: img.tokens, sourceWidth: img.sourceWidth }, { source: 'camera', consent: 'camera-look', outcome: 'answered', discarded: true, tokens: 80, sourceWidth: 320 });
  assert.equal((img as unknown as Record<string, unknown>).pixels, undefined, 'unknown worker fields never enter the receipt');
  assert.deepEqual(phases, ['confirming', 'armed', 'sending', 'examining', 'responding', 'answered'], 'the lifecycle follows what actually happened');
  assert.equal(lookState().armed, null);
  const ev = lookState().evidence!;
  assert.equal(ev.answer, 'You appear to be holding a red mug.'); assert.equal(ev.generation?.modelId, 'mlx-community/Qwen3.5-4B-MLX-4bit'); assert.equal(ev.generation?.runtimeVersion, '0.7.8');
  assert.equal(ev.capture.preview, fakeCapture().preview, 'the frame stays inspectable in Vision Evidence while the owner grades it');
  assert.ok(!JSON.stringify(receipts).includes(camJpeg.toString('base64').slice(0, 40)), 'no pixels in any receipt');
  discardLook('owner');
  assert.equal(lookState().evidence, null); assert.equal(lookState().phase, 'discarded');
  await qwen.respond('And now?', { turnIndex: 2, onReceipt: r => receipts.push(r) });
  assert.equal(sent[1].image, undefined, 'the next turn has no image'); assert.doesNotMatch(sent[1].messages.at(-1).content, /LOOK/); assert.equal(sent[1].messages[0].content, sent[0].messages[0].content, 'the system message is the same with and without a look');
  assert.equal(receipts.at(-1)!.image, undefined, 'a text receipt has no image field');
});

await provesAsync({ claim: ['v6851.look_provenance'], id: 'v6851.b.a_refused_look_is_said_truthfully_and_never_throws', evidence: ['production-behavior'], sourceRef: 'qwenResponder: generate 422 blank-image / 410 image-expired / 409 vision-not-ready → lookRefusalText (host sentence), receipt outcome, look phase refused' }, async () => {
  const qwen = createQwenResponder({ fetchImpl: scripted, pollMs: 1 });
  await qwen.prepare!(new AbortController().signal);
  for (const [status, code, outcome, said] of [[422, 'blank-image', 'blank-image', /came back blank/], [410, 'image-expired', 'expired', /expired/], [409, 'vision-not-ready', 'refused', /vision readiness check/]] as const) {
    resetLookForTests(); sent.length = 0;
    generateReply = () => Response.json(status === 422 ? { error: { code, message: 'x' } } : { error: 'x', code }, { status });
    await arm(fakeCapture());
    const receipts: TaiLocalGenerationReceipt[] = [];
    const answer = await qwen.respond('What am I holding?', { turnIndex: 1, onReceipt: r => receipts.push(r) });
    assert.match(answer, said);
    assert.equal(receipts.at(-1)!.image!.outcome, outcome); assert.equal(lookState().phase, 'refused');
    assert.match(lookState().evidence?.answer ?? '', said, 'Vision Evidence shows what TAI actually said');
  }
});

await provesAsync({ claim: ['v6851.owner_preview'], id: 'v6851.b.a_preview_that_does_not_match_fails_closed', evidence: ['production-behavior'], sourceRef: 'look.ts confirmLook: previewSha256(shown bytes) ≠ capture.sha256 → discard, no confirm call, nothing armed; a missing preview likewise' }, async () => {
  for (const tampered of [fakeCapture({ preview: `data:image/jpeg;base64,${Buffer.concat([camJpeg, Buffer.from([0])]).toString('base64')}` }), fakeCapture({ preview: '' })]) {
    resetLookForTests(); confirmed.length = 0;
    await assert.rejects(arm(tampered), /does not match|can show/);
    assert.equal(confirmed.length, 0, 'the launcher was never asked to confirm'); assert.equal(lookState().armed, null); assert.equal(lookState().phase, 'discarded');
    assert.equal(lookFor('What am I holding?'), null);
  }
  resetLookForTests();
  await assert.rejects(confirmLook(), /no capture waiting/, 'confirmation needs a capture the owner is looking at');
});

await provesAsync({ claim: ['v6851.look_routing'], id: 'v6851.b.hybrid_sends_a_look_turn_to_qwen', evidence: ['production-behavior'], sourceRef: 'hybridBrain.respond: lookFor(text) → Qwen with a recorded reason; Apple brain never consulted for pixels' }, async () => {
  resetLookForTests();
  const seen: string[] = [];
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(t) { seen.push(t); return 'ok'; } };
  const routes: TaiTurnRoute[] = [];
  const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'look' }), route: async () => ({ decisionId: 'd', answer: 'apple', tier: 'rules', reason: 'fast lane' }) });
  await arm(fakeCapture({ source: 'screen' }));
  await hybrid.respond("inspect this LocAI screen. what's wrong?", { turnIndex: 1, onRoute: r => routes.push(r) });
  assert.equal(seen.length, 1, 'Qwen answered');
  assert.equal(routes[0].answeredBy, 'qwen'); assert.equal(routes[0].intent, 'look'); assert.match(routes[0].reason ?? '', /the deep seat looks/);   // v6.8.8.2 B6: pictures go to the deep seat (private cloud or Apple on device; Qwen when chosen)
});

proves({ claim: ['v6851.look_routing'], id: 'v6851.b.looks_are_offered_only_where_a_local_model_can_see', evidence: 'production-behavior', sourceRef: 'look.ts LOOK_MODES / lookUnsupportedReason over host TRANSPORT_ORDER' }, () => {
  for (const m of TRANSPORT_ORDER) {
    const why = lookUnsupportedReason(m);
    if (LOOK_MODES.includes(m)) assert.equal(why, null, m); else assert.ok(why && why.length > 10, m);
  }
  assert.match(lookUnsupportedReason('apple-intelligence')!, /conversation route does not receive images/);
  assert.match(lookUnsupportedReason('xai-realtime')!, /Grok never receives images/);   // v6.8.8.10 s3 Gate C1 (Rule 19): the Grok line reads "Looks stay on this Mac: Grok never receives images"
  assert.deepEqual([...LOOK_MODES].sort(), ['macgpt', 'qwen-apple', 'qwen-local', 'qwen-text']);   // v6.8.6: MacGPT hands a look to its local Qwen fallback
});

await provesAsync({ claim: ['v6851.owner_preview', 'v6851.look_routing'], id: 'v6851.r1.cancel_expire_replace_reject_late_callbacks', evidence: ['production-behavior'], sourceRef: 'look operation ownership, capture/confirmation expiry, progress/finish guards' }, async () => {
  resetLookForTests();
  const a = requestLook('camera'); const signal = lookOperationSignal();
  setLookPhase('capturing', { source: 'camera' }, a);
  discardLook('session-ended');
  assert.equal(signal.aborted, true); assert.equal(lookOperationCurrent(a), false);
  assert.equal(showCapture(fakeCapture(), { operationId: a }), false, 'late capture is discarded, not displayed');
  assert.equal(lookState().evidence, null); assert.equal(lookVision(lookState()).kind, null);
  for (const phase of ['requested', 'selecting', 'capturing'] as const) {
    const id = requestLook('screen'); if (phase !== 'requested') setLookPhase(phase, { source: 'screen' }, id);
    discardLook('session-ended'); assert.equal(lookVision(lookState()).kind, null, phase);
  }
  showCapture(fakeCapture());
  let resolve!: () => void; let entered = false;
  const confirmation = confirmLook({}, async () => { entered = true; await new Promise<void>(r => resolve = r); return { ok: true, confirmed: true }; });
  while (!entered) await delay(1);
  await assert.rejects(confirmLook(), /already in progress/, 'repeat click cannot issue a second confirm');
  discardLook('owner'); const fresh = requestLook('screen'); resolve();
  await assert.rejects(confirmation, /replaced|discarded/);
  assert.equal(lookState().operationId, fresh); assert.equal(lookState().phase, 'requested');
  const receipt = { source: 'camera' as const, consent: 'camera-look' as const, captureMs: 1, outcome: 'answered' as const, discarded: true };
  lookProgress('responding', a); finishLook('answered', receipt, null, { operationId: a, answer: 'stale' });
  assert.equal(lookState().operationId, fresh); assert.equal(lookState().evidence, null);
  let clock = 100; resetLookForTests(() => clock); showCapture(fakeCapture({ expiresAt: 200 }));
  clock = 201; let confirms = 0;
  await assert.rejects(confirmLook({}, async () => { confirms++; return { ok: true, confirmed: true }; }), /expired|cancelled/);
  assert.equal(confirms, 0, 'expired frame never confirmed'); assert.equal(lookFor('anything'), null);
  resetLookForTests();
});

await provesAsync({ claim: ['v6851.vision_readiness'], id: 'v6851.r1.readiness_reuses_worker_evidence_and_revalidates_after_restart', evidence: ['production-behavior'], sourceRef: 'ensureVisionReady consults canonical current-worker status, deduplicates concurrent checks, fails closed' }, async () => {
  resetLookForTests(); let runs = 0; let check: unknown = null; let worker = 'ready';
  setNativeTransportForTests((async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/status')) return Response.json({ state: worker, vision: { check } });
    runs++; check = { passed: true, cases: [], fixture: true, at: Date.now(), ms: 3 }; return Response.json(check);
  }) as typeof fetch);
  try {
    await Promise.all([ensureVisionReady(), ensureVisionReady()]); assert.equal(runs, 1);
    await ensureVisionReady(); assert.equal(runs, 1, 'valid running-worker evidence reused');
    check = null; await ensureVisionReady(); assert.equal(runs, 2, 'new worker has no stale browser proof');
    worker = 'stopped'; await assert.rejects(ensureVisionReady(), /Start a local Qwen voice/); assert.equal(runs, 2);
  } finally { setNativeTransportForTests(null); resetLookForTests(); }
});

await provesAsync({ claim: ['v6851.owner_preview', 'v6851.look_provenance'], id: 'v6851.r1.cancelled_inference_cannot_publish_late_answer', evidence: ['production-behavior'], sourceRef: 'Qwen responder combines session and look cancellation; stale stream never reaches owner or new look' }, async () => {
  resetLookForTests(); const qwen = createQwenResponder({ fetchImpl: scripted, pollMs: 1 }); await qwen.prepare!(new AbortController().signal);
  await arm(fakeCapture()); let release!: (r: Response) => void; let started = false;
  generateReply = () => { started = true; return new Promise<Response>(r => release = r); };
  const text: string[] = []; const pending = qwen.respond('Describe the image', { turnIndex: 1, onText: t => text.push(t) });
  while (!started) await delay(1);
  discardLook('owner'); const fresh = requestLook('screen'); release(imageAnswer(sent.at(-1)!));
  await assert.rejects(pending, /cancelled/i); assert.deepEqual(text, []);
  assert.equal(lookState().operationId, fresh); assert.equal(lookState().phase, 'requested'); assert.equal(lookState().evidence, null);
  resetLookForTests();
});

finishEvidenceSuite('v6.8.5.1 Gate B — one owner-approved image reaches local Qwen; text turns unchanged (fixture runtime; no Metal inference claim)');
