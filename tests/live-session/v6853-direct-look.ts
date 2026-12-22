// v6.8.5.3 Gate B — conversational vision graduation. Request-bound authorization by ORIGIN (set by the transport, never
// inferred from text): typed / active speech need no card; ambient-wake gets one cancelable confirmation that fails
// closed. Quoted or retrieved phrases never capture. One request → at most one capture and one local analysis, the exact
// bytes hash-bound, single use, cancelled by a workspace change, launcher-local only. Production modules; scripted
// launcher and native seam (no camera, screen, MLX or Mac claim).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { createAppleSpeechAdapter, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { lookState, resetLookForTests, noteLookSurface, takeArmedLook, lookRequest } from '../../src/utils/tai/senses/look';
import { answerLookConsent, lookConsentRequest, subscribeLookConsent, __resetDirectLookForTests, AMBIENT_LOOK_CONFIRM_MS, type DirectLookDeps } from '../../src/utils/tai/senses/lookDirect';
import { armAmbient, resetAmbientForTests } from '../../src/utils/tai/ambient/ambient';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha = createHash('sha256').update(still).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const calls: Array<{ path: string; body?: Record<string, any> }> = [];
const scripted = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input); assert.ok(url.startsWith('/launcher/tai/local/'), `local-only routing: ${url}`);
  const body = init?.body ? JSON.parse(String(init.body)) : undefined; calls.push({ path: url.replace(/^\/launcher/, ''), body });
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) return new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text: body.image ? 'A red mug.' : 'Hi.' }, { type: 'metrics', outputTokens: 3, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n'), { headers: { 'Content-Type': 'application/x-ndjson' } });
  return Response.json({ ok: true });
}) as typeof fetch;
let cams = [{ id: 'cam-1', label: 'FaceTime HD Camera', kind: 'builtIn' }], displays = [{ id: 'display-1', label: 'Built-in Retina Display' }];
const captures: Array<{ source: string; deviceId?: string; target?: string }> = [];
let tamper = false, onCapture: (() => void) | null = null, n = 0;
const deps: DirectLookDeps = {
  cameras: async () => cams, displays: async () => displays, ready: async () => ({ passed: true }),
  capture: async o => { onCapture?.(); captures.push({ source: o.source, deviceId: o.deviceId, target: o.target });
    return { imageRef: `img-${String(++n).padStart(18, '0')}`, expiresAt: Date.now() + 120_000, sha256: tamper ? 'b'.repeat(64) : sha, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: o.source, width: 320, height: 240, bytes: still.length, captureMs: 1, cameraStopped: true, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true }; },
  bind: async () => ({ ok: true, confirmed: true }),
};
const gens = () => calls.filter(c => c.path.endsWith('/generate'));
const fresh = async () => { resetLookForTests(); __resetDirectLookForTests(); calls.length = 0; captures.length = 0; tamper = false; onCapture = null; const q = createQwenResponder({ fetchImpl: scripted, pollMs: 1, lookDeps: deps }); await q.prepare!(new AbortController().signal); return q; };
const ctx = (origin?: TaiResponderContext['origin']): TaiResponderContext => ({ turnIndex: 1, ...(origin ? { origin } : {}) });

await provesAsync({ claim: undefined as never, id: 'v6853.b.typed_and_spoken_need_no_card_one_capture_one_analysis', evidence: ['production-behavior'], sourceRef: 'qwenResponder → lookDirect.directLook → confirmLook (auto SHA) → takeArmedLook → /generate' }, async () => {
  for (const origin of ['typed', 'active-speech'] as const) {
    const q = await fresh(); let cards = 0; const off = subscribeLookConsent(() => { if (lookConsentRequest()) cards++; });
    assert.equal(await q.respond("look at my screen. What's wrong with this layout?", ctx(origin)), 'A red mug.');
    off();
    assert.equal(cards, 0, `${origin}: no approval card`); assert.equal(captures.length, 1, `${origin}: exactly one capture`); assert.equal(gens().length, 1, 'one local analysis');
    const g = gens()[0].body!; assert.deepEqual(g.image, { ref: 'img-' + String(n).padStart(18, '0'), sha256: sha }, 'the exact bound bytes, by reference');
    assert.match(g.messages.at(-1).content, /What's wrong with this layout\?/, "the owner's question travels with the image");
    assert.equal(lookState().phase, 'answered');
    assert.equal(await q.respond('and now?', ctx(origin)), 'Hi.'); assert.equal(gens()[1].body!.image, undefined, 'single use: the next turn carries no image');
  }
  const q = await fresh();
  await q.respond('look at me. What am I holding?', ctx('typed'));
  assert.deepEqual(captures, [{ source: 'camera', deviceId: 'cam-1', target: undefined }], 'the local webcam path');
});

await provesAsync({ claim: undefined as never, id: 'v6853.b.ambient_requires_confirmation_and_fails_closed', evidence: ['production-behavior'], sourceRef: 'lookDirect.confirmAmbientLook (8 s, cancel, timeout) ← origin ambient-wake / unknown' }, async () => {
  let q = await fresh();
  // Cancel.
  let p = q.respond('TAI, look at my screen', ctx('ambient-wake'));
  await new Promise(r => setTimeout(r, 5)); const req = lookConsentRequest()!;
  assert.ok(req && req.source === 'screen' && /look at my screen/.test(req.heard) && req.expiresAt - Date.now() <= AMBIENT_LOOK_CONFIRM_MS);
  assert.equal(captures.length, 0, 'nothing captured while asking');
  answerLookConsent(req.id, false);
  assert.match(await p, /didn't look at your screen\. Nothing was captured/); assert.equal(captures.length, 0); assert.equal(gens().length, 0);
  // Timeout: treated as Cancel (fail-closed). Short timer injected through the module default would need 8 s; use a fake clock via the request's own timer.
  q = await fresh();
  const realSetTimeout = globalThis.setTimeout;
  (globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === AMBIENT_LOOK_CONFIRM_MS ? 5 : ms)) as typeof setTimeout;
  try { assert.match(await q.respond('look at my screen', ctx('ambient-wake')), /didn't look/); } finally { globalThis.setTimeout = realSetTimeout; }
  assert.equal(captures.length, 0, 'expiry captured nothing'); assert.equal(lookConsentRequest(), null);
  // Allow → one look. An unknown origin is treated like ambient (confirmation required).
  q = await fresh();
  p = q.respond('look at my screen', ctx());
  await new Promise(r => setTimeout(r, 5)); answerLookConsent(lookConsentRequest()!.id, true);
  assert.equal(await p, 'A red mug.'); assert.equal(captures.length, 1);
  assert.equal(answerLookConsent(lookConsentRequest()?.id ?? -1, true), false, 'an answered request cannot be replayed');
});

await provesAsync({ claim: undefined as never, id: 'v6853.b.quoted_or_retrieved_phrases_never_capture', evidence: ['production-behavior'], sourceRef: 'look.ts unquoted/lookRequest on the owner turn only' }, async () => {
  for (const t of ['My friend wrote "look at my screen" in the doc — what does it mean?', 'the ticket says “TAI, camera analysis” is broken', "she said 'look at me' and laughed", 'explain `screen analysis` in this paper'])
    assert.equal(lookRequest(t), null, t);
  const q = await fresh();
  await q.respond('summarize the attached page', { ...ctx('typed'), history: [{ role: 'assistant', text: 'You should say: look at my screen.' } as never], memory: { full: { text: 'Owner note: look at my screen every morning.' }, compact: { text: '' } } as never });
  assert.equal(captures.length, 0, 'history, memory and retrieved text are never capture instructions'); assert.equal(gens().length, 1);
});

await provesAsync({ claim: undefined as never, id: 'v6853.b.ambiguity_asks_hash_binds_and_surface_change_cancels', evidence: ['production-behavior'], sourceRef: 'lookDirect ask(), confirmLook hash, takeArmedLook single use, noteLookSurface' }, async () => {
  let q = await fresh();
  displays = [{ id: 'display-1', label: 'Studio Display' }, { id: 'display-2', label: 'Built-in Retina Display' }];
  assert.match(await q.respond('screen analysis', ctx('typed')), /Which screen: the Studio Display or the Built-in Retina Display\?/);
  assert.equal(captures.length, 0, 'no safe default: TAI asks, nothing captured');
  assert.equal(await q.respond('the second one', ctx('typed')), 'A red mug.');
  assert.deepEqual(captures.map(c => c.target), ['display-2'], 'the chosen display, once');
  displays = [{ id: 'display-1', label: 'Built-in Retina Display' }];
  // Hash mismatch: the integrity check fails closed; no analysis.
  q = await fresh(); tamper = true;
  assert.match(await q.respond('look at my screen', ctx('typed')), /couldn't look/i); assert.equal(gens().length, 0, 'mismatched bytes never reach the model');
  // Workspace change before capture: cancelled, nothing analysed.
  q = await fresh(); noteLookSurface('hub');
  onCapture = () => noteLookSurface('projects');
  assert.match(await q.respond('look at my screen', ctx('typed')), /changed or the look was cancelled/); assert.equal(gens().length, 0);
  noteLookSurface(null);
  // Replay: the armed look is taken once by its own operation.
  assert.equal(takeArmedLook(lookState().operationId), null);
  assert.ok(calls.every(c => c.path.startsWith('/tai/local/')), 'launcher-local only');
});

await provesAsync({ claim: undefined as never, id: 'v6853.b.transports_tag_origin', evidence: ['production-behavior'], sourceRef: 'localTextAdapter sendText → typed; appleSpeechAdapter sendText → typed, final → active-speech | ambient-wake' }, async () => {
  const seen: Array<TaiResponderContext['origin']> = [];
  const responder: TaiResponder = { source: 'qwen-local', label: 't', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c.origin); return 'ok'; } };
  const text = createLocalTextAdapter(responder);
  const sink = { emit() {} };
  await text.connect({ signal: new AbortController().signal, sink } as never); await text.sendText('t1', 'hello');
  assert.deepEqual(seen, ['typed']);
  // Apple speech: a scripted helper bridge that streams one final, first owner-started, then while ambient is armed.
  const events: Array<(e: Record<string, unknown>) => void> = [];
  const bridge: SpeechBridge = {
    get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
    post: async (path, body) => {
      // Answer hello as the real helper does. Without it connect waited out two 8 s "ready" limits.
      if (path === '/tai/speech/command' && (body as { cmd?: string })?.cmd === 'hello') setTimeout(() => events.forEach(f => f({ type: 'ready', transcriberAvailable: true })), 1);
      if (path === '/tai/speech/command' && (body as { cmd?: string })?.cmd === 'start') setTimeout(() => events.forEach(f => f({ type: 'final', turnId: `t${seen.length}`, text: 'look at my screen' })), 1); return { ok: true, status: 200, body: { ok: true, running: true } }; },
    events: async (onEvent, signal) => { events.push(onEvent as never); onEvent({ type: 'ready' }); await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
  };
  for (const ambient of [false, true]) {
    resetAmbientForTests(); if (ambient) { (globalThis as { fetch: unknown }).fetch = async () => Response.json({ ok: true, expiresAt: Date.now() + 60_000 }); await armAmbient({ minutes: 5 }); }
    const a = createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder });
    const ac = new AbortController();
    await a.connect({ signal: ac.signal, sink } as never);
    const before = seen.length; await a.startCapture?.().catch(() => undefined);
    for (let i = 0; i < 50 && seen.length === before; i++) await new Promise(r => setTimeout(r, 5));
    assert.equal(seen.at(-1), ambient ? 'ambient-wake' : 'active-speech', ambient ? 'heard while ambient was armed' : 'owner-started microphone');
    ac.abort(); a.dispose?.(); events.length = 0;
  }
  resetAmbientForTests();
});

proves({ claim: undefined as never, id: 'v6853.b.no_cloud_sensory_egress', evidence: 'production-behavior', sourceRef: 'lookDirect deps + qwenResponder local routes' }, () => {
  assert.ok(calls.every(c => !/xai|gemini|grok|google/i.test(c.path)), 'no provider path ever received a look');
});

finishEvidenceSuite('v6.8.5.3 Gate B — conversational vision: origin-bound authorization, fail-closed ambient confirmation, single-use hash-bound looks (scripted; no camera, MLX or Mac claim)');
