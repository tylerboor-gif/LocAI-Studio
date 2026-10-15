import { exactPriceRecords } from '../pricingRegistry';
export { GEMINI_LIVE_MODEL, GEMINI_LIVE_VOICES, geminiLiveSetup } from '../../../scripts/gemini-live-wire.mjs';
export const GEMINI_LIVE_SOCKET = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
export function geminiLiveRatesLabel(tier:"free"|"paid"="paid"):string {
  if(tier==="free")return "Eligible Free model input/output $0; current project entitlement and actual invoice remain unverified.";
  const rate=(modality:string,side:'input'|'output')=>exactPriceRecords().find(p=>p.provider==='gemini'&&p.model==='gemini-3.8-live'&&p.accountScope==='Paid Live endpoint only'&&p.modality===modality)?.[side];
  const display=(v:number|undefined)=>v==null?'Unknown':`$${v.toFixed(2)}`;
  return `Paid USD per million tokens: text ${display(rate('text','input'))} input / ${display(rate('text','output'))} output; audio ${display(rate('audio','input'))} input / ${display(rate('audio','output'))} output.`;
}
export function googleUsageFacts(value:unknown):Record<string,unknown> {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid Google usage metadata');
  const raw=value as Record<string,unknown>,out:Record<string,unknown>={};
  for(const k of ['promptTokenCount','responseTokenCount','totalTokenCount','cachedContentTokenCount','toolUsePromptTokenCount','thoughtsTokenCount'])
    if(raw[k]!==undefined){if(!Number.isSafeInteger(raw[k])||Number(raw[k])<0)throw new Error('Invalid Google token count');out[k]=raw[k];}
  for(const k of ['promptTokensDetails','responseTokensDetails','cacheTokensDetails','toolUsePromptTokensDetails'])if(raw[k]!==undefined){
    if(!Array.isArray(raw[k])||raw[k].length>8)throw new Error('Invalid Google modality counts');
    out[k]=(raw[k] as Array<Record<string,unknown>>).map(r=>{
      if(!r||!['TEXT','AUDIO','IMAGE','VIDEO','MODALITY_UNSPECIFIED'].includes(String(r.modality))||!Number.isSafeInteger(r.tokenCount)||Number(r.tokenCount)<0)throw new Error('Invalid Google modality token row');
      return{modality:r.modality,tokenCount:r.tokenCount};
    });
  }
  return out;
}
export function googlePcmEncode(pcm: Int16Array): string {
  const bytes=new Uint8Array(pcm.length*2),view=new DataView(bytes.buffer);
  for(let i=0;i<pcm.length;i++)view.setInt16(i*2,pcm[i],true);
  let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s);
}
export function googlePcmDecode(value: string): Int16Array {
  if(value.length>512*1024)throw new Error('Live audio frame exceeds bound');
  const raw=atob(value);if(raw.length%2)throw new Error('Invalid PCM16 byte count');
  const b=Uint8Array.from(raw,c=>c.charCodeAt(0)),view=new DataView(b.buffer),out=new Int16Array(b.length/2);
  for(let i=0;i<out.length;i++)out[i]=view.getInt16(i*2,true);return out;
}
/** Estimate ONE provider-reported usage observation. Not a session total or invoice. */
export function geminiLiveUsageEstimate(raw: Record<string,unknown>): number|null {
  const input=raw.promptTokensDetails,output=raw.responseTokensDetails;
  if(!Array.isArray(input)||!Array.isArray(output)||typeof raw.promptTokenCount!=='number'||typeof raw.responseTokenCount!=='number')return null;
  let total=0;
  for(const [rows,key,count] of [[input,'input',raw.promptTokenCount],[output,'output',raw.responseTokenCount]] as const){
    let sum=0;const seen=new Set<string>();
    for(const row of rows){if(!row||!['TEXT','AUDIO'].includes(row.modality)||seen.has(row.modality)||!Number.isSafeInteger(row.tokenCount)||row.tokenCount<0)return null;
      seen.add(row.modality);sum+=row.tokenCount;
      const rate=exactPriceRecords().find(p=>p.provider==='gemini'&&p.model==='gemini-3.8-live'&&p.accountScope==='Paid Live endpoint only'&&p.modality===row.modality.toLowerCase())?.[key];
      if(typeof rate!=='number')return null;total+=row.tokenCount*rate/1e6;
    }
    if(sum!==count)return null;
  }
  if(Number(raw.cachedContentTokenCount??0)>0||Number(raw.toolUsePromptTokenCount??0)>0||Number(raw.thoughtsTokenCount??0)>0)return null;
  return total;
}
