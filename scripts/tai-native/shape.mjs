// ── scripts/tai-native/shape.mjs (v6.8.8.1 Gate A) — the launcher's side of LocAI Shape, SHARP's one-shot runner ──
//
// One scan at a time. For each: the job goes into the exchange directory as a 0600 file (never in arguments), LocAI
// Shape is started, its one JSON line is read, and it is gone (its ~5 GB with it). A cancel kills the process; whatever
// it left (`.partial` or a finished file) is removed, so a cancelled scan keeps nothing. A process that ends without
// its line (the system stopped it, usually for memory) is reported as such. The .ply goes to .locai/tai/scans/ (0700
// folder, 0600 files); only its name is returned.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHARP_MODEL, SHARP_SETUP_COMMAND, scansDirFor, sharpCacheFor, sharpModelKey, sharpModelState, sharpPackageFor } from './sharp-model.mjs';

/** A first scan compiles the model (Ty measured 34 s wall); this bounds a stuck one. */
export const SHAPE_TIMEOUT_MS = 180000;
/** Ty's measured run used -d 0.5 (1,179,648 → 589,824 Gaussians). Gate C sets the decimation from the probe. */
export const SHAPE_DEFAULT_DECIMATE = 0.5;
const OUT_LIMIT = 64 * 1024;
/** A scan file's name, as the launcher writes it and as the stage asks for it. */
export const SCAN_FILE = /^scan-[0-9a-f]{16}\.ply$/;

/** The words for each way a scan can end without a file (Gate C shows them in TIA Activity). */
export const SHAPE_REASONS = Object.freeze({
  'no-model': `SHARP's model is not installed. Run ${SHARP_SETUP_COMMAND} in the LocAI folder.`,
  busy: 'Another scan is running.',
  cancelled: 'The scan was cancelled.',
  stopped: 'The scan was stopped before it finished, most likely because the Mac ran out of memory.',
  'timed-out': 'The scan took too long and was stopped.',
  'runner-failed': 'The scanner failed.',
});

export function createShapeRunner({ selfRoot, exchangeDir, exePath, ensureBuilt = async () => {}, spawnImpl = spawn, model = SHARP_MODEL, timeoutMs = SHAPE_TIMEOUT_MS, now = () => Date.now(), modelState = () => sharpModelState(selfRoot, model) } = {}) {
  let running = null;   // { child, id, out, cancelled }

  function status() {
    const m = modelState();
    // v6.8.8.1 C4: `compiled`: the compiled model is cached, so this scan skips the one-time compile ("about 15 seconds");
    // without it the first scan after the setup command compiles first ("up to a minute").
    const compiled = m.installed && existsSync(join(sharpCacheFor(selfRoot), `sharp-${sharpModelKey(model)}.mlmodelc`));
    return { running: !!running, compiled, model: { installed: m.installed, reason: m.reason, revision: model.revision }, setupCommand: SHARP_SETUP_COMMAND, ...(m.installed ? {} : { message: SHAPE_REASONS['no-model'] }) };
  }

  /** Runs SHARP once. `picture` (and `mask`) are paths the caller owns and deletes. Resolves, never rejects. */
  async function scan({ picture, mask = null, background = null, focalPx = null, decimate = SHAPE_DEFAULT_DECIMATE, computeUnits = 'all' } = {}) {
    if (running) return { ok: false, code: 'busy', message: SHAPE_REASONS.busy };
    if (!modelState().installed) return { ok: false, code: 'no-model', message: SHAPE_REASONS['no-model'] };
    const id = randomBytes(8).toString('hex'), scans = scansDirFor(selfRoot), out = join(scans, `scan-${id}.ply`);
    running = { child: null, id, out, cancelled: false };
    const started = now();
    let job = null;
    try {
      await ensureBuilt();
      if (running.cancelled) return { ok: false, code: 'cancelled', message: SHAPE_REASONS.cancelled };
      mkdirSync(scans, { recursive: true, mode: 0o700 }); chmodSync(scans, 0o700);
      job = join(await exchangeDir(), `shape-job-${id}.json`);
      writeFileSync(job, JSON.stringify({ picture, mask, background, focalPx, decimate, computeUnits, model: sharpPackageFor(selfRoot, model), cache: sharpCacheFor(selfRoot), modelKey: sharpModelKey(model), out, lock: join(scans, '.lock') }), { mode: 0o600 });
      const r = await new Promise((resolve) => {
        const child = spawnImpl(exePath(), ['--job', job], { stdio: ['ignore', 'pipe', 'pipe'] });
        running.child = child;
        let stdout = '', stderr = '', timedOut = false;
        const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
        child.stdout?.on('data', (d) => { if (stdout.length < OUT_LIMIT) stdout += d; });
        child.stderr?.on('data', (d) => { if (stderr.length < OUT_LIMIT) stderr += d; });
        child.on('error', (e) => { clearTimeout(timer); resolve({ code: null, signal: null, stdout, stderr: String(e?.message ?? e), timedOut, spawnFailed: true }); });
        child.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, stdout, stderr, timedOut }); });
      });
      const wallMs = now() - started;
      const line = r.stdout.trim().split('\n').filter(Boolean).at(-1);
      let said = null;
      try { said = line ? JSON.parse(line) : null; } catch { said = null; }
      if (running.cancelled) return { ok: false, code: 'cancelled', message: SHAPE_REASONS.cancelled, wallMs };
      if (r.timedOut) return { ok: false, code: 'timed-out', message: SHAPE_REASONS['timed-out'], wallMs };
      if (r.spawnFailed) return { ok: false, code: 'runner-failed', message: `${SHAPE_REASONS['runner-failed']} ${r.stderr}`.trim(), wallMs };
      if (!said) return { ok: false, code: r.signal ? 'stopped' : 'runner-failed', message: r.signal ? SHAPE_REASONS.stopped : SHAPE_REASONS['runner-failed'], signal: r.signal ?? null, exitCode: r.code, wallMs };
      if (said.ok !== true) return { ok: false, code: String(said.code ?? 'runner-failed'), message: SHAPE_REASONS[said.code] ?? String(said.message ?? SHAPE_REASONS['runner-failed']), wallMs, peakFootprintBytes: said.peakFootprintBytes ?? null };
      if (!existsSync(out)) return { ok: false, code: 'runner-failed', message: 'The scanner said it finished, but no file was there.', wallMs };
      const { ok: _ok, wallMs: runnerWallMs, ...facts } = said;
      return { ok: true, file: `scan-${id}.ply`, ...facts, bytes: statSync(out).size, runnerWallMs, wallMs };
    } catch (e) {
      return { ok: false, code: 'runner-failed', message: `${SHAPE_REASONS['runner-failed']} ${String(e?.message ?? e)}`.trim(), wallMs: now() - started };
    } finally {
      if (job) rmSync(job, { force: true });
      rmSync(`${out}.partial`, { force: true });
      if (running?.cancelled) rmSync(out, { force: true });
      running = null;
    }
  }

  /** Stops the running scan, if any. The scan then resolves `cancelled` and keeps no file. */
  function cancel() {
    if (!running) return { cancelled: false };
    running.cancelled = true;
    try { running.child?.kill('SIGKILL'); } catch { /* already gone */ }
    return { cancelled: true };
  }

  /** v6.8.8.1 C5: the Desk Lab stopped. A running scan is cancelled and every scratch scan is deleted; a kept one was
   *  already moved into its object's folder (objects.mjs). Returns how many files went. */
  function clearScratch() {
    cancel();
    let removed = 0;
    const scans = scansDirFor(selfRoot);
    try { for (const f of readdirSync(scans)) if (SCAN_FILE.test(f) || /^scan-[0-9a-f]{16}\.ply\.partial$/.test(f)) { rmSync(join(scans, f), { force: true }); removed++; } } catch { /* no folder yet */ }
    return { removed };
  }
  /** The path of one scratch scan by its name, or null (only `scan-<16 hex>.ply`, only in `.locai/tai/scans/`). */
  const scratchPath = (name) => (typeof name === 'string' && SCAN_FILE.test(name) ? join(scansDirFor(selfRoot), name) : null);

  return { status, scan, cancel, clearScratch, scratchPath, isRunning: () => !!running };
}
