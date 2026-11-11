// v6.8.7 corrective R3 — LocAI's separate practice Chrome for the native rehearsal page. One helper: the Test Lab
// "Open dummy page" button (through the launcher route) and the probe both use it. The instance runs with LocAI's own
// empty profile folder (nothing of the owner's), with renderer accessibility forced on so the page's AX tree exists.
import { execFile } from 'node:child_process';
import { chmodSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const PRACTICE_PROFILE_DIR = join('.locai', 'hands', 'chrome-profile');
export const practiceProfilePath = (selfRoot) => join(selfRoot, PRACTICE_PROFILE_DIR);
/** The local fixture page only: http on localhost/127.0.0.1, an unprivileged port, the fixture path, nothing else. */
export function isPracticeUrl(raw) {
  try {
    const u = new URL(String(raw));
    return u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname) && Number(u.port) >= 1024 && Number(u.port) <= 65535 &&
      u.pathname === '/hands-native-simulation.html' && !u.search && !u.hash && !u.username && !u.password;
  } catch { return false; }
}
export function practiceChromeArgs(selfRoot, url) {
  return ['-na', 'Google Chrome', '--args', `--user-data-dir=${practiceProfilePath(selfRoot)}`, '--force-renderer-accessibility',
    '--no-first-run', '--no-default-browser-check', '--new-window', url];
}
const defaultRun = (cmd, args) => new Promise(resolve => execFile(cmd, args, { timeout: 15000 }, err => resolve({ ok: !err, error: err ? String(err.message).slice(0, 200) : null })));
/** Opens the practice page in the practice instance. `{ ok, status, ... }`; never opens anything but the fixture URL. */
export async function openPracticeChrome({ selfRoot, url, platform = process.platform, run = defaultRun }) {
  if (!isPracticeUrl(url)) return { ok: false, status: 422, error: 'Only the local practice page can be opened here.' };
  if (platform !== 'darwin') return { ok: false, status: 424, error: 'The practice Chrome opens only on macOS.' };
  const profile = practiceProfilePath(selfRoot);
  mkdirSync(profile, { recursive: true, mode: 0o700 }); chmodSync(profile, 0o700);
  const r = await run('open', practiceChromeArgs(selfRoot, url));
  return r.ok ? { ok: true, status: 200, opened: true } : { ok: false, status: 502, error: `Google Chrome did not open: ${r.error}` };
}
