import {StarReply} from './StarReply';
import {ExportButton} from './ExportButton';
import {DistillButton} from './DistillPlanModal';   // v6.9 s2 (Gate C)
import {HubSheet} from './HubMissionControlUI';
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode,type RefObject} from 'react';
import {taiHistoryIndex,subscribeTaiHistory,transcriptStoreVersion,loadTaiTranscript,annotateTaiHistory,deleteTaiTranscripts,reviewTaiTranscript,taiTranscriptRecord,type TaiHistoryIndex,type TaiTranscriptRecord} from '../utils/tai/transcriptStore';
import {downloadTaiTranscript} from '../utils/tai/transcriptExport';
import {transcriptLines,routeChip,speechLabel,CLOUD_DESTINATION_COPY,type TaiSessionV1,type TaiSessionMode,type TaiTurnV1} from '../utils/tai/sessionProtocol';
import {Surface,SurfaceHead,Disclosure,Button,IconButton,Field,Popover,DetailPill} from './ui';
import {ThoughtText} from './TaiThought';   // v6.8.8.11 s5 (Gate A): a kept reply's thinking
import {memoryList} from '../utils/tai/memory/client';
import {titleFromSummary,brainOfTurn} from '../utils/tai/conversationBrains';
import {TRANSPORT_LABEL} from '../utils/tai/host';
import {isLocalName} from '../utils/tai/brains/deepBrainNames';
import {TaiVisionInspect} from './TaiVisionEvidence';
import {SourcePills} from './tai/TaiConversation';
import {brainList,localBrainId,paidBrainId,APPLE_ID,PCC_ID,CLOUD_PRO_ID,GROK_ID,GEMINI_LIVE_ID,OPENAI_LIVE_ID} from '../utils/tai/brains/brainList';
import {paidModels,paidChoice} from '../utils/tai/brains/paidChoice';
import {LOCAL_MODEL_PROFILES,nameOf} from '../utils/tai/localModels';
import {BrainChips,brainHue,ALL_BRAINS} from './insights/BrainRows';
/** The label under a conversation's title: who answered (from its turns' records). v6.8.8.3 corrective G2: a hybrid
 *  conversation with no reply on record says "TIA", never the mode's "Qwen + Apple Intelligence". */
export const conversationLabel=(e:{brains?:string[];mode:string})=>e.brains?.length?e.brains.join(' and '):e.mode==='qwen-apple'?'TIA':TRANSPORT_LABEL[e.mode as TaiSessionMode]??e.mode;
/** v6.8.8.9 s9 (B1, B3): a conversation's brain name (conversationBrains.ts brainOfTurn, deepBrainNames.ts whoReadLabel) as
 *  the one list's brain id (brains/brainList.ts); null for a name no brain of the list carries ("A cloud model"). Pure. */
const FIXED_BRAIN_IDS:Readonly<Record<string,string>>={'Apple on device':APPLE_ID,'Apple on this Mac':APPLE_ID,'Private cloud':PCC_ID,'Cloud Pro':CLOUD_PRO_ID,'Grok Realtime':GROK_ID,'Gemini Live':GEMINI_LIVE_ID,'GPT Live':OPENAI_LIVE_ID};
export function brainIdOfName(name:string|null|undefined):string|null{
  if(!name)return null;
  const read=/^(.+) read it; LocAI did it$/.exec(name);if(read)return brainIdOfName(read[1]);
  if(FIXED_BRAIN_IDS[name])return FIXED_BRAIN_IDS[name]!;
  const local=LOCAL_MODEL_PROFILES.find(p=>nameOf(p)===name||p.label===name);if(local)return localBrainId(local.key);
  const paid=paidModels().find(m=>m.id===name||m.label===name);return paid?paidBrainId(paid.id):null;
}
/** The colour of a conversation's dot: the brain that answered most, in its own tint from the one list (v6.8.8.9 s9 B2:
 *  Gemma was Qwen's purple and every paid brain amber); a name no brain of the list carries keeps the plain cloud hue. */
export const conversationHue=(e:{brains?:string[]})=>{const b=e.brains?.[0]??'';if(!b)return 'unknown';const id=brainIdOfName(b),entry=id?brainList({counts:{[id]:1}}).find(x=>x.id===id):null;return entry?brainHue(entry):isLocalName(b)?'qwen':'cloud';};
/** Conversations per brain id (a conversation counts once for each brain that answered in it). Pure. */
export const conversationCounts=(entries:ReadonlyArray<{brains?:string[]}>)=>{const out:Record<string,number>={};for(const e of entries)for(const id of new Set((e.brains??[]).map(brainIdOfName).filter((x):x is string=>!!x)))out[id]=(out[id]??0)+1;return out;};
/** Conversations on the page at once; the rest open in the "Show all" popover (the page itself never grows). */
export const CONVERSATIONS_SHOWN=5;
type Entry=TaiHistoryIndex['entries'][number];
const whenOf=(at:number,now=Date.now())=>{const d=new Date(at),today=new Date(now).toDateString()===d.toDateString();return today?`Today ${d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}`:d.toLocaleDateString(undefined,{month:'short',day:'numeric'});};
/** From this page width a conversation is read beside the list and the ledger (v6.8.8.11 Gate Z.0); under it, in the sheet over the page. */
export const TRANSCRIPT_BESIDE_PX=1180;
/** Is the page this stands in at least `min` wide? The page's own width, so a pinned rail counts. False where nothing is laid out. */
function usePageAtLeast(ref:RefObject<HTMLElement|null>,min:number):boolean{
  const [wide,setWide]=useState(false);
  useEffect(()=>{const page=ref.current?.closest<HTMLElement>('.tai-workspace');if(!page||typeof ResizeObserver==='undefined')return;
    const read=()=>setWide(page.clientWidth>=min);read();const o=new ResizeObserver(read);o.observe(page);return()=>o.disconnect();},[ref,min]);
  return wide;
}
/** TIA › Activity › Conversations (v6.8.8.3 corrective G2, to the locked reference): compact rows, each with a dot in the
 *  colour of the brain that answered, the title Apple's model gave it (the noticer's episode; before it exists, the first
 *  thing Ty said), the time, a one-line gist, and three labelled pills, Open · Export · Delete. The five most recent show;
 *  "Show all" opens every conversation in a scrollable popover with the same rows and its own search. What is kept, and
 *  for how long, is in Abilities (TaiKeepSettings).
 *  v6.8.8.11 Gate Z.0: on a wide page the conversation he opens is read in its own column beside the ledger; the newest one stands
 *  there from the start, and Close puts the column away until he opens another. */
export function TaiTranscriptHistory({session,flush,current}:{session:TaiSessionV1;saveStatus?:string;flush:()=>Promise<void>;current?:(s:TaiSessionV1)=>Promise<TaiTranscriptRecord>}) {
  const v=useSyncExternalStore(subscribeTaiHistory,transcriptStoreVersion);
  const [index,setIndex]=useState<TaiHistoryIndex|null>(null),[record,setRecord]=useState<TaiTranscriptRecord|null>(null),[error,setError]=useState(''),[reviewOpen,setReviewOpen]=useState(false);
  const [query,setQuery]=useState(''),[deleting,setDeleting]=useState<string|null>(null),[all,setAll]=useState(false);
  const root=useRef<HTMLDivElement|null>(null),beside=usePageAtLeast(root,TRANSCRIPT_BESIDE_PX),[closed,setClosed]=useState(false);
  const [pick,setPick]=useState<string>(ALL_BRAINS);   // v6.8.8.9 s9 (B1): the brain picked with the chips
  useEffect(()=>{let live=true;void taiHistoryIndex().then(i=>{if(live)setIndex(i);}).catch(e=>{if(live)setError(String(e));});return()=>{live=false;};},[v]);
  // Titles and gists: the episode the noticer wrote for a conversation names it (its subject; an older one, its summary's
  // first sentence) and says what it was (the summary's first sentence).
  useEffect(()=>{let live=true;void memoryList({limit:500}).then(async list=>{
    const titles:Record<string,string>={},gists:Record<string,string>={};
    for(const m of list){if(m.kind!=='episode')continue;const ref=m.sourceRefs.find(r=>r.startsWith('transcript:'));if(!ref)continue;const id=ref.slice('transcript:'.length);titles[id]=(m.subject&&m.subject.trim())||titleFromSummary(m.text);gists[id]=titleFromSummary(m.text,140);}
    if(live)await annotateTaiHistory(titles,gists);
  }).catch(()=>undefined);return()=>{live=false;};},[v]);
  const act=async(f:()=>Promise<unknown>)=>{try{await f();setError('');}catch(e){setError(String(e));}};
  const selected=async(id:string)=>{const saved=await loadTaiTranscript(id);if(!saved)throw new Error('Transcript no longer retained');return saved;};
  const exportRecord=async(format:'md'|'json',saved:TaiTranscriptRecord|null=record)=>{if(!saved)await flush().catch(()=>undefined);downloadTaiTranscript(saved??(current?await current(session):taiTranscriptRecord(session)),format);};
  const target=record?.session??session;
  const exportChoice=<ExportButton label="Export conversation" formats={['json','markdown']} disabled={!target.turns.length} onExport={format=>exportRecord(format==='json'?'json':'md')} note="Retained text, delivery and diagnostics. No raw audio or captured images. Exporting never replays or reconnects."/>;
  const newest=index?.entries[0]?.id??null,shownId=record?.session.sessionId??null;
  // Beside the ledger something is open to read: the newest, until he opens another or closes the column.
  useEffect(()=>{if(!beside||closed||reviewOpen||shownId||!newest)return;let live=true;void loadTaiTranscript(newest).then(x=>{if(live&&x)setRecord(x);}).catch(()=>undefined);return()=>{live=false;};},[beside,closed,reviewOpen,shownId,newest]);
  const openOne=async(id:string)=>{setRecord(await selected(id));setClosed(false);setReviewOpen(true);};
  const removeOpen=record?()=>{if(window.confirm('Delete this local transcript? Financial records and provider originals are unchanged.'))void act(async()=>{await deleteTaiTranscripts([record.session.sessionId]);setRecord(null);setReviewOpen(false);});}:undefined;
  const titleOf=(e:Entry)=>e.summaryTitle||e.title||'TIA conversation';
  const kept=index?.entries??[];
  // v6.8.8.9 s9 (B1): every brain of the one list, with the conversations it answered in; picking one shows only those.
  const brains=brainList({counts:conversationCounts(kept),paidChosen:paidChoice()?.model??null});
  const entries=pick===ALL_BRAINS||!brains.some(b=>b.id===pick)?kept:kept.filter(e=>(e.brains??[]).some(n=>brainIdOfName(n)===pick));
  const words=query.trim().toLowerCase();
  const matching=entries.filter(e=>!words||`${titleOf(e)} ${e.title} ${e.summaryGist??''}`.toLowerCase().includes(words));
  /* v6.8.8.14 s2 (Gate 0.3): the whole row opens its conversation, by a press anywhere on it or by Enter or Space on the row itself. Its buttons keep
     their own work, and words he is marking are left alone. */
  const opens=(id:string)=>({tabIndex:0,
    onClick:()=>{if(typeof window!=='undefined'&&window.getSelection?.()?.toString())return;void act(()=>openOne(id));},
    onKeyDown:(k:React.KeyboardEvent<HTMLElement>)=>{if(k.target!==k.currentTarget||(k.key!=='Enter'&&k.key!==' '))return;k.preventDefault();void act(()=>openOne(id));}});
  const only=(f:()=>void)=>(k:React.MouseEvent)=>{k.stopPropagation();f();};
  const row=(e:Entry)=>{const title=titleOf(e);return <li key={e.id} {...opens(e.id)} className="tai-history-row" aria-current={beside&&!closed&&shownId===e.id?'true':undefined} data-tai-history-row={e.id} data-titled={e.summaryTitle?'apple':'first-words'}>
    <div className="tai-history-line"><span className="ui-dot" data-hue={conversationHue(e)} aria-hidden="true"/><strong className="tai-history-title">{title}</strong><time className="tai-history-when" dateTime={new Date(e.updatedAt).toISOString()}>{whenOf(e.updatedAt)}</time></div>
    <p className="tai-history-gist"><span data-tai-history-brains>{conversationLabel(e)}</span>{e.summaryGist?` · ${e.summaryGist}`:''}</p>
    <div className="tai-history-actions" role="group" aria-label={`Actions for ${title}`} onClick={k=>k.stopPropagation()}>
      {deleting===e.id
        ?<><span className="tai-fine">Delete this conversation?</span><Button variant="danger" size="sm" onClick={only(()=>void act(async()=>{await deleteTaiTranscripts([e.id]);setDeleting(null);if(e.id===shownId){setRecord(null);setReviewOpen(false);}/* what he deleted does not stay on screen */}))}>Delete</Button><Button variant="quiet" size="sm" onClick={only(()=>setDeleting(null))}>Keep</Button></>
        :<><Button variant="primary" size="sm" aria-label={`Open ${title}`} onClick={only(()=>void act(()=>openOne(e.id)))} data-tai-history-open>Open</Button>
          <Button variant="secondary" size="sm" aria-label={`Export ${title}`} onClick={only(()=>void act(async()=>exportRecord('json',await selected(e.id))))} data-tai-history-export>Export</Button>
          <Button variant="danger" size="sm" aria-label={`Delete ${title}`} onClick={only(()=>setDeleting(e.id))} data-tai-history-delete>Delete</Button></>}
    </div>
  </li>;};
  return <div className="tai-history-columns" ref={root}><Surface className="tai-history" aria-label="Conversations" data-tai-history>
    <SurfaceHead title="Conversations" actions={<><span className="tai-chip is-passive" data-tai-history-count>{index?`${kept.length} kept`:'Loading…'}</span><Button variant="quiet" size="sm" onClick={()=>{setRecord(null);setClosed(false);setReviewOpen(true);}} data-tai-history-current>Current</Button></>}/>
    {kept.length>0&&<BrainChips brains={brains} value={pick} onChange={setPick} label="Who answered" total={kept.length}/>}
    {error&&<p role="alert" className="ui-alert">{error}</p>}
    <ol className="tai-history-list" aria-label="Recent conversations">{entries.slice(0,CONVERSATIONS_SHOWN).map(row)}</ol>
    {index&&!kept.length&&<p className="tai-fine">No conversation is kept yet.</p>}
    {kept.length>0&&!entries.length&&<p className="tai-fine" data-tai-history-none-picked>No kept conversation was answered by this brain.</p>}
    {entries.length>CONVERSATIONS_SHOWN&&<Button variant="secondary" size="sm" className="tai-history-all" onClick={()=>setAll(true)} data-tai-history-show-all>Show all {entries.length}</Button>}
    {all&&<Popover title="All conversations" meta={`${entries.length} kept`} label="All conversations" onClose={()=>{setAll(false);setQuery('');}} data-tai-history-popover>
      <Field width="full" type="search" aria-label="Search all conversations" placeholder="Search all conversations" value={query} onChange={e=>setQuery(e.target.value)} data-tai-history-search/>
      <ol className="tai-history-list" aria-label="Retained conversations">{matching.map(row)}</ol>
      {!matching.length&&<p className="tai-fine">No conversation matches.</p>}
    </Popover>}
    {reviewOpen&&!beside&&<TaiTranscriptSheet record={record} session={session} exportChoice={exportChoice} onClose={()=>setReviewOpen(false)} onDelete={removeOpen}/>}
  </Surface>
  {beside&&!closed&&(record||reviewOpen)&&<Surface as="aside" className="tai-history-reader" aria-label="Conversation" data-tai-history-reader={shownId??'current'}>
    <SurfaceHead title={kept.find(e=>e.id===shownId)?titleOf(kept.find(e=>e.id===shownId)!):record?'TIA conversation':'Current conversation'} actions={<IconButton icon="close" label="Close the conversation" onClick={()=>{setClosed(true);setReviewOpen(false);setRecord(null);}}/>}/>
    <TaiTranscriptReview record={record} session={session} exportChoice={exportChoice} onDelete={removeOpen}/>
  </Surface>}</div>;
}

/** Who answered, in plain words for Ty (no routing arrows or internal names). Empty when the turn does not say. */
function answeredByPhrase(t:TaiTurnV1):string{
  if(t.role!=='assistant')return '';
  const apple='Apple\u2019s on-device model';
  const cloud=t.route?.cloud;
  if(t.route?.answeredBy==='cloud'&&cloud?.state==='answered')return `answered by ${cloud.destination?CLOUD_DESTINATION_COPY[cloud.destination]:cloud.shortcut??'a cloud model'}`;
  if(t.source==='gemini-live')return `answered by ${t.model?.resolved??t.model?.requested??'Gemini Live'}`;
  if(t.source==='openai-live')return `answered by ${t.model?.resolved??t.model?.requested??'GPT Live'}`;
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
export function TaiTranscriptSheet({onClose,...review}:TranscriptReviewProps&{onClose:()=>void}) {
  const target=review.record?.session??review.session;
  return <HubSheet title="TIA transcript" subtitle={`${review.record?"Retained conversation":"Current conversation"} \u00b7 ${TRANSPORT_LABEL[target.mode]??target.mode} \u00b7 ${new Date(target.startedAt).toLocaleString()} \u00b7 read-only \u00b7 no connection or replay`} wide className="tai-transcript-sheet" onClose={onClose}><TaiTranscriptReview {...review}/></HubSheet>;
}
const conversationTitle=(turns:readonly TaiTurnV1[])=>{const first=turns.flatMap(t=>t.role==='user'&&t.text.trim()?[t.text.trim().split('\n')[0]!]:[])[0]??'';return first?first.length>60?`${first.slice(0,57).trimEnd()}…`:first:'TIA conversation';};
type TranscriptReviewProps={record:TaiTranscriptRecord|null;session:TaiSessionV1;exportChoice?:ReactNode;onDelete?:()=>void;focusTurnId?:string};
/** The conversation itself, read-only: in the sheet, or in its own column on a wide Activity page. */
export function TaiTranscriptReview({record,session,exportChoice,onDelete,focusTurnId}:TranscriptReviewProps) {
  const [inspect,setInspect]=useState<string|null>(null);
  const target=record?.session??session,reviewed=record?reviewTaiTranscript(record):session;
  return <div className="tai-history-review" data-tai-export-session={target.sessionId}>
      {record&&<p className="tai-fine">Review only · no live connection or automatic replay. {reviewed.error?.reason}</p>}
      <div className="tai-review-actions"><DistillButton kind="tia" id={target.sessionId} disabled={!target.turns.length} now={paidChoice()?.model} source={()=>({kind:'tia',id:target.sessionId,title:conversationTitle(target.turns),session:target})}/>{exportChoice}</div><ol className="tai-transcript" aria-label="Reviewed transcript">{transcriptLines(reviewed).map(l=>{const turn=reviewed.turns.find(t=>t.id===l.id);const here=!!focusTurnId&&(turn?.id===focusTurnId||(turn as {responseId?:string}|undefined)?.responseId===focusTurnId);
        const ty=l.who==='You',detail=turn?(ty?l.note:[answeredByPhrase(turn),deliveryPhrase(turn)].filter(Boolean).join(' \u00b7 ')):l.note,timings=turn?timingLines(turn):[];
        return <li key={l.id} className={`tai-turn ${ty?'tai-turn--ty':'tai-turn--tai'}`} data-speaker={ty?'ty':'tai'} aria-current={here?'true':undefined} data-focus-turn={here?'true':undefined}>
          <Surface as="div" level={ty?2:1} className="tai-turn-bubble"><strong className="tai-review-speaker">{l.label}</strong><span className="tai-turn-text">{l.text||'(Nothing reported heard)'}</span>{detail&&<small className="tai-turn-detail">{detail}</small>}
          {timings.length>0&&<Disclosure title="Diagnostics · timings" lazy className="tai-turn-timings">{timings.map((x,i)=><small key={i} className="tai-turn-detail">{x}</small>)}</Disclosure>}
          {turn?.role==='assistant'&&turn.thoughtText?.trim()&&<DetailPill title="Thought" hint={`${turn.thoughtText.trim().split(/\s+/).length} words`} className="tai-thought" data-tai-thought={turn.responseId}><ThoughtText text={turn.thoughtText.trim()}/></DetailPill>}{turn?.role==='assistant'&&<StarReply session={reviewed} turnId={turn.id}/>}{turn?.role==='assistant'&&<SourcePills sources={turn.route?.webLookup?.sources} turnId={turn.responseId}/>}{turn?.role==='assistant'&&turn.generationReceipt?.image&&<button type="button" className="locai-pill tai-vision-turn" data-tai-vision-turn={turn.responseId} aria-haspopup="dialog" onClick={()=>setInspect(turn.responseId)}>\u25c9 View vision evidence</button>}</Surface>
        </li>;})}</ol>
      {inspect&&<TaiVisionInspect session={reviewed} responseId={inspect} onClose={()=>setInspect(null)}/>}
      <Disclosure title="Diagnostics · generated text, delivery and full provenance" lazy><pre>{JSON.stringify(record??taiTranscriptRecord(session),null,2)}</pre></Disclosure>
      {onDelete&&<button type="button" className="locai-pill danger" onClick={onDelete}>Delete this transcript</button>}
    </div>;
}
