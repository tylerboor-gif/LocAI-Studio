// v6.8.8.3 Gate 0 (G0.3), stage g0: the Mac diagnostics .3's plan depends on. Each step is a dry read and changes nothing.
// The launcher counts (GET /tai/diagnostics/g0?part=…, scripts/tai-store/g0Diagnostics.mjs) and returns numbers and flags
// only: never memory text, turn text, ids or reasons in words (house rule 1). The kit keeps metrics within 64 per result.
import { launcher } from './launcher-client.mjs';

const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
/** Numbers and booleans with receipt-shaped names, at most 64 (63 plus `metricsDropped` when over). Pure. */
export function receiptMetrics(m) {
  const ok = Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => METRIC.test(k) && (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))));
  return ok.length <= 64 ? Object.fromEntries(ok) : { ...Object.fromEntries(ok.slice(0, 63)), metricsDropped: ok.length - 63 };
}
/** One launcher-side part as a result: pass MEASURED, not-run off the Mac or without LocAI, fail with the HTTP status. */
/** `query`: more of the request's own parameters (v6.8.8.8 s10, A6: night-learn's `sha`). */
export async function runPart(part, ctx, query = {}) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const more = Object.entries(query).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => `&${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('');
  const r = await launcher(ctx, `/tai/diagnostics/g0?part=${part}${more}`, undefined, 60_000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (r.status === 404) return { status: 'fail', code: 'DIAGNOSTICS_NOT_SERVED', metrics: { httpStatus: 404 } };
  if (!r.ok || !r.body?.metrics) return { status: 'fail', code: r.status === 503 ? 'STORE_UNAVAILABLE' : 'DIAGNOSTICS_FAILED', metrics: { httpStatus: r.status ?? 0 } };
  return { status: 'pass', code: 'MEASURED', metrics: receiptMetrics(r.body.metrics) };
}
