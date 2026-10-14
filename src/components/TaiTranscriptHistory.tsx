import { useEffect, useState, useSyncExternalStore } from 'react';
import { taiHistoryIndex, subscribeTaiHistory, transcriptStoreVersion, loadTaiTranscript, setTaiHistoryPreferences, deleteTaiTranscripts, reviewTaiTranscript,
  taiTranscriptRecord, type TaiHistoryIndex, type TaiTranscriptRecord } from '../utils/tai/transcriptStore';
import { downloadTaiTranscript } from '../utils/tai/transcriptExport';
import { transcriptLines, type TaiSessionV1 } from '../utils/tai/sessionProtocol';

/** Host-owned storage/export controls; never a model tool or financial authority. */
export function TaiTranscriptHistory({session,saveStatus,flush}:{session:TaiSessionV1;saveStatus:string;flush:()=>Promise<void>}) {
  const v=useSyncExternalStore(subscribeTaiHistory,transcriptStoreVersion);
  const [index,setIndex]=useState<TaiHistoryIndex|null>(null),[record,setRecord]=useState<TaiTranscriptRecord|null>(null),[error,setError]=useState(''),[clear,setClear]=useState(false);
  useEffect(()=>{let live=true;void taiHistoryIndex().then(i=>{if(live)setIndex(i);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[v]);
  const act=async(f:()=>Promise<unknown>)=>{try{await f();setError('');}catch(e){setError(String(e));}};
  const exportCurrent=async(format:'md'|'json')=>{await flush().catch(()=>undefined);downloadTaiTranscript(taiTranscriptRecord(session),format);};
  const reviewed=record?reviewTaiTranscript(record):null;
  return <section className="tai-history" aria-label="Locally retained TAI transcripts" data-tai-history>
    <p className="tai-fine">Text and event provenance stay in LocAI's existing local IndexedDB. No raw microphone audio, cloud sync or automatic resend. Export and deletion require your action; financial/Governor originals are unaffected.</p>
    {index&&<><label><input type="checkbox" checked={index.preferences.enabled} onChange={e=>void act(()=>setTaiHistoryPreferences({enabled:e.target.checked}))}/>Retain TAI text locally</label>
      <label>Keep sessions<select aria-label="TAI retained session limit" value={index.preferences.maxSessions} onChange={e=>void act(()=>setTaiHistoryPreferences({maxSessions:Number(e.target.value) as 10|20|50}))}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Keep days<select aria-label="TAI transcript retention days" value={index.preferences.maxAgeDays} onChange={e=>void act(()=>setTaiHistoryPreferences({maxAgeDays:Number(e.target.value) as 0|7|30|90}))}>{[7,30,90,0].map(n=><option value={n} key={n}>{n?n:'No age expiry'}</option>)}</select></label></>}
    <p className="tai-fine" role="status">{saveStatus||'No transcript checkpoint saved in this mount yet.'}</p>{error&&<p role="alert">{error}</p>}
    <div className="locai-pill-group"><button className="locai-pill" disabled={!session.turns.length} onClick={()=>void act(()=>exportCurrent('md'))}>Export current Markdown</button><button className="locai-pill" disabled={!session.turns.length} onClick={()=>void act(()=>exportCurrent('json'))}>Export current JSON</button></div>
    <ol className="tai-history-list">{index?.entries.map(e=><li key={e.id}><button className="locai-pill" onClick={()=>void act(async()=>{const r=await loadTaiTranscript(e.id);if(!r)throw new Error('Transcript no longer retained');setRecord(r);})}>{e.title||'TAI session'}</button><small>{e.mode} · {new Date(e.updatedAt).toLocaleString()} · recorded {e.state}</small></li>)}</ol>
    {record&&reviewed&&<div className="tai-history-review"><h4>Retained text · {record.session.sessionId}</h4><p className="tai-fine">Historical snapshot only; no live connection. {reviewed.error?.reason}</p>
      <ol className="tai-transcript">{transcriptLines(reviewed).map(l=><li key={l.id}><strong>{l.who}</strong><span>{l.text||'(Nothing reported heard)'}</span><small>{l.note}</small></li>)}</ol>
      <details><summary>Generated text, delivery and full provenance</summary><pre>{JSON.stringify(record,null,2)}</pre></details>
      <div className="locai-pill-group"><button className="locai-pill" onClick={()=>downloadTaiTranscript(record,'md')}>Download Markdown</button><button className="locai-pill" onClick={()=>downloadTaiTranscript(record,'json')}>Download JSON</button><button className="locai-pill danger" onClick={()=>void act(async()=>{await deleteTaiTranscripts([record.session.sessionId]);setRecord(null);})}>Delete this transcript</button></div>
    </div>}
    {clear?<div className="locai-pill-group"><button className="locai-pill danger" onClick={()=>void act(async()=>{await deleteTaiTranscripts(index?.entries.map(e=>e.id)??[],session.sessionId);setRecord(null);setClear(false);})}>Confirm clear local TAI history</button><button className="locai-pill" onClick={()=>setClear(false)}>Cancel</button></div>:<button className="locai-pill danger" disabled={!index?.entries.length} onClick={()=>setClear(true)}>Clear local TAI history</button>}
    <p className="tai-fine">20 sessions / 30 days by default; 8 MB per complete text record, 32 MB retained archive. Oldest records expire by your settings; oversized records report failure without claiming a partial save. Local deletion cannot delete content already sent to Google/xAI.</p>
  </section>;
}
