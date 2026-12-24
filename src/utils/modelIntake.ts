// ── modelIntake.ts (v6.8.7.2 Gate 6, D12) — A NEW MODEL'S PATH, IN TY'S WORDS ─────────────────────────────────────────────
//
// Pure helpers behind Hub › Squad › New models. Nothing here mutates support: the five stages are READ from the
// registries (and from two small owner flags), never declared.
//
//   1 Spotted           a provider lists it
//   2 Facts gathered    every fact is known with a source and a date, or marked unknown after looking
//   3 Ready to wire in  nothing essential is unknown (id, price, context, longest reply, how it thinks) and Ty said so
//   4 Wired in          DETECTED: an exact contract or exact price resolves AND the model is selectable on every surface
//                       that offers its provider's models (Squad included for Hub-eligible models). A provider listing
//                       an id never gets it here.
//   5 Proven            request-shape tests for this id exist in the repo AND Ty has sent it one real message.
//
// Facts come from `modelDiscovery` (what a provider reported, the qualification packet) and the exact registries
// (`exactModelContracts`, `geminiArgonContract`, the price tables). Family rules are never evidence for a new id.

import {
  PACKET_FIELDS, candidateProblem, unconfirmedPrices, pricingAuthorityFor, reconcileRawId, packetFor, isHubCandidate, subscribeDiscoveries, modelRevision, type ModelChange, type ModelListener, fitsPacketField, localDay, modelClassFor, PRICE_MODE_FIELDS, isPriceModeField,
  type PacketField, type PacketFact, type PriceModeField, type RawModelFacts,
} from './modelDiscovery';
import { modelSelectable, type ModelSurface } from './hubRoster';
import { exactContractFor } from '../data/exactModelContracts';
import { geminiExact } from '../data/geminiArgonContract';
import { hubModelContract } from './hubModelContract';
import { modelClassFrom, type ModelClass } from '../data/modelLifecycleRegistry';
import { generativeContractFor, type GenerativeModelContract } from '../data/generativeModelContracts';
import { RECORD_FILE, GENERATIVE_RECORD_FILE, integrationGaps, gapSentence, registriesFor, provenByTests, acceptanceLines, CHAT_SURFACES, type IntegrationGap } from './modelIntegration';
import type { BriefJobRequest } from './hubBrief';
import type { Provider } from './modelCapabilities';
import { providerCompanyName } from './providerNames';
import { sentFields, generativeSentFields, generativeWiresFor, isGenerativeField, type GenerativeField } from './wireFields';
import { exactCreativePrice } from './exactPricing';

export type IntakeStage = 1 | 2 | 3 | 4 | 5;
export const STAGE_NAMES: Readonly<Record<IntakeStage, string>> = { 1: 'Spotted', 2: 'Facts gathered', 3: 'Ready to wire in', 4: 'Wired in', 5: 'Proven' };
export const STAGES: readonly IntakeStage[] = [1, 2, 3, 4, 5];

/** What the intake needs to know about a model. A `DiscoveredModel` satisfies it; so does a bare provider + id. */
export interface IntakeModel {
  provider: Provider | 'gpt';
  model: string;
  firstSeenAt?: number;
  facts?: RawModelFacts;
  modelClass?: ModelClass;
}
const norm = (p: Provider | 'gpt'): Provider => (p === 'gpt' ? 'openai' : p);
export const intakeKey = (m: Pick<IntakeModel, 'provider' | 'model'>) => `${norm(m.provider)}:${m.model}`;

export type IntakeKind = 'chat' | 'image' | 'video' | 'audio' | 'other';
export const INTAKE_KINDS: readonly IntakeKind[] = ['chat', 'image', 'video', 'audio', 'other'];
/* v6.8.8.5 session 4 (Gate G): the class the model carries (a discovery's, read from its provider's facts), else what LocAI
   knows (its record, the facts stored when it was seen), else its name. It was the name alone when no class was carried. */
const classOf = (m: IntakeModel): ModelClass => m.modelClass ?? (m.facts ? modelClassFrom(norm(m.provider), m.model, m.facts) : modelClassFor(m.provider, m.model));
export function intakeKind(m: IntakeModel): IntakeKind {
  const c = classOf(m);
  return c === 'chat' || c === 'image' || c === 'video' ? c : c === 'audio' || c === 'realtime' ? 'audio' : 'other';
}
/** 'image' or 'video' for a generative model, which goes through the intake with its own facts; undefined otherwise. */
export const generativeKind = (m: IntakeModel): 'image' | 'video' | undefined => { const k = intakeKind(m); return k === 'image' || k === 'video' ? k : undefined; };

/** The four D11 models, as the worked example under "Recently added". Which stage they are at is computed, never written here. */
export const RECENTLY_ADDED: ReadonlyArray<IntakeModel & { label: string }> = [
  { provider: 'anthropic', model: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
  { provider: 'openai', model: 'gpt-6.1-terra', label: 'GPT-6.1 Terra' },
  { provider: 'gemini', model: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
  { provider: 'gemini', model: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
];

/* v6.8.8.4 Gate D1: "proven by tests" is read from the one record of request-shape tests (modelIntegration.ts
   REQUEST_SHAPE_TESTS, registered), not a hand-kept set of ids (PROVEN_BY_TESTS is retired). */

// ── Two small owner flags (this Mac only): "Mark ready" and "sent one real message" ───────────────────────────────────────
const PROVEN_KEY = 'locai:model-intake:proven-message:v1';
const READY_KEY = 'locai:model-intake:ready:v1';
const listeners = new Set<ModelListener>(), flagRevisions = new Map<string, number>();
let everyFlag = 0;
function tell(key?: string): void { if (key) flagRevisions.set(key, (flagRevisions.get(key) ?? 0) + 1); else everyFlag++; const change: ModelChange | undefined = key ? { key, list: false } : undefined; listeners.forEach(fn => fn(change)); }
const readMap = (key: string): Record<string, number> => { try { const v = JSON.parse(localStorage.getItem(key) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const writeMap = (key: string, value: Record<string, number>, model: string) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: the flag simply does not stick */ } tell(model); };
/** Told when an intake flag, a discovery, a model's facts or the roster changes; with the one model it is about when it is one. */
export function subscribeIntake(fn: ModelListener): () => void { listeners.add(fn); const off = subscribeDiscoveries(fn); return () => { listeners.delete(fn); off(); }; }
/** v6.8.8.12 s2B (0.3): told only when THIS model changed (or anything may have): one card, never the other 78. */
export const subscribeIntakeOf = (key: string, fn: () => void): (() => void) => subscribeIntake(change => { if (!change || change.key === key) fn(); });
/** Changes when anything shown about this model may have. */
export const intakeRevision = (key: string): number => modelRevision(key) + everyFlag + (flagRevisions.get(key) ?? 0);

/* v6.8.8.5 session 2 (Gate B, B2): the proof is tied to the build it was sent on. Before, it was written once per model and
   never updated, so a message sent before a model was wired in (or re-wired) went on counting for every later build. Now it
   records the commit LocAI was built from, and a reply on a newer build replaces it. A proof saved before this holds only a
   time, and reads as "build not recorded". */
const PROVEN_REV_KEY = 'locai:model-intake:proven-message-rev:v1';
/** The commit this LocAI was built from (vite's __LOCAI_SOURCE__), or 'unknown' (tests, a build without git). */
export const buildCommit = (): string => (typeof __LOCAI_SOURCE__ === 'undefined' ? 'unknown' : __LOCAI_SOURCE__.commit);
const readRevs = (): Record<string, string> => { try { const v = JSON.parse(localStorage.getItem(PROVEN_REV_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
/** Ty sent this model one real message. Chat surfaces call this after a successful reply. */
export function recordProvenMessage(provider: Provider | 'gpt', model: string, now = Date.now(), commit = buildCommit()): void {
  const key = intakeKey({ provider, model });
  const map = readMap(PROVEN_KEY), revs = readRevs();
  if (map[key] && revs[key] === commit) return;
  try { localStorage.setItem(PROVEN_REV_KEY, JSON.stringify({ ...revs, [key]: commit })); } catch { /* the time still sticks */ }
  writeMap(PROVEN_KEY, { ...map, [key]: now }, key);
}
export const hasProvenMessage = (m: Pick<IntakeModel, 'provider' | 'model'>): boolean => !!readMap(PROVEN_KEY)[intakeKey(m)];
/** When the proof was sent and on which build (commit), or undefined. `commit` is absent for a proof saved before session 2. */
export function provenMessage(m: Pick<IntakeModel, 'provider' | 'model'>): { at: number; commit?: string } | undefined {
  const at = readMap(PROVEN_KEY)[intakeKey(m)];
  if (!at) return undefined;
  const commit = readRevs()[intakeKey(m)];
  return commit ? { at, commit } : { at };
}
/** The proof was sent on this build (or the build is not known here, as in tests). */
export const provenOnThisBuild = (m: Pick<IntakeModel, 'provider' | 'model'>, commit = buildCommit()): boolean => { const p = provenMessage(m); return !!p && (commit === 'unknown' || p.commit === commit); };
export function markReady(m: Pick<IntakeModel, 'provider' | 'model'>, now = Date.now()): void { writeMap(READY_KEY, { ...readMap(READY_KEY), [intakeKey(m)]: now }, intakeKey(m)); }
export const isMarkedReady = (m: Pick<IntakeModel, 'provider' | 'model'>): boolean => !!readMap(READY_KEY)[intakeKey(m)];
export function __resetIntakeForTests(): void { try { localStorage.removeItem(PROVEN_KEY); localStorage.removeItem(PROVEN_REV_KEY); localStorage.removeItem(READY_KEY); } catch { /* */ } tell(); }

// ── Plain-words formatting ────────────────────────────────────────────────────────────────────────────────────────────────
export const sourceName = (p: Provider | 'gpt'): string => providerCompanyName(norm(p));   // v6.8.8.5 session 4 (Gate D): one table, in providerNames.ts
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "12 Nov" from an ISO date or a timestamp (UTC, so the same everywhere). */
export function shortDate(when: string | number | undefined): string {
  if (when === undefined) return '';
  const iso = typeof when === 'string' ? /^(\d{4})-(\d{2})-(\d{2})/.exec(when) : null;
  if (iso) return `${Number(iso[3])} ${MONTHS[Number(iso[2]) - 1]}`;
  const d = new Date(when); return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
const usd = (v: number) => `$${+v.toFixed(4)}`;
const count = (v: number) => v.toLocaleString('en-US');
const by = (p: Provider | 'gpt', date?: string | number) => { const d = shortDate(date); return d ? `${sourceName(p)}, ${d}` : sourceName(p); };

// ── The facts ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/* v6.8.8.5 Gate L (L6) [T]: "tools are not optional, they are used on every surface the model is offered." The integration brief
   carries the tools fact like the others.
   v6.8.8.12 s3 (A2; Ty 12-23): "Mark ready" asks only for what a model cannot be wired without. Claude Opus 5.6's own page states no
   tools line, no temperature and no tool prices, so a model whose id, prices and limits were all known could not be marked ready.
   Whether it calls tools is shown and asked for, and the builder looks it up; it no longer holds the model back. */
export type EssentialId = 'id' | 'price' | 'context' | 'output' | 'thinking' | 'tools' | 'kind';
export interface IntakeFact { id: EssentialId; label: string; known: boolean; /** "$1 in, $5 out · OpenAI, 12 Nov" when known. */ detail?: string }
export const ESSENTIALS: readonly EssentialId[] = ['id', 'price', 'context', 'output', 'thinking'];
/* v6.8.8.5 session 4 (Gate G): an image or video model has no context window, thinking or tools. Its essentials are its id,
   its price per image or second, and its kind; the fields its request sends are asked for below (parameterRows). */
export const GENERATIVE_ESSENTIALS: readonly EssentialId[] = ['id', 'price', 'kind'];
/** v6.8.8.12 s3 (A2): the facts any one of which says how a model thinks, the most telling first. */
export const THINKING_FIELDS = ['reasoning.effortLevels', 'thinking', 'reasoning.defaultEffort'] as const;
export const essentialsFor = (m: IntakeModel): readonly EssentialId[] => (generativeKind(m) ? GENERATIVE_ESSENTIALS : ESSENTIALS);

/* v6.8.8 close (F6). Cause: a fact TIA kept was shown here whatever it was, so a page heading read as "Tools: known (6.2 Sol
   vs 6.1 Sol, same prompt…)". A fact TIA read counts only when its value fits its field (modelDiscovery.fitsPacketField);
   one kept before this check that does not fit reads as not known until she looks again. */
const packetKnown = (m: IntakeModel, f: IntakeField): PacketFact | undefined => {
  const x = packetFor(norm(m.provider), m.model)?.facts[f];
  return x?.status === 'known' && x.source && (x.by !== 'tia' || isGenerativeField(f) || isPriceModeField(f) || fitsPacketField(f, x.value)) ? x : undefined;
};
/* v6.8.8 close (F9). Cause: this line showed the source text TIA wrote, which carried a UTC day ("read 2026-11-23") while
   the fact list above it shows Ty's own day ("read Nov 22, 2026"). A fact TIA read is now worded here from its page and
   times with the same formatter as the fact list (modelDiscovery.localDay). */
/* v6.8.8.5 session 5 (X6, from Ty's GPT-6.2 Sol and Astra job): the two records cited OpenAI's model page for the thinking
   levels, the default level and temperature; the planner read that page and the reasoning guide on 12-04 and neither
   states them for these models. They were Ty's hand entries, and the brief carried only the place he named, so the writer
   cited the page. A fact Ty typed in is now said to be his, with the place he named beside it, as his prices are. */
export const TY_ENTRY = "Ty's own entry";
const sourceOf = (x: PacketFact): string => x.by === 'tia' && x.sourceUrl && x.fetchedAt
  ? `${x.sourceTitle || x.sourceUrl} (${x.sourceUrl}), read ${localDay(x.fetchedAt)}${x.confirmedAt ? `; confirmed by you ${localDay(x.confirmedAt)}` : ''}`
  : x.by === 'ty' ? `${TY_ENTRY}, typed in by hand (the place he names: ${x.source ?? 'none given'})` : x.source ?? '';
const numOf = (v: string | number | null | undefined): number | undefined => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[,_\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : undefined; };

const UNIT_WORDS: Record<string, string> = { 'per image': 'per image', 'per second of video': 'per second of video', 'per video': 'per video', 'image tokens': 'per million image tokens', 'video tokens': 'per million video tokens', 'audio tokens': 'per million audio tokens' };
/** An exact creative price in words: "$0.02 to $0.14 per second of video (480p $0.02, 720p $0.03, 1080p $0.14)". */
function creativePriceWords(p: Provider, model: string): string | undefined {
  const c = exactCreativePrice(p, model);
  if (c.status !== 'exact' || !c.points.length) return undefined;
  const amounts = c.points.map(x => x.usd), lo = Math.min(...amounts), hi = Math.max(...amounts), unit = UNIT_WORDS[c.unit] ?? c.unit;
  const each = c.points.length > 1 ? ` (${c.points.map(x => `${x.label} ${usd(x.usd)}`).join(', ')})` : '';
  return `${lo === hi ? usd(lo) : `${usd(lo)} to ${usd(hi)}`} ${unit}${each}`;
}
/** v6.8.8.5 session 4 (Gate G): an image or video model's checklist: its id, its price per image or second, and its kind. */
function generativeChecklist(m: IntakeModel, kind: 'image' | 'video'): IntakeFact[] {
  const p = norm(m.provider), record = generativeContractFor(p, m.model);
  const out: IntakeFact[] = [];
  const fact = (id: IntakeFact['id'], label: string, detail?: string) => out.push({ id, label, known: !!detail, ...(detail ? { detail } : {}) });
  fact('id', 'Model id', `${m.model} · ${m.facts || m.firstSeenAt ? `listed by ${by(p, m.facts?.fetchedAt ?? m.firstSeenAt)}` : `known to ${sourceName(p)}`}`);
  const price = creativePriceWords(p, m.model), pPrice = packetKnown(m, 'gen.price');
  if (price) fact('price', 'Price', `${price} · ${record ? by(p, record.pricing.verifiedOn ?? record.verifiedOn) : `${sourceName(p)} price list`}`);
  else if (pPrice) fact('price', 'Price', `${pPrice.stated ?? String(pPrice.value)} · ${sourceOf(pPrice)}`);
  else fact('price', 'Price');
  /* Google's methods decide the kind unless they include generateContent, which chat and image models share (modelClassFrom). */
  const methods = p === 'gemini' ? m.facts?.capabilities ?? [] : [];
  const fromFacts = methods.length > 0 && !methods.includes('generateContent');
  fact('kind', 'Kind', `${kind} · ${record ? `its record, ${by(p, record.verifiedOn)}` : fromFacts ? `Google's model list says how it is called (${methods.join(', ')})` : 'going by its name; the provider\'s list does not say'}`);
  return out;
}

/** Every fact the intake shows for one model, each with where it came from, or "not known yet". Provider-reported facts fill themselves in. */
export function factsChecklist(m: IntakeModel): IntakeFact[] {
  const gk = generativeKind(m);
  if (gk) return generativeChecklist(m, gk);
  const p = norm(m.provider);
  const exact = exactContractFor(p, m.model);
  const gem = geminiExact(m.model);
  const exactBy = exact ? by(p, exact.verifiedOn) : gem ? by(p, gem.verifiedOn) : '';
  const listed = m.facts;
  const reportedBy = by(p, listed?.fetchedAt);
  const out: IntakeFact[] = [];
  const fact = (id: IntakeFact['id'], label: string, detail?: string) => out.push({ id, label, known: !!detail, ...(detail ? { detail } : {}) });

  fact('id', 'Model id', `${m.model} · ${m.facts || m.firstSeenAt ? `listed by ${by(p, listed?.fetchedAt ?? m.firstSeenAt)}` : `known to ${sourceName(p)}`}`);

  // Price: an exact contract, then an exact published price, then what was recorded with its own source.
  const table = hubModelContract(p, m.model).pricing;
  const pIn = packetKnown(m, 'pricing.input'), pOut = packetKnown(m, 'pricing.output');
  if (exact) fact('price', 'Price', `${usd(exact.pricing.input)} in, ${usd(exact.pricing.output)} out · ${exactBy}`);
  else if (table.how === 'exact' && table.inputPerM !== undefined && table.outputPerM !== undefined) fact('price', 'Price', `${usd(table.inputPerM)} in, ${usd(table.outputPerM)} out · ${gem ? exactBy : `${sourceName(p)} price list`}`);
  else if (pIn && pOut && numOf(pIn.value) !== undefined && numOf(pOut.value) !== undefined) fact('price', 'Price', `${usd(numOf(pIn.value)!)} in, ${usd(numOf(pOut.value)!)} out · ${sourceOf(pIn)}`);
  else fact('price', 'Price');

  const pCtx = packetKnown(m, 'limits.context');
  if (exact) fact('context', 'Context window', `${count(exact.contextWindow)} tokens · ${exactBy}`);
  else if (gem) fact('context', 'Context window', `${count(gem.contextWindow)} tokens · ${exactBy}`);
  else if (pCtx && numOf(pCtx.value)) fact('context', 'Context window', `${count(numOf(pCtx.value)!)} tokens · ${sourceOf(pCtx)}`);
  else if (listed?.maxInputTokens) fact('context', 'Context window', `${count(listed.maxInputTokens)} tokens in · reported by ${reportedBy}`);
  else fact('context', 'Context window');

  const pOutLim = packetKnown(m, 'limits.maxOutput');
  if (exact && exact.outputLimit.kind === 'tokens') fact('output', 'Longest reply', `${count(exact.outputLimit.value)} tokens · ${exactBy}`);
  else if (exact && exact.outputLimit.kind === 'unlimited') fact('output', 'Longest reply', `no separate cap · ${exactBy}`);
  else if (gem) fact('output', 'Longest reply', `about ${count(gem.synchronousOutput)} tokens · ${exactBy}`);
  else if (pOutLim && numOf(pOutLim.value)) fact('output', 'Longest reply', `${count(numOf(pOutLim.value)!)} tokens · ${sourceOf(pOutLim)}`);
  else if (listed?.maxOutputTokens) fact('output', 'Longest reply', `${count(listed.maxOutputTokens)} tokens · reported by ${reportedBy}`);
  else fact('output', 'Longest reply');

  const pThink = THINKING_FIELDS.map(f => packetKnown(m, f)).find(Boolean);   // any one of them says how it thinks (s3, A2)
  if (exact) fact('thinking', 'Thinking controls', `${exact.efforts.join(', ') || exact.thinking} · starts at ${exact.defaultEffort} · ${exactBy}`);
  else if (gem) fact('thinking', 'Thinking controls', `${gem.thinkingLevels.join(', ')} · starts at ${gem.defaultThinking} · ${exactBy}`);
  else if (pThink) fact('thinking', 'Thinking controls', `${pThink.value} · ${sourceOf(pThink)}`);
  else fact('thinking', 'Thinking controls');

  const pTools = packetKnown(m, 'tools.functionCalling');
  if (exact && exact.functionCalling !== 'unknown') fact('tools', 'Tools', `${exact.functionCalling === 'supported' ? 'can call tools' : 'cannot call tools'} · ${exactBy}`);
  else if (gem && gem.supportedNeeds.includes('function-calling')) fact('tools', 'Tools', `can call tools · ${exactBy}`);
  // Function calling is a yes-or-no fact (modelDiscovery PACKET_FIELD_KIND), worded as the exact contracts' line is.
  else if (pTools) fact('tools', 'Tools', `${/^yes$/i.test(String(pTools.value)) ? 'can call tools' : /^no$/i.test(String(pTools.value)) ? 'cannot call tools' : pTools.value} · ${sourceOf(pTools)}`);
  else fact('tools', 'Tools');
  return out;
}

/** The checklist as plain lines: "Price: known ($1 in, $5 out · OpenAI, 12 Nov)" or "Price: not known yet". */
export function factsChecklistLines(m: IntakeModel): string[] {
  return factsChecklist(m).map(f => `${f.label}: ${f.known ? `known (${f.detail})` : 'not known yet'}`);
}
export const essentialsMissing = (m: IntakeModel): string[] => { const ess = essentialsFor(m); return factsChecklist(m).filter(f => ess.includes(f.id) && !f.known).map(f => f.label); };

// ── v6.8.8.5 session 2 (Gate B, B5): every parameter, grouped ─────────────────────────────────────────────────────────
/* Ty [T]: "the new model intake workflow must include temperature, adaptive thinking, effort levels, etc. any parameter that
   can be sent on the transport should be included." On 12-02 TIA had found "default thinking level: high" for Hydrogen; the
   card showed six facts, the brief carried six, and the Hub wrote the default as unknown. Every field of the packet is shown
   here, can be entered by hand, and goes into the brief. v6.8.8.12 s3 (A2): a chat model's sent field that nobody published no
   longer holds up "Mark ready"; it stays on the card to fill in, and the brief asks the builder for it. */
/** A fact the intake records: a packet field (chat models), or an image or video request's field (Gate G, wireFields.ts). */
export type IntakeField = PacketField | GenerativeField | PriceModeField;
export const FIELD_LABEL: Readonly<Record<IntakeField, string>> = {
  'gen.price': 'Price per image or second', 'gen.size': 'Image size', 'gen.resolution': 'Resolution', 'gen.aspectRatio': 'Aspect ratio',
  'gen.quality': 'Quality', 'gen.count': 'Images per request', 'gen.outputFormat': 'File format', 'gen.background': 'Background',
  'gen.duration': 'Length in seconds', 'gen.fps': 'Frames per second', 'gen.audio': 'Sound', 'gen.negativePrompt': 'What to leave out (negative prompt)',
  'gen.seed': 'Seed', 'gen.promptExtend': 'Prompt rewriting', 'gen.thinking': 'Thinking level', 'gen.watermark': 'Watermark',
  'modalities.input': 'Input kinds', 'modalities.output': 'Output kinds', 'limits.context': 'Context window', 'limits.maxOutput': 'Longest reply',
  'reasoning.effortLevels': 'Thinking levels', 'reasoning.defaultEffort': 'Default thinking level', thinking: 'Thinking', temperature: 'Temperature',
  'tools.functionCalling': 'Function calling', 'tools.structuredOutput': 'Structured output', 'tools.hosted': 'Built-in tools', 'transport.restrictions': 'How it can be called',
  'pricing.input': 'Input price', 'pricing.output': 'Output price', 'pricing.cachedInput': 'Cached input price', 'pricing.tools': 'Tool prices',
  'lifecycle.aliases': 'Other names', 'lifecycle.deprecation': 'Retirement date',
  /* v6.8.8.5 session 5 (X6) */
  'pricing.cacheWrite': 'Cache write price', 'pricing.longContext': 'Long-context tier', 'pricing.batch': 'Batch', 'pricing.fast': 'Fast mode',
};
export const FIELD_GROUPS: ReadonlyArray<{ id: string; label: string; fields: readonly IntakeField[] }> = [
  { id: 'price', label: 'Price', fields: ['pricing.input', 'pricing.output', 'pricing.cachedInput', 'pricing.tools'] },
  /* v6.8.8.5 session 5 (X6): optional; only what the provider's page states. Not sent on the wire, so never needed for Mark ready. */
  { id: 'price-modes', label: 'Price modes', fields: [...PRICE_MODE_FIELDS] },
  { id: 'size', label: 'Size', fields: ['limits.context', 'limits.maxOutput'] },
  { id: 'thinking', label: 'Thinking', fields: ['thinking', 'reasoning.effortLevels', 'reasoning.defaultEffort'] },
  { id: 'sampling', label: 'Sampling', fields: ['temperature'] },
  { id: 'tools', label: 'Tools', fields: ['tools.functionCalling', 'tools.structuredOutput', 'tools.hosted'] },
  { id: 'io', label: 'Input and output', fields: ['modalities.input', 'modalities.output'] },
  { id: 'calling', label: 'Calling it', fields: ['transport.restrictions'] },
  { id: 'lifecycle', label: 'Lifecycle', fields: ['lifecycle.aliases', 'lifecycle.deprecation'] },
];
/* v6.8.8.5 session 4 (Gate G): an image or video model's groups. Cause: FIELD_GROUPS is a chat model's (context, thinking,
   tools), and nothing named the size, length or aspect ratio an image or video request sends. Only the fields its provider's
   request builder for that kind sends are shown (fieldGroupsFor), with its price and lifecycle. */
export const GENERATIVE_FIELD_GROUPS: ReadonlyArray<{ id: string; label: string; fields: readonly IntakeField[] }> = [
  { id: 'gen-price', label: 'Price', fields: ['gen.price'] },
  { id: 'gen-picture', label: 'Picture', fields: ['gen.size', 'gen.resolution', 'gen.aspectRatio', 'gen.quality', 'gen.count', 'gen.outputFormat', 'gen.background'] },
  { id: 'gen-length', label: 'Length and sound', fields: ['gen.duration', 'gen.fps', 'gen.audio'] },
  { id: 'gen-prompt', label: 'Prompt and extras', fields: ['gen.negativePrompt', 'gen.promptExtend', 'gen.thinking', 'gen.seed', 'gen.watermark'] },
  { id: 'lifecycle', label: 'Lifecycle', fields: ['lifecycle.aliases', 'lifecycle.deprecation'] },
];
/** The field groups the card, the brief and readiness use for this model: a chat model's, or its image or video request's. */
export function fieldGroupsFor(m: IntakeModel): ReadonlyArray<{ id: string; label: string; fields: readonly IntakeField[] }> {
  const gk = generativeKind(m);
  if (!gk) return FIELD_GROUPS;
  const sent = new Set<IntakeField>(generativeSentFields(norm(m.provider), gk).map(x => x.field));
  const keep = (f: IntakeField) => f === 'gen.price' || !isGenerativeField(f) || sent.has(f);
  return GENERATIVE_FIELD_GROUPS.map(g => ({ ...g, fields: g.fields.filter(keep) })).filter(g => g.fields.length);
}
export interface ParameterRow {
  field: IntakeField; label: string; group: string;
  /** known: a value with its source; unknown: someone looked and it is not published (the reason says where); not-yet: nobody has looked */
  state: 'known' | 'unknown' | 'not-yet';
  value?: string; source?: string; reason?: string;
  /** the request parameters that carry it, when the model's transport sends it ("max_output_tokens (Responses API)") */
  sent: string[];
}
const yesNo = (f: 'supported' | 'unsupported' | 'unknown', yes: string, no: string) => f === 'supported' ? yes : f === 'unsupported' ? no : undefined;
const GEMINI_INPUTS: ReadonlyArray<[string, string]> = [['image-input', 'image'], ['audio-input', 'audio'], ['video-input', 'video'], ['document-input', 'document']];
/* Gate G: what an image or video model's record says for one of its request's fields. A field its builder can send that the
   record does not list is "not sent to this model"; a listed one is known when the record says what it takes. */
const words = (xs: readonly (string | number)[]) => xs.join(', ');
function generativeRecordFact(m: IntakeModel, f: GenerativeField, kind: 'image' | 'video', record: GenerativeModelContract): string | undefined {
  const wires = generativeWiresFor(norm(m.provider), kind).flatMap(w => w.params.filter(x => x.field === f).map(x => x.wire));
  const names = wires.flatMap(w => w.split(' / ')).flatMap(w => [w, w.split('.').at(-1)!]);
  const listed = record.wire.fields.filter(x => names.includes(x));
  if (!listed.length) return wires.length ? 'not sent to this model' : undefined;
  const l = record.limits ?? {};
  const d = l.durations?.length ? (l.durations.length > 2 && l.durations.every((x, i) => !i || x === l.durations![i - 1] + 1) ? `${l.durations[0]} to ${l.durations.at(-1)} seconds` : `${words(l.durations)} seconds`) : undefined;
  const fromLimits: Partial<Record<GenerativeField, string | undefined>> = {
    'gen.duration': d, 'gen.resolution': l.resolutions?.length ? words(l.resolutions) : undefined, 'gen.aspectRatio': l.aspectRatios?.length ? words(l.aspectRatios) : undefined,
    'gen.size': l.sizes?.length ? words(l.sizes) : undefined, 'gen.count': l.maxImages ? `1 to ${l.maxImages}` : undefined,
  };
  return fromLimits[f] ?? listed.map(x => record.wire.accepts?.[x]).find(Boolean);
}

/** What LocAI's own registries say for one field of this exact id, with their source. Undefined when they say nothing. */
/** v6.8.8.5 session 5 (X6): an exact record's price modes, in the card's words. */
function recordModes(exact: NonNullable<ReturnType<typeof exactContractFor>>): Partial<Record<PriceModeField, string>> {
  const pr = exact.pricing, out: Partial<Record<PriceModeField, string>> = {};
  if (pr.cacheWrite !== undefined) out['pricing.cacheWrite'] = `${usd(pr.cacheWrite)} per 1M${pr.cacheWrite1h !== undefined ? ` (1-hour ${usd(pr.cacheWrite1h)})` : ''}`;
  if (pr.longContext) out['pricing.longContext'] = `above ${count(pr.longContext.aboveInputTokens)} input tokens: ${usd(pr.longContext.input)} in, ${usd(pr.longContext.output)} out${pr.longContext.cachedInput !== undefined ? `, ${usd(pr.longContext.cachedInput)} cached` : ''}`;
  out['pricing.batch'] = pr.batch.status === 'priced' ? `${Math.round(pr.batch.multiplier * 100)}% of standard on ${pr.batch.appliesTo.join(', ')}` : pr.batch.status === 'unknown' ? undefined as never : 'not offered';
  if (out['pricing.batch'] === undefined) delete out['pricing.batch'];
  const fm = pr.fastMode as { status: string; multiplier?: number; input?: number; output?: number };
  if (fm.status === 'priced') out['pricing.fast'] = fm.multiplier !== undefined ? `${fm.multiplier} times standard` : `${usd(fm.input!)} in, ${usd(fm.output!)} out`;
  else if (fm.status === 'unsupported') out['pricing.fast'] = 'not offered';
  return out;
}
function registryFact(m: IntakeModel, f: IntakeField): { value: string; source: string } | undefined {
  const p = norm(m.provider);
  const gk = generativeKind(m);
  if (gk) {
    const record = generativeContractFor(p, m.model);
    if (f === 'gen.price') { const price = creativePriceWords(p, m.model); return price ? { value: price, source: record ? by(p, record.pricing.verifiedOn ?? record.verifiedOn) : `${sourceName(p)} price list` } : undefined; }
    if (record && isGenerativeField(f)) { const v = generativeRecordFact(m, f, gk, record); return v ? { value: v, source: `its record, ${by(p, record.verifiedOn)}` } : undefined; }
    return undefined;
  }
  if (isGenerativeField(f)) return undefined;
  const exact = exactContractFor(p, m.model), gem = geminiExact(m.model);
  if (exact) {
    const src = by(p, exact.verifiedOn);
    const v: Partial<Record<PacketField | PriceModeField, string | undefined>> = {
      'modalities.input': exact.input.join(', '), 'modalities.output': exact.output.join(', '),
      'limits.context': `${count(exact.contextWindow)} tokens`,
      'limits.maxOutput': exact.outputLimit.kind === 'tokens' ? `${count(exact.outputLimit.value)} tokens` : exact.outputLimit.kind === 'unlimited' ? 'no separate cap' : undefined,
      'reasoning.effortLevels': exact.efforts.length ? exact.efforts.join(', ') : undefined,
      'reasoning.defaultEffort': exact.defaultEffort || undefined,
      thinking: exact.thinking,
      temperature: yesNo(exact.params.temperature, 'accepted', 'not accepted'),
      'tools.functionCalling': yesNo(exact.functionCalling, 'yes', 'no'),
      'tools.structuredOutput': yesNo(exact.structuredOutput, 'yes', 'no'),
      'tools.hosted': exact.hostedTools === 'unknown' ? undefined : exact.hostedTools.length ? exact.hostedTools.join(', ') : 'none documented',
      'transport.restrictions': exact.restrictions.length ? exact.restrictions.join(' | ') : 'none',
      'pricing.input': usd(exact.pricing.input), 'pricing.output': usd(exact.pricing.output),
      'pricing.cachedInput': exact.pricing.cachedInput !== undefined ? usd(exact.pricing.cachedInput) : undefined,
      'lifecycle.aliases': exact.aliases?.length ? exact.aliases.join(', ') : 'none',
      'lifecycle.deprecation': exact.retirement ?? (exact.lifecycle === 'active' ? 'none announced' : undefined),
      ...recordModes(exact),
    };
    return v[f] !== undefined ? { value: v[f]!, source: src } : undefined;
  }
  if (gem) {
    const src = by(p, gem.verifiedOn);
    const hosted = gem.tools.filter(t => t !== 'functions');
    const v: Partial<Record<PacketField | PriceModeField, string | undefined>> = {
      'modalities.input': ['text', ...GEMINI_INPUTS.filter(([n]) => gem.supportedNeeds.includes(n)).map(([, w]) => w)].join(', '),
      'limits.context': `${count(gem.contextWindow)} tokens`, 'limits.maxOutput': `about ${count(gem.synchronousOutput)} tokens`,
      thinking: `thinking levels only (thinking_level; no thinking budget)`,
      'reasoning.effortLevels': gem.thinkingLevels.join(', '), 'reasoning.defaultEffort': gem.defaultThinking,
      /* assertGeminiExactRequest (geminiInteractionsEngine.ts) refuses temperature, topP and topK for an exact Gemini id. */
      temperature: 'not accepted (LocAI never sends it to this id)',
      'tools.functionCalling': gem.supportedNeeds.includes('function-calling') ? 'yes' : undefined,
      'tools.hosted': hosted.length ? hosted.join(', ') : 'none documented',
      'transport.restrictions': gem.limits,
    };
    const table = hubModelContract(p, m.model).pricing;
    if (table.how === 'exact') { v['pricing.input'] = table.inputPerM !== undefined ? usd(table.inputPerM) : undefined; v['pricing.output'] = table.outputPerM !== undefined ? usd(table.outputPerM) : undefined; }
    return v[f] !== undefined ? { value: v[f]!, source: src } : undefined;
  }
  const table = hubModelContract(p, m.model).pricing;
  if (table.how === 'exact' && f === 'pricing.input' && table.inputPerM !== undefined) return { value: usd(table.inputPerM), source: `${sourceName(p)} price list` };
  if (table.how === 'exact' && f === 'pricing.output' && table.outputPerM !== undefined) return { value: usd(table.outputPerM), source: `${sourceName(p)} price list` };
  if (f === 'limits.context' && m.facts?.maxInputTokens) return { value: `${count(m.facts.maxInputTokens)} tokens in`, source: `reported by ${by(p, m.facts.fetchedAt)}` };
  if (f === 'limits.maxOutput' && m.facts?.maxOutputTokens) return { value: `${count(m.facts.maxOutputTokens)} tokens`, source: `reported by ${by(p, m.facts.fetchedAt)}` };
  return undefined;
}
/** Every field of the packet for this model, grouped, each known with its source, unknown with the reason, or not known yet. */
export function parameterRows(m: IntakeModel): ParameterRow[] {
  const p = norm(m.provider);
  /* Gate G: an image or video model's sent fields are its request builder's (wireFields GENERATIVE_WIRES), not the chat list. */
  const gk = generativeKind(m);
  const sent = new Map<IntakeField, string[]>(gk ? generativeSentFields(p, gk).map(x => [x.field, x.wires]) : sentFields(p).map(x => [x.field, x.wires]));
  const packet = packetFor(p, m.model);
  const out: ParameterRow[] = [];
  for (const g of fieldGroupsFor(m)) for (const field of g.fields) {
    const reg = registryFact(m, field);
    // A field the model's record says is not sent is not asked of it.
    const base = { field, label: FIELD_LABEL[field], group: g.label, sent: reg?.value === 'not sent to this model' ? [] : sent.get(field) ?? [] };
    const pk = packetKnown(m, field);
    const raw = packet?.facts[field];
    if (reg) out.push({ ...base, state: 'known', value: reg.value, source: reg.source });
    else if (pk) out.push({ ...base, state: 'known', value: pk.stated ?? String(pk.value), source: sourceOf(pk) });
    else if (raw?.status === 'unknown' && raw.source) out.push({ ...base, state: 'unknown', reason: raw.source });
    else out.push({ ...base, state: 'not-yet' });
  }
  return out;
}
/** What stands between this model and "Mark ready": the essentials. For an image or video model, also every field its request sends:
 *  those are what it makes (a size, a length), not a nicety its page left out. */
export function readinessMissing(m: IntakeModel): string[] {
  const rows = generativeKind(m) ? parameterRows(m).filter(r => r.sent.length && r.state !== 'known').map(r => r.label) : [];
  return [...new Set([...essentialsMissing(m), ...rows])];
}
/** What is written for a temperature no page states: the request leaves it out, which every model accepts. */
export const TEMPERATURE_UNSTATED = 'not stated (omit on wire)';

/* ── v6.8.8.12 s3 (A3; Ty 12-23): the card's one table of facts ──
   The card said each fact up to three times: what TIA found, what is known, and every parameter. This is all of it once: each field
   with one state, its value, where it came from, and why it is open. */
export type FactState = /** known, with a source */ 'confirmed' | /** a price read on its page, not used until he confirms it */ 'needs-confirm' | /** Mark ready waits for it */ 'missing' | /** not known, and nothing waits for it */ 'optional';
export interface FactRow { field: IntakeField; label: string; state: FactState; value?: string; /** where the value was read */ url?: string; /** the page's name, or who said it */ source?: string; readAt?: number; confirmedAt?: number; /** why it is open: what was read and refused, or that no page says it */ why?: string; /** pages read without finding it */ pages?: readonly string[] }
export interface FactGroup { id: string; label: string; rows: FactRow[] }
const FACT_TABLE: ReadonlyArray<{ id: string; label: string; fields: readonly IntakeField[] }> = [
  { id: 'price-limits', label: 'Price & Limits', fields: ['pricing.input', 'pricing.output', 'pricing.cachedInput', 'limits.context', 'limits.maxOutput', 'pricing.tools', ...PRICE_MODE_FIELDS] },
  { id: 'thinking-controls', label: 'Thinking & Controls', fields: ['thinking', 'reasoning.effortLevels', 'reasoning.defaultEffort', 'temperature'] },
  { id: 'tools-modalities', label: 'Tools & Modalities', fields: ['modalities.input', 'modalities.output', 'tools.functionCalling', 'tools.structuredOutput', 'tools.hosted', 'transport.restrictions'] },
  { id: 'lifecycle', label: 'Lifecycle', fields: ['lifecycle.aliases', 'lifecycle.deprecation'] },
];
export function factTable(m: IntakeModel): FactGroup[] {
  const packet = packetFor(norm(m.provider), m.model), gen = !!generativeKind(m);
  const rows = new Map(parameterRows(m).map(r => [r.field, r]));
  const thinks = THINKING_FIELDS.some(f => rows.get(f)?.state === 'known'), confirm = new Set<IntakeField>(unconfirmedPrices(packet));
  const needed = (f: IntakeField): boolean => gen ? !!rows.get(f)?.sent.length || f === 'gen.price' : f === 'pricing.input' || f === 'pricing.output' || f === 'limits.context' || f === 'limits.maxOutput' || (f === 'thinking' && !thinks);
  const rowOf = (field: IntakeField): FactRow | null => {
    const r = rows.get(field), fact = packet?.facts[field], c = fact?.candidate, base = { field, label: FIELD_LABEL[field] };
    if (!r) return null;
    if (r.state === 'known') {
      const read = fact?.by === 'tia' && fact.sourceUrl && r.source === sourceOf(fact) ? { url: fact.sourceUrl, source: fact.sourceTitle || fact.sourceUrl, readAt: fact.fetchedAt, ...(fact.confirmedAt ? { confirmedAt: fact.confirmedAt } : {}) } : { source: r.source };
      return { ...base, state: 'confirmed', value: /^\d{4,}$/.test(r.value ?? '') ? count(Number(r.value)) : r.value, ...read };
    }
    if (c && confirm.has(field)) return { ...base, state: 'needs-confirm', value: c.stated, url: c.sourceUrl, source: c.sourceTitle || c.sourceUrl, readAt: c.fetchedAt };
    const refused = packet && isPacketField(field) ? candidateProblem(packet, field) : null, looked = fact?.by === 'tia' && !!fact.lookedAt;
    const why = refused ?? fact?.why ?? (looked ? fact?.pagesRead?.length ? 'the pages read do not state it' : 'no page loaded' : fact?.status === 'unknown' && fact.source && fact.by !== 'tia' ? fact.source : undefined);
    return { ...base, state: needed(field) ? 'missing' : 'optional', ...(field === 'temperature' ? { value: TEMPERATURE_UNSTATED } : {}), ...(why ? { why } : {}), ...(looked && fact?.pagesRead?.length ? { pages: fact.pagesRead } : {}) };
  };
  const groups = gen ? fieldGroupsFor(m) : FACT_TABLE;
  return groups.map(g => ({ id: g.id, label: g.label, rows: g.fields.map(rowOf).filter((r): r is FactRow => !!r) })).filter(g => g.rows.length);
}
const isPacketField = (f: IntakeField): f is PacketField => (PACKET_FIELDS as readonly string[]).includes(f);
/** The rows as plain lines (the brief and the diagnostics): "Temperature: not accepted · OpenAI, 12 Nov · sent as temperature (Responses API)". */
export function parameterLines(m: IntakeModel): string[] {
  const out: string[] = [];
  let group = '';
  for (const r of parameterRows(m)) {
    if (r.group !== group) { group = r.group; out.push(`### ${group}`); }
    const sent = r.sent.length ? ` · sent as ${r.sent.join('; ')}` : '';
    /* v6.8.8.5 session 5 (X6): a price mode nobody entered is optional, not a gap (most providers state none). */
    const notYet = isPriceModeField(r.field) ? 'not entered on the card (optional)' : 'NOT KNOWN YET';
    if (r.field === 'temperature' && r.state !== 'known') { out.push(`- ${r.label}: ${TEMPERATURE_UNSTATED}${r.sent.length ? `. LocAI can send it as ${r.sent.join('; ')}; leave it out for this model unless its own page says it is accepted` : ''}`); continue; }
    out.push(`- ${r.label}: ${r.state === 'known' ? `${r.value} · ${r.source}` : r.state === 'unknown' ? `unknown (${r.reason})` : notYet}${sent}`);
  }
  return out;
}

/** Every fact the packet tracks is either known with a source, or marked unknown after someone looked (the note says where). */
function packetAccounted(m: IntakeModel): boolean {
  const p = packetFor(norm(m.provider), m.model);
  if (!p) return false;
  /* Gate G: an image or video model is accounted for over its own fields, whether its record or the packet holds each. */
  if (generativeKind(m)) return parameterRows(m).every(r => r.state !== 'not-yet');
  return PACKET_FIELDS.every(f => { const x = p.facts[f]; return !!x?.source && (x.status === 'known' || x.status === 'unknown'); });
}

// ── Wired in: detected, never declared ────────────────────────────────────────────────────────────────────────────────────
export interface Wiring {
  wired: boolean;
  /** An exact contract, or an exact published price, resolves for this id. */
  resolves: boolean;
  /** The surfaces that must offer it, and whether each does. */
  surfaces: Array<{ surface: ModelSurface; selectable: boolean }>;
  /** Plain words for what is still missing. */
  missing: string[];
  /** v6.8.8.4 Gate D1: the named gaps (chat models). */
  gaps?: IntegrationGap[];
}
const SURFACE_WORDS: Partial<Record<ModelSurface, string>> = { interact: 'Interact', projects: 'Projects', roundtable: 'Roundtable', hub: 'the Hub', squad: 'Squad', generate: 'Generate' };
/** Chat models must be selectable on every collaboration surface, Squad included; other kinds on their Generate surface. */
export const surfacesFor = (m: IntakeModel): ModelSurface[] => isHubCandidate({ modelClass: classOf(m) }) ? [...CHAT_SURFACES] : ['generate'];

/** v6.8.8.4 Gate D1: "Wired in" for a chat model means zero integration gaps (modelIntegration.ts), plus a supported
 *  lifecycle; `missing` is the gaps in plain words. A model of another class keeps its price-and-surface check and says
 *  what cannot be checked for it yet. */
export function wiring(m: IntakeModel): Wiring {
  const p = norm(m.provider);
  /* v6.8.8.5 session 4 (Gate G): an image or video model is wired in by the same rule as a chat model, zero gaps; its gaps are
     its record, its price, its request-shape test and the Generate surface (modelIntegration integrationReport). */
  if (isHubCandidate({ modelClass: classOf(m) }) || generativeKind(m)) {
    const gaps = integrationGaps(p, m.model), supported = reconcileRawId(p, m.model, undefined, m.facts).lifecycle === 'supported';
    const surfaces = surfacesFor(m).map(surface => ({ surface, selectable: !gaps.includes(`not-selectable:${surface}`) }));
    const missing = gaps.map(g => gapSentence(g, 'it'));
    if (!supported) missing.push('its lifecycle is not marked supported');
    return { wired: !gaps.length && supported, resolves: !gaps.some(g => g === 'no-exact-contract' || g === 'no-generative-record' || g === 'price-unresolved'), surfaces, missing, gaps };
  }
  const authority = pricingAuthorityFor(p, m.model);
  const resolves = (!!exactContractFor(p, m.model) || !!geminiExact(m.model) || authority.kind === 'exact-rate' || authority.kind === 'creative-rate') && authority.resolved;
  const surfaces = surfacesFor(m).map(surface => ({ surface, selectable: modelSelectable(p, m.model, surface) }));
  const supported = reconcileRawId(p, m.model, undefined, m.facts).lifecycle === 'supported';
  const missing: string[] = [];
  if (!resolves) missing.push('LocAI has no exact contract or exact price for it yet');
  const off = surfaces.filter(s => !s.selectable).map(s => SURFACE_WORDS[s.surface] ?? s.surface);
  if (off.length) missing.push(`it is not offered in ${off.join(', ')}`);
  if (resolves && !supported) missing.push('its lifecycle is not marked supported');
  return { wired: resolves && supported && surfaces.every(s => s.selectable), resolves, surfaces, missing };
}

export interface Proof { tests: boolean; message: boolean }
export const proofOf = (m: IntakeModel): Proof => ({ tests: provenByTests(norm(m.provider), m.model), message: hasProvenMessage(m) });

/** The one stage a model is at. Computed from the registries and the two flags; listing alone never reaches 4. */
export function intakeStage(m: IntakeModel): IntakeStage {
  if (wiring(m).wired) { const proof = proofOf(m); return proof.tests && proof.message ? 5 : 4; }
  const missing = essentialsMissing(m);
  /* v6.8.8.5 session 2 (Gate B, B5): ready means the essentials and every field the transport sends are known. */
  if (!readinessMissing(m).length && isMarkedReady(m)) return 3;
  if (!missing.length || packetAccounted(m)) return 2;
  return 1;
}

export type PrimaryActionId = 'gather' | 'ready' | 'integrate' | 'test';
export function primaryAction(stage: IntakeStage): { id: PrimaryActionId; label: string } | null {
  switch (stage) {
    case 1: return { id: 'gather', label: 'Gather facts' };
    case 2: return { id: 'ready', label: 'Mark ready' };
    case 3: return { id: 'integrate', label: 'Integrate with the Hub' };   // v6.8.8.4 Gate D2; the brief stays a secondary download
    case 4: return { id: 'test', label: 'Send a test message' };
    default: return null;
  }
}

/** One plain line under the stepper: what this stage means for this model. */
export function stageSentence(m: IntakeModel, stage = intakeStage(m)): string {
  switch (stage) {
    case 1: case 2: { const miss = readinessMissing(m), packet = packetFor(norm(m.provider), m.model);
      if (stage === 1 && !Object.values(packet?.facts ?? {}).some(f => f.by)) return 'A provider lists it. LocAI knows nothing about it yet, so nothing can use it.';
      if (miss.length === 1 && miss[0] === 'Price' && ['pricing.input', 'pricing.output'].every(f => packet?.facts[f as PacketField]?.status === 'known' || unconfirmedPrices(packet).includes(f as PacketField))) return 'Confirm its prices against the page, and it can be marked ready.';
      return miss.length ? `Still needed before Mark ready: ${miss.join(', ').toLowerCase()}.` : 'Everything needed to wire it in is known. Mark it ready when you are happy with it.'; }
    /* v6.8.8.5 Gate A (A6): the v6.8.8.4 sentence ("cannot finish until v6.8.8.5") is gone with Gate A. What Start needs is
       checked where Start is (hubCiLane repositoryReadiness), and said there before anything is spent. */
    case 3: return 'You marked it ready. Integrate with the Hub opens a job on LocAI\'s own code that wires it in. You see the crew, the estimate and whether that crew can finish the job before anything is spent. It moves to Wired in only when a build has zero gaps.';
    case 4: { const proof = proofOf(m); return `Wired in. ${proof.tests ? 'Its request tests are in.' : 'Its request tests are not written yet.'} ${proof.message ? 'You have sent it a real message.' : 'Send it one real message to finish.'}`; }
    /* Gate B (B2): the build the proof was sent on. */
    case 5: { const p = provenMessage(m); return `Proven. Its request tests are in and you have sent it a real message${p?.commit && p.commit !== 'unknown' ? ` on build ${p.commit.slice(0, 10)}` : p ? ' (build not recorded)' : ''}.`; }
    default: return 'Proven. Its request tests are in and you have sent it a real message.';
  }
}

// ── The brief a builder session works from ────────────────────────────────────────────────────────────────────────────────
/** v6.8.8.4 Gate D1: the registries a model's own gaps point at (modelIntegration.ts registriesFor), not a hand-kept list. */
export const registriesToTouch = (m: IntakeModel): string[] => registriesFor(norm(m.provider), integrationGaps(norm(m.provider), m.model), generativeKind(m));
export const TESTS_TO_ADD: readonly string[] = [
  'A deterministic request-shape fixture per transport the model is used on: body, headers and the parameters that must be left out.',
  'Any price boundary or effective date the provider publishes (the request just under, at and just over it; the day before and the day of a change).',
  'The exact contract resolves the same facts on every surface (Interact, Projects, Roundtable, Hub and Squad).',
  'The discovery record moves to supported because the contract and price exist, never because a provider listed it.',
  'The fallback rosters stay in parity (the existing parity test).',
  'Defaults do not change: no surface silently switches to the new model.',
];
/** v6.8.8.5 session 4 (Gate G): the tests an image or video model's integration adds (the chat list above names chat surfaces). */
export const GENERATIVE_TESTS_TO_ADD: readonly string[] = [
  'A deterministic request-shape test that sends the model through its real request builder: the fields its record lists are in the body, and a field it does not take is left out or refused before any request is sent.',
  'Its price per image or second resolves from its record, with its source and date, and the estimate shown before a request uses that price.',
  'The discovery record moves to supported because the record and price exist, never because a provider listed it.',
  'Defaults do not change: no Generate page silently switches to the new model.',
];
export const SQUAD_BRIEF_LINE = 'Squad roster entry wired through the same contracts, capabilities, pricing and fallback-parity checks';

/** The one record file this model is written in (Gate M for chat, Gate G for image and video), or undefined. */
const recordFor = (m: IntakeModel): string | undefined => (generativeKind(m) ? GENERATIVE_RECORD_FILE : RECORD_FILE[norm(m.provider)]);

/** Markdown for a builder session: the facts with sources, the registries to touch, the tests to add, and Squad. */
export function integrationBrief(m: IntakeModel & { label?: string }): string {
  const p = norm(m.provider);
  const facts = factsChecklist(m);
  const hubEligible = isHubCandidate({ modelClass: classOf(m) });
  const gk = generativeKind(m);
  const gap = wiring(m).missing;
  const record = recordFor(m);
  const lines = [
    `# Wire in ${m.label ?? m.model}`,
    '',
    `Provider: ${sourceName(p)} · Model id: \`${m.model}\` · Stage now: ${STAGE_NAMES[intakeStage(m)]}`,
    '',
    'This changes LocAI\'s source. Do it on a development branch. Do not call the provider live; Ty proves the first real message himself.',
    '',
    '## How to plan it',
    'One writing task for this model, start to finish: every registry edit and its request-shape test, by one worker in one session. No task of its own for mapping, research or listing files, and none per registry or per file.',
    '',
    '## Facts, with where each came from',
    ...facts.map(f => `- ${f.label}: ${f.known ? f.detail : 'NOT KNOWN YET. Find it on the provider\'s own page, cite the URL, or record it as unknown with the reason.'}`),
    '',
    `A fact marked "${TY_ENTRY}" was typed in by Ty. In the record, cite it as his entry with the place he names beside it (as a price he entered is cited), never as if that page had been read.`,
    '',
    '## Every parameter, by group',
    'Each field LocAI records for a model. A field marked "sent as" is put on the wire by LocAI\'s request builder: wire it from the value here, and write a request-shape test that shows it sent (or left out, where the model does not accept it). NOT KNOWN YET means find it on the provider\'s own page and cite it, or record it as unknown with the reason.',
    /* Gate G: a provider with no image or video request builder in LocAI has no fields to send yet; say so. */
    ...(gk && !generativeWiresFor(p, gk).length ? [`LocAI has no ${gk} request builder for ${sourceName(p)} yet, so no field is listed as sent. Writing one is part of this job: name the fields it sends in the record's \`wire.fields\`.`] : []),
    ...parameterLines(m),
    /* v6.8.8.5 session 5 (X6): the price modes reach the record. */
    ...(gk ? [] : ['', 'Price modes: write each one entered above into the record\'s `pricing`, with its source and date in the record\'s sources: a cache-write price as `cacheWrite`; a long-context tier as `longContext` (its threshold in input tokens and the absolute input, output and cached rates above it); Batch as `batch` (`status: \'priced\'`, its multiplier, and which rates it covers in `appliesTo`); Fast as `fastMode`. A mode not entered stays as the record shape\'s unknown or unsupported value, with the reason; never copy a neighbour\'s mode.']),
    '',
    '## Registries to touch',
    'Use the existing authorities only. Exact contracts beat family rules. A model cannot be supported without a resolvable price.',
    /* v6.8.8.5 session 4 (Gate M): one record per model. */
    /* v6.8.8.5 session 4 (Gate G): an image or video model is written in the generative record file, never a chat record. */
    ...(gk ? [`Write the model ONCE, as one record in \`${GENERATIVE_RECORD_FILE}\` (a GenerativeModelContract; copy the shape of IMAGINE_VIDEO_LITE): its kind (${gk}), its price per ${gk === 'video' ? 'second or video' : 'image'} with source and date, the fields its request builder sends (\`wire.fields\`) with what each takes (\`limits\`, \`wire.accepts\`), and the path of its request-shape test. The price registry, the creative price, its kind and the test registry read that record: do not edit them by hand. Then write the request-shape test and register it.`]
      : record ? [`Write the model ONCE, as one record in \`${record}\` (copy the shape of the records already there): its facts, its price with source and date, and the path of its request-shape test. The price table, price log, controls, profile, roster line and test registry read that record: do not edit them by hand. Then write the request-shape test and register it.`] : []),
    ...(registriesToTouch(m).length ? registriesToTouch(m).map(r => `- ${r}`) : ['- None: it has no integration gaps.']),
    '',
    '## Squad',
    hubEligible
      ? `- ${SQUAD_BRIEF_LINE}.\n- It must be selectable in Interact, Projects, Roundtable, the Hub, Squad and Compare.`
      : gk ? `- This is ${gk === 'image' ? 'an image' : 'a video'} model, so Squad and the chat surfaces do not apply. It must be offered in Generate, on ${sourceName(p)}'s ${gk} model list.`
      : '- This is not a chat model, so Squad and the Hub do not apply. Wire it for its own surface (Generate).',
    '',
    '## Tests to add',
    ...(gk ? GENERATIVE_TESTS_TO_ADD : TESTS_TO_ADD).map(t => `- ${t}`),
    '',
    '## What is missing right now',
    ...(gap.length ? gap.map(g => `- ${g}`) : ['- Nothing: it already resolves through the registries.']),
  ];
  return lines.join('\n');
}

/* ── v6.8.8.5 session 5 (X6): a wired-in model's record gets new facts through the Hub, not by hand ───────────────────────
   GPT-6.2 Sol's and Astra's records list the long-context tier, cache write, Batch and Fast as unknown, because the card
   could not hold them. Once they are entered on the card (Price modes, with their source), a model whose record lacks them
   is offered "Update its record with the Hub": a job on LocAI's own code, through the one box (crew and estimate shown,
   nothing spent before Start), that writes those facts into the record with their sources, and re-cites every fact Ty
   typed in as his. */
export function recordUpdates(m: IntakeModel): Array<{ field: IntakeField; label: string; value: string; source: string }> {
  const p = norm(m.provider), exact = exactContractFor(p, m.model);
  if (!exact) return [];
  const inRecord = recordModes(exact);
  const pending = PRICE_MODE_FIELDS.filter(f => packetKnown(m, f) && !inRecord[f]);
  return pending.map(f => { const x = packetKnown(m, f)!; return { field: f, label: FIELD_LABEL[f], value: x.stated ?? String(x.value), source: sourceOf(x) }; });
}
export function recordUpdateJob(m: IntakeModel & { label?: string }): BriefJobRequest | null {
  const p = norm(m.provider), exact = exactContractFor(p, m.model), updates = recordUpdates(m);
  if (!exact || !updates.length) return null;
  const label = m.label ?? m.model, name = `update-${m.model}.md`;
  const packet = packetFor(p, m.model);
  const tyFacts = packet ? (Object.entries(packet.facts) as Array<[IntakeField, PacketFact]>).filter(([f, x]) => x?.by === 'ty' && x.status === 'known' && !(PRICE_MODE_FIELDS as readonly string[]).includes(f)) : [];
  const text = [
    `# Update the record of ${label} (\`${m.model}\`, ${sourceName(p)})`,
    '',
    `Its record is in \`${RECORD_FILE[p as keyof typeof RECORD_FILE] ?? 'src/data/exactModelContracts.ts'}\`. Change only this record (and its request-shape test if a new value needs one), nothing else. Do not call the provider live.`,
    '',
    '## Facts to add, with where each came from',
    ...updates.map(u => `- ${u.label}: ${u.value} · ${u.source}`),
    '',
    'Price modes: write a cache-write price as `cacheWrite`; a long-context tier as `longContext` (its threshold in input tokens and the absolute input, output and cached rates above it); Batch as `batch` (`status: \'priced\'`, its multiplier, and which rates it covers in `appliesTo`); Fast as `fastMode`. Put each source and its date in the record\'s sources, and remove the matching line from its unknowns.',
    ...(tyFacts.length ? ['', `## Facts Ty typed in (cite each as "${TY_ENTRY}" with the place he names, not as read from that page)`, ...tyFacts.map(([f, x]) => `- ${FIELD_LABEL[f] ?? f}: ${x.stated ?? String(x.value)} · ${sourceOf(x)}`)] : []),
  ].join('\n');
  return {
    name: `Update ${label}'s record: ${updates.map(u => u.label.toLowerCase()).join(', ')}`.slice(0, 120),
    ask: `Update the record of ${label} (\`${m.model}\`, ${sourceName(p)}) with the facts in ${name}, each with its source, and change nothing else.`,
    acceptance: [...updates.map(u => `${label}'s record holds its ${u.label.toLowerCase()} (${u.value}), cited to ${u.source}.`),
      ...(tyFacts.length ? [`Every fact Ty typed in is cited in ${label}'s record as ${TY_ENTRY}, with the place he named.`] : []),
      `${label} still has zero integration gaps and its request-shape test passes.`],
    open: [],
    files: [{ name, text, bytes: new TextEncoder().encode(text).length }],
    target: 'locai',
    review: true,
    integrates: [{ provider: p, model: m.model }],
  };
}

/* v6.8.8.12 Gate Z.0. Cause (job_my0piuiv_dl2p): the Lead planned one model as six tasks in a row. Each began with nothing cached,
   and a read-only "map the files" task cost $1.98 for files the Implementer then read again itself. One model is one record and
   one test: one writer does it in one session. */
export const ONE_MODEL_ONE_TASK = 'Plan this as ONE writing task: the Implementer reads what it needs, makes every registry edit and writes and registers the request-shape test, in that one task. Add at most one more task, a short check of the diff and the remaining gaps after it. No separate task to map, research or list files, and none per registry or per file.';
/** v6.8.8.4 Gate D2: "Integrate with the Hub". A repository job on LocAI's own code, started through Gate C's one start
 *  from the Hub's one box (it opens prefilled, with the crew and the estimate shown, and nothing is spent before Start):
 *  the ask names the model; the acceptance lines are its gaps in plain words plus the completeness test; the brief (the
 *  confirmed facts with their sources, the registries its gaps point at, the tests to add) goes as a file.
 *  v6.8.8.5 session 2 (Gate B, B1): several models, one job: one grant, one branch, one CI run per push, one draft. The
 *  brief file carries each model's facts in its own section; each model's acceptance lines name it; each model is its own
 *  outcome (its own request-shape test, required by name on CI). */
export function integrationJob(input: (IntakeModel & { label?: string }) | ReadonlyArray<IntakeModel & { label?: string }>): BriefJobRequest {
  const models = (Array.isArray(input) ? input : [input]) as ReadonlyArray<IntakeModel & { label?: string }>;
  if (!models.length) throw new Error('Pick at least one model to integrate.');
  const integrates = models.map(m => ({ provider: norm(m.provider), model: m.model }));
  if (models.length === 1) {
    const m = models[0], p = norm(m.provider), label = m.label ?? m.model;
    const text = integrationBrief(m), name = `wire-in-${m.model}.md`;
    return {
      name: `Integrate ${label}`,
      ask: `Integrate ${label} (\`${m.model}\`, ${sourceName(p)}) into LocAI so it has zero integration gaps. Its confirmed facts and where each came from are in ${name}; use only those and LocAI's existing registries, and never a neighbour's settings or price. ${ONE_MODEL_ONE_TASK}`,
      acceptance: acceptanceLines(integrationGaps(p, m.model), label, m.model),
      open: [],
      files: [{ name, text, bytes: new TextEncoder().encode(text).length }],
      target: 'locai',
      review: true,
      integrates,
    };
  }
  const labels = models.map(m => m.label ?? m.model);
  const list = labels.length === 2 ? labels.join(' and ') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
  const name = `wire-in-${models.length}-models.md`;
  const text = [
    `# Wire in ${models.length} models: ${list}`,
    '',
    'One job wires in every model below. Each model is its own outcome: its own request-shape test (registered in REQUEST_SHAPE_TESTS), required by name on CI. A model that is done is not read or written again; a repair works only on the models still open.',
    '',
    ...models.flatMap(m => ['', integrationBrief(m).split('\n').map(l => (l.startsWith('#') ? `#${l}` : l)).join('\n')]),
  ].join('\n');
  const per = Math.max(3, Math.floor(12 / models.length));
  return {
    name: `Integrate ${models.length} models: ${list}`.slice(0, 120),
    ask: `Integrate ${models.map(m => `${m.label ?? m.model} (\`${m.model}\`, ${sourceName(norm(m.provider))})`).join(', ')} into LocAI so each has zero integration gaps. Their confirmed facts and where each came from are in ${name}, one section per model; use only those and LocAI's existing registries, and never a neighbour's settings or price. Plan one writing task per model, so each model's outcome stands on its own.`,
    acceptance: models.flatMap(m => acceptanceLines(integrationGaps(norm(m.provider), m.model), m.label ?? m.model, m.model, per)),
    open: [],
    files: [{ name, text, bytes: new TextEncoder().encode(text).length }],
    target: 'locai',
    review: true,
    integrates,
  };
}
