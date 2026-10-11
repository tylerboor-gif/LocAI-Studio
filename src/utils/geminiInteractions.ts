import { inferenceFetch, settleInferenceResponse } from './inferenceBroker';
import { newActionId, type UsageReceipt } from './requestTrace';
import { omniTokenCost, geminiCreativeReceipt, isOmniModel } from './generativeCapabilities';
import { prepareGeminiFile } from './geminiFiles';
import { resolveGeminiTransport, transportReceipt, interactionsPath, type GeminiNeed } from './geminiTransport';
import type { BudgetInput } from './inferenceBroker';
type Json = Record<string, any>;
const headers = (key: string) => ({ 'x-goog-api-key': key, 'Content-Type': 'application/json' });
const pause = (signal?: AbortSignal) => new Promise<void>((resolve,reject) => { const timer = setTimeout(() => { signal?.removeEventListener('abort',abort); resolve(); },2000); const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled','AbortError')); }; if (signal?.aborted) abort(); else signal?.addEventListener('abort',abort,{once:true}); });

/** Explicit Google Files egress via the shared authority (`geminiFiles`): dated limits, a local egress receipt, and safe reuse. Local Gallery bytes are never replaced. */
export async function uploadGeminiVideo(key: string, file: File, signal?: AbortSignal, feature = 'video input', localSourceId?: string): Promise<string> {
  const prepared = await prepareGeminiFile(key, file, { feature, signal, localSourceId, requireRemote: true });
  if (!prepared.part.uri) throw new Error('Google video processing did not finish.');
  return prepared.part.uri;
}

/** Only inline provider media is decoded; unrelated URLs never receive API keys. */
export async function interactionMedia(data: Json, key: string, signal?: AbortSignal): Promise<string[]> {
  const media: string[] = [];
  async function walk(value: any): Promise<void> {
    if (!value || typeof value !== 'object') return;
    if (['image','video'].includes(value.type) && (value.data || value.uri)) {
      if(value.data) media.push(`data:${value.mime_type ?? (value.type==='video'?'video/mp4':'image/png')};base64,${value.data}`);
      else {
        const uri=String(value.uri); if(!uri.startsWith('https://generativelanguage.googleapis.com/') && !uri.startsWith('files/')) throw new Error('Unsupported generated media URI.');
        const path=uri.startsWith('files/')?'/gemini/v1beta/'+uri+':download?alt=media':uri.replace('https://generativelanguage.googleapis.com','/gemini');
        const r=await fetch(path,{headers:{'x-goog-api-key':key},signal}); if(!r.ok) throw new Error('Cannot download generated media.');
        const blob=await r.blob(); media.push(await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);}));
      }
      return;
    }
    for(const v of Object.values(value)) { if(Array.isArray(v)) { for(const x of v) await walk(x); } else if(v && typeof v==='object') await walk(v); }
  }
  await walk(data.outputs ?? data.output ?? data.steps ?? []);
  if(!media.length && data.output_video) await walk({type:'video',...data.output_video});
  if(!media.length && data.output_image) await walk({type:'image',...data.output_image});
  return media;
}
/** Which wire a creative body needs. Image/Omni/Image-Search have no affirmative stable-v1 proof, so the resolver keeps them on
 *  v1beta WITH that reason; and `store` is false unless the workflow explicitly keeps state (Omni "Edit this result"). */
export function creativeTransport(body: Json, keepOnGoogle = false) {
  const needs: GeminiNeed[] = ['text'];
  const rf = body.response_format?.type;
  if (rf === 'image') needs.push('image-generation'); else if (rf === 'video' || isOmniModel(body.model)) needs.push('omni-video');
  const tools: Json[] = Array.isArray(body.tools) ? body.tools : [];
  if (tools.some(t => t?.type === 'google_search')) needs.push('google-search');
  if (tools.some(t => t?.type === 'google_search' && Array.isArray(t.search_types) && t.search_types.includes('image_search'))) needs.push('image-search');
  if (Array.isArray(body.input) && body.input.some((x: Json) => x?.type === 'video')) needs.push('video-input');
  const stateful = keepOnGoogle || !!body.previous_interaction_id;
  if (stateful) needs.push('provider-state');
  const decision = resolveGeminiTransport({ model: body.model, needs, providerState: stateful ? { previousInteractionId: body.previous_interaction_id } : undefined });
  if (!decision.supported || decision.family !== 'interactions') throw new Error(decision.refusal ?? `This Gemini creative request is routed to ${decision.family}, not Interactions.`);
  return decision;
}

export async function runGeminiInteraction(key: string, body: Json, options: { signal?: AbortSignal; estimate?: number | null; onReceipt?: (r: UsageReceipt)=>void; surface: string; budget?: BudgetInput; keepOnGoogle?: boolean }) {
  const decision = creativeTransport(body, options.keepOnGoogle);
  const wire = { ...body, store: decision.state.store };
  const res=await inferenceFetch({actionId:newActionId(options.surface),surface:options.surface,provider:'gemini',model:body.model,endpoint:decision.path,kind:body.response_format?.type==='video'?'video':'image',estimatedCostUsd:options.estimate ?? null,budget:options.budget,transport:transportReceipt(decision)},decision.path,{method:'POST',headers:headers(key),body:JSON.stringify(wire),signal:options.signal});
  if(!res.ok) throw new Error(`Gemini Interactions ${res.status}: ${await res.text()}`);
  let data=await res.json();
  for(let i=0; ['in_progress','running','pending'].includes(data.status) && i<600;i++) {
    await pause(options.signal); const r=await fetch(interactionsPath(decision.apiVersion,{id:data.id}),{headers:headers(key),signal:options.signal});
    if(!r.ok) throw new Error('Could not poll Gemini interaction.');data=await r.json();
  }
  if(['failed','cancelled','in_progress','running','pending'].includes(data.status)) throw new Error('Gemini interaction '+data.status);
  const u=data.usage; let receipt: UsageReceipt={confidence:'unknown',source:'Gemini Interactions usage or modality split unavailable',estimatedUsd:options.estimate ?? undefined};
  if(isOmniModel(body.model) && u && Array.isArray(u.output_tokens_by_modality) && Number.isFinite(u.total_input_tokens)) {
    const tokens=(type:string)=>u.output_tokens_by_modality.filter((m:Json)=>String(m.modality).toLowerCase()===type).reduce((n:number,m:Json)=>n+Number(m.tokens??0),0);
    receipt={usd:omniTokenCost(u.total_input_tokens,tokens('text'),tokens('video'),body.model),confidence:'derived',source:'Omni reported modality tokens × published Standard token rates (video output billed as tokens)',inputTokens:u.total_input_tokens,outputTokens:u.total_output_tokens,pricingAsOf:'2026-09-10'};
  }
  const media=await interactionMedia(data,key,options.signal);
  if(body.response_format?.type==='image') receipt=geminiCreativeReceipt(body.model,u,media.length,body.response_format?.image_size==='512'?'0.5K':body.response_format?.image_size??'1K',!!body.tools?.length);
  settleInferenceResponse(res,receipt,{note:decision.label});options.onReceipt?.(receipt);
  return {data,receipt,media};
}
