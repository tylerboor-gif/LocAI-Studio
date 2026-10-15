import {CapabilitySwitch} from './CapabilitySwitch';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {taiHistoryIndex,subscribeTaiHistory,transcriptStoreVersion,loadTaiTranscript,setTaiHistoryPreferences,deleteTaiTranscripts,reviewTaiTranscript,taiTranscriptRecord,type TaiHistoryIndex,type TaiTranscriptRecord} from '../utils/tai/transcriptStore';
import {downloadTaiTranscript} from '../utils/tai/transcriptExport';
import {transcriptLines,type TaiSessionV1,type TaiSessionMode} from '../utils/tai/sessionProtocol';
import {TRANSPORT_LABEL} from '../utils/tai/host';
/** Host-owned review and exports. Selection is explicit; historical records never become current sessions. */
export function TaiTranscriptHistory({session,saveStatus,flush}:{session:TaiSessionV1;saveStatus:string;flush:()=>Promise<void>}) {
  const v=useSyncExternalStore(subscribeTaiHistory,transcriptStoreVersion);
  const [index,setIndex]=useState<TaiHistoryIndex|null>(null),[record,setRecord]=useState<TaiTranscriptRecord|null>(null),[error,setError]=useState(''),[clear,setClear]=useState(false),[viewOpen,setViewOpen]=useState(true);
  useEffect(()=>{let live=true;void taiHistoryIndex().then(i=>{if(live)setIndex(i);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[v]);
  const act=async(f:()=>Promise<unknown>)=>{try{await f();setError('');}catch(e){setError(String(e));}};
  const reviewed=record?reviewTaiTranscript(record):session,target=record?.session??session;
  const identity=TRANSPORT_LABEL[target.mode]??target.mode;
  const exportSelected=async(format:'md'|'json')=>{if(!record)await flush().catch(()=>undefined);downloadTaiTranscript(record??taiTranscriptRecord(session),format);};
  return <section className="tai-history" aria-label="Locally retained TAI transcripts" data-tai-history>
    <details className="taui-fold"><summary>Local retention settings</summary><p className="tai-fine">Existing IndexedDB text/event records only; no raw audio, cloud sync or automatic replay. Financial/Governor originals are unaffected.</p>
      {index&&<><CapabilitySwitch glyph="◫" label="Retain TAI text locally" blurb="Local text and session events" hint="No raw audio or cloud sync; existing retention limits apply." on={index.preferences.enabled} onToggle={enabled=>void act(()=>setTaiHistoryPreferences({enabled}))}/>
      <label>Keep sessions<select className="locai-select" aria-label="TAI retained session limit" value={index.preferences.maxSessions} onChange={e=>void act(()=>setTaiHistoryPreferences({maxSessions:Number(e.target.value) as 10|20|50}))}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Keep days<select className="locai-select" aria-label="TAI transcript retention days" value={index.preferences.maxAgeDays} onChange={e=>void act(()=>setTaiHistoryPreferences({maxAgeDays:Number(e.target.value) as 0|7|30|90}))}>{[7,30,90,0].map(n=><option value={n} key={n}>{n||'No age expiry'}</option>)}</select></label></>}
      <p className="tai-fine">Default: 20 sessions / 30 days. 8 MB per complete record; 32 MB archive. Oversized/storage failures never claim a partial save. Local deletion cannot erase content already sent to a provider.</p>
    </details>
    <p className="tai-fine" role="status">{saveStatus||'No transcript checkpoint saved in this mount yet.'}</p>{error&&<p role="alert">{error}</p>}
    <button className={`locai-pill${!record?' on':''}`} aria-pressed={!record} onClick={()=>{setRecord(null);setViewOpen(true);}}>Current conversation · {TRANSPORT_LABEL[session.mode]}</button>
    <ol className="tai-history-list" aria-label="Retained conversations">{index?.entries.map(e=><li key={e.id}>
      <button className="locai-pill tai-history-view" aria-pressed={record?.session.sessionId===e.id&&viewOpen} aria-label={`View ${e.title||'TAI session'}`} onClick={()=>void act(async()=>{const saved=await loadTaiTranscript(e.id);if(!saved)throw new Error('Transcript no longer retained');setRecord(saved);setViewOpen(true);})}><strong>View · {e.title||'TAI session'}</strong><small>{TRANSPORT_LABEL[e.mode as TaiSessionMode]??e.mode} · {new Date(e.updatedAt).toLocaleString()} · {e.id===session.sessionId?'Current snapshot':'Historical'} · {e.state}</small></button>
      <button className="locai-pill tai-history-export" aria-label={`Export ${e.title||'TAI session'}`} onClick={()=>void act(async()=>{const saved=await loadTaiTranscript(e.id);if(!saved)throw new Error('Transcript no longer retained');setRecord(saved);setViewOpen(false);})}>Export</button>
    </li>)}</ol>
    <div className="tai-history-review" data-tai-export-session={target.sessionId}>
      <h4>{record?'Historical snapshot':'Current conversation'} · {identity}</h4><small>{target.sessionId} · {new Date(target.startedAt).toLocaleString()}{target.billing?` · ${target.billing.profileId} · entitlement unverified`:''}</small>
      {record&&<p className="tai-fine">Review only · no live connection or automatic replay. {reviewed.error?.reason}</p>}
      <div className="tai-history-actions"><button type="button" className="locai-pill" aria-expanded={viewOpen} onClick={()=>setViewOpen(v=>!v)}>View transcript</button></div>
      <label>Export selected conversation<select className="locai-select" aria-label="Export TAI conversation" value="" disabled={!target.turns.length} onChange={e=>{const format=e.target.value;if(format==='md'||format==='json')void act(()=>exportSelected(format));}}><option value="">Export ▾</option><option value="md">Markdown</option><option value="json">JSON diagnostics</option></select></label>
      {viewOpen&&<><ol className="tai-transcript">{transcriptLines(reviewed).map(l=><li key={l.id}><strong>{l.who}</strong><span>{l.text||'(Nothing reported heard)'}</span><small>{l.note}</small></li>)}</ol>
      <details><summary>Generated text, delivery and full provenance</summary><pre>{JSON.stringify(record??taiTranscriptRecord(session),null,2)}</pre></details></>}
      {record&&<button className="locai-pill danger" onClick={()=>void act(async()=>{await deleteTaiTranscripts([record.session.sessionId]);setRecord(null);})}>Delete this transcript</button>}
    </div>
    {clear?<div className="locai-pill-group"><button className="locai-pill danger" onClick={()=>void act(async()=>{await deleteTaiTranscripts(index?.entries.map(e=>e.id)??[],session.sessionId);setRecord(null);setClear(false);})}>Confirm clear local TAI history</button><button className="locai-pill" onClick={()=>setClear(false)}>Cancel</button></div>:<button className="locai-pill danger" disabled={!index?.entries.length} onClick={()=>setClear(true)}>Clear local TAI history</button>}
  </section>;
}
