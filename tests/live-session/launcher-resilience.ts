// v6.8.3.1 INFRA-01 — a broken speech pipe must never kill the shared launcher. Runs the real guarded routes over
// loopback HTTP in THIS process: an unhandled 'error' event would crash the test itself (as it crashes the launcher).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const until = async (cond: () => boolean, what: string, ms = 4000) => { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 15)); } };
let crashed: unknown = null;
/* Bounded execution: every request times out, every proof has a deadline, every step is named on stderr. */
const step = (name: string) => process.stderr.write(`  · ${name}\n`);
const deadline = <T,>(label: string, ms: number, run: () => Promise<T>) => Promise.race([run(), new Promise<never>((_, rej) => { const t = setTimeout(() => rej(new Error(`${label} exceeded ${ms} ms`)), ms); t.unref(); })]);
const helperPids = new Set<number>();
const killHelpers = () => { for (const pid of helperPids) { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } } helperPids.clear(); };
process.on('uncaughtException', (e) => { crashed = e; });

async function launcher() {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_GOVERNOR_PORT: String(19000 + Math.floor(Math.random() * 900)) } as Record<string, string>)[k] });
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const json = (code: number, body: unknown) => { if (!res.headersSent) res.statusCode = code; res.end(JSON.stringify(body)); };
    if (!(await services.handle(url, req, json, res))) json(404, { error: 'unknown' });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const call = (path: string, body?: unknown) => fetch(`http://127.0.0.1:${port}${path}`, body === undefined ? { headers: H, signal: AbortSignal.timeout(4000) } : { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
  const track = () => { const pid = services.tai?.status().pid; if (pid) helperPids.add(pid); };
  return { services, server, call, track, port, close: async () => { services.shutdown(); killHelpers(); server.closeAllConnections(); await deadline('server close', 3000, () => new Promise((r) => server.close(r))); } };
}
const healthy = async (call: (p: string, b?: unknown) => Promise<Response>) => {
  assert.equal((await call('/governor/status')).status, 200, 'an unrelated launcher route still answers');
  assert.equal((await call('/tai/speech/status')).status, 200, 'TAI status still answers');
};

await provesAsync({ claim: ['v6831.infra.async_epipe_contained', 'v6831.infra.fault_visible'], id: 'v6831.a.epipe_injection', evidence: ['production-behavior'], sourceRef: 'locai-tai-services safeWrite + stdin error owner (fault-injected EPIPE)' }, async () => {
  /* A child whose stdin fails asynchronously with EPIPE, exactly like a helper that died between writes. */
  const spawnImpl = (() => {
    const child = Object.assign(new EventEmitter(), { pid: 4242, stdout: new PassThrough(), stderr: new PassThrough(), exitCode: null as number | null,
      stdin: new Writable({ write(_c, _e, cb) { setImmediate(() => cb(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))); } }), kill() {} });
    return child;
  }) as never;
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_SPEECH_FIXTURE' ? '1' : undefined), spawnImpl });
  assert.equal(tai.launch().code, 202);
  assert.equal(tai.command({ cmd: 'hello' }).code, 202);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(crashed, null, 'the asynchronous EPIPE was owned, not thrown');
  assert.ok(tai.faults().some((f: { kind: string; code: string }) => f.kind === 'helper-stdin' && f.code === 'EPIPE'), 'the fault is recorded with its code');
  assert.equal(tai.command({ cmd: 'hello' }).code, 409, 'a dead stdin refuses further commands truthfully');
  assert.ok(tai.status().faults.length > 0, 'status exposes recent faults to the UI');
});

await provesAsync({ claim: ['v6831.infra.helper_death_isolated', 'v6831.infra.unrelated_routes_survive', 'v6831.infra.no_orphan_helper'], id: 'v6831.a.helper_killed', evidence: ['production-behavior'], sourceRef: 'HTTP /tai/speech/* + /governor/status with a real fixture helper killed mid-session' }, async () => {
  const L = await launcher();
  try {
    assert.equal((await L.call('/tai/speech/launch', {})).status, 202);
    await until(() => !!L.services.tai?.status().pid, 'helper running');
    process.kill(L.services.tai!.status().pid!, 'SIGKILL');                       // dies just before a command
    await until(() => !L.services.tai!.status().owned, 'exit observed');
    const r = await L.call('/tai/speech/command', { cmd: 'hello' });
    assert.equal(r.status, 409);
    await healthy(L.call);
    const st = await (await L.call('/tai/speech/status')).json();
    assert.equal(st.owned, false); assert.match(st.lastError, /exited/); assert.ok(st.faults.some((f: { kind: string }) => f.kind === 'helper-exit'));
    // Dies just before shutdown.
    assert.equal((await L.call('/tai/speech/launch', {})).status, 202);
    await until(() => !!L.services.tai?.status().pid, 'helper running again');
    process.kill(L.services.tai!.status().pid!, 'SIGKILL');
    const stopped = await (await L.call('/tai/speech/stop', {})).json();
    assert.equal(stopped.ok, true);
    await healthy(L.call);
    assert.equal(crashed, null);
  } finally { await L.close(); }
});

await provesAsync({ claim: ['v6831.infra.subscriber_disconnect_contained', 'v6831.infra.rapid_cycles'], id: 'v6831.a.subscriber_and_cycles', evidence: ['production-behavior'], sourceRef: 'events NDJSON subscriber abort during live output; start/stop/restart ×3' }, () => deadline('subscriber + cycles proof', 60_000, async () => {
  const L = await launcher();
  try {
    step('launch helper'); assert.equal((await L.call('/tai/speech/launch', {})).status, 202);
    await until(() => !!L.services.tai?.status().pid, 'helper running'); L.track();
    step('open event stream');
    const abort = new AbortController();
    const stream = await fetch(`http://127.0.0.1:${L.port}/tai/speech/events`, { headers: H, signal: AbortSignal.any([abort.signal, AbortSignal.timeout(4000)]) });
    assert.equal(stream.status, 200, 'the stream is live before any event (headers flushed)');
    const reader = stream.body!.getReader();
    step('receive a live event');
    await L.call('/tai/speech/command', { cmd: 'hello' });
    const first = await deadline('first event', 4000, () => reader.read());
    assert.match(new TextDecoder().decode(first.value), /"type":"ready"/);
    step('subscriber disconnects mid-stream'); abort.abort(); await reader.cancel().catch(() => undefined);
    for (let i = 0; i < 5; i++) await L.call('/tai/speech/command', { cmd: 'hello' });   // output now targets a closed socket
    await new Promise((r) => setTimeout(r, 80));
    step('health after disconnect'); await healthy(L.call);
    assert.equal(L.services.tai!.status().subscribed, false, 'the closed subscriber was released');
    for (let i = 0; i < 3; i++) {
      step(`cycle ${i + 1}: start → interrupt → stop`);
      await L.call('/tai/speech/launch', {}); await until(() => !!L.services.tai?.status().pid, `cycle ${i} running`); L.track();
      await L.call('/tai/speech/command', { cmd: 'start' });
      await L.call('/tai/speech/command', { cmd: 'interrupt' });
      assert.equal((await (await L.call('/tai/speech/stop', {})).json()).ok, true);
      await until(() => !L.services.tai!.status().owned, `cycle ${i} released`);
    }
    step('final health'); await healthy(L.call);
    assert.equal(L.services.tai!.status().owned, false, 'no leaked helper after cycles');
    assert.equal(crashed, null);
  } finally { await L.close(); }
}));

finishEvidenceSuite('v6.8.3.1 Gate A — launcher resilience (fixture helper; owner Mac repetition O-01 pending)');
/* Guaranteed bounded exit even if a socket or child outlived its owner. */
killHelpers();
setTimeout(() => process.exit(process.exitCode ?? 0), 2000).unref();
