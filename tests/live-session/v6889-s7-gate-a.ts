// v6.8.8.9 session 7, Gate A (A1, A2) — a stand-in worker takes one clip for a profile that hears and refuses it for one that does not; the launcher's
// generate bound holds a 30-second clip. $0: no model, no provider, no network beyond loopback. Made-up clips (a quiet tone built here, never a voice).
//   half 1  the PRODUCTION worker (scripts/locai-qwen-worker.py serve()) spawned with tests/support/qwen-worker-audio-fixture.py (the tools fixture plus a
//           generate that takes audio=(bytes, seconds); the load's clip check is the production MlxRuntime.probe_audio run on it) under LOCAI_LOCAL_MODEL:
//           gemma4-e4b (audio true) reports features.audio enabled and its generate receives the clip (5, 15 and 30 s, the largest about 1.3 MB of base64);
//           qwen3.5-4b (audio false) reports it off and a clip is refused 409 audio-unsupported with nothing generated; a malformed clip, a clip of 31 s,
//           one that is not 16 kHz mono 16-bit, and a clip with a picture are refused with their own codes and nothing generated.
//   half 2  the real createQwenService launcher: /tai/local/generate takes a body of about 1.4 MB (the clip reaches the worker whole), the same size
//           on /tai/local/prime is refused 413, and a generate over its own 2 MiB bound is refused 413.
//   What only the owner's Mac can prove: that mlx-vlm hears the clip.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { createQwenService, QWEN_PROTOCOL, GENERATE_MAX_JSON } from '../../scripts/locai-qwen-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const TOKEN = 'audio-test-token';
const children: ChildProcess[] = [], servers: Server[] = [];
const scratch = mkdtempSync(join(tmpdir(), 'locai-s7-audio-'));
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

/** A WAV of `seconds` of a quiet tone: PCM, `rate` Hz, `channels`, 16-bit. */
function wav(seconds: number, rate = 16000, channels = 1): Buffer {
  const frames = Math.round(seconds * rate), data = Buffer.alloc(frames * channels * 2);
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels; c++) data.writeInt16LE(Math.round(3000 * Math.sin(2 * Math.PI * 440 * i / rate)), (i * channels + c) * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * channels * 2, 28); h.writeUInt16LE(channels * 2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const clip = (b: Buffer) => ({ format: 'wav', data: b.toString('base64') });
/** A 32x32 PNG (for the picture-and-clip refusal). */
function png(): Buffer {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(32, 0); ihdr.writeUInt32BE(32, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: 32 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(96, 120)])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

type Worker = { health: () => Promise<any>; post: (path: string, body: unknown) => Promise<{ status: number; json: any; text: string }>; turns: () => Array<{ audio: number | null; bytes: number | null; last: string }> };
async function startWorker(profile: string): Promise<Worker> {
  const log = join(scratch, `${profile}-${children.length}.log`);
  const env: Record<string, string> = { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: TOKEN, LOCAI_QWEN_MODEL_PATH: '/nonexistent/model', LOCAI_LOCAL_MODEL: profile, LOCAI_FIXTURE_LOG: log, PYTHONUNBUFFERED: '1' };
  const child = spawn(python, [join(root, 'tests/support/qwen-worker-audio-fixture.py')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(child);
  const line: string = await new Promise((resolve, reject) => { const rl = createInterface({ input: child.stdout! }); rl.once('line', resolve); child.once('exit', c => reject(new Error(`worker exited ${c}`))); setTimeout(() => reject(new Error('worker printed no port')), 10_000); });
  const port = JSON.parse(line).port, headers = { 'X-LocAI-Worker-Token': TOKEN, 'Content-Type': 'application/json' };
  const url = (p: string) => `http://127.0.0.1:${port}${p}`;
  const health = async () => (await fetch(url('/health'), { headers })).json() as Promise<any>;
  await until(health, h => h.state === 'ready', 'worker ready');
  const post = async (path: string, body: unknown) => { const r = await fetch(url(path), { method: 'POST', headers, body: JSON.stringify(body) }); const text = await r.text(); let json: any = null; try { json = JSON.parse(text); } catch { /* ndjson */ } return { status: r.status, json, text }; };
  const turns = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
  return { health, post, turns };
}
const asked = (extra: Record<string, unknown>, text = 'What is this about?') => ({ requestId: `audio-${Math.random().toString(36).slice(2, 10)}`, messages: [{ role: 'user', content: text }], maxTokens: 20, ...extra });
const frames = (text: string) => text.split('\n').filter(Boolean).map(l => JSON.parse(l));

try {
  await provesAsync({ ...C, id: 'v6889.s7.a.a_profile_with_audio_proves_it_at_load_and_its_generate_receives_the_clip', sourceRef: 'scripts/locai-qwen-worker.py probe_audio, serve() /generate (audio), validate_audio' }, async () => {
    const w = await startWorker('gemma4-e4b');
    const f = (await w.health()).features.audio;
    assert.equal(f.enabled, true, `the load's one-second clip was read: ${JSON.stringify(f)}`);
    assert.equal(w.turns().length, 0, 'the load\'s own check is not a turn');
    for (const seconds of [5, 15, 30]) {
      const body = asked({ audio: clip(wav(seconds)) });
      const r = await w.post('/generate', body);
      assert.equal(r.status, 200, `a ${seconds} s clip (${JSON.stringify(body).length} bytes of request): ${r.text.slice(0, 200)}`);
      const fr = frames(r.text);
      assert.ok(fr.some(x => x.type === 'text' && x.text === `Heard ${seconds}.0 s.`), `the clip reached generate: ${r.text.slice(0, 300)}`);
      assert.ok(fr.some(x => x.type === 'metrics' && x.audioSeconds === seconds), 'metrics carry audioSeconds');
      assert.deepEqual(w.turns().at(-1), { audio: seconds, bytes: 44 + seconds * 32000, last: 'What is this about?' });
    }
    const without = await w.post('/generate', asked({}, 'Plain words.'));
    assert.equal(without.status, 200); assert.equal(w.turns().at(-1)!.audio, null, 'a turn with no clip carries none');
  });

  await provesAsync({ ...C, id: 'v6889.s7.a.a_profile_without_audio_reports_it_off_and_refuses_a_clip_with_nothing_generated', sourceRef: 'scripts/locai-qwen-worker.py probe_audio, serve() /generate (audio-unsupported)' }, async () => {
    const w = await startWorker('qwen3.5-4b');
    const f = (await w.health()).features.audio;
    assert.equal(f.enabled, false); assert.ok(String(f.reason).includes('local-models.json'), String(f.reason));
    const r = await w.post('/generate', asked({ audio: clip(wav(5)) }));
    assert.equal(r.status, 409, r.text); assert.equal(r.json.error.code, 'audio-unsupported');
    assert.equal(w.turns().length, 0, 'nothing was generated');
    const plain = await w.post('/generate', asked({}, 'Plain words.'));
    assert.equal(plain.status, 200, 'the same worker still answers a turn without a clip'); assert.equal(w.turns().length, 1);
  });

  await provesAsync({ ...C, id: 'v6889.s7.a.a_malformed_or_too_long_clip_is_refused_with_its_code_and_nothing_generated', sourceRef: 'scripts/locai-qwen-worker.py validate_audio' }, async () => {
    const w = await startWorker('gemma4-e4b');
    const refuse = async (audio: unknown, status: number, code: string, label: string) => {
      const r = await w.post('/generate', asked({ audio }));
      assert.equal(r.status, status, `${label}: ${r.text.slice(0, 200)}`); assert.equal(r.json.error.code, code, label);
    };
    await refuse({ format: 'mp3', data: wav(1).toString('base64') }, 422, 'audio-invalid', 'another format');
    await refuse({ format: 'wav' }, 422, 'audio-invalid', 'no data');
    await refuse('not an object', 422, 'audio-invalid', 'not an object');
    await refuse({ format: 'wav', data: '!!not base64!!' }, 422, 'audio-invalid', 'not base64');
    await refuse({ format: 'wav', data: Buffer.from('this is not a wav file at all').toString('base64') }, 422, 'audio-invalid', 'not a WAV');
    await refuse(clip(wav(1, 8000)), 422, 'audio-invalid', '8 kHz');
    await refuse(clip(wav(1, 16000, 2)), 422, 'audio-invalid', 'stereo');
    await refuse(clip(wav(0)), 422, 'audio-invalid', 'no sound');
    await refuse(clip(wav(30.5)), 422, 'audio-too-long', '30.5 s');
    await refuse(clip(wav(31)), 422, 'audio-too-long', '31 s');
    const p = png();
    const both = await w.post('/generate', asked({ audio: clip(wav(2)), image: { format: 'png', data: p.toString('base64'), source: 'given', sha256: createHash('sha256').update(p).digest('hex') } }));
    assert.equal(both.status, 422, both.text.slice(0, 200)); assert.equal(both.json.error.code, 'audio-invalid', 'a picture and a clip are not asked together');
    assert.equal(w.turns().length, 0, 'not one of them was generated');
  });

  /* ───────────── half 2: the launcher's generate bound ───────────── */
  await provesAsync({ ...C, id: 'v6889.s7.a.the_launchers_generate_takes_a_1_4_mb_body_and_every_other_route_keeps_256_kb', sourceRef: 'scripts/locai-qwen-service.mjs GENERATE_MAX_JSON, readBoundedJson' }, async () => {
    const home = mkdtempSync(join(tmpdir(), 'locai-s7-audio-home-')), realHome = process.env.HOME;
    mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
    mkdirSync(join(home, 'locai-qwen/model'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/model/config.json'), '{}');
    process.env.HOME = home;
    try {
      assert.equal(GENERATE_MAX_JSON, 2 * 1024 * 1024);
      const seen: Array<{ path: string; bytes: number; audio: number | null }> = [];
      let current: ChildProcess | null = null;
      const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41997 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
      const fetchImpl = async (u: string, init?: RequestInit) => {
        const path = new URL(u).pathname;
        if (path === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready' }), { status: 200 });
        if (path === '/shutdown') { current?.kill(); return new Response('{}', { status: 200 }); }
        if (path === '/generate' || path === '/prime') {
          const b = JSON.parse(String(init?.body)); seen.push({ path, bytes: String(init?.body).length, audio: typeof b.audio?.data === 'string' ? b.audio.data.length : null });
          return path === '/prime' ? new Response(JSON.stringify({ ok: true, remembered: false, boundaryTokens: 1 }), { status: 200 })
            : new Response(`${JSON.stringify({ type: 'started', requestId: b.requestId })}\n${JSON.stringify({ type: 'completed', requestId: b.requestId, metrics: {} })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
        }
        return new Response('{}', { status: 404 });
      };
      const svc = createQwenService({ selfRoot: root, envValue: () => '', platform: 'linux' as NodeJS.Platform, spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: false } as never);
      const server = createServer(async (req, res) => {
        const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
        if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
      });
      await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
      const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
      const post = async (path: string, body: unknown) => { const r = await fetch(`${base}${path}`, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, text: await r.text() }; };
      try {
        assert.equal((await post('/tai/local/launch', {})).code, 202);
        await until(async () => (await svc.status()).state, s => s === 'ready', 'service ready');
        const big = clip(wav(30)), size = JSON.stringify(asked({ audio: big })).length;
        assert.ok(size > 1_200_000 && size < 1_500_000, `a 30 s clip is about 1.4 MB of request (${size})`);
        const ok = await post('/tai/local/generate', asked({ audio: big }));
        assert.equal(ok.code, 200, ok.text.slice(0, 200));
        assert.deepEqual(seen.at(-1), { path: '/generate', bytes: size, audio: big.data.length }, 'the clip reached the worker whole');
        // every other route keeps 256 KB: the same clip on prime is refused before anything is asked of the worker
        const before = seen.length;
        const prime = await post('/tai/local/prime', { messages: [{ role: 'system', content: 'Made-up start.' }], audio: big });
        assert.equal(prime.code, 413, prime.text.slice(0, 200)); assert.equal(seen.length, before, 'the worker was not asked');
        const small = await post('/tai/local/prime', { messages: [{ role: 'system', content: 'Made-up start.' }], tools: [] });
        assert.equal(small.code, 200, 'a small prime is as it was');
        // a generate has its own bound too
        const huge = await post('/tai/local/generate', asked({ audio: { format: 'wav', data: 'A'.repeat(GENERATE_MAX_JSON) } }));
        assert.equal(huge.code, 413, huge.text.slice(0, 200)); assert.equal(seen.length, before + 1, 'and again the worker was not asked');
      } finally { svc.shutdown(); }
    } finally { if (realHome === undefined) delete process.env.HOME; else process.env.HOME = realHome; rmSync(home, { recursive: true, force: true }); }
  });
} finally {
  for (const s of servers) { s.closeAllConnections(); await new Promise<void>(r => s.close(() => r())); }
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill('SIGKILL');
  rmSync(scratch, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.9 s7 Gate A: a profile that hears takes one clip and one that does not refuses it; a generate holds a 30-second clip and every other route keeps its bound');
