// v6.8.7.2 Gate 2 (D5): the LocAIEvals package (scripts/tai-native/evals) compiles with its tests against this Mac's
// SDK. `canImport(Evaluations)` says whether Apple's Evaluations framework was visible to the compiler. Compiler error
// lines are the failure detail (paths inside the repository only).
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chooseDeveloperDir, swiftEnv } from '../../tai-native/toolchain.mjs';
export async function run(ctx, { chooseToolchain = chooseDeveloperDir } = {}) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  const pkg = join(ctx.root ?? process.cwd(), 'scripts', 'tai-native', 'evals');
  const t0 = Date.now();
  // The same toolchain the launcher uses for check-ups: an installed Xcode when xcode-select points at the Command Line Tools.
  const tc = chooseToolchain();
  // Grid modernization (2026-11-17, Ty's instruction): the package's tests need full Xcode (Swift Testing's macros and
  // Apple's Evaluations framework); the Command Line Tools have neither. On a Mac with only the Command Line Tools (the
  // sandbox VM) this step is NOT RUN, never a pass or a fail, the way Swift-only tests are without Swift. It counts on
  // Ty's Mac, which has Xcode: the `ci` stage here and the check-up probe (onit-b-checkup).
  // v6.8.8.4 A6 (item 10): on that machine the step is NOT APPLICABLE (by design), not "not run" (left undone).
  if (tc.basis === 'command-line-tools-only') return { status: 'not-applicable', code: 'NEEDS_FULL_XCODE', metrics: { ms: Date.now() - t0, toolchainBasis: tc.basis, xcodeUsed: false }, detail: { why: "needs full Xcode; runs in Ty's check-up probe" } };
  const r = await new Promise((resolve) => execFile('swift', ['build', '--build-tests', '--package-path', pkg], { timeout: 840_000, maxBuffer: 16 * 1024 * 1024, env: swiftEnv() }, (err, stdout, stderr) => resolve({ err, out: `${stdout}\n${stderr}` })));
  const ms = Date.now() - t0;
  const toolchain = { toolchainBasis: tc.basis, xcodeUsed: !!tc.developerDir || tc.basis === 'xcode-selected' };
  if (r.err?.code === 'ENOENT') return { status: 'fail', code: 'TOOLCHAIN_MISSING', metrics: { ms, ...toolchain } };
  const evaluations = /LOCAI_EVALUATIONS_IMPORTED/.test(r.out);
  if (r.err) {
    const lines = r.out.split('\n').filter(l => /error:/.test(l)).slice(0, 12).map(l => l.replace(pkg, '<evals>').trim().slice(0, 300));
    return { status: 'fail', code: r.err.killed ? 'BUILD_TIMEOUT' : 'BUILD_FAILED', metrics: { ms, ...toolchain }, detail: Object.fromEntries(lines.map((l, i) => [`compilerError${i + 1}`, l])) };
  }
  // Which engine a check-up will use, asked of the built package (a cached build doesn't repeat the compiler's warning).
  const dir = mkdtempSync(join(tmpdir(), 'locai-engine-')), out = join(dir, 'engine.txt');
  const t = await new Promise((resolve) => execFile('swift', ['test', '--package-path', pkg, '--filter', 'LocAIEvalsTests.engineCheck'], { timeout: 840_000, maxBuffer: 16 * 1024 * 1024, env: swiftEnv({ LOCAI_EVALS_ENGINE_OUT: out }) }, (err) => resolve({ err })));
  let engine = '(not reported)';
  try { engine = readFileSync(out, 'utf8').trim().slice(0, 80); } catch { /* reported below */ }
  rmSync(dir, { recursive: true, force: true });
  const metrics = { ms, evaluationsImported: engine === 'apple-evaluations' || evaluations, engineIsAppleEvaluations: engine === 'apple-evaluations', ...toolchain };
  if (engine !== 'apple-evaluations') return { status: 'fail', code: t.err && engine === '(not reported)' ? 'ENGINE_CHECK_FAILED' : 'FRAMEWORK_NOT_USED', metrics, detail: { engine } };
  return { status: 'pass', code: 'BUILT', metrics };
}
