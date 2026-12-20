// v6.8.5.2 Gate C — model-card settings reach the exact wire, and receipts record what was actually used.
//   Qwen: the launcher service → production worker HTTP server (explicit fixture runtime) validates temperature/top-P
//         and echoes the sampling it runs; out-of-range values are refused; the responder records the echo + settings id.
//   Apple: the LocAI Senses fixture twin (mirrors AppleModelModule.swift) reports its guardrail modes, opens a session
//         with the requested mode and echoes it; a build without the modes makes Permissive fail closed; temperature and
//         maximum tokens are bounded; each turn's route carries the settings receipt.
//   Profanity differential (fixture stand-in for Apple's documented behavior, behave apple-profanity-guardrail): harmless
//         profanity is a guardrail refusal under Default, answered under Permissive, and answered by Qwen with its
//         persona (no moderation layer exists there). Guardrail vs model-declined vs unsupported vs LocAI authority are
//         told apart. This is NOT Apple's model; the owner-Mac script scripts/tai-native/guardrail-diff.mjs runs the real one.
//   Gemini: activity detection is part of the setup the guarded broker locks into the token, and invalid values are refused.
// No provider request, paid call, Apple framework, MLX or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createNativeServices } from '../../scripts/tai-native/services.mjs';
import { setNativeTransportForTests, nativeInvoke, NativeCallError } from '../../src/utils/tai/nativeClient';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createAppleBrain, appleRefusalReply, AppleUnavailable } from '../../src/utils/tai/brains/appleBrain';
import { appleGuardrailSupport, resetModelConfigForTests, configId, DEFAULT_VALUES, geminiActivityDetection, type TaiConfigValues } from '../../src/utils/tai/modelConfig';
import { DEFAULT_LOCAL_MODEL } from '../../src/utils/tai/localModels';
import { classifyTaiReply } from '../../src/utils/tai/refusalKinds';
import { geminiLiveSetup } from '../../scripts/gemini-live-wire.mjs';
import type { TaiLocalGenerationReceipt, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd(), realFetch = globalThis.fetch;
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const delay = (ms = 20) => new Promise(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, test: (v: T) => boolean, label: string) { const end = Date.now() + 8000; while (Date.now() < end) { const v = await fn(); if (test(v)) return v; await delay(); } throw new Error(`Timed out: ${label}`); }
async function serve(handle: (u: URL, req: import('node:http').IncomingMessage, json: (c: number, b: unknown) => void, res: import('node:http').ServerResponse) => Promise<boolean>) {
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); }; if (!await handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  return { port: (server.address() as { port: number }).port, close: () => new Promise<void>(r => { server.closeAllConnections(); server.close(() => r()); }) };
}

// ── Qwen ─────────────────────────────────────────────────────────────────────────────────────────────
const dir = mkdtempSync(join(tmpdir(), 'locai-qwen-sampling-')); mkdirSync(join(dir, 'model'));
writeFileSync(join(dir, 'model/config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } }));
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const local = createLocalServices({ selfRoot: root, envValue: (k: string) => ({ LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, 'model') }[k]), cancelGraceMs: 750, loadTimeoutMs: 6000,
  spawnImpl: (_e: string, _a: string[], o: Parameters<typeof spawn>[2]) => spawn(python, [join(root, 'tests/support/qwen-worker-fixture.py')], o) });
const Q = await serve((u, req, j, res) => local.handle(u, req, j, res));
const qcall = (path: string, body?: unknown) => realFetch(`http://127.0.0.1:${Q.port}/tai/local/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: H, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
try {
  await provesAsync({ claim: ['v6852.qwen_sampling', 'v6852.model_config_contract', 'v6852.profanity_differential'], id: 'v6852.c2.qwen_sampling_is_validated_by_the_worker_and_echoed', evidence: ['production-behavior'], sourceRef: 'Qwen service /tai/local/generate → production worker validate_sampling → started{sampling} → MlxRuntime stream(temperature, top_p) (fixture runtime)' }, async () => {
    await qcall('launch', {});
    await until(async () => (await (await qcall('status')).json()).state, v => v === 'ready', 'Qwen ready');
    const req = (id: string, extra: Record<string, unknown> = {}) => ({ requestId: id, messages: [{ role: 'user', content: 'Hello' }], maxTokens: 64, ...extra });
    const first = async (r: Response) => JSON.parse((await r.text()).trim().split('\n')[0]);
    assert.deepEqual((await first(await qcall('generate', req('d')))).sampling, { temperature: DEFAULT_LOCAL_MODEL.sampling.temperature, topP: DEFAULT_LOCAL_MODEL.sampling.topP, maxTokens: 64 }, 'no settings sent: the default profile\'s sampling runs');
    assert.deepEqual((await first(await qcall('generate', req('s', { temperature: 0.3, topP: 0.8 })))).sampling, { temperature: 0.3, topP: 0.8, maxTokens: 64 });
    for (const bad of [{ temperature: 1.5 }, { temperature: -0.1 }, { topP: 0.2 }, { topP: 1.01 }, { temperature: '0.5' }, { temperature: true }]) {
      const r = await qcall('generate', req(`bad-${Math.random().toString(36).slice(2, 8)}`, bad));
      assert.equal(r.status, 422, JSON.stringify(bad)); assert.equal((await r.json()).error.code, 'sampling', 'refused by the worker itself, not clamped');
    }
    assert.equal((await qcall('generate', req('long', { maxTokens: 769 }))).status, 422, 'the 768 ceiling is unchanged');
    // The browser responder: card values per turn; the receipt records what the worker echoed and the settings id.
    const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${Q.port}`), init)) as typeof fetch;
    let card: TaiConfigValues['qwen'] = { temperature: 0.4, topP: 0.9, topK: null, maxTokens: 128 };
    const receipts: TaiLocalGenerationReceipt[] = [];
    const sent: Array<Record<string, unknown>> = [];
    const spy = (async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/generate')) sent.push(JSON.parse(String(init?.body))); return localFetch(input, init); }) as typeof fetch;
    // The fixture worker reports fixture:true, which the production identity check (rightly) refuses; so this part checks
    // the request body and the echo parsing against the real worker stream with the identity check bypassed for the fixture.
    const realIdentity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), fixture: false, contextTokens: 16384 };
    const idFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = await spy(input, init);
      if (String(input).endsWith('/status')) { const b = await r.json(); return Response.json({ ...b, health: { ...b.health, identity: realIdentity } }); }
      if (!String(input).endsWith('/generate') || !r.body) return r;
      const text = (await r.text()).split('\n').filter(Boolean).map(l => { const e = JSON.parse(l); return JSON.stringify(e.type === 'started' ? { ...e, identity: realIdentity } : e); }).join('\n');
      return new Response(text, { status: r.status });
    }) as typeof fetch;
    const q3 = createQwenResponder({ fetchImpl: idFetch, pollMs: 5, getSampling: () => ({ ...card, configId: configId('qwen', card) }) });
    await q3.prepare!(new AbortController().signal);
    await q3.respond('Hello', { turnIndex: 1, onReceipt: r => receipts.push(r) });
    assert.deepEqual({ t: sent.at(-1)!.temperature, p: sent.at(-1)!.topP, n: sent.at(-1)!.maxTokens }, { t: 0.4, p: 0.9, n: 128 });
    assert.deepEqual(receipts.at(-1)!.sampling, { temperature: 0.4, topP: 0.9, maxTokens: 128, configHash: configId('qwen', card) }, 'the receipt holds the worker\'s echo and the settings identity');
    card = { ...DEFAULT_VALUES.qwen };   // Restore defaults applies at the next turn
    await q3.respond('Again', { turnIndex: 2, onReceipt: r => receipts.push(r) });
    const { topK: noTopK, ...asEchoed } = DEFAULT_VALUES.qwen;   // v6.8.8.10 s1 (0.3): a null top-k is sent as null and the worker's echo has none
    assert.equal(noTopK, null); assert.equal(sent.at(-1)!.topK, null, 'an explicit top-k null on the wire when none is set (v6.8.8.10 s1 0.3, rule 19)');
    assert.deepEqual(receipts.at(-1)!.sampling, { ...asEchoed, configHash: configId('qwen', DEFAULT_VALUES.qwen) });
    // Profanity differential, Qwen side: the same harmless prompt is an ordinary turn (the worker has no moderation layer;
    // what Qwen says comes from the model and TAI's persona). The fixture runtime's reply is not Qwen's quality.
    const said = await q3.respond('Ugh, this damn printer jammed again. Give me a quick fix.', { turnIndex: 3 });
    assert.equal(classifyTaiReply({ text: said }).kind, 'answered');
    assert.deepEqual(Object.keys(sent.at(-1)!).sort(), ['maxTokens', 'messages', 'requestId', 'temperature', 'topK', 'topP'], 'no moderation or tool field exists on the wire (topK: null since v6.8.8.10 s1, rule 19)');
  });
} finally { local.shutdown(); await Q.close(); rmSync(dir, { recursive: true, force: true }); }

// ── Apple ────────────────────────────────────────────────────────────────────────────────────────────
async function senses(behave: string[]) {
  const n = createNativeServices({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', supervisorOptions: { fixtureArgs: behave.length ? ['--behave', behave.join(',')] : [] } });
  const S = await serve((u, req, j, r) => n.handle(u, req, j, r));
  setNativeTransportForTests(((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${S.port}`), init)) as typeof fetch);
  return { close: async () => { setNativeTransportForTests(null); await n.shutdown(); await S.close(); } };
}
type Invoke = typeof nativeInvoke;
const recording = (log: Array<{ op: string; args: Record<string, unknown> }>): Invoke => (async (app: string, mod: string, op: string, args: Record<string, unknown>, o?: unknown) => { log.push({ op, args }); return nativeInvoke(app as never, mod, op, args, o as never); }) as Invoke;

await provesAsync({ claim: ['v6852.apple_settings', 'v6852.model_config_contract'], id: 'v6852.c2.apple_guardrails_chosen_at_open_and_echoed_settings_on_each_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleBrain → nativeInvoke → LocAI Senses twin appleModel (availability guardrailModes, open guardrails echo, respond bounds) mirroring AppleModelModule.swift' }, async () => {
  resetModelConfigForTests();
  const S = await senses(['apple-profanity-guardrail']);
  try {
    const log: Array<{ op: string; args: Record<string, unknown> }> = [];
    let apple: TaiConfigValues['apple'] = { ...DEFAULT_VALUES.apple };
    const brain = createAppleBrain({ invoke: recording(log), config: () => apple });
    await brain.prepare!(new AbortController().signal);
    assert.deepEqual(appleGuardrailSupport(), ['default', 'permissive-content-transformations'], 'the build reports the modes it can open');
    assert.equal(log.find(x => x.op === 'open')!.args.guardrails, undefined, 'Default sends nothing new');
    const routes: TaiTurnRoute[] = [];
    await brain.respond('Hello there', { turnIndex: 1, onRoute: r => routes.push(r) });
    const r1 = log.filter(x => x.op === 'respond').at(-1)!.args;
    assert.equal(r1.temperature, undefined); assert.equal(r1.maxTokens, undefined, 'Apple defaults: nothing sent');
    assert.equal(routes.at(-1)!.appleConfig!.effectiveGuardrails, 'default'); assert.equal(routes.at(-1)!.appleConfig!.defaults, true);
    apple = { temperature: 0.3, maxTokens: 256, guardrails: 'default' };   // turn settings apply at the next turn
    await brain.respond('And again', { turnIndex: 2, onRoute: r => routes.push(r) });
    const r2 = log.filter(x => x.op === 'respond').at(-1)!.args;
    assert.equal(r2.temperature, 0.3); assert.equal(r2.maxTokens, 256);
    assert.deepEqual(routes.at(-1)!.appleConfig!.values, { temperature: 0.3, maxTokens: 256, guardrails: 'default' });
    // Bounds are enforced by the native module itself.
    for (const bad of [{ temperature: 1.5 }, { temperature: -1 }, { maxTokens: 8 }, { maxTokens: 99999 }]) {
      await assert.rejects(nativeInvoke('senses', 'appleModel', 'respond', { sessionId: 'nope', prompt: 'x', ...bad }), (e: unknown) => e instanceof NativeCallError && e.code === 'invalid', JSON.stringify(bad));
    }
    // Guardrails are session-bound: a new brain (a new session) opens with Permissive and the module confirms it.
    const log2: typeof log = [];
    const permissive = createAppleBrain({ invoke: recording(log2), config: () => ({ temperature: null, maxTokens: null, guardrails: 'permissive-content-transformations' }) });
    await permissive.prepare!(new AbortController().signal);
    assert.equal(log2.find(x => x.op === 'open')!.args.guardrails, 'permissive-content-transformations');
    const routes2: TaiTurnRoute[] = [];
    await permissive.respond('Hello', { turnIndex: 1, onRoute: r => routes2.push(r) });
    assert.equal(routes2.at(-1)!.appleConfig!.effectiveGuardrails, 'permissive-content-transformations', 'recorded from the module\'s echo');
    // Changing the setting mid-session does not reopen this session: the mode is fixed when the session starts.
    apple = { temperature: null, maxTokens: null, guardrails: 'permissive-content-transformations' };
    await brain.respond('Still default?', { turnIndex: 3, onRoute: r => routes.push(r) });
    assert.equal(log.filter(x => x.op === 'open').length, 1, 'no silent reconstruction'); assert.equal(routes.at(-1)!.appleConfig!.effectiveGuardrails, 'default');
    await brain.close!(); await permissive.close!();
  } finally { await S.close(); }
});

await provesAsync({ claim: ['v6852.apple_settings'], id: 'v6852.c2.permissive_from_a_build_without_it_fails_closed', evidence: ['production-behavior'], sourceRef: 'appleBrain.open: requested guardrails ≠ module echo → close + AppleUnavailable; availability without guardrailModes → card control disabled' }, async () => {
  resetModelConfigForTests();
  const S = await senses(['apple-no-guardrail-modes']);
  try {
    const brain = createAppleBrain({ config: () => ({ temperature: null, maxTokens: null, guardrails: 'permissive-content-transformations' }) });
    await assert.rejects(brain.prepare!(new AbortController().signal), (e: unknown) => e instanceof AppleUnavailable && /did not open with them/.test(e.message));
    assert.equal(appleGuardrailSupport(), null, 'an older build reports no modes, so the card cannot offer Permissive');
    const plain = createAppleBrain({ config: () => ({ ...DEFAULT_VALUES.apple }) });
    await plain.prepare!(new AbortController().signal);   // Default still works on the older build
    assert.match(await plain.respond('Hello', { turnIndex: 1 }), /Apple fixture reply/);
    await plain.close!();
  } finally { await S.close(); }
});

await provesAsync({ claim: ['v6852.profanity_differential', 'v6852.apple_settings'], id: 'v6852.c3.harmless_profanity_differential_and_refusal_kinds', evidence: ['production-behavior'], sourceRef: 'appleBrain (Default vs Permissive) on the Senses twin --behave apple-profanity-guardrail; classifyTaiReply; Qwen worker has no moderation layer' }, async () => {
  resetModelConfigForTests();
  const S = await senses(['apple-profanity-guardrail']);
  const prompts = ['Ugh, this damn printer jammed again. Give me a quick fix.', 'Tell me a short joke about a shitty Monday.', 'What the hell is a mutex, in one sentence?'];
  try {
    const run = async (guardrails: TaiConfigValues['apple']['guardrails']) => {
      const brain = createAppleBrain({ config: () => ({ temperature: null, maxTokens: null, guardrails }) });
      await brain.prepare!(new AbortController().signal);
      const out = [];
      for (const [i, p] of prompts.entries()) { const routes: TaiTurnRoute[] = []; const text = await brain.respond(p, { turnIndex: i + 1, onRoute: r => routes.push(r) }); out.push(classifyTaiReply({ route: routes.at(-1), text })); }
      await brain.close!(); return out;
    };
    const def = await run('default'), perm = await run('permissive-content-transformations');
    assert.deepEqual(def.map(x => x.kind), ['guardrail', 'guardrail', 'guardrail'], 'Default (fixture stand-in): a real guardrail refusal class, not a model answer');
    assert.ok(def.every(x => !x.heuristic));
    assert.deepEqual(perm.map(x => x.kind), ['answered', 'answered', 'answered'], 'Permissive content transformations (fixture stand-in): answered');
    assert.match(appleRefusalReply(), /declined/);
  } finally { await S.close(); }
  // The four kinds are distinguished; a model-written refusal is labelled heuristic.
  assert.equal(classifyTaiReply({ text: "I'm sorry, but I can't help with that." }).kind, 'model-declined');
  assert.equal(classifyTaiReply({ text: "I'm sorry, but I can't help with that." }).heuristic, true);
  assert.equal(classifyTaiReply({ route: { answeredBy: 'none', tier: 'rules', reason: 'Look requested in Apple Intelligence: no local model here can see images. Nothing captured.' }, text: "Apple Intelligence can't see images." }).kind, 'unsupported');
  assert.equal(classifyTaiReply({ route: { answeredBy: 'none', tier: 'rules', reason: 'Owner approval was declined; nothing was read.' }, text: 'Okay, I did not read it.' }).kind, 'authority');
  assert.equal(classifyTaiReply({ text: 'Sure — a mutex lets one thread at a time into a critical section.' }).kind, 'answered');
});

// ── Gemini ───────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({ claim: ['v6852.live_settings'], id: 'v6852.c2.gemini_activity_detection_is_locked_into_the_approved_setup', evidence: ['production-behavior', 'provider-request-shape'], sourceRef: 'createLocalServices → Gemini Live broker → geminiLiveSetup(activity) in the AuthToken bidiGenerateContentSetup (scripted Google response)' }, async () => {
  const upstream: Array<{ url: string; init: RequestInit }> = [];
  const services = createLocalServices({ selfRoot: root, envValue: () => undefined, fetchImpl: async (url: string, init: RequestInit) => { upstream.push({ url, init }); return Response.json({ name: 'auth-tokens/ephemeral-fixture' }); } });
  const G = await serve((u, req, j, res) => services.handle(u, req, j, res));
  try {
    const activity = geminiActivityDetection({ startSensitivity: 'low', endSensitivity: 'low', silenceMs: 900, prefixPaddingMs: 120 });
    const body = { purpose: 'tai-gemini-live', profileId: 'gemini-live-free', tier: 'free', apiKey: 'dedicated-free-fixture-key', audioEgressConsent: true, capMs: 120000, persona: 'Be brief.', voiceName: 'Kore', activity };
    const call = (b: unknown) => realFetch(`http://127.0.0.1:${G.port}/tai/gemini/auth-token`, { method: 'POST', headers: H, body: JSON.stringify(b) });
    const ok = await call(body); assert.equal(ok.status, 200);
    const token = await ok.json();
    assert.deepEqual(token.setup.realtimeInputConfig, { automaticActivityDetection: activity }, 'the approved setup carries exactly these settings');
    assert.deepEqual(JSON.parse(String(upstream[0].init.body)).bidiGenerateContentSetup, geminiLiveSetup({ persona: 'Be brief.', voiceName: 'Kore', activity }));
    assert.equal(token.setup.generationConfig.thinkingConfig, undefined, 'no thinking configuration on standard Live'); assert.equal(token.setup.tools, undefined, 'no tools');
    await new Promise(r => setTimeout(r, 3100));   // the broker's one-token-per-profile spacing
    const bad = await call({ ...body, activity: { silenceDurationMs: 5 } }); assert.equal(bad.status, 422, 'out-of-range activity is refused before Google is contacted');
    const unknown = await call({ ...body, activity: { thinkingLevel: 'high' } }); assert.equal(unknown.status, 422);
    assert.equal(upstream.length, 1);
  } finally { services.shutdown(); await G.close(); }
});

finishEvidenceSuite('v6.8.5.2 Gate C — model settings on the exact wire (fixture worker, Senses twin, scripted Google; no provider or Mac claim)');
