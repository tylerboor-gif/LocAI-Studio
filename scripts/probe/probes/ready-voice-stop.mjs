// Probe (v6.8.6.6 ready-a, Gate 1a steps 6–7): Stop mid-reply, then a new reply within one second. Passes only if no
// audio of the stopped reply played after Stop (a late sentence, or a chunk after Stop: `chunksAfterStop`) and the new
// reply is spoken by the app's selected voice. Fixed sentences; numbers only.
import { launcher, sleep } from './launcher-client.mjs';
import { selectedVoice, speak, stepMetrics, judge, ensurePocketRecovered, STEP_TEXT, runReplyId, BUDGET } from './ready-voice-lib.mjs';

export async function run(ctx, { now = () => Date.now() } = {}) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET' };
  // The step-5 worker kill leaves Pocket reloading: Stop is tested only once Pocket is warm and audible again.
  const rec0 = await ensurePocketRecovered(ctx, v.voiceId, { now });
  if (!rec0.ok) return { status: 'not-run', code: rec0.code, metrics: rec0.metrics };
  const long = speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.long, replyId: runReplyId('ready-a-6'), final: false });
  // Wait until it is audible (LocAI Voice accepted its first chunk), then Stop.
  let started = false, receipted = false;
  for (let i = 0; i < 100 && !started; i++) { const s = await launcher(ctx, '/tai/pocket/status'); const mine = (s.body?.receipts ?? []).filter(r => r.replyId === runReplyId('ready-a-6')); receipted ||= mine.length > 0; started = mine.some(r => typeof r.playAckMs === 'number'); if (!started) await sleep(50); }
  // No receipt at all: the launcher dropped the sentence before synthesis (for example a reply id it already holds as stopped).
  if (!started) return { status: 'not-run', code: receipted ? 'S6_NEVER_AUDIBLE' : 'S6_NO_RECEIPT' };
  const stopAt = now();
  await launcher(ctx, '/tai/speech/command', { cmd: 'stop' });
  const late = speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.late, replyId: runReplyId('ready-a-6'), waitMs: 4000 });
  await sleep(300);
  const next = await speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.next, replyId: runReplyId('ready-a-7') });
  const newReplyAfterStopMs = next.at - stopAt;
  const [l1, l2] = [await long, await late];
  const lateAudio = (l2.rec && typeof l2.rec.playAckMs === 'number') || (l1.rec?.chunksAfterStop ?? 0) > 0;
  const j6 = lateAudio ? { status: 'fail', code: 'STOPPED_REPLY_PLAYED' } : { status: 'pass', code: 'OK' };
  const j7 = judge('next', { rec: next.rec, exercised: newReplyAfterStopMs <= BUDGET.newReplyAfterStopMs });
  const metrics = { ...rec0.metrics, s6LateAudio: !!lateAudio, s6ChunksAfterStop: l1.rec?.chunksAfterStop ?? 0, s7NewReplyAfterStopMs: newReplyAfterStopMs, ...stepMetrics('s7', v.voiceId, next.rec) };
  if (j6.status !== 'pass') return { status: 'fail', code: `S6_${j6.code}`, metrics };
  return { status: j7.status, code: j7.status === 'pass' ? 'OK' : `S7_${j7.code}`, metrics };
}
