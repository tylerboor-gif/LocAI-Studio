// v6.8.7.2 insights-b: a full check-up is cancelled mid-way (after progress > 0); its state becomes "cancelled" and `done`
// stops increasing (read twice). A run that someone else started is never touched (NOT RUN RUN_BUSY).
import { launcher } from './launcher-client.mjs';
import { empty, startRun, pollUntil, cancelRun, progress, sleepFor, pollMs } from './insights-lib.mjs';

export async function run(ctx) {
  const status = await launcher(ctx, '/tai/evals/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `STATUS_HTTP_${status.status || 'ERROR'}` };
  const s = await startRun(ctx, { subjects: ['apple', 'qwen'], size: 'full' });
  if (s.out) return s.out;
  const a = await pollUntil(ctx, s.runId, (x) => x.state !== 'running' || (x.done ?? 0) > 0, ctx.deadlineMs ?? 600_000);
  if (a.timedOut || !a.p) { await cancelRun(ctx, s.runId); return { status: 'fail', code: 'NO_PROGRESS', metrics: { ms: a.ms, doneBeforeCancel: a.p?.done ?? -1 } }; }
  if (a.p.state !== 'running') return { status: 'fail', code: 'FINISHED_BEFORE_CANCEL', metrics: { doneBeforeCancel: a.p.done ?? -1, total: a.p.total ?? -1 }, detail: { state: empty(a.p.state) } };
  const c = await launcher(ctx, '/tai/evals/cancel', { runId: s.runId });
  if (!c.ok || c.body?.cancelled !== true) return { status: 'fail', code: 'CANCEL_REFUSED', metrics: { httpStatus: c.status }, detail: { cancelled: empty(c.body?.cancelled) } };
  const b = await pollUntil(ctx, s.runId, (x) => x.state !== 'running', ctx.cancelDeadlineMs ?? 60_000);
  const metrics = { doneBeforeCancel: a.p.done, total: a.p.total ?? -1, cancelMs: b.ms };
  if (b.timedOut || !b.p) return { status: 'fail', code: 'STILL_RUNNING_AFTER_CANCEL', metrics };
  if (b.p.state !== 'cancelled') return { status: 'fail', code: `STATE_${String(b.p.state).toUpperCase()}`, metrics, detail: { state: empty(b.p.state) } };
  const reads = [];
  for (let i = 0; i < 2; i++) { await sleepFor(ctx, pollMs(ctx)); const r = await progress(ctx, s.runId); reads.push(r.ok ? r.body : null); }
  metrics.doneAfterCancel = reads[0]?.done ?? -1; metrics.doneAfterSecondRead = reads[1]?.done ?? -1;
  if (reads.some((r) => !r)) return { status: 'fail', code: 'PROGRESS_UNREADABLE', metrics };
  if (reads.some((r) => r.state !== 'cancelled')) return { status: 'fail', code: 'STATE_CHANGED_AFTER_CANCEL', metrics, detail: { state: reads.map((r) => empty(r.state)).join(',') } };
  if (reads[0].done !== reads[1].done || reads[1].done < a.p.done) return { status: 'fail', code: 'DONE_STILL_MOVING', metrics };
  return { status: 'pass', code: 'CANCELLED_AND_STOPPED', metrics };
}
