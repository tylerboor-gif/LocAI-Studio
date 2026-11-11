import { invokeNative } from './native-client.mjs';
import { launcher } from './launcher-client.mjs';
import { sourceRows } from './hands-workspace-evidence.mjs';
const choice = value => String(value??'').trim().toLowerCase().split(/\s+/)[0];
const fixtureURL = value => {try{const u=new URL(value);return u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname==='/hands-native-simulation.html'&&!u.search&&!u.hash&&!u.username&&!u.password;}catch{return false;}};
const median = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]??0;
// Scope: one approved dummy window, owner-started Desk Lab, and bounded synthetic embedding.
// No camera pixels go to a model. No voice/model preferences or source permissions are changed.
export async function run(ctx) {
  if(!ctx.ask)return {status:'not-run',code:'OWNER_CHECK_NEEDED'};
  const sources=await invokeNative(ctx,'imageSource','targets');
  const targets=(sources.body?.result?.targets??[]).filter(t=>t.kind==='window'&&t.applicationBundleId==='com.google.Chrome'&&String(t.title??'').startsWith('LocAI native rehearsal — SIMULATION'));
  if(targets.length!==1)return {status:'not-run',code:'ONE_LOCAL_REHEARSAL_WINDOW_REQUIRED'};
  const since=Date.now(), target=targets[0];
  const ready=choice(await ctx.ask('In Desk Lab, Start your camera and keep tracking visible. Keep your usual local TAI voice/session settings. This check will read and capture ONLY the open local native rehearsal window once for AFM, with a small synthetic embedding load. Camera pixels never go to AFM. During the check, say a brief hello to TAI (a local greeting test). Ready to permit that one dummy-window capture? (y/n/s)'));
  if(!['y','yes'].includes(ready))return {status:'not-run',code:'OWNER_SKIPPED_CONTENTION'};
  const taskId=`probe-native-contention-${Date.now()}`;
  const inspect=async(operation,args)=>{
    const grant=await launcher(ctx,'/tai/native/consent/grant',{capability:'hands-inspect',bind:{...args,operation}});
    if(!grant.body?.consentRef)return {body:{}};
    return invokeNative(ctx,'hands',operation,args,60000,grant.body.consentRef);
  };
  const scope={target:target.id,taskId,taskRevision:0,applicationBundleId:'com.google.Chrome',expectedWindowTitle:target.title};
  const view=await inspect('inspect',{...scope,includeOCR:false});
  const documents=[...new Set(view.body?.result?.documents??[])];
  if(view.body?.t!=='result'||documents.length!==1||!fixtureURL(documents[0]))return {status:'not-run',code:'DUMMY_DOCUMENT_NOT_VERIFIED'};
  const started=Date.now();let loading=true,loadIterations=0,loadFailed=false;
  const load=(async()=>{while(loading&&loadIterations<8){const r=await invokeNative(ctx,'language','embed',{sentences:Array.from({length:48},(_,i)=>`Synthetic contention sentence ${i}.`),language:'en'},15000);if(r.body?.t!=='result'){loadFailed=true;break;}loadIterations++;}})();
  const image=await inspect('interpret',{...scope,document:documents[0],includeOCR:true,question:'Describe this dummy rehearsal window in one short sentence. Do not act.'});
  const ended=Date.now();loading=false;await load;
  const resources=await invokeNative(ctx,'system','resources',{},5000);
  const grade=choice(await ctx.ask('Stop Desk Lab tracking now. During the overlap, did camera feedback, your usual local spoken reply and Stop remain usable, and did the actual camera indicator turn off? (y/n/s; optional notes stay local)'));
  const response=await launcher(ctx,'/tai/telemetry/bench?suite=hands-workspace&limit=500');
  const events=response.ok?sourceRows(response.body.runs,ctx.identity,since):[];
  const samples=events.filter(r=>['gesture-sample','gesture-accepted'].includes(r.event)&&r.at>=started-1000&&r.at<=ended+1000&&r.metrics?.fps>0);
  const stopped=samples.some(sample=>events.some(r=>r.event==='camera-off'&&r.runId===sample.runId&&r.at>=ended));
  const metrics={sourceBound:true,cameraSamples:samples.length,cameraStopped:stopped,fpsP50:median(samples.map(r=>r.metrics.fps)),frameDelayP50Ms:median(samples.map(r=>r.metrics.delayMs).filter(n=>n>=0)),
    nativeImageCompleted:image.body?.t==='result'&&typeof image.body.result?.interpretation?.text==='string'&&image.body.result.interpretation.text.trim().length>0,nativeTotalMs:ended-started,inferenceMs:image.body?.result?.interpretation?.inferenceMs??0,
    embeddingBatches:loadIterations,embeddingLoadUnavailable:loadFailed,residentMiB:Math.round((resources.body?.result?.residentBytes??0)/1048576),
    memoryPressureKnown:!!resources.body?.result?.memoryPressure,memoryPressureNormal:resources.body?.result?.memoryPressure==='normal',thermalNominal:resources.body?.result?.thermalState==='nominal',gpuUsageKnown:false,voiceInstrumented:false,boundedSyntheticLoadOnly:true,ownerObserved:['y','yes'].includes(grade)};
  if(['n','no'].includes(grade))return {status:'fail',code:'OWNER_CONTENTION_FAILED',metrics};
  if(!metrics.ownerObserved||!samples.length||!stopped||loadFailed||!loadIterations)return {status:'not-run',code:'CONTENTION_EVIDENCE_INCOMPLETE',metrics};
  return {status:metrics.nativeImageCompleted?'pass':'fail',code:'NATIVE_IMAGE_DESK_AND_SYNTHETIC_LOAD_OVERLAP',metrics};
}
