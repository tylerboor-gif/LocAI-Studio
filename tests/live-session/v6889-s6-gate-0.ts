import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { HEARTBEAT_MS, HEARTBEAT_TIMEOUT_MS, MAIN_TICK_MS, MAIN_STUCK_MS, SILENCE_KILL_MS, mainLagOf, isStuck } from '../../scripts/tai-native/heartbeat.mjs';
import { exitCauseOf, memoryWasLow } from '../../scripts/tai-native/exit-record.mjs';
import { createQwenService, roomNote } from '../../scripts/locai-qwen-service.mjs';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { __resetWarmWalkForTests, runWarmWalk, warmingLine, warmWalkDone, warmWalkState, WARM_PART_LIMIT_MS } from '../../src/utils/tai/warmWalk';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, launcherSpeechBridge, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { createFixtureResponder } from '../../src/utils/tai/responder';
import type { TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

// v6.8.8.9 s6 Gate 0: a busy main thread is not a dead app, and a stuck one is told from a stopped one (0.1, 0.2); a warm part
// has its limit and the walk goes on (0.3); a sentence caught in a Voice restart is closed and she asks him to say it again (0.4);
// a model switch waits for the old process to be gone (0.5); the room check informs and never refuses (0.6); a stopped helper's
// late exit never reaches the next conversation (0.7). The real supervisor against the stand-in app, the real launcher service
// with stand-in workers, the real adapter with a stand-in LocAI Voice. Made-up data only.
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(10); } };
const fast = { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 };
const sup = (extra: Record<string, unknown> = {}) => createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: fast, helloTimeoutMs: 4000, ...extra });

/* ───────────────────────── 0.1 and 0.2: the heartbeat, off the main thread ───────────────────────── */
proves({ ...C, id: 'v6889s6.0_1.the_swift_constant_equals_the_mjs_one_and_the_bounds_are_the_ones_the_kickoff_names', sourceRef: 'BrokerCore.swift BROKER_MAIN_TICK_MS; heartbeat.mjs (rule 22)' }, () => {
  const swift = readFileSync('scripts/tai-native/Shared/BrokerCore.swift', 'utf8');
  const m = /let BROKER_MAIN_TICK_MS = (\d+)/.exec(swift);
  assert.ok(m, 'BrokerCore.swift holds BROKER_MAIN_TICK_MS'); assert.equal(Number(m![1]), MAIN_TICK_MS, 'the two lists are one');
  assert.deepEqual([MAIN_STUCK_MS, HEARTBEAT_MS, HEARTBEAT_TIMEOUT_MS, MAIN_TICK_MS, SILENCE_KILL_MS], [30_000, 1000, 3500, 250, 30_000]);   // s7 V1: SILENCE_KILL_MS is the one bound that ends an app
  assert.ok(MAIN_STUCK_MS > 15_300, 'above the longest start seen on his Mac (15.3 s)');
  assert.equal(mainLagOf({ mainLagMs: 4172.4 }), 4172); assert.equal(mainLagOf({}), null); assert.equal(mainLagOf({ mainLagMs: -1 }), null); assert.equal(mainLagOf(null), null);
  assert.equal(isStuck(30_001), true); assert.equal(isStuck(30_000), false); assert.equal(isStuck(null), false); assert.equal(isStuck(2000, 1500), true);
});

/* Each of these waits on real time with its own supervisor and stand-in app, so all three start now and run while the
   scenarios below do. Each is reported at the end of the file. */
const early = (run: () => Promise<void>) => { const p = run(); p.catch(() => undefined); return () => p; };
const busy = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'main-busy-6s'], heartbeatMs: 100, heartbeatTimeoutMs: 1000 });
  try {
    const st = await s.ensure('senses'); assert.equal(st.state, 'ready'); const pid = st.pid;
    const call = s.invoke('senses', 'system', 'ping', {}, { deadlineMs: 20_000 }).then(r => ({ ok: true as const, r }), e => ({ ok: false as const, e }));   // the main thread is held 6 s from here
    await until(() => (s.status().apps.senses.maxMainLagMs ?? 0) >= 5000, 'its main thread has been busy for 5 s', 9000);
    const mid = s.status().apps.senses;
    assert.equal(mid.state, 'ready', 'still ready while busy'); assert.equal(mid.pid, pid, 'the same process'); assert.equal(mid.exitCount, 0, 'no exit recorded'); assert.equal(mid.restarts, 0);
    assert.ok((mid.heartbeatAgeMs ?? 99999) < 1000, `pongs keep coming (${mid.heartbeatAgeMs} ms)`); assert.ok((mid.maxMainLagMs ?? 0) >= 5000 && (mid.maxMainLagMs ?? 0) < MAIN_STUCK_MS);
    const done = await call; assert.equal(done.ok, true, 'the call that waited for the main thread is answered');
    const end = s.status().apps.senses; assert.equal(end.exitCount, 0); assert.equal(end.state, 'ready'); assert.equal(end.pid, pid);
  } finally { await s.shutdown(); }
});
const silent = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'no-pong'], heartbeatMs: 50, heartbeatTimeoutMs: 250, silenceKillMs: 300 });   // s7 V1: only silenceKillMs ends an app
  try {
    const pid = (await s.ensure('senses')).pid;
    await until(() => s.status().apps.senses.exitCount >= 1, 'it is ended', 4000);
    const e = s.status().apps.senses.lastExit;
    assert.equal(e.byHeartbeat, true); assert.notEqual(e.byStuck, true); assert.equal(e.byLocAI, false);
    assert.equal(exitCauseOf({ lastExit: e, memory: { availableMb: 9000, pressure: 'normal' } }).cause, 'heartbeat');
    assert.notEqual(s.status().apps.senses.pid, pid, 'not the same process any more');
  } finally { await s.shutdown(); }
});
const stuck = early(async () => {
  const s = sup({ fixtureArgs: ['--behave', 'main-stuck'], heartbeatMs: 100, heartbeatTimeoutMs: 2000, mainStuckMs: 1500 });
  try {
    await s.ensure('senses');
    void s.invoke('senses', 'system', 'ping', {}, { deadlineMs: 600 }).catch(() => undefined);   // the first invoke holds its main thread for good
    await until(() => s.status().apps.senses.exitCount >= 1, 'it is ended as stuck', 8000);
    const e = s.status().apps.senses.lastExit;
    assert.equal(e.byStuck, true); assert.notEqual(e.byHeartbeat, true, 'its pongs kept coming: it was not stopped'); assert.ok(e.mainLagMs > 1500, `the lag is on the exit (${e.mainLagMs})`); assert.ok(e.maxMainLagMs >= e.mainLagMs);
    const cause = exitCauseOf({ lastExit: e, memory: { availableMb: 9000, pressure: 'normal' } });
    assert.equal(cause.cause, 'stuck'); assert.equal(cause.mainLagMs, e.mainLagMs);
  } finally { await s.shutdown(); }
});

/* ───────────────────────── 0.6: the cause of an exit ───────────────────────── */
proves({ ...C, id: 'v6889s6.0_6.an_exit_with_no_crash_report_and_no_jetsam_report_is_unknown_whatever_the_available_figure_says', sourceRef: 'exit-record.mjs exitCauseOf, memoryWasLow' }, () => {
  const base = { exitCodeKnown: false, exitCode: -1, uptimeMs: 5000 };
  for (const availableMb of [50, 1300, 9000]) {
    const warn = exitCauseOf({ lastExit: base, jetsam: { jetsamNamed: false }, memory: { availableMb, pressure: 'warning' } });
    assert.deepEqual([warn.cause, warn.memoryLow], ['unknown', true], `${availableMb} MB at warning`);
    const crit = exitCauseOf({ lastExit: base, memory: { availableMb, pressure: 'critical' } }); assert.deepEqual([crit.cause, crit.memoryLow], ['unknown', true]);
    const normal = exitCauseOf({ lastExit: base, jetsam: { jetsamNamed: false }, memory: { availableMb, pressure: 'normal' } });
    assert.deepEqual([normal.cause, normal.memoryLow], ['unknown', false], `${availableMb} MB at normal: no floor, no cause`);
  }
  const named = exitCauseOf({ lastExit: base, jetsam: { jetsamNamed: true }, memory: { availableMb: 9000, pressure: 'normal' } });
  assert.deepEqual([named.cause, named.jetsam, named.memoryLow], ['memory', true, true], 'macOS\'s own report names the app: memory');
  assert.equal(exitCauseOf({ lastExit: { ...base, crashReportNewer: true }, jetsam: { jetsamNamed: true }, memory: null }).cause, 'crash', 'a crash report still wins');
  assert.equal(exitCauseOf({ lastExit: { ...base, byStuck: true, mainLagMs: 31_000 }, jetsam: { jetsamNamed: true } }).cause, 'stuck');
  assert.equal(exitCauseOf({ lastExit: { ...base, byStuck: true, byHeartbeat: true } }).cause, 'stuck', 'stuck is said before heartbeat');
  assert.equal(exitCauseOf({ lastExit: { ...base, byLocAI: true, byStuck: true } }).cause, 'locai', 'LocAI\'s own stop is never blamed on anything else');
  assert.equal(exitCauseOf({}).cause, 'unknown');
  assert.equal(memoryWasLow({ availableMb: 1, pressure: 'normal' }), false); assert.equal(memoryWasLow({ availableMb: 99999, pressure: 'warning' }), true);
});

/* ───────────────────────── 0.3: a warm part cannot hold the microphone for ever ───────────────────────── */
await provesAsync({ ...C, id: 'v6889s6.0_3.a_voice_step_that_never_returns_ends_at_its_limit_the_walk_goes_on_and_the_microphone_would_open', sourceRef: 'warmWalk.ts runWarmWalk (limits), warmingLine, warmWalkDone' }, async () => {
  assert.deepEqual({ ...WARM_PART_LIMIT_MS }, { voice: 30_000, senses: 20_000, model: 150_000 });
  __resetWarmWalkForTests();
  const log: string[] = [];
  const t0 = Date.now();
  const walk = runWarmWalk({
    voice: () => { log.push('voice'); return new Promise(() => {}); },   // never returns
    senses: async () => { log.push('senses'); return { ok: true }; }, seatedModel: () => ({ key: 'made-up-b', label: 'Made Up B' }), model: async () => { log.push('model'); return 'ready'; },
    limits: { voice: 50 } });
  let opened = false; void warmWalkDone().then(() => { opened = true; });
  const end = await walk; await sleep(5);
  assert.ok(Date.now() - t0 < 3000, 'it ended at its limit, not at the default 30 s');
  assert.deepEqual(log, ['voice', 'senses', 'model'], 'senses and the model still ran, in order'); assert.deepEqual(end.order, ['voice', 'senses', 'model']);
  assert.deepEqual(end.parts, { voice: 'failed', senses: 'ready', model: 'ready' });   assert.deepEqual(end.outOfTime, ['voice']); assert.ok(Number.isFinite(end.partMs.voice) && end.partMs.voice! >= 40, `its time is kept (${end.partMs.voice})`);
  assert.match(end.reasons.voice ?? '', /^Her voice was not ready within \d+ s/);
  assert.equal(warmingLine(end), `${end.reasons.voice}. Typing to her works.`, 'the reason is in the composer\'s line');
  assert.equal(warmWalkState().done, true); assert.equal(opened, true, 'warmWalkDone resolved: the microphone would open');
});

/* ───────────────────────── 0.5 and 0.6: the launcher service, stand-in workers ───────────────────────── */
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string; memoryGb: number; modelFolder: string; python: string }> };
const homes: string[] = [], realHome = process.env.HOME; const children: ChildProcess[] = [], servers: Server[] = [];
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
type Svc = ReturnType<typeof createQwenService>;
async function svcRig(o: { script?: string; memoryNow?: () => Promise<{ availableMb: number; pressure: string } | null>; freeIdle?: () => Promise<string[]>; onSpawn?: (c: ChildProcess) => void } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'locai-s6-home-')); homes.push(home); process.env.HOME = home;
  for (const p of FILE.profiles) for (const f of [p.python, join(p.modelFolder, 'config.json')]) { const at = join(home, f.replace(/^~\//, '')); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, '{}'); }
  const spawned: Array<Record<string, string>> = [];
  const spawnImpl = (_exe: string, _args: string[], opt: { env?: Record<string, string> }) => {
    spawned.push(opt.env ?? {});
    const c = spawn(python, ['-c', o.script ?? 'import time; time.sleep(30)'], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); o.onSpawn?.(c); return c;
  };
  const svc: Svc = createQwenService({ selfRoot: process.cwd(), envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, loadTimeoutMs: 20_000, autoRestart: false,
    ...(o.memoryNow ? { memoryNow: o.memoryNow } : {}), ...(o.freeIdle ? { freeIdle: o.freeIdle } : {}) } as never);
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body?: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { code: r.status, body: await r.json() as Record<string, any> }; };
  return { svc, spawned, post };
}

try {
  await provesAsync({ ...C, id: 'v6889s6.0_5.a_switch_starts_the_second_model_only_after_the_first_process_has_exited', sourceRef: 'locai-qwen-service.mjs stop (waitGone: asked, SIGTERM, SIGKILL), lastStop; launch of another profile' }, async () => {
    const [A, B] = [FILE.profiles.find(p => p.key === FILE.default)!, FILE.profiles.find(p => p.key !== FILE.default)!];
    assert.ok(A && B, 'two profiles in the file');
    const log: string[] = []; let firstPid = 0;
    // the first worker ignores /shutdown (it has no port) and SIGTERM: it ends only on SIGKILL
    const stubborn = 'import signal, sys, time\nsignal.signal(signal.SIGTERM, signal.SIG_IGN)\nprint("made-up: ignoring", file=sys.stderr, flush=True)\ntime.sleep(120)';
    let n = 0, ignoring = false;
    const { svc, spawned, post } = await svcRig({ script: stubborn, onSpawn: c => { n++; const which = n; log.push(`spawn${which}`); if (which === 1) { firstPid = c.pid ?? 0; c.once('exit', () => log.push('exit1')); c.stderr!.once('data', () => { ignoring = true; }); } } });
    const a = await post('/tai/local/launch', { profile: A.key }); assert.equal(a.code, 202, JSON.stringify(a.body));
    await until(() => ignoring, 'the first worker ignores SIGTERM', 8000);   // it says so once its handler is in
    const b = await post('/tai/local/launch', { profile: B.key }); assert.equal(b.code, 202, JSON.stringify(b.body));
    assert.deepEqual(log, ['spawn1', 'exit1', 'spawn2'], 'the second worker was spawned strictly after the first process exited'); assert.equal(spawned.length, 2);
    assert.equal(spawned[1]!.LOCAI_LOCAL_MODEL, B.key);
    const st = await svc.status();
    assert.equal(st.lastStop.by, 'sigkill', 'asked, then SIGTERM, then SIGKILL'); assert.equal(st.lastStop.gone, true); assert.equal(st.lastStop.reason, 'switch-model'); assert.ok(st.lastStop.ms >= 4400, `it waited its bounds (${st.lastStop.ms} ms)`);
    assert.throws(() => process.kill(firstPid, 0), 'the first process is gone');
    svc.shutdown();   // teardown only: a stop would wait its bounds out again
  });

  for (const pressure of ['normal', 'warning', 'critical'] as const) {
    await provesAsync({ ...C, id: `v6889s6.0_6.with_far_less_memory_than_the_need_at_${pressure}_pressure_the_launch_starts_and_the_reading_is_kept`, sourceRef: 'locai-qwen-service.mjs launchOnce, roomAt, roomNote, lastRoom' }, async () => {
      const p = FILE.profiles[0]!; let freed = 0;
      const { svc, spawned, post } = await svcRig({ memoryNow: async () => ({ availableMb: 700, pressure }), freeIdle: async () => { freed++; return []; } });
      const r = await post('/tai/local/launch', { profile: p.key });
      assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(spawned.length, 1, 'her worker was spawned');
      assert.equal(JSON.stringify(spawned).includes('LOCAI_PREFIX_CACHE_MAX_GIB'), false, 'no spawn env carries a lowered prefix cache');
      const tight = pressure !== 'normal';
      assert.equal(typeof r.body.roomNote, tight ? 'string' : 'undefined', 'the note is in the body only at warning and critical');
      if (tight) { assert.equal(r.body.roomNote, roomNote(p as never, { availableMb: 700, pressure })); assert.match(r.body.roomNote, /Memory is tight right now \(0\.7 GB free; /); }
      assert.equal(freed, tight ? 1 : 0, 'an idle document worker is freed first only when pressure is not normal');
      const launch = (await svc.status()).lastRoom.launch;
      assert.deepEqual([launch.availableMb, launch.pressure, launch.needGb, launch.known], [700, pressure, p.memoryGb, true]);
      assert.equal(launch.note, tight ? r.body.roomNote : null);
      assert.equal((await svc.status()).lastRoom.profile, p.key);
      svc.shutdown();   // teardown only: no stop route, which waits 1.5 s before it signals a stand-in
    });
  }
} finally {
  for (const c of children) { try { c.kill('SIGKILL'); } catch { /* gone */ } }
  for (const s of servers) s.close();
  process.env.HOME = realHome; for (const d of homes) { try { rmSync(d, { recursive: true, force: true }); } catch { /* gone */ } }
}

/* ───────────────────────── 0.4: a sentence caught in a Voice restart is closed and gets her line ───────────────────────── */
/** A stand-in LocAI Voice whose every sentence ends. */
function helper() {
  let receive: (e: HelperEvent) => void = () => {}; const commands: any[] = [], posts: string[] = [];
  const ok = { ok: true, status: 200, body: {} };
  const bridge: SpeechBridge = { async get() { return ok; }, async events(cb, signal) { receive = e => { if (!signal.aborted) cb(e); }; },
    async post(path, body: any) {
      posts.push(path);
      if (body) { commands.push(body);
        if (body.cmd === 'hello') setTimeout(() => receive({ type: 'ready', transcriberAvailable: true }), 0);
        if (body.cmd === 'speak') { setTimeout(() => receive({ type: 'ttsStarted', utteranceId: body.utteranceId }), 0); setTimeout(() => receive({ type: 'ttsEnded', utteranceId: body.utteranceId, completed: true, heardText: body.text, heardMs: 5 }), 2); }
      }
      return ok; } };
  return { bridge, commands, deliver: (e: HelperEvent) => receive(e), launches: () => posts.filter(p => p === '/tai/speech/launch').length, speaks: () => commands.filter(c => c.cmd === 'speak') };
}

await provesAsync({ ...C, id: 'v6889s6.0_4.a_turn_open_when_voice_is_lost_is_closed_and_she_asks_him_to_say_it_again', sourceRef: 'appleSpeechAdapter onVoiceLost → closeOpenTurns, sayHostLine(VOICE_LOST_TURN_LINE)' }, async () => {
  const h = helper(), events: TaiSessionEvent[] = [];
  const c = new TaiSessionController({ adapters: { 'qwen-apple': () => createAppleSpeechAdapter({ bridge: h.bridge, responder: createFixtureResponder(), mode: 'qwen-apple' }) }, observe: e => { events.push(e); } });
  try {
    await c.start('qwen-apple', { capture: false });
    await until(() => c.getSnapshot().state === 'listening' || c.getSnapshot().state === 'idle', 'started', 4000);
    h.deliver({ type: 'partial', turnId: 'apple-u1', text: 'what is the weather like', cumulative: true } as HelperEvent);
    await until(() => c.getSnapshot().turns.some(t => t.role === 'user' && t.status === 'partial'), 'his words are on screen as a partial');
    assert.equal(c.getSnapshot().turns.filter(t => t.role === 'assistant').length, 0);
    h.deliver({ type: 'helperExited', code: null, signal: null, exit: { cause: 'crash', code: 1, signal: null, availableMb: 8000, pressure: 'normal', memoryLow: false } });
    await until(() => c.getSnapshot().voiceLost?.restart === 'ready', 'LocAI Voice started again');
    assert.equal(events.some(e => e.type === 'user.partial-withdrawn' && (e as any).turnId === 'apple-u1'), true, 'the open turn was closed');
    assert.equal(c.getSnapshot().turns.some(t => t.role === 'user' && t.status === 'partial'), false, 'the partial left the screen');
    await until(() => c.getSnapshot().turns.some(t => t.role === 'assistant' && t.generatedText === 'Sorry, I lost what you just said. Please say it again.'), 'her line');
    assert.equal(h.launches(), 2, 'one restart');
    assert.ok(h.speaks().some(s => s.text === 'Sorry, I lost what you just said. Please say it again.'), 'she said it aloud');
    // a voice lost with nothing open says no such line
    const before = c.getSnapshot().turns.filter(t => t.role === 'assistant').length;
    assert.equal(before, 1);
  } finally { await c.stop('test over'); }
});

await provesAsync({ ...C, id: 'v6889s6.0_4.a_voice_lost_with_no_turn_open_says_no_line', sourceRef: 'appleSpeechAdapter onVoiceLost (closeOpenTurns false)' }, async () => {
  const h = helper(), events: TaiSessionEvent[] = [];
  const c = new TaiSessionController({ adapters: { 'qwen-apple': () => createAppleSpeechAdapter({ bridge: h.bridge, responder: createFixtureResponder(), mode: 'qwen-apple' }) }, observe: e => { events.push(e); } });
  try {
    await c.start('qwen-apple', { capture: false });
    h.deliver({ type: 'helperExited', code: null, signal: null, exit: { cause: 'crash', code: 1, signal: null, availableMb: 8000, pressure: 'normal', memoryLow: false } });
    await until(() => c.getSnapshot().voiceLost?.restart === 'ready', 'LocAI Voice started again');
    await sleep(100);
    assert.equal(c.getSnapshot().turns.some(t => t.role === 'assistant'), false, 'no line when nothing of his was lost'); assert.equal(h.speaks().length, 0);
    assert.equal(events.some(e => e.type === 'user.partial-withdrawn'), false);
  } finally { await c.stop('test over'); }
});

/* ───────────────────────── 0.7 (cause): a stopped helper's late exit never reaches the next conversation ───────────────────────── */
await provesAsync({ ...C, id: 'v6889s6.0_7.a_helper_stopped_by_locai_does_not_end_the_next_conversation_and_its_exit_is_locai_own', sourceRef: 'locai-tai-services.mjs stop (stoppedByLocAI), helper exit (byLocAI; not delivered once a newer helper runs); appleSpeechAdapter ignores cause locai' }, async () => {
  const realFetch = globalThis.fetch;
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'legacy' } as Record<string, string>)[k] });
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const json = (code: number, body: unknown) => { res.statusCode = code; res.end(JSON.stringify(body)); };
    if (!(await services.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, { error: 'unknown' });
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const loopback = ((input: string, init?: RequestInit) => realFetch(`http://127.0.0.1:${port}${String(input).slice('/launcher'.length)}`, init)) as typeof fetch;
  const bridge = launcherSpeechBridge(loopback);
  try {
    // 1. the launcher's rule: after a stop, the delivered exit (if any) is LocAI's own
    const seen: HelperEvent[] = [], ac = new AbortController();
    assert.equal((await bridge.post('/tai/speech/launch')).ok, true);
    void bridge.events(e => seen.push(e), ac.signal).catch(() => undefined);
    await bridge.post('/tai/speech/command', { cmd: 'hello' }); await until(() => seen.some(e => e.type === 'ready'), 'ready');
    await bridge.post('/tai/speech/stop', {}); await sleep(400);
    for (const e of seen.filter(x => x.type === 'helperExited')) assert.equal((e as any).exit?.cause, 'locai', 'an exit LocAI asked for is cause locai, never memory or crash');
    ac.abort(); await until(() => services.tai!.status().subscribed === false, 'subscriber released');
    // 2. a stop and an immediate new conversation: the second reaches listening and gets no error
    for (let i = 0; i < 3; i++) {
      const a = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge }) } });
      await a.start('apple-local', { voiceId: (await createAppleSpeechAdapter({ bridge }).voices())[0].id });
      await until(() => a.getSnapshot().state === 'listening', 'A listening');
      await a.stop('test');
      const events: TaiSessionEvent[] = [];
      const b = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge }) }, observe: e => { events.push(e); } });
      await b.start('apple-local', { voiceId: (await createAppleSpeechAdapter({ bridge }).voices())[0].id });
      await until(() => b.getSnapshot().state === 'listening', 'B listening');
      await sleep(500);   // the old helper's exit (after its memory reading) would land in this window
      assert.equal(b.getSnapshot().state, 'listening', `round ${i}: still listening`); assert.equal(b.getSnapshot().error, undefined);
      assert.equal(events.some(e => e.type === 'error' || e.type === 'voice.lost'), false, `round ${i}: no error and no lost voice`);
      await b.stop('test over'); await until(() => !services.tai?.status().owned, 'helper stopped');
    }
  } finally { await bridge.post('/tai/speech/stop', {}).catch(() => undefined); await new Promise<void>(r => server.close(() => r())); }
});

await provesAsync({ ...C, id: 'v6889s6.0_1.an_app_whose_main_thread_is_busy_6_s_still_answers_pings_and_is_not_ended', sourceRef: 'supervisor.mjs startHeartbeat (pong mainLagMs); fixture-broker.mjs --behave main-busy-6s' }, busy);
await provesAsync({ ...C, id: 'v6889s6.0_2.an_app_that_answers_nothing_is_ended_as_heartbeat', sourceRef: 'supervisor.mjs startHeartbeat (no pong) → exitRecord byHeartbeat; fixture --behave no-pong' }, silent);
await provesAsync({ ...C, id: 'v6889s6.0_2.an_app_whose_main_thread_stays_blocked_past_the_bound_is_ended_as_stuck_with_its_lag', sourceRef: 'supervisor.mjs startHeartbeat (isStuck) → exitRecord byStuck, mainLagMs; exit-record.mjs exitCauseOf; fixture --behave main-stuck' }, stuck);

finishEvidenceSuite('v6.8.8.9 s6 Gate 0: the heartbeat off the main thread, stuck told from stopped, warm limits, a lost sentence closed, a switch waits for the old process, the room check informs, a stopped helper\'s late exit');
