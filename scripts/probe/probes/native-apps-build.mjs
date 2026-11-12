// LocAI Voice, LocAI Senses and LocAI Browser build (v6.8.7.1: a module, so a failure names its app and compiler
// error lines in the receipt instead of only "EXIT_1"). Same build.mjs as `npm run tai:native-build`.
import { buildNative, APPS } from '../../tai-native/build.mjs';

const key = s => String(s).replace(/[^a-zA-Z0-9]/g, '');
export async function run(ctx, { build = buildNative } = {}) {
  ctx.event?.('buildNative started');
  const report = await build({ selfRoot: ctx.root });
  const metrics = {}, detail = {};
  if (report.toolchain) { metrics.adHocSigned = report.toolchain.signing?.identity === 'ad-hoc'; detail.swift = report.toolchain.swiftVersion; detail.sdk = report.toolchain.sdkVersion; }
  for (const app of Object.keys(APPS)) {
    const r = report.apps?.[app];
    if (!r) { metrics[`${key(app)}Built`] = false; continue; }
    metrics[`${key(app)}Built`] = !!r.built; metrics[`${key(app)}Skipped`] = !!r.skipped; metrics[`${key(app)}Ms`] = r.ms ?? 0;
    if (r.rebuildReason) detail[`${key(app)}RebuildReason`] = r.rebuildReason;
    if (!r.built) {
      detail[`${key(app)}Error`] = r.error ?? 'not built';
      if (Number.isInteger(r.compilerExit)) metrics[`${key(app)}CompilerExit`] = r.compilerExit;
      String(r.compilerOutput ?? '').split('\n').filter(l => /error:/.test(l)).slice(0, 6).forEach((l, i) => { detail[`${key(app)}CompilerError${i + 1}`] = l.trim(); });
      if (r.signing?.exit) detail[`${key(app)}Signing`] = r.signing.output;
    }
  }
  if (!report.ok) return { status: 'fail', code: report.reason && !report.apps ? 'BUILD_REFUSED' : 'BUILD_FAILED', metrics, detail: { ...detail, ...(report.reason ? { reason: report.reason } : {}) } };
  return { status: 'pass', code: 'OK', metrics };
}
