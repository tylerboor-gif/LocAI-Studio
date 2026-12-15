// v6.8.8.9 session 4 Gate A (A1, A2) — her stable start is read as soon as a new worker is ready, and a turn that arrives
// during that read waits for it. $0: no model, no provider. Two halves:
//   worker   the PRODUCTION worker (scripts/locai-qwen-worker.py serve()) spawned with a stand-in runtime
//            (tests/support/qwen-worker-pin-fixture.py: the tools fixture plus a prefix cache with a slow, cancellable prime and a
//            pin_start that takes time). A turn sent while a pinned prime of its first message is still reading is answered with
//            cached prompt tokens above zero, the prime answers ok and pinned, health says it waited once; an unpinned prime in the
//            same place is still stopped by the turn (prime-yielded) and the turn starts from nothing.
//   service  the real createQwenService with a spawnImpl stand-in process and an injected fetch standing for the worker: a
//            pinned prime through /tai/local/prime is remembered per profile; after stop and a new launch of the same profile the
//            service sends /prime with pin: true and the same messages and tools once the worker reports ready, before any page
//            request; an unpinned prime is not remembered; another profile's launch sends none; primeStats.atReady counts it.
// What only the owner's Mac can prove (mlx-vlm's real pinned snapshot and the first turn's read): the PAUSE.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const TOKEN = 'pin-test-token';
const children: ChildProcess[] = [], servers: Server[] = [];
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/* ── worker half ── */
type Frame = Record<string, any> & { type: string };
async function startWorker() {
  const child = spawn(python, [join(root, 'tests/support/qwen-worker-pin-fixture.py')], { env: { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: '/nonexistent/model', PYTHONUNBUFFERED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); setTimeout(() => reject(new Error('worker printed no port')), 10_000); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  const health = async () => (await fetch(url('/health'), { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'worker ready');
  const post = async (path: string, body: unknown) => { const r = await fetch(url(path), { method: 'POST', headers, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() as any }; };
  const ask = async (body: unknown) => { const r = await fetch(url('/generate'), { method: 'POST', headers, body: JSON.stringify(body) }); const t = await r.text(); return { status: r.status, frames: (r.status === 200 ? t.trim().split('\n').map(l => JSON.parse(l)) : [JSON.parse(t)]) as Frame[] }; };
  return { health, post, ask };
}
const fn = (name: string) => ({ type: 'function', function: { name, description: `${name} tool`, parameters: { type: 'object', properties: { q: { type: 'string' } } } } });
const TOOLS = [fn('look_up'), fn('read_calendar')];
let n = 0;
const turn = (system: string) => ({ requestId: `r${++n}`, messages: [{ role: 'system', content: system }, { role: 'user', content: '__plain__' }], maxTokens: 32, tools: TOOLS });
const completed = (frames: Frame[]) => { const f = frames.at(-1)!; assert.equal(f.type, 'completed', JSON.stringify(f)); return f.metrics as Record<string, any>; };

/* ── service half ── */
const home = mkdtempSync(join(tmpdir(), 'locai-pin-home-'));
const realHome = process.env.HOME;
for (const [py, folder] of [['locai-qwen/.venv/bin/python', 'locai-qwen/model'], ['', 'locai-models/gemma-4-e4b-it-4bit']] as const) {
  if (py) { mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, py), ''); }
  mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}');
}
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
/** The real service; its spawn a sleeping stand-in that prints the protocol line, its fetch the worker (health ready, prime, generate). */
async function rig() {
  const log: Array<{ path: string; body?: any }> = [];
  let current: ChildProcess | null = null;
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41999 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
  const fetchImpl = async (u: string, o?: { body?: string }) => {
    const path = new URL(u).pathname, body = o?.body ? JSON.parse(o.body) : undefined;
    if (path === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready' }), { status: 200 });
    log.push({ path, body });
    if (path === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
    if (path === '/prime') return new Response(JSON.stringify({ ok: true, remembered: false, promptTokens: 9, cachedPromptTokens: 0, boundaryTokens: 8, exactBoundary: true, ms: 1, ...(body.pin === true ? { pinned: true } : {}) }), { status: 200 });
    if (path === '/generate') return new Response(JSON.stringify({ type: 'started' }) + '\n' + JSON.stringify({ type: 'completed', metrics: { promptTokens: 9, cachedPromptTokens: 8, outputTokens: 1 } }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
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
  const ready = async () => { await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready'); };
  return { svc, log, post, ready };
}

try {
  const w = await startWorker();
  const SYS = 'You are TAI. Her stable start.';
  const SLOW = `You are TAI. __slowprime__ stable start.`;

  await provesAsync({ ...C, id: 'v6889.s4.a2.a_turn_sent_mid_read_is_answered_with_cached_prompt_tokens_above_zero', sourceRef: 'scripts/locai-qwen-worker.py yield_prime (prime.pinning, PIN_WAIT_S), prime() pin_start before the lock is released' }, async () => {
    const reading = w.post('/prime', { messages: [{ role: 'system', content: SLOW }], tools: TOOLS, pin: true });
    await until(w.health, h => h.prime?.inFlight === true, 'the pinned prime is reading');
    assert.equal((await w.health()).prime.pinning, true, 'the read says it is a pinned one');
    const answered = await w.ask(turn(SLOW));
    assert.equal(answered.status, 200, 'the turn was answered, not refused');
    const m = completed(answered.frames);
    assert.ok(m.cachedPromptTokens > 0, `cached prompt tokens above zero, got ${m.cachedPromptTokens}`);
    assert.equal(answered.frames.find(f => f.type === 'metrics')!.cachedPromptTokens, m.cachedPromptTokens);
    const p = await reading;
    assert.equal(p.status, 200, JSON.stringify(p.json)); assert.equal(p.json.ok, true); assert.equal(p.json.pinned, true, 'the prime answered ok and pinned (not prime-yielded)');
    const h = (await w.health()).prime;
    assert.equal(h.waitedForPin, 1); assert.ok(h.lastPinWaitMs > 0, 'it says how long the turn waited'); assert.equal(h.yielded, 0, 'nothing was stopped');
    assert.deepEqual([h.inFlight, h.pinning], [false, false]);
  });

  await provesAsync({ ...C, id: 'v6889.s4.a2.an_unpinned_prime_is_still_stopped_by_a_turn_that_arrives_mid_read', sourceRef: 'scripts/locai-qwen-worker.py yield_prime: prime_cancel for a read that is not pinned' }, async () => {
    const other = `You are TAI. __slowprime__ unpinned start.`;
    const reading = w.post('/prime', { messages: [{ role: 'system', content: other }], tools: TOOLS });
    await until(w.health, h => h.prime?.inFlight === true, 'the unpinned prime is reading');
    assert.equal((await w.health()).prime.pinning, false);
    const t0 = Date.now(), answered = await w.ask(turn(other));
    assert.equal(answered.status, 200); assert.equal(completed(answered.frames).cachedPromptTokens, 0, 'the turn started from nothing: the read was stopped');
    assert.ok(Date.now() - t0 < 2500, `the turn did not wait for the whole read (${Date.now() - t0} ms)`);
    const p = await reading; assert.equal(p.status, 409); assert.equal(p.json.error.code, 'prime-yielded');
    const h = (await w.health()).prime; assert.equal(h.yielded, 1); assert.equal(h.waitedForPin, 1, 'unchanged by this turn');
  });

  await provesAsync({ ...C, id: 'v6889.s4.a1.a_pinned_prime_is_remembered_per_profile_and_sent_again_with_pin_to_the_next_worker_once_ready_before_any_page_request', sourceRef: 'scripts/locai-qwen-service.mjs pinnedStarts, pinAtReady, primeStats.atReady' }, async () => {
    process.env.HOME = home;
    const { svc, log, post, ready } = await rig();
    const sys = [{ role: 'system', content: 'Made-up stable start.' }];
    try {
      assert.equal((await post('/tai/local/launch')).code, 202); await ready();
      await delay(800);   // the first worker's own at-ready look finds nothing remembered and ends
      assert.equal((await svc.status()).primeStats.atReady ?? 0, 0, 'nothing was pinned yet: nothing is read at ready');
      assert.equal(log.filter(l => l.path === '/prime').length, 0);
      // an unpinned prime and a pinned one for another start are not what is remembered
      assert.equal((await post('/tai/local/prime', { messages: [{ role: 'system', content: 'Unpinned start.' }], tools: TOOLS })).code, 200);
      const pinned = await post('/tai/local/prime', { messages: sys, tools: TOOLS, pin: true }); assert.equal(pinned.code, 200); assert.equal(pinned.body.pinned, true);
      assert.equal((await post('/tai/local/stop')).code, 200);
      log.length = 0;

      // the same profile again
      assert.equal((await post('/tai/local/launch')).code, 202); await ready();
      await until(() => log.filter(l => l.path === '/prime').length, c => c === 1, 'the stable start is sent at ready');
      const sent = log.find(l => l.path === '/prime')!.body;
      assert.deepEqual(sent, { messages: sys, tools: TOOLS, pin: true }, 'the same messages and tools, pinned');
      await until(async () => (await svc.status()).primeStats.atReady, c => c === 1, 'atReady counted');
      const before = log.filter(l => l.path === '/generate').length; assert.equal(before, 0, 'no page request had been sent');
      const g = await fetch(`http://127.0.0.1:${(servers[0]!.address() as { port: number }).port}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify({ requestId: 'page1', messages: [...sys, { role: 'user', content: 'Hi' }], tools: TOOLS, maxTokens: 8 }) });
      assert.equal(g.status, 200); await g.text();
      assert.ok(log.findIndex(l => l.path === '/prime') < log.findIndex(l => l.path === '/generate'), 'the prime came before the first page request');
      const st = await svc.status(); assert.equal(st.primeStats.atReady, 1); assert.equal(st.primeStats.workerStarts, 2);
      assert.equal((await post('/tai/local/stop')).code, 200);
      log.length = 0;

      // another profile's launch sends none
      assert.equal((await post('/tai/local/launch', { profile: 'gemma4-e4b' })).code, 202); await ready();
      await delay(1200);   // longer than the at-ready look's first wait
      assert.equal((await svc.status()).configured.profile, 'gemma4-e4b');
      assert.equal(log.filter(l => l.path === '/prime').length, 0, 'nothing pinned for that profile: nothing sent');
      assert.equal((await svc.status()).primeStats.atReady, 1, 'still the one');
    } finally { svc.shutdown(); }
  });
} finally {
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
  for (const s of servers) { s.closeAllConnections(); await new Promise<void>(r => s.close(() => r())); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s4 Gate A: a turn that arrives during the pinned read waits for it; the new worker reads her stable start at ready');
