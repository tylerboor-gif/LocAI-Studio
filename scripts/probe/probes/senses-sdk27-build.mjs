import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { invokeNative } from './native-client.mjs';
import { KIT_ROOT } from '../kit.mjs';
import { freshness, outDirFor, sdkCompileFlags, currentPlatformStamp } from '../../tai-native/build.mjs';
// LocAI Senses was built from this source with LOCAI_SDK_27 on, and the RUNNING agent uses the SDK27 path: it reports
// Apple's context window (the signal that turns on TAI's Automatic AFM-first route). Runs after native-apps-build.
export async function run(ctx, deps = {}) {
  const root = deps.root ?? KIT_ROOT, platform = deps.platform ?? currentPlatformStamp();
  const sdkMajor = Number(String(platform?.sdkVersion ?? '').split('.')[0]) || 0;
  if (sdkMajor < 27) return { status: 'not-run', code: 'SDK27_NOT_SELECTED', metrics: { sdkMajor } };
  if (!(deps.flags ?? sdkCompileFlags)(platform.sdkVersion).length) return { status: 'not-run', code: 'SDK27_DISABLED_BY_ENV', metrics: { sdkMajor } };
  let stamp = null;
  try { stamp = JSON.parse((deps.readStamp ?? (() => readFileSync(join(outDirFor(root), 'senses.source-sha256'), 'utf8')))()); } catch { /* no stamp */ }
  const fresh = (deps.freshness ?? freshness)(root, 'senses', platform) === 'fresh';
  const metrics = { sdkMajor, buildFresh: fresh, sdk27FlagOn: stamp?.sdk27Enabled === true, runtimeWindowReported: false, workingProfiles: false };
  if (!fresh) return { status: 'fail', code: 'SENSES_BUILD_NOT_FRESH', metrics };
  if (!metrics.sdk27FlagOn) return { status: 'fail', code: 'SDK27_FLAG_OFF', metrics };
  const ready = await invokeNative(ctx, 'appleModel', 'availability');
  if (ready.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING', metrics };
  if (ready.body?.result?.state !== 'available') return { status: 'not-run', code: 'APPLE_MODEL_NOT_READY', metrics };
  metrics.runtimeWindowReported = typeof ready.body.result.contextTokens === 'number';
  metrics.workingProfiles = ready.body.result.workingProfiles === true;
  if (metrics.runtimeWindowReported) metrics.contextTokens = ready.body.result.contextTokens;
  return metrics.runtimeWindowReported ? { status: 'pass', code: 'SENSES_SDK27_BUILT_AND_RUNNING', metrics } : { status: 'fail', code: 'SDK27_RUNTIME_NOT_REPORTED', metrics };
}
