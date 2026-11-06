import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { buildMorningBrief } from '../../src/utils/tai/triggers/brief';
import { browserNotify } from '../../src/utils/tai/triggers/runner';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { reduceTaiSession, newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { taiRuntimeVisual } from '../../src/components/tai/taiModel';
import { ttsLauncher, until } from '../support/v6861-tts-launcher';
import { prepareColdVoiceCheck, setVoiceReadinessTransportForTests, ensureVoiceWarm, resetVoiceReadinessForTests } from '../../src/utils/tai/voiceReadiness';
const C={claim:'v6863.g_triggers',evidence:'production-behavior' as const,sourceRef:'prepared notices + actual adapter delivery callback + brief builder + Notification API contract'};
const notice={id:'n1',triggerId:'stretch',kind:'reminder',name:'Stretch',headline:'Stretch',text:'Stretch your legs.',at:Date.now()};
const brain={source:'qwen-local',streaming:true,respond:async(_text:string,ctx:any)=>{ctx.onText?.('The ordinary answer.');return 'The ordinary answer.';}} as never;
await provesAsync({...C,id:'corrective.reminder_leads_and_interrupted_stays_pending'},async()=>{
 let consume=0,observed:((basis:'spoken'|'text-shown')=>void)|null=null;const chunks:string[]=[];
 const r=withTriggerNotices(brain,{notices:async()=>[notice],consume:async()=>{consume++;},present:async()=>{}});
 const ctx={turnIndex:1,onText:(s:string)=>chunks.push(s),onDelivery:(_text:string,cb:typeof observed)=>{observed=cb;}};
 await r.respond('Tell me what you can do',ctx);assert.ok(chunks.join('').startsWith('Stretch your legs.'));assert.equal(consume,0,'generation/presentation alone never consumes speech');
 chunks.length=0;await r.respond('Another question',ctx);assert.ok(chunks.join('').startsWith('Stretch your legs.'),'unheard/interrupted notice remains recoverable');
 observed!('spoken');await Promise.resolve();assert.equal(consume,1);chunks.length=0;await r.respond('What is on my calendar?',ctx);assert.equal(chunks.join(''),'The ordinary answer.','consumed notice cannot contaminate another turn');
});
await provesAsync({...C,id:'corrective.brief_only_explicit_or_greeting_and_consumed_once'},async()=>{
 const brief={...notice,id:'b1',triggerId:'trg-morning-brief',kind:'brief',headline:'Today: Dentist at 9:00 AM.',text:'Good morning. Today: Dentist at 9:00 AM. Weather: 9 degrees.'};let consumes=0;
 const r=withTriggerNotices(brain,{notices:async()=>[brief],present:async()=>{},consume:async()=>{consumes++;}});
 assert.equal(await r.respond('What is on my calendar?',{turnIndex:1}), 'The ordinary answer.');
 assert.match(await r.respond('read my brief',{turnIndex:2}),/^Here is your prepared brief/);await Promise.resolve();
 assert.equal(await r.respond('What is the weather?',{turnIndex:3}), 'The ordinary answer.');assert.equal(consumes,1);
});
await provesAsync({...C,id:'corrective.notification_requested_is_not_os_visible'},async()=>{
 const old=(globalThis as any).Notification;try{(globalThis as any).Notification=class{static permission='granted';};assert.equal(browserNotify('fixture','test'),'requested');(globalThis as any).Notification.permission='denied';assert.equal(browserNotify('fixture','test'),'not-allowed');}finally{(globalThis as any).Notification=old;}
});
await provesAsync({...C,id:'corrective.brief_facts_once_current_followups_and_neutral_evening'},async()=>{
 const now=new Date(2026,10,5,19);const event={eventId:'fixture',title:'Dentist',start:new Date(2026,10,5,20).toISOString(),end:new Date(2026,10,5,21).toISOString()};
 const d={dispatch:async()=>({status:'ran',result:{value:{events:[event,event]}}}),turnId:'brief',now,activity:async()=>[
 {id:'new',capabilityId:'sense.calendar.create',createdAt:+now-1000,status:'ran',outcome:'verified',inputs:'same target',verification:{spec:'calendar'}},
 {id:'old',capabilityId:'sense.calendar.create',createdAt:+now-2000,status:'ran',outcome:'unverified',inputs:'same target',verification:{spec:'calendar'}},
 {id:'irrelevant',capabilityId:'memory.remember',createdAt:+now-1000,status:'ran',outcome:'unverified',inputs:'memory',verification:{spec:null}},
 ],compose:async()=> 'Good morning! Dentist at 8:00 PM. Dentist at 8:00 PM.'} as never;
 const b=await buildMorningBrief(d);assert.equal(b.composedBy,'template');assert.doesNotMatch(b.full,/Good morning/);assert.equal(b.full.split('Dentist').length-1,1);assert.deepEqual(b.sections.find(s=>s.id==='follow-ups')!.lines,['Nothing waiting on you in TAI Activity.']);
 const composed=await buildMorningBrief({...d as object,compose:async(prompt:string)=>'Here is your brief.\n\n'+prompt.split('\n\n').slice(1).join('\n\n')} as never);assert.equal(composed.composedBy,'apple-on-device');assert.equal(composed.full.split('Dentist').length-1,1);
});
await provesAsync({...C,claim:'v6863.u_corrections',id:'corrective.native_reply_ids_gate_bargein_and_delivery'},async()=>{
 let on:(e:HelperEvent)=>void=()=>{};const commands:any[]=[],facts:any[]=[];let delivered=0;
 const responder={source:'local-echo',streaming:false,respond:async(_text:string,ctx:any)=>{ctx.onDelivery('Stretch your legs.',()=>delivered++);return 'Stretch your legs.';}};
 const bridge={get:async()=>({ok:true,status:200,body:{state:'running',built:true}}),post:async(_p:string,b:any={})=>{commands.push(b);if(b.cmd==='hello')on({type:'ready',transcriberAvailable:true});return {ok:true,status:202,body:{}};},events:async(cb:any)=>{on=cb;await new Promise(()=>{});}} as unknown as SpeechBridge;
 const a=createAppleSpeechAdapter({bridge,responder:responder as never});const abort=new AbortController();
 await a.connect({sink:{emit:(e:any)=>facts.push(e)},signal:abort.signal,sessionId:'fixture',voiceId:null,behavior:{text:''}} as never);await a.sendText!('u','hello');const cmd=commands.find(c=>c?.cmd==='speak');assert.ok(cmd);
 on({type:'bargeIn',replyId:'stale-other-reply',cause:'speech'});assert.equal(facts.filter(e=>e.type==='user.speech-started').length,0);
 on({type:'bargeIn',replyId:cmd.replyId,cause:'speech'});assert.equal(facts.filter(e=>e.type==='user.speech-started').length,1);
 assert.equal(delivered,0);on({type:'ttsStarted',utteranceId:cmd.utteranceId,voiceId:'apple'});on({type:'ttsEnded',utteranceId:cmd.utteranceId,heardText:'Stretch your legs.',heardMs:500,completed:true});assert.equal(delivered,1);await a.stop();abort.abort();
});
await provesAsync({...C,claim:'v6863.u_corrections',id:'corrective_terminal_playback_returns_to_rest'},async()=>{
 let s=newTaiSession({sessionId:'visual',mode:'qwen-apple',at:1});const ev=(e:any)=>s=reduceTaiSession(s,{epoch:s.epoch,at:2,...e});
 ev({type:'session.requested',mode:'qwen-apple',egress:'none'});ev({type:'session.connected'});ev({type:'response.started',responseId:'old',source:'qwen-local'});ev({type:'playback.started',responseId:'old'});assert.equal(taiRuntimeVisual(s).speaking,true);
 ev({type:'response.cancelled',responseId:'old',remote:true});assert.equal(s.playbackResponseId,null);assert.equal(taiRuntimeVisual(s).speaking,false);
 ev({type:'response.started',responseId:'new',source:'qwen-local'});ev({type:'playback.started',responseId:'new'});ev({type:'response.cancelled',responseId:'old',remote:true});assert.equal(s.activeResponseId,'new');assert.equal(s.playbackResponseId,'new');
});
await provesAsync({...C,claim:'v6863.r3_voice_evidence',id:'corrective_cold_qualification_suppresses_prewarm_without_removing_receipts'},async()=>{
 const L=await ttsLauncher('all-downloaded');try{await L.listen();setVoiceReadinessTransportForTests(L.fetcher);resetVoiceReadinessForTests();
 await ensureVoiceWarm('qwen:preset:Ryan');let ready=(await (await L.request('readiness?voiceId=qwen:preset:Ryan')).json()).state;const end=Date.now()+8000;while(ready!=='ready'&&Date.now()<end){await new Promise(r=>setTimeout(r,20));ready=(await (await L.request('readiness?voiceId=qwen:preset:Ryan')).json()).state;}assert.equal(ready,'ready');
 const before=await (await L.request('status')).json();const cold=await prepareColdVoiceCheck('qwen:preset:Ryan');assert.equal(cold.state,'cold');assert.equal((await ensureVoiceWarm('qwen:preset:Ryan')).state,'cold');
 const after=await (await L.request('status')).json();assert.equal(after.receipts.length,before.receipts.length,'prewarming did not synthesize or erase history');
 await cold.release();assert.equal((await ensureVoiceWarm('qwen:preset:Ryan')).state,'warming');await until(()=>true,'coordinator released');
 }finally{setVoiceReadinessTransportForTests(null);resetVoiceReadinessForTests();await L.close();}
});
finishEvidenceSuite('Stage 3 corrective delivery/voice lifecycle: cloud fixtures only, actual speech and notification visibility remain owner-only.');
