// v6.8.6.3 Stage 2 checkpoint V (TTS-SCHED-01) — Qwen3-TTS scheduling, cancellation and queue recovery, from the owner's
// real-Mac receipts (tts-2..tts-5 held behind a slow first sentence; tts-8 took ~6.5 s to stop after the Apple fallback, and
// the prefetched tts-9/tts-10 then failed "busy: One generation at a time").
//   1. The production worker stops a cancelled job at its next codec step, ignores a cancel naming another job.
//   2. The launcher never dispatches into a still-busy worker (the pre-fix chunk-only cancel shape, ~1.5 s here).
//   3. The speech path: Apple taking a reply cancels that reply's prefetches; never Apple after audible Qwen; a held
//      sentence yields the worker to the next one; "first of the reply" counts held sentences; receipts say who spoke.
// Real worker process with a fake model (no MLX), fixture LocAI Voice + fixture TTS twin through real launcher routes. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { createTtsService } from '../../scripts/locai-tts-service.mjs';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6863.v_tts_scheduling' };
const PRESET = 'qwen:preset:Ryan';
type Rec = Record<string, unknown> & { id: string; outcome: string; utteranceId?: string };

/* ── 1. the production worker: per-codec-step cancel, job-scoped cancel ─────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6863.v.worker_cancel_is_step_level_and_job_scoped', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'scripts/locai-tts-worker.py MlxAudioRuntime.generate (_sample_token guard) + /cancel {jobId}; tests/support/tts-worker-sched.py' }, async () => {
  const run = (granularity: string) => { const r = spawnSync('python3', ['tests/support/tts-worker-sched.py', 'selftest'], { encoding: 'utf8', timeout: 30000, env: { ...process.env, FAKE_GRANULARITY: granularity } }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').pop()!); };
  const step = run('step');
  assert.equal(step.granularity, 'codec-step', 'mlx-audio 0.5.9 samples every step through _sample_token: the guard is installed');
  assert.equal(step.foreignCancelMatched, false); assert.equal(step.busyAfterForeignCancel, true, 'a late cancel for another job never stops the running one');
  assert.equal(step.ownCancelMatched, true); assert.equal(step.cancelled, true);
  assert.ok(step.stopMs < 400, `stopped at the next codec step, during a 2 s first chunk (${step.stopMs} ms)`);
  assert.equal(step.audioChunks, 0, 'stopped before its first chunk'); assert.equal(step.idleAfter, true); assert.equal(step.nextCompleted, true, 'the guard does not outlive its generation');
  const chunk = run('chunk');
  assert.equal(chunk.granularity, 'chunk'); assert.ok(chunk.stopMs > 1200, `without the hook a cancel waits for the chunk (${chunk.stopMs} ms): the pre-fix shape`);
});

/* ── 2. the launcher queue never dispatches into a busy worker ──────────────────────────────────────────────────────── */
function workerService(granularity: 'step' | 'chunk') {
  const env: Record<string, string> = { LOCAI_TTS_PYTHON: process.execPath, LOCAI_QWEN_ROLLBACK: '1' };   // v6.8.6.4 Owner Stop B: Qwen is retired; this tests its kept rollback path   // any existing file: the spawn below replaces the interpreter
  return createTtsService({ selfRoot: process.cwd(), envValue: (k: string) => env[k],
    spawnImpl: ((_py: string, _args: string[], opts: { env: Record<string, string> }) => spawn('python3', ['tests/support/tts-worker-sched.py', 'serve'], { ...opts, env: { ...opts.env, FAKE_GRANULARITY: granularity } })) as never });
}
async function cancelThenNext(granularity: 'step' | 'chunk', firstSteps: number, cancelAfterMs: number) {
  const tts = workerService(granularity);
  try {
    const ac = new AbortController(), a = { purpose: 'live' } as { purpose: string; receipt?: Rec }, b = { purpose: 'prefetch' } as { purpose: string; receipt?: Rec };
    const first = tts.synthesize({ voiceId: PRESET, text: `First sentence [first=${firstSteps}]` }, () => {}, ac.signal, a).catch((e: { code?: string }) => e);
    await until(() => a.receipt?.outcome === 'running', 'first job dispatched', 20000);
    const second = tts.synthesize({ voiceId: PRESET, text: 'Second sentence.' }, () => {}, undefined, b).catch((e: { code?: string; message?: string }) => e);
    await new Promise(r => setTimeout(r, cancelAfterMs));
    ac.abort('apple-fallback');
    const t0 = Date.now();
    const [ra, rb] = await Promise.all([first, second]);
    return { ra, rb, a: a.receipt!, b: b.receipt!, ms: Date.now() - t0, queue: tts.queueState() };
  } finally { tts.shutdown(); }
}
await provesAsync({ ...C, id: 'v6863.v.next_sentence_never_meets_a_busy_worker', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tts-service.mjs createWorkerBackend.synthesize (job cancel, waitIdle, busy retry) + synthesize queue receipts' }, async () => {
  // Step-level cancel: the queue moves within one codec step.
  const s = await cancelThenNext('step', 60, 300);
  assert.equal(s.a.outcome, 'cancelled'); assert.equal(s.a.cancelReason, 'apple-fallback');
  assert.equal(s.a.cancelGranularity, 'codec-step');
  assert.ok((s.a.drainMs as number) < 1000, `the cancelled job stopped promptly (${s.a.drainMs} ms)`);
  assert.equal(s.b.outcome, 'completed', `the next sentence completes (${String(s.b.error ?? '')})`); assert.ok(!s.b.busyAtDispatch, 'it never met a busy worker');
  assert.equal(s.queue.draining, 0);
  // The pre-fix shape: cancel seen only between chunks; the first chunk takes 1.5 s. Before this fix the next sentence was
  // sent as soon as the stream was dropped and the worker refused it ("busy"); now it waits for the worker, then runs.
  // 130 steps × 50 ms ≈ 6.5 s to the first chunk, the owner's tts-8: longer than the 5 s drain, so the launcher gives up
  // reading the stream while the worker still runs. Against the pre-fix service this exact case fails "busy".
  const c = await cancelThenNext('chunk', 130, 200);
  assert.equal(c.a.outcome, 'cancelled');
  assert.equal(c.a.drainGaveUp, true, 'the drain gave up while the worker was still generating');
  assert.equal(c.a.workerIdleAfterDrain, true, 'the queue moved only after the worker reported idle');
  assert.equal(c.b.outcome, 'completed', `the next sentence completes after the worker is idle (${String(c.b.code ?? '')} ${String(c.b.error ?? '')})`);
  assert.notEqual(c.b.code, 'busy');
  assert.ok((c.b.queueWaitMs as number) >= 5500, `it waited in the queue for the stop (${c.b.queueWaitMs} ms), not at a busy worker`);
});

/* ── 3. the speech path: reply lifecycle, voice continuity, held yield, first-of-reply, who spoke ────────────────────── */
const speak = (L: Awaited<ReturnType<typeof ttsLauncher>>, body: Record<string, unknown>) => L.bridge.post('/tai/speech/command', { cmd: 'speakGenerated', voiceId: PRESET, idleUnloadMin: 10, ...body });
const prefetch = (L: Awaited<ReturnType<typeof ttsLauncher>>, body: Record<string, unknown>) => L.bridge.post('/tai/speech/command', { cmd: 'ttsPrefetch', voiceId: PRESET, ...body });
const receipts = async (L: Awaited<ReturnType<typeof ttsLauncher>>): Promise<Rec[]> => (await (await L.request('status')).json()).receipts;
const byUtt = (rs: Rec[], u: string) => rs.find(r => r.utteranceId === u);

{
  const L = await ttsLauncher('all-downloaded');
  try {
    await L.listen();
    await provesAsync({ ...C, id: 'v6863.v.apple_takes_whole_reply_and_cancels_its_prefetches', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services.mjs speakGenerated fallback → abortReplyJobs(reply-apple); ttsPrefetch replyId; prefetch() skips an Apple reply' }, async () => {
      // tts-8's shape: owner's opt-in Apple fallback, 1,500 ms first-audio limit kept, first sentence too slow.
      const common = { replyId: 'r1', whenNotReady: 'apple', firstAudioMs: 1500, fallbackVoiceId: 'com.apple.voice.enhanced.en-GB.Daniel' };
      assert.ok((await speak(L, { ...common, utteranceId: 'r1-s1', text: 'First sentence of this reply [slowtts].' })).ok);
      assert.ok((await prefetch(L, { utteranceId: 'r1-s2', text: 'Second sentence of this reply.', replyId: 'r1' })).ok);
      assert.ok((await prefetch(L, { utteranceId: 'r1-s3', text: 'Third sentence of this reply.', replyId: 'r1' })).ok);
      await until(() => L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === 'r1-s1'), 'apple fallback', 6000);
      const fb = L.events.find(e => e.type === 'ttsFallback' && e.utteranceId === 'r1-s1')!;
      assert.equal(fb.reason, 'slow-first-audio'); assert.equal(fb.replyId, 'r1'); assert.ok((fb.atMs as number) >= 1400 && (fb.atMs as number) < 2400, `at the owner's limit (${fb.atMs} ms)`);
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r1-s1'), 'apple spoke s1', 6000);
      let rs = await receipts(L);
      assert.equal(byUtt(rs, 'r1-s1')!.spokenBy, 'apple'); assert.equal(byUtt(rs, 'r1-s1')!.fallbackReason, 'slow-first-audio');
      for (const u of ['r1-s2', 'r1-s3']) { const r = byUtt(rs, u)!; assert.ok(['cancelled', 'abandoned'].includes(r.outcome), `${u} was ${r.outcome}`); assert.equal(r.cancelReason, 'reply-apple'); }
      assert.ok(!rs.some(r => r.outcome === 'failed'), 'nothing failed busy (tts-9/tts-10)');
      // A late prefetch for the Apple reply is not started; its sentence is Apple, with no new synthesis.
      const before = rs.length;
      await prefetch(L, { utteranceId: 'r1-s4', text: 'Fourth sentence.', replyId: 'r1' });
      await speak(L, { ...common, utteranceId: 'r1-s2', text: 'Second sentence of this reply.' });
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r1-s2'), 'apple spoke s2', 6000);
      rs = await receipts(L);
      assert.equal(rs.length, before, 'no synthesis for the rest of an Apple reply');
      assert.ok(!L.events.some(e => e.type === 'ttsStarted' && e.generated === true && String(e.utteranceId).startsWith('r1-')), 'no Qwen audio inside the Apple reply');
      // The NEXT reply retries Qwen.
      await speak(L, { replyId: 'r2', whenNotReady: 'apple', firstAudioMs: 1500, utteranceId: 'r2-s1', text: 'A new reply in the chosen voice.' });
      await until(() => L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'r2-s1'), 'r2 started', 6000);
      assert.equal(L.events.find(e => e.type === 'ttsStarted' && e.utteranceId === 'r2-s1')!.generated, true, 'the next reply speaks in Qwen');
    });

    await provesAsync({ ...C, id: 'v6863.v.never_apple_after_audible_qwen', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services.mjs speakGenerated appleAllowed (heardReplies) → hold as text' }, async () => {
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r2-s1'), 'r2-s1 heard', 6000);
      await speak(L, { replyId: 'r2', whenNotReady: 'apple', firstAudioMs: 1500, waitMs: 1000, utteranceId: 'r2-s2', text: 'This later sentence is slow [slowtts].' });
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r2-s2'), 'r2-s2 finished', 6000);
      assert.ok(!L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === 'r2-s2'), 'no Qwen → Apple switch inside an audible reply');
      assert.ok(L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'r2-s2'), 'the late sentence is shown as text');
      const r = byUtt(await receipts(L), 'r2-s2')!;
      assert.equal(r.appleRefused, 'reply-already-heard-in-qwen'); assert.equal(r.spokenBy, 'text-only'); assert.equal(r.firstOfReply, false); assert.equal(r.replyHeardBefore, true);
    });

    await provesAsync({ ...C, id: 'v6863.v.held_sentence_yields_and_first_of_reply_counts_held', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services.mjs dueReplies / yieldHeld / heldJobs; locai-tts-service.mjs fixture abortable first audio' }, async () => {
      // tts-2/tts-3's shape (wait mode): a slow first sentence is held while the next is already waiting for the worker.
      const w = { replyId: 'r3', whenNotReady: 'wait', firstAudioMs: 1500, waitMs: 1000 };
      await speak(L, { ...w, utteranceId: 'r3-s1', text: 'A slow first sentence [slowtts].' });
      await prefetch(L, { utteranceId: 'r3-s2', text: 'The second sentence is quick.', replyId: 'r3' });
      await until(() => L.events.some(e => e.type === 'ttsHeld' && e.utteranceId === 'r3-s1'), 'r3-s1 held', 6000);
      await speak(L, { ...w, utteranceId: 'r3-s2', text: 'The second sentence is quick.' });
      await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r3-s2'), 'r3-s2 done', 6000);
      const rs = await receipts(L), s1 = byUtt(rs, 'r3-s1')!, s2 = byUtt(rs, 'r3-s2')!;
      assert.equal(s1.yieldedTo, 'queued', 'the held synthesis gave the worker to the waiting sentence'); assert.equal(s1.outcome, 'cancelled'); assert.equal(s1.cancelReason, 'held-yield-to-queue');
      assert.ok((s2.queueWaitMs as number) < 1600, `the next sentence did not wait out the held one (${s2.queueWaitMs} ms; owner Mac: 13,774 ms)`);
      assert.equal(s2.spokenBy, 'qwen'); assert.ok(L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'r3-s2' && e.generated === true), 'heard in the same Qwen voice');
      assert.equal(s1.firstOfReply, true); assert.equal(s2.firstOfReply, false, 'a held first sentence still counts as the reply\'s first');
      assert.equal(L.events.filter(e => e.type === 'ttsWarming' && e.replyId === 'r3').length, 1, 'one warming chip per reply');
      // A finished reply's unclaimed prefetch is cancelled, and a newer reply cancels an older one's.
      await prefetch(L, { utteranceId: 'r3-s3', text: 'Never claimed [slowtts].', replyId: 'r3' });
      await L.bridge.post('/tai/speech/command', { cmd: 'replyEnd', replyId: 'r3' });
      let s3: Rec | undefined; const end = Date.now() + 4000;
      while (Date.now() < end && !['cancelled', 'abandoned'].includes(String((s3 = byUtt(await receipts(L), 'r3-s3'))?.outcome))) await new Promise(r => setTimeout(r, 50));
      assert.ok(['cancelled', 'abandoned'].includes(String(s3?.outcome)), `the ended reply's prefetch was ${s3?.outcome}`);
      assert.equal(s3!.cancelReason, 'reply-ended');
    });
  } finally { await L.close(); }
}

finishEvidenceSuite('v6.8.6.3 Stage 2 checkpoint V — Qwen3-TTS scheduling and cancellation');
