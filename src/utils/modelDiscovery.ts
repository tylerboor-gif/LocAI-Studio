export const OPEN_NEW_MODELS_EVENT='locai:open-new-models';
// ── modelDiscovery.ts (v6.6.6.5 Gates C/D/E) — DISCOVERY ≠ SUPPORT ────────────
//
// Provider raw catalog → detect ids LocAI does not know → record the discovery
// → only THEN does curation decide what a picker shows. Detection is
// deterministic and free; integration is staged and evidence-gated through a
// portable Qualification Packet. Nothing here mutates production support.

import { supportedCatalogIds, subscribeRoster, type ModelSurface } from './hubRoster';
import { noteCatalogChecked } from './modelCheck';
import { exactCreativePrice } from './exactPricing';
import { publishedTextPrices, PRICE_SOURCES } from './pricingProvenance';
import { PROVIDER_CONSOLES } from './providerConsole';
import { numbersIn } from './tai/browser/webTables';
import { contractsOf, exactContractFor } from '../data/exactModelContracts';
import { hubModelContract } from './hubModelContract';
import type { Provider } from './modelCapabilities';
import { authoritativeLifecycle } from './modelLifecycle';
import { profileFor } from './modelProfile';
import { generativeSentFields, type GenerativeField } from './wireFields';
import { OPENAI_LIVE_MODEL } from '../../scripts/openai-live-wire.mjs';
import { GEMINI_LIVE_MODELS } from '../../scripts/gemini-live-wire.mjs';
import { XAI_VOICE_MODEL } from './tai/xaiRealtimeProtocol';
import { modelClassFrom, seedFor, ALERTING_CLASSES, HUB_CANDIDATE_CLASSES, type LifecycleState, type ModelClass } from '../data/modelLifecycleRegistry';

export type QualificationState = 'discovered' | 'unqualified' | 'researched' | 'candidate' | 'qualified' | 'supported';
export const QUALIFICATION_STATES: readonly QualificationState[] = ['discovered', 'unqualified', 'researched', 'candidate', 'qualified', 'supported'];

/**
 * v6.7 §13.2 — the machine-readable facts a provider RETURNED for a model, kept for later qualification. Every field is optional and an
 * absent one stays UNKNOWN: nothing is inferred from a neighbouring model or family, and nothing here is a support claim.
 */
export interface RawModelFacts {
  displayName?: string;
  /** Provider-reported capabilities / generation methods, as the provider named them. */
  capabilities?: string[];
  /** Release / created_at as the provider supplied it. */
  releasedAt?: string;
  maxInputTokens?: number;
  maxOutputTokens?: number;
  observedAvailability: 'listed';
  sourceEndpoint?: string;
  fetchedAt: number;
  /** Account/project scope when availability is account-dependent. */
  accountScope?: string;
  /** A bounded, string-valued subset of the raw provider row needed for later qualification (never credentials, never prompts). */
  raw?: Record<string, string | number | boolean>;
}
/** One raw catalog entry: an id, or an id with the facts the provider returned alongside it. */
export interface RawModelRow {
  id: string; displayName?: string; capabilities?: readonly string[]; releasedAt?: string;
  maxInputTokens?: number; maxOutputTokens?: number; raw?: Record<string, unknown>;
}

export interface DiscoveredModel {
  provider: Provider;
  /** v6.7 §13.2 — what the provider said about this exact id (see RawModelFacts). Unknown when the provider said nothing. */
  facts?: RawModelFacts;
  model: string;
  firstSeenAt: number;
  lastSeenAt: number;
  /** Where it was seen: the provider's raw model list, before LocAI curation. */
  source: 'raw-catalog';
  account?: string;
  state: QualificationState;
  dismissed?: boolean;
  /** v6.6.6.6 Gate D — reconciled lifecycle. Only 'new' is New / Unqualified. */
  lifecycle: LifecycleState;
  /** v6.6.6.6 Gate D5 — modality class; non-chat is recorded, never a Hub candidate. */
  modelClass: ModelClass;
  aliasOf?: string;
  replacement?: string;
  sunsetAt?: string;
  lifecycleSource?: string;
  /** v6.8.8.5 session 4 (Gate D): seen in the first list LocAI ever read from this provider. A baseline id is pending
   *  (it is on New models) but is never fresh news: only an id that appears in a later read of the provider is. */
  baseline?: true;
}

/* v6.6.6.6 Gate D — every raw id is RECORDED (provider offers it) and
   RECONCILED against the lifecycle registry (LocAI knows / supports it). The
   v6.6.6.5 filter that silently discarded non-chat ids is gone: image, video,
   audio, realtime and embedding ids are kept with their class. */
const DATED_SNAPSHOT = /-(?:\d{4}-\d{2}-\d{2}|\d{8}|\d{4})$/;

const KEY = 'locai:model-discovery:v1';
const TOMBSTONES_KEY = 'locai:model-tombstones:v1';
const PACKETS_KEY = 'locai:model-qualification-packets:v1';
/* v6.8.8.5 session 4 (Gate D): the providers whose first list has been read (provider → when). Cause of the first-sweep
   flood: with no acknowledgement stored the watermark is 0, so every id of a provider's first read counted as fresh and
   TIA announced the whole catalog. The first read of each provider is now a baseline, per provider, so a provider newly
   checked (DeepSeek, Z.ai, Alibaba) does not flood either. A provider that already has records is not baselined again. */
const BASELINE_KEY = 'locai.discovery.baselineRead.v1';
function baselineReads(): Record<string, number> { try { const v = JSON.parse(localStorage.getItem(BASELINE_KEY) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } }
function noteBaselineRead(provider: Provider, at: number): void {
  const reads = baselineReads(); if (reads[provider]) return;
  try { localStorage.setItem(BASELINE_KEY, JSON.stringify({ ...reads, [provider]: at })); } catch { /* storage unavailable */ }
}
/* v6.8.8.12 s2B (0.3). Cause (Ty 12-23, 79 cards on New models): every fact TIA wrote told every reader "something changed", so
   each write re-read the registries for all 79 cards. A change now says which model it is about, and whether the list itself can have
   changed (`list`) or only that model's facts and flags; no `change` means anything may have. */
export interface ModelChange { key: string; list: boolean }
export type ModelListener = (change?: ModelChange) => void;
const keyOfModel = (provider: string, model: string) => `${provider === 'gpt' ? 'openai' : provider}:${model}`;
const listeners = new Set<ModelListener>();
const modelRevisions = new Map<string, number>();
let everyRevision = 0, offRoster: (() => void) | null = null;
/** Changes when this model's record, facts or drafts do, or when anything may have. */
export const modelRevision = (key: string): number => everyRevision + (modelRevisions.get(key) ?? 0);
function notify(change?: ModelChange): void {
  if (change) modelRevisions.set(change.key, (modelRevisions.get(change.key) ?? 0) + 1); else everyRevision++;
  listeners.forEach(fn => fn(change));
}
let cache: DiscoveredModel[] | null = null;
function load(): DiscoveredModel[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? '[]') as DiscoveredModel[]; } catch { cache = []; }
  /* Migration is the explicit write path for legacy discoveries and seeded
     retirements. Complete the cache before notifying a subscriber. */
  const known = new Map<Provider, Set<string>>();
  for (const d of cache) {
    if (!known.has(d.provider)) known.set(d.provider, knownIds(d.provider));
    persistRetirement(d.provider, d.model, known.get(d.provider)!);
  }
  const migrated = reconcileStored(cache);
  cache = migrated.list;
  if (migrated.changed) save(cache);
  return cache;
}
function save(list: DiscoveredModel[], change?: ModelChange) {
  const serialized = JSON.stringify(list.slice(-2000));
  try {
    if (localStorage.getItem(KEY) === serialized) { cache = list; return; }
  } catch { /* storage unavailable; compare the in-memory snapshot below */
    if (JSON.stringify(cache?.slice(-2000)) === serialized) { cache = list; return; }
  }
  cache = list;
  try { localStorage.setItem(KEY, serialized); } catch { /* storage unavailable */ }
  notify(change);
}
export function subscribeDiscoveries(fn: ModelListener): () => void {
  /* Roster changes (a model integrated / registered) re-notify, so New → Supported shows without rediscovery. */
  if (!listeners.size) offRoster = subscribeRoster(() => notify());
  listeners.add(fn);
  return () => { listeners.delete(fn); if (!listeners.size) { offRoster?.(); offRoster = null; } };
}

// ── D4 — durable tombstones ────────────────────────────────────────────────
type Tombstone = { provider: string; model: string; at: number; sunsetAt?: string; replacement?: string; source: string };
function loadTombstones(): Tombstone[] {
  try { return JSON.parse(localStorage.getItem(TOMBSTONES_KEY) ?? '[]') as Tombstone[]; } catch { return []; }
}
/** Retire an id durably. It never becomes New again, whatever a catalog lists. */
export function tombstoneModel(provider: string, model: string, info: Omit<Tombstone, 'provider' | 'model' | 'at'>, now = Date.now()): void {
  const list = loadTombstones();
  if (list.some(t => t.provider === provider && t.model === model)) return;
  try { localStorage.setItem(TOMBSTONES_KEY, JSON.stringify([...list, { provider, model, at: now, ...info }])); } catch { /* */ }
  notify();   // readers re-reconcile: Supported → Retired with no rediscovery
}
export function tombstones(): Tombstone[] { return loadTombstones(); }

/** Only mutation/migration paths persist lifecycle retirement. Read selectors stay pure. */
function persistRetirement(provider: Provider, id: string, known: Set<string>): void {
  if (loadTombstones().some(t => t.provider === provider && t.model === id)) return;
  const seed = seedFor(provider, id);
  const profileLife = known.has(id) ? authoritativeLifecycle(provider, id) : undefined;
  if (seed?.state !== 'retired' && profileLife !== 'retired') return;
  const info = { sunsetAt: seed?.sunsetAt, replacement: seed?.replacement, source: seed?.source ?? 'LocAI model profile lifecycle' };
  try { localStorage.setItem(TOMBSTONES_KEY, JSON.stringify([...loadTombstones(), { provider, model: id, at: Date.now(), ...info }])); } catch { /* */ }
}

/** v6.7 — why an id has no resolvable price, or undefined when it does (text tokens, or an exact image/video/audio/Omni rate). */
export interface PricingAuthority { resolved: boolean; kind: 'exact-rate' | 'creative-rate' | 'not-metered' | 'unresolved'; reason?: string }
/**
 * v6.7 — is the model's PRICING AUTHORITY resolved? Not "is some number positive". Resolved means one of:
 *   · an exact published rate (the ledger's own check), or an exact image / video / audio / Omni rate; or
 *   · an EXPLICIT `not-metered` declaration on the model's profile (free / local / self-hosted) — supportable with no dollar rate.
 * A remote metered model with no resolved authority is `unresolved` and can never be Supported; it never borrows a neighbour's rate.
 */
export function pricingAuthorityFor(provider: Provider, id: string): PricingAuthority {
  const row = publishedTextPrices([{ provider: (provider === 'openai' ? 'gpt' : provider) as never, model: id }])[0];
  if (row?.status === 'exact') return { resolved: true, kind: 'exact-rate' };
  if (exactCreativePrice(provider, id).status === 'exact') return { resolved: true, kind: 'creative-rate' };
  if (profileFor(provider, id)?.pricing?.basis === 'not-metered') return { resolved: true, kind: 'not-metered' };
  return { resolved: false, kind: 'unresolved', reason: `no resolved pricing authority for "${id}" (a remote metered model needs an exact rate; a free/local one must be declared not-metered)` };
}
function priceGap(provider: Provider, id: string): string | undefined {
  const a = pricingAuthorityFor(provider, id);
  return a.resolved ? undefined : `${a.reason} — supported requires it`;
}

/** Every id LocAI already supports for a provider (curated catalogs and exact contracts — NOT merely-listed live ids). */
function knownIds(provider: Provider): Set<string> {
  return supportedCatalogIds(provider);
}

export interface Reconciled {
  lifecycle: LifecycleState;
  modelClass: ModelClass;
  aliasOf?: string;
  replacement?: string;
  sunsetAt?: string;
  lifecycleSource?: string;
}

/**
 * D3 — reconcile ONE raw id against LocAI's lifecycle knowledge. Order matters:
 * a tombstone outranks everything (a retired slug a provider still lists stays
 * dead); seeded retirement is persisted by mutation/migration; deprecated outranks
 * supported (it must not look shiny); then supported; then aliases; then
 * intentionally-ignored families; only what is left is genuinely 'new'.
 */
/* v6.8.8.5 session 4 (Gate G): the class is read from the provider's facts first, the name second (modelClassFrom); it was
   read from the name only, so the facts recorded beside the id were ignored. */
export function reconcileRawId(provider: Provider, id: string, known = knownIds(provider), facts?: Pick<RawModelFacts, 'capabilities'>): Reconciled {
  const modelClass = modelClassFrom(provider, id, facts);
  const tomb = loadTombstones().find(t => t.provider === provider && t.model === id);
  if (tomb) return { lifecycle: 'retired', modelClass, sunsetAt: tomb.sunsetAt, replacement: tomb.replacement, lifecycleSource: tomb.source };
  const seed = seedFor(provider, id);
  const profileLife = known.has(id) ? authoritativeLifecycle(provider, id) : undefined;
  if (seed?.state === 'retired' || profileLife === 'retired') {
    const info = { sunsetAt: seed?.sunsetAt, replacement: seed?.replacement, source: seed?.source ?? 'LocAI model profile lifecycle' };
    return { lifecycle: 'retired', modelClass, sunsetAt: info.sunsetAt, replacement: info.replacement, lifecycleSource: info.source };
  }
  if (seed?.state === 'deprecated' || profileLife === 'deprecated') return { lifecycle: 'deprecated', modelClass, sunsetAt: seed?.sunsetAt, replacement: seed?.replacement, lifecycleSource: seed?.source ?? 'LocAI model profile lifecycle' };
  /* A declared rolling alias stays an ALIAS even when LocAI lists it: its
     pricing/contract must follow the resolved model (Gate F), never be read
     as the alias's own. It is not New either way. */
  if (seed?.state === 'alias') return { lifecycle: 'alias', modelClass, aliasOf: seed.aliasOf, lifecycleSource: seed.source };
  if (known.has(id) || exactContractFor(provider, id)) {
    /* v6.7 STANDING RULE — a model is not `supported` until its price resolves. A known id with no exact published rate is listed but
       NOT supportable yet; it says why, and never borrows a neighbour's rate to look finished. */
    const gap = priceGap(provider, id);
    if (gap) return { lifecycle: 'known-unsupported', modelClass, lifecycleSource: `Known to LocAI but not supportable yet: ${gap}` };
    return { lifecycle: 'supported', modelClass, lifecycleSource: 'LocAI roster / exact contract' };
  }
  // A registered exact profile is already known to LocAI even if this account's
  // selectable roster has not registered it yet. Knowledge is not eligibility.
  if (profileFor(provider, id)) return { lifecycle: 'known-unsupported', modelClass, lifecycleSource: 'LocAI exact model profile (not selectable here)' };
  const base = id.replace(DATED_SNAPSHOT, '');
  if (base !== id && (known.has(base) || exactContractFor(provider, base))) return { lifecycle: 'alias', modelClass, aliasOf: base, lifecycleSource: 'dated snapshot of a supported id' };
  if (seed) return { lifecycle: seed.state, modelClass, replacement: seed.replacement, lifecycleSource: seed.source };
  if (!ALERTING_CLASSES.includes(modelClass)) return { lifecycle: 'ignored', modelClass, lifecycleSource: 'non-alerting class (embedding / moderation / internal)' };
  if (base !== id) return { lifecycle: 'alias', modelClass, aliasOf: base, lifecycleSource: 'dated snapshot (base unresolved)' };
  // v6.8.8.13 s5 (Gate B2): a voice TIA's own cards already speak with is not new. Its price is by the minute or by the session, kept with the card.
  if (TIA_VOICES[provider]?.includes(id)) return { lifecycle: 'supported', modelClass, lifecycleSource: 'One of TIA\'s cloud voices' };
  return { lifecycle: 'new', modelClass };
}
const TIA_VOICES: Partial<Record<Provider, readonly string[]>> = { openai: [OPENAI_LIVE_MODEL], gemini: GEMINI_LIVE_MODELS, xai: [XAI_VOICE_MODEL] };

const storedFacts = (provider: Provider, id: string): RawModelFacts | undefined => load().find(d => d.provider === provider && d.model === id)?.facts;
/** v6.8.8.5 session 4 (Gate G): the kind of a model as LocAI knows it: its record, else what its provider's list said when it
 *  was seen (the stored discovery's facts), else its name. For callers that hold only a provider and an id. */
export function modelClassFor(provider: Provider | 'gpt', id: string): ModelClass {
  const p: Provider = provider === 'gpt' ? 'openai' : provider;
  return modelClassFrom(p, id, storedFacts(p, id));
}

/** Alerts the New Models pill: genuinely new AND in a LocAI-relevant modality family. */
export function isDiscoveryCandidate(provider: Provider, id: string, known = knownIds(provider)): boolean {
  if (!id) return false;
  const r = reconcileRawId(provider, id, known, storedFacts(provider, id));
  return r.lifecycle === 'new' && ALERTING_CLASSES.includes(r.modelClass);
}
/** Eligible to be qualified for the Hub (chat-class). Non-chat alerts are qualified for their own surfaces. */
export function isHubCandidate(d: Pick<DiscoveredModel, 'modelClass'>): boolean {
  return HUB_CANDIDATE_CLASSES.includes(d.modelClass);
}

/**
 * Record a provider's RAW model list. Call it with the ids exactly as the
 * provider returned them, before any curation. EVERY id is recorded and
 * reconciled. Returns the newly-seen New Models alert candidates (none on a provider's first, baseline read).
 * Safe to call repeatedly; it never throws.
 */
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
function factsFrom(row: RawModelRow, ctx: { account?: string; endpoint?: string }, now: number): RawModelFacts {
  const raw: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(row.raw ?? {})) if (['string', 'number', 'boolean'].includes(typeof v) && Object.keys(raw).length < 12) raw[k] = typeof v === 'string' ? v.slice(0, 240) : (v as number | boolean);
  return {
    ...(row.displayName ? { displayName: String(row.displayName).slice(0, 120) } : {}),
    ...(row.capabilities?.length ? { capabilities: row.capabilities.map(String).slice(0, 24) } : {}),
    ...(row.releasedAt ? { releasedAt: String(row.releasedAt) } : {}),
    ...(num(row.maxInputTokens) ? { maxInputTokens: num(row.maxInputTokens) } : {}),
    ...(num(row.maxOutputTokens) ? { maxOutputTokens: num(row.maxOutputTokens) } : {}),
    observedAvailability: 'listed', fetchedAt: now,
    ...(ctx.endpoint ? { sourceEndpoint: ctx.endpoint } : {}),
    ...(ctx.account ? { accountScope: ctx.account } : {}),
    ...(Object.keys(raw).length ? { raw } : {}),
  };
}

export function recordRawCatalog(provider: Provider, rawIds: ReadonlyArray<string | RawModelRow>, ctx: { account?: string; now?: number; endpoint?: string } = {}): DiscoveredModel[] {
  try {
    const now = ctx.now ?? Date.now();
    // ids stay the canonical key; a row additionally carries the provider's facts for that id
    const rows = new Map<string, RawModelRow | undefined>();
    for (const x of rawIds) {
      const id = typeof x === 'string' ? x : x?.id;
      if (typeof id === 'string' && id) rows.set(id, typeof x === 'string' ? rows.get(id) : x);
    }
    const list = [...load()];
    const known = knownIds(provider);
    const fresh: DiscoveredModel[] = [];
    const baseline = !baselineReads()[provider] && !list.some(d => d.provider === provider);   // v6.8.8.5 session 4 (Gate D)
    for (const id of rows.keys()) {
      const facts = rows.get(id) ? factsFrom(rows.get(id)!, ctx, now) : undefined;
      persistRetirement(provider, id, known);
      const existing = list.find(d => d.provider === provider && d.model === id);
      const r = reconcileRawId(provider, id, known, { ...existing?.facts, ...facts });
      if (existing) {
        const next = canonicalDiscovery(existing, r);
        // a later sighting refreshes the facts it supplies; it never erases facts an earlier sighting recorded
        list[list.indexOf(existing)] = { ...next, lastSeenAt: now, ...(facts || existing.facts ? { facts: { ...existing.facts, ...facts } as RawModelFacts } : {}) };
        continue;
      }
      const d: DiscoveredModel = { provider, model: id, firstSeenAt: now, lastSeenAt: now, source: 'raw-catalog', account: ctx.account, ...(facts ? { facts } : {}),
        state: r.lifecycle === 'supported' ? 'supported' : 'discovered', ...r, ...(baseline ? { baseline: true as const } : {}) };
      list.push(d);
      if (!baseline && r.lifecycle === 'new' && ALERTING_CLASSES.includes(r.modelClass)) fresh.push(d);
    }
    /* Gate D: an empty first read is no baseline (else the next read's whole catalog came back fresh and TIA announced it). */
    if (rows.size) noteBaselineRead(provider, now);
    save(list);
    noteCatalogChecked(provider, now);   // v6.8.7.5 Gate 10 — the top-bar pill shows when a list was last read
    return fresh;
  } catch { return []; }
}
/**
 * v6.6.6.6 Gate D — LIFECYCLE MOVES WITHOUT REDISCOVERY. A stored record is
 * re-reconciled every time it is read, so New → Supported (LocAI integrated
 * it) and Supported → Retired (a tombstone or a retired lifecycle) take effect
 * immediately, without waiting for the provider catalog to be fetched again.
 */
const reconciledFields = ['lifecycle', 'modelClass', 'state', 'aliasOf', 'replacement', 'sunsetAt', 'lifecycleSource'] as const;
/** A reconciliation owns these fields, including their absence. */
function canonicalDiscovery(d: DiscoveredModel, r: Reconciled): DiscoveredModel {
  const state: QualificationState = r.lifecycle === 'supported' ? 'supported' : d.state === 'supported' ? 'discovered' : d.state;
  return { ...d, lifecycle: r.lifecycle, modelClass: r.modelClass, state,
    aliasOf: r.aliasOf, replacement: r.replacement, sunsetAt: r.sunsetAt, lifecycleSource: r.lifecycleSource };
}
function reconcileStored(list: DiscoveredModel[]): { list: DiscoveredModel[]; changed: boolean } {
  const known = new Map<Provider, Set<string>>();
  let changed = false;
  const out = list.map(d => {
    if (!known.has(d.provider)) known.set(d.provider, knownIds(d.provider));
    const r = reconcileRawId(d.provider, d.model, known.get(d.provider)!, d.facts);
    const next = canonicalDiscovery(d, r);
    if (reconciledFields.every(field => next[field] === d[field])) return d;
    changed = true;
    return next;
  });
  return { list: out, changed };
}
export function discoveries(opts: { includeDismissed?: boolean } = {}): DiscoveredModel[] {
  const { list, changed } = reconcileStored(load());
  if (changed) save(list);
  return list.filter(d => opts.includeDismissed || !d.dismissed).sort((a, b) => b.firstSeenAt - a.firstSeenAt);
}
/** Models that light the top-bar indicator: genuinely NEW ids in an alerting modality family, not yet supported or dismissed. */
export function pendingDiscoveries(): DiscoveredModel[] {
  return discoveries().filter(d => d.lifecycle === 'new' && ALERTING_CLASSES.includes(d.modelClass) && d.state !== 'supported');
}
/* v6.7 — NOTIFICATION state is separate from QUALIFICATION lifecycle. An unqualified model stays `new` in lifecycle terms until LocAI has
   qualified it, but it must not shout "brand new" forever. One persisted watermark (the last time the owner looked at the New Models
   popover) splits the SAME canonical discovery records into FRESH (first seen after it) and BACKLOG (discovered earlier, still awaiting
   qualification). No second discovery store: `firstSeenAt` is already persisted on each record. */
const ACK_KEY = 'locai.discovery.ackAt.v1';
export function lastDiscoveryAck(): number { try { return Number(localStorage.getItem(ACK_KEY) ?? 0) || 0; } catch { return 0; } }
export function acknowledgeDiscoveries(at = Date.now()): void {
  try { localStorage.setItem(ACK_KEY, String(at)); } catch { /* storage unavailable */ }
  notify({ key: '', list: false });   // his look at the list: no model changed
}
/* v6.8.8.5 session 4 (Gate D): a baseline id (the provider's first list) is backlog, never fresh; see BASELINE_KEY. */
export function freshDiscoveries(): DiscoveredModel[] { const ack = lastDiscoveryAck(); return pendingDiscoveries().filter(d => !d.baseline && d.firstSeenAt > ack); }
export function backlogDiscoveries(): DiscoveredModel[] { const ack = lastDiscoveryAck(); return pendingDiscoveries().filter(d => d.baseline || d.firstSeenAt <= ack); }

/** D5 — new non-chat ids in alerting families: they DO count toward the pill, but are never Hub candidates. */
export function nonChatDiscoveries(): DiscoveredModel[] {
  return pendingDiscoveries().filter(d => !isHubCandidate(d));
}
/** Owner-facing reconciliation summary per provider (offers / knows / supports / new). */
export function lifecycleSummary(provider?: Provider): Record<LifecycleState, number> & { offered: number } {
  const rows = load().filter(d => !provider || d.provider === provider);
  const out = { offered: rows.length, supported: 0, 'known-unsupported': 0, alias: 0, deprecated: 0, retired: 0, ignored: 0, new: 0 } as Record<LifecycleState, number> & { offered: number };
  for (const d of rows) out[d.lifecycle]++;
  return out;
}
export function setDiscoveryState(provider: Provider, model: string, patch: Partial<Pick<DiscoveredModel, 'state' | 'dismissed'>>): void {
  save(load().map(d => d.provider === provider && d.model === model ? { ...d, ...patch } : d), { key: keyOfModel(provider, model), list: true });
}
/** Drop the in-memory cache so the next read reloads (and re-reconciles) storage. */
export function __reloadDiscoveriesForTests(): void { cache = null; }
export function __resetDiscoveriesForTests(): void { cache = []; save([]); try { localStorage.removeItem(ACK_KEY); localStorage.removeItem(BASELINE_KEY); } catch { /* */ } try { localStorage.removeItem(PACKETS_KEY); localStorage.removeItem(TOMBSTONES_KEY); } catch { /* */ } }

// ── Gate E — the portable Qualification Packet ────────────────────────────
export type PacketSurface = Extract<ModelSurface, 'interact' | 'projects' | 'roundtable' | 'hub'>;
export interface PacketFact {
  value: string | number | null; status: 'known' | 'unknown'; source?: string;
  /* v6.8.8 Gate A (TIA prepares the packet, analyst/packet.ts) — optional, so every older packet reads as before. */
  /** who filled it: TIA from her web lookup, or Ty by hand */
  by?: 'tia' | 'ty';
  /** the page the value was read from, its title, and when LocAI read it (epoch ms) */
  sourceUrl?: string; sourceTitle?: string; fetchedAt?: number;
  /** the value as the page states it ("$2.00 per 1M input tokens"), when `value` is the number taken from it */
  stated?: string;
  /** v6.8.8.12 s2A (B2): the passage of the page the value was read from, as read: what the Decision check looks at */
  passage?: string;
  /** every page read for this fact, kept for "unknown after looking" */
  pagesRead?: string[];
  /** when TIA looked (epoch ms) */
  lookedAt?: number;
  /** a price TIA found: kept here, NOT as the value, until Ty confirms it (status stays 'unknown' until then) */
  candidate?: { stated: string; amount?: number; sourceUrl: string; sourceTitle: string; fetchedAt: number;
    /** v6.8.8.5 session 3 (Gate C1): the provider's address that redirected to sourceUrl */
    requestedUrl?: string; /** v6.8.8.12 s2A (B2): the passage it was read from */ passage?: string };
  /** when Ty confirmed a price TIA found (epoch ms) */
  confirmedAt?: number;
  /** v6.8.8.5 session 3 (Gate C1): why TIA left it unknown, in words ("the search was refused: …", "two prices were read
   *  and the page does not say which is the input price"). Shown on the card beside "unknown after looking". */
  why?: string;
}
export const PRICE_FIELDS: readonly PacketField[] = ['pricing.input', 'pricing.output', 'pricing.cachedInput', 'pricing.tools'];
export const isPriceField = (f: string): boolean => (PRICE_FIELDS as readonly string[]).includes(f);
export const PACKET_FIELDS = [
  'modalities.input', 'modalities.output', 'limits.context', 'limits.maxOutput', 'reasoning.effortLevels', 'reasoning.defaultEffort',
  'thinking', 'temperature', 'tools.functionCalling', 'tools.structuredOutput', 'tools.hosted', 'transport.restrictions',
  'pricing.input', 'pricing.output', 'pricing.cachedInput', 'pricing.tools', 'lifecycle.aliases', 'lifecycle.deprecation',
] as const;
export type PacketField = typeof PACKET_FIELDS[number];
/* v6.8.8.5 session 5 (X6): a model's price modes, entered with their source. OpenAI's pages for GPT-6.2 Sol and Astra state
   a cache-write price, a long-context tier (above 272K input tokens: input and cache rates double, output 1.5 times), Batch
   at 50% and Fast at twice the standard rate; the card had four price fields only. These are optional (a provider that
   states no such mode leaves them empty), never needed for Mark ready, never gathered by TIA in this build, and they reach
   the record through the brief: the writer puts each in the record's pricing (cacheWrite, longContext, batch, fastMode). */
export const PRICE_MODE_FIELDS = ['pricing.cacheWrite', 'pricing.longContext', 'pricing.batch', 'pricing.fast'] as const;
export type PriceModeField = typeof PRICE_MODE_FIELDS[number];
export const isPriceModeField = (f: string): f is PriceModeField => (PRICE_MODE_FIELDS as readonly string[]).includes(f);
export interface QualificationPacket {
  id: string;
  provider: Provider;
  model: string;
  discovery: { firstSeenAt: number; source: 'raw-catalog'; account?: string };
  state: QualificationState;
  /** v6.8.8.5 session 4 (Gate G): an image or video model also keeps the facts its request needs (wireFields GENERATIVE_FIELDS).
   *  A packet written before has none of them, so each is optional. */
  facts: Record<PacketField, PacketFact> & Partial<Record<GenerativeField, PacketFact>> & /** session 5 (X6) */ Partial<Record<PriceModeField, PacketFact>>;
  confidence: 'low' | 'medium' | 'high';
  recommendedTests: string[];
  recommendedCanary?: string;
  /** Every surface the packet has been handed to, in order — research is never repeated. */
  routedTo: Array<{ surface: PacketSurface; at: number }>;
  drafts?:Partial<Record<PacketSurface,{text:string;openedAt:number;updatedAt:number;visible:boolean}>>;
  createdAt: number;
  updatedAt: number;
}
/* v6.8.8.12 s2B (0.3): the parsed packets are kept for as long as storage holds the same text. Before, every read parsed the whole
   store again (each packet carries the passages of its pages), many times per card. Readers never change what they are given. */
let packetText: string | null = null, packetList: QualificationPacket[] = [];
function loadPackets(): QualificationPacket[] {
  try {
    const raw = localStorage.getItem(PACKETS_KEY);
    if (raw === null) return [];
    if (raw !== packetText) { packetList = JSON.parse(raw) as QualificationPacket[]; packetText = raw; }
    return packetList;
  } catch { return []; }
}
/** `id`: the one packet this write is about. */
function packetChanged(p: readonly QualificationPacket[], id?: string): void { const one = id ? p.find(x => x.id === id) : undefined; notify(one && { key: keyOfModel(one.provider, one.model), list: false }); }
function savePackets(p: QualificationPacket[], id?: string) { try { localStorage.setItem(PACKETS_KEY, JSON.stringify(p.slice(-100))); } catch { /* */ } packetChanged(p, id); }
export function packets(): QualificationPacket[] { return loadPackets(); }
export function packetFor(provider: Provider, model: string): QualificationPacket | undefined { return loadPackets().find(p => p.provider === provider && p.model === model); }

/**
 * One packet per model: created once, then reused on every surface. Facts are
 * pre-filled ONLY where LocAI has a non-default rule for this exact id;
 * everything else is Unknown. No family guessing.
 */
export function learnAndIntegrate(d: Pick<DiscoveredModel, 'provider' | 'model' | 'firstSeenAt' | 'account'>, now = Date.now()): QualificationPacket {
  const existing = packetFor(d.provider, d.model);
  if (existing) return existing;
  const unknown = (): PacketFact => ({ value: null, status: 'unknown' });
  const facts = Object.fromEntries(PACKET_FIELDS.map(f => [f, unknown()])) as Record<PacketField, PacketFact>;
  const known = (f: PacketField, value: string | number | undefined, source: string) => { if (value !== undefined && value !== '') facts[f] = { value, status: 'known', source }; };
  /* ONLY facts known for THIS exact id: an exact contract, or an exact-id price
     row. LocAI's family rules (e.g. /^gpt-[5-9]/) are NOT evidence for a new id. */
  const exact = exactContractFor(d.provider, d.model);
  if (exact) {
    const src = `${exact.sources[0]} (verified ${exact.verifiedOn})`;
    known('modalities.input', exact.input.join('/'), src); known('modalities.output', exact.output.join('/'), src);
    known('limits.context', exact.contextWindow, src); known('limits.maxOutput', exact.maxOutput, src);
    known('reasoning.effortLevels', exact.efforts.join('/'), src); known('reasoning.defaultEffort', exact.defaultEffort, src);
    known('thinking', exact.thinking, src); known('transport.restrictions', exact.restrictions.join(' | '), src);
    known('pricing.input', exact.pricing.input, src); known('pricing.output', exact.pricing.output, src); known('pricing.cachedInput', exact.pricing.cachedInput, src);
  } else {
    const c = hubModelContract(d.provider, d.model);
    if (c.pricing.how === 'exact' && c.pricing.inputPerM !== undefined) { known('pricing.input', c.pricing.inputPerM, 'LocAI pricing table (exact id)'); known('pricing.output', c.pricing.outputPerM, 'LocAI pricing table (exact id)'); }
  }
  const p: QualificationPacket = {
    id: `qp_${d.provider}_${d.model}`.replace(/[^\w.-]/g, '_'),
    provider: d.provider, model: d.model,
    discovery: { firstSeenAt: d.firstSeenAt, source: 'raw-catalog', account: d.account },
    state: 'unqualified', facts,
    confidence: exact ? 'high' : 'low',
    recommendedTests: ['request-shape test for every documented control', 'census row shows exact provenance', 'pricing row + change-log entry', 'capability eligibility (Hub planner) test'],
    recommendedCanary: 'Only if deterministic qualification leaves a provider-runtime question (e.g. an undocumented parameter).',
    routedTo: [], createdAt: now, updatedAt: now,
  };
  savePackets([...loadPackets(), p], p.id);
  setDiscoveryState(d.provider, d.model, { state: 'unqualified' });
  return p;
}
export function routePacket(packetId: string, surface: PacketSurface, now = Date.now()): QualificationPacket | undefined {
  let out: QualificationPacket | undefined;
  savePackets(loadPackets().map(p => p.id !== packetId ? p : (out = { ...p, routedTo: [...p.routedTo, { surface, at: now }], updatedAt: now })), packetId);
  return out;
}
export function updatePacketFact(packetId: string, field: PacketField | GenerativeField | PriceModeField, fact: PacketFact): void {
  savePackets(loadPackets().map(p => p.id !== packetId ? p : { ...p, facts: { ...p.facts, [field]: fact }, updatedAt: Date.now(),
    /* Session 5 (X6): only the packet's own fields decide "researched"; an optional price mode never holds it back. */
    state: PACKET_FIELDS.every(f => ({ ...p.facts, [field]: fact } as Record<string, PacketFact>)[f]?.status === 'known') ? 'researched' : p.state }), packetId);
}
/** v6.8.8 Gate A — Ty confirms prices TIA found (Confirm on the New models card). Each named price field that holds a
 *  candidate becomes known, with its page and the date he confirmed it. A field without a candidate is left as it is.
 *  Returns the fields confirmed. Nothing downstream reads a candidate as a price: only this makes one known. */
export function confirmPacketPrices(packetId: string, fields: readonly PacketField[] = PRICE_FIELDS, now = Date.now()): PacketField[] {
  const p = loadPackets().find(x => x.id === packetId);
  if (!p) return [];
  const done: PacketField[] = [];
  const facts = { ...p.facts };
  for (const f of fields) {
    const c = isPriceField(f) ? facts[f]?.candidate : undefined;
    if (!c || facts[f].status === 'known' || !candidateKept(p, f)) continue;
    const when = localDay(now), read = localDay(c.fetchedAt);
    facts[f] = { ...facts[f], value: c.amount ?? c.stated, stated: c.stated, status: 'known', by: 'tia', sourceUrl: c.sourceUrl, sourceTitle: c.sourceTitle, fetchedAt: c.fetchedAt, confirmedAt: now,
      source: `${c.sourceTitle || c.sourceUrl} (${c.sourceUrl}), read ${read}; confirmed by Ty ${when}` };
    done.push(f);
  }
  if (done.length) savePackets(loadPackets().map(x => x.id !== packetId ? x : { ...x, facts, updatedAt: now, state: Object.values(facts).every(f => f.status === 'known') ? 'researched' : x.state }), packetId);
  return done;
}
/** Prices TIA found that are waiting for Ty to confirm. */
export const unconfirmedPrices = (p: QualificationPacket | undefined): PacketField[] => p ? PRICE_FIELDS.filter(f => p.facts[f]?.status !== 'known' && !!p.facts[f]?.candidate && candidateKept(p, f)) : [];

/* v6.8.8 close (F9). Cause: the fact list rendered its read date with toLocaleDateString (Ty's zone, "Nov 22, 2026") while
   analyst/packet.ts and confirmPacketPrices wrote theirs with toISOString().slice(0, 10) (UTC, "2026-11-23"), and the
   checklist summary (modelIntake.factsChecklist) showed that written text. A page read at 20:46 in a UTC-5 zone is the 23rd
   in UTC. One formatter now renders every TIA date, in the Mac's own zone. */
/** A day in Ty's own time zone, as the New models card shows it: "Nov 22, 2026". `timeZone` is for tests only. */
export function localDay(t: number | undefined, timeZone?: string): string {
  if (t === undefined || !Number.isFinite(t)) return '';
  return new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) });
}

/* v6.8.8 close (F6, F7). Cause: analyst/packet.ts kept any string the local model returned once its numbers were in the
   cited passage and the page named the model; nothing asked whether the value answers its field. So a video page's
   heading ("6.2 Sol vs 6.1 Sol, same prompt") stood as "function calling", and one table row's two prices ("$2•$10") stood
   as "input price". Each field now has a type, and a value is kept only when it fits it. */
export type PacketFieldKind = 'yes-no' | 'count' | 'price' | 'names' | 'text';
export const PACKET_FIELD_KIND: Readonly<Record<PacketField, PacketFieldKind>> = Object.freeze({
  'modalities.input': 'text', 'modalities.output': 'text', 'limits.context': 'count', 'limits.maxOutput': 'count',
  'reasoning.effortLevels': 'text', 'reasoning.defaultEffort': 'text', thinking: 'text', temperature: 'text',
  // Supported or not: the same two answers as an exact contract's ExactFact ('supported' | 'unsupported'), in Ty's words.
  'tools.functionCalling': 'yes-no', 'tools.structuredOutput': 'yes-no',
  // Names (tools, APIs, modes), never a quantity or a version: a value holding a number does not answer these.
  'tools.hosted': 'names', 'transport.restrictions': 'names',
  'pricing.input': 'price', 'pricing.output': 'price', 'pricing.cachedInput': 'price', 'pricing.tools': 'price',
  'lifecycle.aliases': 'text', 'lifecycle.deprecation': 'text',
});
/** Money amounts written with a currency sign ("$2", "€0.50"). */
const moneyAmounts = (s: string) => [...s.matchAll(/[$€£]\s?\d/g)].length;
/** v6.8.8.5 session 3 (Gate C1): the money amounts in a text, as written ("$3.00", "€0.5"), in order. */
export const moneyIn = (s: string): string[] => [...String(s ?? '').matchAll(/[$€£]\s?\d[\d,]*(?:\.\d+)?/g)].map(m => m[0]);
/* v6.8.8.12 s2B (0.3). Cause (Ty 12-23, Opus 5.6): "text" took any words, so a sentence from an announcement stood as "Output kinds"
   and "1M context window" as the longest reply. A structured field takes the shape of its answer: kinds of content, one amount of
   tokens said of the right limit, effort levels, a date or a state; never a sentence about something else. */
const KIND = /^(?:text|images?|pictures?|photos?|vision|audio|speech|voice|video|pdfs?(?: files?)?|documents?|files?|code|embeddings?|music|json)$/i;
const LEVEL = /\b(?:none|off|minimal|low|medium|high|x-?high|extra[- ]high|max(?:imum)?|adaptive|between[_ ]tools)\b/i;
const NOT_OFFERED = /^(?:not (?:supported|available|applicable|offered)|unsupported|n\/a|no(?:ne)?)\.?$/i;
const wordsIn = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** The largest amount written ("1M", "128K", "1.05 million", "64,000"), or null. */
const amountOf = (s: string): number | null => { const all = [...s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k|m|thousand|million)?\b/gi)].map(x => Number(x[1].replace(/,/g, '')) * (/^m/i.test(x[2] ?? '') ? 1e6 : /^[kt]/i.test(x[2] ?? '') ? 1e3 : 1)).filter(Number.isFinite); return all.length ? Math.max(...all) : null; };
function statesField(field: PacketField, v: string): boolean {
  if (/[.!?]\s+[A-Z]/.test(v)) return !/^(?:modalities|limits|reasoning)\.|^lifecycle\.deprecation$/.test(field);
  switch (field) {
    case 'modalities.input': case 'modalities.output': {
      const kinds = v.replace(/\([^)]*\)/g, ' ').split(/[,;/|+&•\n]|\band\b|\bor\b|\bto\b/i).map(x => x.replace(/\b(?:inputs?|outputs?|only|modalit(?:y|ies)|generation|understanding)\b|[:.]/gi, ' ').trim()).filter(Boolean);
      return kinds.length > 0 && kinds.every(k => KIND.test(k));
    }
    case 'limits.context': case 'limits.maxOutput': {
      const reply = /\b(?:output|reply|replies|response|completion|generat\w*)\b/i.test(v), window = /\b(?:context|window|input|prompt)\b/i.test(v), n = amountOf(v);
      return n !== null && n >= 256 && wordsIn(v) <= 12 && (field === 'limits.context' ? !reply || window : !window || reply);
    }
    case 'reasoning.effortLevels': return NOT_OFFERED.test(v) || (LEVEL.test(v) && wordsIn(v) <= 18);
    case 'reasoning.defaultEffort': return NOT_OFFERED.test(v) || (LEVEL.test(v) && wordsIn(v) <= 6);
    case 'lifecycle.deprecation': return wordsIn(v) <= 16 && (NOT_OFFERED.test(v) || /\b(?:deprecat\w*|retir\w*|sunset\w*|shut ?down|discontinu\w*|end[- ]of[- ]life|legacy|active|current|not before|no (?:earlier|sooner) than|none announced)\b/i.test(v) || /\b(?:\d{4}-\d{2}(?:-\d{2})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (?:\d{1,2},? )?\d{4}|q[1-4] \d{4})\b/i.test(v));
    default: return true;
  }
}
/* v6.8.8.12 s3 (A1): what each fact is, in words: what a reader is asked, and (below) what a reader may not hand back as an answer. */
export const PACKET_FIELD_QUESTION: Readonly<Record<PacketField, string>> = Object.freeze({
  'modalities.input': 'what kinds of input it accepts (text, images, audio, video, files)',
  'modalities.output': 'what kinds of output it produces (text, images, audio)',
  'limits.context': 'its context window: the most tokens it accepts in one request',
  'limits.maxOutput': 'the most output tokens it can write in one reply',
  'reasoning.effortLevels': 'the reasoning or thinking effort levels it offers',
  'reasoning.defaultEffort': 'its default reasoning effort level',
  thinking: 'whether it has a thinking or reasoning mode, and how it is turned on',
  temperature: 'whether the temperature setting is supported, and its range',
  'tools.functionCalling': 'whether it supports function calling (tool calls)',
  'tools.structuredOutput': 'whether it supports structured output (JSON schema)',
  'tools.hosted': 'which built-in tools the provider runs for it (web search, code interpreter, file search)',
  'transport.restrictions': 'any restriction on how it is called (only one API, no streaming, batch only)',
  'pricing.input': 'its price for input tokens, in dollars per million tokens',
  'pricing.output': 'its price for output tokens, in dollars per million tokens',
  'pricing.cachedInput': 'its price for cached input tokens, in dollars per million tokens',
  'pricing.tools': 'what its built-in tools cost, per call or per thousand calls',
  'lifecycle.aliases': 'its other names or aliases (a dated snapshot id, a "latest" alias)',
  'lifecycle.deprecation': 'its deprecation or shutdown date, if one is announced',
});
const plainWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Is this "answer" the question handed back? Cause (Ty 12-23): the free reader put "Which built-in tools the provider runs…" under
 *  Built-in tools. It is one when it opens as the question does, or repeats four or more words of it in a row. Pure. */
export function echoesQuestion(field: PacketField, value: string): boolean {
  const v = plainWords(value), asked = plainWords(PACKET_FIELD_QUESTION[field].replace(/\([^)]*\)/g, ' ')), words = v.split(' '), open = asked.split(' ').slice(0, 4).join(' ');
  return v.startsWith(open) || (words.length >= 4 && asked.includes(v)) || /^(?:which|whether|what kinds?)\b/.test(v);
}
/** The examples a question names in brackets ("web search, code interpreter, file search"): an answer with just these words is
 *  believed only when the page says them (analyst/packet.ts). */
export const questionExamples = (field: PacketField): string => plainWords(/\(([^)]*)\)/.exec(PACKET_FIELD_QUESTION[field])?.[1] ?? '');
/** v6.8.8.12 s3 (A1). A page that writes a model's kinds in one line ("Text and images → text"; Anthropic's row reads "Input → output
 *  Text and images → text") says both: the left of the arrow is what it takes, the right what it gives. Any other value is itself. */
export function fieldValueOf(field: PacketField, value: string): string {
  if (field !== 'modalities.input' && field !== 'modalities.output') return value;
  const sides = value.replace(/^\s*inputs?\s*(?:→|->|=>)\s*outputs?\s*:?\s*/i, '').split(/\s*(?:→|->|=>)\s*/);
  return sides.length === 2 && sides[0].trim() && sides[1].trim() ? sides[field === 'modalities.input' ? 0 : 1].trim() : value;
}
/** Does a value fit its field's type? Pure. yes-no: "yes" or "no". count: holds a number. price: one price (one amount
 *  with a currency sign, or, with no sign, one number). names: words, no number. text: not empty. */
export function fitsPacketField(field: PacketField, value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const v = fieldValueOf(field, String(value).trim());
  if (!v || echoesQuestion(field, v) || !statesField(field, v)) return false;
  switch (PACKET_FIELD_KIND[field]) {
    case 'yes-no': return /^(?:yes|no)$/i.test(v);
    case 'count': return numbersIn(v).length > 0;
    case 'price': { const signs = moneyAmounts(v); return signs ? signs === 1 : numbersIn(v).length === 1; }
    case 'names': return numbersIn(v).length === 0;
    default: return true;
  }
}

/* v6.8.8 close (F6, F8). Cause: nothing told TIA's lookup which pages are the provider's own, so a video page and
   computingforgeeks.com stood beside (and instead of) the provider's page, and a price from either was kept as a candidate.
   The provider is known from its model list. Its sites are read from what LocAI already holds for it: the API host it calls
   (providerConsole PROVIDER_CONSOLES), its first-party price page (pricingProvenance PRICE_SOURCES), and the endpoint the
   model list was read from (the discovery's sourceEndpoint). No list of sites is written here. */
/** A host's site: its last two labels ("api.openai.com" → "openai.com"). Null for anything that is not a host name. */
export function siteOf(urlOrHost: string): string | null {
  let host = '';
  try { host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(urlOrHost) ? urlOrHost : `https://${urlOrHost}`).hostname.toLowerCase(); } catch { return null; }
  const labels = host.replace(/^www\./, '').split('.').filter(Boolean);
  if (labels.length < 2 || labels.every(l => /^\d+$/.test(l)) || !/^[a-z]/.test(labels[labels.length - 1])) return null;
  return labels.slice(-2).join('.');
}
/* v6.8.8.12 s2B (0.3). Cause (Ty 12-23, Opus 5.6): the provider's own site also holds its announcements, and a sentence from one
   ("… producing 3D models …") was kept as a fact. The API documentation is asked first, and its passages are read first. */
/** The hosts of the provider's API documentation, from the pages LocAI's own records cite (its price pages, its models' records). */
export function docHosts(provider: Provider): string[] {
  const cited = [...PRICE_SOURCES.filter(s => s.provider === (provider === 'openai' ? 'gpt' : provider)).map(s => s.sourceUrl),
    ...(provider === 'openai' || provider === 'anthropic' || provider === 'xai' ? contractsOf(provider).flatMap(c => c.sources) : [])];
  const hosts = cited.flatMap(s => { const u = /https?:\/\/[^\s)]+/.exec(s)?.[0]; try { return u ? [new URL(u).hostname.toLowerCase()] : []; } catch { return []; } });
  return [...new Set(hosts)].filter(h => /^(?:docs|api-docs|developers?|platform|ai)\./.test(h));
}
/* v6.8.8.12 s3 (A1; Ty 12-23, Opus 5.6). Cause: the facts were looked for with a web search of the provider's site, which gave its
   documentation's front page, never the model's own page. Each of these providers gives every model a page at a known address, and
   keeps its prices on another: both are opened first, and a search is made only for what they did not say. */
const DOC_PAGES: Partial<Record<Provider, { model: (id: string) => string; pricing: string }>> = {
  anthropic: { model: id => `https://platform.claude.com/docs/en/models/${id.replace(/^claude-/, '').replace(/-(?:\d{8}|latest)$/, '')}/overview`, pricing: 'https://platform.claude.com/docs/en/about-claude/pricing' },
  openai: { model: id => `https://developers.openai.com/api/docs/models/${id}`, pricing: 'https://developers.openai.com/api/docs/pricing' },
  gemini: { model: id => `https://aistudio.google.com/docs/models/${id}`, pricing: 'https://aistudio.google.com/docs/pricing' },
  xai: { model: id => `https://docs.grok.com/docs/models/${id}`, pricing: 'https://docs.grok.com/docs/pricing' },
};
/** The model's own page, then its provider's price page. None for a provider without such addresses, or an id that is not a plain name. */
export function directModelDocUrls(provider: Provider | 'gpt', model: string): string[] {
  const at = DOC_PAGES[provider === 'gpt' ? 'openai' : provider], id = model.trim().toLowerCase().replace(/^models\//, '');
  return at && /^[a-z0-9][a-z0-9._-]*$/.test(id) ? [at.model(id), at.pricing] : [];
}
/** The provider's own sites, from LocAI's records of that provider (and the model's list endpoint, when it was recorded). */
export function providerSites(provider: Provider, model?: string): string[] {
  const priceKey = provider === 'openai' ? 'gpt' : provider;
  const endpoint = model ? discoveries({ includeDismissed: true }).find(d => d.provider === provider && d.model === model)?.facts?.sourceEndpoint : undefined;
  const from = [PROVIDER_CONSOLES[provider]?.label, ...PRICE_SOURCES.filter(s => s.provider === priceKey).map(s => s.sourceUrl), endpoint, ...docHosts(provider)];
  /* s3 (A1): and the hosts of its documentation pages above, as hosts: aistudio.google.com is Google's Gemini documentation, google.com is not. */
  const docs = directModelDocUrls(provider, 'x').map(u => new URL(u).hostname);
  return [...new Set([...from.filter((x): x is string => !!x).map(siteOf).filter((x): x is string => !!x), ...docs])];
}
/** Is this page on one of these sites (the site itself or a host under it)? */
export function onSites(url: string, sites: readonly string[]): boolean {
  let host = '';
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return false; }
  return sites.some(s => host === s || host.endsWith(`.${s}`));
}
/** A price TIA found is offered for Ty's confirmation only when it fits its field (one price) and was read on the
 *  provider's own page. A candidate written before v6.8.8's close that fails either is never confirmed. */
function candidateKept(p: QualificationPacket, f: PacketField): boolean { return !candidateProblem(p, f); }
/** v6.8.8.5 session 3 (Gate C1): why a price TIA found is not offered for confirmation, in words; null when it is offered
 *  (or there is none). Cause: the card showed such a price as "unknown after looking", in the same words as a price that
 *  was never found, so nobody could tell a found "$3" that failed a check from a page that had no price. */
export function candidateProblem(p: QualificationPacket, f: PacketField): string | null {
  const c = p.facts[f]?.candidate;
  if (!c) return null;
  if (!fitsPacketField(f, c.stated)) return `TIA read “${c.stated.slice(0, 60)}”, which is not one price`;
  const sites = providerSites(p.provider, p.model);
  if (!onSites(c.sourceUrl, sites) && !(c.requestedUrl && onSites(c.requestedUrl, sites))) return `TIA read ${c.stated.slice(0, 40)} on a page that is not ${p.provider}’s own`;
  return null;
}

/** Canonical packet drafts are durable per destination; reopening never overwrites edits. */
export function openPacketDraft(packetId:string,surface:PacketSurface,now=Date.now()):QualificationPacket {
  const list=loadPackets(),p=list.find(p=>p.id===packetId);if(!p)throw new Error('Qualification packet is unavailable. Retry from discovery.');
  const previous=p.drafts?.[surface];
  const out={...p,routedTo:[...p.routedTo,{surface,at:now}],updatedAt:now,drafts:{...p.drafts,[surface]:{text:previous?.text??packetBrief(p),openedAt:now,updatedAt:previous?.updatedAt??now,visible:true}}};
  writePacketDraftList(list.map(p=>p.id===packetId?out:p),packetId);return out;
}
function writePacketDraftList(list:QualificationPacket[],id:string):void {
  const raw=JSON.stringify(list.slice(-100));
  localStorage.setItem(PACKETS_KEY,raw);
  if(localStorage.getItem(PACKETS_KEY)!==raw)throw new Error('Qualification draft could not be saved. Copy it explicitly and retry.');
  packetChanged(list,id);
}
export function editPacketDraft(packetId:string,surface:PacketSurface,text:string):void {
  const list=loadPackets(),p=list.find(p=>p.id===packetId),draft=p?.drafts?.[surface];if(!p||!draft)throw new Error('Qualification draft is unavailable. Reopen from discovery.');
  writePacketDraftList(list.map(p=>p.id!==packetId?p:{...p,drafts:{...p.drafts,[surface]:{...draft,text,updatedAt:Date.now()}}}),packetId);
}
export function hidePacketDraft(packetId:string,surface:PacketSurface):void {
  writePacketDraftList(loadPackets().map(p=>p.id!==packetId||!p.drafts?.[surface]?p:{...p,drafts:{...p.drafts,[surface]:{...p.drafts[surface]!,visible:false}}}),packetId);
}

/** The research brief any surface receives. Only Unknown fields are asked for; known facts are carried, not re-researched. */
export function packetBrief(p: QualificationPacket): string {
  /* v6.8.8.5 session 4 (Gate G): an image or video model is researched for its price per image or second and the fields its
     request sends, not a chat model's context, thinking and tools. */
  const cls = modelClassFor(p.provider, p.model);
  const fields: ReadonlyArray<PacketField | GenerativeField> = cls === 'image' || cls === 'video'
    ? ['gen.price', ...generativeSentFields(p.provider, cls).map(x => x.field), 'lifecycle.aliases', 'lifecycle.deprecation']
    : PACKET_FIELDS;
  const known = fields.filter(f => p.facts[f]?.status === 'known');
  const unknown = fields.filter(f => p.facts[f]?.status !== 'known');
  return [
    `Model qualification request — research only. MODEL QUALIFICATION PACKET ${p.id}`,
    `Provider: ${p.provider} · Model id: ${p.model} · Discovered ${new Date(p.discovery.firstSeenAt).toISOString()} from the provider's raw model list${p.discovery.account ? ` (account ${p.discovery.account})` : ' (account Unknown)'}.`,
    `State: ${p.state}. Previously routed to: ${p.routedTo.map(r => r.surface).join(' → ') || 'nowhere yet'}.`,
    known.length ? `ALREADY KNOWN (do not re-research):\n${known.map(f => `- ${f}: ${p.facts[f]!.value} [${p.facts[f]!.source}]`).join('\n')}` : 'ALREADY KNOWN: nothing yet.',
    `RESEARCH ONLY THESE UNKNOWNS, from the provider's OFFICIAL documentation, citing the URL for every fact:\n${unknown.map(f => `- ${f}`).join('\n')}`,
    cls === 'image' || cls === 'video'
      ? `Rules: exact model id only; never infer from the model family or treat this target as integrated. This is ${cls === 'image' ? 'an image' : 'a video'} model: research its published price per ${cls === 'image' ? 'image (by size or quality)' : 'second or per video (by resolution)'}, and what each request field above accepts (sizes, resolutions, aspect ratios, lengths, counts). Cite direct official URLs; leave unverified fields Unknown with the reason.`
      : 'Rules: exact model id only; never infer from the model family or treat this target as integrated. Research documentation dates, request/response formats, alias/retirement behavior, context/output/thinking/tool constraints, published pricing, cache and service charges. Cite direct official URLs; leave unverified fields Unknown with the reason.',
    'Deliver an evidence table, exact-ID integration checklist and draft qualification packet. For Hub, prepare exact-contract.json where the canonical schema applies, or a provider-appropriate mapping with explicit gaps, and integration-notes.md. Independent read-only V&V must review claims and preserve unresolved fields.',
    'No production registry writes, no paid canary, no outbound tool usage or provider selection without separate owner authorization. This request researches the target using an already eligible model; it does not authorize inference to the unqualified target.',
    `Recommended deterministic tests: ${p.recommendedTests.join('; ')}.`,
    `Live canary: ${p.recommendedCanary}`,
  ].join('\n\n');
}
