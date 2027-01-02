// v6.9.1 session 1, Gate 0 (0.2): a warm read runs only between turns, and the read of a start nobody waits for is stopped. The real
// qwenResponder.ts (prime, the floor's edges) over a stand-in launcher; the real scripts/locai-qwen-service.mjs (createQwenService,
// handle, pinAtReady) over a stand-in worker that answers /prime and /prime-yield as scripts/locai-qwen-worker.py does; the real
// localTextAdapter.ts and floor/turnFloor.ts. Made-up text, no model, 127.0.0.1 only. $0.
// Proves: no /prime is asked while a turn holds the floor and exactly one, with the same body, when it is free; a warm read in flight is
// aborted when a turn takes the floor and asked again after it; a dropped page request makes the launcher send /prime-yield, but not while
// another still waits for the same read; the launcher's own read at a worker's start steps aside for the page's read of a different start
// (no prime-busy) and is shared for the same one; a page request dropped while that happens leaves no read running; a typed turn holds the
// floor, also when it throws; two page reads of different starts still give the second 409 prime-busy.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { beginTurnFloor, endTurnFloor, turnFloor, turnFloorTaken, resetTurnFloorForTests } from '../../src/utils/tai/floor/turnFloor';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
type Body = Record<string, any>;
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 6000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(10)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}
/** Long enough for anything the step before it started to have arrived (all of it is on 127.0.0.1 or in this process). */
const settle = () => delay(120);

/* ───────────── the page: the responder over a stand-in launcher ───────────── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;   // rule 22
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const okRead = () => new Response(JSON.stringify({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
/** `hold(n)`: the n-th /prime stays unanswered until its fetch signal aborts it. */
function launcher(hold: (n: number) => boolean = () => false) {
  const primes: Body[] = [], signals: AbortSignal[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/generate')) {
      const body: Body = JSON.parse(String(init!.body));
      const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 40 }, { type: 'completed', metrics: { completionMs: 2 } }];
      return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    if (path.endsWith('/prime')) {
      primes.push(JSON.parse(String(init!.body))); signals.push(init!.signal!);
      if (!hold(primes.length)) return okRead();
      return new Promise<Response>((_, reject) => { const abort = () => reject(new DOMException('Aborted', 'AbortError')); init!.signal!.addEventListener('abort', abort, { once: true }); if (init!.signal!.aborted) abort(); });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, primes, signals };
}
// Made-up tools and rule: what the floor does to a warm read does not depend on which tools the seat offers.
const LIST = [{ type: 'function', function: { name: 'made_up', description: 'A made-up tool.', parameters: { type: 'object', properties: {} } } }];
const RULE = 'A made-up rule about the tools.';
type Q = TaiResponder & { primeNext(o: { history?: readonly TaiTurnV1[]; currentTurnId?: string; userText: string; reply: string; route: Record<string, unknown> }): void };
async function page(L: ReturnType<typeof launcher>, extra: Record<string, unknown> = {}) {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  return createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE, styleExamplesReady: async () => undefined, ...extra } as never) as unknown as Q;
}

await provesAsync({ ...C, id: 'v691.s1.0_2.no_warm_read_is_asked_while_a_turn_holds_the_floor_and_exactly_one_with_the_same_body_when_it_is_free', sourceRef: 'qwenResponder.ts prime (turnFloorTaken, floorEdges.free); floor/turnFloor.ts' }, async () => {
  resetTurnFloorForTests();
  const control = launcher(), c = await page(control);
  await c.prepare!(new AbortController().signal); await until(() => control.primes.length, n => n === 1, 'the read with no turn'); await c.close!();
  resetTurnFloorForTests();
  const L = launcher(); let changed: () => void = () => undefined;
  const q = await page(L, { subscribeSeatTools: (f: () => void) => { changed = f; return () => undefined; } });
  try {
    beginTurnFloor('errand-1');   // no local reply runs: an errand or a rule answers this turn
    await q.prepare!(new AbortController().signal); await settle(); changed(); await settle();
    assert.equal(L.primes.length, 0, 'nothing is read while the turn holds the floor');
    beginTurnFloor('turn-2'); endTurnFloor('errand-1'); await settle();
    assert.equal(L.primes.length, 0, 'an older turn ending does not free a newer turn\'s floor');
    endTurnFloor('turn-2'); await until(() => L.primes.length, n => n >= 1, 'read once the floor is free'); await settle();
    assert.equal(L.primes.length, 1, 'exactly one');
    assert.deepEqual(L.primes[0], control.primes[0], 'the body it would have had');
  } finally { await q.close!(); resetTurnFloorForTests(); }
});

await provesAsync({ ...C, id: 'v691.s1.0_2.a_warm_read_in_flight_is_aborted_at_once_when_a_turn_takes_the_floor_and_asked_again_after_it', sourceRef: 'qwenResponder.ts floorEdges.taken, prime finally' }, async () => {
  for (const held of ['a turn that lasts', 'a turn that ends in the same tick'] as const) {
    resetTurnFloorForTests();
    const L = launcher(n => n === 1), q = await page(L);
    try {
      await q.prepare!(new AbortController().signal); await until(() => L.primes.length, n => n === 1, 'the read began');
      assert.equal(L.signals[0]!.aborted, false);
      beginTurnFloor('t');
      assert.equal(L.signals[0]!.aborted, true, 'aborted at once');
      if (held === 'a turn that lasts') { await settle(); assert.equal(L.primes.length, 1, 'not asked again while the turn lasts'); }
      endTurnFloor('t');
      await until(() => L.primes.length, n => n >= 2, `asked again (${held})`); await settle();
      assert.equal(L.primes.length, 2, `once (${held})`); assert.deepEqual(L.primes[1], L.primes[0], 'the same read');
      assert.equal(L.signals[1]!.aborted, false);
    } finally { await q.close!(); resetTurnFloorForTests(); }
  }
});

await provesAsync({ ...C, id: 'v691.s1.0_2.the_read_of_the_next_turns_start_stopped_for_a_turn_is_asked_again_with_the_same_messages', sourceRef: 'qwenResponder.ts prime finally (fromNext, nextPrefix kept)' }, async () => {
  resetTurnFloorForTests();
  let holding = 0;   // the number of the read that stays unanswered (set once the turn is over)
  const L = launcher(n => n === holding), q = await page(L);
  const user = { id: 'c-0', role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text: 'Hello there.' } as unknown as TaiTurnV1;
  try {
    await q.prepare!(new AbortController().signal); await until(() => L.primes.length, n => n === 1, 'the first read'); await settle();
    // one reply of hers, so the next turn's system message is known (primeNext reads nothing before it)
    await q.respond('Hello there.', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-0', sessionId: 's-p', history: [], signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as never);
    await settle();
    const before = L.primes.length; holding = before + 1;
    q.primeNext({ history: [user], currentTurnId: 'c-0', userText: 'Hello there.', reply: 'Hi, Ty.', route: {} });
    await until(() => L.primes.length, n => n === holding, 'the read after the reply');
    const read = L.primes[before]!.messages;
    assert.deepEqual(read.map((m: Body) => m.role), ['system', 'user', 'assistant'], 'it carries the conversation');
    beginTurnFloor('t'); assert.equal(L.signals[before]!.aborted, true); await settle(); assert.equal(L.primes.length, before + 1); endTurnFloor('t');
    await until(() => L.primes.length, n => n >= before + 2, 'asked again'); await settle();
    assert.equal(L.primes.length, before + 2); assert.deepEqual(L.primes[before + 1]!.messages, read);
  } finally { await q.close!(); resetTurnFloorForTests(); }
});

await provesAsync({ ...C, id: 'v691.s1.0_2.a_pinned_start_stopped_by_her_own_turn_is_asked_again_after_that_turns_next_start_read_and_once_kept_not_again', sourceRef: 'qwenResponder.ts prime finally (pinMissed), pinStale' }, async () => {
  resetTurnFloorForTests();
  const L = launcher(n => n === 1), q = await page(L), history: TaiTurnV1[] = [];
  const turn = async (i: number) => {
    const id = `p-${i}`, text = `Made-up question ${i}.`;
    beginTurnFloor(id);
    await q.respond(text, { turnIndex: i, origin: 'typed', currentTurnId: id, sessionId: 's-pin', history: [...history], signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as never);
    endTurnFloor(id); await settle(); await settle();
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: i, updatedAt: i, text } as unknown as TaiTurnV1,
      { id: `a-${i}`, role: 'assistant', generatedText: 'Fine.', heardText: 'Fine.', delivery: 'completed', status: 'final', startedAt: i, updatedAt: i } as unknown as TaiTurnV1);
  };
  const shape = (from: number) => L.primes.slice(from).map(p => [p.pin === true, p.messages.length > 1]);
  try {
    await q.prepare!(new AbortController().signal); await until(() => L.primes.length, n => n === 1, 'the pinned read began');
    assert.equal(L.primes[0]!.pin, true);
    await turn(1);
    assert.equal(L.signals[0]!.aborted, true, 'her own turn stopped it');
    assert.deepEqual(shape(1), [[false, true], [true, false]], 'the next start, then the pinned start again');
    assert.deepEqual(L.primes[2], L.primes[0], 'the same start, with pin');
    for (const i of [2, 3]) { const before = L.primes.length; await turn(i); assert.deepEqual(shape(before), [[false, true]], `turn ${i}: kept, so not asked again`); }
  } finally { await q.close!(); resetTurnFloorForTests(); }
});

/* ───────────── the launcher: the real service over a stand-in worker ───────────── */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-v691-prime-')), realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
mkdirSync(join(home, 'locai-qwen/model'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/model/config.json'), '{}');
const TOOLS = [{ type: 'function', function: { name: 'made_up' } }];
const start = (name: string) => ({ messages: [{ role: 'system', content: `Made-up start ${name}.` }], tools: TOOLS });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

async function rig() {
  /** What the worker was asked, in order. */
  const log: Array<{ path: string; body: Body }> = [];
  const pending: Array<(r: Response) => void> = [];
  /** hold: /prime waits; yieldGate: /prime-yield answers only after it; deaf: that many yields find no read begun yet. */
  const ctl = { hold: false, deaf: 0, yieldGate: null as Promise<void> | null };
  const finish = () => pending.shift()?.(reply(200, { ok: true, remembered: false, promptTokens: 9, cachedPromptTokens: 0, boundaryTokens: 8, exactBoundary: true, ms: 2, pinned: true }));
  let current: ChildProcess | null = null;
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41999 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
  const fetchImpl = async (u: string, init?: RequestInit) => {
    const path = new URL(u).pathname, body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path === '/health') return reply(200, { protocol: QWEN_PROTOCOL, state: 'ready' });
    log.push({ path, body });
    if (path === '/shutdown') { while (pending.length) finish(); current?.kill(); return reply(200, {}); }
    if (path === '/prime') {
      return new Promise<Response>(r => { pending.push(r); if (!ctl.hold) finish(); });
    }
    if (path === '/prime-yield') {   // as scripts/locai-qwen-worker.py: { ok, yielding }, and the read ends 409 prime-yielded
      await ctl.yieldGate;
      if (ctl.deaf > 0) { ctl.deaf--; return reply(200, { ok: true, yielding: false }); }
      const yielding = pending.length > 0;
      pending.shift()?.(reply(409, { ok: false, error: { code: 'prime-yielded', message: 'A real turn arrived; the prime stopped and nothing was kept.' } }));
      return reply(200, { ok: true, yielding });
    }
    return reply(404, {});
  };
  const svc = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, fetchImpl, loadTimeoutMs: 8000, autoRestart: false, loadsPath: null } as never);
  const joined = new Set<string>(), gone = new Set<string>();   // by the test's own name for a request
  const server = createServer(async (req, res) => {
    const name = String(req.headers['x-test'] ?? '');
    res.once('close', () => gone.add(name));
    const on = res.on.bind(res);
    res.on = ((event: string, fn: (...a: unknown[]) => void) => { if (event === 'close') joined.add(name); return on(event, fn); }) as typeof res.on;   // the service listens: it counts this asker
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  let n = 0;
  const post = (path: string, body: unknown = {}) => {
    const name = `r${++n}`, ac = new AbortController();
    const done = fetch(`${base}${path}`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json', 'X-Test': name }, body: JSON.stringify(body), signal: ac.signal })
      .then(async r => ({ code: r.status, body: await r.json() as Body }), () => ({ code: 0, body: {} as Body }));
    return { name, done, drop: () => ac.abort() };
  };
  const asked = (path: string) => log.filter(l => l.path === path);
  const ready = async () => {
    assert.equal((await post('/tai/local/launch').done).code, 202);
    await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready');
  };
  const down = async () => { ctl.hold = false; ctl.yieldGate = null; while (pending.length) finish(); await (svc as any).shutdown(); };
  return { svc, log, asked, ctl, finish, post, ready, down, joined, gone };
}

try {
  process.env.HOME = home;

  await provesAsync({ ...C, id: 'v691.s1.0_2.a_dropped_page_request_stops_the_read_in_the_worker_but_not_while_another_still_waits_for_it', sourceRef: 'scripts/locai-qwen-service.mjs askPrime, stopPrime (/tai/local/prime)' }, async () => {
    const r = await rig();
    try {
      await r.ready(); r.ctl.hold = true;
      // one asker, dropped
      const a = r.post('/tai/local/prime', start('one'));
      await until(() => r.asked('/prime').length, n => n === 1, 'the worker began');
      a.drop(); await until(() => r.asked('/prime-yield').length, n => n >= 1, 'the worker is told to yield'); await settle();
      assert.equal(r.asked('/prime-yield').length, 1);
      // two share a read; one dropped
      r.log.length = 0;
      const b = r.post('/tai/local/prime', start('two'));
      await until(() => r.asked('/prime').length, n => n === 1, 'the worker began again: the dropped read is over');
      const c = r.post('/tai/local/prime', start('two')); await until(() => r.joined.has(c.name), x => x, 'the second shares it');
      b.drop(); await until(() => r.gone.has(b.name), x => x, 'the launcher saw the drop'); await settle();
      assert.equal(r.asked('/prime-yield').length, 0, 'one still waits: the read goes on');
      r.finish(); const got = await c.done;
      assert.equal(got.code, 200); assert.equal(got.body.shared, true); assert.equal(r.asked('/prime').length, 1);
      await settle(); assert.equal(r.asked('/prime-yield').length, 0, 'an answered request is not a dropped one');
      // two share a read; both dropped
      r.log.length = 0;
      const d = r.post('/tai/local/prime', start('three'));
      await until(() => r.asked('/prime').length, n => n === 1, 'the worker began');
      const e = r.post('/tai/local/prime', start('three')); await until(() => r.joined.has(e.name), x => x, 'the second shares it');
      e.drop(); await until(() => r.gone.has(e.name), x => x, 'saw the first drop'); await settle();
      assert.equal(r.asked('/prime-yield').length, 0);
      d.drop(); await until(() => r.asked('/prime-yield').length, n => n >= 1, 'the last one left: yield'); await settle();
      assert.equal(r.asked('/prime-yield').length, 1); assert.equal(r.asked('/prime').length, 1);
    } finally { await r.down(); }
  });

  await provesAsync({ ...C, id: 'v691.s1.0_2.the_launchers_own_read_at_a_workers_start_steps_aside_for_the_pages_different_start_and_is_shared_for_the_same', sourceRef: 'scripts/locai-qwen-service.mjs pinAtReady, /tai/local/prime (f.own, stopPrime)' }, async () => {
    const r = await rig();
    try {
      await r.ready();
      assert.equal((await r.post('/tai/local/prime', { ...start('A'), pin: true }).done).code, 200, 'a start pinned for this profile');
      assert.equal((await r.post('/tai/local/stop').done).code, 200);
      r.log.length = 0; r.ctl.hold = true;
      await r.ready(); await until(() => r.asked('/prime').length, n => n === 1, "the launcher's own read");
      assert.deepEqual(r.asked('/prime')[0]!.body, { ...start('A'), pin: true });
      r.ctl.deaf = 1;   // the worker has not begun the read when first told: it is told again
      const b = r.post('/tai/local/prime', { ...start('B'), pin: true });
      await until(() => r.asked('/prime').length, n => n === 2, "the page's read runs");
      assert.deepEqual(r.log.filter(l => l.path.startsWith('/prime')).map(l => l.path), ['/prime', '/prime-yield', '/prime-yield', '/prime']);
      r.finish(); const got = await b.done;
      assert.equal(got.code, 200, JSON.stringify(got.body)); assert.ok(!got.body.shared);
      let stats = (await r.svc.status() as Body).primeStats;
      assert.equal(stats.codes['prime-busy'], undefined, 'no prime-busy'); assert.equal(stats.refusedBusy, 0); assert.equal(stats.steppedAside, 1);
      // the same start: shared, the worker asked once
      assert.equal((await r.post('/tai/local/stop').done).code, 200);
      r.log.length = 0;
      await r.ready(); await until(() => r.asked('/prime').length, n => n === 1, "the launcher's own read of B");
      const same = r.post('/tai/local/prime', { ...start('B'), pin: true });
      await until(() => r.joined.has(same.name), x => x, 'the page joins it'); await settle();
      r.finish(); const shared = await same.done;
      assert.equal(shared.code, 200); assert.equal(shared.body.shared, true);
      assert.equal(r.asked('/prime').length, 1, 'asked once'); assert.equal(r.asked('/prime-yield').length, 0);
      stats = (await r.svc.status() as Body).primeStats;
      assert.equal(stats.codes['prime-busy'], undefined); assert.equal(stats.steppedAside, 1, 'unchanged');
    } finally { await r.down(); }
  });

  await provesAsync({ ...C, id: 'v691.s1.0_2.a_page_request_dropped_while_the_launchers_own_read_steps_aside_leaves_no_read_running', sourceRef: 'scripts/locai-qwen-service.mjs /tai/local/prime (await stopPrime, then askPrime)' }, async () => {
    const r = await rig();
    try {
      await r.ready();
      assert.equal((await r.post('/tai/local/prime', { ...start('A'), pin: true }).done).code, 200);
      assert.equal((await r.post('/tai/local/stop').done).code, 200);
      r.log.length = 0; r.ctl.hold = true;
      await r.ready(); await until(() => r.asked('/prime').length, n => n === 1, "the launcher's own read");
      let open: () => void = () => undefined; r.ctl.yieldGate = new Promise<void>(go => { open = go; });
      const b = r.post('/tai/local/prime', { ...start('B'), pin: true });
      await until(() => r.asked('/prime-yield').length, n => n === 1, 'stepping aside');
      b.drop(); await until(() => r.gone.has(b.name), x => x, 'the launcher saw the drop');   // a turn began
      open(); await delay(300);
      const reads = r.asked('/prime').length - 1, yields = r.asked('/prime-yield').length - 1;
      assert.ok(reads === 0 || yields >= 1, `the dropped request's start was sent to the worker ${reads} time(s) and it was told to yield ${yields} time(s): nobody waits for it and it reads on`);
    } finally { await r.down(); }
  });

  await provesAsync({ ...C, id: 'v691.s1.0_2.two_page_reads_of_different_starts_still_refuse_the_second_prime_busy', sourceRef: 'scripts/locai-qwen-service.mjs /tai/local/prime (one read at a time)' }, async () => {
    const r = await rig();
    try {
      await r.ready(); r.ctl.hold = true;
      const a = r.post('/tai/local/prime', start('one'));
      await until(() => r.asked('/prime').length, n => n === 1, 'the worker began');
      const other = await r.post('/tai/local/prime', start('two')).done;
      assert.equal(other.code, 409); assert.equal(other.body.code, 'prime-busy');
      assert.equal(r.asked('/prime-yield').length, 0, "a page's read is not stopped for another");
      r.finish(); assert.equal((await a.done).code, 200); assert.equal(r.asked('/prime').length, 1);
    } finally { await r.down(); }
  });
} finally {
  if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome;
  for (const s of servers) { s.closeAllConnections(); await new Promise<void>(r => s.close(() => r())); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true });
}

/* ───────────── a typed turn holds the floor ───────────── */
await provesAsync({ ...C, id: 'v691.s1.0_2.a_typed_turn_holds_the_floor_for_its_length_also_when_the_responder_throws', sourceRef: 'localTextAdapter.ts sendText (beginTurnFloor, endTurnFloor)' }, async () => {
  resetTurnFloorForTests();
  const seen: Array<[boolean, boolean]> = [], events: Body[] = [], waiting: Array<() => void> = [];
  const responder = { source: 'qwen-local', label: 'made up', streaming: true, model: { requested: 'm', resolved: 'm' },
    respond: async (text: string, context: { currentTurnId: string }) => {
      seen.push([turnFloorTaken(), turnFloor(context.currentTurnId) !== null]);
      if (text === 'throw') throw new Error('made up');
      if (text === 'wait') await new Promise<void>(r => waiting.push(r));
      return 'Fine.';
    } } as unknown as TaiResponder;
  const adapter = createLocalTextAdapter(responder);
  await adapter.connect({ sessionId: 's', signal: new AbortController().signal, sink: { emit: (e: Body) => { events.push(e); } } } as never);
  assert.equal(turnFloorTaken(), false);
  await adapter.sendText!('t-1', 'hello');
  assert.deepEqual(seen, [[true, true]], 'held inside respond, by this turn'); assert.equal(turnFloorTaken(), false, 'free after');
  await adapter.sendText!('t-2', 'throw');
  assert.deepEqual(seen.at(-1), [true, true]); assert.ok(events.some(e => e.type === 'error' && e.reason === 'made up')); assert.equal(turnFloorTaken(), false, 'free after a throw');
  // a second message while the first is answered: the first ending does not free the second's floor
  const first = adapter.sendText!('t-3', 'wait'), second = adapter.sendText!('t-4', 'wait');
  waiting[0]!(); await first; assert.equal(turnFloorTaken(), true, 'the newer turn still holds it');
  waiting[1]!(); await second; assert.equal(turnFloorTaken(), false);
  resetTurnFloorForTests();
});

finishEvidenceSuite('v691-s1-gate-0-prime');
