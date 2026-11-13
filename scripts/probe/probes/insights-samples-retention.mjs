// v6.8.7.2 insights-b: samples are stored (the count grows across a small check-up run) and kept to the retention setting
// (no stored sample older than it). Ty's retention setting is only read, never changed. The store prunes on open and at
// most hourly while LocAI stays open, so a sample is allowed one hour past retention before this fails.
import { launcher } from './launcher-client.mjs';
import { startRun, pollUntil, cancelRun, storedSamples, empty } from './insights-lib.mjs';

const HOUR = 3_600_000, DAY = 86_400_000;
export async function run(ctx) {
  const ret = await launcher(ctx, '/tai/telemetry/retention');
  if (ret.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ret.ok) return { status: 'fail', code: `RETENTION_HTTP_${ret.status || 'ERROR'}` };
  const days = ret.body?.days;
  if (!Number.isInteger(days) || days < 1) return { status: 'fail', code: 'RETENTION_UNREADABLE', detail: { days: empty(days) } };
  const before = await storedSamples(ctx);
  if (before.out) return before.out;
  if (before.count >= 5000) return { status: 'not-run', code: 'SAMPLES_AT_READ_CAP', metrics: { before: before.count, retentionDays: days } };
  // A small check-up: three judged samples on Apple's model (the insights-evals request); it records one sample when it ends.
  const s = await startRun(ctx, { skills: ['fast-lane-quality'], subjects: ['apple'], size: 'probe' });
  if (s.out) return s.out;
  const { p, timedOut } = await pollUntil(ctx, s.runId, (x) => x.state !== 'running', ctx.deadlineMs ?? 600_000);
  if (timedOut || !p) { await cancelRun(ctx, s.runId); return { status: 'fail', code: 'RUN_TIMEOUT', metrics: { before: before.count, retentionDays: days } }; }
  if (p.state !== 'done') return { status: 'fail', code: `RUN_${String(p.state).toUpperCase()}`, metrics: { before: before.count, retentionDays: days }, detail: { reason: empty(p.reason).slice(0, 300) } };
  const after = await storedSamples(ctx);
  if (after.out) return after.out;
  const now = ctx.now ? ctx.now() : Date.now();
  const oldest = after.samples.reduce((m, x) => (Number.isFinite(x?.at) ? Math.min(m, x.at) : m), Infinity);
  const oldestAgeDays = Number.isFinite(oldest) ? Math.floor((now - oldest) / DAY) : 0;
  const tooOld = after.samples.filter((x) => Number.isFinite(x?.at) && now - x.at > days * DAY + HOUR).length;
  const metrics = { before: before.count, after: after.count, added: after.count - before.count, retentionDays: days, oldestAgeDays, olderThanRetention: tooOld };
  if (after.count <= before.count) return { status: 'fail', code: 'SAMPLE_NOT_STORED', metrics };
  if (tooOld > 0) return { status: 'fail', code: 'NOT_PRUNED_TO_RETENTION', metrics };
  return { status: 'pass', code: 'STORED_AND_PRUNED', metrics };
}
