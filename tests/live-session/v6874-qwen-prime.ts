// v6.8.7.4 Gate 2 — Qwen stops re-reading: the worker's prime, its prefix-cache settings and the launcher route. $0: no
// model, no provider.
//   worker   the PRODUCTION worker's settings, prime validation, prime plan (the exact start of a real request, by
//            construction), MlxRuntime.prime against a stand-in for mlx-vlm 0.7.8's stream_generate, and the warm-abort
//            probe (a restored snapshot is wrapped so a cancellation still stops it).
//   launcher the real launcher + the production worker HTTP server with the labelled fixture runtime: prime numbers, the
//            same content answered from memory, a turn after a prime starts cached, a prime never runs during a reply,
//            a reply arriving during a prime stops it and is answered, history priming switched off, the settings
//            passed to the worker, and `keep` reaching the worker on a look.
// What only the owner's Mac can prove (mlx-vlm itself): see docs/PROBE_KIT.md, stage onit-a, `onit-a-qwen-cache`.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();

/* ── worker: the real functions with stand-ins for the template, tokenizer and mlx-vlm ── */
const workerScript = String.raw`
import importlib.util, sys, threading, types, json
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
out = {}
def _code(f):
    try: f(); return None
    except w.WorkerError as e: return [e.code, e.status]
# settings: defaults, configured, invalid values fall back and say so
out["defaults"] = w.cache_settings({})
out["configured"] = w.cache_settings({"LOCAI_QWEN_APC_CHECKPOINT_INTERVAL": "128", "LOCAI_QWEN_APC_CHECKPOINT_ENTRIES": "24", "LOCAI_QWEN_PRIME_HISTORY": "0"})
out["invalid"] = w.cache_settings({"LOCAI_QWEN_APC_CHECKPOINT_INTERVAL": "8", "LOCAI_QWEN_APC_CHECKPOINT_ENTRIES": "lots"})
sysm = {"role": "system", "content": "You are TAI."}
out["prime_codes"] = [_code(lambda: w.validate_prime({"messages": [sysm]}, True)),
    _code(lambda: w.validate_prime({"messages": [{"role": "user", "content": "hi"}]}, True)),
    _code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}]}, True)),
    _code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello."}]}, True)),
    _code(lambda: w.validate_prime({"messages": [sysm, {"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello."}]}, False)),
    _code(lambda: w.validate_prime({"messages": [{"role": "system", "content": "x", "image": "/a.png"}]}, True))]
# a runtime with a chat template that writes an empty thinking block only for the turn being answered (as Qwen's does)
def template(processor, config, msgs, **kw):
    s = ""
    for i, m in enumerate(msgs):
        s += f"<|im_start|>{m['role']}\n{m['content']}<|im_end|>\n"
    return s + "<|im_start|>assistant\n<think>\n\n</think>\n\n"
class Tok:
    def encode(self, s):   # specials are single tokens; everything else one token per character
        out, i = [], 0
        while i < len(s):
            for sp in ("<|im_start|>", "<|im_end|>"):
                if s.startswith(sp, i): out.append(sp); i += len(sp); break
            else: out.append(s[i]); i += 1
        return out
class Packet:
    def __init__(self, n, cached):
        self.prompt_tokens, self.cached_tokens, self.generation_tokens, self.text, self.finish_reason = n, cached, 1, "x", "length"
        self.prompt_tps, self.generation_tps, self.peak_memory = 200.0, 30.0, 1.0
calls = []
def fake_stream(model, processor, prompt=None, prompt_cache=None, apc_manager=None, **kw):
    calls.append({"prompt": prompt, "max_tokens": kw.get("max_tokens"), "step": kw.get("prefill_step_size"), "apc": apc_manager is not None, "thinking": kw.get("enable_thinking")})
    cached = 0
    prompt_cache = prompt_cache if prompt_cache is not None else []
    if apc_manager is not None and hasattr(apc_manager, "lookup_exact_cache"):
        hit, cached = apc_manager.lookup_exact_cache([1, 2, 3])
        if hit is not None: prompt_cache = hit           # mlx-vlm: the restored snapshot replaces the caller's cache
    for _ in range(3):
        [c for c in prompt_cache]                        # the chunk boundary
    yield Packet(len(Tok().encode(prompt)), cached)
class MX:
    def get_active_memory(self): return 0
    def clear_cache(self): pass
rt = w.MlxRuntime.__new__(w.MlxRuntime)
rt.mx, rt.stream, rt.template, rt.tokenizer = MX(), fake_stream, template, Tok()
rt.processor, rt.config, rt.model = None, {}, types.SimpleNamespace(language_model=object())
rt.mlx_cache = types.SimpleNamespace(make_prompt_cache=lambda m, max_kv_size=None: [object(), object()])
rt.prefill_abort, rt.apc, rt.warm_abort, rt.settings = False, None, False, w.cache_settings({"LOCAI_QWEN_APC_CHECKPOINT_INTERVAL": "256", "LOCAI_QWEN_APC_CHECKPOINT_ENTRIES": "12"})
rt.features = {"prefillAbort": {"enabled": False, "reason": "not probed"}, "prefixCache": {"enabled": False, "reason": "not probed"}}
out["unsupported"] = _code(lambda: rt.prime([sysm], threading.Event()))
# the plan: the prime's start is exactly the start of every real request with these messages
history = [sysm, {"role": "user", "content": "Plan my day."}, {"role": "assistant", "content": "Start with email."}]
for name, msgs in (("system", [sysm]), ("history", history)):
    plan = rt.prime_plan(msgs)
    real = Tok().encode(template(None, None, msgs + [{"role": "user", "content": "What next, and why?"}]))
    out[name] = {"exact": plan["exact"], "boundary": plan["boundaryTokens"], "promptTokens": plan["promptTokens"],
                 "isPrefixOfReal": real[:plan["boundaryTokens"]] == plan["ids"][:plan["boundaryTokens"]],
                 "nextTokenOfRealIsContent": real[plan["boundaryTokens"]] == "W", "guardIsLast": plan["ids"][-1] == "A" and len(plan["ids"]) == plan["boundaryTokens"] + 1}
# the probes: settings reach the manager; a warm hit's restored snapshot is wrapped so a pre-set cancellation stops it
apc_mod = types.ModuleType("mlx_vlm.apc"); made = []
class APCManager:
    def __init__(self, num_blocks=0, block_size=0, disk="unset", overrides=None): made.append({"disk": disk, "overrides": overrides})
    def lookup_exact_cache(self, ids, **k): return ([object(), object()], 300)
apc_mod.APCManager = APCManager
apc_mod.self_check_model_apc = lambda model, log=False: types.SimpleNamespace(ok=True, unsupported=[], apc_mode="checkpoint")
pkg = types.ModuleType("mlx_vlm"); pkg.apc = apc_mod; sys.modules["mlx_vlm"] = pkg; sys.modules["mlx_vlm.apc"] = apc_mod
rt.prefill_abort = True   # (its own probe is covered by v6863-qwen-cancel)
rt.probe_features()
out["features"] = json.loads(json.dumps(rt.features)); out["made"] = made
calls.clear()
p = rt.prime(history, threading.Event())
out["prime"] = p; out["prime_call"] = calls[-1]
stop = threading.Event(); stop.set()
out["prime_cancelled"] = rt.prime([sysm], stop)["cancelled"]
print(json.dumps(out))
`;

await provesAsync({ ...C, id: 'v6874.qwen.worker_prime_plan_settings_and_warm_abort', sourceRef: 'scripts/locai-qwen-worker.py cache_settings / validate_prime / MlxRuntime.prime_plan / prime / probe_features (mlx-vlm 0.7.8 stand-ins)' }, async () => {
  const r = spawnSync(python, ['-c', workerScript, join(root, 'scripts/locai-qwen-worker.py')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split('\n').at(-1)!);
  assert.deepEqual([out.defaults.checkpointIntervalTokens, out.defaults.checkpointEntries, out.defaults.primeHistory, out.defaults.intervalSource], [512, 8, true, 'default'], 'unset: the v6.8.6.3 values');
  assert.deepEqual([out.configured.checkpointIntervalTokens, out.configured.checkpointEntries, out.configured.primeHistory, out.configured.intervalSource], [128, 24, false, 'config']);
  assert.deepEqual([out.invalid.checkpointIntervalTokens, out.invalid.checkpointEntries, out.invalid.intervalSource, out.invalid.entriesSource], [512, 8, 'invalid', 'invalid'], 'out of range or not a number: the default, said so');
  assert.deepEqual(out.prime_codes, [null, ['prime-messages', 422], ['prime-messages', 422], null, ['prime-history-off', 409], ['messages', 422]]);
  assert.deepEqual(out.unsupported, ['prime-unsupported', 409], 'no prefix cache: a clear refusal, nothing read');
  for (const k of ['system', 'history']) {
    assert.equal(out[k].exact, true, k); assert.equal(out[k].isPrefixOfReal, true, `${k}: the prime's start is the real request's start`);
    assert.equal(out[k].nextTokenOfRealIsContent, true, `${k}: it ends exactly where the new message's text begins`); assert.equal(out[k].guardIsLast, true, `${k}: one guard token, so the last checkpoint lands on the boundary`);
  }
  assert.ok(out.history.boundary > out.system.boundary, 'the conversation so far (with TAI\'s reply as the template writes a past reply) extends the start');
  assert.deepEqual(out.made[0].overrides, { memory_max_gb: 1.0, checkpoint_entries: 12, checkpoint_interval_tokens: 256 }, 'the configured settings reach mlx-vlm');
  assert.equal(out.made[0].disk, null, 'still memory only');
  assert.equal(out.features.prefixCache.enabled, true); assert.equal(out.features.prefixCache.warmAbort, true, 'a cancelled warm request stopped, and its restored snapshot was the one wrapped');
  assert.deepEqual([out.features.prefixCache.checkpointIntervalTokens, out.features.prefixCache.checkpointEntries], [256, 12], 'the settings that ran are reported');
  assert.deepEqual([out.prime_call.max_tokens, out.prime_call.step, out.prime_call.apc, out.prime_call.thinking], [1, 128, true, false], 'one token, short chunks, through the prefix cache, the same thinking setting as a turn');
  assert.ok(out.prime_call.prompt.endsWith('<|im_start|>user\nA'), 'the prompt is the shared start plus the guard');
  assert.deepEqual([out.prime.cancelled, out.prime.cachedPromptTokens, out.prime.exactBoundary], [false, 300, true]);
  assert.equal(out.prime_cancelled, true, 'a cancellation stops a prime at the next chunk, even on a warm hit');
});

/* ── launcher + production worker server + labelled fixture runtime ── */
const dir = mkdtempSync(join(tmpdir(), 'locai-qwen-v6874-'));
for (const m of ['model', 'model-b']) { mkdirSync(join(dir, m)); writeFileSync(join(dir, m, 'config.json'), JSON.stringify({ model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } })); }
const children: ReturnType<typeof spawn>[] = [];
const envs: Array<Record<string, string>> = [];
const delay = (ms = 20) => new Promise(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T>, test: (v: T) => boolean, label: string, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (test(v)) return v; await delay(); }
  throw new Error(`Timed out: ${label}`);
}
async function start(env: Record<string, string>) {
  const local = createLocalServices({ selfRoot: root, envValue: (k: string) => ({ LOCAI_QWEN_PYTHON: python, ...env } as Record<string, string>)[k], cancelGraceMs: 500, loadTimeoutMs: 6000,
    spawnImpl: (_e: string, _a: string[], o: Parameters<typeof spawn>[2]) => { envs.push({ ...(o?.env as Record<string, string>) }); const c = spawn(python, [join(root, 'tests/support/qwen-worker-fixture.py')], o); children.push(c); return c; } } as never);
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (!await local.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const call = (path: string, body?: unknown) => fetch(`http://127.0.0.1:${port}/tai/local/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const status = async () => (await call('status')).json();
  await call('launch', {}); await until(status, s => s.state === 'ready', 'ready');
  return { local, server, call, status };
}
const L = await start({ LOCAI_QWEN_MODEL_PATH: join(dir, 'model'), LOCAI_QWEN_APC_CHECKPOINT_INTERVAL: '128', LOCAI_QWEN_APC_CHECKPOINT_ENTRIES: '24' });
const B = await start({ LOCAI_QWEN_MODEL_PATH: join(dir, 'model-b'), LOCAI_QWEN_PRIME_HISTORY: '0' });
const SYS = { role: 'system', content: 'You are TAI. Fixed and slow layers.' };
const turn = (requestId: string, extra: Record<string, unknown> = {}) => ({ requestId, messages: [SYS, { role: 'user', content: 'Hello' }], maxTokens: 32, ...extra });
const events = async (r: Response) => (await r.text()).trim().split('\n').filter(Boolean).map(x => JSON.parse(x));

try {
  await provesAsync({ ...C, id: 'v6874.qwen.prime_route_numbers_memory_and_warm_first_turn', sourceRef: 'locai-qwen-service.mjs /tai/local/prime → worker /prime → runtime.prime; worker remembers primed content' }, async () => {
    const r = await L.call('prime', { messages: [SYS] }); assert.equal(r.status, 200);
    const b = await r.json();
    // v6.8.8.9 s10 (Z3): the answer also names the profile that answered (the worker's own key, never text)
    assert.deepEqual(Object.keys(b).sort(), ['boundaryTokens', 'cachedPromptTokens', 'exactBoundary', 'ms', 'ok', 'profile', 'promptTokens', 'remembered'], 'numbers only, never text');
    assert.match(b.profile, /^[a-z0-9.-]{1,40}$/, 'a profile key');
    assert.equal(b.ok, true); assert.equal(b.remembered, false); assert.ok(b.promptTokens > 0);
    const again = await (await L.call('prime', { messages: [SYS] })).json();
    assert.deepEqual([again.ok, again.remembered, again.ms], [true, true, 0], 'the same content is answered from memory without reading');
    const ev = await events(await L.call('generate', turn('g1')));
    assert.ok(ev.find(e => e.type === 'metrics').cachedPromptTokens > 0, 'the first turn after a prime starts from the cache');
    const s = await L.status();
    assert.deepEqual([s.health.prime.runs, s.health.prime.remembered, s.health.prime.systemOnly, s.health.prime.supported], [1, 1, 1, true]);
    // History ending with TAI's reply, as the next turn will send it.
    const h = await (await L.call('prime', { messages: [SYS, { role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Explicit fixture reply.' }] })).json();
    assert.equal(h.ok, true); assert.ok(h.cachedPromptTokens > 0, 'it started from the system prime');
    assert.equal((await L.status()).health.prime.withHistory, 1);
    assert.equal((await L.call('prime', { messages: [{ role: 'user', content: 'x' }] })).status, 422);
  });

  await provesAsync({ ...C, id: 'v6874.qwen.prime_never_during_a_reply_and_a_reply_always_wins', sourceRef: 'launcher busy-generating refusal; worker yield_prime cancels the prime at its next chunk (CancelAwareCache)' }, async () => {
    const slowSys = { role: 'system', content: 'Slow __slowprime__ start.' };
    const priming = L.call('prime', { messages: [slowSys] });
    await until(L.status, s => s.health?.prime?.inFlight === true, 'prime running');
    assert.equal((await L.call('prime', { messages: [SYS, { role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] })).status, 409, 'one prime at a time');
    const t0 = Date.now();
    const g = await L.call('generate', { ...turn('g2'), messages: [slowSys, { role: 'user', content: 'Hello' }] });
    assert.equal(g.status, 200, 'the turn was answered, not refused as busy');
    const ev = await events(g); assert.equal(ev.at(-1).type, 'completed');
    assert.ok(Date.now() - t0 < 2500, `the prime stopped at its next chunk (${Date.now() - t0} ms)`);
    const p = await priming; assert.equal(p.status, 409); assert.equal((await p.json()).code, 'prime-yielded');
    assert.equal((await L.status()).health.prime.yielded, 1);
    // A reply in flight: no prime starts.
    const long = L.call('generate', turn('g3', { messages: [SYS, { role: 'user', content: '__slow__' }] }));
    await until(L.status, s => s.health?.activeRequestId === 'g3', 'reply running');
    const busy = await L.call('prime', { messages: [{ role: 'system', content: 'Another start.' }] });
    assert.equal(busy.status, 409); assert.equal((await busy.json()).code, 'busy-generating');
    await (await long).text();
  });

  await provesAsync({ ...C, id: 'v6874.qwen.cache_settings_reach_the_worker_and_history_priming_can_be_off', sourceRef: 'locai-qwen-service.mjs CACHE_ENV_KEYS → worker env → cache_settings on /health' }, async () => {
    const s = await L.status();
    assert.deepEqual([s.health.cacheSettings.checkpointIntervalTokens, s.health.cacheSettings.checkpointEntries, s.health.cacheSettings.intervalSource, s.configured.cache.LOCAI_QWEN_APC_CHECKPOINT_INTERVAL], [128, 24, 'config', '128']);
    assert.equal(envs[0].LOCAI_QWEN_APC_CHECKPOINT_INTERVAL, '128'); assert.equal('LOCAI_QWEN_PRIME_HISTORY' in envs[0], false, 'unset keys are not passed');
    const sb = await B.status();
    assert.deepEqual([sb.health.cacheSettings.checkpointIntervalTokens, sb.health.cacheSettings.primeHistory], [512, false]);
    const off = await B.call('prime', { messages: [SYS, { role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hi.' }] });
    assert.equal(off.status, 409); assert.equal((await off.json()).code, 'prime-history-off');
    assert.equal((await B.call('prime', { messages: [SYS] })).status, 200, 'the system message alone still primes');
  });

  await provesAsync({ ...C, id: 'v6874.qwen.look_keeps_the_pinned_summary', sourceRef: 'locai-qwen-service.mjs image payload now carries keep (qwenResponder sends it on every turn)' }, async () => {
    const png = spawnSync(python, ['-c', 'import io,sys,random\nfrom PIL import Image\nrandom.seed(1)\nim=Image.new("RGB",(64,64))\nim.putdata([(random.randrange(256),random.randrange(256),random.randrange(256)) for _ in range(4096)])\nb=io.BytesIO(); im.save(b,"PNG"); sys.stdout.buffer.write(b.getvalue())'], { maxBuffer: 1 << 20 }).stdout as Buffer;
    assert.ok(png.length > 100);
    assert.equal((await L.call('vision-check', {})).status, 200);
    const held = L.local.qwen.vision.holdImage({ bytes: Buffer.from(png), format: 'png', source: 'camera' });
    assert.equal(held.sha256, createHash('sha256').update(png).digest('hex'));
    assert.equal((await L.call('vision/confirm', { imageRef: held.imageRef, sha256: held.sha256 })).status, 200);
    const msgs = [SYS, { role: 'user', content: 'Summary of earlier turns.' }, { role: 'assistant', content: 'Noted.' }, { role: 'user', content: 'What is this?' }];
    const ev = await events(await L.call('generate', { requestId: 'look1', messages: msgs, keep: [1], maxTokens: 32, image: { ref: held.imageRef, sha256: held.sha256 } }));
    const ctx = ev.find(e => e.type === 'context');
    assert.equal(ctx.modality, 'image'); assert.deepEqual(ctx.keptIndexes, [1], 'the summary index reached the worker with the picture');
    assert.equal(ev.find(e => e.type === 'metrics').cachedPromptTokens, undefined, 'picture turns never read from the prefix cache');
  });
} finally {
  for (const x of [L, B]) { await x.local.qwen.stop().catch(() => undefined); x.local.shutdown(); await new Promise<void>(r => { x.server.closeAllConnections(); x.server.close(() => r()); }); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.7.4 Gate 2 — Qwen stops re-reading (prime, cache settings, look keep)');
