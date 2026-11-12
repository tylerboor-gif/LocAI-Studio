// v6.8.7.1 browse-b: TAI's search on the live web, engine by engine, through the running LocAI (the same launcher route
// TAI uses). A fixed, non-personal query leaves this Mac for each engine. Per engine: results or engine-blocked, and time;
// an engine with 0 results that is not walled names why (<engine>Why_<CODE>: true; codes in browser-web.mjs zeroReason).
// Also LocAI Browser's cold start (quit, then started by the launcher), and LocAI Browser quits again at the end.
import { webRoute, launcherBrowserColdStartMs, quitLauncherBrowser } from './browse-lib.mjs';
export const LIVE_QUERY = 'weather forecast';
export const ENGINE_IDS = ['duckduckgo', 'brave', 'bing', 'google'];
export async function run(ctx) {
  const metrics = {}, detail = {};
  let any = 0;
  ctx.event?.('timing LocAI Browser\'s cold start');
  const cold = await launcherBrowserColdStartMs(ctx);
  if (cold != null) metrics.browserColdStartMs = cold;
  try {
  for (const id of ENGINE_IDS) {
    ctx.event?.(`searching ${id}`);
    const r = await webRoute(ctx, 'search', { query: LIVE_QUERY, taskId: `probe-search-${id}-${Date.now()}`, engines: [id] });
    if (r.notRun) return { ...r.notRun, metrics };
    const a = r.body?.attempts?.[0] ?? {};
    metrics[`${id}Results`] = r.body?.results?.length ?? 0; metrics[`${id}Ms`] = a.ms ?? 0; metrics[`${id}Blocked`] = a.code === 'engine-blocked';
    if (a.code && a.code !== 'ok') detail[`${id}Code`] = a.code; if (a.method) detail[`${id}Method`] = a.method;
    if (!r.body?.ok && a.code !== 'engine-blocked') { const why = String(a.zeroReason ?? (a.code ? `CODE_${a.code}` : 'NO_ATTEMPT')).toUpperCase().replace(/[^A-Z0-9_]+/g, '_').slice(0, 36); metrics[`${id}Why_${why}`] = true; detail[`${id}Why`] = why; }
    if (r.body?.ok) any++;
  }
  } finally { await quitLauncherBrowser(ctx); }
  metrics.enginesWithResults = any;
  return any ? { status: 'pass', code: any === ENGINE_IDS.length ? 'ALL_ENGINES_ANSWERED' : 'SOME_ENGINES_ANSWERED', metrics, ...(Object.keys(detail).length ? { detail } : {}) } : { status: 'fail', code: 'NO_ENGINE_ANSWERED', metrics, detail };
}
