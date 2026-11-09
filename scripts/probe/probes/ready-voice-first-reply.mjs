// Probe (v6.8.6.6 ready-b, third corrective): the step that must pass. After a LocAI restart, the first spoken sentence is
// synthesized while local Qwen runs its first generation. Reports first-audio ms, whether Qwen was active, Pocket's threads
// and which engine spoke. Numbers, booleans and codes only; the Qwen prompt is fixed and its text is dropped. The 1,500 ms
// limit is not raised here. Not run when a live sentence was already spoken since the restart.
import { LAUNCHER, launcher } from './launcher-client.mjs';
import { selectedVoice, speak, stepMetrics, STEP_TEXT } from './ready-voice-lib.mjs';

const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
export async function run(ctx, { now = () => Date.now() } = {}) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET' };
  const q = await launcher(ctx, '/tai/local/status');
  if (q.body?.state !== 'ready') return { status: 'not-run', code: 'QWEN_NOT_READY' };
  const before = await launcher(ctx, '/tai/pocket/status');
  const priorLive = (before.body?.receipts ?? []).filter(r => r.purpose === 'live').length;
  if (priorLive > 0) return { status: 'not-run', code: 'NOT_FIRST_AFTER_RESTART', metrics: { priorLiveSentences: priorLive } };
  const f = ctx.fetchImpl ?? fetch;
  const body = { requestId: `probe-first-${now().toString(36)}`, maxTokens: 120, messages: [{ role: 'system', content: 'Answer plainly in full sentences.' }, { role: 'user', content: 'Describe a quiet harbor at dawn in four sentences.' }] };
  const gen = f(`${LAUNCHER}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) }).then(r => r.text()).catch(() => undefined);
  const s = await speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.cold, replyId: 'ready-b-first', final: true });
  await gen;
  const rec = s.rec;
  const m = stepMetrics('first', v.voiceId, rec);
  const firstAudioMs = rec ? (typeof rec.audioReadyMs === 'number' ? rec.audioReadyMs : (typeof rec.firstChunkAt === 'number' && typeof rec.enqueuedAt === 'number' ? rec.firstChunkAt - rec.enqueuedAt : null)) : null;
  const metrics = { ...m, ...(firstAudioMs !== null ? { firstFirstAudioMs: firstAudioMs } : {}), ...(typeof rec?.wouldHaveFirstAudioMs === 'number' ? { firstWouldHaveFirstAudioMs: rec.wouldHaveFirstAudioMs } : {}), firstPocketPriority: String(before.body?.priority ?? 'unknown').slice(0, 12) };
  if (!rec) return { status: 'fail', code: 'FIRST_NO_RECEIPT', metrics };
  const pass = rec.spokenBy === 'pocket' && rec.outcome === 'completed' && rec.qwenChatActiveAtStart === true;
  return { status: pass ? 'pass' : rec.qwenChatActiveAtStart === true ? 'fail' : 'not-run', code: pass ? 'OK' : rec.spokenBy !== 'pocket' ? 'FIRST_FELL_BACK' : rec.qwenChatActiveAtStart === true ? 'FIRST_NOT_COMPLETED' : 'NOT_EXERCISED', metrics };
}
