// v6.8.7.3 pickup-a (D9): how fast TAI goes quiet when Ty talks over him, under each interruption setting
// (`conversational`, `immediate`; src/utils/tai/interruptionPolicy.ts). For each setting, with Ty's OK: LocAI Voice gets
// the setting, starts listening, and TAI reads a fixed paragraph aloud as one reply; Ty says "TAI, wait" over it. From
// LocAI Voice's own events (the stream the app reads; nothing Ty says is kept):
//   voiceToSilenceMs  his voice's onset as LocAI Voice's energy gate saw it (bargeIn.voiceOnsetAt) → the sentence stopped
//                     (ttsEnded.at), both on the Mac's clock
//   detectMs          onset → the interruption was confirmed (bargeIn.detectedAt)
//   stopLatencyMs     confirmed → the synthesizer reported the stop (LocAI Voice's own measure)
// "TAI, wait" names TAI, so it stops him at once under both settings (a short "mm-hm" would not under conversational;
// the D9 test matrix covers that). Without Ty (--no-ask) it is NOT RUN.
import { launcher, sleep } from './launcher-client.mjs';
import { speechEvents } from './pickup-lib.mjs';

export const POLICIES = Object.freeze(['conversational', 'immediate']);
export const PARAGRAPH = [
  'This is a barge-in timing test, and I will keep talking until you interrupt me.',
  'Whenever you are ready, say TAI, wait, in your normal speaking voice.',
  'I am reading a fixed paragraph so that every run hears the same words.',
  'The probe measures the time from your voice to my silence, and nothing you say is kept.',
  'If you have not interrupted me yet, now would be a good moment to do it.',
  'This is the last sentence of the test paragraph.',
];
const WAIT_MS = 45_000;

/** One setting's numbers from the events of its reply. Pure: tested on Linux. */
export function timing(events, replyId) {
  const barge = events.find(e => e.type === 'bargeIn' && e.replyId === replyId && e.cause !== 'yield-expired');
  if (!barge) return { stopped: false };
  const ended = events.find(e => e.type === 'ttsEnded' && e.completed === false && String(e.utteranceId ?? '').startsWith(`${replyId}-`) && Number(e.at) >= Number(barge.at ?? 0));
  const onset = Number(barge.voiceOnsetAt), detected = Number(barge.detectedAt), silent = Number(ended?.at);
  return { stopped: !!ended, onsetReported: Number.isFinite(onset),
    voiceToSilenceMs: Number.isFinite(onset) && Number.isFinite(silent) ? Math.max(0, silent - onset) : NaN,
    detectMs: Number.isFinite(onset) && Number.isFinite(detected) ? Math.max(0, detected - onset) : NaN,
    stopLatencyMs: Number.isFinite(Number(ended?.stopLatencyMs)) ? Number(ended.stopLatencyMs) : NaN,
    betweenSentences: barge.betweenSentences === true };
}

async function oneSetting(ctx, policy, events) {
  const set = await launcher(ctx, '/tai/speech/command', { cmd: 'interruptionPolicy', policy });
  if (!set.ok || set.body?.forwarded === false) return { error: 'POLICY_NOT_APPLIED' };
  const start = await launcher(ctx, '/tai/speech/command', { cmd: 'start', maxSeconds: 90 });
  if (!start.ok) return { error: `START_${start.status || 'FAILED'}` };
  try {
    await sleep(ctx.settleMs ?? 2000);
    const go = await ctx.ask(`Setting "${policy}". Press Enter, and when TAI starts reading, say "TAI, wait" in your normal voice (type s to skip):`);
    if (/^s/i.test(String(go ?? '').trim())) return { skipped: true };
    const replyId = `probe-bargein-${policy}-${Date.now()}`;
    const from = events.length;
    const mine = () => events.slice(from);
    const deadline = Date.now() + WAIT_MS;
    for (const [i, text] of PARAGRAPH.entries()) {
      const utteranceId = `${replyId}-s${i + 1}`;
      await launcher(ctx, '/tai/speech/command', { cmd: 'speak', utteranceId, text, replyId, ...(i === PARAGRAPH.length - 1 ? { final: true } : {}) });
      while (Date.now() < deadline && !mine().some(e => e.type === 'ttsEnded' && e.utteranceId === utteranceId)) await sleep(20);
      if (mine().some(e => e.type === 'bargeIn' && e.replyId === replyId)) break;
    }
    await launcher(ctx, '/tai/speech/command', { cmd: 'replyEnd', replyId });
    await sleep(300);
    return timing(mine(), replyId);
  } finally { await launcher(ctx, '/tai/speech/command', { cmd: 'stop' }); await sleep(ctx.settleMs ? 50 : 800); }
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/speech/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (status.body?.path === 'legacy') return { status: 'not-run', code: 'LEGACY_VOICE_PATH' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask(['Barge-in timing (about 2 minutes, two rounds).', 'End any TAI voice session in LocAI first. In each round TAI reads a fixed paragraph aloud; say "TAI, wait" over him.', 'Start? Type y (yes) or s (skip):'].join('\n'));
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  // LocAI Voice is started the way a session starts it (launch; the first run after a change builds it once).
  let launched = await launcher(ctx, '/tai/speech/launch', {});
  for (let waited = 0; launched.ok && launched.body?.building === true; waited += 2000) {
    if (waited > 240_000) return { status: 'fail', code: 'VOICE_BUILD_TIMEOUT' };
    await sleep(2000);
    launched = await launcher(ctx, '/tai/speech/launch', {});
  }
  if (!launched.ok) return { status: 'fail', code: `VOICE_LAUNCH_HTTP_${launched.status || 0}`, detail: { error: String(launched.body?.error ?? '').slice(0, 200) } };
  const events = [];
  let ready = false;
  // Only scalar facts of the events this probe reads are kept (never a partial's or final's words).
  const stream = await speechEvents(ctx, e => { if (e?.type === 'ready') ready = true; if (['bargeIn', 'ttsEnded', 'ttsStarted', 'yield'].includes(e?.type)) events.push({ type: e.type, at: e.at, replyId: e.replyId, utteranceId: e.utteranceId, completed: e.completed, cause: e.cause, voiceOnsetAt: e.voiceOnsetAt, detectedAt: e.detectedAt, stopLatencyMs: e.stopLatencyMs, betweenSentences: e.betweenSentences }); });
  if (!stream.ok) return stream.notRunning ? { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } : stream.status === 409 ? { status: 'not-run', code: 'SPEECH_STREAM_BUSY' } : { status: 'fail', code: `EVENTS_HTTP_${stream.status}` };
  await launcher(ctx, '/tai/speech/command', { cmd: 'hello' });
  for (let i = 0; i < 150 && !ready; i++) await sleep(100);
  if (!ready) { await stream.close(); return { status: 'fail', code: 'VOICE_NOT_READY' }; }
  const metrics = {}, failures = [];
  try {
    for (const policy of POLICIES) {
      ctx.event?.(`round ${policy}`);
      const r = await oneSetting(ctx, policy, events);
      if (r.skipped) { metrics[`${policy}_ran`] = false; continue; }
      if (r.error) { failures.push(`${policy.toUpperCase()}_${r.error}`); continue; }
      metrics[`${policy}_ran`] = true; metrics[`${policy}_stopped`] = r.stopped;
      if (!r.stopped) { failures.push(`${policy.toUpperCase()}_NOT_STOPPED`); continue; }
      metrics[`${policy}_onsetReported`] = r.onsetReported;
      for (const k of ['voiceToSilenceMs', 'detectMs', 'stopLatencyMs']) if (Number.isFinite(r[k])) metrics[`${policy}_${k}`] = r[k];
      metrics[`${policy}_betweenSentences`] = r.betweenSentences;
      if (!r.onsetReported) failures.push(`${policy.toUpperCase()}_ONSET_NOT_REPORTED`);   // a LocAI Voice from before v6.8.7.3
    }
  } finally { await stream.close(); await launcher(ctx, '/tai/speech/command', { cmd: 'interruptionPolicy', policy: 'conversational' }); }
  if (failures.length) return { status: 'fail', code: failures[0], metrics, detail: { failures: failures.join(' ') } };
  if (!POLICIES.every(p => metrics[`${p}_ran`])) return { status: 'not-run', code: 'OWNER_SKIPPED_A_ROUND', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
