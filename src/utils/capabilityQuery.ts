import { toolsFor } from './toolCapabilities';
import {profileFor,type ModalitySupport,type ToolSupport} from './modelProfile';
import {resolveRoster} from './rosters';
import {resolveExecutionEnvironment,type TaskExecutionRequirements} from './executionEnvironment';
import {hubModelContract} from './hubModelContract';
import {normalSurfacePriceGate} from './normalSurfacePricing';
import {canonicalTextRates,exactCreativePrice} from './exactPricing';
import {alibabaExactTextRate} from '../data/alibabaContracts';
import {alibabaDeployment,type ProviderConnection} from './providerConnections';
import type {CloudProviderId} from '../globalNavigation';
export interface CapabilityQuery {search?:string;modality?:keyof ModalitySupport;tool?:keyof ToolSupport;execution?:TaskExecutionRequirements;surface?:'hub'|'interact'|'generate';eligibleOnly?:boolean}
/** A read-time projection of existing authorities. No registration, persistence,
 * qualification, inference from siblings, or recommendation scoring. */
export function queryModelCapabilities(requirements:CapabilityQuery,context:{candidates:Array<{provider:CloudProviderId;id:string;label?:string}>;connections:ProviderConnection[]}) {
 return context.candidates.filter(c=>!requirements.search||`${c.provider} ${c.id} ${c.label??''}`.toLowerCase().includes(requirements.search.toLowerCase())).map(c=>{
  const connection=context.connections.find(x=>x.id===c.provider),region=c.provider==='alibaba'&&connection?alibabaDeployment(connection.configValues)?.region:undefined;
  const surface=requirements.surface??'hub';
  const contract=hubModelContract(c.provider,c.id);
  const entry=resolveRoster(c.provider,[c],connection,{surface:surface==='generate'?'generate':surface})[0];
  const profile=entry?.profile??profileFor(c.provider,c.id,region);
  const execution=requirements.execution?resolveExecutionEnvironment(c.provider,c.id,'hub',requirements.execution,'auto',requirements.execution.network==='allowlist'?'allowlist':'none'):undefined;
  const kind=profile?.output.image===true?'image':profile?.output.video===true?'video':'text';
  const price=kind==='text'?(c.provider==='alibaba'?alibabaExactTextRate(c.id,region):canonicalTextRates(c.provider,c.id)):exactCreativePrice(c.provider,c.id);
  const priceGate=normalSurfacePriceGate(c.provider,c.id,kind,region);
  const reasons=[...(!entry?.eligible?[entry?.detail??'Unavailable on this connection']:[]),...(!profile?['No exact capability profile']:[]),
   ...(requirements.modality&&profile?.modalities[requirements.modality]!==true?[`${requirements.modality}: ${String(profile?.modalities[requirements.modality]??'unknown')}`]:[]),
   ...(requirements.tool&&profile?.tools[requirements.tool]!==true?[`${requirements.tool}: ${String(profile?.tools[requirements.tool]??'unknown')}`]:[]),
   ...(surface==='hub'&&profile?.output.text!==true?['No conversational Hub adapter']:[]),
   ...(surface!=='hub'&&!priceGate.ok?[priceGate.detail]:[]),...(execution&&!execution.environment?execution.missing:[])];
  return {...c,serviceCapabilities:toolsFor(c.provider,c.id).filter(t=>t.adapter),profile,region,surface,lifecycle:entry?.lifecycle,providerFacts:{input:profile?.modalities,output:profile?.output,tools:profile?.tools},adapter:{transport:profile?.adapter,workspaceWrite:contract.workspaceWrite,structuredOutput:contract.structuredOutput,environment:execution?.environment?.label},limits:profile?.limits,price,priceAuthority:priceGate.detail,eligible:reasons.length===0,reasons};
 }).filter(r=>!requirements.eligibleOnly||r.eligible);
}
