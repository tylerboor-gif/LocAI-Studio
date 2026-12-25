import type { CloudProviderId } from '../globalNavigation';
import { keychainWords, vaultKeyFor, vaultMarkOf } from './vaultClient';   // v6.8.8.13 s3 (Gate B2)

/* ── v6.4.2 (§11/§12) — PROVIDER-SPECIFIC CONNECTION CONFIG ──────────────────
   v6.4.1 modelled every provider as `key + optional single dropdown`
   (`configLabel` + `configOptions`, stored as one string). Alibaba does not fit
   that shape: a call resolves on region + workspace + a key provisioned for
   that region, and the endpoint is derived from the first two. §11 says
   explicitly not to force every provider into one schema.

   Config is therefore a set of declared FIELDS per provider, persisted as JSON.
   `parseConfigValues` still accepts a bare legacy string, so a v6.4.1 profile
   loads without a migration step. */

export type ProviderConfigKind = 'select' | 'text';

export interface ProviderConfigField {
  id: string;
  label: string;
  kind: ProviderConfigKind;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  hint?: string;
  /** A connection is not usable until every required field has a value. */
  required?: boolean;
}

/** Result of the most recent connection check. Never inferred from a key existing. */
export interface ProviderValidation {
  at: number;
  ok: boolean;
  /** What was resolved, or the provider's verbatim error (§12). */
  detail: string;
  /** Echoed back so the user diagnoses from declared values, not guesses. */
  resolved?: Record<string, string>;
}

export interface ProviderConnectionDescriptor {
  id: CloudProviderId;
  name: string;
  accent: string;
  credentialKey?: string;
  placeholder: string;
  models: string;
  capabilities: string[];
  /** v6.4.2 — declared config fields. Absent means key-only. */
  configFields?: ProviderConfigField[];
}

export interface ProviderConnection extends ProviderConnectionDescriptor {
  connected: boolean;
  locked: boolean;
  credentialPresent: boolean;
  /** v6.8.8.13 s3: where the key is: the Mac's Keychain (LocAI Vault) or this browser; null without one. */
  source: 'vault' | 'browser' | null;
  /** "Keychain · ••••1234" for one in the Keychain. */
  keychain?: string;
  /** Parsed per-field values. Empty object when unconfigured. */
  configValues: Record<string, string>;
  /** Every required field has a value. */
  configComplete: boolean;
  /** Human summary of the config, for the connection card. */
  configSummary: string;
  lastValidation?: ProviderValidation;
  error?: string;
}

/* ── §12/§14 — ALIBABA DEPLOYMENT REGIONS ────────────────────────────────────
   A call resolves on region + workspace + matching key + endpoint scope, and
   nothing else. Network egress, VPN and physical location are explicitly NOT
   part of this model; they are troubleshooting concerns only. */
export const ALIBABA_REGIONS: Array<{ value: string; label: string; scope: 'International' | 'Global' | 'China' }> = [
  { value: 'ap-southeast-1', label: 'Singapore', scope: 'International' },
  { value: 'ap-northeast-1', label: 'Tokyo', scope: 'Global' },
  { value: 'eu-central-1', label: 'Frankfurt', scope: 'Global' },
  { value: 'cn-hongkong', label: 'Hong Kong', scope: 'Global' },
  { value: 'us-east-1', label: 'US (Virginia)', scope: 'Global' },
  { value: 'cn-beijing', label: 'Beijing', scope: 'China' },
];

export const PROVIDER_CONNECTIONS: ProviderConnectionDescriptor[] = [
  { id: 'xai', name: 'xAI', accent: '#9ca3af', placeholder: 'xai-…', models: 'Grok · Imagine Image · Imagine Video', capabilities: ['Chat', 'Code', 'Images', 'Video', 'Projects', 'Hub'] },
  { id: 'openai', name: 'OpenAI', accent: '#0e9384', credentialKey: 'grok-studio-openai-key', placeholder: 'sk-…', models: 'GPT · GPT Image · Sora (retiring)', capabilities: ['Chat', 'Code', 'Images', 'Video', 'Projects', 'Hub'] },
  { id: 'gemini', name: 'Gemini', accent: '#3b82f6', credentialKey: 'grok-studio-gemini-key', placeholder: 'AIza…', models: 'Gemini · Nano Banana · Veo · Omni', capabilities: ['Chat', 'Images', 'Video', 'Projects', 'Hub'] },
  { id: 'anthropic', name: 'Anthropic', accent: '#d97757', credentialKey: 'locai-anthropic-key', placeholder: 'sk-ant-…', models: 'Claude', capabilities: ['Chat', 'Code', 'Projects', 'Hub'] },
  { id: 'kimi', name: 'Kimi', accent: '#e11d48', credentialKey: 'grok_studio_kimi_key', placeholder: 'Moonshot key', models: 'Kimi', capabilities: ['Chat', 'Projects', 'Hub'] },
  {
    id: 'deepseek', name: 'DeepSeek', accent: '#4f7cff', credentialKey: 'locai-provider-deepseek-key',
    placeholder: 'DeepSeek key', models: 'DeepSeek V4.1 Flash',
    capabilities: ['Chat', 'Code', 'Projects', 'Hub'],
  },
  {
    id: 'zai', name: 'Z.ai', accent: '#7c6cff', credentialKey: 'locai-provider-zai-key',
    placeholder: 'Z.ai key', models: 'GLM-5.3-Flash · GLM-Image · CogVideoX-3',
    capabilities: ['Chat', 'Code', 'Images', 'Video', 'Projects', 'Hub'],
  },
  {
    id: 'alibaba', name: 'Alibaba', accent: '#ff6a00', credentialKey: 'locai-provider-alibaba-key',
    placeholder: 'DashScope API key', models: 'Qwen3.8-Flash · Qwen Image 3.0 · Wan 3.0',
    capabilities: ['Chat', 'Code', 'Images', 'Video', 'Projects', 'Hub'],
    configFields: [
      {
        id: 'region', label: 'Region', kind: 'select', required: true,
        options: ALIBABA_REGIONS.map(r => ({ value: r.value, label: `${r.label} · ${r.value}` })),
        hint: 'Model, endpoint and key must all belong to this region. Availability and price differ by region.',
      },
      {
        id: 'workspaceId', label: 'Workspace ID', kind: 'text', required: true,
        placeholder: 'llm-…',
        hint: 'From the Model Studio console. Endpoints are workspace-scoped: {workspace}.{region}.maas.aliyuncs.com',
      },
    ],
  },
];

const CONFIG_KEY = (id: CloudProviderId) => `locai-provider-${id}-config`;

/** Parse stored config. Accepts v6.4.1's bare string for backward compatibility. */
export function parseConfigValues(descriptor: ProviderConnectionDescriptor, raw: string): Record<string, string> {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') out[k] = v;
      return out;
    } catch { /* fall through to legacy handling */ }
  }
  /* Legacy single-value config. v6.4.1 stored Alibaba's region as the literal
     'International' or 'China', which is not a region id — so it is kept as a
     value the user can see and correct rather than silently mapped to a guess. */
  const first = descriptor.configFields?.[0];
  return first ? { [first.id]: trimmed } : {};
}

export function serializeConfigValues(values: Record<string, string>): string {
  return JSON.stringify(values);
}

export function readStoredConfigs(): Partial<Record<CloudProviderId, string>> {
  const out: Partial<Record<CloudProviderId, string>> = {};
  for (const d of PROVIDER_CONNECTIONS) {
    try { out[d.id] = localStorage.getItem(CONFIG_KEY(d.id)) ?? ''; } catch { out[d.id] = ''; }
  }
  const active=activeAlibabaProfile();if(active)out.alibaba=serializeConfigValues({region:active.region,workspaceId:active.workspaceId,profileId:active.profileId,deploymentScope:active.deploymentScope,apiHost:active.apiHost});
  return out;
}

export function writeStoredConfig(id: CloudProviderId, values: Record<string, string>): void {
  try { localStorage.setItem(CONFIG_KEY(id), serializeConfigValues(values));if(id==='alibaba'){const active=activeAlibabaProfile();if(active)saveAlibabaProfile({...active,...values},undefined);} } catch { /* storage unavailable */ }
}

function summarize(descriptor: ProviderConnectionDescriptor, values: Record<string, string>): string {
  const fields = descriptor.configFields ?? [];
  if (!fields.length) return '';
  return fields.map(f => {
    const v = values[f.id];
    if (!v) return `${f.label}: not set`;
    const opt = f.options?.find(o => o.value === v);
    return `${f.label}: ${opt?.label ?? v}`;
  }).join(' · ');
}

export function buildProviderConnections(
  credentials: Partial<Record<CloudProviderId, string>>,
  configs: Partial<Record<CloudProviderId, string>> = {},
  errors: Partial<Record<CloudProviderId, string>> = {},
  validations: Partial<Record<CloudProviderId, ProviderValidation>> = {},
): ProviderConnection[] {
  return PROVIDER_CONNECTIONS.map(d => {
    const credential = credentials[d.id]?.trim() ?? '', credentialPresent = !!credential, inVault = vaultMarkOf(credential) === d.id;
    const configValues = parseConfigValues(d, configs[d.id] ?? '');
    const required = (d.configFields ?? []).filter(f => f.required);
    /* v6.4.3 (§4) — "complete" must mean USABLE, not merely non-empty. Alibaba
       additionally has to resolve to a deployment: a workspace id that fails the
       charset check produces no upstream, and reporting that connection as
       complete let a roster offer models whose region gating had silently
       vanished (caught by the v6.4.2 region fixture). */
    const configComplete = required.every(f => !!configValues[f.id]?.trim())
      && (d.id !== 'alibaba' || !!alibabaDeployment(configValues));
    return {
      ...d,
      credentialPresent,
      source: inVault ? 'vault' : credentialPresent ? 'browser' : null,
      ...(inVault ? { keychain: keychainWords(d.id) ?? 'Keychain' } : {}),
      /* §11 — CONNECTED means "could actually be called". A key with no
         workspace is not a working Alibaba connection, and reporting it as
         connected is how a roster ends up offering a model that 400s. */
      connected: credentialPresent && configComplete,
      locked: !(credentialPresent && configComplete),
      configValues,
      configComplete,
      configSummary: summarize(d, configValues),
      lastValidation: d.id === 'alibaba' ? activeAlibabaProfile()?.lastValidated : validations[d.id],
      error: errors[d.id],
    };
  });
}

/** v6.8.8.13 s3: which Alibaba region's key the Keychain has (LocAI Vault keeps one a provider): the name it had in this browser. */
export const ALIBABA_VAULT_REF_KEY = 'locai:vault:alibaba-ref:v1';
/** Every provider's key as a sender uses it: LocAI Vault's mark when the Mac's Keychain has it, else this browser's own. */
export function storedAuxiliaryCredentials(): Partial<Record<CloudProviderId, string>> {
  const out: Partial<Record<CloudProviderId, string>> = {};
  for (const d of PROVIDER_CONNECTIONS) {
    if (!d.credentialKey) continue;
    try { out[d.id] = vaultKeyFor(d.id) || (globalThis.localStorage?.getItem(d.credentialKey) ?? ''); } catch { out[d.id] = ''; }
  }
  const active=activeAlibabaProfile();
  if(active)out.alibaba=alibabaKeyOf(active);
  return out;
}
/** The saved region profile whose key the Keychain has; null when it has none, or one no saved profile claims (the profile in use then has it). */
export function alibabaInKeychain(): string | null {
  try { const of=vaultKeyFor('alibaba')&&localStorage.getItem(ALIBABA_VAULT_REF_KEY); return of&&readAlibabaProfiles().some(p=>p.keyRef===of)?of:null; } catch { return null; }
}
/** The Keychain's one Alibaba key is another region's: never written over and never removed for this one, whose own key stays in this browser. */
export const alibabaElsewhereInKeychain = (keyRef: string | undefined): boolean => { const of=alibabaInKeychain(); return !!of&&of!==keyRef; };
/** One Alibaba region profile's key: the Keychain's when it is that profile's, else this browser's own ('' when none). */
export function alibabaKeyOf(profile: Pick<AlibabaProfile,'keyRef'|'active'>): string {
  try { const kept=vaultKeyFor('alibaba'),of=alibabaInKeychain(); return kept&&(of?of===profile.keyRef:profile.active)?kept:localStorage.getItem(profile.keyRef)??''; } catch { return ''; }
}

/* ── §12 — ENDPOINT DERIVATION, FROM DECLARED VALUES ONLY ──────────────────── */

export interface AlibabaDeployment {
  profileId?:string; deploymentScope?:string;
  region: string;
  workspaceId: string;
  /** Workspace-scoped provider host. Shown in diagnostics; never dialled directly. */
  host: string;
  /** Same-origin mediated base the browser actually calls (§4). */
  baseUrl: string;
  /** The real upstream, for diagnostics only. */
  directHost: string;
}

/** Same charset the server-side validator enforces, checked here too so a bad
 *  workspace fails in the connection dialog rather than at the mediation edge. */
const WORKSPACE_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$/;

export function alibabaDeployment(values: Record<string, string>): AlibabaDeployment | null {
  const region = (values.region ?? '').trim();
  const workspaceId = (values.workspaceId ?? '').trim();
  if (!region || !workspaceId) return null;
  if (!ALIBABA_REGIONS.some(r => r.value === region)) return null;
  if (!WORKSPACE_RE.test(workspaceId)) return null;
  const host = `${workspaceId}.${region}.maas.aliyuncs.com`;
  return {
    region,
    workspaceId,
    host, profileId:values.profileId, deploymentScope:values.deploymentScope??ALIBABA_REGIONS.find(r=>r.value===region)?.scope,
    /* ⚠️ v6.4.3 (§4) — THE CLIENT NO LONGER CALLS THE WORKSPACE HOST DIRECTLY.
       That is what CORS-blocked every Qwen request in v6.4.2. `baseUrl` is now
       LocAI's own origin; the Vite plugin reconstructs the real host from these
       same two validated components. `host` is retained for diagnostics and
       pricing/telemetry identity — it is what we ARE talking to, just not what
       the browser dials. */
    baseUrl: `/alibaba-api/${region}/${workspaceId}`,
    directHost: `https://${host}`,
  };
}

/** What a failed Alibaba call should report back (§12 diagnostics). */
export function describeAlibabaResolution(values: Record<string, string>): Record<string, string> {
  const d = alibabaDeployment(values);
  const region = ALIBABA_REGIONS.find(r => r.value === (values.region ?? ''));
  return {
    region: values.region || '(not set)',
    regionScope: region?.scope ?? '(unrecognised)',
    workspace: values.workspaceId || '(not set)',
    mediatedBase: d?.baseUrl ?? '(cannot derive without a valid region and workspace)',
    upstreamHost: d?.directHost ?? '(cannot derive without a valid region and workspace)',
  };
}

export interface AlibabaProfile {
 profileId:string;label:string;region:string;deploymentScope:string;workspaceId:string;apiHost:string;keyRef:string;billingPlan?:string;lastValidated?:ProviderValidation;lastModelSweep?:number;active:boolean;
}
const ALIBABA_PROFILES_KEY='locai-alibaba-profiles';
export const ALIBABA_PROFILE_EVENT='locai-alibaba-profile-change';
/** Selectors never persist or notify. Migration and edits are explicit mutations. */
export function readAlibabaProfiles():AlibabaProfile[]{try{const value=JSON.parse(localStorage.getItem(ALIBABA_PROFILES_KEY)??'[]');return Array.isArray(value)?value.filter((p:AlibabaProfile)=>p&&typeof p.profileId==='string'&&typeof p.keyRef==='string'&&alibabaDeployment({region:p.region,workspaceId:p.workspaceId})):[];}catch{return [];}}
export function activeAlibabaProfile():AlibabaProfile|undefined{return readAlibabaProfiles().find(p=>p.active);}
/** Where every Alibaba key is saved: the connection's own, and one for each region profile (one whose region is no longer listed too). */
export function alibabaKeyRefs():string[]{const own=PROVIDER_CONNECTIONS.find(d=>d.id==='alibaba')!.credentialKey!;try{return Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)??'').filter(k=>k===own||k.startsWith(`${own}-`));}catch{return [];}}
function persistAlibabaProfiles(profiles:AlibabaProfile[]){localStorage.setItem(ALIBABA_PROFILES_KEY,JSON.stringify(profiles));if(typeof window!=='undefined')window.dispatchEvent(new Event(ALIBABA_PROFILE_EVENT));}
export function initializeAlibabaProfiles():boolean {
 if(readAlibabaProfiles().length)return false;
 const descriptor=PROVIDER_CONNECTIONS.find(d=>d.id==='alibaba')!;
 const old=parseConfigValues(descriptor,localStorage.getItem(CONFIG_KEY('alibaba'))??'');const d=alibabaDeployment(old);if(!d)return false;
 const region=ALIBABA_REGIONS.find(r=>r.value===d.region)!;
 persistAlibabaProfiles([{profileId:'alibaba-legacy',label:`${region.label} · ${d.region}`,region:d.region,deploymentScope:region.scope,workspaceId:d.workspaceId,apiHost:d.host,keyRef:descriptor.credentialKey!,active:true}]);return true;
}
export function saveAlibabaProfile(value:Omit<AlibabaProfile,'keyRef'|'apiHost'|'deploymentScope'> & {keyRef?:string},key?:string):AlibabaProfile {
 const d=alibabaDeployment({region:value.region,workspaceId:value.workspaceId});if(!d)throw new Error('Select a declared region and valid workspace ID.');
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(value.profileId))throw new Error('Invalid profile identity');
 const list=readAlibabaProfiles();const old=list.find(p=>p.profileId===value.profileId);
 const keyRef=old?.keyRef??`locai-provider-alibaba-key-${value.profileId}`;
 if(key?.trim())localStorage.setItem(keyRef,key.trim());
 const next:AlibabaProfile={...old,...value,keyRef,apiHost:d.host,deploymentScope:ALIBABA_REGIONS.find(r=>r.value===value.region)!.scope,active:value.active||!list.length};
 persistAlibabaProfiles([...list.filter(p=>p.profileId!==next.profileId).map(p=>next.active?{...p,active:false}:p),next]);return next;
}
export function activateAlibabaProfile(profileId:string){const list=readAlibabaProfiles();if(!list.some(p=>p.profileId===profileId))throw new Error('Unknown saved Alibaba profile');persistAlibabaProfiles(list.map(p=>({...p,active:p.profileId===profileId})));}
export function recordAlibabaProfileValidation(profileId:string,validation:ProviderValidation){persistAlibabaProfiles(readAlibabaProfiles().map(p=>p.profileId===profileId?{...p,lastValidated:validation}:p));}
export function recordAlibabaProfileSweep(profileId:string){persistAlibabaProfiles(readAlibabaProfiles().map(p=>p.profileId===profileId?{...p,lastModelSweep:Date.now()}:p));}
