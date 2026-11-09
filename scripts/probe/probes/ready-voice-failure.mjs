// Probe (v6.8.6.6 ready-a, Gate 1a step 5): an intentional worker failure. The probe stops the Pocket worker process
// (the launcher restarts it and keep-ready prepares the voice again) just after a fixed sentence is queued. The selected
// voice is NOT required here: the requirement is the correct fallback with its reason on the receipt.
import { launcher, sleep } from './launcher-client.mjs';
import { selectedVoice, speak, stepMetrics, judge, STEP_TEXT, runReplyId } from './ready-voice-lib.mjs';

export async function run(ctx, { kill = (pid) => process.kill(pid, 'SIGKILL') } = {}) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET' };
  const st = await launcher(ctx, '/tai/pocket/status');
  const pid = st.body?.worker?.pid;
  if (!Number.isInteger(pid)) return { status: 'not-run', code: 'POCKET_WORKER_NOT_RUNNING' };
  const speaking = speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.failure, replyId: runReplyId('ready-a-5') });
  await sleep(60);
  let killed = false; try { kill(pid); killed = true; } catch { killed = false; }
  const s = await speaking;
  const j = judge('failure', { rec: s.rec, exercised: killed });
  // Give the launcher a moment to restart the worker so the next probe starts from a ready voice.
  for (let i = 0; i < 40; i++) { const r = await launcher(ctx, `/tai/pocket/readiness?voiceId=${encodeURIComponent(v.voiceId)}`); if (r.body?.state === 'ready') break; await sleep(500); }
  return { status: j.status, code: j.status === 'pass' ? 'OK' : `S5_${j.code}`, metrics: { s5WorkerStopped: killed, ...stepMetrics('s5', v.voiceId, s.rec) } };
}
