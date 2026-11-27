// ── contracts/persona.ts (v6.8.5 M2) — PersonaContract v1 ──
// One master persona for TIA, rendered three ways for different brains. The spec itself lives only in
// src/utils/tai/persona.ts; this file holds its shape.
import type { CapabilityFact } from './capability';
import type { BrainManifest } from './brain';

export const PERSONA_CONTRACT_VERSION = 1 as const;

/** full: Qwen, Gemini, Grok text · compact: Apple's model (small context) · realtime-voice: spoken realtime brains. */
export type PersonaRendering = 'full' | 'compact' | 'realtime-voice';

export interface PersonaSpec {
  contract: typeof PERSONA_CONTRACT_VERSION;
  id: 'tai';
  version: number;
  identity: string;
  personality: string;
  truthfulness: string;
  conversation: string;
  spokenStyle: string;
  /** Mandatory LocAI boundaries. Said once, last, after the owner overlay, so the overlay can never override them. */
  boundaries: string;
  /** Short form of the boundaries for the compact rendering. */
  compactBoundaries: string;
}

export interface PersonaInputs {
  brain: Pick<BrainManifest, 'id' | 'residency' | 'speech' | 'label'> & { /** v6.8.8.2 B10: the deep seat's private cloud says it runs through fm serve */ version?: string };
  /** The owner's style overlay (behaviorPrefs). Style only; it never adds authority. */
  behaviorText?: string;
  /** Facts from live capability manifests; only usable capabilities are passed. */
  capabilities?: readonly CapabilityFact[];
}

export interface RenderedPersona {
  personaVersion: number;
  rendering: PersonaRendering;
  brain: string;
  text: string;
  chars: number;
  /** Stable hash of the exact text sent, for receipts and telemetry. */
  hash: string;
}
