// ── runtimeAuthority.ts (v6.6.6.8 AR2 · addendum §4) — WHO MAY DO WHAT ─────────
//
// An artifact's manifest is an UNTRUSTED capability REQUEST, never authority.
// Effective authority is always the intersection of three things:
//
//     artifact manifest request  ∩  host policy  ∩  owner grant
//
// for every dimension: models, tools, file sources, call counts, output
// limits and spend. A manifest cannot raise its own authority: request $2,
// owner grants $0.50, host max $1 → effective $0.50. Pure; no I/O.

export type RuntimeCapability = 'model.invoke' | 'tool.invoke' | 'file.read';
export type FileSource = 'artifact' | 'workspace';

/** What the artifact ASKS for (parsed from `locai.runtime.json`; untrusted). */
export interface RuntimeRequestManifest {
  version: 2;
  /** Explicit local-state declarations; host-mediated requests remain capability-keyed. */
  capabilities?: Array<'state.read' | 'state.write' | RuntimeCapability>;
  'model.invoke'?: { models: string[]; maxCallsPerSession?: number; maxSpendUsd?: number; maxOutputTokens?: number; structuredOutput?: boolean; purpose?: string };
  'tool.invoke'?: { tools: string[]; maxCallsPerSession?: number; purpose?: string };
  'file.read'?: { sources: FileSource[]; maxBytes?: number; purpose?: string };
}

/** What LocAI will EVER allow, whatever an artifact asks. */
export interface HostPolicy {
  /** Exact model ids the host can invoke on the owner's configured accounts. */
  models: string[];
  maxSpendUsd: number;
  maxCallsPerSession: number;
  maxOutputTokens: number;
  /** addendum §9 — deliberately tiny: web.search only in v6.6.6.8. */
  tools: string[];
  fileSources: FileSource[];
  fileMaxBytes: number;
}
export const DEFAULT_HOST_POLICY: Omit<HostPolicy, 'models'> = {
  maxSpendUsd: 1.00, maxCallsPerSession: 50, maxOutputTokens: 4096,
  tools: ['web.search'], fileSources: ['artifact', 'workspace'], fileMaxBytes: 256 * 1024,
};

/** What the OWNER granted for one artifact revision + runtime session. */
export interface OwnerGrant {
  id: string;
  capability: RuntimeCapability;
  scope: 'once' | 'session';
  artifactId: string;
  revision: number;
  sessionId: string;
  models?: string[];
  tools?: string[];
  fileSources?: FileSource[];
  maxCalls?: number;
  maxSpendUsd?: number;
  maxOutputTokens?: number;
  grantedAt: number;
  revokedAt?: number;
  /** `once` grants are consumed by the first AUTHORIZED invocation, whatever its outcome. */
  consumedAt?: number;
}

export interface EffectiveAuthority {
  capability: RuntimeCapability;
  models: string[];
  tools: string[];
  fileSources: FileSource[];
  maxCalls: number;
  maxSpendUsd: number;
  maxOutputTokens: number;
  fileMaxBytes: number;
  /** Which party set each limit (for the permission review / receipts). */
  limitedBy: Record<'maxCalls' | 'maxSpendUsd' | 'maxOutputTokens', 'manifest' | 'host' | 'owner'>;
}

const inter = (...lists: Array<readonly string[] | undefined>) => {
  const defined = lists.filter((l): l is readonly string[] => Array.isArray(l));
  if (!defined.length) return [];
  return defined.reduce<string[]>((acc, l) => acc.filter(x => l.includes(x)), [...defined[0]]);
};
function minOf(parts: Array<[number | undefined, 'manifest' | 'host' | 'owner']>): [number, 'manifest' | 'host' | 'owner'] {
  const defined = parts.filter((p): p is [number, 'manifest' | 'host' | 'owner'] => typeof p[0] === 'number' && Number.isFinite(p[0]) && p[0] >= 0);
  return defined.reduce((best, p) => (p[0] < best[0] ? p : best), defined[0] ?? [0, 'host']);
}

/**
 * The ONE authority computation. Undefined in the manifest means "not
 * requested" (for lists: nothing; for limits: the host/owner bound applies);
 * absent grant ⇒ nothing is authorized.
 */
export function effectiveAuthority(capability: RuntimeCapability, request: RuntimeRequestManifest | undefined, policy: HostPolicy, grant: OwnerGrant | undefined): EffectiveAuthority | null {
  if (!grant || grant.capability !== capability || grant.revokedAt || (grant.scope === 'once' && grant.consumedAt)) return null;
  const req = request?.[capability] as Record<string, unknown> | undefined;
  if (!req) return null;   // an undeclared capability is never authorized
  const [maxCalls, callsBy] = minOf([[req.maxCallsPerSession as number | undefined, 'manifest'], [policy.maxCallsPerSession, 'host'], [grant.maxCalls, 'owner']]);
  /* An Allow-once grant is limited by CONSUMPTION (consumedAt), not by the
     session's running call count. */
  const [maxSpendUsd, spendBy] = minOf([[req.maxSpendUsd as number | undefined, 'manifest'], [policy.maxSpendUsd, 'host'], [grant.maxSpendUsd, 'owner']]);
  const [maxOutputTokens, outBy] = minOf([[req.maxOutputTokens as number | undefined, 'manifest'], [policy.maxOutputTokens, 'host'], [grant.maxOutputTokens, 'owner']]);
  return {
    capability,
    models: capability === 'model.invoke' ? inter(req.models as string[], policy.models, grant.models ?? (req.models as string[])) : [],
    tools: capability === 'tool.invoke' ? inter(req.tools as string[], policy.tools, grant.tools ?? (req.tools as string[])) : [],
    fileSources: capability === 'file.read' ? inter(req.sources as string[], policy.fileSources, grant.fileSources ?? (req.sources as string[])) as FileSource[] : [],
    maxCalls, maxSpendUsd, maxOutputTokens,
    fileMaxBytes: Math.min(policy.fileMaxBytes, typeof req.maxBytes === 'number' ? req.maxBytes : policy.fileMaxBytes),
    limitedBy: { maxCalls: callsBy, maxSpendUsd: spendBy, maxOutputTokens: outBy },
  };
}

/**
 * v6.6.6.9 reissue — SINGLE AUTHORITY: this is the one reader of
 * locai.runtime.json, and it is STRICT. A manifest that fails
 * validateRuntimeManifest yields NO authority (undefined) — never a partially
 * salvaged one. (The field-by-field interpretation below is private.)
 */
export function parseRuntimeManifest(text: string | undefined): RuntimeRequestManifest | undefined {
  /* v6.8.7.5 Gate 5 — a revision saved before the "capabilities" list became required keeps exactly the authority it
     had (its model calls; its saving was already refused). Everything that DECIDES uses the strict validator below. */
  return validateRuntimeManifest(text, { savedRevision: true }).manifest;
}

/* Private: field interpretation used ONLY by validateRuntimeManifest after it passed. */
function interpretManifest(text: string | undefined): RuntimeRequestManifest | undefined {
  if (!text?.trim()) return undefined;
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text) as Record<string, unknown>; } catch { return undefined; }
  if (!raw || typeof raw !== 'object') return undefined;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length < 120).slice(0, 20) : []);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const out: RuntimeRequestManifest = { version: 2 };
  if (Array.isArray(raw.capabilities)) out.capabilities = raw.capabilities as NonNullable<RuntimeRequestManifest['capabilities']>;
  const m = raw['model.invoke'] as Record<string, unknown> | undefined;
  if (m && typeof m === 'object') out['model.invoke'] = { models: strs(m.models), maxCallsPerSession: num(m.maxCallsPerSession), maxSpendUsd: num(m.maxSpendUsd), maxOutputTokens: num(m.maxOutputTokens), structuredOutput: m.structuredOutput === true, purpose: typeof m.purpose === 'string' ? m.purpose.slice(0, 300) : undefined };
  const t = raw['tool.invoke'] as Record<string, unknown> | undefined;
  if (t && typeof t === 'object') out['tool.invoke'] = { tools: strs(t.tools), maxCallsPerSession: num(t.maxCallsPerSession), purpose: typeof t.purpose === 'string' ? t.purpose.slice(0, 300) : undefined };
  const f = raw['file.read'] as Record<string, unknown> | undefined;
  if (f && typeof f === 'object') out['file.read'] = { sources: strs(f.sources).filter(x => x === 'artifact' || x === 'workspace') as FileSource[], maxBytes: num(f.maxBytes), purpose: typeof f.purpose === 'string' ? f.purpose.slice(0, 300) : undefined };
  return out;
}

/** The manifest file an artifact uses to REQUEST Runtime II capabilities. */
export const RUNTIME_MANIFEST_FILE = 'locai.runtime.json';


/* ── v6.6.6.9 reissue A1/A2 — STRICT validation; the current contract, stated in code ──
   parseRuntimeManifest is a derived view of this strict validator (it returns NO authority for
   an invalid manifest, saved revisions included); everything that
   DECIDES (verification, registration) goes through validateRuntimeManifest, which
   fails closed on unknown/obsolete shapes instead of silently dropping authority. */
export const RUNTIME_CAPABILITY_KEYS = ['model.invoke', 'tool.invoke', 'file.read'] as const;
const ALLOWED_TOP = new Set<string>([...RUNTIME_CAPABILITY_KEYS, 'version', '$schema', 'capabilities']);
const ALLOWED_FIELDS: Record<RuntimeCapability, string[]> = {
  'model.invoke': ['models', 'maxCallsPerSession', 'maxSpendUsd', 'maxOutputTokens', 'structuredOutput', 'purpose'],
  'tool.invoke': ['tools', 'maxCallsPerSession', 'purpose'],
  'file.read': ['sources', 'maxBytes', 'purpose'],
};
export interface ManifestValidation { ok: boolean; manifest?: RuntimeRequestManifest; errors: string[] }

/** v6.8.7.5 Gate 5 — said in one place so verification, the conversation and the tests use the same words. */
export const MISSING_CAPABILITIES_LIST = 'locai.runtime.json has no "capabilities" list. It must list every ability the page uses, for example "capabilities": ["state.read", "state.write"]. Without it the page has no saving rights: the host refuses its state calls.';

export function validateRuntimeManifest(text: string | undefined, opts: { savedRevision?: boolean } = {}): ManifestValidation {
  if (text === undefined) return { ok: false, errors: ['locai.runtime.json is missing.'] };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, errors: ['locai.runtime.json is not valid JSON.'] }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['locai.runtime.json must be a JSON object keyed by capability.'] };
  const o = raw as Record<string, unknown>;
  const errors: string[] = [];
  for (const k of Object.keys(o)) if (!ALLOWED_TOP.has(k)) errors.push(`Unknown/obsolete top-level key "${k}" — the current Runtime-II contract is capability-keyed, e.g. {"model.invoke":{"models":["grok-4.7"],…}}.`);
  if ('capabilities' in o && (!Array.isArray(o.capabilities) || !o.capabilities.every(c => ['state.read','state.write',...RUNTIME_CAPABILITY_KEYS].includes(c)))) errors.push('capabilities must contain only canonical bridge capability names.');
  /* v6.8.7.5 Gate 5 (C1) — a manifest without the list used to validate, so a page could pass every check and then have
     its saving refused live. */
  if (!opts.savedRevision && !('capabilities' in o)) errors.push(MISSING_CAPABILITIES_LIST);
  const caps = RUNTIME_CAPABILITY_KEYS.filter(k => k in o);
  if (!caps.length && !(Array.isArray(o.capabilities) && o.capabilities.some(c => c === 'state.read' || c === 'state.write'))) errors.push('Runtime-II manifest does not declare any capability using the current contract (model.invoke / tool.invoke / file.read).');
  for (const c of caps) {
    const v = o[c];
    if (!v || typeof v !== 'object' || Array.isArray(v)) { errors.push(`"${c}" must be an object.`); continue; }
    const e = v as Record<string, unknown>;
    for (const k of Object.keys(e)) if (!ALLOWED_FIELDS[c].includes(k)) errors.push(`"${c}.${k}" is not part of the current contract.`);
    const list = c === 'model.invoke' ? e.models : c === 'tool.invoke' ? e.tools : e.sources;
    const listKey = c === 'model.invoke' ? 'models' : c === 'tool.invoke' ? 'tools' : 'sources';
    if (!Array.isArray(list) || !list.length || !list.every(x => typeof x === 'string' && x)) errors.push(`"${c}.${listKey}" must be a non-empty array of strings.`);
    for (const n of ['maxCallsPerSession', 'maxSpendUsd', 'maxOutputTokens', 'maxBytes']) if (n in e && !(typeof e[n] === 'number' && Number.isFinite(e[n] as number) && (e[n] as number) >= 0)) errors.push(`"${c}.${n}" must be a non-negative number.`);
    if ('structuredOutput' in e && typeof e.structuredOutput !== 'boolean') errors.push(`"${c}.structuredOutput" must be true or false.`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, manifest: interpretManifest(text), errors: [] };
}

/** A benchmark/job that REQUIRES capabilities: each must be declared (and models must include the required ones). */
export function requiredCapabilityErrors(m: RuntimeRequestManifest | undefined, required: { capabilities: RuntimeCapability[]; models?: string[] }): string[] {
  const out: string[] = [];
  for (const c of required.capabilities) if (!m?.[c]) out.push(`Required benchmark capability ${c} is missing from locai.runtime.json.`);
  if (required.models?.length && m?.['model.invoke']) for (const md of required.models) if (!m['model.invoke'].models.includes(md)) out.push(`Required model ${md} is not declared in model.invoke.models.`);
  return out;
}

/** The canonical JSON text for a requested manifest object (what a producer must write). */
export function canonicalManifestText(m: Omit<RuntimeRequestManifest, 'version'>): string { return JSON.stringify(m, null, 2); }
