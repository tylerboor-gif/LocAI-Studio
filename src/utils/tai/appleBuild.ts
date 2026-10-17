// ── appleBuild.ts (v6.8.5 M8) — the macOS build Apple's on-device model runs on, as LocAI Senses reports it ──
// Apple exposes no separate model version, so the build is the model identity for Governor auditions, benchmarks and
// regrade marks. A read only: it starts LocAI Senses if needed (Apple's model runs there) and never decides anything.
import { nativeCapabilities, nativeEnsure } from './nativeClient';

/** "unknown" when LocAI Senses cannot answer. */
export async function currentAppleBuild(): Promise<string> {
  await nativeEnsure('senses').catch(() => null);
  const caps = await nativeCapabilities(false).catch(() => null);
  const v = (caps?.apps.senses?.modules?.find(m => m.id === 'appleModel') as { model?: { version?: string } } | undefined)?.model?.version;
  return typeof v === 'string' && v.startsWith('macos-') ? v.slice(6) : 'unknown';
}
