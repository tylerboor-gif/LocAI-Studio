// ── contracts/brain.ts (v6.8.5 M2) — BrainContract v1 ──
// A brain is anything that answers TAI's turns. Swapping a brain changes one adapter behind this contract; the
// session, persona, memory and telemetry around it stay the same. A brain is also a TaiResponder, so the existing
// session controller drives every brain the same way.
import type { TaiResponder } from '../responder';
import type { PersonaRendering } from './persona';

export const BRAIN_CONTRACT_VERSION = 1 as const;

export type BrainId = 'apple-intelligence' | 'qwen' | 'qwen-apple-hybrid' | 'grok-realtime' | 'gemini-live' | 'rehearsal';
/** Where the model runs. `on-device-os` = managed by macOS (Apple's model), not loaded by LocAI. */
export type BrainResidency = 'on-device-os' | 'on-device-launcher' | 'cloud' | 'none';

export interface BrainManifest {
  contract: typeof BRAIN_CONTRACT_VERSION;
  id: BrainId;
  label: string;
  version: string;
  streaming: boolean;
  /** Context window in tokens, or null when not known; `contextBasis` says how it is known. */
  contextTokens: number | null;
  contextBasis: 'runtime-reported' | 'declared' | 'verify-on-mac' | 'unknown';
  /** Native schema-constrained output (typed decisions). */
  typedOutput: boolean;
  /** Model-side tool calling. False for every v6.8.5 brain; approved retrieval stays in LocAI's own tools. */
  tools: false;
  /** Image input. False for every v6.8.5 brain (camera and image-capable brains are later work). */
  imageInput: false;
  languages: readonly string[];
  residency: BrainResidency;
  /** Which persona rendering this brain receives. */
  persona: PersonaRendering;
  /** How speech reaches the owner, for persona capability facts. */
  speech: 'apple-native' | 'xai-native' | 'google-native' | 'none';
  metering: 'not-metered' | 'metered';
}

export interface Brain extends TaiResponder { readonly manifest: BrainManifest }

/** Problems with a manifest; empty when it satisfies the v6.8.5 contract. */
export function brainManifestProblems(m: BrainManifest): string[] {
  const p: string[] = [];
  if (m.contract !== BRAIN_CONTRACT_VERSION) p.push(`contract ${m.contract} is not ${BRAIN_CONTRACT_VERSION}`);
  if (m.tools !== false) p.push('v6.8.5 brains have no model-side tools');
  if (m.imageInput !== false) p.push('v6.8.5 brains take no image input');
  if (m.contextTokens != null && (!Number.isInteger(m.contextTokens) || m.contextTokens <= 0)) p.push('contextTokens must be a positive integer or null');
  if (m.contextTokens == null && m.contextBasis !== 'unknown' && m.contextBasis !== 'verify-on-mac') p.push('an unknown context size must say so');
  if (!m.languages.length) p.push('languages must be declared');
  if (m.residency === 'cloud' && m.metering !== 'metered') p.push('a cloud brain is metered');
  return p;
}
