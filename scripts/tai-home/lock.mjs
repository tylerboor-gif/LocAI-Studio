// ── scripts/tai-home/lock.mjs (v6.8.8.13 session 3, Gate A2) — whose mind TIA is, on disk ──
//
// `.locai/tai/home.lock` names the one process that runs her outside a window: {id, pid, at}. The launcher decides who has her
// (service.mjs); this file is what holds when there is more than one launcher, or one died and left a TIA Home behind: a second one finds
// the lock taken and does not start. It is made whole and never over one that is there, so of any number that try at once one wins. A lock
// whose process is gone (or that is from before this Mac was started) is taken over: only the one holding `home.lock.clearing` may remove
// it, and it looks again first, so nobody ever removes a lock that has just been taken.
import { closeSync, linkSync, mkdirSync, openSync, readFileSync, rmdirSync, rmSync, statSync, writeSync } from 'node:fs';
import { uptime } from 'node:os';
import { dirname, join } from 'node:path';

/** `dir`: TIA Home's folder when it is not the ordinary one (tests). */
export const lockPathFor = (selfRoot, dir = null) => (dir ? join(dir, 'home.lock') : join(selfRoot, '.locai', 'tai', 'home.lock'));
export const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; } };
/** Who holds it, or null (no lock, one that cannot be read, or one whose process is gone). */
export function readHomeLock(path, { alive = pidAlive, startedAt = Date.now() - uptime() * 1000 } = {}) {
  let v; try { v = JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
  if (!v || !Number.isInteger(v.pid) || v.pid <= 0 || typeof v.id !== 'string') return null;
  const at = Number(v.at) || 0;
  return at >= startedAt - 1000 && alive(v.pid) ? { id: v.id, pid: v.pid, at } : null;   // a number is used again after a restart
}
const pause = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
/** One that died while clearing leaves its mark; it is stale after this long (clearing takes a moment). */
const CLEARING_STALE_MS = 5000;
/** Takes the lock: { ok: true, release } or { ok: false, holder }. `release` removes it only while it is still this one's. */
export function takeHomeLock(path, { id, pid = process.pid, now = () => Date.now(), alive = pidAlive } = {}) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const mine = `${path}.${pid}.${id}`, clearing = `${path}.clearing`, text = JSON.stringify({ id, pid, at: now() });
  { const fd = openSync(mine, 'w', 0o600); try { writeSync(fd, text); } finally { closeSync(fd); } }
  try {
    for (let tries = 0; tries < 400; tries++) {
      try { linkSync(mine, path); return { ok: true, release: () => { try { if (readFileSync(path, 'utf8') === text) rmSync(path); } catch { /* gone */ } } }; }
      catch (e) { if (e?.code !== 'EEXIST') throw e; }
      const holder = readHomeLock(path, { alive });
      if (holder) return { ok: false, holder };
      try { mkdirSync(clearing); }
      catch { try { if (Date.now() - statSync(clearing).mtimeMs > CLEARING_STALE_MS) rmdirSync(clearing); } catch { /* it has just gone */ } pause(5); continue; }
      try { if (!readHomeLock(path, { alive })) rmSync(path, { force: true }); } finally { try { rmdirSync(clearing); } catch { /* another took it for stale */ } }
    }
    return { ok: false, holder: readHomeLock(path, { alive }) };
  } finally { rmSync(mine, { force: true }); }
}
