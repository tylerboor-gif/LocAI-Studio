import {ExportButton} from './ExportButton';
import {CapabilitySwitch} from './CapabilitySwitch';
import {HubSheet} from './HubMissionControlUI';
import {useEffect,useState,useSyncExternalStore,type ReactNode} from 'react';
import {taiHistoryIndex,subscribeTaiHistory,transcriptStoreVersion,loadTaiTranscript,setTaiHistoryPreferences,deleteTaiTranscripts,reviewTaiTranscript,taiTranscriptRecord,type TaiHistoryIndex,type TaiTranscriptRecord} from '../utils/tai/transcriptStore';
import {downloadTaiTranscript} from '../utils/tai/transcriptExport';
import {transcriptLines,routeChip,speechLabel,CLOUD_DESTINATION_COPY,type TaiSessionV1,type TaiSessionMode,type TaiTurnV1} from '../utils/tai/sessionProtocol';
import {Surface,Disclosure} from './ui';
import {TRANSPORT_LABEL} from '../utils/tai/host';
import {TaiVisionInspect} from './TaiVisionEvidence';
import {SourcePills} from './tai/TaiConversation';
import {lookMediaUsage,deleteLookImages,subscribeLookMedia,lookMediaVersion,LOOK_MEDIA_LIMITS} from '../utils/tai/lookMedia';
/** Selection is review-only. The existing store, retention and download engines remain authoritative. */
export function TaiTranscriptHistory({session,saveStatus,flush,current}:{session:TaiSessionV1;saveStatus:string;flush:()=>Promise<void>;current?:(s:TaiSessionV1)=>Promise<TaiTranscriptRecord>}) {
  const v=useSyncExternalStore(subscribeTaiHistory,transcriptStoreVersion);
  const mv=useSyncExternalStore(subscribeLookMedia,lookMediaVersion),[media,setMedia]=useState<{images:number;bytes:number}|null>(null),[clearMedia,setClearMedia]=useState(false);
  useEffect(()=>{let live=true;void lookMediaUsage().then(u=>{if(live)setMedia(u);}).catch(()=>{if(live)setMedia(null);});return()=>{live=false;};},[mv,v]);
  const [index,setIndex]=useState<TaiHistoryIndex|null>(null),[record,setRecord]=useState<TaiTranscriptRecord|null>(null),[error,setError]=useState(''),[clear,setClear]=useState(false),[reviewOpen,setReviewOpen]=useState(false);
  useEffect(()=>{let live=true;void taiHistoryIndex().then(i=>{if(live)setIndex(i);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[v]);
  const act=async(f:()=>Promise<unknown>)=>{try{await f();setError('');}catch(e){setError(String(e));}};
  const selected=async(id:string)=>{const saved=await loadTaiTranscript(id);if(!saved)throw new Error('Transcript no longer retained');return saved;};
  const exportRecord=async(format:'md'|'json',saved:TaiTranscriptRecord|null=record)=>{if(!saved)await flush().catch(()=>undefined);downloadTaiTranscript(saved??(current?await current(session):taiTranscriptRecord(session)),format);};
  const target=record?.session??session;
  const exportChoice=<ExportButton label="Export conversation" formats={['markdown','json']} disabled={!target.turns.length} onExport={format=>exportRecord(format==='json'?'json':'md')} note="Retained text, delivery and diagnostics. No raw audio or captured images. Exporting never replays or reconnects."/>;
  return <section className="tai-history" aria-label="Locally retained TIA transcripts" data-tai-history>
    <header className="tai-history-heading"><strong>Conversations</strong><small>{index?.entries.length??'…'} retained locally</small></header>
    <button type="button" className="locai-pill" onClick={()=>{setRecord(null);setReviewOpen(true);}}>View current conversation</button>
    {!reviewOpen&&exportChoice}
    {error&&<p role="alert">{error}</p>}
    <ol className="tai-history-list" aria-label="Retained conversations">{index?.entries.map(e=><li key={e.id}>
      <button type="button" className="locai-pill tai-history-view" aria-label={`View ${e.title||'TIA session'}`} onClick={()=>void act(async()=>{setRecord(await selected(e.id));setReviewOpen(true);})}><strong>View · {e.title||'TIA session'}</strong><small>{TRANSPORT_LABEL[e.mode as TaiSessionMode]??e.mode} · {new Date(e.updatedAt).toLocaleString()}</small></button>
      <div className="tai-row-export tai-history-actions" role="group" aria-label={`Export ${e.title||'TIA session'}`}><ExportButton label="Export conversation" formats={['markdown','json']} onExport={async format=>exportRecord(format==='json'?'json':'md',await selected(e.id))} note="Saved conversation snapshot with its original evidence and provenance. No replay or connection."/></div>
    </li>)}</ol>
    {reviewOpen&&<TaiTranscriptSheet record={record} session={session} exportChoice={exportChoice} onClose={()=>setReviewOpen(false)} onDelete={record?()=>{if(window.confirm('Delete this local transcript? Financial records and provider originals are unchanged.'))void act(async()=>{await deleteTaiTranscripts([record.session.sessionId]);setRecord(null);setReviewOpen(false);});}:undefined}/>}
    <details className="taui-fold"><summary>Retention &amp; local storage</summary><p className="tai-fine">Existing IndexedDB text/event records only; no raw audio, cloud sync or automatic replay. Financial/Governor originals are unaffected.</p>
      {index&&<><CapabilitySwitch glyph="◫" label="Retain TIA text locally" blurb="Local text and session events" hint="No raw audio or cloud sync; existing retention limits apply." on={index.preferences.enabled} onToggle={enabled=>void act(()=>setTaiHistoryPreferences({enabled}))}/>
      <label>Keep sessions<select className="locai-select" aria-label="TIA retained session limit" value={index.preferences.maxSessions} onChange={e=>void act(()=>setTaiHistoryPreferences({maxSessions:Number(e.target.value) as 10|20|50}))}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Keep days<select className="locai-select" aria-label="TIA transcript retention days" value={index.preferences.maxAgeDays} onChange={e=>void act(()=>setTaiHistoryPreferences({maxAgeDays:Number(e.target.value) as 0|7|30|90}))}>{[7,30,90,0].map(n=><option value={n} key={n}>{n||'No age expiry'}</option>)}</select></label></>}
      <p className="tai-fine" data-tai-media-usage>Saved look images (only those you chose to save): {media?`${media.images} of ${LOOK_MEDIA_LIMITS.maxImages} · ${(media.bytes/1048576).toFixed(1)} of 128 MiB`:'Unknown'} · at most {LOOK_MEDIA_LIMITS.maxPerConversation} per conversation and 32 MiB each · they follow these session and day limits, and leave with their conversation.</p>
      {clearMedia?<div className="locai-pill-group"><button type="button" className="locai-pill danger" onClick={()=>void act(async()=>{await deleteLookImages('all');setClearMedia(false);})}>Confirm delete all saved images</button><button type="button" className="locai-pill" onClick={()=>setClearMedia(false)}>Cancel</button></div>:<button type="button" className="locai-pill danger" data-tai-media-clear disabled={!media?.images} onClick={()=>setClearMedia(true)}>Delete all saved images</button>}
      <p className="tai-fine">Default: 20 sessions / 30 days. 8 MB per complete record; 32 MB archive. Oversized/storage failures never claim a partial save. Local deletion cannot erase content already sent to a provider.</p><p className="tai-fine" role="status">{saveStatus||'No transcript checkpoint saved in this mount yet.'}</p>
      {clear?<div className="locai-pill-group"><button type="button" className="locai-pill danger" onClick={()=>void act(async()=>{await deleteTaiTranscripts(index?.entries.map(e=>e.id)??[],session.sessionId);setRecord(null);setClear(false);})}>Confirm clear local TIA history</button><button type="button" className="locai-pill" onClick={()=>setClear(false)}>Cancel</button></div>:<button type="button" className="locai-pill danger" disabled={!index?.entries.length} onClick={()=>setClear(true)}>Clear local TIA history</button>}
    </details>
  </section>;
}

/** Who answered, in plain words for Ty (no routing arrows or internal names). Empty when the turn does not say. */
function answeredByPhrase(t:TaiTurnV1):string{
  if(t.role!=='assistant')return '';
  const apple='Apple\u2019s on-device model';
  const cloud=t.route?.cloud;
  if(t.route?.answeredBy==='cloud'&&cloud?.state==='answered')return `answered by ${cloud.destination?CLOUD_DESTINATION_COPY[cloud.destination]:cloud.shortcut??'a cloud model'}`;
  if(t.source==='gemini-live')return `answered by ${t.model?.resolved??t.model?.requested??'Gemini Live'}`;
  if(t.source==='qwen-local'||t.route?.answeredBy==='qwen'||t.route?.answeredBy==='apple-then-qwen')return 'answered by Qwen';
  if(t.source==='qwen-apple')return `answered by Qwen and ${apple}`;
  if(t.source==='apple-intelligence'||t.route?.answeredBy==='apple')return `answered by ${apple}`;
  if(t.source==='macgpt')return 'answered by MacGPT';
  return '';
}
/** What happened to the reply, in plain words. */
function deliveryPhrase(t:TaiTurnV1):string{
  if(t.role!=='assistant')return '';
  return t.delivery==='interrupted'?(t.heardText?'cut off \u00b7 only the part heard is shown':'cut off \u00b7 nothing reported heard'):t.delivery==='cancelled'?'cancelled before it was spoken':t.delivery==='playing'?'speaking\u2026':t.delivery==='heard'?'spoken':t.delivery==='text-only'?'shown as text':'written, not yet spoken';
}
/** Timings and the routing record, kept out of the way behind a Disclosure. */
function timingLines(t:TaiTurnV1):string[]{
  if(t.role!=='assistant')return [];
  const lines=[routeChip(t.route)];
  if(t.source==='qwen-local'||t.source==='qwen-apple'||t.source==='apple-intelligence'||t.source==='macgpt'||t.route?.answeredBy==='cloud')lines.push(t.speechSource==='none'?'text only':speechLabel(t));
  if(t.stopLatencyMs!=null)lines.push(`stopped ${t.stopLatencyMs} ms after the request`);
  return lines.filter(Boolean);
}

/** The read-only transcript popover. Shared by the TAI conversation history and the Decision Lab turn log, so a turn can be
 *  opened in its conversation. `focusTurnId` marks the line that belongs to that telemetry turn (the reply's responseId).
 *  One header (the sheet's own), centred, turns as a conversation: Ty's on the right, TIA's on the left. */
export function TaiTranscriptSheet({record,session,exportChoice,onClose,onDelete,focusTurnId}:{record:TaiTranscriptRecord|null;session:TaiSessionV1;exportChoice?:ReactNode;onClose:()=>void;onDelete?:()=>void;focusTurnId?:string}) {
  const [inspect,setInspect]=useState<string|null>(null);
  const target=record?.session??session,reviewed=record?reviewTaiTranscript(record):session;
  return <HubSheet title="TIA transcript" subtitle={`${record?"Retained conversation":"Current conversation"} \u00b7 ${TRANSPORT_LABEL[target.mode]??target.mode} \u00b7 ${new Date(target.startedAt).toLocaleString()} \u00b7 read-only \u00b7 no connection or replay`} wide className="tai-transcript-sheet" onClose={onClose}><div className="tai-history-review" data-tai-export-session={target.sessionId}>
      {record&&<p className="tai-fine">Review only \u00b7 no live connection or automatic replay. {reviewed.error?.reason}</p>}
      {exportChoice&&<div className="tai-review-actions">{exportChoice}</div>}<ol className="tai-transcript" aria-label="Reviewed transcript">{transcriptLines(reviewed).map(l=>{const turn=reviewed.turns.find(t=>t.id===l.id);const here=!!focusTurnId&&(turn?.id===focusTurnId||(turn as {responseId?:string}|undefined)?.responseId===focusTurnId);
        const ty=l.who==='You',detail=turn?(ty?l.note:[answeredByPhrase(turn),deliveryPhrase(turn)].filter(Boolean).join(' \u00b7 ')):l.note,timings=turn?timingLines(turn):[];
        return <li key={l.id} className={`tai-turn ${ty?'tai-turn--ty':'tai-turn--tai'}`} data-speaker={ty?'ty':'tai'} aria-current={here?'true':undefined} data-focus-turn={here?'true':undefined}>
          <Surface as="div" level={ty?2:1} className="tai-turn-bubble"><strong className="tai-review-speaker">{l.label}</strong><span className="tai-turn-text">{l.text||'(Nothing reported heard)'}</span>{detail&&<small className="tai-turn-detail">{detail}</small>}
          {timings.length>0&&<Disclosure title="Timings" lazy className="tai-turn-timings">{timings.map((x,i)=><small key={i} className="tai-turn-detail">{x}</small>)}</Disclosure>}
          {turn?.role==='assistant'&&<SourcePills sources={turn.route?.webLookup?.sources} turnId={turn.responseId}/>}{turn?.role==='assistant'&&turn.generationReceipt?.image&&<button type="button" className="locai-pill tai-vision-turn" data-tai-vision-turn={turn.responseId} aria-haspopup="dialog" onClick={()=>setInspect(turn.responseId)}>\u25c9 View vision evidence</button>}</Surface>
        </li>;})}</ol>
      {inspect&&<TaiVisionInspect session={reviewed} responseId={inspect} onClose={()=>setInspect(null)}/>}
      <Disclosure title="Generated text, delivery and full provenance" lazy><pre>{JSON.stringify(record??taiTranscriptRecord(session),null,2)}</pre></Disclosure>
      {onDelete&&<button type="button" className="locai-pill danger" onClick={onDelete}>Delete this transcript</button>}
    </div></HubSheet>;
}
