// ── scripts/tai-standing/quitApp.mjs (v6.8.7.4 Gate 5, D5) — quitting an app is a Commit ──
//
// TAI asks every time and names the app; the approval is bound to that one app and expires (house rule 2). The quit is
// graceful (the app is asked to quit, exactly as Quit in its menu: it may ask Ty to save first) and never by force: no
// signal is ever sent. LocAI's own parts and the Finder are never offered. "Quit" is reported only when the app is
// really gone afterwards (house rule 4); otherwise TAI says it is still open.
import { execFile as nodeExecFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appNameOf, parsePsApps, PROTECTED_APPS } from './macSense.mjs';

/** v6.8.7.4 (the close, Ty's answer 2): a spoken yes approves quitting an app only within about 15 s of the question that
 *  names it. */
export const QUIT_APPROVAL_MS = 15_000;
export const QUIT_VERIFY_MS = 6000;

const run = (execFile, cmd, args, ms = 8000) => new Promise((resolve) => {
  try { execFile(cmd, args, { timeout: ms, maxBuffer: 4 << 20 }, (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout ?? ''), err: String(stderr ?? '').split('\n')[0]?.slice(0, 160) ?? '' })); } catch (e) { resolve({ ok: false, out: '', err: String(e?.message ?? e).slice(0, 160) }); }
});

export function createQuitApp({ execFile = nodeExecFile, now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ownApps = () => [] } = {}) {
  const approvals = new Map();   // id → { app, expiresAt }
  const running = async () => {
    const r = await run(execFile, 'ps', ['-A', '-o', 'pid=,rss=,%cpu=,comm=']);
    return new Set(parsePsApps(r.out).map((x) => x.app));
  };
  const protectedApp = (app) => PROTECTED_APPS.includes(app) || app.startsWith('LocAI') || ownApps().includes(app);
  /** Match what Ty said to a running app (case and spacing ignored; "chrome" finds "Google Chrome" when only one fits). */
  async function resolve(said) {
    const apps = [...await running()], s = String(said ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return { found: null, candidates: [] };
    const exact = apps.filter((a) => a.toLowerCase() === s);
    const part = exact.length ? exact : apps.filter((a) => a.toLowerCase().split(/\s+/).includes(s) || a.toLowerCase().includes(s));
    return part.length === 1 ? { found: part[0], candidates: part } : { found: null, candidates: part.slice(0, 5) };
  }

  /** TAI is about to ask. Returns the approval this one app's quit needs, or why it cannot be offered. */
  async function ask(said) {
    const { found, candidates } = await resolve(said);
    if (!found) return { ok: false, code: candidates.length ? 'which-app' : 'not-running', candidates };
    if (protectedApp(found)) return { ok: false, code: 'protected', app: found };
    const id = `quit-${randomUUID()}`, expiresAt = now() + QUIT_APPROVAL_MS;
    approvals.set(id, { app: found, expiresAt });
    for (const [k, v] of approvals) if (v.expiresAt < now()) approvals.delete(k);
    return { ok: true, approvalId: id, app: found, expiresAt };
  }
  /** Ty said no (or anything but yes): the approval is gone. */
  function decline(id) { return approvals.delete(id); }
  /** Ty said yes to exactly this approval: quit that app, gracefully, and say what really happened. */
  async function confirm(id, app) {
    const a = approvals.get(id);
    approvals.delete(id);   // one use, whatever happens
    if (!a) return { ok: false, code: 'no-approval' };
    if (a.expiresAt < now()) return { ok: false, code: 'approval-expired', app: a.app };
    if (app !== undefined && app !== a.app) return { ok: false, code: 'approval-mismatch', app: a.app };   // bound to the app shown
    if (protectedApp(a.app)) return { ok: false, code: 'protected', app: a.app };
    // Graceful: the app's own Quit (AppleScript's `quit`), its name passed as an argument, never spliced into the script.
    const r = await run(execFile, 'osascript', ['-e', 'on run argv', '-e', 'tell application (item 1 of argv) to quit', '-e', 'end run', a.app]);
    const end = now() + QUIT_VERIFY_MS;
    let gone = false;
    while (now() < end) { if (!(await running()).has(a.app)) { gone = true; break; } await sleep(500); }
    return { ok: true, app: a.app, asked: r.ok, quit: gone, ...(gone ? {} : { stillOpen: true }), ...(r.ok ? {} : { error: r.err }) };
  }
  return { ask, decline, confirm, resolve, pending: () => approvals.size, appNameOf };
}
