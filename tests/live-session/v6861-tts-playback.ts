import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync,readdirSync } from 'node:fs';
import { createAppleSpeechAdapter,type SpeechBridge,type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { SpeechSegments } from '../../src/utils/tai/speechSegments';
import { runPlaybackSim } from '../../scripts/tai-native/playback-sim.mjs';
import { proves,provesAsync,provesRan,provesStatic,finishEvidenceSuite } from '../support/evidence';
const sim=runPlaybackSim();
provesRan({claim:['v6861.tts_playback'],id:'v6861.f.swift_playback',evidence:'artifact',sourceRef:`production GeneratedPlayback.swift Linux simulation (${sim.compiler})`},sim.ran,sim.reason,()=>{assert.equal(sim.rows.length,7);assert.ok(sim.rows.every((r:any)=>r.correct));});
provesStatic({claim:['v6861.tts_playback'],id:'v6861.f.build_sources',sourceRef:'native build Voice source list',detail:'macOS AVFoundation remains owner-Mac verification'},()=>{const build=readFileSync('scripts/tai-native/build.mjs','utf8');for(const f of readdirSync('scripts/tai-native/Voice').filter(f=>f.endsWith('.swift')))assert.ok(build.includes(f),f);});
proves({claim:['v6861.tts_playback'],id:'v6861.f.bounds',evidence:'production-behavior',sourceRef:'SpeechSegments bounded mode'},()=>{
 for(const text of ['word '.repeat(400),'x'.repeat(1400),'First sentence. '+'second '.repeat(100)+'Last.']){const b=new SpeechSegments(400);const pieces=[...b.push(text),...b.finish()];assert.equal(pieces.join('').trim(),text.trim());assert.ok(pieces.every(p=>p.length<=400));}
});
for(const streaming of [false,true])await provesAsync({claim:['v6861.tts_playback'],id:`v6861.f.adapter_${streaming?'stream':'whole'}_lookahead`,evidence:['production-callsite','production-behavior'],sourceRef:'createAppleSpeechAdapter → speakGenerated / ttsPrefetch with fake speech bridge'},async()=>{
 let on:(e:HelperEvent)=>void=()=>{};const commands:any[]=[],facts:any[]=[];let firstEnded=false;
 const bridge:SpeechBridge={async get(){return{ok:true,status:200,body:{state:'running',built:true}};},async post(_path,body){const c=(body??{}) as any;commands.push(c);if(c.cmd==='hello')on({type:'ready',transcriberAvailable:true});if(c.cmd==='speakGenerated'){if(commands.filter(x=>x.cmd==='speakGenerated').length===1)firstEnded=false;on({type:'ttsStarted',utteranceId:c.utteranceId});setTimeout(()=>{on({type:'ttsProgress',utteranceId:c.utteranceId,heardText:c.text.slice(0,4),heardMs:10,basis:'proportional-estimate'});firstEnded=true;on({type:'ttsEnded',utteranceId:c.utteranceId,completed:true,heardText:c.text,heardMs:20,basis:'proportional-estimate'});},15);}if(c.cmd==='ttsPrefetch')assert.equal(firstEnded,false,'lookahead arrives while first segment plays');return{ok:true,status:202,body:{}};},events(f,signal){on=f;return new Promise(r=>signal.addEventListener('abort',()=>r(),{once:true}));}};
 const text='First sentence. '+'a long word sequence '.repeat(35)+'Last sentence.';
 const adapter=createAppleSpeechAdapter({bridge,responder:{source:'local-echo',label:'test',streaming,async respond(_text,c){if(streaming)c.onText?.(text);return text;}} as any});const ac=new AbortController();
 try{await adapter.connect({sink:{emit:e=>facts.push(e)},signal:ac.signal,voiceId:'pocket:jean',sessionId:'test',behavior:{text:''}} as any);await adapter.sendText('u','hello');assert.ok(commands.filter(c=>c.cmd==='speakGenerated').length>=3);assert.ok(commands.filter(c=>c.cmd==='speakGenerated').every(c=>c.text.length<=400));assert.ok(commands.some(c=>c.cmd==='ttsPrefetch'));assert.ok(facts.some(e=>e.type==='playback.started'));assert.ok(facts.filter(e=>e.type==='playback.progress').every(e=>e.basis==='proportional-estimate'));assert.equal(facts.filter(e=>e.type==='playback.ended').at(-1)?.completed,true);}finally{ac.abort();adapter.dispose();}
});
// v6.8.6.6 Gate 5d: the launcher-backed proofs here drove the Qwen3-TTS fixture worker (not downloaded, slow first audio,
// synthesis failure, failure mid-sentence, interrupt parity, Stop before audio, generated hold/resume). Qwen3-TTS is
// removed; the same speech path with Kyutai Pocket TTS is proved in v6864-pocket-voice.ts, v6865-keep-ready.ts and
// v6866-voice-receipts.ts (fallback with its reason, worker death, Stop with no late audio). The Swift playback simulation
// above (GeneratedPlayback.swift, shared by every generated voice) stays.
finishEvidenceSuite('v6861-tts-playback');
