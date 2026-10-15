import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {TaiSessionController} from '../../src/utils/tai/sessionController';
import {createAppleSpeechAdapter,type SpeechBridge,type HelperEvent} from '../../src/utils/tai/appleSpeechAdapter';
import type {TaiVoiceAdapter,TaiAdapterConnectContext} from '../../src/utils/tai/voiceAdapter';
import {loadVoicePrefs,saveVoicePrefs} from '../../src/utils/tai/voicePrefs';
import {compatibleGeminiResumption} from '../../src/utils/tai/geminiLiveAdapter';
import {readGeminiLiveProfiles,saveGeminiLiveFreeCredential} from '../../src/utils/tai/geminiLiveProfiles';
const until=async(f:()=>boolean)=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,2));assert.ok(f(),'bounded production state transition');};
await provesAsync({claim:['v684.b03','v684.b04','v684.b07'],id:'v684.r1.terminal_identity_restart_and_late_helper',evidence:'production-behavior',sourceRef:'Actual controller/reducer → terminal errors, owned audio release, restart epoch'},async()=>{
 let ctx!:TaiAdapterConnectContext,failConnect=false,stops=0;
 const contexts:TaiAdapterConnectContext[]=[];
 const factory=():TaiVoiceAdapter=>({mode:'qwen-local',label:'fixture',capabilities:{capture:true,playback:true,responder:'qwen-local',remoteCancel:false,serverTruncate:'unsupported',voiceSelection:true,onDevice:true,bargeIn:'natural'},disclosure:{egress:'none',billing:'Local',privacy:'Local',ratePerMinuteUsd:null,rateSource:null,rateAsOf:null},async availability(){return{available:true};},async voices(){return[];},async connect(c){ctx=c;contexts.push(c);if(failConnect)throw Error('Failed startup');c.sink.emit({type:'session.connected',at:1});},async startCapture(){ctx.sink.emit({type:'mic.started',at:2});},async stopCapture(){},async sendText(){},async interrupt(){},async stop(){stops++;},dispose(){}});
 const c=new TaiSessionController({adapters:{'qwen-local':factory}});
 try{
  failConnect=true;await c.start('qwen-local');assert.equal(c.getSnapshot().activeResponseId,null);assert.equal(c.currentAdapter,null);
  failConnect=false;
  for(const playing of [false,true]){
   await c.start('qwen-local');ctx.sink.emit({type:'response.started',at:3,responseId:'r',source:'qwen-local'});ctx.sink.emit({type:'response.generated',at:4,responseId:'r',text:'Generated answer only partly heard',cumulative:true});
   if(playing){ctx.sink.emit({type:'playback.started',at:5,responseId:'r'});ctx.sink.emit({type:'playback.progress',at:6,responseId:'r',heardText:'Generated',heardMs:12,basis:'synthesizer-reported-range'});}
   const old=ctx;ctx.sink.emit({type:'error',at:7,reason:'Generation/helper failed',retryable:true});assert.equal(c.getSnapshot().activeResponseId,null);assert.equal(c.getSnapshot().playbackResponseId,null);
   await until(()=>c.currentAdapter===null&&c.getSnapshot().state==='stopped');assert.equal(c.audio.holder('microphone'),undefined);assert.equal(c.audio.holder('playback'),undefined);
   const t=c.getSnapshot().turns.at(-1)!;assert.equal(t.role==='assistant'&&t.delivery,playing?'interrupted':'cancelled');assert.equal(t.role==='assistant'&&t.heardText,playing?'Generated':'');
   await c.start('qwen-local');const before=c.getSnapshot();old.sink.emit({type:'playback.started',at:9,responseId:'r'});assert.equal(c.getSnapshot(),before,'old epoch cannot revive a response');await c.stop();await c.stop();
  }
  assert.equal(stops,5,'each failed/live adapter owns one teardown, repeated stop is idempotent');
 }finally{await c.stop();}
});
await provesAsync({claim:['v684.b02','v684.b03','v684.b07'],id:'v684.r1.apple_voice_identity_connect_snapshot_reload_invalid',evidence:['production-behavior','artifact'],sourceRef:'VoicePrefs → real controller → Apple adapter → captured native command; Swift explicit invalid-ID guard'},async()=>{
 let receive:(e:HelperEvent)=>void=()=>{};const commands:any[]=[];
 const result={ok:true,status:200,body:{}};
 const bridge:SpeechBridge={async get(){return result;},async events(cb,signal){receive=e=>{if(!signal.aborted)cb(e);};},async post(_path,body:any){
  if(body){commands.push(body);if(body.cmd==='hello')receive({type:'ready',transcriberAvailable:true});if(body.cmd==='voices')receive({type:'voices',voices:[{id:'installed-a',label:'A'},{id:'installed-b',label:'B'}]});if(body.cmd==='speak'){receive({type:'ttsStarted',utteranceId:body.utteranceId,voiceId:body.voiceId,voiceLabel:body.voiceId});receive({type:'ttsEnded',utteranceId:body.utteranceId,heardText:body.text,heardMs:15,completed:true});}}
  return result;
 }};
 for(const mode of ['apple-local','qwen-local'] as const){
  const responder={source:'qwen-local' as const,streaming:true,async respond(_text:string,o:any){o.onText('A short sentence.');return'A short sentence.';}};
  const c=new TaiSessionController({adapters:{[mode]:()=>createAppleSpeechAdapter({mode,bridge,...(mode==='qwen-local'?{responder}:{}),speechTimeoutMs:500})}});
  try{
   saveVoicePrefs({[mode]:'installed-a'});await c.start(mode,{voiceId:loadVoicePrefs()[mode]});saveVoicePrefs({...loadVoicePrefs(),[mode]:'installed-b'});
   await c.say('First');assert.equal(commands.filter(x=>x.cmd==='speak').at(-1).voiceId,'installed-a','live connection keeps its approved startup voice');
   await c.stop();await c.start(mode,{voiceId:loadVoicePrefs()[mode]});await c.say('Second');assert.equal(commands.filter(x=>x.cmd==='speak').at(-1).voiceId,'installed-b','reload/start reads the new per-transport preference');
   assert.equal(c.getSnapshot().voice.resolvedId,'installed-b');await c.stop();await c.start(mode,{voiceId:'removed-voice'});assert.match(c.getSnapshot().error!.reason,/not installed/);assert.equal(c.currentAdapter,null);
  }finally{await c.stop();}
 }
 const swift=readFileSync('scripts/tai-speech/TaiSpeechHelper.swift','utf8');assert.match(swift,/guard let voice = AVSpeechSynthesisVoice\(identifier: v\)/);assert.match(swift,/voice-unavailable/);assert.match(swift,/"voiceId": u.voice\?\.identifier/);
});
await provesAsync({claim:['v684.d04','v684.d08'],id:'v684.r1.resumption_profile_revision_expiry',evidence:'production-behavior',sourceRef:'Actual native adapter compatible handle predicate'},async()=>{
 const p=readGeminiLiveProfiles().find(p=>p.tier==='free')!,at=Date.now(),r={profileId:p.id,revision:p.revision,at,handle:'fixture-state'};
 assert.ok(compatibleGeminiResumption(r,p,at));assert.equal(compatibleGeminiResumption(r,{...p,id:'gemini-existing-paid'},at),false);assert.equal(compatibleGeminiResumption(r,p,at+2*3600000),false);assert.equal(compatibleGeminiResumption(r,p,at-1),false);
 saveGeminiLiveFreeCredential('new-fixture-key','Free fixture');const updated=readGeminiLiveProfiles().find(p=>p.tier==='free')!;assert.equal(compatibleGeminiResumption(r,updated,at),false);
});
finishEvidenceSuite('R1 lifecycle/voice routing deterministic only; actual Mac audible identity remains owner pending');
