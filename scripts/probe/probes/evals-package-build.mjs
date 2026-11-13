// v6.8.7.2 Gate 2 (D5): the LocAIEvals package (scripts/tai-native/evals) compiles with its tests against this Mac's
// SDK. `canImport(Evaluations)` says whether Apple's Evaluations framework was visible to the compiler. Compiler error
// lines are the failure detail (paths inside the repository only).
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { chooseDeveloperDir, swiftEnv } from '../../tai-native/toolchain.mjs';
export async function run(ctx) {
  if (ctx.platform !== 'darwin') return { status: 'not-run', code: 'PLATFORM' };
  const pkg = join(ctx.root ?? process.cwd(), 'scripts', 'tai-native', 'evals');
  const t0 = Date.now();
  // The same toolchain the launcher uses for check-ups: an installed Xcode when xcode-select points at the Command Line Tools.
  const tc = chooseDeveloperDir();
  const r = await new Promise((resolve) => execFile('swift', ['build', '--build-tests', '--package-path', pkg], { timeout: 840_000, maxBuffer: 16 * 1024 * 1024, env: swiftEnv() }, (err, stdout, stderr) => resolve({ err, out: `${stdout}\n${stderr}` })));
  const ms = Date.now() - t0;
  const toolchain = { toolchainBasis: tc.basis, xcodeUsed: !!tc.developerDir || tc.basis === 'xcode-selected' };
  if (r.err?.code === 'ENOENT') return { status: 'fail', code: 'TOOLCHAIN_MISSING', metrics: { ms, ...toolchain } };
  const evaluations = /LOCAI_EVALUATIONS_IMPORTED/.test(r.out);
  if (r.err) {
    const lines = r.out.split('\n').filter(l => /error:/.test(l)).slice(0, 12).map(l => l.replace(pkg, '<evals>').trim().slice(0, 300));
    return { status: 'fail', code: r.err.killed ? 'BUILD_TIMEOUT' : 'BUILD_FAILED', metrics: { ms, ...toolchain }, detail: Object.fromEntries(lines.map((l, i) => [`compilerError${i + 1}`, l])) };
  }
  return { status: 'pass', code: 'BUILT', metrics: { ms, evaluationsImported: evaluations, ...toolchain } };
}
