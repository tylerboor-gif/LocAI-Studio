import '../support/setup';
import {personaFor} from '../../src/utils/tai/persona';
import {BRAIN_MANIFESTS} from '../../src/utils/tai/brains/manifests';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { geminiLiveSetup, GEMINI_LIVE_SOCKET, googlePcmEncode, googlePcmDecode, geminiLiveUsageEstimate, googleUsageFacts } from '../../src/utils/tai/geminiLiveProtocol';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential, geminiLiveCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { GEMINI_KEY_STORAGE } from '../../src/utils/gemini';
import { createGeminiLiveAdapter, type GeminiLiveResumption } from '../../src/utils/tai/geminiLiveAdapter';
import { mintGeminiLiveToken, settleGeminiLiveToken } from '../../src/utils/tai/geminiLiveBroker';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import type { MinimalSocket, RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { createBrowserAudio } from '../../src/utils/tai/browserAudio';
import type { TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { PcmResampler } from '../../src/utils/tai/pcmResampler';
import { economicSnapshot, flushBudgetWrites } from '../../src/utils/durableBudget';
import { getRequestTrace } from '../../src/utils/requestTrace';

const originalFetch=globalThis.fetch;
globalThis.fetch=(async()=>{throw new Error('Unmocked provider request forbidden');}) as typeof fetch;
localStorage.setItem(GEMINI_KEY_STORAGE,'existing-paid-fixture-key');saveGeminiLiveFreeCredential('dedicated-free-fixture-key','Dedicated Free');
const profile=readGeminiLiveProfiles().find(p=>p.tier==='free')!;
class Socket implements MinimalSocket {
  readyState=0;sent:any[]=[];closed=false;
  onopen:MinimalSocket['onopen']=null;onmessage:MinimalSocket['onmessage']=null;onclose:MinimalSocket['onclose']=null;onerror:MinimalSocket['onerror']=null;
  constructor(readonly url:string){}
  send(text:string){const m=JSON.parse(text);this.sent.push(m);if(m.setup)queueMicrotask(()=>this.server({setupComplete:{}}));}
  close(){this.closed=true;this.readyState=3;}
  open(){this.readyState=1;this.onopen?.({});}
  server(data:unknown){this.onmessage?.({data:JSON.stringify(data)});}
}
function audioFixture(){let listener:Parameters<RealtimeAudioIO['onPlayback']>[0]=()=>{};let mic:((p:Int16Array)=>void)|null=null;let starts=0,stops=0;
  const chunks:Array<{id:string;pcm:Int16Array}>=[],completed:string[]=[];
  const io:RealtimeAudioIO={async startCapture(cb){starts++;mic=cb;return'granted';},stopCapture(){stops++;mic=null;},enqueue(id,pcm){chunks.push({id,pcm});},markComplete(id){completed.push(id);},clear(){return 25;},onPlayback(cb){listener=cb;},dispose(){this.stopCapture();}};
  return{io,chunks,completed,get starts(){return starts;},get stops(){return stops;},input(p:Int16Array){mic?.(p);},play(e:Parameters<typeof listener>[0]){listener(e);}};
}
const until=async(f:()=>boolean)=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,5));assert.ok(f(),'bounded fixture condition');};
const controllers:TaiSessionController[]=[];
proves({claim:['v684.d01','v684.d07','v684.d09','v684.d10'],id:'v684.google.exact_protocol_rates_pcm_and_unknown',evidence:'production-behavior',sourceRef:'Shared Google setup; canonical price registry; PCM16 LE / stateful 16kHz conversion'},()=>{
  const setup=geminiLiveSetup({persona:'Be concise.'});assert.equal(setup.model,'models/gemini-3.8-live');assert.deepEqual((setup.generationConfig as any).responseModalities,['AUDIO']);
  assert.ok(!('tools'in setup));assert.ok(!JSON.stringify(setup).includes('thinkingConfig'));assert.ok(setup.contextWindowCompression&&setup.sessionResumption);
  const samples=Int16Array.from([-32768,-123,0,123,32767]);assert.deepEqual(googlePcmDecode(googlePcmEncode(samples)),samples);
  assert.throws(()=>googlePcmDecode('YQ=='),/byte count/);
  const resampler=new PcmResampler(48000,16000),x=resampler.push(Int16Array.from({length:4800},(_,i)=>i));assert.equal(x.length,1600);assert.equal(x[100],300);
  const chunked=new PcmResampler(44100,16000),whole=new PcmResampler(44100,16000),input=Int16Array.from({length:4410},(_,i)=>Math.sin(i/40)*30000);
  assert.deepEqual(Int16Array.from([...chunked.push(input.slice(0,117)),...chunked.push(input.slice(117,900)),...chunked.push(input.slice(900))]),whole.push(input));
  const raw={promptTokenCount:300,responseTokenCount:110,promptTokensDetails:[{modality:'TEXT',tokenCount:100},{modality:'AUDIO',tokenCount:200}],responseTokensDetails:[{modality:'TEXT',tokenCount:10},{modality:'AUDIO',tokenCount:100}]};
  assert.equal(geminiLiveUsageEstimate(raw),100*.75/1e6+200*3/1e6+10*4.5/1e6+100*12/1e6);
  assert.equal(geminiLiveUsageEstimate({...raw,promptTokensDetails:undefined}),null);assert.equal(geminiLiveUsageEstimate({...raw,cachedContentTokenCount:3}),null);
  assert.deepEqual(googleUsageFacts({...raw,apiKey:'must-not-be-retained'}),raw);
});
await provesAsync({claim:['v684.d01','v684.d02','v684.d03','v684.d04','v684.d05','v684.d06','v684.d12'],id:'v684.google.real_guarded_launcher_profile_token_boundary',evidence:['production-behavior','provider-request-shape'],sourceRef:'createLocalServices → dedicated guarded broker → exact Google AuthToken REST body (scripted response)'},async()=>{
  const upstream:Array<{url:string;init:RequestInit}>=[];
  const services=createLocalServices({selfRoot:process.cwd(),envValue:()=>undefined,fetchImpl:async(url:string,init:RequestInit)=>{upstream.push({url,init});return Response.json({name:'auth-tokens/ephemeral-fixture'});}});
  const server=createServer(async(req,res)=>{const json=(code:number,value:unknown)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};if(!await services.handle(new URL(req.url??'/','http://127.0.0.1'),req,json,res))json(404,{});});
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const port=(server.address() as any).port;
  try{
    const call=(body:unknown,headers:Record<string,string>={'X-LocAI-Client':'locai-app'})=>originalFetch(`http://127.0.0.1:${port}/tai/gemini/auth-token`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const body={purpose:'tai-gemini-live',profileId:profile.id,tier:'free',apiKey:'dedicated-free-fixture-key',audioEgressConsent:true,capMs:120000,persona:'Be brief.',voiceName:'Kore'};
    assert.equal((await call(body,{})).status,403);assert.equal((await call({...body,tier:'paid'})).status,422);assert.equal((await call({...body,apiKey:''})).status,422);assert.equal(upstream.length,0);
    const result=await call(body);assert.equal(result.status,200);const token=await result.json();assert.equal(token.profileId,profile.id);assert.equal(token.entitlement,'unverified');
    assert.equal(upstream.length,1);assert.equal(upstream[0].url,'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
    const init=upstream[0].init;assert.equal((init.headers as any)['x-goog-api-key'],'dedicated-free-fixture-key');
    const mint=JSON.parse(String(init.body));assert.equal(mint.uses,1);assert.deepEqual(mint.bidiGenerateContentSetup,geminiLiveSetup({persona:'Be brief.',voiceName:'Kore'}));assert.ok(!mint.liveConnectConstraints);
    assert.ok(Date.parse(mint.newSessionExpireTime)<Date.parse(mint.expireTime));assert.doesNotMatch(JSON.stringify(token),/fixture-key/);
    assert.equal((await call(body)).status,429);assert.equal(upstream.length,1);
    assert.equal(geminiLiveCredential('gemini-existing-paid'),'existing-paid-fixture-key');assert.equal(geminiLiveCredential('gemini-live-free'),'dedicated-free-fixture-key');
  }finally{services.shutdown();await new Promise<void>(r=>{server.closeAllConnections();server.close(()=>r());});}
});
await provesAsync({claim:['v684.d01','v684.d04','v684.d05','v684.d06','v684.d07','v684.d08','v684.d09','v684.d12'],id:'v684.google.controller_transcripts_playback_interruption_resume_no_fallback',evidence:['production-behavior','production-callsite'],sourceRef:'Shared controller/reducer → native Google adapter → scripted socket / playback callbacks'},async()=>{
  let t=Date.now(),mints=0,resumption:GeminiLiveResumption|null=null;
  const sockets:Socket[]=[],audio=audioFixture();let disclosure:any;
  const factory=()=>{const a=createGeminiLiveAdapter({profile,hasCredential:()=>true,readiness:async()=>({available:true,state:'ready'}),now:()=>t,audio:audio.io,
    getResumption:()=>resumption,setResumption:r=>{resumption=r;},mint:async(ctx,handle)=>{mints++;return{value:'auth-tokens/short-only',expiresAt:t+240000,newSessionExpiresAt:t+60000,setup:geminiLiveSetup({persona:personaFor(BRAIN_MANIFESTS['gemini-live'],ctx.behavior?.text).text,resumeHandle:handle})};},
    socket:url=>{const s=new Socket(url);sockets.push(s);queueMicrotask(()=>s.open());return s;}});disclosure=a.disclosure;return a;};
  factory();const c=new TaiSessionController({adapters:{'gemini-live-free':factory},now:()=>t,timers:{setInterval:()=>0,clearInterval:()=>{}}});controllers.push(c);
  await c.adapterFor('gemini-live-free')!.availability();assert.equal(mints,0);assert.equal(audio.starts,0);
  const consent:TaiPaidConsent={profileId:profile.id,profileRevision:profile.revision,tier:'free',audioEgressConsent:true,acknowledgedPrivacy:disclosure.privacy,pricingAsOf:disclosure.rateAsOf,capMs:120000,tools:[],allowUnknownExposure:true,budgetUsd:.25,budgetMode:'advisory'};
  await assert.rejects(()=>c.start('gemini-live-free'),/review|Review/);await assert.rejects(()=>c.start('gemini-live-free',{consent:{...consent,profileId:'gemini-existing-paid'}}),/Review/);assert.equal(mints,0);
  await c.start('gemini-live-free',{consent});const ws=sockets[0];assert.equal(audio.starts,1);assert.ok(ws.url.startsWith(GEMINI_LIVE_SOCKET+'?access_token='));assert.doesNotMatch(ws.url,/fixture-key|\?key=/);
  assert.equal(c.getSnapshot().privacy.egress,'google-live');assert.equal(c.getSnapshot().billing?.costClass,'conditional-free');assert.equal(c.getSnapshot().spend.kind,'gemini-live-tokens');assert.equal(c.getSnapshot().spend.estimateUsd,null);assert.equal(c.getSnapshot().spend.confidence,'unknown');
  audio.input(Int16Array.from([1,2,3]));assert.equal(ws.sent.at(-1).realtimeInput.audio.mimeType,'audio/pcm;rate=16000');
  ws.server({serverContent:{inputTranscription:{text:'Hello ',finished:false}}});ws.server({serverContent:{inputTranscription:{text:'TAI',finished:true}}});
  ws.server({serverContent:{outputTranscription:{text:'Hello owner.'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:googlePcmEncode(new Int16Array(2400))}}]}}});
  await until(()=>audio.chunks.length===1);let a=c.getSnapshot().turns.find(t=>t.role==='assistant') as TaiAssistantTurnV1;
  assert.equal(a.source,'gemini-live');assert.equal(a.delivery,'generated');assert.equal(a.heardText,'');assert.equal(c.getSnapshot().turns[0].role==='user'&&c.getSnapshot().turns[0].text,'Hello TAI');
  audio.play({type:'started',responseId:a.responseId,playedMs:0});audio.play({type:'progress',responseId:a.responseId,playedMs:50});
  ws.server({serverContent:{generationComplete:true}});await until(()=>audio.completed.length===1);audio.play({type:'ended',responseId:a.responseId,playedMs:100,completed:true});
  ws.server({serverContent:{turnComplete:true}});ws.server({usageMetadata:{promptTokenCount:20,responseTokenCount:30,totalTokenCount:50}});await until(()=>c.getSnapshot().providerUsage?.length===1);
  a=c.getSnapshot().turns.find(t=>t.role==='assistant') as TaiAssistantTurnV1;assert.equal(a.delivery,'heard');assert.equal(a.heardText,'Hello owner.');assert.equal(c.getSnapshot().providerUsage![0].estimatedUsd,null,'Free entitlement not verified by token observations');
  ws.server({serverContent:{outputTranscription:{text:'A second longer answer.'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:googlePcmEncode(new Int16Array(2400))}}]}}});await until(()=>audio.chunks.length===2);
  const interrupted=c.getSnapshot().turns.at(-1) as TaiAssistantTurnV1;audio.play({type:'started',responseId:interrupted.responseId,playedMs:0});
  ws.server({serverContent:{interrupted:true,turnComplete:true}});await until(()=>c.getSnapshot().activeResponseId===null);
  assert.equal((c.getSnapshot().turns.at(-1) as TaiAssistantTurnV1).delivery,'interrupted');assert.notEqual((c.getSnapshot().turns.at(-1) as TaiAssistantTurnV1).heardText,interrupted.generatedText);
  // The server may finish its turn before the browser drains playback. A later response cannot overlap it.
  ws.server({serverContent:{outputTranscription:{text:'Queued prior response.'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:googlePcmEncode(new Int16Array(2400))}}]},generationComplete:true,turnComplete:true}});
  await until(()=>audio.chunks.length===3);
  const superseded=c.getSnapshot().turns.at(-1) as TaiAssistantTurnV1;audio.play({type:'started',responseId:superseded.responseId,playedMs:0});
  ws.server({serverContent:{outputTranscription:{text:'The next response.'},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:googlePcmEncode(new Int16Array(2400))}}]}}});await until(()=>audio.chunks.length===4);
  assert.equal((c.getSnapshot().turns.find(t=>t.role==='assistant'&&t.responseId===superseded.responseId) as TaiAssistantTurnV1).delivery,'interrupted');
  assert.notEqual(c.getSnapshot().activeResponseId,superseded.responseId,'new response owns playback; remote truncation is not claimed');
  ws.server({sessionResumptionUpdate:{resumable:true,newHandle:'opaque-provider-handle'}});await until(()=>c.getSnapshot().recovery?.canResume===true);
  ws.server({goAway:{timeLeft:'30s'}});await until(()=>c.getSnapshot().state==='stopped');assert.equal(sockets.length,1);assert.equal(mints,1);assert.ok(ws.closed);assert.ok(audio.stops>0);
  await c.start('gemini-live-free',{consent:{...consent,resume:true}});assert.equal(mints,2);assert.equal((sockets[1].sent[0].setup as any).sessionResumption.handle,'opaque-provider-handle');
  sockets[1].server({toolCall:{functionCalls:[{id:'bad',name:'run_shell',args:{}}]}});await until(()=>c.getSnapshot().state==='stopped');assert.match(c.getSnapshot().error!.reason,/Nothing executed/);assert.equal(sockets.length,2);
  t+=3*3600000;await c.start('gemini-live-free',{consent:{...consent,resume:true}});assert.equal(mints,2,'expired resumption refuses before mint');
});
await provesAsync({claim:['v684.d04','v684.d05','v684.d07','v684.d10'],id:'v684.google.canonical_admission_hardstop_unresolved_receipt',evidence:'production-behavior',sourceRef:'Live minter → unchanged inferenceFetch / durable budget / trace / canonical settlement'},async()=>{
  const paid=readGeminiLiveProfiles().find(p=>p.tier==='paid')!;
  let network=0;
  globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{network++;assert.equal(String(input),'/launcher/tai/gemini/auth-token');const b=JSON.parse(String(init?.body));return Response.json({kind:'ok',profileId:paid.id,tier:'paid',value:'short-ephemeral',expiresAt:Date.now()+200000,newSessionExpiresAt:Date.now()+60000,setup:geminiLiveSetup({persona:b.persona})});}) as typeof fetch;
  const ctx:any={sessionId:'google-budget-'+crypto.randomUUID(),signal:new AbortController().signal,voiceId:null,sink:{emit(){}},consent:{profileId:paid.id,tier:'paid',audioEgressConsent:true,allowUnknownExposure:true,budgetMode:'hard',budgetUsd:.25,capMs:120000,tools:[]}};
  // Controller independently rejects Hard Stop; direct canonical admission does too.
  // Use the unchanged broker directly to exercise its strict integrity guard without weakening the minter's UI guard.
  const { inferenceFetch }=await import('../../src/utils/inferenceBroker');
  await assert.rejects(()=>inferenceFetch({actionId:ctx.sessionId,surface:'test-lab',provider:'gemini',model:'gemini-3.8-live',endpoint:'google-live-websocket',kind:'other',strictBoundUnproven:true,estimatedCostUsd:null,budget:{id:'tai-live:'+ctx.sessionId,mode:'hard',ceilingUsd:.25,allowUnknownPricing:true}},'/launcher/tai/gemini/auth-token',{}));assert.equal(network,0);
  ctx.consent.budgetMode='advisory';const token=await mintGeminiLiveToken(paid,'existing-paid-fixture-key',ctx,'');assert.equal(network,1);assert.ok(token.economicRequestId);
  await settleGeminiLiveToken(token,paid,2,false);await flushBudgetWrites();
  const snapshot=economicSnapshot({id:'tai-live:'+ctx.sessionId,mode:'advisory',ceilingUsd:.25});assert.equal(snapshot.unresolvedCount,1);assert.equal(snapshot.unresolvedExposureUsd,null);assert.equal(snapshot.requests.at(-1)!.confidence,'unknown');
  const trace=getRequestTrace().find(t=>t.actionId===ctx.sessionId)!;assert.ok(trace);assert.doesNotMatch(JSON.stringify(trace),/fixture-key|short-ephemeral/);
  globalThis.fetch=(async()=>{throw new Error('No network');}) as typeof fetch;
});
await provesAsync({claim:['v684.d01','v684.d04','v684.d05','v684.d08'],id:'v684.r1.google_prebuilt_voice_configuration_and_resume_scope',evidence:['production-behavior','provider-request-shape'],sourceRef:'Actual adapter/controller → shared constrained token/socket setup; verified prebuilt roster'},async()=>{
  const paid=readGeminiLiveProfiles().find(p=>p.tier==='paid')!;let mints=0,badHandle=false;const connections:Array<{profileId:string;voiceId:string|null;setup:any}>=[];
  const factory=(p:typeof profile)=>()=>createGeminiLiveAdapter({profile:p,hasCredential:()=>true,readiness:async()=>({available:true}),audio:audioFixture().io,
    getResumption:()=>badHandle?{profileId:p.tier==='free'?paid.id:profile.id,revision:p.revision,at:Date.now(),handle:'foreign-handle'}:null,
    mint:async(ctx,handle)=>{mints++;const setup=geminiLiveSetup({persona:personaFor(BRAIN_MANIFESTS['gemini-live'],ctx.behavior?.text).text,resumeHandle:handle,voiceName:ctx.voiceId??''});connections.push({profileId:p.id,voiceId:ctx.voiceId,setup});return{value:'ephemeral-fixture',expiresAt:Date.now()+200000,newSessionExpiresAt:Date.now()+50000,setup};},socket:url=>{const s=new Socket(url);queueMicrotask(()=>s.open());return s;}});
  const c=new TaiSessionController({adapters:{'gemini-live-free':factory(profile),'gemini-live-paid':factory(paid)}});controllers.push(c);
  for(const [p,voice] of [[profile,'Kore'],[paid,'Puck'],[profile,'Kore']] as const){
    const mode=p.tier==='free'?'gemini-live-free':'gemini-live-paid',d=c.adapterFor(mode)!.disclosure,voices=await c.adapterFor(mode)!.voices();assert.equal(voices.length,30);assert.ok(voices.some(v=>v.id===voice));
    const consent:TaiPaidConsent={profileId:p.id,profileRevision:p.revision,tier:p.tier,voiceId:voice,audioEgressConsent:true,acknowledgedPrivacy:d.privacy,pricingAsOf:d.rateAsOf!,capMs:120000,tools:[],allowUnknownExposure:true,budgetUsd:.25,budgetMode:'advisory'};
    await c.start(mode,{voiceId:voice,consent});assert.equal(c.getSnapshot().state,'listening');assert.equal(connections.at(-1)!.profileId,p.id);assert.equal(connections.at(-1)!.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,voice);await c.stop();
    badHandle=true;await c.start(mode,{voiceId:voice,consent:{...consent,resume:true}});assert.match(c.getSnapshot().error!.reason,/No compatible/);badHandle=false;
  }
  assert.equal(mints,3,'cross-profile resumption rejects before token minting');
  assert.throws(()=>geminiLiveSetup({voiceName:'invented-voice'}),/Unsupported/);assert.ok(!(geminiLiveSetup().generationConfig as any).speechConfig,'provider default omits voice override');
});
await provesAsync({claim:['v684.d04','v6841.provider_workflow'],id:'google.pending_capture_stop_and_second_explicit_start',evidence:'production-behavior',sourceRef:'Real Google adapter + controller; socket setup accepted, pending permission fixture; no provider traffic'},async()=>{
  let waiting=false, release!: (value:'granted')=>void, attempts=0;
  const make=()=>{const a=audioFixture();a.io.startCapture=async()=>{attempts++;if(attempts===1){waiting=true;return new Promise(r=>{release=r;});}return 'granted';};return createGeminiLiveAdapter({profile,hasCredential:()=>true,audio:a.io,readiness:async()=>({available:true}),mint:async()=>({value:'fixture',expiresAt:Date.now()+200000,newSessionExpiresAt:Date.now()+50000,setup:geminiLiveSetup({persona:personaFor(BRAIN_MANIFESTS['gemini-live']).text})}),socket:url=>{const ws=new Socket(url);queueMicrotask(()=>ws.open());return ws;}});};
  const c=new TaiSessionController({adapters:{'gemini-live-free':make}});controllers.push(c);
  const d=c.adapterFor('gemini-live-free')!.disclosure;
  const consent:TaiPaidConsent={profileId:profile.id,profileRevision:profile.revision,tier:'free',voiceId:null,audioEgressConsent:true,acknowledgedPrivacy:d.privacy,pricingAsOf:d.rateAsOf!,capMs:120000,tools:[],allowUnknownExposure:true,budgetUsd:.25,budgetMode:'advisory'};
  const first=c.start('gemini-live-free',{consent});await until(()=>waiting);
  assert.equal(c.getSnapshot().state,'requesting-permission');assert.equal(c.getSnapshot().captureActive,false);assert.ok(c.getSnapshot().connectedAt);assert.equal(c.getSnapshot().microphoneStartedAt,undefined);
  let completed=false;void c.stop('permission cancelled').then(()=>{completed=true;});await until(()=>completed);await first;
  assert.equal(c.audio.holder('microphone'),undefined);assert.equal(c.getSnapshot().state,'stopped');
  await c.start('gemini-live-free',{consent});const active=c.getSnapshot();assert.equal(active.state,'listening');assert.equal(active.captureActive,true);assert.ok(active.microphoneStartedAt);
  release('granted');await new Promise(r=>setTimeout(r,0));assert.equal(c.getSnapshot().epoch,active.epoch);assert.equal(c.getSnapshot().captureActive,true);
  await c.stop();
  const queued=c.start('gemini-live-free',{consent});await c.stop('cancel before queued start');await queued;assert.equal(attempts,2,'Stop also invalidates startup not yet entered');
});
await provesAsync({claim:'v6841.provider_workflow',id:'google.browser_late_allow_once_releases_only_its_attempt',evidence:'production-behavior',sourceRef:'Actual browserAudio pending getUserMedia cancellation with synthetic tracks; no physical microphone'},async()=>{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');let grant!:(stream:MediaStream)=>void,stops=0;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:()=>new Promise<MediaStream>(r=>{grant=r;})}}});
  const io=createBrowserAudio({inputSampleRateHz:16000});
  try{
    const start=io.startCapture(()=>{throw Error('Cancelled capture emitted PCM');});io.stopCapture();
    assert.equal(await start,'unavailable','Stop does not wait for a permission answer');
    grant({getTracks:()=>[{stop(){stops++;}}]} as unknown as MediaStream);await new Promise(r=>setTimeout(r,0));assert.ok(stops>=1,'late Allow this time tracks released without constructing AudioContext');
  }finally{io.dispose();if(saved)Object.defineProperty(globalThis,'navigator',saved);else delete (globalThis as any).navigator;}
});
for(const c of controllers)await c.stop();
globalThis.fetch=originalFetch;
finishEvidenceSuite('v6.8.4 native Gemini Live deterministic compatibility; scripted wire/audio only, no provider-live acceptance or paid call');
