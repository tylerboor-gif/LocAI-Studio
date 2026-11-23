// v6.8.7.1 browse-b helpers: LocAI Browser on this Mac through its own supervisor (fixture pages on 127.0.0.1), and the
// running launcher's web routes (live engines and pages; needs "Let TAI open, search and read web pages" switched on).
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { startFixtureServer } from '../../tai-native/browser-fixtures.mjs';
import { launcher } from './launcher-client.mjs';

/**
 * v6.8.7.1.1: quit the running launcher's LocAI Browser (it relaunches on demand). Every probe ends with this, and the
 * probes that run their own LocAI Browser start with it, so only one "TAI · LocAI Browser" window is ever on screen
 * (Checkpoint B: the probe's window opened exactly over the launcher's, and a click could land on the wrong one).
 */
export async function quitLauncherBrowser(ctx) {
  const r = await launcher(ctx, '/tai/native/stop', { app: 'browser' }, 6000);
  return { reached: r.ok, stopped: r.ok && r.body?.state === 'stopped' };
}

/** Time LocAI Browser's cold start through the running launcher (quit first). Null when the launcher can't say. */
export async function launcherBrowserColdStartMs(ctx) {
  await quitLauncherBrowser(ctx);
  const t0 = Date.now();
  const r = await launcher(ctx, '/tai/native/ensure', { app: 'browser' }, 30000);
  return r.ok ? Date.now() - t0 : null;
}

/** Run `fn({ call, fixtures, origin, taskId, sup })` against the real LocAI Browser with the loopback fixtures. */
export async function withBrowser(ctx, fn) {
  const launcherQuit = ctx.twin ? { reached: false, stopped: false } : await quitLauncherBrowser(ctx);
  const fixtures = await startFixtureServer();
  // `ctx.twin` (tests only): the Linux twin of LocAI Browser, which runs the same page scripts.
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: ctx.twin ? 'fixture' : 'native', browserLoopback: true, ...(ctx.twin ? { platform: 'linux' } : {}) });
  const call = async (op, args = {}, opts = {}) => {
    try { const out = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000, ...opts }); return { ok: true, result: out.result }; }
    catch (e) { return { ok: false, code: String(e?.code ?? 'error'), message: String(e?.message ?? e) }; }
  };
  try {
    ctx.event?.('starting LocAI Browser');
    const t0 = Date.now();
    await sup.ensure('browser');
    const browserColdStartMs = Date.now() - t0;
    const out = await fn({ call, fixtures, origin: new URL(fixtures.base).origin, taskId: `probe-${Date.now()}`, sup });
    return { ...out, metrics: { ...(out?.metrics ?? {}), browserColdStartMs, launcherBrowserQuit: launcherQuit.stopped } };
  } finally { await sup.shutdown().catch(() => {}); await fixtures.close(); }
}

/** POST a launcher web route; maps the usual refusals to NOT RUN codes. */
export async function webRoute(ctx, path, body, timeoutMs = 60000) {
  const r = await launcher(ctx, `/tai/native/web/${path}`, body, timeoutMs);
  if (r.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (r.status === 403 && r.body?.code === 'consent') return { notRun: { status: 'not-run', code: 'BROWSER_READ_OFF', detail: { how: 'Turn on "Let TIA open, search and read public web pages" in TIA\'s Capabilities, then run again.' } } };
  if (r.status === 404) return { notRun: { status: 'not-run', code: 'LAUNCHER_TOO_OLD', detail: { how: 'Restart LocAI after pulling, then run again.' } } };
  return r;
}
