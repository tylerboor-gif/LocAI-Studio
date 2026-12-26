// ── link/composerContract.ts (v6.8.8.13 session 4, Gate B1) — what can be made and asked here, for a composer that is somewhere else ──
//
// A phone's composer must offer exactly the models, levels, tools and prices this LocAI has, and never one it kept from last month. So it
// holds no list: LocAI writes this record from the same places its own screens read (the roster, the exact records, capabilities,
// prices, fast mode, the Roundtable's presets, TIA's cards), and its hash names it. A model added to LocAI's contracts is in the next
// record by itself. What a phone sends names the hash it was made from; Home refuses one made from another (`stale`).
//
//   · `composerPayload` is pure: the same registries give the same record, in the same order.
//   · The date it is made is not in it, but prices are the day's (a dated price that changes changes the hash).
//   · No prompt text, no key, nothing of his: only what LocAI could do for anyone.
import { modelRoster, modelSelectable, subscribeRoster, type ModelSurface, type RosterEntry } from '../../hubRoster';
import { effortFor, temperatureFor, thinkingFor, EFFORT_COPY, type Provider } from '../../modelCapabilities';
import { outputCapFor } from '../../modelContract';
import { toolSwitchesFor } from '../../modelRequestOptions';
import type { ProviderKey } from '../../../types';
import { fastModeOf } from '../../fastMode';
import { exactCreativePrice, exactTextPrice, todayIso } from '../../exactPricing';
import { exactContractFor } from '../../../data/exactModelContracts';
import { geminiExact } from '../../../data/geminiArgonContract';
import { generativeContractFor } from '../../../data/generativeModelContracts';
import { subscribePrices } from '../../pricingRegistry';
import { providerName, registryKeyFor } from '../../providerNames';
import { DEFAULT_RECENT_MESSAGE_WINDOW, DEFAULT_SPEND_CEILING, DEFAULT_STANCE_ID, MAX_ROUNDS, ROUNDTABLE_OUTPUT_ALLOWANCE, SEAT_DEFAULTS, SEAT_MAX_TOKENS_CEILING, SPEAKER_META, STANCE_PRESETS, type Speaker, type TranscriptMode } from '../../roundtable';
import { MODEL_CARDS, controlsFor, localControls, type TaiControl } from '../modelConfig';
import { LOCAL_MODEL_PROFILES, contextOf, nameOf, outputLimitOf } from '../localModels';
import { PAID_DEFAULT_MODEL, PAID_DEFAULT_OF, PAID_DEFAULT_OUTPUT, paidModels, paidToolOffers, spokenLevel } from '../brains/paidChoice';
import { CLOUD_OPTIONS } from '../brains/deepSeat';
import { sha256Hex } from '../../sourceCapture';
import { canonicalJson } from './protocol';
import { makerFacts, promptMax } from '../../makerControls';
import { defaultTextModel } from '../../modelDefaults';
import type { MakerControl, MakerQuote } from './composerMath';

export const COMPOSER_SCHEMA = 'locai.tia-link.composer/1';
/** Every way a room can carry its earlier words. The type holds the list whole: a mode added there and not here does not compile. */
const TRANSCRIPT_MODES = Object.keys({ continuation: 1, recent: 1, full: 1 } satisfies Record<TranscriptMode, 1>);

interface Price { input: number; output: number; cachedInput?: number; cacheWrite?: number }
export interface ComposerModel {
  provider: string; providerName: string; model: string; label: string; kinds: string[];
  context?: number;
  /** The levels this exact model takes; none: it has no such control, and `reason` says why. */
  effort: { levels: string[]; start: string; reason?: string }; thinking: { style: string; canDisable: boolean; lowest?: string };
  temperature: { free: boolean; fixed?: number; reason?: string }; output: { mode: string; min?: number; max?: number };
  tools: Array<{ id: string; label: string; blurb: string }>;
  fast: { name: string; multiplier: number; input: number; output: number; preview: boolean } | null;
  /** Dollars per million tokens today, or null: LocAI does not know, and says so. */
  price: Price | null;
}
export interface ComposerMaker { provider: string; providerName: string; model: string; label: string; kinds: string[]; price: { status: string; unit: string; points: Array<{ label: string; usd: number }>; note?: string }; limits?: Record<string, unknown>; modes?: readonly string[];
  /** v6.8.8.14 s2 (Gate A): what it takes and what that costs (makerControls.ts). None: it is made on its own page at the Mac. */ controls?: MakerControl[]; sources?: { max: number; needs?: boolean }; quote?: MakerQuote | null; promptMax?: number }
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;   // undefined goes; nothing shared with a registry
const byId = <T extends { provider: string; model: string }>(a: T, b: T) => (a.provider < b.provider ? -1 : a.provider > b.provider ? 1 : 0);

function modelOf(e: RosterEntry, date: string): ComposerModel {
  const p = e.provider as Provider, effort = effortFor(p, e.model), thinking = thinkingFor(p, e.model), t = temperatureFor(p, e.model), cap = outputCapFor(p, e.model), fast = fastModeOf(p, e.model), price = exactTextPrice(p, e.model, { date });
  const context = exactContractFor(p, e.model)?.contextWindow ?? (p === 'gemini' ? geminiExact(e.model)?.contextWindow : undefined);
  return clean({
    provider: p, providerName: providerName(p), model: e.model, label: exactContractFor(p, e.model)?.label ?? geminiExact(e.model)?.label ?? e.label, kinds: [...e.kinds].sort(), context,
    effort: { levels: effort.levels.map(String), start: effort.fallback, reason: effort.levels.length ? undefined : effort.reason }, thinking: { style: thinking.style, canDisable: thinking.canDisable, lowest: thinking.lowest },
    temperature: { free: t.supported, fixed: t.fixed, reason: t.reason }, output: { mode: cap.mode, min: cap.min, max: cap.max },
    /* v6.8.8.14 s2: the switches that work with nobody at this Mac: one LocAI has to answer on its page, or that needs an id from its settings, is not among them
       (the one list, modelRequestOptions.ts; worldsDesk.ts sends by the same). */
    tools: toolSwitchesFor(p as ProviderKey, e.model, 'roundtable').filter(x => x.lifecycle !== 'retired' && x.execution !== 'client' && !x.requiresConfig).map(x => ({ id: x.id, label: x.label, blurb: x.blurb })),
    fast: fast.offered ? { name: fast.offer.name, multiplier: fast.offer.multiplier, input: fast.offer.input, output: fast.offer.output, preview: fast.offer.preview } : null,
    price: price ? { input: price.input, output: price.output, cachedInput: price.cachedInput, cacheWrite: price.cacheWrite } : null,
  } as ComposerModel);
}
function makerOf(e: RosterEntry): ComposerMaker {
  const price = exactCreativePrice(e.provider, e.model), c = generativeContractFor(e.provider, e.model), facts = makerFacts(e.provider, e.model, e.kinds);
  return clean({ ...(facts ? { ...facts, promptMax: promptMax(e.model) } : {}), provider: e.provider, providerName: providerName(e.provider), model: e.model, label: c?.label ?? e.label, kinds: e.kinds.filter(k => k === 'image' || k === 'video').sort(), price: { status: price.status, unit: price.unit, points: price.points, note: price.note }, limits: c?.limits as Record<string, unknown> | undefined, modes: c?.modes });
}
/** What his screens would offer on one surface, in the roster's own order within a provider. */
const offered = (surface: ModelSurface) => modelRoster().filter(e => e.status === 'selectable' && e.surfaces.includes(surface) && modelSelectable(e.provider, e.model, surface)).sort(byId);
const setting = (c: TaiControl) => clean(c.kind === 'number' ? { key: c.key, label: c.label, kind: c.kind, min: c.min, max: c.max, step: c.step, start: c.defaultValue, nullLabel: c.nullLabel, hint: c.hint } : { key: c.key, label: c.label, kind: c.kind, options: c.options, start: c.defaultValue, onlyWhen: c.onlyWhen });

const startsOf = (l: RosterEntry[]): Record<string, string> => Object.fromEntries([...new Set(l.map(e => e.provider))].map(p => [p, defaultTextModel(p, l.filter(e => e.provider === p).map(e => ({ id: e.model })))]).filter(x => x[1]));
/** The record without its hash. Pure: `date` is the day whose prices it carries. */
export function composerPayload(o: { date?: string } = {}) {
  const date = o.date ?? todayIso(), seen = new Map<string, ComposerModel>();
  const model = (e: RosterEntry) => { const k = `${e.provider}:${e.model}`; let m = seen.get(k); if (!m) seen.set(k, m = modelOf(e, date)); return m; };
  const table = offered('roundtable');
  return clean({
    schema: COMPOSER_SCHEMA,
    generate: { models: offered('generate').map(makerOf) },
    /* v6.8.8.14 s2: `starts`, by provider: the model LocAI itself begins with (modelDefaults.ts). The order of a list decides nothing. */
    interact: { models: offered('interact').map(model), starts: startsOf(offered('interact')) },
    roundtable: {
      presets: STANCE_PRESETS.map(s => ({ id: s.id, name: s.name, blurb: s.blurb, verdict: s.verdict ?? { policy: 'none' }, needs: { webSearchFor: s.setup?.needsWebSearchFor, producer: !!s.setup?.needsBuilder, makes: s.setup?.builderArtifact, files: !!s.setup?.needsFiles }, notes: s.setup?.notes ?? [] })),
      startPreset: DEFAULT_STANCE_ID,
      room: { rounds: { min: 1, max: MAX_ROUNDS }, transcript: { modes: TRANSCRIPT_MODES, recentMessages: DEFAULT_RECENT_MESSAGE_WINDOW }, spendCeilingUsd: DEFAULT_SPEND_CEILING, seatOutput: { start: ROUNDTABLE_OUTPUT_ALLOWANCE, max: SEAT_MAX_TOKENS_CEILING } },
      seats: (Object.keys(SPEAKER_META) as Speaker[]).map(s => { const p = registryKeyFor(s); return { seat: s, label: SPEAKER_META[s].label, provider: p, start: SEAT_DEFAULTS[s], models: table.filter(e => e.provider === p).map(model) }; }),
    },
    brains: {
      cards: MODEL_CARDS.map(c => ({ id: c.id, title: c.title, family: c.family, residency: c.residency, egress: c.egress, note: c.note, settings: Object.fromEntries(c.sections.filter(x => x !== 'qwen').map(x => [x, controlsFor(x).map(setting)])) })),
      deep: CLOUD_OPTIONS.map(x => ({ id: x.value, label: x.label, line: x.line })),
      local: LOCAL_MODEL_PROFILES.map(p => ({ id: `local:${p.key}`, label: nameOf(p), tint: p.tint, context: contextOf(p), maxOutput: outputLimitOf(p), settings: localControls(p).map(setting) })),
      paid: paidModels().map(m => { const price = exactTextPrice(m.provider, m.id, { date }), fast = fastModeOf(m.provider, m.id);
        return { id: `paid:${m.id}`, provider: m.provider, model: m.id, label: m.label, levelName: m.levelName, levels: m.levels, start: { level: spokenLevel(m), maxOutput: Math.min(PAID_DEFAULT_OUTPUT, m.maxOutput) }, defaultLevel: m.defaultLevel, maxOutput: m.maxOutput, tools: paidToolOffers(m),
          fast: fast.offered ? { name: fast.offer.name, multiplier: fast.offer.multiplier, preview: fast.offer.preview } : null, price: price ? { input: price.input, output: price.output, cachedInput: price.cachedInput, cacheWrite: price.cacheWrite } : null }; }),
      paidStart: { model: PAID_DEFAULT_MODEL, of: PAID_DEFAULT_OF },
    },
    /* v6.8.8.14 s2 (Gate A): his ceiling for one send, beside a Roundtable's own (`room.spendCeilingUsd`). */
    limits: { hardStopUsd: { start: DEFAULT_SPEND_CEILING, min: 0.05, max: 5, step: 0.05 } },
    words: { effort: EFFORT_COPY },
  });
}
export type ComposerPayload = ReturnType<typeof composerPayload>;
export type ComposerContract = ComposerPayload & { contract: string };
/** SHA-256 of the record's canonical JSON: the same record, the same name, on any machine (Home checks it). */
export const composerHash = (payload: ComposerPayload): Promise<string> => sha256Hex(canonicalJson(payload));
export async function composerContract(o: { date?: string } = {}): Promise<ComposerContract> { const payload = composerPayload(o); return { ...payload, contract: await composerHash(payload) }; }

/** The record as it is now, made anew when a list or a price changes and at most this often; `changed` when its hash did. */
export function watchComposer(changed: () => void, o: { everyMs?: number } = {}): { now: () => ComposerContract | null; stop: () => void } {
  let latest: ComposerContract | null = null, timer: ReturnType<typeof setTimeout> | null = null, on = true;
  const make = async () => { timer = null; try { const next = await composerContract(); if (on && next.contract !== latest?.contract) { latest = next; changed(); } } catch (e) { console.warn('[locai] the composer contract could not be made', e); } };
  const soon = (ms = o.everyMs ?? 1500) => { if (on && timer === null) { timer = setTimeout(() => void make(), ms); (timer as { unref?: () => void }).unref?.(); } };
  const offs = [subscribeRoster(() => soon()), subscribePrices(() => soon())];
  soon(0);
  return { now: () => latest, stop: () => { on = false; if (timer !== null) clearTimeout(timer); for (const f of offs) f(); } };
}
