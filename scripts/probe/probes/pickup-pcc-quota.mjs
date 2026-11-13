// v6.8.7.3 pickup-a (D1): can LocAI Senses read Apple's Private Cloud Compute quota on this Mac without the entitlement
// that calling the model needs (module privateCloud, op quota; PrivateCloudQuotaModule.swift)? Read only; the model is
// never called. Apple reports three states and a reset date, no percentage, so the receipt carries:
//   quotaReads     true when Apple's own report came back
//   state          0 below the limit · 1 approaching it · 2 reached · -1 unknown
//   resetInHours   hours until it refreshes, or -1 when Apple gave no date
//   availability   1 available · 0 unavailable · -1 not reported
import { senses, quotaStateCode, resetInHours, availabilityCode } from './pickup-lib.mjs';

/** Receipt from LocAI Senses' answer. Pure: tested on Linux. */
export function quotaResult(r, { now = Date.now(), twin = false } = {}) {
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) {
    const code = r.code === 'unsupported-os' ? 'QUOTA_UNSUPPORTED_OS'
      : /^(unknown-module|unsupported)$/.test(String(r.code)) ? 'QUOTA_MODULE_MISSING'   // a LocAI Senses build from before v6.8.7.3
      : 'QUOTA_READ_FAILED';
    return { status: 'fail', code, metrics: { quotaReads: false, state: -1, resetInHours: -1, availability: -1 }, detail: { errorCode: String(r.code).slice(0, 40), ...(r.message ? { error: r.message } : {}) } };
  }
  const q = r.result ?? {};
  if (q.fixture === true && !twin) return { status: 'not-run', code: 'FIXTURE_SENSES' };
  const metrics = { quotaReads: q.basis === 'apple-reported' && typeof q.state === 'string', state: quotaStateCode(q.state), resetInHours: resetInHours(q.resetAtMs == null ? NaN : Number(q.resetAtMs), now), availability: availabilityCode(q.availability), limitReached: q.limitReached === true, readMs: r.totalMs ?? 0 };
  if (!metrics.quotaReads) return { status: 'fail', code: 'QUOTA_SHAPE_UNEXPECTED', metrics, detail: { basis: String(q.basis ?? 'none').slice(0, 40) } };
  return { status: 'pass', code: metrics.state === 2 ? 'QUOTA_READS_SPENT' : metrics.state === 1 ? 'QUOTA_READS_LOW' : metrics.state === 0 ? 'QUOTA_READS' : 'QUOTA_READS_STATE_UNKNOWN', metrics };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  ctx.event?.('reading the quota');
  const r = await senses(ctx, 'privateCloud', 'quota', {}, { deadlineMs: 10000 });
  return quotaResult(r, { twin: !!ctx.twin });
}
