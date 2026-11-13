// v6.8.7.2 insights-b: the launcher's health reply (GET /status) has no `ollama` field at any depth.
import { launcher } from './launcher-client.mjs';

const find = (v, path = '') => {
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => [...(/ollama/i.test(k) ? [`${path}${k}`] : []), ...find(x, `${path}${k}.`)]);
};
export async function run(ctx) {
  const r = await launcher(ctx, '/status');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  if (r.body?.repo !== true) return { status: 'fail', code: 'UNEXPECTED_STATUS_BODY', metrics: { fields: Object.keys(r.body ?? {}).length } };
  const hits = find(r.body);
  const metrics = { fields: Object.keys(r.body).length, ollamaFields: hits.length };
  return hits.length ? { status: 'fail', code: 'OLLAMA_PRESENT', metrics, detail: { at: hits.slice(0, 5).join(',') } } : { status: 'pass', code: 'ABSENT', metrics };
}
