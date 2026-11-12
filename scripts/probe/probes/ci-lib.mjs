// v6.8.7.1 ci stage — run one command for a probe, keep its output in memory (and in the local log folder), and turn
// a failure into receipt detail: the first error line, the last line before it stopped, exit code, timeout. Strings
// are scrubbed again by the kit (receipt.mjs sanitizeDetail); nothing here is trusted to be clean.
import { spawn } from 'node:child_process';

/** Run `cmd args` in `cwd`. Resolves { code, output, timedOut, ms }. `onLine` sees each line as it arrives. */
export function runCommand(cmd, args, { cwd, timeoutMs = 600000, env = process.env, onLine = () => {}, spawnImpl = spawn } = {}) {
  return new Promise(resolve => {
    const t0 = Date.now();
    let output = '', partial = '', timedOut = false;
    let child;
    try { child = spawnImpl(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { resolve({ code: -1, output: String(e?.message ?? e), timedOut: false, ms: 0 }); return; }
    const take = chunk => {
      const s = String(chunk); output = (output + s).slice(-2_000_000);
      const lines = (partial + s).split('\n'); partial = lines.pop() ?? '';
      for (const l of lines) if (l.trim()) onLine(l.trim());
    };
    child.stdout?.on('data', take); child.stderr?.on('data', take);
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000).unref?.(); }, timeoutMs);
    child.on('error', e => { clearTimeout(timer); resolve({ code: -1, output: output + String(e?.message ?? e), timedOut, ms: Date.now() - t0 }); });
    child.on('close', code => { clearTimeout(timer); resolve({ code: Number.isInteger(code) ? code : -1, output, timedOut, ms: Date.now() - t0 }); });
  });
}

const nonEmpty = output => String(output ?? '').split('\n').map(l => l.trim()).filter(Boolean);
export const firstError = output => nonEmpty(output).find(l => /\berror\b[:\s]|^FAIL\b|AssertionError|^Error:|^not ok\b|✗|ERR!/i.test(l)) ?? null;
export const lastLine = output => nonEmpty(output).pop() ?? null;

/** TypeScript `file(line,col): error TSnnnn: message` lines → [{ file, line, code, message }]. */
export function tscErrors(output) {
  const out = [];
  for (const l of nonEmpty(output)) {
    const m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l);
    if (m) out.push({ file: m[1], line: Number(m[2]), code: m[4], message: m[5] });
  }
  return out;
}

/** Detail for a failed command: first error, last line, exit code, and whether it timed out. */
export function commandDetail(r, extra = {}) {
  return { ...(firstError(r.output) ? { firstError: firstError(r.output) } : {}), ...(lastLine(r.output) ? { lastLine: lastLine(r.output) } : {}), exitCode: r.code, timedOut: r.timedOut, ...extra };
}
