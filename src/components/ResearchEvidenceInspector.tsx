import {useLayoutEffect,useRef,useState} from 'react';
import type {ChatToolEvent} from '../types';
import {PACKET_FIELDS} from '../utils/modelDiscovery';
import {researchFindings} from '../utils/researchFindings';
import {researchSources,type ResearchDraft,type ResearchTarget} from '../utils/researchTarget';
import {MessageContent} from './MessageContent';
export interface ResearchResult {text:string;events?:ChatToolEvent[];provider?:string;model?:string;turnId?:string;incomplete?:boolean}
/** Read-only, transient inspector over the original attachment. No new evidence store or research action. */
export function ResearchEvidenceInspector({source,target,result,editedPrompt,onClose}:{source:ResearchDraft;target?:ResearchTarget;result?:ResearchResult;editedPrompt?:string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[tab,setTab]=useState(result?'Reply':'Packet'),[raw,setRaw]=useState(false);
 useLayoutEffect(()=>{dialog.current?.showModal?.();dialog.current?.querySelector('button')?.focus();},[]);
 const close=()=>{dialog.current?.close?.();onClose();};
 const packet=source.packet,findings=target&&result?researchFindings(target,result.text):[],sources=result?researchSources(result.text,result.events):[];
 return <dialog ref={dialog} className="hub-sheet wide research-evidence-inspector" aria-label={`Full research evidence · ${packet.model}`} onCancel={event=>{event.preventDefault();close();}}>
  <header className="hub-sheet-head"><div><strong>{packet.provider} / {packet.model}</strong><p>{packet.state} · {result?.incomplete?'Incomplete research':result?'Unverified research':'Research not started'} · {result?.provider??'Unknown researcher'} / {result?.model??'Unknown model'}</p></div><button type="button" className="btn btn-ghost hub-sheet-x" aria-label="Close research evidence" onClick={close}>×</button></header>
  <nav className="preview-mode-tabs research-evidence-tabs" aria-label="Research evidence sections">{['Reply','Findings','Packet','Prompt & provenance','Tool receipts'].map(name=><button type="button" key={name} className={`btn btn-ghost${tab===name?' active':''}`} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</nav>
  <div className="hub-sheet-body research-evidence-body">
   {tab==='Reply'&&<>{result?<><label className="research-raw-choice"><input type="checkbox" checked={raw} onChange={e=>setRaw(e.target.checked)}/>Raw reply</label>{raw?<pre data-research-raw-reply>{result.text}</pre>:<MessageContent text={result.text}/>}</>:<p>No reply is attached.</p>}</>}
   {tab==='Findings'&&<><p>Researcher-reported proposals. All claims and reported URLs require verification; canonical facts are unchanged.</p><dl>{findings.map(f=><div key={f.field}><dt>{f.field}</dt><dd>Candidate: {f.value??'Unresolved'} · Canonical: {packet.facts[f.field].status==='known'?packet.facts[f.field].value:'Unknown'} · Requires verification{f.claim&&<p>Model claim: {f.claim}</p>}{f.issues.map(issue=><p key={issue}>{issue}</p>)}{f.sources.map(url=><p key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></p>)}</dd></div>)}</dl></>}
   {tab==='Packet'&&<><h3>Original canonical qualification packet</h3><dl>{PACKET_FIELDS.map(field=><div key={field}><dt>{field}</dt><dd>{packet.facts[field].status==='known'?`${packet.facts[field].value} · ${packet.facts[field].source??'Source Unknown'}`:'Unknown'}</dd></div>)}</dl><details><summary>Packet JSON</summary><pre>{JSON.stringify(packet,null,2)}</pre></details></>}
   {tab==='Prompt & provenance'&&<><p>{packet.id} · discovered {new Date(packet.discovery.firstSeenAt).toLocaleString()} · {packet.discovery.account??'Unknown account'}</p><p>Route history: {packet.routedTo.map(r=>`${r.surface} · ${new Date(r.at).toLocaleString()}`).join(' → ')||'No recorded routes'}</p><p>Recommended checks: {packet.recommendedTests.join('; ')}</p><h3>Original brief</h3><pre>{source.originalBrief}</pre><h3>{target?'Submitted prompt':'Current draft prompt'}</h3><pre>{target?.submittedPrompt??editedPrompt??'Not sent'}</pre><h3>Reported sources</h3><ul>{sources.map(url=><li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ul></>}
   {tab==='Tool receipts'&&<><p>Original turn evidence · {result?.turnId??'No turn ID'}</p><pre>{JSON.stringify(result?.events??[],null,2)}</pre></>}
  </div>
 </dialog>;
}
