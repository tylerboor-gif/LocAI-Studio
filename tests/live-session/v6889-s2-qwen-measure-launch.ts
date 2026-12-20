// v6.8.8.9 session 2, Gate A (A4): the launcher's measure launch (scripts/locai-qwen-service.mjs, POST /tai/local/launch with
// `checkpointInterval`). The real service over HTTP on loopback with the loopback guard, an injected spawnImpl (a sleeping stand-in
// process, as session 1's profile test does): nothing here loads a model. Made-up paths and ports.
// Proves: 256 reaches the spawned worker's env as LOCAI_QWEN_APC_CHECKPOINT_INTERVAL (over the configured value, which differs);
//   512 and 128 too; 300, 0, a string, a float, null-looking junk and an array are refused 422 and nothing is spawned; a launch without
//   it after a stop passes the configured env only; status().configured.measureInterval reports the interval while that worker
//   runs and null once stopped or when it was started without one; its `configured.cache` keeps the configured values; the
//   interval list is the three (512, 256, 128).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createQwenService, MEASURE_CHECKPOINT_INTERVALS } from '../../scripts/locai-qwen-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd(), dir = mkdtempSync(join(tmpdir(), 'locai-measure-'));
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const todaysConfig = { model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } };
const children: ChildProcess[] = [], servers: Server[] = [];
const model = (() => { const p = join(dir, 'model'); mkdirSync(p, { recursive: true }); writeFileSync(join(p, 'config.json'), JSON.stringify(todaysConfig)); return p; })();
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
type Env = Record<string, string>;
/** The real service, its spawn a sleeping stand-in that keeps the env it was given; served on loopback. */
async function rig(configured: Env = {}) {
  const spawned: Env[] = [];
  const spawnImpl = (_exe: string, _args: string[], o: { env?: Env }) => { spawned.push(o.env ?? {}); const c = spawn(python, ['-c', 'import time; time.sleep(30)'], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); return c; };
  const envValue = (k: string) => (k === 'LOCAI_QWEN_PYTHON' ? python : k === 'LOCAI_QWEN_MODEL_PATH' ? model : configured[k] ?? '');
  const svc = createQwenService({ selfRoot: root, envValue, platform: 'linux' as NodeJS.Platform, spawnImpl, loadTimeoutMs: 1000, autoRestart: false });
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body?: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return { code: r.status, body: await r.json() as Record<string, any> }; };
  return { svc, spawned, post };
}
const KEY = 'LOCAI_QWEN_APC_CHECKPOINT_INTERVAL';

try {
  await provesAsync({ claim: undefined as never, id: 'v6889.s2.a4.a_launch_with_checkpointInterval_256_reaches_the_spawned_workers_env_over_the_configured_value', evidence: 'production-behavior', sourceRef: 'locai-qwen-service.mjs handle /tai/local/launch → launch(interval) → launchOnce env' }, async () => {
    assert.deepEqual([...MEASURE_CHECKPOINT_INTERVALS], [512, 256, 128]);
    const { svc, spawned, post } = await rig({ [KEY]: '384', LOCAI_QWEN_APC_CHECKPOINT_ENTRIES: '6' });
    for (const interval of [256, 512, 128]) {
      const r = await post('/tai/local/launch', { checkpointInterval: interval }); assert.equal(r.code, 202, JSON.stringify(r.body)); assert.equal(r.body.ok, true);
      assert.equal(spawned.at(-1)![KEY], String(interval), `${interval} reached the env`); assert.equal(spawned.at(-1)!.LOCAI_QWEN_APC_CHECKPOINT_ENTRIES, '6', 'the rest of the cache env is the configured one');
      assert.equal((await svc.status()).configured.measureInterval, interval, 'status reports it while that worker runs');
      assert.equal((await svc.status()).configured.cache[KEY], '384', 'the configured setting is still reported as configured');
      await post('/tai/local/stop', {});
    }
    assert.equal(spawned.length, 3); svc.shutdown();
  });

  await provesAsync({ claim: undefined as never, id: 'v6889.s2.a4.an_interval_not_in_the_list_is_refused_422_and_nothing_is_spawned', evidence: 'production-behavior', sourceRef: 'locai-qwen-service.mjs handle: MEASURE_CHECKPOINT_INTERVALS' }, async () => {
    const { svc, spawned, post } = await rig();
    for (const bad of [300, 0, 1024, -256, 256.5, '256', '512', [256], {}, true, false]) {
      const r = await post('/tai/local/launch', { checkpointInterval: bad }); assert.equal(r.code, 422, `${JSON.stringify(bad)} is refused`); assert.match(String(r.body.error), /512, 256, 128/);
    }
    assert.equal(spawned.length, 0, 'nothing was spawned'); const st = await svc.status(); assert.equal(st.owned, false); assert.equal(st.configured.measureInterval, null); assert.equal(st.state, 'stopped');
    svc.shutdown();
  });

  await provesAsync({ claim: undefined as never, id: 'v6889.s2.a4.a_launch_without_it_after_a_stop_passes_the_configured_env_only_and_status_reports_no_measure_interval', evidence: 'production-behavior', sourceRef: 'locai-qwen-service.mjs launchOnce (interval null), status().configured.measureInterval' }, async () => {
    const configured = await rig({ [KEY]: '384' }), none = await rig();
    // measure, stop, then a plain launch
    let r = await configured.post('/tai/local/launch', { checkpointInterval: 128 }); assert.equal(r.code, 202); assert.equal(configured.spawned[0]![KEY], '128');
    assert.equal((await configured.svc.status()).configured.measureInterval, 128);
    r = await configured.post('/tai/local/stop', {}); assert.equal(r.code, 200); assert.equal((await configured.svc.status()).configured.measureInterval, null, 'null once stopped');
    r = await configured.post('/tai/local/launch', {}); assert.equal(r.code, 202); assert.equal(configured.spawned[1]![KEY], '384', 'the configured value, not the measure\'s');
    assert.equal((await configured.svc.status()).configured.measureInterval, null, 'a worker started without it reports none');
    await configured.post('/tai/local/stop', {});
    r = await configured.post('/tai/local/launch', { checkpointInterval: null }); assert.equal(r.code, 202, 'null is no interval'); assert.equal(configured.spawned[2]![KEY], '384');
    await configured.post('/tai/local/stop', {});
    // nothing configured at all: the measure's interval is the only one set, and a plain launch sets none
    r = await none.post('/tai/local/launch', { checkpointInterval: 256 }); assert.equal(none.spawned[0]![KEY], '256');
    await none.post('/tai/local/stop', {});
    r = await none.post('/tai/local/launch'); assert.equal(r.code, 202); assert.equal(KEY in none.spawned[1]!, false, 'no interval in the env: the worker\'s own default');
    assert.equal((await none.svc.status()).configured.measureInterval, null);
    // a launch while one is running changes nothing
    r = await none.post('/tai/local/launch', { checkpointInterval: 128 }); assert.equal(r.body.already, true); assert.equal(none.spawned.length, 2, 'no second worker');
    configured.svc.shutdown(); none.svc.shutdown();
  });
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  for (const s of servers) s.close();
  rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite("v6.8.8.9 s2 Gate A: the launcher's measure launch (checkpointInterval reaches the worker's env, others refused, a plain launch is as configured; stand-in process, no model)");
