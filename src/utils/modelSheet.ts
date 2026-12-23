// ── modelSheet.ts (v6.8.8.12 session 2B, A2) — what Squad says about one exact model: its figures and its skills ──
//
// Cause (Ty 12-23: "Claude Sonnet 5.5 · Window: Unknown"): Squad read only the profile composed from the picker lists, which holds no
// limits, while the model's own record held them. The record is read first now (exactModelContracts, geminiArgonContract), then
// the profile. Nothing is taken from a neighbour, and what nobody wrote down stays Unknown.
//
// A skill says how LocAI knows it:
//   · proven      — LocAI's own runs of this exact model used it (a Hub worker's tool calls, a request that hit the cache);
//   · documented  — the model's record or profile says so; LocAI has not seen it work yet;
//   · unsupported — the record says it does not;
//   · unknown     — nobody wrote it down. Never shown as unsupported.
import type { CloudProviderId } from '../globalNavigation';
import { exactContractFor } from '../data/exactModelContracts';
import { geminiExact } from '../data/geminiArgonContract';
import { exactTextPrice } from './exactPricing';
import { fastModeOf } from './fastMode';
import { hubModelContract, MODALITIES, type Truth } from './hubModelContract';
import type { ModelProfile, Tri } from './modelProfile';
import type { Provider } from './modelCapabilities';

export type SkillState = 'proven' | 'documented' | 'unsupported' | 'unknown';
export type SkillId = 'tools' | 'structured' | 'web' | 'code' | 'vision' | 'audio' | 'cache';
export interface Skill { id: SkillId; label: string; state: SkillState; /** how LocAI knows, in one sentence */ why: string }
export const SKILL_LABEL: Readonly<Record<SkillId, string>> = { tools: 'Tools', structured: 'Structured Output', web: 'Web Search', code: 'Code', vision: 'Vision', audio: 'Audio', cache: 'Cache' };
export const SKILL_STATE_WORD: Readonly<Record<SkillState, string>> = { proven: 'Proven', documented: 'Documented', unsupported: 'Unsupported', unknown: 'Not verified' };
/** What LocAI's own receipts of this exact model show. */
export type SkillProof = Partial<Record<SkillId, { times: number; lastAt?: number }>>;

export interface ModelSheet {
  context?: number;
  /** a number, or that the provider states no limit */ maxOutput?: number | 'unlimited';
  price?: { input: number; output: number; note?: string };
  speed: { name: string; multiplier: number } | null;
  efforts: string[]; defaultEffort?: string;
  skills: Skill[];
  /** the kinds of content it takes and gives, as recorded */ takes: string[]; gives: string[];
  /** the record the figures come from, or the profile */ basis: string;
}
const truthOf = (v: Tri | undefined): Truth => (v === true ? 'supported' : v === false ? 'unsupported' : 'unknown');

export function modelSheet(provider: CloudProviderId, model: string, profile: ModelProfile, proof: SkillProof = {}): ModelSheet {
  const p = provider as Provider, exact = exactContractFor(provider, model), gem = provider === 'gemini' ? geminiExact(model) : undefined, hub = hubModelContract(p, model);
  const record = exact ? `its record (read ${exact.verifiedOn})` : gem ? `its record (read ${gem.verifiedOn})` : 'the provider profile LocAI keeps';
  const rate = exactTextPrice(provider, model), own = profile.pricing ?? profile.timeTieredPricing?.offPeak;
  const price = rate ? { input: rate.input, output: rate.output, ...(rate.note ? { note: rate.note } : {}) } : own?.inputPerMTok != null && own.outputPerMTok != null ? { input: own.inputPerMTok, output: own.outputPerMTok, ...(own.note ? { note: own.note } : {}) } : undefined;
  const fast = fastModeOf(provider, model), effort = hub.controls.effort;
  /** a provider-run tool: the record's own list decides; without one, what LocAI offers for this model is documented and the rest unknown */
  const hosted = (id: string, tri?: Tri): Truth => {
    /* a model that takes no tools at all (GPT Audio) is not given its provider's list */
    if (!exact && !gem && hub.functionCalling.value === 'unsupported') return 'unknown';
    if (hub.hostedTools.some(t => t.id === id)) return 'supported';
    if (exact && exact.hostedTools !== 'unknown') return exact.hostedTools.includes(id) ? 'supported' : 'unsupported';
    if (gem) return gem.supportedNeeds.includes(id === 'webSearch' ? 'google-search' : 'code-execution') ? 'supported' : 'unknown';
    return truthOf(tri);
  };
  const cache: Truth = exact ? (exact.pricing.cachedInput !== undefined ? 'supported' : 'unknown') : gem || rate?.cachedInput !== undefined ? 'supported' : truthOf(profile.tools.contextCache);
  const facts: Record<SkillId, Truth> = {
    tools: exact && exact.functionCalling !== 'unknown' ? exact.functionCalling : gem?.supportedNeeds.includes('function-calling') ? 'supported' : hub.functionCalling.value,
    structured: exact && exact.structuredOutput !== 'unknown' ? exact.structuredOutput : gem?.supportedNeeds.includes('structured-output') ? 'supported' : truthOf(profile.tools.structuredOutput),
    web: hosted('webSearch', profile.tools.hostedWebSearch),
    code: hosted('codeInterpreter') === 'supported' || hosted('codeExecution') === 'supported' ? 'supported' : hosted('codeInterpreter'),
    vision: hub.input.image.value, audio: hub.input.audio.value, cache,
  };
  const skills = (Object.keys(SKILL_LABEL) as SkillId[]).map((id): Skill => {
    const seen = proof[id], state: SkillState = seen?.times ? 'proven' : facts[id] === 'supported' ? 'documented' : facts[id];
    return { id, label: SKILL_LABEL[id], state, why: seen?.times ? `LocAI has used it on this model ${seen.times} time${seen.times === 1 ? '' : 's'}${seen.lastAt ? `, last on ${new Date(seen.lastAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : ''}.`
      : state === 'documented' ? `Stated in ${record}. LocAI has no run of its own that shows it.` : state === 'unsupported' ? `Not offered, by ${record}.` : 'Nobody has written down whether it can.' };
  });
  return {
    context: exact?.contextWindow ?? gem?.contextWindow ?? profile.limits.contextWindow,
    maxOutput: exact ? (exact.outputLimit.kind === 'unlimited' ? 'unlimited' : exact.outputLimit.kind === 'tokens' ? exact.outputLimit.value : exact.maxOutput) : gem?.synchronousOutput ?? profile.limits.maxOutput,
    ...(price ? { price } : {}),
    speed: fast.offered ? { name: fast.offer.name === 'Priority' ? 'Priority' : 'Fast', multiplier: fast.offer.multiplier } : null,
    efforts: effort.state === 'ladder' ? effort.levels.filter(l => l !== 'none') : [], ...(exact?.defaultEffort ? { defaultEffort: exact.defaultEffort } : gem ? { defaultEffort: gem.defaultThinking } : effort.fallback ? { defaultEffort: effort.fallback } : {}),
    skills, takes: MODALITIES.filter(m => hub.input[m].value === 'supported'), gives: MODALITIES.filter(m => hub.output[m].value === 'supported'), basis: record,
  };
}
/** "1M", "1.05M", "200K", "64K". */
export const tokensShort = (n: number): string => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
export const usdShort = (n: number): string => `$${+n.toFixed(3)}`;

/* ── the bench: what a provider offers now, and what came before ── */
export interface BenchModel { key: string; provider: string; model: string; label: string; lifecycle?: string }
/** A model's line and its version, from its id ("claude-opus-5-5": claude-opus, 5.5), or its label when the id has no number. Pure. */
export function lineOf(model: string, label = model): { line: string; version: number | null } {
  const id = model.toLowerCase().replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, ''), text = /\d/.test(id) ? id : label.toLowerCase().replace(/\s+/g, '-');
  const m = /(\d+)(?:[.-](\d{1,2})(?![\d.]))?/.exec(text);
  const line = id.replace(/\d+(?:[.-]\d{1,2}(?![\d.]))?/, '').replace(/-(?:preview|exp)\b/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return { line, version: m ? Number(m[2] === undefined ? m[1] : `${m[1]}.${m[2]}`) : null };
}
/** Split a provider's models into the ones it leads with and the older ones: the newest of each line, in the provider's newest
 *  generation. A model he prefers (`keep`) is never put away. A rolling "latest" alias is no model of its own. Pure. */
export function benchOf<M extends BenchModel>(models: readonly M[], keep: ReadonlySet<string> = new Set()): { front: M[]; legacy: M[] } {
  const read = models.map(m => ({ m, ...lineOf(m.model, m.label), old: /-latest$/.test(m.model) || m.lifecycle === 'deprecated' || m.lifecycle === 'retired' }));
  /* Audio models are numbered on their own ("gpt-audio-1.5"), so their generation says nothing of the provider's. */
  const own = (line: string) => /audio/.test(line);
  const top = new Map<string, number>(), newest = new Map<string, number>();
  for (const r of read) if (!r.old && r.version !== null) {
    if (!own(r.line)) top.set(r.m.provider, Math.max(top.get(r.m.provider) ?? 0, Math.floor(r.version)));
    const k = `${r.m.provider}:${r.line}`; newest.set(k, Math.max(newest.get(k) ?? 0, r.version));
  }
  const front: M[] = [], legacy: M[] = [];
  for (const r of read) {
    const now = !r.old && (r.version === null || (r.version === newest.get(`${r.m.provider}:${r.line}`) && (own(r.line) || Math.floor(r.version) >= (top.get(r.m.provider) ?? 0))));
    (now || keep.has(r.m.key) ? front : legacy).push(r.m);
  }
  return { front, legacy };
}

/* ── what LocAI's own receipts show ── */
interface SeenAttempt { provider?: string; model?: string; outcome: string; toolActions: number; startedAt: number; endedAt?: number }
interface SeenCall { provider: string; model: string; at: number; usage?: { cachedInputTokens?: number } }
/** From the Hub's worker attempts (a finished one that called LocAI's tools) and the settled requests (one that read the cache), by
 *  "provider::model". The two skills LocAI records per run; the others are never called proven. Pure. */
export function skillProofs(attempts: Iterable<SeenAttempt>, calls: Iterable<SeenCall>, identity: (provider: string, model: string) => { provider: string; model: string }): Map<string, SkillProof> {
  const out = new Map<string, SkillProof>();
  const saw = (provider: string, model: string, skill: SkillId, at: number) => { const id = identity(provider, model), k = `${id.provider}::${id.model}`, p = out.get(k) ?? {}, was = p[skill]; out.set(k, { ...p, [skill]: { times: (was?.times ?? 0) + 1, lastAt: Math.max(was?.lastAt ?? 0, at) } }); };
  for (const a of attempts) if (a.outcome === 'completed' && a.toolActions > 0 && a.provider && a.model) saw(a.provider, a.model, 'tools', a.endedAt ?? a.startedAt);
  for (const c of calls) if ((c.usage?.cachedInputTokens ?? 0) > 0 && c.model) saw(String(c.provider), c.model, 'cache', c.at);
  return out;
}
