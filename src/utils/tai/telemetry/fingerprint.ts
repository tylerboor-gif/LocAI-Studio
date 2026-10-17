// ── telemetry/fingerprint.ts (v6.8.5 M4) — the environment every record and benchmark run points at ──
// Read from what is already running; nothing is launched to fill it in. Unknown stays "Unknown".
import { APP_VERSION } from '../../../types';
import { nativeInvoke, nativeStatus } from '../nativeClient';
import { BRAIN_MANIFESTS } from '../brains/manifests';
import { putFingerprint, telemetryEnvironment } from './client';
import type { EnvironmentFingerprint } from './types';

export async function buildFingerprint(): Promise<EnvironmentFingerprint> {
  const status = await nativeStatus().catch(() => null);
  const running = (a: 'voice' | 'senses') => status?.apps[a]?.state === 'ready';
  const env = await telemetryEnvironment().catch(() => null);
  const res = running('senses') ? await nativeInvoke<Record<string, unknown>>('senses', 'system', 'resources', {}, { deadlineMs: 3000, trace: false }).catch(() => null)
    : running('voice') ? await nativeInvoke<Record<string, unknown>>('voice', 'system', 'resources', {}, { deadlineMs: 3000, trace: false }).catch(() => null) : null;
  const apple = running('senses') ? await nativeInvoke<{ state: string }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 5000, trace: false }).catch(() => null) : null;
  const os = status?.apps.senses.hello?.os ?? status?.apps.voice.hello?.os ?? null;
  const tool = (status?.lastBuild as unknown as { toolchain?: { swiftVersion?: string; sdkVersion?: string } } | null)?.toolchain;
  return {
    schema: 'locai-env-fingerprint/1',
    macOS: { version: os?.version ?? 'Unknown', build: os?.build ?? 'Unknown' },
    appleIntelligence: { state: apple?.result.state ?? 'not-checked', modelReadiness: status?.apps.senses.manifest?.find(m => m.id === 'appleModel')?.readiness ?? 'Unknown' },
    hardware: { model: String(res?.result.hardwareModel ?? 'Unknown'), memoryBytes: typeof res?.result.physicalMemoryBytes === 'number' ? res.result.physicalMemoryBytes : env?.totalMemBytes ?? null },
    locai: { version: APP_VERSION, commit: env?.locaiCommit ?? 'Unknown' },
    broker: { voiceBuild: status?.apps.voice.hello?.build?.id ?? 'Unknown', sensesBuild: status?.apps.senses.hello?.build?.id ?? 'Unknown', swift: tool?.swiftVersion ?? 'Unknown', sdk: tool?.sdkVersion ?? 'Unknown' },
    qwen: { modelId: 'mlx-community/Qwen3.5-4B-MLX-4bit', quantization: BRAIN_MANIFESTS.qwen.version.endsWith('4bit') ? 'MLX 4-bit' : 'Unknown' },
    runtime: { thermalState: String(res?.result.thermalState ?? 'Unknown'), lowPowerMode: typeof res?.result.lowPowerMode === 'boolean' ? res.result.lowPowerMode : null },
  };
}

let cached: { at: number; id: string; fingerprint: EnvironmentFingerprint } | null = null;
/** Store the fingerprint (idempotent by content) and return its id; refreshed at most every 10 minutes. */
export async function currentFingerprintId(force = false): Promise<{ id: string; fingerprint: EnvironmentFingerprint } | null> {
  if (cached && !force && Date.now() - cached.at < 600000) return cached;
  try { const fingerprint = await buildFingerprint(); const { id } = await putFingerprint(fingerprint); cached = { at: Date.now(), id, fingerprint }; return cached; }
  catch { return null; }
}
export const resetFingerprintCacheForTests = () => { cached = null; };
