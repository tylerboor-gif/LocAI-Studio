// v6.8.7.2 insights-b "live sampling is read-only and not stored". A probe has no browser, so it cannot hide the Health tab;
// the UI half (polling stops when the tab is hidden) is covered by the mounted test v6872-insights-health. This probe
// proves the launcher half: /tai/insights/health is GET-only and three live reads store nothing (stored sample count unchanged).
import { launcher } from './launcher-client.mjs';
import { storedSamples, empty } from './insights-lib.mjs';

export async function run(ctx) {
  const before = await storedSamples(ctx);
  if (before.out) return before.out;
  if (before.count >= 5000) return { status: 'not-run', code: 'SAMPLES_AT_READ_CAP', metrics: { before: before.count } };
  let reads = 0;
  for (let i = 0; i < 3; i++) {
    const r = await launcher(ctx, '/tai/insights/health', undefined, 15_000);
    if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
    if (!r.ok) return { status: 'fail', code: `HEALTH_HTTP_${r.status || 'ERROR'}`, metrics: { reads }, detail: { error: empty(r.body?.error).slice(0, 200) } };
    reads++;
  }
  const post = await launcher(ctx, '/tai/insights/health', {});
  const after = await storedSamples(ctx);
  if (after.out) return after.out;
  const metrics = { reads, before: before.count, after: after.count, postRefused: post.status === 405 };
  if (after.count !== before.count) return { status: 'fail', code: 'LIVE_READ_STORED', metrics, detail: { change: `${after.count - before.count}` } };
  if (post.status !== 405) return { status: 'fail', code: 'HEALTH_NOT_GET_ONLY', metrics, detail: { postStatus: `${post.status}` } };
  return { status: 'pass', code: 'READ_ONLY_NOT_STORED', metrics };
}
