// v6.8.7.2 insights-a (D5): TAI's check-ups run through Apple's Evaluations framework on this Mac. Three steps, each
// with its own code: a three-sample judged evaluation on Apple's on-device model (the engine must be Apple's
// Evaluations, and Apple's model must return a judge score), then the same three samples on Qwen. Fixed dataset
// questions only; scores, counts and codes come back — never the questions or answers.
//
// v6.8.7.3 Gate 0 (pickup-a): each run reports where its time went — package build (`BuildMs`), the test process
// starting (`StartMs`), and per sample opening the model session, generating the answer and Apple's judge — and every
// sample without a judge score names why (`JudgeMissing_<REASON>`). An unexplained missing score fails.
//
// The deadline comes from the measured split, per phase, not one fixed wait:
//   · building the package and starting the test: up to START_BUDGET_MS (a first-ever compile takes minutes; the
//     evals-package-build step allows 900 s for the same compile);
//   · the three samples, from the moment the check-up's own code starts: SAMPLES_BUDGET_MS.
// SAMPLES_BUDGET_MS = 150 s. Ty's Mac (684d6e9b): Apple's three samples took 214 s in all, Qwen's 20 s with the same
// harness and the same Apple judge, so harness + judge cost at most ~20 s for three samples. After the fix Apple's
// answers are capped at 400 tokens like Qwen's; even at a slow 10 tokens/s that is 40 s an answer, 120 s for three,
// plus the ~20 s harness and judge = 140 s. 150 s fits that, and it is below the 214 s the uncapped run took, so a
// return of the runaway answer fails here as APPLE_RUN_TIMEOUT_SAMPLES instead of passing slowly.
import { launcher, sleep } from './launcher-client.mjs';

const SKILL = 'fast-lane-quality';   // judged: correct, complete, concise
const SIZE = 'probe';                // the first three quick samples
export const START_BUDGET_MS = 900_000;
export const SAMPLES_BUDGET_MS = 150_000;
const LEGACY_DEADLINE_MS = 600_000;  // a launcher that reports no phase clock (older build)

const codeOf = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'UNKNOWN';

/** Should a running check-up be given up on? From its phase clock when the launcher reports one. */
export function overDeadline(p, elapsedMs, { start = START_BUDGET_MS, samples = SAMPLES_BUDGET_MS, legacy = LEGACY_DEADLINE_MS } = {}) {
  const c = p?.clock;
  if (!c) return elapsedMs > legacy ? 'LEGACY' : null;
  if (c.phase === 'samples') return Number(c.sinceStartedMs) > samples ? 'SAMPLES' : null;
  return Number(c.sinceSpawnMs ?? elapsedMs) > start ? String(c.phase ?? 'start').toUpperCase() : null;
}

/** The time split and judge reasons of one stored result, as receipt metrics with the subject's prefix. */
export function splitMetrics(prefix, row) {
  const m = {}, t = row?.timing;
  if (t) {
    for (const k of ['buildMs', 'startMs', 'samplesMs', 'sessionMs', 'generationMs', 'judgeMs', 'unaccountedMs']) if (Number.isFinite(t[k])) m[`${prefix}${k[0].toUpperCase()}${k.slice(1)}`] = t[k];
    (t.perSample ?? []).slice(0, 3).forEach((s, i) => {
      if (Number.isFinite(s?.generationMs)) m[`${prefix}S${i + 1}GenMs`] = s.generationMs;
      if (Number.isFinite(s?.firstWordsMs)) m[`${prefix}S${i + 1}FirstWordsMs`] = s.firstWordsMs;
      if (Number.isFinite(s?.judgeMs)) m[`${prefix}S${i + 1}JudgeMs`] = s.judgeMs;
    });
  }
  const missing = (row?.samples ?? []).filter((s) => s && !(s.scores && Object.keys(s.scores).length));
  m[`${prefix}JudgeMissing`] = missing.length;
  let unexplained = 0;
  for (const s of missing) {
    const reason = typeof s.judgeMissing === 'string' && s.judgeMissing && s.judgeMissing !== 'not-reported' ? s.judgeMissing : null;
    if (!reason) { unexplained++; continue; }
    m[`${prefix}JudgeMissing_${codeOf(reason)}`] = true;
  }
  return { metrics: m, unexplained };
}

async function runOne(ctx, subject, prefix) {
  // Checkpoint A receipt (9ea94cd6): QWEN_RUN_HTTP_409 "A check-up is already running" — the Apple run had just reported
  // done and its runner was still winding down. A 409 is waited out for a short while before it counts.
  let started = await launcher(ctx, '/tai/evals/run', { skills: [SKILL], subjects: [subject], size: SIZE });
  for (let i = 0; started.status === 409 && i < (ctx.busyRetries ?? 15); i++) { await sleep(ctx.pollMs ?? 2000); started = await launcher(ctx, '/tai/evals/run', { skills: [SKILL], subjects: [subject], size: SIZE }); }
  if (started.notRunning) return { notRun: true };
  if (!started.ok) return { code: started.body?.code === 'voice-active' ? 'VOICE_ACTIVE' : `RUN_HTTP_${started.status || 'ERROR'}`, detail: { error: String(started.body?.error ?? '(empty)').slice(0, 200) } };
  const runId = started.body.runId;
  const t0 = Date.now();
  let p = started.body, over = null;
  while (p.state === 'running') {
    over = overDeadline(p, Date.now() - t0, ctx.deadlines);
    if (over) break;
    await sleep(ctx.pollMs ?? 2000);
    const r = await launcher(ctx, `/tai/evals/progress?runId=${encodeURIComponent(runId)}`);
    if (r.ok) p = r.body;
  }
  const ms = Date.now() - t0;
  const clock = p.clock ? { [`${prefix}BuildMs`]: p.clock.buildMs ?? -1, [`${prefix}StartMs`]: p.clock.startMs ?? -1 } : {};
  if (over) {
    await launcher(ctx, '/tai/evals/cancel', { runId });
    return { code: `RUN_TIMEOUT_${over}`, metrics: { ms, done: p.done ?? 0, ...clock }, detail: { phase: String(p.clock?.phase ?? 'unknown') } };
  }
  if (p.state !== 'done') return { code: `RUN_${String(p.state).toUpperCase()}`, metrics: { ms }, detail: { reason: String(p.reason ?? '(empty)').slice(0, 300) } };
  const res = await launcher(ctx, `/tai/evals/result?runId=${encodeURIComponent(runId)}`);
  const row = (res.body?.results ?? []).find((x) => (x.skillId ?? x.suiteId) === SKILL && x.subject === subject);   // stored rows key the skill as suiteId
  if (!row) return { code: 'NO_RESULT', metrics: { ms } };
  const scored = (row.samples ?? []).filter((s) => s && s.scores && Object.keys(s.scores).length).length;
  const split = splitMetrics(prefix, row);
  return { ok: true, engine: row.engine, judge: row.judge ?? null, unexplained: split.unexplained, split: split.metrics, metrics: { ms, samples: row.summary?.samples ?? (row.samples ?? []).length, passed: row.summary?.passed ?? 0, judgeScored: scored } };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/evals/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `HTTP_${status.status || 'ERROR'}` };
  if (status.body.engine !== 'swift') return { status: 'fail', code: 'ENGINE_NOT_SWIFT', detail: { engine: String(status.body.engine ?? '(empty)') } };
  const budget = { appleSamplesBudgetMs: ctx.deadlines?.samples ?? SAMPLES_BUDGET_MS };
  const apple = await runOne(ctx, 'apple', 'apple');
  if (apple.notRun) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!apple.ok) return { status: 'fail', code: `APPLE_${apple.code}`, metrics: { ...budget, ...(apple.metrics ?? {}) }, detail: apple.detail ?? {} };
  const m = { appleMs: apple.metrics.ms, appleSamples: apple.metrics.samples, applePassed: apple.metrics.passed, appleJudgeScored: apple.metrics.judgeScored, engineIsAppleEvaluations: apple.engine === 'apple-evaluations', ...budget, ...apple.split };
  if (apple.engine !== 'apple-evaluations') return { status: 'fail', code: 'FRAMEWORK_NOT_USED', metrics: m, detail: { engine: String(apple.engine ?? '(empty)') } };
  if (apple.metrics.samples !== 3) return { status: 'fail', code: 'APPLE_SAMPLE_COUNT', metrics: m };
  if (!apple.metrics.judgeScored || apple.judge !== 'apple-on-device') return { status: 'fail', code: 'JUDGE_NO_SCORE', metrics: m, detail: { judge: String(apple.judge ?? '(empty)') } };
  if (apple.unexplained) return { status: 'fail', code: 'APPLE_JUDGE_SCORE_UNEXPLAINED', metrics: m };
  const qwen = await runOne(ctx, 'qwen', 'qwen');
  if (!qwen.ok) return { status: 'fail', code: `QWEN_${qwen.code ?? 'NOT_RUN'}`, metrics: { ...m, ...(qwen.metrics ? { qwenMs: qwen.metrics.ms } : {}) }, detail: qwen.detail ?? {} };
  Object.assign(m, { qwenMs: qwen.metrics.ms, qwenSamples: qwen.metrics.samples, qwenPassed: qwen.metrics.passed, qwenJudgeScored: qwen.metrics.judgeScored }, qwen.split);
  if (qwen.metrics.samples !== 3) return { status: 'fail', code: 'QWEN_SAMPLE_COUNT', metrics: m };
  if (qwen.unexplained) return { status: 'fail', code: 'QWEN_JUDGE_SCORE_UNEXPLAINED', metrics: m };
  return { status: 'pass', code: 'EVALUATIONS_RAN', metrics: m };
}
