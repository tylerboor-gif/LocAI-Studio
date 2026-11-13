// v6.8.7.2 insights-b: /tai/insights/summary answers for today, 7d and 30d with every section the TAI's models lens reads.
// Counts only; no turn or sample content.
import { launcher } from './launcher-client.mjs';
import { empty } from './insights-lib.mjs';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
/** The names of every section the body lacks (lastCheckup and retentionDays may be null, but the key must be there). */
export function missingSections(b) {
  const m = [];
  if (!isObj(b?.models)) m.push('models'); else for (const k of ['apple', 'qwen']) if (!isObj(b.models[k])) m.push(`models.${k}`);
  if (!isObj(b?.routing)) m.push('routing');
  if (!isObj(b?.byIntent)) m.push('byIntent');
  if (!Array.isArray(b?.skills)) m.push('skills');
  if (!b || !Object.hasOwn(b, 'lastCheckup')) m.push('lastCheckup');
  if (!Array.isArray(b?.hardware)) m.push('hardware');
  if (!b || !Object.hasOwn(b, 'retentionDays')) m.push('retentionDays');
  return m;
}
export async function run(ctx) {
  const metrics = {};
  for (const range of ['7d', 'today', '30d']) {
    const r = await launcher(ctx, `/tai/insights/summary?range=${range}`);
    if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
    if (!r.ok) return { status: 'fail', code: `SUMMARY_HTTP_${r.status || 'ERROR'}`, metrics, detail: { range, error: empty(r.body?.error).slice(0, 200), errorCode: empty(r.body?.code) } };
    const missing = missingSections(r.body);
    if (missing.length) return { status: 'fail', code: 'SECTION_MISSING', metrics, detail: { range, missing: missing.join(',') } };
    if (r.body.range !== range) return { status: 'fail', code: 'RANGE_NOT_ANSWERED', metrics, detail: { range, answered: empty(r.body.range) } };
    const k = `range${range}`;
    Object.assign(metrics, { [`${k}Turns`]: r.body.turns ?? -1, [`${k}Skills`]: r.body.skills.length, [`${k}HardwareSamples`]: r.body.hardware.length, [`${k}HasLastCheckup`]: r.body.lastCheckup !== null });
    if (range === '7d') metrics.retentionDays = Number.isFinite(r.body.retentionDays) ? r.body.retentionDays : -1;
  }
  return { status: 'pass', code: 'ALL_SECTIONS', metrics };
}
