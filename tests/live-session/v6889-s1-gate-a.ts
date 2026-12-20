import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createQwenService, LOCAL_MODELS, localModelProfile, QWEN_MODEL } from '../../scripts/locai-qwen-service.mjs';
import { LOCAL_MODEL_PROFILES, DEFAULT_LOCAL_MODEL, profileOfIdentity } from '../../src/utils/tai/localModels';
import { QWEN_LOCAL_MODEL } from '../../src/utils/tai/qwenResponder';
import { QWEN_CONTEXT_TOKENS } from '../../src/utils/tai/context/budget';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd(), dir = mkdtempSync(join(tmpdir(), 'locai-profile-'));
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const workerPath = join(root, 'scripts/locai-qwen-worker.py');
const todaysConfig = { model_type: 'qwen3_5', text_config: { num_hidden_layers: 32, hidden_size: 2560 }, quantization: { bits: 4, group_size: 64 } };
const children: ChildProcess[] = [];
const folder = (name: string, config: unknown) => { const p = join(dir, name); mkdirSync(p, { recursive: true }); writeFileSync(join(p, 'config.json'), JSON.stringify(config)); return p; };
const pyRun = (script: string, env: Record<string, string> = {}) => spawnSync(python, ['-c', script], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });
const loadWorker = (path: string) => `import importlib.util, json\nspec=importlib.util.spec_from_file_location('w', ${JSON.stringify(path)}); w=importlib.util.module_from_spec(spec); spec.loader.exec_module(w)\n`;
try {
  await provesAsync({ claim: ['v684.a01', 'v684.a05'], id: 'v6889.s1.a.real_profile_equals_todays_constants', evidence: 'production-behavior', sourceRef: 'scripts/local-models.json → worker module constants, launcher service, page constants' }, async () => {
    const p = JSON.parse(readFileSync(join(root, 'scripts/local-models.json'), 'utf8')).profiles.find((x: { key: string }) => x.key === JSON.parse(readFileSync(join(root, 'scripts/local-models.json'), 'utf8')).default);
    assert.equal(p.id, 'mlx-community/Qwen3.5-4B-MLX-4bit'); assert.equal(p.runtime, 'mlx-vlm'); assert.equal(p.runtimeVersion, '0.7.8');
    assert.equal(p.contextTokens, 16384); assert.equal(p.maxOutputTokens, 768); assert.equal(p.thinking, false); assert.equal(p.pictures, true);
    assert.deepEqual(Object.keys(p.sampling).sort(), ['temperature', 'topK', 'topP']); assert.equal(p.sampling.topK, null, 'v6.8.8.9 s6 (0b.2), rule 19: a sampling has a top-k; Qwen\'s is none, so nothing new is sent'); assert.ok(p.sampling.temperature >= 0 && p.sampling.temperature <= 1.2); assert.equal(p.sampling.topP, 0.95);
    assert.deepEqual(p.config, { model_type: 'qwen3_5', 'text_config.num_hidden_layers': 32, 'text_config.hidden_size': 2560, 'quantization.bits': 4, 'quantization.group_size': 64 });
    assert.equal(p.modelFolder, '~/locai-qwen/model'); assert.equal(p.python, '~/locai-qwen/.venv/bin/python');
    const r = pyRun(`${loadWorker(workerPath)}print(json.dumps([w.MODEL,w.CONTEXT_TOKENS,w.MAX_OUTPUT_TOKENS,w.THINKING,w.DEFAULT_TEMPERATURE,w.DEFAULT_TOP_P]))`);
    assert.equal(r.status, 0, r.stderr); assert.deepEqual(JSON.parse(r.stdout), [p.id, 16384, 768, false, p.sampling.temperature, p.sampling.topP]);
    assert.equal(QWEN_MODEL, p.id); assert.equal(LOCAL_MODELS.default, p.key); assert.equal(localModelProfile()?.id, p.id);
    assert.equal(QWEN_LOCAL_MODEL, p.id); assert.equal(QWEN_CONTEXT_TOKENS, 16384); assert.equal(DEFAULT_LOCAL_MODEL.key, p.key); assert.equal(LOCAL_MODEL_PROFILES.length, LOCAL_MODELS.profiles.length);
  });

  await provesAsync({ claim: ['v684.a01', 'v684.a02'], id: 'v6889.s1.a.config_is_checked_against_the_profile', evidence: 'production-behavior', sourceRef: 'worker validate_config(path, profile) in python' }, async () => {
    const good = folder('good', todaysConfig), alt = folder('alt-key', { ...todaysConfig, quantization: undefined, quantization_config: { bits: 4, group_size: 64 } });
    const bad = folder('bad', { ...todaysConfig, text_config: { num_hidden_layers: 24, hidden_size: 2560 } });
    const ok = pyRun(`${loadWorker(workerPath)}\nfor p in (${JSON.stringify(good)}, ${JSON.stringify(alt)}):\n    _,c,h=w.validate_config(p); assert len(h)==64\n`);
    assert.equal(ok.status, 0, ok.stderr);
    const refused = pyRun(`${loadWorker(workerPath)}\ntry: w.validate_config(${JSON.stringify(bad)})\nexcept w.WorkerError as e: print(json.dumps([e.code,str(e)]))\nelse: raise AssertionError('accepted')\n`);
    assert.equal(refused.status, 0, refused.stderr); const [code, message] = JSON.parse(refused.stdout);
    assert.equal(code, 'model-incompatible'); assert.match(message, new RegExp(LOCAL_MODELS.default.replace('.', '\\.'))); assert.match(message, /text_config\.num_hidden_layers/);
    const unknown = pyRun(`${loadWorker(workerPath)}\ntry: w.validate_config(${JSON.stringify(good)})\nexcept w.WorkerError as e: print(e.code, e)\nelse: raise AssertionError('accepted')\n`, { LOCAI_LOCAL_MODEL: 'nope' });
    assert.equal(unknown.status, 0, unknown.stderr); assert.match(unknown.stdout, /^profile-unknown .*nope/);
  });

  await provesAsync({ claim: ['v684.a01', 'v684.a05'], id: 'v6889.s1.a.a_made_up_profile_loads_with_no_code_edit', evidence: 'production-behavior', sourceRef: 'copied worker beside a made-up local-models.json, stand-in runtime, real HTTP server' }, async () => {
    const scripts = join(dir, 'scripts'); mkdirSync(scripts);
    copyFileSync(workerPath, join(scripts, 'locai-qwen-worker.py'));
    const base = LOCAL_MODELS.profiles[0];
    const tiny = { ...base, key: 'tiny-test', id: 'made-up/Tiny-Test-2bit', label: 'Tiny test', contextTokens: 8192, maxOutputTokens: 1024, runtimeVersion: '9.9.9',
      config: { model_type: 'tiny_test', 'text_config.num_hidden_layers': 4, 'text_config.hidden_size': 128, 'quantization.bits': 2, 'quantization.group_size': 32 } };
    writeFileSync(join(scripts, 'local-models.json'), JSON.stringify({ default: base.key, profiles: [base, tiny] }));
    writeFileSync(join(dir, 'runner.py'), `import importlib.util, os, time
from pathlib import Path
spec = importlib.util.spec_from_file_location("qwen_worker", Path(__file__).parent / "scripts/locai-qwen-worker.py")
worker = importlib.util.module_from_spec(spec); spec.loader.exec_module(worker)

class Stand:
    def __init__(self, path):
        self.profile = worker.PROFILE
        _p, _c, h = worker.validate_config(path)
        self.identity = {**worker.profile_identity(worker.PROFILE, h), "fixture": True}
    def self_check(self): pass
    def generate(self, messages, max_tokens, cancel, image=None, sampling=None, keep=(), **more):
        yield {"type": "context", "promptTokens": sum(len(m["content"]) for m in messages), "droppedMessages": 0}
        yield {"type": "text", "text": "Tiny reply."}
        yield {"type": "metrics", "outputTokens": 2, "promptTokens": 10, "fixture": True}

worker.serve(os.environ["LOCAI_WORKER_TOKEN"], os.environ["LOCAI_QWEN_MODEL_PATH"], 0, Stand)
`);
    const model = folder('tiny-model', { model_type: 'tiny_test', text_config: { num_hidden_layers: 4, hidden_size: 128 }, quantization: { bits: 2, group_size: 32 } });
    const token = 'tok-' + Math.random().toString(36).slice(2);
    const child = spawn(python, [join(dir, 'runner.py')], { env: { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: token, LOCAI_QWEN_MODEL_PATH: model, LOCAI_LOCAL_MODEL: 'tiny-test', PYTHONUNBUFFERED: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child); child.stderr!.resume();
    const first: string = await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('no protocol line')), 8000); createInterface({ input: child.stdout! }).once('line', l => { clearTimeout(t); resolve(l); }); });
    const port = JSON.parse(first).port; assert.ok(Number.isInteger(port));
    const H = { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' };
    const get = (p: string) => fetch(`http://127.0.0.1:${port}${p}`, { headers: H });
    let health: { state?: string; identity?: { id: string; contextTokens: number; profile: string } } = {};
    for (const end = Date.now() + 8000; Date.now() < end; await new Promise(r => setTimeout(r, 50))) { health = await (await get('/health')).json(); if (health.state === 'ready') break; }
    assert.equal(health.state, 'ready', JSON.stringify(health));
    assert.equal(health.identity?.id, 'made-up/Tiny-Test-2bit'); assert.equal(health.identity?.contextTokens, 8192); assert.equal(health.identity?.profile, 'tiny-test');
    const gen = (requestId: string, maxTokens: number) => fetch(`http://127.0.0.1:${port}/generate`, { method: 'POST', headers: H, body: JSON.stringify({ requestId, messages: [{ role: 'system', content: 'Test only' }, { role: 'user', content: 'Hello' }], maxTokens }) });
    const ok = await gen('r1', 1000); assert.equal(ok.status, 200, await ok.clone().text()); assert.match(await ok.text(), /completed/);
    const over = await gen('r2', 1025); assert.equal(over.status, 422); assert.match(JSON.stringify(await over.json()), /output-limit/);
  });

  await provesAsync({ claim: ['v684.a01', 'v684.a02'], id: 'v6889.s1.a.service_refuses_an_unknown_key_and_passes_the_known_one', evidence: 'production-behavior', sourceRef: 'createQwenService launch with an injected spawnImpl' }, async () => {
    const calls: Array<{ env?: Record<string, string> }> = [];
    const spawnImpl = (_exe: string, _args: string[], o: { env?: Record<string, string> }) => { calls.push(o); const c = spawn(python, ['-c', 'import time; time.sleep(30)'], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); return c; };
    const bad = createQwenService({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_LOCAL_MODEL' ? 'nope' : ''), platform: 'linux' as NodeJS.Platform, spawnImpl });
    const r = await bad.launch(); assert.equal(r.code, 422); assert.match(JSON.stringify(r.body), /"nope"|\\"nope\\"/); assert.equal(calls.length, 0, 'nothing spawned');
    const st = await bad.status(); assert.equal(st.configured.profileKnown, false); bad.shutdown();
    const ok = createQwenService({ selfRoot: root, envValue: (k: string) => (k === 'LOCAI_QWEN_PYTHON' ? python : k === 'LOCAI_QWEN_MODEL_PATH' ? folder('svc-model', todaysConfig) : ''), platform: 'linux' as NodeJS.Platform, spawnImpl, loadTimeoutMs: 1000, autoRestart: false });
    await ok.launch();
    assert.equal(calls.length, 1); assert.equal(calls[0].env?.LOCAI_LOCAL_MODEL, LOCAL_MODELS.default);
    const s = await ok.status(); assert.equal(s.configured.profile, LOCAL_MODELS.default); assert.equal(s.configured.profileKnown, true); assert.equal(s.configured.modelId, QWEN_MODEL); assert.equal(s.configured.contextTokens, 16384);
    await ok.stop(); ok.shutdown();
  });

  await provesAsync({ claim: ['v684.a01', 'v684.a05'], id: 'v6889.s1.a.page_accepts_only_an_identity_that_equals_a_profile', evidence: 'production-behavior', sourceRef: 'src/utils/tai/localModels.ts profileOfIdentity' }, async () => {
    const id = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
    assert.equal(profileOfIdentity(id)?.key, DEFAULT_LOCAL_MODEL.key);
    for (const bad of [{ ...id, id: 'other/model' }, { ...id, runtimeVersion: '0.7.9' }, { ...id, contextTokens: 8192 }, { ...id, fixture: true }, { ...id, configSha256: 'a'.repeat(63) }, null, 'x'])
      assert.equal(profileOfIdentity(bad), null, JSON.stringify(bad));
  });
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(dir, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s1 Gate A — one profile for the local model (stand-in runtime; no Metal inference claim)');
