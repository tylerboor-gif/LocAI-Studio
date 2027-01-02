// ── link/worldsMake.ts (v6.8.8.14 session 2, Gate B1) — a picture or a clip for his iPhone, made by the same calls as LocAI's Generate pages ──
//
// Each maker below is called as its own page calls it (TextToImage, ImageToImage, MultiImageEdit, TextToVideo, ImageToVideo, GeminiImage, GeminiVideo, GptImage,
// ProviderImage, ProviderVideo): the same function, the same receipt, the same record for the Gallery. What is different is only who asked. What a phone
// sent is made whole against today's contract first (composerMath.ts fitValues), so nothing a model has lost is ever sent to it.
import type { HistoryEntry } from '../../../types';
import type { UsageReceipt } from '../../requestTrace';
import type { Values } from './composerMath';
import { generateImage, generateMultiImageEdit, generateTextToImage, generateTextToVideo, generateVideo, type VideoResolution } from '../../api';
import { creativeMeta, type CreativeSpendMeta } from '../../creativeSpend';
import { geminiImage, translateGeminiError, veoGenerate } from '../../gemini';
import { runGeminiInteraction } from '../../geminiInteractions';
import { resolveGeminiGeneration } from '../../modelCapabilities';
import { geminiImageEstimate, validateVeo } from '../../generativeCapabilities';
import { openaiImageRequest } from '../../openaiImageRequest';
import { openaiImageUsageReceipt, type OpenAIImageUsageLike } from '../../openai';
import { inferenceFetch, settleInferenceResponse } from '../../inferenceBroker';
import { newActionId } from '../../requestTrace';
import { runQwenImage, runWanVideo, wanContract, type AlibabaContext } from '../../alibaba';
import { glmImage, pollZaiTask, submitZaiVideo, ZAI_POLL_MS } from '../../zai';
import { archiveAlibabaResultAsset, archiveRemoteAsset } from '../../remoteAsset';
import { imageQuote, videoQuote } from '../../creativeQuote';

export interface MakeKeys { xai: string; openai: string; gemini: string; zai: string; alibaba: AlibabaContext | null }
export interface MakeJob { provider: string; model: string; video: boolean; prompt: string; values: Values; /** his pictures, as data addresses */ sources: string[] }
/** One charge, for the app's own books: as its page would book it. `usd` null: billed, and nobody knows how much. */
export interface MakeCharge { usd: number | null; meta?: CreativeSpendMeta; images?: number; seconds?: number }
export interface Made { entries: HistoryEntry[]; charges: MakeCharge[] }
export interface MakeWatch { signal: AbortSignal; step: (line: string, percent?: number) => void; /** told as soon as it is known, so a make that fails later is still booked */ charged: (c: MakeCharge) => void; /** the maker has taken it: from here on it may be billed, whatever becomes of it */ accepted: () => void }

const str = (v: unknown) => (typeof v === 'string' ? v : ''), num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or);
export async function fileOf(uri: string, i = 0): Promise<File> { const b = await (await fetch(uri)).blob(); return new File([b], `from-iphone-${i + 1}.${b.type === 'image/png' ? 'png' : 'jpg'}`, { type: b.type || 'image/jpeg' }); }
const uriOf = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('The result could not be read.')); r.readAsDataURL(b); });
const usdOf = (r: UsageReceipt): number | null => (typeof r.usd === 'number' && Number.isFinite(r.usd) ? r.usd : r.confidence === 'estimated' && typeof r.estimatedUsd === 'number' ? r.estimatedUsd : null);
/** The records of one make: they share a set, as the pages file them. */
function records(j: MakeJob, urls: string[], more: Partial<HistoryEntry>, cost: number | null): HistoryEntry[] {
  const at = Date.now(), set = urls.length > 1 ? crypto.randomUUID() : undefined, mode = j.video ? (j.sources.length ? 'image-to-video' : 'text-to-video') : j.sources.length > 1 && j.provider === 'xai' ? 'multi-image-edit' : j.sources.length ? 'image-to-image' : 'text-to-image';
  return urls.map((outputUrl, i) => ({ id: crypto.randomUUID(), provider: j.provider as HistoryEntry['provider'], mode: mode as HistoryEntry['mode'], prompt: j.prompt, inputImageUrl: j.sources[0] ?? '', ...(j.sources.length > 1 ? { inputImageUrls: j.sources } : {}), outputUrl, thumbnailUrl: j.video ? '' : outputUrl, model: j.model, timestamp: at, count: 1, ...(cost !== null ? { estimatedCost: cost / urls.length } : {}), ...(set ? { resultSetId: set, resultSetIndex: i, resultSetCount: urls.length } : {}), ...more }));
}

async function xai(j: MakeJob, k: MakeKeys, w: MakeWatch): Promise<HistoryEntry[]> {
  const v = j.values, surface = `${j.video ? (j.sources.length ? 'image-to-video' : 'text-to-video') : j.sources.length > 1 ? 'multi-image-edit' : j.sources.length ? 'image-to-image' : 'text-to-image'}`;
  let cost: number | null = null; const onReceipt = (r: UsageReceipt) => { cost = usdOf(r); w.charged({ usd: cost, meta: creativeMeta(j.model, surface, r, j.video ? 'video' : 'image') }); };
  if (j.video) {
    const res = str(v.resolution) as VideoResolution, d = num(v.duration, 6), status = (m: string, p?: number) => { if (!/^(?:Reading|Submitting)/.test(m)) w.accepted(); w.step(m, p !== undefined && p >= 0 ? p : undefined); };
    const url = j.sources.length ? await generateVideo(k.xai, j.prompt, await fileOf(j.sources[0]!), d, res, j.model, status, w.signal, undefined, onReceipt) : await generateTextToVideo(k.xai, j.prompt, d, res, str(v.shape) || '16:9', j.model, status, w.signal, undefined, onReceipt);
    return records(j, [url], { duration: d, resolution: res, ...(str(v.shape) ? { aspectRatio: str(v.shape) } : {}) } as Partial<HistoryEntry>, cost);
  }
  const best = j.model === 'grok-imagine-image-2.0', o = { model: j.model, aspectRatio: str(v.shape) || 'auto', imageResolution: str(v.resolution) as '1k' | '2k', n: num(v.count, 1), signal: w.signal, onReceipt, ...(best ? { quality: str(v.quality) as 'auto' } : {}) };
  const files = await Promise.all(j.sources.map(fileOf)), urls = files.length > 1 ? await generateMultiImageEdit(k.xai, j.prompt, files, o) : files.length ? await generateImage(k.xai, j.prompt, files[0]!, o) : await generateTextToImage(k.xai, j.prompt, o);
  return records(j, urls, { aspectRatio: o.aspectRatio, imageResolution: o.imageResolution, ...(best ? { imageQuality: str(v.quality) } : {}) } as Partial<HistoryEntry>, cost);
}
async function gemini(j: MakeJob, k: MakeKeys, w: MakeWatch): Promise<HistoryEntry[]> {
  const v = j.values;
  if (j.video) {
    const res = str(v.resolution) || '720p', d = num(v.duration, 8); validateVeo(j.model, res, false, 0, d); let cost: number | null = null;
    const out = await veoGenerate({ key: k.gemini, model: j.model, prompt: j.prompt, aspectRatio: str(v.shape) || '16:9', resolution: res, negativePrompt: str(v.negative), imageDataUri: j.sources[0], durationSeconds: d, signal: w.signal, onStatus: s => { if (!s.startsWith('Submitting')) w.accepted(); w.step(s); }, onReceipt: r => { cost = usdOf(r); w.charged({ usd: cost, meta: creativeMeta(j.model, 'gemini-video', r, 'video') }); } });
    return records(j, [await uriOf(out.blob)], { duration: d, resolution: res, aspectRatio: str(v.shape), ...(str(v.negative) ? { negativePrompt: str(v.negative) } : {}) } as Partial<HistoryEntry>, cost);
  }
  const size = str(v.resolution) || '1K', aspect = str(v.shape) || '1:1', web = v.webSearch === true, img = v.imageSearch === true, thinking = (str(v.thinking) || undefined) as never, surface = j.sources.length ? 'gemini-image-edit' : 'gemini-image', estimate = geminiImageEstimate(j.model, size);
  let receipt: UsageReceipt = { confidence: 'unknown', source: 'Waiting for provider usage' }, uris: string[];
  try {
    if (web || img) {
      const input: Array<Record<string, unknown>> = [...j.sources.map(s => ({ type: 'image', data: s.split(',')[1], mime_type: /^data:([^;]+)/.exec(s)?.[1] ?? 'image/png' })), { type: 'text', text: j.prompt }], gen = resolveGeminiGeneration(j.model, { effort: thinking });
      const out = await runGeminiInteraction(k.gemini, { model: j.model, input, response_format: { type: 'image', aspect_ratio: aspect, image_size: size === '0.5K' ? '512' : size }, ...(gen.thinkingLevel ? { generation_config: { thinking_level: gen.thinkingLevel } } : {}), tools: [{ type: 'google_search', search_types: [...(web ? ['web_search'] : []), ...(img ? ['image_search'] : [])] }] }, { surface: j.sources.length ? 'Gemini Image Edit' : 'Gemini Image', signal: w.signal, estimate: null, onReceipt: r => { receipt = r; } });
      uris = out.media.filter(u => u.startsWith('data:image/'));
    } else {
      const outs = await geminiImage({ key: k.gemini, model: j.model, prompt: j.prompt, sources: j.sources.length ? await Promise.all(j.sources.map(async s => (await fetch(s)).blob())) : undefined, aspectRatio: aspect, imageSize: size, thinkingLevel: thinking, signal: w.signal, estimatedUsd: estimate ?? undefined, onReceipt: r => { receipt = r; } });
      uris = await Promise.all(outs.map(o => uriOf(o.blob)));
    }
  } catch (e) { if ((e as Error)?.name === 'AbortError') throw e; throw new Error(translateGeminiError(e)); }
  finally { if (receipt.source !== 'Waiting for provider usage') w.charged({ usd: usdOf(receipt), meta: creativeMeta(j.model, surface, receipt, 'image', undefined, 'tokens') }); }
  if (!uris.length) throw new Error('No image returned.');
  return records(j, uris, { aspectRatio: aspect, imageResolution: size } as Partial<HistoryEntry>, usdOf(receipt));
}
async function openai(j: MakeJob, k: MakeKeys, w: MakeWatch): Promise<HistoryEntry[]> {
  const v = j.values, format = str(v.format) || 'png', size = str(v.shape) || '1024x1024', edit = j.sources.length > 0;
  const request = openaiImageRequest({ model: j.model, prompt: j.prompt, size, quality: str(v.quality) || 'auto', n: num(v.count, 1), background: str(v.background) || 'auto', output_format: format });
  const url = `/openai/v1/images/${edit ? 'edits' : 'generations'}`, trace = { actionId: newActionId(edit ? 'gpt-image-edit' : 'gpt-image'), surface: edit ? 'GPT Image Edit' : 'GPT Image', provider: 'openai' as const, model: j.model, endpoint: url, kind: 'image' as const, estimatedCostUsd: null, context: [{ source: 'Prompt', chars: j.prompt.length }, ...(edit ? [{ source: 'Input images', items: j.sources.length }] : [])] };
  let init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${k.openai}` }, body: JSON.stringify(request), signal: w.signal };
  if (edit) { const form = new FormData(); for (const [key, x] of Object.entries(request)) form.append(key, String(x)); const files = await Promise.all(j.sources.map(fileOf)); for (const f of files) form.append(files.length > 1 ? 'image[]' : 'image', f, f.name); init = { method: 'POST', headers: { Authorization: `Bearer ${k.openai}` }, body: form, signal: w.signal }; }
  const res = await inferenceFetch(trace, url, init);
  if (!res.ok) { const b = await res.json().catch(() => null) as { error?: { message?: string } } | null; throw new Error(b?.error?.message ?? `OpenAI answered ${res.status}.`); }
  w.accepted(); const data = await res.json() as { data?: Array<{ b64_json?: string }>; usage?: OpenAIImageUsageLike }, receipt = openaiImageUsageReceipt(j.model, data.usage, edit); settleInferenceResponse(res, receipt);
  const uris = (data.data ?? []).filter(d => d.b64_json).map(d => `data:image/${format};base64,${d.b64_json}`); w.charged({ usd: usdOf(receipt), meta: creativeMeta(j.model, edit ? 'gpt-image-edit' : 'gpt-image', receipt, 'image', uris.length, 'tokens') });
  if (!uris.length) throw new Error('OpenAI returned no image data.');
  return records(j, uris, { imageResolution: size } as Partial<HistoryEntry>, usdOf(receipt));
}
async function alibaba(j: MakeJob, k: MakeKeys, w: MakeWatch): Promise<HistoryEntry[]> {
  const ctx = k.alibaba!, v = j.values, region = ctx.deployment.region;
  if (j.video) {
    const c = wanContract(j.model), res = str(v.resolution) as '1080P', d = num(v.duration, 5), ratio = str(v.shape) || 'adaptive', frame = j.sources[0] ? [{ type: 'first_frame' as const, url: j.sources[0] }] : undefined;
    const out = await runWanVideo(ctx, { model: j.model, prompt: j.prompt || undefined, media: frame, resolution: res, ratio: (c.modern ? (c.kind === 'text' && ratio !== 'adaptive' ? ratio : undefined) : ratio) as 'adaptive', duration: d, audio: c.modern ? undefined : v.audio !== false, negativePrompt: c.modern ? str(v.negative) || undefined : undefined, promptExtend: true, watermark: false }, { signal: w.signal, onProgress: p => { w.accepted(); w.step(`${p.status === 'PENDING' ? 'Queued' : 'Generating'} · ${Math.round(p.elapsedMs / 1000)} s`); } });
    const q = out.seconds != null ? videoQuote('alibaba', j.model, res, out.seconds, c.maxDuration, 0, region) : null, usd = q && q.minUsd === q.maxUsd ? q.minUsd : null; w.charged({ usd, seconds: out.seconds ?? undefined });
    return records(j, [await archiveAlibabaResultAsset(out.url, w.signal)], { duration: out.seconds ?? d, resolution: res, originSurface: 'alibaba-video', ...(str(v.negative) ? { negativePrompt: str(v.negative) } : {}), providerRecipe: { kind: 'wan-video', mode: j.sources.length ? 'frames' : 'text', model: j.model, mediaTypes: j.sources.length ? ['first_frame'] : [], duration: d, resolution: res, aspectRatio: ratio, audio: v.audio !== false, promptExtend: true, watermark: false } } as Partial<HistoryEntry>, usd);
  }
  const size = str(v.shape), wan = j.model === 'wan2.7-image';
  const out = await runQwenImage(ctx, { model: j.model, prompt: j.prompt, images: j.sources.length ? j.sources : undefined, size: size === 'auto' ? undefined : size, negativePrompt: wan ? undefined : str(v.negative) || undefined, promptExtend: wan ? undefined : v.promptExtend !== false, ...(j.model === 'qwen-image-2.1-pro' ? { promptExtendMode: 'direct' as const, enableThinking: false } : {}), n: num(v.count, 1), watermark: v.watermark === true }, { signal: w.signal, onProgress: p => { if (p.phase === 'retrieving') w.accepted(); w.step(p.phase === 'queued' ? 'Queued' : 'Generating'); } });
  const q = imageQuote('alibaba', j.model, size, j.sources.length, out.urls.length, region), usd = q && q.minUsd === q.maxUsd ? q.minUsd : null; w.charged({ usd, images: out.urls.length });
  return records(j, await Promise.all(out.urls.map(u => archiveAlibabaResultAsset(u, w.signal))), { ...(size !== 'auto' ? { resolution: size } : {}), originSurface: j.sources.length ? 'alibaba-image-edit' : 'alibaba-image', ...(str(v.negative) ? { negativePrompt: str(v.negative) } : {}), providerRecipe: { kind: 'qwen-image', workflow: j.sources.length ? 'image-to-image' : 'text-to-image', model: j.model, size, referenceCount: j.sources.length, count: num(v.count, 1), ...(str(v.negative) ? { negativePrompt: str(v.negative) } : {}), promptExtend: v.promptExtend !== false, watermark: v.watermark === true } } as Partial<HistoryEntry>, usd);
}
async function zai(j: MakeJob, k: MakeKeys, w: MakeWatch, price: number | null): Promise<HistoryEntry[]> {
  const v = j.values, size = str(v.shape);
  if (!j.video) { const out = await glmImage(k.zai, { prompt: j.prompt, quality: str(v.quality) as 'hd', size }, w.signal); w.charged({ usd: price, images: 1 }); return records(j, [await archiveRemoteAsset(out.url, w.signal)], { resolution: size, originSurface: 'zai-image', providerRecipe: { kind: 'zai-image', model: j.model, size, quality: str(v.quality) as 'hd' } } as Partial<HistoryEntry>, price); }
  const d = num(v.duration, 5) as 5, id = await submitZaiVideo(k.zai, { prompt: j.prompt || undefined, imageUrls: j.sources.length ? j.sources.slice(0, 1) : undefined, quality: str(v.mode) as 'speed', withAudio: v.audio === true, size, fps: num(v.fps, 30) as 30, duration: d }, w.signal), began = Date.now();
  w.charged({ usd: price, seconds: d });
  for (;;) {
    if (w.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const r = await pollZaiTask(k.zai, id, w.signal); w.step(`Generating · ${Math.round((Date.now() - began) / 1000)} s`);
    if (r.status === 'SUCCESS' && r.videoUrl) return records(j, [await archiveRemoteAsset(r.videoUrl, w.signal)], { duration: d, resolution: size, originSurface: 'zai-video', providerRecipe: { kind: 'cogvideo', mode: j.sources.length ? 'image' : 'text', model: j.model, duration: d as 5, quality: str(v.mode) as 'speed', fps: num(v.fps, 30) as 30, size, audio: v.audio === true } } as Partial<HistoryEntry>, price);
    if (r.status === 'FAIL') throw new Error(r.error ?? 'Z.ai reported the job as failed.');
    await new Promise(f => setTimeout(f, ZAI_POLL_MS));
  }
}
/** Has he a key for this maker here? The words for the phone when not. */
export function missingKey(provider: string, k: MakeKeys): string | null {
  const has = provider === 'alibaba' ? !!k.alibaba : !!({ xai: k.xai, openai: k.openai, gemini: k.gemini, zai: k.zai } as Record<string, string>)[provider];
  return has ? null : provider === 'alibaba' ? 'Alibaba needs its key, region and workspace on your Mac first.' : 'Your Mac holds no key for this one yet. Add it there, on its Account page.';
}
/** Makes it, and gives the records for the Gallery. Throws when it could not; what was billed by then has been told (`charged`). */
export async function runMake(j: MakeJob, k: MakeKeys, w: MakeWatch, price: number | null): Promise<HistoryEntry[]> {
  switch (j.provider) { case 'xai': return xai(j, k, w); case 'gemini': return gemini(j, k, w); case 'openai': return openai(j, k, w); case 'alibaba': return alibaba(j, k, w); case 'zai': return zai(j, k, w, price); default: throw new Error('LocAI cannot make that from a phone.'); }
}
