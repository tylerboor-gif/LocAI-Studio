import { exactPriceRecords } from '../pricingRegistry';
import { GEMINI_LIVE_MODEL } from '../../../scripts/gemini-live-wire.mjs';
export { GEMINI_LIVE_MODEL, GEMINI_LIVE_MODELS, GEMINI_LIVE_LABELS, GEMINI_LIVE_VOICES, geminiLiveSetup } from '../../../scripts/gemini-live-wire.mjs';
export const GEMINI_LIVE_SOCKET = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
/** v6.8.8.10 s3 (Gate A2): a Live model's paid rate for one modality, from the price registry (exact records only). */
const liveRate=(model:string,modality:string,side:'input'|'output'|'cachedInput'):number|undefined=>{const v=exactPriceRecords().find(p=>p.provider==='gemini'&&p.model===model&&p.accountScope==='Paid Live endpoint only'&&p.modality===modality)?.[side];return typeof v==='number'?v:undefined;};
export function geminiLiveRatesLabel(tier:"free"|"paid"="paid",model:string=GEMINI_LIVE_MODEL):string {
  if(tier==="free")return "Eligible Free model input/output $0; current project entitlement and actual invoice remain unverified.";
  const display=(v:number|undefined)=>v==null?'Unknown':`$${v<0.1?v.toFixed(4).replace(/0+$/,''):v.toFixed(2)}`;
  const image=liveRate(model,'image','input')!=null?`; image and video ${display(liveRate(model,'image','input'))} input`:'';
  const cached=liveRate(model,'text','cachedInput')!=null?`; cached input ${display(liveRate(model,'text','cachedInput'))} text / ${display(liveRate(model,'audio','cachedInput'))} audio${image?` / ${display(liveRate(model,'image','cachedInput'))} image and video`:''}`:'';
  return `Paid USD per million tokens: text ${display(liveRate(model,'text','input'))} input / ${display(liveRate(model,'text','output'))} output; audio ${display(liveRate(model,'audio','input'))} input / ${display(liveRate(model,'audio','output'))} output${image}${cached}.`;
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
/** Estimate ONE provider-reported usage observation. Not a session total or invoice.
 *  v6.8.8.10 s3 (Gate A2). Cause (12-20: the estimate named gemini-3.8-live whatever the session's model, and gave no figure
 *  (null, "price not given") whenever Google reported cached tokens, tool-use prompt tokens, thinking tokens or an IMAGE or
 *  VIDEO modality, so the top-bar chip went blank on exactly Live 1's turns): each count is priced at the session model's own
 *  rate. Input by modality (TEXT, AUDIO, IMAGE, VIDEO), its cached part (cacheTokensDetails, a part of promptTokenCount) at
 *  the cached rate; tool-use prompt tokens at their modality's input rate (text when Google gives no detail); thinking tokens
 *  at the text output rate (output includes thinking). A rate the model's record does not publish (3.8 Live has no cached
 *  rate) is never borrowed: the observation is null (Unknown). Counts that do not add up are null too. */
export function geminiLiveUsageEstimate(raw: Record<string,unknown>, model: string = GEMINI_LIVE_MODEL): number|null {
  const input=raw.promptTokensDetails,output=raw.responseTokensDetails;
  if(!Array.isArray(input)||!Array.isArray(output)||typeof raw.promptTokenCount!=='number'||typeof raw.responseTokenCount!=='number')return null;
  const MODALITIES=['TEXT','AUDIO','IMAGE','VIDEO'];
  type Row={modality:string;tokenCount:number};
  const rowsOf=(rows:unknown,allowed:readonly string[]):Map<string,number>|null=>{
    if(rows===undefined)return new Map();
    if(!Array.isArray(rows))return null;
    const out=new Map<string,number>();
    for(const row of rows as Row[]){if(!row||!allowed.includes(row.modality)||out.has(row.modality)||!Number.isSafeInteger(row.tokenCount)||row.tokenCount<0)return null;out.set(row.modality,row.tokenCount);}
    return out;
  };
  const sum=(m:Map<string,number>)=>[...m.values()].reduce((a,b)=>a+b,0);
  const ins=rowsOf(input,MODALITIES),outs=rowsOf(output,['TEXT','AUDIO']);
  if(!ins||!outs||sum(ins)!==raw.promptTokenCount||sum(outs)!==raw.responseTokenCount)return null;
  // the cached part of the input, by modality; with no detail, all of it when the input has one modality
  const cachedCount=Number(raw.cachedContentTokenCount??0);
  let cached=rowsOf(raw.cacheTokensDetails,MODALITIES);
  if(!cached)return null;
  if(cachedCount>0&&!cached.size){if(ins.size!==1)return null;cached=new Map([[[...ins.keys()][0]!,cachedCount]]);}
  if(cached.size&&sum(cached)!==cachedCount)return null;
  let total=0;
  const price=(tokens:number,rate:number|undefined)=>{if(!tokens)return true;if(rate==null)return false;total+=tokens*rate/1e6;return true;};
  for(const [m,n] of ins){const c=cached.get(m)??0;if(c>n)return null;
    if(!price(n-c,liveRate(model,m.toLowerCase(),'input'))||!price(c,liveRate(model,m.toLowerCase(),'cachedInput')))return null;}
  for(const [m] of cached)if(!ins.has(m))return null;
  for(const [m,n] of outs)if(!price(n,liveRate(model,m.toLowerCase(),'output')))return null;
  const toolCount=Number(raw.toolUsePromptTokenCount??0);
  if(toolCount>0){const tools=rowsOf(raw.toolUsePromptTokensDetails,MODALITIES);if(!tools)return null;
    if(tools.size){if(sum(tools)!==toolCount)return null;for(const [m,n] of tools)if(!price(n,liveRate(model,m.toLowerCase(),'input')))return null;}
    else if(!price(toolCount,liveRate(model,'text','input')))return null;}
  const thoughts=Number(raw.thoughtsTokenCount??0);
  if(!Number.isSafeInteger(thoughts)||thoughts<0||!price(thoughts,liveRate(model,'text','output')))return null;
  return total;
}
