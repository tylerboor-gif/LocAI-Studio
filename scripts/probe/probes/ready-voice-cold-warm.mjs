// Probe (v6.8.6.6 ready-a, Gate 1a steps 1–2): the first reply after a cold start and a warm reply, each in the voice the
// app selected. Start LocAI fresh and open it in the browser first (the stage's knowing-ready probe measures readiness).
// Numbers and codes only.
import { selectedVoice, speak, stepMetrics, judge, STEP_TEXT, runReplyId } from './ready-voice-lib.mjs';

export async function run(ctx) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET', metrics: { selectedVoiceSaved: v.source === 'saved' } };
  const cold = await speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.cold, replyId: runReplyId('ready-a-1') });
  const warm = await speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.warm, replyId: runReplyId('ready-a-2') });
  const j1 = judge('cold', { rec: cold.rec }), j2 = judge('warm', { rec: warm.rec });
  const metrics = { selectedVoiceSaved: v.source === 'saved', ...stepMetrics('s1', v.voiceId, cold.rec), ...stepMetrics('s2', v.voiceId, warm.rec) };
  if (j1.status !== 'pass') return { status: j1.status, code: `S1_${j1.code}`, metrics };
  if (j2.status !== 'pass') return { status: j2.status, code: `S2_${j2.code}`, metrics };
  return { status: 'pass', code: 'OK', metrics };
}
