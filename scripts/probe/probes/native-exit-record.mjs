import { launcher } from './launcher-client.mjs';
// v6.8.7 R3: why LocAI Senses exited during this LocAI session, as numbers from the launcher's exit record. The exit code
// of a LaunchServices app is not visible to the launcher, so `lastExitCodeKnown` is false rather than a guessed code.
export async function run(ctx) {
  const r = await launcher(ctx, '/tai/native/status');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const s = r.body?.apps?.senses;
  if (!r.ok || !s || typeof s.exitCount !== 'number') return { status: 'not-run', code: 'EXIT_RECORD_UNAVAILABLE' };
  const e = s.lastExit, metrics = { sensesExits: s.exitCount, sensesRunning: s.state === 'ready' };
  if (!e) return { status: 'pass', code: 'NO_SENSES_EXIT', metrics };
  Object.assign(metrics, { lastExitUptimeMs: e.uptimeMs, lastExitAgeMs: Math.max(0, Date.now() - e.at), lastExitByHeartbeat: e.byHeartbeat, lastExitByLocAI: e.byLocAI,
    lastExitCodeKnown: e.exitCodeKnown, lastExitCode: e.exitCode, lastExitSignal: e.exitSignal, crashReportNewer: !!e.crashReportNewer, crashSignal: e.crashSignal ?? 0,
    // v6.8.8.9 s6 (0.2): ended because its main thread had not run for the stuck bound, with that lag
    lastExitByStuck: !!e.byStuck, ...(Number.isFinite(e.mainLagMs) ? { lastExitMainLagMs: e.mainLagMs } : {}), ...(Number.isFinite(s.maxMainLagMs) ? { sensesMaxMainLagMs: s.maxMainLagMs } : {}) });
  // The cause, as one code; a stop LocAI asked for is not a failure.
  if (e.crashReportNewer) return { status: 'fail', code: 'SENSES_CRASHED', metrics };
  if (e.byStuck) return { status: 'fail', code: 'SENSES_STUCK_KILL', metrics };
  if (e.byHeartbeat) return { status: 'fail', code: 'SENSES_HEARTBEAT_KILL', metrics };
  if (e.byLocAI) return { status: 'pass', code: 'SENSES_STOPPED_BY_LOCAI', metrics };
  return { status: 'fail', code: 'SENSES_EXIT_NO_CRASH_REPORT', metrics };
}
