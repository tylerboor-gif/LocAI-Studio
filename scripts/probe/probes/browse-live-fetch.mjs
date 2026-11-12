// v6.8.7.1 browse-b: TAI's fetch on three fixed public pages through the running LocAI: load + extract time and characters.
import { webRoute, quitLauncherBrowser } from './browse-lib.mjs';
export const LIVE_PAGES = Object.freeze({ apple: 'https://www.apple.com/', wikipedia: 'https://en.wikipedia.org/wiki/Bridge', govuk: 'https://www.gov.uk/' });
export async function run(ctx) {
  const metrics = {}, detail = {};
  let ok = 0;
  try {
  for (const [name, url] of Object.entries(LIVE_PAGES)) {
    ctx.event?.(`fetching ${name}`);
    const r = await webRoute(ctx, 'fetch', { url, taskId: `probe-fetch-${name}-${Date.now()}` });
    if (r.notRun) return { ...r.notRun, metrics };
    const d = r.body?.doc;
    metrics[`${name}Chars`] = d?.chars ?? 0; metrics[`${name}FetchMs`] = d?.fetchMs ?? 0; metrics[`${name}LoadMs`] = d?.loadMs ?? 0; metrics[`${name}Truncated`] = !!d?.truncated;
    if (!d) detail[`${name}Code`] = String(r.body?.code ?? `HTTP_${r.status}`); else { detail[`${name}Method`] = d.method; if (d.chars > 500) ok++; }
  }
  } finally { await quitLauncherBrowser(ctx); }
  metrics.pagesRead = ok;
  return ok === 3 ? { status: 'pass', code: 'OK', metrics } : { status: 'fail', code: ok ? 'SOME_PAGES_FAILED' : 'NO_PAGE_READ', metrics, detail };
}
