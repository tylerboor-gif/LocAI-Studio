// v6.8.7.2 insights-b: a running check-up yields when a live voice session starts (state "yielded").
// The only way to start a live session is the launcher's speech `start` command, which opens LocAI Voice's microphone for
// a moment (the echo probe does the same). So: the owner is asked first (`ctx.ask`); with no one at the keyboard this is
// NOT RUN OWNER_CHECK_NEEDED. A twin launcher (ctx.twin) is allowed without asking. The session is always stopped after.
import { launcher } from './launcher-client.mjs';
import { empty, startRun, pollUntil, cancelRun } from './insights-lib.mjs';

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const sp = await launcher(ctx, '/tai/speech/status');
  if (sp.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.twin) {
    if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
    const ok = await ctx.ask('Check-up yields to voice (about 20 seconds).\nThis starts a TIA voice session for a few seconds (LocAI Voice listens, nothing is recorded or kept), then stops it. End any live session first. Start? Type y (yes) or s (skip):');
    if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  }
  const s = await startRun(ctx, { subjects: ['apple', 'qwen'], size: 'full' });
  if (s.out) return s.out;
  let started = false;
  try {
    const a = await pollUntil(ctx, s.runId, (x) => x.state !== 'running' || (x.done ?? 0) > 0, ctx.deadlineMs ?? 600_000);
    if (a.timedOut || !a.p) return { status: 'fail', code: 'NO_PROGRESS', metrics: { ms: a.ms } };
    if (a.p.state !== 'running') return { status: 'fail', code: 'FINISHED_BEFORE_VOICE', metrics: { done: a.p.done ?? -1 }, detail: { state: empty(a.p.state) } };
    const v = await launcher(ctx, '/tai/speech/command', { cmd: 'start', maxSeconds: 30 }, 30_000);
    started = v.ok;
    if (!v.ok) return { status: 'fail', code: `VOICE_START_${v.status || 'ERROR'}`, detail: { error: empty(v.body?.error).slice(0, 200) } };
    const b = await pollUntil(ctx, s.runId, (x) => x.state !== 'running', ctx.yieldDeadlineMs ?? 30_000, Math.min(500, ctx.pollMs ?? 500));
    const metrics = { doneBeforeVoice: a.p.done, yieldMs: b.ms };
    if (b.timedOut || !b.p) return { status: 'fail', code: 'DID_NOT_YIELD', metrics };
    if (b.p.state !== 'yielded') return { status: 'fail', code: `STATE_${String(b.p.state).toUpperCase()}`, metrics, detail: { state: empty(b.p.state) } };
    return { status: 'pass', code: 'YIELDED', metrics };
  } finally {
    if (started) await launcher(ctx, '/tai/speech/command', { cmd: 'stop' });
    await cancelRun(ctx, s.runId);
  }
}
