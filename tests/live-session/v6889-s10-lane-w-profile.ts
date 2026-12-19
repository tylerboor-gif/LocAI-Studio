// v6.8.8.9 session 10, Lane W, Z3 (the worker side) — every answer carries the profile that answered, read from the worker. $0: no model, no
// provider, no network beyond loopback; made-up sentences. The PRODUCTION worker (scripts/locai-qwen-worker.py serve()) spawned with the kept
// fixture (tests/support/qwen-worker-kept-fixture.py) under each profile of scripts/local-models.json (LOCAI_LOCAL_MODEL, as the launcher
// passes it), and the real createQwenService spawning that worker. Proves:
//   1 /health says `profile`; every /generate stream's `context` frame carries `profile` and `sampling` {temperature, topP, topK} exactly as
//     the worker resolved them for that request (the profile's own top-k, or null, when the request sets none; the request's when it does);
//     a warm read's answer (read, remembered, refused) names the profile;
//   2 the launcher passes the worker's `profile` on in the warm read's answer, the stream's context frame reaches the page as the worker
//     wrote it, and the in-process askOnce returns `profile` beside text and tool, read from the frame.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createServer, type Server } from 'node:http';
import { createQwenService } from '../../scripts/locai-qwen-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; sampling: { temperature: number; topP: number; topK?: number | null } }> };
const FIXTURE = join(root, 'tests/support/qwen-worker-kept-fixture.py');
const TOKEN = 'lane-w-profile-token';
const children: ChildProcess[] = [], servers: Server[] = [];
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}
type Frame = Record<string, any> & { type: string };
async function worker(profile: string) {
  const env = { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: '/nonexistent/model', LOCAI_LOCAL_MODEL: profile, PYTHONUNBUFFERED: '1' };
  const child = spawn(python, [FIXTURE], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const health = async () => (await fetch(`http://127.0.0.1:${port}/health`, { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'worker ready');
  const post = (path: string, body: unknown) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  let n = 0;
  const ask = async (extra: Record<string, unknown> = {}): Promise<Frame[]> => (await (await post('/generate', { requestId: `p-${++n}`, messages: [{ role: 'user', content: 'Hello there.' }], maxTokens: 16, ...extra })).text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  const prime = async (body: unknown) => { const r = await post('/prime', body); return { status: r.status, json: await r.json() as any }; };
  return { health, ask, prime, child };
}

try {
  await provesAsync({ ...C, id: 'v6889.s10.z3.the_worker_names_its_profile_and_the_sampling_it_resolved_on_every_answer', sourceRef: 'scripts/locai-qwen-worker.py serve() (/health profile, /generate context frame, /prime answers)' }, async () => {
    assert.ok(python, 'python3 is here');
    for (const p of FILE.profiles) {
      const w = await worker(p.key);
      assert.equal((await w.health()).profile, p.key, `${p.key}: /health names it`);
      const plain = (await w.ask()).find(f => f.type === 'context')!;
      assert.equal(plain.profile, p.key, 'the context frame names the profile that answers');
      assert.deepEqual(plain.sampling, { temperature: p.sampling.temperature, topP: p.sampling.topP, topK: p.sampling.topK ?? null }, `${p.key}: none asked: the profile's own, top-k null when it has none`);
      const asked = (await w.ask({ temperature: 0.6, topP: 0.9, topK: 64 })).find(f => f.type === 'context')!;
      assert.deepEqual(asked.sampling, { temperature: 0.6, topP: 0.9, topK: 64 }, 'as resolved for this request');
      const off = (await w.ask({ temperature: 0.3, topP: 0.95, topK: null })).find(f => f.type === 'context')!;
      assert.deepEqual(off.sampling, { temperature: 0.3, topP: 0.95, topK: null }, 'a request\'s null top-k (Off) is none, and says so');
      const start = { messages: [{ role: 'system', content: 'You are TAI. A made-up start.' }] };
      const read = await w.prime(start), again = await w.prime(start);
      assert.deepEqual([read.status, read.json.profile, read.json.remembered], [200, p.key, false]);
      assert.deepEqual([again.json.profile, again.json.remembered], [p.key, true], 'a remembered answer names it too');
      const refused = await w.prime({ messages: [{ role: 'user', content: 'not a start' }] });
      assert.equal(refused.json.ok, false); assert.equal(refused.json.profile, p.key, 'and a refusal');
      w.child.kill('SIGKILL');
    }
  });

  await provesAsync({ ...C, id: 'v6889.s10.z3.the_launcher_passes_the_workers_profile_on_and_askOnce_returns_it', sourceRef: 'scripts/locai-qwen-service.mjs /tai/local/prime, /tai/local/generate, askOnce' }, async () => {
    const other = FILE.profiles.find(p => p.key !== FILE.default)!.key;
    const dir = mkdtempSync(join(tmpdir(), 'locai-s10-lane-w-profile-'));
    mkdirSync(join(dir, 'model')); writeFileSync(join(dir, 'model', 'config.json'), '{}');
    const env: Record<string, string> = { LOCAI_LOCAL_MODEL: other, LOCAI_QWEN_PYTHON: python, LOCAI_QWEN_MODEL_PATH: join(dir, 'model') };
    const svc = createQwenService({ selfRoot: root, envValue: (k: string) => env[k] ?? '', loadTimeoutMs: 6000, autoRestart: false, loadsPath: null,
      spawnImpl: (_py: string, _a: string[], o: Parameters<typeof spawn>[2]) => { const c = spawn(python, [FIXTURE], o); children.push(c); return c; } } as never);
    try {
      assert.equal((await svc.launch()).code, 202);
      await until(() => svc.status() as Promise<any>, s => s.state === 'ready', 'ready');
      assert.equal(((await svc.status()) as any).health.profile, other, 'the status carries the worker\'s own profile');
      const got = await svc.askOnce({ messages: [{ role: 'user', content: 'Hello there.' }] });
      assert.ok(got, 'answered'); assert.equal(got!.profile, other, 'read from the worker\'s frame'); assert.ok(got!.text.length > 0); assert.equal(got!.tool, null);
      const server = createServer(async (req, res) => {
        const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
        if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
      });
      await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
      const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`, H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
      const call = async (path: string, body: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, text: await r.text() }; };
      const primed = await call('/tai/local/prime', { messages: [{ role: 'system', content: 'You are TAI. A made-up start.' }] });
      assert.equal(primed.code, 200, primed.text); assert.equal(JSON.parse(primed.text).profile, other, 'the warm read\'s answer names the profile that answered');
      const turn = await call('/tai/local/generate', { requestId: 'page-1', messages: [{ role: 'user', content: 'Hello there.' }], maxTokens: 16 });
      const ctx = turn.text.split('\n').filter(Boolean).map(l => JSON.parse(l)).find((f: Frame) => f.type === 'context');
      assert.equal(ctx.profile, other, 'the page reads the context frame as the worker wrote it'); assert.ok(ctx.sampling && 'topK' in ctx.sampling);
    } finally { svc.shutdown(); rmSync(dir, { recursive: true, force: true }); }
  });
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  for (const s of servers) { s.closeAllConnections(); s.close(); }
}
finishEvidenceSuite('v6.8.8.9 s10 Lane W (Z3, worker side): every answer carries the profile that answered, read from the worker');
