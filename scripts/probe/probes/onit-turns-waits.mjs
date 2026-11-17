// v6.8.7.4 onit-0: every wait the speed check's turns named (memory recall, the routing decision, opening Apple's model,
// Qwen's previous request closing, ...): median and worst tenth per name, in milliseconds. Numbers and codes only.
import { getScriptSince, loadScript, readTurns, scriptTurns, waitMetrics } from './onit-lib.mjs';
export async function run(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), getScriptSince((ctx.now ?? Date.now)()));
  const metrics = waitMetrics(found.map((t) => t.record));
  if (!found.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics };
  if (!metrics.withWaits) return { status: 'fail', code: 'NO_WAITS_RECORDED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
