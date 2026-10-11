import { geminiImagePriceRow, geminiOmniPricingRow } from './exactPricing';
export { geminiImagePriceRow };
export function geminiImageCapabilities(model: string) {
  const flash = /3\.1-flash-image/.test(model), lite = /flash-lite-image/.test(model), pro = /pro-image/.test(model);
  /* Plan §9.6 — the documented fidelity BUDGETS differ per model; "14 refs" is not one thing. Flash: 10 object + 4 character; Pro: 6 object + 5
     character; Flash Lite: 14 object; the 2.5 model keeps its 3. LocAI's reference sources default to the generic/object role (there is no
     character-role picker in this release), so `maxRefs` is the OBJECT budget — what the composer can actually use. */
  const references = flash ? { object: 10, character: 4 } : pro ? { object: 6, character: 5 } : lite ? { object: 14, character: 0 } : { object: 3, character: 0 };
  return { sizes: flash ? ['0.5K','1K','2K','4K'] : pro ? ['1K','2K','4K'] : ['1K'], maxRefs: references.object, references, video: flash || lite, imageSearch: flash, webSearch: flash || pro };
}
export function geminiImageEstimate(model: string, size: string): number | null {
  if (!geminiImageCapabilities(model).sizes.includes(size)) return null;
  const row = geminiImagePriceRow(model);
  return row ? (row.standard.perImage[size] ?? row.standard.perImage.any ?? null) : null;
}
/** Veo 3.1 durations (plan §12.2). */
export const VEO_DURATIONS = [4, 6, 8] as const;
export type VeoDuration = typeof VEO_DURATIONS[number];
/**
 * Which durations are VALID for this combination (plan §12.3). Reference images, 1080p, 4K and extension all require the 8-second setting, so
 * the UI offers only what Google will accept instead of letting the owner build an invalid request and wait for a rejection.
 */
export function veoAllowedDurations(o: { resolution: string; extension?: boolean; refs?: number }): VeoDuration[] {
  const res = (o.resolution || '').toLowerCase();
  return o.extension || (o.refs ?? 0) > 0 || res === '1080p' || res === '4k' ? [8] : [...VEO_DURATIONS];
}
export function validateVeo(model: string, resolution: string, extension = false, refs = 0, durationSeconds: number = 8) {
  if (!['720p','1080p','4k'].includes(resolution.toLowerCase())) throw new Error('Unsupported Veo resolution.');
  if (/lite/.test(model) && (resolution.toLowerCase() === '4k' || extension || refs)) throw new Error('Veo Lite does not support 4K, extension or asset references.');
  if (extension && resolution !== '720p') throw new Error('Veo extension is 720p-only.');
  if (refs > 3) throw new Error('Veo accepts at most three asset reference images');
  if (!(VEO_DURATIONS as readonly number[]).includes(durationSeconds)) throw new Error('Veo duration must be 4, 6 or 8 seconds.');
  if (durationSeconds !== 8) {
    if (refs > 0) throw new Error('Veo reference images require an 8-second clip.');
    if (['1080p', '4k'].includes(resolution.toLowerCase())) throw new Error('Veo 1080p and 4K require an 8-second clip.');
    if (extension) throw new Error('Veo extension requires the provider’s 8-second setting (it adds a 7-second continuation at 720p).');
  }
}
/** Usage-based pricing; output-only fallback is an estimate, never billed truth. */
export function geminiCreativeReceipt(model: string, usage: any, count: number, size: string, search = false): import('./requestTrace').UsageReceipt {
  const input = usage?.promptTokenCount ?? usage?.total_input_tokens;
  const detail = usage?.candidatesTokensDetails ?? usage?.output_tokens_by_modality;
  const row = geminiImagePriceRow(model);
  // token rates come from the canonical table (rows that publish an image-output token rate)
  const rate = row && row.standard.imageOutput != null && row.standard.textOutput != null ? [row.standard.input, row.standard.textOutput, row.standard.imageOutput] : null;
  const estimate = geminiImageEstimate(model,size);
  if (rate && Number.isFinite(input) && Array.isArray(detail) && detail.some(d=>String(d.modality).toLowerCase()==='image')) {
    const tokens=(modality:string)=>detail.filter(d=>String(d.modality).toLowerCase()===modality).reduce((n,d)=>n+Number(d.tokenCount??d.tokens??0),0);
    const usd=(input*rate[0]+(tokens('text')+Number(usage?.thoughtsTokenCount??0))*rate[1]+tokens('image')*rate[2])/1e6;
    return { ...(search?{estimatedUsd:usd}:{usd}),confidence:search?'unknown':'derived',source:search?'Token subtotal derived; Google Search query count/allowance requires billing evidence':'Gemini reported modality tokens × Standard rates',inputTokens:input,outputTokens:usage?.candidatesTokenCount??usage?.total_output_tokens,pricingAsOf:'2026-09-10' };
  }
  return {confidence:search?'unknown':estimate==null?'unknown':'estimated',estimatedUsd:estimate==null?undefined:estimate*count,source:'Output estimate only; input/text/search usage not fully determined',pricingAsOf:'2026-09-10'};
}
export const OMNI_DEFAULT_MODEL = 'gemini-omni-1.1-flash';
/** Omni 1.1 GA output resolutions (plan §11.2). There is deliberately NO duration field: Omni's request schema has none (plan §11.3). */
export const OMNI_RESOLUTIONS = ['360p', '720p', '1080p', '4K'] as const;
export type OmniResolution = typeof OMNI_RESOLUTIONS[number];
export const isOmniModel = (model: string) => /^gemini-omni-/i.test(model || '');
export const omniPricingRow = geminiOmniPricingRow;
/** Omni conversational video. `store:true` is the WORKFLOW'S explicit opt-in (the page offers "Edit this result", which
 *  continues a stored interaction) — the transport resolver still decides the final value and records it on the receipt. */
export function buildOmniRequest(prompt: string, previousId?: string, videoUri?: string, model = OMNI_DEFAULT_MODEL, resolution: OmniResolution = '720p') {
  if (!prompt.trim()) throw new Error('Enter a generation or editing prompt.');
  if (!(OMNI_RESOLUTIONS as readonly string[]).includes(resolution)) throw new Error(`Unsupported Omni resolution “${resolution}”.`);
  if (previousId && videoUri) throw new Error('Use either a previous interaction or an uploaded video, not both.');
  return { model, input: videoUri ? [{ type: 'video', uri: videoUri, mime_type: 'video/mp4' }, { type: 'text', text: prompt }] : prompt,
    ...(previousId ? { previous_interaction_id: previousId } : {}), response_format: { type: 'video', resolution }, store: true };
}
/** Actual cost from the token counts the response reports, at the model's published rates. */
export function omniTokenCost(input: number, textOutput: number, videoOutput: number, model = OMNI_DEFAULT_MODEL) {
  const r = omniPricingRow(model) ?? omniPricingRow(OMNI_DEFAULT_MODEL)!;
  return (input * r.inputPerM + textOutput * r.textOutputPerM + videoOutput * r.videoOutputPerM) / 1e6;
}
/**
 * Preflight for an Omni request. Google publishes ONE seconds→tokens conversion (720p). Anything else — another resolution, or
 * an unknown clip length — returns `null`: UNKNOWN. A caller under a hard spend ceiling then hits the broker's unknown-cost
 * block instead of being handed a guess; with no ceiling the request may proceed and settles from returned usage.
 */
export function omniPreflightUsd(o: { model?: string; seconds?: number; resolution?: string; inputTokens?: number }): number | null {
  const r = omniPricingRow(o.model ?? OMNI_DEFAULT_MODEL);
  if (!r || (o.resolution ?? '720p').toLowerCase() !== '720p' || !(typeof o.seconds === 'number' && o.seconds > 0)) return null;
  return ((o.inputTokens ?? 0) * r.inputPerM + o.seconds * r.videoTokensPerSecond720p * r.videoOutputPerM) / 1e6;
}

/**
 * Plan §11.6 — every Omni result is an independent Gallery asset carrying its own lineage. Provider history never replaces it.
 * `durationSeconds` is 'unspecified' on purpose: the request has no writable duration, and LocAI does not invent one.
 */
export interface OmniLineage {
  parentGalleryId?: string; providerInteractionId?: string; previousInteractionId?: string;
  model: string; resolution: OmniResolution; task: 'text-to-video' | 'video-edit' | 'edit-previous';
  durationSeconds: number | 'unspecified';
  sources: Array<{ kind: 'local-video'; name: string; bytes: number; mime: string; googleFile?: { name: string; uri: string; uploadedAt: string } }>;
  cost: { usd?: number; confidence: string };
  stateMode: 'provider-stateful (store:true)' | 'local-stateless (store:false)';
  recordedAt: string;
}
export function omniLineage(i: {
  parentGalleryId?: string; providerInteractionId?: string; previousInteractionId?: string; model: string; resolution: OmniResolution;
  file?: { name: string; size: number; type: string }; egress?: { googleFileName: string; googleFileUri: string; uploadedAt: string };
  receipt: { usd?: number; confidence?: string }; storeTrue: boolean; measuredSeconds?: number; now?: () => number;
}): OmniLineage {
  return {
    ...(i.parentGalleryId ? { parentGalleryId: i.parentGalleryId } : {}), ...(i.providerInteractionId ? { providerInteractionId: i.providerInteractionId } : {}),
    ...(i.previousInteractionId ? { previousInteractionId: i.previousInteractionId } : {}),
    model: i.model, resolution: i.resolution, task: i.previousInteractionId ? 'edit-previous' : i.file ? 'video-edit' : 'text-to-video',
    durationSeconds: i.measuredSeconds ?? 'unspecified',
    sources: i.file ? [{ kind: 'local-video', name: i.file.name, bytes: i.file.size, mime: i.file.type, ...(i.egress ? { googleFile: { name: i.egress.googleFileName, uri: i.egress.googleFileUri, uploadedAt: i.egress.uploadedAt } } : {}) }] : [],
    cost: { ...(i.receipt.usd != null ? { usd: i.receipt.usd } : {}), confidence: i.receipt.confidence ?? 'unknown' },
    stateMode: i.storeTrue ? 'provider-stateful (store:true)' : 'local-stateless (store:false)',
    recordedAt: new Date((i.now ?? Date.now)()).toISOString(),
  };
}
