// v6.8.8.2 Gate S (S0), stage sleep-1: what the sleep pass would look at and plan, on Ty's real stores, changing nothing
// (house rule 15: probe first). It reads the launcher's GET /tai/sleep/dry-run, which plans exactly as a pass would and
// applies nothing. Counts and settings only: no memory text, no turn text, no ids. Ty runs it before and after a night.
import { launcher } from './launcher-client.mjs';

/** Flatten one level of counts into receipt metrics (`prefix.key`: number). Pure. */
export function flat(prefix, o, out = {}) {
  for (const [k, v] of Object.entries(o ?? {})) {
    const key = `${prefix}.${String(k).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40)}`;
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = v;
    else if (typeof v === 'boolean') out[key] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) flat(key, v, out);
  }
  return out;
}
/** The receipt's metrics from the dry run's body (numbers, booleans and short codes only). Pure. */
export function sleepMetrics(b) {
  const m = {};
  flat('memories', b?.memories, m);
  flat('turns', b?.turns, m);
  flat('friction', { signals: b?.friction?.signals, seen: b?.friction?.seen, newRecords: b?.friction?.newRecords, oldRecords: b?.friction?.oldRecords, newSignals: b?.friction?.newSignals, oldSignals: b?.friction?.oldSignals }, m);
  flat('consolidation', b?.consolidation, m);
  flat('candidates', { byKind: b?.candidates?.byKind, skipped: b?.candidates?.skipped, draftable: b?.candidates?.draftable }, m);
  flat('fit', { used: b?.fit?.used, unused: b?.fit?.unused, needed: b?.fit?.needed }, m);
  m['fit.minScore'] = Number.isFinite(b?.fit?.minScore) ? b.fit.minScore : -1;
  flat('privateCloud', { reachable: b?.privateCloud?.reachable, mayWrite: b?.privateCloud?.mayWrite, callsLeft: b?.privateCloud?.callsLeft, perNight: b?.privateCloud?.perNight }, m);
  m.windowDays = b?.windowDays ?? -1;
  m.passes = Array.isArray(b?.passes) ? b.passes.length : 0;
  return m;
}
/** Short coded detail: the quota state, why the private cloud may not write, which signals only new records show, the
 *  intents that missed a pin's bars (intent names are the decision's own choices, not Ty's words) and the last passes. */
export function sleepDetail(b) {
  return {
    appleState: String(b?.privateCloud?.appleState ?? 'unknown').slice(0, 20), privateCloudWhy: String(b?.privateCloud?.why ?? '').slice(0, 30),
    signalsNewOnly: (b?.friction?.signalsNewOnly ?? []).slice(0, 10),
    misses: (b?.candidates?.misses ?? []).slice(0, 12).map((x) => ({ intent: String(x.intent).slice(0, 24), turns: x.turns, appleShare: x.appleShare, frictionRate: x.frictionRate, missed: (x.missed ?? []).slice(0, 3) })),
    passes: (b?.passes ?? []).slice(-10).map((p) => ({ at: new Date(p.at).toISOString().slice(0, 16), steps: p.steps, changes: p.changes, yields: p.yields, ...(p.brains ? { brains: p.brains } : {}), ...(Number.isFinite(p.candidates) ? { candidates: p.candidates, kept: p.kept } : {}) })),
  };
}
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const r = await launcher(ctx, '/tai/sleep/dry-run', undefined, 60_000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok || !r.body?.memories) return { status: 'fail', code: r.status === 404 ? 'SLEEP_NOT_RUNNING' : 'DRY_RUN_FAILED', metrics: { httpStatus: r.status ?? 0 } };
  return { status: 'pass', code: 'MEASURED', metrics: sleepMetrics(r.body), detail: sleepDetail(r.body) };
}
