/** TEMPORARY Gate S. Owner-invoked checks. Reports contain scalars/fixed labels, never transcript text or audio. */
import {nativeStatus,voiceLevels} from './nativeClient';
import {scribeState,scribeSegments,scribeSmokeStats} from './scribe/scribeSession';
import {validateMinutes} from './scribe/minutes';
import {minutesRecords,notesReadiness,transcriptLinkText} from './scribe/minutesDelivery';
import {createTranscript,appendSegments,finishTranscript,expireSmokeTranscript,transcriptStatus,readTaiLibraryIndex} from './library/taiLibrary';
import {ensureProjectsLoaded,getProjects} from '../projectStore';
import {ttsCall,type TtsStatus,type TtsRoster,type TtsModel} from './ttsClient';
import {horizonDebug} from '../../components/tai/horizon/horizonBus';
import {horizonCanvasRef} from '../../components/tai/horizon/useTaiHorizon';
export type SmokeStatus='Pass'|'Fail'|'Unknown'|'Needs owner look';
export interface SmokeResult {id:number;status:SmokeStatus;at:number;facts:Record<string,unknown>}
export const SMOKE_CHECKS=[
 'Native build stamp and modules','Scribe · three-minute scripted run','Scribe · iPhone microphone','Minutes, Project, Notes and Markdown','Transcript retention isolation','Power and heat · 10 + 2 minutes','Qwen3-TTS · imported voice and memory','Playback, interruption, hold and Apple fallback','Design → save → lock → new words','Visual states and reduced motion','Leftovers and capture shutdown',
] as const;
export const SMOKE_SCRIPT=[
 'Start: TAI, take minutes. Pause until the confirmation ends.',
 '0:00: This is the launch review. Dana and Morgan are here. We decided to ship the pilot on Monday. Dana will send the draft by Friday.',
 '1:05: Morgan will check the budget by Tuesday. Priya mentioned the venue, but nobody assigned it to her. The venue remains an open question.',
 '2:10: I will look into the room booking. No person was named for that action, so leave it Unassigned. The launch decision still stands.',
 '3:00: TAI, that’s a wrap. Wait for the recap and minutes card.',
] as const;
export function smokePowerSample(){const h=horizonDebug(),r=horizonCanvasRef.current?.stats();return {at:Date.now(),state:h.state,reduced:h.reduced,rendererDrawsPerSec:r?.drawsPerSec??null,rendererFps:r?.fps??null};}
export async function runV6861Smoke(id:number):Promise<SmokeResult>{
 let status:SmokeStatus='Needs owner look',facts:Record<string,unknown>={};const s=scribeState();
 switch(id){
  case 1:{const n=await nativeStatus();const modules=Object.fromEntries((['voice','senses'] as const).map(a=>[a,n.apps[a].manifest?.map(m=>m.id)??[]]));facts={mode:n.mode,platform:n.platform,source:n.source,build:n.build,toolchain:n.lastBuild?.toolchain,modules,apps:Object.fromEntries((['voice','senses'] as const).map(a=>[a,{state:n.apps[a].state,inFlight:n.apps[a].inFlight,os:n.apps[a].hello?.os,build:n.apps[a].hello?.build}]))};const fresh=Object.values(n.build).every(b=>b.freshness==='fresh');status=n.mode==='fixture'?'Unknown':!fresh||n.source?.dirty||n.source?.branch!=='claude/nifty-cerf-p7z76x'?'Fail':modules.voice.includes('voice')&&modules.senses.includes('shortcuts')?'Pass':'Unknown';break;}
  case 2:case 3:{const segs=scribeSegments();const valid=s.minutes?validateMinutes(s.minutes,segs):null;facts={phase:s.phase,segments:s.segments,words:s.words,durationSec:s.startedAt&&s.endedAt?(s.endedAt-s.startedAt)/1000:null,wallTimesValid:segs.length>0&&segs.every(x=>x.wallEnd>=x.wallStart&&x.wallStart>0),rollingNotes:s.rollingNotes,rollingFailures:s.rollingFailures,minutesValid:valid?.passed??null,validationProblemCount:valid?.problems.length??null,...scribeSmokeStats(),requiresOwner:['no-conversation','stop-phrase','named-owners-only',...(id===3?['iphone-route']:[])]};if(s.phase==='error'||valid?.passed===false||scribeSmokeStats().maxTailPerSecond>2)status='Fail';break;}
  case 4:{await ensureProjectsLoaded();const records=minutesRecords(),last=records[0];const file=last?getProjects().find(p=>p.id===last.projectId)?.files.find(f=>f.id===last.fileId):null;const notes=await notesReadiness(true);facts={minutesRecords:records.length,projectFilePresent:!!file,notesReady:notes.ready,notesOutcome:last?.notes?.outcome??'not-sent',requiresOwner:['minutes-card','note-in-Apple-Notes','markdown-export']};if(last&&!file)status='Fail';break;}
  case 5:{await ensureProjectsLoaded();const before=getProjects().reduce((n,p)=>n+p.files.length,0),recordCount=minutesRecords().length;const at=Date.now(),old=at-31*86400000,id=`v6861-smoke-${at.toString(36)}`;const prior=await readTaiLibraryIndex();if(prior.entries.length>=499){status='Unknown';facts={reason:'transcript-capacity'};break;}await createTranscript({id,title:'Temporary retention smoke',startedAt:old,mic:null});await appendSegments(id,[{seq:1,kind:'speech',text:'Fixed retention smoke sentence.',audioStartSec:0,audioEndSec:1,wallStart:old,wallEnd:old+1000}]);await finishTranscript(id,{endedAt:old+1000,reason:'smoke'});await expireSmokeTranscript(id,at);const gone=await transcriptStatus(id),after=await readTaiLibraryIndex();const othersKept=prior.entries.every(e=>after.entries.some(x=>x.id===e.id));const countsUnchanged=before===getProjects().reduce((n,p)=>n+p.files.length,0)&&recordCount===minutesRecords().length;facts={tombstone:gone.state,minutesLinkLabel:transcriptLinkText(gone),otherTranscriptCountPreserved:othersKept,projectFilesUnchanged:countsUnchanged,minutesUnchanged:recordCount===minutesRecords().length};status=gone.state==='expired'&&othersKept&&countsUnchanged?'Pass':'Fail';break;}
  case 6:{facts={sample:smokePowerSample(),resources:await ttsCall('smoke/resources'),requiresOwner:['10-min-closed','2-min-open','heat-observation']};break;}
  case 7:{const [st,r,m]=await Promise.all([ttsCall<TtsStatus>('status'),ttsCall<TtsRoster>('voices'),ttsCall<{models:TtsModel[]}>('models')]);const q=await fetch('/launcher/tai/local/status',{headers:{'X-LocAI-Client':'locai-app'}}).then(r=>r.json()).catch(()=>null);facts={fixture:st.fixture,runtimeVersion:st.runtime.version,workerState:st.worker.state,loaded:!!st.worker.loaded,workerResidentMb:st.worker.rssMb??null,metrics:st.lastMetrics,models:m.models.map(x=>({id:x.id,downloaded:x.downloaded,bytes:x.bytes,sizeSource:x.sizeSource})),savedVoiceCount:r.saved.length,qwenState:q?.state??q?.worker?.state??'unknown',requiresOwner:['imported-voice-spoken','Qwen-3.5-4B-loaded','per-process-memory']};status=st.fixture?'Unknown':'Needs owner look';break;}
  case 8:{const st=await ttsCall<TtsStatus&{fallbacks:Array<{reason:string;at:number}>}>('status');facts={fixture:st.fixture,fallbacks:st.fallbacks.map(f=>({reason:f.reason,at:f.at})),requiresOwner:['stop-mid-sentence','held-sentence-resumes','Apple-fallback-heard']};break;}
  case 9:{const r=await ttsCall<TtsRoster>('voices');facts={savedVoiceCount:r.saved.length,designedVoiceCount:r.saved.filter(v=>v.origin==='designed').length,baseReady:r.baseReady,requiresOwner:['designed-voice-consistent-on-new-words']};break;}
  case 10:{facts={horizon:horizonDebug(),requiresOwner:['listening-hot','scribing-calm','deliberating','speaking','reduced-motion']};break;}
  case 11:{const [n,l,st]=await Promise.all([nativeStatus(),voiceLevels(),ttsCall<TtsStatus>('status')]);facts={capturing:l.capturing,ambient:l.ambient,playback:l.playback,scribePhase:s.phase,voiceInFlight:n.apps.voice.inFlight,sensesInFlight:n.apps.senses.inFlight,workerLoaded:!!st.worker.loaded,requiresOwner:['no-orphan-processes','no-temp-audio-files']};if(l.capturing||l.ambient||l.playback||['starting','scribing','stopping'].includes(s.phase))status='Fail';break;}
  default:status='Unknown';facts={reason:'unknown-check'};
 }
 return{id,status,at:Date.now(),facts};
}
/** Export contract: forbidden payload keys and undeclared status labels are failures (E8). */
export function smokeReportProblems(input:unknown):string[]{
 const problems:string[]=[];
 const visit=(value:unknown,path:string)=>{if(!value||typeof value!=='object')return;for(const [key,v] of Object.entries(value)){
  if(/^(text|lastLine|refText|audioBase64|pcm16|instruct|token|apiKey|segmentsText)$/i.test(key))problems.push(`${path}.${key}`);
  if(key==='status'&&!['Pass','Fail','Unknown','Needs owner look'].includes(String(v)))problems.push(`${path}.status`);
  visit(v,`${path}.${key}`);
 }};visit(input,'report');return problems;
}
