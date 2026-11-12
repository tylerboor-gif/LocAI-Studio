// v6.8.7.1 browse-b: TAI's search on the live web, engine by engine, through the running LocAI (the same launcher route
// TAI uses). A fixed, non-personal query leaves this Mac for each engine. Per engine: results or engine-blocked, and time.
import { webRoute } from './browse-lib.mjs';
export const LIVE_QUERY = 'weather forecast';
export const ENGINE_IDS = ['duckduckgo', 'brave', 'bing', 'google'];
export async function run(ctx) {
  const metrics = {}, detail = {};
  let any = 0;
  for (const id of ENGINE_IDS) {
    ctx.event?.(`searching ${id}`);
    const r = await webRoute(ctx, 'search', { query: LIVE_QUERY, taskId: `probe-search-${id}-${Date.now()}`, engines: [id] });
    if (r.notRun) return { ...r.notRun, metrics };
    const a = r.body?.attempts?.[0] ?? {};
    metrics[`${id}Results`] = r.body?.results?.length ?? 0; metrics[`${id}Ms`] = a.ms ?? 0; metrics[`${id}Blocked`] = a.code === 'engine-blocked';
    if (a.code && a.code !== 'ok') detail[`${id}Code`] = a.code; if (a.method) detail[`${id}Method`] = a.method;
    if (r.body?.ok) any++;
  }
  metrics.enginesWithResults = any;
  return any ? { status: 'pass', code: any === ENGINE_IDS.length ? 'ALL_ENGINES_ANSWERED' : 'SOME_ENGINES_ANSWERED', metrics, ...(Object.keys(detail).length ? { detail } : {}) } : { status: 'fail', code: 'NO_ENGINE_ANSWERED', metrics, detail };
}
