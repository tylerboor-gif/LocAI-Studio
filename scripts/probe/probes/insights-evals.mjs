// v6.8.7.2 insights-a (D5): TAI's check-ups run through Apple's Evaluations framework on this Mac. Three steps, each
// with its own code: a three-sample judged evaluation on Apple's on-device model (the engine must be Apple's
// Evaluations, and Apple's model must return a judge score), then the same three samples on Qwen. Fixed dataset
// questions only; scores, counts and codes come back — never the questions or answers.
import { launcher, sleep } from './launcher-client.mjs';

const SKILL = 'fast-lane-quality';   // judged: correct, complete, concise
const SIZE = 'probe';                // the first three quick samples

async function runOne(ctx, subject, deadlineMs) {
  const started = await launcher(ctx, '/tai/evals/run', { skills: [SKILL], subjects: [subject], size: SIZE });
  if (started.notRunning) return { notRun: true };
  if (!started.ok) return { code: started.body?.code === 'voice-active' ? 'VOICE_ACTIVE' : `RUN_HTTP_${started.status || 'ERROR'}`, detail: { error: String(started.body?.error ?? '(empty)').slice(0, 200) } };
  const runId = started.body.runId;
  const t0 = Date.now();
  let p = started.body;
  while (p.state === 'running' && Date.now() - t0 < deadlineMs) { await sleep(ctx.pollMs ?? 2000); const r = await launcher(ctx, `/tai/evals/progress?runId=${encodeURIComponent(runId)}`); if (r.ok) p = r.body; }
  const ms = Date.now() - t0;
  if (p.state === 'running') { await launcher(ctx, '/tai/evals/cancel', { runId }); return { code: 'RUN_TIMEOUT', metrics: { ms, done: p.done ?? 0 } }; }
  if (p.state !== 'done') return { code: `RUN_${String(p.state).toUpperCase()}`, metrics: { ms }, detail: { reason: String(p.reason ?? '(empty)').slice(0, 300) } };
  const res = await launcher(ctx, `/tai/evals/result?runId=${encodeURIComponent(runId)}`);
  const row = (res.body?.results ?? []).find((x) => (x.skillId ?? x.suiteId) === SKILL && x.subject === subject);   // stored rows key the skill as suiteId
  if (!row) return { code: 'NO_RESULT', metrics: { ms } };
  const scored = (row.samples ?? []).filter((s) => s && s.scores && Object.keys(s.scores).length).length;
  return { ok: true, engine: row.engine, judge: row.judge ?? null, metrics: { ms, samples: row.summary?.samples ?? (row.samples ?? []).length, passed: row.summary?.passed ?? 0, judgeScored: scored } };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/evals/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `HTTP_${status.status || 'ERROR'}` };
  if (status.body.engine !== 'swift') return { status: 'fail', code: 'ENGINE_NOT_SWIFT', detail: { engine: String(status.body.engine ?? '(empty)') } };
  const deadline = ctx.deadlineMs ?? 600_000;   // a first run compiles the package
  const apple = await runOne(ctx, 'apple', deadline);
  if (apple.notRun) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!apple.ok) return { status: 'fail', code: `APPLE_${apple.code}`, metrics: apple.metrics ?? {}, detail: apple.detail ?? {} };
  const m = { appleMs: apple.metrics.ms, appleSamples: apple.metrics.samples, applePassed: apple.metrics.passed, appleJudgeScored: apple.metrics.judgeScored, engineIsAppleEvaluations: apple.engine === 'apple-evaluations' };
  if (apple.engine !== 'apple-evaluations') return { status: 'fail', code: 'FRAMEWORK_NOT_USED', metrics: m, detail: { engine: String(apple.engine ?? '(empty)') } };
  if (apple.metrics.samples !== 3) return { status: 'fail', code: 'APPLE_SAMPLE_COUNT', metrics: m };
  if (!apple.metrics.judgeScored || apple.judge !== 'apple-on-device') return { status: 'fail', code: 'JUDGE_NO_SCORE', metrics: m, detail: { judge: String(apple.judge ?? '(empty)') } };
  const qwen = await runOne(ctx, 'qwen', deadline);
  if (!qwen.ok) return { status: 'fail', code: `QWEN_${qwen.code ?? 'NOT_RUN'}`, metrics: { ...m, ...(qwen.metrics ? { qwenMs: qwen.metrics.ms } : {}) }, detail: qwen.detail ?? {} };
  Object.assign(m, { qwenMs: qwen.metrics.ms, qwenSamples: qwen.metrics.samples, qwenPassed: qwen.metrics.passed });
  if (qwen.metrics.samples !== 3) return { status: 'fail', code: 'QWEN_SAMPLE_COUNT', metrics: m };
  return { status: 'pass', code: 'EVALUATIONS_RAN', metrics: m };
}
