// v6.8.6.6 corrective: preparing Pocket runs a short silent generation, so the first real reply does not pay the
// one-time initialization (the owner's first reply fell back with slow-first-audio while "warm"). Fixture twin models the cost.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPocketService } from '../../scripts/locai-pocket-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const make = (behave = 'cold-first-gen') => createPocketService({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_POCKET_FIXTURE' ? '1' : k === 'LOCAI_POCKET_FIXTURE_BEHAVE' ? behave : undefined });
const firstChunk = async (svc: ReturnType<typeof make>, text: string) => {
  const info: { receipt?: Record<string, unknown> } = {}; const t0 = Date.now(); let first = -1;
  await svc.synthesize({ voiceId: 'pocket:jean', text }, () => { if (first < 0) first = Date.now() - t0; }, undefined, info);
  return { first, receipt: info.receipt };
};

await provesAsync({ claim: ['v6866.pocket_warmup'], id: 'v6866.pocket.warmup_in_prepare', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service warm() → backend.load runs one silent generation' }, async () => {
  // Without the warm-up the first sentence pays the initialization (the symptom).
  const cold = make('cold-first-gen,no-warmup');   // the pre-fix behavior: prepare loads, never generates
  await cold.warm('pocket:jean');
  const coldFirst = await firstChunk(cold, 'Hello there, this is the first reply.');
  assert.ok(coldFirst.first > 1500, `a prepared-but-never-generated worker makes the first sentence slow (${coldFirst.first} ms): the symptom this test guards`);
  // Prepared: the warm-up ran inside prepare, so the first real reply is as fast as the second.
  const svc = make();
  const w = await svc.warm('pocket:jean') as { ok: boolean; warmupMs: number | null };
  assert.equal(w.ok, true); assert.ok(typeof w.warmupMs === 'number', 'prepare reports its silent warm-up time');
  assert.equal((await svc.status()).lastWarm?.warmupMs, w.warmupMs);
  const a = await firstChunk(svc, 'Hello there, this is the first reply.');
  const b = await firstChunk(svc, 'And this is the second reply.');
  assert.ok(a.first < 600, `first real reply after prepare starts fast (${a.first} ms)`);
  assert.ok(Math.abs(a.first - b.first) < 300, `first and second replies are alike (${a.first} vs ${b.first} ms)`);
  assert.equal(a.receipt?.warmAtEnqueue, true);
  // The warm-up is silent: nothing was played or recorded as a reply.
  assert.equal((await svc.status()).receipts.filter((r: { purpose?: string }) => r.purpose === 'warmup').length, 0);
});

await provesAsync({ claim: ['v6866.pocket_warmup'], id: 'v6866.pocket.worker_warmup_source', evidence: ['source-structure'], sourceRef: 'scripts/locai-pocket-worker.py warm_up()' }, async () => {
  const py = readFileSync('scripts/locai-pocket-worker.py', 'utf8');
  assert.match(py, /def warm_up\(voice\)/);
  assert.match(py, /ms = load_voice\(voice, b\.get\("prompt"\)\)\s+warm_ms = warm_up\(voice\)/, 'the warm-up runs inside /load, under the generation lock');
  assert.doesNotMatch(py.slice(py.indexOf('def warm_up'), py.indexOf('def to_pcm16')), /_line\(|wfile/, 'the warm-up never sends or plays its audio');
  assert.match(py, /state\["warmed"\] = set\(\)/, 'an unload forgets that it was warmed');
});

await provesAsync({ claim: ['v6866.pocket_warmup'], id: 'v6866.pocket.loaded_is_not_warmed', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service warm()/readiness() over a worker whose silent generation fails once' }, async () => {
  // A failed silent generation: the voice is loaded, never "warmed", with a bounded reason; the first real sentence still pays the initialization.
  const failing = make('cold-first-gen,warmup-fail');
  const w = await failing.warm('pocket:jean') as { ok: boolean; loaded: boolean; warmed: boolean; warmupFailure?: string };
  assert.deepEqual([w.ok, w.loaded, w.warmed], [true, true, false]); assert.match(String(w.warmupFailure), /silent generation failed/);
  const r = await failing.readiness('pocket:jean') as { state: string; warmed: boolean; warmupFailure?: string };
  assert.deepEqual([r.state, r.warmed], ['ready', false], 'usable (the live reply is not held), but not proven warm'); assert.ok((r.warmupFailure ?? '').length <= 160);
  const st = await failing.status();
  assert.equal(st.lastWarm?.warmed, false); assert.deepEqual(st.warmed, []); assert.equal(st.loadedNotWarmed[0].voice, 'jean');
  const unwarmedFirst = await firstChunk(failing, 'Hello there, this is the first reply.');
  assert.ok(unwarmedFirst.first > 1500, `a loaded-but-unwarmed voice still pays the initialization (${unwarmedFirst.first} ms)`);
  assert.equal(unwarmedFirst.receipt?.warmAtEnqueue, false); assert.equal(unwarmedFirst.receipt?.warmState, 'loaded-not-warmed'); assert.match(String(unwarmedFirst.receipt?.warmupFailure), /silent generation failed/);
  // Retrying preparation: the generation succeeds, the voice is NOT reloaded, and the first real sentence meets the first-audio budget.
  const retry = make('cold-first-gen,warmup-fail-once');
  const first = await retry.warm('pocket:jean') as { warmed: boolean; loadMs: number };
  assert.equal(first.warmed, false);
  const again = await retry.warm('pocket:jean') as { ok: boolean; warmed: boolean; loadMs: number | null };
  assert.deepEqual([again.ok, again.warmed, again.loadMs], [true, true, 0], 'the retry ran the generation only: no reload');
  assert.deepEqual(((await retry.readiness('pocket:jean')) as { warmed: boolean }).warmed, true);
  const fast = await firstChunk(retry, 'Hello there, this is the first reply.');
  assert.ok(fast.first < 600, `the first real sentence after the retry starts fast (${fast.first} ms): it does not pay the failed warm-up's initialization`);
  assert.equal(fast.receipt?.warmAtEnqueue, true); assert.equal(fast.receipt?.warmState, 'warmed');
  // Already warmed: preparing again is idempotent (nothing reloaded, nothing regenerated, still warm).
  const idem = await retry.warm('pocket:jean') as { ok: boolean; warmed: boolean; loadMs: number | null; warmupMs: number | null };
  assert.deepEqual([idem.ok, idem.warmed, idem.loadMs, idem.warmupMs], [true, true, 0, 0]);
  // A retry never overlaps a sentence being spoken: it is put off (no model mutation while generating).
  const slow = make('warmup-fail-once');
  await slow.warm('pocket:jean');
  const speaking = slow.synthesize({ voiceId: 'pocket:jean', text: 'A longer sentence that takes a little while to speak aloud now.' }, () => undefined, undefined, {});
  await new Promise(r2 => setTimeout(r2, 60));
  assert.equal(((await slow.warm('pocket:jean')) as { deferred?: string }).deferred, 'speaking');
  await speaking;
  assert.equal(((await slow.warm('pocket:jean')) as { warmed: boolean }).warmed, true, 'prepared again once the sentence ended');
});

// The REAL Python worker (a stand-in for the pocket_tts package; no torch, no model). /load reports the three facts apart.
await provesAsync({ claim: ['v6866.pocket_warmup'], id: 'v6866.pocket.real_worker_load_report', evidence: ['production-behavior'], sourceRef: 'scripts/locai-pocket-worker.py /load, /health, /synthesize' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-stub-')), flag = join(dir, 'fail'), token = 'tok-stub';
  writeFileSync(flag, '1');
  const child = spawn('python3', ['scripts/locai-pocket-worker.py'], { cwd: process.cwd(), env: { PATH: process.env.PATH ?? '', LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: '0', PYTHONPATH: join(process.cwd(), 'tests/support/pocket-tts-stub'), STUB_WARMUP_FAIL_FLAG: flag }, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const port: number = await new Promise((res, rej) => { child.stdout.once('data', d => res(JSON.parse(String(d)).port)); child.once('error', rej); setTimeout(() => rej(new Error('worker did not start')), 8000); });
    const call = async (path: string, body?: unknown) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return r.json() as Promise<Record<string, unknown>>; };
    const one = await call('/load', { voice: 'jean', prompt: 'jean' });
    assert.deepEqual([one.ok, one.modelLoaded, one.voiceLoaded, one.warmed], [true, true, true, false], 'a failed silent generation: loaded, not warmed');
    assert.equal(one.warmupMs, null); assert.match(String(one.warmupFailure), /^RuntimeError: kernel init failed/);
    assert.ok(String(one.warmupFailure).length <= 160); assert.doesNotMatch(String(one.warmupFailure), /\/Users|A{40}/, 'the reason is sanitized: no paths, no long tokens');
    const h1 = await call('/health'); assert.deepEqual(h1.warmed, []); assert.ok(Object.keys(h1.warmupFailures as object).includes('jean'));
    rmSync(flag);   // the condition that failed it has passed
    const two = await call('/load', { voice: 'jean', prompt: 'jean' });
    assert.deepEqual([two.warmed, two.warmupFailure, two.loadMs, two.retried], [true, null, 0, true], 'the retry only generated: the model was not reloaded');
    const three = await call('/load', { voice: 'jean', prompt: 'jean' });
    assert.deepEqual([three.warmed, three.skipped, three.loadMs], [true, 'already-loaded', 0], 'preparing a warmed voice is idempotent');
    assert.deepEqual((await call('/health')).warmed, ['jean']);
    await call('/unload', {});
    assert.deepEqual((await call('/health')).warmed, [], 'an unload forgets it was warmed');
  } finally { child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); }
});

finishEvidenceSuite('v6.8.6.6 corrective: Pocket silent warm-up in prepare');
