// v6.8.8.9 session 10, Z3 — the page's side of the seat hold. $0: no model, no provider, no network beyond loopback; a stand-in worker
// process behind the REAL launcher service (house rule 22), made-up sentences. Three halves:
//   1 the page asks for its own brain during the probe's hold: checkTaiReadiness, its status and launch calls going to the real
//     createQwenService over HTTP, reads the held seat as "a check is running" (the local row not needed, no error, nothing that
//     keep-ready would prepare again), never switches the probe's model; and a launch refused between its status read and its
//     launch reads the same way.
//   2 brains/seatHold.ts: the replay's own hold (opened, named on every local call while open, closed), another owner's hold refuses
//     it; a 423 seat-held body is read as held, anything else is not.
//   3 the responder names the model that answered from the worker's own context frame: a frame whose profile is not the seated one
//     puts that profile on the route with `localModelAsked`; the replay leaves any sentence another model answered out of `judged`.
//   (the check-up's half is scripts/tai-native/evals-seat-hold.test.mjs)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { SEAT_HOLD_HEADER } from '../../scripts/local-seat-hold.mjs';
import { checkTaiReadiness, type ReadinessDeps } from '../../src/utils/tai/taiReadiness';
import { partsNotReady } from '../../src/utils/tai/keepReady';
import { holdSeat, seatHoldHeaders, seatHeldOf, heldByOther, resetSeatHoldForTests } from '../../src/utils/tai/brains/seatHold';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { releaseKeptLocalWorker, QWEN_TOOLS_KEY } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { runConversationReplay, REPLAY_TURNS, answeredByOtherModel } from '../../src/utils/tai/telemetry/replay';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/* ───────────── 1: readiness against the real launcher service ───────────── */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-s10-z3-home-'));
const realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
for (const folder of ['locai-qwen/model', 'locai-models/gemma-4-e4b-it-4bit']) { mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}'); }
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

async function launcherService() {
  process.env.HOME = home;
  let current: ChildProcess | null = null;
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41995 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
  const fetchImpl = async (u: string) => {
    const p = new URL(u).pathname;
    if (p === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready', features: {} }), { status: 200 });
    if (p === '/shutdown') { current?.kill('SIGTERM'); return new Response('{}', { status: 200 }); }
    return new Response('{}', { status: 404 });
  };
  const svc = createQwenService({ selfRoot: root, envValue: () => '', spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false, loadsPath: null } as never);
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body: unknown = {}, hold: string | null = null) => {
    const r = await fetch(`${base}${path}`, { method: 'POST', headers: { ...H, ...(hold ? { [SEAT_HOLD_HEADER]: hold } : {}) }, body: JSON.stringify(body) });
    return { code: r.status, body: await r.json() as Record<string, any> };
  };
  return { svc, base, post };
}
/** The page's readiness, its local-model calls going to the real launcher service (the production shape of each call). */
function pageDeps(base: string, launches: string[]): ReadinessDeps {
  const nope = async () => { throw new Error('not used here'); };
  return {
    nativeStatus: nope as never, nativeEnsure: nope as never, nativeConsent: async () => ({ capabilities: [] }),
    qwenStatus: async () => (await fetch(`${base}/tai/local/status`, { headers: H })).json(),
    qwenLaunch: async (profile) => { launches.push(profile); const r = await fetch(`${base}/tai/local/launch`, { method: 'POST', headers: { ...H, ...seatHoldHeaders() }, body: JSON.stringify({ profile }) }); if (!r.ok) { const b = await r.json(); if (seatHeldOf(r.status, b)) return 'held'; throw new Error(String(b.error)); } },
    seatedLocal: () => ({ key: 'qwen3.5-4b', label: 'Qwen' }),
    deepIsPcc: () => false,
    appleAvailability: async () => ({ available: true }), warmVoice: nope as never, checkVoice: nope as never, prewarmApple: async () => undefined,
    now: () => Date.now(), sleep: (ms) => delay(ms),
  };
}

try {
  await provesAsync({ ...C, id: 'v6889.s10.z3.the_page_asking_for_its_own_brain_during_the_probes_hold_is_told_a_check_is_running_and_nothing_switches', sourceRef: 'src/utils/tai/taiReadiness.ts (quietHeld), brains/seatHold.ts heldByOther, scripts/locai-qwen-service.mjs' }, async () => {
    resetSeatHoldForTests();
    const { svc, base, post } = await launcherService();
    try {
      // the probe kit holds the seat and seats Gemma
      const hold = (await post('/tai/local/hold', { action: 'open', by: 'probe-kit' })).body.hold.id as string;
      assert.equal((await post('/tai/local/launch', { profile: 'gemma4-e4b' }, hold)).code, 202);
      await until(async () => (await svc.status()) as Record<string, any>, s => s.state === 'ready' && s.configured.profile === 'gemma4-e4b', 'Gemma ready');
      // the page's readiness (qwen-local, its chosen brain Qwen) asks: quietly told a check is running
      const launches: string[] = [];
      const report = await checkTaiReadiness({ mode: 'qwen-local', prepare: true, deps: pageDeps(base, launches) } as never);
      const q = report.items.find(i => i.id === 'qwen')!;
      assert.equal(q.state, 'not-needed', JSON.stringify(q)); assert.match(q.reason ?? '', /A check is using the local model \(the probe kit\)/);
      assert.deepEqual(launches, [], 'the page did not even ask to launch');
      assert.ok(!partsNotReady(report).includes('qwen'), 'keep-ready has nothing to prepare again: no retry loop');
      assert.equal((await svc.status() as Record<string, any>).configured.profile, 'gemma4-e4b', 'Gemma still seated');
      // held between its status read and its launch: the launch's refusal reads the same way
      const raced = pageDeps(base, launches);
      raced.qwenStatus = async () => ({ state: 'ready', configured: { pythonExists: true, modelExists: true, profile: 'gemma4-e4b' } });
      const r2 = await checkTaiReadiness({ mode: 'qwen-local', prepare: true, deps: raced } as never);
      const q2 = r2.items.find(i => i.id === 'qwen')!;
      assert.deepEqual(launches, ['qwen3.5-4b'], 'it asked once'); assert.equal(q2.state, 'not-needed'); assert.match(q2.reason ?? '', /A check is using the local model/);
      assert.equal((await svc.status() as Record<string, any>).configured.profile, 'gemma4-e4b', 'and was refused: Gemma still seated');
      // the hold ends: the page's own brain loads
      await post('/tai/local/hold', { action: 'close', id: hold });
      const r3 = await checkTaiReadiness({ mode: 'qwen-local', prepare: true, deps: pageDeps(base, launches) } as never);
      assert.ok(['ready', 'warming'].includes(r3.items.find(i => i.id === 'qwen')!.state), JSON.stringify(r3.items.find(i => i.id === 'qwen')));
      await until(async () => (await svc.status()) as Record<string, any>, s => s.state === 'ready' && s.configured.profile === 'qwen3.5-4b', 'the page\'s Qwen after the check');
    } finally { svc.shutdown(); }
  });

  /* ───────────── 2: the page's own hold (the replay) ───────────── */
  await provesAsync({ ...C, id: 'v6889.s10.z3.the_replay_holds_the_seat_names_its_hold_on_every_local_call_and_another_owner_refuses_it', sourceRef: 'src/utils/tai/brains/seatHold.ts holdSeat, seatHoldHeaders, seatHeldOf' }, async () => {
    resetSeatHoldForTests();
    const { svc, base, post } = await launcherService();
    const pageFetch = ((u: string, init?: RequestInit) => fetch(`${base}${String(u).replace(/^\/launcher/, '')}`, init)) as typeof fetch;
    try {
      const h = await holdSeat('replay', pageFetch);
      assert.ok(h?.held, 'the replay holds the seat');
      assert.ok(seatHoldHeaders()[SEAT_HOLD_HEADER], 'and names it on its calls');
      assert.equal(heldByOther({ seatHold: { by: 'replay' } }), null, 'its own hold is not "held" for the page');
      assert.equal((await post('/tai/local/launch', { profile: 'gemma4-e4b' })).code, 423, 'a call without it is refused');
      const own = await fetch(`${base}/tai/local/launch`, { method: 'POST', headers: { ...H, ...seatHoldHeaders() }, body: JSON.stringify({ profile: 'gemma4-e4b' }) });
      assert.equal(own.status, 202, 'the page\'s own call, naming its hold, is served');
      await h!.release();
      assert.deepEqual(seatHoldHeaders(), {}, 'released: no header'); assert.equal((await svc.status() as Record<string, any>).seatHold, null);
      // another owner holds it: the replay gets none and seats nothing
      const probe = (await post('/tai/local/hold', { action: 'open', by: 'probe-kit' })).body.hold.id as string;
      assert.equal(await holdSeat('replay', pageFetch), null);
      assert.deepEqual(seatHoldHeaders(), {});
      await post('/tai/local/hold', { action: 'close', id: probe });
      // an older launcher (no hold route): the replay carries on without one
      const old = await holdSeat('replay', (async () => new Response('{"error":"Unknown local intelligence route."}', { status: 404 })) as typeof fetch);
      assert.deepEqual([old?.held, seatHoldHeaders()], [false, {}]);
    } finally { svc.shutdown(); resetSeatHoldForTests(); }
  });
} finally { if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome; }

proves({ ...C, id: 'v6889.s10.z3.only_a_423_seat_held_body_reads_as_held', sourceRef: 'src/utils/tai/brains/seatHold.ts seatHeldOf' }, () => {
  assert.deepEqual(seatHeldOf(423, { code: 'seat-held', hold: { by: 'checkup', openedAt: 1, endsAt: 2 } }), { by: 'checkup', openedAt: 1, endsAt: 2 });
  assert.equal(seatHeldOf(423, { code: 'other' }), null); assert.equal(seatHeldOf(409, { code: 'seat-held' }), null); assert.equal(seatHeldOf(423, null), null);
});

/* ───────────── 3: the model that answered, from the worker ───────────── */
const PROFILES = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles;
const QWEN = PROFILES.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: QWEN.id, runtime: QWEN.runtime, runtimeVersion: QWEN.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: QWEN.contextTokens, fixture: false };
async function routeOf(workerProfile: string | null, thoughtOnly = false): Promise<Record<string, any>> {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('qwen');
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Record<string, any> = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: 'qwen3.5-4b' }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel') || path.endsWith('/prime')) return json({ ok: true });
    const frames = thoughtOnly
      ? [{ type: 'started', identity: IDENTITY }, { type: 'context', promptTokens: 40, profile: 'gemma4-e4b' }, { type: 'error', code: 'empty-response', message: 'The model produced no safe conversational text.', thoughtOnly: true, metrics: { thoughtOnly: true, thought: { spans: 1, hiddenChars: 120, unclosed: false } } }]
      : [{ type: 'started', identity: IDENTITY }, { type: 'context', promptTokens: 40, ...(workerProfile ? { profile: workerProfile, sampling: { temperature: 0.3, topP: 0.95, topK: null } } : {}) }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 40 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  let route: Record<string, any> = {}, said = '';
  await q.respond('Tell me something made up.', { turnIndex: 1, origin: 'typed', currentTurnId: 'z3-1', sessionId: 's-z3', history: [], signal: new AbortController().signal,
    onText: (t: string) => { said += t; }, onReceipt: () => {}, onRoute: (r: Record<string, any>) => { route = { ...route, ...r }; } } as unknown as TaiResponderContext).catch((e: { code?: string; thoughtOnly?: boolean }) => { route = { ...route, failed: e.code, failedThoughtOnly: e.thoughtOnly }; });
  await q.close!();
  return { ...route, said };
}
await provesAsync({ ...C, id: 'v6889.s10.z3.a_turn_names_the_model_its_worker_says_answered_and_marks_one_the_page_did_not_ask_for', sourceRef: 'src/utils/tai/qwenResponder.ts (context frame profile → route.localModel, localModelAsked)' }, async () => {
  const same = await routeOf('qwen3.5-4b');
  assert.equal(same.localModel, 'qwen3.5-4b'); assert.ok(!('localModelAsked' in same), 'the model asked for answered: nothing marked');
  const other = await routeOf('gemma4-e4b');
  assert.equal(other.localModel, 'gemma4-e4b', 'named by who answered'); assert.equal(other.localModelAsked, 'qwen3.5-4b', 'and the one the page asked for');
  assert.equal(answeredByOtherModel({ route: other }), true); assert.equal(answeredByOtherModel({ route: same }), false);
  const older = await routeOf(null);
  assert.ok(!('localModelAsked' in older), 'a worker that names no profile marks nothing');
});

await provesAsync({ ...C, id: 'v6889.s10.z5.a_thought_only_reply_goes_the_empty_reply_way_says_nothing_and_its_turn_says_thought_only', sourceRef: 'src/utils/tai/qwenResponder.ts (the error frame\'s thoughtOnly)' }, async () => {
  const r = await routeOf(null, true);
  assert.equal(r.thoughtOnly, true, 'the turn\'s route says thoughtOnly');
  assert.equal(r.failed, 'empty-response', 'it fails as an empty reply does'); assert.equal(r.failedThoughtOnly, true);
  assert.equal(r.said, '', 'nothing of it is said');
  const plain = await routeOf('qwen3.5-4b');
  assert.ok(!('thoughtOnly' in plain), 'an ordinary reply says nothing of the kind');
});

await provesAsync({ ...C, id: 'v6889.s10.z3.the_replay_does_not_score_a_sentence_another_model_answered', sourceRef: 'src/utils/tai/telemetry/replay.ts runConversationReplay (notScored)' }, async () => {
  const since = 1_900_000_000_000, [a, b] = [REPLAY_TURNS[0]!, REPLAY_TURNS[1]!];
  const rec = (t: { text: string }, i: number, route: Record<string, unknown>) => ({ id: `z3-r${i}`, at: since + 10 + i, answeredBy: 'qwen', text: { prompt: t.text, reply: 'Made-up reply.' }, route: { answeredBy: 'qwen', deepBrain: 'qwen', ...route } });
  const records = [rec(a, 0, { localModel: 'qwen3.5-4b' }), rec(b, 1, { localModel: 'gemma4-e4b', localModelAsked: 'qwen3.5-4b' })];
  const r = await runConversationReplay({ deps: { now: () => since, run: (async () => ({ state: 'finished', done: 2, total: REPLAY_TURNS.length })) as never, turns: async () => ({ turns: records as never }), flush: async () => undefined, putRow: async () => undefined,
    memories: async () => [], withdrawActions: (() => 0) as never, timers: async () => [] } });
  assert.deepEqual(r.notScored, [b.id], 'the sentence the other model answered');
  assert.ok(!r.judged.some(j => j.id === b.id), 'is left out of what is scored');
  assert.ok(r.judged.some(j => j.id === a.id), 'the others are scored');
});

for (const c of children) c.kill('SIGKILL'); for (const s of servers) s.close();
rmSync(home, { recursive: true, force: true });
finishEvidenceSuite('v6889-s10-z3-page');
