// v6.8.8.9 session 9, Gate 0 (0.2) — the record of every local load, and the reason beside a refused warm read. $0: no model, no provider,
// no network beyond loopback. Made-up health bodies, a temp folder for the record. Three halves:
//   1 scripts/local-loads.mjs createLocalLoads: a worker's first ready health writes one `load` row (model, seconds, every feature's on/off with the
//     worker's reason, the probe's reused tokens, the kept check, prime support); the same worker's later healths write nothing while nothing changes;
//     a feature that was on and is now off writes one `off` row with the worker's reason; the kept check's two numbers, when they first arrive, write
//     one `kept-check` row; a new worker is a new load row; only the last 50 rows are kept; a path that cannot be written never throws.
//   2 the real createQwenService (a stand-in worker process, loadsPath a temp file): GET /tai/local/loads answers the last rows, the load row written
//     on the first ready status read, the `off` row when the health says a feature went off; a service with loadsPath null keeps nothing.
//   3 the real qwenResponder.ts over a stand-in launcher whose prime answers 409 {ok:false, error:'...', code:'prime-unsupported'}: the next turn's
//     receipt warmRead carries code AND why (at most 120 characters, one line); a nested error {code, message} gives its message; a read that ran has none.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalLoads, featureStates, loadRow, readLocalLoads, LOCAL_LOADS_KEEP, LOCAL_LOAD_FEATURES } from '../../scripts/local-loads.mjs';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'locai-s9-loads-'));
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}
const feat = (enabled: boolean, reason = 'made-up reason') => ({ enabled, reason });
/** A made-up ready health: prefix cache, abort, tools on; the picture and audio checks as said. */
const health = (over: Record<string, any> = {}) => ({ state: 'ready', loadMs: 4100.4, selfCheckMs: 220, features: { prefixCache: { ...feat(true, 'probe reused 12 tokens'), probeCachedTokens: 12 }, prefillAbort: feat(true), tools: feat(true), audio: feat(false, 'no audio tower') }, visionCheck: { ok: true }, prime: { supported: true }, ...over });
let t = 1_800_000_000_000; const now = () => (t += 1000);
const ctx = (id: number, extra: Record<string, any> = {}) => ({ workerId: id, profile: 'gemma-4-e4b', launchedAt: 1_799_999_990_000, readyAt: 1_799_999_995_000, room: { availableMb: 9000.6, pressure: 'normal' }, ...extra });

proves({ ...C, id: 'v6889.s9.0_2.a_first_ready_health_writes_one_load_row_with_every_feature_and_its_reason', sourceRef: 'scripts/local-loads.mjs createLocalLoads.observe, loadRow, featureStates' }, () => {
  const path = join(dir, 'a', 'loads.jsonl'), loads = createLocalLoads({ path, now });
  loads.observe({ state: 'starting' }, ctx(1)); assert.equal(loads.rows().length, 0, 'a worker that is not ready is not a load');
  loads.observe(health(), ctx(1));
  const rows = loads.rows(); assert.equal(rows.length, 1, 'one load row');
  const r = rows[0];
  assert.equal(r.kind, 'load'); assert.equal(r.model, 'gemma-4-e4b'); assert.equal(r.seconds, 5); assert.equal(r.loadMs, 4100); assert.equal(r.selfCheckMs, 220);
  assert.deepEqual(r.memoryBefore, { availableMb: 9001, pressure: 'normal' });
  assert.deepEqual(Object.keys(r.features), [...LOCAL_LOAD_FEATURES], 'every feature, in the one list');
  assert.deepEqual(r.features.prefixCache, { on: true, why: 'probe reused 12 tokens' }); assert.deepEqual(r.features.audio, { on: false, why: 'no audio tower' });
  assert.deepEqual(r.features.pictures, { on: true, why: 'vision check passed' });
  assert.equal(r.probeReusedTokens, 12); assert.equal(r.keptCheck, null); assert.equal(r.prime.supported, true);
  loads.observe(health(), ctx(1)); loads.observe(health(), ctx(1));
  assert.equal(loads.rows().length, 1, 'the same worker with nothing changed writes nothing more');
  assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, 1);
  // not reported: unknown, never a made-up on or off
  const s = featureStates({ state: 'ready' }); assert.deepEqual(s.tools, { on: null, why: 'not reported' }); assert.deepEqual(s.pictures, { on: null, why: 'not checked at load' });
  const long = loadRow({ at: 1, profile: 'x'.repeat(80), health: health({ features: { tools: feat(true), prefixCache: feat(false, `${'why '.repeat(60)}`) } }), launchedAt: 0, readyAt: 1500 });
  assert.equal(long.model.length, 40); assert.ok(long.features.prefixCache.why.length <= 120 && !long.features.prefixCache.why.includes('\n'), 'the worker\'s reason is one short line');
});

proves({ ...C, id: 'v6889.s9.0_2.a_feature_that_goes_off_and_the_kept_check_each_write_one_row_naming_why', sourceRef: 'scripts/local-loads.mjs createLocalLoads.observe (off, kept-check)' }, () => {
  const path = join(dir, 'b', 'loads.jsonl'), loads = createLocalLoads({ path, now });
  loads.observe(health(), ctx(7));
  const off = health({ features: { ...health().features, prefixCache: { ...feat(false, 'kept start 3500 tokens, cache holds 2048'), keptCheck: { boundaryTokens: 3500, cachedTokens: 0, ms: 90 } } } });
  loads.observe(off, ctx(7));
  const rows = loads.rows();
  assert.deepEqual(rows.map(r => r.kind), ['load', 'off', 'kept-check'], 'a feature that was on and is now off, and the kept check, each once: ' + JSON.stringify(rows.map(r => r.kind)));
  assert.equal(rows[1].feature, 'prefixCache'); assert.equal(rows[1].why, 'kept start 3500 tokens, cache holds 2048', 'the worker\'s own reason');
  assert.ok(Number.isFinite(rows[1].sinceLoadS), 'and how long after the load');
  assert.deepEqual([rows[2].boundaryTokens, rows[2].cachedTokens, rows[2].ms, rows[2].prefixCacheOn], [3500, 0, 90, false]);
  loads.observe(off, ctx(7)); loads.observe(off, ctx(7));
  assert.equal(loads.rows().length, 3, 'said once, not on every health read');
  // a feature that was never on is not "turned off" (audio was off at load)
  assert.ok(!rows.some(r => r.kind === 'off' && r.feature === 'audio'));
  // a new worker is a new load
  loads.observe(health(), ctx(8)); assert.equal(loads.rows().at(-1)!.kind, 'load'); assert.equal(loads.rows().length, 4);
});

proves({ ...C, id: 'v6889.s9.0_2.the_record_keeps_the_last_fifty_rows_and_a_path_that_cannot_be_written_never_stops_a_load', sourceRef: 'scripts/local-loads.mjs LOCAL_LOADS_KEEP, write' }, () => {
  const path = join(dir, 'c', 'loads.jsonl'), loads = createLocalLoads({ path, now });
  for (let i = 1; i <= LOCAL_LOADS_KEEP + 7; i++) loads.observe(health(), ctx(i));
  const rows = readLocalLoads(path, 500);
  assert.equal(rows.length, LOCAL_LOADS_KEEP, 'only the last 50 rows are kept');
  assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, LOCAL_LOADS_KEEP, 'and the file itself is trimmed, not just the read');
  assert.equal(readLocalLoads(path, 3).length, 3, 'a limit gives the last few');
  assert.deepEqual(readLocalLoads(join(dir, 'none.jsonl')), []); assert.deepEqual(createLocalLoads({ path: null }).rows(), []);
  const blocked = join(dir, 'file-not-folder'); writeFileSync(blocked, 'x');
  const bad = createLocalLoads({ path: join(blocked, 'sub', 'loads.jsonl'), now });
  assert.doesNotThrow(() => bad.observe(health(), ctx(1)), 'a record that cannot be written never stops a load');
});

/* ───────────── 2: the service and its route ───────────── */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-s9-loads-home-'));
const realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
for (const folder of ['locai-qwen/model', 'locai-models/gemma-4-e4b-it-4bit']) { mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}'); }
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function service(loadsPath: string | null, healthNow: () => Record<string, any>) {
  process.env.HOME = home;
  let current: ChildProcess | null = null;
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41997 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
  const fetchImpl = async (u: string) => {
    const p = new URL(u).pathname;
    if (p === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, ...healthNow() }), { status: 200 });
    if (p === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
    return new Response('{}', { status: 404 });
  };
  const svc = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false, loadsPath } as never);
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const get = async (path: string) => { const r = await fetch(`${base}${path}`, { headers: H }); return { code: r.status, body: await r.json() as Record<string, any> }; };
  const post = async (path: string) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: '{}' }); return r.status; };
  return { svc, get, post };
}

try {
  await provesAsync({ ...C, id: 'v6889.s9.0_2.the_launcher_writes_a_load_row_at_ready_an_off_row_when_a_feature_goes_off_and_answers_GET_loads', sourceRef: 'scripts/locai-qwen-service.mjs status (loads.observe), handle /tai/local/loads' }, async () => {
    const path = join(dir, 'svc', 'loads.jsonl');
    let h: Record<string, any> = health();
    const { svc, get, post } = await service(path, () => h);
    try {
      assert.equal(await post('/tai/local/launch'), 202);
      await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready');
      let r = await get('/tai/local/loads'); assert.equal(r.code, 200);
      assert.deepEqual(r.body.rows.map((x: any) => x.kind), ['load'], 'the load row, once, however often status was read: ' + JSON.stringify(r.body));
      assert.equal(r.body.rows[0].features.prefixCache.on, true);
      h = health({ features: { ...health().features, prefixCache: feat(false, 'cache dropped the kept start') } });
      await svc.status();
      r = await get('/tai/local/loads?limit=10');
      assert.deepEqual(r.body.rows.map((x: any) => x.kind), ['load', 'off']); assert.equal(r.body.rows[1].why, 'cache dropped the kept start');
      assert.equal((await get('/tai/local/loads?limit=1')).body.rows.length, 1, 'a limit gives the last rows');
      assert.deepEqual(readLocalLoads(path).map(x => x.kind), ['load', 'off'], 'and they are on the disk where the probe reads them');
    } finally { svc.shutdown(); }
  });
  await provesAsync({ ...C, id: 'v6889.s9.0_2.a_service_given_no_path_keeps_nothing_and_still_answers', sourceRef: 'scripts/locai-qwen-service.mjs loadsPath null' }, async () => {
    const { svc, get, post } = await service(null, () => health());
    try {
      assert.equal(await post('/tai/local/launch'), 202); await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready');
      assert.deepEqual((await get('/tai/local/loads')).body, { rows: [] });
    } finally { svc.shutdown(); }
  });
} finally { if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome; }

/* ───────────── 3: warmRead.why ───────────── */
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
function launcher(prime: () => Response) {
  let n = 0;
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Record<string, any> = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { n++; return prime(); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, primes: () => n };
}
async function warmRecord(prime: () => Response): Promise<Record<string, any>> {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const L = launcher(prime);
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  await until(() => L.primes(), c => c >= 1, 'the warm read was asked'); await delay(40);
  const receipts: Array<Record<string, any>> = [];
  await q.respond('Tell me something.', { turnIndex: 1, origin: 'typed', currentTurnId: 'z-1', sessionId: 's-z', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext);
  await q.close!();
  return receipts.at(-1)!.warmRead as Record<string, any>;
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
await provesAsync({ ...C, id: 'v6889.s9.0_2.a_refused_warm_read_keeps_the_workers_reason_beside_its_code', sourceRef: 'qwenResponder.ts prime (lastWarm.why), the receipt\'s warmRead' }, async () => {
  const flat = await warmRecord(() => reply(409, { ok: false, error: 'the cache did not keep the 3500 token start', code: 'prime-unsupported' }));
  assert.equal(flat.state, 'refused'); assert.equal(flat.code, 'prime-unsupported'); assert.equal(flat.why, 'the cache did not keep the 3500 token start', JSON.stringify(flat));
  const nested = await warmRecord(() => reply(409, { ok: false, error: { code: 'prime-busy', message: 'a reply   is\nrunning' } }));
  assert.deepEqual([nested.code, nested.why], ['prime-busy', 'a reply is running'], 'the nested message, on one line');
  const long = await warmRecord(() => reply(409, { ok: false, error: 'w'.repeat(300), code: 'prime-unsupported' }));
  assert.equal(long.why.length, 120, 'at most 120 characters');
  const bare = await warmRecord(() => reply(503, {}));
  assert.equal(bare.code, 'http-503'); assert.ok(!('why' in bare), 'no reason given, none made up');
  const read = await warmRecord(() => reply(200, { ok: true, remembered: false, ms: 5, boundaryTokens: 9 }));
  assert.equal(read.state, 'read'); assert.ok(!('why' in read) && !('code' in read), 'a read that ran has neither');
});

for (const c of children) c.kill(); for (const s of servers) s.close();
rmSync(dir, { recursive: true, force: true }); rmSync(home, { recursive: true, force: true });
finishEvidenceSuite('v6889-s9-gate-0-loads');
