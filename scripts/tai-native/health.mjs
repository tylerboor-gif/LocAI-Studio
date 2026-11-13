// ── scripts/tai-native/health.mjs (v6.8.7.2 D10) — the one hardware sampler ──
//
// Is the Mac coping? One sample: macOS memory pressure, thermal state and low-power mode (from a running native app's
// broker `system.resources`), resident memory of LocAI's own processes (LocAI Voice, LocAI Senses, LocAI Browser,
// Qwen's worker by its own child pid, the launcher), and system totals from Node's `os`. Never `sudo`, never a list of
// other apps, never a background timer: a sample is taken when asked (a turn, a check-up run, the Health tab while it
// is visible). Only turn and evaluation samples are stored; live ones are not.
import { execFile as nodeExecFile } from 'node:child_process';
import { freemem, loadavg, totalmem } from 'node:os';

export const NATIVE_APPS = Object.freeze(['voice', 'senses', 'browser']);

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

export function createHealthSampler({ supervisor = null, qwen = null, telemetry = null, execFile = nodeExecFile, platform = process.platform, now = () => Date.now(), os = { totalmem, freemem, loadavg } } = {}) {
  const tel = () => { try { return typeof telemetry === 'function' ? telemetry() : telemetry; } catch { return null; } };

  async function sample() {
    const processes = {};
    let system = null;
    for (const app of NATIVE_APPS) {
      // launch: false — a sample never starts an app; one that isn't running is reported as not running.
      const r = supervisor ? await supervisor.invoke(app, 'system', 'resources', {}, { deadlineMs: 1500, launch: false }).catch(() => null) : null;
      const res = r?.result ?? null;
      processes[app] = { running: !!res, residentBytes: Number.isFinite(res?.residentBytes) ? Number(res.residentBytes) : null };
      if (res && !system) system = res;
    }
    const q = qwen?.status ? await Promise.resolve(qwen.status()).catch(() => null) : null;
    const qwenPid = Number.isInteger(q?.pid) ? q.pid : null;
    processes.qwen = { running: !!qwenPid, residentBytes: qwenPid ? await residentBytesOf(qwenPid, { execFile, platform }) : null, ...(q?.state ? { state: String(q.state) } : {}) };
    processes.launcher = { running: true, residentBytes: process.memoryUsage().rss };
    const total = os.totalmem(), free = os.freemem();
    const ours = Object.values(processes).reduce((n, p) => n + (p.residentBytes ?? 0), 0);
    return {
      at: now(),
      memoryPressure: system?.memoryPressure ?? 'unknown', thermalState: system?.thermalState ?? 'unknown',
      lowPowerMode: typeof system?.lowPowerMode === 'boolean' ? system.lowPowerMode : null,
      totalMemBytes: total, freeMemBytes: free, load1: os.loadavg()[0] ?? null,
      // "Everything else on this Mac": used memory minus LocAI's own processes. No other app is named.
      otherBytes: Math.max(0, total - free - ours),
      processes, osBuild: system?.osBuild ?? null,
      // Honest gaps: what this sampler cannot measure, and why.
      notMeasured: { graphicsLoad: "macOS doesn't share it without admin rights." },
      ...(system ? {} : { systemSource: 'no LocAI app running: memory pressure and heat not measured' }),
    };
  }

  /** Take a sample and store it (a model turn or a check-up run). Live samples go through `sample()` and are not stored. */
  async function record({ source, refId = null, model = null }) {
    const s = await sample();
    const id = `${source}:${refId ?? s.at}`;
    tel()?.putSample({ id, source, ...(refId ? { refId } : {}), ...(model ? { model } : {}), ...s });
    return { id, ...s };
  }

  return { sample, record };
}
