// ── makerControls.ts (v6.8.8.14 session 2, Gate A1) — what each image and video model takes, as one record a composer can be drawn from ──
//
// LocAI's Generate pages each draw their own controls from the model's facts: its ratios (imageCapabilities.ts), sizes and durations
// (generativeCapabilities.ts, alibaba.ts, zai.ts), qualities (openaiImageRequest.ts) and prices (costs.ts, creativeQuote.ts, exactPricing.ts). This reads the
// same places and says them as data, so the composer on his iPhone offers what the pages here do and no list of its own (link/composerContract.ts sends it).
// A model none of these know gets null: it is made at the Mac.
import { exactCreativePrice } from './exactPricing';
import { imageQuote, videoQuote } from './creativeQuote';
import { estimateCost } from './costs';
import { getAlibabaPriceRegion } from './pricing';
import { xaiImageMaxSources, xaiImageRatiosFor } from './imageCapabilities';
import { geminiImageCapabilities, geminiImageEstimate, veoAllowedDurations, VEO_DURATIONS } from './generativeCapabilities';
import { effortFor } from './modelCapabilities';
import { veoPricePerSecond } from './gemini';
import { imageQualities, OPENAI_IMAGE_25 } from './openaiImageRequest';
import { alibabaImageContract, wanContract, WAN_DURATION_MAX, WAN_DURATION_MIN } from './alibaba';
import { COGVIDEO_DURATIONS, COGVIDEO_FPS, COGVIDEO_SIZES, GLM_IMAGE_SIZES, ZAI_VIDEO_PROMPT_MAX } from './zai';
import { generativeContractFor } from '../data/generativeModelContracts';
import { quoteKey, type MakerControl, type MakerFacts, type MakerQuote, type Option, type Value } from './tai/link/composerMath';

const opts = (v: ReadonlyArray<Value | readonly [Value, string]>): Option[] => v.map(x => (Array.isArray(x) ? { value: x[0] as Value, label: x[1] as string } : { value: x as Value }));
const shape = (v: ReadonlyArray<Value | readonly [Value, string]>, start: Value, label = 'Aspect', more: Partial<MakerControl> = {}): MakerControl => ({ id: 'shape', label, kind: 'shape', options: opts(v), start, ...more } as MakerControl);
const pick = (id: string, label: string, v: ReadonlyArray<Value | readonly [Value, string]>, start: Value, more: Partial<MakerControl> & { unit?: string } = {}): MakerControl => ({ id, label, kind: 'pick', options: opts(v), start, ...more } as MakerControl);
const flip = (id: string, label: string, start: boolean, more: Partial<MakerControl> = {}): MakerControl => ({ id, label, kind: 'switch', start, ...more } as MakerControl);
const seconds = (min: number, max: number, start: number, more: Partial<MakerControl> = {}): MakerControl => ({ id: 'duration', label: 'Duration', kind: 'range', min, max, step: 1, start, unit: 's', ...more } as MakerControl);
const count = (max: number, label = 'Images'): MakerControl => pick('count', label, [1, 2, 3, 4, 5, 6, 8, 10].filter(n => n <= max && (max <= 6 || n !== 5)), 1);
const negative: MakerControl = { id: 'negative', label: 'Negative prompt', kind: 'text', start: '', max: 1000, hold: 'What should not appear' };

/** A rate for every value its price depends on, asked of LocAI's own price functions. None that is known: null. */
function rates(by: string[], lists: Value[][], per: MakerQuote['per'], at: (v: Record<string, Value>) => number | null | undefined, more: Partial<MakerQuote> = {}): MakerQuote | null {
  const out: Record<string, number> = {};
  const walk = (i: number, v: Record<string, Value>) => { if (i === by.length) { const usd = at(v); if (typeof usd === 'number' && Number.isFinite(usd)) out[quoteKey(by, v)] = Math.round(usd * 1e6) / 1e6; return; } for (const x of lists[i]!) walk(i + 1, { ...v, [by[i]!]: x }); };
  walk(0, {}); return Object.keys(out).length ? { per, by, rates: out, ...more } : null;
}
const known = (n: number) => (Number.isFinite(n) ? n : null);
/** What a model bills with his pictures in it: its rate, and beside that a fee for each of them, once a request. */
const fee = (more: number, less: number) => Math.round((more - less) * 1e6) / 1e6;

function xai(model: string, kind: string): MakerFacts | null {
  const ratios = xaiImageRatiosFor(model).map(r => (r.value === 'auto' ? [r.value, 'It decides'] as const : r.value));
  if (kind === 'image') {
    const best = model === 'grok-imagine-image-2.0', res = ['1k', '2k'], quality = best ? ['auto', 'medium', 'low'] : [], lists = best ? [res, quality] : [res], by = best ? ['resolution', 'quality'] : ['resolution'];
    const at = (mode: 'text-to-image' | 'image-to-image', inputs: number) => (v: Record<string, Value>) => known(estimateCost(mode, undefined, undefined, 1, model, String(v.resolution), best ? String(v.quality) : undefined, inputs || undefined).high);
    const each = fee(estimateCost('image-to-image', undefined, undefined, 1, model, '1k', undefined, 2).high, estimateCost('image-to-image', undefined, undefined, 1, model, '1k', undefined, 1).high), plain = rates(by, lists, 'image', at('text-to-image', 0)), edit = rates(by, lists, 'image', v => { const usd = at('image-to-image', 1)(v); return usd === null ? null : usd - each; });
    return { controls: [shape(ratios, 'auto'), count(10), pick('resolution', 'Resolution', [['1k', '1K'], ['2k', '2K']], '2k'), ...(best ? [pick('quality', 'Quality', [['auto', 'Auto'], ['medium', 'Medium'], ['low', 'Low']], 'auto')] : [])], sources: { max: xaiImageMaxSources(model) }, quote: plain ? { ...plain, ...(edit ? { withSource: edit.rates, perSource: each } : {}) } : null };
  }
  const lite = generativeContractFor('xai', model), res = [...(lite?.limits?.resolutions ?? ['480p', '720p', '1080p'])], d = lite?.limits?.durations;
  const q = rates(['resolution'], [res], 'second', v => { const usd = known(estimateCost('text-to-video', 10, String(v.resolution), 1, model).high); return usd === null ? null : usd / 10; });
  const film = (s: number, r: string) => estimateCost('image-to-video', s, r, 1, model).high, from = rates(['resolution'], [res], 'second', v => known((film(10, String(v.resolution)) - film(5, String(v.resolution))) / 5)), still = known(fee(film(5, res[0]!) * 2, film(10, res[0]!)));
  return { controls: [...(lite ? [] : [shape(['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'], '16:9', 'Aspect', { only: 'without-source' })]), seconds(d?.[0] ?? 1, d?.at(-1) ?? 15, 6), pick('resolution', 'Resolution', res, '480p')], sources: { max: 1 }, quote: q ? { ...q, ...(from ? { withSource: from.rates, ...(still ? { perSource: still } : {}) } : {}) } : null };
}
function gemini(model: string, kind: string): MakerFacts | null {
  if (/^gemini-omni/.test(model)) return null;   // its conversation about a clip is on its own page
  if (kind === 'image') {
    const c = geminiImageCapabilities(model), ladder = effortFor('gemini', model).levels.map(String);
    return { controls: [shape(['1:1', '16:9', '9:16', '4:3', '3:2'], '1:1'), ...(c.sizes.length > 1 ? [pick('resolution', 'Resolution', c.sizes, '1K')] : []), ...(ladder.length ? [pick('thinking', 'Thinking', [['', 'Default'], ...ladder.map(l => [l, l[0]!.toUpperCase() + l.slice(1)] as const)], '')] : []),
      ...(c.webSearch ? [flip('webSearch', 'Web search', false, { note: 'Searches are billed on top, so there is no price before it is made.' })] : []), ...(c.imageSearch ? [flip('imageSearch', 'Image search', false, { note: 'Searches are billed on top, so there is no price before it is made.' })] : [])], sources: { max: c.maxRefs },
      quote: rates(['resolution', ...(c.webSearch ? ['webSearch'] : []), ...(c.imageSearch ? ['imageSearch'] : [])], [c.sizes.length > 1 ? c.sizes : [''], ...(c.webSearch ? [['false', 'true']] : []), ...(c.imageSearch ? [['false', 'true']] : [])], 'image', v => (v.webSearch === 'true' || v.imageSearch === 'true' ? null : geminiImageEstimate(model, String(v.resolution) || '1K'))) };
  }
  const res = ['720p', '1080p', '4k'].filter(r => veoPricePerSecond(model, r) !== null);
  return { controls: [shape(['16:9', '9:16'], '16:9'), pick('duration', 'Duration', [...VEO_DURATIONS], 8, { unit: 's', holds: res.filter(r => veoAllowedDurations({ resolution: r }).length < VEO_DURATIONS.length).map(r => ({ when: { resolution: [r] }, options: veoAllowedDurations({ resolution: r }) })) }), pick('resolution', 'Resolution', res.map(r => [r, r === '4k' ? '4K' : r] as const), '720p'), negative],
    sources: { max: 1 }, quote: rates(['resolution'], [res], 'second', v => veoPricePerSecond(model, String(v.resolution))) };
}
function openai(model: string): MakerFacts {
  const standard: Array<readonly [string, string]> = [['1024x1024', 'Square'], ['1536x1024', 'Landscape'], ['1024x1536', 'Portrait']];
  return { controls: [shape(/^gpt-image-2/.test(model) ? [...standard, ['1536x864', 'Widescreen']] : standard, '1024x1024', 'Size'), count(10, 'Outputs'), pick('quality', 'Quality', imageQualities(model).map(q => [q, OPENAI_IMAGE_25.includes(model) && q === 'xhigh' ? 'X-High' : q[0]!.toUpperCase() + q.slice(1)] as const), 'auto'),
    pick('background', 'Background', [['auto', 'Auto'], ['opaque', 'Opaque'], ['transparent', 'Transparent']], 'auto', { holds: [{ when: { format: ['jpeg'] }, options: ['auto', 'opaque'] }] }), pick('format', 'Format', [['png', 'PNG'], ['jpeg', 'JPEG'], ['webp', 'WebP']], 'png')], sources: { max: 16 }, quote: null };
}
function alibaba(model: string, kind: string): MakerFacts | null {
  const region = getAlibabaPriceRegion() ?? undefined;
  if (kind === 'image') {
    let c: ReturnType<typeof alibabaImageContract>; try { c = alibabaImageContract(model); } catch { return null; }
    const wan = model === 'wan2.7-image', at = (refs: number) => (v: Record<string, Value>) => { const q = imageQuote('alibaba', model, String(v.shape), refs, 1, region); return q ? q.maxUsd : null; };
    const plain = rates(['shape'], [c.sizes], 'image', at(0)), one = rates(['shape'], [c.sizes], 'image', at(1)), two = rates(['shape'], [c.sizes], 'image', at(2)), first = c.sizes[0]!, each = one && two ? (two.rates[first] ?? 0) - (one.rates[first] ?? 0) : 0;
    return { controls: [shape(c.sizes.map(s => (s === 'auto' ? [s, 'It decides'] as const : s)), first, 'Size'), count(c.maxOutputs, 'Outputs'), ...(wan ? [] : [flip('promptExtend', 'Prompt enhancement', true), negative]), flip('watermark', 'Watermark', false)], sources: { max: c.maxRefs },
      quote: plain ? { ...plain, ...(one ? { withSource: Object.fromEntries(Object.entries(one.rates).map(([k, n]) => [k, Math.round((n - each) * 1e6) / 1e6])) } : {}), ...(each > 0 ? { perSource: Math.round(each * 1e6) / 1e6 } : {}) } : null };
  }
  const c = wanContract(model); if (c.kind === 'reference' || c.kind === 'edit') return null;   // they need a clip of his
  const legacy = c.kind === 'legacy', max = legacy ? WAN_DURATION_MAX : c.maxDuration, by = (v: Record<string, Value>) => { const q = videoQuote('alibaba', model, String(v.resolution), 5, max, 0, region); return q ? q.maxUsd / 5 : null; };
  return { controls: [...(c.kind === 'frames' ? [] : [shape([['adaptive', legacy ? 'Follows your picture' : 'It decides'], '16:9', '4:3', '1:1', '3:4', '9:16'], 'adaptive', 'Ratio')]), seconds(WAN_DURATION_MIN, max, 5), pick('resolution', 'Resolution', c.resolutions, '1080P'), ...(legacy ? [flip('audio', 'Audio', true)] : [negative])],
    sources: { max: c.kind === 'text' ? 0 : 1, ...(c.kind === 'frames' ? { needs: true } : {}) }, quote: rates(['resolution'], [c.resolutions], 'second', by) };
}
function zai(model: string, kind: string): MakerFacts | null {
  const price = exactCreativePrice('zai', model), flat = price.status === 'exact' && price.points.length ? Math.max(...price.points.map(p => p.usd)) : null;
  if (kind === 'image') return { controls: [shape([...GLM_IMAGE_SIZES], '1280x1280', 'Size'), pick('quality', 'Quality', [['hd', 'HD'], ['standard', 'Standard']], 'hd')], sources: { max: 0 }, quote: flat === null ? null : { per: 'image', by: [], rates: { '': flat } } };
  if (model !== 'cogvideox-3') return null;
  return { controls: [shape([...COGVIDEO_SIZES], '1280x720', 'Size'), pick('duration', 'Duration', [...COGVIDEO_DURATIONS], 5, { unit: 's' }), pick('mode', 'Mode', [['speed', 'Speed'], ['quality', 'Quality']], 'speed'), pick('fps', 'Frame rate', [...COGVIDEO_FPS], 30, { unit: ' fps' }), flip('audio', 'Audio', false)], sources: { max: 1 }, quote: flat === null ? null : { per: 'video', by: [], rates: { '': flat } } };
}
/** The most words a maker takes. */
export const promptMax = (model: string): number => (model === 'cogvideox-3' ? ZAI_VIDEO_PROMPT_MAX : 4000);
/** What a maker takes, or null: only its own page can drive it. */
export function makerFacts(provider: string, model: string, kinds: readonly string[]): MakerFacts | null {
  const kind = kinds.includes('video') ? 'video' : 'image';
  switch (provider) { case 'xai': return xai(model, kind); case 'gemini': return gemini(model, kind); case 'openai': return kind === 'image' ? openai(model) : null; case 'alibaba': return alibaba(model, kind); case 'zai': return zai(model, kind); default: return null; }
}
