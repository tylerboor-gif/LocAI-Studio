// ── modelIntake.ts (v6.8.7.2 Gate 6, D12) — A NEW MODEL'S PATH, IN TY'S WORDS ─────────────────────────────────────────────
//
// Pure helpers behind Hub › Squad › New models. Nothing here mutates support: the five stages are READ from the
// registries (and from two small owner flags), never declared.
//
//   1 Spotted           a provider lists it
//   2 Facts gathered    every fact is known with a source and a date, or marked unknown after looking
//   3 Ready to wire in  nothing essential is unknown (id, price, context, longest reply, thinking controls) and Ty said so
//   4 Wired in          DETECTED: an exact contract or exact price resolves AND the model is selectable on every surface
//                       that offers its provider's models (Squad included for Hub-eligible models). A provider listing
//                       an id never gets it here.
//   5 Proven            request-shape tests for this id exist in the repo AND Ty has sent it one real message.
//
// Facts come from `modelDiscovery` (what a provider reported, the qualification packet) and the exact registries
// (`exactModelContracts`, `geminiArgonContract`, the price tables). Family rules are never evidence for a new id.

import {
  PACKET_FIELDS, pricingAuthorityFor, reconcileRawId, packetFor, isHubCandidate, subscribeDiscoveries, fitsPacketField, localDay,
  type PacketField, type PacketFact, type RawModelFacts,
} from './modelDiscovery';
import { modelSelectable, type ModelSurface } from './hubRoster';
import { exactContractFor } from '../data/exactModelContracts';
import { geminiExact } from '../data/geminiArgonContract';
import { hubModelContract } from './hubModelContract';
import { modelClassOf, type ModelClass } from '../data/modelLifecycleRegistry';
import { integrationGaps, gapSentence, registriesFor, provenByTests, acceptanceLines, CHAT_SURFACES, type IntegrationGap } from './modelIntegration';
import type { BriefJobRequest } from './hubBrief';
import type { Provider } from './modelCapabilities';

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
export function intakeKind(m: IntakeModel): IntakeKind {
  const c = m.modelClass ?? modelClassOf(m.model);
  return c === 'chat' || c === 'image' || c === 'video' ? c : c === 'audio' || c === 'realtime' ? 'audio' : 'other';
}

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
const listeners = new Set<() => void>();
const readMap = (key: string): Record<string, number> => { try { const v = JSON.parse(localStorage.getItem(key) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const writeMap = (key: string, value: Record<string, number>) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: the flag simply does not stick */ } listeners.forEach(fn => fn()); };
/** Re-render when an intake flag changes, a discovery changes, or the roster changes. */
export function subscribeIntake(fn: () => void): () => void { listeners.add(fn); const off = subscribeDiscoveries(fn); return () => { listeners.delete(fn); off(); }; }

/** Ty sent this model one real message. Chat surfaces call this after a successful reply. */
export function recordProvenMessage(provider: Provider | 'gpt', model: string, now = Date.now()): void {
  const key = intakeKey({ provider, model });
  const map = readMap(PROVEN_KEY);
  if (map[key]) return;
  writeMap(PROVEN_KEY, { ...map, [key]: now });
}
export const hasProvenMessage = (m: Pick<IntakeModel, 'provider' | 'model'>): boolean => !!readMap(PROVEN_KEY)[intakeKey(m)];
export function markReady(m: Pick<IntakeModel, 'provider' | 'model'>, now = Date.now()): void { writeMap(READY_KEY, { ...readMap(READY_KEY), [intakeKey(m)]: now }); }
export const isMarkedReady = (m: Pick<IntakeModel, 'provider' | 'model'>): boolean => !!readMap(READY_KEY)[intakeKey(m)];
export function __resetIntakeForTests(): void { try { localStorage.removeItem(PROVEN_KEY); localStorage.removeItem(READY_KEY); } catch { /* */ } listeners.forEach(fn => fn()); }

// ── Plain-words formatting ────────────────────────────────────────────────────────────────────────────────────────────────
const SOURCE_NAME: Record<string, string> = { anthropic: 'Anthropic', openai: 'OpenAI', gemini: 'Google', xai: 'xAI', kimi: 'Moonshot', deepseek: 'DeepSeek', zai: 'Z.ai', alibaba: 'Alibaba' };
export const sourceName = (p: Provider | 'gpt'): string => SOURCE_NAME[norm(p)] ?? norm(p);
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
/* v6.8.8.5 Gate L (L6) [T]: "tools are not optional, they are used on every surface the model is offered." Tools are an
   essential fact: a model is not ready without it, and the integration brief carries it like the others. */
export type EssentialId = 'id' | 'price' | 'context' | 'output' | 'thinking' | 'tools';
export interface IntakeFact { id: EssentialId; label: string; known: boolean; /** "$1 in, $5 out · OpenAI, 12 Nov" when known. */ detail?: string }
export const ESSENTIALS: readonly EssentialId[] = ['id', 'price', 'context', 'output', 'thinking', 'tools'];

/* v6.8.8 close (F6). Cause: a fact TIA kept was shown here whatever it was, so a page heading read as "Tools: known (6.2 Sol
   vs 6.1 Sol, same prompt…)". A fact TIA read counts only when its value fits its field (modelDiscovery.fitsPacketField);
   one kept before this check that does not fit reads as not known until she looks again. */
const packetKnown = (m: IntakeModel, f: PacketField): PacketFact | undefined => {
  const x = packetFor(norm(m.provider), m.model)?.facts[f];
  return x?.status === 'known' && x.source && (x.by !== 'tia' || fitsPacketField(f, x.value)) ? x : undefined;
};
/* v6.8.8 close (F9). Cause: this line showed the source text TIA wrote, which carried a UTC day ("read 2026-11-23") while
   the fact list above it shows Ty's own day ("read Nov 22, 2026"). A fact TIA read is now worded here from its page and
   times with the same formatter as the fact list (modelDiscovery.localDay). */
const sourceOf = (x: PacketFact): string => x.by === 'tia' && x.sourceUrl && x.fetchedAt
  ? `${x.sourceTitle || x.sourceUrl} (${x.sourceUrl}), read ${localDay(x.fetchedAt)}${x.confirmedAt ? `; confirmed by you ${localDay(x.confirmedAt)}` : ''}`
  : x.source ?? '';
const numOf = (v: string | number | null | undefined): number | undefined => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[,_\s]/g, '')); return Number.isFinite(n) && n > 0 ? n : undefined; };

/** Every fact the intake shows for one model, each with where it came from, or "not known yet". Provider-reported facts fill themselves in. */
export function factsChecklist(m: IntakeModel): IntakeFact[] {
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

  const pThink = packetKnown(m, 'reasoning.effortLevels') ?? packetKnown(m, 'thinking');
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
export const essentialsMissing = (m: IntakeModel): string[] => factsChecklist(m).filter(f => (ESSENTIALS as readonly string[]).includes(f.id) && !f.known).map(f => f.label);

/** Every fact the packet tracks is either known with a source, or marked unknown after someone looked (the note says where). */
function packetAccounted(m: IntakeModel): boolean {
  const p = packetFor(norm(m.provider), m.model);
  if (!p) return false;
  return PACKET_FIELDS.every(f => { const x = p.facts[f]; return !!x.source && (x.status === 'known' || x.status === 'unknown'); });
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
export const surfacesFor = (m: IntakeModel): ModelSurface[] => isHubCandidate({ modelClass: m.modelClass ?? modelClassOf(m.model) }) ? [...CHAT_SURFACES] : ['generate'];

/** v6.8.8.4 Gate D1: "Wired in" for a chat model means zero integration gaps (modelIntegration.ts), plus a supported
 *  lifecycle; `missing` is the gaps in plain words. A model of another class keeps its price-and-surface check and says
 *  what cannot be checked for it yet. */
export function wiring(m: IntakeModel): Wiring {
  const p = norm(m.provider);
  if (isHubCandidate({ modelClass: m.modelClass ?? modelClassOf(m.model) })) {
    const gaps = integrationGaps(p, m.model), supported = reconcileRawId(p, m.model).lifecycle === 'supported';
    const surfaces = surfacesFor(m).map(surface => ({ surface, selectable: !gaps.includes(`not-selectable:${surface}`) }));
    const missing = gaps.map(g => gapSentence(g, 'it'));
    if (!supported) missing.push('its lifecycle is not marked supported');
    return { wired: !gaps.length && supported, resolves: !gaps.some(g => g === 'no-exact-contract' || g === 'price-unresolved'), surfaces, missing, gaps };
  }
  const authority = pricingAuthorityFor(p, m.model);
  const resolves = (!!exactContractFor(p, m.model) || !!geminiExact(m.model) || authority.kind === 'exact-rate' || authority.kind === 'creative-rate') && authority.resolved;
  const surfaces = surfacesFor(m).map(surface => ({ surface, selectable: modelSelectable(p, m.model, surface) }));
  const supported = reconcileRawId(p, m.model).lifecycle === 'supported';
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
  if (!missing.length && isMarkedReady(m)) return 3;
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
    case 1: return 'A provider lists it. LocAI knows nothing about it yet, so nothing can use it.';
    case 2: { const miss = essentialsMissing(m); return miss.length ? `Still not known: ${miss.join(', ').toLowerCase()}. It can't be marked ready until those are filled in.` : 'Every essential fact is in. Mark it ready when you are happy with them.'; }
    /* v6.8.8.5 Gate A (A6): the v6.8.8.4 sentence ("cannot finish until v6.8.8.5") is gone with Gate A. What Start needs is
       checked where Start is (hubCiLane repositoryReadiness), and said there before anything is spent. */
    case 3: return 'You marked it ready. Integrate with the Hub opens a job on LocAI\'s own code that wires it in. You see the crew, the estimate and whether that crew can finish the job before anything is spent. It moves to Wired in only when a build has zero gaps.';
    case 4: { const proof = proofOf(m); return `Wired in. ${proof.tests ? 'Its request tests are in.' : 'Its request tests are not written yet.'} ${proof.message ? 'You have sent it a real message.' : 'Send it one real message to finish.'}`; }
    default: return 'Proven. Its request tests are in and you have sent it a real message.';
  }
}

// ── The brief a builder session works from ────────────────────────────────────────────────────────────────────────────────
/** v6.8.8.4 Gate D1: the registries a model's own gaps point at (modelIntegration.ts registriesFor), not a hand-kept list. */
export const registriesToTouch = (m: IntakeModel): string[] => registriesFor(norm(m.provider), integrationGaps(norm(m.provider), m.model));
export const TESTS_TO_ADD: readonly string[] = [
  'A deterministic request-shape fixture per transport the model is used on: body, headers and the parameters that must be left out.',
  'Any price boundary or effective date the provider publishes (the request just under, at and just over it; the day before and the day of a change).',
  'The exact contract resolves the same facts on every surface (Interact, Projects, Roundtable, Hub and Squad).',
  'The discovery record moves to supported because the contract and price exist, never because a provider listed it.',
  'The fallback rosters stay in parity (the existing parity test).',
  'Defaults do not change: no surface silently switches to the new model.',
];
export const SQUAD_BRIEF_LINE = 'Squad roster entry wired through the same contracts, capabilities, pricing and fallback-parity checks';

/** Markdown for a builder session: the facts with sources, the registries to touch, the tests to add, and Squad. */
export function integrationBrief(m: IntakeModel & { label?: string }): string {
  const p = norm(m.provider);
  const facts = factsChecklist(m);
  const hubEligible = isHubCandidate({ modelClass: m.modelClass ?? modelClassOf(m.model) });
  const gap = wiring(m).missing;
  const lines = [
    `# Wire in ${m.label ?? m.model}`,
    '',
    `Provider: ${sourceName(p)} · Model id: \`${m.model}\` · Stage now: ${STAGE_NAMES[intakeStage(m)]}`,
    '',
    'This changes LocAI\'s source. Do it on a development branch. Do not call the provider live; Ty proves the first real message himself.',
    '',
    '## Facts, with where each came from',
    ...facts.map(f => `- ${f.label}: ${f.known ? f.detail : 'NOT KNOWN YET. Find it on the provider\'s own page, cite the URL, or record it as unknown with the reason.'}`),
    '',
    '## Registries to touch',
    'Use the existing authorities only. Exact contracts beat family rules. A model cannot be supported without a resolvable price.',
    ...(registriesToTouch(m).length ? registriesToTouch(m).map(r => `- ${r}`) : ['- None: it has no integration gaps.']),
    '',
    '## Squad',
    hubEligible
      ? `- ${SQUAD_BRIEF_LINE}.\n- It must be selectable in Interact, Projects, Roundtable, the Hub, Squad and Compare.`
      : '- This is not a chat model, so Squad and the Hub do not apply. Wire it for its own surface (Generate).',
    '',
    '## Tests to add',
    ...TESTS_TO_ADD.map(t => `- ${t}`),
    '',
    '## What is missing right now',
    ...(gap.length ? gap.map(g => `- ${g}`) : ['- Nothing: it already resolves through the registries.']),
  ];
  return lines.join('\n');
}

/** v6.8.8.4 Gate D2: "Integrate with the Hub". A repository job on LocAI's own code, started through Gate C's one start
 *  from the Hub's one box (it opens prefilled, with the crew and the estimate shown, and nothing is spent before Start):
 *  the ask names the model; the acceptance lines are its gaps in plain words plus the completeness test; the brief (the
 *  confirmed facts with their sources, the registries its gaps point at, the tests to add) goes as a file. */
export function integrationJob(m: IntakeModel & { label?: string }): BriefJobRequest {
  const p = norm(m.provider), label = m.label ?? m.model;
  const text = integrationBrief(m), name = `wire-in-${m.model}.md`;
  return {
    name: `Integrate ${label}`,
    ask: `Integrate ${label} (\`${m.model}\`, ${sourceName(p)}) into LocAI so it has zero integration gaps. Its confirmed facts and where each came from are in ${name}; use only those and LocAI's existing registries, and never a neighbour's settings or price.`,
    acceptance: acceptanceLines(integrationGaps(p, m.model), label, m.model),
    open: [],
    files: [{ name, text, bytes: new TextEncoder().encode(text).length }],
    target: 'locai',
    review: true,
    integrates: { provider: p, model: m.model },
  };
}
