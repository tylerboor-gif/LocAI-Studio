import {useEffect,useLayoutEffect,useId,useRef,useState} from 'react';
import {researchFindings} from '../utils/researchFindings';
import {isResearchDraft,researchHubSeed,researchSources,type ResearchDraft,type ResearchTarget} from '../utils/researchTarget';
import {requestHubJob} from '../utils/hubSeed';
import {ResearchEvidenceInspector,type ResearchResult} from './ResearchEvidenceInspector';

/** One compact attachment for composers and persisted user/assistant turns. */
export function ResearchTargetPill({draft,target,editedPrompt,onRemove,result}:{draft?:ResearchDraft;target?:ResearchTarget;editedPrompt?:string;onRemove?:()=>void;result?:ResearchResult}){
 const [open,setOpen]=useState(false),[notice,setNotice]=useState(''),[fullOpen,setFullOpen]=useState(false);const dialog=useRef<HTMLSpanElement>(null);const root=useRef<HTMLSpanElement>(null),trigger=useRef<HTMLButtonElement>(null);const id=useId();
 useLayoutEffect(()=>{
  if(!open)return;
  const position=()=>{
   const anchor=trigger.current?.getBoundingClientRect(),panel=dialog.current;if(!anchor||!panel)return;
   const gap=8,margin=12,width=Math.min(460,window.innerWidth-margin*2);
   const above=anchor.top-gap-margin,below=window.innerHeight-anchor.bottom-gap-margin;
   const height=Math.max(48,Math.min(560,window.innerHeight*.65,Math.max(above,below)));
   panel.style.width=`${width}px`;panel.style.maxHeight=`${height}px`;
   panel.style.left=`${Math.max(margin,Math.min(anchor.left,window.innerWidth-width-margin))}px`;
   const actual=Math.min(panel.scrollHeight,height);
   panel.style.top=`${above>=below?Math.max(margin,anchor.top-gap-actual):anchor.bottom+gap}px`;
  };
  dialog.current?.showPopover?.();position();dialog.current?.focus({preventScroll:true});
  window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
  return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);};
 },[open]);
 useEffect(()=>{if(!open)return;const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node)&&!dialog.current?.contains(event.target as Node))setOpen(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 const source=target??draft;if(!isResearchDraft(source))return null;const packet=source.packet;
 const close=()=>{setOpen(false);trigger.current?.focus();};
 const sources=result?researchSources(result.text,result.events):[];
 const findings=open&&result&&target?researchFindings(target,result.text):[];
 const populated=findings.filter(f=>f.value||f.evidence.length);
 return <span className="research-target" ref={root} data-research-target={packet.model} onKeyDown={event=>{if(open&&event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}}}>
  <button type="button" ref={trigger} className="research-target-pill" aria-expanded={open} aria-controls={id} aria-haspopup="dialog" onClick={()=>setOpen(v=>!v)}>Research Target · {packet.model}</button>
  {open&&<span popover="manual" ref={dialog} tabIndex={-1} id={id} className="research-target-popover" role="dialog" aria-label={`Research Target ${packet.model}`} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}}}>
   <span className="research-target-actions"><strong>{packet.provider} / {packet.model}</strong><button type="button" onClick={close} aria-label="Close Research Target">×</button></span>
   <p>{packet.state} · {result?.incomplete?'Incomplete research':result?'Candidate research':'Research not started'}</p>
   {result&&<p>{result.provider??'Unknown researcher'} / {result.model??'Unknown model'}</p>}
   <p className="research-summary-counts">{result?`${findings.filter(f=>f.value).length} candidate findings · ${findings.filter(f=>!f.value).length} unresolved · ${sources.length} reported sources`:`${Object.values(packet.facts).filter(f=>f.status==='known').length} known · ${Object.values(packet.facts).filter(f=>f.status==='unknown').length} Unknown · research not started`}</p>
   <div className="research-summary-actions">
    {result&&target&&<button type="button" onClick={()=>{try{const accepted=requestHubJob(researchHubSeed(target,result));setNotice(accepted?'Model Integration draft opened. Nothing planned or run.':'Current Hub draft preserved. Research remains here for retry.');}catch(error){setNotice(error instanceof Error?error.message:String(error));}}}>Send to Hub</button>}
    <button type="button" onClick={()=>{setOpen(false);setFullOpen(true);}}>View full research evidence</button>
   </div>
   <p>Researcher-reported findings · not independently verified.</p>
   {result&&<section className="research-findings" aria-label="Research summary">
    {populated.length?<dl>{populated.slice(0,3).map(f=><div key={f.field} data-research-field={f.field}>
     <dt>{f.field}</dt><dd><strong title={f.value}>Candidate: {f.value??'Unresolved · conflicting proposals'}</strong><span className="research-finding-note">Canonical: {packet.facts[f.field].status==='known'?packet.facts[f.field].value:'Unknown'} · Requires verification</span><span className="research-finding-note">{f.claim?`Model claim: ${f.claim} · `:''}{f.sources.length?`${f.sources.length} reported source(s)`:'Source evidence missing'}{f.issues.some(i=>i.includes('Conflicting'))?' · Conflict':''}</span></dd>
    </div>)}</dl>:<p>No recognizable candidate fields. View the full evidence for manual review.</p>}
    {populated.length>3&&<details className="research-all-findings"><summary>All {populated.length} findings</summary><dl>{populated.slice(3).map(f=><div key={f.field} data-research-field={f.field}><dt>{f.field}</dt><dd>Candidate: {f.value??'Unresolved'} · Canonical: {packet.facts[f.field].status==='known'?packet.facts[f.field].value:'Unknown'} · Requires verification{f.claim&&<span className="research-finding-note">Model claim: {f.claim}</span>}</dd></div>)}</dl></details>}
   </section>}
   {onRemove&&<button type="button" onClick={()=>{const input=root.current?.parentElement?.querySelector<HTMLTextAreaElement>('textarea');onRemove();input?.focus();}}>Remove from draft</button>}{notice&&<p role="status">{notice}</p>}
  </span>}
  {fullOpen&&<ResearchEvidenceInspector editedPrompt={editedPrompt} source={source} target={target} result={result} onClose={()=>{setFullOpen(false);trigger.current?.focus();}}/>}
 </span>;
}
