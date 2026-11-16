// ── scripts/tai-native/health.mjs (v6.8.7.2 D10) — the one hardware sampler ──
//
// Is the Mac coping? One sample: macOS memory pressure, thermal state and low-power mode (from a running native app's
// broker `system.resources`), the memory of LocAI's own processes (LocAI Voice, LocAI Senses, LocAI Browser, Qwen's
// worker by its own child pid, the launcher), and system memory. Never `sudo`, never a list of other apps, never a
// background timer: a sample is taken when asked (a turn, a check-up run, the Health tab while it is visible). Only
// turn and evaluation samples are stored; live ones are not.
//
// v6.8.7.3 Gate 0 — two misleading numbers fixed:
//   · Available memory, not free. macOS keeps "free" pages near zero on purpose and fills the rest with caches it can
//     drop at once, so Node's `os.freemem()` read 171 MB on Ty's 16 GB Mac under normal pressure. On macOS the sample
//     now reads `vm_stat` and reports AVAILABLE = free + inactive + speculative + purgeable pages (what macOS can hand
//     to an app without paging), `availableBasis: 'vm_stat'`. Purgeable pages can also sit on the inactive list, so this
//     can over-count slightly; it is never above total memory. Elsewhere it is `os.freemem()` (Linux's MemAvailable),
//     `availableBasis: 'os'`. `freeMemBytes` stays for older readers.
//   · Qwen's real footprint. Qwen's weights live in Metal buffers that the resident-size column (`ps -o rss=`) does
//     not count, so it read 61 MB for a model of several GB. The sampler now sums Qwen's whole process tree (the worker
//     and any child) and reads each process's physical footprint from `top`'s MEM column (the figure Activity Monitor
//     shows as Memory), falling back to `vmmap --summary` ("Physical footprint"), then to the resident size. The basis
//     is named on the reading (`memoryBasis`: 'footprint-top' | 'footprint-vmmap' | 'rss').
import { execFile as nodeExecFile } from 'node:child_process';
import { freemem, loadavg, totalmem } from 'node:os';

export const NATIVE_APPS = Object.freeze(['voice', 'senses', 'browser']);

const run = (execFile, cmd, args, timeout = 2000) => new Promise((resolve) => {
  try { execFile(cmd, args, { timeout }, (err, out) => resolve(err ? null : String(out ?? ''))); } catch { resolve(null); }
});

/** Resident bytes of one of LocAI's own processes by pid (`ps -o rss=`, kilobytes). Null when it cannot tell. */
export function residentBytesOf(pid, { execFile = nodeExecFile, platform = process.platform } = {}) {
  if (!Number.isInteger(pid) || pid <= 0 || platform === 'win32') return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile('ps', ['-o', 'rss=', '-p', String(pid)], { timeout: 2000 }, (err, out) => {
      const kb = Number(String(out ?? '').trim());
      resolve(err || !Number.isFinite(kb) || kb <= 0 ? null : kb * 1024);
    });
  });
}

/** `vm_stat` output → page size and page counts by name (free, active, inactive, speculative, wired, purgeable, ...). */
export function parseVmStat(text) {
  const t = String(text ?? '');
  const size = /page size of (\d+) bytes/.exec(t);
  const pages = {};
  for (const line of t.split('\n')) {
    const m = /^\s*(?:Pages\s+)?([A-Za-z][A-Za-z -]*?):\s+(\d+)\.?\s*$/.exec(line);
    if (m) pages[m[1].trim().toLowerCase().replace(/[^a-z]+/g, '-')] = Number(m[2]);
  }
  return size ? { pageSize: Number(size[1]), pages } : null;
}

/** Available bytes from parsed `vm_stat`: free + inactive + speculative + purgeable pages, at most `total`. */
export function availableFromVmStat(v, total = Infinity) {
  if (!v || !Number.isFinite(v.pageSize) || !Number.isFinite(v.pages?.free)) return null;
  const p = v.pages;
  const pages = (p.free ?? 0) + (p.inactive ?? 0) + (p.speculative ?? 0) + (p.purgeable ?? 0);
  return Math.min(pages * v.pageSize, total);
}

/** `ps -A -o pid=,ppid=,rss=` output → rows. */
export function parsePsTable(text) {
  return String(text ?? '').split('\n').map(l => l.trim().split(/\s+/).map(Number)).filter(r => r.length >= 3 && r.every(Number.isFinite)).map(([pid, ppid, rssKb]) => ({ pid, ppid, rssKb }));
}

/** The pid and every descendant of it, from a ps table. */
export function processTree(rows, root) {
  const out = [root];
  for (let i = 0; i < out.length && out.length < 64; i++) for (const r of rows) if (r.ppid === out[i] && !out.includes(r.pid)) out.push(r.pid);
  return out;
}

const UNIT = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 };
/** `top -l 1 -s 0 -stats pid,mem -pid N` output → the MEM column for that pid, in bytes (e.g. "2510M+"). */
export function parseTopMem(text, pid) {
  for (const line of String(text ?? '').split('\n')) {
    const m = /^\s*(\d+)\s+([\d.]+)([BKMGT])[+-]?\s*$/.exec(line);
    if (m && Number(m[1]) === pid) return Math.round(Number(m[2]) * UNIT[m[3]]);
  }
  return null;
}

/** `vmmap --summary N` output → its "Physical footprint" line, in bytes (e.g. "2.5G"). */
export function parseVmmapFootprint(text) {
  const m = /^Physical footprint:\s+([\d.]+)([BKMGT])/m.exec(String(text ?? ''));
  return m ? Math.round(Number(m[1]) * UNIT[m[2]]) : null;
}

/**
 * The memory of one of LocAI's own processes and its children: resident size summed over the tree, and on macOS the
 * physical footprint summed over the tree (`top`, else `vmmap`). `residentBytes` is the best figure: the footprint
 * where it could be read, else the resident size; `memoryBasis` says which.
 */
export async function processTreeMemory(pid, { execFile = nodeExecFile, platform = process.platform } = {}) {
  if (!Number.isInteger(pid) || pid <= 0 || platform === 'win32') return null;
  const table = parsePsTable(await run(execFile, 'ps', ['-A', '-o', 'pid=,ppid=,rss=']));
  const pids = table.some(r => r.pid === pid) ? processTree(table, pid) : [pid];
  let rssBytes = table.length ? pids.reduce((n, p) => n + (table.find(r => r.pid === p)?.rssKb ?? 0) * 1024, 0) : null;
  if (!rssBytes) rssBytes = await residentBytesOf(pid, { execFile, platform });
  let footprintBytes = null, basis = 'rss';
  if (platform === 'darwin') {
    let sum = 0, viaTop = true;
    for (const p of pids) {
      const v = parseTopMem(await run(execFile, 'top', ['-l', '1', '-s', '0', '-stats', 'pid,mem', '-pid', String(p)], 4000), p);
      if (v === null) { viaTop = false; break; }
      sum += v;
    }
    if (viaTop && sum > 0) { footprintBytes = sum; basis = 'footprint-top'; }
    else {
      sum = 0; let viaVmmap = true;
      for (const p of pids) { const v = parseVmmapFootprint(await run(execFile, 'vmmap', ['--summary', String(p)], 8000)); if (v === null) { viaVmmap = false; break; } sum += v; }
      if (viaVmmap && sum > 0) { footprintBytes = sum; basis = 'footprint-vmmap'; }
    }
  }
  if (footprintBytes === null && !rssBytes) return null;
  return { residentBytes: footprintBytes ?? rssBytes, rssBytes: rssBytes || null, footprintBytes, memoryBasis: basis, processCount: pids.length };
}

/** Available memory (see the header) and where it came from. */
export async function availableMemory({ execFile = nodeExecFile, platform = process.platform, os = { totalmem, freemem } } = {}) {
  if (platform === 'darwin') {
    const v = availableFromVmStat(parseVmStat(await run(execFile, 'vm_stat', [])), os.totalmem());
    if (v !== null) return { bytes: v, basis: 'vm_stat' };
  }
  return { bytes: os.freemem(), basis: 'os' };
}

export function createHealthSampler({ supervisor = null, qwen = null, telemetry = null, execFile = nodeExecFile, platform = process.platform, now = () => Date.now(), os = { totalmem, freemem, loadavg }, footprintCacheMs = 5000 } = {}) {
  const tel = () => { try { return typeof telemetry === 'function' ? telemetry() : telemetry; } catch { return null; } };
  // Reading a footprint runs `top` once per process; the Health tab samples every second, so a reading is reused 5 s.
  let qwenCache = null, lastQwenPid = null;
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const qwenMemory = async (pid) => {
    if (qwenCache && qwenCache.pid === pid && now() - qwenCache.at < footprintCacheMs) return qwenCache.value;
    const value = await processTreeMemory(pid, { execFile, platform }).catch(() => null);
    qwenCache = { pid, at: now(), value };
    return value;
  };

  async function sample() {
    const processes = {};
    let system = null;
    for (const app of NATIVE_APPS) {
      // launch: false — a sample never starts an app; one that isn't running is reported as not running.
      const r = supervisor ? await supervisor.invoke(app, 'system', 'resources', {}, { deadlineMs: 1500, launch: false }).catch(() => null) : null;
      const res = r?.result ?? null;
      // Corrective round 2 (Q4): an app that is busy (LocAI Voice speaking, LocAI Senses on the camera) can miss this
      // 1.5 s question. It was then reported as not running. The supervisor knows whether its process is up: a busy app
      // is running, marked `busy`, with its resident size read from the process instead.
      let st = null; try { st = supervisor?.status?.()?.apps?.[app] ?? null; } catch { st = null; }
      const up = !res && st?.state === 'ready' && Number.isInteger(st?.pid);
      const rss = up ? await residentBytesOf(st.pid, { execFile, platform }).catch(() => null) : null;
      processes[app] = { running: !!res || up, residentBytes: Number.isFinite(res?.residentBytes) ? Number(res.residentBytes) : (Number.isFinite(rss) && rss > 0 ? rss : null), ...(up ? { busy: true } : {}) };
      if (res && !system) system = res;
    }
    const q = qwen?.status ? await Promise.resolve().then(() => qwen.status()).catch(() => null) : null;
    // Q4: a status read that failed while Qwen was writing is not "off": the last process seen is used if it is still alive.
    if (Number.isInteger(q?.pid)) lastQwenPid = q.pid; else if (q) lastQwenPid = null;
    const qwenPid = Number.isInteger(q?.pid) ? q.pid : (!q && lastQwenPid && alive(lastQwenPid) ? lastQwenPid : null);
    const qm = qwenPid ? await qwenMemory(qwenPid) : null;
    processes.qwen = { running: !!qwenPid, residentBytes: qm?.residentBytes ?? null, ...(qm ? { rssBytes: qm.rssBytes, footprintBytes: qm.footprintBytes, memoryBasis: qm.memoryBasis, processCount: qm.processCount } : {}), ...(q?.state ? { state: String(q.state) } : {}) };
    processes.launcher = { running: true, residentBytes: process.memoryUsage().rss };
    const total = os.totalmem(), free = os.freemem();
    const available = await availableMemory({ execFile, platform, os });
    const ours = Object.values(processes).reduce((n, p) => n + (p.residentBytes ?? 0), 0);
    return {
      at: now(),
      memoryPressure: system?.memoryPressure ?? 'unknown', thermalState: system?.thermalState ?? 'unknown',
      lowPowerMode: typeof system?.lowPowerMode === 'boolean' ? system.lowPowerMode : null,
      totalMemBytes: total, freeMemBytes: free, availableMemBytes: available.bytes, availableBasis: available.basis, load1: os.loadavg()[0] ?? null,
      // "Everything else on this Mac": memory in use (total minus available) minus LocAI's own processes. No other app is named.
      otherBytes: Math.max(0, total - available.bytes - ours),
      processes, osBuild: system?.osBuild ?? null,
      // Honest gaps: what this sampler cannot measure, and why.
      notMeasured: { graphicsLoad: "macOS doesn't share it without admin rights." },
      ...(system ? {} : { systemSource: 'no LocAI app running: memory pressure and heat not measured' }),
    };
  }

  /** Take a sample and store it (a model turn or a check-up run). Live samples go through `sample()` and are not stored. */
  async function record({ source, refId = null, model = null, each = false, extra = {} }) {
    const s = await sample();
    // v6.8.7.4 D0: `each` keeps every reading of one run (the Desk Lab's five-second readings share a run id).
    const id = each && refId ? `${source}:${refId}:${s.at}` : `${source}:${refId ?? s.at}`;
    tel()?.putSample({ id, source, ...(refId ? { refId } : {}), ...(model ? { model } : {}), ...s, ...extra });
    return { id, ...s, ...extra };
  }

  return { sample, record };
}
