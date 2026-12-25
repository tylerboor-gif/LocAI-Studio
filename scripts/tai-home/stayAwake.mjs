// ── scripts/tai-home/stayAwake.mjs (v6.8.8.13 session 3, Gate A2; D50) — the Mac stays awake for TIA while it is plugged in ──
//
// Her overnight work and her timers need a Mac that is awake, and nothing kept it so. macOS's own `caffeinate -s` asks that the system
// not sleep, and macOS honours it on wall power only: on the battery the Mac sleeps as he set it, with nothing for LocAI to watch or
// switch. The display is never kept on (no `-d`), and `-i` is left out because it would also hold on the battery.
// `-w <pid>` ties it to TIA Home: when that process ends, however it ends, caffeinate ends too.
import { spawn } from 'node:child_process';

export const CAFFEINATE = '/usr/bin/caffeinate';
export const stayAwakeArgs = (pid) => ['-s', '-w', String(pid)];
/** Holds the Mac awake for as long as `pid` lives, or until `stop`. Off macOS nothing is started and `held()` is false. */
export function holdAwake({ pid = process.pid, platform = process.platform, spawnImpl = spawn, log = () => {} } = {}) {
  if (platform !== 'darwin') return { held: () => false, stop: () => {}, reason: 'macOS only' };
  let child = null;
  try {
    child = spawnImpl(CAFFEINATE, stayAwakeArgs(pid), { stdio: 'ignore' });
    child.on('error', () => { child = null; log('the Mac could not be kept awake; TIA runs, and stops when it sleeps'); });
    child.on('exit', () => { child = null; });
    child.unref?.();
  } catch { child = null; }
  return { held: () => child !== null, stop: () => { const c = child; child = null; try { c?.kill('SIGTERM'); } catch { /* gone */ } }, reason: null };
}
