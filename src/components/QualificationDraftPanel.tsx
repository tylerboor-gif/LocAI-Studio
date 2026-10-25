import {useEffect,useState} from 'react';
import {packets,packetBrief,subscribeDiscoveries,editPacketDraft,hidePacketDraft,PACKET_FIELDS,type PacketSurface,type QualificationPacket} from '../utils/modelDiscovery';
export interface QualificationInsertion {id:string;text:string;packet?:QualificationPacket;targetPage?:string;complete?:(error?:string)=>void}
/** A research draft, never an inference action. The canonical packet retains route history and edits. */
/** v6.8.3.1 NM-04 — once the prompt is IN the destination composer, the full duplicate editor collapses to a compact,
 *  lossless receipt (exact target, canonical facts, Send to Hub, edit, close). Insertion failure keeps the full panel. */
export function QualificationDraftPanel({surface,onUse,routeError,onRetry,fallbackPacket,inserted,onSendToHub}:{inserted?:{packetId:string;surface:PacketSurface}|null;onSendToHub?:(packet:QualificationPacket)=>void;fallbackPacket?:QualificationPacket;surface:PacketSurface|null;onUse:(packet:QualificationPacket,text:string)=>Promise<void>;routeError?:string;onRetry?:()=>void}) {
  const [expanded,setExpanded]=useState(false);
  const [list,setList]=useState(packets),[chosen,setChosen]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[unsaved,setUnsaved]=useState<string|null>(null),[feedback,setFeedback]=useState('');
  useEffect(()=>subscribeDiscoveries(()=>setList(packets())),[]);
  useEffect(()=>{setChosen('');setError('');setUnsaved(null);},[surface]);
  const candidates=surface?list.filter(p=>p.drafts?.[surface]?.visible).sort((a,b)=>b.drafts![surface]!.openedAt-a.drafts![surface]!.openedAt):[];
  const latestOpened=candidates[0]?`${candidates[0].id}:${candidates[0].drafts![surface!]!.openedAt}`:'';
  useEffect(()=>{setChosen('');setUnsaved(null);setFeedback('');},[latestOpened]);
  const packet=candidates.find(p=>p.id===chosen)??candidates[0],draft=surface&&packet?.drafts?.[surface];
  if(!surface||!packet||!draft)return routeError?<div role="alert" className="qualification-draft">{routeError}{fallbackPacket&&<><p>Research target: {fallbackPacket.provider} / {fallbackPacket.model} · {fallbackPacket.id}</p><textarea aria-label="Unsaved qualification prompt" value={unsaved??packetBrief(fallbackPacket)} onChange={e=>setUnsaved(e.target.value)}/><button className="btn btn-ghost" onClick={async()=>{try{if(!navigator.clipboard?.writeText)throw new Error('Select and copy the visible prompt; clipboard is unavailable.');await navigator.clipboard.writeText(unsaved??packetBrief(fallbackPacket));}catch(e){setError(String(e));}}}>Copy prompt</button></>}{error&&<p>{error}</p>}<button className="btn btn-ghost" onClick={onRetry}>Retry handoff</button></div>:null;
  const text=unsaved??draft.text;
  if(inserted&&inserted.packetId===packet.id&&inserted.surface===surface&&!expanded&&!routeError&&!error)
    return <section className="qualification-draft qualification-receipt" aria-label="Model qualification research draft" data-qualification-packet={packet.id} data-qualification-surface={surface} data-qualification-receipt>
      <header><strong>Research target: {packet.provider} / {packet.model}</strong><span>{packet.state} target · unqualified</span></header>
      <p className="hub-fine">The editable research prompt is in this {surface==='hub'?'Model Integration draft':'composer'}. Nothing was sent or charged; the model stays unqualified until evidence proves it.</p>
      <details><summary>Canonical facts, Unknowns and route history</summary><p>First observed {new Date(packet.discovery.firstSeenAt).toISOString()} · account {packet.discovery.account??'Unknown'} · state {packet.state}</p></details>
      <div className="locai-pill-group">
        {surface!=='hub'&&onSendToHub&&<button className="btn btn-ghost" data-qualification-send-hub onClick={()=>onSendToHub(packet)}>Send to Hub · Model Integration draft</button>}
        <button className="btn btn-ghost" onClick={()=>setExpanded(true)}>Edit research prompt here</button>
        <button className="btn btn-ghost" onClick={()=>{try{hidePacketDraft(packet.id,surface);}catch(e){setError(String(e));}}}>Close research draft</button>
      </div>
    </section>;
  return <section className="qualification-draft" aria-label="Model qualification research draft" data-qualification-packet={packet.id} data-qualification-surface={surface}>
    <header><strong>Research target: {packet.provider} / {packet.model}</strong><span>{packet.state} target · {packet.id} · {surface}</span></header>
    {candidates.length>1&&<label>Research draft<select aria-label="Choose qualification draft" value={packet.id} onChange={e=>{setChosen(e.target.value);setUnsaved(null);setError('');}}>{candidates.map(p=><option key={p.id} value={p.id}>{p.provider} / {p.model}</option>)}</select></label>}
    <p className="hub-fine">Your conversation and answer model stay selected. Review this editable prompt; nothing is sent or charged.</p>
    <textarea aria-label="Editable qualification research prompt" value={text} disabled={busy} onChange={e=>{setUnsaved(e.target.value);try{editPacketDraft(packet.id,surface,e.target.value);setUnsaved(null);setError('');}catch(err){setError(String(err));}}}/>
    <details><summary>Canonical facts, Unknowns and route history</summary><p>First observed {new Date(packet.discovery.firstSeenAt).toISOString()} · raw catalog · account {packet.discovery.account??'Unknown'} · state {packet.state}</p><ul>{PACKET_FIELDS.map(f=><li key={f}>{f}: {packet.facts[f].status==='known'?`${packet.facts[f].value} · ${packet.facts[f].source??'source unavailable'}`:'Unknown'}</li>)}</ul><p>{packet.routedTo.map(r=>`${r.surface} (${new Date(r.at).toISOString()})`).join(' → ')}</p></details>
    {feedback&&<p role="status">{feedback}</p>}
    {(routeError||error)&&<p role="alert">{routeError||error}</p>}
    <div className="locai-pill-group"><button className="btn btn-primary" disabled={busy||!text.trim()||unsaved!==null} onClick={async()=>{setBusy(true);setError('');try{await onUse(packet,text);setFeedback('Draft prepared. Review it in the destination; nothing has been sent.');}catch(e){setError(String(e));}finally{setBusy(false);}}}>{busy?'Preparing draft…':surface==='hub'?'Use in Model Integration draft':'Append to current conversation draft'}</button>
      <button className="btn btn-ghost" onClick={async()=>{try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard is unavailable; select and copy the visible prompt.');await navigator.clipboard.writeText(text);}catch(e){setError(String(e));}}}>Copy prompt</button>
      {onRetry&&<button className="btn btn-ghost" disabled={busy} onClick={onRetry}>Retry handoff</button>}
      <button className="btn btn-ghost" disabled={busy} onClick={()=>{try{hidePacketDraft(packet.id,surface);}catch(e){setError(String(e));}}}>Close research draft</button>
    </div>
  </section>;
}
