import '../support/setup';
import { strict as assert } from 'node:assert';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const until=async(fn:()=>boolean)=>{for(let i=0;i<100&&!fn();i++)await new Promise(r=>setTimeout(r,2));assert.ok(fn());};
function helper(transcriber=true){
  let receive:(e:HelperEvent)=>void=()=>{};let roster:unknown=[{id:'native-a',label:'Installed A'}];const commands:any[]=[];
  const result={ok:true,status:200,body:{}};
  const bridge:SpeechBridge={async get(){return result;},async events(cb,signal){receive=e=>{if(!signal.aborted)cb(e);};},async post(_path,body:any){if(body){commands.push(body);if(body.cmd==='hello')receive({type:'ready',transcriberAvailable:transcriber});if(body.cmd==='voices')receive({type:'voices',voices:roster});}return result;}};
  return {bridge,commands,emit:(e:HelperEvent)=>receive(e),roster:(v:unknown)=>{roster=v;}};
}
await provesAsync({claim:['v684.b02','v684.b03','v684.b07','v6841.voice_discovery'],id:'apple.discovery_independent_of_capture_not_malformed_empty',evidence:'production-behavior',sourceRef:'Actual Apple adapter with helper protocol fixture'},async()=>{
  const h=helper(false),a=createAppleSpeechAdapter({bridge:h.bridge});
  try{
    assert.equal((await a.voices())[0].id,'native-a');
    h.roster(undefined);await assert.rejects(a.voices(),/invalid installed-voice roster/);
    h.roster([]);assert.deepEqual(await a.voices(),[],'confirmed empty remains distinguishable');
    const c=new TaiSessionController({adapters:{'apple-local':()=>a}});await c.start('apple-local');assert.match(c.getSnapshot().error!.reason,/SpeechTranscriber/);assert.equal(h.commands.some(x=>x.cmd==='start'),false);await c.stop();
  }finally{a.dispose();}
});
await provesAsync({claim:['v684.b02','v684.b03','v684.b04','v684.b07','v6841.interruption'],id:'apple.provisional_vs_confirmed_interruption_and_heard_truth',evidence:'production-behavior',sourceRef:'Actual helper → Apple adapter → shared session controller → retained generated/heard turns'},async()=>{
  const h=helper(),c=new TaiSessionController({adapters:{'apple-local':()=>createAppleSpeechAdapter({bridge:h.bridge})}});
  try{
    await c.start('apple-local');await c.say('A question');
    const speak=h.commands.find(x=>x.cmd==='speak');assert.ok(speak);
    const heard=String(speak.text).slice(0,10);   // what the stand-in heard is the start of what it was told to speak (v6.8.8.9 s3 0.4)
    h.emit({type:'ttsStarted',utteranceId:speak.utteranceId});h.emit({type:'ttsProgress',utteranceId:speak.utteranceId,heardText:heard,heardMs:50});
    const before=h.commands.filter(x=>x.cmd==='interrupt').length;
    h.emit({type:'speechStarted',turnId:'bleed'});h.emit({type:'partial',turnId:'bleed',text:'possible speech'});
    assert.equal(h.commands.filter(x=>x.cmd==='interrupt').length,before);assert.equal(c.getSnapshot().playbackResponseId,speak.utteranceId);
    h.emit({type:'bargeIn',turnId:'actual',cause:'speech'});await until(()=>h.commands.filter(x=>x.cmd==='interrupt').length===before+1);
    h.emit({type:'ttsEnded',utteranceId:speak.utteranceId,heardText:heard,heardMs:50,completed:false});
    const turn=c.getSnapshot().turns.find(t=>t.role==='assistant');assert.ok(turn&&turn.role==='assistant');assert.equal(turn.heardText,heard);assert.ok(turn.generatedText.startsWith(turn.heardText),'heard is the start of the written reply');assert.notEqual(turn.generatedText,turn.heardText);assert.equal(turn.delivery,'interrupted');
    h.emit({type:'final',turnId:'after-output',text:'A genuine final question'});await until(()=>h.commands.filter(x=>x.cmd==='speak').length===2);assert.equal(c.getSnapshot().turns.filter(t=>t.id==='after-output').length,1);
    await c.interrupt('stop-control');await c.stop();assert.equal(c.audio.holder('microphone'),undefined);assert.equal(c.audio.holder('playback'),undefined);
    const stopped=c.getSnapshot();h.emit({type:'final',turnId:'stale',text:'Too late'});assert.equal(c.getSnapshot(),stopped);
  }finally{await c.stop();}
});
finishEvidenceSuite('Native protocol deterministic boundary proof only; acoustic leakage and audible voice need owner Mac acceptance');
