// v6.8.7.4 onit-0: the named waits of the last seven days of turn records (only records made by this version carry them).
import { readTurns, waitMetrics } from './onit-lib.mjs';
export async function run(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const since = (ctx.now ?? Date.now)() - 7 * 86_400_000;
  const metrics = waitMetrics(read.turns.filter((r) => r.at >= since && r.answeredBy && r.answeredBy !== 'none'));
  if (!metrics.withWaits) return { status: 'not-run', code: 'NO_WAITS_RECORDED_YET', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
