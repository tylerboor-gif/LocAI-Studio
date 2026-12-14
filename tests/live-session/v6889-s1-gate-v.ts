// v6.8.8.9 session 1 Gate V: a Pocket sentence's audio is bounded (2.0 s + characters / 11 per second), the guard is counted and
// reported, and double quote marks are not spoken. The worker tests run the REAL scripts/locai-pocket-worker.py in Python with a
// scripted stand-in for the pocket_tts package. Made-up text only, no network beyond localhost, no Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPocketService } from '../../scripts/locai-pocket-service.mjs';
import { buildCalibrationReport } from '../../src/utils/tai/tuning/tuningSession';
import { speakable, heardAsWritten } from '../../src/utils/tai/speakable';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = {};
const RATE = 24000, CHUNK = 2400;   // the stand-in's chunks are 0.1 s
const boundOf = (text: string) => Math.floor((2.0 + text.length / 11.0) * RATE);

// The stand-in: text starting "Normal" is a short, well-behaved sentence (5 chunks). Any other sentence never reaches its own end
// of speech: it keeps yielding 0.5-amplitude chunks (at most 400, 40 s) until `stop` is set. withStop=false has no `stop` parameter.
const standIn = (withStop: boolean, flag: string) => `import threading
class TTSModel:
    sample_rate = ${RATE}
    @classmethod
    def load_model(cls, language=None):
        return cls()
    def get_state_for_audio_prompt(self, p):
        return {"voice": p}
${withStop ? `    def generate_audio_stream(self, state, text, stop=None):
        if stop is not None:
            def watch():
                if stop.wait(20): open(${JSON.stringify(flag)}, "w").write("stop-set")
            threading.Thread(target=watch, daemon=True).start()
        n = 5 if text.startswith("Normal") else 400
        for i in range(n):
            if stop is not None and stop.is_set(): return
            yield [0.5] * ${CHUNK}
` : `    def generate_audio_stream(self, state, text):
        n = 5 if text.startswith("Normal") else 400
        for i in range(n):
            yield [0.5] * ${CHUNK}
`}`;

type Line = { type: string; [k: string]: unknown };
async function withWorker(withStop: boolean, fn: (say: (text: string) => Promise<{ lines: Line[]; pcm: Buffer[] }>, flag: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-v6889-')); mkdirSync(dir, { recursive: true });
  const flag = join(dir, 'stop.flag');
  writeFileSync(join(dir, 'pocket_tts.py'), standIn(withStop, flag));
  const token = 'tok-v6889';
  const child = spawn('python3', [join(process.cwd(), 'scripts/locai-pocket-worker.py')], { env: { PATH: process.env.PATH ?? '', PYTHONPATH: dir, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const port: number = await new Promise((res, rej) => { let buf = ''; const t = setTimeout(() => rej(new Error('worker did not announce a port')), 8000); child.stdout.on('data', d => { buf += d; const m = /"port": (\d+)/.exec(buf); if (m) { clearTimeout(t); res(Number(m[1])); } }); child.on('exit', () => rej(new Error('worker exited early'))); });
    const call = (path: string, body: unknown) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await call('/load', { voice: 'paul', prompt: 'paul' })).status, 200);
    let job = 0;
    const say = async (text: string) => {
      const r = await call('/synthesize', { jobId: `j${++job}`, voice: 'paul', prompt: 'paul', text });
      const lines = (await r.text()).split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as Line);
      return { lines, pcm: lines.filter(l => l.type === 'audio').map(l => Buffer.from(String(l.pcm16), 'base64')) };
    };
    await fn(say, flag);
  } finally { child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
}
const samplesOf = (pcm: Buffer[]) => pcm.reduce((n, b) => n + b.length / 2, 0);

await provesAsync({ ...C, id: 'v6889.s1.v1.runaway_sentence_cut_with_stop', evidence: ['production-behavior'], sourceRef: 'scripts/locai-pocket-worker.py _synthesize: length guard, stream takes stop' }, async () => {
  await withWorker(true, async (say, flag) => {
    const text = 'Ask Paul to call me back this afternoon.';
    const { lines, pcm } = await say(text);
    const bound = boundOf(text), got = samplesOf(pcm);
    assert.ok(got <= bound, `never more than the bound (${got} > ${bound})`);
    assert.ok(got > bound - CHUNK, `cut at the bound, within one chunk (${got} vs ${bound})`);
    assert.ok(got < 400 * CHUNK, 'the runaway did not play out');
    for (let i = 0; i < 50 && !existsSync(flag); i++) await new Promise(r => setTimeout(r, 50));
    assert.ok(existsSync(flag), 'the stand-in saw its stop event set');
    const metrics = lines.find(l => l.type === 'metrics')!;
    assert.equal(metrics.lengthGuard, true, 'the metrics line says lengthGuard');
    assert.equal(lines[lines.length - 1].type, 'completed', 'a completed line follows');
    assert.ok(lines.findIndex(l => l.type === 'metrics') < lines.findIndex(l => l.type === 'completed'));
    // The last 30 ms (720 samples) of the last chunk fade to silence; what is before is untouched.
    const last = pcm[pcm.length - 1], s = (i: number) => last.readInt16LE(i * 2), n = last.length / 2, fade = Math.floor(0.03 * RATE);
    assert.ok(n >= fade, 'the cut chunk is long enough to carry the whole fade');
    assert.equal(s(n - 1), 0, 'the last sample is 0');
    assert.equal(s(n - fade - 1), 16383, 'before the fade the chunk is untouched');
    for (let i = n - fade + 1; i < n; i++) assert.ok(s(i) <= s(i - 1), 'the fade only goes down');
    assert.ok(s(n - fade) < 16383, 'the fade starts inside the last 30 ms');
    assert.equal(pcm[0].readInt16LE(0), 16383, 'earlier chunks are not faded');
  });
});

await provesAsync({ ...C, id: 'v6889.s1.v1.runaway_sentence_cut_without_stop', evidence: ['production-behavior'], sourceRef: 'scripts/locai-pocket-worker.py takes_stop: a stream without stop is cut by not reading further' }, async () => {
  await withWorker(false, async (say) => {
    const text = 'Please read this one short line.';
    const { lines, pcm } = await say(text);
    const bound = boundOf(text), got = samplesOf(pcm);
    assert.ok(got <= bound && got > bound - CHUNK, `cut at the bound (${got} vs ${bound})`);
    assert.equal(lines.find(l => l.type === 'metrics')?.lengthGuard, true);
    assert.equal(lines[lines.length - 1].type, 'completed');
    const last = pcm[pcm.length - 1]; assert.equal(last.readInt16LE(last.length - 2), 0, 'the end is faded to 0 here too');
  });
});

await provesAsync({ ...C, id: 'v6889.s1.v1.normal_sentence_untouched', evidence: ['production-behavior'], sourceRef: 'scripts/locai-pocket-worker.py: audio under the bound is sent whole, no lengthGuard key' }, async () => {
  for (const withStop of [true, false]) await withWorker(withStop, async (say, flag) => {
    const { lines, pcm } = await say('Normal sentence here.');
    assert.equal(samplesOf(pcm), 5 * CHUNK, 'all five chunks arrive');
    assert.ok(samplesOf(pcm) < boundOf('Normal sentence here.'));
    assert.ok(pcm.every(b => b.readInt16LE(b.length - 2) === 16383), 'no fade on a sentence that ended by itself');
    const metrics = lines.find(l => l.type === 'metrics')!;
    assert.ok(!('lengthGuard' in metrics), 'no lengthGuard key');
    assert.equal(lines[lines.length - 1].type, 'completed');
    assert.ok(!existsSync(flag), 'stop was never set');
  });
});

await provesAsync({ ...C, id: 'v6889.s1.v1.worker_constants_and_helpers', evidence: ['source-structure'], sourceRef: 'scripts/locai-pocket-worker.py LENGTH_GUARD_*' }, async () => {
  const py = (await import('node:fs')).readFileSync('scripts/locai-pocket-worker.py', 'utf8');
  assert.match(py, /LENGTH_GUARD_BASE_S = 2\.0\b/); assert.match(py, /LENGTH_GUARD_CHARS_PER_S = 11\.0\b/);
});

// The service, with the real worker backend over a stand-in worker process whose metrics say what the real worker says.
const manifestFile = () => { const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-v6889-m-')); const f = join(dir, 'pocket-voices.json'); writeFileSync(f, JSON.stringify({ engine: { python: process.execPath, version: '4.0.1' }, voices: [{ id: 'paul' }] })); return f; };
await provesAsync({ ...C, id: 'v6889.s1.v2.service_counts_guarded_sentences', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service status().lengthGuard and the record facts()' }, async () => {
  const { EventEmitter } = await import('node:events'); const { Readable } = await import('node:stream');
  const spawnImpl = () => { const c = new EventEmitter() as EventEmitter & { stdout: Readable; stderr: { resume(): void }; kill(): void }; c.stdout = Readable.from([JSON.stringify({ protocol: 'locai-pocket/1', port: 4100 }) + '\n']); c.stderr = { resume() {} }; c.kill = () => undefined; return c; };
  const enc = new TextEncoder(), line = (o: unknown) => enc.encode(JSON.stringify(o) + '\n');
  const fetchImpl = (async (u: string, init?: { body?: string }) => {
    const p = new URL(u).pathname;
    if (p === '/load') return new Response(JSON.stringify({ ok: true, loadMs: 5, modelLoaded: true, voiceLoaded: true, warmed: true, warmupMs: 2 }));
    if (p === '/health') return new Response(JSON.stringify({ state: 'ready', modelLoaded: true, voices: ['paul'], rssMb: 400 }));
    if (p === '/synthesize') {
      const guarded = !String(JSON.parse(init?.body ?? '{}').text).startsWith('Normal');
      return new Response(new ReadableStream<Uint8Array>({ start(c) {
        c.enqueue(line({ type: 'audio', seq: 1, sampleRate: 24000, pcm16: Buffer.alloc(960).toString('base64') }));
        c.enqueue(line({ type: 'metrics', loadMs: 0, ttfaMs: 10, genMs: 50, audioSec: 0.02, rtf: 1, rssMb: 400, streaming: true, ...(guarded ? { lengthGuard: true } : {}) }));
        c.enqueue(line({ type: 'completed' })); c.close();
      } }));
    }
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  const svc = createPocketService({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_POCKET_MANIFEST' ? manifestFile() : undefined, spawnImpl: spawnImpl as never, fetchImpl, home: '/Users/fixture', now: () => 5000 });
  assert.equal((await svc.warm('pocket:paul')).ok, true);
  assert.deepEqual((await svc.status()).lengthGuard, { since: 5000, sentences: 0, guarded: 0 }, 'nothing counted yet');
  const a: { receipt?: Record<string, unknown> } = {}, b: { receipt?: Record<string, unknown> } = {};
  await svc.synthesize({ voiceId: 'pocket:paul', text: 'Normal sentence here.' }, () => undefined, undefined, a);
  await svc.synthesize({ voiceId: 'pocket:paul', text: 'A runaway sentence.' }, () => undefined, undefined, b);
  assert.deepEqual((await svc.status()).lengthGuard, { since: 5000, sentences: 2, guarded: 1 }, 'two sentences, one guarded');
  assert.equal(b.receipt?.lengthGuard, true, 'the guarded sentence carries lengthGuard on its record');
  assert.ok(!('lengthGuard' in (a.receipt ?? {})), 'the normal one does not');
  svc.shutdown();
});

await provesAsync({ ...C, id: 'v6889.s1.v2.calibration_report_pocket_worker', evidence: ['production-behavior'], sourceRef: 'tuningSession.buildCalibrationReport pocketWorker' }, async () => {
  const base = { at: 1, locaiVersion: 'x', session: { mode: 'qwen-apple', state: 'idle' } as never, tuning: null, levels: null, retained: null, native: null, evidence: {} as never, answers: {} };
  const withIt = buildCalibrationReport({ ...base, pocket: { lengthGuard: { since: 123, sentences: 40, guarded: 2 } } });
  assert.deepEqual(withIt.pocketWorker, { since: 123, sentences: 40, lengthGuarded: 2 });
  assert.equal(buildCalibrationReport(base).pocketWorker, null, 'without a Pocket status: null');
  assert.equal(buildCalibrationReport({ ...base, pocket: null }).pocketWorker, null);
  assert.equal(buildCalibrationReport({ ...base, pocket: {} }).pocketWorker, null, 'a status with no lengthGuard: null');
});

await provesAsync({ ...C, id: 'v6889.s1.v3.double_quotes_not_spoken', evidence: ['production-behavior'], sourceRef: 'speakable.ts DOUBLE_QUOTES' }, async () => {
  const written = 'Ask "Paul" to call.';
  const s = speakable(written);
  assert.equal(s.text, 'Ask Paul to call.'); assert.equal(s.changed, true);
  const curly = speakable('Say “Paul” and „Anna“ now.');
  assert.equal(curly.text, 'Say Paul and Anna now.', 'curly open, close and low marks are left out');
  assert.equal(speakable('It’s fine.').text, 'It’s fine.'); assert.equal(speakable("Ty's idea.").text, "Ty's idea.");
  assert.equal(speakable("It’s \"Ty's\" idea.").text, "It’s Ty's idea.", 'apostrophes stay beside removed double quotes');
  for (const x of [s, curly, speakable('He said "hi", then "bye".')]) {
    assert.equal(x.map.length, x.text.length + 1); assert.equal(x.map[x.text.length], x.original.length);
    for (let i = 1; i < x.map.length; i++) assert.ok(x.map[i] > x.map[i - 1], `map is strictly increasing at ${i}`);
    for (let i = 0; i < x.text.length; i++) assert.equal(x.original[x.map[i]], x.text[i], 'each spoken character maps to itself in the written text');
  }
  assert.equal(heardAsWritten(s, 'Ask Paul'), 'Ask "Paul', 'a partial maps back into the written text, with the mark it passed');
  assert.equal(heardAsWritten(s, 'Ask '), 'Ask', 'stopped before the name: before the opening mark');
  assert.equal(heardAsWritten(s, s.text), written, 'all heard: the whole written text');
});

finishEvidenceSuite('v6.8.8.9 s1 Gate V: Pocket length guard, its report, no spoken double quotes');
