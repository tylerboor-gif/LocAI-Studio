// Probe (v6.8.6.5 Gate 1b): Background presence is removed on the running LocAI. The old /tai/background/* routes are gone
// and the one read-only notice route answers. Posts only pass/fail, a code and one boolean (whether the saved state had it on).
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  const notice = await launcher(ctx, '/tai/retired/background-presence');
  if (notice.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!notice.ok || typeof notice.body?.wasOn !== 'boolean') return { status: 'fail', code: notice.status ? `NOTICE_HTTP_${notice.status}` : 'NOTICE_UNREACHABLE' };
  const old = await launcher(ctx, '/tai/background/status');
  if (old.ok) return { status: 'fail', code: 'OLD_ROUTE_STILL_ANSWERS', metrics: { savedStateWasOn: notice.body.wasOn } };
  return { status: 'pass', code: 'OK', metrics: { savedStateWasOn: notice.body.wasOn } };
}
