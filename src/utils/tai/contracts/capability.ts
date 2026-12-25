// ── contracts/capability.ts (v6.8.5 M2) — CapabilityContract v1 ──
// A capability is one native broker module (or a LocAI-side ability) as TIA may use it. Its manifest comes live
// from the broker; LocAI sees capabilities, never OS versions. A capability is usable only when it is ready, the
// macOS permission (if any) is granted AND LocAI's consent ledger allows it now. Only usable capabilities become
// persona facts, so TIA never implies she can use something she cannot.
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
  'calendar-read': 'You can read Ty\'s upcoming calendar events on this Mac when asked.',
  'calendar-create': 'You can propose a calendar event; it is created only after Ty confirms a preview.',
  'vision-text': 'You can read text in an image Ty gives you or a screen capture Ty takes, on this Mac.',
  'spotlight': 'You can search file names and details in folders Ty chose, on this Mac.',
  'language': 'You can recognise languages and names in text on this Mac.',
};

export function capabilityFacts(states: readonly CapabilityState[]): CapabilityFact[] {
  return states.filter(capabilityUsable).filter(s => CAPABILITY_SENTENCES[s.id]).map(s => ({ id: s.id, sentence: CAPABILITY_SENTENCES[s.id] }));
}

// ── v6.8.6.2 Gate A — TaiCapability: one contract for every TAI action ───────────────────────────────────────────────
// Additive to CapabilityContract v1 (the version stays 1). A CapabilityState above describes one native module as TIA may
// use it; a TaiCapability describes one thing TIA can DO, whatever runs it (a native sense, a shortcut, a cloud lane, a
// host rule, the conductor's retrieval, memory). It says what it does to the world (effect), what leaves the Mac, what it
// costs, how it is approved and how its success is proven. It is not a second registry: model facts and prices are
// REFERENCES into the existing authorities (brains/manifests.ts, the native manifests), never copies.

/** A bounded, explicit argument/result description. `unknown` is allowed and says so. */
export type JsonSchemaLite =
  | { type: 'none' }
  | { type: 'unknown'; note?: string }
  | { type: 'text'; maxChars: number; description?: string }
  | { type: 'file'; mime?: string; description?: string }
  | { type: 'object'; fields: Array<{ name: string; kind: 'string' | 'number' | 'boolean' | 'date' | 'enum'; required: boolean; description: string; choices?: string[]; maxChars?: number }> };

export type CapabilityMethod = 'native-sense' | 'shortcut' | 'cloud-lane' | 'host-rule' | 'conductor-retrieval' | 'memory'
  | 'hub-escalation' /* declared, not executable in 6.8.6.2 */;
/** v6.8.6.3 Gate A (§3.3): `configure` changes LocAI's own settings only (TAI's mic, voice, switches), never the outside
 *  world. Free, not recorded in TAI Activity, not verified, no chip. */
/** v6.8.7.1 D1: `interact` — a step on a web page that commits nothing (type, press, select in LocAI Browser). */
export type CapabilityEffect = 'read' | 'configure' | 'create' | 'send' | 'delete' | 'spend' | 'interact';
export type CapabilityResidency = 'this-mac' | 'apple-cloud' | 'third-party-cloud-via-apple' | 'provider-cloud' | 'network-service';
export type CapabilityReadiness = 'ready' | 'not-ready' | 'unavailable' | 'not-set-up' | 'unknown';
export type ApprovalPolicy = 'auto' | 'free' | 'ask' | 'always-ask' | 'refused';

/** The fields that make two runs "the same action", and how long a run counts as recent. */
export interface DuplicateKeySpec { fields: string[]; windowMs: number; normalize?: 'exact' | 'casefold-trim' }

/** A deterministic predicate over evidence (code, never a model). A model may extract a value; the predicate decides. */
export type EvidenceExpectation =
  | { kind: 'text-match'; field: string; expectedArg: string; mode: 'exact' | 'normalized' | 'contains' }
  | { kind: 'field-present'; field: string }
  | { kind: 'time-window'; field: string; startArg: string; toleranceMs: number }
  | { kind: 'identifier'; field: string; pattern: string }
  | { kind: 'non-empty'; field: string }
  | { kind: 'all'; of: EvidenceExpectation[] };

export interface VerificationSpec {
  /** A read capability that finds an existing matching outcome (duplicate guard). */
  precheck?: { capabilityId: string; match: DuplicateKeySpec };
  postcheck: { capabilityId: string; expect: EvidenceExpectation; retry?: { afterMs: number; times: number }; args?: (actArgs: Record<string, unknown>, actResult: unknown) => Record<string, unknown> };
  /** 'independent' preferred: verify through a different path than the act. */
  channel: 'independent' | 'same';
}

export interface TaiCapability {
  /** Stable, e.g. 'sense.calendar.read', 'shortcut:Summarize Clipboard', 'nav.open'. */
  id: string;
  /** Owner-facing; also the model-facing tool description (bounded). */
  title: string;
  description: string;
  method: CapabilityMethod;
  binding: { app?: 'senses' | 'voice' | 'browser'; module?: string; op?: string; shortcutName?: string; lane?: string; handler?: string };
  inputs: JsonSchemaLite;
  outputs: JsonSchemaLite;
  /** 'unknown' only for a legacy shortcut without a tool card; policy treats it as 'send' (asks every time). */
  effect: CapabilityEffect | 'unknown';
  residency: CapabilityResidency;
  /** Plain words: what leaves, to whom. null only when nothing leaves this Mac. */
  egress: string | null;
  /** `ref` points at a canonical pricing/metering source, never a copied price. */
  cost: { basis: 'free' | 'quota-metered' | 'billed' | 'unknown'; ref?: string };
  readiness: CapabilityReadiness;
  readinessReason?: string;
  approval: { policy: ApprovalPolicy; source: string };
  /** May a model call it as a tool (Gate D). */
  modelCallable: boolean;
  /** null = no verifier: outcomes are honestly 'unverified · no verifier'. */
  verification: VerificationSpec | null;
  duplicateKey?: DuplicateKeySpec;
  undo?: { kind: 'capability' | 'manual' | 'none'; capabilityId?: string; instructions?: string };
  provenance: { declaredBy: 'code' | 'owner-tool-card' | 'manifest'; version: string };
  /** The owner's per-capability switch (§4.2.1). Off: TIA neither uses nor offers it. */
  enabled: boolean;
  /** Where each derived field came from (resolver snapshot provenance). */
  sources?: Partial<Record<'readiness' | 'approval' | 'cost' | 'enabled' | 'model', string>>;
  /** v6.8.6.2 Gate S R1 (CAL-02): for a capability behind LocAI's consent ledger, the two separate permissions. macOS's
   *  permission persists across rebuilds and restarts. LocAI's consent is either temporary (it ends at its expiry, at the
   *  end of the day and when LocAI closes) or, for read senses since v6.8.6.3, standing: on until the owner turns it off,
   *  and only after the owner chose that (never converted automatically). */
  access?: { platform: string | null; localConsent: 'on' | 'off' | 'unknown'; localExpiresAt: number | null; localKind: 'temporary' | 'standing' | 'per-use' | 'not-needed';
    /** v6.8.6.3 Gate B: a read sense may stay on until the owner turns it off (`standing`); since when, last used. */
    canStand?: boolean; localSince?: number | null; lastUsedAt?: number | null };
}

/** What came of asking him. Here, not in the dispatcher (which gives it on), so that who asked (origin/turnOrigin.ts) and the paid brain's choice can name
 *  it without reaching what runs a capability: the Hub's and the tools' files read that choice, and may never reach his Shortcuts. */
export interface ApprovalAnswer { approved: boolean; args?: Record<string, unknown>; by?: string; validate?: () => Promise<void>;
  /** v6.8.8.13 s4: a phone's request that he answered on its card here at the Mac, where he may edit it: what runs is what he approved. */ atMac?: boolean }
