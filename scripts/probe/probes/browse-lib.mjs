// v6.8.7.1 browse-b helpers: LocAI Browser on this Mac through its own supervisor (fixture pages on 127.0.0.1), and the
// running launcher's web routes (live engines and pages; needs "Let TAI open, search and read web pages" switched on).
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { startFixtureServer } from '../../tai-native/browser-fixtures.mjs';
import { launcher } from './launcher-client.mjs';

/** Run `fn({ call, fixtures, origin, taskId })` against the real LocAI Browser with the loopback fixtures. */
export async function withBrowser(ctx, fn) {
  const fixtures = await startFixtureServer();
  // `ctx.twin` (tests only): the Linux twin of LocAI Browser, which runs the same page scripts.
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: ctx.twin ? 'fixture' : 'native', browserLoopback: true, ...(ctx.twin ? { platform: 'linux' } : {}) });
  const call = async (op, args = {}, opts = {}) => {
    try { const out = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000, ...opts }); return { ok: true, result: out.result }; }
    catch (e) { return { ok: false, code: String(e?.code ?? 'error'), message: String(e?.message ?? e) }; }
  };
  try {
    ctx.event?.('starting LocAI Browser');
    await sup.ensure('browser');
    return await fn({ call, fixtures, origin: new URL(fixtures.base).origin, taskId: `probe-${Date.now()}` });
  } finally { await sup.shutdown().catch(() => {}); await fixtures.close(); }
}

/** POST a launcher web route; maps the usual refusals to NOT RUN codes. */
export async function webRoute(ctx, path, body, timeoutMs = 60000) {
  const r = await launcher(ctx, `/tai/native/web/${path}`, body, timeoutMs);
  if (r.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (r.status === 403 && r.body?.code === 'consent') return { notRun: { status: 'not-run', code: 'BROWSER_READ_OFF', detail: { how: 'Turn on "Let TAI open, search and read public web pages" in TAI\'s Capabilities, then run again.' } } };
  if (r.status === 404) return { notRun: { status: 'not-run', code: 'LAUNCHER_TOO_OLD', detail: { how: 'Restart LocAI after pulling, then run again.' } } };
  return r;
}
