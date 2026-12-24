import { executionAllowance, type ExecutionAllowance } from './executionAllowance';
import { executionSpec } from './executionEnvironment';
import { canonicalTextRates } from './exactPricing';
import { hubModelContract } from './hubModelContract';
import { containerCost, serviceCost } from './servicePricing';
import type { ProviderKey } from '../types';
export interface ExecutionReservation {
  reservedUsd: number | null;
  knownReserveUsd: number;
  modelUsd?: number; runtimeUsd?: number; toolUsd?: number;
  unknown: string[];
  diagnostics?: ExecutionReservationDiagnostics;
}
export interface ExecutionReservationDiagnostics {
  provider: string; model: string; environmentId: string; remainingUsd: number;
  inputTokenUpperBound: number; inputBasis: string; inputRate?: number; outputRate?: number;
  presetMaxAgentTokens: number; budgetDerivedMaxTokens?: number; nativeMaxTokens?: number;
  shapedMaxTokens?: number; sentMaxTokens?: number; modelBounded: boolean;
}
export interface ExecutionRequestShape { inputTokenUpperBound: number; remainingUsd?: number; inputBasis?: string; runtimeReserveUsd?: number }
/** Only serialized model context/wire metadata, never separately mounted copies. */
export function executionInputUpperBound(payload: unknown): number {
  return 4 * JSON.stringify(payload).length + 256;
}
/** Environment inline sources are transport mounts, not initial model context. */
export function executionContextExposure(environmentId:string, body:Record<string,unknown>, managedSystem?:string): unknown {
  if(environmentId==='gemini-antigravity'&&body.environment&&typeof body.environment==='object') {
    const environment=body.environment as Record<string,unknown>;
    const sources=Array.isArray(environment.sources)?environment.sources.map((source:Record<string,unknown>)=>({type:source.type,target:source.target})):undefined;
    return {...body,environment:{...environment,...(sources?{sources}:{})}};
  }
  return environmentId==='anthropic-managed'?{...body,configuredSystem:managedSystem}:body;
}
/** Serial xAI tool turns bound call count. Full context per step also bounds
 * retrieval/cache exposure. Never infer a runtime cap from a local timer. */
export function boundedExecutionWire(provider: string, model: string, body: Record<string, unknown>): ExecutionReservation {
  const unknown: string[] = [];
  const turns = Number(body.max_turns), output = Number(body.max_output_tokens);
  const context = hubModelContract(provider as ProviderKey, model).limits.contextWindow;
  /* v6.8.8.12 s2B (0.1): a Priority request is reserved at its Priority price; whether xAI granted it is known only from the reply. */
  const rates=canonicalTextRates(provider,model,context,{fast:body.service_tier==='priority'})?.rates;
  const tools = Array.isArray(body.tools) ? body.tools as Array<Record<string, unknown>> : [];
  if (provider !== 'xai' || !Number.isInteger(turns) || turns < 1 || !Number.isFinite(output) || output < 1 || !context || !rates || (body.service_tier && !['default','standard','priority'].includes(String(body.service_tier)))) return { reservedUsd:null, knownReserveUsd:0, unknown:['No enforceable all-in execution envelope on this wire'] };
  if(body.parallel_tool_calls!==false)unknown.push('Parallel hosted calls are not bounded by max_turns');
  let toolUsd = 0;
  for (const tool of tools) {
    if (tool.type === 'function') continue; // This request ends at client calls; any paid client action reserves independently.
    const id = ({code_interpreter:'xai.code',code_execution:'xai.code',web_search:'xai.web_search'} as Record<string,string>)[String(tool.type)];
    if (!id) unknown.push(`Unbounded tool: ${String(tool.type)}`);
    else toolUsd = Math.max(toolUsd, serviceCost(id, turns) ?? Infinity);
  }
  const r=rates;
  const modelUsd=(turns+1)*(context*Math.max(r.input,('cacheWrite' in r ? r.cacheWrite : 0)??0,('cacheWrite1h' in r ? r.cacheWrite1h : 0)??0)+Math.min(context,output)*r.output)/1e6;
  const knownReserveUsd=modelUsd+toolUsd;
  return {reservedUsd:unknown.length || !Number.isFinite(knownReserveUsd) ? null:knownReserveUsd,knownReserveUsd,modelUsd,runtimeUsd:0,toolUsd,unknown};
}
/** Candidate/pre-run projection. The same xAI controls are set on the wire;
 * opaque runtimes remain Unknown with their knowable portions recorded. */
export function executionReservation(provider: ProviderKey,model:string,environmentId:string,resources?:Partial<ExecutionAllowance>,tools:Record<string,unknown>={},shape?:ExecutionRequestShape):ExecutionReservation {
  const a=executionAllowance(resources);
  let spec;try{spec=executionSpec(environmentId,provider,model,'hub');}catch{return{reservedUsd:null,knownReserveUsd:0,unknown:['Ineligible execution environment']};}
  if(spec.id==='xai-code') {
    const native:Array<Record<string,unknown>>=[{type:'code_interpreter'}];
    const types:Record<string,string>={webSearch:'web_search',xSearch:'x_search',fileSearch:'file_search',attachmentSearch:'attachment_search',imageGeneration:'image_generation',mcp:'mcp'};
    for(const [key,type] of Object.entries(types))if(tools[key])native.push({type});
    return boundedExecutionWire(provider,model,{max_turns:Math.min(a.maxToolCalls,a.maxToolRounds,a.maxSearchQueries),parallel_tool_calls:false,max_output_tokens:a.maxAgentTokens,tools:native});
  }
  const contract=hubModelContract(provider,model);
  const input=shape?.inputTokenUpperBound;
  const remaining=shape?.remainingUsd??Infinity;
  const rates=input!=null?canonicalTextRates(provider,model,input)?.rates:undefined;
  const runtimeUsd=shape?.runtimeReserveUsd??(spec.id==='openai-shell'?containerCost(a.containerGb,20):spec.id==='anthropic-code'?serviceCost('anthropic.code',5/60):spec.id==='gemini-antigravity'?0:undefined);
  const ids:Record<string,string>={webSearch:provider+'.web_search',googleSearch:'gemini.google_search',googleMaps:'gemini.google_maps',fileSearch:provider+'.file_search'};
  let toolUsd=0;const unknown=[spec.billing.reason??'Runtime exposure unbounded','Autonomous retrieval/input growth beyond supplied request is not hard-bounded'];
  for(const [key,v]of Object.entries(tools))if(v===true&&key!=='memory') {const id=ids[key],cost=id?serviceCost(id,a.maxSearchQueries):null;if(cost==null)unknown.push(`Unbounded ${key}`);else toolUsd+=cost;}
  const inputRate=rates?Math.max(rates.input,('cacheWrite' in rates?rates.cacheWrite:0)??0,('cacheWrite1h' in rates?rates.cacheWrite1h:0)??0):undefined;
  const inputUsd=input!=null&&inputRate!=null?input*inputRate/1e6:undefined;
  const native=contract.limits.maxOutput;
  const derived=rates&&inputUsd!=null?Math.max(0,Math.floor((remaining-inputUsd-(runtimeUsd??0)-toolUsd)*1e6/rates.output)):undefined;
  const shaped=derived==null?Math.min(a.maxAgentTokens,native??Infinity):Math.min(derived,a.maxAgentTokens,native??Infinity);
  // Only Responses and Messages expose an enforceable per-request output maximum.
  // Managed Agent and Antigravity controls are best effort, never hard reserves.
  const modelBounded=spec.id==='openai-shell'||spec.id==='anthropic-code';
  const modelUsd=inputUsd==null?undefined:inputUsd+(modelBounded&&rates?shaped*rates.output/1e6:0);
  if(!rates||inputUsd==null)unknown.push('Supplied model input/rates not established');
  if(!modelBounded)unknown.push('Autonomous model output limit is best effort, not an enforceable token ceiling');
  return{reservedUsd:null,knownReserveUsd:(modelUsd??0)+(runtimeUsd??0)+toolUsd,modelUsd,runtimeUsd:runtimeUsd??undefined,toolUsd,unknown,
    diagnostics:{provider,model,environmentId:spec.id,remainingUsd:remaining,inputTokenUpperBound:input??0,inputBasis:shape?.inputBasis??'Awaiting actual request',inputRate,outputRate:rates?.output,presetMaxAgentTokens:a.maxAgentTokens,budgetDerivedMaxTokens:derived,nativeMaxTokens:native,shapedMaxTokens:shaped,sentMaxTokens:modelBounded?shaped:undefined,modelBounded}};
}
