// v6.8.7.2 insights-b: a quick check-up for both models (Apple + Qwen, every skill) completes. Duration and per-skill pass
// counts come back as numbers; the engine is named as booleans (and in the failure detail). No question or answer text.
import { launcher } from './launcher-client.mjs';
import { empty, startRun, pollUntil, cancelRun, q } from './insights-lib.mjs';

const camel = (id) => id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/evals/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `STATUS_HTTP_${status.status || 'ERROR'}` };
  const engine = String(status.body.engine ?? '(empty)');
  if (engine !== 'swift') return { status: 'fail', code: 'ENGINE_NOT_SWIFT', metrics: { engineIsSwift: false }, detail: { engine } };
  const s = await startRun(ctx, { subjects: ['apple', 'qwen'], size: 'quick' });
  if (s.out) return s.out;
  const t0 = Date.now();
  const { p, timedOut } = await pollUntil(ctx, s.runId, (x) => x.state !== 'running', ctx.deadlineMs ?? 1_800_000);
  const durationMs = Date.now() - t0;
  const metrics = { durationMs, total: p?.total ?? -1, done: p?.done ?? -1, engineIsSwift: true };
  if (timedOut || !p) { await cancelRun(ctx, s.runId); return { status: 'fail', code: 'CHECKUP_TIMEOUT', metrics }; }
  if (p.state !== 'done') return { status: 'fail', code: `CHECKUP_${String(p.state).toUpperCase()}`, metrics, detail: { reason: empty(p.reason).slice(0, 300) } };
  const res = await launcher(ctx, `/tai/evals/result?runId=${q(s.runId)}`);
  if (!res.ok) return { status: 'fail', code: `RESULT_HTTP_${res.status || 'ERROR'}`, metrics };
  const rows = res.body?.results ?? [];
  if (!rows.length) return { status: 'fail', code: 'NO_RESULTS', metrics };
  // v6.8.7.3: the two memory skills run in the launcher through the production noticer (Apple's model decides what to
  // keep; LocAI scores it), never through Apple's Evaluations framework. They are counted, but not in the framework check.
  const engines = new Set(rows.filter((r) => r.engine !== 'locai-memory-check').map((r) => r.engine));
  metrics.engineIsAppleEvaluations = engines.size === 1 && engines.has('apple-evaluations');
  const subjectsSeen = new Set(rows.map((r) => r.subject));
  for (const r of rows) {
    const sub = r.subject === 'apple' ? 'Apple' : r.subject === 'qwen' ? 'Qwen' : r.subject === 'router-apple' ? 'RouterApple' : cap(camel(String(r.subject)));
    const k = `${camel(String(r.skillId ?? r.suiteId ?? "unknown"))}${sub}`;   // stored rows key the skill as suiteId
    metrics[`${k}Passed`] = r.summary?.passed ?? 0;
    metrics[`${k}Samples`] = r.summary?.samples ?? (r.samples ?? []).length;
  }
  if (!metrics.engineIsAppleEvaluations) return { status: 'fail', code: 'FRAMEWORK_NOT_USED', metrics, detail: { engines: [...engines].map(empty).join(',') } };
  const missing = ['apple', 'qwen'].filter((x) => !subjectsSeen.has(x));
  if (missing.length) return { status: 'fail', code: 'SUBJECT_NO_RESULT', metrics, detail: { missing: missing.join(',') } };
  return { status: 'pass', code: 'CHECKUP_DONE', metrics };
}
