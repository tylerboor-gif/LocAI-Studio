// v6.8.8.13 session 4, Gate B1: the composer contract a phone is handed (link/composerContract.ts). It holds no list of its own,
// so every expectation here is read from the registries the app's screens read (house rule 22), never typed in again. Every
// build names its date. No network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { composerContract, composerHash, composerPayload, COMPOSER_SCHEMA, type ComposerModel, type ComposerPayload } from '../../src/utils/tai/link/composerContract';
import { canonicalJson, readBody } from '../../src/utils/tai/link/protocol';
import { modelRoster, modelSelectable, type ModelSurface } from '../../src/utils/hubRoster';
import { effortFor, type Provider } from '../../src/utils/modelCapabilities';
import { toolsFor, type ProviderKey } from '../../src/utils/toolCapabilities';
import { toolExclusion } from '../../src/utils/modelRequestOptions';
import { makerFacts, promptMax } from '../../src/utils/makerControls';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { controlsWith, optionsNow, quoteKey, quoteMake, type MakerControl, type MakerFacts, type Values } from '../../src/utils/tai/link/composerMath';
import { getAlibabaPriceRegion, setAlibabaPriceRegion } from '../../src/utils/pricing';
import { exactCreativePrice } from '../../src/utils/exactPricing';
import { imageQuote, videoQuote } from '../../src/utils/creativeQuote';
import { estimateCost, XAI_IMAGINE_PRICING } from '../../src/utils/costs';
import { xaiImageMaxSources, xaiImageRatiosFor } from '../../src/utils/imageCapabilities';
import { geminiImageCapabilities, geminiImageEstimate, validateVeo } from '../../src/utils/generativeCapabilities';
import { veoPricePerSecond } from '../../src/utils/gemini';
import { openaiImageRequest } from '../../src/utils/openaiImageRequest';
import { alibabaImageContract, buildQwenImageSubmit, buildWanSubmit, wanContract, type AlibabaContext } from '../../src/utils/alibaba';
import { COGVIDEO_FPS, COGVIDEO_SIZES, GLM_IMAGE_SIZES, validateZaiVideo, ZAI_VIDEO_PROMPT_MAX } from '../../src/utils/zai';
import { generativeContractFor } from '../../src/data/generativeModelContracts';
import { validateLiteBasicBody, XAI_VIDEO_LITE } from '../../src/data/xaiVideoContracts';
import { fastModeOf } from '../../src/utils/fastMode';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { registryKeyFor } from '../../src/utils/providerNames';
import { EXACT_MODEL_CONTRACTS, type ExactModelContract } from '../../src/data/exactModelContracts';
import { GEMINI_EXACT_CONTRACTS } from '../../src/data/geminiArgonContract';
import { FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { DEFAULT_SPEND_CEILING, DEFAULT_STANCE_ID, MAX_ROUNDS, SPEAKER_META, STANCE_PRESETS, type Speaker } from '../../src/utils/roundtable';
import { MODEL_CARDS, controlsFor, localControls } from '../../src/utils/tai/modelConfig';
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { paidModels, paidToolOffers, spokenLevel } from '../../src/utils/tai/brains/paidChoice';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DATE = '2026-12-24';
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) as T;
const keyOf = (m: { provider: string; model: string }) => `${m.provider}:${m.model}`;
const keys = (l: ReadonlyArray<{ provider: string; model: string }>) => l.map(keyOf).sort();
/** What the roster itself would let him pick on one surface. */
const selectable = (surface: ModelSurface) => modelRoster().filter(e => e.status === 'selectable' && e.surfaces.includes(surface) && modelSelectable(e.provider, e.model, surface));
const seatsOf = (p: ComposerPayload) => p.roundtable.seats;
const everyModel = (p: ComposerPayload): Array<{ provider: string; model: string; where: string }> => [
  ...p.interact.models.map(m => ({ ...m, where: 'interact' })), ...p.generate.models.map(m => ({ ...m, where: 'generate' })),
  ...seatsOf(p).flatMap(s => s.models.map(m => ({ ...m, where: `the ${s.seat} seat` }))),
  ...p.brains.paid.map(m => ({ provider: m.provider, model: m.model, where: 'the paid brains' }))];

const sameAsRegistries = (m: ComposerModel) => {
  const p = m.provider as Provider, at = `${m.provider}:${m.model}`;
  assert.deepEqual(m.effort.levels, effortFor(p, m.model).levels.map(String), `${at}: the levels are not the ones effortFor gives`);
  const price = exactTextPrice(p, m.model, { date: DATE });
  assert.deepEqual(m.price, price ? json({ input: price.input, output: price.output, cachedInput: price.cachedInput, cacheWrite: price.cacheWrite }) : null, `${at}: the price is not the one exactTextPrice gives for ${DATE}`);
  const fast = fastModeOf(p, m.model);
  assert.deepEqual(m.fast, fast.offered ? { name: fast.offer.name, multiplier: fast.offer.multiplier, input: fast.offer.input, output: fast.offer.output, preview: fast.offer.preview } : null, `${at}: the fast answer is not the one fastModeOf gives`);
  /* A phone is offered the switches the provider runs itself: none LocAI answers on its page, none that needs an id from his settings, none the crew's sender leaves out. */
  assert.deepEqual(m.tools.map(t => t.id), toolsFor(p as ProviderKey, m.model).filter(t => t.lifecycle !== 'retired' && t.execution !== 'client' && !t.requiresConfig && !toolExclusion(t.id, 'roundtable')).map(t => t.id), `${at}: the tools are not the provider-run switches toolsFor gives`);
  for (const t of m.tools) assert.ok(!['computerUse', 'browserUse'].includes(t.id), `${at}: ${t.id} is offered to a phone, where nobody can answer it`);
};

const first = composerPayload({ date: DATE });

await provesAsync({ ...C, id: 'v68813.s4.composer_named_models', sourceRef: 'link/composerContract.composerPayload → interact.models, roundtable.seats' }, async () => {
  const gemini4 = GEMINI_EXACT_CONTRACTS.map(c => c.id).filter(id => id.startsWith('gemini-4-'));
  assert.equal(gemini4.length, 4, `LocAI should hold four Gemini 4 records, it holds ${gemini4.join(', ')}`);
  const wanted: Array<[string, string, Speaker]> = [
    ['anthropic', 'claude-opus-5-6', 'anthropic' as Speaker], ['anthropic', 'claude-sonnet-5-6', 'anthropic' as Speaker], ['xai', 'grok-4.7', 'xai'],
    ...gemini4.map((id): [string, string, Speaker] => ['gemini', id, 'gemini']), ['openai', 'gpt-6.2-sol', 'gpt'], ['openai', 'gpt-6.2-astra', 'gpt']];
  for (const [provider, id, seat] of wanted) {
    const chat = first.interact.models.find(m => m.provider === provider && m.model === id);
    assert.ok(chat, `${id} is missing from what Interact offers the phone`);
    sameAsRegistries(chat);
    const chair = seatsOf(first).find(s => s.seat === seat);
    assert.ok(chair, `there is no ${seat} seat in the Roundtable record`);
    const seated = chair.models.find(m => m.model === id);
    assert.ok(seated, `${id} is missing from the ${seat} seat`);
    assert.deepEqual(seated, chat, `${id} is described one way in Interact and another at the table`);
  }
  for (const m of [...first.interact.models, ...seatsOf(first).flatMap(s => s.models)]) sameAsRegistries(m);
});

await provesAsync({ ...C, id: 'v68814.s2.composer_makers_and_limits', sourceRef: 'link/composerContract → generate.models (utils/makerControls.makerFacts), interact.starts, limits' }, async () => {
  let driven = 0;
  for (const m of first.generate.models) {
    const at = keyOf(m), facts = makerFacts(m.provider, m.model, m.kinds);
    const got = json({ controls: m.controls, sources: m.sources, quote: m.quote, promptMax: m.promptMax });
    assert.deepEqual(got, json(facts ? { controls: facts.controls, sources: facts.sources, quote: facts.quote, promptMax: promptMax(m.model) } : {}), `${at}: not what LocAI's own maker facts say`);
    if (facts) { driven++; assert.ok(m.controls!.length && m.promptMax! > 0, `${at}: a composer drawn from this would be empty`); }
  }
  assert.ok(driven > 0 && first.generate.models.some(m => m.quote), 'no maker carries controls and a price, so a phone could make nothing');
  const providers = [...new Set(first.interact.models.map(m => m.provider))].sort();
  assert.deepEqual(Object.keys(first.interact.starts).sort(), providers, 'not one starting model for every provider of Interact');
  for (const p of providers) assert.equal(first.interact.starts[p], defaultTextModel(p, first.interact.models.filter(m => m.provider === p).reverse().map(m => ({ id: m.model }))), `${p}: does not start where LocAI itself starts, whatever the order of the list`);
  assert.deepEqual(first.limits, { hardStopUsd: { start: DEFAULT_SPEND_CEILING, min: 0.05, max: 5, step: 0.05 } }, 'his ceiling for one send is not as LocAI holds it');
});

/* ── v6.8.8.14 s2: the phone's maker controls against LocAI's own tables ──
   utils/makerControls.ts says as data what each Generate page keeps inside itself, so nothing else stops the two drifting. */
type Maker = ComposerPayload['generate']['models'][number];
const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';
const TOKYO = { apiKey: 'test-only', deployment: { region: 'ap-northeast-1', baseUrl: 'https://alibaba.invalid' } } as unknown as AlibabaContext;
const factsOf = (m: Maker) => ({ controls: m.controls!, sources: m.sources!, quote: m.quote ?? null }) as MakerFacts;
/** How many pictures of his a send can hold: none (unless it needs one), one, and as many as it says. */
const sourceCounts = (f: MakerFacts) => [...new Set([f.sources.needs ? 1 : 0, Math.min(1, f.sources.max), f.sources.max])];
const valuesOf = (c: MakerControl): Array<string | number | boolean> => c.kind === 'switch' ? [false, true] : c.kind === 'text' ? ['', 'blur'] : c.kind === 'range' ? Array.from({ length: Math.round((c.max - c.min) / c.step) + 1 }, (_, i) => c.min + i * c.step) : c.options.map(o => o.value);
/** Every combination the composer lets him send: each control at each value, less what `holds` takes away as the others stand. */
function* sends(f: MakerFacts, sources: number): Generator<Values> {
  const list = controlsWith(f, sources);
  const walk = function* (i: number, v: Values): Generator<Values> {
    if (i === list.length) { if (list.every(c => (c.kind !== 'shape' && c.kind !== 'pick') || optionsNow(c, v).some(o => o.value === v[c.id]))) yield v; return; }
    for (const x of valuesOf(list[i]!)) yield* walk(i + 1, { ...v, [list[i]!.id]: x });
  };
  yield* walk(0, {});
}
/** Puts one send through what LocAI itself would refuse it with (link/worldsMake.ts says what is sent for each maker). Throws when refused. */
function accepts(m: Maker, v: Values, sources: number): void {
  const video = m.kinds.includes('video'), str = (k: string) => String(v[k] ?? ''), within = (x: unknown, list: ReadonlyArray<unknown>, what: string) => assert.ok(list.includes(x), `${what} ${String(x)} is not among ${list.join(' ')}`);
  const pictures = Array.from({ length: sources }, () => PICTURE);
  if (m.provider === 'openai') openaiImageRequest({ model: m.model, prompt: 'x', size: str('shape'), quality: str('quality'), n: Number(v.count), background: str('background'), output_format: str('format') });
  else if (m.provider === 'gemini' && video) { validateVeo(m.model, str('resolution'), false, 0, Number(v.duration)); assert.ok(veoPricePerSecond(m.model, str('resolution')) !== null, `no ${str('resolution')} for this Veo`); within(v.shape, ['16:9', '9:16'], 'aspect'); }
  else if (m.provider === 'gemini') {
    const c = geminiImageCapabilities(m.model);
    if (v.resolution !== undefined) within(v.resolution, c.sizes, 'size');
    if (v.thinking) within(v.thinking, effortFor('gemini', m.model).levels.map(String), 'thinking');
    if (v.webSearch) assert.ok(c.webSearch, 'this model has no web search');
    if (v.imageSearch) assert.ok(c.imageSearch, 'this model has no image search');
  } else if (m.provider === 'alibaba' && video) {
    const c = wanContract(m.model), ratio = str('shape') || 'adaptive';
    const plan = buildWanSubmit(TOKYO, { model: m.model, prompt: 'x', media: sources ? [{ type: 'first_frame', url: PICTURE }] : undefined, resolution: str('resolution') as '1080P', ratio: (c.modern ? (c.kind === 'text' && ratio !== 'adaptive' ? ratio : undefined) : ratio) as 'adaptive', duration: Number(v.duration), audio: c.modern ? undefined : v.audio !== false, negativePrompt: c.modern ? str('negative') || undefined : undefined, promptExtend: true, watermark: false });
    assert.ok(!('error' in plan), 'error' in plan ? plan.error : '');
    within(v.resolution, c.resolutions, 'resolution');
    if (c.modern) assert.ok(Number(v.duration) <= c.maxDuration, `${String(v.duration)} s is over ${c.maxDuration} s`);
  } else if (m.provider === 'alibaba') {
    const c = alibabaImageContract(m.model), size = str('shape'), wan = m.model === 'wan2.7-image';
    within(size, c.sizes, 'size'); assert.ok(Number(v.count) <= c.maxOutputs, `${String(v.count)} outputs is over ${c.maxOutputs}`);
    buildQwenImageSubmit(TOKYO, { model: m.model, prompt: 'x', images: sources ? pictures : undefined, size: size === 'auto' ? undefined : size, negativePrompt: wan ? undefined : str('negative') || undefined, promptExtend: wan ? undefined : v.promptExtend !== false, ...(m.model === 'qwen-image-2.1-pro' ? { promptExtendMode: 'direct' as const, enableThinking: false } : {}), n: Number(v.count), watermark: v.watermark === true });
  } else if (m.provider === 'zai' && video) {
    within(v.shape, COGVIDEO_SIZES, 'size'); within(v.fps, COGVIDEO_FPS, 'frame rate');
    assert.equal(validateZaiVideo({ prompt: 'x', imageUrls: sources ? pictures : undefined, quality: str('mode') as 'speed', duration: Number(v.duration) as 5, withAudio: v.audio === true }), null);
  } else if (m.provider === 'zai') { within(v.shape, GLM_IMAGE_SIZES, 'size'); within(v.quality, ['hd', 'standard'], 'quality'); }
  else if (m.provider === 'xai' && video) {
    const table: Record<string, number> = m.model === XAI_VIDEO_LITE.model ? XAI_VIDEO_LITE.outputPerSecond : m.model === 'grok-imagine-video-1.5' ? XAI_IMAGINE_PRICING.video15 : XAI_IMAGINE_PRICING.videoBase;
    within(v.resolution, Object.keys(table), 'resolution');
    assert.ok(Number.isInteger(v.duration) && Number(v.duration) >= 1 && Number(v.duration) <= 15, `${String(v.duration)} s`);
    validateLiteBasicBody(m.model, sources ? 'image-to-video' : 'text-to-video', { model: m.model, prompt: 'x', duration: v.duration, resolution: v.resolution, ...(sources ? { image: { url: PICTURE } } : {}), ...(v.shape !== undefined && m.model !== XAI_VIDEO_LITE.model ? { aspect_ratio: v.shape } : {}) });
  } else if (m.provider === 'xai') {
    within(v.shape, xaiImageRatiosFor(m.model).map(r => r.value), 'aspect'); within(v.resolution, Object.keys(XAI_IMAGINE_PRICING.image20), 'resolution');
    if (v.quality !== undefined) within(v.quality, ['auto', ...Object.keys(XAI_IMAGINE_PRICING.image20['1k'])], 'quality');
    assert.ok(Number(v.count) >= 1 && Number(v.count) <= 10, `${String(v.count)} images`);
  } else assert.fail(`no table of LocAI's is named here for ${m.provider}, so its controls are unproven`);
}
/** The most pictures LocAI's own record of the model allows, where it keeps one. */
function sourceLimit(m: Maker): number | null {
  const video = m.kinds.includes('video');
  if (m.provider === 'xai') return video ? 1 : xaiImageMaxSources(m.model);
  if (m.provider === 'gemini') return video ? 1 : geminiImageCapabilities(m.model).maxRefs;
  if (m.provider === 'alibaba') return video ? (wanContract(m.model).kind === 'text' ? 0 : 1) : alibabaImageContract(m.model).maxRefs;
  if (m.provider === 'zai') return video ? 1 : 0;
  return null;   // OpenAI's edit limit is not written in any LocAI table
}
/** The dollars LocAI's own price functions give for one send; null where they give none. */
function priceOf(m: Maker, v: Values, sources: number): number | null {
  const video = m.kinds.includes('video'), finite = (n: number) => (Number.isFinite(n) ? n : null);
  if (m.provider === 'xai') return finite(estimateCost(video ? (sources ? 'image-to-video' : 'text-to-video') : sources > 1 ? 'multi-image-edit' : sources ? 'image-to-image' : 'text-to-image', video ? Number(v.duration) : undefined, video ? String(v.resolution) : undefined, video ? 1 : Number(v.count), m.model, video ? undefined : String(v.resolution), v.quality === undefined ? undefined : String(v.quality), sources || undefined).high);
  if (m.provider === 'gemini' && video) { const r = veoPricePerSecond(m.model, String(v.resolution)); return r === null ? null : r * Number(v.duration); }
  if (m.provider === 'gemini') return v.webSearch || v.imageSearch ? null : geminiImageEstimate(m.model, String(v.resolution ?? '1K'));
  if (m.provider === 'alibaba') { const q = video ? videoQuote('alibaba', m.model, String(v.resolution), Number(v.duration), Math.max(30, Number(v.duration)), 0, 'ap-northeast-1') : imageQuote('alibaba', m.model, String(v.shape), sources, Number(v.count), 'ap-northeast-1'); return q ? q.maxUsd : null; }
  if (m.provider === 'zai') { const p = exactCreativePrice('zai', m.model); return p.status === 'exact' && p.points.length ? Math.max(...p.points.map(x => x.usd)) : null; }
  return null;
}
/** The record as a Mac with a Tokyo Alibaba profile builds it (its prices are that region's only). */
function inTokyo<T>(run: (makers: Maker[]) => T): T {
  const was = getAlibabaPriceRegion(); setAlibabaPriceRegion('ap-northeast-1');
  try { return run(composerPayload({ date: DATE }).generate.models); } finally { setAlibabaPriceRegion(was); }
}
const nothingWrong = (wrong: string[], what: string) => assert.equal(wrong.length, 0, `${what} (${wrong.length}):\n${wrong.slice(0, 40).join('\n')}`);

await provesAsync({ ...C, id: 'v68814.s2.composer_controls_accepted', sourceRef: 'utils/makerControls.makerFacts → openaiImageRequest, validateVeo, buildWanSubmit, buildQwenImageSubmit, validateZaiVideo, validateLiteBasicBody, capability tables' }, async () => inTokyo(makers => {
  const wrong = new Map<string, string>();
  for (const m of makers.filter(x => x.controls)) {
    const f = factsOf(m), at = keyOf(m), record = generativeContractFor(m.provider, m.model);
    for (const c of f.controls) {
      if (c.kind === 'shape' || c.kind === 'pick') {
        assert.ok(c.options.some(o => o.value === c.start), `${at} ${c.id}: starts at ${String(c.start)}, which is not offered`);
        for (const h of c.holds ?? []) { assert.ok(h.options.length, `${at} ${c.id}: a hold leaves nothing to choose`); for (const o of h.options) assert.ok(c.options.some(x => x.value === o), `${at} ${c.id}: a hold leaves ${String(o)}, which is not offered`); }
      }
      if (c.kind === 'range') assert.ok(c.start >= c.min && c.start <= c.max && Number.isInteger((c.start - c.min) / c.step), `${at} ${c.id}: starts at ${c.start}, outside ${c.min}–${c.max}`);
      if (c.kind === 'switch') assert.equal(typeof c.start, 'boolean', `${at} ${c.id}: no start`);
      if (c.kind === 'text') assert.ok(c.start.length <= c.max, `${at} ${c.id}: starts longer than it takes`);
      const limits = record?.limits, listed = c.id === 'resolution' ? limits?.resolutions : c.id === 'duration' ? limits?.durations : c.id === 'shape' ? limits?.aspectRatios ?? limits?.sizes : undefined;
      if (listed) for (const x of valuesOf(c)) assert.ok((listed as ReadonlyArray<unknown>).includes(x), `${at} ${c.id}: ${String(x)} is not in its generative record`);
    }
    const most = sourceLimit(m);
    if (most !== null) assert.ok(f.sources.max <= most, `${at}: takes ${f.sources.max} pictures, LocAI's record allows ${most}`);
    if (record?.modes) assert.equal(f.sources.max > 0, record.modes.includes('image-to-video') || record.modes.includes('image-to-image'), `${at}: its pictures do not match its record's modes`);
    if (m.provider === 'zai' && m.kinds.includes('video')) assert.equal(m.promptMax, ZAI_VIDEO_PROMPT_MAX, `${at}: takes more words than Z.ai does`);
    let count = 0;
    for (const n of sourceCounts(f)) for (const v of sends(f, n)) { count++; try { accepts(m, v, n); } catch (e) { const why = (e as Error).message.split('\n')[0]!; wrong.set(`${at} ${why}`, `${at}: ${why} — first at ${JSON.stringify(v)} with ${n} picture(s)`); } }
    assert.ok(count > 0, `${at}: its controls allow no send at all`);
  }
  nothingWrong([...wrong.values()], 'a phone is offered values a model would refuse');
}));

await provesAsync({ ...C, id: 'v68814.s2.composer_quotes_whole', sourceRef: 'link/composerMath.quoteMake ← makerFacts.quote' }, async () => inTokyo(makers => {
  let priced = 0;
  for (const m of makers.filter(x => x.controls)) {
    const f = factsOf(m), at = keyOf(m), q = f.quote, reached = new Set<string>();
    for (const n of sourceCounts(f)) for (const v of sends(f, n)) {
      const usd = quoteMake(f, v, n);
      if (!q) { assert.equal(usd, null, `${at}: a price with no quote`); continue; }
      const key = quoteKey(q.by, v), table = n > 0 && q.withSource ? q.withSource : q.rates; reached.add(key);
      if (table[key] === undefined) assert.equal(usd, null, `${at}: a price for ${key}, which has no rate`);
      else { priced++; assert.ok(typeof usd === 'number' && Number.isFinite(usd) && usd > 0, `${at}: ${String(usd)} for ${key} with ${n} picture(s)`); }
    }
    for (const table of [q?.rates, q?.withSource]) for (const [k, rate] of Object.entries(table ?? {})) { assert.ok(Number.isFinite(rate) && rate > 0, `${at}: rate ${rate} for ${k}`); assert.ok(reached.has(k), `${at}: a rate for ${k}, which he cannot choose`); }
  }
  assert.ok(priced > 0, 'nothing was priced at all');
}));

await provesAsync({ ...C, id: 'v68814.s2.composer_quotes_are_locai_prices', sourceRef: 'link/composerMath.quoteMake = estimateCost / veoPricePerSecond / geminiImageEstimate / imageQuote / videoQuote' }, async () => inTokyo(makers => {
  const wrong = new Map<string, { over: number; line: string }>();
  for (const m of makers.filter(x => x.controls)) {
    const f = factsOf(m), at = keyOf(m);
    for (const n of sourceCounts(f)) for (const v of sends(f, n)) {
      const got = quoteMake(f, v, n), want = priceOf(m, v, n);
      if (got === null && want === null) continue;
      if (got !== null && want !== null && Math.abs(got - want) < 1e-4) continue;
      const key = `${at} ${n} picture(s) ${got === null || want === null ? 'missing' : got < want ? 'under' : 'over'}`, gap = Math.abs((got ?? 0) - (want ?? 0));
      if (!wrong.has(key) || wrong.get(key)!.over < gap) wrong.set(key, { over: gap, line: `${key}: the phone says ${String(got)}, LocAI's price is ${String(want)} at ${JSON.stringify(v)}` });
    }
  }
  nothingWrong([...wrong.values()].map(w => w.line), 'the phone’s price is not LocAI’s price');
}));

await provesAsync({ ...C, id: 'v68814.s2.composer_makers_left_to_the_mac', sourceRef: 'utils/makerControls.makerFacts → null' }, async () => {
  /* Why a maker cannot be driven from a phone. A maker with no controls and none of these reasons is one that was forgotten. */
  const needs = (m: Maker): string | null => {
    if (m.provider === 'gemini' && m.model.startsWith('gemini-omni')) return 'a conversation about a clip, on its own page';
    if (m.provider === 'alibaba' && m.kinds.includes('video') && ['reference', 'edit'].includes(wanContract(m.model).kind)) return 'a clip or other material of his, which a phone cannot send';
    return null;
  };
  const without = first.generate.models.filter(m => !m.controls);
  assert.deepEqual(keys(without), keys(first.generate.models.filter(m => needs(m))), 'the makers without controls are not exactly those that need what a phone lacks');
  assert.ok(without.length > 0);
  for (const m of without) if (m.provider === 'alibaba') { const problem = buildWanSubmit(TOKYO, { model: m.model, prompt: 'x', resolution: '1080P' }); assert.ok('error' in problem, `${m.model} can be made from words alone, so it does not need a clip`); }
});

await provesAsync({ ...C, id: 'v68813.s4.composer_no_stale_list', sourceRef: 'link/composerContract.offered → hubRoster.modelRoster + modelSelectable' }, async () => {
  assert.deepEqual(keys(first.interact.models), keys(selectable('interact')), 'interact.models is not exactly the roster\'s selectable set');
  assert.deepEqual(keys(first.generate.models), keys(selectable('generate')), 'generate.models is not exactly the roster\'s selectable set');
  const table = selectable('roundtable');
  for (const s of seatsOf(first)) assert.deepEqual(keys(s.models), keys(table.filter(e => e.provider === registryKeyFor(s.seat))), `the ${s.seat} seat is not exactly the roster's selectable set for its provider`);
  for (const c of EXACT_MODEL_CONTRACTS.filter(c => c.lifecycle === 'retired')) {
    const found = everyModel(first).find(m => m.provider === c.provider && m.model === c.model);
    assert.ok(!found, `${c.model} is retired but is still offered in ${found?.where}`);
  }
});

await provesAsync({ ...C, id: 'v68813.s4.composer_new_model_appears', sourceRef: 'link/composerContract.composerContract ← data/exactModelContracts + anthropic roster' }, async () => {
  const before = await composerContract({ date: DATE });
  const id = 'claude-sonnet-test-9-9';
  const source = EXACT_MODEL_CONTRACTS.find(c => c.provider === 'anthropic' && c.model === 'claude-sonnet-5-6');
  assert.ok(source, 'the Sonnet 5.6 record is gone, so there is nothing to copy a test model from');
  const added: ExactModelContract = { ...source, model: id, label: 'Claude Test 9.9' };
  const contracts = EXACT_MODEL_CONTRACTS as ExactModelContract[];
  contracts.push(added); FALLBACK_CLAUDE_CHAT.push({ id, label: added.label, context: added.contextWindow, thinking: true, blurb: 'test only' } as never);
  try {
    const after = await composerContract({ date: DATE });
    assert.ok(after.interact.models.some(m => m.model === id), 'a model added to the records did not appear in Interact by itself');
    assert.ok(seatsOf(after).find(s => s.provider === 'anthropic')?.models.some(m => m.model === id), 'a model added to the records did not appear in the Claude seat');
    assert.ok(after.brains.paid.some(m => m.model === id), 'a model added to the records did not appear among the paid brains');
    assert.notEqual(after.contract, before.contract, 'the hash did not change when a model was added');
    added.lifecycle = 'retired';
    const retired = composerPayload({ date: DATE });
    const found = everyModel(retired).find(m => m.model === id);
    assert.ok(!found, `a model marked retired is still offered in ${found?.where}`);
  } finally {
    contracts.splice(contracts.indexOf(added), 1);
    FALLBACK_CLAUDE_CHAT.splice(FALLBACK_CLAUDE_CHAT.findIndex(m => m.id === id), 1);
  }
  assert.equal((await composerContract({ date: DATE })).contract, before.contract, 'after taking the test model away the hash did not go back');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_roundtable_presets', sourceRef: 'link/composerContract → roundtable.presets, room, seats' }, async () => {
  const t = first.roundtable;
  assert.deepEqual(t.presets.map(p => p.id), STANCE_PRESETS.map(s => s.id), 'the presets are not the Roundtable\'s own, in its order');
  for (const [i, s] of STANCE_PRESETS.entries()) {
    const p = t.presets[i];
    assert.deepEqual(p.verdict, json(s.verdict ?? { policy: 'none' }), `preset ${s.id}: wrong verdict policy`);
    assert.deepEqual(json(p.needs), json({ webSearchFor: s.setup?.needsWebSearchFor, producer: !!s.setup?.needsBuilder, makes: s.setup?.builderArtifact, files: !!s.setup?.needsFiles }), `preset ${s.id}: wrong needs`);
    assert.ok(!('prompt' in p), `preset ${s.id} carries its prompt`);
  }
  const all = canonicalJson(first);
  for (const s of STANCE_PRESETS) if (s.prompt.length > 20) assert.ok(!all.includes(JSON.stringify(s.prompt).slice(1, -1)), `the prompt text of preset ${s.id} is in the record`);
  assert.equal(t.startPreset, DEFAULT_STANCE_ID, 'the starting preset is not the Roundtable\'s default');
  assert.equal(t.room.rounds.max, MAX_ROUNDS, 'the most rounds is not MAX_ROUNDS');
  assert.equal(t.room.spendCeilingUsd, DEFAULT_SPEND_CEILING, 'the spend ceiling is not the Roundtable\'s');
  assert.deepEqual(t.seats.map(s => s.seat), Object.keys(SPEAKER_META), 'the seats are not every speaker LocAI seats');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_brains', sourceRef: 'link/composerContract → brains.cards, local, paid' }, async () => {
  const b = first.brains;
  const shape = (c: ReturnType<typeof controlsFor>[number]) => json({ key: c.key, label: c.label, kind: c.kind, start: c.defaultValue });
  const got = (l: Array<{ key: string; label: string; kind: string; start?: unknown }>) => l.map(x => json({ key: x.key, label: x.label, kind: x.kind, start: x.start }));
  assert.deepEqual(b.cards.map(c => c.id), MODEL_CARDS.map(c => c.id), 'the brain cards are not TIA\'s own');
  for (const [i, card] of MODEL_CARDS.entries()) {
    const sections = card.sections.filter(x => x !== 'qwen');
    assert.deepEqual(Object.keys(b.cards[i].settings), sections, `card ${card.id}: wrong settings sections`);
    for (const s of sections) assert.deepEqual(got((b.cards[i].settings as Record<string, never[]>)[s]), controlsFor(s).map(shape), `card ${card.id}, ${s}: not its real controls`);
  }
  assert.deepEqual(b.local.map(l => l.id), LOCAL_MODEL_PROFILES.map(p => `local:${p.key}`), 'not every local model (Qwen and Gemma) is listed');
  for (const family of ['qwen', 'gemma']) assert.ok(b.local.some(l => l.id.toLowerCase().includes(family)), `no ${family} model among the local brains`);
  for (const [i, p] of LOCAL_MODEL_PROFILES.entries()) assert.deepEqual(got(b.local[i].settings), localControls(p).map(shape), `local ${p.key}: not its real controls`);
  assert.deepEqual(b.paid.map(m => m.id), paidModels().map(m => `paid:${m.id}`), 'the paid brains are not paidModels()');
  for (const [i, m] of paidModels().entries()) {
    const p = b.paid[i];
    assert.deepEqual(p.levels, json(m.levels), `${m.id}: wrong levels`);
    assert.equal(p.start.level, spokenLevel(m), `${m.id}: does not start at the level her voice starts at`);
    assert.deepEqual(p.tools, paidToolOffers(m), `${m.id}: wrong tools`);
  }
  const wanted = ['claude-opus-5-6', 'claude-sonnet-5-6', ...GEMINI_EXACT_CONTRACTS.map(c => c.id).filter(x => x.startsWith('gemini-4-'))];
  for (const id of wanted) assert.ok(b.paid.some(m => m.model === id), `${id} is not among the paid brains`);
});

await provesAsync({ ...C, id: 'v68813.s4.composer_hash', sourceRef: 'link/composerContract.composerHash / composerContract' }, async () => {
  const c = await composerContract({ date: DATE }), { contract, ...payload } = c;
  assert.match(contract, /^[0-9a-f]{64}$/, 'the hash is not 64 hex characters');
  assert.equal(contract, createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex'), 'the hash is not SHA-256 of the canonical JSON of the record');
  assert.equal((await composerContract({ date: DATE })).contract, contract, 'two builds of the same registries gave two names');
  const reversed = (v: unknown): unknown => Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).reverse().map(k => [k, reversed((v as Record<string, unknown>)[k])])) : v;
  assert.equal(await composerHash(reversed(json(payload)) as ComposerPayload), contract, 'a trip through JSON with its keys reordered changed the hash');
  /* Gemini 4 Argon's rate has a dated change, so an earlier day's record is another record. */
  const earlier = await composerContract({ date: '2026-11-15' });
  const changed = c.interact.models.filter(m => canonicalJson(m.price) !== canonicalJson(earlier.interact.models.find(x => keyOf(x) === keyOf(m))?.price));
  assert.ok(changed.length, 'no offered model has a different price on 2026-11-15, though a dated rate changes on 2026-12-01');
  assert.notEqual(earlier.contract, contract, 'a price changed with the date and the hash did not');
});

await provesAsync({ ...C, id: 'v68813.s4.composer_fits_protocol', sourceRef: 'link/protocol.readBody("composer") ← composerContract' }, async () => {
  const c = await composerContract({ date: DATE });
  assert.equal(c.schema, COMPOSER_SCHEMA);
  const read = readBody('composer', json(c));
  assert.ok(read.ok, `the protocol refuses the record: ${read.ok ? '' : read.error}`);
  const walk = (v: unknown, path: string) => {
    assert.notEqual(v, undefined, `${path} is undefined`);
    assert.notEqual(typeof v, 'function', `${path} is a function`);
    if (typeof v === 'string') assert.doesNotMatch(v, /(?<![A-Za-z])(sk-[A-Za-z0-9_-]{8,}|xai-[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_-]{20,})/, `${path} looks like a key`);
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(c, 'contract');
});

finishEvidenceSuite('v68813-s4-composer-contract');
