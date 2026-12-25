// ── brains/manifests.ts (v6.8.5 M2) — one manifest per brain behind BrainContract v1 ──
// The selector's modes map onto these brains. Apple Intelligence brains are added in M3; their context size is a
// Mac VERIFY item, so it is declared unknown until measured.
import { BRAIN_CONTRACT_VERSION, type BrainId, type BrainManifest } from '../contracts';
import type { TaiSessionMode } from '../sessionProtocol';

const base = { contract: BRAIN_CONTRACT_VERSION, tools: false, imageInput: false } as const;

export const BRAIN_MANIFESTS: Readonly<Record<BrainId, BrainManifest>> = Object.freeze({
  qwen: { ...base, id: 'qwen', label: 'Qwen3.5-4B (local, MLX 4-bit)', version: 'qwen3.5-4b-mlx-4bit', streaming: true, contextTokens: 16384, contextBasis: 'runtime-reported', typedOutput: false, languages: ['en'], residency: 'on-device-launcher', persona: 'full', speech: 'apple-native', metering: 'not-metered' },
  'apple-intelligence': { ...base, id: 'apple-intelligence', label: "Apple Intelligence (Apple's on-device model)", version: 'macos-build', streaming: true, contextTokens: null, contextBasis: 'verify-on-mac', typedOutput: true, languages: ['en'], residency: 'on-device-os', persona: 'compact', speech: 'apple-native', metering: 'not-metered' },
  'qwen-apple-hybrid': { ...base, id: 'qwen-apple-hybrid', label: 'Qwen + Apple Intelligence', version: 'hybrid-1', streaming: true, contextTokens: 16384, contextBasis: 'runtime-reported', typedOutput: true, languages: ['en'], residency: 'on-device-launcher', persona: 'full', speech: 'apple-native', metering: 'not-metered' },
  'grok-realtime': { ...base, id: 'grok-realtime', label: 'Grok Realtime voice (xAI)', version: 'xai-realtime', streaming: true, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'cloud', persona: 'realtime-voice', speech: 'xai-native', metering: 'metered' },
  'gemini-live': { ...base, id: 'gemini-live', label: 'Gemini Live (Google)', version: 'gemini-3.8-live', streaming: true, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'cloud', persona: 'realtime-voice', speech: 'google-native', metering: 'metered' },
  'openai-live': { ...base, id: 'openai-live', label: 'GPT Live (OpenAI)', version: 'gpt-live-1.2', streaming: true, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'cloud', persona: 'realtime-voice', speech: 'openai-native', metering: 'metered' },
  /* v6.8.6 Gate B — the two Shortcuts cloud lanes. Not streamed and not typed; context size unknown (Shortcuts reports
     none). Apple Cloud is an escalation target inside the local modes, never a selection or the default; MacGPT is a
     selectable brain that is never chosen automatically. Both are $0 to LocAI with a daily limit LocAI cannot see. */
  'apple-cloud': { ...base, id: 'apple-cloud', label: 'Apple Cloud (Private Cloud Compute via Shortcuts)', version: 'shortcut:TAI Cloud', streaming: false, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'apple-cloud', persona: 'full', speech: 'apple-native', metering: 'free-daily-limit' },
  macgpt: { ...base, id: 'macgpt', label: 'MacGPT', version: 'shortcut:TAI ChatGPT', streaming: false, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'third-party-cloud-via-apple', persona: 'full', speech: 'apple-native', metering: 'free-daily-limit' },
  rehearsal: { ...base, id: 'rehearsal', label: 'Rehearsal (fixture dialogue)', version: 'fixture', streaming: false, contextTokens: null, contextBasis: 'unknown', typedOutput: false, languages: ['en'], residency: 'none', persona: 'full', speech: 'none', metering: 'not-metered' },
});

/** The brain behind a session mode (text-only Qwen speaks no audio). */
export function brainForMode(mode: TaiSessionMode): BrainManifest {
  if (mode === 'qwen-text') return { ...BRAIN_MANIFESTS.qwen, speech: 'none' };
  if (mode === 'qwen-local') return BRAIN_MANIFESTS.qwen;
  if (mode === 'xai-realtime') return BRAIN_MANIFESTS['grok-realtime'];
  if (mode === 'gemini-live-free' || mode === 'gemini-live-paid') return BRAIN_MANIFESTS['gemini-live'];
  if (mode === 'openai-live') return BRAIN_MANIFESTS['openai-live'];
  if ((mode as string) === 'apple-intelligence') return BRAIN_MANIFESTS['apple-intelligence'];
  if ((mode as string) === 'qwen-apple') return BRAIN_MANIFESTS['qwen-apple-hybrid'];
  if (mode === 'macgpt') return BRAIN_MANIFESTS.macgpt;
  return BRAIN_MANIFESTS.rehearsal;
}

/** v6.8.6 — MacGPT's secondary line in the model selector. */
export const MACGPT_SUBTITLE = 'ChatGPT via Apple Intelligence';

/** Apple's compaction assist (hybrid mode): data only, so the instruction registry can show it without importing the brain. */
export const APPLE_COMPACTION_INSTRUCTIONS = 'You summarize conversations faithfully and briefly. No commentary.';

/** v6.8.8.2 Gate B: the private cloud in the deep seat, through macOS's own fm serve (streamed; Gate A measured it). */
export const PCC_DEEP_MANIFEST: BrainManifest = Object.freeze({ ...BRAIN_MANIFESTS['apple-cloud'], label: "Apple's Private Cloud Compute (through fm serve on this Mac)", version: 'fm-serve', streaming: true });
