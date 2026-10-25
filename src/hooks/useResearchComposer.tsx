import {useEffect,useRef,useState} from 'react';
import {readRecovery,writeRecovery} from '../utils/sessionRecovery';
import {isResearchDraft,researchDraft,snapshotResearch,type ResearchDraft} from '../utils/researchTarget';
import type {QualificationInsertion} from '../components/QualificationDraftPanel';
import {ResearchTargetPill} from '../components/ResearchTargetPill';

/** Per-conversation metadata recovery beside the existing draft. No second prompt or send path. */
export function useResearchComposer({scope,surface,input,setInput,request,onConsumed,active=true,available=true}:{scope:string;surface:string;input:string;setInput:(text:string)=>void;request?:QualificationInsertion|null;onConsumed?:(error?:string)=>void;active?:boolean;available?:boolean}){
 const [state,setState]=useState<{scope:string;draft:ResearchDraft|null}>({scope,draft:null});
 const [pending,setPending]=useState<{scope:string;request:QualificationInsertion}|null>(null);
 const consumed=useRef(''),dirty=useRef(new Set<string>());
 useEffect(()=>{let live=true;void readRecovery(`${scope}:research-target`).then(saved=>{if(live&&!dirty.current.has(scope)&&isResearchDraft(saved))setState({scope,draft:saved});});return()=>{live=false;};},[scope]);
 const draft=state.scope===scope?state.draft:null;
 const store=(next:ResearchDraft|null)=>{dirty.current.add(scope);setState({scope,draft:next});void writeRecovery(`${scope}:research-target`,next);};
 const apply=(incoming:QualificationInsertion,mode:'append'|'replace')=>{
  if(!incoming.packet){setInput(input.trim()?`${input}\n\n${incoming.text}`:incoming.text);(incoming.complete??onConsumed)?.();return;}
  try{const next=researchDraft(incoming.packet);setInput(mode==='append'&&input.trim()?`${input}\n\n${incoming.text}`:incoming.text);store(next);setPending(null);(incoming.complete??onConsumed)?.();}catch(error){(incoming.complete??onConsumed)?.(error instanceof Error?error.message:String(error));}
 };
 useEffect(()=>{
  if(!active||!request||consumed.current===request.id)return;
  consumed.current=request.id;
  if(!available){(request.complete??onConsumed)?.('Choose an existing conversation and wait for its current turn to finish. The research packet and prompt are retained.');return;}
  if(pending&&pending.request.id!==request.id)pending.request.complete?.('Superseded by another research handoff; the original draft remains available.');
  if(input.trim())setPending({scope,request});else apply(request,'replace');
 },[request,active,available,scope]);
 const conflict=pending?.scope===scope?pending:null;
 const controls=<>
  {draft&&<ResearchTargetPill draft={draft} editedPrompt={input} onRemove={()=>store(null)}/>}
  {conflict&&<div className="research-conflict" role="group" aria-label="Research draft conflict"><span>Keep your current draft?</span><button type="button" onClick={()=>apply(conflict.request,'append')}>Append research</button><button type="button" onClick={()=>apply(conflict.request,'replace')}>Replace draft</button><button type="button" onClick={()=>{setPending(null);(conflict.request.complete??onConsumed)?.('Cancelled. Your original draft and research packet are retained.');}}>Cancel</button></div>}
 </>;
 return {controls,take:(text:string)=>{if(!draft)return undefined;const target=snapshotResearch(draft,text,{surface,conversation:scope});store(null);return target;}};
}
