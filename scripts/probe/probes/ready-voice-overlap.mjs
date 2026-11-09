// Probe (v6.8.6.6 ready-a, Gate 1a step 3): a warm reply WHILE local Qwen is generating. The probe starts a local Qwen
// generation with a fixed prompt (its text is read and dropped, never kept or posted), and as soon as tokens stream it
// speaks a fixed sentence through Pocket in the app's selected voice. It records the measured overlap between Pocket's
// synthesis and Qwen's token stream; if they did not overlap the step is NOT_EXERCISED, never a pass. Local only, $0.
import { LAUNCHER } from './launcher-client.mjs';
import { launcher } from './launcher-client.mjs';
import { selectedVoice, speak, stepMetrics, judge, overlapMs, STEP_TEXT, runReplyId } from './ready-voice-lib.mjs';

const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
export async function run(ctx, { now = () => Date.now() } = {}) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET' };
  const q = await launcher(ctx, '/tai/local/status');
  if (q.body?.state !== 'ready') return { status: 'not-run', code: 'QWEN_NOT_READY' };
  const f = ctx.fetchImpl ?? fetch, requestId = `probe-overlap-${now().toString(36)}`;
  let firstToken = 0, lastToken = 0, tokens = 0, speaking = null;
  const body = { requestId, maxTokens: 400, messages: [{ role: 'system', content: 'Answer plainly in full sentences.' }, { role: 'user', content: 'Describe a quiet harbor at dawn in eight sentences.' }] };
  const gen = (async () => {
    const r = await f(`${LAUNCHER}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
    if (!r.ok || !r.body) return;
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e.type === 'text') { tokens++; lastToken = now(); if (!firstToken) { firstToken = lastToken; speaking = speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.overlap, replyId: runReplyId('ready-a-3'), final: false }); } }
      }
    }
  })().catch(() => undefined);
  await gen;
  const s = speaking ? await speaking : { rec: null };
  const rec = s.rec;
  const pStart = rec?.dispatchedAt ?? rec?.enqueuedAt ?? 0, pEnd = rec?.firstChunkAt ?? (rec?.enqueuedAt && rec?.doneMs ? rec.enqueuedAt + rec.doneMs : 0);
  const overlap = rec && firstToken ? overlapMs(pStart, pEnd, firstToken, lastToken) : 0;
  const metrics = { s3OverlapMs: overlap, s3QwenTextEvents: tokens, ...stepMetrics('s3', v.voiceId, rec) };
  const j = judge('overlap', { rec, exercised: overlap > 0 });
  return { status: j.status, code: j.status === 'pass' ? 'OK' : `S3_${j.code}`, metrics };
}
