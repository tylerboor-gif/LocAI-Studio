import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync,readdirSync } from 'node:fs';
import { createAppleSpeechAdapter,type SpeechBridge,type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { SpeechSegments } from '../../src/utils/tai/speechSegments';
import { effectiveEngines,voicesForEngines,saveTtsPrefs,resetTtsPrefsForTests,setQwenRollbackForTests } from '../../src/utils/tai/ttsPrefs';
// v6.8.6.4 Owner Stop B: Qwen3-TTS is retired (voices unavailable). This file tests its kept rollback path until it leaves.
setQwenRollbackForTests(true);
import { runPlaybackSim } from '../../scripts/tai-native/playback-sim.mjs';
import { proves,provesAsync,provesRan,provesStatic,finishEvidenceSuite } from '../support/evidence';
import { ttsLauncher,until } from '../support/v6861-tts-launcher';
const sim=runPlaybackSim();
provesRan({claim:['v6861.tts_playback'],id:'v6861.f.swift_playback',evidence:'artifact',sourceRef:`production GeneratedPlayback.swift Linux simulation (${sim.compiler})`},sim.ran,sim.reason,()=>{assert.equal(sim.rows.length,6);assert.ok(sim.rows.every((r:any)=>r.correct));});
provesStatic({claim:['v6861.tts_playback'],id:'v6861.f.build_sources',sourceRef:'native build Voice source list',detail:'macOS AVFoundation remains owner-Mac verification'},()=>{const build=readFileSync('scripts/tai-native/build.mjs','utf8');for(const f of readdirSync('scripts/tai-native/Voice').filter(f=>f.endsWith('.swift')))assert.ok(build.includes(f),f);});
proves({claim:['v6861.tts_playback'],id:'v6861.f.bounds_and_engines',evidence:'production-behavior',sourceRef:'SpeechSegments bounded mode; effectiveEngines / voicesForEngines'},()=>{
 for(const text of ['word '.repeat(400),'x'.repeat(1400),'First sentence. '+'second '.repeat(100)+'Last.']){const b=new SpeechSegments(400);const pieces=[...b.push(text),...b.finish()];assert.equal(pieces.join('').trim(),text.trim());assert.ok(pieces.every(p=>p.length<=400));}
 resetTtsPrefsForTests();assert.equal(effectiveEngines(0),'apple');assert.equal(effectiveEngines(1),'both');saveTtsPrefs({engines:'qwen'});assert.equal(effectiveEngines(0),'qwen');const a=[{id:'a'}],q=[{id:'q'}];assert.deepEqual(voicesForEngines(a,q,'both'),[...q,...a]);assert.deepEqual(voicesForEngines(a,q,'apple'),a);assert.deepEqual(voicesForEngines(a,q,'qwen'),q);resetTtsPrefsForTests();
});
for(const streaming of [false,true])await provesAsync({claim:['v6861.tts_playback'],id:`v6861.f.adapter_${streaming?'stream':'whole'}_lookahead`,evidence:['production-callsite','production-behavior'],sourceRef:'createAppleSpeechAdapter → speakGenerated / ttsPrefetch with fake speech bridge'},async()=>{
 let on:(e:HelperEvent)=>void=()=>{};const commands:any[]=[],facts:any[]=[];let firstEnded=false;
 const bridge:SpeechBridge={async get(){return{ok:true,status:200,body:{state:'running',built:true}};},async post(_path,body){const c=(body??{}) as any;commands.push(c);if(c.cmd==='hello')on({type:'ready',transcriberAvailable:true});if(c.cmd==='speakGenerated'){if(commands.filter(x=>x.cmd==='speakGenerated').length===1)firstEnded=false;on({type:'ttsStarted',utteranceId:c.utteranceId});setTimeout(()=>{on({type:'ttsProgress',utteranceId:c.utteranceId,heardText:c.text.slice(0,4),heardMs:10,basis:'proportional-estimate'});firstEnded=true;on({type:'ttsEnded',utteranceId:c.utteranceId,completed:true,heardText:c.text,heardMs:20,basis:'proportional-estimate'});},15);}if(c.cmd==='ttsPrefetch')assert.equal(firstEnded,false,'lookahead arrives while first segment plays');return{ok:true,status:202,body:{}};},events(f,signal){on=f;return new Promise(r=>signal.addEventListener('abort',()=>r(),{once:true}));}};
 const text='First sentence. '+'a long word sequence '.repeat(35)+'Last sentence.';
 const adapter=createAppleSpeechAdapter({bridge,responder:{source:'local-echo',label:'test',streaming,async respond(_text,c){if(streaming)c.onText?.(text);return text;}} as any});const ac=new AbortController();
 try{await adapter.connect({sink:{emit:e=>facts.push(e)},signal:ac.signal,voiceId:'qwen:preset:Ryan',sessionId:'test',behavior:{text:''}} as any);await adapter.sendText('u','hello');assert.ok(commands.filter(c=>c.cmd==='speakGenerated').length>=3);assert.ok(commands.filter(c=>c.cmd==='speakGenerated').every(c=>c.text.length<=400));assert.ok(commands.some(c=>c.cmd==='ttsPrefetch'));assert.ok(facts.some(e=>e.type==='playback.started'));assert.ok(facts.filter(e=>e.type==='playback.progress').every(e=>e.basis==='proportional-estimate'));assert.equal(facts.filter(e=>e.type==='playback.ended').at(-1)?.completed,true);}finally{ac.abort();adapter.dispose();}
});
for(const [behavior,reason] of [['','not-downloaded'],['all-downloaded,slow-first-audio','slow-first-audio'],['all-downloaded,fail','synthesis'],['all-downloaded,fail-mid','failed-mid-sentence']] as const){
 const L=await ttsLauncher(behavior);try{await L.listen();await provesAsync({claim:['v6861.tts_playback'],id:`v6861.f.fallback_${reason}`,evidence:['production-callsite','production-behavior'],sourceRef:'launcher speakGenerated + fixture worker + fixture LocAI Voice'},async()=>{
  await L.bridge.post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:'fall',replyId:'reply-fall',voiceId:'qwen:preset:Ryan',fallbackVoiceId:'fixture.voice.ava',text:'This sentence needs to be heard in the selected voice.',firstAudioMs:200});
  await until(()=>L.events.some(e=>e.type==='ttsFallback'),'fallback');assert.equal(L.events.find(e=>e.type==='ttsFallback')?.reason,reason);
  await until(()=>L.events.some(e=>e.type==='ttsEnded'&&e.utteranceId==='fall'),'fallback end');const end=L.events.find(e=>e.type==='ttsEnded'&&e.utteranceId==='fall')!;assert.equal(end.completed,true);assert.equal(L.events.filter(e=>e.type==='ttsStarted').at(-1)?.voiceId,'fixture.voice.ava');
 });}finally{await L.close();}
}
const L=await ttsLauncher();try{await L.listen();await provesAsync({claim:['v6861.tts_playback'],id:'v6861.f.parity_interrupt',evidence:['production-callsite','production-behavior'],sourceRef:'launcher generated speech / fixture Voice events + cancellation'},async()=>{
 await L.bridge.post('/tai/speech/command',{cmd:'start'});
 await L.bridge.post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:'gen1',replyId:'reply-gen',voiceId:'qwen:preset:Ryan',text:'One two three four five six seven eight nine ten eleven twelve.'});
 await until(()=>L.events.some(e=>e.type==='ttsProgress'),'generated progress');await L.bridge.post('/tai/speech/command',{cmd:'simulate',text:'stop'});await until(()=>L.events.some(e=>e.type==='ttsEnded'),'stopped');const end=L.events.find(e=>e.type==='ttsEnded')!;assert.ok(L.events.some(e=>e.type==='bargeIn'&&e.cause==='keyword'));assert.equal(end.completed,false);assert.equal(end.basis,'proportional-estimate');assert.ok(String(end.heardText).length<65);
 });}finally{await L.close();}
const slow=await ttsLauncher('all-downloaded,slow-first-audio');try{await slow.listen();await provesAsync({claim:['v6861.tts_playback'],id:'v6861.f.stop_before_audio',evidence:'production-behavior',sourceRef:'abortGenerated while awaiting first audio'},async()=>{await slow.bridge.post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:'stopped-before',voiceId:'qwen:preset:Ryan',text:'Never speak after stop.',firstAudioMs:500});await slow.bridge.post('/tai/speech/command',{cmd:'interrupt',cause:'stop-control'});await new Promise(r=>setTimeout(r,650));assert.equal(slow.events.filter(e=>e.type==='ttsStarted'||e.type==='ttsFallback').length,0);});}finally{await slow.close();}
const H=await ttsLauncher();try{await H.listen();await provesAsync({claim:['v6861.tts_playback'],id:'v6861.f.generated_hold_resume',evidence:'production-behavior',sourceRef:'fixture Voice generated buffers held at sentence boundary and resumed'},async()=>{
 await H.bridge.post('/tai/speech/command',{cmd:'start'});await H.bridge.post('/tai/speech/command',{cmd:'interruptionPolicy',policy:'conversational'});
 await H.bridge.post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:'hold1',replyId:'held-reply',voiceId:'qwen:preset:Ryan',text:'One two three four five six.'});
 await until(()=>H.events.some(e=>e.type==='ttsStarted'),'first sentence');await H.bridge.post('/tai/speech/command',{cmd:'simulate',text:'a nearby aside',holdMs:1000});
 await until(()=>H.events.some(e=>e.type==='ttsEnded'&&e.utteranceId==='hold1'),'first ended');
 await H.bridge.post('/tai/speech/command',{cmd:'speakGenerated',utteranceId:'hold2',replyId:'held-reply',voiceId:'qwen:preset:Ryan',text:'The second sentence resumes with generated playback.'});
 await until(()=>H.events.some(e=>e.type==='yieldHolding'),'held');assert.equal(H.events.filter(e=>e.type==='ttsStarted'&&e.utteranceId==='hold2').length,0);
 await until(()=>H.events.some(e=>e.type==='ttsEnded'&&e.utteranceId==='hold2'),'resumed');assert.equal(H.events.find(e=>e.type==='ttsEnded'&&e.utteranceId==='hold2')?.basis,'proportional-estimate');assert.ok(H.events.some(e=>e.type==='yieldEnded'&&e.outcome==='resumed'));
 });}finally{await H.close();}
finishEvidenceSuite('v6861-tts-playback');
