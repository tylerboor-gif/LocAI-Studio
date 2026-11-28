import {ExportButton} from './ExportButton';
import {HubSheet} from './HubMissionControlUI';
import {useEffect,useState,useSyncExternalStore,type ReactNode} from 'react';
import {taiHistoryIndex,subscribeTaiHistory,transcriptStoreVersion,loadTaiTranscript,annotateTaiHistory,deleteTaiTranscripts,reviewTaiTranscript,taiTranscriptRecord,type TaiHistoryIndex,type TaiTranscriptRecord} from '../utils/tai/transcriptStore';
import {downloadTaiTranscript} from '../utils/tai/transcriptExport';
import {transcriptLines,routeChip,speechLabel,CLOUD_DESTINATION_COPY,type TaiSessionV1,type TaiSessionMode,type TaiTurnV1} from '../utils/tai/sessionProtocol';
import {Surface,SurfaceHead,Disclosure,Button,ButtonRow,Field} from './ui';
import {memoryList} from '../utils/tai/memory/client';
import {titleFromSummary,brainOfTurn} from '../utils/tai/conversationBrains';
import {TRANSPORT_LABEL} from '../utils/tai/host';
import {TaiVisionInspect} from './TaiVisionEvidence';
import {SourcePills} from './tai/TaiConversation';
/** The label under a conversation's title: who answered (from its turns' records), else the session's own name. */
export const conversationLabel=(e:{brains?:string[];mode:string})=>e.brains?.length?e.brains.join(' and '):TRANSPORT_LABEL[e.mode as TaiSessionMode]??e.mode;
/** Rows on screen at once: a page, never a long scrolling list. */
export const CONVERSATIONS_SHOWN=8;
/** TIA › Activity › Conversations (v6.8.8.3 Gate C): one row each, with the title Apple's model gave the finished
 *  conversation (the noticer's episode; before it exists, the first thing Ty said), who answered, and its actions (Open,
 *  Export, Delete) on hover or focus. Selection is review-only; the store, retention and download engines are unchanged.
 *  What is kept, and for how long, is in "What TIA keeps" (TaiKeepSettings). */
export function TaiTranscriptHistory({session,flush,current}:{session:TaiSessionV1;saveStatus?:string;flush:()=>Promise<void>;current?:(s:TaiSessionV1)=>Promise<TaiTranscriptRecord>}) {
  const v=useSyncExternalStore(subscribeTaiHistory,transcriptStoreVersion);
  const [index,setIndex]=useState<TaiHistoryIndex|null>(null),[record,setRecord]=useState<TaiTranscriptRecord|null>(null),[error,setError]=useState(''),[reviewOpen,setReviewOpen]=useState(false);
  const [query,setQuery]=useState(''),[page,setPage]=useState(0),[deleting,setDeleting]=useState<string|null>(null);
  useEffect(()=>{let live=true;void taiHistoryIndex().then(i=>{if(live)setIndex(i);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[v]);
  // Titles: the episode the noticer wrote for a conversation names it (its subject; an older one, its summary's first sentence).
  useEffect(()=>{let live=true;void memoryList({limit:500}).then(async list=>{
    const titles:Record<string,string>={};
    for(const m of list){if(m.kind!=='episode')continue;const ref=m.sourceRefs.find(r=>r.startsWith('transcript:'));if(ref)titles[ref.slice('transcript:'.length)]=(m.subject&&m.subject.trim())||titleFromSummary(m.text);}
    if(live)await annotateTaiHistory(titles);
  }).catch(()=>undefined);return()=>{live=false;};},[v]);
  const act=async(f:()=>Promise<unknown>)=>{try{await f();setError('');}catch(e){setError(String(e));}};
  const selected=async(id:string)=>{const saved=await loadTaiTranscript(id);if(!saved)throw new Error('Transcript no longer retained');return saved;};
  const exportRecord=async(format:'md'|'json',saved:TaiTranscriptRecord|null=record)=>{if(!saved)await flush().catch(()=>undefined);downloadTaiTranscript(saved??(current?await current(session):taiTranscriptRecord(session)),format);};
  const target=record?.session??session;
  const exportChoice=<ExportButton label="Export conversation" formats={['markdown','json']} disabled={!target.turns.length} onExport={format=>exportRecord(format==='json'?'json':'md')} note="Retained text, delivery and diagnostics. No raw audio or captured images. Exporting never replays or reconnects."/>;
  const titleOf=(e:TaiHistoryIndex['entries'][number])=>e.summaryTitle||e.title||'TIA conversation';
  const words=query.trim().toLowerCase();
  const rows=(index?.entries??[]).filter(e=>!words||`${titleOf(e)} ${e.title}`.toLowerCase().includes(words));
  const pages=Math.max(1,Math.ceil(rows.length/CONVERSATIONS_SHOWN)),at=Math.min(page,pages-1),shown=rows.slice(at*CONVERSATIONS_SHOWN,at*CONVERSATIONS_SHOWN+CONVERSATIONS_SHOWN);
  useEffect(()=>{setPage(0);},[words]);
  return <Surface className="tai-history" aria-label="Conversations" data-tai-history>
    <SurfaceHead title="Conversations" help="What you and TIA said, kept in this browser. Open one to read it." actions={<><span className="tai-chip is-passive" data-tai-history-count>{index?`${index.entries.length} kept`:'Loading…'}</span><Button variant="quiet" size="sm" onClick={()=>{setRecord(null);setReviewOpen(true);}} data-tai-history-current>Current conversation</Button></>}/>
    <Field width="md" type="search" aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={e=>setQuery(e.target.value)} data-tai-history-search/>
    {error&&<p role="alert" className="ui-alert">{error}</p>}
    <ol className="tai-history-list" aria-label="Retained conversations">{shown.map(e=>{const title=titleOf(e);return <li key={e.id} className="tai-history-row" data-tai-history-row={e.id} data-titled={e.summaryTitle?'apple':'first-words'}>
      <button type="button" className="tai-history-open" aria-label={`Open ${title}`} onClick={()=>void act(async()=>{setRecord(await selected(e.id));setReviewOpen(true);})}>
        <strong className="tai-history-title">{title}</strong>
        <small className="tai-history-meta" data-tai-history-brains>{conversationLabel(e)} · {new Date(e.updatedAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})}, {new Date(e.updatedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</small>
      </button>
      <div className="tai-history-actions" role="group" aria-label={`Actions for ${title}`}>
        {deleting===e.id
          ?<><Button variant="danger" size="sm" onClick={()=>void act(async()=>{await deleteTaiTranscripts([e.id]);setDeleting(null);})}>Delete</Button><Button variant="quiet" size="sm" onClick={()=>setDeleting(null)}>Keep</Button></>
          :<><ExportButton compact label="Export" formats={['markdown','json']} onExport={async format=>exportRecord(format==='json'?'json':'md',await selected(e.id))} note="The saved conversation with its evidence and provenance. No replay or connection."/>
            <Button variant="quiet" size="sm" onClick={()=>setDeleting(e.id)} aria-label={`Delete ${title}`}>Delete</Button></>}
      </div>
    </li>;})}</ol>
    {index&&!rows.length&&<p className="tai-fine">{index.entries.length?'No conversation matches.':'No conversation is kept yet.'}</p>}
    {pages>1&&<ButtonRow className="tai-history-pager" data-tai-history-pager><Button variant="quiet" size="sm" disabled={at<=0} onClick={()=>setPage(at-1)}>Newer</Button><span className="tai-fine">{at+1} of {pages}</span><Button variant="quiet" size="sm" disabled={at>=pages-1} onClick={()=>setPage(at+1)}>Older</Button></ButtonRow>}
    {reviewOpen&&<TaiTranscriptSheet record={record} session={session} exportChoice={exportChoice} onClose={()=>setReviewOpen(false)} onDelete={record?()=>{if(window.confirm('Delete this local transcript? Financial records and provider originals are unchanged.'))void act(async()=>{await deleteTaiTranscripts([record.session.sessionId]);setRecord(null);setReviewOpen(false);});}:undefined}/>}
  </Surface>;
}

/** Who answered, in plain words for Ty (no routing arrows or internal names). Empty when the turn does not say. */
function answeredByPhrase(t:TaiTurnV1):string{
  if(t.role!=='assistant')return '';
  const apple='Apple\u2019s on-device model';
  const cloud=t.route?.cloud;
  if(t.route?.answeredBy==='cloud'&&cloud?.state==='answered')return `answered by ${cloud.destination?CLOUD_DESTINATION_COPY[cloud.destination]:cloud.shortcut??'a cloud model'}`;
  if(t.source==='gemini-live')return `answered by ${t.model?.resolved??t.model?.requested??'Gemini Live'}`;
  // v6.8.8.3 Gate C: the deep seat by the brain that sat in it (never "Qwen" on a private-cloud turn).
  if(t.route?.answeredBy==='qwen'||t.route?.answeredBy==='apple-then-qwen'){const b=brainOfTurn(t);return b?`answered by ${b==='Private cloud'?'Apple\u2019s private cloud':b==='Apple on device'?apple:b}`:'';}
  if(t.source==='qwen-local')return 'answered by Qwen';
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
