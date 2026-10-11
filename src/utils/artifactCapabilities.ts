// ── artifactCapabilities.ts (v6.6.6.6 Gate M) — FUTURE-FACING SUBSTRATE ONLY ──
//
// No new artifact authority and NO host-mediated model/tool invocation in this
// build. This module only makes the capability space explicit and the denials
// structured, so the future "front desk phone" bridge has a stable shape.
//
// Three DISTINCT classes (M1):
//   enabled                 implemented by the host today (state.read/state.write)
//   reserved-unimplemented  a known namespaced future capability (model.invoke,
//                           tool.invoke, file.read). A manifest MAY declare it —
//                           declaration never activates it; the host denies it.
//   unknown                 anything else. Denied.
// An ENABLED capability is still denied when the artifact did not declare it.

export const ENABLED_CAPABILITIES = ['state.read', 'state.write'] as const;
/* v6.6.6.8 AR2 — activated under host authority: HOST-MEDIATED, not reserved.
   They exist only on the Runtime II bridge (window.locai) with owner permission. */
export const HOST_MEDIATED_CAPABILITIES = ['model.invoke', 'tool.invoke', 'file.read'] as const;
/** Nothing is reserved-unimplemented in v6.6.6.8; the class stays for future namespaces. */
export const RESERVED_CAPABILITIES = [] as const;
export type EnabledCapability = typeof ENABLED_CAPABILITIES[number];
export type ReservedCapability = typeof HOST_MEDIATED_CAPABILITIES[number];
/** What a manifest may DECLARE. Declaring is not being granted. */
export type DeclarableCapability = EnabledCapability | ReservedCapability;
export type CapabilityClass = 'enabled' | 'host-mediated' | 'reserved-unimplemented' | 'unknown';

export const CAPABILITY_REGISTRY: Record<DeclarableCapability, { class: Exclude<CapabilityClass, 'unknown'>; namespace: string; description: string }> = {
  'state.read': { class: 'enabled', namespace: 'state', description: 'Read this revision\'s persisted state.' },
  'state.write': { class: 'enabled', namespace: 'state', description: 'Persist JSON state for this revision (64 KB).' },
  'model.invoke': { class: 'host-mediated', namespace: 'model', description: 'Ask a model through the host (Runtime II; owner permission + spend policy).' },
  'tool.invoke': { class: 'host-mediated', namespace: 'tool', description: 'Call an approved read-only host tool (Runtime II; web.search).' },
  'file.read': { class: 'host-mediated', namespace: 'file', description: 'Read an authorized text file (Runtime II; bounded, read-only).' },
};

export function capabilityClass(id: unknown): CapabilityClass {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CAPABILITY_REGISTRY, id)
    ? CAPABILITY_REGISTRY[id as DeclarableCapability].class : 'unknown';
}
export function isEnabledCapability(id: unknown): id is EnabledCapability { return capabilityClass(id) === 'enabled'; }

export type DenialCode = 'malformed-request' | 'unknown-capability' | 'reserved-unimplemented' | 'wrong-channel' | 'undeclared' | 'revision-not-authorized';
export interface CapabilityDenial { code: DenialCode; capability: string; class: CapabilityClass; reason: string }

/**
 * The ONE authorization decision. Order: unknown → reserved (declaration is
 * irrelevant: it never activates) → enabled-but-undeclared → granted.
 */
export function authorizeCapability(capability: unknown, declared: readonly string[] | undefined): { ok: true; capability: EnabledCapability } | { ok: false; denial: CapabilityDenial } {
  const cap = typeof capability === 'string' ? capability : String(capability);
  const cls = capabilityClass(capability);
  if (cls === 'unknown') return { ok: false, denial: { code: 'unknown-capability', capability: cap, class: cls, reason: `"${cap}" is not a LocAI artifact capability.` } };
  if (cls === 'host-mediated') {
    return { ok: false, denial: { code: 'wrong-channel', capability: cap, class: cls, reason: `"${cap}" is host-mediated: request it through window.locai (Runtime II) and locai.runtime.json, with owner permission. The legacy state bridge cannot carry it.` } };
  }
  if (cls === 'reserved-unimplemented') {
    const wasDeclared = !!declared?.includes(cap);
    return { ok: false, denial: { code: 'reserved-unimplemented', capability: cap, class: cls, reason: `"${cap}" is reserved for a future host bridge and is not implemented in this build${wasDeclared ? '; declaring it in the manifest does not activate it' : ''}.` } };
  }
  if (!declared?.includes(cap)) return { ok: false, denial: { code: 'undeclared', capability: cap, class: cls, reason: `"${cap}" is enabled but not declared by this artifact.` } };
  return { ok: true, capability: cap as EnabledCapability };
}

/** Classify a manifest's declared capability list. */
export function manifestCapabilityReport(declared: readonly string[] | undefined): Record<CapabilityClass, string[]> {
  const out: Record<CapabilityClass, string[]> = { enabled: [], 'host-mediated': [], 'reserved-unimplemented': [], unknown: [] };
  for (const c of declared ?? []) out[capabilityClass(c)].push(c);
  return out;
}

// ── M2 — neutral request/receipt envelope ───────────────────────────────────

export interface ArtifactRuntimeEnvelope {
  requestId: string;
  artifactId: string;
  revision: number;
  capability: string;
  payload?: unknown;
  status: 'ok' | 'denied' | 'error';
  result?: unknown;
  error?: string;
  denial?: CapabilityDenial;
  requestedAt: number;
  settledAt: number;
}

const RECEIPTS = new Map<string, ArtifactRuntimeEnvelope[]>();
export function recordEnvelope(e: ArtifactRuntimeEnvelope): void {
  const k = `${e.artifactId}:r${e.revision}`;
  RECEIPTS.set(k, [...(RECEIPTS.get(k) ?? []), e].slice(-50));
}
/** Recent receipts for one artifact revision (in memory; newest last). */
export function artifactReceipts(artifactId: string, revision: number): ArtifactRuntimeEnvelope[] {
  return [...(RECEIPTS.get(`${artifactId}:r${revision}`) ?? [])];
}
