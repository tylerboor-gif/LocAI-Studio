// v6.8.8.9 session 7, Gate G (G1, G2) — a refused warm read keeps its code, and her stable start is proven at its real size once pinned. $0: no model,
// no provider, no network beyond loopback. Made-up sentences. Two halves:
//   G1  the real qwenResponder.ts over a stand-in launcher whose prime answers 409 {code: 'prime-busy'} (the worker's own refusal body), 503 with no
//       body, or no answer: the turn's record says warmRead.code ('prime-busy', 'http-503', 'no-answer'); a read that ran has no code. And the real
//       createQwenService's primeStats.codes counts each refusal by its code and lastCode names the last (a 200 adds none).
//   G2  the PRODUCTION worker (scripts/locai-qwen-worker.py serve()) spawned with a stand-in runtime (tests/support/qwen-worker-kept-fixture.py: the pin
//       fixture plus a prefix cache object that passed its load probe). Her pinned start is about 3,500 characters with tools. A cache that holds at most
//       2,048 "tokens" (the size of the load's probe) reports features.prefixCache.enabled false with a reason naming both numbers after the pinned prime,
//       keptCheck {boundaryTokens, cachedTokens, ms}, and a later prime is refused prime-unsupported; a cache that holds all of it stays enabled with
//       keptCheck.cachedTokens at or above the boundary less one checkpoint interval (read from the worker's own cacheSettings).
//       What only the owner's Mac can prove: that mlx-vlm's real cache keeps or drops her start at that size.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const TOKEN = 'kept-test-token';
const children: ChildProcess[] = [], servers: Server[] = [];
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/* ───────────── G1: the responder's record ───────────── */
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;   // rule 22: the profile file
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
type Body = Record<string, any>;
/** A launcher whose prime answers as `prime(body)` says; a Response, or a throw for no answer. */
function launcher(prime: (n: number) => Response) {
  let n = 0;
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return prime(++n);
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, primes: () => n };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
async function warmRecord(prime: (n: number) => Response): Promise<Record<string, any>> {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const L = launcher(prime);
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  await until(() => L.primes(), c => c >= 1, 'the warm read was asked'); await settle();
  const receipts: Array<Record<string, any>> = [];
  await q.respond('Tell me something.', { turnIndex: 1, origin: 'typed', currentTurnId: 'g-1', sessionId: 's-g', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext);
  await q.close!();
  return receipts.at(-1)!.warmRead as Record<string, any>;
}
const refusal = (status: number, code?: string) => new Response(JSON.stringify(code ? { ok: false, error: { code, message: 'made up' } } : {}), { status, headers: { 'Content-Type': 'application/json' } });

await provesAsync({ ...C, id: 'v6889.s7.g1.a_refused_warm_read_keeps_its_code_in_the_turns_record', sourceRef: 'qwenResponder.ts prime (lastWarm.code), the receipt\'s warmRead' }, async () => {
  const busy = await warmRecord(() => refusal(409, 'prime-busy'));
  assert.equal(busy.state, 'refused'); assert.equal(busy.code, 'prime-busy', JSON.stringify(busy));
  const flat = await warmRecord(() => new Response(JSON.stringify({ code: 'busy-generating' }), { status: 409 }));
  assert.equal(flat.code, 'busy-generating', 'a code at the top of the body is kept as well');
  const unsupported = await warmRecord(() => refusal(409, 'prime-unsupported'));
  assert.equal(unsupported.code, 'prime-unsupported');
  const bare = await warmRecord(() => refusal(503));
  assert.deepEqual([bare.state, bare.code], ['refused', 'http-503'], 'no code in the body: the status says');
  const crash = await warmRecord(() => refusal(500));
  assert.deepEqual([crash.state, crash.code], ['failed', 'http-500']);
  const silent = await warmRecord(() => { throw new TypeError('fetch failed'); });
  assert.deepEqual([silent.state, silent.code], ['failed', 'no-answer'], 'no answer at all');
  const long = await warmRecord(() => refusal(409, 'x'.repeat(100)));
  assert.equal(long.code.length, 40, 'a code only, at most 40 characters');
  const read = await warmRecord(() => new Response(JSON.stringify({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  assert.equal(read.state, 'read'); assert.ok(!('code' in read), 'a read that ran has no code');
});

/* ───────────── G1: the launcher counts the codes ───────────── */
const home = mkdtempSync(join(tmpdir(), 'locai-kept-home-'));
const realHome = process.env.HOME;
for (const [py, folder] of [['locai-qwen/.venv/bin/python', 'locai-qwen/model'], ['', 'locai-models/gemma-4-e4b-it-4bit']] as const) {
  if (py) { mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, py), ''); }
  mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}');
}
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

try {
  await provesAsync({ ...C, id: 'v6889.s7.g1.the_launcher_counts_a_refused_warm_read_by_its_code', sourceRef: 'scripts/locai-qwen-service.mjs notePrime (primeStats.codes, lastCode)' }, async () => {
    process.env.HOME = home;
    let answer: () => Response = () => new Response('{}', { status: 404 });
    let current: ChildProcess | null = null;
    const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41998 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
    const fetchImpl = async (u: string) => {
      const path = new URL(u).pathname;
      if (path === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready' }), { status: 200 });
      if (path === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
      if (path === '/prime') return answer();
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
      const sys = [{ role: 'system', content: 'Made-up stable start.' }];
      const ask = async (r: Response, n: number) => { answer = () => r; return post('/tai/local/prime', { messages: [{ role: 'system', content: `Made-up stable start ${n}.` }], tools: [] }); };
      await ask(refusal(409, 'prime-busy'), 1); await ask(refusal(409, 'prime-busy'), 2); await ask(refusal(409, 'prime-unsupported'), 3); await ask(refusal(500), 4);
      let s = (await svc.status()).primeStats;
      assert.deepEqual(s.codes, { 'prime-busy': 2, 'prime-unsupported': 1, 'http-500': 1 }, JSON.stringify(s.codes));
      assert.equal(s.lastCode, 'http-500'); assert.equal(s.asked, 4); assert.equal(s.refusedBusy, 2, 'the existing counters are as they were');
      await ask(new Response(JSON.stringify({ ok: true, remembered: false, promptTokens: 9, cachedPromptTokens: 0, boundaryTokens: 8, exactBoundary: true, ms: 1 }), { status: 200 }), 5);
      s = (await svc.status()).primeStats;
      assert.deepEqual(s.codes, { 'prime-busy': 2, 'prime-unsupported': 1, 'http-500': 1 }, 'a read adds no code'); assert.equal(s.read, 1); assert.equal(s.lastCode, 'http-500', 'lastCode is the last that was refused');
      void sys;
    } finally { svc.shutdown(); }
  });
} finally {
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
}

/* ───────────── G2: her start is proven at its real size once pinned ───────────── */
type Frame = Record<string, any> & { type: string };
async function startWorker(cap: number | null) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: '/nonexistent/model', PYTHONUNBUFFERED: '1', ...(cap === null ? {} : { LOCAI_FIXTURE_CACHE_CAP: String(cap) }) };
  const child = spawn(python, [join(root, 'tests/support/qwen-worker-kept-fixture.py')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); setTimeout(() => reject(new Error('worker printed no port')), 10_000); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  const health = async () => (await fetch(url('/health'), { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'worker ready');
  const post = async (path: string, body: unknown) => { const r = await fetch(url(path), { method: 'POST', headers, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() as any }; };
  return { health, post };
}
const fn = (name: string) => ({ type: 'function', function: { name, description: `${name} tool`, parameters: { type: 'object', properties: { q: { type: 'string' } } } } });
const TOOLS = [fn('look_up'), fn('read_calendar')];
/** About 3,500 characters with the tools: the fixture's boundary is characters, as its cache holds characters. */
const START = `You are TAI. Her stable start. ${'A made-up line of her behaviour text. '.repeat(85)}`;

try {
  await provesAsync({ ...C, id: 'v6889.s7.g2.a_cache_that_holds_2048_and_not_3500_turns_the_prefix_cache_off_with_both_numbers_and_a_later_prime_is_refused', sourceRef: 'scripts/locai-qwen-worker.py serve() check_kept, prime' }, async () => {
    const w = await startWorker(2048);
    assert.equal((await w.health()).features.prefixCache.enabled, true, 'it passed its load probe');
    const p = await w.post('/prime', { messages: [{ role: 'system', content: START }], tools: TOOLS, pin: true });
    assert.equal(p.status, 200, JSON.stringify(p.json)); assert.equal(p.json.pinned, true);
    const boundary = p.json.boundaryTokens as number; assert.ok(boundary > 3400 && boundary < 6000, `her start is about 3,500 (got ${boundary})`);
    const h = await w.health(), pc = h.features.prefixCache, interval = h.cacheSettings.checkpointIntervalTokens as number;
    assert.equal(pc.enabled, false, JSON.stringify(pc));
    assert.deepEqual(Object.keys(pc.keptCheck).sort(), ['boundaryTokens', 'cachedTokens', 'ms']);
    assert.equal(pc.keptCheck.boundaryTokens, boundary); assert.equal(pc.keptCheck.cachedTokens, 2048); assert.ok(2048 < boundary - interval, 'the cap is below the line the worker draws');
    assert.ok(pc.reason.includes(String(boundary)) && pc.reason.includes('2048'), `the reason names both numbers: ${pc.reason}`);
    assert.equal(h.prime.supported, false); assert.ok(String(h.prime.reason).includes('2048'));
    const later = await w.post('/prime', { messages: [{ role: 'system', content: `${START} Another start.` }], tools: TOOLS, pin: true });
    assert.equal(later.status, 409); assert.equal(later.json.error.code, 'prime-unsupported', JSON.stringify(later.json));
    const again = await w.post('/prime', { messages: [{ role: 'system', content: START }], tools: TOOLS, pin: true });
    assert.equal(again.json.error?.code, 'prime-unsupported', 'and the same start asked again');
  });

  await provesAsync({ ...C, id: 'v6889.s7.g2.a_cache_that_holds_the_whole_start_keeps_the_prefix_cache_on_and_records_the_check', sourceRef: 'scripts/locai-qwen-worker.py serve() check_kept' }, async () => {
    const w = await startWorker(null);
    const p = await w.post('/prime', { messages: [{ role: 'system', content: START }], tools: TOOLS, pin: true });
    assert.equal(p.status, 200, JSON.stringify(p.json)); assert.equal(p.json.pinned, true);
    const boundary = p.json.boundaryTokens as number, h = await w.health(), pc = h.features.prefixCache, interval = h.cacheSettings.checkpointIntervalTokens as number;
    assert.equal(pc.enabled, true, JSON.stringify(pc));
    assert.equal(pc.keptCheck.boundaryTokens, boundary); assert.ok(pc.keptCheck.cachedTokens >= boundary - interval, `${pc.keptCheck.cachedTokens} of ${boundary}`); assert.ok(pc.keptCheck.ms >= 0);
    assert.equal(h.prime.supported, true);
    const again = await w.post('/prime', { messages: [{ role: 'system', content: `${START} Another start.` }], tools: TOOLS, pin: true });
    assert.equal(again.status, 200, 'a later prime is still read'); 
    // the check runs once per pinned start: asking for the same start again leaves the recorded check as it was
    const first = JSON.stringify((await w.health()).features.prefixCache.keptCheck);
    await w.post('/prime', { messages: [{ role: 'system', content: START }], tools: TOOLS, pin: true });
    const second = (await w.health()).features.prefixCache.keptCheck;
    assert.equal(JSON.stringify(second), first, 'a start already checked is not asked again: the recorded check is as it was');
  });
} finally {
  for (const s of servers) { s.closeAllConnections(); await new Promise<void>(r => s.close(() => r())); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true });
}
await releaseKeptLocalWorker();
finishEvidenceSuite('v6.8.8.9 s7 Gate G: a refused warm read keeps its code; her pinned start is proven at its real size and a start a turn does not reuse turns the prefix cache off');
