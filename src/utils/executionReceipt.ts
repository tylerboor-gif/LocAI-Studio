import { settleGeminiTokens } from './geminiSettlement';
import type { UsageReceipt } from './requestTrace';
import { frontierUsageCost, cacheUsageDetails, processingMode } from './frontierBilling';
import { serviceCost, servicePrice, xaiToolUsage, type BillableService } from './servicePricing';
import { exactTextPrice, canonicalTextRates } from './exactPricing';
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'?x as Record<string,unknown>:{};
const n=(x:unknown):number|undefined=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:undefined;
/** Preserve reported dimensions and price only complete known contributions. */
export function executionReceipt(provider:string,model:string,environment:string,value:Record<string,unknown>,meta:{id?:string;reused?:boolean;containerGb?:number}={}):UsageReceipt {
  const u=obj(value.usage),details=obj(u.input_tokens_details),out=obj(u.output_tokens_details),server=obj(u.server_tool_use),creation=obj(u.cache_creation);
  const cached=n(u.cache_read_input_tokens??u.total_cached_tokens??details.cached_tokens);
  const write1h=n(creation.ephemeral_1h_input_tokens);
  const write=n(creation.ephemeral_5m_input_tokens)??(n(u.cache_creation_input_tokens)!=null?Math.max(0,n(u.cache_creation_input_tokens)!-(write1h??0)):undefined);
  const input=n(u.input_tokens??u.total_input_tokens),output=n(u.output_tokens??u.total_output_tokens);
  const normalized:UsageReceipt={inputTokens:input==null?undefined:provider==='anthropic'?input+(cached??0)+(write??0)+(write1h??0):input,outputTokens:output,cachedInputTokens:cached,cacheWriteTokens:write,cacheWrite1hTokens:write1h,reasoningTokens:n(out.reasoning_tokens??u.total_thought_tokens),serviceTier:typeof value.service_tier==='string'?value.service_tier:typeof u.service_tier==='string'?u.service_tier:undefined,confidence:'unknown',pricingAsOf:'2026-10-01'};
  const billedOutput=output==null?undefined:output+(provider==='gemini'?(normalized.reasoningTokens??0):0);
  if(provider==='gemini')normalized.billedOutputTokens=billedOutput;
  const exact=normalized.inputTokens!=null&&billedOutput!=null?(provider==='gemini'?settleGeminiTokens(model,{inputTokens:normalized.inputTokens,cachedInputTokens:cached,billedOutputTokens:billedOutput,thoughtTokens:normalized.reasoningTokens}).billing?.modelUsd:frontierUsageCost(provider,model,normalized)):null;
  const fallback=exactTextPrice(provider,model,{inputTokens:normalized.inputTokens});
  const modelUsd=typeof exact==='number'?exact:provider!=='gemini'&&exact===undefined&&fallback&&normalized.inputTokens!=null&&output!=null&&!cached&&!write&&!write1h?(normalized.inputTokens*fallback.input+output*fallback.output)/1e6:undefined;
  const tier=canonicalTextRates(provider,model,normalized.inputTokens??0,processingMode(normalized.serviceTier)??{});
  const services:BillableService[]=[];
  const seconds=n(u.active_seconds??u.execution_seconds??u.runtime_seconds),idle=n(u.idle_seconds);
  const runtimeId=environment==='openai-shell'?`openai.container.${meta.containerGb??1}`:environment==='anthropic-code'?'anthropic.code':environment==='anthropic-managed'?'anthropic.managed':environment==='xai-code'?'xai.code':'gemini.antigravity';
  const runtimeUsd=environment==='gemini-antigravity'||environment==='xai-code'?0:environment==='openai-shell'?undefined:seconds==null?undefined:serviceCost(runtimeId,(environment==='anthropic-code'&&!meta.reused?Math.max(300,seconds):seconds)/3600)??undefined;
  if(environment!=='xai-code') services.push({authorityId:runtimeId,quantity:environment==='gemini-antigravity'?1:seconds==null?0:(environment==='anthropic-code'&&!meta.reused?Math.max(300,seconds):seconds)/3600,usd:runtimeUsd??null,effectiveDate:servicePrice(runtimeId)?.effectiveDate??'2026-10-01',environmentId:meta.id,reused:meta.reused,containerGb:meta.containerGb,runningMs:seconds==null?undefined:seconds*1000,idleMs:idle==null?undefined:idle*1000,kind:environment});
  const units:Record<string,number>={};let toolUsd=0;
  // The dedicated Claude Code route enables only code execution. Managed agents
  // and Antigravity may use other tools, so partial counts do not prove totals.
  let toolComplete=environment==='anthropic-code';
  const counts:Record<string,[string,unknown]>={web_search:[provider+'.web_search',server.web_search_requests??u.web_search_calls],web_fetch:['anthropic.web_fetch',server.web_fetch_requests],google_search:['gemini.google_search',u.google_search_queries],google_maps:['gemini.google_maps',u.google_maps_queries],file_search:[provider+'.file_search',u.file_search_calls],index_tokens:['gemini.file_index',u.indexed_tokens]};
  for(const [toolId,[authority,count]]of Object.entries(counts)) {
    const quantity=n(count);if(quantity==null)continue;
    const scaled=toolId==='index_tokens'?quantity/1e6:quantity,cost=serviceCost(authority,scaled);units[toolId]=quantity;
    if(cost!=null)toolUsd+=cost;
    services.push({authorityId:authority,toolId,quantity:scaled,successfulCalls:toolId==='index_tokens'?undefined:quantity,usd:cost,effectiveDate:servicePrice(authority)?.effectiveDate??'2026-10-01'});
  }
  if(provider==='xai') {
    const x=xaiToolUsage(u,true);Object.assign(units,x.units);toolUsd=x.usd??0;toolComplete=x.usd!=null;
    const ids:Record<string,string>={web_search_calls:'xai.web_search',code_execution_calls:'xai.code',code_interpreter_calls:'xai.code',attachment_search_calls:'xai.attachment_search',file_search_calls:'xai.file_search',collections_search_calls:'xai.file_search',x_posts_fetched:'xai.x_posts',x_users_fetched:'xai.x_users'};
    for(const [key,quantity]of Object.entries(x.units)) {const id=ids[key];if(!id)continue;if(key==='code_interpreter_calls'&&'code_execution_calls'in x.units||key==='collections_search_calls'&&'file_search_calls'in x.units)continue;services.push({authorityId:id,toolId:key,quantity,successfulCalls:/_calls$/.test(key)?quantity:undefined,items:/_fetched$/.test(key)?{[key]:quantity}:undefined,usd:serviceCost(id,quantity),effectiveDate:servicePrice(id)?.effectiveDate??'2026-10-01',kind:'hosted-tool'});}
  }
  const ticks=n(u.cost_in_usd_ticks),providerUsd=ticks==null?undefined:ticks/1e10;
  const derived=modelUsd!=null&&runtimeUsd!=null&&toolComplete?modelUsd+runtimeUsd+toolUsd:undefined;
  const usd=providerUsd??derived;
  return {...normalized,...cacheUsageDetails(provider,model,normalized),serviceUnits:{...units,...(n(u.retrieved_tokens)!=null?{retrieved_tokens:n(u.retrieved_tokens)!}:{}),...(n(u.total_tokens??u.total_agent_tokens)!=null?{agent_tokens:n(u.total_tokens??u.total_agent_tokens)!}:{})},usd,confidence:providerUsd!=null?'actual':derived!=null?'derived':'unknown',source:providerUsd!=null?'Provider all-in actual':derived!=null?'Complete exposed execution dimensions × frozen list rates':'Execution dimensions; unreported aggregate remains Unknown',billing:{knownSubtotalUsd:[modelUsd,runtimeUsd,Object.keys(units).length||toolComplete?toolUsd:undefined].reduce<number>((a,n)=>a+(n??0),0),providerActualPending:providerUsd==null,model,longContextTier:tier?.rates.tier,modelUsd,runtimeUsd,toolUsd:toolComplete||Object.keys(units).length?toolUsd:undefined,services,providerReportedUsd:providerUsd,derivedUsd:derived,settledUsd:usd,reconciliationDeltaUsd:providerUsd!=null&&derived!=null?providerUsd-derived:undefined,reconciliationStatus:providerUsd!=null?'provider-actual':derived!=null?'derived':'partial',pricingConfidence:providerUsd!=null?'actual':derived!=null?'derived':'unknown'}};
}
