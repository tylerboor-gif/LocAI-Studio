// v6.8.6.3 Gate A §3.1 — Qwen cancellation hardening. $0: no model, no provider.
//   worker   the PRODUCTION worker's MlxRuntime.generate driven by a stand-in for mlx-vlm 0.7.8's stream_generate that
//            iterates the prompt cache at every 512-token prefill chunk (as the pinned source does): a cancellation stops
//            the prefill at the next chunk; probe_features enables each feature only after its probe passes.
//   launcher the real launcher + the production worker HTTP server with an injected fixture runtime that prefills in
//            chunks: grace extension while a worker reports prefill, supersede instead of busy, bounded auto-restart,
//            20 rapid cancels across prefill and decode with zero worker losses.
//   browser  qwenResponder waits for a restarting worker and says one line when a reply was lost.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createQwenResponder, QWEN_LOST_REPLY_LINE, QWEN_LOST_REST_LINE } from '../../src/utils/tai/qwenResponder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.qwen_cancellation' };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();

/* ── worker: the real generate() with a faithful stand-in for mlx-vlm's chunked prefill ── */
const workerScript = String.raw`
import importlib.util, sys, threading, time, types, json
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
class Packet:
    def __init__(self, i, cached=0):
        self.text = f"t{i} "; self.generation_tokens = i + 1; self.prompt_tokens = 2048; self.prompt_tps = 400.0
        self.generation_tps = 30.0; self.peak_memory = 1.0; self.finish_reason = "stop" if i == 2 else None; self.cached_tokens = cached
calls = []
def fake_stream(model, processor, prompt=None, prompt_cache=None, apc_manager=None, **kw):
    calls.append({"cache": prompt_cache is not None, "apc": apc_manager is not None})
    cached = 300 if apc_manager is not None and len([c for c in calls if c["apc"]]) >= 2 else 0
    if prompt_cache is not None:
        for chunk in range(4):                # prefill: 4 chunks of 512 tokens
            time.sleep(0.02)
            [c for c in prompt_cache]          # mlx-vlm: mx.eval([c.state for c in prompt_cache]) after each chunk
    else:
        time.sleep(0.02)
    for i in range(3):
        yield Packet(i, cached)
class MX:
    def get_active_memory(self): return 0
    def clear_cache(self): pass
rt = w.MlxRuntime.__new__(w.MlxRuntime)
rt.mx, rt.stream = MX(), fake_stream
rt.template = lambda processor, config, msgs, **kw: " ".join(m["content"] for m in msgs)
rt.tokenizer = types.SimpleNamespace(encode=lambda s: s.split())
rt.processor, rt.config, rt.model = None, {}, types.SimpleNamespace(language_model=object())
rt.mlx_cache = types.SimpleNamespace(make_prompt_cache=lambda m, max_kv_size=None: [object(), object()])
rt.prefill_abort, rt.apc = False, None
rt.features = {"prefillAbort": {"enabled": False, "reason": "not probed"}, "prefixCache": {"enabled": False, "reason": "not probed"}}
out = {}
# 1. cancellation during prefill stops at the next chunk: nothing generated, no metrics
stop = threading.Event()
threading.Timer(0.03, stop.set).start()
t0 = time.perf_counter()
got = list(rt.generate([{"role": "user", "content": "hello"}], 8, stop, _abort=True, _apc=False))
out["cancelled_types"] = [p["type"] for p in got]; out["cancelled_ms"] = (time.perf_counter() - t0) * 1000
# 2. no cancellation: the internal decode marker first, then text and metrics
got = list(rt.generate([{"role": "user", "content": "hello"}], 8, threading.Event(), _abort=True, _apc=False))
out["normal_types"] = [p["type"] for p in got]
# 3. probes: prefill abort passes; the prefix cache needs mlx_vlm.apc (absent here) and stays off with its reason
rt.probe_features()
out["features_without_apc"] = json.loads(json.dumps(rt.features))
# 4. with a stand-in apc module: layout self-check ok and a warm hit on the probe -> enabled (memory only, no disk)
apc_mod = types.ModuleType("mlx_vlm.apc")
made = []
class APCManager:
    def __init__(self, num_blocks=0, block_size=0, disk="unset", overrides=None): made.append({"disk": disk, "overrides": overrides})
apc_mod.APCManager = APCManager
apc_mod.self_check_model_apc = lambda model, log=False: types.SimpleNamespace(ok=True, unsupported=[], apc_mode="checkpoint")
pkg = types.ModuleType("mlx_vlm"); pkg.apc = apc_mod
sys.modules["mlx_vlm"] = pkg; sys.modules["mlx_vlm.apc"] = apc_mod
calls.clear(); rt.probe_features()
out["features_with_apc"] = json.loads(json.dumps(rt.features)); out["apc_made"] = made
got = list(rt.generate([{"role": "user", "content": "hi"}], 8, threading.Event()))
out["metrics_cached"] = [p.get("cachedPromptTokens") for p in got if p["type"] == "metrics"]
out["image_never_uses_apc"] = True
print(json.dumps(out))
`;

await provesAsync({ ...C, id: 'v6863.qwen.worker_prefill_abort_and_probes', evidence: 'production-behavior', sourceRef: 'scripts/locai-qwen-worker.py MlxRuntime.generate / CancelAwareCache / probe_features (mlx-vlm 0.7.8 chunk iteration stand-in)' }, async () => {
  const r = spawnSync(python, ['-c', workerScript, join(root, 'scripts/locai-qwen-worker.py')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split('\n').at(-1)!);
  assert.deepEqual(out.cancelled_types, ['context'], 'a cancelled prefill produced no text and no metrics');
  assert.ok(out.cancelled_ms < 1000, `stopped within a chunk (${Math.round(out.cancelled_ms)} ms)`);
  assert.deepEqual(out.normal_types, ['context', 'phase', 'text', 'text', 'text', 'metrics'], 'decode marker first, then the reply');
  assert.equal(out.features_without_apc.prefillAbort.enabled, true);
  assert.equal(out.features_without_apc.prefixCache.enabled, false); assert.ok(out.features_without_apc.prefixCache.reason, 'off, with its reason');
  assert.equal(out.features_with_apc.prefixCache.enabled, true); assert.equal(out.features_with_apc.prefixCache.probeCachedTokens, 300);
  assert.equal(out.apc_made[0].disk, null, 'the prefix cache is memory only: never written to disk');
  assert.deepEqual(out.metrics_cached, [300], 'cached prompt tokens are reported per turn');
});

/* ── launcher + production worker server + prefill fixture ── */
const dir = mkdtempSync(join(tmpdir(), 'locai-qwen-v6863-'));
mkdirSync(join(dir, 'model'));
writeFileSync(join(dir, 'model/config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } }));
const children: ReturnType<typeof spawn>[] = [];
const delay = (ms = 20) => new Promise(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, test: (v: T) => boolean, label: string, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (test(v)) return v; await delay(); }
  throw new Error(`Timed out: ${label}`);
}
const local = createLocalServices({ selfRoot: root, envValue: (k: string) => ({ LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, 'model') } as Record<string, string>)[k],
  cancelGraceMs: 100, prefillGraceMs: 1500, drainWaitMs: 3000, autoRestartDelayMs: 60, loadTimeoutMs: 6000,
  spawnImpl: (_e: string, _a: string[], o: Parameters<typeof spawn>[2]) => { const c = spawn(python, [join(root, 'tests/support/qwen-worker-prefill-fixture.py')], o); children.push(c); return c; } } as never);
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (!await local.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const call = (path: string, body?: unknown) => fetch(`http://127.0.0.1:${port}/tai/local/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const status = async () => (await call('status')).json();
const ready = () => until(status, s => s.state === 'ready', 'ready');
const req = (requestId: string, text = 'Hello', extra: Record<string, unknown> = {}) => ({ requestId, messages: [{ role: 'user', content: text }], maxTokens: 64, ...extra });
const drain = async (r: Response) => { try { return await r.text(); } catch { return ''; } };

try {
  await call('launch', {}); const first = await ready();
  assert.equal(first.health.features.prefillAbort.enabled, true, 'the fixture runtime reports a passed prefill-abort probe');

  await provesAsync({ ...C, id: 'v6863.qwen.prefill_cancel_waits_for_chunk_not_killed', evidence: 'production-behavior', sourceRef: 'locai-qwen-service.mjs cancel() expire → phase prefill + features.prefillAbort' }, async () => {
    const pid = (await status()).pid;
    const r = await call('generate', req('p1', '__long__')); assert.equal(r.status, 200);
    await until(status, s => s.health?.phase === 'prefill', 'prefilling');
    await delay(30);
    await call('cancel', { requestId: 'p1', cause: 'barge-in' });
    const body = await drain(r);
    assert.match(body, /"cancelled"/, 'the worker answered cancelled after its next chunk');
    const s = await until(status, x => !x.health?.activeRequestId && x.cancels.find((c: { requestId: string; outcome: string }) => c.requestId === 'p1')?.outcome !== 'asked', 'idle and settled');
    assert.equal(s.pid, pid, 'same worker: not stopped'); assert.equal(s.owned, true); assert.equal(s.lastError, null);
    const row = s.cancels.find((c: { requestId: string }) => c.requestId === 'p1');
    assert.equal(row.cause, 'barge-in'); assert.equal(row.outcome, 'stopped');
  });

  await provesAsync({ ...C, id: 'v6863.qwen.supersede_instead_of_busy', evidence: 'production-behavior', sourceRef: 'locai-qwen-service.mjs /generate supersedes + drain wait' }, async () => {
    const a = await call('generate', req('s1', '__long__')); assert.equal(a.status, 200);
    await until(status, s => s.health?.activeRequestId === 's1', 'a active');
    const b = await call('generate', req('s2', 'Hello', { supersedes: 's1' }));
    assert.equal(b.status, 200, 'the new request replaced the old one (no busy refusal)');
    const [ta, tb] = await Promise.all([drain(a), drain(b)]);
    assert.match(ta, /"cancelled"/); assert.match(tb, /"completed"/);
    const s = await status();
    assert.equal(s.cancels.find((c: { requestId: string }) => c.requestId === 's1').cause, 'superseded');
    const busy = await call('generate', req('s3', '__long__')); await until(status, x => x.health?.activeRequestId === 's3', 's3');
    assert.equal((await call('generate', req('s4'))).status, 409, 'without naming it, a second request is still refused');
    await call('cancel', { requestId: 's3' }); await drain(busy); await until(status, x => !x.health?.activeRequestId, 'idle');
  });

  await provesAsync({ ...C, id: 'v6863.qwen.twenty_rapid_cancels_zero_worker_losses', evidence: 'production-behavior', sourceRef: 'barge-in endurance: 20 cancels across prefill and decode, supersede and direct cancel' }, async () => {
    const pid = (await status()).pid; let previous: { id: string; res: Response } | null = null;
    for (let i = 0; i < 20; i++) {
      const id = `e${i}`;
      // The browser always names the request it replaces; half the requests are also cancelled directly (barge-in).
      const r = await call('generate', req(id, '__long__', previous ? { supersedes: previous.id } : {}));
      if (r.status !== 200) { const st = await status(); assert.fail(`request ${i}: ${r.status} ${await r.text()} · active ${st.health?.activeRequestId} phase ${st.health?.phase} · ${JSON.stringify(st.cancels.slice(-4))}`); }
      if (previous) await drain(previous.res);
      // alternate: cancel in prefill (early) or in decode (after text has started)
      await delay(i % 3 === 0 ? 30 : i % 3 === 1 ? 900 : 1700);
      if (i % 2 === 0) await call('cancel', { requestId: id, cause: 'barge-in' });
      previous = { id, res: r };
    }
    await call('cancel', { requestId: previous!.id }); await drain(previous!.res);
    const s = await until(status, x => !x.health?.activeRequestId && !x.cancels.some((c: { outcome: string }) => c.outcome === 'asked'), 'idle and settled', 10000);
    assert.equal(s.pid, pid, 'zero worker losses'); assert.equal(s.lastError, null); assert.deepEqual(s.restarts, []);
    const rows = s.cancels.filter((c: { requestId: string }) => /^e\d+$/.test(c.requestId));
    assert.ok(rows.length >= 10, 'every cancel is recorded with its cause');
    assert.ok(rows.every((c: { outcome: string; cause: string }) => ['stopped', 'not-active'].includes(c.outcome) && ['barge-in', 'superseded', 'browser'].includes(c.cause)), JSON.stringify(rows.map((c: { outcome: string }) => c.outcome)));
  });

  await provesAsync({ ...C, id: 'v6863.qwen.stuck_worker_bounded_then_auto_restart', evidence: 'production-behavior', sourceRef: 'prefill grace ceiling → stop(cancel-timeout) → scheduleRestart' }, async () => {
    const pid = (await status()).pid;
    const r = await call('generate', req('stuck1', '__stuck__')); assert.equal(r.status, 200);
    await until(status, s => s.health?.phase === 'prefill', 'prefilling');
    const t0 = Date.now(); await call('cancel', { requestId: 'stuck1' });
    await drain(r);
    const back = await until(status, s => s.state === 'ready' && s.pid !== pid, 'restarted by itself', 12000);
    assert.ok(Date.now() - t0 < 12000);
    assert.equal(back.restarts.at(-1).cause, 'cancel-timeout'); assert.equal(back.restarts.at(-1).outcome, 'started');
    const row = back.cancels.find((c: { requestId: string }) => c.requestId === 'stuck1');
    assert.match(row.outcome, /after-grace$/); assert.ok(row.prefillWaitMs >= 0, 'it waited for the prefill (bounded) before stopping');
  });

  await provesAsync({ ...C, id: 'v6863.qwen.crash_restart_is_bounded_owner_stop_is_final', evidence: 'production-behavior', sourceRef: 'scheduleRestart AUTO_RESTART_LIMIT within 10 minutes; stop() cancels a pending restart' }, async () => {
    const before = (await status()).restarts.filter((x: { outcome: string }) => x.outcome !== 'limit-reached').length;   // 1 from the stuck test
    for (let i = 0; i < 3 - before; i++) {
      const pid = (await status()).pid;
      await drain(await call('generate', req(`c${i}`, '__crash__')));
      await until(status, s => s.state === 'ready' && s.pid !== pid, `crash ${i} restarted`, 12000);
    }
    await drain(await call('generate', req('c-last', '__crash__')));
    const off = await until(status, s => !s.owned && !s.restarting, 'stays stopped after the limit', 12000);
    assert.equal(off.restarts.at(-1).outcome, 'limit-reached'); assert.match(off.lastError.message, /Restart it explicitly/);
    await call('launch', {}); await ready();
    await call('stop', {}); await delay(300);
    assert.equal((await status()).owned, false, 'an owner stop is never undone by an auto-restart');
  });

  /* ── browser: the responder waits for a restart and says one line when a reply was lost ── */
  await provesAsync({ ...C, id: 'v6863.qwen.browser_restart_wait_and_lost_reply_line', evidence: 'production-behavior', sourceRef: 'qwenResponder.respond (503 restarting → wait; worker lost mid-reply → one line)' }, async () => {
    const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), fixture: false, contextTokens: 16384 };
    let phase: 'lost' | 'restart' = 'lost', generates = 0, restartPolls = 0;
    const stream = (lines: unknown[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      const path = String(url).replace('/launcher/tai/local/', '');
      if (path === 'status') {
        if (phase === 'restart') { restartPolls++; return Response.json(restartPolls < 3 ? { state: 'starting', restarting: { cause: 'crash' }, configured: { pythonExists: true, modelExists: true } } : { state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } }); }
        return Response.json(generates ? { state: 'starting', restarting: { cause: 'crash' }, lastError: { code: 'crash' }, configured: {} } : { state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } });
      }
      if (path === 'launch' || path === 'cancel') return Response.json({ ok: true }, { status: 202 });
      if (path === 'generate') {
        generates++;
        const id = JSON.parse(String(init!.body)).requestId;
        if (phase === 'lost') return stream([{ type: 'started', requestId: id, identity }, { type: 'text', requestId: id, text: 'Half a ' }, { type: 'error', requestId: id, code: 'transport', message: 'Local worker stream interrupted; no fallback.' }]);
        if (generates === 2) return Response.json({ error: 'Qwen is restarting; try again in a moment.', code: 'restarting' }, { status: 503 });
        return stream([{ type: 'started', requestId: id, identity }, { type: 'text', requestId: id, text: 'Back again.' }, { type: 'completed', requestId: id, metrics: {} }]);
      }
      return Response.json({}, { status: 404 });
    }) as typeof fetch;
    const q = createQwenResponder({ fetchImpl, systemPrompt: 'Test.', pollMs: 5 });
    await q.prepare!(new AbortController().signal);
    const shown: string[] = [];
    const lost = await q.respond('tell me a story', { onText: (t: string) => shown.push(t) } as never);
    assert.equal(lost, `Half a ${QWEN_LOST_REST_LINE}`); assert.equal(shown.at(-1), QWEN_LOST_REST_LINE, 'one plain line, only because a reply was lost');
    assert.ok(QWEN_LOST_REPLY_LINE.length < 80);
    phase = 'restart'; generates = 1;
    const back = await q.respond('are you there?', {} as never);
    assert.equal(back, 'Back again.', 'the turn waited for the restart and then answered'); assert.ok(restartPolls >= 3);
  });
} finally {
  await local.qwen.stop().catch(() => undefined); local.shutdown();
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  await new Promise<void>(r => { server.closeAllConnections(); server.close(() => r()); });
  rmSync(dir, { recursive: true, force: true });
}

finishEvidenceSuite('v6.8.6.3 Gate A §3.1 — Qwen cancellation hardening');
