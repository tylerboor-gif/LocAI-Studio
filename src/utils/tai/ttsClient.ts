import { noteSavedVoiceCount } from './ttsPrefs';
/** Owner-invoked launcher operations. No work happens on import/render. */
export interface TtsMetrics { loadMs?: number; ttfaMs?: number; rtf?: number; totalMs?: number; peakMemoryGb?: number; rssMb?: number; fixture?: boolean }
export interface TtsModel { id:string; role:'base'|'design'|'custom'; label:string; repo:string; preferred?:boolean; downloaded:boolean|null; discovery?:'verified'|'unavailable'; weightsPresent?:boolean|null; snapshotResolvable?:boolean|null; snapshot?:string|null; stale?:boolean; sources?:Record<string,unknown>; cacheError?:{code:string;message:string}|null; workerError?:{code:string;message:string}|null; bytes:number|null; sizeSource:string; roleCopy:string; lastMetrics:TtsMetrics|null; fixture?:boolean }
export interface SavedTtsVoice { id:string; voiceId:string; name:string; origin:string; createdAt:number; durationSec:number; refText:string }
export interface TtsPreset { id:string; name:string; description:string; downloaded:boolean|null }
export interface TtsRoster { saved:SavedTtsVoice[]; presets:TtsPreset[]; baseReady:boolean|null; discoveryError?:{code:string;message:string}|null; presetSource:string }
export interface TtsStatus { fixture:boolean; runtime:{installed:boolean;version:string;setup?:{phase:string;progress:string;error:string|null;installing:boolean;supported:boolean;manifestId:string;destination:string;networkBytes:number;estimatedStorageBytes:number;pythonVersion:string;packages:Array<{name:string;version:string}>}}; worker:{synthesis?:{repo:string|null;weightsPresent:boolean|null;snapshotResolvable:boolean|null;modelLoaded:boolean;synthesisReady:boolean;error?:{code:string;message:string}|null};state:string;busy?:boolean;loaded:string|null;rssPeakMb?:number;rssMb?:number;error?:{message:string}}; lastMetrics:TtsMetrics|null; idleUnloadMs:number }
export interface TtsWav {audioBase64:string;sampleRate:number;metrics:TtsMetrics;instruct?:string}
export async function ttsCall<T>(path:string,body?:unknown):Promise<T> {
 const r=await fetch(`/launcher/tai/tts/${path}`,{method:body===undefined?'GET':'POST',headers:{'X-LocAI-Client':'locai-app',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const b=await r.json(); if(!r.ok)throw new Error(`${b.code?b.code+': ':''}${b.error??`Voice engine HTTP ${r.status}`}`);if(path==='voices'&&Array.isArray(b.saved))noteSavedVoiceCount(b.saved.length);return b as T;
}
export const modelSize=(bytes:number|null)=>bytes===null?'size unknown':`${(bytes/1e9).toFixed(2)} GB`;
export async function downloadTtsModel(model:TtsModel,onProgress:(label:string)=>void) {
 const r=await fetch('/launcher/tai/tts/download',{method:'POST',headers:{'X-LocAI-Client':'locai-app','Content-Type':'application/json'},body:JSON.stringify({model:model.id,consent:{model:model.id,bytes:model.bytes}})});
 if(!r.ok)throw new Error((await r.json()).error??'Download refused');if(!r.body)throw new Error('Download progress unavailable');
 const reader=r.body.getReader(),dec=new TextDecoder();let pending='',done=false;
 for(;;){const chunk=await reader.read();if(chunk.done)break;pending+=dec.decode(chunk.value,{stream:true});let i;while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i);pending=pending.slice(i+1);if(!line.trim())continue;const p=JSON.parse(line);if(p.type==='error')throw new Error(p.message);if(p.type==='done')done=true;if(p.type==='progress')onProgress(`${modelSize(p.bytes)} of ${modelSize(p.total||null)}`);}}
 if(!done)throw new Error('Download ended before completion');
}
