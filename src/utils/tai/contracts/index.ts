// ── contracts/index.ts (v6.8.5) — every swappable piece of TAI sits behind a versioned contract ──
export * from './brain';
export * from './capability';
export * from './memory';
export * from './persona';
export * from './imageSource';
import { BRAIN_CONTRACT_VERSION } from './brain';
import { CAPABILITY_CONTRACT_VERSION } from './capability';
import { MEMORY_CONTRACT_VERSION } from './memory';
import { PERSONA_CONTRACT_VERSION } from './persona';
import { IMAGE_SOURCE_CONTRACT_VERSION } from './imageSource';

/** The contract versions this build speaks. A component built for another version is refused, not adapted silently. */
export const CONTRACT_VERSIONS = Object.freeze({ brain: BRAIN_CONTRACT_VERSION, capability: CAPABILITY_CONTRACT_VERSION, memory: MEMORY_CONTRACT_VERSION, persona: PERSONA_CONTRACT_VERSION, imageSource: IMAGE_SOURCE_CONTRACT_VERSION });
