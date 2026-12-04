// ── hubRoster.ts (v6.6.6.4 Gate D) — EVERY MODEL LOCAI CAN PRESENT ───────────
//
// ONE DECLARED REGISTRY OF CATALOG SOURCES. Each source says which provider it
// belongs to, what KIND of model it lists (text, code, image, video, audio),
// which SURFACES offer it, and whether it is selectable today or a PLANNED
// integration. The model census walks this registry, so:
//
//   · adding a model to any registered list audits it automatically;
//   · adding a NEW list without registering it here FAILS the census guard
//     (tests/v6664/gate-d-census.ts scans the source for model lists);
//   · a future integration can be declared `planned` before it is selectable,
//     and its row appears in the census the day it is declared;
//   · ids a LIVE provider catalog returns at runtime are registered through
//     `registerLiveModels` and join the same roster, marked `live`.
//
// Nothing here decides capability. That is hubModelContract's job. This file
// only answers "which models exist in LocAI, where, and according to what".

import { GEMINI_CURATED_PROFILES } from '../data/geminiProfiles';
import { exactContractFor } from '../data/exactModelContracts';
import { tombstones, pricingAuthorityFor } from './modelDiscovery';
import { profileFor, registerProfile } from './modelProfile';
import { seedFor, modelClassFrom } from '../data/modelLifecycleRegistry';
import { authoritativeLifecycle } from './modelLifecycle';
import { seedStaticIncumbentProfilesIfMissing } from './incumbentProfiles';
import { seedProviderProfiles } from './providerProfiles';
import { CHAT_MODELS, IMAGE_MODELS, VIDEO_MODELS } from '../types';
import { OPENAI_CHAT_FALLBACK, OPENAI_IMAGE_FALLBACK, OPENAI_CODE_FALLBACK } from './openai';
import { FALLBACK_CHAT as GEMINI_FALLBACK_CHAT, FALLBACK_IMAGE as GEMINI_FALLBACK_IMAGE, FALLBACK_VIDEO as GEMINI_FALLBACK_VIDEO } from './gemini';
import { FALLBACK_CLAUDE_CHAT } from './anthropic';
import { FALLBACK_KIMI_CHAT } from './kimi';
import { V642_ROSTERS, V642_CREATIVE_ROSTERS } from './providerProfiles';
import { HUB_ONLY_MODELS } from './audioWorker';
import { QWEN_TEXT_MODELS, QWEN_IMAGE_MODELS, WAN_VIDEO_MODELS } from './alibaba';
import { ZAI_VIDEO_MODELS } from './zai';
import type { Provider } from './modelCapabilities';

/** xAI ids the chat surfaces (and therefore the Hub catalog) never offer. One list; App reads it too. */
export const XAI_CHAT_EXCLUDE: readonly string[] = ['grok-4.20-0309-non-reasoning'];

export type ModelKind = 'text' | 'code' | 'image' | 'video' | 'audio';
export type ModelSurface = 'hub' | 'squad' | 'interact' | 'projects' | 'roundtable' | 'compare' | 'code' | 'generate';
export type RosterStatus = 'selectable' | 'planned';

/** The collaboration surfaces that share the text catalog (App `collaborationCatalogs`). */
const COLLAB: ModelSurface[] = ['hub', 'squad', 'interact', 'projects', 'roundtable', 'compare'];

export interface CatalogSource {
  /** Stable id; `registerLiveModels` uses it. */
  id: string;
  provider: Provider;
  kind: ModelKind;
  surfaces: ModelSurface[];
  status: RosterStatus;
  /** The exported constant this source reads — the census guard matches on it. */
  declaredIn: string;
  list: () => ReadonlyArray<{ id: string; label?: string }>;
}

type L = ReadonlyArray<{ id: string; label?: string }>;
export const MODEL_CATALOG_SOURCES: readonly CatalogSource[] = [
  { id: 'xai-chat', provider: 'xai', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'types.ts CHAT_MODELS', list: () => CHAT_MODELS.filter(m => !XAI_CHAT_EXCLUDE.includes(m.id)) },
  { id: 'xai-image', provider: 'xai', kind: 'image', surfaces: ['generate', 'compare'], status: 'selectable', declaredIn: 'types.ts IMAGE_MODELS', list: () => IMAGE_MODELS },
  { id: 'xai-video', provider: 'xai', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'types.ts VIDEO_MODELS', list: () => VIDEO_MODELS },
  { id: 'openai-chat', provider: 'openai', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'openai.ts OPENAI_CHAT_FALLBACK', list: () => OPENAI_CHAT_FALLBACK },
  { id: 'openai-code', provider: 'openai', kind: 'code', surfaces: ['code'], status: 'selectable', declaredIn: 'openai.ts OPENAI_CODE_FALLBACK', list: () => OPENAI_CODE_FALLBACK },
  { id: 'openai-image', provider: 'openai', kind: 'image', surfaces: ['generate', 'compare'], status: 'selectable', declaredIn: 'openai.ts OPENAI_IMAGE_FALLBACK', list: () => OPENAI_IMAGE_FALLBACK },
  { id: 'openai-hub-audio', provider: 'openai', kind: 'audio', surfaces: ['hub', 'squad'], status: 'selectable', declaredIn: 'audioWorker.ts HUB_ONLY_MODELS', list: () => HUB_ONLY_MODELS.map(m => ({ id: m.id, label: m.label })) },
  { id: 'gemini-chat', provider: 'gemini', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'gemini.ts FALLBACK_CHAT', list: () => GEMINI_FALLBACK_CHAT },
  { id: 'gemini-image', provider: 'gemini', kind: 'image', surfaces: ['generate', 'compare'], status: 'selectable', declaredIn: 'gemini.ts FALLBACK_IMAGE', list: () => GEMINI_FALLBACK_IMAGE },
  { id: 'gemini-omni', provider: 'gemini', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'geminiProfiles.ts GEMINI_CURATED_PROFILES', list: () => GEMINI_CURATED_PROFILES.filter(p => p.id === 'gemini-omni-1.1-flash') },
  { id: 'gemini-video', provider: 'gemini', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'gemini.ts FALLBACK_VIDEO', list: () => GEMINI_FALLBACK_VIDEO },
  { id: 'anthropic-chat', provider: 'anthropic', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'anthropic.ts FALLBACK_CLAUDE_CHAT', list: () => FALLBACK_CLAUDE_CHAT },
  { id: 'kimi-chat', provider: 'kimi', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'kimi.ts FALLBACK_KIMI_CHAT', list: () => FALLBACK_KIMI_CHAT },
  { id: 'deepseek-text', provider: 'deepseek', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'providerProfiles.ts V642_ROSTERS', list: () => V642_ROSTERS.deepseek as L },
  { id: 'zai-text', provider: 'zai', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'providerProfiles.ts V642_ROSTERS', list: () => V642_ROSTERS.zai as L },
  { id: 'alibaba-text', provider: 'alibaba', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'providerProfiles.ts V642_ROSTERS', list: () => V642_ROSTERS.alibaba as L },
  { id: 'alibaba-qwen-text', provider: 'alibaba', kind: 'text', surfaces: COLLAB, status: 'selectable', declaredIn: 'alibaba.ts QWEN_TEXT_MODELS', list: () => QWEN_TEXT_MODELS as unknown as L },
  { id: 'zai-image', provider: 'zai', kind: 'image', surfaces: ['generate'], status: 'selectable', declaredIn: 'providerProfiles.ts V642_CREATIVE_ROSTERS', list: () => V642_CREATIVE_ROSTERS.zaiImage as L },
  { id: 'zai-video', provider: 'zai', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'providerProfiles.ts V642_CREATIVE_ROSTERS', list: () => V642_CREATIVE_ROSTERS.zaiVideo as L },
  { id: 'zai-video-catalog', provider: 'zai', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'zai.ts ZAI_VIDEO_MODELS', list: () => ZAI_VIDEO_MODELS as unknown as L },
  { id: 'alibaba-image', provider: 'alibaba', kind: 'image', surfaces: ['generate'], status: 'selectable', declaredIn: 'alibaba.ts QWEN_IMAGE_MODELS', list: () => QWEN_IMAGE_MODELS as unknown as L },
  { id: 'alibaba-image-roster', provider: 'alibaba', kind: 'image', surfaces: ['generate'], status: 'selectable', declaredIn: 'providerProfiles.ts V642_CREATIVE_ROSTERS', list: () => V642_CREATIVE_ROSTERS.alibabaImage as L },
  { id: 'alibaba-video', provider: 'alibaba', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'alibaba.ts WAN_VIDEO_MODELS', list: () => WAN_VIDEO_MODELS as unknown as L },
  { id: 'alibaba-video-roster', provider: 'alibaba', kind: 'video', surfaces: ['generate'], status: 'selectable', declaredIn: 'providerProfiles.ts V642_CREATIVE_ROSTERS', list: () => V642_CREATIVE_ROSTERS.alibabaVideo as L },
];

/**
 * FUTURE INTEGRATIONS. Declare a model here the moment it is planned; it gets a
 * census row (status `planned`, every capability Unknown until audited) before
 * any surface offers it. Move it into a real catalog when it ships.
 */
export const PLANNED_MODELS: ReadonlyArray<{ provider: Provider; model: string; label?: string; kind: ModelKind; surfaces: ModelSurface[]; note: string }> = [];

/* Discovery reconciliation must never invoke modelRoster(): a roster source may
   read discovery for display, and that closes a synchronous selector cycle on
   boot with a stored backlog. Capture only the declared, selectable fallback
   catalogs before discovery state is read; live catalog ids are added below.
   Planned ids are intentionally excluded from "supported" knowledge. */
/* Freeze WHICH declared sources count as support at module evaluation. Resolve
   their values lazily: eager list() calls hit a provider import cycle before
   fallback arrays initialize in the bundled App. */
const knownSources = MODEL_CATALOG_SOURCES.filter(source => source.status === 'selectable');
let declaredKnownIds: Map<Provider, Set<string>> | null = null;
function fallbackKnownIds(): Map<Provider, Set<string>> {
  if (declaredKnownIds) return declaredKnownIds;
  const indexed = new Map<Provider, Set<string>>();
  for (const source of knownSources) {
    const ids = indexed.get(source.provider) ?? new Set<string>();
    for (const model of source.list()) if (model?.id) ids.add(model.id);
    indexed.set(source.provider, ids);
  }
  declaredKnownIds = indexed;
  return indexed;
}

// ── live catalog registration ──────────────────────────────────────────────
const live = new Map<string, Array<{ id: string; label?: string }>>();
/* v6.6.6.5 Gate F — views that list the roster re-render when a live catalog registers. */
let rosterVersion = 0;
const rosterListeners = new Set<() => void>();
export function subscribeRoster(fn: () => void): () => void { rosterListeners.add(fn); return () => rosterListeners.delete(fn); }
export function getRosterVersion(): number { return rosterVersion; }
/** Curated knowledge only, independent of the display roster and discovery. */
export function supportedCatalogIds(provider: Provider): Set<string> {
  /* v6.7 — LISTED IS NOT QUALIFIED. This used to fold EVERY live-listed id in, so a model the provider merely returned read as
     "supported" the moment it appeared — with no contract, profile or price behind it, and never as New. A live-registered id now
     counts only if LocAI holds verified facts for it (an exact contract or a curated profile); the price gate in
     `modelDiscovery.reconcileRawId` then decides whether it may be called supported. Anything else stays what it is: New. */
  const ids = new Set(fallbackKnownIds().get(provider) ?? []);
  for (const source of MODEL_CATALOG_SOURCES) {
    if (source.provider !== provider || source.status !== 'selectable') continue;
    for (const model of live.get(source.id) ?? []) {
      if (exactContractFor(provider, model.id) || profileFor(provider, model.id)?.curated) ids.add(model.id);
    }
  }
  return ids;
}

/** Shared production admission: listing alone never authorizes a picker. */
export function modelSelectable(provider: Provider | 'gpt', model: string, surface: ModelSurface): boolean {
  const p = provider === 'gpt' ? 'openai' : provider;
  seedProviderProfiles();
  seedStaticIncumbentProfilesIfMissing({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: GEMINI_FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT });
  const seed = seedFor(p, model);
  let profile = profileFor(p, model);
  const contract = exactContractFor(p, model);
  if (tombstones().some(t => t.provider === p && t.model === model) || seed?.state === 'retired' || authoritativeLifecycle(p, model) === 'retired' || contract?.lifecycle === 'retired') return false;
  if (p === 'gemini' && model === 'gemini-2.5-flash-image') return false;
  const declared = MODEL_CATALOG_SOURCES.filter(src => src.provider === p && src.status === 'selectable' && src.list().some(m => m.id === model));
  // Existing static creative integrations compose an exact profile from their declared surface contract.
  // Raw live rows never participate in this seeding path.
  if (!profile && declared.some(src => src.kind === 'image' || src.kind === 'video' || src.kind === 'audio') && pricingAuthorityFor(p, model).resolved) {
    profile = { id: model, provider: p, label: model, curated: true, lifecycle: 'ga',
      modalities: { text: true, image: 'unknown', video: 'unknown', audio: declared.some(src => src.kind === 'audio') ? true : 'unknown', file: 'unknown' },
      output: { text: declared.some(src => src.kind === 'audio') ? true : 'unknown', image: declared.some(src => src.kind === 'image'), video: declared.some(src => src.kind === 'video'), audio: false, file: false },
      tools: { functionCalling: 'unknown', structuredOutput: 'unknown', streaming: 'unknown', contextCache: 'unknown', hostedWebSearch: 'unknown' }, limits: {}, pricing: { basis: 'unknown', note: 'Resolved through canonical exact creative pricing.' } };
    registerProfile(profile);
  }
  if (declared.length && !declared.some(src => src.surfaces.includes(surface))) return false;
  // Intentionally curated dynamic aliases remain selectable, with unresolved price/config made explicit.
  if (p === 'gemini' && seed?.state === 'alias' && declared.length) return true;
  if (!contract && !profile?.curated) return false;
  if (!pricingAuthorityFor(p, model).resolved) return false;
  if (!declared.length) {
    /* v6.8.8.5 session 4 (Gate G): an image or video model's record says its kind; the name decides only without one. */
    const cls = modelClassFrom(p, model);
    if (surface === 'generate') return profile?.output.image === true || profile?.output.video === true;
    if (cls !== 'chat') return false;
    return contract?.output.includes('text') === true || profile?.output.text === true;
  }
  return true;
}
export function selectableModels<T extends { id: string }>(provider: Provider | 'gpt', models: readonly T[], surface: ModelSurface): T[] {
  return models.filter(m => modelSelectable(provider, m.id, surface));
}

/**
 * App calls this whenever a live provider catalog loads. Live ids join the
 * roster with the source's provider/kind/surfaces, marked `live`, so the census
 * covers exactly what the running app offers — including ids no static table
 * names yet.
 */
export function registerLiveModels(sourceId: string, models: ReadonlyArray<{ id: string; label?: string }>): void {
  if (!MODEL_CATALOG_SOURCES.some(s => s.id === sourceId)) throw new Error(`registerLiveModels: unknown catalog source "${sourceId}" — declare it in MODEL_CATALOG_SOURCES.`);
  live.set(sourceId, models.filter(m => !!m?.id).map(m => ({ id: m.id, label: m.label })));
  rosterVersion++; rosterListeners.forEach(fn => fn());
}

export interface RosterEntry {
  provider: Provider;
  model: string;
  label: string;
  kinds: ModelKind[];
  surfaces: ModelSurface[];
  status: RosterStatus;
  /** Every source that lists this id (static table name, `live:<source>`, or `planned`). */
  sources: string[];
  /** True only when a live provider catalog returned it and no static table names it. */
  liveOnly: boolean;
}

/** Every model LocAI can present on any surface, merged by provider+id. */
export function modelRoster(): RosterEntry[] {
  const out = new Map<string, RosterEntry>();
  const add = (provider: Provider, m: { id: string; label?: string }, kind: ModelKind, surfaces: ModelSurface[], status: RosterStatus, source: string, isLive: boolean) => {
    const k = `${provider}:${m.id}`;
    const e = out.get(k);
    if (!e) {
      out.set(k, { provider, model: m.id, label: m.label || m.id, kinds: [kind], surfaces: [...surfaces], status, sources: [source], liveOnly: isLive });
      return;
    }
    if (!e.kinds.includes(kind)) e.kinds.push(kind);
    for (const s of surfaces) if (!e.surfaces.includes(s)) e.surfaces.push(s);
    if (!e.sources.includes(source)) e.sources.push(source);
    if (status === 'selectable') e.status = 'selectable';
    if (!isLive) e.liveOnly = false;
  };
  for (const src of MODEL_CATALOG_SOURCES) {
    for (const m of src.list()) if (m?.id) add(src.provider, m, src.kind, src.surfaces, src.status, src.declaredIn, false);
    for (const m of live.get(src.id) ?? []) add(src.provider, m, src.kind, src.surfaces, modelSelectable(src.provider, m.id, src.surfaces[0]) ? src.status : 'planned', `live:${src.id}`, true);
  }
  for (const p of PLANNED_MODELS) add(p.provider, { id: p.model, label: p.label }, p.kind, p.surfaces, 'planned', 'planned', false);
  return [...out.values()];
}

/** The Hub-selectable subset — what the Hub role picker can offer. */
export function staticHubRoster(): Array<{ provider: Provider; model: string; label: string; source: string }> {
  return modelRoster().filter(e => e.surfaces.includes('hub') && e.status === 'selectable' && modelSelectable(e.provider, e.model, 'hub'))
    .map(e => ({ provider: e.provider, model: e.model, label: e.label, source: e.sources.join(' + ') }));
}
