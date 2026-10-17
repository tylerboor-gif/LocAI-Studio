// ── contracts/capability.ts (v6.8.5 M2) — CapabilityContract v1 ──
// A capability is one native broker module (or a LocAI-side ability) as TAI may use it. Its manifest comes live
// from the broker; LocAI sees capabilities, never OS versions. A capability is usable only when it is ready, the
// macOS permission (if any) is granted AND LocAI's consent ledger allows it now. Only usable capabilities become
// persona facts, so TAI never implies he can use something he cannot.
import type { NativeModuleManifest } from '../nativeClient';

export const CAPABILITY_CONTRACT_VERSION = 1 as const;

export interface CapabilityState {
  contract: typeof CAPABILITY_CONTRACT_VERSION;
  id: string;
  app: 'voice' | 'senses' | 'launcher';
  version: string;
  readiness: string;
  /** macOS permission as the app reports it, or 'not-required'. */
  permission: string;
  /** LocAI consent ledger decision (M6): a macOS permission is not consent. */
  consent: 'allowed' | 'not-armed' | 'denied' | 'not-required';
  /** Policy refusal that no consent can lift (for example the v6.8.5 camera policy). */
  policyBlocked?: string;
}

export interface CapabilityFact { id: string; sentence: string }

export const capabilityUsable = (c: CapabilityState) =>
  c.readiness === 'ready' && !c.policyBlocked && (c.permission === 'granted' || c.permission === 'not-required') && (c.consent === 'allowed' || c.consent === 'not-required');

/** Normalise a broker module manifest into a capability state (consent supplied by the caller's ledger). */
export function capabilityFromManifest(app: CapabilityState['app'], m: NativeModuleManifest, consent: CapabilityState['consent'] = 'not-required', policyBlocked?: string): CapabilityState {
  const perm = typeof m.permission === 'string' ? m.permission : m.permission && typeof m.permission === 'object' ? String(Object.values(m.permission as Record<string, unknown>)[0] ?? 'Unknown') : 'not-required';
  return { contract: CAPABILITY_CONTRACT_VERSION, id: m.id, app, version: m.version, readiness: m.readiness, permission: perm, consent, ...(policyBlocked ? { policyBlocked } : {}) };
}

/** Plain sentences for persona capability facts. Unlisted ids never become facts. */
export const CAPABILITY_SENTENCES: Readonly<Record<string, string>> = {
  'calendar-read': 'You can read the owner\'s upcoming calendar events on this Mac when asked.',
  'calendar-create': 'You can propose a calendar event; it is created only after the owner confirms a preview.',
  'vision-text': 'You can read text in an image the owner gives you or a screen capture the owner takes, on this Mac.',
  'spotlight': 'You can search file names and details in folders the owner chose, on this Mac.',
  'language': 'You can recognise languages and names in text on this Mac.',
};

export function capabilityFacts(states: readonly CapabilityState[]): CapabilityFact[] {
  return states.filter(capabilityUsable).filter(s => CAPABILITY_SENTENCES[s.id]).map(s => ({ id: s.id, sentence: CAPABILITY_SENTENCES[s.id] }));
}
