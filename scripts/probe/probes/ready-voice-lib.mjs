// v6.8.6.6 Gate 1a — shared steps for the ready-a voice acceptance probes (Astra's sequence), run by the owner on his Mac
// against the running LocAI, with THE VOICE THE APP SELECTED (read from the app's keep-ready trace, never assumed).
// House rule 1: numbers, booleans and codes only. Every sentence spoken is a fixed sentence written here; the probe never
// opens the microphone, starts a session, changes a consent or calls a cloud service. Local Qwen generation (step 3) uses
// a fixed prompt and its text is never kept or posted.
import { launcher, sleep as realSleep } from './launcher-client.mjs';

export const STEP_TEXT = Object.freeze({
  cold: 'Ready.',
  warm: 'The parking garage is two blocks from the hotel.',
  overlap: 'Here is the first sentence of a longer answer.',
  background: 'I am still answering while the shelf is being read.',
  failure: 'This sentence tests what happens when the voice worker stops.',
  long: 'This is a long sentence that will be stopped part of the way through, so nothing after the stop should be heard at all.',
  late: 'If you hear this sentence, the stop did not hold.',
  next: 'Okay, what is next?',
});

/**
 * v6.8.6.6 provisional regression budget (proposed after ready-a; Ty confirms or changes it at Checkpoint B). ready-b fails
 * a step over budget. ready-a measured first audio 77–257 ms (enqueue → LocAI Voice accepted the first chunk).
 *   firstAudioMs      per sentence, the selected voice, under load: wait for worker + synthesis + playback start.
 *   firstTextP95Ms    local Qwen first text under background load (ready-a took no sample; provisional).
 *   cancelP95Ms       local Qwen cancel under background load (ready-a took no sample; provisional).
 *   recallP95Ms       memory recall under background load (ready-a: 198 ms).
 *   newReplyAfterStopMs  Stop → the next reply is asked for (plan 1a step 7).
 * The fallback limit itself (when Apple takes the first sentence) stays 1,500 ms from when the job started.
 */
export const BUDGET = Object.freeze({ firstAudioMs: 600, firstTextP95Ms: 1500, cancelP95Ms: 300, recallP95Ms: 400, newReplyAfterStopMs: 1000 });
/** enqueue → playback accepted, from the receipt's three timings; null when a phase is missing. */
export function firstAudioTotal(rec) {
  const t = rec?.timings ?? {};
  return ['waitForWorkerMs', 'synthesisMs', 'playbackStartMs'].every(k => typeof t[k] === 'number') ? t.waitForWorkerMs + t.synthesisMs + t.playbackStartMs : null;
}

/**
 * A reply id unique to this run. ready-a's first run used fixed ids ('ready-a-6'); the launcher remembers a stopped reply
 * (house rule 3), so a re-run's step 6 was dropped before it spoke (S6_NEVER_AUDIBLE). Every run now has its own ids.
 */
const RUN = Date.now().toString(36);
export const runReplyId = (step) => `${step}-${RUN}`;

/** The voice the app selected (its keep-ready trace), with how it was chosen. */
export async function selectedVoice(ctx) {
  const ps = await launcher(ctx, '/tai/pocket/status');
  if (ps.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  const traces = Array.isArray(ps.body?.appTrace) ? ps.body.appTrace : [];
  const pass = traces.find(t => t.kind === 'pass') ?? null;
  if (!pass) return { notRun: { status: 'not-run', code: 'APP_NEVER_PREPARED' } };
  const v = await launcher(ctx, '/tai/pocket/voices');
  const installed = (v.body?.voices ?? []).filter(x => x.installed).map(x => x.id);
  return { voiceId: String(pass.voiceId ?? ''), source: String(pass.voiceSource ?? ''), isPocket: String(pass.voiceId ?? '').startsWith('pocket:'), installed };
}

/** Speak one fixed sentence through the real generated-speech path and wait for its receipt. */
export async function speak(ctx, { voiceId, text, replyId, final = true, firstAudioMs = 1500, waitMs = 25_000, sleep = ctx.sleep ?? realSleep, now = () => Date.now() }) {
  const before = await launcher(ctx, '/tai/pocket/status');
  const seen = new Set((before.body?.receipts ?? []).map(r => r.id));
  const utteranceId = `probe-${replyId}-${now().toString(36)}`;
  const at = now();
  await launcher(ctx, '/tai/speech/command', { cmd: 'speakGenerated', utteranceId, replyId, final, text, voiceId, whenNotReady: 'apple', firstAudioMs });
  const end = now() + waitMs;
  while (now() < end) {
    const s = await launcher(ctx, '/tai/pocket/status');
    const rec = (s.body?.receipts ?? []).find(r => r.utteranceId === utteranceId && !seen.has(r.id));
    if (rec && rec.outcome !== 'queued' && rec.outcome !== 'running') return { rec, at, utteranceId };
    await sleep(100);
  }
  return { rec: null, at, utteranceId };
}

/** The per-step facts the ready-a receipt carries (prefix p): engine, warm, three timings, the fallback reason as a flag. */
export function stepMetrics(p, voiceId, rec) {
  const m = {};
  const voice = String(voiceId).replace(/^pocket:/, '');
  m[`${p}SelectedSpoke`] = !!rec && rec.spokenBy === 'pocket' && rec.voice === voice && rec.outcome === 'completed';
  m[`${p}AppleSpoke`] = !!rec && rec.spokenBy === 'apple';
  if (rec && typeof rec.warmAtEnqueue === 'boolean') m[`${p}WarmAtEnqueue`] = rec.warmAtEnqueue;
  const t = rec?.timings ?? {};
  if (typeof t.waitForWorkerMs === 'number') m[`${p}WaitForWorkerMs`] = t.waitForWorkerMs;
  if (typeof t.synthesisMs === 'number') m[`${p}SynthesisMs`] = t.synthesisMs;
  if (typeof t.playbackStartMs === 'number') m[`${p}PlaybackStartMs`] = t.playbackStartMs;
  if (rec?.fallbackReason) m[`${p}Fallback_${String(rec.fallbackReason).replace(/[^a-zA-Z0-9]/g, '_').slice(0, 24)}`] = true;
  if (rec?.slowPhase) m[`${p}SlowWhile_${rec.slowPhase === 'waiting-for-worker' ? 'waiting' : 'synthesizing'}`] = true;
  if (typeof rec?.qwenChatActiveAtStart === 'boolean') m[`${p}QwenBusy`] = rec.qwenChatActiveAtStart;
  if (typeof rec?.pocketThreads === 'number') m[`${p}PocketThreads`] = rec.pocketThreads;
  const total = firstAudioTotal(rec); if (total !== null) m[`${p}FirstAudioMs`] = total;
  return m;
}

/** Overlap in ms between two intervals, or 0. */
export const overlapMs = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/**
 * The pass rule per step (plan 1a): in the normal steps the selected voice speaks; in the intentional worker failure a
 * correct fallback with its reason is required instead; a step that could not be exercised is NOT a pass.
 */
export function judge(step, { rec, exercised = true, lateAudio = false }) {
  if (!exercised) return { status: 'not-run', code: 'NOT_EXERCISED' };
  if (!rec) return { status: 'fail', code: 'NO_RECEIPT' };
  if (lateAudio) return { status: 'fail', code: 'STOPPED_REPLY_PLAYED' };
  if (step === 'failure') return rec.spokenBy === 'apple' && rec.fallbackReason ? { status: 'pass', code: 'FALLBACK_WITH_REASON' } : { status: 'fail', code: rec.spokenBy === 'pocket' ? 'WORKER_DID_NOT_FAIL' : 'FALLBACK_WITHOUT_REASON' };
  if (rec.spokenBy === 'pocket' && rec.outcome === 'completed' && (firstAudioTotal(rec) ?? 0) > BUDGET.firstAudioMs) return { status: 'fail', code: 'OVER_BUDGET_FIRST_AUDIO' };
  return rec.spokenBy === 'pocket' && rec.outcome === 'completed' ? { status: 'pass', code: 'SELECTED_VOICE_SPOKE' } : { status: 'fail', code: rec.fallbackReason ? `FELL_BACK_${String(rec.fallbackReason).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30)}` : 'SELECTED_VOICE_DID_NOT_SPEAK' };
}

/**
 * v6.8.6.6 corrective (ready-voice-stop): after the step-5 worker kill the worker restarts by itself and Pocket reloads.
 * Stop is only worth testing once Pocket is warm AND audible again; otherwise the long sentence falls back to Apple and the
 * step reads "never audible" for a reason that is not about Stop. Warm it (bounded), then speak one fixed short sentence and
 * require that Pocket itself spoke it and LocAI Voice accepted its audio. Not recovered → the caller reports NOT RUN with
 * POCKET_NOT_RECOVERED (never a pass, never a fail of Stop).
 */
export async function ensurePocketRecovered(ctx, voiceId, { sleep = ctx.sleep ?? realSleep, now = () => Date.now(), timeoutMs = 60_000 } = {}) {
  const t0 = now(), end = t0 + timeoutMs;
  let attempts = 0, ready = false;
  while (now() < end) {
    const r = await launcher(ctx, `/tai/pocket/readiness?voiceId=${encodeURIComponent(voiceId)}`);
    if (r?.body?.state === 'ready') { ready = true; break; }
    if (r?.body?.state !== 'warming') { attempts++; await launcher(ctx, '/tai/pocket/warm', { voiceId }); }
    await sleep(1500);
  }
  if (!ready) return { ok: false, code: 'POCKET_NOT_RECOVERED', metrics: { recoveryWarmAttempts: attempts, recoveryMs: now() - t0 } };
  const said = await speak(ctx, { voiceId, text: STEP_TEXT.cold, replyId: runReplyId('recover'), waitMs: 20_000, sleep, now });
  const audible = !!said.rec && said.rec.spokenBy === 'pocket' && said.rec.outcome === 'completed' && typeof said.rec.playAckMs === 'number';
  return { ok: audible, code: audible ? 'OK' : 'POCKET_NOT_AUDIBLE', metrics: { recoveryWarmAttempts: attempts, recoveryMs: now() - t0, recoveredAudible: audible } };
}
