import {PACKET_FIELDS,packetBrief, type QualificationPacket} from './modelDiscovery';
import type {ChatToolEvent} from '../types';
import type {HubSeedRequest} from './hubSeed';
/** UI evidence only. Never serialized by chatWire or used as model/provider authority. */
export interface ResearchTarget {
  schema: 1;
  requestId: string;
  packet: QualificationPacket;
  originalBrief: string;
  submittedPrompt: string;
  origin: {surface: string; conversation: string};
  sentAt: number;
}
export interface ResearchDraft {packet: QualificationPacket; originalBrief: string}
export function isResearchDraft(value:unknown):value is ResearchDraft {
  if(!value||typeof value!=='object')return false;
  const draft=value as Partial<ResearchDraft>, packet=draft.packet;
  return typeof draft.originalBrief==='string'&&!!packet&&typeof packet.id==='string'&&typeof packet.model==='string'&&typeof packet.provider==='string'&&!!packet.facts&&PACKET_FIELDS.every(field=>['known','unknown'].includes(packet.facts[field]?.status))&&Array.isArray(packet.recommendedTests)&&Array.isArray(packet.routedTo)&&!!packet.discovery;
}
function freezeEvidence<T>(value:T):T {
  if(value&&typeof value==='object'){for(const child of Object.values(value))freezeEvidence(child);Object.freeze(value);}return value;
}
export function researchDraft(packet:QualificationPacket):ResearchDraft {
  const copy=JSON.parse(JSON.stringify(packet)) as QualificationPacket;
  if(JSON.stringify(copy).length>262144)throw new Error('Research packet is too large. The canonical draft is retained; reduce its context before retrying.');
  return {packet:copy,originalBrief:packetBrief(copy)};
}
export function snapshotResearch(draft:ResearchDraft,text:string,origin:ResearchTarget['origin']):ResearchTarget {
  return freezeEvidence({schema:1 as const,requestId:crypto.randomUUID(),...researchDraft(draft.packet),originalBrief:draft.originalBrief,submittedPrompt:text,origin:{...origin},sentAt:Date.now()});
}
export function researchSources(text:string,events?:ChatToolEvent[]):string[]{
  const urls=[...(events??[]).flatMap(e=>e.links??[]),...(text.match(/https?:\/\/[^\s<>"')\]]+/g)??[])];
  return [...new Set(urls.filter(url=>{try{return ['https:','http:'].includes(new URL(url).protocol);}catch{return false;}}))].slice(0,80);
}
export function researchHubSeed(target:ResearchTarget,result:{text:string;events?:ChatToolEvent[];provider?:string;model?:string;turnId?:string;incomplete?:boolean}):HubSeedRequest {
  const evidence={schema:1,target,result:{...result,sources:researchSources(result.text,result.events),status:result.incomplete?'incomplete':'candidate findings — unverified'},canonicalFactsUnchanged:true};
  const text=JSON.stringify(evidence,null,2);
  if(text.length>524288)throw new Error('Research evidence exceeds the intake limit. Export this turn and prepare a bounded handoff; nothing was replaced.');
  return {name:`Model Integration · ${target.packet.model}`,goal:`Research and qualify ${target.packet.provider} / ${target.packet.model}. Review research-evidence.json first. Findings are proposals; verified facts must not be overwritten by narration. Preserve Unknowns and investigate discrepancies. No registration or execution is approved.\n\n${target.originalBrief}\n\nResearch findings (${result.provider??'Unknown researcher'} / ${result.model??'Unknown model'}):\n${result.text}`,projectId:'',standalone:true,presetId:'model-integration',researchTarget:{packetId:target.packet.id,requestId:target.requestId},files:[{name:'research-evidence.json',text}]};
}
