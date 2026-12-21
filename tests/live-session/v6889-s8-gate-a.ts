// v6.8.8.9 session 8, Gate A (A1 to A7) — "Gemma hears him when the words look unsure". The page's decision (heard.ts, qwenResponder.ts),
// the launcher's resolving of a clip by reference (locai-qwen-service.mjs), the build's confidence check (build.mjs) and the registry.
// Real createQwenResponder with a stand-in launcher capturing the request bodies at the seam; the real createQwenService with a stand-in worker.
// $0: no model, no network beyond loopback, made-up clips and confidences, no Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { operationsOf, nativeOperationProblem } from '../../scripts/tai-native/native-operations.mjs';
import { speechConfidenceFlags, SPEECH_CONFIDENCE_CHECK_SOURCE } from '../../scripts/tai-native/build.mjs';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { DEEP_BRAIN_KEY, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker, setQwenTools, toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { LOCAL_MODEL_KEY, LOCAL_MODEL_PROFILES, seatedLocalModel, type LocalModelProfile } from '../../src/utils/tai/localModels';
import { HEARD_CLIP_LINE, HEARD_UNSURE_BELOW, noteTurnHeard, noteWordsConfidence, resetHeardForTests, setHeardPostForTests, setLocalListens, localListensOn } from '../../src/utils/tai/heard';
import { replayStarted, replayEnded } from '../../src/utils/tai/telemetry/replayGate';
import { paidModelOf, setPaidChoice as choosePaidModel, paidGenerate, setPaidKeysForTests, resetPaidBrainForTests, type PaidReceipt } from '../../src/utils/tai/brains/paidBrain';
import { turnToolsFor, wordedTools, toolRuleFor } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { ceilings: { contextTokens: number }; profiles: Array<LocalModelProfile & { audio?: boolean }> };
const GEMMA = FILE.profiles.find(p => p.audio === true)!, QWEN = FILE.profiles.find(p => p.audio !== true)!;
assert.ok(GEMMA && QWEN, 'one profile hears and one does not');
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const identityOf = (p: LocalModelProfile) => ({ id: p.id, runtime: p.runtime, runtimeVersion: p.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: p.contextTokens ?? Math.min(8192, FILE.ceilings.contextTokens), fixture: false, profile: p.key });

type Body = Record<string, any>;
/** The stand-in launcher: the request bodies it was given, and the clip length it says it kept (the header). */
function launcher(profile: LocalModelProfile | null, clipMs: number | null) {
  const gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
    if (path.endsWith('/status')) return profile ? json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: profile.key, profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) }, health: { identity: identityOf(profile) } }) : json({ state: 'ready', pccCheck: { available: true } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true, profile: profile?.key });
    if (path.endsWith('/prime')) return json({ remembered: false, ms: 1 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const id = profile ? identityOf(profile) : PCC_IDENTITY;
    const frames = [{ type: 'started', identity: id }, { type: 'text', text: 'Pixelburg is the capital.' }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson', ...(clipMs != null ? { 'X-LocAI-Clip-Ms': String(clipMs) } : {}) } });
  }) as typeof fetch;
  return { fetchImpl, gens };
}
const posts: Array<{ path: string; body: any }> = [];
const reset = async () => {
  await releaseKeptLocalWorker(); resetPaidChoiceForTests(); resetHeardForTests(); posts.length = 0;
  while (true) { try { replayEnded(); } catch { /* none */ } break; }
  for (const k of [QWEN_TOOLS_KEY, LOCAL_MODEL_KEY, DEEP_BRAIN_KEY, ...FILE.profiles.map(p => toolsKeyOf(p.key)), ...FILE.profiles.map(p => `locai:tai:local-listens:${p.key}:v1`)]) globalThis.localStorage.removeItem(k);
  setHeardPostForTests(async (path, body) => { posts.push({ path, body }); return undefined; });
};
type Opts = { transport?: 'pcc' | 'paid'; seat: LocalModelProfile | null; clipMs?: number | null; on?: boolean; confidence?: number | null; origin?: 'typed' | 'active-speech'; replay?: boolean; turnId?: string; say?: string; didThis?: boolean };
async function ask(o: Opts) {
  await reset();
  const seat = o.seat ?? GEMMA;
  saveDeepBrain(o.transport === 'pcc' ? 'pcc' : seat.key); setQwenTools(true, seat.key);
  if (o.on) setLocalListens(true, seat.key);
  const turnId = o.turnId ?? 'turn-1';
  if (o.confidence != null) noteWordsConfidence(o.confidence);
  noteTurnHeard(turnId, 4200);
  posts.length = 0;
  const L = launcher(o.transport ? null : o.seat, o.clipMs === undefined ? 4200 : o.clipMs);
  const engineSeen: unknown[] = [];
  let paidOpt: unknown;
  if (o.transport === 'paid') {
    resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key');
    const h = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
    const engine = (async (a: Record<string, any>) => { engineSeen.push(a); a.onChunk?.('Plain answer.'); return { text: 'Plain answer.', streamed: true, usage: { inputTokens: 8, outputTokens: 3 }, costUsd: 0.002 }; }) as never;
    paidOpt = { generate: ((b: never, s?: AbortSignal, r?: (x: PaidReceipt) => void) => paidGenerate(b, s, { gemini: engine }, r)) as never, readiness: () => ({ ready: true, model: h }) };
  }
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, ...(o.transport ? { transport: o.transport } : {}), ...(paidOpt ? { paid: paidOpt } : {}), seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  const routes: Array<Record<string, any>> = [];
  if (o.replay) replayStarted();
  try {
    await q.respond(o.say ?? 'Tell me something.', { turnIndex: 1, origin: o.origin ?? 'active-speech', currentTurnId: turnId, sessionId: 's-1', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
      ...(o.didThis ? { didThis: 'Opened the file.' } : {}),
      onText: () => {}, onReceipt: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); }, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext);
  } finally { if (o.replay) replayEnded(); }
  const body = (L.gens.at(-1) ?? engineSeen.at(-1) ?? {}) as Body, last = body?.messages?.at(-1);
  return { body, gens: [...L.gens, ...(engineSeen as Body[])], heard: routes.map(r => r.heard).filter(Boolean).at(-1) as undefined | { sent: boolean; why: string; clipMs: number; confidence?: number },
    note: typeof last?.content === 'string' ? last.content : JSON.stringify(last?.content ?? ''), posts: [...posts] };
}
const strip = (b: Body) => JSON.stringify({ ...b, requestId: 'R', audio: undefined, messages: b.messages.slice(0, -1) });

try {
  await provesAsync({ ...C, id: 'v6889.s8.a.a_clip_leaves_only_for_a_local_model_that_hears_and_never_for_the_private_cloud_or_the_paid_brain', sourceRef: 'qwenResponder.ts heard (A4), heard.ts heardDecision' }, async () => {
    for (const transport of ['pcc', 'paid'] as const) {
      const r = await ask({ transport, seat: GEMMA, on: true, confidence: 0.3 });
      assert.ok(r.gens.length > 0, `${transport}: a request was made`);
      for (const b of r.gens) { assert.equal('audio' in b, false, `${transport}: no audio in the body`); assert.ok(!JSON.stringify(b).includes('turn-1'), `${transport}: no turn reference`); }
      assert.ok(!r.note.includes(HEARD_CLIP_LINE), `${transport}: no clip line`);
      assert.equal(r.heard, undefined, `${transport}: no heard route`);
    }
    const q = await ask({ seat: QWEN, on: true, confidence: 0.3 });
    assert.equal('audio' in q.body, false, 'Qwen (audio false) never'); assert.equal(q.heard, undefined, 'and nothing is reported for it'); assert.ok(!q.note.includes(HEARD_CLIP_LINE));
    const g = await ask({ seat: GEMMA, on: true, confidence: 0.3 });
    assert.deepEqual(g.body.audio, { turnId: 'turn-1', ms: 4200 }, 'Gemma: the clip is named by reference');
    assert.ok(g.note.includes(HEARD_CLIP_LINE), 'and the note says it is attached');
    assert.deepEqual(g.heard, { sent: true, why: 'unsure', clipMs: 4200, confidence: 0.3 });
    const none = await ask({ seat: GEMMA, on: true, confidence: 0.3, clipMs: 0 });
    assert.equal(none.heard?.sent, false); assert.equal(none.heard?.why, 'no-clip'); assert.equal(none.heard?.clipMs, 0);
    assert.equal(seatedLocalModel().key === GEMMA.key, true);
  });

  await provesAsync({ ...C, id: 'v6889.s8.a.no_clip_with_the_switch_off_in_a_replay_on_a_typed_turn_with_no_confidence_when_sure_or_on_a_follow_up_ask', sourceRef: 'heard.ts heardDecision, qwenResponder.ts heard' }, async () => {
    const cases: Array<[string, Opts, string]> = [
      ['switch off', { seat: GEMMA, on: false, confidence: 0.3 }, 'switch-off'],
      ['replay', { seat: GEMMA, on: true, confidence: 0.3, replay: true }, 'replay'],
      ['typed', { seat: GEMMA, on: true, confidence: 0.3, origin: 'typed' }, 'typed'],
      ['no confidence', { seat: GEMMA, on: true, confidence: null }, 'no-confidence'],
      ['sure', { seat: GEMMA, on: true, confidence: HEARD_UNSURE_BELOW }, 'sure'],
      ['very sure', { seat: GEMMA, on: true, confidence: 0.97 }, 'sure'],
    ];
    for (const [name, o, why] of cases) {
      const r = await ask(o);
      assert.equal('audio' in r.body, false, `${name}: no audio`); assert.ok(!r.note.includes(HEARD_CLIP_LINE), `${name}: no clip line`);
      if (why === 'switch-off') assert.equal(r.heard, undefined, 'switch off: nothing is even reported'); else { assert.equal(r.heard?.sent, false, name); assert.equal(r.heard?.why, why, name); }
    }
    const d = await ask({ seat: GEMMA, on: true, confidence: 0.3, didThis: true });
    assert.equal('audio' in d.body, false, 'her didThis sentence: no clip');
    const edge = await ask({ seat: GEMMA, on: true, confidence: HEARD_UNSURE_BELOW - 0.01 });
    assert.ok(edge.body.audio, 'just under the line is unsure');
  });

  await provesAsync({ ...C, id: 'v6889.s8.a.the_clip_is_dropped_when_the_reply_ends_and_the_switch_tells_the_launcher', sourceRef: 'qwenResponder.ts dropClip, heard.ts pushListens/dropClip' }, async () => {
    const on = await ask({ seat: GEMMA, on: true, confidence: 0.3 });
    assert.ok(on.posts.some(p => p.path === '/tai/speech/turn-clips' && p.body.drop === true), 'drop posted after the reply');
    const off = await ask({ seat: GEMMA, on: false, confidence: 0.3 });
    assert.ok(!off.posts.some(p => p.body?.drop === true), 'switch off: nothing to drop');
    await reset(); setLocalListens(true, GEMMA.key);
    assert.equal(localListensOn(GEMMA.key), true); assert.equal(localListensOn(QWEN.key), false, 'the switch is per model');
    assert.deepEqual(posts.at(-1), { path: '/tai/speech/turn-clips', body: { enabled: true } }, 'the launcher is told');
    setLocalListens(false, GEMMA.key); assert.deepEqual(posts.at(-1)?.body, { enabled: false });
  });

  await provesAsync({ ...C, id: 'v6889.s8.a.a_request_with_a_clip_keeps_her_stable_start_only_the_last_message_differs', sourceRef: 'qwenResponder.ts body (A6)' }, async () => {
    const withClip = await ask({ seat: GEMMA, on: true, confidence: 0.3 });
    const without = await ask({ seat: GEMMA, on: true, confidence: 0.9 });
    assert.ok(withClip.body.audio && !without.body.audio);
    assert.equal(withClip.body.messages[0].role, 'system');
    assert.deepEqual(withClip.body.messages[0], without.body.messages[0], 'the system message is the same');
    assert.deepEqual(withClip.body.tools, without.body.tools, 'the tools are the same');
    assert.equal(withClip.body.messages.length, without.body.messages.length);
    assert.deepEqual(withClip.body.messages.slice(0, -1), without.body.messages.slice(0, -1), 'every message before the last is the same');
    assert.ok(withClip.note.includes(HEARD_CLIP_LINE) && !without.note.includes(HEARD_CLIP_LINE), 'only the last user message differs');
    assert.equal(strip(withClip.body).length > 0, true);
    assert.equal(strip(withClip.body).replace(/"now[^"]*"/g, ''), strip(without.body).replace(/"now[^"]*"/g, ''));
  });
} finally { setHeardPostForTests(null); }

/* 5. the launcher */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-s8-home-')), realHome = process.env.HOME;
try {
  await provesAsync({ ...C, id: 'v6889.s8.a.the_launcher_resolves_a_clip_reference_into_the_workers_audio_and_says_its_length', sourceRef: 'locai-qwen-service.mjs generate (clipSource, X-LocAI-Clip-Ms)' }, async () => {
    mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
    mkdirSync(join(home, 'locai-qwen/model'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/model/config.json'), '{}');
    process.env.HOME = home;
    const seen: Body[] = [];
    let current: ChildProcess | null = null;
    const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41998 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
    const fetchImpl = async (u: string, init?: RequestInit) => {
      const path = new URL(u).pathname;
      if (path === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready' }), { status: 200 });
      if (path === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
      if (path === '/generate') { const b = JSON.parse(String(init?.body)); seen.push(b); return new Response(`${JSON.stringify({ type: 'started', requestId: b.requestId })}\n${JSON.stringify({ type: 'completed', requestId: b.requestId, metrics: {} })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }
      return new Response('{}', { status: 404 });
    };
    const svc = createQwenService({ selfRoot: process.cwd(), envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false } as never);
    const server = createServer(async (req, res) => {
      const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
      if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`, H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
    const post = async (path: string, body: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, text: await r.text(), ms: r.headers.get('X-LocAI-Clip-Ms') }; };
    const gen = (extra: Record<string, unknown>) => ({ requestId: `r-${Math.random().toString(36).slice(2, 10)}`, messages: [{ role: 'user', content: 'Hi' }], maxTokens: 10, ...extra });
    try {
      assert.equal((await post('/tai/local/launch', {})).code, 202);
      for (let i = 0; i < 300 && (await svc.status()).state !== 'ready'; i++) await new Promise(r => setTimeout(r, 20));
      const asked: Array<[string, number]> = [];
      svc.setClipSource(async (turnId: string, ms: number) => { asked.push([turnId, ms]); return { format: 'wav', data: 'UklGRg==', ms: 4200 }; });
      const a = await post('/tai/local/generate', gen({ audio: { turnId: 'turn-9', ms: 5000 } }));
      assert.equal(a.code, 200, a.text.slice(0, 200)); assert.equal(a.ms, '4200', 'the header says the clip\'s ms');
      assert.deepEqual(asked, [['turn-9', 5000]]);
      assert.deepEqual(seen.at(-1)!.audio, { format: 'wav', data: 'UklGRg==' }, 'the worker gets the clip, not the reference');
      assert.ok(!JSON.stringify(seen.at(-1)).includes('turn-9'), 'the turn id never reaches the worker');
      svc.setClipSource(async () => null);
      const b = await post('/tai/local/generate', gen({ audio: { turnId: 'turn-9', ms: 5000 } }));
      assert.equal(b.code, 200); assert.equal('audio' in seen.at(-1)!, false, 'none kept: the audio is removed and the turn goes on'); assert.equal(b.ms, '0');
      svc.setClipSource(null);
      const c = await post('/tai/local/generate', gen({ audio: { turnId: 'turn-9', ms: 5000 } }));
      assert.equal(c.code, 200); assert.equal('audio' in seen.at(-1)!, false, 'no clip source: none'); assert.equal(c.ms, '0');
      const d = await post('/tai/local/generate', gen({}));
      assert.equal(d.code, 200); assert.equal(d.ms, null, 'a turn without audio has no header');
    } finally { svc.shutdown(); }
  });

  proves({ ...C, id: 'v6889.s8.a.the_voice_operations_and_the_launcher_route_are_named_where_the_gate_checks_them', sourceRef: 'native-operations.mjs voice; locai-tai-services.mjs /tai/speech/turn-clips' }, () => {
    const ops = operationsOf('voice')!;
    for (const op of ['turnClips', 'turnClip', 'turnClipDrop']) { assert.ok(ops.includes(op), op); assert.equal(nativeOperationProblem('voice', op), null, `${op} is a real operation`); }
    assert.ok(nativeOperationProblem('voice', 'turnClipz'), 'a made-up one is a problem');
    const src = readFileSync('scripts/locai-tai-services.mjs', 'utf8');
    for (const op of ['turnClips', 'turnClip', 'turnClipDrop']) assert.ok(src.includes(`'${op}'`), `the launcher uses ${op}`);
    assert.ok(src.includes("'/tai/speech/turn-clips'"));
  });

  await provesAsync({ ...C, id: 'v6889.s8.a.the_confidence_spelling_is_typechecked_for_voice_only_and_a_failure_only_drops_the_flag', sourceRef: 'build.mjs speechConfidenceFlags' }, async () => {
    const calls: Array<{ cmd: string; args: string[] }> = [];
    const mk = (code: number, stderr = '') => async (cmd: string, args: string[]) => { calls.push({ cmd, args }); return { code, stdout: '', stderr }; };
    const ok = await speechConfidenceFlags(home, 'voice', 'arm64-apple-macosx26.0', mk(0));
    assert.deepEqual(ok, { flags: ['-D', 'LOCAI_SPEECH_CONFIDENCE'], checked: true, compiled: true });
    assert.ok(calls[0]!.args.includes('-typecheck'));
    const bad = await speechConfidenceFlags(home, 'voice', 'arm64-apple-macosx26.0', mk(1, 'x.swift:3:1: error: type has no member transcriptionConfidence\n'));
    assert.deepEqual(bad.flags, []); assert.equal(bad.compiled, false); assert.equal(bad.checked, true); assert.match(String(bad.firstError), /transcriptionConfidence/);
    calls.length = 0;
    for (const app of ['senses', 'chat', 'x']) assert.deepEqual(await speechConfidenceFlags(home, app, 'arm64-apple-macosx26.0', mk(0)), { flags: [], checked: false }, `${app} is not checked`);
    assert.equal(calls.length, 0, 'nothing is run for another app');
    assert.ok(SPEECH_CONFIDENCE_CHECK_SOURCE.includes('transcriptionConfidence'));
  });
} finally {
  for (const s of servers) { s.closeAllConnections(); await new Promise<void>(r => s.close(() => r())); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
  rmSync(home, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s8 Gate A: a clip leaves only for a local model that hears, only when the words look unsure');
