// v6.8.7.4 onit-0: the last seven days of Ty's own turn records, as medians: end of speech to first sound by who
// answered, where the time went, Qwen's prompt reading and cache, replies never heard. Records made before this version
// carry no named waits or reasons; `withWaits` says how many do. Numbers and codes only.
import { readTurns, turnMetrics, median, worstTenth, soundMs } from './onit-lib.mjs';
export const DAYS = 7;
export async function run(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const since = (ctx.now ?? Date.now)() - DAYS * 86_400_000;
  const rows = read.turns.filter((r) => r.at >= since && r.answeredBy && r.answeredBy !== 'none');
  const metrics = { days: DAYS, ...turnMetrics(rows) };
  for (const [who, key] of [['apple', 'apple'], ['qwen', 'qwen'], ['apple-then-qwen', 'appleThenQwen']]) {
    const xs = rows.filter((r) => r.answeredBy === who).map((r) => soundMs(r.stages ?? {}));
    const md = median(xs), wt = worstTenth(xs);
    if (md != null) metrics[`${key}SoundMedianMs`] = md; if (wt != null) metrics[`${key}SoundWorstTenthMs`] = wt;
  }
  if (!rows.length) return { status: 'not-run', code: 'NO_TURNS_IN_SEVEN_DAYS', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
