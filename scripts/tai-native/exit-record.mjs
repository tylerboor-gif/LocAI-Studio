// v6.8.7 corrective R3 — why a native app exited, as numbers. LaunchServices starts LocAI Voice/Senses, so they are not
// the launcher's children and macOS gives the launcher no exit status: the exit code stays unknown (never invented).
// What is known: whether LocAI killed it for missed heartbeats, whether LocAI stopped it, its uptime, and whether macOS
// wrote a crash report for it after that launch (with the report's signal number).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { constants } from 'node:os';
import { join } from 'node:path';

export const CRASH_REPORT_DIR = join(homedir(), 'Library', 'Logs', 'DiagnosticReports');
const SIGNALS = constants.signals;
/** The newest crash report for `exeName` written at or after `sinceMs`, reduced to numbers. Never returns text. */
export function crashReportSince(exeName, sinceMs, dir = CRASH_REPORT_DIR) {
  let names = [];
  try { names = readdirSync(dir).filter(n => n.startsWith(`${exeName}-`) && (n.endsWith('.ips') || n.endsWith('.crash'))); } catch { return { crashReportNewer: false, crashSignal: 0 }; }
  const newer = names.map(n => { try { return { n, t: statSync(join(dir, n)).mtimeMs }; } catch { return null; } }).filter(x => x && x.t >= sinceMs).sort((a, b) => b.t - a.t);
  if (!newer.length) return { crashReportNewer: false, crashSignal: 0 };
  let signal = 0;
  try {
    // .ips: one JSON header line, then one JSON body with exception.signal ("SIGABRT").
    const text = readFileSync(join(dir, newer[0].n), 'utf8'), body = JSON.parse(text.slice(text.indexOf('\n') + 1));
    signal = SIGNALS[String(body?.exception?.signal ?? '')] ?? 0;
  } catch { /* unreadable report: present, signal unknown (0) */ }
  return { crashReportNewer: true, crashSignal: signal };
}
/** One exit, as recorded by the supervisor when the app's connection closed. */
/* v6.8.8.9 s6 (0.2): `byStuck` LocAI ended it because its main thread had not run for MAIN_STUCK_MS (heartbeat.mjs), with that
   lag; `maxMainLagMs` the largest lag its pongs reported since it started. Present only when known. */
export function exitRecord({ at, launchedAt, byHeartbeat, byLocAI, exitCode = null, signal = null, byStuck = false, mainLagMs = null, maxMainLagMs = null }) {
  return { at, uptimeMs: launchedAt ? Math.max(0, at - launchedAt) : -1, launchedAt: launchedAt ?? 0, byHeartbeat: !!byHeartbeat, byLocAI: !!byLocAI,
    exitCodeKnown: Number.isInteger(exitCode), exitCode: Number.isInteger(exitCode) ? exitCode : -1, exitSignal: Number.isInteger(signal) ? signal : 0,
    ...(byStuck ? { byStuck: true } : {}), ...(Number.isFinite(mainLagMs) ? { mainLagMs: Math.round(mainLagMs) } : {}), ...(Number.isFinite(maxMainLagMs) ? { maxMainLagMs: Math.round(maxMainLagMs) } : {}) };
}

/* v6.8.8.9 s5 (0.1): how LocAI Voice ended, said in one line. A memory kill by macOS writes no crash report for the app;
   it writes a JetsamEvent report that names the processes it ended. Read here as names and a boolean only. */
export function jetsamSince(exeName, sinceMs, dir = CRASH_REPORT_DIR) {
  let names = [];
  try { names = readdirSync(dir).filter(n => n.startsWith('JetsamEvent-') && n.endsWith('.ips')); } catch { return { jetsamNamed: false }; }
  for (const n of names) {
    try {
      if (statSync(join(dir, n)).mtimeMs < sinceMs) continue;
      const text = readFileSync(join(dir, n), 'utf8'), body = JSON.parse(text.slice(text.indexOf('\n') + 1));
      if (Array.isArray(body?.processes) && body.processes.some(p => p?.name === exeName && (p.killDelta != null || p.reason != null))) return { jetsamNamed: true };
    } catch { /* unreadable report: not counted */ }
  }
  return { jetsamNamed: false };
}

/* v6.8.8.9 s6 (0.6) [Ty, 12-18]. Cause: "low" also meant "less available than the stay-up floor", and an exit with no crash
   report while it was low was called `memory`; the floor came from one exit whose cause was never proven, and "available"
   leaves out what macOS frees by compressing other apps. Low memory is macOS's own pressure only, and `memory` is said only
   when a JetsamEvent report names the app. No crash report with pressure not normal is `unknown`, with `memoryLow: true`. */
export const memoryWasLow = (m) => !!m && (m.pressure === 'warning' || m.pressure === 'critical');

/** One exit's cause: 'locai' (LocAI stopped it), 'stuck' (LocAI ended it: its main thread had not run for MAIN_STUCK_MS),
 *  'heartbeat' (LocAI ended it: no pong, so the process or its socket was gone), 'crash' (a crash report newer than its
 *  launch), 'memory' (a JetsamEvent report names it: macOS ended it for memory), 'unknown'. */
export function exitCauseOf({ lastExit = null, jetsam = null, memory = null } = {}) {
  const code = lastExit?.exitCodeKnown ? lastExit.exitCode : null;
  const signal = lastExit?.crashSignal || lastExit?.exitSignal || null;
  const low = memoryWasLow(memory);
  const base = { code, signal, uptimeMs: lastExit?.uptimeMs ?? -1, availableMb: Number.isFinite(memory?.availableMb) ? memory.availableMb : -1, pressure: memory?.pressure ?? 'unknown',
    ...(Number.isFinite(lastExit?.mainLagMs) ? { mainLagMs: lastExit.mainLagMs } : {}), ...(Number.isFinite(lastExit?.maxMainLagMs) ? { maxMainLagMs: lastExit.maxMainLagMs } : {}) };
  if (lastExit?.byLocAI) return { cause: 'locai', ...base, memoryLow: false };
  if (lastExit?.byStuck) return { cause: 'stuck', ...base, memoryLow: low };
  if (lastExit?.byHeartbeat) return { cause: 'heartbeat', ...base, memoryLow: low };
  if (lastExit?.crashReportNewer) return { cause: 'crash', ...base, memoryLow: low };
  if (jetsam?.jetsamNamed) return { cause: 'memory', ...base, memoryLow: true, jetsam: true };
  return { cause: 'unknown', ...base, memoryLow: low };
}
