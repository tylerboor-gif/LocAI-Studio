import {useEffect,useLayoutEffect,useId,useRef,useState} from 'react';
import {researchFindings} from '../utils/researchFindings';
import {PACKET_FIELDS} from '../utils/modelDiscovery';
import {isResearchDraft,researchHubSeed,researchSources,type ResearchDraft,type ResearchTarget} from '../utils/researchTarget';
import {requestHubJob} from '../utils/hubSeed';
import type {ChatToolEvent} from '../types';

/** One compact attachment for composers and persisted user/assistant turns. */
export function ResearchTargetPill({draft,target,editedPrompt,onRemove,result}:{draft?:ResearchDraft;target?:ResearchTarget;editedPrompt?:string;onRemove?:()=>void;result?:{text:string;events?:ChatToolEvent[];provider?:string;model?:string;turnId?:string;incomplete?:boolean}}){
 const [open,setOpen]=useState(false),[notice,setNotice]=useState('');const dialog=useRef<HTMLSpanElement>(null);const root=useRef<HTMLSpanElement>(null),trigger=useRef<HTMLButtonElement>(null);const id=useId();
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
   <p>{packet.state} · research does not grant support</p>
   {result&&<section className="research-findings" aria-label="Research findings">
    <h4>Research findings</h4><p>{result.provider??'Unknown provider'} / {result.model??'Unknown researcher'} · {result.incomplete?'Incomplete/interrupted research':'Candidate proposals · unverified'}</p>
    {populated.length?<dl>{populated.map(f=><div key={f.field} data-research-field={f.field}>
     <dt>{f.field}</dt><dd><strong>Candidate: {f.value??'Unresolved · conflicting or missing values'}</strong> · Canonical: {packet.facts[f.field].status==='known'?packet.facts[f.field].value:'Unknown'} · Requires verification
      {f.claim&&<span className="research-finding-note">Model claim: {f.claim} · not a verification receipt</span>}
      {f.issues.map(issue=><span className="research-finding-note" key={issue}>{issue}</span>)}
      {f.sources.map((url,i)=><a className="research-finding-source" key={url} href={url} target="_blank" rel="noreferrer">Reported source {i+1}</a>)}
     </dd></div>)}</dl>:<p>No unambiguous fields could be associated with this exact target. Inspect the original evidence.</p>}
    {findings.some(f=>!f.value&&!f.evidence.length)&&<details><summary>{findings.filter(f=>!f.value&&!f.evidence.length).length} unresolved fields</summary><dl>{findings.filter(f=>!f.value&&!f.evidence.length).map(f=><div key={f.field}><dt>{f.field}</dt><dd>Unresolved · {f.issues.join(' ')}</dd></div>)}</dl></details>}
    <p>Reported URLs and confidence claims have not been independently verified.</p>
    <button type="button" onClick={()=>{try{if(!target)return;const accepted=requestHubJob(researchHubSeed(target,result));setNotice(accepted?'Model Integration draft opened. Nothing planned or run.':'Current Hub draft preserved. Research remains here for retry.');}catch(error){setNotice(error instanceof Error?error.message:String(error));}}}>Send to Hub</button>
   </section>}
   <details className="research-canonical" open={!result}><summary>Canonical qualification state · {packet.state}</summary>
    <dl>{PACKET_FIELDS.map(field=><div key={field}><dt>{field}</dt><dd>{packet.facts[field].status==='known'?`${packet.facts[field].value} · ${packet.facts[field].source??'Source Unknown'}`:'Unknown'}</dd></div>)}</dl>
   </details>
   <details className="research-original"><summary>Original evidence and provenance</summary>
    <p>{packet.provider} / {packet.model} · {packet.id}</p><p>Discovered {new Date(packet.discovery.firstSeenAt).toLocaleDateString()} · {packet.discovery.account??'Unknown account'}</p>
    <p>Recommended checks: {packet.recommendedTests.join('; ')}</p><p>Route history: {packet.routedTo.map(route=>`${route.surface} · ${new Date(route.at).toLocaleString()}`).join(' → ')||'No recorded routes'}</p>
    <h4>Original packet</h4><pre>{JSON.stringify(packet,null,2)}</pre>
    <h4>Original research brief</h4><pre>{target?.originalBrief??draft?.originalBrief}</pre><h4>{target?'Prompt sent with this turn':'Current editable composer prompt'}</h4><pre>{target?.submittedPrompt??editedPrompt}</pre>
    {result&&<><h4>Complete raw reply</h4><pre>{result.text||'No findings returned.'}</pre><h4>Reported source URLs · verify official provenance</h4>{sources.length?<ul>{sources.map(url=><li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ul>:<p>No source URLs returned. Source provenance remains Unknown.</p>}<h4>Original tool events</h4><pre>{JSON.stringify(result.events??[],null,2)}</pre></>}
   </details>
   {onRemove&&<button type="button" onClick={()=>{const input=root.current?.parentElement?.querySelector<HTMLTextAreaElement>('textarea');onRemove();input?.focus();}}>Remove from draft</button>}{notice&&<p role="status">{notice}</p>}
  </span>}
 </span>;
}
