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
export function exitRecord({ at, launchedAt, byHeartbeat, byLocAI, exitCode = null, signal = null }) {
  return { at, uptimeMs: launchedAt ? Math.max(0, at - launchedAt) : -1, launchedAt: launchedAt ?? 0, byHeartbeat: !!byHeartbeat, byLocAI: !!byLocAI,
    exitCodeKnown: Number.isInteger(exitCode), exitCode: Number.isInteger(exitCode) ? exitCode : -1, exitSignal: Number.isInteger(signal) ? signal : 0 };
}
