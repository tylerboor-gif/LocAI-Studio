// v6.8.8.9 session 10, Lane W, Z6 — her kept start is not turned off by an accident, and a load without it heals once. $0: no model, no
// provider, no network beyond loopback; made-up sentences and numbers. Cause (proven in code): check_kept turned the prefix cache off for the
// whole load on any error in its own ask (`cached = -1`), as if her start had been measured and failed. Three halves:
//   1 the PRODUCTION worker (scripts/locai-qwen-worker.py serve()) spawned with the kept fixture (tests/support/qwen-worker-kept-fixture.py)
//     whose check's ask (her pinned start plus the one-letter turn, one token) errs, or is cut short (no reading), the first time: the cache
//     stays on, keptCheck.notChecked says why, a warm read is still served; at the start's next pin the check runs again and records its
//     reading; after that the start is remembered as before. An error first and then a completed reading below the bar: only that reading
//     turns the cache off.
//   2 scripts/local-loads.mjs: a kept check asked again writes a row for each new reading; the reload and warm-refused rows.
//   3 the real createQwenService over a stand-in worker process and stand-in /health bodies shaped as the real worker's (identity fixture
//     false): a load whose prefix cache is off writes a `reload` row with the worker's reason and loads that model once more, once per profile
//     per launcher start (the second load the same: it stays, status.keptStart says so with the reason); a turn in flight is never
//     interrupted (the reload waits for it); a reload while a seat hold is open reloads the held profile and the hold stays; a labelled
//     fixture is not reloaded; a warm read refused prime-unsupported writes a `warm-refused` row with the feature states then, once per worker
//     and reason.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createLocalLoads, readLocalLoads, reloadRow, warmRefusedRow } from '../../scripts/local-loads.mjs';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { SEAT_HOLD_HEADER } from '../../scripts/local-seat-hold.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const TOKEN = 'lane-w-kept-token';
const children: ChildProcess[] = [], servers: Server[] = [];
const dir = mkdtempSync(join(tmpdir(), 'locai-s10-lane-w-kept-'));
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/* ───────────── 1: the worker ───────────── */
/** The kept fixture, with the check's own ask (one token, the last message the worker's PRIME_TAILS[0]) failing the first time. */
const FLAKY = String.raw`
import importlib.util, os, sys
spec = importlib.util.spec_from_file_location("kept", sys.argv[1]); kept = importlib.util.module_from_spec(spec); spec.loader.exec_module(kept)
worker = kept.worker
MODE = os.environ.get("FLAKY_MODE", "error")
class Flaky(kept.KeptFixture):
    checks = 0
    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), tools=None):
        if max_tokens == 1 and messages[-1].get("content") == worker.PRIME_TAILS[0]:
            Flaky.checks += 1
            if Flaky.checks == 1 and MODE == "error":
                raise RuntimeError("made-up runtime error during the check")
            if Flaky.checks == 1 and MODE == "short":
                yield {"type": "context", "promptTokens": 1, "droppedMessages": 0}
                return   # cut short: no reading came back
        yield from super().generate(messages, max_tokens, cancel, image=image, sampling=sampling, keep=keep, tools=tools)
worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], int(os.environ.get("LOCAI_WORKER_PORT", "0")), Flaky)
`;
async function flakyWorker(mode: 'error' | 'short', cap: number | null = null) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: '/nonexistent/model', PYTHONUNBUFFERED: '1', FLAKY_MODE: mode, ...(cap === null ? {} : { LOCAI_FIXTURE_CACHE_CAP: String(cap) }) };
  const child = spawn(python, ['-c', FLAKY, join(root, 'tests/support/qwen-worker-kept-fixture.py')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const health = async () => (await fetch(`http://127.0.0.1:${port}/health`, { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'worker ready');
  const prime = async (body: unknown) => { const r = await fetch(`http://127.0.0.1:${port}/prime`, { method: 'POST', headers, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() as any }; };
  return { health, prime };
}
const fn = (name: string) => ({ type: 'function', function: { name, description: `${name} tool`, parameters: { type: 'object', properties: { q: { type: 'string' } } } } });
const TOOLS = [fn('look_up'), fn('read_calendar')];
const START = `You are TAI. Her made-up stable start. ${'A made-up line of her behaviour text. '.repeat(85)}`;
const PIN = { messages: [{ role: 'system', content: START }], tools: TOOLS, pin: true };

try {
  for (const mode of ['error', 'short'] as const) {
    await provesAsync({ ...C, id: `v6889.s10.z6.a_kept_check_that_${mode === 'error' ? 'errs' : 'is_cut_short'}_leaves_the_cache_on_and_is_asked_again_at_the_next_pin`, sourceRef: 'scripts/locai-qwen-worker.py serve() check_kept, prime (kept_retry)' }, async () => {
      const w = await flakyWorker(mode);
      const first = await w.prime(PIN);
      assert.equal(first.status, 200, JSON.stringify(first.json)); assert.equal(first.json.pinned, true);
      let h = await w.health(); let pc = h.features.prefixCache;
      assert.equal(pc.enabled, true, `not checked is not "failed": the cache stays on (${JSON.stringify(pc)})`);
      assert.equal(pc.keptCheck.cachedTokens, null, 'no reading');
      assert.match(pc.keptCheck.notChecked, mode === 'error' ? /made-up runtime error/ : /cut short/, 'the reason is kept where /health reports it');
      assert.equal(h.prime.supported, true, 'a warm read is still served');
      // the next pin of the same start: read and checked again, not remembered
      const second = await w.prime(PIN);
      assert.equal(second.status, 200); assert.equal(second.json.remembered, false, 'a start whose check did not complete is read again');
      h = await w.health(); pc = h.features.prefixCache;
      const interval = h.cacheSettings.checkpointIntervalTokens as number, boundary = second.json.boundaryTokens as number;
      assert.deepEqual(Object.keys(pc.keptCheck).sort(), ['boundaryTokens', 'cachedTokens', 'ms'], 'a completed reading, as before');
      assert.ok(pc.keptCheck.cachedTokens >= boundary - interval, `${pc.keptCheck.cachedTokens} of ${boundary}`); assert.equal(pc.enabled, true);
      // checked now: the same start is remembered again and the check is not asked a third time
      const third = await w.prime(PIN);
      assert.equal(third.json.remembered, true);
      assert.deepEqual((await w.health()).features.prefixCache.keptCheck, pc.keptCheck);
    });
  }
  await provesAsync({ ...C, id: 'v6889.s10.z6.only_a_completed_reading_below_the_bar_turns_the_cache_off', sourceRef: 'scripts/locai-qwen-worker.py serve() check_kept' }, async () => {
    const w = await flakyWorker('error', 2048);
    await w.prime(PIN);
    assert.equal((await w.health()).features.prefixCache.enabled, true, 'the error did not turn it off');
    const again = await w.prime(PIN);
    assert.equal(again.status, 200);
    const pc = (await w.health()).features.prefixCache;
    assert.equal(pc.enabled, false, 'the completed reading did'); assert.equal(pc.keptCheck.cachedTokens, 2048);
    assert.ok(pc.reason.includes('2048') && pc.reason.includes(String(again.json.boundaryTokens)), pc.reason);
  });
} finally {
  for (const c of children.splice(0)) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
}

/* ───────────── 2: the load record ───────────── */
proves({ ...C, id: 'v6889.s10.z6.the_load_record_writes_each_new_kept_reading_and_the_reload_and_warm_refused_rows', sourceRef: 'scripts/local-loads.mjs createLocalLoads.observe, reload, warmRefused, reloadRow, warmRefusedRow' }, () => {
  const path = join(dir, 'rows', 'loads.jsonl'); let t = 1000;
  const loads = createLocalLoads({ path, now: () => t });
  const feat = (on: boolean, why = 'made-up reason') => ({ enabled: on, reason: why });
  const health = (pc: Record<string, unknown>) => ({ state: 'ready', features: { prefixCache: pc, prefillAbort: feat(true), tools: feat(true) }, prime: { supported: pc.enabled === true, reason: String(pc.reason) } });
  loads.observe(health(feat(true, 'probe passed (memory only)')), { workerId: 7, profile: 'm', readyAt: 900 });
  const notChecked = { ...feat(true, 'probe passed (memory only)'), keptCheck: { boundaryTokens: 3500, cachedTokens: null, ms: 3, notChecked: 'the check\'s own ask failed: made-up' } };
  t = 1100; loads.observe(health(notChecked), { workerId: 7, profile: 'm', readyAt: 900 }); loads.observe(health(notChecked), { workerId: 7, profile: 'm', readyAt: 900 });
  const done = { ...feat(true, 'probe passed (memory only)'), keptCheck: { boundaryTokens: 3500, cachedTokens: 3450, ms: 40 } };
  t = 1200; loads.observe(health(done), { workerId: 7, profile: 'm', readyAt: 900 });
  const off = health(feat(false, 'no warm reuse on the probe (0 cached tokens)'));
  t = 1300; loads.reload({ profile: 'm', health: off });
  t = 1400; loads.warmRefused({ profile: 'm', health: off, reason: 'The prefix cache did not pass its probe on this Mac, so there is nothing to prime.' });
  const rows = readLocalLoads(path);
  assert.deepEqual(rows.map(r => r.kind), ['load', 'kept-check', 'kept-check', 'reload', 'warm-refused'], JSON.stringify(rows.map(r => r.kind)));
  assert.equal(rows[1].notChecked, 'the check\'s own ask failed: made-up'); assert.equal(rows[1].cachedTokens, null);
  assert.deepEqual([rows[2].cachedTokens, rows[2].prefixCacheOn, 'notChecked' in rows[2]], [3450, true, false]);
  assert.deepEqual(rows[3], { kind: 'reload', at: 1300, model: 'm', why: 'no warm reuse on the probe (0 cached tokens)', stage: 'load-probe', probeReusedTokens: null, keptCheck: null });
  assert.equal(rows[4].code, 'prime-unsupported'); assert.match(rows[4].why, /did not pass its probe/);
  assert.deepEqual(rows[4].features.prefixCache, { on: false, why: 'no warm reuse on the probe (0 cached tokens)' }); assert.deepEqual(rows[4].prime, { supported: false, why: 'no warm reuse on the probe (0 cached tokens)' });
  const failedCheck = reloadRow({ at: 1, profile: 'g', health: health({ ...feat(false, 'her stable start of 3500 tokens was kept and a turn reused 0 of them'), probeCachedTokens: 2048, keptCheck: { boundaryTokens: 3500, cachedTokens: 0, ms: 9 } }) });
  assert.deepEqual([failedCheck.stage, failedCheck.keptCheck, failedCheck.probeReusedTokens], ['kept-check', { boundaryTokens: 3500, cachedTokens: 0 }, 2048]);
  assert.equal(warmRefusedRow({ at: 1, profile: 'g', health: null, reason: 'x' }).features, null, 'no health: no states, never a guess');
});

/* ───────────── 3: the launcher ───────────── */
const home = mkdtempSync(join(tmpdir(), 'locai-s10-lane-w-home-'));
const realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
for (const folder of ['locai-qwen/model', 'locai-models/gemma-4-e4b-it-4bit']) { mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}'); }
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
type Pc = { enabled: boolean; reason: string; keptCheck?: Record<string, unknown> };
const ON: Pc = { enabled: true, reason: 'probe passed (memory only)' };
const PROBE_OFF: Pc = { enabled: false, reason: 'no warm reuse on the probe (0 cached tokens)' };

/** The launcher over stand-in worker processes; each worker's /health is the real worker's shape, its prefix cache from `cacheOf`. */
async function launcherWith(cacheOf: (spawnIndex: number, profile: string) => Pc, { fixture = false } = {}) {
  process.env.HOME = home;
  const spawned: string[] = [];
  let current: ChildProcess | null = null, gate: (() => void) | null = null;
  const pc: { now: Pc | null } = { now: null };
  const spawnImpl = (_py: string, _args: string[], o: { env: Record<string, string> }) => {
    spawned.push(o.env.LOCAI_LOCAL_MODEL);
    const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41995 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(c); current = c; pc.now = null; return c;
  };
  const healthBody = () => {
    const i = spawned.length - 1, profile = spawned[i];
    const cache = pc.now ?? cacheOf(i, profile);
    return { protocol: QWEN_PROTOCOL, state: 'ready', profile, identity: { id: `made-up/${profile}`, runtime: 'mlx-vlm', runtimeVersion: '0.0.0', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture, profile },
      features: { prefixCache: cache, prefillAbort: { enabled: true, reason: 'probe passed' }, tools: { enabled: true, reason: 'made-up parser' } }, prime: { supported: cache.enabled, reason: cache.reason } };
  };
  const fetchImpl = async (u: string, init?: RequestInit) => {
    const p = new URL(u).pathname;
    if (p === '/health') return new Response(JSON.stringify(healthBody()), { status: 200 });
    if (p === '/shutdown') { current?.kill('SIGTERM'); return new Response('{}', { status: 200 }); }
    if (p === '/prime') return new Response(JSON.stringify({ ok: false, profile: spawned.at(-1), error: { code: 'prime-unsupported', message: 'The prefix cache did not pass its probe on this Mac, so there is nothing to prime.' } }), { status: 409 });
    if (p === '/generate') {
      const body = JSON.parse(String(init!.body)), enc = new TextEncoder();
      const stream = new ReadableStream({ start(ctl) {
        ctl.enqueue(enc.encode(JSON.stringify({ type: 'started', requestId: body.requestId }) + '\n' + JSON.stringify({ type: 'text', text: 'Still ', requestId: body.requestId }) + '\n'));
        gate = () => { ctl.enqueue(enc.encode(JSON.stringify({ type: 'text', text: 'talking.', requestId: body.requestId }) + '\n' + JSON.stringify({ type: 'completed', metrics: {}, requestId: body.requestId }) + '\n')); ctl.close(); };
      } });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    return new Response('{}', { status: 404 });
  };
  const loadsPath = join(dir, `svc-${Math.random().toString(36).slice(2)}`, 'loads.jsonl');
  const svc = createQwenService({ selfRoot: root, envValue: () => '', spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false, loadsPath } as never);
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
  const st = async () => await svc.status() as Record<string, any>;
  const rows = () => readLocalLoads(loadsPath);
  return { svc, post, st, rows, spawned, base, release: () => gate?.(), setCache: (c: Pc) => { pc.now = c; } };
}
const settled = async (L: Awaited<ReturnType<typeof launcherWith>>, n: number) => {
  await until(L.st, s => L.spawned.length === n && s.state === 'ready' && !s.keptStart?.reloading, `${n} loads, ready, no reload waiting`);
  await delay(250); return L.st();
};

try {
  await provesAsync({ ...C, id: 'v6889.s10.z6.a_load_without_a_kept_start_is_recorded_and_loaded_once_more_and_no_second_time', sourceRef: 'scripts/locai-qwen-service.mjs status (watchKeptStart, keptStart), reloadWhenIdle; scripts/local-loads.mjs reload' }, async () => {
    const L = await launcherWith(() => PROBE_OFF);
    try {
      assert.equal((await L.post('/tai/local/launch', { profile: 'qwen3.5-4b' })).code, 202);
      let s = await settled(L, 2);
      assert.deepEqual(L.spawned, ['qwen3.5-4b', 'qwen3.5-4b'], 'loaded once more, the same model');
      assert.deepEqual(s.keptStart, { on: false, why: PROBE_OFF.reason, reloaded: true }, 'the second load is the same: it stays, and the selector has its line and reason');
      for (let i = 0; i < 5; i++) await L.st();
      await delay(300);
      assert.equal(L.spawned.length, 2, 'no second reload in this launcher start');
      const r = L.rows();
      assert.deepEqual(r.map(x => x.kind), ['load', 'reload', 'load'], JSON.stringify(r.map(x => x.kind)));
      assert.deepEqual([r[1].model, r[1].why, r[1].stage], ['qwen3.5-4b', PROBE_OFF.reason, 'load-probe'], 'the worker\'s own reason');
      // once per profile: Gemma, seated while the probe kit holds the seat, is reloaded once too (the launcher healing its own load)
      const hold = (await L.post('/tai/local/hold', { action: 'open', by: 'probe-kit' })).body.hold.id as string;
      assert.equal((await L.post('/tai/local/launch', { profile: 'gemma4-e4b' }, hold)).code, 202);
      s = await settled(L, 4);
      assert.deepEqual(L.spawned.slice(2), ['gemma4-e4b', 'gemma4-e4b']);
      assert.equal(s.configured.profile, 'gemma4-e4b'); assert.equal(s.seatHold?.by, 'probe-kit', 'the hold stays');
      assert.deepEqual(s.keptStart, { on: false, why: PROBE_OFF.reason, reloaded: true });
      // back to Qwen: already reloaded once in this launcher start, so it is not reloaded again
      assert.equal((await L.post('/tai/local/launch', { profile: 'qwen3.5-4b' }, hold)).code, 202);
      s = await settled(L, 5);
      assert.equal(L.spawned.length, 5); assert.deepEqual(s.keptStart, { on: false, why: PROBE_OFF.reason, reloaded: true });
    } finally { L.svc.shutdown(); }
  });

  await provesAsync({ ...C, id: 'v6889.s10.z6.a_turn_in_flight_is_not_interrupted_the_reload_waits_for_it', sourceRef: 'scripts/locai-qwen-service.mjs reloadWhenIdle, /tai/local/generate' }, async () => {
    const L = await launcherWith(() => ON);
    try {
      await L.post('/tai/local/launch', { profile: 'qwen3.5-4b' });
      let s = await settled(L, 1);
      assert.deepEqual(s.keptStart, { on: true, why: ON.reason, reloaded: false });
      const turn = fetch(`${L.base}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify({ requestId: 'turn-1', messages: [{ role: 'user', content: 'Hello' }], maxTokens: 32 }) });
      const res = await turn; assert.equal(res.status, 200);
      // her start is then found not kept by a completed check of her real start
      L.setCache({ enabled: false, reason: 'her stable start of 3500 tokens was kept and a turn reused 0 of them', keptCheck: { boundaryTokens: 3500, cachedTokens: 0, ms: 12 } });
      s = await L.st();
      assert.equal(s.keptStart.reloading, 'waiting', 'the reload waits: ' + JSON.stringify(s.keptStart));
      await delay(400);
      assert.equal(L.spawned.length, 1, 'nothing stopped while she is answering');
      L.release();
      const text = await res.text();
      assert.ok(text.includes('talking.') && text.includes('"completed"'), 'the turn finished whole: ' + text);
      s = await settled(L, 2);
      const r = L.rows();
      const reload = r.find(x => x.kind === 'reload')!;
      assert.deepEqual([reload.stage, reload.keptCheck], ['kept-check', { boundaryTokens: 3500, cachedTokens: 0 }]);
      assert.deepEqual(s.keptStart, { on: true, why: ON.reason, reloaded: true }, 'the second load kept her start');
    } finally { L.svc.shutdown(); }
  });

  await provesAsync({ ...C, id: 'v6889.s10.z6.a_labelled_fixture_is_not_reloaded_and_a_warm_read_refused_as_unsupported_writes_its_row', sourceRef: 'scripts/locai-qwen-service.mjs watchKeptStart (identity.fixture), /tai/local/prime (noteWarmRefused, profile)' }, async () => {
    const L = await launcherWith(() => PROBE_OFF, { fixture: true });
    try {
      await L.post('/tai/local/launch', { profile: 'qwen3.5-4b' });
      const s = await settled(L, 1);
      assert.deepEqual(s.keptStart, { on: false, why: PROBE_OFF.reason, reloaded: false }, 'a fixture\'s features are scripted: not reloaded');
      const prime = { messages: [{ role: 'system', content: 'You are TAI. A made-up start.' }] };
      const a = await L.post('/tai/local/prime', prime);
      assert.equal(a.code, 409); assert.equal(a.body.code, 'prime-unsupported'); assert.equal(a.body.profile, 'qwen3.5-4b', 'the refusal names the profile that answered');
      await until(() => L.rows(), rows => rows.some(x => x.kind === 'warm-refused'), 'the warm-refused row');
      await L.post('/tai/local/prime', prime); await delay(200);
      const r = L.rows();
      assert.deepEqual(r.map(x => x.kind), ['load', 'warm-refused'], 'one row per worker and reason: ' + JSON.stringify(r.map(x => x.kind)));
      assert.deepEqual(r[1].features.prefixCache, { on: false, why: PROBE_OFF.reason }, 'the worker\'s feature states at that moment');
      assert.equal(r[1].features.prefillAbort.on, true); assert.match(r[1].why, /did not pass its probe/);
    } finally { L.svc.shutdown(); }
  });
} finally {
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  for (const s of servers) { s.closeAllConnections(); s.close(); }
  rmSync(home, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s10 Lane W (Z6): her kept start is not turned off by an accident, and a load without it heals once');
