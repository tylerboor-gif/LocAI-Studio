// v6.8.8.10 session 1, Gate 0 (0.3, 0.4 image budget): the warm read and the silent turn. The real scripts/locai-qwen-service.mjs
// (createQwenService, handle) over a stand-in worker whose /prime waits; the real qwenResponder.ts (samplingFields, prime) over a stand-in
// launcher; the real scripts/locai-qwen-worker.py (validate_prime, validate_sampling, image_tokens, stated_image_tokens) run by python3;
// the real turn/deepTools.ts runDeepTool over a stand-in seat. Made-up text, no model, no network, no clock read. $0.
// Proves: two warm reads of the same messages and tools at once reach the worker once and both answer 200, the second `shared: true`;
// a different one while a read runs is refused 409 prime-busy; samplingFields sends an explicit topK null for none, leaves the key out when
// unset and sends a number as it is; a warm read refused busy-generating is asked once more after QWEN_PRIME_RETRY_MS and a second
// refusal is not asked again; the worker accepts a prime ending on a tool's result and still refuses one ending on the user, and an
// explicit topK null means no top-k; a Mac call LocAI cannot read gets its answer from the seat with no tools, and LocAI's own line when
// the seat says nothing; an image costs the model's stated soft tokens when its config states them and Qwen's arithmetic when not.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createQwenResponder, samplingFields, QWEN_PRIME_RETRY_MS } from '../../src/utils/tai/qwenResponder';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain, NO_WORDS_LINE as SEAT_NO_WORDS } from '../../src/utils/tai/brains/deepSeat';
import { runDeepTool, NO_WORDS_LINE, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 6000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/* ───────────── (a) the launcher: a warm read asked while the same one runs ───────────── */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-prime-home-')), realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
mkdirSync(join(home, 'locai-qwen/model'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/model/config.json'), '{}');
mkdirSync(join(home, 'locai-models/gemma-4-e4b-it-4bit'), { recursive: true }); writeFileSync(join(home, 'locai-models/gemma-4-e4b-it-4bit/config.json'), '{}');
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
try {
  await provesAsync({ ...C, id: 'v68810.s1.0_3.two_warm_reads_of_the_same_start_reach_the_worker_once_and_a_different_one_meanwhile_is_refused', sourceRef: 'scripts/locai-qwen-service.mjs /tai/local/prime (primeInFlight, shared)' }, async () => {
    process.env.HOME = home;
    let current: ChildProcess | null = null, workerPrimes = 0; let release: () => void = () => undefined;
    const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41997 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
    const fetchImpl = async (u: string) => {
      const path = new URL(u).pathname;
      if (path === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready' }), { status: 200 });
      if (path === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
      if (path === '/prime') { workerPrimes++; await new Promise<void>(r => { release = r; }); return new Response(JSON.stringify({ ok: true, remembered: false, promptTokens: 9, cachedPromptTokens: 0, boundaryTokens: 8, exactBoundary: true, ms: 2 }), { status: 200 }); }
      return new Response('{}', { status: 404 });
    };
    const svc = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false } as never);
    const server = createServer(async (req, res) => {
      const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
      if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    const post = async (path: string, body?: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body ?? {}) }); return { code: r.status, body: await r.json() as Record<string, any> }; };
    try {
      assert.equal((await post('/tai/local/launch')).code, 202);
      await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready');
      const same = { messages: [{ role: 'system', content: 'Made-up stable start.' }], tools: [{ type: 'function', function: { name: 'made_up' } }] };
      const first = post('/tai/local/prime', same);
      await until(() => workerPrimes, n => n === 1, 'the worker began the read');
      const second = post('/tai/local/prime', same);
      await delay(60);
      const other = await post('/tai/local/prime', { messages: [{ role: 'system', content: 'A different made-up start.' }], tools: same.tools });
      assert.equal(other.code, 409, 'a different read while one runs'); assert.equal(other.body.code, 'prime-busy');
      const noTools = await post('/tai/local/prime', { messages: same.messages });
      assert.equal(noTools.code, 409, 'the same messages with other tools are a different read'); assert.equal(noTools.body.code, 'prime-busy');
      release();
      const [a, b] = await Promise.all([first, second]);
      assert.equal(workerPrimes, 1, 'the worker was asked once'); assert.deepEqual([a.code, b.code], [200, 200], 'both answered');
      assert.ok(!a.body.shared, 'the first is the read itself'); assert.equal(b.body.shared, true, 'the second carries shared');
      assert.equal(b.body.promptTokens, 9, 'with the same numbers');
    } finally { release(); svc.shutdown(); }
  });
} finally { if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome; }

/* ───────────── (b) the page: top-k and the busy retry ───────────── */
proves({ ...C, id: 'v68810.s1.0_3.samplingFields_sends_none_as_null_leaves_unset_out_and_sends_a_number', sourceRef: 'qwenResponder.ts samplingFields' }, () => {
  const base = { temperature: 0.7, topP: 0.9, maxTokens: 300 };
  const none = samplingFields({ ...base, topK: null }); assert.ok('topK' in none, 'the key is present'); assert.equal(none.topK, null); assert.equal(JSON.parse(JSON.stringify(none)).topK, null, 'and survives the body');
  const unset = samplingFields({ ...base, topK: undefined }); assert.ok(!('topK' in unset), 'unset: the key is absent'); assert.ok(!('topK' in samplingFields({ ...base } as never)));
  assert.equal(samplingFields({ ...base, topK: 64 }).topK, 64); assert.equal(samplingFields({ ...base, topK: 0 }).topK, 0);
  assert.deepEqual(samplingFields(undefined, 77), { maxTokens: 77 }, 'no card: nothing but the ceiling');
});

const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;   // rule 22: the profile file
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
function launcher(prime: (n: number) => Response) {
  let n = 0; const times: number[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { times.push(Date.now()); return prime(++n); }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, primes: () => n, times };
}
const refusal = (status: number, code: string) => new Response(JSON.stringify({ ok: false, error: { code, message: 'made up' } }), { status, headers: { 'Content-Type': 'application/json' } });
const okRead = () => new Response(JSON.stringify({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
async function warm(prime: (n: number) => Response, waitFor: (n: number) => boolean, label: string) {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const L = launcher(prime);
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  await until(() => L.primes(), waitFor, label, QWEN_PRIME_RETRY_MS * 4);
  return { L, q };
}
await provesAsync({ ...C, id: 'v68810.s1.0_3.a_warm_read_refused_busy_generating_is_asked_once_more_after_the_retry_wait_and_a_second_refusal_is_not_retried', sourceRef: 'qwenResponder.ts prime (QWEN_PRIME_RETRY_MS, retriedBusy)' }, async () => {
  assert.ok(QWEN_PRIME_RETRY_MS > 0 && QWEN_PRIME_RETRY_MS <= 2000);
  const a = await warm(n => (n === 1 ? refusal(409, 'busy-generating') : okRead()), n => n >= 2, 'the warm read was asked again');
  assert.equal(a.L.primes(), 2, 'asked, refused busy, asked once more'); assert.ok(a.L.times[1]! - a.L.times[0]! >= QWEN_PRIME_RETRY_MS - 50, `the second ask came after the wait (${a.L.times[1]! - a.L.times[0]!} ms)`);
  await delay(QWEN_PRIME_RETRY_MS + 300); assert.equal(a.L.primes(), 2, 'a read that ran is not asked again'); await a.q.close!();
  const b = await warm(() => refusal(409, 'busy-generating'), n => n >= 2, 'the warm read was asked again');
  await delay(QWEN_PRIME_RETRY_MS + 400); assert.equal(b.L.primes(), 2, 'a second consecutive busy refusal is not retried: no loop'); await b.q.close!();
});

/* ───────────── (c) the worker ───────────── */
const py = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const workerScript = String.raw`
import importlib.util, sys, json, tempfile, os
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
def code(f):
    try: f(); return None
    except w.WorkerError as e: return e.code
sysm = {"role": "system", "content": "You are TAI."}
TOOLS = [{"type": "function", "function": {"name": "x", "description": "a made-up tool", "parameters": {"type": "object", "properties": {}}}}]
hist = [sysm, {"role": "user", "content": "hi"}, {"role": "assistant", "content": "", "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "x", "arguments": "{}"}}]}]
out = {}
out["ends_tool"] = code(lambda: w.validate_prime({"messages": hist + [{"role": "tool", "tool_call_id": "c1", "content": "done"}], "tools": TOOLS}, True))
out["ends_user"] = code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}]}, True))
out["tool_history_off"] = code(lambda: w.validate_prime({"messages": hist + [{"role": "tool", "tool_call_id": "c1", "content": "done"}], "tools": TOOLS}, False))
out["ends_assistant"] = code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello."}]}, True))
out["explicit_none"] = w.validate_sampling({"topK": None})
out["absent"] = w.validate_sampling({})
out["number"] = w.validate_sampling({"topK": 40})
out["bad"] = code(lambda: w.validate_sampling({"topK": "x"}))
# images: the fixed count wins, Qwen's arithmetic otherwise
out["fixed_any_size"] = [w.image_tokens(*s, fixed=280) for s in ((64, 64), (640, 480), (4000, 3000))]
out["qwen"] = [w.image_tokens(*s, fixed=0) for s in ((640, 480), (4000, 3000), (100, 100))]
d = tempfile.mkdtemp()
def cfg(c):
    p = os.path.join(d, "config.json"); open(p, "w").write(json.dumps(c)); return d
gemma = {"config": {"model_type": "gemma4"}, "modelFolder": d}
out["gemma_top"] = w.stated_image_tokens(gemma, cfg({"vision_soft_tokens_per_image": 280}))
out["gemma_nested"] = w.stated_image_tokens(gemma, cfg({"text_config": {"vision_soft_tokens_per_image": 140}}))
out["gemma_none"] = w.stated_image_tokens(gemma, cfg({"model_type": "gemma4"}))
out["gemma_bad"] = w.stated_image_tokens(gemma, cfg({"vision_soft_tokens_per_image": "many"}))
out["qwen_profile"] = w.stated_image_tokens({"config": {"model_type": "qwen3_5"}, "modelFolder": d}, cfg({"vision_soft_tokens_per_image": 280}))
out["missing_folder"] = w.stated_image_tokens(gemma, os.path.join(d, "nowhere"))
print(json.dumps(out))
`;
proves({ ...C, id: 'v68810.s1.0_3.the_worker_accepts_a_prime_ending_on_a_tool_result_reads_topK_none_and_budgets_an_image_by_its_models_own_count', sourceRef: 'scripts/locai-qwen-worker.py validate_prime, validate_sampling, image_tokens, stated_image_tokens' }, () => {
  const r = spawnSync(py, ['-I', '-c', workerScript, join(root, 'scripts/locai-qwen-worker.py')], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  assert.equal(r.status, 0, r.stderr); const o = JSON.parse(r.stdout.trim().split('\n').at(-1)!);
  assert.equal(o.ends_tool, null, 'a history ending on a tool result is accepted'); assert.equal(o.ends_user, 'prime-messages', 'a history ending on the user is still refused'); assert.equal(o.tool_history_off, 'prime-history-off');
  assert.equal(o.ends_assistant, null);
  assert.deepEqual(o.explicit_none, { temperature: o.explicit_none.temperature, topP: o.explicit_none.topP }, 'an explicit topK null is no top-k'); assert.ok(!('topK' in o.explicit_none));
  assert.equal(o.number.topK, 40); assert.equal(o.bad, 'sampling'); assert.ok('temperature' in o.absent && 'topP' in o.absent, 'absent keeps the profile\'s own sampling');
  assert.deepEqual(o.fixed_any_size, [280, 280, 280], 'a stated count costs the same at any size'); assert.deepEqual(o.qwen, [300, 972, 64], 'Qwen\'s arithmetic is unchanged when no count is stated');
  assert.equal(o.gemma_top, 280); assert.equal(o.gemma_nested, 140); assert.equal(o.gemma_none, null, 'none stated: none assumed'); assert.equal(o.gemma_bad, null);
  assert.equal(o.qwen_profile, null, 'qwen3_5 states none'); assert.equal(o.missing_folder, null);
});
proves({ ...C, id: 'v68810.s1.0_3.the_worker_still_refuses_a_history_that_ends_on_the_user', sourceRef: 'scripts/locai-qwen-worker.py validate_prime' }, () => {
  const s = String.raw`
import importlib.util, sys, json
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
def code(f):
    try: f(); return None
    except w.WorkerError as e: return e.code
sysm = {"role": "system", "content": "x"}
TOOLS = [{"type": "function", "function": {"name": "x", "description": "a made-up tool", "parameters": {"type": "object", "properties": {}}}}]
call = {"role": "assistant", "content": "", "tool_calls": [{"id": "c", "type": "function", "function": {"name": "x", "arguments": "{}"}}]}
print(json.dumps([code(lambda: w.validate_prime({"messages": [sysm, {"role": "assistant", "content": "a"}, {"role": "user", "content": "hi"}]}, True)), code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}, call, {"role": "tool", "tool_call_id": "c", "content": "ok"}, {"role": "user", "content": "more"}], "tools": TOOLS}, True))]))`;
  const r = spawnSync(py, ['-I', '-c', s, join(root, 'scripts/locai-qwen-worker.py')], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
  assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout.trim().split('\n').at(-1)!), ['prime-messages', 'prime-messages'], 'ending on the user is refused, after a tool result too');
});

/* ───────────── (d) a Mac call LocAI cannot read ───────────── */
await provesAsync({ ...C, id: 'v68810.s1.0_3.a_mac_call_locai_cannot_read_is_answered_with_no_tools_and_never_ends_silent', sourceRef: 'turn/deepTools.ts runDeepTool (!macRun.length: turnTools undefined, NO_WORDS_LINE)' }, async () => {
  assert.equal(SEAT_NO_WORDS, NO_WORDS_LINE, 'deepSeat re-exports the same line');
  const call: DeepToolCall = { id: 'c-1', name: 'control_media', arguments: '{}' };
  const once = async (answer: string) => {
    const asked: TaiResponderContext[] = [], routes: Array<Record<string, any>> = [], said: string[] = [];
    const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { asked.push(c); return answer; } } as unknown as TaiResponder;
    const context = { turnIndex: 1, origin: 'typed', currentTurnId: 'p-1', sessionId: 's-p', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext;
    const out = await runDeepTool({ text: 'Pause.', words: '', calls: [call], keepTools: true, context, seat, deps: { replay: () => false, browsers: () => [] } as never });
    return { out, asked, routes, said };
  };
  const empty = await once('');
  assert.equal(empty.out, NO_WORDS_LINE, 'the seat said nothing: LocAI\'s own line'); assert.equal(empty.asked.length, 1, 'the seat was asked once more'); assert.equal(empty.asked[0]!.turnTools, undefined, 'with no tools');
  assert.ok(empty.said.join('').includes(NO_WORDS_LINE), 'and it was said'); assert.ok(empty.routes.some(r => r.answeredBy === 'none'), 'the record says LocAI answered');
  const words = await once('Paused.'); assert.equal(words.out, 'Paused.'); assert.equal(words.asked[0]!.turnTools, undefined);
});

for (const s of servers) s.close(); for (const c of children) c.kill();
finishEvidenceSuite('v68810-s1-gate-0-prime');
