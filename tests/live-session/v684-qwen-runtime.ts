import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd(), dir = mkdtempSync(join(tmpdir(), 'locai-qwen-contract-'));
mkdirSync(join(dir, 'model'));
writeFileSync(join(dir, 'model/config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } }));
const delay = (ms = 20) => new Promise(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, test: (v: T) => boolean, label: string) {
  const end = Date.now() + 5000;
  while (Date.now() < end) { const value = await fn(); if (test(value)) return value; await delay(); }
  throw new Error(`Timed out: ${label}`);
}
let spawns = 0;
const children: ReturnType<typeof spawn>[] = [];
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const opts = { selfRoot: root, envValue: (k: string) => ({ LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, 'model') }[k]),
  cancelGraceMs: 750, loadTimeoutMs: 4000,
  spawnImpl: (_exe: string, _args: string[], o: Parameters<typeof spawn>[2]) => {
    spawns++; assert.equal(o?.env?.HF_HUB_OFFLINE, '1'); assert.equal(o?.env?.TRANSFORMERS_OFFLINE, '1');
    assert.equal(o?.env?.GEMINI_API_KEY, undefined); assert.equal(o?.env?.XAI_API_KEY, undefined);
    const c = spawn(python, [join(root, 'tests/support/qwen-worker-fixture.py')], o); children.push(c); return c;
  } };
const local = createLocalServices(opts);
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (!await local.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
const port = (server.address() as { port: number }).port;
const call = (path: string, body?: unknown, extra: Record<string, string> = {}) => fetch(`http://127.0.0.1:${port}/tai/local/${path}`, {
  method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json', ...extra }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const status = async () => (await call('status')).json();
const ready = () => until(status, s => s.state === 'ready', 'readiness');
const request = (requestId: string, text = 'Hello') => ({ requestId, messages: [{ role: 'system', content: 'Test only' }, { role: 'user', content: text }], maxTokens: 32 });
try {
  await provesAsync({ claim: ['v684.a01', 'v684.a02', 'v684.a06'], id: 'v684.runtime.guarded_owned_launch', evidence: 'production-behavior', sourceRef: 'createLocalServices → Qwen service → production worker HTTP server, injected fixture runtime' }, async () => {
    assert.equal((await call('launch', {}, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await fetch(`http://127.0.0.1:${port}/tai/local/status`)).status, 403);
    const results = await Promise.all([call('launch', {}), call('launch', {}), call('launch', {})]);
    assert.ok(results.every(x => x.status === 202)); assert.equal(spawns, 1);
    const s = await ready(); assert.equal(s.health.identity.fixture, true); assert.equal(s.health.identity.id, 'mlx-community/Qwen3.5-4B-MLX-4bit');
    assert.equal(s.configured.contextTokens, 16384); assert.equal(s.owned, true);
    assert.equal((await fetch(`http://127.0.0.1:${s.port}/health`)).status, 403, 'worker token is required even on loopback');
  });
  await provesAsync({ claim: ['v684.a03', 'v684.a05'], id: 'v684.runtime.warm_stream_and_limits', evidence: 'production-behavior', sourceRef: 'Qwen service streaming proxy → production worker request validation, telemetry and serialized inference' }, async () => {
    const before = await status();
    for (const id of ['first', 'second']) {
      const r = await call('generate', request(id)); assert.equal(r.status, 200);
      const events = (await r.text()).trim().split('\n').map(x => JSON.parse(x));
      assert.equal(events.map(x => x.type).join(','), 'started,context,text,text,text,metrics,completed');
      assert.equal(events.filter(x => x.type === 'text').map(x => x.text).join(''), 'Explicit fixture reply.');
      assert.equal(events.at(-1).metrics.completionMs > 0, true);
      assert.equal(events.at(-1).metrics.firstVisibleTextMs >= 0, true);
    }
    assert.equal((await status()).pid, before.pid); assert.equal(spawns, 1, 'warm model is not respawned per turn');
    assert.equal((await call('generate', { ...request('too-many'), maxTokens: 769 })).status, 422);
    assert.equal((await call('generate', { ...request('media'), messages: [{ role: 'user', content: { image: '/owner/file' } }] })).status, 422);
    assert.equal((await call('generate', { ...request('oversize'), messages: [{ role: 'user', content: 'x'.repeat(300000) }] })).status, 413);
  });
  await provesAsync({ claim: ['v684.a02', 'v684.a04'], id: 'v684.runtime.busy_cancel_restart', evidence: 'production-behavior', sourceRef: 'Owned worker cancellation, bounded concurrency and restart; no provider fallback' }, async () => {
    const response = await call('generate', request('slow', '__slow__'));
    const reader = response.body!.getReader(); await reader.read();
    assert.equal((await call('generate', request('parallel'))).status, 409);
    assert.equal((await call('cancel', { requestId: 'other' })).status, 200);
    assert.equal((await status()).health.activeRequestId, 'slow');
    await call('cancel', { requestId: 'slow' });
    const events: string[] = []; const dec = new TextDecoder();
    for (;;) { const x = await reader.read(); if (x.done) break; events.push(dec.decode(x.value)); }
    assert.match(events.join(''), /cancelled|transport/);
    await until(status, s => !s.health?.activeRequestId, 'cancel completed');
    const next = await call('generate', request('after-cancel')); assert.equal(next.status, 200); await next.text();
    const crash = await call('generate', request('crash', '__crash__')); await crash.text();
    const failed = await until(status, s => !s.owned, 'owned crash'); assert.equal(failed.lastError.code, 'crash');
    assert.equal((await call('launch', {})).status, 202); await ready();
    assert.equal(spawns, 2);
    await call('stop', {}); await until(status, s => !s.owned, 'stop');
    assert.equal((await call('stop', {})).status, 200, 'stop is idempotent');
  });
  await provesAsync({ claim: ['v684.a01', 'v684.a02', 'v684.a04'], id: 'v684.runtime.discovery_collision_and_safety', evidence: 'production-behavior', sourceRef: 'Qwen path discovery and existing portAnswers; Python config/markup validators' }, async () => {
    // v6.8.8.9 s1 Gate A: LOCAI_LOCAL_MODEL names a profile, not a path (rule 19)
    const missing = createLocalServices({ selfRoot: root, envValue: (k: string) => k === 'LOCAI_QWEN_PORT' || k === 'LOCAI_LOCAL_MODEL' ? undefined : '/does/not/exist' });
    assert.equal((await missing.qwen.launch()).code, 424); missing.shutdown();
    const occupied = createLocalServices({ ...opts, envValue: (k: string) => k === 'LOCAI_QWEN_PORT' ? String(port) : opts.envValue(k) });
    assert.equal((await occupied.qwen.launch()).code, 409); occupied.shutdown();
    assert.equal((await call('status')).status, 200, 'unrelated process stayed alive');
    const script = `import importlib.util, pathlib\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(join(root, 'scripts/locai-qwen-worker.py'))}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\nf=w.VisibleText(); assert f.feed('<thi')==''; assert f.feed('nk>secret</think>Hello <tool_call>')=='Hello '; assert f.feed('forbidden</tool_call>world.')=='world.'\np,c,h=w.validate_config(${JSON.stringify(join(dir,'model'))}); assert len(h)==64\ntry: w.validate_config('/missing-model')\nexcept w.WorkerError as e: assert e.code=='model-missing'\nelse: raise AssertionError('missing model accepted')\n`;
    const checked = spawnSync(python, ['-c', script], { encoding: 'utf8' }); assert.equal(checked.status, 0, checked.stderr);
  });
  await provesAsync({ claim: ['v684.a02', 'v684.a04'], id: 'v684.runtime.unresponsive_generation_is_owned_cleanup', evidence: 'production-behavior', sourceRef: 'Cancellation deadline stops only the owned worker; explicit restart and launcher shutdown cleanup' }, async () => {
    await call('launch', {}); await ready();
    const r = await call('generate', request('hang', '__hang__'));
    const body = r.text();
    await call('cancel', { requestId: 'hang' });
    const ended = await until(status, s => !s.owned, 'uncooperative inference terminated');
    assert.equal(ended.lastError.code, 'cancel-timeout');
    // v6.8.6.2 Gate S R1 (SESSION-01, PROGRESS R-07, additive): the safety stop is correlated with what asked for it.
    assert.equal(ended.lastError.requestId, 'hang'); assert.equal(ended.lastError.cause, 'browser'); assert.match(ended.lastError.message, /cause: browser; (still generating|the worker did not answer its health check)/);
    assert.deepEqual(ended.cancels.filter((c: { requestId: string }) => c.requestId === 'hang').map((c: { cause: string; outcome: string }) => [c.cause, /after-grace$/.test(c.outcome)]), [['browser', true]], 'one cancellation record, one grace timer');
    assert.match(await body, /transport/);
    await call('launch', {}); await ready();
    const mine = children.at(-1)!;
    local.shutdown(); await until(async () => mine.exitCode !== null || mine.signalCode !== null, v => v, 'shutdown child');
    assert.equal((await status()).owned, false); assert.equal((await call('status')).status, 200, 'launcher survived cleanup');
  });
} finally {
  await local.qwen.stop(); local.shutdown();
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  await new Promise<void>(resolve => { server.closeAllConnections(); server.close(() => resolve()); });
  rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.4 — owned local Qwen runtime contract (explicit fixture; no Metal inference claim)');
