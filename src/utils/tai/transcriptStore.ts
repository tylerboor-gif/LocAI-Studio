/** TAI text records in LocAI's existing strict IndexedDB KV substrate. No new database, audio or money authority. */
import {conversationBrains} from './conversationBrains';
import { conversationSpendBlock } from './brains/paidSpend';   // v6.8.8.7 s4 (P9): a paid conversation's spend, never "$0, local"
import type { IdbValue } from '../idb';
import { taiStoreGetStrict as idbGetStrict, taiStoreAtomicUpdate as idbAtomicUpdate } from './macStore';   // v6.8.7.3 D3: on the Mac once imported
import type { TaiSessionV1, TaiSessionEvent, TaiTurnV1 } from './sessionProtocol';
import { projectEvidence, type SessionEvidence, type TaiSessionEvidenceV1 } from './sessionEvidence';
import { LOOK_MEDIA_INDEX, decodeLookMediaIndex, pruneLookMedia, saveLookImage, notifyLookMediaChanged, type LookMediaSaveRequest } from './lookMedia';
const INDEX='tai:transcripts:index:v1',key=(id:string)=>`tai:transcript:${id}`;
const MAX_RECORD_BYTES=8*1024*1024,MAX_ARCHIVE_BYTES=32*1024*1024;
export interface TaiHistoryPreferences { enabled:boolean;maxSessions:10|20|50;maxAgeDays:0|7|30|90 }
export interface TaiHistoryEntry { id:string;title:string;mode:string;startedAt:number;updatedAt:number;bytes:number;state:string;
  /** v6.8.8.3 Gate C: who answered, from the turns' own records (conversationBrains.ts). Absent on entries saved before. */
  brains?:string[];
  /** v6.8.8.3 Gate C: the title Apple's model gave the finished conversation (the noticer's episode), kept with it. */
  summaryTitle?:string;
  /** v6.8.8.3 corrective G2: one line of what the conversation was, from the same episode's summary. */
  summaryGist?:string;
  /** v6.8.8.8 s1 (B1): a conversation of the conversation replay (its session's mark); never carried into his next one. */
  replay?:true }
export interface TaiHistoryIndex { version:1;preferences:TaiHistoryPreferences;entries:TaiHistoryEntry[];deletedIds:string[] }
/** v6.8.5.1 #65 — `evidence` is optional and versioned on its own: records retained before it load unchanged. */
export interface TaiTranscriptRecord { version:1;retainedAt:number;session:TaiSessionV1;rawAudioPersisted:false;evidence?:TaiSessionEvidenceV1;
  /** v6.8.7.4 D3: each turn's source restrictions (sourcePolicy.ts) are kept with it, so a conversation carried into the next
   *  one (memory/thread.ts) carries them too. Absent on records saved before: their restrictions are unknown. */
  restrictionsKept?:true }
const initial=():TaiHistoryIndex=>({version:1,preferences:{enabled:true,maxSessions:20,maxAgeDays:30},entries:[],deletedIds:[]});
const listeners=new Set<()=>void>();let version=0;
const changed=()=>{version++;for(const f of listeners)f();};
export const transcriptStoreVersion=()=>version;
export const subscribeTaiHistory=(f:()=>void)=>{listeners.add(f);return()=>{listeners.delete(f);};};
const validId=(id:string)=>typeof id==='string'&&/^[a-zA-Z0-9:_-]{1,200}$/.test(id);
function decode(raw:unknown):TaiHistoryIndex {
  if(raw===undefined)return initial();
  if(typeof raw!=='string')throw new Error('Unsupported TAI transcript index; existing records were preserved');
  const v=JSON.parse(raw);
  if(v.version!==1||!Array.isArray(v.entries)||!Array.isArray(v.deletedIds)||!v.preferences||typeof v.preferences.enabled!=='boolean'
    ||![10,20,50].includes(v.preferences.maxSessions)||![0,7,30,90].includes(v.preferences.maxAgeDays)
    ||v.entries.some((e:TaiHistoryEntry)=>!validId(e.id)||!Number.isFinite(e.bytes)||e.bytes<0||!Number.isFinite(e.updatedAt)))
    throw new Error('Invalid TAI transcript index; no replacement or deletion performed');
  return v;
}
/** v6.8.5.2 — retained look images follow the same conversations, in the same transaction. An unreadable media index is
 *  left untouched (and never blocks a transcript write). Returns whether any image was removed. */
function pruneMedia(raw:IdbValue|undefined,index:TaiHistoryIndex,at:number,writes:Record<string,IdbValue|null>):boolean {
  let media;try{media=decodeLookMediaIndex(raw);}catch{return false;}
  const before=media.entries.length;pruneLookMedia(media,index,at,writes);
  if(media.entries.length===before&&raw!==undefined)return false;
  if(raw!==undefined||media.tombstones.length)writes[LOOK_MEDIA_INDEX]=JSON.stringify(media);
  return media.entries.length!==before;
}
/** Save one look's exact approved bytes with its conversation (owner opt-in). See lookMedia.ts for the policy. */
export const saveTaiLookImage=(req:LookMediaSaveRequest,at=Date.now())=>saveLookImage(req,INDEX,decode,at);
function prune(index:TaiHistoryIndex,at:number,writes:Record<string,IdbValue|null>) {
  index.entries.sort((a,b)=>b.updatedAt-a.updatedAt);let total=0;
  index.entries=index.entries.filter((e,i)=>{
    const keep=i<index.preferences.maxSessions&&(!index.preferences.maxAgeDays||e.updatedAt>=at-index.preferences.maxAgeDays*86400000)&&total+e.bytes<=MAX_ARCHIVE_BYTES;
    if(keep)total+=e.bytes;else writes[key(e.id)]=null;return keep;
  });
}
/** Explicit projection. Future adapter audio/secret/opaque handle fields cannot enter the archive accidentally. */
export function taiTranscriptRecord(s:TaiSessionV1,at=Date.now(),evidence?:TaiSessionEvidenceV1):TaiTranscriptRecord {
  if(!validId(s.sessionId))throw new Error('Invalid TAI session identity');
  const marks=(t:TaiTurnV1)=>({...(t.restrictedSources?.length?{restrictedSources:[...t.restrictedSources]}:{}),...(t.paidSources?.length?{paidSources:[...t.paidSources]}:{}),...(t.mailDerived?{mailDerived:true as const}:{})});   // v6.8.8.7 s3 (L2): the paid brain's sources are kept too
  const turns:TaiTurnV1[]=s.turns.map(t=>t.role==='user'?{...marks(t),
    id:t.id,role:'user',source:t.source,recognizedOn:t.recognizedOn,text:t.text,status:t.status,startedAt:t.startedAt,updatedAt:t.updatedAt,revisions:t.revisions,transcriptionReceipt:t.transcriptionReceipt,...(t.from?{from:t.from.slice(0,60)}:{}),
  }:{...marks(t),id:t.id,role:'assistant',responseId:t.responseId,source:t.source,model:t.model,speechSource:t.speechSource,generationReceipt:t.generationReceipt,
    generatedText:t.generatedText,
    // v6.8.8.11 s5 (Gate A). Cause: this list left her thinking out, so a kept conversation never had it to show. On this Mac only, as the rest.
    ...(t.thoughtText?.trim()?{thoughtText:t.thoughtText}:{}),heardText:t.heardText,heardMs:t.heardMs,delivery:t.delivery,heardBasis:t.heardBasis,startedAt:t.startedAt,updatedAt:t.updatedAt,
    playbackStartedAt:t.playbackStartedAt,stopLatencyMs:t.stopLatencyMs,...(t.endedBy?{endedBy:t.endedBy}:{}),...(t.route?{route:t.route}:{}),...(t.interruptions?{interruptions:t.interruptions}:{}),cancelledRemotely:t.cancelledRemotely,evidenceReceipts:t.evidenceReceipts,governorRecommendation:t.governorRecommendation});
  return structuredClone({version:1,retainedAt:at,rawAudioPersisted:false,restrictionsKept:true,session:{version:s.version,sessionId:s.sessionId,mode:s.mode,voice:s.voice,state:s.state,epoch:s.epoch,
    startedAt:s.startedAt,endedAt:s.endedAt,...(s.replay?{replay:true as const}:{}),inputFormat:s.inputFormat,outputFormat:s.outputFormat,turns,activeResponseId:s.activeResponseId,
    captureActive:s.captureActive,playbackResponseId:s.playbackResponseId,model:s.model,behaviorHash:s.behaviorHash,...(s.interruptionPolicy?{interruptionPolicy:s.interruptionPolicy}:{}),privacy:{...s.privacy,rawAudioPersisted:false},spend:conversationSpendBlock(s.sessionId,s.spend),
    error:s.error,...(s.voiceLost?{voiceLost:s.voiceLost}:{}),...(s.voiceSilences?.length?{voiceSilences:s.voiceSilences}:{}),...(s.localStart?{localStart:s.localStart}:{}),billing:s.billing,providerUsage:s.providerUsage,economicRequestId:s.economicRequestId},...(evidence?{evidence:projectEvidence(evidence)}:{})});
}
export async function taiHistoryIndex():Promise<TaiHistoryIndex>{return decode(await idbGetStrict(INDEX));}
export async function saveTaiTranscript(s:TaiSessionV1,at=Date.now(),evidence?:TaiSessionEvidenceV1) {
  if(!s.turns.length)return;
  const record=taiTranscriptRecord(s,at,evidence),encoded=JSON.stringify(record),bytes=new TextEncoder().encode(encoded).byteLength;
  if(bytes>MAX_RECORD_BYTES)throw new Error('TAI transcript exceeds the 8 MB record limit; current text is available for export, no partial save was claimed');
  let saved=false,media=false;
  await idbAtomicUpdate([INDEX,LOOK_MEDIA_INDEX],values=>{
    const index=decode(values[INDEX]);if(!index.preferences.enabled||index.deletedIds.includes(s.sessionId))return{};
    const first=s.turns.find(t=>t.role==='user');
    const was=index.entries.find(e=>e.id===s.sessionId),kept=was?.summaryTitle,gist=was?.summaryGist;
    const entry:TaiHistoryEntry={id:s.sessionId,title:first?.role==='user'?first.text.slice(0,96):'TIA conversation',mode:s.mode,startedAt:s.startedAt,updatedAt:at,bytes,state:s.state,brains:conversationBrains(s.turns),...(s.replay?{replay:true as const}:{}),...(kept?{summaryTitle:kept}:{}),...(gist?{summaryGist:gist}:{})};
    index.entries=[entry,...index.entries.filter(e=>e.id!==s.sessionId)];
    const writes:Record<string,IdbValue|null>={[key(s.sessionId)]:encoded};prune(index,at,writes);media=pruneMedia(values[LOOK_MEDIA_INDEX],index,at,writes);saved=index.entries.some(e=>e.id===s.sessionId);writes[INDEX]=JSON.stringify(index);return writes;
  });if(saved)changed();if(media)notifyLookMediaChanged();return saved;
}
/** v6.8.8.3 Gate C: keep the titles Apple's model gave finished conversations (id → title), and fill in who answered for
 *  entries saved before that was kept. Writes only when something changed. Never touches a transcript record. */
export async function annotateTaiHistory(titles:Readonly<Record<string,string>>,gists:Readonly<Record<string,string>>={}):Promise<boolean> {
  const index=await taiHistoryIndex();
  const need=index.entries.filter(e=>(titles[e.id]&&titles[e.id]!==e.summaryTitle)||(gists[e.id]&&gists[e.id].slice(0,200)!==e.summaryGist)||!e.brains);
  if(!need.length)return false;
  const brains:Record<string,string[]>={};
  for(const e of need.filter(e=>!e.brains)){try{const r=await loadTaiTranscript(e.id);if(r)brains[e.id]=conversationBrains(r.session.turns);}catch{/* an unreadable record keeps its mode label */}}
  let wrote=false;
  await idbAtomicUpdate([INDEX],values=>{const now=decode(values[INDEX]);
    for(const e of now.entries){const t=titles[e.id];if(t&&t!==e.summaryTitle){e.summaryTitle=t.slice(0,96);wrote=true;}
      const g=gists[e.id]?.slice(0,200);if(g&&g!==e.summaryGist){e.summaryGist=g;wrote=true;}
      if(!e.brains&&brains[e.id]){e.brains=brains[e.id];wrote=true;}}
    const writes:Record<string,IdbValue|null>={};if(wrote)writes[INDEX]=JSON.stringify(now);return writes;});
  if(wrote)changed();return wrote;
}
export async function loadTaiTranscript(id:string):Promise<TaiTranscriptRecord|null> {
  if(!validId(id))throw new Error('Invalid transcript identity');const raw=await idbGetStrict(key(id));if(raw===undefined)return null;
  if(typeof raw!=='string')throw new Error('Invalid transcript record');const r=JSON.parse(raw);
  if(r.version!==1||r.session?.sessionId!==id||!Array.isArray(r.session.turns)||r.rawAudioPersisted!==false)throw new Error('Unsupported transcript; original retained');
  return r;
}
export async function setTaiHistoryPreferences(change:Partial<TaiHistoryPreferences>,at=Date.now()) {
  if(Object.keys(change).some(k=>!['enabled','maxSessions','maxAgeDays'].includes(k))||change.enabled!==undefined&&typeof change.enabled!=='boolean'
    ||change.maxSessions!==undefined&&![10,20,50].includes(change.maxSessions)||change.maxAgeDays!==undefined&&![0,7,30,90].includes(change.maxAgeDays))throw new Error('Invalid retention preferences');
  let media=false;
  await idbAtomicUpdate([INDEX,LOOK_MEDIA_INDEX],values=>{const index=decode(values[INDEX]);index.preferences={...index.preferences,...change};const writes:Record<string,IdbValue|null>={};prune(index,at,writes);media=pruneMedia(values[LOOK_MEDIA_INDEX],index,at,writes);writes[INDEX]=JSON.stringify(index);return writes;});changed();if(media)notifyLookMediaChanged();
}
export async function deleteTaiTranscripts(ids:string[],currentSessionId?:string) {
  if(ids.some(id=>!validId(id))||currentSessionId&&!validId(currentSessionId))throw new Error('Invalid transcript deletion scope');
  let media=false;
  await idbAtomicUpdate([INDEX,LOOK_MEDIA_INDEX],values=>{const index=decode(values[INDEX]),remove=new Set(ids),writes:Record<string,IdbValue|null>={};
    for(const id of remove)writes[key(id)]=null;
    index.entries=index.entries.filter(e=>!remove.has(e.id));index.deletedIds=[...new Set([...index.deletedIds,...ids,...(currentSessionId?[currentSessionId]:[])])].slice(-500);
    media=pruneMedia(values[LOOK_MEDIA_INDEX],index,Date.now(),writes);   // deleting a conversation removes its images
    writes[INDEX]=JSON.stringify(index);return writes;
  });changed();if(media)notifyLookMediaChanged();
  // v6.8.8.9 s8 (T7): whoever keeps something of a conversation elsewhere is told it was deleted (the host: its teaching examples).
  for(const f of [...deletedListeners]){try{f(ids);}catch{/* a listener never breaks a deletion */}}
}
const deletedListeners=new Set<(ids:readonly string[])=>void>();
/** T7: told the ids of conversations deleted here. Returns the unsubscribe. */
export const onTaiTranscriptsDeleted=(f:(ids:readonly string[])=>void)=>{deletedListeners.add(f);return()=>{deletedListeners.delete(f);};};
/** Display a historical active snapshot as interrupted, never as an active transport or completed unheard reply. */
export function reviewTaiTranscript(record:TaiTranscriptRecord):TaiSessionV1 {
  const s=structuredClone(record.session);s.captureActive=false;s.playbackResponseId=null;s.activeResponseId=null;
  if(!['idle','stopped','error'].includes(s.state)){s.state='stopped';s.error={at:record.retainedAt,reason:'Retained mid-session snapshot; delivery/connection completion unconfirmed. No automatic resend or reconnect.',retryable:false};
    s.turns=s.turns.map(t=>t.role==='assistant'&&['generated','queued','playing'].includes(t.delivery)?{...t,delivery:t.delivery==='playing'?'interrupted':'cancelled'}:t);}
  return s;
}
/** Host observer: coalesces streamed facts, flushes terminal events/switches, reports strict storage failure.
 *  v6.8.5.1 #65 — with `evidence`, every checkpoint carries the session's evidence: local facts on a streaming
 *  checkpoint, and the launcher readings once the session stops or errors. */
export function createTaiTranscriptRecorder(onStatus?:(message:string)=>void,opts:{evidence?:SessionEvidence}={}) {
  const pending=new Map<string,{s:TaiSessionV1;terminal:boolean}>();let timer:ReturnType<typeof setTimeout>|null=null,queue=Promise.resolve();
  const evidenceFor=async(s:TaiSessionV1,terminal:boolean)=>!opts.evidence?undefined:terminal?await opts.evidence.collect(s).catch(()=>opts.evidence!.snapshot(s)):opts.evidence.snapshot(s);
  const flush=()=>{if(timer)clearTimeout(timer);timer=null;const records=[...pending.values()];pending.clear();
    const task=queue.then(async()=>{let saved=false;for(const r of records)saved=!!(await saveTaiTranscript(r.s,Date.now(),await evidenceFor(r.s,r.terminal)))||saved;if(records.length)onStatus?.(saved?'Text transcript checkpoint saved locally.':'Retention is disabled or this session was deleted; no new transcript was saved.');});
    queue=task.catch(e=>{onStatus?.(`Transcript not saved: ${e instanceof Error?e.message:String(e)}`);});return task;
  };
  return{observe(e:TaiSessionEvent,s:TaiSessionV1){opts.evidence?.observe(e,s);if(!s.turns.length||['spend.updated','recovering','session.recovery'].includes(e.type))return;
      // v6.8.8.6 session 5B R1: an ended conversation is retained whole however it ended (stopped, an error, or listening that
      // ended on its own): the launcher's readings (commit, LocAI Voice's log) are collected then, not only on Stop.
      const terminal=e.type==='session.stopped'||e.type==='error'||(e.type==='mic.stopped'&&e.reason!=='switch'&&e.reason!=='stop');pending.set(s.sessionId,{s,terminal:terminal||!!pending.get(s.sessionId)?.terminal});
      if(terminal||e.type==='playback.ended')void flush().catch(()=>undefined);
      else if(!timer){timer=setTimeout(()=>void flush().catch(()=>undefined),250);}
    },flush,
    /** The current conversation as an export would retain it, with complete evidence when available. */
    async current(s:TaiSessionV1){return taiTranscriptRecord(s,Date.now(),await evidenceFor(s,true));},
    dispose(){if(timer)clearTimeout(timer);timer=null;void flush().catch(()=>undefined);}};
}
