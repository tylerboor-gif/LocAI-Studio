// v6.8.8.3 Gate 0 (G0.3), stage g0: "N actions TIA ran are not in this list yet" (TaiActivityLedger.tsx, the v6.8.6.3 A03
// retry). The queue lives in the page's storage, so the page writes its counts (suite `activity-pending`,
// src/utils/tai/capabilities/pendingActivity.ts pendingActivityRow) for this exact commit: how many, in which state, how
// old, attempts, and each retry's failure code. Opening TIA Activity retries them (records only; nothing is re-run), so
// Ty opens it once and the newest row after that is read. A dry read: the probe changes nothing.
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
import { askOwner } from './onit-a-parts-lib.mjs';
import { receiptMetrics } from './g0-lib.mjs';

export const SUITE = 'activity-pending';
export const ASK = 'In LocAI, open TIA Activity (the list of actions TIA ran) and leave it open for five seconds: opening it retries the actions not in the list yet (it only writes their records; nothing runs again). Then answer y. [y/s]';
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const nowOf = (ctx) => (ctx.now ?? Date.now)();

async function newest(ctx, since) {
  const r = await launcher(ctx, `/tai/telemetry/bench?suite=${SUITE}&limit=200&since=${Math.max(0, Math.floor(since))}`);
  if (r.notRunning) return { notRunning: true };
  return { row: (r.ok ? sourceRows(r.body.runs, ctx.identity, since, SUITE) : []).filter((x) => x.metrics && typeof x.metrics === 'object').sort((a, b) => a.at - b.at).at(-1) ?? null };
}
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  let since = nowOf(ctx) - 6 * 3_600_000, asked = false;
  if (ctx.ask) {
    if (!yes(await askOwner(ctx, ASK))) return { status: 'not-run', code: 'OWNER_SKIPPED' };
    since = nowOf(ctx) - 15_000; asked = true;   // the page writes its row two seconds after the journal changes
  }
  let read = await newest(ctx, since);
  for (let i = 0; i < 5 && !read.notRunning && !read.row; i++) { await (ctx.sleep ?? realSleep)(2000); read = await newest(ctx, since); }
  if (read.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!read.row) return { status: 'not-run', code: asked ? 'NO_ROW_AFTER_OPENING' : 'NO_ROW_FOR_THIS_COMMIT' };
  const metrics = receiptMetrics({ ...read.row.metrics, ageOfRowS: Math.round((nowOf(ctx) - read.row.at) / 1000), afterOpening: asked });
  return { status: 'pass', code: metrics.shown ? 'STUCK_COUNTED' : 'NONE_STUCK', metrics };
}
