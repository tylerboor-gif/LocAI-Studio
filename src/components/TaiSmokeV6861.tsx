/** TEMPORARY Gate S; remove after separately authorized owner acceptance in H. */
import {useEffect,useRef,useState} from 'react';
import {runV6861Smoke,runDesignSmoke,smokeMarks,SMOKE_CHECKS,SMOKE_SCRIPT,smokePowerSample,smokeReportProblems,type SmokeResult,type SmokeStatus} from '../utils/tai/v6861Smoke';
import {startScribe,stopScribe,scribeState,subscribeScribe} from '../utils/tai/scribe/scribeSession';
import {loadMinutesPrefs,saveMinutesPrefs} from '../utils/tai/scribe/scribePrefs';
import {launcherSpeechBridge} from '../utils/tai/appleSpeechAdapter';
import {loadTtsPrefs} from '../utils/tai/ttsPrefs';
import {ttsCall,type TtsRoster} from '../utils/tai/ttsClient';

/** One line per check: what to do. Everything a check can read is collected automatically when it runs or is answered. */
const HOW:Record<number,string>={
 1:'Automatic.',
 2:'Click Start, read the script aloud one block per minute, then say “TAI, that’s a wrap”. Results fill in when the minutes are written; open the Minutes pill and judge them.',
 3:'Optional: repeat check 2 with the iPhone microphone selected.',
 4:'Open the Minutes pill: Send to Apple Notes, Export .md, check the project file.',
 5:'Automatic.',
 6:'Click Start. Scribing runs 4 minutes; talk or stay quiet; at 3:00 open the live transcript (click the strip). It stops by itself and keeps nothing. Mark heat and smoothness.',
 7:'Already passed.',
 8:'Click Play fallback: Apple’s voice should say “This is the Apple fallback check.”',
 9:'Click Run: TAI designs a voice, saves it, then says new words with it. Pass if the second sentence is recognizably the same person (cadence may differ).',
 10:'During check 2, watch TAI: pink scribing that pulses as you speak, no blue deliberating unless Apple Cloud runs. The change log is attached.',
 11:'End any voice session, then click End all & check.',
};
const POWER_MS=240_000,OPEN_AT_MS=180_000;

export function TaiSmokeV6861(){
 const [results,setResults]=useState<Record<number,SmokeResult>>({}),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[power,setPower]=useState<unknown[]>([]),[sampling,setSampling]=useState(false);
 const timers=useRef<ReturnType<typeof setTimeout>[]>([]),sampler=useRef<ReturnType<typeof setInterval>|null>(null),oldInterval=useRef<number|null>(null),powerRows=useRef<unknown[]>([]);
 const restoreInterval=()=>{if(oldInterval.current!==null){saveMinutesPrefs({rollingIntervalMin:oldInterval.current});oldInterval.current=null;}};
 useEffect(()=>()=>{timers.current.forEach(clearTimeout);if(sampler.current)clearInterval(sampler.current);restoreInterval();},[]);
 const run=async(id:number,owner?:SmokeStatus)=>{setBusy(true);try{const r=await runV6861Smoke(id);if(smokeReportProblems(r).length)throw new Error('Smoke export contract');setResults(p=>({...p,[id]:owner?{...r,status:owner,facts:{...p[id]?.facts,...r.facts,autoStatus:p[id]?.facts?.autoStatus??(id===6?p[id]?.status:undefined)??r.status,ownerAnswer:owner}}:{...r,facts:{...(id===6?p[id]?.facts:{}),...r.facts}}}));}catch{setResults(p=>({...p,[id]:{id,status:owner??'Unknown',at:Date.now(),facts:{reason:'check-unavailable-see-launcher',...(owner?{ownerAnswer:owner}:{})}}}));}finally{setBusy(false);}};
 // Check 2: the scripted meeting's facts are collected the moment its minutes are written (or it fails); the interval is restored.
 useEffect(()=>subscribeScribe(()=>{const s=scribeState();if(s.title==='Gate S launch review'&&['done','error','cancelled'].includes(s.phase)&&oldInterval.current!==null){restoreInterval();void run(2);}}),[]);
 const report=()=>JSON.stringify({build:'v6.8.6.1-owner-smoke-2',at:new Date().toISOString(),results:Object.values(results),powerSamples:power,acceptance:'pending-owner',privacy:'No transcript words, reference clips or audio included.'},null,2);
 const startScript=()=>{if(oldInterval.current===null)oldInterval.current=loadMinutesPrefs().rollingIntervalMin;saveMinutesPrefs({rollingIntervalMin:1});void startScribe({origin:'tap',title:'Gate S launch review'}).then(ok=>setNotice(ok?'Taking minutes. Read block 1 now, block 2 at 1:05, block 3 at 2:10, then say “TAI, that’s a wrap”.':'Scribe did not start; see the strip for the reason.'));};
 const powerTest=async()=>{
  if(!await startScribe({origin:'tap',title:'Power test (discarded)',discardAtEnd:true})){setNotice('Scribe did not start; see the strip for the reason.');return;}
  setSampling(true);setPower([]);powerRows.current=[];const begin=Date.now();
  const sample=()=>{void ttsCall('smoke/resources').then(resources=>{powerRows.current=[...powerRows.current.slice(-179),{elapsedSec:(Date.now()-begin)/1000,renderer:smokePowerSample(),resources}];setPower(powerRows.current);}).catch(()=>undefined);};
  sample();sampler.current=setInterval(sample,5000);setNotice('Power test running: leave the transcript closed until 3:00.');
  timers.current.push(setTimeout(()=>setNotice('3:00 — open the live transcript now (click the strip). One minute left.'),OPEN_AT_MS));
  timers.current.push(setTimeout(()=>{if(sampler.current)clearInterval(sampler.current);sampler.current=null;setSampling(false);void stopScribe();setNotice('Power test done; nothing was kept. Mark check 6 for heat.');
   {const rows=powerRows.current as Array<{renderer:{state:string;rendererDrawsPerSec:number|null};resources:{processes?:Array<{role:string;cpuPct:number;residentMb:number}>}}>;const sc=rows.filter(r=>r.renderer.state==='scribing').slice(1),endedAt=rows.findIndex((r,i)=>i>0&&r.renderer.state!=='scribing'),draws=sc.map(r=>r.renderer.rendererDrawsPerSec).filter((x):x is number=>x!=null);const workers=rows.flatMap(r=>r.resources.processes??[]);
    const facts={samples:rows.length,scribingSamples:sc.length,scribingEndedEarlyAtSec:endedAt>0?(rows[endedAt] as unknown as {elapsedSec:number}).elapsedSec:null,maxScribingDrawsPerSec:draws.length?Math.max(...draws):null,meanScribingDrawsPerSec:draws.length?draws.reduce((a,b)=>a+b,0)/draws.length:null,maxCpuPctByRole:Object.fromEntries([...new Set(workers.map(w=>w.role))].map(k=>[k,Math.max(...workers.filter(w=>w.role===k).map(w=>w.cpuPct))])),maxResidentMbByRole:Object.fromEntries([...new Set(workers.map(w=>w.role))].map(k=>[k,Math.max(...workers.filter(w=>w.role===k).map(w=>w.residentMb))])),requiresOwner:['heat-observation']};
    setResults(r=>({...r,6:{id:6,at:Date.now(),status:!draws.length?'Unknown':'Needs owner look',facts}}));}},POWER_MS));
 };
 const fallback=async()=>{try{const r=await ttsCall<TtsRoster>('voices');let n=0;while(r.saved.some(v=>v.id===`qwen:voice:v-${n.toString(16).padStart(12,'0')}`))n++;const p=loadTtsPrefs();smokeMarks.fallbackAt=Date.now();await launcherSpeechBridge().post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:`smoke-fallback-${Date.now()}`,voiceId:`qwen:voice:v-${n.toString(16).padStart(12,'0')}`,text:'This is the Apple fallback check.',firstAudioMs:p.firstAudioMs,...(p.fallbackAppleVoice?{fallbackVoiceId:p.fallbackAppleVoice}:{})});setNotice('Listen for Apple’s voice, then answer check 8.');setTimeout(()=>void run(8),6000);}catch{setNotice('Fallback check unavailable. Check the native build.');}};
 const design=async()=>{setBusy(true);try{await runDesignSmoke(setNotice);}finally{setBusy(false);}await run(9);};
 const endAll=async()=>{timers.current.forEach(clearTimeout);timers.current=[];if(sampler.current)clearInterval(sampler.current);sampler.current=null;setSampling(false);await stopScribe();await launcherSpeechBridge().post('/tai/speech/command',{cmd:'interrupt',cause:'stop-control'}).catch(()=>undefined);await new Promise(r=>setTimeout(r,2000));await run(11);setNotice('Leftovers checked.');};
 const actions:Record<number,{label:string;disabled?:boolean}>={2:{label:'Start',disabled:['starting','scribing','stopping','writing'].includes(scribeState().phase)},6:{label:sampling?'Running…':'Start',disabled:sampling},8:{label:'Play fallback'},9:{label:'Run'},11:{label:'End all & check'}};
 const go=(id:number)=>{if(id===2)startScript();else if(id===6)void powerTest();else if(id===8)void fallback();else if(id===9)void design();else if(id===11)void endAll();};
 return <div className="tai-v6861-smoke" data-v6861-smoke><p className="tai-fine">Owner Mac only. Run all collects what the app can read. Each row says what to do; marking Pass/Fail/Unknown also records that row’s diagnostics. Unknown and fixture results never mean acceptance.</p>
  <div className="ttune-voice-actions"><button type="button" className="locai-pill on" disabled={busy} onClick={()=>void(async()=>{for(const id of [1,5,7,8,9,10,11])await run(id);})()}>Run all checks</button><button type="button" className="locai-pill" onClick={()=>void navigator.clipboard.writeText(report()).then(()=>setNotice('Results copied.')).catch(()=>setNotice('Copy unavailable. Use Save results.'))}>Copy results</button><button type="button" className="locai-pill" onClick={()=>(()=>{const url=URL.createObjectURL(new Blob([report()],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`locai-v6861-smoke-${Date.now()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})()}>Save results</button></div>
  <p className="tai-fine" role="status">{notice||'Start with check 2 (it also covers 10), then 6, 8, 9 and 11.'}</p>
  <ol className="tai-v6861-checks">{SMOKE_CHECKS.map((label,i)=>{const id=i+1,r=results[id],a=actions[id];return <li key={id}><div><strong>{id}. {label}</strong><span className="tai-chip">{r?.status??'Not run'}</span>{a?<button type="button" className="locai-pill on" disabled={busy||a.disabled} onClick={()=>go(id)}>{a.label}</button>:<button type="button" className="locai-pill" disabled={busy} onClick={()=>void run(id)}>Run</button>}</div>
   <p className="tai-fine">{HOW[id]}</p>
   {id===2&&<details><summary>Script (read aloud)</summary><ol>{SMOKE_SCRIPT.map(x=><li key={x}>{x}</li>)}</ol><button type="button" className="locai-pill" onClick={()=>void stopScribe()}>Stop scribe</button></details>}
   <div className="ttune-voice-actions" role="group" aria-label={`Owner answer ${id}`}>{(['Pass','Fail','Unknown'] as SmokeStatus[]).map(s=><button type="button" className={`locai-pill${r?.facts?.ownerAnswer===s?' on':''}`} key={s} disabled={busy} onClick={()=>void run(id,s)}>{s}</button>)}</div>
   {r&&<details><summary>Raw diagnostics</summary><pre>{JSON.stringify(r.facts,null,2)}</pre></details>}</li>;})}</ol>
  <p className="tai-fine">Copy results and paste them back with any symptom in your own words. The builder stops here until your acceptance.</p>
 </div>;
}
